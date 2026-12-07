/** 来源绑定确认回执之后，从该次绑定、映射、集合视图核对原键及已提交的值。 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {changed, formalBit, liveIds, refreshView, type Id} from './view-support'

type ReadbackInput = Readonly<{
  binding: DataView; bindingId: Id; mapping: DataView; collection: DataView; collectionParents: DataView
}>
type ExpectedRow = Readonly<{id: Id; fields: ReadonlyArray<readonly [string, unknown]>}>
const flags = new Set(['status', 'required_flag'])
const integers = new Set(['payload_version', 'binding_version', 'sort_no', 'version_no'])

function valueMatches(field: string, expected: unknown, actual: unknown): boolean {
  if (flags.has(field)) {
    const value = formalBit(expected)
    return value !== undefined && formalBit(actual) === value
  }
  if (Object.is(expected, actual)) return true
  if (!integers.has(field)) return false
  const integer = (value: unknown) => typeof value === 'number' || (typeof value === 'string' && /^\d+$/u.test(value))
    ? Number(value) : Number.NaN
  const number = integer(expected)
  return Number.isSafeInteger(number) && integer(actual) === number
}

function expectRow(view: DataView, id: Id): ExpectedRow {
  const row = view.getEditingRow(id)
  if (!row) throw Error('来源配置缺少原待提交记录')
  if (!changed(view, id)) return {id, fields: []}
  const draft = view.dirtyTracking.isPendingCreate(id) ? row : {...view.getDirtyChanges(id), ...view.getEditingPatch(id)}
  const fields = Object.keys(draft).flatMap(field => field === view.primaryKey || field === '_pk' || field.startsWith('lingma_sys_') || !view.getColumn(field)
    ? [] : [[field, structuredClone(row[field])] as const])
  return {id, fields}
}

function originalScope(view: DataView): () => void {
  const table = view.dataTable, dataSet = view.dataSet
  const inputs = () => JSON.stringify([view.queryContext, view.scopeFilter, view.filterExpression, view.queryConfig,
    view.sortExpression, view.fieldProjection])
  const original = inputs()
  return () => {
    if (view.destroyed || view.dataTable !== table || view.dataSet !== dataSet || inputs() !== original) {
      throw Error('来源配置的原回读范围已变化')
    }
  }
}

type RowInspection = Readonly<{view: DataView; row: DataRow; expected: ExpectedRow; bindingId?: Id}>

function inspectRow({view, row, expected, bindingId}: RowInspection): void {
  const key = view.primaryKey, scope = bindingId === undefined ? [] : ['binding_id']
  view.captureReadRow(row, [...new Set([key, ...scope, ...expected.fields.map(([name]) => name)])])()
  if (row[key] !== expected.id || (bindingId !== undefined && String(row['binding_id']) !== String(bindingId))) {
    throw Error('回读记录的正式键或绑定归属与本次提交不一致')
  }
  const field = expected.fields.find(([name, value]) => !valueMatches(name, value, row[name]))
  if (field) throw Error(`回读字段与本次提交不一致：${field[0]}`)
}

function inspectChildren(view: DataView, expected: readonly ExpectedRow[], bindingId: Id): void {
  if (view.rows.length !== expected.length) throw Error('回读的子项数与原来源绑定不一致')
  const byKey = new Map(view.rows.map(row => [view.getPkKey(row), row]))
  for (const row of expected) {
    const original = byKey.get(row.id)
    if (!original) throw Error('未能读回原来源绑定子项')
    inspectRow({view, row: original, expected: row, bindingId})
  }
}

/** 只保留原提交证明，回读过程中禁止改用其他目标、字段或子项。 */
export function captureDimensionBindingReadback({binding, bindingId, mapping, collection, collectionParents}: ReadbackInput) {
  const header = expectRow(binding, bindingId), mappings = liveIds(mapping).map(id => expectRow(mapping, id))
  const collections = liveIds(collection).map(id => expectRow(collection, id))
  const parents = collections.map(row => ({id: row.id, fields: []}))
  const reads = [binding, mapping, collection, collectionParents].map(view => ({view, assertScope: originalScope(view)}))
  return async (assertCurrent: () => void): Promise<void> => {
    const proofs: Array<() => void> = []
    for (const {view, assertScope} of reads) {
      const assertRead = () => {assertCurrent(); assertScope()}
      assertRead()
      await refreshView(view, assertRead)
      const assertResult = view.captureReadResult()
      proofs.push(() => {assertRead(); assertResult()})
      if (view.countReported !== true || view.nextPageAvailable === true || view.rows.length !== view.total) {
        throw Error('来源配置原查询未返回完整结果')
      }
    }
    for (const prove of proofs) prove()
    const [row, duplicate] = binding.rows.filter(item => binding.getPkKey(item) === bindingId)
    if (!row || duplicate) throw Error('未能唯一读回原来源绑定')
    inspectRow({view: binding, row, expected: header})
    inspectChildren(mapping, mappings, bindingId)
    inspectChildren(collection, collections, bindingId)
    inspectChildren(collectionParents, parents, bindingId)
  }
}
