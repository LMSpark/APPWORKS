/**
 * @module app:lowcode/resources/structured-config/logic-view/resource
 * 职责：从正式场景配置装配目录、设计及按需元数据；目标仅为本次viewId。
 * 边界：查询在PageRuntime注入输入后执行，保存与未知结果由原DataView承担。
 * AI用途：装配设计页时把同一目标传给目录与元数据场景，分别使用参数和输出视图。
 */
import {lowcodeApi} from '../../../lowcode-http'
import {RequestState,type DataSet} from '@spark-appworks/spark-data'
import { DATA_SPACE_DESIGN_FORM_KEY } from '@/platform-adapters/api'
import type {PageRuntime,PageRuntimeOptions} from '@spark-appworks/spark-project-model'
import {loadLowcodeRuntimeScenario} from '../../../data-space/runtime'
import {readStructuredConfigScope} from '../catalog'
import {isRecord} from '@spark-appworks/spark-utils'
import {bindParameterRules} from './output/parameter-rules'
import {LOGIC_VIEW_DESIGN_VIEW} from './design-ops'
import {LogicViewSourceViews} from './source-views'
import {LogicViewOutputEdit} from './output/publication-edit'
import {checkInterfaceInputs,logicViewParameterReferences,readParameterBindings} from './output/publication-inputs'
import {compileLogicViewOutputFields} from './output/publication-plan'

/** 逻辑视图的静态装配入口，按场景加载设计与元数据并准备输出登记，无需构造实例。 */
export class LowcodeLogicView {
 /** 目录入口引用的导航场景标识。 */
 static readonly navigationScenarioId='EB720370EF06A5A656838F87E0716D6B'
 /** 装配资源目录时使用的正式模型名。 */
 static readonly catalogMetaName='Base_DataViewList'
 /** 承载参数配置的场景标识。 */
 static readonly parameterScenarioId=DATA_SPACE_DESIGN_FORM_KEY
 /** 参数视图绑定的正式模型名。 */
 static readonly parameterModelName='_Base_ParamList'
 /** 视图自身参数与接口来源参数共用模型，使用独立命名视图保留各自查询和编辑身份。 */
 static readonly parameterViewId='logicViewParameters'
 /** 正式输出发布与来源字段读取分开跟踪编辑及提交。 */
 static readonly outputFieldViewId='logicViewOutputFields'

 /** Loader只装配正式结构（含设计文件视图）；业务查询须等待PageRuntime注入viewId。 */
 static async loadCatalog(scenarioId:string):Promise<DataSet>{
  if(scenarioId!==this.navigationScenarioId)throw Error('逻辑视图目录场景身份不匹配')
  const projectId=lowcodeApi.readRequestScope().headers['X-AppId'];if(!projectId)throw Error('请先选择执行应用')
  const dataSet=await loadLowcodeRuntimeScenario({projectId,scenarioId})
  const catalog=dataSet.getView(this.catalogMetaName)?.dataTable
  catalog?.setCrudConfig({...catalog.crudConfig,requireOriginalReceipt:true})
  return dataSet
 }
 /** 声明同一次工具调用的两个正式空间；元数据空间延后到实际显示参数或来源时装配。 */
 static editorRuntimeOptions(input:Readonly<{scenarioId:string;viewId:string}>):PageRuntimeOptions{
  const {scenarioId,viewId}=input
  if(scenarioId!==this.navigationScenarioId||!viewId.trim())throw Error('逻辑视图工作区目标无效')
  const {assertCurrent}=readStructuredConfigScope('逻辑视图工作区'),projectId=lowcodeApi.readRequestScope().headers['X-AppId']
  if(!projectId)throw Error('请先选择执行应用')
  return{scenarioIds:[scenarioId,this.parameterScenarioId],deferredScenarioIds:[this.parameterScenarioId],
   scenarioInputs:{[scenarioId]:{viewId},[this.parameterScenarioId]:{viewId}},loadScenario:async id=>{
    assertCurrent()
    if(id!==scenarioId&&id!==this.parameterScenarioId)throw Error('逻辑视图工作区未声明该空间')
    const dataSet=await (id===scenarioId?this.loadCatalog(id):loadLowcodeRuntimeScenario({projectId,scenarioId:id}))
    try{
     assertCurrent()
     if(id===this.parameterScenarioId){
      const outputs=dataSet.getView('Base_TblField',this.outputFieldViewId)?.dataTable
      outputs?.setCrudConfig({...outputs.crudConfig,requireOriginalReceipt:true})
      const parameters=dataSet.getView(this.parameterModelName,this.parameterViewId)?.dataTable
      parameters?.setCrudConfig({...parameters.crudConfig,requireOriginalReceipt:true})
     }
     return dataSet
    }catch(cause){dataSet.destroy();throw cause}
   }}
 }
 /** 只查询本次正式编辑目标，不查询目录全集，不自动加载其它工作区。 */
 static async prepareEditor(page:PageRuntime):Promise<void>{
  const dataSet=page.getDataSet(this.navigationScenarioId),view=dataSet?.getView(this.catalogMetaName,'editorTarget'),target=page.call.scenarioInputs?.[this.navigationScenarioId]?.['viewId']
  if(!dataSet||!view||typeof target!=='string'||!target.trim()||view.queryContext['viewId']!==target)throw Error('逻辑视图编辑目标尚未注入')
  const {assertCurrent}=readStructuredConfigScope('逻辑视图目标')
  view.validateQueryResult=result=>{assertCurrent();const row=result.rows[0];if(page.getDataSet(this.navigationScenarioId)!==dataSet||view.queryContext['viewId']!==target||result.rows.length!==1||!row||result.rowKey(row)!==target||result.fieldAccess(target,'rowid').read!=='visible')throw Error('逻辑视图目录目标不存在或不唯一')}
  await view.refresh();assertCurrent();if(view.loadingError)throw view.loadingError
  const row=view.rows[0];if(!row||view.getPkKey(row)!==target)throw Error('逻辑视图目录目标不存在或不唯一');view.setCurrentRow(row)
 }
 /** 参数与来源共享同一按需实例；只查询参数命名视图，保留其它视图和既有草稿。 */
 static async ensureParameters(page:PageRuntime):Promise<DataSet>{
  return this.ensureMetadataView(page,{modelName:this.parameterModelName,viewId:this.parameterViewId,primaryKey:'parid',targetField:'pid'})
 }
 /** 只完整读取本次逻辑视图的正式输出，不查询其他目标或覆盖参数草稿。 */
 static async ensureOutputFields(page:PageRuntime):Promise<DataSet>{
  return this.ensureMetadataView(page,{modelName:'Base_TblField',viewId:this.outputFieldViewId,primaryKey:'rowid',targetField:'tblid'})
 }
 /** 发布前重新核来源并编译输出；值只暂存在原输出DataView，参数不参加。 */
 static async prepareOutputPublication(input:Readonly<{page:PageRuntime;design:unknown;assertCurrent:()=>void}>):Promise<LogicViewOutputEdit>{
  input.assertCurrent();const {design,page}=input
  const node:unknown=Array.isArray(design)&&design.length===1?design[0]:undefined
  if(!isRecord(node)||typeof node['Type']!=='string'||typeof node['DbId']!=='string'||typeof node['MetaName']!=='string')throw Error('输出发布尚未确认该设计来源形态')
  const dataSet=await this.ensureOutputFields(page);input.assertCurrent()
  const reader=new LogicViewSourceViews(dataSet),target={Type:node['Type'],DbId:node['DbId'],MetaName:node['MetaName']}
  const source=await reader.prepareStored(target);input.assertCurrent()
  // 来源按正式键和成员语义对账，忽略行返回次序及展示标题变化。
  const signature=(current:typeof source)=>JSON.stringify([current.source.id,current.model.Type,current.model.DbId,
   current.model.DbName,current.model.MetaName,current.memberKeys?.map(key=>JSON.stringify(key)).sort(),
   current.fields.map(field=>JSON.stringify([field.type,field.Name,field.FieldType,field.IsPKey])).sort()])
  const viewId=page.call.scenarioInputs?.[this.parameterScenarioId]?.['viewId']
  if(typeof viewId!=='string'||!viewId)throw Error('输出发布缺少正式目标')
  const original=signature(source)
  checkInterfaceInputs(node,source)
  const names=logicViewParameterReferences(design)
  const readBindings=async()=>{
   const parameters=dataSet.getView(this.parameterModelName,this.parameterViewId)
   if(parameters?.hasUnconfirmedSave||parameters?.mutating)throw Error('参数保存尚未确认，不能继续发布')
   if(!names.size)return
   if(!parameters)throw Error('视图参数未装配')
   const bindings=await readParameterBindings(parameters,viewId,names)
   if(parameters.hasUnconfirmedSave||parameters.mutating)throw Error('参数保存尚未确认，不能继续发布')
   input.assertCurrent()
   return bindings
  }
  const bindings=await readBindings()
  const verifySource=async()=>{
   input.assertCurrent()
   const latest=await reader.prepareStored(target)
   input.assertCurrent()
   if(signature(latest)!==original)throw Error('逻辑视图正式来源已变化，请重新核对字段与参数')
   if(await readBindings()!==bindings)throw Error('视图参数已被替换，请重新核对引用')
  }
  return new LogicViewOutputEdit({dataSet,viewId,fields:compileLogicViewOutputFields({design,source}),verifySource,assertCurrent:input.assertCurrent})
 }
 private static async ensureMetadataView(page:PageRuntime,spec:Readonly<{modelName:string;viewId:string;primaryKey:string;targetField:string}>):Promise<DataSet>{
  const {assertCurrent}=readStructuredConfigScope('逻辑视图元数据'),dataSet=await page.ensureScenarioLoaded(this.parameterScenarioId)
  assertCurrent()
  const view=dataSet.getView(spec.modelName,spec.viewId),target=page.call.scenarioInputs?.[this.parameterScenarioId]?.['viewId']
  if(view?.primaryKey!==spec.primaryKey||view.dataTable?.modelBinding?.modelName!==spec.modelName||typeof target!=='string'||!target.trim()||view.queryContext['viewId']!==target)throw Error('逻辑视图元数据身份不匹配')
  view.validateQueryResult=result=>{
   assertCurrent()
   if(!result.countReported||result.rows.length!==result.total)throw Error('逻辑视图元数据尚未完整读取')
   if(page.getDataSet(this.parameterScenarioId)!==dataSet||view.queryContext['viewId']!==target||result.rows.some(row=>row[spec.targetField]!==target||result.fieldAccess(result.rowKey(row),spec.targetField).read!=='visible'))throw Error('逻辑视图元数据返回目标之外的记录')
  }
  if(spec.viewId===this.parameterViewId)bindParameterRules(view,target,()=>{
   assertCurrent()
   const file=page.getDataSet(this.navigationScenarioId)?.getView(LOGIC_VIEW_DESIGN_VIEW)
   if(!file||page.getDataSet(this.parameterScenarioId)!==dataSet||view.destroyed||view.queryContext['viewId']!==target
    ||file.queryContext['viewId']!==target)throw Error('逻辑视图参数工作区已变化')
   return file
  })
  if(view.requestState!==RequestState.Loaded){await view.refresh();assertCurrent();if(view.loadingError)throw view.loadingError}
  // 从原正式结果取声明，同时由查询owner核对已缓存结果的原应用/登录scope；不比较含草稿的本地行数。
  if(!view.countReported)throw Error('逻辑视图元数据尚未完整读取')
  return dataSet
 }
}
