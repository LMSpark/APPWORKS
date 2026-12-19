/**
 * @module @spark-appworks/spark-component:components/fields/actions/useFieldActionMode
 * 职责：根据当前可编辑状态选择字段的编辑或只读操作。
 * 边界：只消费已有的可编辑结果，不计算访问权限。
 * AI用途：为同一字段按状态切换操作或提示文字。
 */
import { computed } from 'vue'
import type { ComputedRef } from 'vue'

/** 字段动作可用的两种交互模式，分别对应允许编辑和只读查看。 */
export type FieldActionMode = 'editable' | 'readonly'

/** 向字段操作提供随当前绑定变化的可编辑状态。 */
type UseFieldActionModeOptions = {
    /** 当前行字段是否可编辑，决定动作采用的交互模式。 */
isEditable: ComputedRef<boolean>}

/** 返回随字段状态更新的动作模式，并提供按模式选取编辑或查看配置的函数。 */
type UseFieldActionModeReturn = {
    /** 随字段可编辑状态变化的动作模式。 */
actionMode: ComputedRef<FieldActionMode>
    /** 按当前模式响应式选择编辑值或只读值。 */
chooseByMode: <T>(editableValue: T, readonlyValue: T) => ComputedRef<T>}

export function useFieldActionMode(options: UseFieldActionModeOptions): UseFieldActionModeReturn {
  const actionMode = computed<FieldActionMode>(() => (options.isEditable.value ? 'editable' : 'readonly'))

  function chooseByMode<T>(editableValue: T, readonlyValue: T): ComputedRef<T> {
    return computed(() => (actionMode.value === 'editable' ? editableValue : readonlyValue))
  }

  return {
    actionMode,
    chooseByMode,
  }
}