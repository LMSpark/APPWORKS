/**
 * @module @spark-appworks/spark-component:components/fields/options/index
 * 职责：导出候选列表、选项字段组合函数及配套的候选项类型。
 * 边界：只汇总选项相关接口，不另建候选数据源。
 * AI用途：区分只读取候选列表和同时绑定字段值的用法。
 */
export {
  useFieldOptions,
  useOptionField,
} from './useFieldOptions.js'
export type {
  FieldOption,
} from './useFieldOptions.js'
export type {
  FieldTransferOption,
} from './useFieldOptions.js'