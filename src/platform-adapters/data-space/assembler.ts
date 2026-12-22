/**
 * @module app:lowcode/data-space/assembler
 * 职责：将单场景视图配置与正式模型、关系装配为独立 DataSet。
 * 边界：场景文件不覆盖模型字段，每个命名视图绑定既有 query/save owner。
 * AI用途：按场景建立独立 DataSet，命名视图复用正式模型的读写执行器。
 */
import type { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import { DataSpaceDesignApi } from '@/platform-adapters/api'
import type * as SparkData from '@spark-appworks/spark-data'
import { DataSet, DataViewQuery, bindDataSetCommandSubmit, bindDataSetReadonlyCommandQuery, compileRuntimeDataSetPlan } from '@spark-appworks/spark-data'
import type { BindCommandSubmitOptions, DataResourceRelation } from '@spark-appworks/spark-data'
import { ProjectToolResource, ScenarioViewConfig } from '@spark-appworks/spark-project-model'
import { isRecord, type HttpClientBase } from '@spark-appworks/spark-utils'
import { LowcodeModelRelationAdapter } from './lowcode-model-relation-adapter'
import { LowcodeDataSpaceViewFields } from './view-design/view-fields'
import {parseJsonDocument} from '@spark-appworks/spark-json-document'
import {registerBlueprintNavigationModelRules} from '../resources/system/project-blueprint/model-rules'

/** readModel 返回的正式模型定义，持有模型身份及规范输出字段。 */
type FormalModel = Awaited<ReturnType<DataSpaceDesignApi['readModel']>>
/** 装配正式场景所需的空间标识与名称，名称仅用于展示。 */
type FormalSpace = Readonly<{
  /** 定位目标数据空间，独立于页面运行实例。 */
  dataSpaceId: string;
  /** 在当前设计范围内识别模型、字段或来源的名称。 */
  name: string
}>
/** 两种装配入口共用正式目录。只核对本次引用的模型，重复身份不能由行序决定。 */
function indexFormalModels(models: readonly FormalModel[], scenarioId: string) {
 const byId = new Map<string, FormalModel | null>()
 const byName = new Map<string, FormalModel | null>()
 for (const model of models) {
  byId.set(model.id, byId.has(model.id) ? null : model)
  byName.set(model.metaName, byName.has(model.metaName) ? null : model)
 }
 return (id: unknown, name: unknown): FormalModel | undefined => {
  if (typeof id !== 'string' || typeof name !== 'string') return undefined
  const model = byId.get(id)
  if (!model || byName.get(name) !== model) return undefined
  for (const field of ['dataSetId', 'DataSetId', 'datasetid']) {
   if (Object.hasOwn(model.raw, field) && model.raw[field] !== scenarioId) return undefined
  }
  const fieldIds = new Set<string>()
  for (const field of model.fields) {
   if (field.modelId !== id) return undefined
   // 仅正式记录键参与唯一性检查，派生字段可能没有持久键。
   if (!field.id) continue
   if (fieldIds.has(field.id)) return undefined
   fieldIds.add(field.id)
  }
  return structuredClone(model)
 }
}

type FormalModelBindingInput = Readonly<{
 dataSet: DataSet
 tableName: string
 model: FormalModel
 adapter?: NonNullable<NonNullable<Parameters<DataSpaceRuntimeApi['bindModelView']>[2]>['adapter']>
 validateView?: (view: SparkData.DataView) => void
}>
/** 装配输入：同场景视图配置与后端正式模型、关系，不从物理资源猜定义。 */
export type LowcodeDataSpaceAssemblerInput = Readonly<{
 /** 用于装配本次场景视图的配置声明。 */
 config: ScenarioViewConfig
 /** 提供目标空间基本信息的正式记录。 */
 space: FormalSpace
 /** 用于定位模型声明并保留原查询的模型视图。 */
 models: readonly FormalModel[]
 /** 按字段与模型维护的资源关系数据。 */
 relations: Awaited<ReturnType<DataSpaceDesignApi['readRelations']>>
 /** 显式文件表的既有资源owner，按配置表键注入；缺失即拒绝装配，不生成权限或另选HTTP接口。 */
 fileExecutors?: Readonly<Record<string, Parameters<SparkData.DataView['bindQueryExecutor']>[0]>>
 /** 按声明的 command resourceId 注册工厂。每次装配传入当前视图，资源工厂校验实际配置与执行域。 */
 commandBindings?: Readonly<Record<string,(view:SparkData.DataView)=>BindCommandSubmitOptions>>
 /** 无后端模型的显式只读投影；按配置表键提供工厂，不借文件或模型owner。 */
 projectionBindings?: Readonly<Record<string,(view:SparkData.DataView)=>Parameters<typeof bindDataSetReadonlyCommandQuery>[1]>>
 /** 正式模型第一次绑定时选择资源适配，按正式modelId定位，不在装配后改绑。 */
 modelAdapters?: Readonly<Record<string,NonNullable<NonNullable<Parameters<DataSpaceRuntimeApi['bindModelView']>[2]>['adapter']>>>
}>
/** 独立场景运行空间及无法解析结构关系的诊断；空间生命周期归调用方。 */
export type LowcodeDataSpaceAssembly = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet;
  /** 收集空间装配过程的异常与提示。 */
  diagnostics: readonly string[]
}>

/** 用正式资源身份查找本次装配允许的命令工厂。 */
export function resolveLowcodeCommandBinding(bindings: LowcodeDataSpaceAssemblerInput['commandBindings'], resourceId: unknown) {
 if (!bindings || typeof resourceId !== 'string' || !Object.hasOwn(bindings, resourceId)) return undefined
 const factory = bindings[resourceId]
 return typeof factory === 'function' ? factory : undefined
}

function record(value: unknown, path: string): Record<string, unknown> {
 if (!isRecord(value)) throw new Error(`${path} 必须是对象`)
 return value
}

function validateRemoteReferences(view: Record<string, unknown>, localNames: ReadonlySet<string>, path: string): void {
 const check = (field: unknown, source: string): void => {
  if (typeof field === 'string' && localNames.has(field)) throw new Error(`${path}.${source} 本地计算列不能用于远端查询: ${field}`)
 }
 const sort = view['sortExpression']
 if (Array.isArray(sort)) for (const entry of sort) check(record(entry, `${path}.sortExpression`)['field'], 'sortExpression')
 for (const key of ['scopeFilter', 'filterExpression']) {
  const filter = view[key]
  if (filter === undefined) continue
  const walk = (node: Record<string, unknown>): void => {
   if (Array.isArray(node['filters'])) node['filters'].forEach(child => walk(record(child, `${path}.${key}`)))
   else check(node['field'], key)
  }
  walk(record(filter, `${path}.${key}`))
 }
 const tree = view['treeConfig']
 if (tree !== undefined) for (const key of ['idField', 'parentIdField']) {
  check(record(tree, `${path}.treeConfig`)[key], `treeConfig.${key}`)
 }
}


/** 校验文件原生关系中的明确字段引用；不解析不透明表达式，也不改写旧来源关系。 */
function validateRelationFields(relation: DataResourceRelation, dataSet: DataSet): void {
 const field = (input: unknown, defaultTable: string, fixedTable = false): void => {
  if (typeof input !== 'string' || !input) throw new Error(`resourceRelations ${relation.relationId} 字段引用无效`)
  const separator = input.lastIndexOf('.')
  const tableName = separator < 0 ? defaultTable : input.slice(0, separator)
  const fieldName = separator < 0 ? input : input.slice(separator + 1)
  if ((fixedTable && tableName !== defaultTable)
   || !dataSet.getTable(tableName)?.columns.some(column => column.name === fieldName)) {
   throw new Error(`resourceRelations ${relation.relationId} 字段引用不存在或端点不匹配: ${tableName}.${fieldName}`)
  }
 }
 const walk = (node: SparkData.DataViewFilterTree): void => {
  if ('logic' in node) { node.filters.forEach(walk); return }
  field(node.field, relation.childTable, true)
  const value = node.value
  if (!isRecord(value)) return
  if (value['Type'] === 'GetTableField') field(value['Field'], relation.parentTable, true)
  const checkTableFields = (tableKey: string, fields: readonly string[]): void => {
   const tableName = value[tableKey]
   if (typeof tableName !== 'string' || !dataSet.getTable(tableName)) {
    throw new Error(`resourceRelations ${relation.relationId} 表引用不存在: ${String(tableName)}`)
   }
   for (const key of fields) field(value[key], tableName, true)
  }
  if (value['Type'] === 'GetRefData') checkTableFields('RefTableName', ['RefFieldName', 'FkFieldName'])
  if (value['Type'] === 'GetGroupData') checkTableFields('GroupTableName', ['GroupField', 'Field'])
  if (value['Type'] === 'GetExpData') checkTableFields('refTableName', [])
 }
 walk(relation.filterExpression)
}

function ownProjectionFactory(bindings: LowcodeDataSpaceAssemblerInput['projectionBindings'], tableName: string) {
 const descriptor = Object.getOwnPropertyDescriptor(bindings ?? {}, tableName)
 if (descriptor === undefined || !Object.hasOwn(descriptor,'value')) return undefined
 return bindings?.[tableName]
}

function assertProjectionOptions(value: unknown, resourceId: string | undefined, tableName: string): asserts value is Parameters<typeof bindDataSetReadonlyCommandQuery>[1] {
 if (!isRecord(value) || !isRecord(value['resource']) || value['resource']['resourceType'] !== 'logical-view'
  || value['resource']['resourceId'] !== resourceId || typeof value['guard'] !== 'function'
  || !(typeof value['loadRows'] === 'function' && value['loadPage'] === undefined
   || typeof value['loadPage'] === 'function' && value['loadRows'] === undefined)) {
  throw new Error(`SCENARIO_PROJECTION_RESOURCE: ${tableName} 投影资源身份或只读查询工厂无效`)
 }
}

/** 只收本次已登记的执行方。视图装配期间替换登记，只影响下一次打开。 */
function captureRegistrations<T>(entries: Readonly<Record<string,T>> | undefined): Readonly<Record<string,T>> {
 const values: Array<[string,T]> = []
 if (entries) for (const name of Object.getOwnPropertyNames(entries)) {
  const descriptor = Object.getOwnPropertyDescriptor(entries,name)
  if (!descriptor || !Object.hasOwn(descriptor,'value')) continue
  const value = entries[name]
  if (value !== undefined) values.push([name,value])
 }
 return Object.fromEntries(values)
}

/** 后端模型提供正式字段，文件、命令和只读投影使用配置列及各自注入的owner；均装配到同一DataSet。 */
export class LowcodeDataSpaceAssembler {
 /** 注入已有模型查询保存 owner 和共享请求客户端；装配器不创建应用或租户 scope。 */
 public constructor(private readonly runtime: DataSpaceRuntimeApi, private readonly http: HttpClientBase) {}
 private bindFormalModel(input: FormalModelBindingInput): void {
  const table = input.dataSet.getTable(input.tableName)
  if (!table) throw new Error(`场景表缺失: ${input.tableName}`)
  let arrayRows: Array<Record<string, unknown>> | undefined
  if (input.model.sourceType === '数组') {
   const raw = input.model.raw['items']
   if (typeof raw !== 'string') throw new Error(`数组 ${input.model.metaName} 缺少可读取的items文本`)
   const rows = parseJsonDocument(raw)
   if (!Array.isArray(rows) || !rows.every(isRecord)) throw new Error(`数组 ${input.model.metaName} 的items必须是对象数组`)
   const outputs = DataSpaceDesignApi.resolveOutputFields(input.model)
   arrayRows = rows.map(row => {
    if (!isRecord(row)) throw new Error(`数组 ${input.model.metaName} 的items包含非对象`)
    return Object.fromEntries(outputs
     .filter(field => Object.hasOwn(row, field.name))
     .map(field => [field.canonicalName, row[field.name]]))
   })
  }
  table.forEachView(view => {
   view.primaryKey = input.model.primaryKey
   input.validateView?.(view)
  })
  this.runtime.bindModelTable(table, input.model, {
   ...(arrayRows === undefined ? {} : {arrayRows}),
   ...(input.adapter === undefined ? {} : {adapter: input.adapter}),
  })
 }
 /** 模型关系只生成结构映射；只有场景明确配置 viewCascades 才装配前端输入级联。 */
 public assemble(input: LowcodeDataSpaceAssemblerInput): LowcodeDataSpaceAssembly {
  if (!(input.config instanceof ScenarioViewConfig)) throw new Error('SCENARIO_VIEW_CONFIG_INSTANCE: 必须使用已校验的场景配置')
  if (input.space.dataSpaceId !== input.config.scenarioId || typeof input.space.name !== 'string'
   || !input.space.name.trim()) throw new Error('SCENARIO_SPACE_DEFINITION: 正式空间身份或名称无效')
  const fileExecutors = captureRegistrations(input.fileExecutors)
  const commandBindings = captureRegistrations(input.commandBindings)
  const projectionBindings = captureRegistrations(input.projectionBindings)
  const config = input.config.toJSON()
  const tables: Record<string, unknown> = {}
  const bindings = new Map<string, FormalModel>()
  const resolveModel = indexFormalModels(input.models, input.space.dataSpaceId)
  for (const [tableName, value] of Object.entries(record(config['tables'], 'tables'))) {
   const table = record(value, tableName)
   if (table['resourceType'] === 'logical-view' && table['modelBinding'] === undefined) {
    const factory = ownProjectionFactory(projectionBindings, tableName)
    if (typeof factory !== 'function') throw new Error(`SCENARIO_PROJECTION_BINDING: ${tableName} 缺少显式只读投影工厂`)
    tables[tableName] = {tableName, ...structuredClone(table)}; continue
   }
   if(table['resourceType']==='command'){
    if(!resolveLowcodeCommandBinding(commandBindings, table['resourceId']))throw new Error(`SCENARIO_COMMAND_BINDING: ${tableName} 缺少命令资源绑定`)
    tables[tableName]={tableName,...structuredClone(table)};continue
   }
   if (table['resourceType'] === 'file') {
    const executor = Object.hasOwn(fileExecutors, tableName) ? fileExecutors[tableName] : undefined
    if (!executor || typeof executor.executeQuery !== 'function') throw new Error(`SCENARIO_FILE_OWNER: ${tableName} 缺少文件查询owner`)
    tables[tableName] = {tableName, ...structuredClone(table)}
    continue
   }
   const binding = record(table['modelBinding'], `${tableName}.modelBinding`)
   const model = resolveModel(binding['modelId'], binding['modelName'])
   if (!model) throw new Error(`场景表 ${tableName} 未解析到唯一正式模型`)
   const resource = DataSpaceDesignApi.resolveTableResource(model)
   bindings.set(tableName, model)
   const tableColumns = LowcodeDataSpaceViewFields.columns(model, table['columns'], tableName)
   const views: Record<string, unknown> = {}
   for (const [viewId, viewInput] of Object.entries(record(table['views'], `${tableName}.views`))) {
    const view = record(viewInput, `${tableName}@${viewId}`)
    LowcodeDataSpaceViewFields.validateProjection(view, model, `${tableName}@${viewId}`)
    views[viewId] = { page: 1, pageSize: 20, fieldProjection: DataSpaceDesignApi.createFieldProjection(model), ...view }
   }
   tables[tableName] = { tableName, ...resource, modelBinding: {modelId: model.id, modelName: model.metaName},
    ...('api' in table ? {api: structuredClone(table['api'])} : {}),
    ...('crudConfig' in table ? {crudConfig: structuredClone(table['crudConfig'])} : {}),
    ...('businessCategory' in table ? {businessCategory: table['businessCategory']} : {}), columns: tableColumns, views }
  }
  const relations = input.config.usesNativeResourceRelations ? {resourceRelations: [], diagnostics: []}
   : new LowcodeModelRelationAdapter().adapt(input.relations, bindings)
  const explicit = config['viewCascades']
  const dataSet = DataSet.fromJson({ scenarioId: input.config.scenarioId, dataSetName: input.space.name, tables,
   resourceRelations: input.config.resolveResourceRelations(relations.resourceRelations),
   viewCascades: explicit === undefined ? [] : explicit,
   ...('schemaVersion' in config ? {schemaVersion: config['schemaVersion']} : {}),
   ...('version' in config ? {version: config['version']} : {}),
   ...('saveChanges' in config ? {saveChanges: structuredClone(config['saveChanges'])} : {}),
   ...('layout' in config ? {layout: structuredClone(config['layout'])} : {}) })
  try {
   for (const relation of dataSet.resourceRelations ?? []) {
    if (input.config.usesNativeResourceRelations || relation.sourceRelationId === undefined) validateRelationFields(relation, dataSet)
   }
   dataSet.setSharedHttpClient(this.http)
   const owners = captureModelOwners(bindings, input.modelAdapters)
   for (const table of Object.values(dataSet.tables)) {
    if (table.resourceType !== 'logical-view' || table.modelBinding) continue
    const factory = ownProjectionFactory(projectionBindings, table.tableName)
    if (typeof factory !== 'function') throw new Error(`SCENARIO_PROJECTION_BINDING: ${table.tableName} 缺少显式只读投影工厂`)
    table.forEachView(view => {
     const options: unknown = factory(view)
     assertProjectionOptions(options, table.resourceId, table.tableName)
     bindDataSetReadonlyCommandQuery(view, options)
    })
   }
   for (const {tableName, model, options} of owners) {
    const table = dataSet.getTable(tableName)
    if (!table) throw new Error(`场景表缺失: ${tableName}`)
    this.bindFormalModel({dataSet, tableName, model, validateView: view => {
     const outputNames = new Set(DataSpaceDesignApi.resolveOutputFields(model).map(field => field.canonicalName))
     // 装配后还包含框架注入的计算列（如_pk）；不能只校验文件声明的本地计算列。
     validateRemoteReferences({...view.toJson()}, new Set(table.columns
      .filter(column => column.isComputed === true || Boolean(column.computeExpression)).map(column => column.name)), `${tableName}@${view.viewId}`)
     LowcodeDataSpaceViewFields.validateReferences({...view.toJson()}, outputNames,
      new Set(table.columns.filter(column => Boolean(column.computeExpression) && column.name !== '_pk').map(column => column.name)))
     LowcodeDataSpaceViewFields.validateSelection({...view.toJson()},
      new Set(LowcodeDataSpaceViewFields.selectionColumns(view, outputNames).map(column => column.name)))
    }, ...options})
   }
   this.bindOwnersAndValidate(dataSet, {fileExecutors,commandBindings})
   return {dataSet, diagnostics: relations.diagnostics}
  } catch (error) { dataSet.destroy(); throw error }
 }

 /** 装配资源 owner，并对两种正式场景入口应用相同的模型规则和查询校验。 */
 private bindOwnersAndValidate(dataSet: DataSet, input: Pick<LowcodeDataSpaceAssemblerInput, 'fileExecutors' | 'commandBindings'>): void {
   for (const table of Object.values(dataSet.tables)) {
    if (table.resourceType !== 'file' || table.modelBinding) continue
    const resourceId = table.resourceId, executor = input.fileExecutors && Object.hasOwn(input.fileExecutors, table.tableName) ? input.fileExecutors[table.tableName] : undefined
    if (!resourceId || !executor) throw new Error(`SCENARIO_FILE_OWNER: ${table.tableName} 文件身份不完整`)
    table.forEachView(view => {
     DataViewQuery.validateFields(view.queryConfig, new Set(table.columns.filter(column => !column.computeExpression && column.name !== '_pk').map(column => column.name)))
     LowcodeDataSpaceViewFields.validateSelection({...view.toJson()}, new Set(view.columns.filter(column => column.name !== '_pk').map(column => column.name)))
    })
    const binding = {resource: {resourceType: 'file' as const, resourceId}}
    if (resourceId === ProjectToolResource.resources.ProjectToolFile) {
     // Declared queries and their clones use this owner. Explicit file and directory operations bind their own named views.
     table.forEachView(view => view.bindQueryExecutor(executor, binding))
    } else {
     table.bindQueryExecutor(executor, binding)
    }
   }
   for(const table of Object.values(dataSet.tables)){
    if(table.resourceType!=='command')continue
    const factory=resolveLowcodeCommandBinding(input.commandBindings, table.resourceId)
    if(!factory)throw new Error(`SCENARIO_COMMAND_BINDING: ${table.tableName} 缺少命令资源绑定`)
    table.forEachView(view=>{
     const options=factory(view)
     if(options.resource.resourceId!==table.resourceId)throw new Error(`SCENARIO_COMMAND_RESOURCE: ${table.tableName} 命令资源身份不符`)
     if(options.inputFields.some(field=>field===view.primaryKey||!view.columns.some(column=>column.name===field)))throw new Error(`SCENARIO_COMMAND_INPUT: ${table.tableName} 命令输入字段未声明或是命令键`)
     bindDataSetCommandSubmit(view,options)
    })
   }
   registerBlueprintNavigationModelRules(dataSet)
   this.runtime.validateQueryDefinitions(dataSet)
 }

 /** Materialize the backend-owned independent Dataset Plan, then bind the verified formal model owners. */
 public assembleRuntimePlan(input: Readonly<{
   plan: SparkData.RuntimeDataSetPlanFile
   space: FormalSpace
   models: readonly FormalModel[]
   configureViews?: (dataSet: DataSet) => void
 }> & Pick<LowcodeDataSpaceAssemblerInput, 'fileExecutors' | 'commandBindings'>): LowcodeDataSpaceAssembly {
   const plan = input.plan
   if (input.space.dataSpaceId !== plan.scenarioId || input.space.name !== plan.name && !plan.name.trim()) {
     throw new Error('RUNTIME_DATA_SET_PLAN_SPACE: 正式数据空间身份不匹配')
   }
   const modelsById = new Map<string, FormalModel>()
   const primaryKeys = new Map<string, Map<string, boolean>>()
   const resolveModel = indexFormalModels(input.models, plan.scenarioId)
   for (const planned of plan.models) {
     const model = resolveModel(planned.id, planned.metaName)
     if (!model) throw new Error(`RUNTIME_DATA_SET_PLAN_MODEL: ${planned.metaName} 正式模型身份不匹配`)
     // 只保留计划引用的定义。编译和视图配置后的绑定消费同一份模型及嵌套字段。
     modelsById.set(planned.id, model)
     // 仅数据库表允许已登记的同义标签。接口与平台接口共享原生类型，但不能互换。
     if (planned.sourceType !== model.sourceType) {
       const declared = DataSpaceDesignApi.resolveTableResource({sourceName: model.sourceName, sourceType: planned.sourceType})
       if (declared.resourceType !== 'database-table' || DataSpaceDesignApi.resolveTableResource(model).resourceType !== 'database-table') {
         throw new Error(`RUNTIME_DATA_SET_PLAN_SOURCE: ${planned.metaName} 与正式模型来源类型不一致`)
       }
     }
     const formalFields = DataSpaceDesignApi.resolveFields(model)
     const planFields = plan.modelFields.filter(field => field.dataModelId === planned.id && field.type === 'dataModel')
     const fieldsById = new Map(formalFields.map(field => [field.id, field]))
     const keyFlags = new Map<string, boolean>()
     primaryKeys.set(planned.id, keyFlags)
     for (const field of planFields) {
       const formal = fieldsById.get(field.id)
       const formalType = formal?.type !== undefined && formal.type.trim() !== '' ? formal.type : 'string'
       if (formal?.name !== field.name || formal.canonicalName !== (field.asName || field.name)
         || formal.output !== field.isOutput
         || formalType !== field.fieldType) {
         throw new Error(`RUNTIME_DATA_SET_PLAN_FIELD: ${planned.metaName}.${field.name} 与正式字段不一致`)
       }
       keyFlags.set(field.id, formal.primaryKey)
     }
     if (formalFields.some(field => field.output && field.id.length > 0 && !keyFlags.has(field.id))) {
       throw new Error(`RUNTIME_DATA_SET_PLAN_FIELD: ${planned.metaName} Plan 字段投影不完整`)
     }
   }
   const compiled = compileRuntimeDataSetPlan(plan, {
     resolveModelResource: ({modelId}) => {
       const model = modelsById.get(modelId)
       if (!model) return undefined
       return DataSpaceDesignApi.resolveTableResource(model)
     },
     resolveFieldPrimaryKey: ({modelId, fieldId}) => primaryKeys.get(modelId)?.get(fieldId),
   })
   const dataSet = DataSet.fromJson(compiled.metadata)
   try {
     dataSet.setSharedHttpClient(this.http)
     const fileExecutors = captureRegistrations(input.fileExecutors)
     const commandBindings = captureRegistrations(input.commandBindings)
     const configureViews = input.configureViews
     if (configureViews) configureRuntimeViews(dataSet, configureViews)
     // 计划中的模型必须找到对应表；缺失时由 bindFormalModel 拒绝整次装配。
     for (const model of modelsById.values()) {
       this.bindFormalModel({dataSet, tableName: model.metaName, model})
     }
     this.bindOwnersAndValidate(dataSet, {fileExecutors,commandBindings})
     return {dataSet, diagnostics: []}
   } catch (error) {
     dataSet.destroy()
     throw error
   }
 }
}

/** 入口可补充命名视图，不能替换已按正式计划解析的表或资源。 */
function configureRuntimeViews(dataSet: DataSet, configure: (dataSet: DataSet) => void): void {
 const tables = Object.entries(dataSet.tables).map(([name, table]) => ({
  name, table, resourceId: table.resourceId, resourceType: table.resourceType,
 }))
 configure(dataSet)
 if (Object.keys(dataSet.tables).length !== tables.length || tables.some(({name, table, resourceId, resourceType}) =>
  dataSet.getTable(name) !== table || table.resourceId !== resourceId || table.resourceType !== resourceType)) {
  throw new Error('RUNTIME_DATA_SET_PLAN_SOURCE: 配置视图时改变了正式计划的表或资源身份')
 }
}

/** 普通模型可不登记适配器。已有同键时只接受本次登记的固定值，不能借用继承值或回落到普通查询。 */
function modelAdapterOptions(bindings: LowcodeDataSpaceAssemblerInput['modelAdapters'], id: string): Pick<FormalModelBindingInput, 'adapter'> {
 if (!bindings || !(id in bindings)) return {}
 const entry = Object.getOwnPropertyDescriptor(bindings, id)
 if (entry && Object.hasOwn(entry, 'value')) {
  const adapter = bindings[id]
  if (adapter) return {adapter}
 }
 throw new Error(`SCENARIO_MODEL_ADAPTER: ${id} 正式模型适配器登记无效`)
}

/** 投影工厂可能更新下一次装配的登记。本次正式模型只用进入工厂前选定的执行方式。 */
function captureModelOwners(bindings: ReadonlyMap<string, FormalModel>, adapters: LowcodeDataSpaceAssemblerInput['modelAdapters']) {
 return Array.from(bindings, ([tableName, model]) => ({tableName, model, options: modelAdapterOptions(adapters, model.id)}))
}
