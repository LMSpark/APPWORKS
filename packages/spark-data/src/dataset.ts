/**
 * @module @spark-appworks/spark-data:dataset
 * 职责：持有单场景或本地数据表、多视图、资源关系及输入级联，协调订阅和保存。
 * 边界：场景身份只读，场景保存使用既有查询 owner 且不保证事务，多空间由 PageRuntime 持有。
 * AI用途：解析视图、组织级联或保存场景内多个模型时确认数据集的不变量。
 */
import { saveRecoveryDigest } from './core/save-recovery-evidence'
import { DataViewFilter } from './query/filter/data-view-filter'
import type { DataViewFilterTree } from './query/filter/data-view-filter-contract'

import type {
  DataSetContract, DataSetMetadata, TableMetadata, DataResourceRelation, DataResourceRelationInput, DataViewCascade,
  DataViewQueryCascade, DataViewCascadeSelector, DataViewFieldCascadeAddress, DataViewFieldCascadeState, DataRow, DataColumn,
  ColumnType, ViewChangeHandlers, CrudResult,
  DataSetSaveChangesOptions, DataSetSaveChangesResult, DataSetSaveChangesViewResult, DataSetPhasedSaveResult, DataSetDiscardAndReloadOptions,
  DataSetSaveChangesConfig, DataSetTransactionOperation, DataSetTransactionRequest,
  DataSetTransactionResponse, HttpEndpoint,
  DataSetSaveJournal, DataSetSaveJournalPhase, DataSetSaveJournalView, DataSetSaveRecoverableAction,
  DataSetSaveJournalReadOptions, DataSetSaveJournalReadResult,
  DataSetSaveCompletionHandler,
  DataSetViewSaveOutcome,
} from './types'
import { RequestState } from './types'
import type { DataSetAppServices } from './types'
import { captureDataViewPendingDraft, captureDataViewReadbackScope, captureDataViewSaveIntent, DataView, type DataSetSaveResolution, type DataViewSaveDispatchProof } from './data-view'
import type { SaveChangesData } from './strategies/crud/dirty-tracking-delegate'
import type { HttpClientBase } from '@spark-appworks/spark-utils'
import { deepClone, Logger, isRecord, SparkAIModel, toError } from '@spark-appworks/spark-utils'

const dsLogger = Logger('DataSet')

/** 本次DataSet提交在派发任何保存前被原生预检拒绝；不表示其他提交或来源已回滚。 */
export class DataSetSavePreflightError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), {cause})
    this.name = 'DataSetSavePreflightError'
  }
}
import {
  commitDataSetSnapshot,
  getDataSetSnapshot,
  listDataSetSnapshots,
} from './dataset-history'
import type {
  DataSetCommitSnapshotOptions,
  DataSetHistorySnapshot,
  DataSetHistoryListOptions,
  DataSetHistoryScope,
  DataSetSnapshotSelector,
} from './dataset-history'
import { DataTable } from './data-table'
import { createCrudService } from './strategies/crud/crud-service'
import { normalizeDataSetMetadata, normalizeScenarioId } from './metadata'
import { assertNoSeparator } from './core/utils'
import { buildDataViewKey, resolveDataViewKey } from './core/data-view-key'
import { DataViewCascadeValueBinding } from './strategies/cascade/cascade-value-binding'
import { ResourceRelationDefinition } from './query/resource-relation-definition'
import { DataViewFieldCascadeDefinition } from './strategies/cascade/field-cascade-definition'
import { DataViewQueryCascadeInputs } from './strategies/cascade/query-cascade-inputs'
import { DataViewFieldCascadeRuntime } from './strategies/cascade/field-cascade-runtime'
import { DataViewOptionFillRuntime } from './strategies/cascade/option-fill-runtime'
import { compileRuntimeDataSetPlan, type CompileRuntimeDataSetPlanOptions } from './runtime-data-set-plan/compiler'
import { parseRuntimeDataSetPlanFile } from './runtime-data-set-plan/parser'

/** @internal 从未知值推断列类型 */
function inferColumnType(v: unknown): ColumnType {
  if (typeof v === 'number') return 'number'
  if (typeof v === 'boolean') return 'boolean'
  if (v === null) return 'string'
  if (typeof v === 'object') return 'object'
  return 'string'
}

/** @internal 从对象的键推断列配置（fromJson 内部复用，避免两处重复 Object.keys.map） */
function inferColumnsFromRecord(obj: Record<string, unknown>): DataColumn[] {
  return Object.keys(obj).map(n => ({ name: n, type: inferColumnType(obj[n]), label: n }))
}

function normalizePageDataTableMetadata(
  tableName: string,
  table: Omit<TableMetadata, 'tableName'> & { tableName?: string },
): TableMetadata {
  return {
    ...table,
    tableName: typeof table.tableName === 'string' && table.tableName.trim() !== ''
      ? table.tableName
      : tableName,
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null
}

function pickFirstString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : undefined
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === 'string') {
        const trimmed = item.trim()
        if (trimmed.length > 0) return trimmed
      }
    }
  }
  return undefined
}

function resolveRouteTemplateParams(routeLike: unknown): {
  tenantId?: string
  projectId?: string
} {
  const routeRecord = asRecord(routeLike)
  const paramsRecord = asRecord(routeRecord?.['params'])
  const queryRecord = asRecord(routeRecord?.['query'])

  const tenantId =
    pickFirstString(paramsRecord?.['tenantId'])
    ?? pickFirstString(paramsRecord?.['tenant'])
    ?? pickFirstString(queryRecord?.['tenantId'])
    ?? pickFirstString(queryRecord?.['tenant'])
  const projectId =
    pickFirstString(paramsRecord?.['projectId'])
    ?? pickFirstString(paramsRecord?.['project'])
    ?? pickFirstString(queryRecord?.['projectId'])
    ?? pickFirstString(queryRecord?.['project'])

  const result: { tenantId?: string; projectId?: string } = {}
  if (tenantId !== undefined) result.tenantId = tenantId
  if (projectId !== undefined) result.projectId = projectId
  return result
}

type DataSetSaveChangesTarget = {
  view: DataView
  ids?: Array<string | number>}

type DataSetScenarioSavePlan = {
  target: DataSetSaveChangesTarget
  viewResult: DataSetSaveChangesViewResult
}

type DataSetTransactionOperationPlan = {
  operation: DataSetTransactionOperation
  view: DataView
  id: string | number
  kind: DataSetTransactionOperation['op']}

type DataSetTransactionViewPlan = {
  viewResult: DataSetSaveChangesViewResult
  operations: DataSetTransactionOperationPlan[]}

type DataSetSaveJournalViewRecord = {
  readonly view: DataView
  tableName: string
  viewId: string
  ids: Array<string | number>
  resourceType: TableMetadata['resourceType'] | undefined
  owner: DataSetSaveJournalView['owner']
  state: DataSetSaveJournalView['state']
  originalError: Error | undefined
  dispatch?: DataViewSaveDispatchProof
  matchesPendingDraft: (allowWithdrawn?: boolean) => boolean
  matchesStagedDraft?: (allowWithdrawn?: boolean) => boolean
  draftDiscarded: boolean
}

type DataSetSaveJournalPhaseRecord = {
  readonly options: DataSetSaveChangesOptions
  readonly views: DataSetSaveJournalViewRecord[]
  preflight?: symbol
}

type DataSetSaveJournalRecord = {
  readonly batchId: string
  readonly phases: readonly DataSetSaveJournalPhaseRecord[]
  prepared: boolean
  completedPhases: number
  completed: boolean
  retainedDraft: boolean
}

/** 原批次经核验或部分确认后的同步通知。仅登记后续工作，禁止在回调中派发。 */
type DataSetSaveRecoveryHandler = (result: DataSetSaveChangesResult) => undefined
type DataSetSaveCompletionRegistration = Readonly<{
  handler: DataSetSaveCompletionHandler
  onRecovered: DataSetSaveRecoveryHandler | undefined
}>

type DataSetSaveVerification = Readonly<{journal: DataSetSaveJournal; error?: Error}>

/** 同一次执行的局部派发证据，与公开日志当前指针独立。 */
type DataSetSaveExecution = Readonly<{
  options: DataSetSaveChangesOptions
  records: readonly DataSetSaveJournalViewRecord[]
  dispatchDraftMatches: ReadonlyMap<DataView, () => boolean>
  dispatched: Map<DataView, DataViewSaveDispatchProof | true>
  claimDispatch(): void
}>

/** Data Set Config 的配置结构。 */
type DataSetConfig = {
    /** data Set Name 名称。 */
dataSetName: string
    /** SPARK 场景身份。 */
scenarioId?: string | undefined
    /** tables 字段。 */
tables: Record<string, TableMetadata>
    /** schema Version 字段。 */
schemaVersion?: number | undefined
    /** table Relations 字段。 */
resourceRelations?: DataResourceRelationInput[] | undefined
    /** view Dependencies 字段。 */
viewCascades?: DataViewCascade[] | undefined
    /** version 字段。 */
version?: number | undefined
    /** page Id 标识。 */
pageId?: string | undefined
    /** save Changes 字段。 */
saveChanges?: DataSetSaveChangesConfig | undefined
    /** layout 字段。 */
layout?: DataSetMetadata['layout'] | undefined}

function emptyDataSetSaveChangesResult(viewCount: number): DataSetSaveChangesResult {
  return {
    viewCount,
    appliedEditingRows: 0,
    failedEditingRows: 0,
    createdCount: 0,
    savedCount: 0,
    deletedCount: 0,
    failedCount: 0,
    failedViews: [],
    viewResults: [],
  }
}

function hasEditingChanges(view: DataView, ids?: Array<string | number>): boolean {
  return ids === undefined
    ? view.hasEditingChanges()
    : ids.some(id => view.hasEditingChanges(id))
}

function hasPendingChanges(view: DataView, ids?: Array<string | number>): boolean {
  if (ids === undefined) return view.dirtyTracking.hasPendingChanges()
  return ids.some(id =>
    view.dirtyTracking.isDirty(id)
    || view.dirtyTracking.isPendingCreate(id)
    || view.dirtyTracking.isPendingDelete(id)
  )
}

function toUploadRecord(data: Partial<DataRow>): Record<string, unknown> {
  return { ...data }
}

function dataRowFromRecord(record: Record<string, unknown>): DataRow {
  return { ...record }
}

function dataRowFromValue(value: unknown): DataRow {
  return { value }
}

function toFilterScalar(value: unknown, fieldName: string): string | number | boolean | null {
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }
  throw new Error(`远端关系过滤字段 "${fieldName}" 只支持 string/number/boolean/null 值`)
}

function isTableMetadataInput(value: unknown): value is Omit<TableMetadata, 'tableName'> & { tableName?: string } {
  const record = asRecord(value)
  return record !== null
    && Array.isArray(record['columns'])
    && isRecord(record['views'])
    && isRecord(record['views']['default'])
}

function normalizeTableMap(rawTables: unknown): Record<string, TableMetadata> {
  if (!isRecord(rawTables)) {
    throw new Error('DataSet.fromJson: tables 必须是对象')
  }

  const normalizedTables: Record<string, TableMetadata> = {}
  for (const [tableName, table] of Object.entries(rawTables)) {
    if (!isTableMetadataInput(table)) {
      throw new Error(`DataSet.fromJson: 表 "${tableName}" 缺少 columns 或 views.default`)
    }
    normalizedTables[tableName] = normalizePageDataTableMetadata(tableName, table)
  }
  return normalizedTables
}

function isDataResourceRelation(value: unknown): value is DataResourceRelationInput {
  const record = asRecord(value)
  return record !== null
    && typeof record['parentTable'] === 'string'
    && typeof record['childTable'] === 'string'
}

function readResourceRelations(value: unknown): DataResourceRelationInput[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || !value.every(isDataResourceRelation)) {
    throw new Error('DataSet.fromJson: resourceRelations 必须是 DataResourceRelation 数组')
  }
  return value
}

function isDataViewQueryCascade(value: unknown): value is DataViewQueryCascade {
  const record = asRecord(value)
  return record !== null
    && (record['kind'] === undefined || record['kind'] === 'query')
    && !Object.hasOwn(record, 'dependencyType')
    && typeof record['parentTable'] === 'string'
    && typeof record['parentViewId'] === 'string'
    && typeof record['childTable'] === 'string'
    && typeof record['childViewId'] === 'string'
    && Array.isArray(record['filterBindings'])
    && (record['filterBindings'].length > 0 || Array.isArray(record['inputBindings']))
    && record['filterBindings'].every((binding) => {
      const bindingRecord = asRecord(binding)
      return bindingRecord !== null
        && (bindingRecord['sourceField'] === undefined || (typeof bindingRecord['sourceField'] === 'string'
          && bindingRecord['sourceField'].trim() !== ''))
        && typeof bindingRecord['targetField'] === 'string'
        && bindingRecord['targetField'].trim() !== ''
    })
}

function readViewCascades(value: unknown): DataViewCascade[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value)) {
    throw new Error('DataSet.fromJson: viewCascades 必须是 DataViewCascade 数组')
  }
  const cascades = value.map((item: unknown): DataViewCascade => {
    if (isRecord(item) && item['kind'] === 'field') return DataViewFieldCascadeDefinition.parse(item)
    if (isDataViewQueryCascade(item)) return item
    throw new Error('DataSet.fromJson: viewCascades 必须是 DataViewCascade 数组')
  })
  DataViewFieldCascadeDefinition.validateAll(cascades)
  DataViewQueryCascadeInputs.validateAll(cascades)
  return cascades
}

function isSaveChangesConfig(value: unknown): value is DataSetSaveChangesConfig {
  const record = asRecord(value)
  if (record === null) return false
  const mode = record['mode']
  if (mode !== undefined && mode !== 'perView' && mode !== 'transaction') return false
  const transaction = record['transaction']
  if (transaction === undefined) return true
  const transactionRecord = asRecord(transaction)
  const endpoint = asRecord(transactionRecord?.['endpoint'])
  return endpoint !== null && typeof endpoint['url'] === 'string'
}

function readSaveChangesConfig(value: unknown): DataSetSaveChangesConfig | undefined {
  if (value === undefined) return undefined
  if (!isSaveChangesConfig(value)) {
    throw new Error('DataSet.fromJson: saveChanges 配置无效')
  }
  return value
}

function isDataSetLayout(value: unknown): value is DataSetMetadata['layout'] {
  const record = asRecord(value)
  if (record === null) return false
  const edges = record['unboundEdges']
  if (edges !== undefined && (!isRecord(edges) || !Object.entries(edges).every(([id, edge]) => id.trim() === id && !!id
    && isRecord(edge) && Object.keys(edge).every(key => ['source', 'target'].includes(key))
    && ['source', 'target'].every(key => typeof edge[key] === 'string' && !!edge[key] && edge[key].trim() === edge[key])))) return false
  return ['tablePositions', 'modelPositions', 'unboundNodes'].every(key => {
    const positions = record[key]
    if (positions === undefined) return true
    if (!isRecord(positions)) return false
    return Object.entries(positions).every(([id, item]) => {
      const position = asRecord(item)
      return position !== null && typeof position['x'] === 'number' && typeof position['y'] === 'number'
        && (key === 'tablePositions' || id.trim() === id && !!id && Number.isFinite(position['x']) && Number.isFinite(position['y']))
        && (key !== 'unboundNodes' || typeof position['label'] === 'string' && !!position['label'].trim()
          && Object.keys(position).every(field => ['label', 'x', 'y'].includes(field)))
    })
  })
}

function readDataSetLayout(value: unknown): DataSetMetadata['layout'] | undefined {
  if (value === undefined) return undefined
  if (!isDataSetLayout(value)) {
    throw new Error('DataSet.fromJson: layout 配置无效')
  }
  return value
}

function buildCanonicalDataSetConfig(rawJson: Record<string, unknown>): DataSetConfig {
  const dataSetName = typeof rawJson['dataSetName'] === 'string' && rawJson['dataSetName'].trim() !== ''
    ? rawJson['dataSetName']
    : 'PageDataSet'

  const config: DataSetConfig = {
    dataSetName,
    tables: normalizeTableMap(rawJson['tables']),
  }

  const scenarioId = normalizeScenarioId(rawJson['scenarioId'])
  if (scenarioId !== undefined) config.scenarioId = scenarioId

  const resourceRelations = readResourceRelations(rawJson['resourceRelations'])
  if (resourceRelations !== undefined) config.resourceRelations = resourceRelations.map(relation =>
    ResourceRelationDefinition.normalize(relation, config.tables))

  const viewCascades = readViewCascades(rawJson['viewCascades'])
  if (viewCascades !== undefined) config.viewCascades = viewCascades

  if (typeof rawJson['schemaVersion'] === 'number') config.schemaVersion = rawJson['schemaVersion']
  if (typeof rawJson['version'] === 'number') config.version = rawJson['version']
  if (typeof rawJson['pageId'] === 'string') config.pageId = rawJson['pageId']

  const saveChanges = readSaveChangesConfig(rawJson['saveChanges'])
  if (saveChanges !== undefined) config.saveChanges = saveChanges

  const layout = readDataSetLayout(rawJson['layout'])
  if (layout !== undefined) config.layout = layout

  return config
}

function mergeViewResult(target: DataSetSaveChangesResult, viewResult: DataSetSaveChangesViewResult): void {
  target.appliedEditingRows += viewResult.appliedEditingRows
  target.failedEditingRows += viewResult.failedEditingRows
  target.createdCount += viewResult.createdCount
  target.savedCount += viewResult.savedCount
  target.deletedCount += viewResult.deletedCount
  target.failedCount += viewResult.failedCount
  if (viewResult.failedCount > 0 || viewResult.failedEditingRows > 0) {
    target.failedViews.push({ tableName: viewResult.tableName, viewId: viewResult.viewId })
  }
  target.viewResults.push(viewResult)
}

function buildDataSetHistoryScope(
  dataSet: Pick<DataSet, 'dataSetName' | 'pageId'>,
  options?: Pick<DataSetHistoryListOptions, 'scopeId' | 'namespace'>,
): DataSetHistoryScope {
  return {
    dataSetName: dataSet.dataSetName,
    ...(dataSet.pageId !== undefined ? { pageId: dataSet.pageId } : {}),
    ...(options?.scopeId !== undefined ? { scopeId: options.scopeId } : {}),
    ...(options?.namespace !== undefined ? { namespace: options.namespace } : {}),
  }
}

/** Data Set 的语义模型。 */
export class DataSet extends SparkAIModel implements DataSetContract {

  // ===== 属性定义 =====

  /** 数据集名称 */
  dataSetName: string

  /** 数据表集合 */
  tables: Record<string, DataTable> = {}

  /** 数据资源关系定义 */
  resourceRelations: DataResourceRelation[] | undefined

  /** DataView 输入级联定义 */
  viewCascades: DataViewCascade[] | undefined

  /** Schema 格式版本（默认 2），与数据集快照版本分别维护。 */
  schemaVersion = 2

  /** SPARK 场景身份只读；变更时重新装配运行 DataSet。本地数据集为 undefined。 */
  readonly scenarioId: string | undefined

  /** 数据集快照版本；commitSnapshot/restoreSnapshot 维护，不是后端数据写入的乐观锁。 */
  version: number | undefined

  /** 页面ID */
  pageId: string | undefined

  /** DataSet.saveChanges 的默认提交策略。 */
  saveChangesConfig: DataSetSaveChangesConfig | undefined
  private _saveCompletion: DataSetSaveCompletionRegistration | undefined

  /** 设计器布局信息（不参与运行时数据逻辑）。 */
  layout: DataSetMetadata['layout'] | undefined

  /**
    * M5: 共享 HTTP 客户端——所有 DataTable 的 CrudService 复用同一 HttpClientBase 实例。
   * 由外部通过 `setSharedHttpClient(client)` 注入。未设置时各 CrudService 各自 createRequest()。
   * @internal
   */
    _sharedHttpClient?: HttpClientBase | undefined

  /** @internal 页面运行时服务上下文（用于 URL 模板 tenant/project 占位参数解析） */
  _appServices?: DataSetAppServices | undefined

  /** @internal 页面路由快照（页面运行时服务缺失时的作用域兜底） */
  _pageRoute?: unknown

  /** @internal DataView 级联索引：parentTable:parentViewId → target cascades */
  private _childCascadeIdx = new Map<string, DataViewQueryCascade[]>()
  /** @internal DataView 级联索引：childTable:childViewId → source cascades */
  private _parentCascadeIdx = new Map<string, DataViewQueryCascade[]>()
  private _fieldCascadeRuntime: DataViewFieldCascadeRuntime | undefined
  private _optionFillRuntime: DataViewOptionFillRuntime | undefined
  private _saveJournal: DataSetSaveJournalRecord | undefined
  private _saveJournalBatchSequence = 0
  private _saveChangesInFlight = 0
  private _saveDispatchOwner: symbol | undefined
  private _fieldCascadeListeners = new Map<
    (address: DataViewFieldCascadeAddress, state: DataViewFieldCascadeState) => void, () => void>()

  /** @internal 资源关系索引：parentTable → DataResourceRelation[]（聚合函数消费） */
  private _resourceChildRelationIdx = new Map<string, DataResourceRelation[]>()
  /** @internal 资源关系索引：childTable → DataResourceRelation[] */
  private _resourceParentRelationIdx = new Map<string, DataResourceRelation[]>()

  // ===== 动态视图订阅追踪 =====

  /**
   * 活跃的 onAnyViewChange 订阅（handler + 每个视图的清理函数）。
   * 当 DataTable.getOrCreateView() 创建新视图时，
   * DataSet._subscribeNewView() 自动为所有活跃订阅追加监听。
   * @internal
   */
  _activeViewSubs: Array<{
    handlers: ViewChangeHandlers
    unsubs: Map<DataView, Array<() => void>>
  }> = []

  /**
   * 活跃的 on('loadSuccess'|'loadError') 订阅追踪。
   * @internal
   */
  _activeOnSubs: Array<{
    event: 'loadSuccess' | 'loadError'
    handler: (payload: { tableName: string; viewId: string; error?: Error }) => void
    unsubs: Map<DataView, Array<() => void>>
  }> = []



  // ===== 构造函数 =====

  /**
   * 创建数据集实例
   * @param config 数据集配置
   */
  constructor(config: DataSetConfig) {
    super({ dataSetName: config.dataSetName })
    assertNoSeparator(config.dataSetName, 'dataSetName')
    this.dataSetName = config.dataSetName
    this.scenarioId = normalizeScenarioId(config.scenarioId)
    Object.defineProperty(this, 'scenarioId', { writable: false, configurable: false })
    this._applyNormalizedMetadata({
      dataSetName: config.dataSetName,
      tables: config.tables,
      schemaVersion: config.schemaVersion ?? 2,
      ...(config.scenarioId !== undefined ? { scenarioId: config.scenarioId } : {}),
      ...(config.resourceRelations !== undefined ? { resourceRelations: config.resourceRelations.map(relation => ResourceRelationDefinition.normalize(relation, config.tables)) } : {}),
      ...(config.viewCascades !== undefined ? { viewCascades: config.viewCascades } : {}),
      ...(config.version !== undefined ? { version: config.version } : {}),
      ...(config.pageId !== undefined ? { pageId: config.pageId } : {}),
      ...(config.saveChanges !== undefined ? { saveChanges: config.saveChanges } : {}),
      ...(config.layout !== undefined ? { layout: config.layout } : {}),
    })
  }

  /**
   * 对所有表的 default 视图触发 autoCurrentFirst / autoSelectFirst 初始选中逻辑。
   *
   * 必须在页面脚本（__init__）完成事件订阅**之后**调用，确保订阅者能收到
   * `currentRowChanged` 事件。渲染层在组件 mounted 钩子中、
   * `__init__` 执行完毕后调用此方法。
   */
  initAutoSelection(): void {
    for (const table of Object.values(this.tables)) {
      for (const view of Object.values(table.views)) {
        view.initAutoSelection()
      }
    }
  }

  // ===== HTTP 客户端共享 =====

  #formalQueryGuard?: () => void

  /** 固定本次运行调用的正式查询检查，不参与已接纳结果的保存或核验。 */
  bindFormalQueryGuard(guard: () => void): void {
    if (this.destroyed || this.#formalQueryGuard) throw new Error('DATA_SET_QUERY_GUARD: 原查询检查不可替换')
    this.#formalQueryGuard = guard
  }

  /** 正式查询 owner 在派发、缓存复用及接纳时使用同一检查。 */
  get formalQueryGuard(): (() => void) | undefined {
    return this.#formalQueryGuard
  }

  /**
   * 注入共享 HTTP 客户端（M5）——所有 DataTable 的 CrudService 将复用该实例。
   *
   * 调用时机：DataSet 构建完成后、首次数据请求之前。
  * 已创建的 CrudService 实例不受影响（它们保留初始化时的 HttpClientBase）。
   *
   * @param client  HttpClientBase 实例（通常由应用层 auth 模块创建，带统一拦截器）
   */
  setSharedHttpClient(client: HttpClientBase): void {
    this._sharedHttpClient = client
  }

    /** 设置 App Services。 */
setAppServices(appServices: DataSetAppServices): void {
    this._appServices = appServices
  }

    /** 设置 Page Route。 */
setPageRoute(route: unknown): void {
    this._pageRoute = route
  }

    /** 读取 Request Template Params。 */
getRequestTemplateParams(): Record<string, unknown> {
    const result: Record<string, unknown> = {}
    const appServices = this._appServices
    const tenantFromService = pickFirstString(appServices?.tenant?.tenantId)
    if (tenantFromService !== undefined) result['tenantId'] = tenantFromService

    const routeFromServices = resolveRouteTemplateParams(appServices?.router?.currentRoute)
    const routeFromPage = resolveRouteTemplateParams(this._pageRoute)

    const tenantFromRoute = routeFromServices.tenantId ?? routeFromPage.tenantId
    const projectFromRoute = routeFromServices.projectId ?? routeFromPage.projectId

    if (tenantFromRoute !== undefined) result['tenantId'] = tenantFromRoute
    if (projectFromRoute !== undefined) result['projectId'] = projectFromRoute
    return result
  }

  // ===== 数据集级别事件订阅（页面脚本便捷 API） =====

  /**
   * 订阅数据集级别的加载事件（覆盖所有已注册表的所有视图）
   *
   * - `'loadSuccess'`：任一视图从服务器成功加载数据后触发
   * - `'loadError'`：任一视图加载失败后触发（payload.error 含错误对象）
   *
   * @returns 取消订阅函数（页面卸载时调用以防内存泄漏）
   *
   * @example
   * ```js
   * const off = dataSet.on('loadSuccess', ({ tableName }) => {
   *   ElMessage.success(`${tableName} 加载完成`)
   * })
   * // 资源释放时: off()
   * ```
   */
  on(
    event: 'loadSuccess' | 'loadError',
    handler: (payload: { tableName: string; viewId: string; error?: Error }) => void
  ): () => void {
    const entry: (typeof this._activeOnSubs)[number] = { event, handler, unsubs: new Map() }
    this._activeOnSubs.push(entry)

    // 订阅当前已存在的所有视图
    for (const table of Object.values(this.tables)) {
      table.forEachView(view => this._subscribeOnView(entry, view))
    }

    return () => {
      for (const callbacks of entry.unsubs.values()) for (const unsubscribe of callbacks) unsubscribe()
      entry.unsubs.clear()
      const idx = this._activeOnSubs.indexOf(entry)
      if (idx >= 0) this._activeOnSubs.splice(idx, 1)
    }
  }

  /**
   * 订阅此 DataSet 内任意视图的状态变化（替代全局 event-bus）。
   *
   * 接收 ViewChangeHandlers 映射，按需注册感兴趣的事件类型。
   * 自动追踪：后续通过 getOrCreateView() 动态创建的视图也会被订阅。
   * 作用域严格限定于本实例，不同页面的 DataSet 相互隔离。
   *
   * @example
   * ```ts
   * const off = dataSet.onAnyViewChange({
   *   currentRowChanged(tableName, viewId, currentRow) { ... },
   *   selectedRowsChanged(tableName, viewId, selectedRows) { ... },
   *   cleared(tableName, viewId) { ... },
   * })
   * ```
   */
  onAnyViewChange(handlers: ViewChangeHandlers): () => void {
    const entry: (typeof this._activeViewSubs)[number] = { handlers, unsubs: new Map() }
    this._activeViewSubs.push(entry)

    // 订阅当前已存在的所有视图
    for (const table of Object.values(this.tables)) {
      table.forEachView(view => this._subscribeViewChange(entry, view))
    }

    return () => {
      for (const callbacks of entry.unsubs.values()) for (const unsubscribe of callbacks) unsubscribe()
      entry.unsubs.clear()
      const idx = this._activeViewSubs.indexOf(entry)
      if (idx >= 0) this._activeViewSubs.splice(idx, 1)
    }
  }

  // ===== 动态视图订阅内部方法 =====

  /** @internal 为单个视图订阅独立事件（onAnyViewChange 用） */
  private _subscribeViewChange(
    entry: (typeof this._activeViewSubs)[number],
    view: DataView,
  ): void {
    if (view.isDestroyed() || entry.unsubs.has(view)) return
    const unsubs: Array<() => void> = []
    entry.unsubs.set(view, unsubs)
    const tn = view.tableName
    const vid = view.viewId
    const h = entry.handlers

    if (h.currentRowChanged !== undefined) {
      const fn = (currentRow: DataRow | null, originatorId?: string) => h.currentRowChanged?.(tn, vid, currentRow, originatorId)
      view.events.on('currentRowChanged', fn)
      unsubs.push(() => view.events.off('currentRowChanged', fn))
    }
    if (h.selectedRowsChanged !== undefined) {
      const fn = (selectedRows: DataRow[], originatorId?: string) => h.selectedRowsChanged?.(tn, vid, selectedRows, originatorId)
      view.events.on('selectedRowsChanged', fn)
      unsubs.push(() => view.events.off('selectedRowsChanged', fn))
    }
    if (h.rowsChanged !== undefined) {
      const fn = () => h.rowsChanged?.(tn, vid)
      view.events.on('rowsChanged', fn)
      unsubs.push(() => view.events.off('rowsChanged', fn))
    }
    if (h.editingFieldChanged !== undefined) {
      const fn = (event: Parameters<NonNullable<ViewChangeHandlers['editingFieldChanged']>>[2]) => h.editingFieldChanged?.(tn, vid, event)
      view.events.on('editingFieldChanged', fn)
      unsubs.push(() => view.events.off('editingFieldChanged', fn))
    }
    if (h.editingChanged !== undefined) {
      const fn = () => h.editingChanged?.(tn, vid)
      view.events.on('editingChanged', fn)
      unsubs.push(() => view.events.off('editingChanged', fn))
    }
    if (h.editingDiscarded !== undefined) {
      const fn = (ids: ReadonlyArray<string | number> | undefined) => h.editingDiscarded?.(tn, vid, ids)
      view.events.on('editingDiscarded', fn)
      unsubs.push(() => view.events.off('editingDiscarded', fn))
    }
    if (h.cleared !== undefined) {
      const fn = () => h.cleared?.(tn, vid)
      view.events.on('cleared', fn)
      unsubs.push(() => view.events.off('cleared', fn))
    }
    if (h.configChanged !== undefined) {
      const fn = () => h.configChanged?.(tn, vid)
      view.events.on('configChanged', fn)
      unsubs.push(() => view.events.off('configChanged', fn))
    }
    if (h.requestStateChanged !== undefined) {
      const fn = (requestState: RequestState) => h.requestStateChanged?.(tn, vid, requestState)
      view.events.on('requestStateChanged', fn)
      unsubs.push(() => view.events.off('requestStateChanged', fn))
    }
    if (h.requestCompleted !== undefined) {
      const fn = () => h.requestCompleted?.(tn, vid)
      view.events.on('requestCompleted', fn)
      unsubs.push(() => view.events.off('requestCompleted', fn))
    }
    if (h.mutatingChanged !== undefined) {
      const fn = (mutating: boolean) => h.mutatingChanged?.(tn, vid, mutating)
      view.events.on('mutatingChanged', fn)
      unsubs.push(() => view.events.off('mutatingChanged', fn))
    }
    if (h.summaryChanged !== undefined) {
      const fn = () => h.summaryChanged?.(tn, vid)
      view.events.on('summaryChanged', fn)
      unsubs.push(() => view.events.off('summaryChanged', fn))
    }
    if (h.selectionSummaryChanged !== undefined) {
      const fn = () => h.selectionSummaryChanged?.(tn, vid)
      view.events.on('selectionSummaryChanged', fn)
      unsubs.push(() => view.events.off('selectionSummaryChanged', fn))
    }
  }

  /** @internal 为单个视图订阅 loadSuccess/loadError（on() 用） */
  private _subscribeOnView(
    entry: (typeof this._activeOnSubs)[number],
    view: DataView,
  ): void {
    if (view.isDestroyed() || entry.unsubs.has(view)) return
    const unsubs: Array<() => void> = []
    entry.unsubs.set(view, unsubs)
    const h = (requestState: RequestState) => {
      if (entry.event === 'loadSuccess' && requestState === RequestState.Loaded) {
        entry.handler({ tableName: view.tableName, viewId: view.viewId })
      } else if (entry.event === 'loadError'
        && requestState === RequestState.Failed
        && view.loadingError !== null) {
        entry.handler({ tableName: view.tableName, viewId: view.viewId, error: view.loadingError })
      }
    }
    view.events.on('requestStateChanged', h)
    unsubs.push(() => view.events.off('requestStateChanged', h))
  }

  /**
   * 将动态创建的视图注册到所有活跃订阅中。
   * 由 DataTable.getOrCreateView() 在创建新视图时调用。
   * @internal
   */
  _subscribeNewView(view: DataView): void {
    for (const entry of this._activeViewSubs) {
      this._subscribeViewChange(entry, view)
    }
    for (const entry of this._activeOnSubs) {
      this._subscribeOnView(entry, view)
    }
  }

  /** @internal 视图销毁时立即释放其订阅闭包，保留其他视图的原订阅。 */
  _unsubscribeView(view: DataView): void {
    for (const entry of [...this._activeViewSubs, ...this._activeOnSubs]) {
      const callbacks = entry.unsubs.get(view)
      if (!callbacks) continue
      entry.unsubs.delete(view)
      for (const unsubscribe of callbacks) unsubscribe()
    }
  }

  /** @internal 整体替换定义后，为新结构重绑活跃订阅。 */
  private _rebindActiveSubscriptions(): void {
    for (const entry of this._activeViewSubs) {
      for (const callbacks of entry.unsubs.values()) for (const unsubscribe of callbacks) unsubscribe()
      entry.unsubs.clear()
      for (const table of Object.values(this.tables)) {
        table.forEachView(view => this._subscribeViewChange(entry, view))
      }
    }

    for (const entry of this._activeOnSubs) {
      for (const callbacks of entry.unsubs.values()) for (const unsubscribe of callbacks) unsubscribe()
      entry.unsubs.clear()
      for (const table of Object.values(this.tables)) {
        table.forEachView(view => this._subscribeOnView(entry, view))
      }
    }
  }

  /**
   * 触发所有标记了 `autoLoad: true` 的视图自动加载。
   *
   * 页面调用渲染层在构建 DataSet 后调用此方法；
   * 业务脚本不再需要在 `__init__` 中手动写 `view.loadFromServer()`。
   *
   * 父视图依赖与在途请求复用由各视图的 requestData 编排。
   */
  triggerAutoLoad(): void {
    for (const table of Object.values(this.tables)) {
      for (const view of table.viewList) {
        if (view.autoLoad && view.requestState === RequestState.Idle) {
          view.requestData().catch((err: unknown) => {
            dsLogger.warn(`autoLoad 请求失败: ${table.tableName}@${view.viewId}`, err)
          })
        }
      }
    }
  }

  // ===== 关系图查询（网状关系，非树形） =====

  /**
   * 查询以指定 DataView 为源的目标级联（视图级索引）
   * @param parentTable 父表名
   * @param parentViewId 父视图ID
   */
  getChildCascades(parentTable: string, parentViewId: string): DataViewQueryCascade[] {
    return this._childCascadeIdx.get(`${parentTable}:${parentViewId}`) ?? []
  }

  /**
   * 查询以指定 DataView 为目标的源级联（视图级索引）
   * @param childTable 子表名
   * @param childViewId 子视图ID
   */
  getParentCascades(childTable: string, childViewId: string): DataViewQueryCascade[] {
    return this._parentCascadeIdx.get(`${childTable}:${childViewId}`) ?? []
  }

  /** 将 DataView 输入级联解析为目标视图过滤表达式。 */
  resolveCascadeFilter(rel: DataViewQueryCascade): DataViewFilterTree | undefined | null {
    if (!DataViewQueryCascadeInputs.enabled(this, rel)) return null
    if (rel.filterBindings.length === 0) return undefined
    const values = DataViewCascadeValueBinding.inputs(this, rel.filterBindings.map(binding => ({
      tableName: rel.parentTable, viewId: rel.parentViewId,
      ...(binding.sourceField === undefined ? {} : {field: binding.sourceField}),
    })))
    if (values === undefined) return null
    const filters: DataViewFilterTree[] = []
    for (const [index, binding] of rel.filterBindings.entries()) {
      const value = values[index]
      const empty = value === '' || value === null || (Array.isArray(value)
        && value.filter(item => item !== undefined && item !== null && item !== '').length === 0)
      if (binding.emptyValueMode === 'emptyResult' && empty) return null
      if (binding.emptyValueMode === 'asNull' && empty) {
        filters.push(DataViewFilter.condition({field: binding.targetField, operator: 'is-null'}).toJSON())
        continue
      }
      if ((binding.emptyValueMode === 'omit' || binding.omitEmpty) && empty) continue
      const operator = binding.operator ?? (Array.isArray(value) ? 'in' : 'eq')
      if (operator === 'contains' && typeof value !== 'string') throw new Error('QUERY_CASCADE_INPUT: contains需要文本值')
      if (operator === 'in' && !Array.isArray(value)) throw new Error('QUERY_CASCADE_INPUT: in需要数组值')
      filters.push(operator === 'in' && Array.isArray(value)
        ? DataViewFilter.condition({field: binding.targetField, operator: 'in',
          value: value.map((item: unknown) => toFilterScalar(item, binding.targetField))}).toJSON()
        : DataViewFilter.condition({field: binding.targetField, operator,
          value: toFilterScalar(value, binding.targetField)}).toJSON())
    }

    if (filters.length === 0) return undefined
    if (filters.length === 1) return filters[0]
    return DataViewFilter.group({ logic: 'and', filters }).toJSON()
  }

  /**
   * 查询以指定资源为父的所有资源关系（聚合函数消费）
   */
  getResourceChildRelations(parentTable: string): DataResourceRelation[] {
    return this._resourceChildRelationIdx.get(parentTable) ?? []
  }

  /**
   * 查询以指定资源为子的所有资源关系
   */
  getResourceParentRelations(childTable: string): DataResourceRelation[] {
    return this._resourceParentRelationIdx.get(childTable) ?? []
  }

  /** @internal 构建 DataView 输入级联双向索引。 */
  private _buildViewCascadeIndex(): void {
    this._childCascadeIdx.clear()
    this._parentCascadeIdx.clear()
    for (const r of this.viewCascades ?? []) {
      if (r.kind === 'field') continue
      const cKey = `${r.childTable}:${r.childViewId}`
      let cArr = this._parentCascadeIdx.get(cKey)
      if (!cArr) { cArr = []; this._parentCascadeIdx.set(cKey, cArr) }
      cArr.push(r)

      const pKey = `${r.parentTable}:${r.parentViewId}`
      let pArr = this._childCascadeIdx.get(pKey)
      if (!pArr) { pArr = []; this._childCascadeIdx.set(pKey, pArr) }
      pArr.push(r)
    }
  }

  /** @internal 构建数据资源关系双向索引。 */
  private _buildResourceRelationIndex(): void {
    this._resourceChildRelationIdx.clear()
    this._resourceParentRelationIdx.clear()
    for (const tr of this.resourceRelations ?? []) {
      let pArr = this._resourceChildRelationIdx.get(tr.parentTable)
      if (!pArr) { pArr = []; this._resourceChildRelationIdx.set(tr.parentTable, pArr) }
      pArr.push(tr)
      let cArr = this._resourceParentRelationIdx.get(tr.childTable)
      if (!cArr) { cArr = []; this._resourceParentRelationIdx.set(tr.childTable, cArr) }
      cArr.push(tr)
    }
  }

  /** @internal 重建运行时关系图与索引，并通知各视图刷新级联订阅/聚合解析。 */
  private _rebuildDataLinks(): void {
    DataViewQueryCascadeInputs.validateAll(this.viewCascades ?? [])
    for (const cascade of this.viewCascades ?? []) if (cascade.kind !== 'field' && cascade.inputBindings) this._assertCascadeShape(cascade)
    const fields = DataViewFieldCascadeDefinition.validateAll(this.viewCascades ?? [])
    DataViewFieldCascadeDefinition.validateRuntime(fields, this)
    for (const unsubscribe of this._fieldCascadeListeners.values()) unsubscribe()
    this._fieldCascadeRuntime?.destroy()
    this._optionFillRuntime?.destroy()
    this._buildResourceRelationIndex()
    this._buildViewCascadeIndex()

    this._fieldCascadeRuntime = new DataViewFieldCascadeRuntime(this, fields)
    this._optionFillRuntime = new DataViewOptionFillRuntime(this)
    for (const listener of this._fieldCascadeListeners.keys()) {
      this._fieldCascadeListeners.set(listener, this._fieldCascadeRuntime.onChange(listener))
    }

    for (const table of Object.values(this.tables)) {
      table.onDataSetStructureReady()
    }
    for (const table of Object.values(this.tables)) {
      for (const view of Object.values(table.views)) view.events.emit('configChanged')
    }
  }

  private _createTablesFromMetadata(tableDefs: Record<string, TableMetadata>): void {
    this.tables = {}
    for (const [name, td] of Object.entries(tableDefs)) {
      const table = DataTable.fromJson(td)
      table.setDataSet(this)
      this.tables[name] = table
    }
  }

  private _applyNormalizedMetadata(normalized: DataSetMetadata): void {
    for (const unsubscribe of this._fieldCascadeListeners.values()) unsubscribe()
    this._fieldCascadeRuntime?.destroy()
    this._fieldCascadeRuntime = undefined
    this._optionFillRuntime?.destroy()
    this._optionFillRuntime = undefined
    this.dataSetName = normalized.dataSetName
    this.schemaVersion = normalized.schemaVersion ?? 2
    this.resourceRelations = undefined
    this.viewCascades = normalized.viewCascades
    this.version = normalized.version
    this.pageId = normalized.pageId
    this.saveChangesConfig = normalized.saveChanges
    this.layout = normalized.layout
    this._childCascadeIdx.clear()
    this._parentCascadeIdx.clear()
    this._createTablesFromMetadata(normalized.tables)
    this.resourceRelations = normalized.resourceRelations?.map(relation => ResourceRelationDefinition.normalize(relation, this.tables))
    this._rebuildDataLinks()
  }

    /** 执行 replace From Json 操作。 */
replaceFromJson(json: DataSetMetadata | Record<string, unknown> | string): void {
    this._assertNotDestroyed()
    const candidate = DataSet.fromJson(json)
    let normalized: DataSetMetadata
    try { normalized = normalizeDataSetMetadata(candidate.toJson()) } finally { candidate.destroy() }
    if (normalized.scenarioId !== this.scenarioId) {
      throw new Error('DataSet.replaceFromJson: 场景身份不可变更，请重新装配运行 DataSet')
    }

    for (const table of Object.values(this.tables)) {
      table.destroy()
      table.dataSet = undefined
    }

    this._applyNormalizedMetadata(normalized)
    this._rebindActiveSubscriptions()
  }

    /** 执行 list Snapshots 操作。 */
listSnapshots(options?: DataSetHistoryListOptions): DataSetHistorySnapshot[] {
    return listDataSetSnapshots(buildDataSetHistoryScope(this, options), options)
  }

    /** 读取 Snapshot。 */
getSnapshot(selector: DataSetSnapshotSelector, options?: DataSetHistoryListOptions): DataSetHistorySnapshot | null {
    return getDataSetSnapshot(buildDataSetHistoryScope(this, options), selector, options)
  }

    /** 执行 commit Snapshot 操作。 */
commitSnapshot(options?: DataSetCommitSnapshotOptions): DataSetHistorySnapshot {
    const latestHistoryVersion = this.listSnapshots(options)[0]?.version ?? 0
    const timestamp = options?.timestamp ?? Date.now()
    const nextVersion = options?.bumpVersion === false
      ? Math.max(this.version ?? 0, latestHistoryVersion)
      : Math.max(this.version ?? 0, latestHistoryVersion) + 1

    this.version = nextVersion

    const committed = commitDataSetSnapshot(this, {
      ...options,
      dataSetName: this.dataSetName,
      ...(options?.pageId !== undefined
        ? { pageId: options.pageId }
        : this.pageId !== undefined
          ? { pageId: this.pageId }
          : {}),
      version: nextVersion,
      timestamp,
    })

    if (committed) {
      return committed
    }

    return {
      id: `${nextVersion}-${timestamp}`,
      version: nextVersion,
      timestamp,
      dataSetName: this.dataSetName,
      ...(this.pageId !== undefined ? { pageId: this.pageId } : {}),
      ...(options?.label ? { label: options.label } : {}),
      ...(options?.summary ? { summary: options.summary } : {}),
      snapshot: this.toJson(),
      ...(options?.sourceData ? { sourceData: deepClone(options.sourceData) } : {}),
    }
  }

    /** 执行 restore Snapshot 操作。 */
restoreSnapshot(selector: DataSetSnapshotSelector, options?: DataSetHistoryListOptions): DataSetHistorySnapshot | null {
    const entry = this.getSnapshot(selector, options)
    if (!entry) return null
    this.replaceFromJson(entry.snapshot)
    this.version = entry.version
    return entry
  }

  // ===== 结构变更 =====

  /**
   * 动态添加一张表（含 default 视图）。
   * @returns 新建的 DataTable 实例
   * @throws 空间已释放或表名已存在时抛 Error
   */
  addTable(tableName: string, columns: DataColumn[]): DataTable {
    this._assertNotDestroyed()
    if (this.tables[tableName]) {
      throw new Error(`Table "${tableName}" already exists in DataSet "${this.dataSetName}"`)
    }

    const table = new DataTable(tableName, columns)
    return this._attachNewTable(table)
  }

  /**
   * 按需将原生表定义加入当前空间，保留模型绑定、资源、字段及命名视图配置。
   * 不替换已有表/视图/草稿，不查询数据、不授予权限、不绑定查询或保存owner；调用方继续绑定该资源的正式owner。
   * 新视图进入当前DataSet的订阅和释放链；重复表名、无效定义或已释放空间明确报错。
   */
  addTableFromJson(metadata: TableMetadata | Record<string, unknown>): DataTable {
    this._assertNotDestroyed()
    const table = DataTable.fromJson(metadata)
    try {return this._attachNewTable(table)}
    catch (cause) {table.destroy();throw cause}
  }

  private _assertNotDestroyed(): void {
    if (this.destroyed) throw new Error(`DataSet "${this.dataSetName}" has been destroyed`)
  }

  private _attachNewTable(table: DataTable): DataTable {
    if (this.tables[table.tableName]) throw new Error(`Table "${table.tableName}" already exists in DataSet "${this.dataSetName}"`)
    this.tables[table.tableName] = table
    table.setDataSet(this)
    table.forEachView(view => this._subscribeNewView(view))
    return table
  }

  /**
   * 检查指定表能否删除，不改变 DataSet。
   * 与 removeTable 共用完整 resourceRelations（含 filterExpression）及 viewCascades 引用校验。
   * @throws 表不存在或仍被关系/级联引用时抛 Error。
   */
  assertCanRemoveTable(tableName: string): void {
    this.assertRemovableTable(tableName)
  }

  /**
   * 删除未被数据资源关系或 DataView 输入级联引用的数据表。
   * fail-fast：若仍被 resourceRelations / viewCascades 引用，则拒绝删除。
   */
  removeTable(tableName: string): void {
    this._assertNotDestroyed()
    const table = this.assertRemovableTable(tableName)

    table.destroy()
    table.dataSet = undefined
    const { [tableName]: _removed, ...rest } = this.tables
    this.tables = rest
  }

  /** 执行表删除的完整无副作用预检并返回通过校验的表实例。 */
  private assertRemovableTable(tableName: string): DataTable {
    const table = this.tables[tableName]
    if (!table) throw new Error(`Table "${tableName}" not found in DataSet "${this.dataSetName}"`)

    const relatedRelation = (this.resourceRelations ?? []).find(
      rel => rel.parentTable === tableName || rel.childTable === tableName || this._relationReferencesTable(rel, tableName),
    )
    if (relatedRelation) {
      throw new Error(`Table "${tableName}" is referenced by resourceRelations, remove resource relation first`)
    }

    const relatedCascade = (this.viewCascades ?? []).find(
      dep => dep.kind === 'field'
        ? dep.tableName === tableName || (dep.optionsView.scope === undefined && dep.optionsView.tableName === tableName)
          || dep.parents.some(parent => parent.tableName === tableName)
        : dep.parentTable === tableName || dep.childTable === tableName,
    )
    if (relatedCascade) {
      throw new Error(`Table "${tableName}" is referenced by viewCascades, remove cascade first`)
    }
    return table
  }

  private _relationReferencesTable(relation: DataResourceRelation, tableName: string): boolean {
    return ResourceRelationDefinition.referencesTable(relation.filterExpression, tableName)
  }

  private _resolveResourceRelationIndex(selector: {
    parentTable: string
    childTable: string
    relationId?: string
    parentField?: string
    childField?: string
  }): number {
    const matches = (this.resourceRelations ?? [])
      .map((relation, index) => ({ relation, index }))
      .filter(({ relation }) => {
        if (relation.parentTable !== selector.parentTable || relation.childTable !== selector.childTable) return false
        if (selector.relationId !== undefined && relation.relationId !== selector.relationId) return false
        if (selector.parentField !== undefined && !this._relationHasField(relation, selector.parentField, 'parent')) return false
        if (selector.childField !== undefined && !this._relationHasField(relation, selector.childField, 'child')) return false
        return true
      })

    if (matches.length === 0) {
      throw new Error(`Relation ${selector.parentTable}→${selector.childTable} not found`)
    }
    if (matches.length > 1) {
      throw new Error(`Relation ${selector.parentTable}→${selector.childTable} is ambiguous, specify relationId`)
    }
    const match = matches[0]
    if (!match) {
      throw new Error(`Relation ${selector.parentTable}→${selector.childTable} not found`)
    }
    return match.index
  }

  private _relationHasField(relation: DataResourceRelation, fieldName: string, side: 'parent' | 'child'): boolean {
    return ResourceRelationDefinition.referencesField({expression: relation.filterExpression,
      parentTable: relation.parentTable, childTable: relation.childTable,
      tableName: side === 'parent' ? relation.parentTable : relation.childTable, fieldName})
  }

  private _resolveCascadeIndex(selector: DataViewCascadeSelector, required = true): number {
    if (!isRecord(selector)) throw new Error('Cascade selector must be an object')
    const endpoints = [selector.parentTable, selector.parentViewId, selector.childTable, selector.childViewId]
    const hasEndpoints = endpoints.some(value => value !== undefined)
    if ((selector.cascadeId !== undefined && (typeof selector.cascadeId !== 'string' || !selector.cascadeId.trim()))
      || (hasEndpoints && endpoints.some(value => typeof value !== 'string' || !value.trim()))
      || (!hasEndpoints && selector.cascadeId === undefined)) throw new Error('Cascade selector requires an identity or complete endpoints')
    const matches = (this.viewCascades ?? []).flatMap((cascade, index) => {
      if (selector.cascadeId !== undefined && cascade.cascadeId !== selector.cascadeId) return []
      if (hasEndpoints && (cascade.kind === 'field'
        || cascade.parentTable !== selector.parentTable || cascade.parentViewId !== selector.parentViewId
        || cascade.childTable !== selector.childTable || cascade.childViewId !== selector.childViewId)) return []
      return [index]
    })
    if (matches.length > 1) throw new Error('Cascade selector is ambiguous; provide cascadeId')
    const index = matches[0] ?? -1
    if (required && index < 0) throw new Error('Cascade not found')
    return index
  }

  /** 按唯一身份读取级联；旧 query 也可使用完整端点，歧义会报错。 */
  getCascade(selector: DataViewCascadeSelector): DataViewCascade | undefined {
    const index = this._resolveCascadeIndex(selector, false)
    return this.viewCascades?.[index]
  }

  /**
   * 添加 DataResourceRelation（数据资源字段关系）。
   * @throws 引用的表/字段不存在或关系已重复时抛 Error
   */
  addResourceRelation(params: DataResourceRelationInput): DataResourceRelation {
    this._assertNotDestroyed()
    const relation = ResourceRelationDefinition.normalize(params, this.tables)
    const parentTable = this.getTable(relation.parentTable)
    const childTable = this.getTable(relation.childTable)
    if (!parentTable) throw new Error(`Parent table "${relation.parentTable}" not found`)
    if (!childTable) throw new Error(`Child table "${relation.childTable}" not found`)
    const duplicate = (this.resourceRelations ?? []).some(existing => relation.relationId !== undefined
      ? existing.relationId === relation.relationId
      : JSON.stringify(existing.filterExpression) === JSON.stringify(relation.filterExpression)
        && existing.parentTable === relation.parentTable && existing.childTable === relation.childTable)
    if (duplicate) throw new Error(`Relation ${relation.parentTable}→${relation.childTable} already exists`)
    this.resourceRelations = [...(this.resourceRelations ?? []), relation]
    this._rebuildDataLinks()
    return relation
  }

  /**
   * 更新 DataResourceRelation。
   * 若存在多个同 parentTable→childTable 的关系，必须显式指定 parentField/childField 消歧。
   */
  updateResourceRelation(
    selector: {
      parentTable: string
      childTable: string
      relationId?: string
      parentField?: string
      childField?: string
    },
    updates: Partial<DataResourceRelation>,
  ): DataResourceRelation {
    this._assertNotDestroyed()
    const idx = this._resolveResourceRelationIndex(selector)
    const current = this.resourceRelations?.[idx]
    if (!current) {
      throw new Error(`Relation ${selector.parentTable}→${selector.childTable} not found`)
    }
    const next = ResourceRelationDefinition.normalize({...current, ...updates}, this.tables)
    if (!this.getTable(next.parentTable) || !this.getTable(next.childTable)) throw new Error('Relation endpoints must reference existing tables')

    const duplicate = (this.resourceRelations ?? []).some((relation, relationIndex) => {
      if (relationIndex === idx) return false
      if (next.relationId !== undefined && relation.relationId === next.relationId) return true
      return next.relationId === undefined && relation.parentTable === next.parentTable && relation.childTable === next.childTable
        && JSON.stringify(relation.filterExpression) === JSON.stringify(next.filterExpression)
    })
    if (duplicate) {
      throw new Error(`Relation ${next.parentTable}→${next.childTable} already exists`)
    }

    this.resourceRelations = (this.resourceRelations ?? []).map((relation, relationIndex) => relationIndex === idx ? next : relation)
    this._rebuildDataLinks()
    return next
  }

  /**
   * 删除 DataResourceRelation。
   * @throws 关系不存在时抛 Error
   */
  removeResourceRelation(selector: {
    parentTable: string
    childTable: string
    relationId?: string
    parentField?: string
    childField?: string
  }): void
  removeResourceRelation(selector: {
    parentTable: string
    childTable: string
    relationId?: string
    parentField?: string
    childField?: string
  }): void {
    this._assertNotDestroyed()
    const idx = this._resolveResourceRelationIndex(selector)
    const relation = this.resourceRelations?.[idx]
    if (!relation) {
      throw new Error(`Relation ${selector.parentTable}→${selector.childTable} not found`)
    }

    this.resourceRelations = (this.resourceRelations ?? []).filter((_item, index) => index !== idx)
    this._rebuildDataLinks()
  }

  private _assertCascadeShape(cascade: DataViewQueryCascade): void {
    const input: unknown = cascade
    const allowed = ['kind', 'cascadeId', 'sourceRelationId', 'parentTable', 'parentViewId',
      'childTable', 'childViewId', 'filterBindings', 'inputBindings', 'when', 'autoLoad']
    if (!isRecord(input) || Object.keys(input).some(key => !allowed.includes(key))
      || (input['kind'] !== undefined && input['kind'] !== 'query')
      || [input['parentTable'], input['parentViewId'], input['childTable'], input['childViewId']]
        .some(value => typeof value !== 'string' || !value.trim())
      || !Array.isArray(input['filterBindings'])) throw new Error('QUERY_CASCADE_CONFIG: invalid query definition')
    const parentTable = this.getTable(cascade.parentTable)
    if (!parentTable) throw new Error(`Parent table "${cascade.parentTable}" not found`)
    const childTable = this.getTable(cascade.childTable)
    if (!childTable) throw new Error(`Child table "${cascade.childTable}" not found`)
    const parentView = parentTable.getView(cascade.parentViewId)
    if (!parentView) throw new Error(`Parent view "${cascade.parentTable}:${cascade.parentViewId}" not found`)
    const childView = childTable.getView(cascade.childViewId)
    if (!childView) throw new Error(`Child view "${cascade.childTable}:${cascade.childViewId}" not found`)
    const inputBindings = DataViewQueryCascadeInputs.parse(cascade.inputBindings)
    DataViewQueryCascadeInputs.parseFilters(cascade.filterBindings)
    for (const condition of DataViewQueryCascadeInputs.parseWhen(cascade.when)) {
      if (!parentView.columns.some(column => column.name === condition.field)) throw new Error(`QUERY_CASCADE_INPUT: Source field ${condition.field} not found`)
    }
    if (cascade.filterBindings.length === 0 && inputBindings.length === 0) {
      throw new Error(`Cascade ${cascade.parentTable}:${cascade.parentViewId}→${cascade.childTable}:${cascade.childViewId} requires filterBindings`)
    }
    for (const binding of inputBindings) {
      for (const field of [binding.sourceField, binding.when?.field]) {
        if (field !== undefined && !parentView.columns.some(column => column.name === field)) {
          throw new Error(`QUERY_CASCADE_INPUT: Source field "${field}" not found in view "${cascade.parentTable}:${cascade.parentViewId}"`)
        }
      }
    }
    for (const binding of cascade.filterBindings) {
      if (binding.sourceField !== undefined && !parentView.columns.some(column => column.name === binding.sourceField)) {
        throw new Error(`Source field "${binding.sourceField}" not found in view "${cascade.parentTable}:${cascade.parentViewId}"`)
      }
      if (!childView.columns.some(column => column.name === binding.targetField)) {
        throw new Error(`Target field "${binding.targetField}" not found in view "${cascade.childTable}:${cascade.childViewId}"`)
      }
    }
  }

  /**
   * 添加 DataViewCascade（DataView 输入级联）。
   * @throws 级联引用非法或重复时抛 Error
   */
  addCascade(cascade: DataViewCascade): DataViewCascade {
    this._assertNotDestroyed()
    if (cascade.kind === 'field') {
      const next = DataViewFieldCascadeDefinition.parse(cascade)
      DataViewFieldCascadeDefinition.validateAll([...(this.viewCascades ?? []), next])
      DataViewFieldCascadeDefinition.validateRuntime([next], this)
      this.viewCascades = [...(this.viewCascades ?? []), next]
      this._rebuildDataLinks()
      return next
    }
    this._assertCascadeShape(cascade)
    const dup = (this.viewCascades ?? []).some(dep => {
      if (dep.kind === 'field') return dep.cascadeId === cascade.cascadeId
      if (cascade.cascadeId !== undefined && dep.cascadeId === cascade.cascadeId) return true
      return dep.parentTable === cascade.parentTable
        && dep.parentViewId === cascade.parentViewId
        && dep.childTable === cascade.childTable
        && dep.childViewId === cascade.childViewId
        && JSON.stringify(dep.filterBindings) === JSON.stringify(cascade.filterBindings)
        && JSON.stringify(dep.inputBindings) === JSON.stringify(cascade.inputBindings)
    })
    if (dup) {
      throw new Error(`Cascade ${cascade.parentTable}:${cascade.parentViewId}→${cascade.childTable}:${cascade.childViewId} already exists`)
    }

    const next = deepClone(cascade)
    const candidates = [...(this.viewCascades ?? []), next]
    DataViewQueryCascadeInputs.validateAll(candidates)
    const fields = DataViewFieldCascadeDefinition.validateAll(candidates)
    DataViewFieldCascadeDefinition.validateRuntime(fields, this)
    this.viewCascades = candidates
    this._rebuildDataLinks()
    return next
  }

  /**
   * 更新 DataViewCascade。
   * 资源关系与输入级联独立；这里只校验 DataView 端点和字段绑定。
   */
  updateCascade(
    selector: DataViewCascadeSelector,
    updates: Partial<DataViewCascade>,
  ): DataViewCascade {
    this._assertNotDestroyed()
    const idx = this._resolveCascadeIndex(selector)
    const current = this.viewCascades?.[idx]
    if (!current) throw new Error('Cascade not found')
    if (!isRecord(updates)) throw new Error('Cascade updates must be an object')
    if (Object.hasOwn(updates, 'kind') && (updates.kind ?? 'query') !== (current.kind ?? 'query')) {
      throw new Error('Cascade kind cannot be changed')
    }
    let next: DataViewCascade
    if (current.kind === 'field') {
      next = DataViewFieldCascadeDefinition.parse({...current, ...updates})
    } else {
      const {kind, ...queryUpdates} = updates
      if (kind === 'field') throw new Error('Cascade kind cannot be changed')
      const candidate = deepClone({...current, ...queryUpdates, ...(kind === undefined ? {} : {kind})})
      this._assertCascadeShape(candidate)
      if ((this.viewCascades ?? []).some((dep, index) => index !== idx && dep.kind !== 'field'
        && dep.parentTable === candidate.parentTable && dep.parentViewId === candidate.parentViewId
        && dep.childTable === candidate.childTable && dep.childViewId === candidate.childViewId
        && JSON.stringify(dep.filterBindings) === JSON.stringify(candidate.filterBindings)
        && JSON.stringify(dep.inputBindings) === JSON.stringify(candidate.inputBindings))) {
        throw new Error('Cascade already exists')
      }
      next = candidate
    }
    const candidates = (this.viewCascades ?? []).map((item, index) => index === idx ? next : item)
    DataViewQueryCascadeInputs.validateAll(candidates)
    const fields = DataViewFieldCascadeDefinition.validateAll(candidates)
    DataViewFieldCascadeDefinition.validateRuntime(fields, this)
    this.viewCascades = candidates
    this._rebuildDataLinks()
    return next
  }

  /**
   * 删除 DataViewCascade。
   * @throws 级联不存在时抛 Error
   */
  removeCascade(selector: DataViewCascadeSelector): void {
    this._assertNotDestroyed()
    const idx = this._resolveCascadeIndex(selector)
    this.viewCascades = (this.viewCascades ?? []).filter((_item, index) => index !== idx)
    this._rebuildDataLinks()
  }

  getFieldCascadeState(address: DataViewFieldCascadeAddress): DataViewFieldCascadeState {
    if (!this._fieldCascadeRuntime) throw new Error('FIELD_CASCADE_RUNTIME: 未初始化')
    return this._fieldCascadeRuntime.getState(address)
  }

  refreshFieldCascade(address: DataViewFieldCascadeAddress): Promise<DataViewFieldCascadeState> {
    if (!this._fieldCascadeRuntime) throw new Error('FIELD_CASCADE_RUNTIME: 未初始化')
    return this._fieldCascadeRuntime.refresh(address)
  }

  onFieldCascadeChange(listener: (address: DataViewFieldCascadeAddress, state: DataViewFieldCascadeState) => void): () => void {
    if (!this._fieldCascadeRuntime) throw new Error('FIELD_CASCADE_RUNTIME: 未初始化')
    this._fieldCascadeListeners.get(listener)?.()
    this._fieldCascadeListeners.set(listener, this._fieldCascadeRuntime.onChange(listener))
    return () => {
      this._fieldCascadeListeners.get(listener)?.()
      this._fieldCascadeListeners.delete(listener)
    }
  }

  // ===== 数据访问 =====

  /**
   * 销毁 DataSet 及其所有 DataTable/DataView 的资源。
   *
   * 调用后：
   * - 所有 `onAnyViewChange` / `on('loadSuccess'|'loadError')` 订阅被清理
   * - 所有 DataView 的 destroy() 被调用（清理级联、CRUD、计算列、脏追踪等委托）
   * - 共享 HTTP 客户端引用被释放
   * - 标记为已销毁；结构注册和替换拒绝，重复释放不执行
   *
   * 使用场景：页面调用 dispose 时释放其拥有的 DataSet。
   */
  destroy(): void {
    if (this._destroyed) return
    this._destroyed = true
    this._fieldCascadeRuntime?.destroy()
    this._fieldCascadeRuntime = undefined
    this._optionFillRuntime?.destroy()
    this._optionFillRuntime = undefined
    this._fieldCascadeListeners.clear()

    // 1. 清理 DataSet 级别的事件订阅
    for (const entry of this._activeViewSubs) {
      for (const callbacks of entry.unsubs.values()) for (const unsubscribe of callbacks) unsubscribe()
      entry.unsubs.clear()
    }
    this._activeViewSubs.length = 0

    for (const entry of this._activeOnSubs) {
      for (const callbacks of entry.unsubs.values()) for (const unsubscribe of callbacks) unsubscribe()
      entry.unsubs.clear()
    }
    this._activeOnSubs.length = 0

    // 2. 销毁所有 DataTable 下的 DataView
    for (const table of Object.values(this.tables)) {
      table.forEachView(view => view.destroy())
    }

    // 3. 释放共享 HTTP 客户端引用
    this._sharedHttpClient = undefined
    this._appServices = undefined
    this._pageRoute = undefined
  }

  /** @internal 是否已销毁 */
  private _destroyed = false

  /** 数据集是否已被销毁 */
  get destroyed(): boolean {
    return this._destroyed
  }

  /**
   * 获取数据表
   * @param name 表名
   * @returns 数据表实例
   */
  getTable(name: string): DataTable | undefined {
    return this.tables[name]
  }

  /**
   * 获取已存在的数据视图（不会创建新视图）
   */
  getView(tableName: string, viewId = 'default'): DataView | undefined {
    const t = this.getTable(tableName)
    if (!t) return undefined
    return t.getView(viewId)
  }

  private _peerResolver: ((scenarioId: string) => DataSet | undefined) | undefined

  /**
   * 绑定同一页面运行实例中的同伴 DataSet 解析器；选项来源声明 scope 时经此解析，不推导首空间或同名表。
   * @returns 解除本次绑定。
   */
  bindPeerDataSets(resolver: (scenarioId: string) => DataSet | undefined): () => void {
    this._peerResolver = resolver
    return () => { if (this._peerResolver === resolver) this._peerResolver = undefined }
  }

  /**
   * 解析选项来源视图：无 scope 时 tableName 为本 DataSet 表键；有 scope 时为同伴 DataSet 的正式模型名称，scope 不得指向自身。
   * 同伴未绑定、未装配或已销毁时抛错；模型名称不唯一由完整视图键解析拒绝。
   */
  resolveOptionView(source: Readonly<{ scope?: string; tableName: string; viewId?: string }>): DataView | undefined {
    const viewId = source.viewId ?? 'default'
    if (source.scope === undefined) return this.getView(source.tableName, viewId)
    if (source.scope === this.scenarioId) throw new Error(`OPTION_SOURCE_SCOPE: 本空间选项来源不声明 scope ${source.tableName}@${viewId}`)
    const peer = this._peerResolver?.(source.scope)
    if (!peer || peer.destroyed) throw new Error(`OPTION_SOURCE_SCOPE: 选项来源空间未装配 ${source.scope}`)
    return resolveDataViewKey(buildDataViewKey(source.tableName, viewId, source.scope), peer)
  }

  private saveJournalIds(view: DataView, selected?: Array<string | number>): Array<string | number> {
    if (selected !== undefined) return [...new Set(selected)]
    const ids = new Set<string | number>([
      ...view.dirtyTracking.pendingCreateIds,
      ...view.dirtyTracking.dirtyRowIds,
      ...view.dirtyTracking.pendingDeleteIds,
      ...view.editingRows.map(row => view.getPkKey(row)).filter((id): id is string | number => id !== undefined),
    ])
    return [...ids]
  }

  private saveJournalPendingSignature(view: DataView, ids: ReadonlyArray<string | number>, includeEditing = true): string {
    return saveRecoveryDigest(JSON.stringify(ids.map(id => ({
      id,
      row: view.rows.find(candidate => view.getPkKey(candidate) === id),
      ...(includeEditing ? {editing: view.getEditingRow(id)} : {}),
      dirty: view.getDirtyChanges(id),
      create: view.dirtyTracking.isPendingCreate(id),
      change: view.dirtyTracking.hasPendingChanges(id),
      delete: view.dirtyTracking.isPendingDelete(id),
    }))))
  }

  private captureSaveJournalDraft(view: DataView, ids: ReadonlyArray<string | number>, includeEditing = true): (allowWithdrawn?: boolean) => boolean {
    const captures = ids.map(id => ({
      id,
      matches: view[captureDataViewPendingDraft](id, includeEditing),
      signature: this.saveJournalPendingSignature(view, [id], includeEditing),
    }))
    return (allowWithdrawn = false) => captures.every(({id, matches, signature}) => {
      if (allowWithdrawn && (!includeEditing || !view.hasEditingChanges(id)) && !view.dirtyTracking.hasPendingChanges(id)) return true
      return matches() && this.saveJournalPendingSignature(view, [id], includeEditing) === signature
    })
  }

  private createSaveJournal(phases: readonly DataSetSaveChangesOptions[]): DataSetSaveJournalRecord {
    const built = phases.map(options => ({
      options: {
        ...(options.views === undefined ? {} : {views: options.views.map(view => ({...view, ...(view.ids === undefined ? {} : {ids: [...view.ids]})}))}),
        ...(options.applyEditingRows === undefined ? {} : {applyEditingRows: options.applyEditingRows}),
        ...(options.mode === undefined ? {} : {mode: options.mode}),
        ...(options.transaction === undefined ? {} : {transaction: {...options.transaction}}),
      },
      views: this.resolveSaveChangesTargets(options).flatMap(target => {
        const ids = this.saveJournalIds(target.view, target.ids)
        if (ids.length === 0 && !target.view.hasUnconfirmedSave) return []
        const table = target.view.dataTable
        if (this.scenarioId !== undefined && table?.dataSet !== this) {
          throw new Error('DATA_SET_SAVE_IDENTITY: 保存视图不属于当前场景运行实例')
        }
        const owner: DataSetSaveJournalView['owner'] = table?.resourceType === 'command' ? 'command'
          : table?.resourceType === 'file'
            ? table.resourceId === 'pagedata.json' || table.resourceId?.startsWith('pagedata:') ? 'pagedata' : 'file'
            : 'database'
        return [{
          view: target.view, tableName: target.view.tableName, viewId: target.view.viewId, ids,
          resourceType: table?.modelBinding !== undefined && table.resourceType === undefined
            ? 'database-table' : table?.resourceType, owner, state: 'pending' as const,
          originalError: undefined, matchesPendingDraft: this.captureSaveJournalDraft(target.view, ids), draftDiscarded: false,
          ...(options.applyEditingRows === false ? {matchesStagedDraft: this.captureSaveJournalDraft(target.view, ids, false)} : {}),
        }]
      }),
    }))
    return {
      batchId: `${this.scenarioId ?? this.dataSetName}:${++this._saveJournalBatchSequence}`,
      phases: built, prepared: false, completedPhases: 0, completed: false, retainedDraft: false,
    }
  }

  private selectSaveJournal(phases: readonly DataSetSaveChangesOptions[], prepare = false): DataSetSaveJournalRecord {
    const current = this._saveJournal
    if (current && !current.completed) {
      if (this.saveJournalMatches(phases, current)) return current
      if (prepare || current.prepared) throw new Error('DATA_SET_SAVE_JOURNAL_CONFLICT: 原保存批次未结束或目标不匹配')
    }
    const journal = this.createSaveJournal(phases)
    if (!current || current.completed) this._saveJournal = journal
    return journal
  }

  /** Capture the view instances and row selection before any asynchronous preflight. */
  prepareSaveJournal(options: DataSetSaveChangesOptions = {}): DataSetSaveJournal {
    this.selectSaveJournal([options], true).prepared = true
    return this.saveJournal
  }

  /** Capture the ordered phases under the same journal. */
  prepareSaveJournalPhases(phases: readonly DataSetSaveChangesOptions[]): DataSetSaveJournal {
    if (phases.length === 0) throw new Error('DATA_SET_SAVE_JOURNAL_PHASE: 至少需要一个阶段')
    this.selectSaveJournal(phases, true).prepared = true
    return this.saveJournal
  }

  private saveJournalOptionSignature(options:DataSetSaveChangesOptions):string{
    const canonical=(value:unknown):unknown=>{
      if(Array.isArray(value))return value.map(canonical)
      if(value!==null&&typeof value==='object')return Object.fromEntries(
        Object.entries(value).sort(([left],[right])=>left.localeCompare(right)).map(([key,item])=>[key,canonical(item)]))
      return value
    }
    const value={applyEditingRows:options.applyEditingRows,mode:options.mode,transaction:options.transaction,
      views:options.views===undefined?'all':options.views.map(view=>({tableName:view.tableName,viewId:view.viewId,ids:view.ids}))}
    return JSON.stringify(canonical(value))
  }

  private saveJournalMatches(
    phases: readonly DataSetSaveChangesOptions[],
    journal = this._saveJournal,
  ): boolean {
    return journal?.phases.length === phases.length && phases.every((phase, index) => {
      const stored = journal.phases[index]
      return stored !== undefined && this.saveJournalOptionSignature(phase) === this.saveJournalOptionSignature(stored.options)
    })
  }

  private journalViewOptions(
    options: DataSetSaveChangesOptions,
    records: readonly DataSetSaveJournalViewRecord[],
  ): DataSetSaveChangesOptions {
    return { ...options, views: records.map(({ tableName, viewId, ids }) => ({ tableName, viewId, ids: [...ids] })) }
  }

  private assertJournalViews(records: readonly DataSetSaveJournalViewRecord[], checkDraft: boolean): void {
    for (const record of records) {
      const view = this.getView(record.tableName, record.viewId)
      if (view !== record.view || view.destroyed
        || (checkDraft && record.state !== 'unknown' && !record.matchesPendingDraft())) {
        throw new Error('DATA_SET_SAVE_JOURNAL_CHANGED: 原待派发范围的视图或草稿已变化')
      }
    }
  }

  /** Cancel an explicitly prepared, never-dispatched save journal without touching view drafts. */
  cancelPreparedSaveJournal(options:DataSetSaveChangesOptions={},batchId?:string|null):DataSetSaveJournal{
    const journal=this._saveJournal
    if(!journal||batchId!==undefined&&journal.batchId!==batchId||!this.saveJournalMatches([options]))return this.saveJournal
    if(journal.phases.some(phase=>phase.views.some(view=>view.state!=='pending'
      &&!(view.state==='not-applied'&&view.originalError instanceof DataSetSavePreflightError)))){
      throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 已派发或目标不匹配的保存不能取消')
    }
    if(journal.phases.some(phase=>phase.views.some(record=>{
      const view=this.getView(record.tableName,record.viewId)
      return view?.mutating===true||view?.hasUnconfirmedSave===true
    })))throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存已派发，不能取消')
    if(this._saveChangesInFlight>0)throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存预检仍在执行，不能取消')
    this._saveJournal=undefined
    return this.saveJournal
  }

  /** Explicitly abandon an unresolved journal after the owner has abandoned its source attempts. */
  abandonPreparedSaveJournal(batchId:string):DataSetSaveJournal{
    const journal=this._saveJournal
    if(!journal)return this.saveJournal
    if(journal.batchId!==batchId)throw new Error('DATA_SET_SAVE_JOURNAL_BATCH: 原保存批次已变化')
    if(journal.completed)throw new Error('DATA_SET_SAVE_JOURNAL_BATCH: 已完成批次不能放弃')
    if(this._saveChangesInFlight>0)throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存仍在执行，不能放弃')
    if(journal.phases.some(phase=>phase.views.some(record=>record.state==='unknown'
      &&this.getView(record.tableName,record.viewId)?.hasUnconfirmedSave===true))){
      throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 原来源仍持有未核验提交，不能放弃')
    }
    this._saveJournal=undefined
    return this.saveJournal
  }

  /** Release a fully settled journal while preserving edits made after its original capture. */
  releaseSettledSaveJournal(batchId:string):DataSetSaveJournal{
    const journal=this._saveJournal
    if(!journal)return this.saveJournal
    if(journal.batchId!==batchId)throw new Error('DATA_SET_SAVE_JOURNAL_BATCH: 原保存批次已变化')
    if(this._saveChangesInFlight>0)throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 原保存仍在执行')
    const views=journal.phases.flatMap(phase=>phase.views)
    if(views.some(view=>view.state==='pending'||view.state==='unknown')){
      throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 原保存仍有未结算来源')
    }
    if(!views.some(view=>view.state==='not-applied'||view.state==='applied'))return this.saveJournal
    this._saveJournal=undefined
    return this.saveJournal
  }

  private settleSaveJournal(
    execution: DataSetSaveExecution,
    error?: unknown,
    result?: CrudResult<DataSetSaveChangesResult>,
  ): void {
    const failure = error === undefined ? undefined : error instanceof Error ? error : new Error(String(error))
    for (const record of execution.records) {
      if (record.state === 'applied' || record.draftDiscarded) continue
      const dispatched = execution.dispatched.get(record.view)
      if (dispatched !== undefined && dispatched !== true) {
        record.state = dispatched.outcome()
        if (record.state === 'unknown') record.dispatch = dispatched
        else delete record.dispatch
      } else if (record.state === 'unknown') {
        continue
      } else {
        const receipt = result?.data?.viewResults.find(view => view.tableName === record.tableName && view.viewId === record.viewId)
        if (receipt && receipt.failedCount + receipt.failedEditingRows > 0) {
          record.state = 'not-applied'
        } else if (receipt && receipt.createdCount + receipt.savedCount + receipt.deletedCount > 0) {
          record.state = 'applied'
        } else if (dispatched === true || failure instanceof DataSetSavePreflightError) {
          record.state = 'not-applied'
        } else if (result && !record.view.destroyed
          && !record.ids.some(id => record.view.dirtyTracking.hasPendingChanges(id) || record.view.hasEditingChanges(id))) {
          record.state = 'not-applied'
          record.draftDiscarded = true
        }
      }
      if (record.state === 'unknown' || record.state === 'not-applied' && !record.draftDiscarded) {
        record.originalError ??= failure ?? result?.error ?? (result?.success === false ? new Error(result.message ?? '保存未完成') : undefined)
      }
    }
  }

  private refreshSaveJournalCompletion(journal = this._saveJournal): void {
    if (!journal) return
    let completed = 0
    for (const phase of journal.phases) {
      if (phase.views.every(view => view.state === 'applied' || view.draftDiscarded)) completed++
      else break
    }
    journal.completedPhases = completed
    journal.completed = completed === journal.phases.length
  }

  /** Current immutable projection of the original save batch; later drafts never replace an unresolved journal. */
  get saveJournal(): DataSetSaveJournal {
    const journal = this._saveJournal
    if (!journal) return Object.freeze({
      batchId: null, completed: false, completedPhases: 0, originalError: undefined,
      currentRecoverableAction: 'none', retainedDraft: false, phases: Object.freeze([]), views: Object.freeze([]),
    })
    const project = (record: DataSetSaveJournalViewRecord): DataSetSaveJournalView => Object.freeze({
      tableName: record.tableName, viewId: record.viewId, ids: Object.freeze([...record.ids]),
      resourceType: record.resourceType, owner: record.owner,
      completed: record.state === 'applied' || record.draftDiscarded,
      state: record.state, originalError: record.originalError,
    })
    const phases: DataSetSaveJournalPhase[] = journal.phases.map((phase, index) => {
      const views = phase.views.map(project)
      const state: DataSetSaveJournalPhase['state'] = views.every(view => view.completed) ? 'completed'
        : views.some(view => view.state === 'unknown') ? 'unknown'
          : views.some(view => view.state === 'not-applied') ? 'not-applied' : 'pending'
      return Object.freeze({index, completed: state === 'completed', state, views: Object.freeze(views)})
    })
    const views = Object.freeze(phases.flatMap(phase => phase.views))
    const originalError = views.find(view => view.originalError)?.originalError
    const hasUnknown = views.some(view => view.state === 'unknown')
    const hasNotApplied = views.some(view => view.state === 'not-applied' && !view.completed)
    const action: DataSetSaveRecoverableAction = journal.completed ? 'none'
      : hasUnknown ? 'verify-original-receipt'
        : hasNotApplied ? 'discard-not-applied'
          : journal.retainedDraft ? 'retain-draft' : 'continue-phase'
    return Object.freeze({
      batchId: journal.batchId, completed: journal.completed, completedPhases: journal.completedPhases,
      originalError, currentRecoverableAction: action, retainedDraft: journal.retainedDraft,
      phases: Object.freeze(phases), views,
    })
  }

  /** 消费资源层已确认的原派发对象。只结算已释放视图，不调来源或重发。 */
  settleConfirmedDetachedSaves(): DataSetSaveJournal {
    if (this.destroyed) throw new Error('DATA_SET_SAVE_JOURNAL_SCOPE: 原 DataSet 已释放')
    const journal = this._saveJournal
    if (!journal) return this.saveJournal
    if (this._saveDispatchOwner) throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 原保存仍在执行')
    for (const phase of journal.phases) {
      for (const record of phase.views) {
        if (record.state === 'unknown' && record.view.destroyed && record.dispatch?.outcome() === 'applied') {
          record.state = 'applied'
          delete record.dispatch
        }
      }
    }
    this.refreshSaveJournalCompletion(journal)
    return this.saveJournal
  }

  /** Verify only the original unknown captures and retain the first error for UI diagnosis. */
  async verifySaveJournal(): Promise<DataSetSaveJournal> {
    return (await this.verifyOriginalSaveJournal()).journal
  }

  private async verifyOriginalSaveJournal(): Promise<DataSetSaveVerification> {
    const settled=this.settleConfirmedDetachedSaves()
    const journal=this._saveJournal
    if(!journal)return {journal: settled}
    const originals = this.originalJournalRecords(journal)
    if (originals.length === 0) return {journal: settled}

    const completion = this._saveCompletion
    this._saveDispatchOwner = Symbol()
    this._saveChangesInFlight++
    try {
      const receipts = new Map<DataView, SaveChangesData>()
      const resolution = await this.withCascadeSuspended(() => DataView.resolveQuerySaves(originals.map(record => record.view), receipts))
      this.settleJournalRecovery(journal, originals, resolution)
      if (this._saveCompletion === completion) this.notifyRecoveredSave(journal, originals, receipts)
      const error = resolution.views.find(view => view.error !== undefined)?.error
      return {journal: this.saveJournal, ...(error === undefined ? {} : {error})}
    } finally {
      this._saveDispatchOwner = undefined
      this._saveChangesInFlight--
    }
  }

  /**
   * 按原批次核验指定实例持有的回执。批次结算后独立读取指定视图，不重发写入。
   * 读取失效、延期、失败或草稿清理失败均保留已取得的回执。
   */
  async verifySaveJournalAndRead(options: DataSetSaveJournalReadOptions): Promise<DataSetSaveJournalReadResult> {
    const {batchId, discardNotApplied} = options
    const permitted = new Set(options.receiptViews)
    const original = this._saveJournal
    if (original?.batchId !== batchId || this.destroyed
      || [...permitted].some(view => !this.ownsSaveRecoveryView(view))) {
      throw new Error('DATA_SET_SAVE_JOURNAL_SCOPE: 原保存批次或回执视图已失效')
    }
    const unknown = original.phases.flatMap(phase => phase.views).filter(view => view.state === 'unknown')
    const active = new Set(this.originalJournalRecords(original))
    if (unknown.length === 0 || unknown.some(record =>
      !(permitted.has(record.view) && active.has(record))
      && !(record.view.destroyed && record.dispatch?.outcome() === 'applied'))) {
      throw new Error('DATA_SET_SAVE_JOURNAL_SCOPE: 原保存捕获不属于当前核验视图')
    }

    const readbackTargets = [...new Set(options.readbackViews)].map(view => ({
      view, isOriginalScope: view[captureDataViewReadbackScope](),
    }))
    const verification = await this.verifyOriginalSaveJournal()
    let journal = verification.journal
    if (journal.batchId !== batchId) throw new Error('DATA_SET_SAVE_JOURNAL_BATCH: 原保存批次已变化')
    const states = new Set(journal.views.map(item => item.state))
    const settlement = states.has('unknown') ? 'unknown' : states.has('pending') ? 'pending'
      : states.has('not-applied') ? states.has('applied') ? 'partial' : 'not-applied' : 'confirmed'
    let draftCleanup: DataSetSaveJournalReadResult['draftCleanup'] = 'untouched'
    let cleanupError: Error | undefined
    let releaseError: Error | undefined
    let journalReleased = false
    if (discardNotApplied && journal.currentRecoverableAction === 'discard-not-applied' && this._saveJournal === original) {
      try {
        journal = this.discardSaveJournalNotApplied()
        draftCleanup = 'discarded'
      } catch (cause) {
        cleanupError = toError(cause)
        draftCleanup = 'retained'
        if (!states.has('pending') && !states.has('unknown')) {
          try {
            this.releaseSettledSaveJournal(batchId)
            journalReleased = true
          } catch (releaseCause) {
            releaseError = toError(releaseCause)
          }
        }
      }
    }
    const readbacks = journal.currentRecoverableAction === 'none'
      ? await Promise.all(readbackTargets.map(async ({view, isOriginalScope}): Promise<DataSetSaveJournalReadResult['readbacks'][number]> => {
        const isCurrent = () => this._saveJournal === original && this.ownsSaveRecoveryView(view) && isOriginalScope()
        const invalidated = {view, success: false, refreshStatus: 'invalidated'} as const
        if (!isCurrent()) return invalidated
        try {
          const result = await view.requestRefresh()
          return isCurrent() ? {view, ...result} : invalidated
        } catch (cause) {
          if (!isCurrent()) return invalidated
          return {view, success: false, refreshStatus: 'failed', message: toError(cause).message}
        }
      })) : []
    return {journal, settlement, draftCleanup, journalReleased, readbacks,
      ...(verification.error === undefined ? {} : {verificationError: verification.error}),
      ...(cleanupError === undefined ? {} : {cleanupError}), ...(releaseError === undefined ? {} : {releaseError})}
  }

  private ownsSaveRecoveryView(view: DataView): boolean {
    return !this.destroyed && !view.destroyed && view.dataSet === this && this.getView(view.tableName, view.viewId) === view
  }

  /** Resume only unfinished targets resolved by the original batch. */
  async continueSaveJournal(): Promise<DataSetPhasedSaveResult> {
    const journal = this._saveJournal
    if (!journal) return {success: true, completedPhases: 0, results: []}
    if (this.destroyed) throw new Error('DATA_SET_SAVE_JOURNAL_SCOPE: 原 DataSet 已释放')
    if (journal.phases.some(phase => phase.views.some(view =>
      view.state === 'unknown' || view.state === 'not-applied' && !view.draftDiscarded))) {
      throw new Error('DATA_SET_SAVE_JOURNAL_RECOVERY: 请先核验未知提交并显式丢弃已证明未应用的草稿')
    }
    if (this._saveDispatchOwner) throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 原保存仍在执行')
    return this.runSaveJournalPhases(journal)
  }

  private originalJournalRecords(journal: DataSetSaveJournalRecord): DataSetSaveJournalViewRecord[] {
    return journal.phases.flatMap(phase => phase.views).filter(record =>
      record.state === 'unknown' && this.getView(record.tableName, record.viewId) === record.view
      && record.dispatch?.matchesUnconfirmed(record.view) === true)
  }

  private settleJournalRecovery(
    journal: DataSetSaveJournalRecord,
    originals: readonly DataSetSaveJournalViewRecord[],
    resolution: DataSetSaveResolution,
  ): void {
    for (const record of originals) {
      const outcome = resolution.views.find(view => view.tableName === record.tableName && view.viewId === record.viewId)
      if (!outcome || record.state !== 'unknown') continue
      record.state = outcome.state === 'confirmed' ? 'applied' : outcome.state === 'not-applied' ? 'not-applied' : 'unknown'
      if (record.state !== 'unknown') delete record.dispatch
      record.originalError ??= outcome.error
    }
    this.refreshSaveJournalCompletion(journal)
  }

  /** 通知设计会话已确认的原回执，由会话独立安排下游续办。 */
  private notifyRecoveredSave(
    journal: DataSetSaveJournalRecord,
    originals: readonly DataSetSaveJournalViewRecord[],
    receipts: ReadonlyMap<DataView, SaveChangesData>,
  ): void {
    const handler = this._saveCompletion?.onRecovered
    if (!handler || this.destroyed || this._saveJournal !== journal) return
    const confirmed = originals.flatMap(record => {
      const receipt = receipts.get(record.view)
      return record.state === 'applied' && receipt
        ? [{...receipt, tableName: record.tableName, viewId: record.viewId, appliedEditingRows: 0, failedEditingRows: 0}] : []
    })
    if (confirmed.length === 0) return
    const result = emptyDataSetSaveChangesResult(confirmed.length)
    for (const view of confirmed) mergeViewResult(result, view)
    const owner = this._saveDispatchOwner
    this._saveDispatchOwner ??= Symbol()
    try {
      handler(result)
    } catch (cause) {
      dsLogger.error(`DATA_SET_SAVE_RECOVERY_HANDLER: ${toError(cause).message}`)
    } finally {
      this._saveDispatchOwner = owner
    }
  }

  private notifyPartialSave(journal: DataSetSaveJournalRecord, execution: DataSetSaveExecution): void {
    if (!this._saveCompletion?.onRecovered) return
    const receipts = new Map<DataView, SaveChangesData>()
    for (const [view, dispatched] of execution.dispatched) {
      if (dispatched === true) continue
      const receipt = dispatched.receipt()
      if (receipt) receipts.set(view, receipt)
    }
    this.notifyRecoveredSave(journal, execution.records, receipts)
  }

  /** Retain the original draft and journal without cancelling, replaying, or replacing it. */
  retainSaveJournalDraft(): DataSetSaveJournal {
    if (this._saveJournal) this._saveJournal.retainedDraft = true
    return this.saveJournal
  }

  /** Discard only a still-identical draft proven not applied; late edits force retention instead. */
  discardSaveJournalNotApplied(): DataSetSaveJournal {
    if (this.destroyed) throw new Error('DATA_SET_SAVE_JOURNAL_SCOPE: 原 DataSet 已释放')
    const journal = this._saveJournal
    if (!journal || journal.phases.some(phase => phase.views.some(view => view.state === 'unknown'))) {
      throw new Error('DATA_SET_SAVE_JOURNAL_UNKNOWN: 未确认提交不能丢弃')
    }
    const selected = journal.phases.flatMap(phase => phase.views)
      .filter(view => view.state === 'not-applied' && !view.draftDiscarded)
    if (selected.length === 0) return this.saveJournal
    for (const record of selected) {
      const view = this.getView(record.tableName, record.viewId)
      if (!view || view !== record.view || view.hasUnconfirmedSave
        || !record.matchesPendingDraft()) {
        throw new Error('DATA_SET_SAVE_JOURNAL_CHANGED: 原未应用草稿已变化，请保留而非覆盖或丢弃')
      }
    }
    for (const record of selected) {
      const view = this.getView(record.tableName, record.viewId)
      if (!view) throw new Error('DATA_SET_SAVE_JOURNAL_SCOPE: 原视图已释放')
      view.discardPendingChanges(record.ids)
      record.draftDiscarded = true
    }
    journal.retainedDraft = false
    this.refreshSaveJournalCompletion()
    return this.saveJournal
  }

  /** 保存当前实例的一条记录。原批次尚未结算时保留原状态、原草稿，拒绝新的独立保存。 */
  async saveRecord(view: DataView, id: string | number): Promise<DataSetSaveChangesResult> {
    if (!this.ownsSaveRecoveryView(view)) throw Error('DATA_SET_SAVE_IDENTITY: 保存视图不属于当前实例')
    if (view.hasUnconfirmedSave) throw Error('DATA_SET_SAVE_UNCONFIRMED: 请核验原保存结果')
    if (this._saveChangesInFlight > 0) throw Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存正在派发或结算')
    if (this._saveJournal && !this._saveJournal.completed) {
      throw Error('DATA_SET_SAVE_JOURNAL_CONFLICT: 原保存批次尚未结算')
    }
    const selection = {views: [{tableName:view.tableName, viewId:view.viewId, ids:[id]}]}
    const deleting = view.dirtyTracking.isPendingDelete(id)
    const prepared = this.prepareSaveJournal(selection)
    try {
      const result = await this.saveChanges(selection)
      const batch = result.data
      const receipt = batch?.viewResults[0]
      if (!result.success || receipt?.failedCount || receipt?.failedEditingRows) {
        throw Error(receipt?.failedErrors[String(id)] ?? result.message ?? result.error?.message ?? '原记录保存失败')
      }
      if (batch?.viewCount !== 1 || batch.viewResults.length !== 1 || receipt?.tableName !== view.tableName || receipt.viewId !== view.viewId
        || receipt.deletedCount !== (deleting ? 1 : 0) || receipt.createdCount + receipt.savedCount !== (deleting ? 0 : 1)) {
        throw Error('原记录没有已确认的保存回执')
      }
      return batch
    } catch (cause) {
      const current = this.saveJournal
      if (prepared.batchId && current.batchId === prepared.batchId && current.currentRecoverableAction === 'discard-not-applied') {
        this.releaseSettledSaveJournal(prepared.batchId)
      }
      throw cause
    }
  }

  /** 提交本实例单视图的变更，按实际回执结算。未确认提交只经原批次核验。 */
  async saveView(view: DataView): Promise<DataSetViewSaveOutcome> {
    if (!this.ownsSaveRecoveryView(view)) throw Error('DATA_SET_SAVE_IDENTITY: 保存视图不属于当前实例')
    const hasUnconfirmedSave = () => view.hasUnconfirmedSave
    if (hasUnconfirmedSave()) return {state: 'unknown', error: Error('保存结果未知，请核验原提交')}

    let result: CrudResult<DataSetSaveChangesResult>
    try {
      result = await this.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId}]})
    } catch (cause) {
      const error = toError(cause)
      const originalUnknown = this._saveJournal?.phases.some(phase => phase.views.some(record =>
        record.view === view && record.state === 'unknown' && record.originalError === error))
      const state = hasUnconfirmedSave() || originalUnknown ? 'unknown' : 'failed'
      return {state, error}
    }
    const receipt = result.data
    if (!receipt) return {state: 'failed', error: result.error ?? Error(result.message ?? '缺少保存回执')}

    const confirmed = receipt.createdCount + receipt.savedCount + receipt.deletedCount
    if (!result.success || receipt.failedCount > 0 || receipt.failedEditingRows > 0) {
      const error = result.error ?? Error(result.message ?? '部分或全部变更保存失败')
      return confirmed > 0 ? {state: 'partial', receipt, error} : {state: 'failed', error}
    }
    if (confirmed === 0) return {state: 'not-submitted'}
    if (receipt.followUpError) return {state: 'follow-up-failed', receipt, error: receipt.followUpError}
    return {state: 'confirmed', receipt}
  }

  /**
   * 保存 DataSet 范围内的编辑态和 staged 变更。
   *
   * 默认保存所有有变更视图；如果传入 views，则只保存指定视图/行。
   * 场景视图先捕获请求配置与变更，再按原查询 owner 串行分组保存；各来源独立确认，不提供跨来源事务。
   * 中途抛错时已确认视图保留接纳结果，未确认视图保留变更，不返回汇总成功结果；本地 CRUD 视图按资源关系顺序提交。
   * 来源明确持有未知提交时，本轮仅核验所选视图的原捕获，不应用新编辑或派发其他视图；剩余修改须随后显式保存。
   */
  async saveChanges(options: DataSetSaveChangesOptions = {}): Promise<CrudResult<DataSetSaveChangesResult>> {
    if (this._saveDispatchOwner) throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存正在派发或结算')
    const current = this._saveJournal
    const currentPhase = current && !current.completed ? current.phases[current.completedPhases] : undefined
    let journal = current && currentPhase
      && this.saveJournalOptionSignature(currentPhase.options) === this.saveJournalOptionSignature(options)
      ? current : this.selectSaveJournal([options])
    if (journal === current && !journal.prepared && journal.phases.length === 1 && this._saveChangesInFlight === 0
      && currentPhase?.views.every(record => record.state === 'not-applied')) {
      journal = this.createSaveJournal([options])
      this._saveJournal = journal
    }
    const phase = journal.phases[journal.completedPhases]
    if (!phase) throw new Error('DATA_SET_SAVE_JOURNAL_PHASE: 原保存阶段缺失')
    const records = phase.views.filter(record => record.state !== 'applied' && !record.draftDiscarded)
    if (journal === current && (journal.completedPhases > 0 || records.length < phase.views.length)
      && !records.some(record => record.state === 'unknown' || record.view.hasUnconfirmedSave)) {
      this.assertJournalViews(records.filter(record => record.state === 'pending'), true)
    }
    const effective = journal.prepared || records.length !== phase.views.length
      ? this.journalViewOptions(phase.options, records) : phase.options
    return this.saveWithJournal(journal, phase, effective)
  }

  private async saveWithJournal(
    journal: DataSetSaveJournalRecord,
    phase: DataSetSaveJournalPhaseRecord,
    options: DataSetSaveChangesOptions,
  ): Promise<CrudResult<DataSetSaveChangesResult>> {
    const completion = this._saveCompletion
    const preflight = Symbol()
    const records = phase.views.filter(record => record.state !== 'applied' && !record.draftDiscarded)
    const includeEditing = options.applyEditingRows ?? true
    const dispatchDraftMatches = new Map(records.map(record => {
      const matches = journal.prepared ? record.matchesStagedDraft ?? record.matchesPendingDraft
        : this.captureSaveJournalDraft(record.view, record.ids, includeEditing)
      return [record.view, () => matches(true)] as const
    }))
    phase.preflight = preflight
    this._saveChangesInFlight++
    const execution: DataSetSaveExecution = {
      options,
      records,
      dispatchDraftMatches,
      dispatched: new Map(),
      claimDispatch: () => {
        if (phase.preflight !== preflight || this._saveDispatchOwner) {
          throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存正在派发或结算，或预检已失效')
        }
        this.assertJournalViews(execution.records, false)
        if (!this._saveJournal || this._saveJournal.completed) this._saveJournal = journal
        this._saveDispatchOwner = preflight
      },
    }
    let result: CrudResult<DataSetSaveChangesResult>
    try {
      this.assertJournalViews(execution.records, false)
      result = await this.executeSaveChanges(execution)
      this.settleSaveJournal(execution, undefined, result)
      this.refreshSaveJournalCompletion(journal)
    } catch (error) {
      if (this._saveDispatchOwner === preflight || phase.preflight === preflight && !this._saveDispatchOwner) {
        this.settleSaveJournal(execution, error)
        this.refreshSaveJournalCompletion(journal)
        if (this._saveCompletion === completion) this.notifyPartialSave(journal, execution)
      }
      throw error
    } finally {
      if (this._saveDispatchOwner === preflight) this._saveDispatchOwner = undefined
      this._saveChangesInFlight--
    }
    if (this._saveCompletion !== completion || !completion) return result
    if (result.success && result.data) {
      try {
        await completion.handler(result, options)
      } catch (error) {
        return { ...result, data: { ...result.data, followUpError: toError(error) } }
      }
    } else this.notifyPartialSave(journal, execution)
    return result
  }

  /**
   * 注册数据集保存的唯一后续动作。可选结算通知同步接收恢复或中断批次中实际确认的分项，
   * 只登记后续工作，不在原核验期间执行写入。取消函数同时释放两个回调。
   */
  setSaveCompletionHandler(
    handler?: DataSetSaveCompletionHandler,
    onRecovered?: DataSetSaveRecoveryHandler,
  ): () => void {
    const previous = this._saveCompletion
    if ((!handler && onRecovered) || (previous && (previous.handler !== handler || previous.onRecovered !== onRecovered))) {
      throw new Error('DATA_SET_SAVE_COMPLETION_HANDLER: 已存在其他保存后续动作')
    }
    const registration = previous ?? (handler ? {handler, onRecovered} : undefined)
    this._saveCompletion = registration
    return () => {
      if (this._saveCompletion === registration) this._saveCompletion = undefined
    }
  }

  private async executeSaveChanges(execution: DataSetSaveExecution): Promise<CrudResult<DataSetSaveChangesResult>> {
    let { options } = execution
    const requested = this.resolveSaveChangesTargets(options).map(target => {
      if (target.ids !== undefined) return target
      const original = execution.records.find(record => record.view === target.view)
      return { view: target.view, ids: original?.ids ?? [] }
    })
    if (this._optionFillRuntime?.pending === true) await this._optionFillRuntime.settled()
    const recovering = requested.some(target => target.view.hasUnconfirmedSave)
    const targets = recovering ? requested.filter(target => target.view.hasUnconfirmedSave) : requested
    if (recovering) options = {...options, applyEditingRows: false}
    const mode = options.mode ?? this.saveChangesConfig?.mode ?? 'perView'
    let referenceCheck: Awaited<ReturnType<typeof DataView.prepareQuerySaveDomainReferences>>
    const preparedWrites = new Set<DataView>()
    const saveIntents = new Map<DataView, (includeEditing: boolean) => boolean>()
    const assertDraftMatches = (matches: boolean | undefined): void => {
      if (matches === false) {
        throw new Error('DATA_SET_SAVE_JOURNAL_CHANGED: 原待派发草稿已变化，请重新确认保存')
      }
    }
    try {
      this.assertScenarioSaveTargets(targets, mode, options)
      if (this.scenarioId !== undefined) {
        const active = recovering ? [] : targets.filter(target => hasPendingChanges(target.view, target.ids)
          || ((options.applyEditingRows ?? true) && hasEditingChanges(target.view, target.ids)))
        const assertPrepared: Array<() => void> = []
        for (const target of active) {
          const preparation = target.view.prepareQuerySave({ ...(target.ids === undefined ? {} : { ids: target.ids }),
            includeEditingRows: options.applyEditingRows ?? true })
          if (preparation !== undefined) {
            preparedWrites.add(target.view)
            assertPrepared.push(await preparation)
          }
        }
        for (const check of assertPrepared) check()
        for (const target of active) {
          target.view.assertQuerySaveColumns({ ...(target.ids === undefined ? {} : { ids: target.ids }),
            includeEditingRows: options.applyEditingRows ?? true })
        }
        const checking=DataView.prepareQuerySaveDomainReferences({targets,includeEditingRows:options.applyEditingRows??true})
        if (checking !== undefined) referenceCheck = await checking
        else for (const {view, ids} of active) {
          if (!preparedWrites.has(view)) assertDraftMatches(execution.dispatchDraftMatches.get(view)?.())
          saveIntents.set(view, view[captureDataViewSaveIntent]({
            ...(ids === undefined ? {} : {ids}),
            includeEditingRows: options.applyEditingRows ?? true,
          }))
        }
      }
    } catch (cause) {
      // A failed recovery preflight cannot certify the earlier unknown submission.
      if (recovering) throw cause
      throw new DataSetSavePreflightError(cause)
    }
    execution.claimDispatch()
    if (mode === 'transaction') {
      return this.withCascadeSuspended(() => this.saveChangesInTransaction(targets, options))
    }

    return this.withCascadeSuspended(async () => {
      referenceCheck?.assertCurrent()
      const result = emptyDataSetSaveChangesResult(targets.length)
      const shouldApplyEditingRows = options.applyEditingRows ?? true
      const querySaves: DataSetScenarioSavePlan[] = []

      for (const target of targets) {
        const view = target.view
        const shouldApply = shouldApplyEditingRows && hasEditingChanges(view, target.ids)
        const shouldSave = view.hasUnconfirmedSave || hasPendingChanges(view, target.ids)
        if (!shouldApply && !shouldSave) continue
        if (saveIntents.size > 0) {
          try {
            assertDraftMatches(saveIntents.get(view)?.(shouldApplyEditingRows))
          } catch (error) {
            throw new DataSetSavePreflightError(error)
          }
        }

        const viewResult: DataSetSaveChangesViewResult = {
          tableName: view.tableName,
          viewId: view.viewId,
          appliedEditingRows: 0,
          failedEditingRows: 0,
          createdCount: 0,
          savedCount: 0,
          deletedCount: 0,
          failedCount: 0,
          failedIds: [],
          failedErrors: {},
        }

        if (shouldApply) {
          const applyResult = await view.applyEditingRows(target.ids)
          const applyData = applyResult.data
          viewResult.appliedEditingRows = applyData?.appliedCount ?? 0
          viewResult.failedEditingRows = applyData?.failedCount ?? 0
          if (applyData) {
            viewResult.failedIds.push(...applyData.failedIds)
            Object.assign(viewResult.failedErrors, applyData.failedErrors)
          }
        }

        if (viewResult.failedEditingRows === 0 && (shouldSave || viewResult.appliedEditingRows > 0)) {
          if (this.scenarioId !== undefined) querySaves.push({ target, viewResult })
          else {
            execution.dispatched.set(view, true)
            const record = execution.records.find(item => item.view === view)
            if (record) record.matchesPendingDraft = this.captureSaveJournalDraft(view, record.ids)
            const saveResult = await view.saveChanges(target.ids)
            const saveData = saveResult.data
            if (saveData) {
              viewResult.createdCount = saveData.createdCount
              viewResult.savedCount = saveData.savedCount
              viewResult.deletedCount = saveData.deletedCount
              viewResult.failedCount = saveData.failedCount
              viewResult.failedIds.push(...saveData.failedIds)
              for (const [id, message] of Object.entries(saveData.failedErrors)) {
                viewResult.failedErrors[id] = message
              }
            } else if (!saveResult.success) {
              viewResult.failedCount = 1
              viewResult.failedErrors['*'] = saveResult.message ?? saveResult.error?.message ?? '保存失败'
            }
          }
        }

        mergeViewResult(result, viewResult)
      }

      if (querySaves.length > 0) {
        try {
          for (const {target} of querySaves) assertDraftMatches(saveIntents.get(target.view)?.(false))
        } catch (error) {
          throw new DataSetSavePreflightError(error)
        }
        const selected = querySaves.map(({ target }) => {
          const record = execution.records.find(item => item.view === target.view)
          if (!record || recovering && record.state === 'unknown' && record.dispatch?.matchesUnconfirmed(target.view) !== true) return target
          if (!recovering) record.matchesPendingDraft = this.captureSaveJournalDraft(target.view, record.ids)
          return { ...target, recordDispatch: (proof: DataViewSaveDispatchProof) => {
            execution.dispatched.set(target.view, proof)
          } }
        })
        const saved = await (referenceCheck===undefined?DataView.saveQueryViews(selected):referenceCheck.save(selected))
        querySaves.forEach((plan, index) => {
          const saveData = saved[index]?.data
          if (saveData === undefined) throw new Error('DATA_SET_SAVE_RECEIPT: 缺少视图保存统计')
          Object.assign(plan.viewResult, saveData)
          result.createdCount += saveData.createdCount
          result.savedCount += saveData.savedCount
          result.deletedCount += saveData.deletedCount
          result.failedCount += saveData.failedCount
          if (saveData.failedCount > 0) result.failedViews.push({ tableName: plan.target.view.tableName, viewId: plan.target.view.viewId })
        })
      }

      return {
        success: result.failedCount === 0 && result.failedEditingRows === 0,
        message: result.failedCount === 0 && result.failedEditingRows === 0
          ? `保存 ${result.viewResults.length} 个视图：新增 ${result.createdCount}，更新 ${result.savedCount}，删除 ${result.deletedCount}`
          : `保存 ${result.viewResults.length} 个视图存在失败：编辑态失败 ${result.failedEditingRows}，提交失败 ${result.failedCount}`,
        data: result,
      }
    })
  }

  /**
   * 按阶段顺序提交跨来源变更（如先数据库正式记录、再文件引用）；不提供事务。
   * 每阶段必须显式列出视图；前一阶段的视图全部确认且无待提交变更后才进入下一阶段。
   * 失败或结果未确认时停止并返回已执行阶段的回执；再次调用从首个仍有未确认或待提交变更的阶段继续，
   * 未确认提交交原执行器核验，不重放已完成阶段。
   */
  async saveChangesInPhases(phases: readonly DataSetSaveChangesOptions[]): Promise<DataSetPhasedSaveResult> {
    if (this._saveDispatchOwner) throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存正在派发或结算')
    if (phases.length === 0) throw new Error('DATA_SET_PHASED_SAVE: 至少需要一个阶段')
    for (const [index, phase] of phases.entries()) {
      if (!phase.views?.length) throw new Error(`DATA_SET_PHASED_SAVE: 第 ${index + 1} 阶段必须显式列出视图`)
      if (phase.mode === 'transaction') throw new Error('DATA_SET_PHASED_SAVE: 分阶段提交不提供事务')
    }
    return this.runSaveJournalPhases(this.selectSaveJournal(phases))
  }

  private async runSaveJournalPhases(journal: DataSetSaveJournalRecord): Promise<DataSetPhasedSaveResult> {
    const visible = this._saveJournal === journal
    const results: Array<CrudResult<DataSetSaveChangesResult>> = []
    for (const phase of journal.phases.slice(journal.completedPhases)) {
      if (visible && this._saveJournal !== journal) {
        throw new Error('DATA_SET_SAVE_JOURNAL_CHANGED: 原批次已退出')
      }
      const records = phase.views.filter(record => record.state !== 'applied' && !record.draftDiscarded)
      if (records.length === 0) continue
      this.assertJournalViews(records, true)
      const result = await this.saveWithJournal(journal, phase, this.journalViewOptions(phase.options, records))
      results.push(result)
      if (!result.success || records.some(record => record.state !== 'applied' && !record.draftDiscarded)) break
    }
    this.refreshSaveJournalCompletion(journal)
    return { success: journal.completed, completedPhases: journal.completedPhases, results }
  }

  /**
   * 经原保存入口核验本实例在选择范围内的未确认提交（执行器只回读、不重放）。
   * 按视图报告已接纳、来源证实未生效或仍未知，保留原批次；partial不能解释为整体未生效。
   * 未知结果携带原错误并保留捕获，新编辑和未派发来源不参与本次核验。
   * @param selected 由本 DataSet 持有的原视图实例。省略时核验本实例全部待核验视图。
   */
  async resolveUnconfirmedSaves(selected?: readonly DataView[]): Promise<DataSetSaveResolution> {
    const views: DataView[] = []
    if (selected === undefined) {
      for (const table of Object.values(this.tables)) table.forEachView(view => {if (view.hasUnconfirmedSave) views.push(view)})
    } else {
      for (const view of new Set(selected)) {
        if (view.destroyed || view.dataSet !== this || this.getView(view.tableName, view.viewId) !== view) {
          throw new Error('DATA_SET_SAVE_IDENTITY: 核验视图不属于当前场景运行实例')
        }
        if (view.hasUnconfirmedSave) views.push(view)
      }
    }
    if (views.length === 0) return { state: 'none', views: [] }
    const journal = this._saveJournal
    const originals = journal ? this.originalJournalRecords(journal) : []
    const completion = this._saveCompletion
    const receipts = new Map<DataView, SaveChangesData>()
    const resolution = await this.withCascadeSuspended(() => DataView.resolveQuerySaves(views, receipts))
    if (journal) {
      this.settleJournalRecovery(journal, originals, resolution)
      if (this._saveCompletion === completion) this.notifyRecoveredSave(journal, originals, receipts)
    }
    return resolution
  }

  /**
   * 调用方已自行回读比对时，明确放弃本实例未确认提交的核验；不撤销服务端写入，不丢弃草稿。
   * 执行器不支持放弃的视图（如文件资源）保持待核验，仍经原保存入口核验。
   */
  abandonUnconfirmedSaves(): void {
    for (const table of Object.values(this.tables)) table.forEachView(view => {view.abandonUnconfirmedSave()})
  }

  /**
   * 明确丢弃指定视图的本地修改并放弃其未确认提交核验，再按给定顺序重新查询；不撤销服务端可能已生效的写入。
   * 查询级联子视图应一并列出，父视图在前。
   */
  async discardAndReload(options: DataSetDiscardAndReloadOptions): Promise<void> {
    const views = options.views.map(({tableName, viewId}) => {
      const view = this.getView(tableName, viewId)
      if (!view) throw new Error(`DATA_SET_DISCARD_VIEW: 视图不存在 ${tableName}@${viewId}`)
      return view
    })
    for (const view of views) {
      if (!view.abandonUnconfirmedSave()) throw new Error('DATA_VIEW_DISCARD_UNCONFIRMED: 未确认提交须经原保存入口核验')
    }
    for (const view of views) if (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) view.discardPendingChanges()
    for (const view of views) await view.refresh()
  }

  private assertScenarioSaveTargets(
    targets: DataSetSaveChangesTarget[],
    mode: NonNullable<DataSetSaveChangesOptions['mode']>,
    options?: DataSetSaveChangesOptions,
  ): void {
    const active = targets.filter(target => hasPendingChanges(target.view, target.ids)
      || ((options?.applyEditingRows ?? true) && hasEditingChanges(target.view, target.ids)))
    if (this.scenarioId === undefined) {
      if (active.some(target => target.view.dataTable?.modelBinding !== undefined)) {
        throw new Error('DATA_SET_SAVE_IDENTITY: 模型保存必须绑定明确场景')
      }
      return
    }
    if (mode === 'transaction') {
      throw new Error('DATA_SET_SAVE_TRANSACTION_UNSUPPORTED: SPARK save 不提供事务保证')
    }
    const modelIds = new Map<string, DataTable>()
    const modelNames = new Map<string, DataTable>()
    const records = new Map<DataTable, Set<string>>()
    for (const {view, ids} of active) {
      if (view.dataSet !== this) throw new Error('DATA_SET_SAVE_IDENTITY: 保存视图不属于当前场景运行实例')
      const table = view.dataTable, binding = table?.modelBinding
      if (!table || (binding === undefined && (table.resourceType === undefined || table.resourceId === undefined || table.resourceId === ''))) {
        throw new Error(`DATA_SET_SAVE_IDENTITY: ${view.tableName}@${view.viewId} 缺少正式模型或显式资源绑定`)
      }
      const modelId = binding ? JSON.stringify(['model', binding.modelId]) : JSON.stringify(['resource', table.resourceType, table.resourceId])
      const modelName = binding?.modelName ?? table.tableName
      if ((modelIds.has(modelId) && modelIds.get(modelId) !== table)
        || (modelNames.has(modelName) && modelNames.get(modelName) !== table)) {
        throw new Error(`DATA_SET_SAVE_MODEL_CONFLICT: ${modelName} 对应不同 DataTable 身份`)
      }
      modelIds.set(modelId, table)
      modelNames.set(modelName, table)
      const previous = records.get(table) ?? new Set<string>()
      const keys = view.getQuerySaveRowKeys({...(ids === undefined ? {} : {ids}), includeEditingRows: options?.applyEditingRows ?? true})
      if (keys.some(key => key !== '' && previous.has(key))) {
        throw new Error(`DATA_SET_SAVE_MODEL_CONFLICT: ${modelName} 的同一记录不能从多个视图一起保存`)
      }
      keys.forEach(key => previous.add(key))
      records.set(table, previous)
    }
  }

  private async withCascadeSuspended<T>(work: () => Promise<T>): Promise<T> {
    const views: DataView[] = []
    for (const table of Object.values(this.tables)) {
      table.forEachView((view) => {
        view.cascade.teardownCascade()
        views.push(view)
      })
    }

    try {
      return await work()
    } finally {
      await Promise.resolve()
      for (const view of views) {
        if (!view.destroyed) view.cascade.setupCascade()
      }
    }
  }

  private async saveChangesInTransaction(
    targets: DataSetSaveChangesTarget[],
    options?: DataSetSaveChangesOptions,
  ): Promise<CrudResult<DataSetSaveChangesResult>> {
    const result = emptyDataSetSaveChangesResult(targets.length)
    const shouldApplyEditingRows = options?.applyEditingRows ?? true
    const viewPlans: DataSetTransactionViewPlan[] = []

    for (const target of targets) {
      const view = target.view
      const shouldApply = shouldApplyEditingRows && hasEditingChanges(view, target.ids)
      const shouldSave = hasPendingChanges(view, target.ids)
      if (!shouldApply && !shouldSave) continue

      const viewResult: DataSetSaveChangesViewResult = {
        tableName: view.tableName,
        viewId: view.viewId,
        appliedEditingRows: 0,
        failedEditingRows: 0,
        createdCount: 0,
        savedCount: 0,
        deletedCount: 0,
        failedCount: 0,
        failedIds: [],
        failedErrors: {},
      }

      if (shouldApply) {
        const applyResult = await view.applyEditingRows(target.ids)
        const applyData = applyResult.data
        viewResult.appliedEditingRows = applyData?.appliedCount ?? 0
        viewResult.failedEditingRows = applyData?.failedCount ?? 0
        if (applyData) {
          viewResult.failedIds.push(...applyData.failedIds)
          Object.assign(viewResult.failedErrors, applyData.failedErrors)
        }
      }

      if (viewResult.failedEditingRows > 0) {
        mergeViewResult(result, viewResult)
        continue
      }

      const operations = this.collectTransactionOperations(view, target.ids, viewResult)
      if (operations.length === 0) {
        mergeViewResult(result, viewResult)
        continue
      }
      viewPlans.push({ viewResult, operations })
    }

    if (result.failedEditingRows > 0) {
      return {
        success: false,
        message: `事务保存中止：编辑态失败 ${result.failedEditingRows}`,
        data: result,
      }
    }

    const operationPlans = viewPlans.flatMap(plan => plan.operations)
    if (operationPlans.length === 0) {
      return {
        success: true,
        message: `保存 ${result.viewResults.length} 个视图：新增 0，更新 0，删除 0`,
        data: result,
      }
    }

    const transaction = this.resolveSaveChangesTransaction(options)
    const request: DataSetTransactionRequest = {
      operations: operationPlans.map(plan => plan.operation),
    }
    if (transaction.requestId !== undefined) request.requestId = transaction.requestId

    const service = createCrudService(
      { transaction: transaction.endpoint },
      this._sharedHttpClient,
      () => this.getRequestTemplateParams(),
    )
    const transactionResult = await service.executeTransaction<DataSetTransactionResponse>(request)
    if (!transactionResult.success || !transactionResult.data) {
      const message = transactionResult.message ?? transactionResult.error?.message ?? '事务提交失败'
      for (const plan of viewPlans) {
        plan.viewResult.createdCount = 0
        plan.viewResult.savedCount = 0
        plan.viewResult.deletedCount = 0
        plan.viewResult.failedCount = plan.operations.length
        plan.viewResult.failedIds.push(...plan.operations.map(op => op.id))
        plan.viewResult.failedErrors['*'] = message
        mergeViewResult(result, plan.viewResult)
      }
      const failure: CrudResult<DataSetSaveChangesResult> = {
        success: false,
        message,
        data: result,
      }
      if (transactionResult.error !== undefined) failure.error = transactionResult.error
      return failure
    }

    this.applySuccessfulTransactionOperations(operationPlans, transactionResult.data)
    for (const plan of viewPlans) mergeViewResult(result, plan.viewResult)
    result.transaction = transactionResult.data

    return {
      success: true,
      message: `事务保存 ${result.viewResults.length} 个视图：新增 ${result.createdCount}，更新 ${result.savedCount}，删除 ${result.deletedCount}`,
      data: result,
    }
  }

  private resolveSaveChangesTransaction(options?: DataSetSaveChangesOptions): {
    endpoint: HttpEndpoint
    requestId?: string
  } {
    const endpoint = options?.transaction?.endpoint ?? this.saveChangesConfig?.transaction?.endpoint
    if (!endpoint) {
      throw new Error('DataSet.saveChanges(transaction): transaction endpoint not configured')
    }
    const requestId = options?.transaction?.requestId ?? this.saveChangesConfig?.transaction?.requestId
    return requestId === undefined ? { endpoint } : { endpoint, requestId }
  }

  private collectTransactionOperations(
    view: DataView,
    ids: Array<string | number> | undefined,
    viewResult: DataSetSaveChangesViewResult,
  ): DataSetTransactionOperationPlan[] {
    const idFilter = ids !== undefined ? new Set<string | number>(ids) : undefined
    const includesId = (id: string | number): boolean => idFilter === undefined || idFilter.has(id)
    const plans: DataSetTransactionOperationPlan[] = []
    const rowById = new Map<string | number, DataRow>()
    for (const row of view.rows) {
      const rowId = view.getPkKey(row)
      if (rowId !== undefined) rowById.set(rowId, row)
    }
    const pendingCreateRows = new Map<string | number, DataRow>()
    for (const row of view.dirtyTracking.pendingCreateRows) {
      const rowId = view.getPkKey(row)
      if (rowId !== undefined) pendingCreateRows.set(rowId, row)
    }

    for (const id of view.dirtyTracking.pendingCreateIds) {
      if (!includesId(id)) continue
      const row = pendingCreateRows.get(id) ?? rowById.get(id)
      if (!row) throw new Error(`DataSet.saveChanges(transaction): pending create row not found ${view.tableName}@${view.viewId}:${String(id)}`)
      const operation: DataSetTransactionOperation = {
        operationId: this.buildTransactionOperationId('create', view, id),
        tableName: view.tableName,
        op: 'create',
        data: toUploadRecord(view.stripComputedColumns({ ...row })),
      }
      plans.push({ operation, view, id, kind: 'create' })
      viewResult.createdCount++
    }

    for (const id of view.dirtyTracking.dirtyRowIds) {
      if (!includesId(id)) continue
      const row = rowById.get(id)
      if (!row) throw new Error(`DataSet.saveChanges(transaction): dirty row not found ${view.tableName}@${view.viewId}:${String(id)}`)
      const operation: DataSetTransactionOperation = {
        operationId: this.buildTransactionOperationId('update', view, id),
        tableName: view.tableName,
        op: 'update',
        pk: view.buildServerPk(row),
        data: toUploadRecord(view.stripComputedColumns({ ...row })),
      }
      plans.push({ operation, view, id, kind: 'update' })
      viewResult.savedCount++
    }

    for (const id of view.dirtyTracking.pendingDeleteIds) {
      if (!includesId(id)) continue
      const snapshot = view.dirtyTracking.getPendingDeleteSnapshot(id)
      if (!snapshot && view.primaryKey === '_pk') {
        throw new Error('Cannot submit without the original business primary key fields')
      }
      const operation: DataSetTransactionOperation = {
        operationId: this.buildTransactionOperationId('delete', view, id),
        tableName: view.tableName,
        op: 'delete',
        pk: snapshot ? view.buildServerPk(snapshot) : { [view.primaryKey]: id },
      }
      plans.push({ operation, view, id, kind: 'delete' })
      viewResult.deletedCount++
    }

    return plans
  }

  private buildTransactionOperationId(
    kind: DataSetTransactionOperation['op'],
    view: DataView,
    id: string | number,
  ): string {
    return `${view.tableName}@${view.viewId}:${kind}:${String(id)}`
  }

  private applySuccessfulTransactionOperations(
    plans: DataSetTransactionOperationPlan[],
    response: DataSetTransactionResponse,
  ): void {
    const resultByOperationId = new Map<string, unknown>()
    for (const item of response.results ?? []) {
      if (typeof item.operationId === 'string') resultByOperationId.set(item.operationId, item.result)
    }

    for (const plan of plans) {
      const operationId = plan.operation.operationId
      const rawResult = operationId ? resultByOperationId.get(operationId) : undefined
      const serverRow = asRecord(rawResult)
      if (plan.kind === 'create') {
        plan.view.dirtyTracking.cancelCreate(plan.id)
        if (serverRow) this.syncTransactionCreatedRow(plan.view, plan.id, dataRowFromRecord(serverRow))
        continue
      }
      if (plan.kind === 'update') {
        plan.view.dirtyTracking.clearDirty(plan.id)
        if (serverRow) plan.view.updateRowById(plan.id, dataRowFromRecord(serverRow))
        continue
      }
      plan.view.dirtyTracking.cancelDelete(plan.id)
    }
  }

  private syncTransactionCreatedRow(view: DataView, localId: string | number, serverRow: DataRow): void {
    const serverId = view.getPkKey(serverRow)
    if (serverId !== undefined && serverId !== localId) {
      view.deleteRowById(localId)
      view.appendRow(serverRow)
      return
    }
    view.updateRowById(localId, serverRow)
  }

  private resolveSaveChangesTargets(options?: DataSetSaveChangesOptions): DataSetSaveChangesTarget[] {
    const targets: DataSetSaveChangesTarget[] = []
    const seen = new Set<string>()

    if (options?.views !== undefined) {
      for (const selector of options.views) {
        const viewId = selector.viewId ?? 'default'
        const key = `${selector.tableName}@${viewId}`
        if (seen.has(key)) throw new Error(`DataSet.saveChanges: duplicate view selector "${key}"`)
        const view = this.getView(selector.tableName, viewId)
        if (!view) throw new Error(`DataSet.saveChanges: view not found "${key}"`)
        seen.add(key)
        targets.push({ view, ...(selector.ids !== undefined ? { ids: selector.ids } : {}) })
      }
    } else {
      for (const table of Object.values(this.tables)) {
        table.forEachView(view => {
          targets.push({ view })
        })
      }
    }

    const tableOrder = this.getSaveChangesTableOrder()
    targets.sort((a, b) => {
      const tableDiff = (tableOrder.get(a.view.tableName) ?? Number.MAX_SAFE_INTEGER)
        - (tableOrder.get(b.view.tableName) ?? Number.MAX_SAFE_INTEGER)
      if (tableDiff !== 0) return tableDiff
      if (a.view.viewId === b.view.viewId) return 0
      if (a.view.viewId === 'default') return -1
      if (b.view.viewId === 'default') return 1
      return a.view.viewId.localeCompare(b.view.viewId)
    })
    return targets
  }

  private getSaveChangesTableOrder(): Map<string, number> {
    const tableNames = Object.keys(this.tables)
    const children = new Map<string, Set<string>>()
    const inDegree = new Map<string, number>()
    for (const tableName of tableNames) {
      children.set(tableName, new Set())
      inDegree.set(tableName, 0)
    }

    for (const relation of this.resourceRelations ?? []) {
      if (!children.has(relation.parentTable) || !children.has(relation.childTable)) continue
      if (relation.parentTable === relation.childTable) continue
      const childSet = children.get(relation.parentTable)
      if (!childSet || childSet.has(relation.childTable)) continue
      childSet.add(relation.childTable)
      inDegree.set(relation.childTable, (inDegree.get(relation.childTable) ?? 0) + 1)
    }

    const queue = tableNames.filter(tableName => (inDegree.get(tableName) ?? 0) === 0)
    const ordered: string[] = []
    for (const tableName of queue) {
      ordered.push(tableName)
      for (const childTable of children.get(tableName) ?? []) {
        const nextDegree = (inDegree.get(childTable) ?? 0) - 1
        inDegree.set(childTable, nextDegree)
        if (nextDegree === 0) queue.push(childTable)
      }
    }

    for (const tableName of tableNames) {
      if (!ordered.includes(tableName)) ordered.push(tableName)
    }
    return new Map(ordered.map((tableName, index) => [tableName, index]))
  }

  // ===== 序列化 =====

  /**
   * 序列化为 JSON 友好的元数据对象
   * @returns 数据集元数据
   */
  toJson(): DataSetMetadata {
    const tables: Record<string, TableMetadata> = {}
    for (const [n, t] of Object.entries(this.tables)) {
      tables[n] = t.toJson()
    }
    const result: DataSetMetadata = {
      schemaVersion: this.schemaVersion,
      dataSetName: this.dataSetName,
      tables,
    }
    if (this.scenarioId !== undefined) result.scenarioId = this.scenarioId
    if (this.resourceRelations !== undefined) result.resourceRelations = this.resourceRelations
    if (this.viewCascades !== undefined) result.viewCascades = this.viewCascades
    if (this.version !== undefined) result.version = this.version
    if (this.pageId !== undefined) result.pageId = this.pageId
    if (this.saveChangesConfig !== undefined) result.saveChanges = this.saveChangesConfig
    if (this.layout !== undefined) result.layout = this.layout
    return result
  }

  // ===== 反序列化工厂方法 =====

  /**
   * 从 JSON 对象或 JSON 字符串创建数据集实例。
   *
   * 支持：
   * 1. canonical DataSet 元数据对象
   * 2. pagedata.json 原始对象（任意 key-value）
   * 3. 上述两种结构的 JSON 字符串
   *
   * 明确拒绝历史 `{ dataset: ... }` 包裹结构，避免模型层同时维护两套顶层事实源。
   *
   * @param json 数据集元数据对象、pagedata 原始对象或 JSON 字符串
   * @returns 数据集实例
   */
  static fromJson(json: DataSetMetadata | Record<string, unknown> | string): DataSet {
    if (typeof json === 'string') {
      let parsed: unknown
      try {
        parsed = JSON.parse(json)
      } catch {
        throw new Error('DataSet.fromJson: 无效的 JSON 数据')
      }

      if (!isRecord(parsed)) {
        return DataSet.fromJson({ value: parsed })
      }

      return DataSet.fromJson(parsed)
    }

    const rawJson: Record<string, unknown> = { ...json }

    const wrappedDataSetCandidate = asRecord(rawJson['dataset'])
    if (
      !('tables' in rawJson)
      && wrappedDataSetCandidate
      && ('tables' in wrappedDataSetCandidate || 'dataSetName' in wrappedDataSetCandidate)
    ) {
      throw new Error('DataSet.fromJson: 不再支持 dataset 包裹结构，请传入 canonical DataSetMetadata')
    }

    const directDataSetCandidate = 'tables' in rawJson ? rawJson : null
    const canonicalCandidate = directDataSetCandidate

    // 情形 1：直接根级 DataSet → 规范化后透传
    if (canonicalCandidate) {
      return new DataSet(buildCanonicalDataSetConfig(canonicalCandidate))
    }

    const rawPageData = rawJson

    // 情形 2：将整个 pagedata 的每个 key 归一化为一张表
    const tables: Record<string, Omit<TableMetadata, 'tableName'> & { tableName: string }> = {}

    for (const [key, val] of Object.entries(rawPageData)) {
      // 数组 → 表格行
      if (Array.isArray(val)) {
        const rows: DataRow[] = []
        let columns: DataColumn[] = []

        if (val.length === 0) {
          columns = []
        } else if (isRecord(val[0])) {
          // 对象数组：以第一个元素的键推断列
          const sample = dataRowFromRecord(val[0])
          columns = inferColumnsFromRecord(sample)
          for (const r of val) {
            if (isRecord(r)) rows.push(dataRowFromRecord(r))
          }
        } else {
          // 基础类型数组：单列 value
          columns = [{ name: 'value', type: inferColumnType(val[0]), label: 'value' }]
          for (const r of val) rows.push(dataRowFromValue(r))
        }

        tables[key] = { tableName: key, columns, views: { default: { rows } } }
        continue
      }

      // 对象 → 单行表
      const obj = asRecord(val)
      if (obj !== null) {
        const columns = inferColumnsFromRecord(obj)
        const row = dataRowFromRecord(obj)
        tables[key] = { tableName: key, columns, views: { default: { rows: [row] } } }
        continue
      }

      // 基础类型 → 单列单行表
      tables[key] = {
        tableName: key,
        columns: [{ name: 'value', type: inferColumnType(val), label: 'value' }],
        views: { default: { rows: [dataRowFromValue(val)] } },
      }
    }

    // 构造函数会自动设置单行表的 currentRow
    return new DataSet({ dataSetName: 'PageDataSet', tables })
  }

  /** Parse the backend-owned independent Dataset Plan and materialize a native DataSet. */
  static fromRuntimeDataSetPlan(raw: string, options: CompileRuntimeDataSetPlanOptions & Readonly<{expectedScenarioId?: string}> = {}): DataSet {
    const plan = parseRuntimeDataSetPlanFile(raw, options.expectedScenarioId)
    return new DataSet(buildCanonicalDataSetConfig(compileRuntimeDataSetPlan(plan, options).metadata))
  }
}
