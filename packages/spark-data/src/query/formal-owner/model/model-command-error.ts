/**
 * @module @spark-appworks/spark-data:query/formal-owner/model/model-command-error
 * 职责：标识正式模型命令进入一次执行能力之前的明确拒绝。
 * 边界：不用于传输、回执或派发后的身份失效，不能证明已进入执行能力的请求未生效。
 * AI用途：区分命令进入执行能力前的拒绝和派发后结果未知，决定是否需要原次核验。
 */
export class DataSpaceModelCommandNotDispatchedError extends Error {
 /** 保留进入执行能力前被拒绝的原始原因。 */
 constructor(cause:unknown){
  super(cause instanceof Error?cause.message:String(cause),{cause})
  this.name='DataSpaceModelCommandNotDispatchedError'
 }
}
