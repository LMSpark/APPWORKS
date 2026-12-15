/**
 * @module @spark-appworks/spark-data:strategies/query/read-result-delegate
 * 职责：解析当前正式查询结果的身份、元信息及完整性，并捕获子结果、读结果、读行与展示快照的复核证明。
 * 边界：不持有查询 owner、结果或原行登记，也不查询、不写入；只经 QueryReadResultHost 读取，写入共享私有状态的入口为零。
 * AI用途：追踪原查询、子结果和展示快照的有效期，检查换行后旧证明能否继续使用。
 */

import type { DataSet } from '../../dataset/dataset'
import type { DataTable } from '../../data-table'
import type { DataView } from '../../data-view/data-view'
import { sameQueryReplacementValue } from '../../data-view/data-view-query-replacement'
import type {
  DataViewQueryIdentity, DataViewQueryResult, DataViewQueryRow, DataViewResourceIdentity,
} from '../../data-view/data-view-query-save-types'
import type { DataViewFieldAccess } from '../../data-view/data-view-field-access'
import { RequestState } from '../../types'
import type { DataColumn, DataRow } from '../../types'

/** 读结果宿主：只读入口，不暴露 `#private` 字段本身，也没有任何写入入口。 */
type QueryReadResultHost = Readonly<{
  readonly getView: () => DataView
  readonly getViewId: () => string
  readonly checkDestroyed: () => void
  /** 对应 DataView.destroyed（含正在释放）。 */
  readonly isDestroyed: () => boolean
  /** 对应 DataView.dataSet：已销毁或未关联 DataTable 时抛错。 */
  readonly getDataSet: () => DataSet | undefined
  readonly getDataTable: () => DataTable | null
  /** 读取 `#resourceIdentity`。 */
  readonly getResourceIdentity: () => DataViewResourceIdentity | undefined
  /** 执行 `#parentResultGuard`；未设置时无操作。 */
  readonly runParentResultGuard: () => void
  /** 读取 `#queryResult` 原值，不做身份复核。 */
  readonly getQueryResult: () => DataViewQueryResult | undefined
  /** 读取 `#queryResultRefreshIdentity`。 */
  readonly getQueryResultRefreshIdentity: () => string | undefined
  /** 读取 `#queryOriginalRows`。 */
  readonly getQueryOriginalRow: (row: DataRow) => DataViewQueryRow | undefined
  readonly refreshIdentity: () => string
  readonly isResultStale: () => boolean
  readonly getRequestState: () => RequestState
  readonly getCurrentLoadRequestId: () => number
  readonly getCurrentRow: () => DataRow | null
  readonly isLocalConfiguration: () => boolean
  readonly getRows: () => DataRow[]
  readonly getColumns: () => readonly DataColumn[]
  readonly getColumn: (name: string) => DataColumn | undefined
  readonly getComputedColumnNames: () => ReadonlySet<string>
  readonly fieldAccess: (row: DataRow | null, field: string) => DataViewFieldAccess
  readonly getTotal: () => number
  readonly getPage: () => number
  readonly getPageSize: () => number
}>

/** 捕获当前父行与原结果代次的证明。 */
type ChildResultCapture = Readonly<{
  result: DataViewQueryResult
  parentRow: DataRow | null
  version: number
  assertCurrent: () => void
}>

/** 当前结果的独立展示快照。 */
type ReadSnapshot = {
  fields: string[]; rows: DataRow[]; total: number; page: number; pageSize: number
  countReported?: boolean; nextPageAvailable?: boolean
}

/** 当前查询的读取证明；只记录影响子结果的当前行代次。 */
export class QueryReadResultDelegate {
  private currentRowRevision = 0

  /** 绑定查询结果的只读入口，跟踪当前行变更对下游读取证明的影响。 */
  constructor(private readonly host: QueryReadResultHost) {}

  private denial: Error | null = null

  /** 明确拒读后保留内部基线，但重试或网络失败不能恢复旧字段与行操作。 */
  recordReadState(state: RequestState, error: Error | null): void {
    if (state === RequestState.Loaded) this.denial = null
    if (state === RequestState.Failed && error
      && (('code' in error && error.code === 403) || ('status' in error && error.status === 403))) this.denial = error
  }

  /** 仅成功读取后清除；后续传输错误仍由 loadingError 单独报告。 */
  get readDenial(): Error | null { return this.denial }

  /** 当前行同步切换时失效既有子结果证明，切回同一行也须重新读取。 */
  onCurrentRowChanged(): void {this.currentRowRevision++}

  private checkSource: (() => void) | undefined

  /** 绑定时固定本地装配身份。原查询凭据仍由执行方持有，换源须重新装配。 */
  bindSource(): void {
    this.queryIdentity()
    const table = this.host.getDataTable()
    if (!table) throw new Error('DATA_VIEW_QUERY_IDENTITY: 查询视图缺少原表')
    const {dataSet, resourceType, resourceId} = table
    this.checkSource = () => {
      if (this.host.getDataTable() !== table || table.dataSet !== dataSet
        || table.resourceType !== resourceType || table.resourceId !== resourceId) {
        throw new Error('DATA_VIEW_QUERY_IDENTITY: 原数据空间、表或资源已变化，请重新装配')
      }
    }
  }

  /** 绑定失败和销毁时释放本次装配引用。 */
  releaseSource(): void { this.checkSource = undefined }

  queryIdentity(resource: DataViewResourceIdentity | undefined = this.host.getResourceIdentity()): DataViewQueryIdentity {
    this.checkSource?.()
    const scenarioId = this.host.getDataSet()?.scenarioId
    const table = this.host.getDataTable()
    if (resource) {
      if (!scenarioId || !table || table.modelBinding || !resource.resourceId.trim() || !resource.resourceType.trim()
        || table.resourceId !== resource.resourceId || table.resourceType !== resource.resourceType) {
        throw new Error('DATA_VIEW_QUERY_IDENTITY: 资源身份缺失、变化或与正式模型混用')
      }
      return {scenarioId, metaName: table.tableName, resource: {...resource}}
    }
    const metaName = table?.modelBinding?.modelName
    if (!scenarioId || !metaName) throw new Error('DATA_VIEW_QUERY_IDENTITY: 查询必须绑定明确场景与模型')
    return { scenarioId, metaName }
  }

  currentQueryResult(): DataViewQueryResult | undefined {
    this.host.checkDestroyed()
    this.host.runParentResultGuard()
    this.host.getQueryResult()?.assertIdentity(this.queryIdentity())
    return this.host.getQueryResult()
  }

  readChildResult(modelName: string): DataViewQueryResult {
    if (this.host.isResultStale() || this.host.getRequestState() !== RequestState.Loaded
      || this.host.getQueryResultRefreshIdentity() !== this.host.refreshIdentity()) throw new Error('DATA_VIEW_READ_RESULT: 父结果尚未加载或已失效')
    const context = this.currentQueryResult()
    if (!context?.childResult) throw new Error('DATA_VIEW_CHILD_RESULT: 当前结果没有正式子集合')
    const currentRow = this.host.getCurrentRow()
    const parent = currentRow === null ? null : this.host.getQueryOriginalRow(currentRow)
    if (parent === undefined) throw new Error('DATA_VIEW_CHILD_PARENT: 当前父行不是本次查询行')
    return context.childResult(parent, modelName)
  }

  captureChildResult(modelName: string): ChildResultCapture {
    const result = this.readChildResult(modelName), parentRow = this.host.getCurrentRow()
    const version = this.host.getCurrentLoadRequestId(), context = this.host.getQueryResult()
    const selection = this.currentRowRevision
    return {result, parentRow, version, assertCurrent: () => {
      if (this.host.isDestroyed() || this.host.getCurrentLoadRequestId() !== version || this.host.getQueryResult() !== context
        || this.currentRowRevision !== selection || this.host.getCurrentRow() !== parentRow
        || this.readChildResult(modelName) !== result) throw new Error('DATA_VIEW_PARENT_STALE: 父结果或当前行已变化')
    }}
  }

  resultKind(): DataViewQueryResult['resultKind'] { return this.currentQueryResult()?.resultKind }

  countReported(): boolean | undefined { return this.currentQueryResult()?.countReported }

  nextPageAvailable(): boolean | undefined { return this.currentQueryResult()?.nextPageAvailable }

  /** 当前正式结果须已加载且仍有效，且分页与总数能证明已返回全部所需记录。 */
  isCompleteResult(expectedCount?: number): boolean {
    const result = this.currentLoadedQueryResult()
    if (result?.countReported !== true || result.nextPageAvailable === true) return false
    const count = this.host.getRows().length
    return this.host.getTotal() === count && (expectedCount === undefined || count === expectedCount)
  }

  reportedPrimaryKey(): string | undefined { return this.currentQueryResult()?.reportedPrimaryKey }

  captureReadResult(): () => void {
    const table = this.host.getDataTable(), dataSet = this.host.getDataSet(), version = this.host.getCurrentLoadRequestId()
    const identity = this.host.refreshIdentity(), context = this.currentLoadedQueryResult()
    const assertCurrent = () => {
      this.host.checkDestroyed()
      if (!context || this.host.getCurrentLoadRequestId() !== version || this.host.getDataTable() !== table
        || this.host.getDataSet() !== dataSet || this.host.getQueryResultRefreshIdentity() !== identity
        || this.currentLoadedQueryResult() !== context) {
        throw new Error('DATA_VIEW_READ_RESULT: 原正式查询结果已失效')
      }
    }
    assertCurrent()
    return assertCurrent
  }

  /** 分页元信息可能仍供展示。可用于业务核验的正式结果必须属于已加载的当前视图与查询输入。 */
  private currentLoadedQueryResult(): DataViewQueryResult | undefined {
    this.host.checkDestroyed()
    if (this.host.isResultStale() || this.host.getRequestState() !== RequestState.Loaded
      || this.host.getQueryResultRefreshIdentity() !== this.host.refreshIdentity()) return undefined

    const table = this.host.getDataTable()
    if (table?.getView(this.host.getViewId()) !== this.host.getView()) return undefined
    const dataSet = this.host.getDataSet()
    if (!dataSet || dataSet.destroyed) return undefined
    return this.currentQueryResult()
  }

  captureReadRow(row: DataRow, fields: readonly string[]): () => void {
    const context = this.currentQueryResult(), original = this.host.getQueryOriginalRow(row)
    const table = this.host.getDataTable(), dataSet = this.host.getDataSet()
    const requested = [...fields], identity = this.host.refreshIdentity()
    if (!context || !original || !requested.length || new Set(requested).size !== requested.length) throw new Error('DATA_VIEW_READ_ROW: 缺少唯一原查询行或字段')
    const assertScope = () => {
      this.host.checkDestroyed()
      if (this.host.isResultStale() || this.host.getRequestState() !== RequestState.Loaded || this.currentQueryResult() !== context
        || this.host.getQueryResultRefreshIdentity() !== identity || this.host.refreshIdentity() !== identity
        || this.host.getDataTable() !== table || this.host.getDataSet() !== dataSet
        || !this.host.getRows().includes(row) || this.host.getQueryOriginalRow(row) !== original) throw new Error('DATA_VIEW_READ_ROW: 原查询身份或行已变化')
    }
    const assertFields = () => {
      if (requested.some(field => field === '_pk' || field.startsWith('lingma_sys_') || !this.host.getColumn(field)
        || this.host.getComputedColumnNames().has(field) || this.host.fieldAccess(row, field).read !== 'visible')) throw new Error('DATA_VIEW_READ_ROW: 原正式字段不可读')
    }
    assertScope(); assertFields()
    const values = structuredClone(requested.map(field => original[field])), presence = requested.map(field => Object.hasOwn(original, field))
    const assertCurrent = () => {
      assertScope(); assertFields()
      if (requested.some((field, index) => Object.hasOwn(row, field) !== presence[index] || Object.hasOwn(original, field) !== presence[index]
        || !sameQueryReplacementValue(row[field], values[index]) || !sameQueryReplacementValue(original[field], values[index]))) throw new Error('DATA_VIEW_READ_ROW: 原正式字段已变化')
    }
    assertCurrent(); return assertCurrent
  }

  readSnapshot(): ReadSnapshot {
    this.host.checkDestroyed()
    if (this.host.isResultStale() || (!this.host.isLocalConfiguration() && this.host.getRequestState() !== RequestState.Loaded)) {
      throw new Error('DATA_VIEW_READ_RESULT: 尚未取得有效查询结果')
    }
    const fields = this.host.getColumns().map(column => column.name).filter(name => name !== '_pk' && !name.startsWith('lingma_sys_'))
    const rows = this.host.getRows().map(row => Object.fromEntries(fields.flatMap(field => {
      const access = this.host.fieldAccess(row, field)
      return access.read === 'visible' ? [[field, row[field]]] : access.read === 'masked' ? [[field, '••••']] : []
    })))
    // 元信息各读取一次并复用；读取失败仍在组装快照之前抛出，与原先逐处读取等价。
    const countReported = this.countReported(), nextPageAvailable = this.nextPageAvailable()
    return structuredClone({fields, rows, total: this.host.getTotal(), page: this.host.getPage(), pageSize: this.host.getPageSize(),
      ...(countReported === undefined ? {} : {countReported}),
      ...(nextPageAvailable === undefined ? {} : {nextPageAvailable})})
  }
}
