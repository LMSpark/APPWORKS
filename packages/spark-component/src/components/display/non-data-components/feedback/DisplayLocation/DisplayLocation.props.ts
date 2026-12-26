/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayLocation/DisplayLocation.props
 * 职责：定义 DisplayLocation（r-location）的配置属性契约，把页面 JSON 中的同窗口跳转地址约束成可生成的类型。
 * 边界：只描述 display/static-display 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 display location 允许哪些 props，避免把运行时 API 写进配置。
 */
import type { SparkNodeProps } from '../../../../shared-types'

/** 在当前窗口打开已核对地址。 */
export type RLocationProps = SparkNodeProps & {
  /** 待跳转地址 */
  url?: string
  /** 是否替换当前历史记录 */
  replace?: boolean
}
