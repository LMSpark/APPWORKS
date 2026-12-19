/**
 * @module app:views/features/application/smart-bid/domain/content/references/commercial/bid-security-review
 * 职责：动作26按本标担保条款及截至所问时点的凭据核办理进度。
 * 边界：只核原条款和已知凭据，申请不能替代实际到账或关联。
 * AI用途：按责任方、要求版本和所问时点核对免除条件或担保进度。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 复核担保条款和办理凭据的原次有效性检查。 */
type Proof=Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 以标段范围、要求版本和责任方限定担保核验对象。 */
type Scope=Readonly<{
  /** 指向原操作允许覆盖的范围。 */
  scopeRef:string;
  /** 本次应答所引用的要求版本。 */
  requirementVersion:string;
  /** 指向承担该项义务的责任主体。 */
  liablePartyRef:string
}>
/** 分别记录开立、收到、关联或移交所需的办理节点。 */
type Milestone='ISSUED'|'RECEIVED'|'LINKED'|'HANDED_OVER'
/** 以最小货币单位的整数字符串和币种共同表示金额。 */
type Money=Readonly<{
  /** 按币种最小计量单位保存的金额。 */
  minorUnits:string;
  /** 确定金额计量所用的币种。 */
  currency:string
}>
/** 原担保条款给出的免除、条件免除或实际办理要求。 */
type Requirement=Scope&Proof&Readonly<{
  /** 定位原始材料中对应的条款。 */
  clauseRef:string
}>&(
 Readonly<{
   /** 区分本次判断所依据的业务对象类型。 */
   kind:'EXEMPT'
 }>|
 Readonly<{
   /** 区分本次判断所依据的业务对象类型。 */
   kind:'CONDITIONAL_EXEMPT';conditionRefs:readonly string[]}>|
 Readonly<{
   /** 区分本次判断所依据的业务对象类型。 */
   kind:'REQUIRED';methodRef:string;milestones:readonly Milestone[];deadline:number;amount?:Money}>
)
/** 按实际生效及获知时刻核验的免除证明或办理凭据。 */
type Receipt=Scope&Proof&Readonly<{
  /** 关联本次提交取得的正式回执。 */
  receiptRef:string;
  /** 标识该记录实际开始生效的时点。 */
  effectiveAt:number;
  /** 记录该事实何时已知，独立于业务生效时间。 */
  knownAt:number
}>&(
 Readonly<{
   /** 区分本次判断所依据的业务对象类型。 */
   kind:'EXEMPTION_PROOF';conditionRef:string}>|
 Readonly<{
   /** 区分本次判断所依据的业务对象类型。 */
   kind:Milestone|'REQUESTED';methodRef:string;amount?:Money}>
)

function validAmount(amount:Money){
 return identity(amount.currency)&&/^\d+$/u.test(amount.minorUnits)
}

/** 仅从同标、同要求版、同承担方的原凭据确认适用阶段。 */
export function reviewBidSecurity(requirement:Requirement,input:Readonly<{asOf:number;receipts:readonly Receipt[]}>){
 const {scopeRef,requirementVersion,liablePartyRef,clauseRef}=requirement
 const receipts=[...input.receipts]
 const assertCurrent=()=>{requirement.assertCurrent();for(const receipt of receipts)receipt.assertCurrent()}
 assertCurrent()
 if(![scopeRef,requirementVersion,liablePartyRef,clauseRef].every(identity)||!Number.isSafeInteger(input.asOf))
  throw Error('BID_SECURITY_SCOPE')
 const receiptRefs=new Set<string>()
 for(const item of receipts){
  if(item.scopeRef!==scopeRef||item.requirementVersion!==requirementVersion||item.liablePartyRef!==liablePartyRef||
   !identity(item.receiptRef)||receiptRefs.has(item.receiptRef)||!Number.isSafeInteger(item.effectiveAt)||
   !Number.isSafeInteger(item.knownAt))throw Error('BID_SECURITY_RECEIPT_SCOPE')
  receiptRefs.add(item.receiptRef)
 }
 const available=receipts.filter(item=>item.effectiveAt<=input.asOf&&item.knownAt<=input.asOf)
 const proofRefs:string[]=[]
 let requested=false
 const required=requirement.kind==='EXEMPT'?[]:requirement.kind==='CONDITIONAL_EXEMPT'?
  requirement.conditionRefs:requirement.milestones
 if(new Set(required).size!==required.length||!required.every(identity)||
  (requirement.kind!=='EXEMPT'&&!required.length)||
  (requirement.kind==='REQUIRED'&&(!identity(requirement.methodRef)||!Number.isSafeInteger(requirement.deadline)||
   (requirement.amount!==undefined&&!validAmount(requirement.amount)))))throw Error('BID_SECURITY_REQUIREMENT')
 const verified=new Set<string>()
 for(const item of available){
  if(requirement.kind==='CONDITIONAL_EXEMPT'&&item.kind==='EXEMPTION_PROOF'&&required.includes(item.conditionRef)){
   verified.add(item.conditionRef)
   proofRefs.push(item.receiptRef)
  }
  if(requirement.kind==='REQUIRED'&&item.kind!=='EXEMPTION_PROOF'&&item.methodRef===requirement.methodRef){
   if(item.kind==='REQUESTED')requested=true
   else if(requirement.milestones.includes(item.kind)&&item.effectiveAt<=requirement.deadline){
    const expected=requirement.amount
    if(expected&&(item.kind==='ISSUED'||item.kind==='RECEIVED')&&
     (!item.amount||!validAmount(item.amount)||item.amount.currency!==expected.currency||
      BigInt(item.amount.minorUnits)<BigInt(expected.minorUnits)))continue
    verified.add(item.kind)
    proofRefs.push(item.receiptRef)
   }
  }
 }
 const pending=Object.freeze(required.filter(item=>!verified.has(item)))
 const state=pending.length?'PENDING':requirement.kind==='REQUIRED'?'VERIFIED':'EXEMPT'
 return Object.freeze({state,scopeRef,requirementVersion,liablePartyRef,clauseRef,requested,pending,
  proofRefs:Object.freeze(proofRefs.sort()),assertCurrent})
}

/** 交付冻结仅在本批要求担保时调用；固定原条款及全部已核凭据引用。 */
export function readBidSecurityFreezeEvidence(scope:Scope,result:ReturnType<typeof reviewBidSecurity>){
 result.assertCurrent()
 if(result.scopeRef!==scope.scopeRef||result.requirementVersion!==scope.requirementVersion||
  result.liablePartyRef!==scope.liablePartyRef)throw Error('BID_SECURITY_FREEZE_SCOPE')
 if(result.state==='PENDING')return Object.freeze({ready:false as const,pending:result.pending,assertCurrent:result.assertCurrent})
 return Object.freeze({ready:true as const,checkedStateRefs:Object.freeze([...new Set([result.clauseRef,...result.proofRefs])]),
  assertCurrent:result.assertCurrent})
}
