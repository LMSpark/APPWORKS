/**
 * @module @spark-appworks/spark-data:runtime-data-set-plan/parser
 * 职责：严格解析后端独立 `spark.runtimeDataSetPlan` 文件并冻结跨层结构。
 * 边界：只校验 Plan JSON、身份与引用完整性，不读取模型 rows、权限或文件。
 * AI用途：装配独立 Dataset 前，先用同一解析器确认 schemaVersion、scenarioId、views 与 dependencies。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import { FormalTableRequestConfig } from '../core/formal-table-request-config'
import { DataViewFieldCascadeDefinition } from '../strategies/cascade/field-cascade-definition'
import { DataViewFilter } from '../query/filter/data-view-filter'
import type { SortField } from '../types'
import {
  RUNTIME_DATA_SET_PLAN_KIND,
  RUNTIME_DATA_SET_PLAN_RESOURCE_VERSION,
  RUNTIME_DATA_SET_PLAN_SCHEMA_VERSION,
  type RuntimeDataSetPlanDependency,
  type RuntimeDataSetPlanFile,
  type RuntimeDataSetPlanModelViewOptions,
  type RuntimeDataSetPlanResource,
} from './types'
import { object } from './plan-wire-shared'

function exactKeys(value: Record<string, unknown>, allowed: readonly string[], path: string): void {
  const unknown = Object.keys(value).find(key => !allowed.includes(key))
  if (unknown) throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 未知字段 ${unknown}`)
}

function text(value: unknown, path: string): string {
  if (typeof value !== 'string') throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 必须是字符串`)
  return value
}

function identity(value: unknown, path: string): string {
  const result = text(value, path)
  if (!result.trim() || result !== result.trim()) throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 必须是非空且无首尾空白字符串`)
  return result
}

function boolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 必须是布尔值`)
  return value
}

function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 必须是数组`)
  return value
}

function number(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 必须是有限数值`)
  return value
}

function dependency(input: unknown, path: string): RuntimeDataSetPlanDependency {
  const value = object(input, path)
  exactKeys(value, ['dependKey', 'sourceDataViewId', 'sourceModelId', 'sourceField', 'label', 'emptyValueMode'], path)
  const emptyValueMode = text(value['emptyValueMode'], `${path}.emptyValueMode`)
  if (emptyValueMode !== 'emptyResult' && emptyValueMode !== 'omit' && emptyValueMode !== 'asNull') {
    throw new Error(`RUNTIME_DATA_SET_PLAN.${path}.emptyValueMode: 不支持的空值策略`)
  }
  return Object.freeze({
    dependKey: identity(value['dependKey'], `${path}.dependKey`),
    sourceDataViewId: identity(value['sourceDataViewId'], `${path}.sourceDataViewId`),
    sourceModelId: identity(value['sourceModelId'], `${path}.sourceModelId`),
    sourceField: text(value['sourceField'], `${path}.sourceField`),
    label: text(value['label'], `${path}.label`),
    emptyValueMode,
  })
}

/** 计划模型的可选表级接口和 CRUD 策略。工作定义与独立计划共用正式表校验，未配置项保持缺省。 */
type PlanExecution = Pick<RuntimeDataSetPlanFile['models'][number], 'api' | 'crudConfig'>

/** 端点由正式表合同校验并复制。嵌套固定参数不能与运行实例共享可变引用。 */
function freezeOptions(value: unknown): void {
  if (value === null || typeof value !== 'object') return
  for (const item of Object.values(value)) freezeOptions(item)
  Object.freeze(value)
}

/** 工作定义和独立计划使用相同的正式表校验及规范化规则。 */
export function planExecutionConfig(value: Readonly<Record<string, unknown>>, path: string): PlanExecution {
  const {endpoints, timeout} = FormalTableRequestConfig.parse({api:value['api'], crudConfig:value['crudConfig']},path)
  const policy = value['crudConfig'] === undefined ? {} : object(value['crudConfig'], `${path}.crudConfig`)
  const crudConfig = Object.freeze({
    ...(timeout === undefined ? {} : {timeout}),
    ...(policy['retryCount'] === 0 ? {retryCount: 0 as const} : {}),
    ...(policy['validateData'] === true ? {validateData: true as const} : {}),
    ...(policy['requireOriginalReceipt'] === true ? {requireOriginalReceipt: true as const} : {}),
  })
  freezeOptions(endpoints)
  return {
    ...(Object.keys(endpoints).length ? {api: endpoints} : {}),
    ...(Object.keys(crudConfig).length ? {crudConfig} : {}),
  }
}

function parsePlanModel(input: unknown, path: string): RuntimeDataSetPlanFile['models'][number] {
  const value = object(input, path)
  exactKeys(value, ['id', 'metaName', 'name', 'description', 'sourceType', 'isBusinessMain', 'isBusiness',
    'outputType', 'filter', 'parentField', 'hasChildField', 'selfType', 'topValue', 'cacheType', 'join', 'crud', 'api', 'crudConfig'], path)
  const join = object(value['join'], `${path}.join`)
  exactKeys(join, ['joinType', 'foreignKeyFields', 'joinFilter', 'pId'], `${path}.join`)
  const crud = object(value['crud'], `${path}.crud`)
  exactKeys(crud, ['addApi', 'updateApi', 'deleteApi'], `${path}.crud`)
  return Object.freeze({
    id: identity(value['id'], `${path}.id`), metaName: identity(value['metaName'], `${path}.metaName`),
    name: text(value['name'], `${path}.name`), description: text(value['description'], `${path}.description`),
    sourceType: text(value['sourceType'], `${path}.sourceType`),
    isBusinessMain: boolean(value['isBusinessMain'], `${path}.isBusinessMain`),
    isBusiness: boolean(value['isBusiness'], `${path}.isBusiness`),
    outputType: text(value['outputType'], `${path}.outputType`), filter: text(value['filter'], `${path}.filter`),
    parentField: text(value['parentField'], `${path}.parentField`),
    hasChildField: text(value['hasChildField'], `${path}.hasChildField`), selfType: text(value['selfType'], `${path}.selfType`),
    topValue: text(value['topValue'], `${path}.topValue`), cacheType: text(value['cacheType'], `${path}.cacheType`),
    join: Object.freeze({
      joinType: text(join['joinType'], `${path}.join.joinType`),
      foreignKeyFields: text(join['foreignKeyFields'], `${path}.join.foreignKeyFields`),
      joinFilter: text(join['joinFilter'], `${path}.join.joinFilter`), pId: text(join['pId'], `${path}.join.pId`),
    }),
    ...planExecutionConfig(value, path),
    crud: Object.freeze({
      addApi: text(crud['addApi'], `${path}.crud.addApi`), updateApi: text(crud['updateApi'], `${path}.crud.updateApi`),
      deleteApi: text(crud['deleteApi'], `${path}.crud.deleteApi`),
    }),
  })
}

function parsePlanModelField(input: unknown, path: string): RuntimeDataSetPlanFile['modelFields'][number] {
  const value = object(input, path)
  exactKeys(value, ['id', 'dataModelId', 'type', 'name', 'description', 'fieldType', 'isOutput', 'asName',
    'orderType', 'order', 'group', 'isPKey'], path)
  if (value['type'] !== 'dataModel') throw new Error(`RUNTIME_DATA_SET_PLAN.${path}.type: 仅支持 dataModel`)
  return Object.freeze({
    id: identity(value['id'], `${path}.id`), dataModelId: identity(value['dataModelId'], `${path}.dataModelId`),
    type: 'dataModel' as const, name: identity(value['name'], `${path}.name`),
    description: text(value['description'], `${path}.description`), fieldType: text(value['fieldType'], `${path}.fieldType`),
    isOutput: boolean(value['isOutput'], `${path}.isOutput`), asName: text(value['asName'], `${path}.asName`),
    orderType: text(value['orderType'], `${path}.orderType`), order: number(value['order'], `${path}.order`),
    group: number(value['group'], `${path}.group`), isPKey: boolean(value['isPKey'], `${path}.isPKey`),
  })
}

function viewText(value: unknown, path: string) {
  return value === undefined ? undefined : text(value, path)
}

function viewBoolean(value: unknown, path: string) {
  return value === undefined ? undefined : boolean(value, path)
}

function viewInput(value: unknown, path: string): string | number | boolean | null {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  return number(value, path)
}

function viewFilter(value: unknown, path: string) {
  if (value === undefined) return undefined
  const parsed = DataViewFilter.parse(value)
  if (!parsed.ok) throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 过滤表达式无效`)
  return parsed.value.toJSON()
}

/** 只解析可持久化的模型配置；保留空输入声明和独立的两层过滤。 */
export function parsePlanModelViewOptions(input: unknown, path: string): RuntimeDataSetPlanModelViewOptions {
  const value = object(input, path)
  exactKeys(value, ['queryContext', 'scopeFilter', 'filterExpression', 'sortExpression', 'autoLoad',
    'autoCurrentFirst', 'autoSelectFirst', 'selectionDelimiter', 'valueField', 'labelField', 'commitMode', 'queryConfig'], path)
  const context = value['queryContext']
  const queryContext = context === undefined ? undefined : Object.freeze(Object.fromEntries(
    Object.entries(object(context, `${path}.queryContext`)).map(([key, item]) => {
      const member = `${path}.queryContext.${key}`
      return [identity(key, member), Array.isArray(item) ? Object.freeze(item.map(entry => viewInput(entry, member))) : viewInput(item, member)]
    })))
  const query = value['queryConfig'] === undefined ? {} : object(value['queryConfig'], `${path}.queryConfig`)
  exactKeys(query, ['fields', 'maxRows'], `${path}.queryConfig`)
  const fields = query['fields'] === undefined ? undefined : array(query['fields'], `${path}.fields`)
    .map(field => identity(field, `${path}.fields`))
  if (fields && (!fields.length || new Set(fields).size !== fields.length)) throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 查询字段为空或重复`)
  const maxRows = query['maxRows'] === undefined ? undefined : number(query['maxRows'], `${path}.maxRows`)
  if (maxRows !== undefined && (!Number.isSafeInteger(maxRows) || maxRows <= 0)) throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: maxRows 无效`)
  const sortExpression = value['sortExpression'] === undefined ? undefined
    : array(value['sortExpression'], `${path}.sortExpression`).map<SortField>(item => {
      const sort = object(item, `${path}.sortExpression`), direction = sort['direction']
      exactKeys(sort, ['field', 'direction'], `${path}.sortExpression`)
      if (direction !== undefined && direction !== 'asc' && direction !== 'desc') throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 排序方向无效`)
      return {field: identity(sort['field'], `${path}.sortExpression.field`), ...(direction === undefined ? {} : {direction})}
    })
  const scopeFilter = viewFilter(value['scopeFilter'], `${path}.scopeFilter`)
  const filterExpression = viewFilter(value['filterExpression'], `${path}.filterExpression`)
  const autoLoad = viewBoolean(value['autoLoad'], `${path}.autoLoad`)
  const autoCurrentFirst = viewBoolean(value['autoCurrentFirst'], `${path}.autoCurrentFirst`)
  const autoSelectFirst = viewBoolean(value['autoSelectFirst'], `${path}.autoSelectFirst`)
  const selectionDelimiter = viewText(value['selectionDelimiter'], `${path}.selectionDelimiter`)
  const labelField = viewText(value['labelField'], `${path}.labelField`)
  const valueField = Array.isArray(value['valueField']) ? value['valueField'].map(item => identity(item, `${path}.valueField`))
    : viewText(value['valueField'], `${path}.valueField`)
  const commitMode = value['commitMode'] ?? 'immediate'
  if (commitMode !== 'immediate' && commitMode !== 'staged') throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: commitMode 无效`)
  return Object.freeze({commitMode,
    ...(queryContext === undefined ? {} : {queryContext}),
    ...(scopeFilter === undefined ? {} : {scopeFilter}),
    ...(filterExpression === undefined ? {} : {filterExpression}),
    ...(sortExpression === undefined ? {} : {sortExpression}),
    ...(autoLoad === undefined ? {} : {autoLoad}),
    ...(autoCurrentFirst === undefined ? {} : {autoCurrentFirst}),
    ...(autoSelectFirst === undefined ? {} : {autoSelectFirst}),
    ...(selectionDelimiter === undefined ? {} : {selectionDelimiter}),
    ...(valueField === undefined ? {} : {valueField}),
    ...(labelField === undefined ? {} : {labelField}),
    ...(fields === undefined && maxRows === undefined ? {} : {queryConfig: {
      ...(fields === undefined ? {} : {fields}), ...(maxRows === undefined ? {} : {maxRows}),
    }}),
  })
}

function parsePlanView(input: unknown, path: string, extended: boolean): RuntimeDataSetPlanFile['views'][number] {
  const value = object(input, path)
  exactKeys(value, ['id', 'code', 'name', 'description', 'dataModelId', 'isDefault', 'outputType', 'filter',
    'dependencies', 'parentField', 'hasChildField', 'selfType', 'topValue', 'cacheType',
    'pagination', 'allPages', 'page', 'pageSize', ...(extended ? ['options'] : [])], path)
  const dependencies = array(value['dependencies'], `${path}.dependencies`).map((item, index) =>
    dependency(item, `${path}.dependencies[${index}]`))
  const pagination = value['pagination']
  if (pagination !== undefined && pagination !== 'paged' && pagination !== 'none') {
    throw new Error(`RUNTIME_DATA_SET_PLAN.${path}.pagination: 仅支持 paged 或 none`)
  }
  const dependKeys = new Set<string>()
  for (const item of dependencies) {
    if (dependKeys.has(item.dependKey)) throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: DependKey 重复 ${item.dependKey}`)
    dependKeys.add(item.dependKey)
  }
  return Object.freeze({
    ...(value['options'] === undefined ? {} : {options: parsePlanModelViewOptions(value['options'], `${path}.options`)}),
    id: identity(value['id'], `${path}.id`), code: text(value['code'], `${path}.code`),
    name: text(value['name'], `${path}.name`), description: text(value['description'], `${path}.description`),
    dataModelId: identity(value['dataModelId'], `${path}.dataModelId`),
    isDefault: boolean(value['isDefault'], `${path}.isDefault`), outputType: text(value['outputType'], `${path}.outputType`),
    filter: text(value['filter'], `${path}.filter`), dependencies: Object.freeze(dependencies),
    parentField: text(value['parentField'], `${path}.parentField`),
    hasChildField: text(value['hasChildField'], `${path}.hasChildField`), selfType: text(value['selfType'], `${path}.selfType`),
    topValue: text(value['topValue'], `${path}.topValue`), cacheType: text(value['cacheType'], `${path}.cacheType`),
    pagination: pagination ?? 'paged',
    allPages: value['allPages'] === undefined ? false : boolean(value['allPages'], `${path}.allPages`),
    page: value['page'] === undefined ? 1 : number(value['page'], `${path}.page`),
    pageSize: value['pageSize'] === undefined ? 20 : number(value['pageSize'], `${path}.pageSize`),
  })
}

function parsePlanViewField(input: unknown, path: string): RuntimeDataSetPlanFile['viewFields'][number] {
  const value = object(input, path)
  exactKeys(value, ['id', 'dataViewId', 'dataModelId', 'name', 'description', 'fieldType', 'isOutput', 'asName',
    'orderType', 'order', 'group', 'sort', 'isPKey', 'display', 'valueSource', 'sourceDataViewId', 'sourceModelId', 'sourceField'], path)
  const display = object(value['display'], `${path}.display`)
  exactKeys(display, ['kind', 'fromDataViewId', 'valueField', 'labelField'], `${path}.display`)
  const kind = text(display['kind'], `${path}.display.kind`)
  if (kind !== 'text' && kind !== 'map') throw new Error(`RUNTIME_DATA_SET_PLAN.${path}.display.kind: 不支持的展示类型`)
  const valueSource = text(value['valueSource'], `${path}.valueSource`)
  if (valueSource !== 'model' && valueSource !== 'dependency') throw new Error(`RUNTIME_DATA_SET_PLAN.${path}.valueSource: 不支持的字段来源`)
  return Object.freeze({
    id: identity(value['id'], `${path}.id`), dataViewId: identity(value['dataViewId'], `${path}.dataViewId`),
    dataModelId: identity(value['dataModelId'], `${path}.dataModelId`), name: identity(value['name'], `${path}.name`),
    description: text(value['description'], `${path}.description`), fieldType: text(value['fieldType'], `${path}.fieldType`),
    isOutput: boolean(value['isOutput'], `${path}.isOutput`), asName: text(value['asName'], `${path}.asName`),
    orderType: text(value['orderType'], `${path}.orderType`), order: number(value['order'], `${path}.order`),
    group: number(value['group'], `${path}.group`), sort: number(value['sort'], `${path}.sort`),
    isPKey: boolean(value['isPKey'], `${path}.isPKey`),
    display: Object.freeze({
      kind, fromDataViewId: text(display['fromDataViewId'], `${path}.display.fromDataViewId`),
      valueField: text(display['valueField'], `${path}.display.valueField`),
      labelField: text(display['labelField'], `${path}.display.labelField`),
    }),
    valueSource, sourceDataViewId: text(value['sourceDataViewId'], `${path}.sourceDataViewId`),
    sourceModelId: text(value['sourceModelId'], `${path}.sourceModelId`),
    sourceField: text(value['sourceField'], `${path}.sourceField`),
  })
}

function parsePlanRelation(input: unknown, path: string): RuntimeDataSetPlanFile['relations'][number] {
  const value = object(input, path)
  exactKeys(value, ['id', 'parentModelId', 'childModelId', 'depType', 'filter', 'cascadeDel', 'childTable', 'parentTable'], path)
  return Object.freeze({
    id: identity(value['id'], `${path}.id`), parentModelId: identity(value['parentModelId'], `${path}.parentModelId`),
    childModelId: identity(value['childModelId'], `${path}.childModelId`), depType: text(value['depType'], `${path}.depType`),
    filter: text(value['filter'], `${path}.filter`), cascadeDel: boolean(value['cascadeDel'], `${path}.cascadeDel`),
    childTable: identity(value['childTable'], `${path}.childTable`), parentTable: identity(value['parentTable'], `${path}.parentTable`),
  })
}

/** 与生成器共享声明校验；只接受静态、无执行状态的资源定义。 */
export function parseRuntimeDataSetPlanResource(declaration: unknown, path: string): RuntimeDataSetPlanResource {
  const table = object(declaration, path)
  exactKeys(table, ['tableName', 'resourceType', 'resourceId', 'columns', 'views'], path)
  const resourceType = table['resourceType']
  if (resourceType !== 'file' && resourceType !== 'command') throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 未支持的资源类型`)
  const columns = array(table['columns'], `${path}.columns`).map((input, index) => {
    const columnPath = `${path}.columns[${index}]`, column = object(input, columnPath)
    exactKeys(column, ['name', 'type', 'isPrimaryKey'], columnPath)
    if (column['type'] !== 'string') throw new Error(`RUNTIME_DATA_SET_PLAN.${columnPath}: 未支持的列类型`)
    return Object.freeze({name: identity(column['name'], `${columnPath}.name`), type: 'string' as const,
      ...(column['isPrimaryKey'] === undefined ? {} : {isPrimaryKey: boolean(column['isPrimaryKey'], columnPath)})})
  })
  if (columns.filter(column => column.isPrimaryKey).length !== 1 || new Set(columns.map(column => column.name)).size !== columns.length) {
    throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 资源列或主键身份无效`)
  }
  const rawViews = object(table['views'], `${path}.views`)
  if (!Object.hasOwn(rawViews, 'default')) throw new Error(`RUNTIME_DATA_SET_PLAN.${path}: 缺少默认视图`)
  const views = Object.fromEntries(Object.entries(rawViews).map(([name, input]) => {
    const viewPath = `${path}.views.${identity(name, path)}`, view = object(input, viewPath)
    exactKeys(view, ['autoLoad', 'commitMode', 'autoCurrentFirst', 'queryContext', 'queryConfig'], viewPath)
    if (view['autoLoad'] !== false || view['commitMode'] !== 'staged') throw new Error(`RUNTIME_DATA_SET_PLAN.${viewPath}: 资源必须显式操作`)
    const context = object(view['queryContext'], `${viewPath}.queryContext`)
    const queryContext = Object.fromEntries(Object.entries(context).map(([key, value]) => {
      if (value !== '') throw new Error(`RUNTIME_DATA_SET_PLAN.${viewPath}: 运行输入必须为空声明`)
      return [identity(key, viewPath), '' as const]
    }))
    if (view['queryConfig'] !== undefined) {
      const config = object(view['queryConfig'], viewPath)
      exactKeys(config, ['pagination'], viewPath)
      if (config['pagination'] !== 'none') throw new Error(`RUNTIME_DATA_SET_PLAN.${viewPath}: 未支持的分页`)
    }
    return [name, Object.freeze({autoLoad: false as const, commitMode: 'staged' as const, queryContext: Object.freeze(queryContext),
      ...(view['autoCurrentFirst'] === undefined ? {} : {autoCurrentFirst: boolean(view['autoCurrentFirst'], viewPath)}),
      ...(view['queryConfig'] === undefined ? {} : {queryConfig: Object.freeze({pagination: 'none' as const})})})]
  }))
  return Object.freeze({tableName: identity(table['tableName'], path), resourceType, resourceId: identity(table['resourceId'], path),
    columns: Object.freeze(columns), views: Object.freeze(views)})
}

/** 解析并冻结独立 Dataset Plan；expectedScenarioId 用于运行调用身份校验。 */
export function parseRuntimeDataSetPlanFile(raw: string, expectedScenarioId?: string): RuntimeDataSetPlanFile {
  if (!raw.trim()) throw new Error('RUNTIME_DATA_SET_PLAN: 文件内容为空')
  let input: unknown
  try { input = parseJsonValue(raw) } catch { throw new Error('RUNTIME_DATA_SET_PLAN: 文件不是合法 JSON') }
  const root = object(input, 'root')
  const schemaVersion = root['schemaVersion']
  if (schemaVersion !== RUNTIME_DATA_SET_PLAN_SCHEMA_VERSION && schemaVersion !== RUNTIME_DATA_SET_PLAN_RESOURCE_VERSION) {
    throw new Error(`RUNTIME_DATA_SET_PLAN.schemaVersion: 不支持 ${String(schemaVersion)}`)
  }
  exactKeys(root, ['schemaVersion', 'kind', 'scenarioId', 'name', 'description', 'type', 'savedAt', 'contentHash',
    'source', 'inputParams', 'models', 'modelFields', 'views', 'viewFields', 'fieldCascades', 'relations', 'linkage',
    ...(schemaVersion === RUNTIME_DATA_SET_PLAN_RESOURCE_VERSION ? ['resources'] : [])], 'root')
  if (root['kind'] !== RUNTIME_DATA_SET_PLAN_KIND) throw new Error('RUNTIME_DATA_SET_PLAN.kind: 文件类型不匹配')
  const scenarioId = identity(root['scenarioId'], 'scenarioId')
  if (expectedScenarioId && scenarioId !== expectedScenarioId) {
    throw new Error(`RUNTIME_DATA_SET_PLAN.scenarioId: 期望 ${expectedScenarioId}，实际 ${scenarioId}`)
  }
  const source = object(root['source'], 'source')
  exactKeys(source, ['dataSetId', 'exportedFrom', 'graphFile'], 'source')
  if (source['dataSetId'] !== scenarioId || source['exportedFrom'] !== 'data-space-design') {
    throw new Error('RUNTIME_DATA_SET_PLAN.source: 数据空间来源不匹配')
  }
  const contentHash = identity(root['contentHash'], 'contentHash')
  if (!/^fnv1a:[0-9a-f]{8}$/u.test(contentHash)) {
    throw new Error('RUNTIME_DATA_SET_PLAN.contentHash: 必须是 fnv1a:xxxxxxxx')
  }
  const models = array(root['models'], 'models').map((item, index) => parsePlanModel(item, `models[${index}]`))
  const modelFields = array(root['modelFields'], 'modelFields').map((item, index) => parsePlanModelField(item, `modelFields[${index}]`))
  const views = array(root['views'], 'views').map((item, index) =>
    parsePlanView(item, `views[${index}]`, schemaVersion === RUNTIME_DATA_SET_PLAN_RESOURCE_VERSION))
  const viewFields = array(root['viewFields'], 'viewFields').map((item, index) => parsePlanViewField(item, `viewFields[${index}]`))
  const fieldCascades = root['fieldCascades'] === undefined ? [] : array(root['fieldCascades'], 'fieldCascades')
    .map(item => DataViewFieldCascadeDefinition.parse(item))
  const relations = array(root['relations'], 'relations').map((item, index) => parsePlanRelation(item, `relations[${index}]`))
  const inputParams = array(root['inputParams'], 'inputParams').map((rawInput, index) => {
    const path = `inputParams[${index}]`, value = object(rawInput, path)
    exactKeys(value, ['rowid', 'name', 'description', 'isBusParam'], path)
    return Object.freeze({rowid: identity(value['rowid'], `${path}.rowid`), name: identity(value['name'], `${path}.name`),
      description: text(value['description'], `${path}.description`), isBusParam: boolean(value['isBusParam'], `${path}.isBusParam`)})
  })
  const linkage = object(root['linkage'], 'linkage')
  exactKeys(linkage, ['edges'], 'linkage')
  const edges = array(linkage['edges'], 'linkage.edges').map((rawInput, index) => {
    const path = `linkage.edges[${index}]`, value = object(rawInput, path)
    exactKeys(value, ['parentModelId', 'childModelId', 'depType', 'filter', 'trigger'], path)
    if (value['trigger'] !== 'current') throw new Error(`RUNTIME_DATA_SET_PLAN.${path}.trigger: 仅支持 current`)
    return Object.freeze({parentModelId: identity(value['parentModelId'], `${path}.parentModelId`),
      childModelId: identity(value['childModelId'], `${path}.childModelId`), depType: text(value['depType'], `${path}.depType`),
      filter: text(value['filter'], `${path}.filter`), trigger: 'current' as const})
  })
  const modelIds = new Set(models.map(model => model.id)), modelNames = new Set(models.map(model => model.metaName))
  if (modelIds.size !== models.length || modelNames.size !== models.length) throw new Error('RUNTIME_DATA_SET_PLAN: 模型身份或注册名重复')
  const resources = schemaVersion === RUNTIME_DATA_SET_PLAN_RESOURCE_VERSION
    ? array(root['resources'], 'resources').map((resource, index) => parseRuntimeDataSetPlanResource(resource, `resources[${index}]`))
    : undefined
  if (resources && (!resources.length || new Set(resources.map(resource => resource.tableName)).size !== resources.length
    || resources.some(resource => modelNames.has(resource.tableName)))) throw new Error('RUNTIME_DATA_SET_PLAN: 资源表为空或表名冲突')
  if (new Set(views.map(view => view.id)).size !== views.length) throw new Error('RUNTIME_DATA_SET_PLAN: DataView ID 重复')
  if (new Set(viewFields.map(field => field.id)).size !== viewFields.length) throw new Error('RUNTIME_DATA_SET_PLAN: 视图字段 ID 重复')
  for (const field of modelFields) if (!modelIds.has(field.dataModelId)) throw new Error(`RUNTIME_DATA_SET_PLAN: 字段 ${field.id} 模型不存在`)
  const viewMap = new Map(views.map(view => [view.id, view]))
  for (const view of views) if (!modelIds.has(view.dataModelId)) throw new Error(`RUNTIME_DATA_SET_PLAN: 视图 ${view.id} 模型不存在`)
  for (const field of viewFields) {
    const view = viewMap.get(field.dataViewId)
    if (view?.dataModelId !== field.dataModelId) throw new Error(`RUNTIME_DATA_SET_PLAN: 视图字段 ${field.id} 归属不匹配`)
  }
  return Object.freeze({
    schemaVersion, kind: RUNTIME_DATA_SET_PLAN_KIND, scenarioId,
    ...(resources ? {resources: Object.freeze(resources)} : {}),
    name: text(root['name'], 'name'), description: text(root['description'], 'description'), type: text(root['type'], 'type'),
    savedAt: text(root['savedAt'], 'savedAt'), contentHash,
    source: Object.freeze({dataSetId: scenarioId, exportedFrom: 'data-space-design' as const,
      graphFile: text(source['graphFile'], 'source.graphFile')}),
    inputParams: Object.freeze(inputParams), models: Object.freeze(models), modelFields: Object.freeze(modelFields),
    views: Object.freeze(views), viewFields: Object.freeze(viewFields), fieldCascades: Object.freeze(fieldCascades),
    relations: Object.freeze(relations),
    linkage: Object.freeze({edges: Object.freeze(edges)}),
  })
}
