import {DataViewFilter, type DataRow, type DataView} from '@spark-appworks/spark-data'

/** 借用调用方独占的正式命名视图。调用方保留实例释放责任，只在本次读取有效时投影。 */
export type ReadByKeyOptions<T> = Readonly<{
  view: DataView
  keyField: string
  key: string
  assertCurrent: () => void
  project: (view: DataView, row: DataRow) => T
}>

/** 按字符串主键读取，完整空集才返回 null。拒绝换域、不可读、重复和错键，失败不重试。 */
export async function readByKey<T>(options: ReadByKeyOptions<T>): Promise<T | null> {
  const {view, keyField, key, assertCurrent, project} = options
  assertCurrent()
  if (!key.trim() || key.trim() !== key || !keyField.trim() || keyField.trim() !== keyField
    || view.destroyed || !view.dataTable?.modelBinding || view.queryConfig.allPages !== true
    || view.queryConfig.maxRows !== 2 || view.pageSize !== 2) {
    throw new Error('按键查询必须使用正式模型及两行判重视图')
  }
  const previous = view.loadingError
  view.filterExpression = DataViewFilter.condition({field: keyField, operator: 'eq', value: key}).toJSON()
  assertCurrent()
  const result = await view.requestRefresh({defer: false})
  assertCurrent()
  if (!result.success || result.refreshStatus !== 'read') {
    if (result.error) throw result.error
    if (result.refreshStatus === 'failed' && view.loadingError && view.loadingError !== previous
      && view.loadingError.message === result.message) throw view.loadingError
    throw new Error(result.message ?? '按键查询未完成')
  }
  if (!view.isCompleteResult() || view.total !== view.rows.length || view.rows.length > 1) {
    throw new Error('按键查询返回了重复或不完整的结果')
  }
  const assertRead = view.captureReadResult()
  const row = view.rows[0]
  if (!row) return null
  if (!Object.hasOwn(row, keyField) || view.fieldAccess(row, keyField).read !== 'visible'
    || row[keyField] !== key || view.getPkKey(row) !== key) {
    throw new Error('正式行身份不匹配或主键不可读')
  }
  const value = project(view, row)
  assertCurrent()
  assertRead()
  return value
}
