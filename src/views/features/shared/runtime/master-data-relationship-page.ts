/**
 * @module app:views/features/shared/runtime/master-data-relationship-page
 * 职责：接纳主数据关系视图的本次分页、正式关系键及可读范围。
 * 边界：只核对本次关系查询，不推断未报告的总数或下一页。
 * AI用途：排查关系页条数、分页依据、主键与范围字段是否一致。
 */
import type {DataView} from '@spark-appworks/spark-data'

/** 关系视图提交给接纳校验的本次查询结果。 */
type RelationQueryResult = Parameters<NonNullable<DataView['validateQueryResult']>>[0]
/** 本次关系查询的一条只读投影，字段可见性由原查询提供。 */
type RelationQueryRow = RelationQueryResult['rows'][number]

/** 按当前分页、正式主键与业务范围核对关系行的输入。 */
type RelationPageCheck = Readonly<{
  view: Pick<DataView, 'page' | 'pageSize'>
  /** 正式投影未声明主键时传 null，仅核对本次结果范围。 */
  primaryKey: string | null
  result: RelationQueryResult
  title: string
  scopeFields: readonly string[]
  matchesScope: (row: RelationQueryRow) => boolean
  invalidRowMessage: string
}>

/** 按本次页码与可见总数核对返回条数，确认越界的空页允许恢复。 */
export function assertMasterDataRelationPage(input: RelationPageCheck): void {
  const {view, result, title, primaryKey, scopeFields, matchesScope, invalidRowMessage} = input
  const {rows, total, countReported, nextPageAvailable} = result
  const firstRowOffset = (view.page - 1) * view.pageSize
  const expectedRows = Math.min(view.pageSize, Math.max(0, total - firstRowOffset))
  const hasRemaining = total - firstRowOffset > view.pageSize
  const invalidPage = countReported === true
    ? rows.length !== expectedRows || (nextPageAvailable !== undefined && nextPageAvailable !== hasRemaining)
    : nextPageAvailable === undefined || rows.length > view.pageSize || (nextPageAvailable && rows.length !== view.pageSize)
  if (invalidPage || !Number.isSafeInteger(view.page) || view.page < 1 || !Number.isSafeInteger(view.pageSize)
    || view.pageSize < 1 || !Number.isSafeInteger(firstRowOffset)
    || (countReported === true && (!Number.isSafeInteger(total) || total < 0))) {
    throw Error(`无法确认${title}的分页结果`)
  }

  const keys = new Set<string>()
  for (const row of rows) {
    if (primaryKey !== null) {
      const id = result.rowKey(row)
      if (typeof id !== 'string' || !id.trim() || keys.has(id) || result.readFieldAccess(row, primaryKey) !== 'visible'
        || row[primaryKey] !== id) throw Error(invalidRowMessage)
      keys.add(id)
    }
    if (scopeFields.some(field => result.readFieldAccess(row, field) !== 'visible') || !matchesScope(row)) {
      throw Error(invalidRowMessage)
    }
  }
}
