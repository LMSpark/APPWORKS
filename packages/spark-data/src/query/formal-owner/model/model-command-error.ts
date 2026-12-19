/**
 * @module @spark-appworks/spark-data:query/formal-owner/model/model-command-error
 * 职责：标识正式模型命令实际传输前的明确拒绝。
 * 边界：不用于传输、回执或派发后的身份失效，缺少传输观测不能推断未发送。
 * AI用途：区分命令传输前的拒绝和派发后结果未知，决定是否需要原次核验。
 */
/** 仅表示正式模型命令在传输前已明确被拒绝，派发后结果未知时不能使用此错误。 */
export class DataSpaceModelCommandNotDispatchedError extends Error {
 /** 保留传输前被拒绝的原始原因。 */
 constructor(cause:unknown){
  super(cause instanceof Error?cause.message:String(cause),{cause})
  this.name='DataSpaceModelCommandNotDispatchedError'
 }
}
