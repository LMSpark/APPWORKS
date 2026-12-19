/**
 * @module app:lowcode/data-space/runtime
 * 职责：读取场景绑定的正式模型与关系后装配独立运行空间。
 * 边界：应用身份由既有请求 scope 提供，异步返回检查调用代次。
 * AI用途：按绑定加载正式模型和关系，发布证明与当前模型不符时要求重新发布。
 */
import {sha256} from '@/platform-adapters/sha256-shared'
import {formatFileSnapshotName} from '@/platform-adapters/api/design/lowcode-file-identity'
import { DATA_SPACE_DESIGN_FORM_KEY, type DataSpaceApi } from '@/platform-adapters/api'
import {
  lowcodeApi,
  lowcodeCatalogRuntimeDataSpace,
  lowcodeDesignFileUpload,
  lowcodeHttp,
  readLowcodeCatalogRuntimeRequestScope,
} from '../lowcode-http'
import { createLowcodeProjectGateways } from '../project/project-gateways'
import { verifyLowcodeNativeApplicationPlan } from '../application-access/blueprint-navigation-authorization'
import {readSavedBlueprintNodeRecord, type SavedBlueprintNodeQuery} from '../project/blueprint-node-read'
import {withSavedBlueprintDataSet} from '../project/blueprint-saved-data-set'
import { APPLICATION_CATALOG_PROJECT_ID } from '@/platform-adapters/application-access/application-scope'
import { readRepositoryScenarioText } from '../resources/repository/scenarios/resource'
import { LowcodeDataSpaceAssembler, resolveLowcodeCommandBinding, type LowcodeDataSpaceAssemblerInput, type LowcodeDataSpaceAssembly } from './assembler'
import {createRuntimeCommandBindings} from './lowcode-runtime-command-bindings'
import { isRecord } from '@spark-appworks/spark-utils'
import {parseJsonValue} from '@spark-appworks/spark-json-document'
import { ProjectWorkspace, ScenarioDefinitionRecords, ScenarioDefinitionResource, ScenarioViewConfig, DataSpaceReferenceLayoutResource, ProjectToolResource, type PageRuntimeSource, type ProjectBlueprintTreeData } from '@spark-appworks/spark-project-model'
import {lowcodeDataSpaceLayout} from './layout'
import {DataSet,parseRuntimeDataSetPlanFile,type FormalModelDescriptor,type RuntimeDataSetPlanFile} from '@spark-appworks/spark-data'
import {readRuntimeDataSetPlan,runtimePlanResourceTableNames} from './runtime-data-set-plan-file'
import {createWorkflowScenarioBindings} from '../resources/structured-config/workflow-definition/execution/runtime-bindings'
import {LOWCODE_FILE_RESOURCE_REGISTRY} from '../resources/repository/file-resource-registry'
import {bindTemplateScope} from '../resources/integration/mp-open/miniapp-template-scope'
import {bindWechatChannelsAccounts} from '@/platform-adapters/resources/integration/mp-open/channels-accounts-resource'
import {LowcodeDataSpaceMetadata} from './metadata'
import {LowcodeModelRelationAdapter} from './lowcode-model-relation-adapter'
import {createLowcodeFileResourceExecutors} from '../resources/repository/file-resource-registry'
import {createPageToolFileResourceExecutor} from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import {resolveSystemScenarioResource} from '@/registries/system-scenario-registry'
import {registerApiModelRules,type ApiModelRuleHost} from '../resources/integration/api-management/model-rules'
import {createApprovalOptionsBindings} from '../resources/system/workflow/manage/flow-run-page/query/runtime-bindings'
import {registerNavigationHostModelRules} from '../resources/system/navigation-host/model-rules'
import {registerDimensionSourceModelRules} from '../resources/structured-config/dimension-source/model-rules'
import {createDataRecoveryScenarioBindings} from '../resources/system/data-recovery/runtime-bindings'
import {createLogicViewDesignExecutor, LOGIC_VIEW_DESIGN_RESOURCE_ID, LOGIC_VIEW_DESIGN_VIEW} from '../resources/structured-config/logic-view/design-ops'
import {createPdfInspectionProjectionBindings} from '../resources/semi-structured/pdf-inspect/runtime-bindings'

/** 场景装配命令；配置身份必须匹配 scenarioId，可指定正式设计场景并检查调用是否仍有效。 */
export type LoadScenarioDataSetInput = Readonly<{
 /** 定位本次装配或读取的场景，区别于页面工具标识。 */
 scenarioId: string
 /** 装载设计元数据的场景身份，与被设计空间分开。 */
 designScenarioId?: string
 /** 用于装配本次场景视图的配置声明。 */
 config: Parameters<LowcodeDataSpaceAssembler['assemble']>[0]['config']
 /** 可选运行范围的模型表键；先核完整关系依赖，再读取所需模型详情，不更改正式配置或业务数据。 */
 modelScope?: string
 /** 按配置表键注入已存在的文件查询/保存owner；文件声明本身不产生存储或访问能力。 */
 fileExecutors?: Parameters<LowcodeDataSpaceAssembler['assemble']>[0]['fileExecutors']
 /** 显式非模型投影的只读绑定工厂。 */
 projectionBindings?: Parameters<LowcodeDataSpaceAssembler['assemble']>[0]['projectionBindings']
 /** 宿主按声明的 command resourceId 提供工厂，页面不构造 owner。 */
 commandBindings?: Parameters<LowcodeDataSpaceAssembler['assemble']>[0]['commandBindings']
 /** 按正式modelId选择首次绑定适配模式。 */
 modelAdapters?: Parameters<LowcodeDataSpaceAssembler['assemble']>[0]['modelAdapters']
 /** 活动数据空间设计会话持有的元数据DataSet；正式定义读取复用其中相应模型的查询owner。 */
 metadataDataSet?: DataSet
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent?: () => void
 /** 本次原页面宿主，仅供明确跨空间引用校验按需访问；不会在装配时读取。 */
 getPage?: ApiModelRuleHost['getPage']
 /** 请求作用域对应的数据空间入口；省略时为当前选中应用。 */
 dataSpace?: DataSpaceApi
}>

/** 执行项目对应的请求作用域：无应用场景和选中应用均绑定当次执行身份。 */
function executionScopeOf(projectId: string): Readonly<{dataSpace: DataSpaceApi; readScope: () => ReturnType<typeof lowcodeApi.readRequestScope>}> {
 return projectId === APPLICATION_CATALOG_PROJECT_ID
  ? {dataSpace: lowcodeCatalogRuntimeDataSpace, readScope: readLowcodeCatalogRuntimeRequestScope}
  : {dataSpace: lowcodeApi.dataSpace, readScope: () => lowcodeApi.readRequestScope()}
}

type DefinitionBindingsInput = Readonly<{
  projectId: string
  scenarioId: string
  config: ScenarioViewConfig
  assertCurrent: () => void
  owner?: ProjectWorkspace
  blueprintTreeProjection?: () => ProjectBlueprintTreeData | Promise<ProjectBlueprintTreeData>
}>

/** 场景视图文件与正式模型的唯一运行装配入口；请求 owner 提供应用及租户身份。 */
export async function loadScenarioDataSet(request: LoadScenarioDataSetInput): Promise<LowcodeDataSpaceAssembly> {
 const input = captureScenarioHost(request), scenarioId = input.scenarioId.trim()
 if (!scenarioId || input.config.scenarioId !== scenarioId) throw new Error('场景视图配置身份不一致')
 const designScenarioId = input.designScenarioId ?? DATA_SPACE_DESIGN_FORM_KEY
 const dataSpace = input.dataSpace ?? lowcodeApi.dataSpace
 input.assertCurrent?.()
 const formalInput = {designScenarioId, dataSpaceId: scenarioId, ...(input.assertCurrent ? {assertCurrent: input.assertCurrent} : {})}
 let config = input.config
 const preflightTables = config.toJSON()['tables']
 if (isRecord(preflightTables)) for (const [tableName, table] of Object.entries(preflightTables)) {
  if (input.modelScope !== undefined && input.modelScope !== tableName) continue
  if (isRecord(table) && table['resourceType'] === 'logical-view' && !Object.hasOwn(table,'modelBinding')
   && typeof Object.getOwnPropertyDescriptor(input.projectionBindings ?? {}, tableName)?.value !== 'function') {
   throw new Error(`SCENARIO_PROJECTION_BINDING: ${tableName} 缺少显式只读投影工厂`)
  }
 }
 let inherited: Awaited<ReturnType<DataSpaceApi['design']['readRelations']>> | undefined
 if (input.modelScope !== undefined) {
  const configuredTables = config.toJSON()['tables']
  if (!isRecord(configuredTables) || !Object.hasOwn(configuredTables, input.modelScope)) throw new Error(`场景模型表不存在: ${input.modelScope}`)
  if (config.usesNativeResourceRelations) config = config.selectModelScope(input.modelScope)
  else {
   inherited = await dataSpace.design.readRelations(formalInput, input.metadataDataSet)
   input.assertCurrent?.()
   const bindings = new Map<string, {id: string; name: string}>()
   for (const [key, table] of Object.entries(configuredTables)) {
    if (isRecord(table) && (table['resourceType'] === 'file'||table['resourceType'] === 'command'||table['resourceType'] === 'logical-view'&&!Object.hasOwn(table,'modelBinding'))) continue
    const binding = isRecord(table) ? table['modelBinding'] : undefined
    if (!isRecord(binding) || typeof binding['modelId'] !== 'string' || typeof binding['modelName'] !== 'string') throw new Error('场景模型绑定不完整')
    bindings.set(key, {id: binding['modelId'], name: binding['modelName']})
   }
   config = config.selectModelScope(input.modelScope, new LowcodeModelRelationAdapter().scopeDependencies(inherited, bindings))
  }
 }
 const tables = config.toJSON()['tables']
 if (!isRecord(tables)) throw new Error('场景视图缺少 tables')
 const names = new Set<string>()
 for (const [tableName, table] of Object.entries(tables)) {
  if (isRecord(table) && table['resourceType'] === 'logical-view' && !Object.hasOwn(table,'modelBinding')) {
   if (typeof Object.getOwnPropertyDescriptor(input.projectionBindings ?? {}, tableName)?.value !== 'function') throw new Error(`SCENARIO_PROJECTION_BINDING: ${tableName} 缺少显式只读投影工厂`)
   continue
  }
  if(isRecord(table)&&table['resourceType']==='command'){
   if(!resolveLowcodeCommandBinding(input.commandBindings, table['resourceId']))throw new Error(`SCENARIO_COMMAND_BINDING: ${tableName} 缺少命令资源绑定`)
   continue
  }
  if (isRecord(table) && table['resourceType'] === 'file') {
   const executor = input.fileExecutors && Object.hasOwn(input.fileExecutors, tableName) ? input.fileExecutors[tableName] : undefined
   if (!executor || typeof executor.executeQuery !== 'function') throw new Error(`SCENARIO_FILE_OWNER: ${tableName} 缺少文件查询owner`)
   continue
  }
  if (!isRecord(table) || !isRecord(table['modelBinding']) || typeof table['modelBinding']['modelName'] !== 'string') throw new Error('场景模型绑定不完整')
  names.add(table['modelBinding']['modelName'])
 }
 const [space, models, relations] = await Promise.all([
  dataSpace.design.readSpaceDefinition(formalInput, input.metadataDataSet),
  names.size ? dataSpace.design.readModelBatch({...formalInput, metaNames: [...names]}, input.metadataDataSet) : Promise.resolve([]),
  config.usesNativeResourceRelations ? Promise.resolve([]) : inherited !== undefined ? Promise.resolve(inherited) : dataSpace.design.readRelations(formalInput, input.metadataDataSet),
 ])
 input.assertCurrent?.()
 const result=new LowcodeDataSpaceAssembler(dataSpace.runtime, lowcodeHttp).assemble({config, space, models, relations,
  ...(input.fileExecutors ? {fileExecutors: input.fileExecutors} : {}),
  ...(input.projectionBindings ? {projectionBindings: input.projectionBindings} : {}),
  ...(input.commandBindings?{commandBindings:input.commandBindings}:{}),
  ...(input.modelAdapters?{modelAdapters:input.modelAdapters}:{})})
 try{
  registerApiModelRules(result.dataSet,{...(input.getPage?{getPage:input.getPage}:{}),...(input.assertCurrent?{assertCurrent:input.assertCurrent}:{})})
  registerNavigationHostModelRules(result.dataSet)
  registerDimensionSourceModelRules(result.dataSet)
  input.assertCurrent?.(); return result
 }
 catch(error){result.dataSet.destroy();throw error}
}

/** 当前请求的应用头。调用方固定这一次读取；之后只核对令牌和应用头是否仍是这一次。 */
export function readLowcodeExecutionProject(): Readonly<{projectId: string; assertCurrent: () => void}> {
 const scope = lowcodeApi.readRequestScope()
 const projectId = scope.headers['X-AppId']
 if (!projectId) throw new Error('SPARK_EXECUTION_SCOPE_REQUIRED: 缺少当前应用身份')
 return {projectId, assertCurrent(): void {
  const current = lowcodeApi.readRequestScope()
  if (current.token !== scope.token || current.headers['X-AppId'] !== projectId) {
   throw new Error('SPARK_EXECUTION_SCOPE_STALE: 场景请求所属应用已失效')
  }
 }}
}

/** 原生 Plan 与发布收据共用当前应用的正式原节点读取，各自声明字段范围。 */
export async function readLowcodeSavedBlueprintNode(input: SavedBlueprintNodeQuery) {
 const execution = readLowcodeExecutionProject()
 if (execution.projectId !== input.projectId) throw Error('SPARK_EXECUTION_SCOPE_STALE: 蓝图原节点不在当前应用')
 const assertCurrent = () => {input.assertCurrent(); execution.assertCurrent()}
 return withSavedBlueprintDataSet(assertCurrent, loadScenarioDataSet,
   dataSet => readSavedBlueprintNodeRecord(dataSet, {...input, assertCurrent}))
}

/** 用已解析的场景配置装配运行 DataSet。预览传入未保存定义，正式入口先读已保存文件再调用。 */
export type AssembleLowcodeRuntimeScenarioInput = Readonly<{
 /** 定位本次业务所属的应用，不能替代认证租户。 */
 projectId: string
 /** 定位本次装配或读取的场景，区别于页面工具标识。 */
 scenarioId: string
 /** 用于装配本次场景视图的配置声明。 */
 config: ScenarioViewConfig
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent: () => void
 /** 按当前条件取得指定页。 */
 getPage?: ApiModelRuleHost['getPage']
 /** 负责当前资源装载或提交的执行方。 */
 owner?: ProjectWorkspace
 /** 供设计器选择节点的蓝图树投影。 */
 blueprintTreeProjection?: () => ProjectBlueprintTreeData | Promise<ProjectBlueprintTreeData>
}>

export async function assembleLowcodeRuntimeScenario(input: AssembleLowcodeRuntimeScenarioInput): Promise<DataSet> {
 const {projectId, scenarioId, config, assertCurrent} = input
 if (config.scenarioId !== scenarioId) throw new Error('场景视图配置身份不一致')
 if (projectId === APPLICATION_CATALOG_PROJECT_ID && !resolveSystemScenarioResource(scenarioId)) {
  throw new Error(`CATALOG_SCENARIO_SOURCE_MISSING: ${scenarioId} 不是已登记的系统场景，目录作用域不能装配`)
 }
 assertCurrent()
 const {dataSpace, readScope} = executionScopeOf(projectId)
 const commands = createRuntimeCommandBindings({
  config, applicationId: projectId, runtime: dataSpace.runtime, http: lowcodeHttp, readScope,
  api: lowcodeApi.design, fileUpload: lowcodeDesignFileUpload, assertCurrent,
  allowExcelCommands: projectId !== APPLICATION_CATALOG_PROJECT_ID,
  readStorage: () => window.localStorage,
  readOwner: () => {
   const session = lowcodeApi.session.get()
   const enterpriseId = session?.enterprise.id ?? session?.identity.enterpriseId
   if (!session || !enterpriseId) throw new Error('PDF_INSPECTION_INIT_RECOVERY: 缺少当前企业认证会话')
   return {enterpriseId, enterpriseShortName: session.enterprise.shortName,
    actorId: session.identity.userId, applicationId: projectId, scenarioId}
  },
 })
 const recoveryBindings = createDataRecoveryScenarioBindings({config,assertCurrent})
 const approvalOptions = createApprovalOptionsBindings({config,http:lowcodeHttp,readScope,assertCurrent})
 const definitions = definitionBindings({projectId, scenarioId, config, assertCurrent,
   ...(input.owner?{owner:input.owner}:{}),
   ...(input.blueprintTreeProjection?{blueprintTreeProjection:input.blueprintTreeProjection}:{})})
 const result = await loadScenarioDataSet({scenarioId, config, assertCurrent, dataSpace,
  modelAdapters: {...commands.modelAdapters, ...recoveryBindings.modelAdapters},
  commandBindings: commands.commandBindings,
  ...(input.getPage?{getPage:input.getPage}:{}),
  ...definitions,
  projectionBindings: {...definitions.projectionBindings, ...approvalOptions.projectionBindings, ...commands.projectionBindings,
   ...createPdfInspectionProjectionBindings({config,http:lowcodeHttp,readScope,assertCurrent})}})
 try {
  assertCurrent()
  if (result.diagnostics.length > 0) {
   throw new Error(`SCENARIO_ASSEMBLY_INCOMPLETE: 场景 ${scenarioId} 的模型关系未完整装配，请在数据空间设计中修复：\n${result.diagnostics.join('\n')}`)
  }
 } catch (failure) { result.dataSet.destroy(); throw failure }
 return result.dataSet
}

const MP_APPLICATION_WORKING_PLAN = Object.freeze({
 projectId: 'D99A1DCE9894698799101EFD70F8FC76',
 nodeId: 'B9EB9A416B3AFC711E3787399368D247',
 scenarioId: 'B9EB9A416B3AFC711E3787399368D247',
 routePath: '/features/integration/mp-open/ui/application-page',
 models: [{id: '42a0f810-edb8-46a1-9174-f6141d212c6d',name: 'base_channel_miniapp_template_application'}],
})

const MP_TEMPLATE_CATALOG_WORKING_PLAN = Object.freeze({
 projectId: MP_APPLICATION_WORKING_PLAN.projectId,
 nodeId: '3F1AB1BEE8CDF6A4DE28F44A933CDCF5',
 scenarioId: '3F1AB1BEE8CDF6A4DE28F44A933CDCF5',
 routePath: '/features/integration/mp-open/ui/catalog-page',
 models: [
  {id: '6b62d736-17ba-44fe-a93d-52a80fc124ea',name: 'base_channel_miniapp_template'},
  {id: '3104bca0-9393-4124-9eec-ca122be7a359',name: 'base_enterprise_channel_account'},
 ],
})

const MP_CHANNELS_WORKING_PLAN = Object.freeze({
 projectId: MP_APPLICATION_WORKING_PLAN.projectId,
 nodeId: '0BBCD14A992018D72F7D0131BBEE6700',
 scenarioId: '0BBCD14A992018D72F7D0131BBEE6700',
 routePath: '/features/integration/mp-open/ui/channels-page',
 models: [
  {id:'9959230d-3516-4eda-834d-0a28240520d8',name:'base_channel_operator_account'},
  {id:'94e2d837-f384-44f6-b3dc-8fe5b8dec4fa',name:'base_enterprise_channel_account'},
 ],
})
const MP_MY_MINIAPP_WORKING_PLAN = Object.freeze({
 projectId: MP_APPLICATION_WORKING_PLAN.projectId,
 nodeId: '547CB8AD9613D81428C2280A8FC22819', scenarioId: '547CB8AD9613D81428C2280A8FC22819',
 routePath: '/features/integration/mp-open/ui/my-miniapp-page',
 models: [
  {id:'29391cd6-5164-439d-95a0-e28af992853f',name:'base_channel_miniapp_template_application'},
  {id:'37f50083-7d99-4db4-b93d-a2137fc016df',name:'Base_AppSystemList'},
  {id:'42c4bc92-cf0d-461e-a8fc-c32bcff7810a',name:'base_channel_account_application'},
  {id:'5fd93d86-2d6e-4d21-af30-55ebabaf7ae3',name:'base_channel_miniapp_deployment'},
  {id:'9cc27e89-e1cf-492b-b5db-2a93a68c9611',name:'base_enterprise_channel_account'},
  {id:'a8d2e26a-8f73-46f3-a36a-45b5f6b50adf',name:'base_channel_miniapp_template'},
 ],
})
const nativeWorkingPlans = [MP_APPLICATION_WORKING_PLAN, MP_TEMPLATE_CATALOG_WORKING_PLAN, MP_CHANNELS_WORKING_PLAN, MP_MY_MINIAPP_WORKING_PLAN]

/** 原生目录和关联各有明确命名视图；首次查询只由实际消费者派发。 */
function configureMyMiniappViews(dataSet: DataSet): void {
 const declarations = [
  {tableName:'base_enterprise_channel_account',viewId:'accounts',fields:['id','provider','account_type','nick_name','authorizer_appid','authorization_status','enabled']},
  {tableName:'base_channel_miniapp_template_application',viewId:'applications',fields:['id','channel_account_id','status','user_version','deployment_id']},
  {tableName:'base_channel_miniapp_deployment',viewId:'deployments',fields:['id','channel_account_id','status','user_version','provider']},
  {tableName:'base_channel_account_application',viewId:'bindings',fields:['id','channel_account_id','usage_code','status']},
  {tableName:'Base_AppSystemList',viewId:'businessApplications',fields:['rowid','AppName']},
 ]
 for (const {tableName,viewId,fields} of declarations) {
  const table=dataSet.getTable(tableName)
  if(!table || table.getView(viewId) || fields.some(field=>!table.columns.some(column=>column.name===field))) {
   throw Error(`NATIVE_DATASET_PLAN_MODEL: 我的账号正式视图 ${tableName}@${viewId} 装配不完整`)
  }
  const primaryKey=tableName==='Base_AppSystemList'?'rowid':'id'
  const view=table.getOrCreateView(viewId)
  if(view.primaryKey!==primaryKey) throw Error('NATIVE_DATASET_PLAN_MODEL: 我的账号正式视图主键不符')
  view.applyViewConfig({queryConfig:{fields,pagination:'paged',allPages:false,autoQuery:false},
   sortExpression:[{field:primaryKey,direction:'asc'}],page:1,pageSize:10,allowDelete:false})
 }
 configureMiniappTemplateViews(dataSet,'installable')
}

/** 运营号视图继承正式模型来源，独立于专用账号投影。 */
function configureChannelOperators(dataSet: DataSet): void {
 const table = dataSet.getTable('base_channel_operator_account')
 const fields = ['id','operator_uid','display_name','bind_mode','status','updated_at']
 if (!table || table.getView('operators') || fields.some(field => !table.columns.some(column => column.name===field))) {
  throw Error('NATIVE_DATASET_PLAN_MODEL: 视频号运营号缺少正式字段或视图身份冲突')
 }
 table.getOrCreateView('operators').applyViewConfig({queryConfig:{fields,pagination:'paged',allPages:false,autoQuery:false},
  sortExpression:[{field:'id',direction:'asc'}],page:1,pageSize:10,allowDelete:false})
}

/** 在正式绑定前配置目录和安装候选，确保不同用途继承同表 owner 及字段权限。 */
function configureMiniappTemplateViews(dataSet: DataSet, usage: 'catalog'|'installable' = 'catalog'): void {
 const table = dataSet.getTable('base_channel_miniapp_template')
 const fields = ['id', 'provider', 'display_name', 'catalog_visible', 'active', 'external_template_id']
 if (!table || fields.some(field => !table.columns.some(column => column.name === field))) {
  throw new Error('NATIVE_DATASET_PLAN_MODEL: 小程序模板目录缺少正式字段')
 }
 for (const [channel, provider] of [['Wechat','WECHAT_OPEN'],['Douyin','DOUYIN_OPEN']] as const) {
  const purposes=usage==='catalog'?['catalog','installable']:['installable']
  for (const purpose of purposes) {
   const viewId=`${purpose}${channel}`
   if (table.getView(viewId)) throw new Error('NATIVE_DATASET_PLAN_MODEL: 小程序模板视图身份冲突')
   const view=table.getOrCreateView(viewId)
   bindTemplateScope(view,provider,purpose==='installable')
   view.applyViewConfig({
    queryConfig: {fields, pagination: 'paged', allPages: false, autoQuery: false},
    sortExpression: [{field:'id',direction:'asc'}], page: 1, pageSize: 10, allowDelete: false})
  }
 }
}

/** 原生页明确选用已知应用工作 Plan，实例 guard 约束导航变更期间迟到的已派发读取。 */
type NativeWorkingPlanSource = Readonly<{
  /** 定位当前入口对应的蓝图节点。 */
  nodeId: string;
  /** 装配运行配置时采用的目标路由路径。 */
  routePath: string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
}>

/** 正式 Dataset 模型与发布捕获的绑定证明不再一致。 */
export class RuntimeDataSetPlanModelBindingChangedError extends Error {
 /** 记录绑定已变化的场景标识，提示重新发布受影响的定义。 */
 constructor(scenarioId: string) {
  super(`PAGE_PUBLICATION_MODEL_BINDING_CHANGED: 场景 ${scenarioId} 的正式模型来源、主键或执行规则已变化，请重新发布`)
 }
}

/** 发布时捕获模型绑定摘要，运行时按版本与预期摘要核对。 */
type RuntimeDataSetPlanModelBinding = Readonly<{
 /** 决定正式模型绑定证明的结构版本。 */
 version?: 2
 /** 装载时须与发布记录核对的内容摘要。 */
 expectedSha256?: string
 /** 接收本次模型绑定证明的摘要。 */
 capture?: (sha256: string) => void
}>

function readExecutionSetting(row: Readonly<Record<string, unknown>>, name: string): unknown {
 const key = Object.hasOwn(row, name) ? name : Object.keys(row).find(candidate => candidate.toLowerCase() === name.toLowerCase())
 return key === undefined ? undefined : row[key]
}

function executionNumber(value: unknown, fallback: number | null): unknown {
 if (value === undefined || value === null) return fallback
 if (typeof value !== 'string' && typeof value !== 'number') return value
 const numeric = Number(value)
 return Number.isSafeInteger(numeric) ? numeric : value
}

/** 同一种 JSON 执行规则可由元数据服务返回对象或串。保留未解析的旧表达式原值。 */
function executionRule(value: unknown): unknown {
 if (value === undefined || value === null) return null
 if (typeof value !== 'string') return ['json', value]
 if (!value.trim()) return null
 try {
  const parsed = parseJsonValue(value)
  return parsed === null || parsed === '' ? null : ['json', parsed]
 } catch { return ['wire', value] }
}

function compareExecutionId(left: Readonly<{id: string}>, right: Readonly<{id: string}>): number {
 return left.id === right.id ? 0 : left.id < right.id ? -1 : 1
}

/** 查询、关系和结构写入使用同一正式模型。字段说明、脱敏配置和个人授权仍按自身来源处理。 */
function formalModelExecution(model: FormalModelDescriptor) {
 const settings = (names: readonly string[]) => names.map(name => readExecutionSetting(model.raw, name))
 return [model.businessMain, executionNumber(readExecutionSetting(model.raw, 'Distinct'), 0),
  settings(['OutputType', 'ShortName', 'DbName', 'JoinType', 'parentField', 'topValue', 'hasChildField', 'selfType']),
  settings(['Filter', 'JoinFilter', 'ForeignKeyFields']).map(executionRule),
  [...(model.sourceInputBindings ?? [])].sort(compareExecutionId).map(binding => [binding.id, binding.name, binding.valueFunction]),
  [...model.fields].sort(compareExecutionId).map(field => [field.id, field.name, field.canonicalName, field.type,
   field.primaryKey, field.output, executionNumber(readExecutionSetting(field.raw, 'IsOutput'), null),
   field.computed, field.order, field.orderType, field.allowAIAdd === true,
   executionNumber(readExecutionSetting(field.raw, 'Group'), 0), readExecutionSetting(field.raw, 'Value'),
   executionRule(readExecutionSetting(field.raw, 'ValueFun'))]),
 ]
}

/** 无显式版本时保持既有摘要字节。版本 2 同时覆盖完整绑定模型可能参与的执行规则。 */
async function runtimePlanModelBindingSha256(plan: RuntimeDataSetPlanFile, models: readonly FormalModelDescriptor[], version?: 2): Promise<string> {
 const byId = new Map(models.map(model => [model.id, model]))
 const plannedNames = new Map(plan.models.map(model => [model.id, model.metaName]))
 if (byId.size !== models.length || models.length !== plan.models.length || plannedNames.size !== plan.models.length) {
  throw new Error('PAGE_PUBLICATION_MODEL_BINDING: 正式模型集合不完整或身份重复')
 }
 const bindings = [...plannedNames.keys()].sort().map(id => {
  const model = byId.get(id)
  if (!model || model.metaName !== plannedNames.get(id)) throw new Error(`PAGE_PUBLICATION_MODEL_BINDING: 正式模型身份不一致 ${id}`)
  const identity = [model.id, model.metaName, model.sourceType, model.sourceId, model.sourceName, model.primaryKey]
  return version === 2 ? [...identity, formalModelExecution(model)] : identity
 })
 const wire = version === 2 ? JSON.stringify(['spark-runtime-plan-model-binding-v2', plan.scenarioId, bindings],
  (_key, node: unknown) => isRecord(node) ? Object.fromEntries(Object.keys(node).sort().map(key => [key, node[key]])) : node)
  : JSON.stringify(['spark-runtime-plan-model-binding-v1', plan.scenarioId, bindings])
 const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(wire))
 return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('')
}

/** 读取工作 Plan 或旧版发布引用，所有读取经文件 DataView 并限本次执行域。 */
async function readWorkingDataSetPlan(scenarioId: string, assertCurrent: () => void): Promise<string> {
 const dataSet = DataSet.fromJson({scenarioId, tables: {}})
 try {
  const text = await readRuntimeDataSetPlan({scenarioId, dataSet, assertCurrent})
  assertCurrent()
  if (text === null) throw new Error('DATASET_PLAN_FILE_MISSING: 后端独立 Dataset 文件不存在')
  return text
 } finally {
  dataSet.destroy()
 }
}

/** PageRuntime 场景装配入口：身份变化或模型关系装配不完整即失败并销毁；诊断修复仍走设计会话。 */
export async function loadLowcodeRuntimeScenario(command: Readonly<{
 projectId: string
 scenarioId: string
 source?: PageRuntimeSource
 workingSource?: NativeWorkingPlanSource
 pagedata?: Readonly<{scenarioId: string; version: number; fileName: string; sha256: string; sourceRevision: string; text: string}>
 dataset?: Readonly<{scenarioId: string; fileName: string; sha256: string; sourceRevision: string; modelBindingSha256?: string; modelBindingVersion?: 2; text?: string}>
 getPage?:ApiModelRuleHost['getPage']
}>): Promise<DataSet> {
 const { projectId, scenarioId, getPage } = command
 const source = command.source ?? {mode:'design' as const,sourceRevision:'working',publicationRef:null,scenarioIds:[scenarioId]}
 if (!source.scenarioIds.includes(scenarioId)
   || source.scenarioIds.some(id => typeof id !== 'string' || !id.trim())) {
  throw new Error('PAGE_RUNTIME_SOURCE_CONTRACT: 场景加载来源身份不一致')
 }
 if (source.mode === 'preview') {
  throw new Error('PAGE_PREVIEW_TEMPORARY_SOURCE: 预览配置必须由临时装配入口消费')
 }
 if (source.mode === 'published') {
  if (!source.publicationRef?.trim() || !command.pagedata && !command.dataset) {
   throw new Error('PAGE_RUNTIME_PUBLICATION_REQUIRED: 发布场景必须使用 manifest 场景 proof')
  }
 } else if (source.publicationRef !== null || command.pagedata || command.dataset) {
  throw new Error('PAGE_RUNTIME_SOURCE_CONFLICT: 设计运行不能携带 publication 场景 proof')
 }
 if (command.pagedata && command.dataset) throw new Error('PAGE_RUNTIME_SOURCE_CONFLICT: pagedata 与 Dataset proof 不能同时存在')
 const workingSource = command.workingSource
 if (workingSource) {
  if (source.mode !== 'design' || source.sourceRevision !== 'working' || source.scenarioIds.length !== 1) {
   throw new Error('NATIVE_DATASET_PLAN_SOURCE_CONFLICT: 工作 Plan 只适用于本次原生主场景')
  }
  const expected = nativeWorkingPlans.find(entry => projectId === entry.projectId && scenarioId === entry.scenarioId
    && workingSource.nodeId === entry.nodeId && workingSource.routePath === entry.routePath)
  if (!expected) {
   throw new Error('NATIVE_DATASET_PLAN_IDENTITY: 工作 Plan 与正式应用及入口身份不一致')
  }
  const execution = readLowcodeExecutionProject()
  if (execution.projectId !== projectId) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 工作 Plan 所属应用已失效')
  const rootId = lowcodeApi.application.get()?.navigationRootId
  const originalGuard = workingSource.assertCurrent, originalSource = command.source
  const assertCall = () => {
   if (command.projectId !== projectId || command.scenarioId !== scenarioId || command.workingSource !== workingSource
    || workingSource.nodeId !== expected.nodeId || workingSource.routePath !== expected.routePath
    || workingSource.assertCurrent !== originalGuard || command.source !== originalSource
    || source.mode !== 'design' || source.sourceRevision !== 'working' || source.publicationRef !== null
    || source.scenarioIds.length !== 1 || source.scenarioIds[0] !== scenarioId || command.dataset || command.pagedata) {
    throw new Error('NATIVE_DATASET_PLAN_IDENTITY: 原生页面调用或工作来源已变化')
   }
  }
  const assertCurrent = () => {
   assertCall()
   originalGuard.call(workingSource)
   assertCall()
   execution.assertCurrent()
   const current = lowcodeApi.application.get()
   if (!rootId || current?.application.id !== projectId || current.navigationRootId !== rootId) {
    throw new Error('SPARK_EXECUTION_SCOPE_STALE: 工作 Plan 原导航根已失效')
   }
  }
  const verifyEntry = () => verifyLowcodeNativeApplicationPlan({...expected, assertCurrent, readBlueprintNode: readLowcodeSavedBlueprintNode})
  assertCurrent()
  await verifyEntry()
  assertCurrent()
  const text = await readWorkingDataSetPlan(scenarioId, assertCurrent)
  assertCurrent()
  const plan = parseRuntimeDataSetPlanFile(text, scenarioId)
  if (plan.models.length !== expected.models.length
    || !expected.models.every(model => plan.models.some(actual => actual.id === model.id && actual.metaName === model.name))) {
   throw new Error('NATIVE_DATASET_PLAN_MODEL: 工作 Plan 未绑定本入口的正式模型')
  }
  const configureViews = expected === MP_TEMPLATE_CATALOG_WORKING_PLAN ? configureMiniappTemplateViews
   : expected === MP_CHANNELS_WORKING_PLAN ? configureChannelOperators
    : expected === MP_MY_MINIAPP_WORKING_PLAN ? configureMyMiniappViews : undefined
  const dataSet = await assembleLowcodeRuntimeDataSetPlan({projectId, scenarioId, text, assertCurrent,
   ...(configureViews ? {configureViews} : {}), ...(getPage ? {getPage} : {})})
  try {
   assertCurrent()
   // 文件与正式模型读取期间可能撤权或撤下节点，交付前沿原身份重新核验。
   await verifyEntry()
   assertCurrent()
   if (expected === MP_CHANNELS_WORKING_PLAN) bindWechatChannelsAccounts({dataSet,http:lowcodeHttp,
    readScope:()=>lowcodeApi.readRequestScope(),assertCurrent})
   return dataSet
  } catch (cause) {dataSet.destroy(); throw cause}
 }
 if (projectId === APPLICATION_CATALOG_PROJECT_ID) {
  if (source.mode !== 'design') throw new Error('CATALOG_SCENARIO_SOURCE_CONFLICT: 目录场景只接纳仓内设计来源')
  return loadCatalogRuntimeScenario(command)
 }
 const execution = readLowcodeExecutionProject()
 if (execution.projectId !== projectId) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 场景请求所属应用已失效')
 const assertCurrent = execution.assertCurrent
 assertCurrent()
 // 文件读取与摘要计算跨越异步边界，始终使用入口交接的同一份发布证明。
 const dataset = command.dataset && {...command.dataset}
 if (dataset) {
  if (dataset.scenarioId !== scenarioId || dataset.fileName !== `${scenarioId}.dataset.json`
   || (!supportsBindingVersion(dataset.modelBindingVersion) || (dataset.modelBindingVersion !== undefined && dataset.modelBindingSha256 === undefined))
   || (dataset.text !== undefined && (typeof dataset.text !== 'string' || dataset.modelBindingVersion !== 2))) {
   throw new Error('PAGE_PUBLICATION_MANIFEST_CONFLICT: Dataset Plan 身份不一致')
  }
  const text = dataset.text ?? await readWorkingDataSetPlan(scenarioId, assertCurrent)
  const digest = await sha256(text)
  assertCurrent()
  if (digest !== dataset.sha256) throw new Error('PAGE_PUBLICATION_DATASET_PROOF_CONFLICT: Dataset 文件 SHA 不匹配')
  const plan = parseRuntimeDataSetPlanFile(text, scenarioId)
  if (plan.contentHash !== dataset.sourceRevision) {
   throw new Error('PAGE_PUBLICATION_DATASET_PROOF_CONFLICT: Dataset contentHash 不匹配')
  }
  return assembleLowcodeRuntimeDataSetPlan({projectId, scenarioId, text, assertCurrent,
   ...(dataset.modelBindingSha256 === undefined ? {} : {modelBinding: {expectedSha256: dataset.modelBindingSha256,
    ...(dataset.modelBindingVersion === undefined ? {} : {version: dataset.modelBindingVersion})}}),
   ...(getPage ? {getPage} : {})})
 }
 let text: string | null
 if (source.mode === 'published') {
  const snapshot = command.pagedata && {...command.pagedata}
  if (snapshot?.scenarioId !== scenarioId || !Number.isSafeInteger(snapshot.version) || snapshot.version < 0
   || snapshot.fileName !== formatFileSnapshotName(snapshot.version, 'pagedata.json')
   || typeof snapshot.sourceRevision !== 'string' || snapshot.sourceRevision.length === 0 || snapshot.sourceRevision.trim() !== snapshot.sourceRevision
   || typeof snapshot.text !== 'string') {
   throw new Error('PAGE_PUBLICATION_MANIFEST_CONFLICT: pagedata 场景快照身份或正文无效')
  }
  text = snapshot.text
  const digest = await sha256(text)
  assertCurrent()
  if (digest !== snapshot.sha256) throw new Error('PAGE_PUBLICATION_PAGEDATA_PROOF_CONFLICT: pagedata 文件 SHA 不匹配')
 } else {
  text = await createLowcodeProjectGateways(projectId).scenarioViews.readText(scenarioId)
 }
 assertCurrent()
 if (text === null) throw new Error(`SCENARIO_VIEW_FILE_MISSING: 场景 ${scenarioId} 尚未建立视图配置`)
 return assembleLowcodeRuntimeScenario({projectId, scenarioId, config: new ScenarioViewConfig(scenarioId, text), assertCurrent,
  ...(getPage ? {getPage} : {})})
}

/** Assemble an independent backend-owned Dataset Plan through formal model owners. */
export async function assembleLowcodeRuntimeDataSetPlan(request: Readonly<{
 projectId: string
 scenarioId: string
 text: string
 assertCurrent: () => void
 modelBinding?: RuntimeDataSetPlanModelBinding
 configureViews?: (dataSet: DataSet) => void
 getPage?: ApiModelRuleHost['getPage']
}>): Promise<DataSet> {
 const input = {...request}, binding = input.modelBinding && {...input.modelBinding}
 if (!supportsBindingVersion(binding?.version)) throw new Error('PAGE_PUBLICATION_MODEL_BINDING: 不支持的模型绑定证明版本')
 const plan = parseRuntimeDataSetPlanFile(input.text, input.scenarioId)
 input.assertCurrent()
 const {dataSpace, readScope} = executionScopeOf(input.projectId)
 const original = readScope()
 const assertCurrent = () => {
  input.assertCurrent()
  const current = readScope()
  if (current.token !== original.token || (input.projectId !== APPLICATION_CATALOG_PROJECT_ID
    && (original.headers['X-AppId'] !== input.projectId || current.headers['X-AppId'] !== input.projectId))) {
   throw new Error('SPARK_EXECUTION_SCOPE_STALE: Dataset Plan 原执行域已失效')
  }
 }
 assertCurrent()
 let resourceOwners: Pick<LowcodeDataSpaceAssemblerInput, 'fileExecutors' | 'commandBindings'> = {}
 const expected = runtimePlanResourceTableNames(input.scenarioId)
 if ((plan.resources?.length ?? 0) !== expected.length || plan.resources?.some(resource => !expected.includes(resource.tableName))) {
  throw new Error('RUNTIME_DATA_SET_PLAN_RESOURCES: 场景资源身份不匹配')
 }
 if (plan.resources) {
  const tables = Object.fromEntries(plan.resources.map(({tableName, ...definition}) => [tableName, definition]))
  const config = new ScenarioViewConfig(input.scenarioId, JSON.stringify({scenarioId: input.scenarioId,tables}))
  const commands = createWorkflowScenarioBindings({config,http:lowcodeHttp,readScope,assertCurrent})
  for (const resource of plan.resources) {
   const registered = resource.resourceType === 'file'
    ? LOWCODE_FILE_RESOURCE_REGISTRY.some(entry => entry.tableName === resource.tableName && entry.resourceId === resource.resourceId)
    : Boolean(resolveLowcodeCommandBinding(commands.commandBindings, resource.resourceId))
   if (!registered) throw new Error(`RUNTIME_DATA_SET_PLAN_RESOURCES: ${resource.tableName} 缺少匹配的资源 owner`)
  }
  resourceOwners = {...commands,fileExecutors:createLowcodeFileResourceExecutors({applicationId:input.projectId,api:lowcodeApi.design,
   fileUpload:lowcodeDesignFileUpload,assertCurrent})}
 }
 const formalInput = {designScenarioId: DATA_SPACE_DESIGN_FORM_KEY, dataSpaceId: input.scenarioId,
  assertCurrent}
 const [space, descriptors] = await Promise.all([
  dataSpace.design.readSpaceDefinition(formalInput),
  dataSpace.design.readModelBatch({...formalInput, metaNames: [...new Set(plan.models.map(model => model.metaName))]}),
 ])
 assertCurrent()
 // 摘要计算会让出执行权，装配必须使用与摘要相同的原始模型及嵌套字段定义。
 const models = binding ? structuredClone(descriptors) : descriptors
 const modelBindingSha256 = binding && await runtimePlanModelBindingSha256(plan, models, binding.version)
 assertCurrent()
 if (binding?.expectedSha256 !== undefined && binding.expectedSha256 !== modelBindingSha256) {
  throw new RuntimeDataSetPlanModelBindingChangedError(input.scenarioId)
 }
 const result = new LowcodeDataSpaceAssembler(dataSpace.runtime, lowcodeHttp).assembleRuntimePlan({plan, space, models,
  ...resourceOwners, ...(input.configureViews ? {configureViews: input.configureViews} : {})})
 try {
  registerApiModelRules(result.dataSet,{...(input.getPage?{getPage:input.getPage}:{}),assertCurrent})
  registerNavigationHostModelRules(result.dataSet)
  registerDimensionSourceModelRules(result.dataSet)
  assertCurrent()
  if (modelBindingSha256 !== undefined) binding?.capture?.(modelBindingSha256)
  assertCurrent()
  return result.dataSet
 } catch (error) {
  result.dataSet.destroy()
  throw error
 }
}

/** 目录作用域（未进入应用）只装配已登记的系统场景；登录身份变化或选中应用即失效。 */
async function loadCatalogRuntimeScenario(command: Readonly<{ projectId: string; scenarioId: string; getPage?:ApiModelRuleHost['getPage'] }>): Promise<DataSet> {
 const {projectId, scenarioId} = command
 const resource = resolveSystemScenarioResource(scenarioId)
 if (!resource) throw new Error(`CATALOG_SCENARIO_SOURCE_MISSING: ${scenarioId} 不是已登记的系统场景，目录作用域不能装配`)
 const token = readLowcodeCatalogRuntimeRequestScope().token
 const assertCurrent = (): void => {
  if (readLowcodeCatalogRuntimeRequestScope().token !== token) {
   throw new Error('SPARK_EXECUTION_SCOPE_STALE: 目录作用域登录会话或应用代次已变化')
  }
 }
 assertCurrent()
 const text = await readRepositoryScenarioText(resource, assertCurrent)
 assertCurrent()
 const declared = new ScenarioViewConfig(scenarioId, text)
 // 平台目录只加载列表消费的模型，文件与执行资源由应用内场景装配。
 const directoryModels: Partial<Record<typeof resource.name, string>> = {
  pdfInspectCatalog: 'Base_FileInspectConfig', jsonDataCatalog: 'Base_JsonData', excelImportCatalog: 'Base_Import_solution',
 }
 const model = directoryModels[resource.name]
 const config = model ? declared.selectModelScope(model, []) : declared
 return assembleLowcodeRuntimeScenario({projectId, scenarioId, config, assertCurrent,
  ...(command.getPage?{getPage:command.getPage}:{})})
}

/** 文件与只读投影由各自已声明的语义身份接线，目标ID不从当前空间猜测。 */
function definitionBindings(input: DefinitionBindingsInput): Pick<LoadScenarioDataSetInput,'fileExecutors'|'projectionBindings'> {
 const {projectId, scenarioId, config, assertCurrent, owner, blueprintTreeProjection} = input
 const tables = config.toJSON()['tables']
 const declared = isRecord(tables) ? Object.entries(tables).filter(([name, table]) => isRecord(table) && table['resourceType'] === 'file'
  && Object.entries(ScenarioDefinitionRecords.resources).some(([key, resource]) => key === name && resource === table['resourceId'])) : []
 const reference = isRecord(tables) ? tables[DataSpaceReferenceLayoutResource.tableName] : undefined
 const hasReference = isRecord(reference) && reference['resourceType'] === 'file' && reference['resourceId'] === DataSpaceReferenceLayoutResource.resourceId
 const toolFile = isRecord(tables) ? tables['ProjectToolFile'] : undefined
 const hasToolFile = isRecord(toolFile) && toolFile['resourceType'] === 'file' && toolFile['resourceId'] === ProjectToolResource.resources.ProjectToolFile
 const catalog = isRecord(tables) ? tables['ProjectToolCatalog'] : undefined
 const hasCatalog = isRecord(catalog) && catalog['resourceType'] === ProjectToolResource.catalogResource.resourceType && catalog['resourceId'] === ProjectToolResource.catalogResource.resourceId
 const projectionBindings: Record<string,NonNullable<LoadScenarioDataSetInput['projectionBindings']>[string]> = {}
 const registeredFileExecutors = createLowcodeFileResourceExecutors({applicationId: projectId, api: lowcodeApi.design, fileUpload: lowcodeDesignFileUpload, assertCurrent})
 const logicViewDesign = isRecord(tables) ? tables[LOGIC_VIEW_DESIGN_VIEW] : undefined
 if (isRecord(logicViewDesign) && logicViewDesign['resourceType'] === 'file' && logicViewDesign['resourceId'] === LOGIC_VIEW_DESIGN_RESOURCE_ID) {
  registeredFileExecutors[LOGIC_VIEW_DESIGN_VIEW] = createLogicViewDesignExecutor({scenarioId, http: lowcodeHttp, guard: assertCurrent,
   readScope: executionScopeOf(projectId).readScope})
 }
 if (!declared.length && !hasReference && !hasToolFile && !hasCatalog) return {fileExecutors: registeredFileExecutors}
 const workspace = owner ?? new ProjectWorkspace({projectId, ...createLowcodeProjectGateways(projectId)})
 const executor = ScenarioDefinitionResource.forQueries({workspace, metadataScenarioId: scenarioId, assertCurrent,
  validate: async (next, previous, resources) => {
   const selected = ScenarioDefinitionRecords.validationScope(next, previous, resources)
   if (!selected) return
   const result = await loadScenarioDataSet({scenarioId: next.scenarioId, config: selected, assertCurrent, fileExecutors: executors, projectionBindings})
   try {if (result.diagnostics.length) throw new Error(`SCENARIO_DEFINITION_INCOMPLETE: ${result.diagnostics.join('；')}`)}
   finally {result.dataSet.destroy()}
  }})
 const executors = {...registeredFileExecutors, ...Object.fromEntries(declared.map(([name]) => [name, executor]))}
 if (hasReference) executors[DataSpaceReferenceLayoutResource.tableName] = new DataSpaceReferenceLayoutResource({metadataScenarioId: scenarioId,
  assertCurrent, read: lowcodeDataSpaceLayout.createReader().readDataSpaceLayout})
 const tools = new ProjectToolResource({workspace, metadataScenarioId: scenarioId, assertCurrent, ...(blueprintTreeProjection ? {blueprintTreeProjection} : {})})
 if (hasCatalog) projectionBindings['ProjectToolCatalog'] = view => tools.queryBinding(view)
 if (hasToolFile) executors['ProjectToolFile'] = createPageToolFileResourceExecutor({appId: projectId, workspace, assertCurrent})
 return {fileExecutors: executors, projectionBindings}
}

/** 装配元数据空间并读取首屏空间与模型；字段和来源关系由工作区按需加载。 */
export async function loadLowcodeDataSpaceMetadata(dataSpaceId: string,
 bindings?: Pick<LoadScenarioDataSetInput,'fileExecutors'|'projectionBindings'>, options: Readonly<{workspace?: ProjectWorkspace;
  blueprintTreeProjection?: () => ProjectBlueprintTreeData | Promise<ProjectBlueprintTreeData>}> = {}): Promise<DataSet> {
 if (typeof dataSpaceId !== 'string' || !dataSpaceId.trim() || dataSpaceId.trim() !== dataSpaceId
   || dataSpaceId === '.' || dataSpaceId === '..' || /[\\/%\u0000-\u001f\u007f]/.test(dataSpaceId)) {
  throw new Error('DATA_SPACE_METADATA_TARGET: 数据空间 ID 无效')
 }
 const scope = lowcodeApi.readRequestScope()
 const assertCurrent = (): void => {
  const current = lowcodeApi.readRequestScope()
  if (!scope.headers['X-AppId'] || current.token !== scope.token
    || current.headers['X-AppId'] !== scope.headers['X-AppId']) {
   throw new Error('SPARK_EXECUTION_SCOPE_STALE: 元数据请求所属应用已失效')
  }
 }
 assertCurrent()
 const projectId = scope.headers['X-AppId']
 if (!projectId) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 元数据请求所属应用已失效')
 const text = await createLowcodeProjectGateways(projectId).scenarioViews.readText(DATA_SPACE_DESIGN_FORM_KEY)
 assertCurrent()
 if (text === null) throw new Error('DATA_SPACE_METADATA_CONFIG: 数据空间设计器尚未建立正式视图配置')
 const config = new ScenarioViewConfig(DATA_SPACE_DESIGN_FORM_KEY, text)
 const assembly = await loadScenarioDataSet({scenarioId: DATA_SPACE_DESIGN_FORM_KEY, config, assertCurrent,
  ...(bindings ?? definitionBindings({projectId, scenarioId: DATA_SPACE_DESIGN_FORM_KEY, config, assertCurrent,
   ...(options.workspace ? {owner: options.workspace} : {}), ...(options.blueprintTreeProjection ? {blueprintTreeProjection: options.blueprintTreeProjection} : {})}))})
 const dataSet = assembly.dataSet
 try {
  assertCurrent()
  const tableNames = LowcodeDataSpaceMetadata.tables
  for (const tableName of tableNames) {
   const table = dataSet.getTable(tableName)
   if (!table) throw new Error(`DATA_SPACE_METADATA_TABLE: 缺少 ${tableName}`)
   table.forEachView(view => { view.queryContext = {...view.queryContext, dataSpaceId} })
  }
  for (const table of Object.values(dataSet.tables)) if (table.resourceType === 'file') {
   table.forEachView(view => { view.queryContext = {...view.queryContext, dataSpaceId} })
  }
  await new LowcodeDataSpaceMetadata(dataSet, dataSpaceId, assertCurrent).load(['Base_DataSet', 'Base_DataModel'])
  assertCurrent()
  return dataSet
 } catch (error) {
  dataSet.destroy()
  throw error
 }
}

/** AI与开发工作台共用工作区持有的正式C，五类定义视图按需查询目标T；不读取业务行或创建元模型。 */
export async function loadLowcodeScenarioDefinitions(workspace: ProjectWorkspace, scenarioId: string, assertCurrent: () => void): Promise<DataSet> {
 assertCurrent()
 if (workspace.project.projectId !== lowcodeApi.readRequestScope().headers['X-AppId']) {
  throw new Error('SPARK_EXECUTION_SCOPE_STALE: 定义工作区不属于当前应用')
 }
 const dataSet = await loadLowcodeDataSpaceMetadata(scenarioId, undefined, {workspace})
 try {assertCurrent(); return dataSet} catch (error) {dataSet.destroy(); throw error}
}

/** 运行时入口也接收反序列化的证明。只有省略版本才按历史摘要解释。 */
function supportsBindingVersion(version: unknown): boolean {
 return version === undefined || version === 2
}

/** 固定本次装配的登记项，不执行访问器。保留原型以便正式模型校验仍能拒绝继承来的登记。 */
function captureOwnerRegistry<T>(source: Readonly<Record<string, T>>): Readonly<Record<string, T>> {
 const entries: Record<string, T> = {}
 Object.setPrototypeOf(entries, Reflect.getPrototypeOf(source))
 for (const key of Object.getOwnPropertyNames(source)) {
  const descriptor = Object.getOwnPropertyDescriptor(source, key)
  Object.defineProperty(entries, key, {value: descriptor?.value, enumerable: descriptor?.enumerable === true})
 }
 return entries
}

/** 元数据读取跨越异步边界。工厂、原页面与执行域检查来自同一次调用，运行权限仍由原检查实时核验。 */
function captureScenarioHost(request: LoadScenarioDataSetInput): LoadScenarioDataSetInput {
 const input = {...request}
 if (input.fileExecutors) input.fileExecutors = captureOwnerRegistry(input.fileExecutors)
 if (input.projectionBindings) input.projectionBindings = captureOwnerRegistry(input.projectionBindings)
 if (input.commandBindings) input.commandBindings = captureOwnerRegistry(input.commandBindings)
 if (input.modelAdapters) input.modelAdapters = captureOwnerRegistry(input.modelAdapters)
 return input
}
