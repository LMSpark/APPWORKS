/**
 * @module @spark-appworks/spark-component:components/fields/data-components/composables/value/useSwitchNullValue
 * 职责：提供 useSwitchNullValue（未注册组件类型）相关的组合式状态或行为封装，复用字段值、选项、权限、动作和交互控制逻辑。
 * 边界：只服务 field-level/data-field 的 setup/runtime 组合，不直接声明页面配置，也不替代组件 props。
 * AI用途：需要理解 use switch null value 的响应式状态来源、值转换或事件副作用时，使用本模块定位实际运行规则。
 */
import { computed, watchEffect } from 'vue'
import type { DataRow } from '@spark-appworks/spark-data'
import type { ValueRef } from '../../../../shared-types.js'
import { isDataViewEditingSource } from '../../../context/dataViewEditing'

/** 布尔字段从绑定列读取的类型和可空信息，用于判断能否表达未设置状态。 */
type BoundBooleanColumn = {
    /** 类型标识。 */
type: string
    /** 仅明确允许空值的布尔列可将空值保留为 null。 */
allowDBNull?: boolean | undefined}

/** 根据布尔列、当前行和字段定位处理开关的空值，保留布尔值与 null 的区别。 */
type UseSwitchNullValueOptions = {
    /** 开关绑定的列定义，决定空值处理规则。 */
boundColumn: ValueRef<BoundBooleanColumn | null | undefined>
    /** 承载当前开关值的行，缺行时跳过回填。 */
contextData: ValueRef<DataRow | null>
    /** 开关绑定的视图，供同步时定位字段。 */
dataSource: ValueRef<unknown>
    /** 绑定字段名。 */
fieldName: ValueRef<string>
    /** 按列的空值约束同步布尔值或 null。 */
syncValue: (value: boolean | null) => void}

export function useSwitchNullValue(options: UseSwitchNullValueOptions) {
  const normalizedEmptyValue = computed<boolean | null>(() => {
    const column = options.boundColumn.value
    if (!column) return false
    const colType = column.type.toLowerCase()
    if (colType !== 'boolean' && colType !== 'bool') return false
    return column.allowDBNull === true ? null : false
  })

  watchEffect(() => {
    const contextData = options.contextData.value
    const fieldName = options.fieldName.value
    if (fieldName.length === 0 || contextData === null) return
    const column = options.boundColumn.value
    if (!column) return
    const colType = column.type.toLowerCase()
    if (colType !== 'boolean' && colType !== 'bool') return
    const raw = contextData[fieldName]
    if (raw === '' || raw === undefined) {
      if (isDataViewEditingSource(options.dataSource.value) && options.dataSource.value.getPkKey(contextData) === undefined) return
      options.syncValue(normalizedEmptyValue.value)
    }
  })

  return {
    normalizedEmptyValue,
  }
}