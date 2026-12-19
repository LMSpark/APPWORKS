/**
 * @module app:platform-adapters/api/core/lowcode-api-error
 * 职责：表达低代码响应中的业务拒绝码和合同解析错误。
 * 边界：错误码为零表示本地或协议问题，不能据此判断远端写入已生效。
 * AI用途：区分明确业务拒绝与需要继续核验的结果。
 */
/**
 * lowcode 客户端统一业务/协议错误。
 * `code` 取自 AjaxResult.Code；`0` 表示响应体不符合合同或本地校验失败，与 HTTP 状态码无关。
 * @property code 区分正式对象的业务编码。
 */
export class LowcodeApiError extends Error {
  /** 保留协议解析或业务拒绝对应的错误码与原因。 */
  public constructor(
    public readonly code: number,
    message: string,
  ) {
    super(message)
    this.name = 'LowcodeApiError'
  }
}
