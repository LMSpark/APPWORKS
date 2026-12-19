/**
 * @module @spark-appworks/spark-data:types/request-and-data-source
 * 职责：定义数据源、宿主服务与视图编辑回调合同。
 * 边界：注入的服务能力不能替代原视图执行域或行权限。
 * AI用途：确认宿主提供的能力和编辑事件载荷。
 */
import type { DataTable } from '../data-table'
import type { DataView } from '../data-view/data-view'
import type { LoggerApi } from '@spark-appworks/spark-utils'
import type { DataRow } from './foundation'
import type { DataColumn } from './column-and-table'
import type { AggregateResultRow, CrudResult } from './view-and-query'
import type { DataResourceRelation, DataViewCascade, DataViewCascadeSelector, DataViewFieldCascadeAddress, DataViewFieldCascadeState, DataViewQueryCascade, DataResourceRelationInput } from './resource-relation-and-cascade'
import type { DataSetMetadata } from './request-state-and-dataset-meta'
import type { RequestState } from './request-state'
import type { DataViewFilterTree } from '../query/filter/data-view-filter-contract'
import type { DataSetSaveChangesOptions, DataSetSaveChangesResult } from './dataset-save-and-journal'

// ═══════════════════════════════════════════════════════
// 13. 数据源契约 & 视图变更事件
//
// DataSource 是 UI 读取 DataView 时看到的运行时数据结构；
// ViewChangeHandlers 描述视图级状态变化的订阅接口。
// ═══════════════════════════════════════════════════════

/**
 * DataSet 用到的应用服务最小形状（避免依赖上层能力体系类型）。
 */
export type DataSetAppServices = {
  /** 路由快照 */
  router?: {
    currentRoute: unknown
  }
  /** 租户信息 */
  tenant?: { tenantId: string; tenantName?: string; [key: string]: unknown }
  /** 日志服务 */
  logger?: LoggerApi}

/**
 * 完整数据源全量接口，包含分页、聚合结果、权限、值序列化。
 *
 * DataView 实现此接口。可将其理解为"UI 读取 DataView（API 视图）时看到的运行时数据结构"。
 *
 * 边界：
 * - DataView 对应 table + viewId 的 API 视图（含 requestData/refresh/requestState）。
 * - DataSource 只暴露 UI 消费所需的输出字段，不承载 API 配置定义本身（例如 viewId 应由 dataViewKey 解析得到）。
 *
 * 1. 行级计算列：`columns[].computeExpression` 对每一行求值，结果写回该行字段。
 *    表达式可直接读取行字段，可通过 `ctx` 读取外部上下文，也可通过
 *    `$sum/$count/$avg/$min/$max/$list/$join` 读取 DataResourceRelation 匹配到的子资源行。
 * 2. 视图级聚合配置：定义在 `ViewMetadata.aggregates`，不是 `DataSource` 字段。
 *    每个输出项包含 `type / field / separator` 等本地规则，不代表后端 API 已支持。
 * 3. 运行时聚合结果：`aggregateResult` 基于当前 `rows` 计算，`selectionAggregateResult`
 *    基于当前 `selectedRows` 计算；二者都是由 aggregates 配置生成的"聚合结果输出行"，
 *    字段名来自 aggregates 的输出 key，字段值是对应聚合计算结果。此行为仅适用于允许本地汇总的来源；
 *    正式远程owner禁止旧算法时，aggregateError给出诊断，读取两个汇总成员均抛错；配置保持原样。
 * 4. UI / DataView 成员消费：组件可直接读取 `dataSource.aggregateResult`，也可通过
 *    dataViewKey=`Table@default` + dataMember=`aggregateResult` + dataField=`totalAmount` 引用。
 * 5. 序列化边界：`DataView.toJson()` 只持久化 `aggregates` 配置；`aggregateResult`、
 *    `selectionAggregateResult` 和计算列写回 rows 的派生值都是运行时结果，不写入配置 JSON。
 */
export type DataSource = {
  /** 当前视图行集合，表格/列表/树等数据容器的主要渲染输入 */
  rows?: readonly DataRow[]
  /** 数据字段元信息（只读，来自 DataTable.columns），供标准字段子组件消费，不是页面列配置。 */
  columns?: readonly DataColumn[]
  /** 表名（来自 DataView.tableName） */
  tableName?: string
  /** 数据加载状态（Idle / Loading / Loaded / Failed） */
  requestState?: RequestState
  /** 当前指针行，用于高亮及字段值定位；级联消费统一值绑定解析出的值。 */
  currentRow?: DataRow | null
  /** 当前选中行集合；无字段的值绑定从中取得主键数组，级联不直接传递行对象。 */
  selectedRows?: readonly DataRow[]
  /** 当前查询结果总行数，用于分页器展示总量 */
  total?: number
  /** 当前页码，通常从 1 开始 */
  page?: number
  /** 每页行数，用于分页查询和分页器状态同步 */
  pageSize?: number
  /** 旧汇总不可执行时的诊断；明细查询/编辑仍独立可用，不能把错误当作空汇总或零值。 */
  aggregateError?: Error | null
  /** 子表计算聚合的配置诊断；与旧view.aggregates及普通请求错误分开，不是业务字段值。 */
  computedAggregateError?: Error | null
  /** 指定计算字段的远程聚合诊断；不改变原字段权限。 */
  computedColumnError?(field: string): Error | null
  /**
   * 当前 `rows` 的全量聚合输出行；按视图 aggregates 配置自动计算，行变更后自动重算。
   *
   * 注意它不是单个标量，而是 `AggregateResultRow` 形状的结果容器：
   * 每个字段名来自 aggregates 的输出 key，每个字段值是对应聚合计算结果。
   * 例如 aggregates 配置了 `totalAmount`、`avgScore` 两个输出名，则结果形如：
   * `{ totalAmount: 1234, avgScore: 87.5 }`。
   * 当视图已配置 aggregates 且 rows 为空时，源码按类型填默认输出：
   * `sum/count/avg` 为 `0`，`min/max` 为 `undefined`，`join` 为空字符串。
   * 上述计算仅适用于允许本地汇总的来源；aggregateError非空时读取此成员会抛错，不返回默认值。
   */
  aggregateResult?: Readonly<AggregateResultRow>
  /**
   * 当前 `selectedRows` 的选中聚合输出行；按视图 aggregates 配置自动计算，选中/数据变更后自动重算。
   *
   * 无选中行时源码直接返回空对象 `{}`，而不是按聚合类型填默认输出。
   * 选中行存在时字段结构与 aggregateResult 相同。
   * aggregateError非空时读取会抛错，不使用当前选中行缓存代替服务统计。
   */
  selectionAggregateResult?: Readonly<AggregateResultRow>

  // ── 选中值序列化（el-select / el-radio-group 等值型组件消费）──

  /** 选中行序列化值（按 valueField + selectionDelimiter 拼接，可 v-model 绑定） */
  value?: string
  /** 当前行显示标签（按 labelField 或主键回退） */
  label?: string | null
  /** 选中行标签数组 */
  labels?: readonly string[]}

/** DataView 编辑态字段变更事件 */
export type DataViewEditingFieldChangeEvent = {
  /** 表名 */
  tableName: string
  /** 视图 ID */
  viewId: string
  /** 行 ID */
  rowId: string | number
  /** 变更字段名 */
  field: string
  /** 变更前的值 */
  previousValue: unknown
  /** 变更后的值 */
  nextValue: unknown
  /** 编辑中的行数据 */
  editingRow: DataRow
  /** 变更补丁 */
  patch: Partial<DataRow>}

/** DataView 编辑态应用结果 */
export type DataViewApplyEditingRowsResult = {
  /** 成功应用的行数 */
  appliedCount: number
  /** 失败的行数 */
  failedCount: number
  /** 失败的行 ID 列表 */
  failedIds: Array<string | number>
  /** 失败的行 ID -> 错误消息映射 */
  failedErrors: Record<string, string>
  /** 仅供本次调用的界面续办，核对原查询实际应用的行对象且无后续编辑。不能用作授权或持久化证明。 */
  isAppliedRowCurrent?: (id: string | number, row: DataRow) => boolean
}

/**
 * DataSet 级视图变更处理器映射
 *
 * 用于 `DataSet.onAnyViewChange()`：
 * 订阅者按需注册感兴趣的事件类型，每个回调接收 `(tableName, viewId, ...payload)`。
 *
 * @example
 * ```ts
 * dataSet.onAnyViewChange({
 *   currentRowChanged(tableName, viewId, currentRow, originatorId) {
 *     syncCurrentRowToUI(tableName, viewId, currentRow)
 *   },
 *   cleared(tableName, viewId) {
 *     clearUI(tableName, viewId)
 *   },
 * })
 * ```
 */
export type ViewChangeHandlers = {
  /** 当前行变化 */
  currentRowChanged?: (tableName: string, viewId: string, currentRow: DataRow | null, originatorId?: string) => void
  /** 选中行集合变化 */
  selectedRowsChanged?: (tableName: string, viewId: string, selectedRows: DataRow[], originatorId?: string) => void
  /** 行数据变化（不区分具体行） */
  rowsChanged?: (tableName: string, viewId: string) => void
  /** 编辑态字段变化 */
  editingFieldChanged?: (tableName: string, viewId: string, event: DataViewEditingFieldChangeEvent) => void
  /** 编辑态开关变化 */
  editingChanged?: (tableName: string, viewId: string) => void
  /** 显式取消编辑；undefined 表示全部行 */
  editingDiscarded?: (tableName: string, viewId: string, ids: ReadonlyArray<string | number> | undefined) => void
  /** 视图清空 */
  cleared?: (tableName: string, viewId: string) => void
  /** 视图配置变化 */
  configChanged?: (tableName: string, viewId: string) => void
  /** 请求状态变化 */
  requestStateChanged?: (tableName: string, viewId: string, requestState: RequestState) => void
  /** 一次查询结果已接纳并完成计算/自动指针；不包括初始灌入、失败或过期响应。 */
  requestCompleted?: (tableName: string, viewId: string) => void
  /** 变更中标记变化 */
  mutatingChanged?: (tableName: string, viewId: string, mutating: boolean) => void
  /** 聚合结果变化 */
  summaryChanged?: (tableName: string, viewId: string) => void
  /** 选中聚合结果变化 */
  selectionSummaryChanged?: (tableName: string, viewId: string) => void}

// ═══════════════════════════════════════════════════════
// 14. 数据集合同
//
// DataSetContract 是消费者（渲染层、能力系统）应依赖的接口，
// 而非具体 DataSet 类，便于测试 mock 与未来扩展。
// ═══════════════════════════════════════════════════════

/**
 * 数据集公共契约
 *
 * 消费者（渲染层、能力系统）应依赖此接口而非具体 DataSet 类，
 * 便于测试 mock 与未来扩展。
 */
export type DataSetContract = {
  /** 正式场景身份；完整DataView绑定须精确匹配，本地数据集可以没有场景。 */
  readonly scenarioId?: string | undefined
  /** 数据集名称 */
  readonly dataSetName: string
  /** 数据表集合 */
  readonly tables: Record<string, DataTable>
  /** 数据资源关系定义 */
  readonly resourceRelations: DataResourceRelation[] | undefined
  /** DataView 输入级联定义 */
  readonly viewCascades: DataViewCascade[] | undefined
  /** Schema 格式版本（默认 2），与数据集快照版本分别维护。 */
  readonly schemaVersion: number
  /** 数据集快照版本；commitSnapshot/restoreSnapshot 维护，不是后端数据写入的乐观锁。 */
  readonly version: number | undefined
  /** 页面 ID */
  readonly pageId: string | undefined

  /** 查询以指定 DataView 为源的目标级联（视图级索引） */
  getChildCascades(parentTable: string, parentViewId: string): DataViewQueryCascade[]
  /** 查询以指定 DataView 为目标的源级联（视图级索引） */
  getParentCascades(childTable: string, childViewId: string): DataViewQueryCascade[]
  /** 查询以指定资源为父的所有资源关系（聚合函数消费） */
  getResourceChildRelations(parentTable: string): DataResourceRelation[]
  /** 查询以指定资源为子的所有资源关系 */
  getResourceParentRelations(childTable: string): DataResourceRelation[]
  /** 动态添加数据表 */
  addTable(tableName: string, columns: DataColumn[]): DataTable
  /** 检查指定表能否删除；使用与 removeTable 相同的完整关系/级联规则，且不修改 DataSet。 */
  assertCanRemoveTable(tableName: string): void
  /** 删除未被关系或依赖引用的数据表 */
  removeTable(tableName: string): void
  /** 添加数据资源关系 */
  addResourceRelation(params: DataResourceRelationInput): DataResourceRelation
  /** 更新数据资源关系 */
  updateResourceRelation(
    selector: {
      parentTable: string
      childTable: string
      relationId?: string
      parentField?: string
      childField?: string
    },
    updates: Partial<DataResourceRelation>,
  ): DataResourceRelation
  /** 删除数据资源关系 */
  removeResourceRelation(selector: {
    parentTable: string
    childTable: string
    relationId?: string
    parentField?: string
    childField?: string
  }): void
  /** 添加 DataView 输入级联 */
  addCascade(cascade: DataViewCascade): DataViewCascade
  /** 按唯一选择器读取级联，未命中返回 undefined，歧义报错。 */
  getCascade(selector: DataViewCascadeSelector): DataViewCascade | undefined
  /** 更新 DataView 输入级联 */
  updateCascade(
    selector: DataViewCascadeSelector,
    updates: Partial<DataViewCascade>,
  ): DataViewCascade
  /** 删除 DataView 输入级联 */
  removeCascade(selector: DataViewCascadeSelector): void
  /** 将 DataView 输入级联解析为目标视图过滤表达式；返回 null 表示源 DataView 输入不满足 */
  resolveCascadeFilter(rel: DataViewQueryCascade): DataViewFilterTree | undefined | null
  /** 读取指定视图字段的联动状态及候选结果。 */
  getFieldCascadeState(address: DataViewFieldCascadeAddress): DataViewFieldCascadeState
  /** 按当前父级输入重新计算字段候选。 */
  refreshFieldCascade(address: DataViewFieldCascadeAddress): Promise<DataViewFieldCascadeState>
  /** 订阅指定字段的级联状态变化。 */
  onFieldCascadeChange(listener: (address: DataViewFieldCascadeAddress, state: DataViewFieldCascadeState) => void): () => void
  /** 获取数据表 */
  getTable(name: string): DataTable | undefined
  /** 获取数据视图（委托到 DataTable） */
  getView(tableName: string, viewId?: string): DataView | undefined
  /** 保存 DataSet 范围内的编辑态和 staged 变更；默认按数据资源关系父资源先于子资源提交所有有变更视图 */
  saveChanges(options?: DataSetSaveChangesOptions): Promise<CrudResult<DataSetSaveChangesResult>>
  /** 确认前捕获保存范围，提交前核对本次策略、原视图与本地草稿。 */
  captureSaveTarget(options: DataSetSaveChangesOptions): (current: DataSetSaveChangesOptions) => boolean
  /** 注入页面运行时服务（用于 URL 模板 tenant/project 作用域解析） */
  setAppServices(appServices: DataSetAppServices): void
  /** 注入页面路由快照（页面运行时服务缺失时用于 URL 模板 tenant/project 作用域解析） */
  setPageRoute(route: unknown): void
  /** 生成端点 URL 模板上下文参数 */
  getRequestTemplateParams(): Record<string, unknown>
  /** 序列化为 JSON 友好的元数据对象 */
  toJson(): DataSetMetadata
  /**
   * 订阅数据集级别的加载事件（覆盖所有已注册表的所有视图）
   * @returns 取消订阅函数
   */
  on(
    event: 'loadSuccess' | 'loadError',
    handler: (payload: { tableName: string; viewId: string; error?: Error }) => void
  ): () => void
  /**
   * 订阅此 DataSet 内任意视图的状态变化。
   *
   * 严格作用于本 DataSet 实例，多实例并存时互不干扰（替代全局 event-bus）。
   * 订阅时遍历当前已存在的所有视图；如需监听后续动态创建的视图，可在创建后重新订阅。
   *
   * @returns 取消订阅函数（组件卸载时调用）
   */
  onAnyViewChange(handlers: ViewChangeHandlers): () => void
  /**
   * 触发所有表中标记了 `autoLoad: true` 且处于 Idle 状态的视图自动加载。
   * 渲染层构建 DataSet 后调用；业务脚本无需手动编写加载代码。
   */
  triggerAutoLoad(): void
  /**
   * 销毁 DataSet 及其所有 DataTable/DataView 的资源。
   * 清理所有事件订阅、委托、共享 HTTP 客户端引用。
   */
  destroy(): void
  /** 数据集是否已被销毁 */
  readonly destroyed: boolean}
