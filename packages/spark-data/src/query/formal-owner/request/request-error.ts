/**
 * @module @spark-appworks/spark-data:query/formal-owner/request/request-error
 * 职责：保留正式服务明确返回的失败码和消息。
 * 边界：仅表达已明确拒绝的请求，不能将网络中断解释为未生效。
 * AI用途：区分服务拒绝与需要按原批次核验的传输异常。
 */
/**
 * 已由正式 SPARK 响应明确拒绝的请求；调用方不得将其转成 unknown save。
 * @property code 服务返回或协议校验产生的业务错误码。
 */
export class DataSpaceApiError extends Error {
  /** 保留服务明确拒绝请求时给出的错误码与说明。 */
  public constructor(public readonly code: number, message: string) {
    super(message)
    this.name = 'DataSpaceApiError'
  }
}
