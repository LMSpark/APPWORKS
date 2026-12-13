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
  readonly getDataTable: () => DataTable | null
  readonly hasQueryExecutor: () => boolean
  readonly getViewRows: () => readonly DataRow[]
  readonly getTableRows: () => readonly DataRow[]
  readonly hasFilterLookups: () => boolean
  readonly isDestroyed: () => boolean
  readonly isDataSetAlive: () => boolean
  readonly hasQueryResult: () => boolean
  readonly getColumnMap: () => Map<string, DataColumn> | undefined
  readonly applyComputedColumns: (rows: DataRow[]) => void
  readonly getColumn: (name: string) => DataColumn | undefined
  readonly getFieldProjection: () => readonly DataViewFieldProjection[]
  readonly getAppliedScopeFilter: () => DataViewFilter | undefined
  readonly getQueryContext: () => DataViewQueryContext
  readonly getAppliedFilter: () => DataViewFilter | undefined
  readonly replaceRows: (rows: DataRow[]) => void
  readonly syncTreeFromRows: () => void
  readonly setTotal: (total: number) => void
  readonly assertResultReplacementAllowed: () => void
}>

/** 静态本地过滤委托。 */
export class LocalFilterDelegate {
  /** 使用宿主提供的视图与字段信息解析过滤条件。 */
  constructor(private readonly host: LocalFilterHost) {}

  shouldApplyStaticLocalFilter(): boolean {
    const table = this.host.getDataTable()
    if (!table) return false
    if (this.host.hasQueryExecutor()) return false
    const viewRows = this.host.getViewRows()
    return table.resourceType === 'static-data' || (table.api?.list === undefined && (viewRows.length > 0 || table.rows.length > 0))
  }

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

  getStaticLocalFilterSourceRows(): DataRow[] {
    const table = this.host.getDataTable()
    const sourceRows = table?.rows ?? [...this.host.getViewRows()]
    const clonedRows = sourceRows.map(row => ({ ...row }))
    if (clonedRows.length > 0) this.host.applyComputedColumns(clonedRows)
    return clonedRows
  }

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

  assertKnownFilterFieldExists(fieldName: string): void {
    if ((this.host.getColumnMap()?.size ?? 0) === 0) return
    if (this.host.getColumn(fieldName) !== undefined) return
    // 远端过滤由服务端执行，可引用不输出的资源字段；改名字段无法确定服务端名称，仍拒绝。
    if (this.host.getFieldProjection().some(field => !field.output && field.source === 'resource'
      && field.viewField === fieldName && field.resourceField === fieldName)) return
    throw new Error(`过滤表达式引用了不存在的字段 "${fieldName}"`)
  }

  parseFilter(input: unknown): DataViewFilter {
    const result = DataViewFilter.parse(input)
    if (!result.ok) throw new Error(result.issues.map(issue => `${issue.path}: ${issue.message}`).join('\n'))
    return result.value
  }

  validateRemoteFilterFields(tree: DataViewFilterTree): void {
    if ('logic' in tree) tree.filters.forEach(child => this.validateRemoteFilterFields(child))
    else this.assertKnownFilterFieldExists(tree.field)
  }

  isSameFilterExpression(left: DataViewFilterTree | undefined, right: DataViewFilterTree | undefined): boolean {
    return left === right || JSON.stringify(left) === JSON.stringify(right)
  }

  createRequestSupersededResult<T = unknown>(): CrudResult<T> {
    return { success: false, message: REQUEST_SUPERSEDED_MESSAGE }
  }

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

  filteredLocalRows(input: DataViewFilter | undefined, context = this.host.getQueryContext()): DataRow[] {
    const sourceRows = this.getStaticLocalFilterSourceRows()
    const scope = this.host.getAppliedScopeFilter()
    const filter = scope && input ? DataViewFilter.group({ logic: 'and', filters: [scope.toJSON(), input.toJSON()] }) : input ?? scope
    if (filter === undefined) return sourceRows
    const local = new DataViewFilterLocal(filter.bindInputParams(context))
    local.validateFields(this.getAvailableLocalFilterFields())
    return sourceRows.filter(row => local.matches(row))
  }

  replaceLocalFilterRows(rows: DataRow[]): void {
    this.host.replaceRows(rows)
    this.host.syncTreeFromRows()
    this.host.setTotal(rows.length)
  }

  syncStaticLocalFilterRows(): void {
    if (!this.shouldApplySynchronousLocalFilter()) return
    this.host.assertResultReplacementAllowed()
    this.replaceLocalFilterRows(this.filteredLocalRows(this.host.getAppliedFilter()))
  }
}