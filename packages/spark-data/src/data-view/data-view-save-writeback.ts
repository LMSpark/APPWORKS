/**
 * @module @spark-appworks/spark-data:data-view/data-view-save-writeback
 * 职责：观察正式列规则产生的保存前写回。
 * 边界：只推进已捕获的合法字段写回，不能合并用户后来输入。
 * AI用途：检查提交前字段变化是否属于本次保存意图。
 */
import type {DataView} from './data-view'

/** 仅由经正式列规则验证的字段写回推进严格批次的原捕获。 */
export type DataViewSaveWriteback = Readonly<{
  /** 在本次操作范围内关联原行的键。 */
  id: string | number;
  /** 在所属行或字段配置中定位目标列。 */
  field: string;
  /** 按回执写回原字段的值。 */
  value: unknown
}>
/** 接收本次保存前规则写回的观察函数。 */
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
