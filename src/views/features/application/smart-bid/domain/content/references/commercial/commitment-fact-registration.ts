/**
 * @module app:views/features/application/smart-bid/domain/content/references/commercial/commitment-fact-registration
 * 职责：动作30固定待追加请求，并按原请求核对版本登记结果。
 * 边界：只准备请求和核对历史结果，查空保持未知，不重复登记。
 * AI用途：固定原请求摘要并对账所有登记事实，回执变化后重新核验。
 */
import type {prepareApprovedCommitmentFacts} from './commitment-approval-coverage'
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../../revision-snapshot-hash'

/** 从已核承诺字段生成的待追加事实与来源检查。 */
type Prepared=ReturnType<typeof prepareApprovedCommitmentFacts>
/** 以项目、原请求键和摘要唯一定位一批承诺事实。 */
type Request=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
  /** 用于关联本次请求、回执和独立复核的正式键。 */
  requestKey:string;
  /** 用于确认核验对象与原请求内容一致的摘要。 */
  requestDigest:string
}>
/** 原登记返回的全量版本、未生效终结依据或未知状态。 */
type AuthorityResult=Readonly<{
  /** 本次需要与回执逐项配对的原请求。 */
  request:Request;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'REGISTERED';versions:ReadonlyArray<Readonly<{key:string;id:string;version:number}>>}>|
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'NOT_EFFECTIVE';terminalRef:string}>|Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'UNKNOWN'
 }>
)

/** 请求摘要独立于字段输入顺序，覆盖项目、事实正文与全部来源。 */
export async function prepareCommitmentFactRegistration(prepared:Prepared,requestKey:string){
 prepared.assertCurrent()
 const projectId=prepared.facts[0]?.projectId
 if(!identity(projectId)||!identity(requestKey)||prepared.facts.some(fact=>fact.projectId!==projectId))
  throw Error('BID_FACT_REGISTRATION_SCOPE')
 const ordered=()=>[...prepared.facts].sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0)
 const facts=Object.freeze(ordered())
 const factKeys=Object.freeze(facts.map(item=>item.key))
 if(!factKeys.every(identity)||new Set(factKeys).size!==factKeys.length)throw Error('BID_FACT_REGISTRATION_SCOPE')
 const payload=canonicalSnapshotValue({projectId,requestKey,facts})
 const assertCurrent=()=>{
  prepared.assertCurrent()
  const current=ordered()
  if(current.length!==facts.length||current.some((item,index)=>item!==facts[index])||
   canonicalSnapshotValue({projectId,requestKey,facts})!==payload)throw Error('BID_FACT_REGISTRATION_SCOPE')
 }
 const requestDigest=await hashCanonicalSnapshotText(payload)
 assertCurrent()
 return Object.freeze({request:Object.freeze({projectId,requestKey,requestDigest}),facts,factKeys,assertCurrent})
}

/** 原回执缺失保持未知；完整回执须对应全部事实键。 */
export async function recoverCommitmentFactRegistration(
 originalRequest:Readonly<{request:Request;factKeys:readonly string[]}>,
 source:Readonly<{lookup:(request:Request)=>Promise<AuthorityResult|undefined>;assertCurrent:()=>void}>,
){
 const request=Object.freeze({...originalRequest.request})
 const expected=new Set(originalRequest.factKeys),ids=new Set<string>()
 if(!identity(request.projectId)||!identity(request.requestKey)||typeof request.requestDigest!=='string'||!/^[a-f0-9]{64}$/u.test(request.requestDigest)||
  !expected.size||expected.size!==originalRequest.factKeys.length||![...expected].every(identity))
  throw Error('BID_FACT_REGISTRATION_REQUEST')
 source.assertCurrent()
 const original=await source.lookup(request)
 const matches=(value:Request)=>value.projectId===request.projectId&&value.requestKey===request.requestKey&&
  value.requestDigest===request.requestDigest
 const state=original?.state
 if(original&&!['REGISTERED','NOT_EFFECTIVE','UNKNOWN'].includes(original.state))throw Error('BID_FACT_REGISTRATION_RESULT')
 const terminalRef=original?.state==='NOT_EFFECTIVE'?original.terminalRef:undefined
 const assertCurrent=()=>{
  source.assertCurrent();original?.assertCurrent()
  const keys=new Set(originalRequest.factKeys)
  if(!matches(originalRequest.request)||originalRequest.factKeys.length!==expected.size||keys.size!==expected.size||
   [...expected].some(key=>!keys.has(key))||(original&&!matches(original.request)))throw Error('BID_FACT_REGISTRATION_REQUEST')
  if(original?.state!==state||(original?.state==='NOT_EFFECTIVE'&&original.terminalRef!==terminalRef))
   throw Error('BID_FACT_REGISTRATION_RESULT')
 }
 assertCurrent()
 if(!original||original.state==='UNKNOWN')return Object.freeze({state:'UNKNOWN' as const,assertCurrent})
 if(original.state==='NOT_EFFECTIVE'){
  if(!identity(original.terminalRef))throw Error('BID_FACT_REGISTRATION_RESULT')
  return Object.freeze({state:original.state,terminalRef:original.terminalRef,assertCurrent})
 }

 const remaining=new Set(expected)
 const versions=original.versions.map(item=>{
  const {key,id,version}=item
  if(!remaining.delete(key)||!identity(id)||ids.has(id)||!Number.isSafeInteger(version)||version<0)
   throw Error('BID_FACT_REGISTRATION_RESULT')
  ids.add(id)
  return Object.freeze({key,id,version})
 })
 if(remaining.size||versions.length!==expected.size)throw Error('BID_FACT_REGISTRATION_RESULT')
 const assertVersions=()=>{
  assertCurrent()
  if(original.versions.length!==versions.length||versions.some(({key,id,version},index)=>{
   const current=original.versions[index]
   return current?.key!==key||current.id!==id||current.version!==version
  }))throw Error('BID_FACT_REGISTRATION_RESULT')
 }
 assertVersions()
 return Object.freeze({state:original.state,versions:Object.freeze(versions),assertCurrent:assertVersions})
}
