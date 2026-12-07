/**
 * @module app:views/features/shared/runtime/master-data-relationship-page
 * 职责：接纳主数据关系视图的本次分页、正式关系键及可读范围。
 */
import type {DataView} from '@spark-appworks/spark-data'

type RelationQueryResult = Parameters<NonNullable<DataView['validateQueryResult']>>[0]
type RelationQueryRow = RelationQueryResult['rows'][number]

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
  const invalidPage = countReported === true
    ? rows.length !== expectedRows || (rows.length === 0 && nextPageAvailable === true)
    : rows.length === 0 && nextPageAvailable !== false
  if (invalidPage) {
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
