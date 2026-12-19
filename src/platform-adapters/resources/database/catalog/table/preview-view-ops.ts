/**
 * @module app:lowcode/resources/database/catalog/table/preview-view-ops
 * 职责：将物理表与视图的数据预览装配为独立的只读分页查询。
 * 边界：按原库、对象和字段来源接收结果，不以预览行代替目录编辑记录。
 * AI用途：区分表预览所需的登记表键与视图名称，按来源声明处理列和主键。
 */
import * as SparkData from '@spark-appworks/spark-data'
import {isRecord, type HttpClientBase} from '@spark-appworks/spark-utils'
import { LowcodeApiError } from '@/platform-adapters/api'
import {
  DATABASE_CATALOG_DB_MODEL, DATABASE_CATALOG_TABLE_MODEL, DATABASE_CATALOG_VIEW_MODEL,
  DATABASE_CATALOG_FIELD_MODEL,
  DATABASE_CATALOG_FIELD_TABLE_VIEW,
} from '../table-view'
import {scalar} from '../../database-shared'

export const DATABASE_TABLE_PREVIEW_INPUT_TABLE = 'DatabaseTablePreviewInput'
export const DATABASE_TABLE_PREVIEW_RESULT_TABLE = 'DatabaseTablePreviewRows'
export const DATABASE_VIEW_PREVIEW_INPUT_TABLE = 'DatabaseViewPreviewInput'
export const DATABASE_VIEW_PREVIEW_RESULT_TABLE = 'DatabaseViewPreviewRows'

/** 物理表预览所需的数据库键、物理表名、登记表键与可选分页。 */
export type DatabaseCatalogPreviewParams = Readonly<{
  /** 当前资源所属的数据库标识。 */
  dbId: string
  /** 按所属空间定位数据表的名称。 */
  tableName: string
  /** 定位要预览的数据库表。 */
  tblid: string
  /** 预览请求的页序号。 */
  pageIndex?: number
  /** 每次预览载入的记录数。 */
  pageSize?: number
}>

/** 视图预览的数据库键、视图名及分页参数，不借用表预览的登记表键。 */
export type DatabaseCatalogViewPreviewParams = Readonly<{
  /** 当前资源所属的数据库标识。 */
  dbId: string
  /** 要读取的数据库视图名称。 */
  viewName: string
  /** 预览请求的页序号。 */
  pageIndex?: number
  /** 每次预览载入的记录数。 */
  pageSize?: number
}>

type PreviewFieldWire = Readonly<{
  Name: string
  Description: string
  FieldType: string
  IsOutput: true
  AsName: string
  IsPKey: boolean
  Order: number
}>

type PreviewPage = Readonly<{items: SparkData.DataRow[]; total: number; primaryKey: string | null; columns?: readonly SparkData.DataColumn[] }>

function parseGetDataPage(response: unknown): PreviewPage {
  if (!isRecord(response)) throw new Error('物理表预览响应格式无效')
  const code = response['Code']
  if (typeof code !== 'number') throw new LowcodeApiError(0, 'lowcode 响应缺少数字 Code')
  if (code !== 200) {
    const message = response['Message']
    throw new LowcodeApiError(code, typeof message === 'string' && message.trim() !== '' ? message : 'lowcode 请求失败')
  }
  const envelope = response['Result']
  if (!isRecord(envelope)) throw new Error('物理表预览结果无效')
  const data = envelope['data']
  if (!isRecord(data)) throw new Error('物理表预览数据块无效')
  const items = data['Items'], total = data['Count'], primaryKey = envelope['primaryKeyField']
  if (!Array.isArray(items) || !items.every(isRecord)) throw new Error('预览 Items 必须是记录数组')
  if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0 || total < items.length) throw new Error('预览缺少有效的服务端总数')
  if (primaryKey !== null && (typeof primaryKey !== 'string' || !primaryKey.trim())) throw new Error('预览缺少正式来源键声明')
  return {items: items.map(row => ({...row})), total, primaryKey}
}

function isPrimaryKey(value: unknown): boolean {
  return value === 1 || value === '1' || value === true
}

type PreviewSource = Readonly<{fields: PreviewFieldWire[]; assertCurrent: () => void}>

/** 只复用本次完整可读的字段目录。别名是服务输出列，原名称保留给物理查询。 */
function captureTableFields(dataSet: SparkData.DataSet, tblid: string): PreviewSource {
  const view = dataSet.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_TABLE_VIEW)
  if (!view?.isCompleteResult()) throw new Error('物理表字段目录未读全')
  const checkResult = view.captureReadResult()
  const checks: Array<() => void> = []
  const names = new Set<string>(), outputs = new Set<string>()
  const fields = view.rows.map((row, index) => {
    checks.push(view.captureReadRow(row, ['tblid', 'enname', 'cnname', 'DataTypeName', 'AsName', 'IsPKey']))
    const name = scalar(row['enname']), output = scalar(row['AsName']) || name
    if (scalar(row['tblid']) !== tblid || !name || names.has(name) || outputs.has(output)
      || output === '_pk' || output.startsWith('lingma_')) throw new Error('物理表字段归属或输出名称不明确')
    names.add(name)
    outputs.add(output)
    return {Name: name, Description: scalar(row['cnname']), FieldType: scalar(row['DataTypeName']) || 'varchar',
      IsOutput: true as const, AsName: output, IsPKey: isPrimaryKey(row['IsPKey']), Order: index + 1}
  })
  return {fields, assertCurrent: () => {checkResult(); for (const check of checks) check()}}
}

function capturePreviewSource(binding: PreviewBinding): PreviewSource {
  const {dataSet, inputRow, kind} = binding
  const databases = dataSet.getView(DATABASE_CATALOG_DB_MODEL)
  const objects = dataSet.getView(kind === 'table' ? DATABASE_CATALOG_TABLE_MODEL : DATABASE_CATALOG_VIEW_MODEL)
  // 独立只读命令可不装配目录，不能借用其他视图的字段。
  if (!binding.catalogBound && !databases && !objects && !dataSet.getTable(DATABASE_CATALOG_FIELD_MODEL)) return {fields: [], assertCurrent: binding.guard}
  const db = scalar(inputRow['dbId']), name = scalar(inputRow[kind === 'table' ? 'tableName' : 'viewName'])
  const nameField = kind === 'table' ? 'tblname' : 'vewname'
  const database = databases?.rows.find(row => databases.getPkKey(row) === db)
  if (!databases || !database || !objects?.isCompleteResult()) throw new Error('数据库或对象目录未完整读取')
  const checkDb = databases.captureReadRow(database, ['serverId', 'SchemaName'])
  const matches = objects.rows.filter(row => {
    if (objects.fieldAccess(row, 'dbid').read !== 'visible' || objects.fieldAccess(row, nameField).read !== 'visible') {
      throw new Error('对象目录归属或名称不可读')
    }
    return row['dbid'] === db && row[nameField] === name
  })
  const row = matches[0], id = row && objects.getPkKey(row)
  if (!row || matches.length !== 1 || typeof id !== 'string' || !id || kind === 'table' && id !== inputRow['tblid']) throw new Error('原目录键与数据库或对象名称不匹配')
  const schema = kind === 'table' ? 'schemaName' : 'SchemaName'
  const checkRow = objects.captureReadRow(row, ['dbid', nameField, schema])
  if (scalar(row[schema]) !== scalar(database['SchemaName'])) throw new Error('物理对象与数据库的 schema 不匹配')
  const projection = kind === 'table' ? captureTableFields(dataSet, id) : undefined
  const assertCurrent = () => {
    checkDb()
    checkRow()
    const dbKeys = databases.getSelectedValues(), keys = objects.getSelectedValues()
    if (dbKeys.length !== 1 || dbKeys[0] !== db || keys.length !== 1 || keys[0] !== id) throw new Error('预览来源选择已变化')
    projection?.assertCurrent()
  }
  assertCurrent()
  return {fields: projection?.fields ?? [], assertCurrent}
}

/** 预览字段的取值名称和展示标签，不能据此推定来源主键或写许可。 */
export type DatabaseCatalogPreviewColumn = Readonly<{
  /** 供目录定位或展示的资源名称。 */
  name: string;
  /** 展示给使用者的名称，独立于关联键。 */
  label: string
}>

/** 目录加载期间不展示上次字段，正式预览由同一字段检查报告失败原因。 */
export function databaseCatalogPreviewColumns(dataSet: SparkData.DataSet, tblid: string): DatabaseCatalogPreviewColumn[] {
  try {
    return captureTableFields(dataSet, tblid.trim()).fields.map(field => ({name: field.AsName, label: field.Description || field.AsName}))
  } catch {return []}
}

export function applyDatabaseCatalogPreviewColumns(view: SparkData.DataView, columns: readonly DatabaseCatalogPreviewColumn[]): void {
  const dataSet = view.dataSet
  if (!dataSet) throw new Error('PREVIEW_BINDING_IDENTITY: 预览实例已释放')
  const binding = [...(previewBindings.get(dataSet)?.values() ?? [])].find(item => item.view === view)
  if (!binding) throw new Error('PREVIEW_BINDING_IDENTITY: 字段定义不属于本次预览')
  assertPreviewBinding(binding)
  const table = view.dataTable
  if (!table || columns.length === 0) return
  table.addColumns(columns.map(column => ({name: column.name, type: 'string' as const, label: column.label})))
}

type ReadonlyQueryResultInput = Readonly<{view: SparkData.DataView; page: PreviewPage; guard: SparkData.DataSetCommandScopeGuard}>

function readonlyQueryResult(input: ReadonlyQueryResultInput) {
  input.guard()
  const {items, total, primaryKey} = input.page
  const values = primaryKey === null ? [] : items.map(row => row[primaryKey])
  const validKeys = values.every(value => typeof value === 'string' ? value.trim() !== '' : Number.isSafeInteger(value))
  const names = new Set(items.flatMap(row => Object.keys(row).filter(name => name !== '_pk' && !name.startsWith('lingma_'))))
  const key = primaryKey !== null && names.has(primaryKey)
    && total === items.length && total > 0 && validKeys && new Set(values.map(String)).size === total ? primaryKey : ''
  const metadata = [...(input.page.columns ?? []), ...(input.view.dataTable?.columns ?? [])]
  const columns: SparkData.DataColumn[] = [...names].map(name => ({name, type: 'string', label: metadata.find(column => column.name === name)?.label ?? name}))
  const fields = new Set(columns.map(column => column.name))
  const {rows: outputRows, output} = SparkData.DataViewLocalQuery.select({rows: [...items], fields,
    primaryKeys: key ? [key] : [], params: {page: 1, allPages: true, treeMode: 'flat'}})
  const rowKey = (row: Readonly<SparkData.DataRow>) => {
    const value = key ? row[key] : undefined
    return (typeof value === 'string' || typeof value === 'number') && String(value).trim() !== '' ? String(value) : undefined
  }
  const keys = new Set(outputRows.map(rowKey).filter(value => value !== undefined))
  const allowed = (value: unknown, field: string) => typeof value === 'string' && keys.has(value) && output.has(field)
  return {
    rows: outputRows, total, countReported: true, columns, resultPrimaryKey: key, reportedPrimaryKey: primaryKey ?? undefined,
    rowKey, assertIdentity: () => input.guard(),
    fieldAccess: (value: unknown, field: string) => ({read: allowed(value, field) ? 'visible' as const : 'invisible' as const,
      write: 'denied' as const, component: allowed(value, field) ? 'readonly' as const : 'hidden' as const,
      required: false, writeMode: 'readonly' as const}),
    readFieldAccess: (row: SparkData.DataRow, field: string) => outputRows.includes(row) && output.has(field) ? 'visible' as const : 'invisible' as const,
    addActionState: () => 'hidden' as const, editActionState: () => 'hidden' as const, deleteActionState: () => 'hidden' as const,
    createChildActionState: () => 'hidden' as const,
    viewActionState: (value: unknown, available = true) => typeof value === 'string' && keys.has(value) ? available ? 'enabled' as const : 'disabled' as const : 'hidden' as const,
  }
}

type FetchPhysicalPreviewPageInput = Readonly<{
  http: HttpClientBase
  source: PreviewSource
  dataSet: SparkData.DataSet
  input: DatabaseCatalogPreviewParams
  pageIndex: number
  pageSize: number
}>

async function fetchPhysicalPreviewPage(fetch: FetchPhysicalPreviewPageInput): Promise<PreviewPage> {
  const {http, dataSet, input, pageIndex, pageSize} = fetch
  const dbId = input.dbId.trim()
  const tableName = input.tableName.trim()
  if (!dbId || !tableName) throw new Error('缺少数据库或表名，无法预览数据')
  const scenarioId = dataSet.scenarioId?.trim()
  if (!scenarioId) throw new Error('缺少数据空间身份，无法预览物理表')
  const fields = fetch.source.fields, keys = fields.filter(field => field.IsPKey)
  const primaryKey = keys.length === 1 ? keys[0]?.Name : undefined
  const payload = {
    Table: [{
      Name: tableName,
      Type: '数据库表',
      DbName: dbId,
      DbId: dbId,
      OutputType: 'Table',
      ...(primaryKey === undefined ? {} : {PrimaryKeyFields: primaryKey}),
      Filter: null,
      Fields: fields,
    }],
    PageParam: {index: pageIndex, size: pageSize},
  }
  const page = await postPhysicalPreview(http, payload, fetch.source)
  const outputs = new Set(fields.map(field => field.AsName))
  const items = !outputs.size ? page.items : page.items.map(row => Object.fromEntries(Object.entries(row).filter(([name]) => outputs.has(name))))
  return {...page, items, columns: fields.map(field => ({name: field.AsName, label: field.Description || field.AsName, type: 'string'}))}
}

type PhysicalPreviewDescriptor = Readonly<{
  Name: string
  Type: string
  DbName: string
  DbId: string
  OutputType: string
  PrimaryKeyFields?: string
  Filter: null
  Fields: readonly PreviewFieldWire[]
}>

type PhysicalPreviewRequest = Readonly<{
  Table: readonly PhysicalPreviewDescriptor[]
  PageParam: Readonly<{index: number; size: number}>
}>

/** 消费正式公开查询结果；拒绝保持原错误，不从文案推导另一种查询授权。 */
async function postPhysicalPreview(http: HttpClientBase, payload: PhysicalPreviewRequest, source: PreviewSource): Promise<PreviewPage> {
  return parseGetDataPage(await http.post<unknown>('/api/DataOperation/GetData', payload, {onTransportAttempt: started => {if (started) source.assertCurrent()}}))
}

type FetchViewPreviewPageInput = Readonly<{
  http: HttpClientBase
  source: PreviewSource
  dataSet: SparkData.DataSet
  input: DatabaseCatalogViewPreviewParams
  pageIndex: number
  pageSize: number
}>

async function fetchViewPreviewPage(fetch: FetchViewPreviewPageInput): Promise<PreviewPage> {
  const {http, dataSet, input, pageIndex, pageSize} = fetch
  const dbId = input.dbId.trim()
  const viewName = input.viewName.trim()
  if (!dbId || !viewName) throw new Error('缺少数据库或视图名，无法预览数据')
  const scenarioId = dataSet.scenarioId?.trim()
  if (!scenarioId) throw new Error('缺少数据空间身份，无法预览视图')
  const descriptor: Record<string, unknown> = {
    Name: viewName,
    Type: '数据库视图',
    DbName: dbId,
    DbId: dbId,
    OutputType: 'Table',
    Filter: null,
  }
  const response = await http.post<unknown>('/api/DataOperation/GetData', {
    Table: [descriptor],
    PageParam: {index: pageIndex, size: pageSize},
  }, {onTransportAttempt: started => {if (started) fetch.source.assertCurrent()}})
  return parseGetDataPage(response)
}

type PreviewKind = 'table' | 'view'
type PreviewBinding = {
  dataSet: SparkData.DataSet; kind: PreviewKind; scenarioId: string; guard: SparkData.DataSetCommandScopeGuard
  inputName: string; resultName: string; resourceId: string
  inputTable: NonNullable<ReturnType<SparkData.DataSet['getTable']>>; inputView: SparkData.DataView; inputRow: SparkData.DataRow
  resultTable: NonNullable<ReturnType<SparkData.DataSet['getTable']>>; view: SparkData.DataView
  catalogBound: boolean
  operation: number
  assertOwner: (view: SparkData.DataView) => void
}
const previewBindings = new WeakMap<SparkData.DataSet, Map<PreviewKind, PreviewBinding>>()

function previewSpec(kind: PreviewKind) {
  return kind === 'table'
    ? {inputName: DATABASE_TABLE_PREVIEW_INPUT_TABLE, resultName: DATABASE_TABLE_PREVIEW_RESULT_TABLE, resourceId: 'database-table-preview', fields: ['dbId', 'tableName', 'tblid']}
    : {inputName: DATABASE_VIEW_PREVIEW_INPUT_TABLE, resultName: DATABASE_VIEW_PREVIEW_RESULT_TABLE, resourceId: 'database-view-preview', fields: ['dbId', 'viewName']}
}

function assertPreviewBinding(binding: PreviewBinding, target: SparkData.DataView = binding.view): void {
  const {dataSet, inputName, resultName, inputTable, inputView, resultTable, view} = binding
  binding.guard()
  if (dataSet.destroyed || dataSet.scenarioId !== binding.scenarioId || inputView.destroyed || view.destroyed || target.destroyed
    || dataSet.getTable(inputName) !== inputTable || dataSet.getView(inputName, 'default') !== inputView
    || inputTable.rows[0] !== binding.inputRow || inputView.primaryKey !== 'commandId'
    || dataSet.getTable(resultName) !== resultTable || dataSet.getView(resultName, 'default') !== view
    || target.dataTable !== resultTable || dataSet.getView(resultName, target.viewId) !== target) {
    throw new Error('PREVIEW_BINDING_IDENTITY: 原预览输入或结果实例已失效')
  }
  SparkData.ensureDataSetStaticInputTable(dataSet, inputName, [{name: 'commandId', primary: true}, ...previewSpec(binding.kind).fields.map(name => ({name}))])
  SparkData.ensureDataSetResourceView({dataSet, tableName: resultName, resource: {resourceType: 'service-query', resourceId: binding.resourceId}, columns: [{name: 'rowid', primary: true}]})
  binding.assertOwner(target)
}

function requirePreviewBinding(dataSet: SparkData.DataSet, kind: PreviewKind, target?: SparkData.DataView): PreviewBinding {
  const binding = previewBindings.get(dataSet)?.get(kind)
  if (!binding || target && target !== binding.view) throw new Error('PREVIEW_BINDING_IDENTITY: 预览未装配或结果属于其他实例')
  assertPreviewBinding(binding)
  return binding
}

function pageValue(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`预览${label}须为正整数`)
  return value
}

function writePreviewInput(options: Readonly<{dataSet: SparkData.DataSet; kind: PreviewKind; params: DatabaseCatalogPreviewParams | DatabaseCatalogViewPreviewParams}>): PreviewBinding {
  const {dataSet, kind, params} = options, binding = requirePreviewBinding(dataSet, kind)
  binding.view.assertResultReplacementAllowed()
  binding.inputView.assertResultReplacementAllowed()
  const name = kind === 'table' ? 'tableName' in params ? params.tableName.trim() : '' : 'viewName' in params ? params.viewName.trim() : ''
  const dbId = params.dbId.trim()
  if (!dbId || !name) throw new Error('缺少数据库或对象名称，无法预览数据')
  const pageSize = pageValue(params.pageSize ?? binding.view.pageSize, '页大小')
  const page = pageValue(params.pageIndex ?? (params.pageSize !== undefined ? 1 : binding.view.page), '页码')
  const targetField = kind === 'table' ? 'tableName' : 'viewName'
  const tblid = kind === 'table' && 'tblid' in params ? params.tblid.trim() : ''
  if (scalar(binding.inputRow['dbId']) !== dbId || scalar(binding.inputRow[targetField]) !== name
    || kind === 'table' && scalar(binding.inputRow['tblid']) !== tblid) binding.operation++
  binding.inputRow['dbId'] = dbId
  binding.inputRow[kind === 'table' ? 'tableName' : 'viewName'] = name
  if (kind === 'table' && 'tblid' in params) binding.inputRow['tblid'] = params.tblid.trim()
  binding.view.configure({page, pageSize})
  return binding
}

async function refreshPreview(options: Readonly<{dataSet: SparkData.DataSet; view: SparkData.DataView; kind: PreviewKind; params: DatabaseCatalogPreviewParams | DatabaseCatalogViewPreviewParams}>): Promise<void> {
  const {dataSet, view, kind, params} = options
  requirePreviewBinding(dataSet, kind, view)
  const binding = writePreviewInput({dataSet, kind, params}), operation = binding.operation
  const page = view.page, pageSize = view.pageSize
  // 只读预览允许新翻页接管在途查询。先撤销旧读取，再按本次刷新回执判定结果。
  if (view.requestState === SparkData.RequestState.Loading || view.requestState === SparkData.RequestState.Preparing) view.resetState()
  const result = await view.requestRefresh({defer: false})
  if (result.refreshStatus === 'invalidated' || operation !== binding.operation || view.page !== page || view.pageSize !== pageSize || view.requestState === SparkData.RequestState.Loading) throw new PreviewSupersededError('PREVIEW_REQUEST_SUPERSEDED: 预览请求已被替代')
  if (view.loadingError) throw view.loadingError
  if (!result.success || result.refreshStatus !== 'read') throw new Error(result.message)
  if (view.requestState !== SparkData.RequestState.Loaded) throw new PreviewSupersededError('PREVIEW_REQUEST_SUPERSEDED: 预览请求已被替代')
  assertPreviewBinding(binding)
}

async function queryPreview(options: Readonly<{
  binding: PreviewBinding; target: SparkData.DataView; http: HttpClientBase; params: Parameters<Parameters<SparkData.DataView['bindQueryExecutor']>[0]['executeQuery']>[1]
}>) {
  const {binding, target, http, params} = options
  assertPreviewBinding(binding, target)
  const captured = capturePreviewSource(binding)
  const operation = binding.operation, row = binding.inputRow, id = row['commandId']
  const fields = previewSpec(binding.kind).fields
  const values = fields.map(field => scalar(row[field]))
  const configuredPage = target.page, configuredSize = target.pageSize
  const pageIndex = pageValue(params.page ?? configuredPage, '页码'), pageSize = pageValue(params.pageSize ?? configuredSize, '页大小')
  const assertCurrent = (): void => {
    assertPreviewBinding(binding, target)
    captured.assertCurrent()
    if (binding.operation !== operation || row['commandId'] !== id
      || target.page !== configuredPage || target.pageSize !== configuredSize || fields.some((field, index) => scalar(row[field]) !== values[index])) {
      throw new PreviewSupersededError('PREVIEW_REQUEST_SUPERSEDED: 预览查询输入或页码已变化')
    }
  }
  const source = {fields: captured.fields, assertCurrent}
  const page = binding.kind === 'table'
    ? await fetchPhysicalPreviewPage({http, source, dataSet: binding.dataSet, input: {dbId: scalar(row['dbId']), tableName: scalar(row['tableName']), tblid: scalar(row['tblid'])}, pageIndex, pageSize})
    : await fetchViewPreviewPage({http, source, dataSet: binding.dataSet, input: {dbId: scalar(row['dbId']), viewName: scalar(row['viewName'])}, pageIndex, pageSize})
  assertCurrent()
  const offset = (pageIndex - 1) * pageSize
  const expected = Math.min(pageSize, Math.max(0, page.total - offset))
  if (page.items.length !== expected) throw new Error('预览分页与服务端总数、页码或页大小不一致')
  return readonlyQueryResult({view: target, page, guard: assertCurrent})
}

function attachPreview(options: Readonly<{dataSet: SparkData.DataSet; http: HttpClientBase; guard: SparkData.DataSetCommandScopeGuard; kind: PreviewKind}>): void {
  const {dataSet, http, guard, kind} = options, spec = previewSpec(kind)
  const previous = previewBindings.get(dataSet)?.get(kind)
  const released = previous?.inputView.destroyed === true && previous.view.destroyed
    && dataSet.getTable(previous.inputName) !== previous.inputTable && dataSet.getTable(previous.resultName) !== previous.resultTable
  if (previous && !released) {assertPreviewBinding(previous); return}
  if (dataSet.destroyed || !dataSet.scenarioId?.trim()) throw new Error('PREVIEW_BINDING_IDENTITY: 预览需要存活的明确数据空间')
  guard()
  const columns = [{name: 'commandId', primary: true}, ...spec.fields.map(name => ({name}))]
  const existingInput = dataSet.getTable(spec.inputName)
  if (existingInput) {
    SparkData.ensureDataSetStaticInputTable(dataSet, spec.inputName, columns)
    const current = dataSet.getView(spec.inputName, 'default'), row = existingInput.rows[0]
    if (current?.destroyed !== false || current.primaryKey !== 'commandId' || existingInput.rows.length > 1
      || row && (typeof row['commandId'] !== 'string' || !row['commandId'].trim())) throw new Error('PREVIEW_BINDING_IDENTITY: 预览输入无效')
  }
  const resource = {resourceType: 'service-query', resourceId: spec.resourceId}
  const executor: Parameters<SparkData.DataView['bindQueryExecutor']>[0] = {
    localAggregates: false, queryColumns: target => target.dataTable?.columns ?? [],
    executeQuery: (target, params) => queryPreview({binding, target, http, params}),
  }
  const existing = dataSet.getTable(spec.resultName) ? SparkData.ensureDataSetResourceView({dataSet, tableName: spec.resultName,
    resource: {resourceType: 'service-query', resourceId: spec.resourceId}, columns: [{name: 'rowid', primary: true}]}) : undefined
  if (existing) {
    if (existing.destroyed || existing.primaryKey !== 'rowid') throw new Error('PREVIEW_BINDING_IDENTITY: 预览结果定义无效')
    existing.assertCanBindQueryExecutor(executor, {resource})
  }
  SparkData.ensureDataSetStaticInputTable(dataSet, spec.inputName, columns)
  const inputTable = dataSet.getTable(spec.inputName), inputView = dataSet.getView(spec.inputName, 'default')
  if (!inputTable || !inputView) throw new Error('预览输入装配失败')
  const view = existing ?? SparkData.ensureDataSetResourceView({dataSet, tableName: spec.resultName,
    resource: {resourceType: 'service-query', resourceId: spec.resourceId}, columns: [{name: 'rowid', primary: true}]})
  const resultTable = dataSet.getTable(spec.resultName)
  if (!resultTable) throw new Error('预览结果装配失败')
  if (!inputTable.rows.length) inputTable.addRows([Object.fromEntries(columns.map(column => [column.name, column.name === 'commandId' ? 'default' : '']))])
  const inputRow = inputTable.rows[0]
  if (!inputRow) throw new Error('预览输入行缺失')
  inputView.commitMode = 'staged'
  const binding: PreviewBinding = {dataSet, kind, scenarioId: dataSet.scenarioId, guard, ...spec, inputTable, inputView, inputRow,
    catalogBound: !!dataSet.getTable(DATABASE_CATALOG_DB_MODEL) || !!dataSet.getTable(DATABASE_CATALOG_FIELD_MODEL),
    resultTable, view, operation: 0, assertOwner: target => target.assertCanBindQueryExecutor(executor, {resource})}
  view.bindQueryExecutor(executor, {resource})
  const registry = previewBindings.get(dataSet) ?? new Map<PreviewKind, PreviewBinding>()
  registry.set(kind, binding); previewBindings.set(dataSet, registry)
}

function hasPreview(dataSet: SparkData.DataSet, kind: PreviewKind): boolean {
  try {requirePreviewBinding(dataSet, kind); return true} catch {return false}
}
export function databaseCatalogHasTablePreview(dataSet: SparkData.DataSet): boolean {return hasPreview(dataSet, 'table')}
export function databaseCatalogHasViewPreview(dataSet: SparkData.DataSet): boolean {return hasPreview(dataSet, 'view')}
export function requireDatabaseCatalogPreviewView(dataSet: SparkData.DataSet): SparkData.DataView {return requirePreviewBinding(dataSet, 'table').view}
export function requireDatabaseCatalogViewPreviewView(dataSet: SparkData.DataSet): SparkData.DataView {return requirePreviewBinding(dataSet, 'view').view}
export function databaseCatalogPreviewWriteInput(dataSet: SparkData.DataSet, params: DatabaseCatalogPreviewParams): void {writePreviewInput({dataSet, kind: 'table', params})}
export function databaseCatalogViewPreviewWriteInput(dataSet: SparkData.DataSet, params: DatabaseCatalogViewPreviewParams): void {writePreviewInput({dataSet, kind: 'view', params})}
export function databaseCatalogPreviewRefresh(dataSet: SparkData.DataSet, view: SparkData.DataView, params: DatabaseCatalogPreviewParams): Promise<void> {return refreshPreview({dataSet, view, kind: 'table', params})}
export function databaseCatalogViewPreviewRefresh(dataSet: SparkData.DataSet, view: SparkData.DataView, params: DatabaseCatalogViewPreviewParams): Promise<void> {return refreshPreview({dataSet, view, kind: 'view', params})}
/** 幂等装配公开分页预览；无查询旁路，运行实例释放后才可重新装配。 */
export function attachDatabaseCatalogTablePreviewView(dataSet: SparkData.DataSet, http: HttpClientBase, guard: SparkData.DataSetCommandScopeGuard): void {attachPreview({dataSet, http, guard, kind: 'table'})}
export function attachDatabaseCatalogViewPreviewView(dataSet: SparkData.DataSet, http: HttpClientBase, guard: SparkData.DataSetCommandScopeGuard): void {attachPreview({dataSet, http, guard, kind: 'view'})}

/** 另一笔预览已接管显示，旧请求不得清空新结果或替它提示失败。 */
export class PreviewSupersededError extends Error {}
