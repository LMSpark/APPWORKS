/**
 * @module app:views/features/application/smart-bid/authority/original-registration-view
 * 职责：按固定请求从授权登记命名视图捕获可读原行。
 */
import {buildDataViewKey,RequestState,type DataView,type ViewMetadata} from '@spark-appworks/spark-data'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {hasContentScopeCondition} from '../authoring/model/content-revision-reader'

type RegistrationViewHost=Readonly<{
 scenarioId:string;runtime:{resolveView:(key:string)=>DataView|undefined};assertCurrent:()=>void
}>
/** 业务可校验命名视图的原查询条件，仍由 DataView 查询和验证正式结果。 */
type RegistrationViewTarget=Readonly<{
 model:string;viewName?:string;assertQueryScope?:(view:DataView)=>void
}>
const error='ORIGINAL_REGISTRATION_VIEW_REQUIRED'

/** 配置手动精确查询，字段权限仍取正式查询回执。 */
export function originalRegistrationView(primaryKey:string,keys:readonly string[],fields:readonly string[]):ViewMetadata{
 if(!identity(primaryKey))throw Error(error)
 return {commitMode:'staged',autoLoad:false,autoSelectFirst:false,autoCurrentFirst:false,
  scopeFilter:{logic:'and',filters:keys.map(field=>({field,operator:'eq',value:{Type:'GetInputParam',ParamName:field}}))},
  queryConfig:{autoQuery:false,cacheType:'none',pagination:'none',fields:[...new Set([primaryKey,...keys,...fields])]}}
}

/** 先保护本次查询的源视图，避免改变其它在途读取的输入。 */
export function assertRegistrationViewRefreshable(view:DataView,message:string):void{
 view.assertResultReplacementAllowed()
 if(view.refreshPending||view.mutating||view.requestState===RequestState.Preparing||view.requestState===RequestState.Loading)throw Error(message)
}

/** 取同请求唯一原行、保留空查询证明，由业务读取器确认状态和可读字段。 */
export async function readOriginalRegistrationView(host:RegistrationViewHost,target:RegistrationViewTarget,
 request:Readonly<Record<string,string>>){
 const {scenarioId,runtime}=host
 const {model,viewName='originalRegistration'}=target
 host.assertCurrent()
 if(!identity(scenarioId))throw Error(error)
 const filters=Object.entries(request),fields=Object.keys(request)
 const key=buildDataViewKey(model,viewName,scenarioId),view=runtime.resolveView(key)
 const valid=()=>view?.dataTable?.modelBinding?.modelName===model&&view.commitMode==='staged'&&
  view.queryConfig.autoQuery===false&&(view.queryConfig.cacheType===undefined||view.queryConfig.cacheType==='none')&&
  fields.every(field=>hasContentScopeCondition(view,field,{Type:'GetInputParam',ParamName:field}))
 if(!view||!valid()||view.hasEditingChanges())throw Error(error)
 assertRegistrationViewRefreshable(view,error)
 target.assertQueryScope?.(view)
 view.queryContext={...view.queryContext,...request}
 const assertScope=()=>{
  host.assertCurrent()
  if(runtime.resolveView(key)!==view||!valid()||view.hasEditingChanges()||
   filters.some(([field,value])=>view.queryContext[field]!==value))throw Error(error)
  target.assertQueryScope?.(view)
 }
 assertScope()
 const refreshed=await view.requestRefresh({defer:false})
 if(refreshed.refreshStatus!=='read'||view.loadingError)throw Error(error)
 assertScope()
 if(view.countReported!==true||view.nextPageAvailable===true||view.rows.length>1||view.total!==view.rows.length)
  throw Error(error)
 const assertResult=view.captureReadResult(),row=view.rows[0]
 const assertCurrent=()=>{
  assertScope()
  if(view.loadingError)throw Error(error)
  assertResult()
 }
 if(row&&filters.some(([field,value])=>row[field]!==value))throw Error(error)
 return {row,assertCurrent,captureFields:(required:readonly string[])=>{
  if(!row)throw Error(error)
  const assertRow=view.captureReadRow(row,[...fields,...required])
  return ()=>{assertCurrent();assertRow()}
 }}
}
