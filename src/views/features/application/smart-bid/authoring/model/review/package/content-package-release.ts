/**
 * @module app:views/features/application/smart-bid/authoring/model/review/package/content-package-release
 * 职责：第50项按当次要求核放行证据，供第51项绑定最终待发包。
 * 边界：放行只针对同一包和选件摘要，不代表渠道接收。
 * AI用途：核对本次选件、批准、签署要求与证据的逐项对应。
 */
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {buildDataViewKey,type DataView} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable} from '../../../../authority/original-registration-view'
import {hasContentScopeCondition,type ContentRevisionReadHost} from '../../content-revision-reader'
/** Identity of the registered original package and its frozen selection. */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 定位本次组包或递交针对的交付包。 */
    packageId:string;
    /** 用于确认交付包内容未变化的摘要。 */
    packageHash:string;
    /** 核对原选择集合与提交时内容是否一致的摘要。 */
    selectionHash:string
  }>
/** Current member comparison from an independently observed final package. */
type PackageProof=Scope&Readonly<{
  /** 核实实际成员是否与锁定范围一致。 */
  membershipMatches:boolean;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 按目标区分选件使用、审定批准及签署三类要求。 */
type Requirement=Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'SELECTION_USE'|'APPROVAL'|'SIGNATURE';
  /** 在当前业务范围内精确定位操作对象。 */
  targetId:string
}>
/** 同一实包与选件下针对特定要求的证据引用及决定。 */
type Evidence=Scope&Requirement&Readonly<{
  /** 定位支撑本次结论的证据材料。 */
  evidenceRef:string;
  /** 标记本次提交或移交是否已被受理。 */
  accepted:boolean;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
const key=({kind,targetId}:Requirement)=>JSON.stringify([kind,targetId])

/** 指定签署对象、签署人及签署位置，防止错用签名。 */
type SignatureTarget=Readonly<{
  /** 在当前业务范围内精确定位操作对象。 */
  targetId:string;
  /** 指向本次签署对应的签署主体。 */
  signerRef:string;
  /** 定位本次核验所关联的原始位置。 */
  positionRef:string
}>
/** 把签署结果与当前包范围和指定签署目标一并核验。 */
type SignatureCheck=Scope&SignatureTarget&Readonly<{
 /** 定位需要核验的签署记录。 */
 signatureRef:string;
   /** 追溯针对原对象进行的核验记录。 */
   verificationRef:string;
   /** 标记目标是否满足本次校验条件。 */
   valid:boolean;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>

const signatureScope=['projectId','packageId','packageHash','selectionHash'] as const
const signatureFields=[...signatureScope,'id','targetId','signerRef','positionRef','verificationRef','valid']

/** 仅核当前包同一查询代次可读的原签署记录。 */
export async function readPackageSignatureChecks(host:ContentRevisionReadHost,pack:Scope,ids:readonly string[]){
 host.assertCurrent()
 if(pack.projectId!==host.projectId||!identity(host.scenarioId)||!ids.every(identity)||new Set(ids).size!==ids.length)
  throw Error('SUBMISSION_PACKAGE_SIGNATURE_SCOPE')
 if(!ids.length)return Object.freeze([])
 const viewKey=buildDataViewKey('SignatureRecord','packageSignatureChecks',host.scenarioId)
 const view=host.runtime.resolveView(viewKey)
 const context={projectId:pack.projectId,packageId:pack.packageId,packageHash:pack.packageHash,selectionHash:pack.selectionHash}
 const valid=(target:DataView)=>target.dataTable?.modelBinding?.modelName==='SignatureRecord'&&
  target.commitMode==='staged'&&target.queryConfig.autoQuery===false&&target.queryConfig.allPages===true&&
  signatureScope.every(field=>hasContentScopeCondition(target,field,{Type:'GetInputParam',ParamName:field}))
 if(!view||!valid(view)||view.hasEditingChanges())throw Error('SUBMISSION_PACKAGE_SIGNATURE_VIEW')
 assertRegistrationViewRefreshable(view,'SUBMISSION_PACKAGE_SIGNATURE_STALE')
 const requested=new Set(ids)
 view.queryContext={...view.queryContext,...context}
 view.filterExpression={logic:'or',filters:[...requested].map(id=>({field:'id',operator:'eq',value:id}))}
 const filter=JSON.stringify(view.filterExpression)
 const assertScope=()=>{
  host.assertCurrent()
  if(host.runtime.resolveView(viewKey)!==view||!valid(view)||view.hasEditingChanges()||view.loadingError||
   signatureScope.some(field=>view.queryContext[field]!==context[field])||JSON.stringify(view.filterExpression)!==filter)
   throw Error('SUBMISSION_PACKAGE_SIGNATURE_STALE')
 }
 await view.refresh()
 assertScope()
 if(!view.isCompleteResult(ids.length))
  throw Error('SUBMISSION_PACKAGE_SIGNATURE_INCOMPLETE')
 const assertResult=view.captureReadResult()
 const checks=view.rows.map((row):SignatureCheck=>{
  const assertRow=view.captureReadRow(row,signatureFields)
  const {id,targetId,signerRef,positionRef,verificationRef,valid:verified}=row
  if(!identity(id)||!requested.delete(id)||!identity(targetId)||!identity(signerRef)||!identity(positionRef)||
   !identity(verificationRef)||typeof verified!=='boolean'||signatureScope.some(field=>row[field]!==context[field]))
   throw Error('SUBMISSION_PACKAGE_SIGNATURE_SCOPE')
  return Object.freeze({...context,targetId,signerRef,positionRef,signatureRef:id,verificationRef,valid:verified,
   assertCurrent:()=>{assertScope();assertResult();assertRow()}})
 })
 if(requested.size)throw Error('SUBMISSION_PACKAGE_SIGNATURE_INCOMPLETE')
 return Object.freeze(checks)
}

/** 动作47逐人逐位置核最终包，缺项保留给放行检查。 */
export function bindPackageSignatureCoverage(pack:Scope&Readonly<{assertCurrent:()=>void}>,
 required:readonly SignatureTarget[],checks:readonly SignatureCheck[]){
 const targets=new Map(required.map(target=>[target.targetId,target]))
 if(targets.size!==required.length||required.some(target=>!Object.values(target).every(identity)))
  throw Error('SUBMISSION_PACKAGE_SIGNATURE_SCOPE')
 const assertCurrent=()=>{pack.assertCurrent();for(const check of checks)check.assertCurrent()}
 assertCurrent()
 const used=new Set<string>()
 const evidence=checks.map(check=>{
  const {targetId,signerRef,positionRef,signatureRef,verificationRef,valid}=check
  const target=targets.get(targetId)
  if(target?.signerRef!==signerRef||target.positionRef!==positionRef||used.has(targetId)||
   check.projectId!==pack.projectId||check.packageId!==pack.packageId||check.packageHash!==pack.packageHash||
   check.selectionHash!==pack.selectionHash||![signatureRef,verificationRef].every(identity)||typeof valid!=='boolean')
   throw Error('SUBMISSION_PACKAGE_SIGNATURE_SCOPE')
  used.add(targetId)
  const {projectId,packageId,packageHash,selectionHash}=pack
  return Object.freeze({projectId,packageId,packageHash,selectionHash,kind:'SIGNATURE' as const,targetId,
   evidenceRef:verificationRef,accepted:valid,assertCurrent})
 })
 return Object.freeze(evidence)
}

/** 成员匹配后仍须验证当次选件适用、批准覆盖及规则要求的签署。 */
export function assessSubmissionPackageRelease(pack:PackageProof,rules:Scope&Readonly<{
 requirements:readonly Requirement[];assertCurrent:()=>void
}>,evidence:readonly Evidence[]){
 const proofs=[...evidence]
 const assertCurrent=()=>{pack.assertCurrent();rules.assertCurrent();for(const proof of proofs)proof.assertCurrent()}
 assertCurrent()
 const {projectId,packageId,packageHash,selectionHash}=pack
 const requirements=new Map(rules.requirements.map(requirement=>[key(requirement),requirement]))
 if(rules.projectId!==projectId||rules.packageId!==packageId||rules.packageHash!==packageHash||
  rules.selectionHash!==selectionHash||requirements.size!==rules.requirements.length||
  !rules.requirements.some(item=>item.kind==='SELECTION_USE')||!rules.requirements.some(item=>item.kind==='APPROVAL')||
  rules.requirements.some(({kind,targetId})=>!['SELECTION_USE','APPROVAL','SIGNATURE'].includes(kind)||!identity(targetId)))
  throw Error('SUBMISSION_PACKAGE_RELEASE_SCOPE')
 const matched=new Map<string,Evidence>()
 for(const proof of proofs){
  const id=key(proof)
  if(proof.projectId!==projectId||proof.packageId!==packageId||proof.packageHash!==packageHash||
   proof.selectionHash!==selectionHash||!requirements.has(id)||matched.has(id)||!identity(proof.evidenceRef))
   throw Error('SUBMISSION_PACKAGE_RELEASE_SCOPE')
  matched.set(id,proof)
 }
 const decisions=Object.freeze(rules.requirements.map(requirement=>{
  const proof=matched.get(key(requirement))
  return Object.freeze({...requirement,evidenceRef:proof?.evidenceRef??null,accepted:proof?.accepted===true})
 }))
 return Object.freeze({
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId,
     /** 定位本次组包或递交针对的交付包。 */
     packageId,
     /** 用于确认交付包内容未变化的摘要。 */
     packageHash,
     /** 核对原选择集合与提交时内容是否一致的摘要。 */
     selectionHash,
     /** 保留本轮判断依赖的正式决定。 */
     decisions,
  /** 本次核对要求交付的成果对象。 */
  deliverable:pack.membershipMatches&&decisions.every(item=>item.accepted),
    /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
    assertCurrent})
}
