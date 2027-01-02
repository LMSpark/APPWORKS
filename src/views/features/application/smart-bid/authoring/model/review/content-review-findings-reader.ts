/**
 * @module app:views/features/application/smart-bid/authoring/model/review/content-review-findings-reader
 * 职责：批读固定目标及检查器版本的原 CheckFinding 记录。
 * 边界：零问题只证明查询结果为零；已完成检查及用途许可仍由独立原记录证明。
 * AI用途：按目标摘要和检查器摘要配对问题，单独确认检查是否完成。
 */
import {buildDataViewKey,type DataViewFilterTree,type ViewMetadata} from '@spark-appworks/spark-data'
import {canonicalSnapshotValue} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {assertRegistrationViewRefreshable,matchesRegistrationBindings} from '../../../authority/original-registration-view'
import type {ContentRevisionReadHost} from '../content-revision-reader'
import type {projectReviewChecks} from '@/views/features/application/smart-bid/domain/content/review/review-check-evidence'

/** 用目标和检查器两项摘要限定本次问题读取。 */
type FindingSelection=Readonly<{
  /** 核对当前受检对象是否仍与原对象一致。 */
  targetHash:string;
  /** 用于识别执行本次核查的规则或检查实现。 */
  checkerHash:string
}>
/** 交给审定检查投影的单项问题记录。 */
type ReviewFinding=Parameters<typeof projectReviewChecks>[1][number]
/** 把已完成检查绑定到对应目标与检查器版本。 */
type CompletedCoverage=Parameters<typeof projectReviewChecks>[0][number]&FindingSelection
const fields=['id','projectId','targetHash','checkerHash','anchor','code','severity','status','message']
const isDigest=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/u.test(value)
const key=(targetHash:unknown,checkerHash:unknown)=>JSON.stringify([targetHash,checkerHash])

/** 同项目所选检查范围按完整分页回读。 */
export function selectedReviewFindingsView():ViewMetadata{
 return {commitMode:'staged',autoLoad:false,autoSelectFirst:false,autoCurrentFirst:false,
  scopeFilter:{field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}},
  queryConfig:{autoQuery:false,cacheType:'none',pagination:'paged',allPages:true,fields:[...fields]}}
}

export async function readContentReviewFindings(host:ContentRevisionReadHost,selections:readonly FindingSelection[]){
 const {runtime,scenarioId,projectId}=host
 const fixed=selections.map(item=>key(item.targetHash,item.checkerHash))
 const assertHost=()=>{
  host.assertCurrent()
  if(host.projectId!==projectId||host.runtime!==runtime||host.scenarioId!==scenarioId||
   selections.length!==fixed.length||selections.some((item,i)=>key(item.targetHash,item.checkerHash)!==fixed[i]))
   throw Error('CONTENT_REVIEW_FINDINGS_STALE')
 }
 assertHost()
 if(!identity(scenarioId)||!identity(projectId)||selections.some(item=>!isDigest(item.targetHash)||!isDigest(item.checkerHash)))
  throw Error('CONTENT_REVIEW_FINDINGS_SCOPE')
 const pairs=new Map(selections.map(item=>[key(item.targetHash,item.checkerHash),item]))
 if(!pairs.size)return Object.freeze({records:Object.freeze([]),assertCurrent:assertHost})
 const dataViewKey=buildDataViewKey('CheckFinding','selectedReviewFindings',scenarioId),view=runtime.resolveView(dataViewKey)
 const valid=()=>view?.dataTable?.modelBinding?.modelName==='CheckFinding'&&view.commitMode==='staged'&&
  view.queryConfig.autoQuery===false&&view.queryConfig.allPages===true&&view.queryConfig.pagination==='paged'&&
  (view.queryConfig.cacheType===undefined||view.queryConfig.cacheType==='none')&&matchesRegistrationBindings(view,[['projectId','projectId']])
 if(!view||!valid()||view.hasEditingChanges())throw Error('CONTENT_REVIEW_FINDINGS_VIEW_REQUIRED')
 assertRegistrationViewRefreshable(view,'CONTENT_REVIEW_FINDINGS_STALE')
 const filter:DataViewFilterTree={logic:'or',filters:[...pairs.values()].map(({targetHash,checkerHash})=>({logic:'and',filters:[
  {field:'targetHash',operator:'eq',value:targetHash},{field:'checkerHash',operator:'eq',value:checkerHash},
 ]}))}
 view.queryContext={...view.queryContext,projectId};view.filterExpression=filter
 const signature=JSON.stringify(view.filterExpression)
 const assertScope=()=>{
  assertHost()
  if(!valid()||runtime.resolveView(dataViewKey)!==view||view.hasEditingChanges()||view.queryContext['projectId']!==projectId||
   JSON.stringify(view.filterExpression)!==signature)throw Error('CONTENT_REVIEW_FINDINGS_STALE')
 }
 const read=await view.requestRefresh({defer:false});assertScope()
 if(read.refreshStatus==='invalidated')throw Error('CONTENT_REVIEW_FINDINGS_STALE')
 if(read.refreshStatus!=='read')throw Error('CONTENT_REVIEW_FINDINGS_INCOMPLETE')
 const assertResult=view.captureReadResult()
 if(!view.isCompleteResult())throw Error('CONTENT_REVIEW_FINDINGS_INCOMPLETE')
 const seen=new Set<string>(),proofs:Array<()=>void>=[]
 const records=view.rows.map(row=>{
  const {id,targetHash,checkerHash}=row
  if(row['projectId']!==projectId||!identity(id)||seen.has(id)||!pairs.has(key(targetHash,checkerHash)))
   throw Error('CONTENT_REVIEW_FINDINGS_SCOPE')
  seen.add(id);proofs.push(view.captureReadRow(row,fields))
  return Object.freeze(Object.fromEntries(fields.map(field=>[field,row[field]])))
 })
 const assertCurrent=()=>{assertScope();assertResult();for(const proof of proofs)proof()}
 assertCurrent()
 return Object.freeze({records:Object.freeze(records),assertCurrent})
}

/** 用正式完成覆盖固定查询边界；问题必须落在同一目标、原检查器和原锚点。 */
export async function readFindingsForCompletedCoverage(host:ContentRevisionReadHost,source:Readonly<{
 projectId:string;revisionId:string;completed:readonly CompletedCoverage[];assertCurrent:()=>void
 resolveAnchor:(anchor:unknown)=>Pick<ReviewFinding,'kind'|'targetId'>
}>){
 host.assertCurrent();source.assertCurrent()
 const {revisionId}=source
 if(source.projectId!==host.projectId||!identity(revisionId))throw Error('CONTENT_REVIEW_FINDINGS_SCOPE')
 const completed=structuredClone(source.completed)
 const targetKey=(kind:string,targetId:string,selectionKey:string)=>JSON.stringify([kind,targetId,selectionKey])
 const byTarget=new Map(completed.map(item=>[targetKey(item.kind,item.targetId,key(item.targetHash,item.checkerHash)),item]))
 if(byTarget.size!==completed.length)throw Error('CONTENT_REVIEW_FINDINGS_SCOPE')
 const {projectId,scenarioId,runtime}=host,{resolveAnchor}=source
 const original=canonicalSnapshotValue(completed)
 const assertCurrent=()=>{
  host.assertCurrent();source.assertCurrent()
  if(host.projectId!==projectId||host.scenarioId!==scenarioId||host.runtime!==runtime||source.projectId!==projectId||
   source.revisionId!==revisionId||source.resolveAnchor!==resolveAnchor||canonicalSnapshotValue(source.completed)!==original||
   canonicalSnapshotValue(completed)!==original)throw Error('CONTENT_REVIEW_FINDINGS_STALE')
 }
 const batch=await readContentReviewFindings({...host,assertCurrent},completed)
 batch.assertCurrent()
 const findings=batch.records.map((record):ReviewFinding=>{
  const {kind,targetId}=source.resolveAnchor(record['anchor'])
  const coverage=byTarget.get(targetKey(kind,targetId,key(record['targetHash'],record['checkerHash'])))
  const {id,severity,status}=record
  if(!coverage||!identity(id)||(severity!=='BLOCK'&&severity!=='CONFIRM'&&severity!=='HINT')||
   (status!=='OPEN'&&status!=='RESOLVED'&&status!=='WAIVED'&&status!=='STALE'))throw Error('CONTENT_REVIEW_FINDINGS_SCOPE')
  return Object.freeze({kind,targetId,effectiveHash:coverage.effectiveHash,id,severity,status})
 })
 batch.assertCurrent()
 return Object.freeze({projectId:host.projectId,revisionId,completed:Object.freeze(completed),findings:Object.freeze(findings),
  assertCurrent:batch.assertCurrent})
}
