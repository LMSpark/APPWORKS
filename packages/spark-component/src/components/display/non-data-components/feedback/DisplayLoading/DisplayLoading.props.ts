/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayLoading/DisplayLoading.props
 * 职责：定义 DisplayLoading（r-loading）的配置属性契约，把页面 JSON 中的加载开关和文案约束成可生成的类型。
 * 边界：只描述 display/static-display 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 display loading 允许哪些 props，避免把运行时 API 写进配置。
 */
import type { SparkNodeProps } from '../../../../shared-types'

/** 在当前区域显示加载遮罩。 */
export type RLoadingProps = SparkNodeProps & {
  /** 是否显示加载遮罩 */
  loading?: boolean
  /** 加载说明文案 */
  text?: string
}
