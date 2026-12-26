/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayClipboard/DisplayClipboard.props
 * 职责：定义 DisplayClipboard（r-clipboard）的配置属性契约，把页面 JSON 中的待复制文本约束成可生成的类型。
 * 边界：只描述 display/static-display 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 display clipboard 允许哪些 props，避免把运行时 API 写进配置。
 */
import type { SparkNodeProps } from '../../../../shared-types'

/** 把配置文本写入剪贴板。 */
export type RClipboardProps = SparkNodeProps & {
  /** 待复制文本 */
  text?: string
}
