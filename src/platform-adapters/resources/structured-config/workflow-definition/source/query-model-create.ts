/**
 * @module app:lowcode/resources/structured-config/workflow-definition/source/query-model-create
 * 职责：在当前工作流元数据实例内复用原模型新增命令，明确查询模型的归属和requestType。
 * 边界：不复制来源、字段、权限或保存逻辑；不创建节点、不执行流程。
 * AI用途：为查询、复制或数据操作选择建模入口，核对模型归属及请求类型。
 */
import {RequestState,type DataSet,type DataView} from '@spark-appworks/spark-data'
import type {PageDataSpaceModelSourceReader} from '@/platform-adapters/data-space/model-source/source-catalog'
import {createModelCreateHandle,createModelCreateHost,type ModelCreateHandle} from '@/platform-adapters/data-space/model-source/model/model-create-session'

/** 当前工作流的查询模型新增输入；来源读取器已绑定同一实例及执行应用。 */
type WorkflowQueryModelCreateInput=Readonly<{
 /** 当前调用装配的空间实例，按表和视图定位数据。 */
 dataSet:DataSet
 /** 定位当前执行或设计所依据的工作流定义。 */
 workflowId:string
 /** 本次节点读取的来源集合。 */
 sources:PageDataSpaceModelSourceReader
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent():void
}>
/** 已核定数据库表目标的行写操作类型；输入由所属模型的inputParams字段承接。 */
export type WorkflowDataOperation = 'add' | 'edit' | 'delete'

/** 查询模型入口不暴露绕过来源准备的数组创建命令。 */
type WorkflowQueryModelCreateHandle=Omit<ModelCreateHandle,'createArray'|'fork'>
function clean(view:DataView):void{
 if(view.destroyed||view.mutating||view.hasUnconfirmedSave||view.hasEditingChanges()||view.dirtyTracking.hasPendingChanges()
  ||view.requestState===RequestState.Loading||view.requestState===RequestState.Preparing)throw Error('请先处理当前查询模型目录或字段的修改')
}
/** 按需读取完整核名目录和同ID参数定义，返回原模型新增owner；保存范围仍由原owner捕获。 */
async function openWorkflowModelCreate(input:WorkflowQueryModelCreateInput,operation:'query'|'copy'|WorkflowDataOperation):Promise<WorkflowQueryModelCreateHandle>{
 const {dataSet,workflowId,sources}=input
 const sourceModel=operation==='query'||operation==='copy'
 const definition=dataSet.getView('Base_WorkflowDefinition'),parameters=dataSet.getView('Base_DataSet')
 const models=dataSet.getView('Base_DataModel','modelCatalog'),fields=dataSet.getView('Base_DataModel_Field','modelInputFields')
 if(!workflowId.trim()||!definition||!parameters||!models||!fields)throw Error('工作流查询模型正式视图缺失')
 let parametersValidated=false
 const parameterOwner=()=>{
  const parameter=parameters.rows[0]
  if(parameters.loadingError||parameters.requestState!==RequestState.Loaded||parameters.rows.length!==1||!parameter
   ||parameters.fieldAccess(parameter,'rowid').read!=='visible'||parameters.fieldAccess(parameter,'Type').read!=='visible'
   ||parameters.getPkKey(parameter)!==workflowId||parameter['Type']!=='workflow')throw Error('工作流同ID参数定义缺失或归属不符')
 }
 const guard=()=>{
  input.assertCurrent()
  if(dataSet.destroyed||dataSet.getView('Base_WorkflowDefinition')!==definition||dataSet.getView('Base_DataSet')!==parameters
   ||dataSet.getView('Base_DataModel','modelCatalog')!==models||dataSet.getView('Base_DataModel_Field','modelInputFields')!==fields
   ||definition.queryContext['workflowId']!==workflowId||parameters.queryContext['workflowId']!==workflowId)throw Error('工作流查询目标已变化')
  const row=definition.rows[0]
  if(definition.requestState!==RequestState.Loaded||definition.loadingError||definition.rows.length!==1||!row
   ||definition.fieldAccess(row,'rowid').read!=='visible'||definition.getPkKey(row)!==workflowId)throw Error('工作流定义不存在或身份不可读')
  if(parametersValidated)parameterOwner()
 }
 guard();clean(models);clean(fields);clean(parameters)
 await parameters.refresh();guard()
 parameterOwner();parametersValidated=true
 clean(models);clean(fields)
 models.queryContext={...models.queryContext,dataSpaceId:workflowId}
 fields.queryContext={...fields.queryContext,dataSpaceId:workflowId}
 await models.refresh();guard()
 if(models.loadingError||models.requestState!==RequestState.Loaded)throw models.loadingError??Error('工作流模型目录读取失败')
 const boundSources:PageDataSpaceModelSourceReader={
  query:(query,metadata)=>sources.query(query,metadata),
  async prepare(source,metadata,options){
   guard()
   if(!sourceModel&&source.type!=='table')throw Error('操作节点当前只承接正式数据库表目标；其他来源执行合同尚未核定')
   const prepared=await sources.prepare(source,metadata,{...options,missingInputType:'preserve',...sourceModel?{}:{purpose:'operation-target' as const}})
   guard()
   return{...prepared,model:{...prepared.model,requestType:operation},
    ...(sourceModel?{}:{fields:prepared.fields.map(field=>({...field,type:'inputParams' as const,IsOutput:0,ValueFun:''}))})}
  },
 }
 const handle=createModelCreateHandle(createModelCreateHost({dataSet,targetId:workflowId,sources:boundSources,
  views:{models:'modelCatalog',fields:'modelInputFields'},lifecycle:{assertCurrent:guard,onDispatch(){}}}))
 return{getState:handle.getState,setName:handle.setName,preview:handle.preview,discard:handle.discard,save:handle.save,
  verify:handle.verify,abandonNotApplied:handle.abandonNotApplied,discardLocalChanges:handle.discardLocalChanges}
}

/** 复用原模型owner创建查询来源；查询字段与来源语义保持原合同。 */
export function openWorkflowQueryModelCreate(input:WorkflowQueryModelCreateInput):Promise<WorkflowQueryModelCreateHandle>{
 return openWorkflowModelCreate(input,'query')
}
/** 创建迁移来源模型，保留查询字段与输出，正式requestType为copy；不选择或写入迁移目标。 */
export function openWorkflowCopyModelCreate(input:WorkflowQueryModelCreateInput):Promise<WorkflowQueryModelCreateHandle>{
 return openWorkflowModelCreate(input,'copy')
}
/** 创建操作目标模型；字段作为待显式配置的输入，不继承来源值函数，也不执行业务操作。 */
export function openWorkflowOperationModelCreate(input:WorkflowQueryModelCreateInput,operation:WorkflowDataOperation):Promise<WorkflowQueryModelCreateHandle>{
 if(!['add','edit','delete'].includes(operation))throw Error('操作节点类型无效')
 return openWorkflowModelCreate(input,operation)
}
