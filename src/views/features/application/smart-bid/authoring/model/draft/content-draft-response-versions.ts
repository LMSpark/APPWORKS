/**
 * @module app:views/features/application/smart-bid/authoring/model/draft/content-draft-response-versions
 * 职责：一次精确读取草稿引用的新独立答复版本及其事实占位。
 * 边界：只取明确选择的版本和节点，不代替候选提交或审定。
 * AI用途：核对答复、分工、要求谱系和版本，保留结果及逐行证明。
 */
import {buildDataViewKey,type ViewMetadata} from '@spark-appworks/spark-data'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {assertRevisionResponseText,readIndependentResponseFactOccurrences} from '@/views/features/application/smart-bid/domain/content/references/revision-response-text'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {assertRegistrationViewRefreshable,originalRegistrationView} from '../../../authority/original-registration-view'
import {hasContentScopeCondition,type ContentRevisionReadHost} from '../content-revision-reader'

const model='Response',viewName='selectedDraftResponseVersions'
const fields=['id','projectId','assignmentId','lineageId','version','revisionId','statement','data',
 'deviation','answerLocation','promiseRefs','evidenceRefs','reviewedBy','reviewedAt']
const optional=['chapterId','anchorNodeId']
const outputFields=[...fields,...optional]
const error='CONTENT_DRAFT_RESPONSE_VERSION'
/** 用答复键、分工键、谱系和版本精确限定草稿引用的答复。 */
type Selection=Readonly<{
  /** 精确定位所核对的应答项，避免与同一要求下其他轮次混用。 */
  responseId:string;
  /** 定位本次责任分派，核对应答和任务的归属。 */
  assignmentId:string;
  /** 关联同一来源对象的不同修订。 */
  lineageId:string;
  /** 与对象身份配对使用的版本值，核对时保持原版本。 */
  version:string
}>

function validReviewStamp(reviewer:unknown,time:unknown):boolean{
 return reviewer===null&&time===null||identity(reviewer)&&(
  typeof time==='number'&&Number.isSafeInteger(time)&&time>=0||
  typeof time==='string'&&Number.isFinite(Date.parse(time))&&/(?:Z|[+-]\d{2}:\d{2})$/u.test(time))
}

export function draftResponseVersionsScenarioView(primaryKey:string):ViewMetadata{
 const view=originalRegistrationView(primaryKey,['projectId'],outputFields)
 return {...view,queryConfig:{...view.queryConfig,pagination:'paged',allPages:true}}
}

/** 保留整个原查询的逐行证明；当前准用和答复核定由各自责任域继续给证。 */
export async function readDraftResponseVersions(host:ContentRevisionReadHost,selection:readonly Selection[],nodeIds:readonly string[]){
 const {projectId,scenarioId,runtime}=host
 host.assertCurrent()
 const wanted=new Map(selection.map(item=>[item.responseId,{...item}]))
 if(!identity(projectId)||!identity(scenarioId)||wanted.size!==selection.length||selection.some(item=>
  ![item.responseId,item.assignmentId,item.lineageId,item.version].every(identity)))throw Error(error)
 if(!wanted.size)return Object.freeze({versions:[],factIds:[],assertCurrent:host.assertCurrent})
 const key=buildDataViewKey(model,viewName,scenarioId),view=runtime.resolveView(key)
 const valid=()=>view?.dataTable?.modelBinding?.modelName===model&&view.commitMode==='staged'&&
  view.queryConfig.autoQuery===false&&view.queryConfig.cacheType==='none'&&
  view.queryConfig.pagination==='paged'&&view.queryConfig.allPages===true&&
  (view.queryConfig.fields===undefined||outputFields.every(field=>view.queryConfig.fields?.includes(field)))&&
  hasContentScopeCondition(view,'projectId',{Type:'GetInputParam',ParamName:'projectId'})
 if(!view||!valid()||view.hasEditingChanges())throw Error(error)
 assertRegistrationViewRefreshable(view,error)
 view.queryContext={...view.queryContext,projectId}
 view.queryConfig={...view.queryConfig,maxRows:wanted.size+1}
 view.filterExpression={field:'id',operator:'in',value:[...wanted.keys()]}
 const filter=JSON.stringify(view.filterExpression)
 const assertScope=()=>{
  host.assertCurrent()
  if(runtime.resolveView(key)!==view||!valid()||view.loadingError||view.hasEditingChanges()||
   view.queryContext['projectId']!==projectId||view.queryConfig.maxRows!==wanted.size+1||
   JSON.stringify(view.filterExpression)!==filter)throw Error(error)
 }
 await view.refresh()
 assertScope()
 if(!view.isCompleteResult(wanted.size))throw Error(error)
 const resultProof=view.captureReadResult(),rowProofs:Array<()=>void>=[],seen=new Set<string>()
 const responses=view.rows.map(row=>{
  if(optional.some(field=>view.fieldAccess(row,field).read!=='visible'))throw Error(error)
  const proof=view.captureReadRow(row,[...fields,...optional.filter(field=>Object.hasOwn(row,field))])
  proof()
  const {id,assignmentId,lineageId,version,revisionId,statement,data,chapterId,anchorNodeId,deviation,answerLocation,promiseRefs,evidenceRefs}=row
  const {reviewedBy,reviewedAt}=row
  const matched=identity(id)?wanted.get(id):undefined
  if(!identity(id)||!matched||seen.has(id)||row['projectId']!==projectId||matched.assignmentId!==assignmentId||
   matched.lineageId!==lineageId||matched.version!==version||!identity(revisionId)||typeof statement!=='string'||
   chapterId!==null&&chapterId!==undefined||anchorNodeId!==null&&anchorNodeId!==undefined||
   deviation!==null&&deviation!=='NONE'&&deviation!=='POSITIVE'&&deviation!=='NEGATIVE'||
   answerLocation===null||answerLocation===undefined||!Array.isArray(promiseRefs)||!Array.isArray(evidenceRefs)||
   !validReviewStamp(reviewedBy,reviewedAt))throw Error(error)
  seen.add(id)
  rowProofs.push(proof)
  return {id,assignmentId:matched.assignmentId,lineageId:matched.lineageId,version:matched.version,revisionId,statement,data,
   deviation,answerLocation,promiseRefs,evidenceRefs,reviewedBy,reviewedAt}
 })
 assertRevisionResponseText(responses,nodeIds)
 const factIds=[...new Set(readIndependentResponseFactOccurrences(responses,selection).map(item=>item.factId))].sort()
 const versions=await Promise.all(responses.map(async response=>Object.freeze({responseId:response.id,
  assignmentId:response.assignmentId,payloadHash:await hashCanonicalSnapshotText(canonicalSnapshotValue(response))})))
 versions.sort((left,right)=>left.responseId<right.responseId?-1:left.responseId>right.responseId?1:0)
 const assertCurrent=()=>{assertScope();resultProof();for(const proof of rowProofs)proof()}
 assertCurrent()
 return Object.freeze({versions:Object.freeze(versions),factIds:Object.freeze(factIds),assertCurrent})
}
