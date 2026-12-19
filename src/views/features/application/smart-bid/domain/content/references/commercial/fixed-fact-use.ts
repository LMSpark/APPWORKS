/**
 * @module app:views/features/application/smart-bid/domain/content/references/commercial/fixed-fact-use
 * 职责：动作31保留原事实版本，独立核该版在目标用途和时点的准用证据。
 * 边界：原事实版本与当前用途许可分别取证，不自动改用新版。
 * AI用途：按固定版本和用途时点检查当前证据，区分历史依据与本次许可。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'
import {canonicalSnapshotValue} from '../../revision-snapshot-hash'
import {isRecord} from '@spark-appworks/spark-utils'

/** 按项目、基线、原事实版本及用途时点限定本次核验。 */
type Target=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 锁定本次引用、比较和审查所依据的业务基线。 */
    baselineId:string;
    /** 在指定基线内定位被引用的事实。 */
    factId:string;
    /** 与对象身份配对使用的版本值，核对时保持原版本。 */
    version:number;
    /** 指向原操作允许覆盖的范围。 */
    scopeRef:unknown;
    /** 指向明确登记的业务用途。 */
    purposeRef:string;
    /** 核对适用条件所依据的使用时点。 */
    useAt:number
  }>
/** 确认事实原件或用途决定仍然有效的检查。 */
type Proof=Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 基线选定的原事实版本及其决定引用。 */
type FixedFact=Pick<Target,'projectId'|'baselineId'|'factId'|'version'|'scopeRef'>&Proof&Readonly<{
  /** 共同支持本次结论的决定记录。 */
  decisionRefs:readonly unknown[]
}>
/** 同一目标在本次用途和时点的准用核验结果。 */
type UseCheck=Target&Proof&Readonly<{
 /** 追溯本次使用条件的核验结论。 */
 useCheckRef:string;
   /** 本次业务处理所处的阶段。 */
   state:'USABLE'|'RESTRICTED'|'PENDING';
   /** 共同支持本次结论的决定记录。 */
   decisionRefs:readonly unknown[]
}>
const fixedFields=['projectId','baselineId','factId','version'] as const
const useFields=[...fixedFields,'purposeRef','useAt'] as const

function decisionKey(ref:unknown):string{
 if(identity(ref))return canonicalSnapshotValue(ref)
 if(isRecord(ref)&&identity(ref['id'])){
  const version=ref['version']
  if(identity(version)||(typeof version==='number'&&Number.isSafeInteger(version)&&version>=0))
   return canonicalSnapshotValue(ref)
 }
 throw Error('BID_FACT_USE_DECISION_REF')
}

/** 调用方从目标修订的固定基线取事实，准用证明由原业务责任域出具。 */
export function checkFixedFactUse(target:Target,fact:FixedFact,check?:UseCheck){
 const {projectId,baselineId,factId,version,scopeRef,purposeRef,useAt}=target
 const assertCurrent=()=>{fact.assertCurrent();check?.assertCurrent()}
 assertCurrent()
 if(![projectId,baselineId,factId,purposeRef].every(identity)||(!identity(scopeRef)&&!isRecord(scopeRef))||
  !Number.isSafeInteger(version)||version<0||
  !Number.isSafeInteger(useAt))throw Error('BID_FACT_USE_SCOPE')
 const factDecisions=new Set(fact.decisionRefs.map(decisionKey))
 const fixedScope={projectId,baselineId,factId,version,scopeRef}
 const scope=canonicalSnapshotValue(scopeRef)
 if(fixedFields.some(key=>fact[key]!==target[key])||canonicalSnapshotValue(fact.scopeRef)!==scope)
  throw Error('BID_FACT_USE_SCOPE')
 const useScope={...fixedScope,purposeRef,useAt}
 if(check){
  const checkedDecisions=new Set(check.decisionRefs.map(decisionKey))
  if(useFields.some(key=>check[key]!==target[key])||canonicalSnapshotValue(check.scopeRef)!==scope||
   !identity(check.useCheckRef)||!['USABLE','RESTRICTED','PENDING'].includes(check.state)||
   checkedDecisions.size!==check.decisionRefs.length||checkedDecisions.size!==factDecisions.size||
   [...factDecisions].some(ref=>!checkedDecisions.has(ref)))throw Error('BID_FACT_USE_EVIDENCE')
 }
 return Object.freeze({...useScope,state:check?.state??'PENDING',useCheckRef:check?.useCheckRef??null,assertCurrent})
}
