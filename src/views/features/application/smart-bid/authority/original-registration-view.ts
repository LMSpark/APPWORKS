/**
 * @module app:views/features/application/smart-bid/authority/original-registration-view
 * 职责：按固定请求从正式登记命名视图捕获可读原行。
 * 边界：原视图只按本次业务键查询，结果权限由正式 DataView 提供。
 * AI用途：回查原请求或读取精确业务指针时，用此入口区分授权空结果与查询范围失效。
 */
import {buildDataViewKey,RequestState,type DataView,type DataViewFilterTree,type DataViewKey,type ViewMetadata} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'

/** 在指定运行实例与场景解析原登记视图，并提供原调用的有效性检查。 */
type RegistrationViewHost=Readonly<{
 /** 定位本次装配或读取的场景，区别于页面工具标识。 */
 scenarioId:string;
   /** 在当前页面调用内解析场景和视图的运行实例。 */
   runtime:{resolveView:(key:DataViewKey)=>DataView|undefined};
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
/** 业务可沿现有错误合同呈现查询范围失效。 */
type RegistrationViewTarget=Readonly<{
 /** 当前绑定所指向的业务模型。 */
 model:string;
   /** 在模型内定位指定业务视图的名称。 */
   viewName?:string;
   /** 执行范围与预期目标不一致时的提示。 */
   scopeError?:string
}>
const error='ORIGINAL_REGISTRATION_VIEW_REQUIRED'

/** 委托、资源与协作页以标量参数定位原选择。增删或更换参数后，原次证据不能交给新选择。 */
export function capturePageSelection(input:Readonly<Record<string,unknown>>){
 const entries=Object.entries(input)
 return ()=>entries.length===Object.keys(input).length&&
  entries.every(([key,value])=>Object.hasOwn(input,key)&&input[key]===value)
}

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

/** 原次回读只允许约定的字段到参数映射，避免页面筛选或父行条件把已登记记录变成查空。 */
export function matchesOriginalRegistrationScope(view:DataView,bindings:ReadonlyArray<readonly [string,string]>):boolean{
 return view.filterExpression===undefined&&matchesRegistrationBindings(view,bindings)
}

/** 批量回读者单独核对本次动态筛选，这里只核固定参数与父级约束。 */
export function matchesRegistrationBindings(view:DataView,bindings:ReadonlyArray<readonly [string,string]>):boolean{
 const pending=new Map(bindings)
 const matches=(node:DataViewFilterTree):boolean=>{
  if('logic' in node)return node.logic==='and'&&node.filters.length>0&&node.filters.every(matches)
  if(!pending.has(node.field)||node.operator!=='eq'||!isRecord(node.value)||
   node.value['Type']!=='GetInputParam'||node.value['ParamName']!==pending.get(node.field))return false
  pending.delete(node.field)
  return true
 }
 const scope=view.scopeFilter
 return bindings.length>0&&pending.size===bindings.length&&!!scope&&matches(scope)&&pending.size===0&&
  view.queryConfig.parentResult===undefined&&
  !view.dataSet?.getParentCascades(view.tableName,view.viewId).length
}

function assertOriginalScope(view:DataView,fields:readonly string[],scopeError:string):void{
 if(!matchesOriginalRegistrationScope(view,fields.map(field=>[field,field])))throw Error(scopeError)
}

/** 取同请求唯一原行、保留空查询证明，由业务读取器确认状态和可读字段。 */
export async function readOriginalRegistrationView(host:RegistrationViewHost,target:RegistrationViewTarget,
 request:Readonly<Record<string,string>>){
 const {scenarioId,runtime}=host
 const {model,viewName='originalRegistration',scopeError=error}=target
 host.assertCurrent()
 if(!identity(scenarioId))throw Error(error)
 const filters=Object.entries(request),fields=Object.keys(request)
 const key=buildDataViewKey(model,viewName,scenarioId),view=runtime.resolveView(key)
 const valid=()=>view?.dataTable?.modelBinding?.modelName===model&&view.commitMode==='staged'&&
  view.queryConfig.autoQuery===false&&(view.queryConfig.cacheType===undefined||view.queryConfig.cacheType==='none')
 if(!view||!valid()||view.hasEditingChanges())throw Error(error)
 assertRegistrationViewRefreshable(view,error)
 assertOriginalScope(view,fields,scopeError)
 view.queryContext={...view.queryContext,...request}
 const assertScope=()=>{
  host.assertCurrent()
  if(runtime.resolveView(key)!==view||!valid()||view.hasEditingChanges()||
   filters.some(([field,value])=>view.queryContext[field]!==value))throw Error(error)
  assertOriginalScope(view,fields,scopeError)
 }
 assertScope()
 const refreshed=await view.requestRefresh({defer:false})
 if(!refreshed.success||refreshed.refreshStatus!=='read'||view.loadingError)throw Error(error)
 assertScope()
 if(!view.isCompleteResult()||view.rows.length>1)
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
