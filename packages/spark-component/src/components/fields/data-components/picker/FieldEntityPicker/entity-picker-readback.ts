import {DataViewQueryCascadeInputs, type DataRow, type DataView, type DataViewFilterTree} from '@spark-appworks/spark-data'

let readbackSequence = 0
const candidateLeases = new WeakSet<DataView>()
const candidateFilters = new WeakMap<DataView, DataViewFilterTree | undefined>()

/** A dedicated named candidate view can have one active browser at a time. */
export function leaseEntityPickerView(view: DataView) {
  if (candidateLeases.has(view)) throw new Error('此候选视图已在另一选择窗口中打开')
  if (!candidateFilters.has(view)) candidateFilters.set(view, view.filterExpression)
  candidateLeases.add(view)
  let active = true
  return {
    applyContext(context?: DataView['queryContext']) {
      if (!active) throw new Error('候选视图租约已失效')
      if (context === undefined || JSON.stringify(context) === JSON.stringify(view.queryContext)) return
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

function sameCandidateValue(original: unknown, current: unknown): boolean {
  return Object.is(original, current) || (original !== null && current !== null
    && typeof original === 'object' && typeof current === 'object'
    && Object.getPrototypeOf(original) === Object.getPrototypeOf(current)
    && JSON.stringify(original) === JSON.stringify(current))
}

function readCandidateScope(view: DataView) {
  const dataSet = view.dataSet
  if (!dataSet || dataSet.destroyed) throw new Error('候选视图已失效')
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

type VerifyEntityPickerRowOptions = {
  view: DataView
  row: DataRow
  requiredFields: readonly string[]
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
  const originalScope = JSON.stringify(scope)
  const assertOriginal = () => {
    assertResult()
    assertRow()
    if (JSON.stringify(readCandidateScope(view)) !== originalScope) throw new Error('候选视图的查询范围已变化')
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
    if (readback.countReported !== true || readback.total !== 1 || readback.rows.length !== 1 || !current
      || readback.nextPageAvailable === true || readback.reportedPrimaryKey !== primaryKey
      || readback.effectivePkFields[0] !== primaryKey || !Object.is(current[primaryKey], key)
      || !Object.is(readback.getPkKey(current), key)) {
      throw new Error('无法确认所选记录仍在候选范围内且唯一')
    }
    readback.captureReadRow(current, fields)()
    if (fields.some(field => !Object.hasOwn(current, field) || !sameCandidateValue(row[field], current[field]))) {
      throw new Error('所选记录已变化，请刷新候选后重选')
    }
    return assertOriginal
  } finally {
    signal.removeEventListener('abort', release)
    release()
  }
}
