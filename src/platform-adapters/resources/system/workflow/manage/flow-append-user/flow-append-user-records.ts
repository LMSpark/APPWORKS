/**
 * @module app:lowcode/resources/system/workflow/manage/flow-append-user/flow-append-user-records
 * 职责：规范化追加办理人使用的步骤上下文，按记录状态和步骤状态限制撤回。
 * 边界：业务状态仅收窄可用性，正式资格仍由原查询和撤回命令核定。
 * AI用途：准备加签时核对原步骤和实例，撤回时另验原记录的业务状态。
 */
/** 用原步骤行键、流程对象和收发节点标识定位追加办理人的目标，保留上一步记录与标题。 */
export type FlowAppendUserContext = Readonly<{
  /** 服务返回的正式行键，供后续精确定位。 */
  rowid: string
  /** 此次加签所关联的流程对象标识。 */
  WFOBJID: string
  /** 发出任务的流程节点模型标识。 */
  SendNodeModelId: string
  /** 本次接收任务的节点模型标识。 */
  ReceiveNodeModelId: string
  /** 关联上一步处理记录的正式标识。 */
  LastStepID: string
  /** 本次流程任务的显示标题。 */
  TITLE: string
}>

/** 仅收窄业务可用性；查询身份、数据权限及命令提交仍由原DataView执行。 */
export function canRevokeFlowAppendRecord(record: Readonly<{STATUS: unknown; StepState: unknown}>): boolean {
  const stepState = normalizeText(record.StepState)
  return normalizeText(record.STATUS) === '0' && (stepState === '0' || stepState === '1')
}

function normalizeText(value: unknown): string {
  return String(value ?? '').trim()
}

export function normalizeFlowAppendUserContext(
  context: Partial<FlowAppendUserContext> | null | undefined,
): FlowAppendUserContext {
  return {
    rowid: normalizeText(context?.rowid),
    WFOBJID: normalizeText(context?.WFOBJID),
    SendNodeModelId: normalizeText(context?.SendNodeModelId),
    ReceiveNodeModelId: normalizeText(context?.ReceiveNodeModelId),
    LastStepID: normalizeText(context?.LastStepID),
    TITLE: normalizeText(context?.TITLE),
  }
}
