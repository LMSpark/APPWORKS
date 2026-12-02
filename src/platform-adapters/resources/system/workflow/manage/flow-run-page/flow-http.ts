/**
 * @module app:lowcode/resources/system/workflow/manage/flow-http
 * 职责：Flow 控制器 AjaxResult 请求，供运行/加签客户端复用；解包由 LowcodeClient 唯一实现。
 */
import { LowcodeClient } from '@/platform-adapters/api/core/lowcode-client'
import type {HttpClientBase, Method} from '@spark-appworks/spark-utils'

export type FlowRequestScope = Readonly<{
  token: string
  headers: Readonly<Record<string, string>>
}>

type FlowRequestCommand = Readonly<{
  path: string
  method: Method
  data?: unknown
  params?: Readonly<Record<string, unknown>>
  headers?: Readonly<Record<string, string>>
}>

export async function requestFlowResult(http: HttpClientBase, command: FlowRequestCommand): Promise<unknown> {
  return await new LowcodeClient(http).requestResult(command)
}

/** 写操作的显式否定结果不能被当成已确认成功；该响应不证明服务端未产生副作用。 */
export async function requestFlowOperationResult(http: HttpClientBase, command: FlowRequestCommand): Promise<void> {
  const result = await requestFlowResult(http, command)
  if (result === false) throw new Error('审批服务未确认操作成功')
}
