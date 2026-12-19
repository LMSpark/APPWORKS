/**
 * @module @spark-appworks/spark-component:ai/components/session/SessionChatBubble/SessionChatBubble.props
 * 职责：声明单条会话消息的角色、正文和可选时间及输入提示。
 * 边界：调用方提供已经整理好的消息内容。
 * AI用途：为用户、助手、系统和错误消息选择对应角色。
 */
/** 按消息角色展示内容，可标注发送时间和正在输入状态。 */
export type SessionChatBubbleProps = Readonly<{
  /** 消息角色：user=用户输入，assistant=AI 回复，system=系统通知，error=错误展示。 */
  role: 'user' | 'assistant' | 'system' | 'error'
  /** 消息正文内容。 */
  content: string
  /** 消息发送时间的 Unix 毫秒时间戳。 */
  timestamp?: number
  /** 是否正在流式输出中（显示打字动画）。 */
  isTyping?: boolean
}>
