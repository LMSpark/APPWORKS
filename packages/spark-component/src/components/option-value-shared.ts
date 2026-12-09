/**
 * @module @spark-appworks/spark-component:components/option-value-shared
 * 职责：提供选项值（string / number / boolean）的共享判定，供字段选项归一化、字段值转换与筛选表达式列表值编辑共用。
 * 边界：只做纯类型判定，不归一化选项、不转换字段值，也不读取 DataView 或组件状态。
 * AI用途：排查哪些值可作为选项值或列表筛选值时，用本模块确认唯一判定规则。
 */

/** 判定值为原始选项值（string / number / boolean）；null、对象与数组不属于选项值。 */
export function isPrimitiveOptionValue(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
}
