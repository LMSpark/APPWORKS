/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayMessageBox/DisplayMessageBox.props
 * 职责：定义 DisplayMessageBox（r-message-box）的配置属性契约，把页面 JSON 中的确认、提示和输入框约束成可生成的类型。
 * 边界：只描述 display/static-display 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 display message box 允许哪些 props，避免把运行时 API 写进配置。
 */
import type { SparkNodeProps } from '../../../../shared-types'

/** 打开确认、提示或输入模态框。 */
export type RMessageBoxProps = SparkNodeProps & {
  /** 对话框正文 */
  message?: string
  /** 对话框标题 */
  title?: string
  /** 对话框种类 */
  boxType?: 'confirm' | 'alert' | 'prompt'
  /** 消息类型 */
  messageType?: 'success' | 'warning' | 'info' | 'error'
  /** 确认按钮文案 */
  confirmText?: string
  /** 取消按钮文案 */
  cancelText?: string
  /** 输入框占位 */
  placeholder?: string
  /** 输入框默认值 */
  defaultValue?: string
}
