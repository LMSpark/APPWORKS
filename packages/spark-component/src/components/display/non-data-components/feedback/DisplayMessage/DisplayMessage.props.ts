/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayMessage/DisplayMessage.props
 * 职责：定义 DisplayMessage（r-message）的配置属性契约，把页面 JSON 中的提示文案和类型约束成可生成的类型。
 * 边界：只描述 display/static-display 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 display message 允许哪些 props，避免把运行时 API 写进配置。
 */
import type { SparkNodeProps } from '../../../../shared-types'

/** 按消息级别展示一条轻提示。 */
export type RMessageProps = SparkNodeProps & {
  /** 提示文案 */
  message?: string
  /** 提示类型 */
  messageType?: 'success' | 'warning' | 'info' | 'error'
}
