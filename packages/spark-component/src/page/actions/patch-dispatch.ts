/**
 * @module @spark-appworks/spark-component:page/actions/patch-dispatch
 * 职责：核对编辑完成后的原视图、触发行、选区和本次应用行。
 * 边界：编辑结果留在原 DataView，只决定当前动作能否继续。
 * AI用途：排查单行修改的迟到成功、失败提示及后续动作。
 */
import {toRaw} from 'vue'
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {resolveDataViewRow, resolveReactiveRow} from '../../components/containers/support/scope/row-mirror-sync'
import type {ActionExecutionContext, ActionExecutionScope, PatchAction, SetFieldAction} from './action-types'

/** 已在确认后校验过的单行输入。 */
export type PatchDispatch<T extends PatchAction | SetFieldAction = PatchAction> = Readonly<{
  /** 提供当前动作可用的视图与宿主能力。 */
  ctx: ActionExecutionContext
  /** 限定本次动作生效的执行上下文。 */
  scope: ActionExecutionScope | undefined
  /** 本次动作需要核验的原始行。 */
  row: DataRow
  /** 应用补丁时附加的处理逻辑。 */
  decorator: T
  /** 持有目标行与本次查询权限的视图。 */
  view: DataView
  /** 在目标视图中定位待操作行的键。 */
  id: string | number
  /** 仅包含本次动作要更新的字段。 */
  patch: Partial<DataRow>
}>

/** 原行可原地变更，计算键也可能尚未刷新。逐项核对派发时的主键定义和原值。 */
function capturePatchKey(view: DataView, row: DataRow) {
  const primary = view.primaryKey
  const key = view.getPkKey(row)
  const fields = view.effectivePkFields.map(field => ({field, value: row[field]}))
  return (candidate: DataRow) => {
    const current = view.effectivePkFields
    return key !== undefined && view.primaryKey === primary && view.getPkKey(candidate) === key
      && current.length === fields.length
      && fields.every(({field, value}, index) => current[index] === field && candidate[field] === value)
  }
}

/** 编辑可能替换行对象，只认原行或本次编辑回调确认的新行。 */
export async function dispatchSinglePatch({view, id, patch, ctx, scope, row, decorator}: PatchDispatch<PatchAction | SetFieldAction>) {
  const {dataViewKey} = decorator
  const target = decorator.action === 'set-field' ? 'current' : decorator.target
  const matchesKey = capturePatchKey(view, row)
  let applied: DataRow | undefined
  const live = () => {
    if (ctx.isCurrent?.() === false || view.destroyed || decorator.dataViewKey !== dataViewKey
      || (decorator.action === 'patch' && decorator.target !== target)) return false
    const current = dataViewKey === undefined ? ctx.getDataSource?.() : ctx.resolveView(dataViewKey)
    if (current !== view) return false
    const expected = applied ?? row
    const source = target === 'scope' ? resolveReactiveRow(scope?.row) : view.currentRowExplicit ? view.currentRow : null
    return (toRaw(source) === toRaw(row) || toRaw(source) === toRaw(expected))
      && resolveDataViewRow(view, expected) === expected
      && matchesKey(expected)
  }
  try {
    const result = await view.editRowById(id, patch, value => {applied = value})
    return live() ? result : undefined
  } catch (error) {
    if (live()) throw error
    return undefined
  }
}

/** 批量操作按原顺序保留每一行身份；只有本次编辑回调可替换已处理的行。 */
type SelectionDispatch = Pick<PatchDispatch, 'ctx' | 'view' | 'decorator'> & Readonly<{
  /** 本次动作明确选取的目标行。 */
  rows: readonly DataRow[]
}>

export function capturePatchSelection({ctx, view, decorator, rows}: SelectionDispatch) {
  const {dataViewKey} = decorator
  const expected = rows.map(row => ({row, matchesKey: capturePatchKey(view, row)}))
  const live = () => {
    if (ctx.isCurrent?.() === false || view.destroyed || decorator.target !== 'selected' || decorator.dataViewKey !== dataViewKey) return false
    const current = dataViewKey === undefined ? ctx.getDataSource?.() : ctx.resolveView(dataViewKey)
    if (current !== view) return false
    const selected = view.selectionExplicit ? view.selectedRows : []
    return selected.length === expected.length && expected.every(({row, matchesKey}, i) =>
      selected[i] === row && matchesKey(row))
  }
  const applied = (index: number) => (row: DataRow) => {
    const entry = expected[index]
    if (entry) entry.row = row
  }
  const failed = (error: unknown) => {
    if (live()) throw error
    return false
  }
  return {live, applied, failed}
}
