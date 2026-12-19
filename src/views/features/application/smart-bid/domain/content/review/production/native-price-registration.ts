/**
 * @module app:views/features/application/smart-bid/domain/content/review/production/native-price-registration
 * 职责：动作41按商务原导入及批准明细准备原生计价件登记。
 * 边界：原始导入、同版复算和原批准须同时可核。
 * AI用途：按原生计价文件版本查验复算明细和批准依据。
 */
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'
import {captureOutputBytes} from './verified-output-bytes'
import {matchApprovedPriceDetail} from '../../references/commercial/price-sheet-recalculation'

/** 原生计价件的导入记录、计价范围、版本和资源摘要。 */
type NativeImport=Readonly<{
 /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
 projectId:string;
   /** 指向原操作允许覆盖的范围。 */
   scopeRef:string;
   /** 固定本次核查所采用的报价版本。 */
   pricingVersion:string;
   /** 定位形成当前数据的原始导入记录。 */
   importRef:string;
   /** 标识所引用资源的具体版本，禁止按名称代换。 */
   resourceVersionId:string
 /** 核对目标文件内容是否发生变化的摘要。 */
 fileHash:string;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>

/** 企业获准件以原导入、同计价版复算及批准为依据。 */
export async function prepareNativePriceRegistration(source:NativeImport,basis:Readonly<{
 approval:Parameters<typeof matchApprovedPriceDetail>[0];calculation:Parameters<typeof matchApprovedPriceDetail>[1]
 open:(input:Readonly<{
 projectId:string;resourceVersionId:string
 }>)=>Promise<Readonly<{projectId:string;resourceVersionId:string;bytes:ArrayBuffer;assertCurrent:()=>void}>>
}>){
 const {projectId,scopeRef,pricingVersion,importRef,resourceVersionId,fileHash}=source
 const {approval,calculation,open}=basis
 const origin={projectId,scopeRef,pricingVersion,importRef,resourceVersionId,fileHash}
 const assertOrigin=()=>{
  source.assertCurrent()
  if(basis.approval!==approval||basis.calculation!==calculation||basis.open!==open||source.projectId!==projectId||source.scopeRef!==scopeRef||source.pricingVersion!==pricingVersion||
   source.importRef!==importRef||source.resourceVersionId!==resourceVersionId||source.fileHash!==fileHash||
   approval.scopeRef!==scopeRef||approval.pricingVersion!==pricingVersion)
   throw Error('BID_NATIVE_PRICE_REGISTRATION_SCOPE')
 }
 assertOrigin()
 if(![projectId,scopeRef,pricingVersion,importRef,resourceVersionId].every(identity)||!/^[a-f0-9]{64}$/u.test(fileHash))
  throw Error('BID_NATIVE_PRICE_REGISTRATION_SCOPE')
 const approved=matchApprovedPriceDetail(approval,calculation)
 if(!approved.matchesApproval)throw Error('BID_NATIVE_PRICE_REGISTRATION_APPROVAL')
 const resource=await open(Object.freeze({projectId,resourceVersionId}))
 const assertResource=()=>{
  assertOrigin()
  approved.assertCurrent()
  resource.assertCurrent()
  if(resource.projectId!==projectId||resource.resourceVersionId!==resourceVersionId)
   throw Error('BID_NATIVE_PRICE_REGISTRATION_RESOURCE')
 }
 const assertCurrent=await captureOutputBytes(resource,fileHash,{assertResource,error:'BID_NATIVE_PRICE_REGISTRATION_HASH'})
 return Object.freeze({record:Object.freeze({...origin,approvalRef:approved.approvalRef,
  approvalVersion:approved.version,detailRef:approved.detailRef}),assertCurrent})
}
