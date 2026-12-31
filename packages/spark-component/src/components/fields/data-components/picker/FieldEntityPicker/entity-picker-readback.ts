/**
 * @module @spark-appworks/spark-component:components/fields/data-components/picker/FieldEntityPicker/entity-picker-readback
 * 职责：在原候选查询范围内按正式主键独立回读所选记录。
 * 边界：保留原浏览视图，临时视图在回读结束或取消时释放。
 * AI用途：排查跨行回填时核对所需字段、级联输入、唯一结果与读取权限。
 */
import {DataViewQueryCascadeInputs, sameQueryReplacementValue, type DataRow, type DataView, type DataViewFilterTree} from '@spark-appworks/spark-data'

let readbackSequence = 0
const candidateLeases = new WeakSet<DataView>()
const candidateFilters = new WeakMap<DataView, DataViewFilterTree | undefined>()

/** A dedicated named candidate view can have one active browser at a time. */
export function leaseEntityPickerView(view: DataView) {
  view.dataSet?.formalQueryGuard?.()
  if (candidateLeases.has(view)) throw new Error('此候选视图已在另一选择窗口中打开')
  if (!candidateFilters.has(view)) candidateFilters.set(view, view.filterExpression)
  candidateLeases.add(view)
  let active = true
  return {
    applyContext(context?: DataView['queryContext']) {
      if (!active) throw new Error('候选视图租约已失效')
      view.dataSet?.formalQueryGuard?.()
      if (context === undefined || sameQueryReplacementValue(context, view.queryContext)) return
      view.filterExpression = candidateFilters.get(view)
      view.queryContext = structuredClone(context)
    },
    release() {
      if (!active) return
      active = false
      candidateLeases.delete(view)
    },
  }
}

function readCandidateScope(view: DataView) {
  const dataSet = view.dataSet
  if (!dataSet || dataSet.destroyed) throw new Error('候选视图已失效')
  dataSet.formalQueryGuard?.()
  const filter = view.filterExpression
  const filters: DataViewFilterTree[] = filter === undefined ? [] : [filter]
  const inputs = dataSet.getParentCascades(view.tableName, view.viewId).map(cascade => {
    const cascadeFilter = dataSet.resolveCascadeFilter(cascade)
    const cascadeInputs = DataViewQueryCascadeInputs.read(dataSet, cascade)
    if (cascadeFilter === null || cascadeInputs === null) throw new Error('候选视图的级联范围已失效')
    if (cascadeFilter !== undefined) filters.push(cascadeFilter)
    return cascadeInputs
  })
  return {filters, inputs}
}

/** 待复核的原候选视图、原行、实际消费字段及本次取消信号。独立回读不得替换浏览结果。 */
type VerifyEntityPickerRowOptions = {
  /** 持有目标行与本次查询权限的视图。 */
  view: DataView
  /** 本次动作需要核验的原始行。 */
  row: DataRow
  /** 回填前必须可取得的字段集合。 */
  requiredFields: readonly string[]
  /** 关闭实例或切换查询时使用的取消信号。 */
  signal: AbortSignal
}

/** Recheck the source proof and perform an independent, bounded query through the same DataTable owner. */
export async function verifyEntityPickerRow({view, row, requiredFields, signal}: VerifyEntityPickerRowOptions): Promise<() => void> {
  signal.throwIfAborted()
  const table = view.dataTable
  const primaryKey = view.reportedPrimaryKey
  if (!table || !primaryKey || view.effectivePkFields.length !== 1 || view.effectivePkFields[0] !== primaryKey) {
    throw new Error('候选视图缺少可核对的正式主键')
  }
  const assertResult = view.captureReadResult()
  const fields = [...new Set([primaryKey, ...requiredFields])]
  const assertRow = view.captureReadRow(row, fields)
  if (fields.some(field => !Object.hasOwn(row, field))) throw new Error('原候选记录缺少所需字段')
  const key = row[primaryKey]
  if (!(typeof key === 'string' && key.trim() || typeof key === 'number' && Number.isFinite(key))
    || !Object.is(view.getPkKey(row), key)) {
    throw new Error('候选记录缺少有效主键')
  }
  const scope = readCandidateScope(view)
  const originalScope = structuredClone(scope)
  const assertOriginal = () => {
    assertResult()
    assertRow()
    if (!sameQueryReplacementValue(readCandidateScope(view), originalScope)) throw new Error('候选视图的查询范围已变化')
  }
  const exactKey: DataViewFilterTree = {field: primaryKey, operator: 'eq', value: key}
  const filter: DataViewFilterTree = scope.filters.length === 0 ? exactKey : {logic: 'and', filters: [...scope.filters, exactKey]}
  let viewId: string
  do {viewId = `entity-picker-readback-${++readbackSequence}`} while (table.getView(viewId))
  const readback = view.createQueryView(viewId)
  const release = () => { if (table.getView(viewId) === readback) table.destroyView(viewId) }
  signal.addEventListener('abort', release, {once: true})
  try {
    readback.queryConfig = {...readback.queryConfig, cacheType: 'none'}
    const result = await readback.loadFromServer({page: 1, pageSize: 2, pagination: 'paged', allPages: false, filter})
    signal.throwIfAborted()
    assertOriginal()
    if (!result.success) throw new Error(readback.loadingError?.message ?? result.message ?? '所选记录回读失败')
    readback.captureReadResult()()
    const [current] = readback.rows
    // 按键只读第一页两行。逻辑视图的 Count 可能仅为本页行数，必须有明确的末页证明。
    const logicalEnd = table.resourceType === 'logical-view' && readback.nextPageAvailable === false
    if ((!logicalEnd && readback.countReported !== true) || readback.total !== 1 || readback.rows.length !== 1 || !current
      || readback.nextPageAvailable === true || readback.reportedPrimaryKey !== primaryKey
      || readback.effectivePkFields[0] !== primaryKey || !Object.is(current[primaryKey], key)
      || !Object.is(readback.getPkKey(current), key)) {
      throw new Error('无法确认所选记录仍在候选范围内且唯一')
    }
    readback.captureReadRow(current, fields)()
    if (fields.some(field => !Object.hasOwn(current, field) || !sameQueryReplacementValue(row[field], current[field]))) {
      throw new Error('所选记录已变化，请刷新候选后重选')
    }
    return assertOriginal
  } finally {
    signal.removeEventListener('abort', release)
    release()
  }
}
