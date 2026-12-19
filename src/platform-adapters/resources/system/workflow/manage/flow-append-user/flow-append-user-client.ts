/**
 * @module app:lowcode/resources/system/workflow/manage/flow-append-user/flow-append-user-client
 * 职责：追加办理人候选及添加适配（GetExeUsers / FlowAddReceiveUser）；撤回复用原审批命令适配。
 * 边界：经 lowcode HTTP 与正式执行域请求；列表查询优先消费 DataView 行筛选。
 * AI用途：在原执行域读取加签候选，提交时沿原步骤和本次人员选择办理。
 */
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {requestFlowResult, requestFlowOperationResult} from '../flow-run-page/flow-http'
import {
  normalizeFlowAppendUserContext,
  type FlowAppendUserContext,
} from './flow-append-user-records'

/** 本次加签请求的登录凭据和执行域请求头，只供正式传输使用。 */
export type FlowAppendUserRequestScope = Readonly<{
  /** 当前请求使用的认证信息，仅供本次执行域传输。 */
  token: string
  /** 随本次执行域传递的请求头。 */
  headers: Readonly<Record<string, string>>
}>

/** 宿主为加签注入的客户端、场景身份、范围读取及当前性检查。 */
export type FlowAppendUserClientOptions = Readonly<{
  /** 供资源适配器使用的请求客户端，执行域由宿主提供。 */
  http: HttpClientBase
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 使用前读取当前会话的请求范围，避免切域后沿用旧值。 */
  readScope: () => FlowAppendUserRequestScope
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent?: () => void
}>

/** 在当前流程步骤范围内读取可追加人员并提交已确认的加签选择。 */
export class FlowAppendUserClient {
  readonly #options: FlowAppendUserClientOptions
  readonly #scopeToken: string

  /** 接收原场景的传输与范围检查能力，供候选读取和追加命令共用。 */
  public constructor(options: FlowAppendUserClientOptions) {
    this.#options = options
    this.#scopeToken = options.readScope().token
    if (!this.#scopeToken.trim()) throw new Error('追加办理缺少登录身份')
  }

  #guard(): FlowAppendUserRequestScope {
    this.#options.assertCurrent?.()
    const scope = this.#options.readScope()
    if (scope.token !== this.#scopeToken) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 追加办理执行域已改变')
    const scenarioId = this.#options.scenarioId.trim()
    if (!scenarioId || !scope.headers['X-AppId']?.trim()) throw new Error('追加办理缺少场景或应用身份')
    return scope
  }

  /** 读取指定流程步骤可供选择的执行人。 */
  async getExecutionUsers(
    context: Partial<FlowAppendUserContext> | null | undefined,
  ): Promise<readonly unknown[]> {
    const normalized = normalizeFlowAppendUserContext(context)
    if (!normalized.WFOBJID || !normalized.SendNodeModelId || !normalized.ReceiveNodeModelId) throw Error('追加候选缺少原流程关系')
    const scope = this.#guard()
    const headers = {...scope.headers, 'X-FormKey': this.#options.scenarioId.trim()}
    const value = await requestFlowResult(this.#options.http, {
      method: 'GET',
      path: '/api/Flow/GetExeUsers',
      params: {
        wfId: normalized.WFOBJID,
        upNodeId: normalized.SendNodeModelId,
        nodeId: normalized.ReceiveNodeModelId,
        isAdd: 'true',
      },
      headers,
    })
    this.#options.assertCurrent?.()
    if (!Array.isArray(value)) throw new Error('GetExeUsers 结果必须是数组')
    const rows: readonly unknown[] = value
    return rows
  }

  /** 向当前步骤追加已选接收人。 */
  async addReceiveUsers(
    context: Partial<FlowAppendUserContext> | null | undefined,
    receiveUserList: readonly string[],
    onTransportAttempt?: (started: boolean) => void,
  ): Promise<void> {
    const normalized = normalizeFlowAppendUserContext(context)
    if (!normalized.rowid || !normalized.WFOBJID) throw new Error('追加办理缺少步骤或流程实例身份')
    const scope = this.#guard()
    const headers = {...scope.headers, 'X-FormKey': this.#options.scenarioId.trim()}
    await requestFlowOperationResult(this.#options.http, {
      method: 'POST',
      path: '/api/Flow/FlowAddReceiveUser',
      params: {stepId: normalized.rowid, wfId: normalized.WFOBJID},
      data: [...receiveUserList],
      headers,
    }, onTransportAttempt)
    this.#options.assertCurrent?.()
  }

}

export function createFlowAppendUserClient(options: FlowAppendUserClientOptions): FlowAppendUserClient {
  return new FlowAppendUserClient(options)
}
