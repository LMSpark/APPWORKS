/**
 * @module @spark-appworks/spark-component:components/fields/context/field-composable-props
 * 职责：统一字段组合函数接收的可选属性类型。
 * 边界：只描述属性输入，不设置运行时默认值。
 * AI用途：核对缺失属性与显式 undefined 的类型兼容。
 */
/**
 * 字段 composable 接收的 Vue props 投影。
 * 属性既可缺失，也可由 Vue 运行时显式提供 undefined。
 */
export type FieldComposableProps<T> = {
  [K in keyof T]?: T[K] | undefined
}
