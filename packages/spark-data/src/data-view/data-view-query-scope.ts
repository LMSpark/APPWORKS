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

/**
 * 在原执行域独立查询单列正式主键。只证明该键在当前授权范围内可见或不可见，不证明删除已生效。
 * @param source 持有正式模型、常驻范围与查询执行方的原视图，不改变其筛选、选择和草稿。
 * @param id 回执中的原生键，数字和文本不相互转换。
 * @param name 一次性查询视图的名称前缀。
 * @returns 读全且唯一命中返回 true，读全且没有记录返回 false。
 * @throws 来源失效、键不明确、查询未完成、返回其他键、重复或未报告总数时拒绝。
 */
export async function queryRecordPresence(source: DataView, id: string | number, name: string): Promise<boolean> {
  const fields = source.effectivePkFields
  const field = fields[0]
  if (!field || fields.length !== 1 || !source.getColumn(field)
    || (typeof id === 'string' ? !id.trim() : !Number.isFinite(id))) {
    throw Error('DATA_VIEW_RECORD_KEY: 独立查询需要单列正式主键和有效原生键')
  }
  const current = source.captureIndependentQuerySource()
  if (!current()) throw Error('DATA_VIEW_RECORD_SOURCE: 原查询来源不可用')
  const found = await withQueryView(source, name, async probe => {
    probe.queryContext = {...source.queryContext}
    probe.queryConfig = {...probe.queryConfig, cacheType: 'none'}
    probe.filterExpression = {field, operator: 'eq', value: id}
    delete probe.sortExpression
    probe.pageSize = 1
    // 展示列可能格式化数值，必须在接纳前核原查询返回的原生键。
    let validations = 0
    const validate = probe.validateQueryResult
    probe.validateQueryResult = async response => {
      await validate?.(response)
      const row = response.rows[0]
      if (row && response.rowKey(row) !== id) throw Error('DATA_VIEW_RECORD_RESULT: 服务返回了其他行键')
      validations++
    }
    const result = await probe.requestRefresh({defer: false})
    if (result.refreshStatus !== 'read') {
      const error = result.success === false ? result.error : undefined
      throw error ?? Error(result.message ?? '独立查询未完成')
    }
    if (validations === 0) throw Error('DATA_VIEW_RECORD_RESULT: 未取得正式查询结果')
    if (probe.isCompleteResult(0)) return false
    const row = probe.rows[0]
    if (!row || !probe.isCompleteResult(1) || probe.getPkKey(row) !== id) {
      throw Error('DATA_VIEW_RECORD_RESULT: 未取得原键的完整唯一结果')
    }
    return true
  })
  if (!current()) throw Error('DATA_VIEW_RECORD_SOURCE: 原查询来源已变化')
  return found
}
