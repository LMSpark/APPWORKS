/**
 * @module @spark-appworks/spark-data:query/formal-owner/query/pagination
 * 职责：按请求分页收集行集，核对总量、行键和读取上限。
 * 边界：超过上限或读取中断不能把已取得的部分页作为完整结果。
 * AI用途：排查跨页重复键、计数不一致及查询失效。
 */
import type { DataSpaceQueryPage } from '../../formal-table-contract'
import { DEFAULT_DATA_VIEW_MAX_ROWS } from '../../data-view-query'

export const DATA_SPACE_MAX_PAGE_SIZE = 1000

/** 单页的原始行与待校验总量，缺少行集不表示查无数据。 */
type DataSpacePageResponse<T> = Readonly<{
  /** 本次操作涉及的行集，分页时只代表已取得的范围。 */
  rows?: readonly T[];
  /** 查询条件下的总行数，须区分服务报告值与本地计数。 */
  total?: unknown
  /** 服务分页容器报告是否仍有下一页；不从本页行数推导。 */
  nextPageAvailable?: boolean
}>
/** 完成分页一致性检查后返回的行集和总数。 */
type DataSpacePageCollection<T> = Readonly<{
  /** 本次操作涉及的行集，分页时只代表已取得的范围。 */
  rows: readonly T[];
  /** 查询条件下的总行数，须区分服务报告值与本地计数。 */
  total: number
}>
/** 分页大小、最大行数、取消信号、当前性检查及行键提取方式。 */
type DataSpacePageCollectionOptions<T> = Readonly<{
  /** 每页请求的行数上限。 */
  pageSize?: number
  /** 限制本次读取允许收集的行数。 */
  maxRows?: number
  /** 调用方用于中止在途请求的信号。 */
  signal?: AbortSignal
  /** 继续处理前核对执行域与请求仍然有效，失效即中止。 */
  assertCurrent?: () => void
  /** 提取分页收集时用于识别同一行的键。 */
  key?: (row: T) => unknown
}>
/** 依据本次页码与页容量异步读取一页原始结果的函数。 */
type DataSpacePageFetcher<T> = (page: DataSpaceQueryPage) => Promise<DataSpacePageResponse<T>>

function isPageRows<T>(value: readonly T[] | undefined): value is readonly T[] {
  return Array.isArray(value)
}

export async function collectDataSpaceQueryPages<T>(
  fetchPage: DataSpacePageFetcher<T>,
  options: DataSpacePageCollectionOptions<T> = {},
): Promise<DataSpacePageCollection<T>> {
  const pageSize = options.pageSize ?? DATA_SPACE_MAX_PAGE_SIZE
  const maxRows = options.maxRows ?? DEFAULT_DATA_VIEW_MAX_ROWS
  requireDataSpaceQueryPage({index: 1, size: pageSize})
  if (!Number.isSafeInteger(maxRows) || maxRows <= 0) throw new RangeError('SPARK 批量查询 maxRows 必须是正整数')
  const assertActive = () => {options.signal?.throwIfAborted(); options.assertCurrent?.()}
  const rows: T[] = []
  const keys = new Set<string | number>()
  let expectedTotal: number | undefined
  let index = 0
  do {
    assertActive()
    const page = await fetchPage({index: ++index, size: pageSize})
    assertActive()
    const rawTotal = page.total
    const total = typeof rawTotal === 'number' || (typeof rawTotal === 'string' && /^\d+$/.test(rawTotal))
      ? Number(rawTotal) : Number.NaN
    if (!Number.isSafeInteger(total) || total < 0 || total > maxRows) {
      throw new Error('SPARK 批量查询返回了无效或超限的 total 元数据')
    }
    if (expectedTotal !== undefined && total !== expectedTotal) {
      throw new Error('SPARK 批量查询期间 total 已变化，不能返回部分统计')
    }
    expectedTotal = total
    if (page.nextPageAvailable !== undefined && typeof page.nextPageAvailable !== 'boolean') {
      throw new Error('SPARK 批量查询返回了无效的 hasNextPage 元数据')
    }
    if (!isPageRows(page.rows) || page.rows.length !== Math.min(pageSize, total - rows.length)) {
      throw new Error('SPARK 批量查询返回缺页或超出页边界的记录')
    }
    for (const row of page.rows) {
      if (options.key) {
        const identity = options.key(row)
        if (!((typeof identity === 'string' && identity.trim())
          || (typeof identity === 'number' && Number.isSafeInteger(identity)))) {
          throw new Error('SPARK 批量查询记录主键无效')
        }
        if (keys.has(identity)) throw new Error('SPARK 批量查询记录主键重复')
        keys.add(identity)
      }
      rows.push(row)
    }
    if (page.nextPageAvailable === true && rows.length >= total) {
      throw new Error('SPARK 批量查询分页元数据与 total 矛盾')
    }
    if (page.nextPageAvailable === false && rows.length < total) {
      throw new Error('SPARK 批量查询分页提前终止')
    }
    assertActive()
  } while (rows.length < expectedTotal)
  return Object.freeze({rows: Object.freeze(rows), total: expectedTotal})
}

export function requireDataSpaceQueryPage(page: DataSpaceQueryPage): Readonly<{pageIndex: number; pageSize: number}> {
  const index = Number(page.index)
  const size = Number(page.size)
  if (!Number.isSafeInteger(index) || index <= 0) throw new RangeError('SPARK query page index must be a positive integer')
  if (!Number.isSafeInteger(size) || size <= 0 || size > DATA_SPACE_MAX_PAGE_SIZE) {
    throw new RangeError(`SPARK query page size must be between 1 and ${DATA_SPACE_MAX_PAGE_SIZE}`)
  }
  return {pageIndex: index, pageSize: size}
}
