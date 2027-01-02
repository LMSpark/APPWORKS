import type { DataViewKey } from '@spark-appworks/spark-data'
/**
 * @module app:views/features/application/smart-bid/authoring/model/content-baseline-reader
 * 职责：从原基线视图核项目、阶段及固定事实成员，再读取原事实版本。
 * 边界：不冻结、不选择活动基线或最新事实，不证明当前用途许可，不写数据。
 * AI用途：目标修订提供固定baselineId和stageRef，正文绑定沿原查询证明消费。
 */
import {assertRegistrationViewRefreshable,matchesOriginalRegistrationScope} from '../../authority/original-registration-view'
import type {ContentRevisionReadHost} from './content-revision-reader'
import {hasCompleteSingleContentResult} from './content-revision-reader'
import {readContentFactVersion} from './content-fact-version-reader'
import {buildDataViewKey,type DataView} from '@spark-appworks/spark-data'
import {selectBaselineFactMember} from '@/views/features/application/smart-bid/domain/content/references/baseline/baseline-fact-members'
import {snapshotReferenceIdentity,snapshotReferenceRecord,visitSnapshotReferences} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import type {ContentStructureNode} from '@/views/features/application/smart-bid/domain/content-tree-structure'
import {assessBaselineRequirementPins,selectBaselineRequirementMember,type BaselineRequirementPinIssue} from '@/views/features/application/smart-bid/domain/content/references/baseline-requirement-members'
import {readContentRequirement,type ContentRequirementSelection} from './content-requirement-reader'
import {assertBaselineTenderRecordMember} from '@/views/features/application/smart-bid/domain/content/references/baseline-tender-records'
import {readContentTenderRecord} from './content-tender-record-reader'
import {checkFixedFactUse} from '@/views/features/application/smart-bid/domain/content/references/commercial/fixed-fact-use'

/** 原基线挂接诊断；不是要求原记录或当前用途证明。 */
export type ContentBaselineRequirementPinsBinding=Readonly<{
 /** 定位本次基线记录的视图地址。 */
 baselineDataViewKey:DataViewKey;
   /** 按对象列出本次核对发现的问题。 */
   issues:readonly BaselineRequirementPinIssue[];
   /** 要求核对所选记录仍属于目标修订。 */
   requiresRevisionMatchCheck:true;
   /** 要求按本次用途重新核验可用性，历史通过记录不能代替。 */
   requiresUseCheck:true;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
/** 固定基线成员与调用方的章节挂接比较。 */
export async function readContentBaselineRequirementPins(host:ContentRevisionReadHost,input:Readonly<{
 baselineId:string;stageRef:unknown;pins:unknown;nodes:ReadonlyArray<Pick<ContentStructureNode,'nodeId'|'type'>>
}>):Promise<ContentBaselineRequirementPinsBinding>{
 const baseline=await readOriginalBaseline(host,input,'requirementVersions')
 const issues=assessBaselineRequirementPins(baseline.row['requirementVersions'],input.pins,input.nodes)
 baseline.assertCurrent()
 return Object.freeze({baselineDataViewKey:baseline.key,issues,requiresRevisionMatchCheck:true,requiresUseCheck:true,assertCurrent:baseline.assertCurrent})
}

/** 阶段引用来自目标修订；不是权限或冻结证明。 */
export type ContentBaselineFactSelection=Readonly<{
  /** 在指定基线内定位被引用的事实。 */
  factId:string;
  /** 与对象身份配对使用的版本值，核对时保持原版本。 */
  version?:number;
  /** 锁定本次引用、比较和审查所依据的业务基线。 */
  baselineId:string;
  /** 定位本次内容生产所处的业务阶段。 */
  stageRef:unknown
}>
/** 仅原基线成员和原事实版本读取成立；准用继续由责任域核验。 */
export type ContentBaselineFactBinding=Readonly<{
 /** 定位本次基线记录的视图地址。 */
 baselineDataViewKey:DataViewKey;
   /** 在本次调用中定位事实记录的视图地址。 */
   factDataViewKey:DataViewKey;
   /** 定位原始业务来源的视图地址。 */
   sourceDataViewKey?:DataViewKey;
   /** 标记是否已确认目标属于指定基线。 */
   baselineMembershipVerified:true;
   /** 要求核对所选记录仍属于目标修订。 */
   requiresRevisionMatchCheck:true;
   /** 要求按本次用途重新核验可用性，历史通过记录不能代替。 */
   requiresUseCheck:true;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
function stage(value:unknown,ancestors=new Set<object>()):string {
 if(typeof value==='string'&&snapshotReferenceIdentity(value))return JSON.stringify(value)
 if(value===null||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value))return JSON.stringify(value)
 if(typeof value!=='object'||ancestors.has(value))throw Error('CONTENT_BASELINE_STAGE_REQUIRED')
 ancestors.add(value)
 try{
  if(Array.isArray(value)){
   const items:string[]=[];visitSnapshotReferences(value,item=>items.push(stage(item,ancestors)),'CONTENT_BASELINE_STAGE_REQUIRED')
   return `[${items.join(',')}]`
  }
  const record=snapshotReferenceRecord(value,'CONTENT_BASELINE_STAGE_REQUIRED')
  return `{${Object.keys(record).sort().map(key=>`${JSON.stringify(key)}:${stage(record[key],ancestors)}`).join(',')}}`
 }finally{ancestors.delete(value)}
}
function valid(view:DataView):boolean {
 return view.dataTable?.modelBinding?.modelName==='Baseline'&&view.commitMode==='staged'
  &&matchesOriginalRegistrationScope(view,[['projectId','projectId'],['id','baselineId']])

}
/** 两种成员消费共用原查询、阶段和字段证明，不复制查询/保存责任。 */
async function readOriginalBaseline(host:ContentRevisionReadHost,input:Readonly<{baselineId:string;stageRef:unknown;viewName?:string}>,
 memberField:'factVersions'|'requirementVersions'|'tenderRecords'|ReadonlyArray<'factVersions'|'requirementVersions'>){
 const {runtime,scenarioId,projectId}=host,{baselineId}=input
 host.assertCurrent()
 if(!snapshotReferenceIdentity(scenarioId)||!snapshotReferenceIdentity(projectId)||!snapshotReferenceIdentity(baselineId)
  ||input.stageRef===null||typeof input.stageRef!=='string'&&typeof input.stageRef!=='object')throw Error('CONTENT_BASELINE_IDENTITY_REQUIRED')
 const {viewName}=input,expectedStage=stage(input.stageRef),baselineDataViewKey=buildDataViewKey('Baseline',input.viewName??'selectedBaseline',scenarioId)
 const view=runtime.resolveView(baselineDataViewKey)
 if(!view||!valid(view))throw Error('CONTENT_BASELINE_SCOPE_REQUIRED')
 if(view.hasEditingChanges())throw Error('CONTENT_BASELINE_EDITING')
 assertRegistrationViewRefreshable(view,'CONTENT_BASELINE_STALE')
 view.queryContext={...view.queryContext,projectId,baselineId}
 const assertScope=()=>{
  host.assertCurrent()
  if(host.runtime!==runtime||host.projectId!==projectId||host.scenarioId!==scenarioId||input.viewName!==viewName||
   input.baselineId!==baselineId||stage(input.stageRef)!==expectedStage||
   runtime.resolveView(baselineDataViewKey)!==view||!valid(view)||view.hasEditingChanges()
   ||view.queryContext['projectId']!==projectId||view.queryContext['baselineId']!==baselineId)throw Error('CONTENT_BASELINE_STALE')
 }
 const read=await view.requestRefresh({defer:false});assertScope()
 if(read.refreshStatus==='invalidated')throw Error('CONTENT_BASELINE_STALE')
 if(read.refreshStatus!=='read')throw Error('CONTENT_BASELINE_QUERY_FAILED')
 const assertResult=view.captureReadResult()
 if(!hasCompleteSingleContentResult(view))throw Error('CONTENT_BASELINE_NOT_UNIQUE')
 const row=view.rows[0]
 if(row?.['id']!==baselineId||row['projectId']!==projectId)throw Error('CONTENT_BASELINE_UNAVAILABLE')
 const assertRow=view.captureReadRow(row,['id','projectId','stageRef',...(typeof memberField==='string'?[memberField]:memberField)])
 if(stage(row['stageRef'])!==expectedStage)throw Error('CONTENT_BASELINE_STAGE_MISMATCH')
 const assertCurrent=()=>{assertScope();assertResult();assertRow()}
 assertCurrent()
 return {key:baselineDataViewKey,view,row,assertCurrent}
}

/** 同一审核调用中从一次基线查询同时保留事实、要求的原字段证明。 */
export async function readContentReviewBaseline(host:ContentRevisionReadHost,input:Readonly<{baselineId:string;stageRef:unknown;viewName?:string}>){
 const baseline=await readOriginalBaseline(host,input,['factVersions','requirementVersions'])
 baseline.assertCurrent()
 return Object.freeze({dataViewKey:baseline.key,factVersions:baseline.row['factVersions'],
  requirementVersions:baseline.row['requirementVersions'],assertCurrent:baseline.assertCurrent})
}

/** 为固定修订根摘要提供原基线事实成员绑定。 */
export async function readContentBaselineFactIndex(host:ContentRevisionReadHost,input:Readonly<{baselineId:string;stageRef:unknown;role:'candidate'|'basis'|'head'|'adoption'}>){
 const viewName=input.role==='basis'?'selectedBasisBaseline':input.role==='head'?'selectedHeadBaseline':'selectedBaseline'
 const {role,baselineId,stageRef}=input,expectedStage=stage(stageRef)
 const scoped=bindBaselineHost(host,()=>{
  if(input.role!==role||input.baselineId!==baselineId||stage(input.stageRef)!==expectedStage)
   throw Error('CONTENT_BASELINE_STALE')
 })
 const baseline=await readOriginalBaseline(scoped,{baselineId,stageRef,viewName},'factVersions')
 return Object.freeze({dataViewKey:baseline.key,assertCurrent:baseline.assertCurrent})
}
/** 证明原基线固定了这条完整来源引用，原核定记录内容和准用另核。 */
export async function readContentBaselineTenderRecord(
 host:ContentRevisionReadHost,input:Readonly<{baselineId:string;stageRef:unknown;viewName?:string}>,selection:unknown,
):Promise<Readonly<{baselineDataViewKey:DataViewKey;assertCurrent:()=>void}>>{
 const baseline=await readOriginalBaseline(host,input,'tenderRecords')
 assertBaselineTenderRecordMember(baseline.row['tenderRecords'],selection)
 baseline.assertCurrent()
 return Object.freeze({baselineDataViewKey:baseline.key,assertCurrent:baseline.assertCurrent})
}
/** 事实与要求共用同一份基线的来源成员与原记录证明。 */
async function readBaselineMemberSource(host:ContentRevisionReadHost,baseline:Awaited<ReturnType<typeof readOriginalBaseline>>,
 member:Readonly<{dataViewKey:DataViewKey;assertCurrent:()=>void}>,
){
 member.assertCurrent()
 const sourceRecord=host.runtime.resolveView(member.dataViewKey)?.rows[0]?.['sourceRecord']
 if(sourceRecord===null||sourceRecord===undefined)return undefined
 const assertMembership=baseline.view.captureReadRow(baseline.row,['tenderRecords'])
 assertBaselineTenderRecordMember(baseline.row['tenderRecords'],sourceRecord)
 return readContentTenderRecord({...host,assertCurrent:()=>{member.assertCurrent();assertMembership()}},sourceRecord)
}

/** 原基线和事实证明组合；后续任何重查、编辑或宿主替换都会撤销该绑定。 */
export async function readContentBaselineFact(host:ContentRevisionReadHost,input:ContentBaselineFactSelection):Promise<ContentBaselineFactBinding>{
 const {factId,version}=input,hasVersion=Object.hasOwn(input,'version')
 const assertSelection=()=>{
  if(input.factId!==factId||input.version!==version||Object.hasOwn(input,'version')!==hasVersion)
   throw Error('CONTENT_BASELINE_STALE')
 }
 const factView=host.runtime.resolveView(buildDataViewKey('FactVersion','selectedFactVersion',host.scenarioId))
 if(factView)assertRegistrationViewRefreshable(factView,'CONTENT_FACT_VERSION_STALE')
 const factSourceView=host.runtime.resolveView(buildDataViewKey('TenderRecord','selectedTenderRecord',host.scenarioId))
 if(factSourceView)assertRegistrationViewRefreshable(factSourceView,'CONTENT_TENDER_RECORD_STALE')
 const baseline=await readOriginalBaseline(bindBaselineHost(host,assertSelection),input,'factVersions')
 const member=selectBaselineFactMember(baseline.row['factVersions'],{factId:input.factId,...(Object.hasOwn(input,'version')?{version:input.version}:{})})
 const fact=await readContentFactVersion({...host,assertCurrent:baseline.assertCurrent},member)
 const source=await readBaselineMemberSource(host,baseline,fact)
 const assertCurrent=()=>{fact.assertCurrent();source?.assertCurrent()}
 assertCurrent()
 return Object.freeze({baselineDataViewKey:baseline.key,factDataViewKey:fact.dataViewKey,
  ...(source?{sourceDataViewKey:source.dataViewKey}:{}),baselineMembershipVerified:true,requiresRevisionMatchCheck:true,requiresUseCheck:true,assertCurrent})
}

/** 动作31使用目标修订的固定基线，对原事实的当前用途作独立核验。 */
export async function readContentBaselineFactUse(
 host:ContentRevisionReadHost,
 input:ContentBaselineFactSelection&Pick<Parameters<typeof checkFixedFactUse>[0],'scopeRef'|'purposeRef'|'useAt'>,
 readUse:(target:Parameters<typeof checkFixedFactUse>[0],fact:Parameters<typeof checkFixedFactUse>[1])=>
  Promise<Parameters<typeof checkFixedFactUse>[2]>,
){
 const {purposeRef,useAt}=input,scope=stage(input.scopeRef)
 const assertPurpose=()=>{
  if(input.purposeRef!==purposeRef||input.useAt!==useAt||stage(input.scopeRef)!==scope)throw Error('BID_FACT_USE_SCOPE')
 }
 const binding=await readContentBaselineFact(bindBaselineHost(host,assertPurpose),input)
 binding.assertCurrent()
 const row=host.runtime.resolveView(binding.factDataViewKey)?.rows[0]
 const version=row?.['version'],decisionRefs=row?.['decisionRefs'],factRowId=row?.['id']
 if(!snapshotReferenceIdentity(factRowId)||typeof version!=='number'||!Array.isArray(decisionRefs))
  throw Error('BID_FACT_USE_ORIGINAL_REQUIRED')
 const target=Object.freeze({projectId:host.projectId,baselineId:input.baselineId,factId:input.factId,version,
  scopeRef:input.scopeRef,purposeRef:input.purposeRef,useAt:input.useAt})
 const refs:readonly unknown[]=decisionRefs
 const fact=Object.freeze({...target,scopeRef:row?.['scopeRef'],decisionRefs:Object.freeze([...refs]),
  assertCurrent:binding.assertCurrent})
 checkFixedFactUse(target,fact)
 const use=checkFixedFactUse(target,fact,await readUse(target,fact))
 return Object.freeze({...binding,factRowId,use,assertCurrent:use.assertCurrent})
}

/** 基线成员与要求原记录的组合证明，当前用途仍须核定。 */
export async function readContentBaselineRequirement(
 host:ContentRevisionReadHost,
 input:ContentRequirementSelection&Readonly<{baselineId:string;stageRef:unknown}>,
):Promise<Readonly<{
 /** 定位本次基线记录的视图地址。 */
 baselineDataViewKey:DataViewKey;
   /** 定位投标要求的视图地址。 */
   requirementDataViewKey:DataViewKey;
   /** 用于核对要求原文是否变化的内容摘要。 */
   requirementContentHash:string;
   /** 定位原始业务来源的视图地址。 */
   sourceDataViewKey?:DataViewKey;
   /** 标记是否已确认目标属于指定基线。 */
   baselineMembershipVerified:true
 requiresRevisionMatchCheck:true;
   /** 要求按本次用途重新核验可用性，历史通过记录不能代替。 */
   requiresUseCheck:true;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>>{
 const {lineageId,version}=input
 const assertSelection=()=>{
  host.assertCurrent()
  if(input.lineageId!==lineageId||input.version!==version)throw Error('CONTENT_BASELINE_STALE')
 }
 const requirementView=host.runtime.resolveView(buildDataViewKey('Requirement','selectedRequirement',host.scenarioId))
 if(requirementView)assertRegistrationViewRefreshable(requirementView,'CONTENT_REQUIREMENT_STALE')
 const requirementSourceView=host.runtime.resolveView(buildDataViewKey('TenderRecord','selectedTenderRecord',host.scenarioId))
 if(requirementSourceView)assertRegistrationViewRefreshable(requirementSourceView,'CONTENT_TENDER_RECORD_STALE')
 const baseline=await readOriginalBaseline(bindBaselineHost(host,assertSelection),input,'requirementVersions')
 const member=selectBaselineRequirementMember(baseline.row['requirementVersions'],{lineageId,version})
 const requirement=await readContentRequirement({...host,assertCurrent:baseline.assertCurrent},member)
 const source=await readBaselineMemberSource(host,baseline,requirement)
 const assertCurrent=()=>{requirement.assertCurrent();source?.assertCurrent()}
 assertCurrent()
 return Object.freeze({baselineDataViewKey:baseline.key,requirementDataViewKey:requirement.dataViewKey,
  requirementContentHash:requirement.requirementContentHash,
  ...(source?{sourceDataViewKey:source.dataViewKey}:{}),baselineMembershipVerified:true,requiresRevisionMatchCheck:true,requiresUseCheck:true,assertCurrent})
}

/** 附加选版校验时仍核对调用方的原宿主，防止复制的项目标识掩盖切域。 */
function bindBaselineHost(host:ContentRevisionReadHost,assertSelection:()=>void):ContentRevisionReadHost{
 const {runtime,projectId,scenarioId}=host
 return {runtime,projectId,scenarioId,assertCurrent:()=>{
  host.assertCurrent()
  if(host.runtime!==runtime||host.projectId!==projectId||host.scenarioId!==scenarioId)throw Error('CONTENT_BASELINE_STALE')
  assertSelection()
 }}
}
