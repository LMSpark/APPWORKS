/**
 * @module @spark-appworks/spark-component:components/containers/data-views/catalog-selection
 * 职责：向目录表及其动作提供本次单选身份或明确的读取失败原因。
 * 边界：读取权限由 DataView 核对，不从当前行、标题、序号或首行补值。
 * AI用途：目录动作消费 id，错误区域显示 error，选择变化后重新读取。
 */
import {DataViewSelectionValue, type DataView} from '@spark-appworks/spark-data'

/** 仅限使用字符串键的目录。无法读取时清除操作目标，不泄露受限值。 */
export function readCatalogSelection(view: DataView | undefined, message?: string) {
  try {
    return {id: view ? DataViewSelectionValue.singleString(view) : '', error:''}
  } catch (cause) {
    return {id:'', error:message ?? (cause instanceof Error ? cause.message : String(cause))}
  }
}
