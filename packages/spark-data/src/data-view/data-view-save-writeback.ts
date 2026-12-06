import type {DataView} from './data-view'

/** 仅由经正式列规则验证的字段写回推进严格批次的原捕获。 */
export type DataViewSaveWriteback = Readonly<{id: string | number; field: string; value: unknown}>
type SaveWritebackObserver = (write: DataViewSaveWriteback) => void
const observers = new WeakMap<DataView, SaveWritebackObserver>()

export function observeSaveWritebacks(view: DataView, observe: SaveWritebackObserver): () => void {
  if (observers.has(view)) throw Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 原视图已有整组保存')
  observers.set(view, observe)
  return () => {if (observers.get(view) === observe) observers.delete(view)}
}

/** 在正式写回通知编辑监听者前更新预期；实际值仍须通过派发前比对。 */
export function recordSaveWriteback(view: DataView, write: DataViewSaveWriteback): void {
  observers.get(view)?.(write)
}
