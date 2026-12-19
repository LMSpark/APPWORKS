/**
 * @module @spark-appworks/spark-component:ai/components/session/SessionReasoningBlock/SessionReasoningBlock.props
 * 职责：约定推理文本以及折叠提示和活动状态。
 * 边界：输入状态由消息流维护。
 * AI用途：配置推理段的标题提示和展开状态。
 */
/** 展示一段推理文本，并控制折叠和生成中状态。 */
export type SessionReasoningBlockProps = Readonly<{
  /** AI 推理过程的原始文本内容，在折叠区域中展示。 */
  text: string
  /** 推理是否已完成并折叠；true 时显示"推理过程（已完成）"，默认 false。 */
  collapsed?: boolean
  /** 推理是否正在进行中；true 时强制展开折叠面板并显示"正在推理..."，默认 false。 */
  isActive?: boolean
}>
