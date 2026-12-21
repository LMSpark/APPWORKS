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
  /** 取得当前操作所绑定的命名视图。 */
  readonly getView: () => DataView
  /** 取得当前表内的视图标识。 */
  readonly getViewId: () => string
  /** 核对视图生命周期，实例已释放则中止。 */
  readonly checkDestroyed: () => void
  /** 对应 DataView.destroyed（含正在释放）。 */
  readonly isDestroyed: () => boolean
  /** 对应 DataView.dataSet：已销毁或未关联 DataTable 时抛错。 */
  readonly getDataSet: () => DataSet | undefined
  /** 取得视图所属的表实例。 */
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
  /** 定位本次刷新所对应的查询范围。 */
  readonly refreshIdentity: () => string
  /** 判断已有结果是否仍适用于当前输入。 */
  readonly isResultStale: () => boolean
  /** 读取视图当前请求的运行状态。 */
  readonly getRequestState: () => RequestState
  /** 读取当前装载轮次，用于丢弃迟到结果。 */
  readonly getCurrentLoadRequestId: () => number
  /** 取得当前行指针指向的记录。 */
  readonly getCurrentRow: () => DataRow | null
  /** 区分本地配置数据与正式查询结果。 */
  readonly isLocalConfiguration: () => boolean
  /** 取得当前视图已装载的记录。 */
  readonly getRows: () => DataRow[]
  /** 读取当前模型的列定义。 */
  readonly getColumns: () => readonly DataColumn[]
  /** 按列名取得目标表的字段声明。 */
  readonly getColumn: (name: string) => DataColumn | undefined
  /** 列出由计算产生的列名。 */
  readonly getComputedColumnNames: () => ReadonlySet<string>
  /** 读取当前查询对指定行和字段的访问约束。 */
  readonly fieldAccess: (row: DataRow | null, field: string) => DataViewFieldAccess
  /** 读取查询结果的匹配总数。 */
  readonly getTotal: () => number
  /** 取得当前请求所处的页码。 */
  readonly getPage: () => number
  /** 读取每页请求的记录数。 */
  readonly getPageSize: () => number
}>

/** 捕获当前父行与原结果代次的证明。 */
type ChildResultCapture = Readonly<{
  /** 本次捕获所对应的原查询结果。 */
  result: DataViewQueryResult
  /** 定位子结果所依据的父记录。 */
  parentRow: DataRow | null
  /** 定位本次操作关联的版本。 */
  version: number
  /** 继续处理前核对执行域与请求仍然有效，失效即中止。 */
  assertCurrent: () => void
}>

/** 当前结果的独立展示快照。 */
type ReadSnapshot = {
  /** 本次查询涉及的字段范围。 */
  fields: string[];
    /** 本次操作涉及的行集，分页时只代表已取得的范围。 */
    rows: DataRow[];
    /** 查询条件下的总行数，须区分服务报告值与本地计数。 */
    total: number;
    /** 本次查询指定的分页参数。 */
    page: number;
    /** 每页请求的行数上限。 */
    pageSize: number
  /** 标记总数是否由服务明确返回。 */
  countReported?: boolean;
    /** 根据本次结果判断是否还可读取下一页。 */
    nextPageAvailable?: boolean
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

  /** 定位本次查询的模型与执行上下文。 */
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

  /** 取得视图当前持有的查询结果上下文。 */
  currentQueryResult(): DataViewQueryResult | undefined {
    this.host.checkDestroyed()
    this.host.runParentResultGuard()
    this.host.getQueryResult()?.assertIdentity(this.queryIdentity())
    return this.host.getQueryResult()
  }

  /** 按父记录与子关系读取下级查询结果。 */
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

  /** 保存子结果及父行身份以供后续核对。 */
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

  /** 标识当前结果的来源类别。 */
  resultKind(): DataViewQueryResult['resultKind'] { return this.currentQueryResult()?.resultKind }

  /** 标记总数是否由服务明确返回。 */
  countReported(): boolean | undefined { return this.currentQueryResult()?.countReported }

  /** 根据本次结果判断是否还可读取下一页。 */
  nextPageAvailable(): boolean | undefined { return this.currentQueryResult()?.nextPageAvailable }

  /** 新操作需要仍有效的正式查询，不能接管未结清的编辑、回执或刷新。 */
  isIdleQueryResult(): boolean {
    if (this.host.isDestroyed()) return false
    const view = this.host.getView()
    if (view.mutating || view.loadingError || view.refreshPending || view.hasUnconfirmedSave
      || view.hasPendingSavedRowPermissions || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) return false
    try {
      return this.currentLoadedQueryResult() !== undefined
    } catch {
      // 原执行域或父结果撤销时，入口不可用；正式读取仍由原查询报告具体错误。
      return false
    }
  }

  /** 用原查询返回行数核对服务总数，编辑后的展示行不能填补未返回的记录。 */
  private completeQueryResult(): DataViewQueryResult | undefined {
    const result = this.currentLoadedQueryResult()
    if (result?.countReported !== true || result.nextPageAvailable === true
      || result.rows.length !== result.total || this.host.getTotal() !== result.total) return undefined
    return result
  }

  /** 正式读回须保持原行数，未提交的增删不能相互抵消充当服务结果。 */
  isCompleteResult(expectedCount?: number): boolean {
    const total = this.completeQueryResult()?.total
    if (this.host.getRows().length !== total || (expectedCount !== undefined && total !== expectedCount)) return false
    const tracking = this.host.getView().dirtyTracking
    return !tracking.pendingCreateIds.size && !tracking.pendingDeleteIds.size
  }

  /** 原查询已读全，且当前行数变化恰好来自本视图暂存的新增和删除。 */
  isCompleteEditScope(source: 'query' | 'query-or-local'): boolean {
    const local = source === 'query-or-local' && this.host.isLocalConfiguration()
    if (local && (this.host.isResultStale() || this.host.getRequestState() !== RequestState.Loaded)) return false
    const total = local ? this.host.getTotal() : this.completeQueryResult()?.total
    if (total === undefined) return false
    const tracking = this.host.getView().dirtyTracking
    return this.host.getRows().length === total + tracking.pendingCreateIds.size - tracking.pendingDeleteIds.size
  }

  /** 读取服务结果中报告的主键。 */
  reportedPrimaryKey(): string | undefined { return this.currentQueryResult()?.reportedPrimaryKey }

  /** 保留本次允许读取的查询结果。 */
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

  /** 按原查询范围捕获目标行的可读值。 */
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

  /** 生成当前读取范围的行与分页快照。 */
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
