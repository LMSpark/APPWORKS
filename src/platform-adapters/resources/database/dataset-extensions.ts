/**
 * @module app:lowcode/resources/database/dataset-extensions
 * 职责：在数据库专题数据集上绑定目录查询、登记、同步和连接测试命令视图。
 * 边界：由目录和服务器装配器注入传输与范围检查，页面通过原视图发起操作。
 * AI用途：按命令区分输入表、只读结果、写入回执以及原目标的恢复核验。
 */
import * as SparkData from '@spark-appworks/spark-data'
import {isRecord, type HttpClientBase} from '@spark-appworks/spark-utils'
import {scalar} from './database-shared'

/** 命令表列声明沿用 SPARK Data 列合同，描述输入和结果的字段。 */
type DataColumn = SparkData.DataColumn
type DataRow = SparkData.DataRow
/** 宿主提供的命令执行范围检查，原调用失效时中止后续操作。 */
type DataSetCommandScopeGuard = SparkData.DataSetCommandScopeGuard

/** 命令装配共用的原数据集、传输客户端与执行范围检查。 */
type DatabaseCommandAttachInput = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: SparkData.DataSet
  /** 供资源适配器使用的请求客户端，执行域由宿主提供。 */
  http: HttpClientBase
  /** 继续访问前核对原执行域。 */
  assertScope: DataSetCommandScopeGuard
}>

const catalogInputColumns = [
  {name: 'commandId', primary: true}, {name: 'serverId'}, {name: 'dbId'}, {name: 'addDefaultFields'}, {name: 'batchId'},
  {name: 'copySourceTableId'}, {name: 'copySourceDbId'}, {name: 'copySourceLabel'},
  {name: 'copyTableId'}, {name: 'copyTableName'}, {name: 'copyTableDesc'},
] as const

type CatalogInputIdentity = Readonly<{name: string; table: SparkData.DataTable; view: SparkData.DataView}>
type CatalogResultKind = 'databases' | 'tables' | 'views'
const catalogResultResources: Readonly<Record<CatalogResultKind, string>> = {
  databases: 'database-unregistered-names', tables: 'database-unregistered-tables', views: 'database-unregistered-views',
}
function catalogResultColumns(kind: CatalogResultKind): readonly SparkData.DataSetCommandColumnSpec[] {
  return [{name: 'name', primary: true}, ...(kind === 'databases' ? [] : [{name: kind === 'tables' ? 'tableComment' : 'viewComment', label: '来源说明'}]),
    ...(kind === 'tables' ? [{name: 'hasDefaultFields', type: 'int' as const, label: '来源默认字段标记'}] : [])]
}

function catalogDirectoryRows(kind: CatalogResultKind, response: unknown): DataRow[] {
  const invalid = () => new Error('CATALOG_DIRECTORY_RESPONSE: 未登记目录响应格式无效')
  if (!isRecord(response) || typeof response['Code'] !== 'number') throw invalid()
  if (response['Code'] !== 200) {
    const message = response['Message']
    throw new Error(typeof message === 'string' && message.trim() ? message : '查询未登记目录失败')
  }
  const items = response['Result']
  if (response['Type'] !== 'success' || !Array.isArray(items)) throw invalid()
  const names = new Set<string>()
  return items.map((item: unknown) => {
    const name = kind === 'databases' ? item : isRecord(item) ? item['table_name'] : undefined
    if (typeof name !== 'string' || !name.trim() || names.has(name)) throw invalid()
    if (name !== name.trim()) throw new Error('CATALOG_DIRECTORY_TARGET: 来源名称含首尾空白，当前消费链不能保证精确目标')
    names.add(name)
    if (kind === 'databases') return {name}
    if (!isRecord(item) || typeof item['table_comment'] !== 'string') throw invalid()
    if (kind === 'views') return {name, viewComment: item['table_comment']}
    const flag = item['hasDefaultFields']
    if (typeof flag !== 'number' || !Number.isInteger(flag) || flag < -2147483648 || flag > 2147483647) throw invalid()
    return {name, tableComment: item['table_comment'], hasDefaultFields: flag}
  })
}

const catalogInputInstances = new WeakMap<SparkData.DataTable, SparkData.DataView>()
const catalogResultBindings = new WeakMap<SparkData.DataView, Readonly<{
  input: CatalogInputIdentity; binding: SparkData.DataSetReadonlyCommandBinding
}>>()

function captureCatalogInput(dataSet: SparkData.DataSet, name: string): CatalogInputIdentity {
  SparkData.ensureDataSetStaticInputTable(dataSet, name, catalogInputColumns)
  const table = dataSet.getTable(name), view = dataSet.getView(name, 'default')
  if (!table || view?.destroyed !== false || view.primaryKey !== 'commandId') throw new Error('CATALOG_COMMAND_INPUT_IDENTITY: 目录命令输入视图或主键无效')
  const initialized = catalogInputInstances.get(table)
  if (initialized !== undefined && initialized !== view) throw new Error('CATALOG_COMMAND_INPUT_IDENTITY: 原目录命令输入视图已被替换')
  return {name, table, view}
}

function assertCatalogInput(dataSet: SparkData.DataSet, identity: CatalogInputIdentity): void {
  if (dataSet.destroyed || dataSet.getTable(identity.name) !== identity.table
    || dataSet.getView(identity.name, 'default') !== identity.view || identity.view.destroyed) {
    throw new Error('CATALOG_COMMAND_INPUT_IDENTITY: 原目录命令输入已失效')
  }
  captureCatalogInput(dataSet, identity.name)
}

/** 目录命令输入表及按需装配的未登记库名、表名和视图名结果表。 */
export type AttachCatalogCommandViewsInput = DatabaseCommandAttachInput & Readonly<{
  /** 本次目录读取所涉及的数据库表。 */
  tables: Readonly<{commandInput: string; unregisteredDbNames?: string; unregisteredTableNames?: string; unregisteredViewNames?: string}>
}>

export function attachCatalogCommandViews(input: AttachCatalogCommandViewsInput): void {
  const {dataSet, http, assertScope, tables} = input
  if (dataSet.destroyed || !dataSet.scenarioId?.trim()) throw new Error('CATALOG_COMMAND_IDENTITY: 目录命令需要存活且有明确场景的 DataSet')
  assertScope()
  const descriptors = ([
    {name: tables.unregisteredDbNames, kind: 'databases'},
    {name: tables.unregisteredTableNames, kind: 'tables'},
    {name: tables.unregisteredViewNames, kind: 'views'},
  ] as const).flatMap(item => item.name === undefined ? [] : [{name: item.name, kind: item.kind}])
  const names = [tables.commandInput, ...descriptors.map(item => item.name)]
  if (names.some(name => !name.trim() || name.includes('@')) || new Set(names).size !== names.length) {
    throw new Error('CATALOG_COMMAND_TABLE_NAMES: 输入及结果表名须非空、无 @ 且互不相同')
  }
  let capturedInput = dataSet.getTable(tables.commandInput) ? captureCatalogInput(dataSet, tables.commandInput) : undefined
  const requireInput = (): CatalogInputIdentity => {
    if (!capturedInput) throw new Error('CATALOG_COMMAND_INPUT_IDENTITY: 目录命令输入尚未装配')
    return capturedInput
  }
  const prepare = (view: SparkData.DataView, kind: CatalogResultKind): SparkData.DataSetReadonlyCommandBinding =>
    SparkData.prepareDataSetReadonlyCommandQuery(view, {
      resource: {resourceType: 'service-query', resourceId: catalogResultResources[kind]},
      guard: () => {assertScope(); assertCatalogInput(dataSet, requireInput())},
      captureQueryInputs: () => {
        const identity = requireInput(), row = identity.table.rows[0], field = kind === 'databases' ? 'serverId' : 'dbId'
        const id = scalar(row?.[field])
        return () => {
          if (identity.table.rows[0] !== row || scalar(row?.[field]) !== id) {
            throw new Error('CATALOG_COMMAND_INPUT_CHANGED: 本次目录查询目标已切换')
          }
        }
      },
      queryColumns: target => target.dataTable?.columns.filter(column => catalogResultColumns(kind).some(source => source.name === column.name)) ?? [],
      loadRows: async () => {
        const row = requireInput().table.rows[0]
        const id = scalar(row?.[kind === 'databases' ? 'serverId' : 'dbId'])
        if (!id) throw new Error(kind === 'databases' ? '查询未登记数据库缺少服务器 ID' : '查询未登记对象缺少数据库 ID')
        let response: unknown
        if (kind === 'databases') response = await http.get<unknown>(`/api/Db/getUnregisteredDb/${encodeURIComponent(id)}`)
        else if (kind === 'tables') response = await http.get<unknown>(`/api/Db/getUnregisteredTable/${encodeURIComponent(id)}`)
        else response = await http.get<unknown>(`/api/View/getUnregisteredView/${encodeURIComponent(id)}`)
        return catalogDirectoryRows(kind, response)
      },
    })
  const plans = descriptors.map(descriptor => {
    if (!dataSet.getTable(descriptor.name)) return {...descriptor, view: undefined, binding: undefined}
    const view = SparkData.ensureDataSetResourceView({dataSet, tableName: descriptor.name,
      resource: {resourceType: 'service-query', resourceId: catalogResultResources[descriptor.kind]}, columns: catalogResultColumns(descriptor.kind)})
    if (view.primaryKey !== 'name') throw new Error('CATALOG_COMMAND_RESULT_IDENTITY: 目录命令结果必须以 name 为主键')
    const original = catalogResultBindings.get(view)
    if (original !== undefined) {
      if (capturedInput === undefined) throw new Error('CATALOG_COMMAND_INPUT_IDENTITY: 原目录命令输入已缺失')
      if (original.input.name !== capturedInput.name || original.input.table !== capturedInput.table || original.input.view !== capturedInput.view) {
        throw new Error('CATALOG_COMMAND_INPUT_IDENTITY: 结果视图不能改绑目录命令输入')
      }
    }
    const binding = original?.binding ?? prepare(view, descriptor.kind)
    binding.assertCanBind()
    return {...descriptor, view, binding}
  })
  // 所有调用前可判定的冲突已预检；不承诺回调异常的跨表回滚。
  capturedInput ??= captureCatalogInput(dataSet, tables.commandInput)
  const identity = capturedInput
  if (!catalogInputInstances.has(identity.table)) {
    if (identity.table.rows.length === 0) identity.table.addRows([{commandId: 'default', serverId: '', dbId: '', addDefaultFields: '1', batchId: crypto.randomUUID()}])
    else if (identity.table.rows[0] && !scalar(identity.table.rows[0]['batchId'])) identity.table.rows[0]['batchId'] = crypto.randomUUID()
    identity.view.commitMode = 'staged'
    if (identity.table.rows[0]) identity.view.setCurrentRow(identity.table.rows[0])
    catalogInputInstances.set(identity.table, identity.view)
  }
  for (const plan of plans) {
    const view = plan.view ?? SparkData.ensureDataSetResourceView({dataSet, tableName: plan.name,
      resource: {resourceType: 'service-query', resourceId: catalogResultResources[plan.kind]}, columns: catalogResultColumns(plan.kind)})
    const binding = plan.binding ?? prepare(view, plan.kind)
    if (!catalogResultBindings.has(view)) view.queryConfig = {...view.queryConfig, pagination: view.queryConfig.pagination ?? 'none'}
    binding.bind()
    catalogResultBindings.set(view, {input: identity, binding})
  }
}

/** 当前服务实现的逐项成功回执：精确名称键和值，不接受参考文档中的其它猜测形态。 */
type RegistrationReceiptOptions = Readonly<{
  response: unknown
  objectName: string
  fallback: string
  alreadyValue: string
  missingValue: string
}>

/** 一项只派发一次。进入传输后未取得可解析回执时，不能把超时或解析异常当成未执行。 */
async function postRegistration(input: DatabaseCommandAttachInput, url: string, item: DataRow): Promise<unknown> {
  let dispatched: boolean | undefined
  try {
    return await input.http.post<unknown>(url, [item], {
      retry: 0,
      onTransportAttempt: started => {
        if (started) input.assertScope()
        dispatched = started
      },
    })
  } catch (error) {
    if (dispatched === false) throw error
    throw new DatabaseCommandCompletionUnknown(`注册尚无正式完成回执，结果仍未知：${error instanceof Error ? error.message : String(error)}`)
  }
}

function requireRegistrationReceipt(options: RegistrationReceiptOptions): 'created' | 'already' {
  const {response, objectName, fallback, alreadyValue, missingValue} = options
  if (!isRecord(response) || !('Code' in response)) {
    throw new DatabaseCommandCompletionUnknown(`${fallback}：服务未返回可核验的逐项回执`)
  }
  const code = response['Code']
  if (code !== 0 && code !== 200) {
    throw new DatabaseCommandCompletionUnknown(scalar(response['Message']) || scalar(response['Msg']) || `${fallback}（${scalar(response['Code'])}），结果仍未知`)
  }
  const result = response['Result']
  if (!isRecord(result) || !Object.hasOwn(result, objectName)) throw new DatabaseCommandCompletionUnknown(`${fallback}：缺少精确对象成功回执，结果仍未知`)
  if (result[objectName] === '注册成功') return 'created'
  if (result[objectName] === alreadyValue) return 'already'
  const diagnostic = scalar(result[objectName])
  if (diagnostic === missingValue) throw new Error(`${fallback}：${missingValue}`)
  throw new DatabaseCommandCompletionUnknown(diagnostic
    ? `${fallback}：${diagnostic}；未取得精确成功回执，结果仍未知`
    : `${fallback}：缺少精确对象成功回执，结果仍未知`)
}

/** 命令完成证据不足、连接中断、超时或服务端5xx均不能据此判定原提交未生效。 */
function isDatabaseCommandUnconfirmed(error: unknown): boolean {
  if (error instanceof DatabaseCommandCompletionUnknown) return true
  if (!(error instanceof Error) || error.name !== 'RequestError' || !('status' in error)) return false
  const status = Number(error.status)
  return status === 0 || status >= 500
}

class DatabaseCommandCompletionUnknown extends Error {
  constructor(message: string) {super(message); this.name = 'DatabaseCommandCompletionUnknown'}
}

/** A precise already-registered receipt proves this true option was refused before field completion. */
export class RegistrationDefaultFieldsNotAppliedError extends Error {
  /** 保留已登记对象未补默认字段的明确拒绝原因，供调用方区别于结果未知。 */
  constructor(message: string) {super(message); this.name = 'RegistrationDefaultFieldsNotAppliedError'}
}

type VerifyRegisteredObjectOptions = Readonly<{
  dataSet: SparkData.DataSet
  modelName: string
  nameField: 'tblname' | 'vewname'
  dbid: string
  objectName: string
  assertScope: DataSetCommandScopeGuard
}>

async function verifyRegisteredObject(options: VerifyRegisteredObjectOptions): Promise<void> {
  const {dataSet, modelName, nameField, dbid, objectName, assertScope} = options
  const filter = SparkData.DataViewFilter.group({logic: 'and', filters: [
    SparkData.DataViewFilter.condition({field: 'dbid', operator: 'eq', value: dbid}).toJSON(),
    SparkData.DataViewFilter.condition({field: nameField, operator: 'eq', value: objectName}).toJSON(),
  ]}).toJSON()
  await verifyRegistrationQuery({dataSet, modelName, filter, values: {dbid, [nameField]: objectName}, assertScope})
}

async function verifyRegistrationQuery(options: Readonly<{
  dataSet: SparkData.DataSet
  modelName: string
  filter: Parameters<SparkData.DataView['executeFilter']>[0]
  values: Readonly<Record<string, string>>
  expectedKey?: string
  assertScope: DataSetCommandScopeGuard
}>): Promise<DataRow> {
  const {dataSet, modelName, filter, values, expectedKey, assertScope} = options
  const view = dataSet.getView(modelName, 'registrationVerify')
  if (!view) throw new Error(`核验注册结果缺少正式视图 ${modelName}@registrationVerify`)
  const originalValidator = view.validateQueryResult
  let validationCount = 0
  let verifiedRow: DataRow | undefined
  const validateCurrent = async (result: Parameters<NonNullable<typeof view.validateQueryResult>>[0]): Promise<void> => {
    await originalValidator?.(result)
    assertScope()
    if (dataSet.getView(modelName, 'registrationVerify') !== view
      || JSON.stringify(view.filterExpression) !== JSON.stringify(filter)) {
      throw new DatabaseCommandCompletionUnknown('精确登记核验已过期，状态仍未知')
    }
    if (!result.countReported || result.total !== 1 || result.rows.length !== 1) {
      throw new DatabaseCommandCompletionUnknown(`精确登记核验未返回唯一且完整的服务端结果，状态仍未知（countReported=${String(result.countReported)}, total=${result.total}, rows=${result.rows.length}）`)
    }
    const row = result.rows[0]
    if (!row) throw new DatabaseCommandCompletionUnknown('精确登记核验结果为空，状态仍未知')
    const key = result.rowKey(row)
    if (typeof key !== 'string' || !key.trim() || (expectedKey !== undefined && key !== expectedKey)
      || Object.entries(values).some(([field, value]) => !Object.hasOwn(row, field)
        || (typeof row[field] !== 'string' && typeof row[field] !== 'number')
        || result.fieldAccess(key, field).read !== 'visible' || scalar(row[field]) !== value)) {
      throw new DatabaseCommandCompletionUnknown('精确登记核验字段不可读或身份不匹配，状态仍未知')
    }
    verifiedRow = Object.fromEntries(Object.keys(values).map(field => [field, scalar(row[field])]))
    validationCount += 1
  }
  const validator = (result: Parameters<NonNullable<typeof view.validateQueryResult>>[0]): void | Promise<void> => validateCurrent(result)
  view.validateQueryResult = validator
  try {
    await view.executeFilter(filter)
    assertScope()
    const queryError = view.loadingError
    if (queryError instanceof Error) throw queryError
    if (dataSet.getView(modelName, 'registrationVerify') !== view || view.requestState !== SparkData.RequestState.Loaded
      || validationCount === 0 || JSON.stringify(view.filterExpression) !== JSON.stringify(filter)) {
      throw new DatabaseCommandCompletionUnknown('精确登记核验未完成当前查询，状态仍未知')
    }
    if (view.rows.length !== 1 || !verifiedRow) throw new DatabaseCommandCompletionUnknown('精确登记核验没有唯一正式记录，状态仍未知')
    return verifiedRow
  } catch (error) {
    if (error instanceof DatabaseCommandCompletionUnknown) throw error
    throw new DatabaseCommandCompletionUnknown(`精确登记核验失败，状态仍未知：${error instanceof Error ? error.message : String(error)}`)
  } finally {
    if (view.validateQueryResult === validator) view.validateQueryResult = originalValidator
  }
}

/**
 * 注册服务器写命令视图：一行新增 = 一次 `/Db/registerServer`（后端测连、查重、写企业归属并加密密码）。
 * 结果未知时按前端生成的 rowid 重新读取服务器目录核验，不重放注册。
 */
export type AttachServerRegisterViewInput = DatabaseCommandAttachInput & Readonly<{
  /** 承载服务器登记数据的视图。 */
  register: string
  /** 用于选择目标资源的目录上下文。 */
  catalog: string
  /** 约束当前视图可用字段的列声明。 */
  columns: DataColumn[]
}>

export function attachServerRegisterView(input: AttachServerRegisterViewInput): void {
  const {dataSet, http, assertScope, register, catalog, columns} = input
  const options = {register, catalog, columns}
  const view = ensureDatabaseWriteCommandView({dataSet, tableName: options.register,
    resourceId: 'database-server-register', columns: options.columns})
  if (revalidateDatabaseCommandBinding(view)) return
  const fields = options.columns.filter(column => !column.isPrimaryKey).map(column => column.name)
  const assertBinding = SparkData.bindDataSetCommandSubmit(view, {
    resource: {resourceType: 'command', resourceId: 'database-server-register'},
    guard: assertScope,
    inputFields: fields,
    createKey: () => crypto.randomUUID().replaceAll('-', '').toUpperCase(),
    isUnconfirmed: isDatabaseCommandUnconfirmed,
    allowAbandonUnconfirmed: false,
    submit: async row => {
      const payload: Record<string, string> = {rowid: scalar(row['rowid'])}
      for (const field of fields) payload[field] = field === 'Type' ? scalar(row[field]).toUpperCase() : scalar(row[field])
      let response: unknown
      try {
        response = await http.post<unknown>('/api/Db/registerServer', payload)
      } catch (error) {
        throw new DatabaseCommandCompletionUnknown(`注册服务器未取得完成回执，结果仍未知：${error instanceof Error ? error.message : String(error)}`)
      }
      if (!isRecord(response) || response['Code'] !== 200 || response['Type'] !== 'success'
        || !isRecord(response['Result']) || response['Result']['rowid'] !== payload['rowid']) {
        throw new DatabaseCommandCompletionUnknown('DATABASE_SERVER_ACK_UNCONFIRMED: 注册服务器回执缺少原身份或成功证明，结果仍未知')
      }
      const returned = response['Result']
      if (fields.some(field => field !== 'Password' && Object.hasOwn(returned, field)
        && (typeof returned[field] !== 'string' || scalar(returned[field]) !== payload[field]))) {
        throw new DatabaseCommandCompletionUnknown('DATABASE_SERVER_ACK_UNCONFIRMED: 注册服务器回执与原提交冲突，结果仍未知')
      }
      const accepted: DataRow = {rowid: payload['rowid']}
      for (const field of fields) if (field !== 'Password' && Object.hasOwn(returned, field)) accepted[field] = scalar(returned[field])
      return accepted
    },
    verify: async row => {
      const rowid = scalar(row['rowid'])
      const values = {rowid, ...Object.fromEntries(fields.filter(field => field !== 'Password')
        .map(field => [field, field === 'Type' ? scalar(row[field]).toUpperCase() : scalar(row[field])]))}
      const filter = SparkData.DataViewFilter.condition({field: 'rowid', operator: 'eq', value: rowid}).toJSON()
      const found = await verifyRegistrationQuery({dataSet, modelName: options.catalog, filter, values, expectedKey: rowid, assertScope})
      return Object.fromEntries(Object.keys(values).map(field => [field, scalar(found[field])]))
    },
  })
  view.commitMode = 'staged'
  databaseWriteCommandBindings.set(view, assertBinding)
}

/**
 * 注册物理表写命令；默认字段完成须精确成功回执，正式目录回读不能代替默认字段执行证据。
 */
export type AttachTableRegisterCommandViewInput = DatabaseCommandAttachInput & Readonly<{
  /** 承载服务器登记数据的视图。 */
  register: string
  /** 目录查询绑定的正式模型。 */
  catalogModel: string
}>

export function attachTableRegisterCommandView(input: AttachTableRegisterCommandViewInput): void {
  const {dataSet, assertScope, register, catalogModel} = input
  const options = {register, catalogModel}
  const view = ensureDatabaseWriteCommandView({dataSet, tableName: options.register, resourceId: 'database-table-register', columns: [
    {name: 'rowid', type: 'string', isPrimaryKey: true, label: 'rowid'},
    {name: 'dbid', type: 'string', label: '数据库', required: true},
    {name: 'tableName', type: 'string', label: '表名', required: true},
    {name: 'tableComment', type: 'string', label: '表说明'},
    {name: 'addDefaultFields', type: 'string', label: '默认字段'},
    {name: 'batchKey', type: 'string', label: '批次'},
    {name: 'registrationDisposition', type: 'string', label: '命令处理状态'},
    {name: 'registrationStatus', type: 'string', label: '状态'},
  ]})
  if (revalidateDatabaseCommandBinding(view)) return
  const acknowledged = new WeakSet<SparkData.DataSetCommandRequestProof>()
  const assertBinding = SparkData.bindDataSetCommandSubmit(view, {
    resource: {resourceType: 'command', resourceId: 'database-table-register'},
    guard: assertScope,
    inputFields: ['dbid', 'tableName', 'tableComment', 'addDefaultFields', 'batchKey', 'registrationDisposition', 'registrationStatus'],
    createKey: () => crypto.randomUUID().replaceAll('-', '').toUpperCase(),
    isUnconfirmed: isDatabaseCommandUnconfirmed,
    submit: async (row, proof) => {
      const dbid = scalar(row['dbid'])
      const tableName = scalar(row['tableName'])
      if (!dbid || !tableName) throw new Error('注册表缺少数据库或表名')
      const addDefault = scalar(row['addDefaultFields']) === '1'
      const response = await postRegistration(input, `/api/Table/registerTable/${encodeURIComponent(dbid)}`, {
        table_name: tableName,
        table_comment: scalar(row['tableComment']),
        hasDefaultFields: addDefault ? 1 : 0,
      })
      const receipt = requireRegistrationReceipt({response, objectName: tableName, fallback: '注册表失败', alreadyValue: '表已注册', missingValue: '表不存在'})
      if (addDefault && receipt === 'already') {
        try {
          await verifyRegisteredObject({dataSet, modelName: options.catalogModel, nameField: 'tblname', dbid, objectName: tableName, assertScope})
        } catch (error) {
          const diagnostic = error instanceof Error ? error.message : String(error)
          throw new RegistrationDefaultFieldsNotAppliedError(`服务明确返回表已注册，本次默认字段补齐未执行；正式目录读回失败：${diagnostic}`)
        }
        throw new RegistrationDefaultFieldsNotAppliedError('服务明确返回表已注册，本次默认字段补齐未执行')
      }
      if (proof) acknowledged.add(proof)
      await verifyRegisteredObject({dataSet, modelName: options.catalogModel, nameField: 'tblname', dbid, objectName: tableName, assertScope})
      return {
        rowid: scalar(row['rowid']),
        dbid,
        tableName,
        tableComment: scalar(row['tableComment']),
        addDefaultFields: addDefault ? '1' : '0',
        batchKey: scalar(row['batchKey']),
        registrationStatus: '已确认',
      }
    },
    verify: async (row, proof) => {
      const dbid = scalar(row['dbid'])
      const tableName = scalar(row['tableName'])
      if (!proof || !acknowledged.has(proof)) {
        const operation = scalar(row['addDefaultFields']) === '1' ? '默认字段补齐' : '原表登记'
        throw new DatabaseCommandCompletionUnknown(`${operation}尚无正式完成回执，登记状态仍未知`)
      }
      await verifyRegisteredObject({dataSet, modelName: options.catalogModel, nameField: 'tblname', dbid, objectName: tableName, assertScope})
      return {...row, registrationStatus: '已确认'}
    },
  })
  view.commitMode = 'staged'
  databaseWriteCommandBindings.set(view, assertBinding)
}

/** 视图登记命令表及核对登记结果使用的目录模型。 */
export type AttachViewRegisterCommandViewInput = DatabaseCommandAttachInput & Readonly<{
  /** 承载服务器登记数据的视图。 */
  register: string
  /** 目录查询绑定的正式模型。 */
  catalogModel: string
}>

export function attachViewRegisterCommandView(input: AttachViewRegisterCommandViewInput): void {
  const {dataSet, assertScope, register, catalogModel} = input
  const options = {register, catalogModel}
  const view = ensureDatabaseWriteCommandView({dataSet, tableName: options.register, resourceId: 'database-view-register', columns: [
    {name: 'rowid', type: 'string', isPrimaryKey: true, label: 'rowid'},
    {name: 'dbid', type: 'string', label: '数据库', required: true},
    {name: 'viewName', type: 'string', label: '视图名', required: true},
    {name: 'viewComment', type: 'string', label: '视图说明'},
    {name: 'batchKey', type: 'string', label: '批次'},
    {name: 'registrationDisposition', type: 'string', label: '命令处理状态'},
    {name: 'registrationStatus', type: 'string', label: '状态'},
  ]})
  if (revalidateDatabaseCommandBinding(view)) return
  const acknowledged = new WeakSet<SparkData.DataSetCommandRequestProof>()
  const assertBinding = SparkData.bindDataSetCommandSubmit(view, {
    resource: {resourceType: 'command', resourceId: 'database-view-register'},
    guard: assertScope,
    inputFields: ['dbid', 'viewName', 'viewComment', 'batchKey', 'registrationDisposition', 'registrationStatus'],
    createKey: () => crypto.randomUUID().replaceAll('-', '').toUpperCase(),
    isUnconfirmed: isDatabaseCommandUnconfirmed,
    submit: async (row, proof) => {
      const dbid = scalar(row['dbid'])
      const viewName = scalar(row['viewName'])
      if (!dbid || !viewName) throw new Error('注册视图缺少数据库或视图名')
      const response = await postRegistration(input, `/api/View/registerView/${encodeURIComponent(dbid)}`, {
        table_name: viewName,
      })
      requireRegistrationReceipt({response, objectName: viewName, fallback: '注册视图失败', alreadyValue: '视图已注册', missingValue: '视图不存在'})
      if (proof) acknowledged.add(proof)
      await verifyRegisteredObject({dataSet, modelName: options.catalogModel, nameField: 'vewname', dbid, objectName: viewName, assertScope})
      return {rowid: scalar(row['rowid']), dbid, viewName, viewComment: scalar(row['viewComment']), batchKey: scalar(row['batchKey']), registrationStatus: '已确认'}
    },
    verify: async (row, proof) => {
      const dbid = scalar(row['dbid'])
      const viewName = scalar(row['viewName'])
      if (!proof || !acknowledged.has(proof)) throw new DatabaseCommandCompletionUnknown('原视图登记尚无正式完成回执，登记状态仍未知')
      await verifyRegisteredObject({dataSet, modelName: options.catalogModel, nameField: 'vewname', dbid, objectName: viewName, assertScope})
      return {...row, registrationStatus: '已确认'}
    },
  })
  view.commitMode = 'staged'
  databaseWriteCommandBindings.set(view, assertBinding)
}

/** 指定元数据同步命令表，执行范围由原数据集宿主检查。 */
export type AttachTableSyncMetaDataViewInput = DatabaseCommandAttachInput & Readonly<{
  /** 按当前来源刷新关联的登记内容。 */
  sync: string
}>

const databaseWriteCommandBindings = new WeakMap<SparkData.DataView, () => void>()

function revalidateDatabaseCommandBinding(view: SparkData.DataView): boolean {
  const assertBinding = databaseWriteCommandBindings.get(view)
  if (!assertBinding) return false
  assertBinding()
  return true
}

function ensureDatabaseWriteCommandView(input: Readonly<{
  dataSet: SparkData.DataSet; tableName: string; resourceId: string; columns: readonly DataColumn[]
}>): SparkData.DataView {
  const {dataSet, tableName, resourceId, columns} = input
  const primaryColumns = columns.filter(column => column.isPrimaryKey === true)
  if (primaryColumns.length !== 1 || primaryColumns[0]?.name !== 'rowid' || primaryColumns[0].type !== 'string') {
    throw new Error('DATABASE_COMMAND_PRIMARY_KEY_CONFLICT: 数据库写命令声明必须包含唯一字符串主键 rowid')
  }
  const view = SparkData.ensureDataSetResourceView({dataSet, tableName, resource: {resourceType: 'command', resourceId},
    columns: columns.map(({isPrimaryKey, ...column}) => ({...column, primary: isPrimaryKey === true}))})
  if (view.primaryKey !== 'rowid') throw new Error('DATABASE_COMMAND_PRIMARY_KEY_CONFLICT: 数据库写命令视图必须以 rowid 标识本次命令')
  return view
}

export function attachTableSyncMetaDataView(input: AttachTableSyncMetaDataViewInput): void {
  const {dataSet, http, assertScope, sync} = input
  const view = SparkData.ensureDataSetResourceView({dataSet, tableName: sync,
    resource: {resourceType: 'command', resourceId: 'database-table-sync-metadata'}, columns: [{name: 'rowid', primary: true, label: 'rowid'}, {name: 'dbid', label: '数据库'}, {name: 'tableid', label: '表'}]})
  if (view.primaryKey !== 'rowid') throw new Error('DATABASE_SYNC_PRIMARY_KEY_CONFLICT: 同步命令视图必须以 rowid 标识本次命令')
  if (revalidateDatabaseCommandBinding(view)) return
  const assertBinding = SparkData.bindDataSetCommandSubmit(view, {
    resource: {resourceType: 'command', resourceId: 'database-table-sync-metadata'},
    guard: assertScope,
    inputFields: ['dbid', 'tableid'],
    createKey: () => crypto.randomUUID().replaceAll('-', '').toUpperCase(),
    isUnconfirmed: isDatabaseCommandUnconfirmed,
    allowAbandonUnconfirmed: false,
    submit: async row => {
      const dbid = scalar(row['dbid'])
      const tableid = scalar(row['tableid'])
      if (!dbid || !tableid) throw new Error('同步元数据缺少数据库或表 ID')
      const response=await http.post<unknown>(`/api/Table/SyncMetaData/${encodeURIComponent(dbid)}/${encodeURIComponent(tableid)}`, {})
      const confirmed=response===true||isRecord(response)&&typeof response['Code']==='number'
        &&(response['Code']===0||response['Code']===200)&&response['Result']===true
      if(!confirmed)throw new DatabaseCommandCompletionUnknown('DATABASE_SYNC_ACK_UNCONFIRMED: 未取得本次同步的明确成功回执，结果仍未知')
      return {rowid: scalar(row['rowid']), dbid, tableid}
    },
    verify: () => {
      // 现有接口没有原请求标识或版本核验合同；字段目录的当前状态不能证明本次同步结果。
      return Promise.reject(new Error('DATABASE_SYNC_UNVERIFIABLE: 同步接口缺少本次提交的权威核验能力，保留原提交且不能重发'))
    },
  })
  view.commitMode = 'staged'
  databaseWriteCommandBindings.set(view, assertBinding)
}

/** 服务器注册时使用的连接参数输入表和测试结果表。 */
export type AttachServerConnectionTestViewsInput = DatabaseCommandAttachInput & Readonly<{
  /** 本次目录读取所涉及的数据库表。 */
  tables: Readonly<{commandInput: string; testResult: string}>
}>

/** 数据库目录中按原库与服务器核对连接目标的输入表和测试结果表。 */
export type AttachDatabaseDirectoryConnectionTestViewsInput = DatabaseCommandAttachInput & Readonly<{
  /** 本次目录读取所涉及的数据库表。 */
  tables: Readonly<{commandInput: string; testResult: string}>
}>

const connectionTargetFields = ['Name', 'serverId'] as const
const connectionServerFields = ['Type', 'ServerName', 'ip_address', 'Port'] as const
const connectionInputFields = ['Type', 'ServerName', 'ip_address', 'UserName', 'Password', 'Port'] as const

type ConnectionPair = Readonly<{
  ctx: DatabaseCommandAttachInput; inputName: string; resultName: string; resourceId: string
  columns: readonly SparkData.DataSetCommandColumnSpec[]
  command: SparkData.DataTable; commandView: SparkData.DataView; result: SparkData.DataView; resultTable: SparkData.DataTable
}>
type ConnectionBinding = Readonly<{pair: ConnectionPair; binding: SparkData.DataSetReadonlyCommandBinding}>
const connectionInputs = new WeakMap<SparkData.DataTable, ConnectionBinding>()
const connectionResults = new WeakMap<SparkData.DataView, ConnectionBinding>()

function inspectConnectionPair(options: Readonly<{
  ctx: DatabaseCommandAttachInput; tables: Readonly<{commandInput: string; testResult: string}>
  resourceId: string; columns: readonly SparkData.DataSetCommandColumnSpec[]
}>) {
  const {ctx, tables, resourceId, columns} = options, {dataSet} = ctx
  if (dataSet.destroyed || !dataSet.scenarioId?.trim()) throw new Error('CONNECTION_PAIR_IDENTITY: 连接测试需要存活的明确场景')
  ctx.assertScope()
  if ([tables.commandInput, tables.testResult].some(name => !name.trim() || name.includes('@')) || tables.commandInput === tables.testResult) {
    throw new Error('CONNECTION_PAIR_IDENTITY: 输入和结果表名须合法且不同')
  }
  const command = dataSet.getTable(tables.commandInput), commandView = dataSet.getView(tables.commandInput, 'default')
  if (command) {
    SparkData.ensureDataSetStaticInputTable(dataSet, tables.commandInput, columns)
    if (commandView?.destroyed !== false || commandView.primaryKey !== 'commandId') throw new Error('CONNECTION_PAIR_IDENTITY: 输入视图已失效或主键错误')
    const row = command.rows[0]
    if (command.rows.length > 1 || row && (typeof row['commandId'] !== 'string' || !row['commandId'].trim())) throw new Error('CONNECTION_PAIR_IDENTITY: 输入须为唯一有效命令行')
  }
  const result = dataSet.getTable(tables.testResult) ? SparkData.ensureDataSetResourceView({dataSet, tableName: tables.testResult,
    resource: {resourceType: 'service-query', resourceId}, columns: [{name: 'ok', primary: true}]}) : undefined
  if (result && (result.destroyed || result.primaryKey !== 'ok')) throw new Error('CONNECTION_PAIR_IDENTITY: 结果视图已失效或主键错误')
  const original = (result ? connectionResults.get(result) : undefined) ?? (command ? connectionInputs.get(command) : undefined)
  if (original) {
    if (original.pair.inputName !== tables.commandInput || original.pair.resultName !== tables.testResult
      || original.pair.resourceId !== resourceId || original.pair.command !== command || original.pair.commandView !== commandView || original.pair.result !== result) {
      throw new Error('CONNECTION_PAIR_IDENTITY: 连接测试不能改绑输入或结果实例')
    }
    assertConnectionPair(original.pair)
    original.binding.assertCanBind()
  }
  return {...options, command, commandView, result, original}
}

function materializeConnectionPair(plan: ReturnType<typeof inspectConnectionPair>): ConnectionPair {
  const {ctx, tables, resourceId, columns} = plan, {dataSet} = ctx
  SparkData.ensureDataSetStaticInputTable(dataSet, tables.commandInput, columns)
  const command = dataSet.getTable(tables.commandInput), commandView = dataSet.getView(tables.commandInput, 'default')
  if (!command || !commandView) throw new Error('连接测试输入装配失败')
  const result = plan.result ?? SparkData.ensureDataSetResourceView({dataSet, tableName: tables.testResult,
    resource: {resourceType: 'service-query', resourceId}, columns: [{name: 'ok', primary: true}]})
  const resultTable = dataSet.getTable(tables.testResult)
  if (!resultTable) throw new Error('连接测试结果表缺失')
  if (!command.rows.length) command.addRows([Object.fromEntries(columns.map(column => [column.name, column.primary ? 'default' : '']))])
  commandView.commitMode = 'staged'
  const row = command.rows[0]
  if (!row) throw new Error('连接测试输入行缺失')
  commandView.setCurrentRow(row)
  return {ctx, inputName: tables.commandInput, resultName: tables.testResult, resourceId, columns, command, commandView, result, resultTable}
}

function assertConnectionPair(pair: ConnectionPair): void {
  const {dataSet} = pair.ctx
  pair.ctx.assertScope()
  if (dataSet.destroyed || pair.commandView.destroyed || pair.result.destroyed || dataSet.getTable(pair.inputName) !== pair.command
    || dataSet.getView(pair.inputName, 'default') !== pair.commandView || dataSet.getView(pair.resultName, 'default') !== pair.result
    || pair.commandView.primaryKey !== 'commandId' || pair.result.primaryKey !== 'ok') throw new Error('CONNECTION_PAIR_IDENTITY: 原连接测试实例已失效')
  SparkData.ensureDataSetStaticInputTable(dataSet, pair.inputName, pair.columns)
  SparkData.ensureDataSetResourceView({dataSet, tableName: pair.resultName, resource: {resourceType: 'service-query', resourceId: pair.resourceId}, columns: [{name: 'ok', primary: true}]})
}

type ConnectionInputIdentity = Readonly<{row: DataRow; id: string}>

function connectionInputIdentity(pair: ConnectionPair): ConnectionInputIdentity {
  const row = pair.commandView.rows[0] ?? pair.command.rows[0]
  if (!row || typeof row['commandId'] !== 'string' || !row['commandId'].trim()) throw new Error('连接测试缺少有效输入行')
  return {row, id: row['commandId']}
}

function connectionInput(pair: ConnectionPair): DataRow {
  const {row, id} = connectionInputIdentity(pair)
  return pair.commandView.getEditingRow(id) ?? row
}

function connectionPayload(value: DataRow): Record<typeof connectionInputFields[number], string> {
  return {Type: scalar(value['Type']).toUpperCase(), ServerName: scalar(value['ServerName']), ip_address: scalar(value['ip_address']),
    UserName: scalar(value['UserName']), Password: scalar(value['Password']), Port: scalar(value['Port'])}
}

function sameConnectionInput(pair: ConnectionPair, payload: Readonly<Record<string, string>>, identity: ConnectionInputIdentity): boolean {
  if (pair.commandView.destroyed || pair.ctx.dataSet.getView(pair.inputName, 'default') !== pair.commandView) return false
  const currentIdentity = connectionInputIdentity(pair)
  if (currentIdentity.row !== identity.row || currentIdentity.id !== identity.id) return false
  const current = connectionPayload(connectionInput(pair))
  return connectionInputFields.every(field => current[field] === payload[field])
}

function clearConnectionSecrets(pair: ConnectionPair): void {
  if (pair.commandView.destroyed || pair.ctx.dataSet.getTable(pair.inputName) !== pair.command
    || pair.ctx.dataSet.getView(pair.inputName, 'default') !== pair.commandView) return
  const row = pair.commandView.rows[0] ?? pair.command.rows[0]
  if (!row) return
  const id = pair.commandView.getPkKey(row)
  row['UserName'] = ''; row['Password'] = ''
  if (typeof id === 'string' || typeof id === 'number') {
    pair.commandView.updateEditingValue(id, 'UserName', '')
    pair.commandView.updateEditingValue(id, 'Password', '')
  }
}

function connectionTestResult(response: unknown): boolean {
  if (!isRecord(response) || response['Code'] !== 200 || response['Type'] !== 'success' || typeof response['Result'] !== 'boolean') {
    throw new Error(isRecord(response) && scalar(response['Message']) || '连接测试回执格式无效')
  }
  return response['Result']
}

type DirectoryConnectionTarget = {databaseId: string | number; serverId: string; dbName: string; database: DataRow;
  server: DataRow; serverValues: Readonly<Record<string, string>>}
type DirectoryConnectionController = {capture: (databaseId: string | number) => string; clear: (clearResult?: boolean) => void; assertCurrent: () => void; pair: ConnectionPair}
const directoryConnectionControllers = new WeakMap<SparkData.DataSet, DirectoryConnectionController>()

export function captureDatabaseDirectoryConnectionTestTarget(dataSet: SparkData.DataSet, databaseId: string | number): string {
  const controller = directoryConnectionControllers.get(dataSet)
  if (!controller) throw new Error('数据库连接测试尚未装配')
  return controller.capture(databaseId)
}

export function clearDatabaseDirectoryConnectionTest(dataSet: SparkData.DataSet, clearResult = true): void {
  directoryConnectionControllers.get(dataSet)?.clear(clearResult)
}

function readable(view: SparkData.DataView, row: DataRow, fields: readonly string[]): void {
  for (const field of fields) if (view.fieldAccess(row, field).read !== 'visible') throw new Error(`连接测试缺少字段读取权限: ${field}`)
}

function directoryConnectionViews(dataSet: SparkData.DataSet) {
  const dbView = dataSet.getView('_base_dbInfo', 'default'), serverView = dataSet.getView('Base_serverInfo', 'default')
  const dbTable = dbView?.dataTable, serverTable = serverView?.dataTable
  if (dbView?.destroyed !== false || serverView?.destroyed !== false || !dbTable || !serverTable
    || dbTable.modelBinding?.modelName !== '_base_dbInfo' || serverTable.modelBinding?.modelName !== 'Base_serverInfo'
    || [...connectionTargetFields, dbView.primaryKey].some(field => !field || !dbTable.columns.some(column => column.name === field))
    || [...connectionServerFields, serverView.primaryKey].some(field => !field || !serverTable.columns.some(column => column.name === field))) {
    throw new Error('数据库目录缺少正式数据库或服务器视图及必要字段')
  }
  return {dbView, serverView}
}

export function attachDatabaseDirectoryConnectionTestViews(input: AttachDatabaseDirectoryConnectionTestViewsInput): void {
  const {dataSet, http, tables} = input
  const {dbView, serverView} = directoryConnectionViews(dataSet)
  const plan = inspectConnectionPair({ctx: input, tables, resourceId: 'database-directory-connection-test',
    columns: [{name: 'commandId', primary: true}, ...connectionInputFields.map(name => ({name})), {name: 'dbName'}]})
  const previous = directoryConnectionControllers.get(dataSet)
  const released = previous?.pair.commandView.destroyed === true && previous.pair.result.destroyed
    && dataSet.getTable(previous.pair.inputName) !== previous.pair.command && dataSet.getTable(previous.pair.resultName) !== previous.pair.resultTable
  if (previous && !released) {
    previous.assertCurrent()
    if (previous.pair !== plan.original?.pair) throw new Error('CONNECTION_PAIR_IDENTITY: 原数据库连接控制器不能替换')
    return
  }
  if (plan.original) throw new Error('CONNECTION_PAIR_IDENTITY: 原数据库连接控制器缺失')
  const requirePair = (): ConnectionPair => pair
  const assertDependencies = (): void => {
    assertConnectionPair(requirePair())
    const current = directoryConnectionViews(dataSet)
    if (current.dbView !== dbView || current.serverView !== serverView) throw new Error('连接测试目录视图已替换')
  }
  let target: DirectoryConnectionTarget | undefined, targetGeneration = 0, scrubbing = false, attempt = 0
  const clearSecrets = (): void => {scrubbing = true; try {clearConnectionSecrets(requirePair())} finally {scrubbing = false}}
  const resetTarget = (clearRows: boolean): void => {
    targetGeneration++; target = undefined
    const current = requirePair()
    if (clearRows && !current.result.destroyed && dataSet.getView(current.resultName, 'default') === current.result) current.result.replaceRows([])
    clearSecrets()
    if (!current.commandView.destroyed && dataSet.getView(current.inputName, 'default') === current.commandView) current.commandView.discardEditingRows()
  }
  const assertTarget = (captured: DirectoryConnectionTarget, generation: number): void => {
    assertDependencies()
    if (target !== captured || targetGeneration !== generation || dbView.getSelectedValues().length !== 1
      || dbView.getSelectedValues()[0] !== captured.databaseId) throw new Error('连接测试目标已变化，已丢弃旧结果')
    const dbRows = dbView.rows.filter(row => dbView.getPkKey(row) === captured.databaseId)
    const serverRows = serverView.rows.filter(row => serverView.getPkKey(row) === captured.serverId)
    const dbRow = dbRows[0], serverRow = serverRows[0]
    if (dbRows.length !== 1 || serverRows.length !== 1 || dbRow !== captured.database || serverRow !== captured.server) throw new Error('数据库或服务器目录身份已变化')
    readable(dbView, dbRow, [...connectionTargetFields, dbView.primaryKey])
    readable(serverView, serverRow, [...connectionServerFields, serverView.primaryKey])
    if (scalar(dbRow['Name']) !== captured.dbName || scalar(dbRow['serverId']) !== captured.serverId
      || connectionServerFields.some(field => scalar(serverRow[field]) !== captured.serverValues[field])) throw new Error('数据库或服务器目录参数已变化')
  }
  const options: SparkData.BindReadonlyCommandQueryOptions = {
    derivedQueries: 'bound-view-only',
    resource: {resourceType: 'service-query', resourceId: plan.resourceId},
    guard: () => {try {assertDependencies()} catch (error) {clearSecrets(); throw error}},
    captureQueryInputs: () => {
      const captured = target, generation = targetGeneration, currentAttempt = ++attempt
      const identity = connectionInputIdentity(requirePair())
      if (!captured) {clearSecrets(); throw new Error('请先选择数据库目录记录')}
      return () => {
        if (attempt !== currentAttempt) throw new Error('连接测试已被新请求替代')
        try {assertTarget(captured, generation)} catch (error) {
          if (target === captured && targetGeneration === generation) clearSecrets()
          throw error
        }
        const current = connectionInputIdentity(requirePair())
        if (current.row !== identity.row || current.id !== identity.id) throw new Error('连接测试输入行已变化')
      }
    },
    loadRows: async () => {
      const current = requirePair(), captured = target, generation = targetGeneration, currentAttempt = attempt
      if (!captured) throw new Error('请先选择数据库目录记录')
      const payload = connectionPayload(connectionInput(current))
      const identity = connectionInputIdentity(current)
      try {
        assertTarget(captured, generation)
        if (!payload.UserName || !payload.Password) throw new Error('请输入本次连接测试的账号和密码')
        if (connectionServerFields.some(field => payload[field] !== captured.serverValues[field])) throw new Error('服务器连接参数已变化，请重新选择数据库')
        const response = await http.post<unknown>(`/api/Db/testConnection?db=${encodeURIComponent(captured.dbName)}`, payload)
        if (attempt !== currentAttempt) throw new Error('连接测试已被新请求替代')
        assertTarget(captured, generation)
        if (!sameConnectionInput(current, payload, identity)) throw new Error('连接测试输入已变化，已丢弃旧结果')
        return [{ok: connectionTestResult(response) ? 'true' : 'false'}]
      } finally {
        if (attempt === currentAttempt && target === captured && targetGeneration === generation && sameConnectionInput(current, payload, identity)) clearSecrets()
      }
    },
  }
  const binding = plan.result ? SparkData.prepareDataSetReadonlyCommandQuery(plan.result, options) : undefined
  binding?.assertCanBind()
  const pair = materializeConnectionPair(plan)
  const attached = binding ?? SparkData.prepareDataSetReadonlyCommandQuery(pair.result, options)
  attached.bind()
  pair.commandView.events.on('editingChanged', () => {if (!scrubbing) targetGeneration++})
  const record = {pair, binding: attached}
  connectionInputs.set(pair.command, record); connectionResults.set(pair.result, record)
  const capture = (databaseId: string | number): string => {
    try {assertDependencies()} catch (error) {clearSecrets(); throw error}
    resetTarget(true)
    const matches = dbView.rows.filter(row => dbView.getPkKey(row) === databaseId)
    if (dbView.getSelectedValues().length !== 1 || dbView.getSelectedValues()[0] !== databaseId || matches.length !== 1) throw new Error('请明确选择一条数据库目录记录')
    const dbRow = matches[0]
    if (!dbRow) throw new Error('数据库目录记录缺失')
    readable(dbView, dbRow, [...connectionTargetFields, dbView.primaryKey])
    const serverId = scalar(dbRow['serverId']), servers = serverView.rows.filter(row => serverView.getPkKey(row) === serverId)
    if (!serverId || servers.length !== 1) throw new Error('所选数据库未匹配到唯一服务器')
    const serverRow = servers[0]
    if (!serverRow) throw new Error('服务器目录记录缺失')
    readable(serverView, serverRow, [...connectionServerFields, serverView.primaryKey])
    target = {databaseId, serverId, dbName: scalar(dbRow['Name']), database: dbRow, server: serverRow,
      serverValues: Object.fromEntries(connectionServerFields.map(field => [field, scalar(serverRow[field])]))}
    targetGeneration++
    const row = requirePair().command.rows[0]
    if (!row) throw new Error('连接测试输入行缺失')
    for (const field of connectionServerFields) row[field] = scalar(serverRow[field])
    row['dbName'] = target.dbName
    return target.dbName
  }
  directoryConnectionControllers.set(dataSet, {pair, assertCurrent: assertDependencies, capture, clear: (clearRows = true) => resetTarget(clearRows)})
}

export function attachServerConnectionTestViews(input: AttachServerConnectionTestViewsInput): void {
  const {http, tables} = input
  const plan = inspectConnectionPair({ctx: input, tables, resourceId: 'database-connection-test',
    columns: [{name: 'commandId', primary: true}, ...connectionInputFields.map(name => ({name}))]})
  if (plan.original) return
  let revision = 0, scrubbing = false, attempt = 0
  const requirePair = (): ConnectionPair => pair
  const clearSecrets = (): void => {scrubbing = true; try {clearConnectionSecrets(requirePair())} finally {scrubbing = false}}
  const options: SparkData.BindReadonlyCommandQueryOptions = {
    derivedQueries: 'bound-view-only',
    resource: {resourceType: 'service-query', resourceId: plan.resourceId}, guard: () => assertConnectionPair(requirePair()),
    captureQueryInputs: () => {
      const capturedRevision = revision, current = requirePair(), currentAttempt = ++attempt
      const identity = connectionInputIdentity(current)
      const values = Object.fromEntries(connectionServerFields.map(field => [field, scalar(connectionInput(current)[field])]))
      return () => {
        const live = connectionInputIdentity(current)
        if (attempt !== currentAttempt || revision !== capturedRevision || live.row !== identity.row || live.id !== identity.id
          || connectionServerFields.some(field => scalar(connectionInput(current)[field]) !== values[field])) {
          throw new Error('连接测试输入已变化，已丢弃旧结果')
        }
      }
    },
    loadRows: async () => {
      const current = requirePair(), payload = connectionPayload(connectionInput(current)), currentAttempt = attempt, capturedRevision = revision
      const identity = connectionInputIdentity(current)
      try {
        if (!payload.Type) throw new Error('请选择数据库类型')
        if (!payload.ServerName || !payload.ip_address) throw new Error('请填写服务器名称与主机地址')
        const response = await http.post<unknown>('/api/Db/testConnection', payload)
        assertConnectionPair(current)
        if (attempt !== currentAttempt || revision !== capturedRevision || !sameConnectionInput(current, payload, identity)) throw new Error('连接测试输入已变化，已丢弃旧结果')
        return [{ok: connectionTestResult(response) ? 'true' : 'false'}]
      } finally {if (attempt === currentAttempt && revision === capturedRevision && sameConnectionInput(current, payload, identity)) clearSecrets()}
    },
  }
  const binding = plan.result ? SparkData.prepareDataSetReadonlyCommandQuery(plan.result, options) : undefined
  binding?.assertCanBind()
  const pair = materializeConnectionPair(plan)
  const attached = binding ?? SparkData.prepareDataSetReadonlyCommandQuery(pair.result, options)
  attached.bind()
  pair.commandView.events.on('editingChanged', () => {if (!scrubbing) revision++})
  const record = {pair, binding: attached}
  connectionInputs.set(pair.command, record); connectionResults.set(pair.result, record)
}
