/**
 * @module app:views/features/application/smart-bid/domain/content/review/production/production-recovery
 * 职责：按原制作请求复核完成、在办或未知结果。
 * 边界：查空保持未知，完成或部分完成仍须逐件核实。
 * AI用途：按原请求核对回执状态、产出文件和未交范围。
 */
import {canonicalSnapshotValue} from '../../revision-snapshot-hash'
import type {prepareProductionRequest} from './production-request'
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'

/** 原制作请求的项目、文档、修订、用途和请求身份。 */
type Request=Pick<Awaited<ReturnType<typeof prepareProductionRequest>>['request'],
 'projectId'|'documentId'|'revisionId'|'requestKey'|'inputDigest'|'purpose'>
/** 待核文件的登记键、制作引用、摘要与完成范围。 */
type File=Readonly<{
  /** 精确定位本轮生成的产出文件。 */
  producedFileId:string;
  /** 追溯该文件对应的原始制作请求。 */
  productionRequestRef:string;
  /** 核对目标文件内容是否发生变化的摘要。 */
  fileHash:string;
    /** 保留已经逐项完成的范围依据。 */
    completedScopeRefs:readonly string[]
  }>
/** 原请求的办理状态及对应文件、缺项或终结凭据。 */
type Outcome=Readonly<{
  /** 本次需要与回执逐项配对的原请求。 */
  request:Request;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'UNKNOWN'|'IN_PROGRESS'
 }>|
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'COMPLETED';files:readonly File[]}>|
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'PARTIAL';files:readonly File[];missingScopeRefs:readonly string[]}>|
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'NOT_EFFECTIVE';terminalRef:string}>
)
const keys=['projectId','documentId','revisionId','requestKey','inputDigest','purpose'] as const

/** 只比较回执中的办理事实，部分完成还要保留未交范围。 */
function outcomeIdentity(result:Outcome|undefined){
 if(!result)return null
 if(result.state==='NOT_EFFECTIVE')return canonicalSnapshotValue([result.state,result.terminalRef])
 if(result.state==='COMPLETED'||result.state==='PARTIAL'){
  if(!Array.isArray(result.files))throw Error('BID_PRODUCTION_RECOVERY_RECEIPT')
  const files=result.files.map((file:File)=>[file.producedFileId,file.productionRequestRef,file.fileHash,file.completedScopeRefs])
  return canonicalSnapshotValue([result.state,files,result.state==='PARTIAL'?result.missingScopeRefs:null])
 }
 return result.state
}

/** 查空保持未知。已完成的结果仍须独立核对实件。 */
export async function recoverProductionRequest(request:Request,source:Readonly<{
 lookup:(request:Request)=>Promise<Outcome|undefined>;assertCurrent:()=>void
}>){
 const selection=Object.freeze({...request})
 if(!keys.every(key=>identity(selection[key]))||!/^[a-f0-9]{64}$/u.test(selection.inputDigest)||
  !['REVIEW','FORMAL'].includes(selection.purpose))throw Error('BID_PRODUCTION_RECOVERY_SCOPE')
 source.assertCurrent()
 const {lookup}=source
 const result=await source.lookup(selection)
 source.assertCurrent();result?.assertCurrent()
 const original=outcomeIdentity(result)
 const assertCurrent=()=>{
  source.assertCurrent();result?.assertCurrent()
  if(source.lookup!==lookup||keys.some(key=>request[key]!==selection[key]||result&&result.request[key]!==selection[key]))
   throw Error('BID_PRODUCTION_RECOVERY_SCOPE')
  if(outcomeIdentity(result)!==original)throw Error('BID_PRODUCTION_RECOVERY_RECEIPT')
 }
 assertCurrent()
 if(!result)return Object.freeze({state:'UNKNOWN' as const,assertCurrent})

 if(result.state==='NOT_EFFECTIVE'){
  if(!identity(result.terminalRef))throw Error('BID_PRODUCTION_RECOVERY_RECEIPT')
  return Object.freeze({state:result.state,terminalRef:result.terminalRef,assertCurrent})
 }
 if(result.state!=='COMPLETED'&&result.state!=='PARTIAL')return Object.freeze({state:result.state,assertCurrent})
 const {files}=result
 if(!Array.isArray(files)||!files.length||new Set(files.map((file:File)=>file.producedFileId)).size!==files.length||
  files.some(({producedFileId,productionRequestRef,fileHash,completedScopeRefs}:File)=>
   !identity(producedFileId)||!identity(productionRequestRef)||!/^[a-f0-9]{64}$/u.test(fileHash)||!completedScopeRefs.length||
   new Set(completedScopeRefs).size!==completedScopeRefs.length||!completedScopeRefs.every(identity)))
  throw Error('BID_PRODUCTION_RECOVERY_RECEIPT')
 const verifiedScope={request:selection,files:Object.freeze(files.map((file:File)=>Object.freeze({...file,
  completedScopeRefs:Object.freeze([...file.completedScopeRefs])}))),
  requiresFileVerification:true as const,assertCurrent}
 if(result.state==='COMPLETED')return Object.freeze({...verifiedScope,state:result.state})
 const {missingScopeRefs}=result
 if(!missingScopeRefs.length||new Set(missingScopeRefs).size!==missingScopeRefs.length||
  missingScopeRefs.some(ref=>!identity(ref)||verifiedScope.files.some(file=>file.completedScopeRefs.includes(ref))))
  throw Error('BID_PRODUCTION_RECOVERY_RECEIPT')
 return Object.freeze({...verifiedScope,state:result.state,missingScopeRefs:Object.freeze([...missingScopeRefs])})
}
