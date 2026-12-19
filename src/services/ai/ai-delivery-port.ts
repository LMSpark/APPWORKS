/**
 * @module app:services/ai-delivery-port
 * 职责：定义 APP 层 AI 交付端口，把 Working Copy 的 save、trace 和 rollback 统一成可回执的结果。
 * 边界：只表达应用交付策略，不进入 spark-ai 内核，也不直接理解 pageDesign/projectPlanning 领域细节。
 * AI用途：排查 Agent Run 结束后如何落盘、如何回执或失败时如何记录交付状态时，用本模块定位统一协议。
 */

import type {DataSetSaveJournalView} from '@spark-appworks/spark-data'

/** 指定由人工确认交付或自动执行保存。实际保存结果以当次交付回执为准。 */
export type AiDeliveryMode = 'manual' | 'auto'

/** 单次交付涉及的页面文件或项目蓝图变更摘要。 */
export type AiDeliveryArtifact = Readonly<{
  /** 产物类型。 */
  kind: 'page-file' | 'scenario-view' | 'project-blueprint'
  /** 产物名称（文件名或项目蓝图标识）。 */
  name: string
  /** 产物当前交付状态。 */
  status: 'dirty' | 'saved' | 'skipped' | 'rolledBack'
}>

/** Agent Run 结束后的交付回执，包含模式、状态与产物列表。 */
export type AiDeliveryResult = Readonly<{
  /** 配对本次智能任务、候选成果与交付回执。 */
  requestId?: string
  /** 本地获得人工许可并进入写入阶段的候选，不能替代正式提交键。 */
  candidateId?: string
  /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */
  pageId?: string
  /** 页面 AI 交付对应的蓝图入口 */
  nodeId?: string
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId?: string
  /** 原场景 DataSet 实际准备的批次，供原次核对，不能据此判断已保存。 */
  scenarioBatchId?: string
  /** 原场景批次的视图快照。ids 仅表示原选择范围，部分确认时不能按顺序推断成功行。 */
  scenarioSettlement?: ReadonlyArray<Pick<DataSetSaveJournalView, 'tableName' | 'viewId' | 'ids' | 'state' | 'confirmedCount'>>
  /** 交付模式（手动或自动）。 */
  mode: AiDeliveryMode
  /** 交付最终状态。 */
  status: 'saved' | 'skipped' | 'rolledBack' | 'failed'
  /** 涉及的交付产物列表。 */
  artifacts: readonly AiDeliveryArtifact[]
  /** 原次文件按宿主保存回调和有效回执分组，独立于当前草稿。待核项不能直接重发。 */
  fileSettlement?: Readonly<{
    confirmed: readonly string[]
    unresolved: readonly string[]
    notDispatched: readonly string[]
  }>
  /** 原蓝图命令结算时仍有待核项，不随当前工作区变化。 */
  blueprintPending?: boolean
  /** 可选的状态描述或错误信息。 */
  message?: string
}>

/** 应用层交付端口：负责 save、trace 与 rollback 三阶段契约。 */
export type AiDeliveryPort<TContext> = Readonly<{
  /** 交付模式（manual 需人工确认，auto 自动落盘）。 */
  readonly mode: AiDeliveryMode
  /** 执行交付落盘并返回回执。 */
  save(context: TContext): Promise<AiDeliveryResult>
  /** 记录交付 trace（日志/遥测）。 */
  trace(context: TContext, result: AiDeliveryResult): Promise<void>
  /** 交付失败时执行回滚并返回回执。 */
  rollback(context: TContext, error: Error): Promise<AiDeliveryResult>
}>

/** 附加在 Error 上的交付回执扩展字段。 */
export type AiDeliveryResultExtras = Readonly<{
  /** 关联的交付回执。 */
  delivery: AiDeliveryResult
}>

const AI_DELIVERY_ERROR_EXTRAS_KEY = '__sparkAiDeliveryExtras'

/** 只读本轮异常自己的交付结果。请求与候选用于定位，保存状态独立取自指定产物。 */
export function readAiDeliveryFailure(error: unknown, kind: AiDeliveryArtifact['kind']) {
  if (!(error instanceof Error) || !Object.hasOwn(error, AI_DELIVERY_ERROR_EXTRAS_KEY)) return
  const extras: unknown = Reflect.get(error, AI_DELIVERY_ERROR_EXTRAS_KEY)
  if (extras === null || typeof extras !== 'object' || !('delivery' in extras)) return
  const delivery = extras.delivery
  if (delivery === null || typeof delivery !== 'object' || !('artifacts' in delivery) || !Array.isArray(delivery.artifacts)) return
  const saved = delivery.artifacts.some((item: unknown) =>
    item !== null && typeof item === 'object' && 'kind' in item && item.kind === kind &&
    'status' in item && item.status === 'saved')
  const requestId = 'requestId' in delivery && typeof delivery.requestId === 'string' ? delivery.requestId : undefined
  const candidateId = 'candidateId' in delivery && typeof delivery.candidateId === 'string' ? delivery.candidateId : undefined
  const blueprintPending = kind === 'project-blueprint' && 'blueprintPending' in delivery && delivery.blueprintPending === true
  return { saved, requestId, candidateId, blueprintPending }
}

export function createAiDeliveryResultExtras(result: AiDeliveryResult): AiDeliveryResultExtras {
  return { delivery: result }
}

export function attachAiDeliveryResult(error: unknown, result: AiDeliveryResult): Error {
  const normalized = toError(error)
  Object.defineProperty(normalized, AI_DELIVERY_ERROR_EXTRAS_KEY, {
    value: createAiDeliveryResultExtras(result),
    configurable: true,
    enumerable: false,
    writable: true,
  })
  return normalized
}

export function createAiDeliveryFailureError(message: string, result: AiDeliveryResult): Error {
  return attachAiDeliveryResult(new Error(message), result)
}

export function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}
