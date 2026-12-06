/**
 * @module app:lowcode/project/blueprint-node-read
 * 职责：读取正式已保存蓝图，并按原查询的字段许可投影蓝图节点。
 * 边界：已保存节点使用场景声明的命名视图。只有设计工作区的当前树可提供编辑覆层。
 */
import {DataViewFilter, type DataRow, type DataSet, type DataView} from '@spark-appworks/spark-data'
import {decodeProjectBlueprintRows, validateProjectBlueprintRecords, type ProjectBlueprintRecord} from '@spark-appworks/spark-project-model'
import {LOWCODE_APPLICATION_CATALOG_FORM_KEY} from '@/platform-adapters/api'

const BLUEPRINT_MODEL = 'Base_NavigationInfo'
const SAVED_NODES = 'savedProjectNodes'
const SAVED_PROJECT_FILTER = DataViewFilter.condition({
  field: 'SysId', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'projectId'},
}).serialize()
const TREE_IDENTITY_FIELDS = ['rowid', 'SysId', 'prowid', 'FunOrderValue'] as const
const TREE_NAME_FIELDS = ['name', 'FunName'] as const

/** 运行导航与编辑工作区共用的正式蓝图节点字段。 */
export const BLUEPRINT_NODE_FIELDS = Object.freeze([
  'rowid', 'SysId', 'prowid', 'FunOrderValue', 'name', 'funCode', 'FunName', 'memo', 'htmlDesc', 'conid', 'conType', 'NavigationUrl', 'VersionId',
  'DifficultyFactor', 'Manhour', 'Number', 'Sum', 'Total', 'personCharge', 'status', 'IsShowAtNav', 'NavigationType',
  'NavigationImageWxz', 'MobileUrl', 'IsShowChildItem', 'BeginGroup', 'NavigationShowType', 'ChildItemLocation', 'HorizontalAlignment',
] as const)

type SavedBlueprintQuery = Readonly<{
  projectId: string
  assertCurrent: () => void
  fields?: readonly string[]
}>

/** 使用原 DataSet 的已保存节点视图，要求完整分页结果及同一项目的可读原键。 */
export async function readSavedBlueprintNodeView(dataSet: DataSet, input: SavedBlueprintQuery): Promise<DataView> {
  input.assertCurrent()
  if (dataSet.scenarioId !== LOWCODE_APPLICATION_CATALOG_FORM_KEY || !input.projectId.trim()) {
    throw Error('蓝图已保存节点查询缺少正式场景或项目身份')
  }
  const view = dataSet.getView(BLUEPRINT_MODEL, SAVED_NODES)
  if (!view) throw Error('蓝图运行时缺少 savedProjectNodes 视图')
  const binding = view.dataTable?.modelBinding
  if (binding?.modelName !== BLUEPRINT_MODEL || !binding.modelId.trim() || view.primaryKey !== 'rowid'
    || view.queryConfig.allPages !== true || JSON.stringify(view.filterExpression) !== SAVED_PROJECT_FILTER || view.scopeFilter !== undefined) {
    throw Error('蓝图已保存节点视图的模型或项目查询范围无效')
  }
  if (input.fields) {
    const outputs = new Set(view.queryColumns.map(column => column.name))
    view.queryConfig = {...view.queryConfig, autoQuery: false, fields: input.fields.filter(field => outputs.has(field))}
  }
  view.queryContext = {projectId: input.projectId}
  const result = await view.requestRefresh({defer: false})
  input.assertCurrent()
  if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '蓝图已保存节点查询失败')
  if (view.countReported !== true || view.nextPageAvailable === true || view.total !== view.rows.length) {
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

const SAVED_NODE_FILTER = DataViewFilter.group({logic: 'and', filters: [
  {field: 'SysId', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'projectId'}},
  {field: 'rowid', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'nodeId'}},
]}).serialize()
const ENTRY_FIELDS = ['rowid', 'SysId', 'conid', 'NavigationUrl', 'IsShowAtNav', 'status'] as const
const ENTRY_LABEL_FIELDS = ['prowid', 'conType', 'FunName', 'name'] as const

export type SavedBlueprintNodeQuery = Readonly<{
  projectId: string
  nodeId: string
  assertCurrent: () => void
  includePublication?: true
}>

/** 正式入口只读取已保存原节点，要求项目、原键和本次所需字段的查询证明。 */
export async function readSavedBlueprintNodeRecord(dataSet: DataSet, input: SavedBlueprintNodeQuery): Promise<ProjectBlueprintRecord | undefined> {
  input.assertCurrent()
  const {projectId, nodeId} = input
  if (dataSet.scenarioId !== LOWCODE_APPLICATION_CATALOG_FORM_KEY || !projectId.trim() || projectId.trim() !== projectId
    || !nodeId.trim() || nodeId.trim() !== nodeId) throw Error('正式蓝图原节点查询缺少场景、项目或原键')
  const view = dataSet.getView(BLUEPRINT_MODEL, 'savedProjectNode')
  if (!view) throw Error('蓝图运行时缺少 savedProjectNode 视图')
  const binding = view.dataTable?.modelBinding
  if (binding?.modelName !== BLUEPRINT_MODEL || !binding.modelId.trim() || view.primaryKey !== 'rowid'
    || view.page !== 1 || view.pageSize !== 2 || view.queryConfig.allPages !== false
    || JSON.stringify(view.filterExpression) !== SAVED_NODE_FILTER || view.scopeFilter !== undefined) {
    throw Error('正式蓝图原节点查询的模型、主键或范围无效')
  }
  const required = [...ENTRY_FIELDS, ...(input.includePublication ? ['VersionId'] : [])]
  const outputs = new Set(view.queryColumns.map(column => column.name))
  if (required.some(field => !outputs.has(field))) throw Error('正式蓝图原节点缺少入口证明字段')
  const fields = [...required, ...ENTRY_LABEL_FIELDS.filter(field => outputs.has(field))]
  view.queryConfig = {...view.queryConfig, autoQuery: false, fields}
  view.queryContext = {projectId, nodeId}
  const result = await view.requestRefresh({defer: false})
  input.assertCurrent()
  if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '正式蓝图原节点查询失败')
  if (view.reportedPrimaryKey !== 'rowid' || view.countReported !== true || view.nextPageAvailable === true
    || view.total !== view.rows.length || view.rows.length > 1) throw Error('正式蓝图原节点查询不完整或不唯一')
  view.captureReadResult()()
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

type BlueprintProjection = Readonly<{
  view: DataView
  projectId: string
  hasOutput: (field: string) => boolean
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
