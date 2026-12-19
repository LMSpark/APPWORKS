/**
 * @module @spark-appworks/spark-data:data-set-command-view
 * 职责：在运行 DataSet 上幂等装配 static 输入和显式语义资源视图，统一只读查询与写命令提交。
 * 边界：不含业务 HTTP；调用方在 executeQuery 内执行远端请求并返回本地行。
 * AI用途：核查命令输入表和只读资源视图的装配身份，避免重复创建或覆盖原绑定。
 */
import {DataViewLocalQuery} from '../query/data-view-local-query'
import {isRecord,toErrorMessage} from '@spark-appworks/spark-utils'
import type {DataSet} from '../dataset/dataset'
import type {DataTable} from '../data-table'
import {DataViewSaveNotAppliedError, type DataView} from '../data-view/data-view'
import {RequestState} from '../types'
import type {DataColumn, DataRow, QueryParams} from '../types'

/** 创建时保留字段元数据；重复装配核资源、类型、主键及显式必填/枚举声明。 */
export type DataSetCommandColumnSpec = Readonly<Partial<Omit<DataColumn, 'name' | 'isPrimaryKey'>>
  & {
    /** 供命令视图读写的列名。 */
    name: string;
    /** 标记用于标识命令行的主键列。 */
    primary?: boolean
  }>

/** 命令执行前后检查所属执行域是否仍有效的函数。 */
export type DataSetCommandScopeGuard = () => void

/** 本次写命令的生命周期。已派发时继续结算原回执，不再消费取消信号。 */
export type DataSetCommandExecution = Readonly<{
  /** 命令派发前可取消；派发后保留正式结果及原请求核验。 */
  signal?: AbortSignal
  /** 复核本次业务、执行域和原 owner；发现失效时同步抛错。 */
  assertCurrent?: DataSetCommandScopeGuard
  /** 最后一次派发 guard 通过后、实际 submit 前同步通知；返回值必须为 undefined。 */
  onOwnerAdmitted?: () => void
}>

const boundCommandViews = new WeakSet<DataView>()
type CommandDispatchGate = Readonly<{
  assert(key: unknown): void
  admit(key: unknown): void
}>
const commandDispatchGuards = new WeakMap<DataView, CommandDispatchGate>()

/** 在已装配的原命令视图执行一笔临时命令；首次建立本地可写结果。只清理已证明未派发或未应用的原草稿。 */
export async function submitDataSetCommand(view: DataView, input: DataRow, execution: DataSetCommandExecution = {}): Promise<DataRow> {
  const dataSet = view.dataSet
  if (!dataSet || !boundCommandViews.has(view)) throw Error('DATA_SET_COMMAND_VIEW_IDENTITY: 写命令需要原绑定视图')
  if (view.hasUnconfirmedSave) throw Error('DATA_SET_COMMAND_UNCONFIRMED: 请先核验原命令结果')
  if (view.mutating || commandDispatchGuards.has(view)) throw Error('DATA_SET_COMMAND_BUSY: 原命令视图正在执行')
  const attempt = {stoppedBeforeDispatch: false}
  let draft: Readonly<{row: DataRow; key: string | number}> | undefined
  const ownsDraft = (): boolean => draft !== undefined && view.rows.includes(draft.row)
    && view.dirtyTracking.isPendingCreate(draft.key)
  const assertCurrent = (): void => {
    try {
      execution.signal?.throwIfAborted()
      execution.assertCurrent?.()
      if (view.destroyed || view.dataSet !== dataSet || dataSet.getView(view.tableName, view.viewId) !== view) {
        throw Error('DATA_SET_COMMAND_VIEW_IDENTITY: 原命令视图已失效')
      }
      if (draft !== undefined && !ownsDraft()) throw Error('DATA_SET_COMMAND_DRAFT_CHANGED: 原暂存命令已替换')
    } catch (error) {
      attempt.stoppedBeforeDispatch = true
      throw error
    }
  }
  assertCurrent()
  let ownerAdmitted = false
  commandDispatchGuards.set(view, {
    assert: key => {
      if (!draft || key !== draft.key) throw Error('DATA_SET_COMMAND_BUSY: 只允许当前视图的原命令派发')
      assertCurrent()
    },
    admit: key => {
      if (!draft || key !== draft.key) throw Error('DATA_SET_COMMAND_BUSY: 只允许当前视图的原命令派发')
      assertCurrent()
      if (ownerAdmitted) return
      try {
        const result: unknown = execution.onOwnerAdmitted?.()
        if (result !== undefined) throw new Error('DATA_SET_COMMAND_ADMISSION_SYNC: owner 接管通知必须同步完成')
        ownerAdmitted = true
      } catch (error) {
        attempt.stoppedBeforeDispatch = true
        throw error
      }
    },
  })
  try {
    if (view.requestState === RequestState.Idle) {
      const initial = await view.requestRefresh()
      assertCurrent()
      if (initial.refreshStatus !== 'read') throw Error(initial.message ?? 'DATA_SET_COMMAND_NOT_READY: 原命令视图未就绪')
    }
    const row = await view.addRow(input)
    const key = view.getPkKey(row)
    if (key === undefined) throw Error('DATA_SET_COMMAND_KEY: 暂存命令缺少正式键')
    draft = {row, key}
    assertCurrent()
    const result = await dataSet.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: [key]}]})
    if (!result.success) throw Error(result.message ?? 'DATA_SET_COMMAND_SAVE: 命令保存失败')
    const batch = result.data, saved = batch?.viewResults[0]
    if (batch?.viewCount !== 1 || batch.viewResults.length !== 1 || saved?.tableName !== view.tableName
      || saved.viewId !== view.viewId || saved.createdCount !== 1 || saved.savedCount !== 0 || saved.deletedCount !== 0
      || saved.failedCount !== 0 || saved.failedEditingRows !== 0) throw Error('DATA_SET_COMMAND_RECEIPT: 缺少原命令回执')
    const receipt = view.rows.find(savedRow => view.getPkKey(savedRow) === key)
    if (!receipt) throw Error('DATA_SET_COMMAND_RECEIPT: 缺少原命令行')
    return receipt
  } catch (error) {
    if (!view.destroyed && draft && ownsDraft()) {
      const {key} = draft
      const [record, other] = dataSet.saveJournal.views
      if (!other && record?.state === 'not-applied' && record.tableName === view.tableName && record.viewId === view.viewId
        && record.ids.length === 1 && record.ids[0] === key) dataSet.discardSaveJournalNotApplied()
      else if (attempt.stoppedBeforeDispatch) view.discardPendingChanges([key])
    }
    throw error
  } finally {
    commandDispatchGuards.delete(view)
  }
}

/** 只读命令视图从已绑定查询执行器取得的结果。 */
type QueryResult = Awaited<ReturnType<NonNullable<Parameters<DataView['bindQueryExecutor']>[0]['executeQuery']>>>

/** 返回当次输入的完整资源集合；分页和输出由公共查询链执行，不以已加载业务页冒全集。 */
export type DataSetCommandRowsLoader = (view: DataView, params: Readonly<QueryParams>) => Promise<readonly DataRow[]>
/** 服务已执行查询与分页；只读包装仅投影字段，保留服务总数。 */
export type DataSetCommandPageLoader=(view:DataView,params:Readonly<QueryParams>)=>Promise<Readonly<{rows:readonly DataRow[];total:number}>>

/** 真实资源身份；file仅用于文件，服务命令、查询及应用投影声明自身语义类型，不伪造文件或后端模型。 */
export type DataSetCommandResourceIdentity = Readonly<{
  /** 区分数据资源的执行方式，决定交给哪类执行器。 */
  resourceType: string;
  /** 定位正式资源的标识，独立于场景内表名。 */
  resourceId: string
}>

/** 只读命令查询所需的资源、输入捕获与执行约束。 */
export type BindReadonlyCommandQueryOptions = Readonly<{
  /** 显式探测只允许原绑定视图调用，不可作为选项来源或隐式克隆；普通只读资源省略。 */
  derivedQueries?: 'bound-view-only'
  /** 绑定查询或提交能力所对应的目标资源。 */
  resource: DataSetCommandResourceIdentity
  /** 执行前核验当前调用仍可访问该资源。 */
  guard: DataSetCommandScopeGuard
  /** 每次实际查询派发时捕获输入，两个loader共享同一隔离参数快照；准备/预检不调用。 */
  captureQueryInputs?: (view: DataView, params: Readonly<QueryParams>) => DataSetCommandScopeGuard
  /** 声明本次查询可返回的列。 */
  queryColumns?: (view: DataView) => readonly DataColumn[]
}&({
  /** 装载只读命令视图的结果行。 */
  loadRows:DataSetCommandRowsLoader;
  /** 按本次分页条件装载结果及总数。 */
  loadPage?:never
}|{
  /** 按本次分页条件装载结果及总数。 */
  loadPage:DataSetCommandPageLoader;
  /** 装载只读命令视图的结果行。 */
  loadRows?:never
})>

function columnDefs(columns: readonly DataSetCommandColumnSpec[]) {
  return columns.map(({primary, ...column}) => ({
    ...column,
    type: column.type ?? 'string',
    ...(column.enumOptions ? {enumOptions: column.enumOptions.map(option => ({...option}))} : {}),
    isPrimaryKey: primary === true,
  }))
}

function assertCommandColumns(columns: readonly DataSetCommandColumnSpec[]): void {
  if (new Set(columns.map(column => column.name)).size !== columns.length) {
    throw new Error('DATA_SET_COMMAND_COLUMNS_CONFLICT: 命令字段声明重复')
  }
}

function assertCommandTable(
  table: DataTable,
  columns: readonly DataSetCommandColumnSpec[],
  resource: Readonly<{resourceType: string; resourceId?: string}>,
): void {
  const {resourceType, resourceId} = resource
  if (table.modelBinding || table.resourceType !== resourceType || table.resourceId !== resourceId) {
    throw new Error(`DATA_SET_COMMAND_RESOURCE_CONFLICT: ${table.tableName} 已绑定其他语义资源`)
  }
  for (const expected of columns) {
    const matches = table.columns.filter(column => column.name === expected.name)
    const actual = matches[0]
    if (matches.length !== 1 || actual?.type !== (expected.type ?? 'string')
      || (expected.primary === true) !== (actual.isPrimaryKey === true)
      || (expected.required !== undefined && actual.required !== expected.required)
      || (expected.enumOptions !== undefined && (actual.enumOptions?.length !== expected.enumOptions.length
        || expected.enumOptions.some((option, index) => {
          const candidate = actual.enumOptions?.[index]
          return option.value !== candidate?.value || option.label !== candidate.label
        })))) {
      throw new Error(`DATA_SET_COMMAND_COLUMNS_CONFLICT: ${table.tableName}.${expected.name} 字段或主键不匹配`)
    }
  }
  const primaryNames = new Set(columns.filter(column => column.primary === true).map(column => column.name))
  if (table.columns.some(column => column.isPrimaryKey === true && !primaryNames.has(column.name))) {
    throw new Error(`DATA_SET_COMMAND_COLUMNS_CONFLICT: ${table.tableName} 存在其他主键字段`)
  }
}

/** 幂等创建 static-data 输入表（命令参数行，不参与正式 saveChanges 资源）。 */
export function ensureDataSetStaticInputTable(
  dataSet: DataSet,
  tableName: string,
  columns: readonly DataSetCommandColumnSpec[],
): void {
  if (dataSet.destroyed) throw new Error('DATA_SET_RESOURCE_DESTROYED: 不能向已释放的数据空间注册资源')
  assertCommandColumns(columns)
  const existing = dataSet.getTable(tableName)
  if (existing) {
    assertCommandTable(existing, columns, {resourceType: 'static-data'})
    return
  }
  const table = dataSet.addTable(tableName, columnDefs(columns))
  table.resourceType = 'static-data'
}

/** 在所属数据集中创建或复用资源视图的身份及结构声明。 */
export type EnsureDataSetResourceViewInput = Readonly<{
  /** 持有目标数据表及其命名视图的空间实例。 */
  dataSet: DataSet
  /** 在所属数据空间内定位表的键。 */
  tableName: string
  /** 运行时扩展类型不自动获得正式场景配置或后端协议支持。 */
  resource: DataSetCommandResourceIdentity
  /** 本次处理涉及的列声明。 */
  columns: readonly DataSetCommandColumnSpec[]
}>

/** 按显式语义资源身份幂等创建结果表并返回 default DataView；不推断 file 或后端模型。 */
export function ensureDataSetResourceView(input: EnsureDataSetResourceViewInput): DataView {
  if (input.dataSet.destroyed) throw new Error('DATA_SET_RESOURCE_DESTROYED: 不能向已释放的数据空间注册资源')
  const identity: unknown = input.resource
  if (!isRecord(identity) || typeof identity['resourceType'] !== 'string' || typeof identity['resourceId'] !== 'string'
    || !identity['resourceType'].trim() || identity['resourceType'] !== identity['resourceType'].trim()
    || !identity['resourceId'].trim() || identity['resourceId'] !== identity['resourceId'].trim()) {
    throw new Error('DATA_SET_RESOURCE_IDENTITY: 资源类型与身份必须为非空、无首尾空白的字符串')
  }
  const resource = {resourceType: identity['resourceType'], resourceId: identity['resourceId']}
  assertCommandColumns(input.columns)
  const table = input.dataSet.getTable(input.tableName)
  if (table) {
    assertCommandTable(table, input.columns, resource)
    const existing = input.dataSet.getView(input.tableName, 'default')
    if (!existing) throw new Error(`资源视图缺失: ${input.tableName}`)
    if (existing.destroyed) throw new Error('DATA_SET_RESOURCE_VIEW_STALE: 原资源视图已释放')
    return existing
  }
  const created = input.dataSet.addTable(input.tableName, columnDefs(input.columns))
  created.resourceType = resource.resourceType
  created.resourceId = resource.resourceId
  const view = input.dataSet.getView(input.tableName, 'default')
  if (!view) throw new Error(`资源视图缺失: ${input.tableName}`)
  if (view.destroyed) throw new Error('DATA_SET_RESOURCE_VIEW_STALE: 原资源视图已释放')
  return view
}

/** 将已确定的完整本地快照包装为只读结果；实际参数化查询由只读绑定消费请求，不在此入口推断视图参数。 */
export function dataSetCommandQueryResultFromLocalRows(
  view: DataView,
  rows: readonly DataRow[],
  guard: DataSetCommandScopeGuard,
): Promise<QueryResult> {
  return Promise.resolve(DataViewLocalQuery.readonlyResult({
   view,rows,guard,fields:readonlyQueryFields(view.columns),primaryKey:view.primaryKey,
   params:{page:1,allPages:true,treeMode:'flat'},
  }))
}

function readonlyQueryFields(columns: readonly DataColumn[]): ReadonlySet<string> {
  return new Set(columns.filter(column => column.name !== '_pk' && !column.computeExpression).map(column => column.name))
}

function readonlyRowsQueryResult(input:Parameters<typeof DataViewLocalQuery.readonlyResult>[0]):Promise<QueryResult>{
 return Promise.resolve(DataViewLocalQuery.readonlyResult(input))
}

type QueryExecutor = Parameters<DataView['bindQueryExecutor']>[0]
type SaveCommand = Parameters<NonNullable<QueryExecutor['save']>>[0]
type SaveReceipt = Awaited<ReturnType<NonNullable<QueryExecutor['save']>>>[number]

/** 首次派发前固定、且每次核验复用的普通命令请求证明；owner 不得在 HTTP 适配中重建。 */
export type DataSetCommandRequestProof = Readonly<{
  /** 关联原命令提交与后续核验的请求键。 */
  requestKey: string
  /** 核对同一请求键对应的提交内容。 */
  requestDigest: string
}>

function stableCommandValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableCommandValue)
  if (value !== null && typeof value === 'object') {
    if (value instanceof Date) return { $date: value.toISOString() }
    if (value instanceof Uint8Array) return { $bytes: [...value] }
    if (!isRecord(value)) throw new Error('DATA_SET_COMMAND_INPUT: 命令输入必须是普通记录')
    const record = value
    return Object.fromEntries(Object.keys(record).sort().map(key => [key, stableCommandValue(record[key])]))
  }
  return value
}

async function commandRequestProof(row: Readonly<DataRow>, key: unknown): Promise<DataSetCommandRequestProof> {
  if (typeof key !== 'string' || key.length === 0) throw new Error('DATA_SET_COMMAND_REQUEST_KEY: 命令主键必须是非空字符串')
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(stableCommandValue(row))))
  return Object.freeze({
    requestKey: key,
    requestDigest: [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join(''),
  })
}

/**
 * 写命令视图：一行新增即一次后端业务命令（如注册服务器），不是模型插表。
 * inputFields — 可录入的命令参数，其余列只读
 * createKey — 新增行的前端主键，命令须携带它以便结果未知时按主键核验
 * submit — 执行命令并返回后端接纳行；明确失败直接抛错
 * isUnconfirmed — 判定抛错属于结果未知（如网络中断、超时）；缺省全部视为明确失败
 * verify — 结果未知后的下一次保存只调用它核验原提交，返回已生效行或 undefined（确认未生效），不重放 submit
 */
export type BindCommandSubmitOptions = Readonly<{
  /** 绑定查询或提交能力所对应的目标资源。 */
  resource: DataSetCommandResourceIdentity & Readonly<{resourceType: 'command'}>
  /** 执行前核验当前调用仍可访问该资源。 */
  guard: DataSetCommandScopeGuard
  /** 限定命令接受的输入字段。 */
  inputFields: readonly string[]
  /** 为一次提交创建后续核验复用的请求键。 */
  createKey: () => string
  /** 生成本地命令键后、接纳行前同步校验/捕获独立只读参数快照；不得异步或返回替代行。异常不接纳命令行。 */
  onPrepareInput?: (row: Readonly<DataRow>) => void
  /** 提交已捕获的命令输入。 */
  submit: (row: DataRow, proof?: DataSetCommandRequestProof) => Promise<DataRow>
  /** 核对原提交的执行结果，避免重复发送。 */
  verify: (row: DataRow, proof?: DataSetCommandRequestProof) => Promise<DataRow | undefined>
  /** 判断异常是否意味着提交结果待核实。 */
  isUnconfirmed?: (error: unknown) => boolean
  /** false时不提供放弃未知捕获的能力；没有按请求核验合同的命令须保留原捕获，不能通过放弃再重发。 */
  allowAbandonUnconfirmed?: boolean
  /** true时refresh继续呈现本实例已确认的只读回执，不再次派发或查询后端。用于分配结果尚待其他资源写回的命令；省略时refresh清空回执。实例释放后不提供持久核验，空视图不代表命令未执行。 */
  retainConfirmedOnRefresh?: boolean
}>

function commandSubmitResult(view: DataView, confirmed: readonly DataRow[], options: BindCommandSubmitOptions): QueryResult {
  const pk = view.primaryKey
  if (!pk) throw new Error(`DATA_SET_COMMAND_KEY: ${view.tableName} 命令视图须声明主键`)
  const rowKey = (row: Readonly<DataRow>) => row[pk]
  const keys = new Set(confirmed.map(rowKey))
  const columns = new Set(view.columns.map(column => column.name))
  return {
    rows: confirmed,
    total: confirmed.length,
    rowKey,
    assertIdentity: () => options.guard(),
    prepareNewRow: data => {
      options.guard()
      const defaults = Object.fromEntries(options.inputFields.filter(field => columns.has(field)).map(field => [field, '']))
      const key = data[pk]
      const id = typeof key === 'string' && key !== '' ? key : options.createKey()
      const row = {...defaults, ...data, [pk]: id}
      if(options.onPrepareInput){
        const prepare:(input:Readonly<DataRow>)=>unknown=options.onPrepareInput
        const outcome=prepare(Object.freeze(structuredClone(row)))
        if(outcome!==undefined){void Promise.resolve(outcome).catch(()=>undefined);throw new Error('DATA_SET_COMMAND_PREPARE_SYNC: 准备回调须同步完成且不能返回替代行')}
        options.guard()
      }
      if (view.rows.some(existing => rowKey(existing) === id)) throw Error('DATA_SET_COMMAND_KEY: 命令键已存在')
      return row
    },
    isFieldReadOnly: field => !options.inputFields.includes(field),
    fieldAccess: (key, field) => {
      const visible = keys.has(key) && columns.has(field)
      return {read: visible ? 'visible' : 'invisible', write: 'denied', component: visible ? 'readonly' : 'hidden',
        required: false, writeMode: 'readonly'}
    },
    readFieldAccess: (row, field) => (confirmed.includes(row) && columns.has(field) ? 'visible' : 'invisible'),
    addActionState: (available = true) => (available ? 'enabled' : 'disabled'),
    editActionState: (key, available = true) => (keys.has(key) ? 'hidden' : available ? 'enabled' : 'disabled'),
    deleteActionState: () => 'hidden',
    createChildActionState: () => 'hidden',
    viewActionState: (key, available = true) => (keys.has(key) ? (available ? 'enabled' : 'disabled') : 'hidden'),
  }
}

function assertCommandResource(resource: DataSetCommandResourceIdentity): void {
  if (resource.resourceType !== 'command') throw new Error('DATA_SET_COMMAND_RESOURCE_TYPE: 写命令须显式声明 command 资源')
}

/**
 * 绑定写命令：首次refresh初始化本地结果后addRow录入参数，DataSet.saveChanges一次提交一行并接纳回执。
 * 后续refresh按retainConfirmedOnRefresh保留或清空本实例已确认回执，不派发命令。
 * 已接纳行只读；修改或删除已接纳行不是本命令语义，直接拒绝。
 * 只允许原绑定实例，不支持隐式命名查询或选项读取；正式声明的独立视图须分别绑定。
 * @returns 重复装配时校验本视图仍绑定原查询/保存责任方的同步函数；不刷新、不提交、不替换状态。
 */
export function bindDataSetCommandSubmit(view: DataView, options: BindCommandSubmitOptions): () => void {
  assertCommandResource(options.resource)
  let confirmed: DataRow[] = []
  const pending = new WeakMap<object, DataRow>()
  const received = new WeakMap<object, DataRow>()
  const proofs = new WeakMap<object, Readonly<{input: string; proof: DataSetCommandRequestProof}>>()
  const save = async (command: SaveCommand): Promise<SaveReceipt[]> => {
    options.guard()
    return Promise.all(command.changes.map(async change => {
      const {added = [], changed = [], deleted = []} = change.changes
      if (changed.length > 0 || deleted.length > 0) throw new Error(`DATA_SET_COMMAND_ADD_ONLY: ${view.tableName} 命令只接受新增提交`)
      const submitted = added[0]
      if (added.length !== 1 || submitted === undefined) throw new Error(`DATA_SET_COMMAND_SINGLE_ROW: ${view.tableName} 每次提交一行命令`)
      const original = pending.get(change.context) ?? structuredClone(submitted)
      const key = original[view.primaryKey]
      const assertDispatch = (): void => {
        try { commandDispatchGuards.get(view)?.assert(key) }
        catch (error) { throw new DataViewSaveNotAppliedError([change], toErrorMessage(error)) }
      }
      const admitDispatch = (): void => {
        try {
          command.assertDispatchCurrent?.()
          command.assertNewWriteCurrent?.()
          commandDispatchGuards.get(view)?.admit(key)
        }
        catch (error) { throw new DataViewSaveNotAppliedError([change], toErrorMessage(error)) }
      }
      const input = JSON.stringify(stableCommandValue(original))
      let captured = proofs.get(change.context)
      if (!pending.has(change.context) && captured?.input !== input) {
        assertDispatch()
        const proof = await commandRequestProof(original, key)
        captured = {input, proof}
        proofs.set(change.context, captured)
      }
      const proof = captured?.proof
      if (!proof || pending.has(change.context) && proof.requestKey !== key) {
        throw new Error('DATA_SET_COMMAND_REQUEST_PROOF: 原命令请求证明不匹配')
      }
      let accepted: DataRow | undefined
      if (received.has(change.context)) {
        accepted = received.get(change.context)
      } else if (pending.has(change.context)) {
        command.assertDispatchCurrent?.()
        accepted = await options.verify(structuredClone(original), proof)
        command.assertDispatchCurrent?.()
        options.guard()
        command.assertDispatchCurrent?.()
        if (accepted === undefined) {
          pending.delete(change.context)
          throw new DataViewSaveNotAppliedError([change], `DATA_SET_COMMAND_NOT_APPLIED: ${view.tableName} 核验确认命令未生效，可修改后重新提交`)
        }
      } else {
        assertDispatch()
        options.guard()
        admitDispatch()
        try {
          accepted = await options.submit(structuredClone(original), proof)
        } catch (error) {
          if (options.isUnconfirmed?.(error) === true) pending.set(change.context, original)
          throw error
        }
      }
      let row: DataRow
      try {
        options.guard()
        const snapshot: unknown = structuredClone(accepted)
        if (!isRecord(snapshot) || !Object.hasOwn(snapshot, view.primaryKey) || snapshot[view.primaryKey] !== key) {
          throw new Error(`DATA_SET_COMMAND_RECEIPT_IDENTITY: ${view.tableName} 回执缺少原命令键或身份不一致`)
        }
        row = snapshot
      } catch (error) {
        pending.set(change.context, original)
        throw error
      }
      pending.set(change.context, original)
      received.set(change.context, row)
      return {metaName: change.identity.metaName, added: [row], changed: [], deleted: [], changedFields: [],
        context: commandSubmitResult(view, [...confirmed, row], options)}
    }))
  }
  const executor: QueryExecutor = {
    derivedQueries: 'bound-view-only',
    localAggregates: false,
    saveIndependently: true,
    executeQuery: target => {
      if (target !== view) throw new Error('DATA_SET_COMMAND_VIEW_IDENTITY: 命令只属于原绑定视图')
      options.guard()
      if(options.retainConfirmedOnRefresh!==true)confirmed = []
      return Promise.resolve(commandSubmitResult(target, confirmed, options))
    },
    save,
    hasUnconfirmedSave: context => pending.has(context),
    acknowledgeSave: context => {
      const row = received.get(context)
      if (row) confirmed = [...confirmed, row]
      received.delete(context)
      pending.delete(context)
      return undefined
    },
    ...(options.allowAbandonUnconfirmed === false ? {} : {abandonUnconfirmedSave: (context: object) => {
      if (!received.has(context)) pending.delete(context)
    }}),
  }
  const resource = {...options.resource}
  const assertBinding = () => view.bindQueryExecutor(executor, {resource})
  assertBinding()
  boundCommandViews.add(view)
  return assertBinding
}

/** 同一查询责任方的纯预检与正式绑定能力，不公开 executor 或保存入口。 */
export type DataSetReadonlyCommandBinding = Readonly<{
  /** 不查询、不接纳结果、不绑定；检查当前可绑定性。 */
  assertCanBind: () => void
  /** 使用同一 executor 正式绑定，并重新执行当前校验。 */
  bind: () => void
}>

/** 为实际多视图装配准备同一只读查询责任方；调用本函数不查询、不绑定。 */
export function prepareDataSetReadonlyCommandQuery(view: DataView, options: BindReadonlyCommandQueryOptions): DataSetReadonlyCommandBinding {
  const queryColumns = options.queryColumns ?? (target => target.dataTable?.columns ?? [])
  const executor: QueryExecutor = {
    ...(options.derivedQueries ? {derivedQueries: options.derivedQueries} : {}),
    localAggregates: false,
    queryColumns,
    executeQuery: async (target, params) => {
      options.guard()
      const fields = readonlyQueryFields(queryColumns(target)), primaryKey = target.primaryKey
      if (primaryKey && !fields.has(primaryKey)) throw new Error('DATA_SET_READONLY_QUERY_FIELDS: 主键不在本次来源字段范围')
      const captured = DataViewLocalQuery.captureParams({fields, primaryKeys: primaryKey ? [primaryKey] : [], params})
      const assertInputs = options.captureQueryInputs?.(target, captured)
      const assertCurrent = () => {
        options.guard(); assertInputs?.()
        if (target.primaryKey !== primaryKey) throw new Error('DATA_SET_READONLY_QUERY_IDENTITY: 本次查询主键已变化')
      }
      assertCurrent()
      if(options.loadPage!==undefined){
        const page=await options.loadPage(target,captured)
        return readonlyRowsQueryResult({view:target,rows:page.rows,guard:assertCurrent,fields,primaryKey,params:captured,serverTotal:page.total})
      }
      const rows = await options.loadRows(target, captured)
      return readonlyRowsQueryResult({view: target, rows, guard: assertCurrent, fields, primaryKey, params: captured})
    },
  }
  const resource = {...options.resource}
  return {
    assertCanBind: () => view.assertCanBindQueryExecutor(executor, {resource}),
    bind: () => view.bindQueryExecutor(executor, {resource}),
  }
}

/** 绑定只读命令查询：页面通过 DataView.refresh() 触发 loadRows。 */
export function bindDataSetReadonlyCommandQuery(view: DataView, options: BindReadonlyCommandQueryOptions): void {
  prepareDataSetReadonlyCommandQuery(view, options).bind()
}
