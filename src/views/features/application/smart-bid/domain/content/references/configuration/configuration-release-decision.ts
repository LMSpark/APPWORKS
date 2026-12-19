/**
 * @module app:views/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision
 * 职责：第60、61项固定配置启停决定和预期指针。
 * 边界：准备请求只固定决定和提交依据，指针并发更新由正式服务核验。
 * AI用途：按作用域优先序选择配置，启用核编审证明，停用核原版与生效时刻。
 */
import {readDecisionTime} from '../../decision-time'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../../revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 按配置种类、业务键及适用范围定位一个配置指针。 */
type Scope=Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:string;
  /** 在本次操作范围内匹配业务对象的键。 */
  key:string;
  /** 在原登记中定位适用范围的标识。 */
  scopeId:string
}>
/** 不可变配置版本的编号及其内容摘要。 */
type Version=Readonly<{
  /** 定位原始对象的特定版本。 */
  versionId:string;
  /** 核对目标内容是否与原记录一致的摘要。 */
  digest:string
}>
/** 启用决定提供候选编审证明，停用决定提供原版、范围和生效时刻。 */
type Decision=Scope&Readonly<{
  /** 定位本次操作所依据的正式决定。 */
  decisionRef:string;
  /** 指向应独立核验的授权依据，仅持有引用不能放行。 */
  authorityRef:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 本次明确要求执行的业务动作。 */
   action:'ENABLE';candidate:Version;typeCheckRef:string;closureCheckRef:string;reviewRef:string}>|
 Readonly<{
   /** 本次明确要求执行的业务动作。 */
   action:'DISABLE';original:Version;effectiveAt:string;stopScope:'NEW_SELECTION'|'UNEXECUTED'}>
)
const digest=(value:string)=>/^[a-f0-9]{64}$/u.test(value)

/** 按授权查询给出的作用域顺序选用，显式停用阻止继承。 */
export function resolveActiveConfiguration(scope:Pick<Scope,'kind'|'key'>,source:Readonly<{
 scopeIds:readonly string[]
 pointers:ReadonlyArray<Scope&Readonly<{pointerVersion:string;state:'DISABLED'}|{pointerVersion:string;state:'ACTIVE';version:Version}>>
 assertCurrent:()=>void
}>){
 source.assertCurrent()
 const scopeIds=[...source.scopeIds],scopes=new Set(scopeIds),byScope=new Map<string,(typeof source.pointers)[number]>()
 const error='CONFIGURATION_POINTER_SCOPE'
 const capture=()=>canonicalSnapshotValue([scope.kind,scope.key,source.scopeIds,source.pointers.map(pointer=>[
  pointer.kind,pointer.key,pointer.scopeId,pointer.pointerVersion,pointer.state,
  pointer.state==='ACTIVE'?[pointer.version.versionId,pointer.version.digest]:null,
 ])])
 const original=capture()
 const assertCurrent=()=>{
  source.assertCurrent()
  if(capture()!==original)throw Error(error)
 }
 if(![scope.kind,scope.key,...scopeIds].every(identity)||scopeIds.length!==scopes.size)throw Error(error)
 for(const pointer of source.pointers){
  if(pointer.kind!==scope.kind||pointer.key!==scope.key||!scopes.has(pointer.scopeId)||
   !identity(pointer.pointerVersion)||byScope.has(pointer.scopeId)||
   !['ACTIVE','DISABLED'].includes(pointer.state)||
   pointer.state==='ACTIVE'&&(!identity(pointer.version.versionId)||!digest(pointer.version.digest)))throw Error(error)
  byScope.set(pointer.scopeId,pointer)
 }
 for(const scopeId of scopeIds){
  const pointer=byScope.get(scopeId)
  if(pointer)return Object.freeze({...pointer,...(pointer.state==='ACTIVE'?{version:Object.freeze({...pointer.version})}:{}),
   assertCurrent})
 }
 return Object.freeze({state:'MISSING' as const,assertCurrent})
}

/** 预备同次提交的期望指针，权威保存负责比较更新和固定原结果。 */
export async function prepareConfigurationRelease(scope:Scope,input:Readonly<{
 requestKey:string;expectedPointerVersion:string|null
}>,decision:Decision){
 decision.assertCurrent()
 const {kind,key,scopeId}=scope
 const {requestKey,expectedPointerVersion}=input,{action,decisionRef,authorityRef}=decision
 if(!['ENABLE','DISABLE'].includes(action)||![kind,key,scopeId,requestKey,decisionRef,authorityRef].every(identity)||scopeId!==decision.scopeId||
  kind!==decision.kind||key!==decision.key||expectedPointerVersion!==null&&!identity(expectedPointerVersion))
  throw Error('CONFIGURATION_RELEASE_SCOPE')
 const version=action==='ENABLE'?decision.candidate:decision.original
 if(!identity(version.versionId)||!digest(version.digest))throw Error('CONFIGURATION_RELEASE_VERSION')
 if(action==='ENABLE'&&![decision.typeCheckRef,decision.closureCheckRef,decision.reviewRef].every(identity))
  throw Error('CONFIGURATION_RELEASE_EVIDENCE')
 if(action==='DISABLE'&&(expectedPointerVersion===null||readDecisionTime(decision.effectiveAt)===undefined||
  !['NEW_SELECTION','UNEXECUTED'].includes(decision.stopScope)))
  throw Error('CONFIGURATION_RELEASE_EVIDENCE')
 const change=action==='ENABLE'?{targetState:'ENABLED' as const,typeCheckRef:decision.typeCheckRef,
  closureCheckRef:decision.closureCheckRef,reviewRef:decision.reviewRef}:
  {targetState:'DISABLED' as const,effectiveAt:decision.effectiveAt,stopScope:decision.stopScope}
 const record=Object.freeze({kind,key,scopeId,requestKey,expectedPointerVersion,action,decisionRef,authorityRef,
  version:Object.freeze({versionId:version.versionId,digest:version.digest}),...change})
 const requestDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.configuration-release/1',record]))
 decision.assertCurrent()
 return Object.freeze({
   /** 本次决策所依据的原始业务记录。 */
   record,
   /** 用于确认核验对象与原请求内容一致的摘要。 */
   requestDigest,
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>decision.assertCurrent()})
}
