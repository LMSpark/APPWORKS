/**
 * @module app:views/features/application/smart-bid/domain/content/references/response/qualification-review
 * 职责：动作35对已选合法路径逐项核资格依据。
 * 边界：仅核当前主体选定的资格路径。
 * AI用途：定位缺少可用证据的资格条件。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 资格审查的主体、要求版、分工和判定时点。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 锁定本次引用、比较和审查所依据的业务基线。 */
    baselineId:string;
    /** 本次应答所引用的要求版本。 */
    requirementVersion:string;
    /** 关联本次任务的正式分派记录。 */
    assignmentRef:string;
    /** 定位原决定所作用的业务主体。 */
    subjectRef:string;
    /** 核对状态时采用的业务时点。 */
    asOf:number
  }>
/** 检查原资格依据是否仍有效的入口。 */
type Proof=Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 按资料、事实或人员分类的资格条件。 */
type Condition=Readonly<{
  /** 定位该项判断依据的具体条件。 */
  conditionRef:string;
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'MATERIAL'|'FACT'|'PERSON'
}>
/** 对应原条件和主体的证据引用及可用状态。 */
type Evidence=Scope&Condition&Proof&Readonly<{
  /** 定位支撑本次结论的证据材料。 */
  evidenceRef:string;
  /** 本次需要核验的实际用途或使用记录。 */
  use:'USABLE'|'RESTRICTED'|'PENDING'
}>
const scopeFields=['projectId','baselineId','requirementVersion','assignmentRef','subjectRef','asOf'] as const

/** 各路径只核所选路径；需制作声明时留待制件，不等待尚未制作的实件。 */
export function reviewSelectedQualification(scope:Scope&Proof,path:Readonly<{
 pathRef:string;conditions:readonly Condition[];declarationRequired:boolean;assertCurrent:()=>void
}>,provided:readonly Evidence[]){
 const evidence=[...provided]
 const assertCurrent=()=>{scope.assertCurrent();path.assertCurrent();for(const item of evidence)item.assertCurrent()}
 assertCurrent()
 if(![scope.projectId,scope.baselineId,scope.requirementVersion,scope.assignmentRef,scope.subjectRef,path.pathRef].every(identity)||
  !Number.isSafeInteger(scope.asOf)||typeof path.declarationRequired!=='boolean'||!path.conditions.length)
  throw Error('BID_QUALIFICATION_PATH')
 const conditions=new Map(path.conditions.map(item=>[item.conditionRef,item.kind]))
 if(conditions.size!==path.conditions.length||path.conditions.some(item=>!identity(item.conditionRef)||
  !['MATERIAL','FACT','PERSON'].includes(item.kind)))throw Error('BID_QUALIFICATION_PATH')
 const matched=new Map<string,Evidence>()
 for(const item of evidence){
  if(scopeFields.some(key=>item[key]!==scope[key])||conditions.get(item.conditionRef)!==item.kind||
   matched.has(item.conditionRef)||!identity(item.evidenceRef)||!['USABLE','RESTRICTED','PENDING'].includes(item.use))
   throw Error('BID_QUALIFICATION_EVIDENCE')
  matched.set(item.conditionRef,item)
 }
 const checks=Object.freeze(path.conditions.map(({conditionRef,kind})=>{
  const item=matched.get(conditionRef)
  return Object.freeze({conditionRef,kind,state:item?.use??'PENDING',evidenceRef:item?.evidenceRef??null})
 }))
 assertCurrent()
 return Object.freeze({pathRef:path.pathRef,verified:checks.every(item=>item.state==='USABLE'),checks,
  declaration:path.declarationRequired?'TO_PRODUCE' as const:'NOT_REQUIRED' as const,assertCurrent})
}
