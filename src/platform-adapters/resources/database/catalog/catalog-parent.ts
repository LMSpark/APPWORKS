/**
 * @module app:lowcode/resources/database/catalog/catalog-parent
 * 职责：固定库、表新增来源的单选父目录行及其正式字段。
 * 边界：只复核本次查询和选择，不从名称重找父项，不参与原回执核验。
 * AI用途：在暂存后和首次保存前复核归属，用户仍可取消失效的草稿。
 */
import {DataViewSelectionValue, type DataRow, type DataView} from '@spark-appworks/spark-data'

/** 原目录键和可见字段只用于装配子项，跨异步步骤须再次复核。 */
type CatalogParent = Readonly<{
  /** 当前唯一选中且与原行一致的正式键。 */
  id: string
  /** 保存归属字段的原查询行。 */
  row: DataRow
  /** 同键重查、选择或字段改变后不得继续沿用。 */
  assertCurrent: () => void
}>

/** 只接受同一数据空间内仍有效的单个父项。字段不可读时不以默认值替代。 */
export function captureCatalogParent(view: DataView, fields: readonly string[]): CatalogParent | undefined {
  if (!view.isIdleQueryResult()) return undefined
  const id = DataViewSelectionValue.singleString(view)
  if (!id.trim()) return undefined
  const selected = () => view.rows.filter(item => view.getPkKey(item) === id)
  const matches = selected()
  const row = matches.length === 1 ? matches[0] : undefined
  if (!row) return undefined
  let check: () => void
  try {
    check = view.captureReadRow(row, [view.primaryKey, ...fields])
  } catch {
    // 工具栏与开始新增共用此判断。行被替换、字段不可读或本地值偏离原查询时禁用入口。
    return undefined
  }
  return {id, row, assertCurrent() {
    check()
    const current = selected()
    if (!view.isIdleQueryResult() || DataViewSelectionValue.singleString(view) !== id
      || current.length !== 1 || current[0] !== row) throw Error('父目录选择或查询结果已变化，请取消后重新新增')
  }}
}
