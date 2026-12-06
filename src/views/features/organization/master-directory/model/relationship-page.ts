/**
 * @module app:views/features/organization/master-directory/model/relationship-page
 * 职责：接纳主数据关系视图的本次分页、正式关系键及可读范围。
 */
import type {DataView} from '@spark-appworks/spark-data'

type RelationQueryResult = Parameters<NonNullable<DataView['validateQueryResult']>>[0]
type RelationQueryRow = RelationQueryResult['rows'][number]

type RelationPageCheck = Readonly<{
  view: Pick<DataView, 'page' | 'pageSize'>
  primaryKey: string
  result: RelationQueryResult
  title: string
  scopeFields: readonly string[]
  matchesScope: (row: RelationQueryRow) => boolean
  invalidRowMessage: string
}>

/** 原范围内声明有记录的空页属于不完整结果，越界页允许按返回的总数恢复。 */
export function assertMasterDataRelationPage(input: RelationPageCheck): void {
  const {view, result, title, primaryKey, scopeFields, matchesScope, invalidRowMessage} = input
  const {rows, total, countReported, nextPageAvailable} = result
  const firstRowOffset = (view.page - 1) * view.pageSize
  const emptyPageUnconfirmed = rows.length === 0 && (countReported === true
    ? total > firstRowOffset || nextPageAvailable === true
    : nextPageAvailable !== false)
  if ((countReported === true && total < rows.length) || emptyPageUnconfirmed) {
    throw Error(`无法确认${title}的分页结果`)
  }

  const keys = new Set<string>()
  const fields = [primaryKey, ...scopeFields]
  for (const row of rows) {
    const id = result.rowKey(row)
    if (typeof id !== 'string' || !id.trim() || keys.has(id)
      || fields.some(field => result.readFieldAccess(row, field) !== 'visible')
      || row[primaryKey] !== id || !matchesScope(row)) throw Error(invalidRowMessage)
    keys.add(id)
  }
}
