/**
 * @module @spark-appworks/spark-data:runtime-data-set-plan/builder
 * 职责：将已正式回读的元数据行与不可变场景定义聚合为参考仓 spark.runtimeDataSetPlan 合约。
 * 边界：只生成结构 Plan，不执行查询、文件上传、权限判断或业务行读写。
 * AI用途：数据空间设计保存确认后，用正式行和 pagedata 定义导出唯一运行文件。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import {isRecord} from '@spark-appworks/spark-utils'
import type {DataSet} from '../dataset/dataset'
import {DEFAULT_DATA_VIEW_MAX_ROWS} from '../query/data-view-query'
import type {DataViewFilterJsonValue} from '../query/filter/data-view-filter-contract'
import type {DataViewFieldCascade} from '../types'
import {sameQueryReplacementValue} from '../data-view/data-view-query-replacement'
import {planExecutionConfig, parsePlanModelViewOptions, parseRuntimeDataSetPlanFile, parseRuntimeDataSetPlanResource} from './parser'
import {planViewId, planViewTree, uniquePlanField} from './compiler'
import {DataViewFieldCascadeDefinition} from '../strategies/cascade/field-cascade-definition'
import {
  RUNTIME_DATA_SET_PLAN_KIND,
  RUNTIME_DATA_SET_PLAN_RESOURCE_VERSION,
  RUNTIME_DATA_SET_PLAN_SCHEMA_VERSION,
  type RuntimeDataSetPlanDependency,
  type RuntimeDataSetPlanFile,
  type RuntimeDataSetPlanInputParam,
  type RuntimeDataSetPlanModel,
  type RuntimeDataSetPlanModelField,
  type RuntimeDataSetPlanRelation,
  type RuntimeDataSetPlanView,
  type RuntimeDataSetPlanViewField,
} from './types'

/** 构建场景运行计划时读取的只读元数据记录。 */
type RuntimePlanRecord = Readonly<Record<string, unknown>>
/** 宿主明确选入本次装配范围的资源表名称。 */
type RuntimePlanResourceSelection = Readonly<{
  /** 由宿主选择本阶段已承接的正式资源表。 */
  resourceTableNames?: readonly string[]
}>
type RuntimePlanFilter = Readonly<Record<string, unknown>>

/** 构建独立 Plan 所需的正式元数据与已保存文件配置。 */
export type BuildRuntimeDataSetPlanInput = RuntimePlanResourceSelection & Readonly<{
  /** 定位本次装配或查询所属的数据场景。 */
  scenarioId: string
  /** 提供空间身份与配置的正式记录。 */
  space: RuntimePlanRecord
  /** 用于装配数据表的正式模型记录。 */
  models: readonly RuntimePlanRecord[]
  /** 按模型归属装配的正式字段记录。 */
  fields: readonly RuntimePlanRecord[]
  /** 正式资源关系的来源记录。 */
  relations: readonly RuntimePlanRecord[]
  /** 声明视图与级联的数据场景配置。 */
  scenarioConfig: RuntimePlanRecord
  /** 本次场景配置对应的保存时间。 */
  savedAt?: string
}>

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function identity(value: unknown, path: string): string {
  const result = text(value)
  if (!result.trim() || result !== result.trim()) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}: 身份无效`)
  return result
}

function flag(value: unknown): boolean {
  return value === true || value === 1 || value === '1'
}

function number(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  const parsed = typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(parsed) ? parsed : 0
}

function serialized(value: unknown): string {
  if (value === undefined || value === null || value === '') return ''
  return typeof value === 'string' ? value : JSON.stringify(value)
}

function inputParams(value: unknown): RuntimeDataSetPlanInputParam[] {
  let raw = value
  if (typeof raw === 'string' && raw.trim()) {
    try {raw = parseJsonValue(raw)} catch {throw new Error('RUNTIME_DATA_SET_PLAN_BUILD.inputParams: 不是有效 JSON')}
  }
  if (raw === undefined || raw === null || raw === '') return []
  if (!Array.isArray(raw) || !raw.every(isRecord)) throw new Error('RUNTIME_DATA_SET_PLAN_BUILD.inputParams: 必须是数组')
  return raw.map((item, index) => ({
    rowid: identity(item['rowid'], `inputParams[${index}].rowid`),
    name: identity(item['Name'] ?? item['name'], `inputParams[${index}].name`),
    description: text(item['Description'] ?? item['description']),
    isBusParam: flag(item['IsBusParam'] ?? item['isBusParam']),
  }))
}

function planModel(row: RuntimePlanRecord, index: number): RuntimeDataSetPlanModel {
  return {
    id: identity(row['rowid'], `models[${index}].id`),
    metaName: identity(row['Name'], `models[${index}].metaName`),
    name: text(row['Name']),
    description: text(row['description']),
    sourceType: text(row['Type']),
    isBusinessMain: flag(row['IsBusinessMain']),
    isBusiness: flag(row['IsBusiness']),
    outputType: text(row['OutputType']) || 'Table',
    filter: serialized(row['Filter']),
    parentField: text(row['parentField']),
    hasChildField: text(row['hasChildField']),
    selfType: text(row['selfType']),
    topValue: text(row['topValue']),
    cacheType: text(row['cacheType']),
    join: {
      joinType: text(row['JoinType']),
      foreignKeyFields: text(row['ForeignKeyFields']),
      joinFilter: serialized(row['JoinFilter']),
      pId: text(row['PId']),
    },
    crud: {addApi: text(row['addApi']), updateApi: text(row['updateApi']), deleteApi: text(row['deleteApi'])},
  }
}

function planModelField(row: RuntimePlanRecord, index: number): RuntimeDataSetPlanModelField | null {
  if (text(row['type']) && text(row['type']) !== 'dataModel') return null
  return {
    id: identity(row['rowid'], `modelFields[${index}].id`),
    dataModelId: identity(row['dataModelId'], `modelFields[${index}].dataModelId`),
    type: 'dataModel',
    name: identity(row['Name'], `modelFields[${index}].name`),
    description: text(row['description']),
    fieldType: text(row['FieldType']) || 'string',
    isOutput: flag(row['IsOutput']),
    asName: text(row['AsName']),
    orderType: text(row['OrderType']),
    order: number(row['Order']),
    group: number(row['Group']),
    isPKey: flag(row['IsPKey']),
  }
}

const wireOperators: Readonly<Record<string, string>> = Object.freeze({
  eq: 'Equal', ne: 'NotEqual', gt: 'GreaterThan', gte: 'GreaterThanOrEqual',
  lt: 'LessThan', lte: 'LessThanOrEqual', 'is-null': 'IsNull', 'is-not-null': 'IsNotNull',
  contains: 'Contains', 'not-contains': 'NoLike', 'starts-with': 'StartsWith', 'not-starts-with': 'NoStartsWith',
  'ends-with': 'EndsWith', 'not-ends-with': 'NoEndsWith', in: 'In', 'not-in': 'NotIn',
  'is-empty': 'IsEmpty', 'is-not-empty': 'IsNotEmpty',
})

function wireFilter(value: unknown, path: string): RuntimePlanFilter | undefined {
  if (value === undefined || value === null || value === false) return undefined
  if (!isRecord(value)) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}: 过滤器无效`)
  if (value['logic'] === 'and' || value['logic'] === 'or') {
    const filters = value['filters']
    if (!Array.isArray(filters)) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}.filters: 必须是数组`)
    return {
      Type: value['logic'] === 'and' ? 'And' : 'Or',
      Filters: filters.map((item, index) => wireFilter(item, `${path}[${index}]`)).filter(Boolean),
    }
  }
  const field = identity(value['field'], `${path}.field`)
  const operator = typeof value['operator'] === 'string' ? wireOperators[value['operator']] : undefined
  if (!operator) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}.operator: 不支持 ${String(value['operator'])}`)
  return {Field: field, Operator: operator, ...(Object.hasOwn(value, 'value')
    ? {Value: filterJsonValue(value['value'], `${path}.value`)} : {})}
}

function filterJsonValue(value: unknown, path: string): DataViewFilterJsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (Array.isArray(value)) return value.map((item, index) => filterJsonValue(item, `${path}[${index}]`))
  if (isRecord(value)) return Object.fromEntries(Object.entries(value)
    .map(([key, item]) => [key, filterJsonValue(item, `${path}.${key}`)]))
  throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}: 过滤值不是合法 JSON`)
}

function relationFromConfig(input: RuntimePlanRecord, index: number, modelsByTable: ReadonlyMap<string, RuntimeDataSetPlanModel>): RuntimeDataSetPlanRelation {
  const parentTable = identity(input['parentTable'], `resourceRelations[${index}].parentTable`)
  const childTable = identity(input['childTable'], `resourceRelations[${index}].childTable`)
  const parent = modelsByTable.get(parentTable), child = modelsByTable.get(childTable)
  if (!parent || !child) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.resourceRelations[${index}]: 模型端点不存在`)
  return {
    id: identity(input['relationId'], `resourceRelations[${index}].relationId`),
    parentModelId: parent.id,
    childModelId: child.id,
    depType: text(input['relationName']),
    filter: JSON.stringify(wireFilter(input['filterExpression'], `resourceRelations[${index}].filterExpression`) ?? {}),
    cascadeDel: flag(input['cascadeDelete']),
    childTable: child.metaName,
    parentTable: parent.metaName,
  }
}

function formalRelation(input: RuntimePlanRecord, index: number, modelsById: ReadonlyMap<string, RuntimeDataSetPlanModel>): RuntimeDataSetPlanRelation {
  const childId = identity(input['childModId'], `relations[${index}].childModId`)
  const parentId = identity(input['parentModId'], `relations[${index}].parentModId`)
  const child = modelsById.get(childId), parent = modelsById.get(parentId)
  if (!child || !parent) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.relations[${index}]: 模型端点不存在`)
  return {
    id: identity(input['rowid'], `relations[${index}].rowid`), parentModelId: parentId, childModelId: childId,
    depType: text(input['depType']), filter: serialized(input['filter']),
    cascadeDel: flag(input['cascadeDel']), childTable: text(input['childTable']) || child.metaName,
    parentTable: text(input['parentTable']) || parent.metaName,
  }
}

function stableViewRecordId(tableName: string, viewId: string): string {
  return `${tableName}::${viewId}`
}

function stableViewFieldRecordId(input: Readonly<{
  tableName: string
  viewId: string
  field: RuntimeDataSetPlanModelField
  index: number
}>): string {
  const {tableName, viewId, field, index} = input
  return `${tableName}::${viewId}::${index}::${field.name}`
}

/** 视图记录键独立于模型字段。已声明的资源键和名称必须分别指向同一条正式记录。 */
function resolveProjectionField(fields: readonly RuntimeDataSetPlanModelField[], item: RuntimePlanRecord,
  path: string): RuntimeDataSetPlanModelField {
  const id = Object.hasOwn(item, 'resourceFieldId') ? identity(item['resourceFieldId'], `${path}.resourceFieldId`) : undefined
  const name = Object.hasOwn(item, 'resourceField') ? identity(item['resourceField'], `${path}.resourceField`) : undefined
  const byId = id === undefined ? [] : fields.filter(field => field.id === id)
  const byName = name === undefined ? undefined : uniquePlanField(fields, name)
  const matched = id === undefined ? byName : byId[0]
  if (!matched || (id !== undefined && byId.length !== 1) || (name !== undefined && byName !== matched)) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}: 资源字段引用缺失、重复或不一致`)
  }
  return matched
}

/** 生成和发布预检按同一工作视图还原字段顺序、来源及输出设置。 */
function projectedViewFields(input: Readonly<{
  tableName: string; viewId: string; recordId: string; modelId: string
  rawView: RuntimePlanRecord; fields: readonly RuntimeDataSetPlanModelField[]
}>): RuntimeDataSetPlanViewField[] {
  const {tableName, viewId, recordId, modelId, rawView, fields} = input
  const viewFields: RuntimeDataSetPlanViewField[] = []
  const projectionPath = `${tableName}.${viewId}.fieldProjection`
  const projection = rawView['fieldProjection'] === undefined ? [] : rawView['fieldProjection']
  if (!Array.isArray(projection) || !projection.every(isRecord)) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${projectionPath}: 必须是字段对象数组`)
  }
  const projections: Array<{item: RuntimePlanRecord; matched: RuntimeDataSetPlanModelField; index: number}> = projection.length ? projection.map((item, index) => ({
    item, matched: resolveProjectionField(fields, item, `${projectionPath}[${index}]`), index,
  })) : fields.map((matched, index) => ({item: {}, matched, index}))
  for (const {item, matched, index} of projections) {
    if (uniquePlanField(fields, matched.name) !== matched) {
      throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${projectionPath}[${index}]: 保存后无法唯一定位模型字段`)
    }
    const viewField = text(item['viewField']) || matched.asName
    if ((Object.hasOwn(item, 'primaryKey') && item['primaryKey'] !== matched.isPKey)
      || (matched.isPKey && (viewField || matched.name) !== (matched.asName || matched.name))) {
      throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${projectionPath}[${index}]: 视图不得更改模型主键或主键名称`)
    }
    viewFields.push({
      id: text(item['fieldId']) && item['fieldId'] !== matched.id
        ? text(item['fieldId']) : stableViewFieldRecordId({tableName, viewId, field: matched, index}),
      dataViewId: recordId, dataModelId: modelId,
      name: matched.name, description: text(item['label']) || matched.description,
      fieldType: text(item['type']) || matched.fieldType, isOutput: Object.hasOwn(item, 'output') ? flag(item['output']) : matched.isOutput,
      asName: viewField,
      orderType: item['sortDirection'] === 'desc' ? 'descending' : item['sortDirection'] === 'asc' ? 'ascending' : matched.orderType,
      order: matched.order, group: number(item['group'] ?? matched.group), sort: number(item['sortOrder'] ?? index),
      isPKey: matched.isPKey,
      display: {kind: 'text', fromDataViewId: '', valueField: '', labelField: ''},
      valueSource: 'model', sourceDataViewId: '', sourceModelId: '', sourceField: '',
    })
  }
  return viewFields
}

/** 查询级联的两端都必须由当前场景实际生成，不能因找不到目标而漏掉查询条件。 */
function checkedCascades(configTables: RuntimePlanRecord, raw: unknown): RuntimePlanRecord[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || !raw.every(isRecord)) throw new Error('RUNTIME_DATA_SET_PLAN_BUILD.viewCascades: 必须是对象数组')
  for (const [index, item] of raw.entries()) {
    if (item['kind'] === 'field') continue
    const path = `viewCascades[${index}]`
    for (const side of ['parent', 'child']) {
      const table = tableViewsByName(configTables, identity(item[`${side}Table`], path))
      const viewId = identity(item[`${side}ViewId`], path)
      const views = table?.['views']
      if (!isRecord(table?.['modelBinding']) || table['resourceType'] === 'file' || table['resourceType'] === 'command'
        || !isRecord(views) || !Object.hasOwn(views, viewId) || !isRecord(views[viewId])) {
        throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}: ${side === 'parent' ? '源' : '目标'}视图不存在 ${viewId}`)
      }
    }
  }
  return raw
}

/** 从工作视图生成查询依赖及过滤表达式，发布预检按同一规则复核。 */
function planQuery(input: Readonly<{
  scenarioId: string; tableName: string; viewId: string; rawView: RuntimePlanRecord
  configTables: RuntimePlanRecord; cascades: readonly RuntimePlanRecord[]; extended: boolean
}>) {
  const {scenarioId, tableName, viewId, rawView, configTables, cascades, extended} = input
  const cascadeDependencies: RuntimeDataSetPlanDependency[] = []
  const dependentFilters: RuntimePlanFilter[] = []
  for (const [cascadeIndex, rawCascade] of cascades.entries()) {
    if (!isPlanQueryCascadeForView(rawCascade, tableName, viewId)) continue
    const bindings = requirePlanQueryCascadeBindings(rawCascade, cascadeIndex, scenarioId)
    const parentViewRecordId = stableViewRecordId(text(rawCascade['parentTable']), text(rawCascade['parentViewId']))
    const parentTable = text(rawCascade['parentTable']), parentView = tableViewsByName(configTables, parentTable)
    const parentBinding = parentView?.['modelBinding']
    if (!isRecord(parentBinding)) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.viewCascades[${cascadeIndex}]: 源模型无效`)
    for (const [bindingIndex, dependencyBinding] of bindings.entries()) {
      const dependKey = `${text(rawCascade['cascadeId']) || `cascade-${cascadeIndex}`}-${bindingIndex}`
      if (cascadeDependencies.some(item => item.dependKey === dependKey)) {
        throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.viewCascades[${cascadeIndex}]: 依赖键重复 ${dependKey}`)
      }
      const sourceField = text(dependencyBinding['sourceField'])
      const targetField = text(dependencyBinding['targetField'])
      const configuredOperator = dependencyBinding['operator']
      const source = configuredOperator === 'in' || (configuredOperator === undefined && sourceField === '') ? 'In' : 'Equal'
      cascadeDependencies.push({
        dependKey, sourceDataViewId: parentViewRecordId,
        sourceModelId: identity(parentBinding['modelId'], `viewCascades[${cascadeIndex}].sourceModelId`),
        sourceField, label: sourceField || dependKey,
        emptyValueMode: dependencyBinding['emptyValueMode'] === 'omit' || dependencyBinding['emptyValueMode'] === 'asNull'
          ? dependencyBinding['emptyValueMode'] : 'emptyResult',
      })
      dependentFilters.push({Field: targetField, Operator: source, ValueFun: {Type: 'GetDependValue', DependKey: dependKey}})
    }
  }
  const scopeFilter = extended ? undefined : wireFilter(rawView['scopeFilter'], `${tableName}.${viewId}.scopeFilter`)
  const allFilters = [...scopeFilter ? [scopeFilter] : [], ...dependentFilters]
  const filter = allFilters.length === 0 ? '' : JSON.stringify(allFilters.length === 1 ? allFilters[0] : {Type: 'And', Filters: allFilters})
  return {cascadeDependencies, filter}
}

function planViewsAndFields(input: BuildRuntimeDataSetPlanInput, modelsById: ReadonlyMap<string, RuntimeDataSetPlanModel>,
  modelFields: readonly RuntimeDataSetPlanModelField[]): Readonly<{
    views: RuntimeDataSetPlanView[]
    viewFields: RuntimeDataSetPlanViewField[]
  }> {
  const configTables = input.scenarioConfig['tables']
  if (!isRecord(configTables)) throw new Error('RUNTIME_DATA_SET_PLAN_BUILD.tables: 必须是对象')
  const cascades = checkedCascades(configTables, input.scenarioConfig['viewCascades'])
  const views: RuntimeDataSetPlanView[] = [], viewFields: RuntimeDataSetPlanViewField[] = []
  for (const [tableName, rawTable] of Object.entries(configTables)) {
    if (!isRecord(rawTable)) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${tableName}: 表配置无效`)
    const binding = rawTable['modelBinding']
    const tableViews = rawTable['views']
    if (binding === undefined) continue
    if (!isRecord(binding) || !isRecord(tableViews)) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${tableName}: 模型绑定或视图无效`)
    const modelId = identity(binding['modelId'], `${tableName}.modelBinding.modelId`)
    if (!modelsById.has(modelId)) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${tableName}: 正式模型不存在`)
  }
  for (const [tableName, rawTable] of Object.entries(configTables)) {
    if (!isRecord(rawTable) || rawTable['resourceType'] === 'file' || rawTable['resourceType'] === 'command') continue
    const binding = rawTable['modelBinding'], tableViews = rawTable['views']
    if (!isRecord(binding) || !isRecord(tableViews)) continue
    const modelId = identity(binding['modelId'], `${tableName}.modelBinding.modelId`)
    const fields = modelFields.filter(field => field.dataModelId === modelId)
    for (const [viewId, rawView] of Object.entries(tableViews)) {
      if (!isRecord(rawView)) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${tableName}.${viewId}: 视图配置无效`)
      const viewPath = `${input.scenarioId} ${tableName}@${viewId}`
      const options = readPlanViewOptions(rawView, viewPath, Boolean(input.resourceTableNames?.length))
      const recordId = stableViewRecordId(tableName, viewId)
      const {cascadeDependencies, filter} = planQuery({
        scenarioId: input.scenarioId, tableName, viewId, rawView, configTables, cascades, extended: Boolean(options),
      })
      const queryConfig = isRecord(rawView['queryConfig']) ? rawView['queryConfig'] : {}
      views.push({
        ...(options ? {options} : {}),
        id: recordId, code: viewId, name: viewId, description: '',
        dataModelId: modelId, isDefault: viewId === 'default', outputType: text(queryConfig['outputType']) || 'Table',
        filter, dependencies: cascadeDependencies,
        parentField: text(isRecord(rawView['treeConfig']) ? rawView['treeConfig']['parentIdField'] : ''),
        hasChildField: text(isRecord(rawView['treeConfig']) ? rawView['treeConfig']['hasChildrenField'] : ''),
        selfType: '', topValue: '', cacheType: '',
        pagination: queryConfig['pagination'] === 'none' ? 'none' : 'paged',
        allPages: queryConfig['allPages'] === true,
        page: typeof rawView['page'] === 'number' ? rawView['page'] : 1,
        pageSize: typeof rawView['pageSize'] === 'number' ? rawView['pageSize'] : 20,
      })
      viewFields.push(...projectedViewFields({tableName, viewId, recordId, modelId, rawView, fields}))
    }
  }
  return {views, viewFields}
}

function tableViewsByName(tables: RuntimePlanRecord, tableName: string): RuntimePlanRecord | undefined {
  const table = tables[tableName]
  return isRecord(table) ? table : undefined
}

function assertPlanViewDefaults(view: RuntimePlanRecord, viewIdentity: string): void {
  const queryContext = view['queryContext']
  if (isRecord(queryContext) && Object.keys(queryContext).length > 0) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.queryContext: ${viewIdentity} 不支持保存非空 queryContext`)
  }
  const sort = view['sortExpression']
  if (Array.isArray(sort) && sort.length > 0) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.sortExpression: ${viewIdentity} 不支持保存独立 sortExpression`)
  }
  if (wireFilter(view['filterExpression'], `${viewIdentity}.filterExpression`)) {
    const scope = wireFilter(view['scopeFilter'], `${viewIdentity}.scopeFilter`)
    const detail = scope ? '不支持同时保存常驻范围和初始过滤' : '不支持保存可替换的初始过滤'
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.filterExpression: ${viewIdentity} ${detail}`)
  }
  const rawQueryConfig = view['queryConfig']
  const queryConfig = isRecord(rawQueryConfig) ? rawQueryConfig : {}
  if (queryConfig['tree'] !== undefined) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.queryConfig.tree: ${viewIdentity} 不支持保存 queryConfig.tree`)
  }
  const fields = queryConfig['fields']
  if (Array.isArray(fields) && fields.length > 0) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.queryConfig.fields: ${viewIdentity} 不支持保存显式 queryConfig.fields`)
  }
  const maxRows = queryConfig['maxRows']
  if (maxRows !== undefined && maxRows !== DEFAULT_DATA_VIEW_MAX_ROWS) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.queryConfig.maxRows: ${viewIdentity} 不支持保存非默认 queryConfig.maxRows`)
  }
  const completion = view['onRequestComplete']
  if (completion !== undefined && completion !== '') {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.onRequestComplete: ${viewIdentity} 不支持保存 onRequestComplete`)
  }
  if (view['newRowFields'] !== undefined) {
    // An empty list restricts ordinary create inputs. Omission leaves field selection to the owner.
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.newRowFields: ${viewIdentity} 不支持保存 newRowFields`)
  }
  const lookups = queryConfig['filterLookups']
  if (lookups !== undefined && (!Array.isArray(lookups) || lookups.length > 0)) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.queryConfig.filterLookups: ${viewIdentity} 不支持保存 queryConfig.filterLookups`)
  }
  // These members are not stored by Plan v1. Explicit values must match a reopened view.
  const runtimeDefaults = {
    allowDelete: true,
    lockCurrentWhilePending: false,
    autoLoad: false,
    autoCurrentFirst: true,
    autoSelectFirst: true,
    selectionDelimiter: ',',
    valueField: undefined,
    labelField: '',
  }
  for (const [member, defaultValue] of Object.entries(runtimeDefaults)) {
    const configured = view[member]
    if (configured !== undefined && configured !== defaultValue) {
      throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${member}: ${viewIdentity} 不支持保存 ${member}`)
    }
  }
  const fieldOptions = view['fieldOptions']
  if (fieldOptions !== undefined && (!isRecord(fieldOptions) || Object.keys(fieldOptions).length > 0)) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.fieldOptions: ${viewIdentity} 不支持保存 fieldOptions`)
  }

  const tree = view['treeConfig']
  if (!isRecord(tree)) return
  const parent = tree['parentIdField']
  if (parent !== undefined && !text(parent)) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.treeConfig.parentIdField: ${viewIdentity} 不支持保存 treeConfig.parentIdField`)
  }
  for (const member of ['idField', 'hasChildrenField']) {
    if (tree[member] !== undefined && (!text(parent) || !text(tree[member]))) {
      throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.treeConfig.${member}: ${viewIdentity} 不支持保存 treeConfig.${member}`)
    }
  }
  // Plan v1 has no equivalents for these settings; reopening uses the ordinary tree defaults.
  const treeDefaults = {
    rootParentValue: undefined,
    rootParentValues: undefined,
    orderField: undefined,
    depthLimit: undefined,
    // DataView's tree manager defaults to name, but the standard tree prefers label when the field is omitted.
    textField: undefined,
    lazy: true,
    treeMode: 'flat',
  }
  for (const [member, defaultValue] of Object.entries(treeDefaults)) {
    const configured = tree[member]
    if (configured !== undefined && configured !== defaultValue) {
      throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.treeConfig.${member}: ${viewIdentity} 不支持保存 treeConfig.${member}`)
    }
  }
}

function readPlanViewOptions(view: RuntimePlanRecord, viewIdentity: string, extended: boolean) {
  if (!extended) {
    assertPlanViewDefaults(view, viewIdentity)
    return undefined
  }
  const {queryContext, scopeFilter, filterExpression, sortExpression, autoLoad, autoCurrentFirst, autoSelectFirst,
    selectionDelimiter, valueField, labelField, commitMode, queryConfig, ...legacy} = view
  const {fields, maxRows, ...legacyQuery} = isRecord(queryConfig) ? queryConfig : {}
  assertPlanViewDefaults({...legacy, queryConfig: legacyQuery}, viewIdentity)
  return parsePlanModelViewOptions({queryContext, scopeFilter, filterExpression, sortExpression, autoLoad, autoCurrentFirst,
    autoSelectFirst, selectionDelimiter, valueField, labelField, commitMode, queryConfig: {fields, maxRows}}, viewIdentity)
}

function isPlanQueryCascadeForView(cascade: unknown, tableName: string, viewId: string): cascade is RuntimePlanRecord {
  return isRecord(cascade) && cascade['kind'] !== 'field'
    && cascade['childTable'] === tableName && cascade['childViewId'] === viewId
}

/** 生成与发布共用同一套 Plan v1 查询级联表达检查。 */
function requirePlanQueryCascadeBindings(cascade: RuntimePlanRecord, index: number, scenarioId: string): RuntimePlanRecord[] {
  const path = `viewCascades[${index}]`
  const view = `${text(cascade['childTable'])}@${text(cascade['childViewId'])}`
  const inputs = cascade['inputBindings']
  if (inputs !== undefined && (!Array.isArray(inputs) || inputs.length > 0)) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}.inputBindings: ${view} 不支持查询输入级联（场景 ${scenarioId}）`)
  }
  if (cascade['autoLoad'] === false) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}.autoLoad: ${view} 不支持手动查询级联（场景 ${scenarioId}）`)
  }
  const when = cascade['when']
  if (when !== undefined && (!Array.isArray(when) || when.length > 0)) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}.when: ${view} 不支持条件查询级联（场景 ${scenarioId}）`)
  }
  const bindings = cascade['filterBindings']
  if (!Array.isArray(bindings) || !bindings.length) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}: filterBindings 无效`)
  return bindings.map((binding: unknown, bindingIndex) => {
    if (!isRecord(binding)) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}: 绑定无效`)
    const bindingPath = `${path}.filterBindings[${bindingIndex}]`
    const targetField = identity(binding['targetField'], `${bindingPath}.targetField`)
    const operator = binding['operator']
    if (operator !== undefined && operator !== 'eq' && operator !== 'in') {
      throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${bindingPath}.operator: ${view}.${targetField} 不支持 ${String(operator)}（场景 ${scenarioId}）`)
    }
    return binding
  })
}

/** 发布前核对资源、既有计划和可选运行实例的输入。 */
type RuntimePlanPreflightInput = RuntimePlanResourceInput & Readonly<{
  /** 待检查并装配的运行时数据空间定义。 */
  plan?: RuntimeDataSetPlanFile
  /** 发布预检可传入按正式服务模型装配的实例，复核节点字段的实际解析结果。 */
  runtimeDataSet?: Pick<DataSet, 'getView'>
}>

function isPlanTreeView(view: RuntimeDataSetPlanView): boolean {
  return view.parentField !== '' || view.hasChildField !== '' || view.outputType === 'SelfRefData'
}

function assertPlanTreeView(input: Readonly<{
  view: RuntimePlanRecord
  viewIdentity: string
  modelId: unknown
  viewId: string
  plan: RuntimeDataSetPlanFile
  runtimeDataSet?: Pick<DataSet, 'getView'>
}>): RuntimeDataSetPlanView | undefined {
  const {view, viewIdentity, modelId, viewId, plan, runtimeDataSet} = input
  const tree = isRecord(view['treeConfig']) ? view['treeConfig'] : {}
  const query = isRecord(view['queryConfig']) ? view['queryConfig'] : {}
  const parent = text(tree['parentIdField'])
  const child = text(tree['hasChildrenField'])
  const views = plan.views.filter(candidate => candidate.dataModelId === modelId
    && (planViewId(candidate) === viewId || (viewId === 'default' && candidate.isDefault)))
  if (!parent && query['outputType'] !== 'SelfRefData' && !views.some(isPlanTreeView)) return undefined
  const [published] = views
  const fail = (member: string): never => {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${member}: ${viewIdentity} 发布树视图与工作场景不一致`)
  }
  if (views.length > 1) fail('treeConfig')
  if (parent !== (published?.parentField ?? '')) fail('treeConfig.parentIdField')
  if (child !== (published?.hasChildField ?? '')) fail('treeConfig.hasChildrenField')
  if ((text(query['outputType']) || 'Table') !== published?.outputType) fail('queryConfig.outputType')
  if (!parent || !published) return published
  const treeConfig = planViewTree(plan, published)
  if (!treeConfig?.idField || (tree['idField'] !== undefined && tree['idField'] !== treeConfig.idField)) {
    fail('treeConfig.idField')
  }
  if (runtimeDataSet) {
    const model = plan.models.find(candidate => candidate.id === modelId)
    const assembled = model && runtimeDataSet.getView(model.metaName, viewId)?.treeConfig
    if (assembled?.parentIdField !== parent) fail('treeConfig.parentIdField')
    if (assembled?.idField !== treeConfig?.idField) fail('treeConfig.idField')
  }
  return published
}

/** 原生工作定义以已保存的正式模型绑定限定新发布范围。兼容定义仍使用原目录范围。 */
function nativePlanBindings(config: RuntimePlanRecord): ReadonlyMap<string, string> | undefined {
  const version = config['schemaVersion']
  if (typeof version !== 'number' || version < 2 || !Object.hasOwn(config, 'resourceRelations')) return undefined
  const tables = config['tables']
  if (!isRecord(tables)) throw new Error('RUNTIME_DATA_SET_PLAN_BUILD.tables: 必须是对象')
  const bindings = new Map<string, string>()
  for (const [tableName, table] of Object.entries(tables)) {
    if (!isRecord(table) || table['resourceType'] === 'file' || table['resourceType'] === 'command') continue
    const binding = table['modelBinding']
    if (binding === undefined) continue
    const path = `${tableName}.modelBinding`
    if (!isRecord(binding)) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}: 模型绑定无效`)
    const id = identity(binding['modelId'], `${path}.modelId`)
    const name = identity(binding['modelName'], `${path}.modelName`)
    if (bindings.has(id) && bindings.get(id) !== name) {
      throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.${path}: 正式模型注册名冲突 ${id}`)
    }
    bindings.set(id, name)
  }
  return bindings
}

/** 未声明关系时保留正式关系行来源，显式空数组则表示移除全部关系。 */
function configuredRelations(config: RuntimePlanRecord, modelsById: ReadonlyMap<string, RuntimeDataSetPlanModel>) {
  const raw = config['resourceRelations']
  if (raw === undefined) return undefined
  if (!Array.isArray(raw)) throw new Error('RUNTIME_DATA_SET_PLAN_BUILD.resourceRelations: 必须是数组')
  const modelsByTable = new Map<string, RuntimeDataSetPlanModel>()
  const configTables = config['tables']
  if (isRecord(configTables)) {
    for (const [tableName, table] of Object.entries(configTables)) {
      if (!isRecord(table) || !isRecord(table['modelBinding'])) continue
      const model = modelsById.get(text(table['modelBinding']['modelId']))
      if (model) modelsByTable.set(tableName, model)
    }
  }
  return raw.map((item, index) => {
    if (!isRecord(item)) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.resourceRelations[${index}]: 无效`)
    return relationFromConfig(item, index, modelsByTable)
  })
}

/** 字段级联按场景声明独立装配，不能由模型关系推导。 */
function configuredFields(config: RuntimePlanRecord) {
  const fieldCascades: DataViewFieldCascade[] = []
  const rawCascades = config['viewCascades']
  if (rawCascades !== undefined) {
    if (!Array.isArray(rawCascades)) throw new Error('RUNTIME_DATA_SET_PLAN_BUILD.viewCascades: 必须是数组')
    for (const cascade of rawCascades) {
      if (isRecord(cascade) && cascade['kind'] === 'field') fieldCascades.push(DataViewFieldCascadeDefinition.parse(cascade))
    }
  }
  return fieldCascades
}

type BoundExecution = Readonly<{name:string; execution:ReturnType<typeof planExecutionConfig>}>

/** 同一正式模型只生成一张运行表，别名不能静默覆盖彼此的请求合同。 */
function modelExecutionConfigs(config: RuntimePlanRecord): Map<string, BoundExecution> {
  const policies = new Map<string, BoundExecution>()
  const tables = config['tables']
  if (!isRecord(tables)) return policies
  for (const [name, table] of Object.entries(tables)) {
    if (!isRecord(table)) continue
    const binding = table['modelBinding']
    if (!isRecord(binding)) {
      if ('api' in table || 'crudConfig' in table) throw Error(`RUNTIME_DATA_SET_PLAN_BUILD.${name}: 请求配置缺少正式模型绑定`)
      continue
    }
    const id = identity(binding['modelId'], `${name}.modelBinding.modelId`)
    const execution = planExecutionConfig(table, name)
    const entry = {name: identity(binding['modelName'], `${name}.modelBinding.modelName`), execution}
    if (policies.has(id) && !sameQueryReplacementValue(policies.get(id), entry)) {
      throw Error(`RUNTIME_DATA_SET_PLAN_BUILD: ${id} 正式模型请求配置冲突`)
    }
    policies.set(id, entry)
  }
  for (const [id, entry] of policies) if (!Object.keys(entry.execution).length) policies.delete(id)
  return policies
}

/** 新发布前核对工作场景的模型范围、视图、资源、树字段及可表达的查询级联。 */
export function assertRuntimeDataSetPlanViewDefaults(input: RuntimePlanPreflightInput): void {
  const plan = input.plan
  const bindings = nativePlanBindings(input.scenarioConfig)
  if (plan && bindings) {
    const modelsById = new Map(plan.models.map(model => [model.id, model.metaName]))
    for (const [id, name] of bindings) {
      if (modelsById.get(id) !== name) {
        throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.models: ${input.scenarioId} 发布模型缺失或注册名不一致 ${id} (${name})`)
      }
    }
    for (const model of plan.models) {
      if (!bindings.has(model.id)) {
        throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.models: ${input.scenarioId} 发布 Plan 含未绑定模型 ${model.id} (${model.metaName})`)
      }
    }
  }
  if (plan) {
    const policies = modelExecutionConfigs(input.scenarioConfig)
    for (const model of plan.models) {
      const entry = policies.get(model.id)
      if ((entry && entry.name !== model.metaName)
        || !sameQueryReplacementValue(entry?.execution ?? {}, planExecutionConfig(model, model.id))) {
        throw Error(`RUNTIME_DATA_SET_PLAN_BUILD: ${model.id} 请求配置或原回执策略不一致`)
      }
      policies.delete(model.id)
    }
    if (policies.size) throw Error('RUNTIME_DATA_SET_PLAN_BUILD: 请求配置模型缺失')
    const relations = configuredRelations(input.scenarioConfig, new Map(plan.models.map(model => [model.id, model])))
    if (relations && JSON.stringify(relations) !== JSON.stringify(plan.relations)) {
      throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.resourceRelations: ${input.scenarioId} 发布模型关系与工作场景不一致`)
    }
    if (JSON.stringify(configuredFields(input.scenarioConfig)) !== JSON.stringify(plan.fieldCascades)) {
      throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.fieldCascades: ${input.scenarioId} 发布字段级联与工作场景不一致`)
    }
  }
  const resources = collectPlanResources(input)
  if (resources && JSON.stringify(resources) !== JSON.stringify(input.plan?.resources)) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.resources: ${input.scenarioId} 发布 Plan 资源与工作场景不一致`)
  }
  const tables = input.scenarioConfig['tables']
  if (!isRecord(tables)) return
  const cascades = checkedCascades(tables, input.scenarioConfig['viewCascades'])
  const workingModels = new Map<string, string>()
  const matchedTreeViewIds = new Set<string>()
  const expectedViewIds = new Set<string>()
  for (const [tableName, table] of Object.entries(tables)) {
    if (!isRecord(table) || table['resourceType'] === 'file' || table['resourceType'] === 'command'
      || !isRecord(table['modelBinding']) || !isRecord(table['views'])) continue
    const modelId = table['modelBinding']['modelId']
    if (typeof modelId === 'string') workingModels.set(modelId, tableName)
    for (const [viewId, view] of Object.entries(table['views'])) {
      if (!isRecord(view)) continue
      const viewIdentity = `${input.scenarioId} ${tableName}@${viewId}`
      const options = readPlanViewOptions(view, viewIdentity, Boolean(resources))
      const recordId = stableViewRecordId(tableName, viewId)
      const published = plan?.views.find(item => item.id === recordId && item.dataModelId === modelId)
      if (plan) {
        const matchedTree = assertPlanTreeView({view, viewIdentity, modelId, viewId, plan,
          ...(input.runtimeDataSet ? {runtimeDataSet: input.runtimeDataSet} : {})})
        if (matchedTree) matchedTreeViewIds.add(matchedTree.id)
        if (bindings) {
          if (!published || planViewId(published) !== viewId) {
            throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.views: ${viewIdentity} 发布视图缺失或名称不一致`)
          }
          expectedViewIds.add(recordId)
        }
        if (published || view['fieldProjection'] !== undefined) {
          const target = published ?? matchedTree
          const expected = target && projectedViewFields({
            tableName, viewId, recordId: target.id, modelId: target.dataModelId, rawView: view,
            fields: plan.modelFields.filter(field => field.dataModelId === target.dataModelId),
          })
          const actual = plan.viewFields.filter(field => field.dataViewId === target?.id)
          if (!expected || JSON.stringify(expected) !== JSON.stringify(actual)) {
            throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.fieldProjection: ${viewIdentity} 发布字段与工作视图不一致`)
          }
        }
      }
      if (options) {
        expectedViewIds.add(recordId)
        const query = isRecord(view['queryConfig']) ? view['queryConfig'] : {}
        if (!published || JSON.stringify(options) !== JSON.stringify(published.options)
          || published.outputType !== (text(query['outputType']) || 'Table')
          || published.pagination !== (query['pagination'] === 'none' ? 'none' : 'paged')
          || published.allPages !== (query['allPages'] === true)
          || published.page !== (typeof view['page'] === 'number' ? view['page'] : 1)
          || published.pageSize !== (typeof view['pageSize'] === 'number' ? view['pageSize'] : 20)) {
          throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.options: ${viewIdentity} 发布视图与工作场景不一致`)
        }
      }
      if (published?.dependencies.length || cascades.some(item => isPlanQueryCascadeForView(item, tableName, viewId))) {
        const expected = planQuery({scenarioId: input.scenarioId, tableName, viewId, rawView: view,
          configTables: tables, cascades, extended: Boolean(options)})
        if (plan && (expected.filter !== published?.filter
          || JSON.stringify(expected.cascadeDependencies) !== JSON.stringify(published.dependencies))) {
          throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.viewCascades: ${viewIdentity} 发布查询条件与工作视图不一致`)
        }
      }
    }
  }
  if ((resources || bindings) && plan) {
    const extraView = plan.views.find(view => !expectedViewIds.has(view.id))
    if (extraView) {
      throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.options: ${input.scenarioId} 发布视图集合与工作场景不一致，含多余视图 ${extraView.id}`)
    }
  }
  if (plan?.schemaVersion === RUNTIME_DATA_SET_PLAN_SCHEMA_VERSION) {
    // 旧场景允许保留历史普通视图，原生绑定已在上方核对完整集合。
    const removed = plan.views.find(view => workingModels.has(view.dataModelId)
      && isPlanTreeView(view) && !matchedTreeViewIds.has(view.id))
    if (removed) {
      const tableName = workingModels.get(removed.dataModelId) ?? removed.dataModelId
      throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.treeConfig: ${input.scenarioId} ${tableName}@${planViewId(removed)} 已从工作场景删除`)
    }
  }
}

/** 从场景元数据与正式资源定义构建运行计划所需的输入子集。 */
type RuntimePlanResourceInput = Pick<BuildRuntimeDataSetPlanInput, 'scenarioId' | 'scenarioConfig' | 'resourceTableNames'>

function collectPlanResources(input: RuntimePlanResourceInput) {
  if (!input.resourceTableNames?.length) return undefined
  const tables = input.scenarioConfig['tables']
  return input.resourceTableNames.map(tableName => {
    const table = isRecord(tables) && Object.hasOwn(tables, tableName) ? tables[tableName] : undefined
    if (!isRecord(table)) throw new Error(`RUNTIME_DATA_SET_PLAN_BUILD.resources: ${input.scenarioId} 缺少 ${tableName}`)
    return parseRuntimeDataSetPlanResource({...table, tableName}, `${input.scenarioId}.resources.${tableName}`)
  })
}

/** 正式行与文件配置都已校验时，生成稳定结构哈希并返回冻结 Plan。 */
export function buildRuntimeDataSetPlan(input: BuildRuntimeDataSetPlanInput): RuntimeDataSetPlanFile {
  const scenarioId = identity(input.scenarioId, 'scenarioId')
  if (input.space['rowid'] !== scenarioId) throw new Error('RUNTIME_DATA_SET_PLAN_BUILD.space: 目标空间身份不匹配')
  const bindings = nativePlanBindings(input.scenarioConfig)
  const policies = modelExecutionConfigs(input.scenarioConfig)
  const models = input.models.filter(row => !bindings || bindings.has(text(row['rowid']))).map(planModel)
    .map(model => ({...model, ...policies.get(model.id)?.execution}))
  const modelsById = new Map(models.map(model => [model.id, model]))
  const modelFields = input.fields.filter(row => !bindings || bindings.has(text(row['dataModelId'])))
    .map(planModelField).filter((item): item is RuntimeDataSetPlanModelField => item !== null)
  const relations = configuredRelations(input.scenarioConfig, modelsById)
    ?? input.relations.map((item, index) => formalRelation(item, index, modelsById))
  const {views, viewFields} = planViewsAndFields(input, modelsById, modelFields)
  const resources = collectPlanResources(input)
  if (resources && (new Set(resources.map(resource => resource.tableName)).size !== resources.length
    || resources.some(resource => models.some(model => model.metaName === resource.tableName)))) {
    throw new Error('RUNTIME_DATA_SET_PLAN_BUILD.resources: 资源表名冲突')
  }
  const fieldCascades = configuredFields(input.scenarioConfig)
  const body = {
    schemaVersion: resources ? RUNTIME_DATA_SET_PLAN_RESOURCE_VERSION : RUNTIME_DATA_SET_PLAN_SCHEMA_VERSION,
    kind: RUNTIME_DATA_SET_PLAN_KIND, scenarioId,
    ...(resources ? {resources} : {}),
    name: text(input.space['Name']), description: text(input.space['description']), type: text(input.space['Type']),
    source: {dataSetId: scenarioId, exportedFrom: 'data-space-design' as const, graphFile: `${scenarioId}.json`},
    inputParams: inputParams(input.space['inputParams']),
    models, modelFields, views, viewFields, fieldCascades, relations,
    linkage: {edges: relations.map(relation => ({
      parentModelId: relation.parentModelId, childModelId: relation.childModelId,
      depType: relation.depType, filter: relation.filter, trigger: 'current' as const,
    }))},
  }
  const contentHash = hashRuntimeDataSetPlanContent(JSON.stringify(body))
  const plan = Object.freeze({...body, savedAt: input.savedAt ?? new Date().toISOString(), contentHash})
  assertRuntimeDataSetPlanViewDefaults({...input, plan})
  return plan
}

/** Plan 结构稳定哈希；保存时间不参与。 */
export function hashRuntimeDataSetPlanContent(canonicalJson: string): string {
  let hash = 2166136261
  for (let index = 0; index < canonicalJson.length; index += 1) {
    hash ^= canonicalJson.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `fnv1a:${(hash >>> 0).toString(16).padStart(8, '0')}`
}

/** 构建并序列化供独立文件 owner 保存的 Plan 文本。 */
export function buildRuntimeDataSetPlanText(input: BuildRuntimeDataSetPlanInput): string {
  return JSON.stringify(buildRuntimeDataSetPlan(input))
}

/** 摘要和解析后的结构均一致时保留原字节，避免仅因保存时间变化改变发布 SHA。 */
export function stableRuntimeDataSetPlanText(existing: string, generated: string, scenarioId: string): string {
  const previous = parseRuntimeDataSetPlanFile(existing, scenarioId)
  const next = parseRuntimeDataSetPlanFile(generated, scenarioId)
  if (previous.contentHash !== next.contentHash) return generated
  return JSON.stringify({...previous, savedAt: next.savedAt}) === JSON.stringify(next) ? existing : generated
}
