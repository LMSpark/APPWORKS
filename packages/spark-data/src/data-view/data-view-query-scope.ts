/**
 * @module @spark-appworks/spark-data:data-view/data-view-query-scope
 * 职责：为独立回读、存在性和引用核对提供一次性命名查询视图的创建与释放。
 * 边界：只复用源视图所属DataTable的查询owner和配置，不复制行、选择、草稿或权限；视图不得在使用结束后继续持有。
 * AI用途：检查独立回读如何定位命名视图，确认临时查询何时释放。
 */
import type { DataView } from './data-view'

/**
 * 在源视图所属DataTable创建一次性命名查询视图，use结束后无论成败都释放。
 * @param source 提供查询owner、查询配置与执行域的源视图；源视图自身的结果和编辑不受影响。
 * @param name 视图名称前缀，实际视图身份追加随机后缀；不得为空或包含@。
 * @param use 只在本次调用内使用视图；不得保存、返回或在结束后继续访问该视图。
 * @returns use的结果。
 * @throws 名称无效、源视图不允许派生查询或use失败时拒绝。
 */
export async function withQueryView<T>(source: DataView, name: string, use: (view: DataView) => Promise<T> | T): Promise<T> {
  if (!name.trim() || name.includes('@')) throw new Error('DATA_VIEW_QUERY_IDENTITY: 视图名称无效')
  const viewId = `${name}_${crypto.randomUUID()}`
  const view = source.createQueryView(viewId)
  const table = view.dataTable
  try {
    return await use(view)
  } finally {
    if (table?.getView(viewId) === view) table.destroyView(viewId)
  }
}
