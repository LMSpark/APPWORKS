/**
 * @module app:views/features/application/smart-bid/authoring/model/review/content-platform-field-review
 * 职责：固定动作45平台拟填栏位、已采用答复及获准值。
 * 边界：读取方对证采用和批准原记录；拟填版本不表示已保存或提交。
 * AI用途：比对批准值、保存值与提交值时，逐栏核对回执列出的观察记录。
 */
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {buildDataViewKey,type DataView,type ViewMetadata} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable} from '../../../authority/original-registration-view'
import {hasCompleteSingleContentResult,hasContentScopeCondition,type ContentRevisionReadHost} from '../content-revision-reader'
import {readPlatformSubmissionReceipt} from './submission/content-submission-receipt-reader'

/** 用项目、修订、分工与栏位四项共同定位拟填目标。 */
type FieldSelection=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 定位本次明确采用的修订，不能按最近更新时间替换。 */
    revisionId:string;
    /** 定位本次责任分派，核对应答和任务的归属。 */
    assignmentId:string;
  /** 在所属模型内定位目标字段的标识。 */
  fieldId:string
}>
/** 把当前栏位与采用答复及拟填内容关联，供核算版本。 */
type ProposedField=FieldSelection&Readonly<{
 /** 精确定位所核对的应答项，避免与同一要求下其他轮次混用。 */
 responseId:string;
   /** 该字段适用的校验规则引用。 */
   fieldRuleRef:string;
   /** 定位本次动作所依据的审批记录。 */
   approvalRef:string;
   /** 按当前业务对象合同解释的原始值。 */
   value:unknown;
   /** 解释业务数值时采用的计量单位。 */
   unit:string|null;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
const hashFieldValue=(value:unknown,unit:string|null)=>hashCanonicalSnapshotText(
 canonicalSnapshotValue(['spark-bid.platform-field-value/1',value,unit]))

/** 非格式化值连同审批出处一并固定；同值的异版批准也产生不同版本。 */
export async function readPlatformFieldReviewVersion(selection:FieldSelection,readApproved:(input:FieldSelection)=>Promise<ProposedField>){
 const {projectId,revisionId,assignmentId,fieldId}=selection
 if(![projectId,revisionId,assignmentId,fieldId].every(identity))throw Error('CONTENT_PLATFORM_FIELD_SCOPE')
 const original=await readApproved(Object.freeze({projectId,revisionId,assignmentId,fieldId}))
 original.assertCurrent()
 const {responseId,fieldRuleRef,approvalRef,value,unit}=original
 if(original.projectId!==projectId||original.revisionId!==revisionId||original.assignmentId!==assignmentId||original.fieldId!==fieldId||
  ![responseId,fieldRuleRef,approvalRef].every(identity)||unit!==null&&!identity(unit))throw Error('CONTENT_PLATFORM_FIELD_SCOPE')
 const [versionHash,valueHash]=await Promise.all([
  hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.platform-proposed-field/1',
   projectId,assignmentId,fieldId,responseId,fieldRuleRef,approvalRef,value,unit])),
  hashFieldValue(value,unit),
 ])
 original.assertCurrent()
 return Object.freeze({
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId,
     /** 定位本次明确采用的修订，不能按最近更新时间替换。 */
     revisionId,
     /** 定位本次责任分派，核对应答和任务的归属。 */
     assignmentId,
   /** 在所属模型内定位目标字段的标识。 */
   fieldId,
     /** 精确定位所核对的应答项，避免与同一要求下其他轮次混用。 */
     responseId,
     /** 该字段适用的校验规则引用。 */
     fieldRuleRef,
     /** 定位本次动作所依据的审批记录。 */
     approvalRef,
     /** 锁定指定来源版本的核验摘要。 */
     versionHash,
     /** 比较字段内容是否发生变化的摘要。 */
     valueHash,
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>original.assertCurrent()})
}

/** 审定时读取的栏位版本，作为实填值比较基准。 */
type ApprovedField=Awaited<ReturnType<typeof readPlatformFieldReviewVersion>>
/** 保留办理批次、观察阶段、原值和单位，区分保存与提交。 */
type FieldObservation=FieldSelection&Readonly<{
 /** 记录本次材料或观测所处的业务阶段。 */
 stage:'DRAFT'|'SAVED'|'SUBMITTED';
   /** 按原始尝试关联请求、回执和后续核验。 */
   attemptRef:string;
   /** 定位实际检查所得的观测记录。 */
   observationRef:string;
   /** 按当前业务对象合同解释的原始值。 */
   value:unknown;
   /** 解释业务数值时采用的计量单位。 */
   unit:string|null;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
/** 原办理接收回执明确列出的观察引用及有效性检查。 */
type SubmissionEvidence=Readonly<{
 /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
 projectId:string;
   /** 定位本次明确采用的修订，不能按最近更新时间替换。 */
   revisionId:string;
   /** 按原始尝试关联请求、回执和后续核验。 */
   attemptRef:string;
   /** 关联本次提交取得的正式回执。 */
   receiptRef:string;
   /** 列出结论依据的各项独立观测。 */
   observationRefs:readonly string[];
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
/** 按保存或提交阶段选择原办理，提交时须对证回执。 */
type ExpectedObservation=Readonly<{
  /** 记录本次材料或观测所处的业务阶段。 */
  stage:'SAVED'|'SUBMITTED';
  /** 按原始尝试关联请求、回执和后续核验。 */
  attemptRef:string;
  /** 本次实际送交受理的业务内容。 */
  submission?:SubmissionEvidence
}>

/** 回读值须属于同一办理和栏位，保存值不能证明提交态。 */
export async function comparePlatformFieldObservation(approved:ApprovedField,expected:ExpectedObservation,observation:FieldObservation){
 const submission=expected.stage==='SUBMITTED'?expected.submission:undefined
 const assertCurrent=()=>{approved.assertCurrent();observation.assertCurrent();submission?.assertCurrent()}
 assertCurrent()
 if(approved.projectId!==observation.projectId||approved.revisionId!==observation.revisionId||
  approved.fieldId!==observation.fieldId||approved.assignmentId!==observation.assignmentId||
  !identity(expected.attemptRef)||observation.attemptRef!==expected.attemptRef||!identity(observation.observationRef))
  throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_SCOPE')
 const {observationRef,fieldId,attemptRef,stage:observedStage,unit}=observation
 if(unit!==null&&!identity(unit))throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_SCOPE')
 const observedValueJson=canonicalSnapshotValue(observation.value)
 const evidence={observationRef,fieldId,attemptRef,observedStage,expectedStage:expected.stage,observedValueJson,unit,assertCurrent}
 if(observation.stage!==expected.stage)
  return Object.freeze({...evidence,state:'STAGE_REQUIRED' as const})
 if(expected.stage==='SUBMITTED'){
  if(!submission)return Object.freeze({...evidence,state:'RECEIPT_REQUIRED' as const})
  if(submission.projectId!==approved.projectId||submission.revisionId!==approved.revisionId||submission.attemptRef!==expected.attemptRef||
   !identity(submission.receiptRef)||!submission.observationRefs.includes(observation.observationRef))
   throw Error('CONTENT_PLATFORM_FIELD_RECEIPT_SCOPE')
 }
 const observedValueHash=await hashFieldValue(observation.value,unit)
 assertCurrent()
 const state=observedValueHash===approved.valueHash?'MATCHED':'MISMATCHED'
 return Object.freeze({...evidence,state,observedValueHash,approvalRef:approved.approvalRef,
  ...(submission?{receiptRef:submission.receiptRef}:{})})
}

const observationFields=['id','projectId','revisionId','assignmentId','fieldId','attemptRef','stage','value','unit']
const scopeFields=[['projectId','projectId'],['id','observationId'],['attemptRef','attemptRef']] as const
/** 正式共享场景按项目、观察编号和办理编号读取原观察。 */
export function platformObservationView():ViewMetadata{
 return {autoLoad:false,autoCurrentFirst:false,autoSelectFirst:false,commitMode:'staged',
  queryConfig:{autoQuery:false,cacheType:'none',pagination:'none',fields:[...observationFields]},
  scopeFilter:{logic:'and',filters:scopeFields.map(([field,ParamName])=>({
   field,operator:'eq',value:{Type:'GetInputParam',ParamName},
  }))}}
}

/** 截止对账按原办理合并回读，不限制在单页。 */
export function submittedPlatformObservationsView():ViewMetadata{
 const config=platformObservationView()
 return {...config,
  queryConfig:{...config.queryConfig,allPages:true,pagination:'paged'},
  scopeFilter:{logic:'and',filters:scopeFields.filter(([field])=>field!=='id').map(([field,ParamName])=>({
   field,operator:'eq',value:{Type:'GetInputParam',ParamName},
  }))}}
}

function readObservation(row:Readonly<Record<string,unknown>>,assertCurrent:()=>void):FieldObservation{
 const {id,projectId,revisionId,assignmentId,fieldId,attemptRef,stage,value,unit}=row
 if(!identity(id)||!identity(projectId)||!identity(revisionId)||!identity(assignmentId)||!identity(fieldId)||!identity(attemptRef)||
  (stage!=='DRAFT'&&stage!=='SAVED'&&stage!=='SUBMITTED')||unit!==null&&!identity(unit))
  throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_SCOPE')
 return {observationRef:id,projectId,revisionId,assignmentId,fieldId,attemptRef,stage,value,unit,assertCurrent}
}
function validObservationView(view:DataView):boolean{
 return view.dataTable?.modelBinding?.modelName==='AnswerLocation'&&view.commitMode==='staged'&&view.queryConfig.autoQuery===false&&
  view.filterExpression===undefined&&
  scopeFields.every(([field,param])=>hasContentScopeCondition(view,field,{Type:'GetInputParam',ParamName:param}))
}

/** 按同次原办理只读回读指定平台观察，保留原行证明到比较结果。 */
export async function readPlatformFieldObservation(host:ContentRevisionReadHost,approved:ApprovedField,input:
 Readonly<{observationId:string;stage:'SAVED'|'SUBMITTED';attemptRef:string;receiptRef?:string}>){
 const {projectId,scenarioId,runtime}=host,{observationId,attemptRef,stage,receiptRef}=input
 const assertOwner=()=>{host.assertCurrent();approved.assertCurrent()}
 assertOwner()
 if(projectId!==approved.projectId||![scenarioId,observationId,attemptRef].every(identity))throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_SCOPE')
 const key=buildDataViewKey('AnswerLocation','selectedPlatformObservation',scenarioId),view=runtime.resolveView(key)
 if(!view||!validObservationView(view)||view.hasEditingChanges())throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_VIEW')
 assertRegistrationViewRefreshable(view,'CONTENT_PLATFORM_FIELD_OBSERVATION_STALE')
 if(stage==='SUBMITTED'&&receiptRef!==undefined){
  const receiptView=runtime.resolveView(buildDataViewKey('ChannelReceipt','selectedPlatformReceipt',scenarioId))
  if(receiptView)assertRegistrationViewRefreshable(receiptView,'CONTENT_PLATFORM_RECEIPT_STALE')
 }
 const context={projectId,observationId,attemptRef}
 view.queryContext={...view.queryContext,...context}
 const assertScope=()=>{
  assertOwner()
  if(runtime.resolveView(key)!==view||!validObservationView(view)||view.loadingError||view.hasEditingChanges()||
   Object.entries(context).some(([field,value])=>view.queryContext[field]!==value))throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_STALE')
 }
 await view.refresh();assertScope()
 if(!hasCompleteSingleContentResult(view))throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_NOT_UNIQUE')
 const row=view.rows[0]
 if(row?.['id']!==observationId||row['projectId']!==projectId||row['attemptRef']!==attemptRef||
  row['revisionId']!==approved.revisionId||row['assignmentId']!==approved.assignmentId||row['fieldId']!==approved.fieldId)
  throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_SCOPE')
 const assertResult=view.captureReadResult(),assertRow=view.captureReadRow(row,observationFields)
 const assertObservation=()=>{assertScope();assertResult();assertRow()}
 assertObservation()
 const observation=readObservation(row,assertObservation)
 const submission=stage==='SUBMITTED'&&receiptRef!==undefined?
  await readPlatformSubmissionReceipt({...host,assertCurrent:assertObservation},{receiptRef,attemptRef,revisionId:approved.revisionId}):
  undefined
 if(submission&&!submission.observationRefs.includes(observationId))throw Error('CONTENT_PLATFORM_FIELD_RECEIPT_SCOPE')
 return comparePlatformFieldObservation(approved,{attemptRef,stage,...(submission?{submission}:{})},observation)
}

/** 同一回执覆盖的多个栏位一次读取，保留原回执及全部观察证明。 */
export async function readSubmittedPlatformFields(host:ContentRevisionReadHost,input:Readonly<{
 receiptRef:string;attemptRef:string;revisionId:string;fields:ReadonlyArray<Readonly<{observationId:string;approved:ApprovedField}>>
}>){
 const {projectId,scenarioId,runtime}=host,{receiptRef,attemptRef,revisionId}=input
 const requested=new Map(input.fields.map(({observationId,approved})=>[observationId,approved]))
 const fieldKeys=new Set([...requested.values()].map(item=>JSON.stringify([item.assignmentId,item.fieldId])))
 const assertOwner=()=>{host.assertCurrent();for(const approved of requested.values())approved.assertCurrent()}
 assertOwner()
 if(!identity(scenarioId)||!requested.size||requested.size!==input.fields.length||fieldKeys.size!==requested.size||
  [...requested].some(([id,approved])=>!identity(id)||approved.projectId!==projectId||approved.revisionId!==revisionId))
  throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_SCOPE')
 const key=buildDataViewKey('AnswerLocation','submittedPlatformObservations',scenarioId),view=runtime.resolveView(key)
 if(view)assertRegistrationViewRefreshable(view,'CONTENT_PLATFORM_FIELD_OBSERVATION_STALE')
 const submission=await readPlatformSubmissionReceipt({...host,assertCurrent:assertOwner},{receiptRef,attemptRef,revisionId})
 if([...requested.keys()].some(id=>!submission.observationRefs.includes(id)))throw Error('CONTENT_PLATFORM_FIELD_RECEIPT_SCOPE')
 const valid=()=>view?.dataTable?.modelBinding?.modelName==='AnswerLocation'&&view.commitMode==='staged'&&
  view.queryConfig.autoQuery===false&&view.queryConfig.allPages===true&&view.queryConfig.pagination==='paged'&&
  scopeFields.filter(([field])=>field!=='id').every(([field,param])=>hasContentScopeCondition(view,field,{Type:'GetInputParam',ParamName:param}))
 if(!view||!valid()||view.hasEditingChanges())throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_VIEW')
 assertRegistrationViewRefreshable(view,'CONTENT_PLATFORM_FIELD_OBSERVATION_STALE')
 view.queryContext={...view.queryContext,projectId,attemptRef}
 view.filterExpression={field:'id',operator:'in',value:[...requested.keys()]}
 const signature=JSON.stringify(view.filterExpression)
 const assertScope=()=>{
  submission.assertCurrent()
  if(runtime.resolveView(key)!==view||!valid()||view.hasEditingChanges()||view.queryContext['projectId']!==projectId||
   view.queryContext['attemptRef']!==attemptRef||JSON.stringify(view.filterExpression)!==signature)
   throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_STALE')
 }
 await view.refresh();assertScope()
 const assertResult=view.captureReadResult()
 if(!view.isCompleteResult(requested.size))
  throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_INCOMPLETE')
 const rows=new Map(view.rows.map(row=>[row['id'],row]))
 if(rows.size!==requested.size)throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_SCOPE')
 const results=await Promise.all([...requested].map(async ([id,approved])=>{
  const row=rows.get(id)
  if(!row)throw Error('CONTENT_PLATFORM_FIELD_OBSERVATION_SCOPE')
  const assertRow=view.captureReadRow(row,observationFields)
  const comparison=await comparePlatformFieldObservation(approved,{stage:'SUBMITTED',attemptRef,submission},
   readObservation(row,()=>{assertScope();assertResult();assertRow()}))
  return Object.freeze({...comparison,assignmentId:approved.assignmentId,fieldId:approved.fieldId})
 }))
 const assertCurrent=()=>{for(const result of results)result.assertCurrent()}
 assertCurrent()
 return Object.freeze({
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId,
     /** 定位本次明确采用的修订，不能按最近更新时间替换。 */
     revisionId,
     /** 按原始尝试关联请求、回执和后续核验。 */
     attemptRef,
     /** 关联本次提交取得的正式回执。 */
     receiptRef,
     /** 各核验目标对应的实际结果。 */
     results:Object.freeze(results),
  /** 标记全部指定字段是否均与原值匹配。 */
  allSelectedFieldsMatched:results.every(item=>item.state==='MATCHED'),
    /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
    assertCurrent})
}

/** 按原回执和原观察双向固定同次提交的栏位值。 */
export async function readSubmittedPlatformField(host:ContentRevisionReadHost,approved:ApprovedField,input:Readonly<{
 observationId:string;receiptRef:string;attemptRef:string
}>){
 return readPlatformFieldObservation(host,approved,{...input,stage:'SUBMITTED'})
}
