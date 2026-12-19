/**
 * @module app:views/features/application/smart-bid/domain/content/review/production/production-output-registration
 * 职责：动作41核验工具导出实件，固定原制作及输出的待登记数据。
 * 边界：只核原请求与授权重开的同版文件，登记结果另行回读。
 * AI用途：对照输出回执、资源版本和实件摘要准备登记。
 */
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'
import {captureOutputBytes} from './verified-output-bytes'
import type {prepareProductionRequest} from './production-request'

/** 经原修订与附件核验的制作输入及有效性检查。 */
type Prepared=Awaited<ReturnType<typeof prepareProductionRequest>>
/** 工具输出必须匹配的文档修订、请求键及输入摘要。 */
type Origin=Pick<Prepared['request'],'projectId'|'documentId'|'revisionId'|'requestKey'|'inputDigest'>
/** 原制作记录关联的输出、资源版本与文件摘要。 */
type ExportReceipt=Origin&Readonly<{
 /** 追溯该文件对应的原始制作请求。 */
 productionRequestRef:string;
   /** 指向本次执行实际产出的结果。 */
   outputRef:string;
   /** 标识所引用资源的具体版本，禁止按名称代换。 */
   resourceVersionId:string;
   /** 核对目标文件内容是否发生变化的摘要。 */
   fileHash:string
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
}>
const scope=['projectId','documentId','revisionId','requestKey','inputDigest'] as const

/** 按制作凭据重开指定资源版本，核对实件字节后才交待登记数据。 */
export async function prepareExportRegistration(prepared:Prepared,receipt:ExportReceipt,reopen:(version:Readonly<{
 projectId:string;resourceVersionId:string
}>)=>Promise<Readonly<{projectId:string;resourceVersionId:string;bytes:ArrayBuffer;assertCurrent:()=>void}>>){
 const {request}=prepared
 const {productionRequestRef,outputRef,resourceVersionId,fileHash}=receipt
 const assertOrigin=()=>{
  prepared.assertCurrent()
  receipt.assertCurrent()
  if(scope.some(key=>receipt[key]!==request[key])||receipt.productionRequestRef!==productionRequestRef||
   receipt.outputRef!==outputRef||receipt.resourceVersionId!==resourceVersionId||receipt.fileHash!==fileHash)
   throw Error('BID_EXPORT_REGISTRATION_SCOPE')
 }
 assertOrigin()
 if(![productionRequestRef,outputRef,resourceVersionId].every(identity)||!/^[a-f0-9]{64}$/u.test(fileHash))
  throw Error('BID_EXPORT_REGISTRATION_SCOPE')
 const resource=await reopen(Object.freeze({projectId:request.projectId,resourceVersionId}))
 const assertResource=()=>{
  assertOrigin()
  resource.assertCurrent()
  if(resource.projectId!==request.projectId||resource.resourceVersionId!==resourceVersionId)
   throw Error('BID_EXPORT_REGISTRATION_RESOURCE')
 }
 const assertCurrent=await captureOutputBytes(resource,fileHash,{assertResource,error:'BID_EXPORT_REGISTRATION_HASH'})
 const {projectId,documentId,revisionId,requestKey,inputDigest,templateVersionRef,ruleVersionRef,formVersionRef}=request
 return Object.freeze({record:Object.freeze({projectId,documentId,revisionId,requestKey,inputDigest,productionRequestRef,
  outputRef,resourceVersionId,fileHash,templateVersionRef,ruleVersionRef,formVersionRef}),assertCurrent})
}
