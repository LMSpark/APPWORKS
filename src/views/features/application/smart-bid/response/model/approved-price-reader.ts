/**
 * @module app:views/features/application/smart-bid/response/model/approved-price-reader
 * 职责：从命名视图读取原批准版，并将同次读取证明交动作29。
 * 边界：原批准、用途许可和计价明细分别核验，缺证时不推断准用。
 * AI用途：按范围、批准号和版本追踪批准行及其准用证据。
 */
import {reviewApprovedPrice} from '@/views/features/application/smart-bid/domain/content/references/commercial/approved-price-review'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable,originalRegistrationView,readOriginalRegistrationView} from '../../authority/original-registration-view'
import {readRegisteredApprovedPriceDetail} from './price-sheet-reader'

const model='ApprovedPrice',viewName='selectedApprovedPrice'
const keys=['scopeRef','approvalRef','version'] as const
const fields=['approverRef','value','unit','detailRef','pricingVersion','rateOnly'] as const
/**
 * 本次批准价的范围、批准版本、用途和费率要求。
 * @property purposeRef 指向明确登记的业务用途。
 * @property rateOnly 标记该报价是否仅按费率表达。
 */
type ReviewInput=Parameters<typeof reviewApprovedPrice>[0]
/**
 * 核验批准价所需的原批准、明细、用途及问题记录。
 * @property approval 本次处理采用的原始审批结论。
 * @property detail 供核对本项业务结论的具体明细。
 * @property use 本次需要核验的实际用途或使用记录。
 * @property findings 记录待整改或进一步核对的问题。
 */
type ReviewSource=Parameters<typeof reviewApprovedPrice>[1]
/**
 * 由外部责任方提供的用途与问题证据，原批准和明细由本次视图读取。
 * @property findings 由复核方提供的报价问题，用于判定是否仍有事项阻止使用。
 * @property use 本次调用声明的报价用途，需与原批准范围逐项核对。
 */
type ReviewEvidence=Omit<ReviewSource,'approval'|'detail'>

/** 查询指定业务范围及批准版，禁止默认使用最新批准。 */
export function approvedPriceReadView(primaryKey:string){
 return originalRegistrationView(primaryKey,keys,fields)
}

/** scopeRef 由已核编制范围提供；用途和复算从各自责任域读取。 */
export async function readRegisteredApprovedPrice(
 host:Parameters<typeof readOriginalRegistrationView>[0]&Readonly<{scopeRef:string}>,
 target:Omit<ReviewInput,'scopeRef'>,
 readEvidence:(request:ReviewInput,approval:NonNullable<ReviewSource['approval']>)=>Promise<ReviewEvidence>,
){
 const {approvalRef,version,purposeRef,rateOnly}=target
 const request=Object.freeze({scopeRef:host.scopeRef,approvalRef,version,purposeRef,rateOnly})
 if(![host.scopeRef,approvalRef,version,purposeRef].every(identity)||typeof rateOnly!=='boolean')
  throw Error('BID_APPROVED_PRICE_SCOPE')
 const sheetView=host.runtime.resolveView(buildDataViewKey('PriceSheet','selectedPriceSheet',host.scenarioId))
 if(sheetView)assertRegistrationViewRefreshable(sheetView,'BID_PRICE_SHEET_EVIDENCE')
 const original=await readOriginalRegistrationView(host,{model,viewName},{scopeRef:host.scopeRef,approvalRef,version})
 const {row}=original
 if(!row)return reviewApprovedPrice(request,{assertCurrent:original.assertCurrent})
 const assertOriginal=original.captureFields(fields)
 assertOriginal()
 const {approverRef,value,unit,detailRef,pricingVersion,rateOnly:originalRateOnly}=row
 if(!identity(approverRef)||typeof value!=='string'||!identity(unit)||(detailRef!==null&&!identity(detailRef))||
  (detailRef!==null?!identity(pricingVersion):pricingVersion!==null)||
  typeof originalRateOnly!=='boolean')throw Error('BID_APPROVED_PRICE_EVIDENCE')
 const approval=Object.freeze({scopeRef:request.scopeRef,approvalRef,version,
  approverRef,value,unit,detailRef,rateOnly:originalRateOnly,assertCurrent:assertOriginal})
 let evidence:ReviewEvidence|undefined
 try{
  evidence=await readEvidence(request,approval)
 }catch{
  // 准用证据缺失时只保留原批准，不推导本次准用。
  assertOriginal()
 }
 assertOriginal()
 let detailRead:Awaited<ReturnType<typeof readRegisteredApprovedPriceDetail>>|undefined
 if(identity(detailRef)&&identity(pricingVersion)){
  try{
   detailRead=await readRegisteredApprovedPriceDetail(host,{...approval,detailRef,pricingVersion})
  }catch{
   // 原批准仍可读时，仅将复算依据留待核实。
   assertOriginal()
  }
 }
 const assertCurrent=()=>{
  assertOriginal()
  evidence?.assertCurrent()
  detailRead?.assertCurrent()
  if(evidence?.use!==use||evidence?.findings!==findings)throw Error('BID_APPROVED_PRICE_STALE')
 }
 const detail=detailRead?.state==='READ'?detailRead.detail:undefined
 const use=evidence?.use,findings=evidence?.findings
 return reviewApprovedPrice(request,{approval,assertCurrent,...(detail?{detail}:{}),...(use?{use}:{}),...(findings?{findings}:{})})
}
