/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayMessage/show-display-message
 * 职责：由标准消息组件持有 Element Plus 轻提示实现，供页面服务默认路径调用。
 * 边界：只显示提示，不处理宿主 messageService，也不把失败改写成另一种提示。
 * AI用途：排查默认消息是否仍绕过标准组件直调 ElMessage 时，用本模块确认唯一封装点。
 */
import { ElMessage } from 'element-plus'

/** 标准消息组件可展示的提示类型。 */
export type DisplayMessageType = 'success' | 'warning' | 'info' | 'error'

/** 通过标准消息组件显示一条轻提示。Element Plus 调用失败时原样抛出。 */
export function showDisplayMessage(message: string, type: DisplayMessageType = 'info'): void {
  ElMessage({ message, type })
}
