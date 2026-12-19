/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource
 * 职责：审批命令通过原DataView提交；缺少权威核验合同时保留未知意图。
 * 边界：区分未发出、已发未知和明确回执，不能凭待办消失自行重发。
 * AI用途：区分传输前失败和已派发未知，保留可核验的原命令。
 */
import type {BindCommandSubmitOptions, DataRow, DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {flowAppendReceiverIds, readFlowAppendReceivers} from '../../flow-append-user/command-input'
import {readFlowFormParams} from '../flow-run-page-client'

/** 原命令视图、宿主检查、目标及输入捕获能力和实际派发函数。 */
type Options = Readonly<{
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView
  /** 在访问或提交前检查当前调用是否仍有效。 */
  guard: () => void
  /** 派发已核对目标的流程请求。 */
  dispatch: (row: Readonly<DataRow>, onTransportAttempt: (started: boolean) => void) => Promise<void>
  /** 派发前捕获本次流程及步骤身份。 */
  captureTarget: (row: Readonly<DataRow>) => () => void
  /** 多来源目标单独跟踪步骤查询。只重查实例或候选不能释放已确认动作。 */
  captureStepQuery?: () => () => void
  /** 临时候选/输入证明不决定已确认目标是否成为新查询，避免关闭编辑器解除防重。 */
  captureInput?: (row: Readonly<DataRow>) => (() => void) | undefined
}>
class FlowRunCommandUnknown extends Error {}
// Owner handles only: no second command rows, drafts, permissions or receipts.
const preflights = new WeakMap<DataView, Readonly<{
  assertAvailable: (row: Readonly<DataRow>) => void
  registerInputProof: (key: string, assertInput: () => void) => () => void
}>>()
const inputFields = ['action', 'flowObjectId', 'stepId', 'flowId', 'formKey', 'busRowid', 'nodeId', 'idea', 'notifyType', 'type', 'targetStepViewKey', 'candidateViewKey']
function formSignature(value: unknown): string | undefined {
  if (value === undefined || value === '') return value
  return JSON.stringify(readFlowFormParams(value))
}
function receiverSignature(value: unknown): string {
  return JSON.stringify(readFlowAppendReceivers(value))
}
function nodeSignature(value: unknown): string {
  if (value === undefined) return '[]'
  if (!Array.isArray(value)) throw Error('审批下一节点须为数组')
  const nodes = value.map((node: unknown) => {
    if (!isRecord(node) || typeof node['NodeId'] !== 'string' || !node['NodeId'].trim()) throw Error('审批下一节点身份无效')
    const users = node['ExecUserList'] ?? []
    if (!Array.isArray(users) || users.some((user: unknown) => typeof user !== 'string' || !user.trim())) throw Error('审批办理人列表无效')
    if (Object.keys(node).some(key => key !== 'NodeId' && key !== 'ExecUserList')) throw Error('审批节点含未声明输入')
    return [node['NodeId'], users]
  })
  // Only the declared command-input tuple is compared; this is not a second editable state.
  return JSON.stringify(nodes)
}

/** 跟踪原审批命令的目标、参数、传输尝试与回执，结果未知时保持待核。 */
export class FlowRunCommandResource {
  /** 审批命令 DataTable 的正式资源键，由场景声明与 owner 注册共同使用。 */
  static readonly resourceId = 'workflow:approval'
  /** 在原命令视图上接收目标核验、输入证明和业务派发能力。 */
  public constructor(private readonly input: Options) {}

  /** 在原绑定owner校验当次输入；不创建命令、改变查询或执行HTTP。宿主须先经原view.refresh激活owner。 */
  public static assertCanPrepare(view: DataView, input: Readonly<DataRow>): void {
    const owner = preflights.get(view)
    if (!owner) throw Error('审批命令缺少原绑定预检owner')
    owner.assertAvailable(input)
  }

  /** 将本次参数校验函数交给原命令owner，在准备和实际派发前复核；不存参数副本。返回清理函数仅释放未派发的本次命令，未知命令保留。 */
  public static registerInputProof(view: DataView, key: string, assertInput: () => void): () => void {
    const owner = preflights.get(view)
    if (!owner) throw Error('审批命令缺少原绑定预检owner')
    return owner.registerInputProof(key, assertInput)
  }

  /** 把目标记录与正式来源关联的绑定声明。 */
  public binding(): BindCommandSubmitOptions {
    const {view, guard, dispatch} = this.input
    const captures = new Map<unknown, Readonly<{row: Readonly<DataRow>; assertTarget: () => void; assertStepQuery: () => void; assertInput?: () => void}>>()
    const inputProofs = new Map<string, () => void>()
    const dispatched = new Set<unknown>()
    const confirmed = new Map<unknown, DataRow>()
    const assertCapture = (row: Readonly<DataRow>) => {
      const captured = captures.get(row[view.primaryKey])
      if (!captured || [...inputFields, 'isReturn'].some(field => captured.row[field] !== row[field]) || nodeSignature(captured.row['nextNode']) !== nodeSignature(row['nextNode'])
        || formSignature(captured.row['formParams']) !== formSignature(row['formParams'])
        || row['action'] === 'append' && receiverSignature(captured.row['receiveUsers']) !== receiverSignature(row['receiveUsers'])) {
        throw Error('审批命令与原捕获目标不符')
      }
      captured.assertTarget()
      captured.assertStepQuery()
      captured.assertInput?.()
    }
    const assertCurrent = () => {
      guard()
      if (view.destroyed || view.dataSet?.destroyed || view.dataTable?.resourceType !== 'command'
        || view.dataTable.resourceId !== FlowRunCommandResource.resourceId) throw Error('审批命令实例已失效')
      preflights.set(view, {assertAvailable, registerInputProof})
    }
    const assertDistinct = (row: Readonly<DataRow>) => {
      const receivers = row['action'] === 'append' ? new Set(flowAppendReceiverIds(row)) : undefined
      for (const [key, receipt] of confirmed) {
        if (receipt['flowObjectId'] !== row['flowObjectId'] || receipt['stepId'] !== row['stepId']) continue
        const original = captures.get(key)
        if (!original) throw Error('已确认审批命令缺少原目标证明')
        // 刷新候选或名单不能证明旧加签已解除，也不能证明同一步骤可再次撤回。
        if (receivers && receipt['action'] === 'append') {
          if (flowAppendReceiverIds(original.row).some(id => receivers.has(id))) throw Error('部分或全部人员的加签已确认，请核对原步骤并重新选择')
          continue
        }
        if (receipt['action'] === 'revoke' && row['action'] === 'revoke' && (Boolean(original.row['targetStepViewKey']) || Boolean(row['targetStepViewKey']))) {
          throw Error('原参与人步骤撤回已确认，请核对结果，勿重复撤回')
        }
        try {original.assertStepQuery()} catch {continue}
        throw Error('本次正式查询的审批动作已确认，请重新查询目标状态后办理')
      }
    }
    const assertAvailable = (row: Readonly<DataRow>, prepared = false) => {
      assertCurrent()
      if (view.hasUnconfirmedSave || [...dispatched].some(key => !confirmed.has(key))) throw Error('请先核验原审批命令')
      if (!['submit', 'back', 'forceBack', 'toCreator', 'revoke', 'append'].includes(String(row['action']))
        || !String(row['flowObjectId'] ?? '').trim() || !String(row['stepId'] ?? '').trim()) throw Error('审批命令缺少正式动作或目标')
      if (inputFields.some(field => row[field] !== undefined && typeof row[field] !== 'string')) throw Error('审批命令文本输入类型不符')
      if (row['formUrl'] !== undefined) throw Error('审批命令不接收表单地址')
      // 通用命令视图给未赋值的输入列填空串。调用方显式传入的文本不属于该缺省值。
      if (row['formParams'] !== undefined && !(prepared && row['formParams'] === '')) {
        if (row['action'] !== 'submit' || !view.getColumn('formParams')) throw Error('当前审批命令不接收表单参数')
        readFlowFormParams(row['formParams'])
      }
      if (row['isReturn'] !== undefined && typeof row['isReturn'] !== 'boolean') throw Error('审批返回标志须为布尔值')
      nodeSignature(row['nextNode'])
      if (row['action'] === 'append') readFlowAppendReceivers(row['receiveUsers'])
      const assertTarget = this.input.captureTarget(row)
      assertTarget()
      assertDistinct(row)
      const assertInput = this.input.captureInput?.(row)
      assertInput?.()
      return {assertTarget, assertInput}
    }
    const registerInputProof = (key: string, assertInput: () => void) => {
      assertCurrent(); assertInput()
      if (!key.trim() || captures.has(key) || inputProofs.has(key)) throw Error('审批参数证明缺少唯一命令身份')
      inputProofs.set(key, assertInput)
      return () => {
        inputProofs.delete(key)
        if (!dispatched.has(key) && !view.destroyed && !view.hasUnconfirmedSave) {
          view.discardEditingRows([key]); view.discardPendingChanges([key]); captures.delete(key)
        }
      }
    }
    return {
      resource: {resourceType: 'command', resourceId: FlowRunCommandResource.resourceId},
      guard: assertCurrent,
      inputFields: [...inputFields, 'formParams', 'isReturn', 'nextNode', 'receiveUsers'],
      createKey: () => crypto.randomUUID(),
      allowAbandonUnconfirmed: false,
      onPrepareInput: row => {
        const available = assertAvailable(row, true)
        const key = row[view.primaryKey]
        if (typeof key !== 'string' || key.length === 0 || captures.has(key)) throw Error('审批命令身份重复')
        const callerInput = inputProofs.get(key)
        // 页面输入仅约束首次派发。已发结果仍沿原命令目标与资源证明核验，不依赖表单仍挂载。
        const assertInput = available.assertInput || callerInput ? () => {
          available.assertInput?.()
          if (!dispatched.has(key)) callerInput?.()
        } : undefined
        assertInput?.()
        const assertStepQuery = this.input.captureStepQuery?.() ?? available.assertTarget
        captures.set(key, {row: Object.freeze(structuredClone(row)), assertTarget: available.assertTarget, assertStepQuery, ...(assertInput ? {assertInput} : {})})
      },
      submit: async row => {
        assertCurrent()
        assertCapture(row)
        const key = row[view.primaryKey]
        const receipt = confirmed.get(key)
        if (receipt) return {...receipt}
        if ([...dispatched].some(other => other !== key && !confirmed.has(other))) {
          throw Error('原审批命令在途或结果未知；本命令未发送')
        }
        if (dispatched.has(key)) throw new FlowRunCommandUnknown('原审批命令已派发；禁止重复发送')
        assertDistinct(row)
        dispatched.add(key)
        // 先占用原命令。只有传输层明确报告尚未发送，才能在失败时释放。
        let started: boolean | undefined
        const onTransportAttempt = (sending: boolean) => {
          if (started) throw Error('原审批命令禁止再次发送')
          if (sending) {
            assertCurrent()
            assertCapture(row)
            if (typeof key === 'string') inputProofs.get(key)?.()
          }
          started = sending
        }
        try {
          await dispatch(Object.freeze({...row}), onTransportAttempt)
          assertCurrent()
          assertCapture(row)
          const accepted = {...row}
          confirmed.set(key, accepted)
          return {...accepted}
        } catch (cause) {
          if (started === false) {
            dispatched.delete(key)
            throw cause
          }
          throw new FlowRunCommandUnknown('审批结果未知；保留原命令，禁止重复发送', {cause})
        }
      },
      verify: row => Promise.resolve().then(() => {
        assertCurrent()
        assertCapture(row)
        throw new FlowRunCommandUnknown('服务尚无原审批命令权威核验合同；不重复发送')
      }),
      isUnconfirmed: error => error instanceof FlowRunCommandUnknown,
    }
  }
}

/** 在首次异步预检前固定命令输入。派发后只按资源内原命令核验，不要求页面仍在。 */
export function captureApprovalInput(input: Readonly<DataRow>): () => void {
  const values = inputFields.map(field => input[field])
  const nodes = nodeSignature(input['nextNode']), returning = input['isReturn']
  const form = formSignature(input['formParams'])
  const receivers = input['action'] === 'append' ? receiverSignature(input['receiveUsers']) : undefined
  return () => {
    if (inputFields.some((field, index) => input[field] !== values[index])
      || (receivers !== undefined && receiverSignature(input['receiveUsers']) !== receivers)) throw Error('原审批输入已变化，请重新确认')
    if (nodeSignature(input['nextNode']) !== nodes || input['isReturn'] !== returning) throw Error('审批分支已变化，请重新确认')
    if (formSignature(input['formParams']) !== form) throw Error('审批表单参数已变化，请重新确认')
  }
}
