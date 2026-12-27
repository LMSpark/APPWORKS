/**
 * @module app:lowcode/project/blueprint-node-read
 * 职责：读取正式已保存蓝图，并按原查询的字段许可投影蓝图节点。
 * 边界：已保存节点使用场景声明的命名视图。只有设计工作区的当前树可提供编辑覆层。
 * AI用途：需要原节点或发布字段时按项目和原键查询，投影编辑行仍须套用原查询的字段许可。
 */
import {DataViewFilter, DataViewQuery, type DataRow, type DataSet, type DataView} from '@spark-appworks/spark-data'
import {decodeProjectBlueprintRows, validateProjectBlueprintRecords, type ProjectBlueprintRecord} from '@spark-appworks/spark-project-model'
import {LOWCODE_APPLICATION_CATALOG_FORM_KEY} from '@/platform-adapters/api'

const BLUEPRINT_MODEL = 'Base_NavigationInfo'
const SAVED_NODES = 'savedProjectNodes'
const SAVED_NODE = 'savedProjectNode'
const SAVED_PROJECT_FILTER = DataViewFilter.condition({
  field: 'SysId', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'projectId'},
}).serialize()
const SAVED_NODE_FILTER = DataViewFilter.group({logic: 'and', filters: [
  {field: 'SysId', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'projectId'}},
  {field: 'rowid', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'nodeId'}},
]}).serialize()
const TREE_IDENTITY_FIELDS = ['rowid', 'SysId', 'prowid', 'FunOrderValue'] as const
const TREE_NAME_FIELDS = ['name', 'FunName'] as const

/** 运行导航与编辑工作区共用的正式蓝图节点字段。 */
export const BLUEPRINT_NODE_FIELDS = Object.freeze([
  'rowid', 'SysId', 'prowid', 'FunOrderValue', 'name', 'funCode', 'FunName', 'memo', 'htmlDesc', 'conid', 'conType', 'NavigationUrl', 'VersionId',
  'DifficultyFactor', 'Manhour', 'Number', 'Sum', 'Total', 'personCharge', 'status', 'IsShowAtNav', 'NavigationType',
  'NavigationImageWxz', 'MobileUrl', 'IsShowChildItem', 'BeginGroup', 'NavigationShowType', 'ChildItemLocation', 'HorizontalAlignment',
] as const)

/** 已保存蓝图的项目范围、执行域检查及可选字段清单。 */
type SavedBlueprintQuery = Readonly<{
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
  /** 本次蓝图查询明确要求返回的字段。 */
  fields?: readonly string[]
}>

type SavedBlueprintViewId = typeof SAVED_NODES | typeof SAVED_NODE

function getSavedBlueprintView(dataSet: DataSet, viewId: SavedBlueprintViewId): DataView {
  const view = dataSet.getView(BLUEPRINT_MODEL, viewId)
  if (!view) throw Error(`蓝图运行时缺少 ${viewId} 视图`)
  const binding = view.dataTable?.modelBinding
  const allPages = viewId === SAVED_NODES
  const filter = allPages ? SAVED_PROJECT_FILTER : SAVED_NODE_FILTER
  if (binding?.modelName !== BLUEPRINT_MODEL || !binding.modelId.trim() || view.primaryKey !== 'rowid'
    || (!allPages && (view.page !== 1 || view.pageSize !== 2))
    || view.queryConfig.allPages !== allPages || JSON.stringify(view.filterExpression) !== filter
    || view.scopeFilter !== undefined || dataSet.getParentCascades(view.tableName, viewId).length > 0) {
    throw Error(allPages ? '蓝图已保存节点视图的模型或项目查询范围无效' : '正式蓝图原节点查询的模型、主键或范围无效')
  }
  return view
}

type SavedBlueprintRefresh = Readonly<{
  assertCurrent: () => void
  parameters: Readonly<{projectId: string; nodeId?: string}>
  fields: readonly string[] | undefined
}>

/** 配置通知可同步改变条件，派发和接纳结果时都核对原视图及本次准备的查询。 */
async function refreshSavedBlueprintView(dataSet: DataSet, view: DataView, input: SavedBlueprintRefresh): Promise<() => void> {
  const {tableName, viewId, page, pageSize, primaryKey, dataTable} = view
  const binding = dataTable?.modelBinding
  const filter = JSON.stringify(view.filterExpression)
  const sort = JSON.stringify(view.sortExpression)
  const config = input.fields === undefined ? view.queryConfig
    : DataViewQuery.parse({...view.queryConfig, autoQuery: false, fields: input.fields})
  const expectedConfig = JSON.stringify(config)
  const parameters = Object.entries(input.parameters)
  const assertScope = (): void => {
    input.assertCurrent()
    if (dataSet.scenarioId !== LOWCODE_APPLICATION_CATALOG_FORM_KEY || view.dataSet !== dataSet
      || dataSet.getView(BLUEPRINT_MODEL, viewId) !== view || view.dataTable !== dataTable
      || dataTable?.modelBinding !== binding || view.tableName !== tableName || view.viewId !== viewId || view.primaryKey !== primaryKey
      || view.page !== page || view.pageSize !== pageSize || view.scopeFilter !== undefined
      || JSON.stringify(view.filterExpression) !== filter || JSON.stringify(view.sortExpression) !== sort
      || JSON.stringify(view.queryConfig) !== expectedConfig || dataSet.getParentCascades(tableName, viewId).length > 0
      || Object.keys(view.queryContext).length !== parameters.length
      || parameters.some(([key, value]) => view.queryContext[key] !== value)) {
      throw Error('正式蓝图查询范围已变化')
    }
  }

  if (input.fields !== undefined) view.queryConfig = config
  view.queryContext = {...input.parameters}
  assertScope()
  const result = await view.requestRefresh({defer: false})
  assertScope()
  if (!result.success || result.refreshStatus !== 'read') {
    const message = viewId === SAVED_NODES ? '蓝图已保存节点查询失败' : '正式蓝图原节点查询失败'
    throw result.error ?? Error(result.message ?? message)
  }
  const assertRead = view.captureReadResult()
  return () => {
    assertScope()
    assertRead()
  }
}

/** 使用原 DataSet 的已保存节点视图，要求完整分页结果及同一项目的可读原键。 */
export async function readSavedBlueprintNodeView(dataSet: DataSet, input: SavedBlueprintQuery): Promise<DataView> {
  input.assertCurrent()
  if (dataSet.scenarioId !== LOWCODE_APPLICATION_CATALOG_FORM_KEY || !input.projectId.trim()) {
    throw Error('蓝图已保存节点查询缺少正式场景或项目身份')
  }
  const view = getSavedBlueprintView(dataSet, SAVED_NODES)
  const outputs = new Set(view.queryColumns.map(column => column.name))
  const assertRead = await refreshSavedBlueprintView(dataSet, view, {
    assertCurrent: input.assertCurrent,
    parameters: {projectId: input.projectId},
    fields: input.fields?.filter(field => outputs.has(field)),
  })
  assertRead()
  if (!view.isCompleteResult()) {
    throw Error('蓝图节点读取不完整')
  }
  const ids = new Set<string>()
  for (const row of view.rows) {
    const id = view.getPkKey(row)
    if (typeof id !== 'string' || !id.trim() || row['rowid'] !== id || row['SysId'] !== input.projectId || ids.has(id)
      || view.fieldAccess(row, 'rowid').read !== 'visible' || view.fieldAccess(row, 'SysId').read !== 'visible') {
      throw Error('蓝图节点读取返回了跨项目、重复或无法证明原键的行')
    }
    ids.add(id)
  }
  return view
}

const ENTRY_FIELDS = ['rowid', 'SysId', 'conid', 'NavigationUrl', 'NavigationType', 'IsShowAtNav', 'status'] as const
const ENTRY_LABEL_FIELDS = ['prowid', 'conType', 'FunName', 'name'] as const

/** 以原节点键在指定项目查询，按需请求发布字段。 */
export type SavedBlueprintNodeQuery = Readonly<{
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 在应用蓝图中定位原始节点。 */
  nodeId: string
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
  /** 是否同时读取节点的发布引用。 */
  includePublication?: true
}>

/** 正式入口只读取已保存原节点，要求项目、原键和本次所需字段的查询证明。 */
export async function readSavedBlueprintNodeRecord(dataSet: DataSet, input: SavedBlueprintNodeQuery): Promise<ProjectBlueprintRecord | undefined> {
  input.assertCurrent()
  const {projectId, nodeId} = input
  if (dataSet.scenarioId !== LOWCODE_APPLICATION_CATALOG_FORM_KEY || !projectId.trim() || projectId.trim() !== projectId
    || !nodeId.trim() || nodeId.trim() !== nodeId) throw Error('正式蓝图原节点查询缺少场景、项目或原键')
  const view = getSavedBlueprintView(dataSet, SAVED_NODE)
  const required = [...ENTRY_FIELDS, ...(input.includePublication ? ['VersionId'] : [])]
  const outputs = new Set(view.queryColumns.map(column => column.name))
  if (required.some(field => !outputs.has(field))) throw Error('正式蓝图原节点缺少入口证明字段')
  const fields = [...required, ...ENTRY_LABEL_FIELDS.filter(field => outputs.has(field))]
  const assertRead = await refreshSavedBlueprintView(dataSet, view, {assertCurrent: input.assertCurrent, parameters: {projectId, nodeId}, fields})
  assertRead()
  if (view.reportedPrimaryKey !== 'rowid' || !view.isCompleteResult()
    || view.rows.length > 1) throw Error('正式蓝图原节点查询不完整或不唯一')
  const row = view.rows[0]
  if (!row) return undefined
  if (view.getPkKey(row) !== nodeId || row['rowid'] !== nodeId || row['SysId'] !== projectId) {
    throw Error('正式蓝图返回的并非原项目和原节点')
  }
  view.captureReadRow(row, required)()
  const visible = Object.fromEntries(fields.filter(field => Object.hasOwn(row, field) && view.fieldAccess(row, field).read === 'visible')
    .map(field => [field, row[field]]))
  return validateProjectBlueprintRecords(projectId, decodeProjectBlueprintRows([visible]))[0]
}

/** 将原视图输出许可应用到指定项目的行，允许按原键读编辑覆盖。 */
type BlueprintProjection = Readonly<{
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 核对原查询是否实际返回指定字段。 */
  hasOutput: (field: string) => boolean
  /** 读取叠加本地修改后的目标行。 */
  readEditingRow?: (key: string | number) => Readonly<DataRow> | undefined
}>

/** 原查询的字段许可始终应用于原行；设计覆层只能覆盖本次可读字段。 */
export function projectBlueprintNodeRows(input: BlueprintProjection): readonly ProjectBlueprintRecord[] {
  const {view, projectId, hasOutput, readEditingRow} = input
  for (const field of TREE_IDENTITY_FIELDS) if (!hasOutput(field)) throw Error(`蓝图 DataView 未输出树投影字段 ${field}`)
  if (!TREE_NAME_FIELDS.some(hasOutput)) throw Error('蓝图 DataView 未输出树节点名称')
  const rows = view.rows.map(row => {
    const canRead = (field: string): boolean => view.fieldAccess(row, field).read === 'visible'
    for (const field of TREE_IDENTITY_FIELDS) if (!canRead(field)) throw Error(`蓝图 DataView 无权读取树投影字段 ${field}`)
    if (!TREE_NAME_FIELDS.some(field => hasOutput(field) && canRead(field))) throw Error('蓝图 DataView 无权读取树节点名称')
    const key = view.getPkKey(row)
    const source = (key === undefined ? undefined : readEditingRow?.(key)) ?? row
    const visible: DataRow = {}
    for (const field of BLUEPRINT_NODE_FIELDS) {
      if (hasOutput(field) && canRead(field) && Object.hasOwn(source, field)) visible[field] = source[field]
    }
    if (!String(visible['rowid'] ?? '').trim()) throw Error('蓝图 DataView 返回了缺少 rowid 的树行')
    return visible
  })
  return validateProjectBlueprintRecords(projectId, decodeProjectBlueprintRows(rows))
}
