/**
 * @module @spark-appworks/spark-data:data-view/data-view-runtime-messages
 * 职责：定义查询请求被后续调用替代时使用的消息。
 * 边界：只描述原请求失效，不能据此判定远端写入结果。
 * AI用途：识别过期请求的返回，避免将其当成有效空数据。
 */
/** 原请求已失去当前执行权，调用方不再接纳其返回结果。 */
export const REQUEST_SUPERSEDED_MESSAGE = 'Request superseded'