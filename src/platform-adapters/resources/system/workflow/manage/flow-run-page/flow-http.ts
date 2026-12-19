/**
 * @module app:lowcode/resources/system/workflow/manage/flow-http
 * 职责：Flow 控制器 AjaxResult 请求，供运行/加签客户端复用；解包由 LowcodeClient 唯一实现。
 * 边界：写请求关闭自动重试，只接受明确肯定的操作结果。
 * AI用途：处理写入响应时保留传输失败与未确认回执的区别。
 */
import { LowcodeClient } from '@/platform-adapters/api/core/lowcode-client'
import type {HttpClientBase, Method} from '@spark-appworks/spark-utils'

/** 宿主本次流程请求的登录凭据和执行域请求头。 */
export type FlowRequestScope = Readonly<{
  /** 当前请求使用的认证信息，仅供本次执行域传输。 */
  token: string
  /** 随本次执行域传递的请求头。 */
  headers: Readonly<Record<string, string>>
}>

/** 流程服务请求的路径、方法及可选数据、参数与请求头。 */
type FlowRequestCommand = Readonly<{
  /** 执行当前流程操作的服务路径。 */
  path: string
  /** 传输本次请求所用的方法。 */
  method: Method
  /** 随流程请求提交的正文。 */
  data?: unknown
  /** 流程调用使用的查询参数。 */
  params?: Readonly<Record<string, unknown>>
  /** 随本次执行域传递的请求头。 */
  headers?: Readonly<Record<string, string>>
}>

export async function requestFlowResult(http: HttpClientBase, command: FlowRequestCommand): Promise<unknown> {
  return await new LowcodeClient(http).requestResult(command)
}

/** 仅接纳已有的布尔肯定结果。其他载荷保留原次待核，后继业务结果另行回读。 */
export async function requestFlowOperationResult(http: HttpClientBase, command: FlowRequestCommand, onTransportAttempt?: (started: boolean) => void): Promise<void> {
  // 写请求不自动重发，也不把 HTTP 错误体内的成功标记当作原命令回执。
  const result = await new LowcodeClient(http).requestResult({...command, onTransportAttempt, retry: 0, preserveHttpError: true})
  if (result !== true) throw new Error('审批服务未确认操作成功')
}
