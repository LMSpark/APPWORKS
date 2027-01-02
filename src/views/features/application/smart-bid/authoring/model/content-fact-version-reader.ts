import type { DataViewKey } from '@spark-appworks/spark-data'
/**
 * @module app:views/features/application/smart-bid/authoring/model/content-fact-version-reader
 * 职责：在正文宿主原DataView读取精确事实键及版本，保留原事实和来源决定引用。
 * 边界：不选择最新版本、不证明基线成员或本次用途许可、不扩展字段、不保存。
 * AI用途：基线成员确定后消费原版本；未接通基线时只能作为待核原记录展示。
 */
import {buildDataViewKey,type DataView} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable} from '../../authority/original-registration-view'
import {hasCompleteSingleContentResult,hasContentScopeCondition,type ContentRevisionReadHost} from './content-revision-reader'
import {canonicalSnapshotValue} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {identity} from '@/views/features/application/smart-bid/domain/identity-shared'
import type {prepareApprovedCommitmentFacts} from '@/views/features/application/smart-bid/domain/content/references/commercial/commitment-approval-coverage'

/** factId为项目内事实键；version是显式原版本，不从状态或当前项目指针推导。 */
export type ContentFactVersionSelection=Readonly<{
  /** 在指定基线内定位被引用的事实。 */
  factId:string;
  /** 与对象身份配对使用的版本值，核对时保持原版本。 */
  version:number
}>
/** 原版本可读证明；两个待核标志不因status=ADOPTED而消失。 */
export type ContentFactVersionBinding=Readonly<{
 /** 在本次页面调用内定位已声明视图的绑定地址。 */
 dataViewKey:DataViewKey;
   /** 要求检查对象确实属于所选基线。 */
   requiresBaselineMembershipCheck:true;
   /** 要求按本次用途重新核验可用性，历史通过记录不能代替。 */
   requiresUseCheck:true;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
const fields=['id','projectId','key','version','kind','value','unit','sourceIds','claimId','scopeRef','decisionRefs','dependencyRefs','promiseTerms','sourceRecord','status']
function validScope(view:DataView):boolean{
 return view.dataTable?.modelBinding?.modelName==='FactVersion'&&view.commitMode==='staged'&&view.filterExpression===undefined
  &&['projectId','key','version'].every(field=>hasContentScopeCondition(view,field,{Type:'GetInputParam',ParamName:field}))
}

/** 精确参数只交原常驻范围查询；零值、null、空串及原决定引用保持原字段，不复制业务真源。 */
export async function readContentFactVersion(host:ContentRevisionReadHost,input:ContentFactVersionSelection):Promise<ContentFactVersionBinding>{
 const {runtime,scenarioId,projectId,assertCurrent:assertHost}=host,{factId,version}=input
 assertHost()
 if(!identity(scenarioId)||!identity(projectId)||!identity(factId)||!Number.isSafeInteger(version)||version<0)
  throw Error('CONTENT_FACT_VERSION_IDENTITY_REQUIRED')
 const dataViewKey=buildDataViewKey('FactVersion','selectedFactVersion',scenarioId),view=runtime.resolveView(dataViewKey)
 if(!view||!validScope(view))throw Error('CONTENT_FACT_VERSION_SCOPE_REQUIRED')
 if(view.hasEditingChanges())throw Error('CONTENT_FACT_VERSION_EDITING')
 assertRegistrationViewRefreshable(view,'CONTENT_FACT_VERSION_STALE')
 view.queryContext={...view.queryContext,projectId,key:factId,version}
 const assertScope=()=>{
  assertHost()
  if(runtime.resolveView(dataViewKey)!==view||!validScope(view)||view.hasEditingChanges()
   ||view.queryContext['projectId']!==projectId||view.queryContext['key']!==factId||view.queryContext['version']!==version)
   throw Error('CONTENT_FACT_VERSION_STALE')
 }
 const read=await view.requestRefresh({defer:false});assertScope()
 if(read.refreshStatus==='invalidated')throw Error('CONTENT_FACT_VERSION_STALE')
 if(read.refreshStatus!=='read')throw Error('CONTENT_FACT_VERSION_UNAVAILABLE')
 const assertResult=view.captureReadResult()
 if(!hasCompleteSingleContentResult(view))throw Error('CONTENT_FACT_VERSION_NOT_UNIQUE')
 const row=view.rows[0]
 if(!row||!identity(row['id'])||row['projectId']!==projectId||row['key']!==factId||row['version']!==version)
  throw Error('CONTENT_FACT_VERSION_UNAVAILABLE')
 const assertRow=view.captureReadRow(row,fields)
 return Object.freeze({dataViewKey,requiresBaselineMembershipCheck:true,requiresUseCheck:true,assertCurrent:()=>{
  assertScope();assertResult();assertRow()
  if(!hasCompleteSingleContentResult(view))throw Error('CONTENT_FACT_VERSION_NOT_UNIQUE')
 }})
}

/** 独立回读一个已登记事实，逐字段核原请求内容及回执指向的行身份。 */
export async function verifyRegisteredCommitmentFact(
 host:ContentRevisionReadHost,
 target:Readonly<{
  expected:ReturnType<typeof prepareApprovedCommitmentFacts>['facts'][number]
  receipt:Readonly<{key:string;id:string;version:number}>
  assertReceiptCurrent:()=>void
 }>,
){
 const {expected,receipt,assertReceiptCurrent}=target
 assertReceiptCurrent()
 if(expected.projectId!==host.projectId||expected.key!==receipt.key||!identity(receipt.id))
  throw Error('BID_FACT_REGISTERED_SCOPE')
 const binding=await readContentFactVersion({...host,assertCurrent:()=>{host.assertCurrent();assertReceiptCurrent()}},
  {factId:receipt.key,version:receipt.version})
 binding.assertCurrent()
 const row=host.runtime.resolveView(binding.dataViewKey)?.rows[0]
 if(row?.['id']!==receipt.id||row['status']!=='ADOPTED'||Object.entries(expected).some(([key,value])=>
  canonicalSnapshotValue(row[key])!==canonicalSnapshotValue(value)))
  throw Error('BID_FACT_REGISTERED_MISMATCH')
 return Object.freeze({...binding,registrationVerified:true as const})
}
