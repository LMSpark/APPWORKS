/**
 * @module @spark-appworks/spark-data:strategies/query/local-filter-delegate
 * 职责：静态本地配置视图的过滤、合并与行替换。
 * 边界：远端过滤校验字段存在性，不代替查询 owner 执行。
 * AI用途：区分本地行筛选与远端过滤条件检查，避免用当前页代替完整查询。
 */

import { DataViewFilter } from '../../query/filter/data-view-filter'
import { DataViewFilterLocal } from '../../query/filter/data-view-filter-local'
import type { DataViewFilterTree } from '../../query/filter/data-view-filter-contract'
import { REQUEST_SUPERSEDED_MESSAGE } from '../../data-view/data-view-runtime-messages'
import type { DataTable } from '../../data-table'
import type { DataViewFieldProjection } from '../../types'
import type { CrudResult, DataColumn, DataRow, DataViewQueryContext } from '../../types'

/** 本地过滤宿主。 */
type LocalFilterHost = Readonly<{
  /** 取得视图所属的表实例。 */
  readonly getDataTable: () => DataTable | null
  /** 检查是否已绑定查询执行器。 */
  readonly hasQueryExecutor: () => boolean
  /** 取得当前视图已装载的行。 */
  readonly getViewRows: () => readonly DataRow[]
  /** 读取本地过滤所依据的表记录。 */
  readonly getTableRows: () => readonly DataRow[]
  /** 判断筛选是否依赖额外查找。 */
  readonly hasFilterLookups: () => boolean
  /** 判断视图实例是否已释放。 */
  readonly isDestroyed: () => boolean
  /** 判断所属数据空间是否仍有效。 */
  readonly isDataSetAlive: () => boolean
  /** 检查视图是否已取得查询结果。 */
  readonly hasQueryResult: () => boolean
  /** 读取按列名建立的索引。 */
  readonly getColumnMap: () => Map<string, DataColumn> | undefined
  /** 按列声明更新行内计算值。 */
  readonly applyComputedColumns: (rows: DataRow[]) => void
  /** 按列名取得目标表的字段声明。 */
  readonly getColumn: (name: string) => DataColumn | undefined
  /** 读取视图字段与来源字段的投影关系。 */
  readonly getFieldProjection: () => readonly DataViewFieldProjection[]
  /** 取得当前结果实际采用的范围过滤。 */
  readonly getAppliedScopeFilter: () => DataViewFilter | undefined
  /** 获取当前查询的身份与运行上下文。 */
  readonly getQueryContext: () => DataViewQueryContext
  /** 读取生成当前结果的筛选条件。 */
  readonly getAppliedFilter: () => DataViewFilter | undefined
  /** 用已核验的新结果替换当前行集。 */
  readonly replaceRows: (rows: DataRow[]) => void
  /** 根据当前记录同步树结构。 */
  readonly syncTreeFromRows: () => void
  /** 更新当前查询匹配总数。 */
  readonly setTotal: (total: number) => void
  /** 替换结果前检查能否保留未完成的编辑。 */
  readonly assertResultReplacementAllowed: () => void
}>

/** 静态本地过滤委托。 */
export class LocalFilterDelegate {
  /** 使用宿主提供的视图与字段信息解析过滤条件。 */
  constructor(private readonly host: LocalFilterHost) {}

  /** 判断是否需要对静态本地记录筛选。 */
  shouldApplyStaticLocalFilter(): boolean {
    const table = this.host.getDataTable()
    if (!table) return false
    if (this.host.hasQueryExecutor()) return false
    const viewRows = this.host.getViewRows()
    return table.resourceType === 'static-data' || (table.api?.list === undefined && (viewRows.length > 0 || table.rows.length > 0))
  }

  /** 判断当前条件能否直接同步匹配。 */
  shouldApplySynchronousLocalFilter(): boolean {
    return this.shouldApplyStaticLocalFilter() && !this.host.hasFilterLookups()
  }

  /** Local configuration has no remote model, query owner or CRUD route; it grants no backend permission. */
  isLocalConfiguration(): boolean {
    const table = this.host.getDataTable()
    return !this.host.isDestroyed() && this.host.isDataSetAlive() && table?.resourceType === 'static-data'
      && table.modelBinding === undefined && !this.host.hasQueryExecutor() && !this.host.hasQueryResult()
      && Object.keys(table.api ?? {}).length === 0 && Object.keys(table.crudConfig ?? {}).length === 0
  }

  /** 远端数据来源的行是查询结果，不属于配置，序列化时不写出。 */
  holdsRemoteRows(): boolean {
    const table = this.host.getDataTable()
    if (this.host.hasQueryExecutor()) return true
    if (table === null || table.resourceType === 'static-data') return false
    return table.resourceType !== undefined || table.api?.list !== undefined
  }

  /** 取得静态本地筛选的原始行集。 */
  getStaticLocalFilterSourceRows(): DataRow[] {
    const table = this.host.getDataTable()
    const sourceRows = table?.rows ?? [...this.host.getViewRows()]
    const clonedRows = sourceRows.map(row => ({ ...row }))
    if (clonedRows.length > 0) this.host.applyComputedColumns(clonedRows)
    return clonedRows
  }

  /** 列出本地筛选可引用的字段。 */
  getAvailableLocalFilterFields(): ReadonlySet<string> {
    const fields = new Set<string>()
    const columnMap = this.host.getColumnMap()
    if (columnMap) {
      for (const fieldName of columnMap.keys()) fields.add(fieldName)
    }
    const rows = this.getStaticLocalFilterSourceRows()
    for (const row of rows) {
      for (const fieldName of Object.keys(row)) fields.add(fieldName)
    }
    return fields
  }

  /** 核对条件中引用的字段已有定义。 */
  assertKnownFilterFieldExists(fieldName: string): void {
    if ((this.host.getColumnMap()?.size ?? 0) === 0) return
    if (this.host.getColumn(fieldName) !== undefined) return
    // 远端过滤由服务端执行，可引用不输出的资源字段；改名字段无法确定服务端名称，仍拒绝。
    if (this.host.getFieldProjection().some(field => !field.output && field.source === 'resource'
      && field.viewField === fieldName && field.resourceField === fieldName)) return
    throw new Error(`过滤表达式引用了不存在的字段 "${fieldName}"`)
  }

  /** 解析视图传入的筛选条件。 */
  parseFilter(input: unknown): DataViewFilter {
    const result = DataViewFilter.parse(input)
    if (!result.ok) throw new Error(result.issues.map(issue => `${issue.path}: ${issue.message}`).join('\n'))
    return result.value
  }

  /** 提交查询前检查远端过滤所引用的字段。 */
  validateRemoteFilterFields(tree: DataViewFilterTree): void {
    if ('logic' in tree) tree.filters.forEach(child => this.validateRemoteFilterFields(child))
    else this.assertKnownFilterFieldExists(tree.field)
  }

  /** 比较两次筛选表达式是否等价。 */
  isSameFilterExpression(left: DataViewFilterTree | undefined, right: DataViewFilterTree | undefined): boolean {
    return left === right || JSON.stringify(left) === JSON.stringify(right)
  }

  /** 标记请求已被新输入取代，阻止旧结果生效。 */
  createRequestSupersededResult<T = unknown>(): CrudResult<T> {
    return { success: false, message: REQUEST_SUPERSEDED_MESSAGE }
  }

  /** 合并查询范围与当前视图的筛选条件。 */
  mergeRemoteFilters(cascadeFilter: DataViewFilterTree | undefined, userFilter: DataViewFilterTree | undefined): DataViewFilterTree | undefined {
    if (!cascadeFilter) return userFilter
    if (!userFilter) return cascadeFilter
    return DataViewFilter.group({ logic: 'and', filters: [cascadeFilter, userFilter] }).toJSON()
  }

  /** 本地级联的输入已经合并；沿表的静态行投影当前视图。 */
  filterCascadeRows(filter: DataViewFilterTree | undefined): DataRow[] {
    const source = this.host.getDataTable()?.rows ?? []
    if (filter === undefined) return source.slice()
    const local = new DataViewFilterLocal(this.parseFilter(filter))
    local.validateFields(this.getAvailableLocalFilterFields())
    return source.filter(row => local.matches(row))
  }

  /** 按当前条件取出匹配的本地记录。 */
  filteredLocalRows(input: DataViewFilter | undefined, context = this.host.getQueryContext()): DataRow[] {
    const sourceRows = this.getStaticLocalFilterSourceRows()
    const scope = this.host.getAppliedScopeFilter()
    const filter = scope && input ? DataViewFilter.group({ logic: 'and', filters: [scope.toJSON(), input.toJSON()] }) : input ?? scope
    if (filter === undefined) return sourceRows
    const local = new DataViewFilterLocal(filter.bindInputParams(context))
    local.validateFields(this.getAvailableLocalFilterFields())
    return sourceRows.filter(row => local.matches(row))
  }

  /** 用筛选后的记录更新本地视图。 */
  replaceLocalFilterRows(rows: DataRow[]): void {
    this.host.replaceRows(rows)
    this.host.syncTreeFromRows()
    this.host.setTotal(rows.length)
  }

  /** 在条件变化后同步静态筛选结果。 */
  syncStaticLocalFilterRows(): void {
    if (!this.shouldApplySynchronousLocalFilter()) return
    this.host.assertResultReplacementAllowed()
    this.replaceLocalFilterRows(this.filteredLocalRows(this.host.getAppliedFilter()))
  }
}