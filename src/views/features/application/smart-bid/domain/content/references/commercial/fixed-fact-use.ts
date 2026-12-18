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
type Target=Readonly<{projectId:string;baselineId:string;factId:string;version:number;scopeRef:unknown;purposeRef:string;useAt:number}>
/** 确认事实原件或用途决定仍然有效的检查。 */
type Proof=Readonly<{assertCurrent:()=>void}>
/** 基线选定的原事实版本及其决定引用。 */
type FixedFact=Pick<Target,'projectId'|'baselineId'|'factId'|'version'|'scopeRef'>&Proof&Readonly<{decisionRefs:readonly unknown[]}>
/** 同一目标在本次用途和时点的准用核验结果。 */
type UseCheck=Target&Proof&Readonly<{
 useCheckRef:string;state:'USABLE'|'RESTRICTED'|'PENDING';decisionRefs:readonly unknown[]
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
