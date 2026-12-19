/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/flow-run-page-client
 * 职责：流程办理 HTTP 命令（选项、提交、退回发起人）。
 * 边界：只承接正式传输，派发资格与未知结果由原审批命令维护。
 * AI用途：区分正式提交、历史退回、强制退回和退回发起人的原始参数。
 */
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {isRecord} from '@spark-appworks/spark-utils'
import {isJsonObject, type JsonObject} from '@spark-appworks/spark-json-document'
import {requestFlowResult, requestFlowOperationResult, type FlowRequestScope} from './flow-http'

/** 办理客户端使用的传输服务、场景身份及执行范围读取和检查函数。 */
export type FlowRunPageClientOptions = Readonly<{
  /** 供资源适配器使用的请求客户端，执行域由宿主提供。 */
  http: HttpClientBase
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 使用前读取当前会话的请求范围，避免切域后沿用旧值。 */
  readScope: () => FlowRequestScope
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent?: () => void
}>

/** 办理选项所针对的流程模型、当前步骤、业务行和表单标识。 */
export type FlowRunHandleOptionParams = Readonly<{
  /** 定位正式模型，独立于显示名和场景内表键。 */
  modelId?: string
  /** 关联本次办理或回读的原步骤标识。 */
  stepId?: string
  /** 关联业务单据的原始行键。 */
  busRowId?: string
  /** 标识当前办理所对应的表单。 */
  formid?: string
}>

/** 提交时指定的下一节点及对应接收人清单。 */
export type FlowRunSubmitNode = Readonly<{
  /** 指定接收任务的目标节点。 */
  NodeId: string
  /** 本次明确选定的执行人集合。 */
  ExecUserList?: readonly string[]
}>

/** 原实例和步骤的办理输入，包含业务表单、后继节点、意见与通知设置。 */
export type FlowRunSubmitParams = Readonly<{
  /** 区分本次流程提交方式。 */
  type?: string
  /** 本次办理选定的后续节点。 */
  nextNode?: readonly FlowRunSubmitNode[]
  /** 本次提交关联的流程标识。 */
  flowId: string
  /** 在办理实例内定位对应表单的键。 */
  formKey?: string
  /** 正式命令的 JSON 对象。与实例表单寻址用的 FormParams 查询串独立。 */
  formParams?: JsonObject
  /** 本次提交关联的业务单据行键。 */
  busRowid?: string
  /** 提交时要求仍有效的当前步骤标识。 */
  curStepId?: string
  /** 本次处理涉及的流程对象标识。 */
  flowObjId?: string
  /** 标记本次操作是否涉及退回。 */
  isReturn?: boolean
  /** 本次流程办理填写的意见。 */
  idea?: string
  /** 本次办理要求的通知方式。 */
  notifyType?: string
}>

/** 退回命令使用的流程实例、原步骤、适用目标节点和办理意见。 */
export type FlowRunBackParams = Readonly<{
  /** 本次处理涉及的流程对象标识。 */
  flowObjId: string
  /** 提交时要求仍有效的当前步骤标识。 */
  curStepId: string
  /** 标识当前编码或流程图中的目标节点。 */
  nodeId?: string
  /** 本次流程办理填写的意见。 */
  idea?: string
}>

function normalizeText(value: unknown): string {
  return String(value ?? '').trim()
}

function isWireValue(value: unknown, parents: Set<object>): boolean {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return true
  if (typeof value !== 'object') return Number.isFinite(value)
  if (parents.has(value)) return false
  const array = Array.isArray(value)
  const prototype: unknown = Object.getPrototypeOf(value)
  if (!array && prototype !== null && (!isRecord(prototype) || Object.getPrototypeOf(prototype) !== null)) return false
  const keys = Object.keys(value)
  if (array && keys.length !== value.length) return false
  if (Reflect.ownKeys(value).length !== keys.length + (array ? 1 : 0)) return false
  parents.add(value)
  const valid = keys.every((key, index) => {
    const field = Object.getOwnPropertyDescriptor(value, key)
    return (!array || key === String(index)) && !!field && 'value' in field && isWireValue(field.value, parents)
  })
  parents.delete(value)
  return valid
}

/** 拒绝会在 JSON 传输时被静默丢弃、改写或无法序列化的参数。 */
export function readFlowFormParams(value: unknown): JsonObject {
  if (!isJsonObject(value) || !isWireValue(value, new Set())) throw Error('审批表单参数须为有效 JSON 对象')
  return value
}

/** 在本次办理范围内读取选项和步骤历史，承接提交、退回与撤回请求。 */
export class FlowRunPageClient {
  readonly #options: FlowRunPageClientOptions
  readonly #scopeToken: string

  /** 绑定宿主提供的请求客户端、正式场景与范围校验函数。 */
  public constructor(options: FlowRunPageClientOptions) {
    this.#options = options
    this.#scopeToken = options.readScope().token
    if (!this.#scopeToken.trim()) throw new Error('流程办理缺少登录身份')
  }

  #guard(): FlowRequestScope {
    this.#options.assertCurrent?.()
    const scope = this.#options.readScope()
    if (scope.token !== this.#scopeToken) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 流程办理执行域已改变')
    return scope
  }

  #headers(scope: FlowRequestScope): Readonly<Record<string, string>> {
    return {...scope.headers, 'X-FormKey': this.#options.scenarioId.trim()}
  }

  /** 读取当前可选节点与办理人。 */
  async getHandleOptionData(params: FlowRunHandleOptionParams = {}): Promise<Record<string, unknown>> {
    const scope = this.#guard()
    const value = await requestFlowResult(this.#options.http, {
      method: 'GET',
      path: '/api/Flow/GetOptionButtonHandleUserOptionData',
      params: {
        modelId: normalizeText(params.modelId),
        stepId: normalizeText(params.stepId),
        busRowId: normalizeText(params.busRowId),
        formid: normalizeText(params.formid),
      },
      headers: this.#headers(scope),
    })
    this.#options.assertCurrent?.()
    return isRecord(value) ? value : {}
  }

  /** 按当前实例状态提交或发起流程。 */
  async submitOrStart(params: FlowRunSubmitParams, onTransportAttempt?: (started: boolean) => void): Promise<void> {
    const scope = this.#guard()
    await requestFlowOperationResult(this.#options.http, {
      method: 'POST',
      path: '/api/Flow/FlowSubmitOrStart',
      data: {
        type: normalizeText(params.type),
        nextNode: params.nextNode ?? [],
        flowId: normalizeText(params.flowId),
        formKey: normalizeText(params.formKey),
        ...(params.formParams === undefined ? {} : {formParams: readFlowFormParams(params.formParams)}),
        busRowid: normalizeText(params.busRowid),
        curStepId: normalizeText(params.curStepId),
        flowObjId: normalizeText(params.flowObjId),
        isReturn: params.isReturn === true,
        Idea: params.idea ?? '',
        notifyType: normalizeText(params.notifyType),
      },
      headers: this.#headers(scope),
    }, onTransportAttempt)
    this.#options.assertCurrent?.()
  }

  /** 按原办理历史选择退回目标。 */
  async backByHistory(params: FlowRunBackParams, onTransportAttempt?: (started: boolean) => void): Promise<void> {
    const scope = this.#guard()
    await requestFlowOperationResult(this.#options.http, {
      method: 'POST',
      path: '/api/Flow/FlowBack',
      data: {
        flowObjId: normalizeText(params.flowObjId),
        curStepId: normalizeText(params.curStepId),
        Idea: params.idea ?? '',
      },
      headers: this.#headers(scope),
    }, onTransportAttempt)
    this.#options.assertCurrent?.()
  }

  /** 按已确认的退回目标执行强制退回。 */
  async forceBack(params: FlowRunBackParams, onTransportAttempt?: (started: boolean) => void): Promise<void> {
    const scope = this.#guard()
    const nodeId = normalizeText(params.nodeId)
    if (!nodeId) throw new Error('强制退回缺少目标节点')
    await requestFlowOperationResult(this.#options.http, {
      method: 'POST',
      path: '/api/Flow/FlowForceBack',
      data: {
        flowObjId: normalizeText(params.flowObjId),
        curStepId: normalizeText(params.curStepId),
        nodeId,
        Idea: params.idea ?? '',
      },
      headers: this.#headers(scope),
    }, onTransportAttempt)
    this.#options.assertCurrent?.()
  }

  /** 将当前流程退回发起人。 */
  async rejectToCreator(params: FlowRunBackParams, onTransportAttempt?: (started: boolean) => void): Promise<void> {
    const scope = this.#guard()
    await requestFlowOperationResult(this.#options.http, {
      method: 'POST',
      path: '/api/Flow/FlowToCreator',
      data: {
        flowObjId: normalizeText(params.flowObjId),
        curStepId: normalizeText(params.curStepId),
        Idea: params.idea ?? '',
      },
      headers: this.#headers(scope),
    }, onTransportAttempt)
    this.#options.assertCurrent?.()
  }

  /** 判断后续步骤是否具备自动提交条件。 */
  async canAutoSubmitAfter(curStepId: string): Promise<unknown> {
    const stepId = normalizeText(curStepId)
    if (!stepId) throw new Error('自动提交判断缺少步骤 ID')
    const scope = this.#guard()
    const value = await requestFlowResult(this.#options.http, {
      method: 'POST',
      path: '/api/Flow/CanAutoSubmitAfter',
      data: {curStepId: stepId},
      headers: this.#headers(scope),
    })
    this.#options.assertCurrent?.()
    return value
  }

  /** 撤销当前办理步骤。 */
  async revokeCurrentStep(flowObjectId: string, curStepId: string, onTransportAttempt?: (started: boolean) => void): Promise<void> {
    const wfid = normalizeText(flowObjectId)
    const stepId = normalizeText(curStepId)
    if (!wfid || !stepId) throw new Error('撤回缺少流程实例或步骤 ID')
    const scope = this.#guard()
    await requestFlowOperationResult(this.#options.http, {
      method: 'POST',
      path: '/api/Flow/FlowRevoke',
      params: {wfid, curStepID: stepId},
      headers: this.#headers(scope),
    }, onTransportAttempt)
    this.#options.assertCurrent?.()
  }

  /** GET /api/Flow/GetStepHistory；query 合同以实服为准，当前登记 wfId。 */
  async fetchStepHistory(flowObjectId: string): Promise<unknown> {
    const wfId = normalizeText(flowObjectId)
    if (!wfId) throw new Error('步骤历史缺少流程实例 ID')
    const scope = this.#guard()
    const value = await requestFlowResult(this.#options.http, {
      method: 'GET',
      path: '/api/Flow/GetStepHistory',
      params: {wfId},
      headers: this.#headers(scope),
    })
    this.#options.assertCurrent?.()
    return value
  }
}

export function createFlowRunPageClient(options: FlowRunPageClientOptions): FlowRunPageClient {
  return new FlowRunPageClient(options)
}
