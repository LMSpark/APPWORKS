/**
 * @module @spark-appworks/spark-data:dataset-save-journal-types
 * 职责：声明数据集保存目标、事务操作、分阶段日志和核验结果。
 * 边界：预检失败仅说明本次派发前被拒绝，不表示其他来源回滚。
 * AI用途：定位原批次的阶段、视图、草稿和后续动作。
 */
import type {
  DataSetSaveChangesOptions,
  DataSetSaveChangesResult,
  DataSetSaveChangesViewResult,
  DataSetSaveJournal,
  DataSetSaveJournalView,
  DataSetTransactionOperation,
  DataSetSaveCompletionHandler,
  TableMetadata,
} from '../types'
import type { DataView, DataViewSaveDispatchProof } from '../data-view/data-view'
import type { DataViewSaveIntent } from '../data-view/data-view-query-save-types'

/** 本次DataSet提交在派发任何保存前被原生预检拒绝；不表示其他提交或来源已回滚。 */
export class DataSetSavePreflightError extends Error {
  /** 保留派发前失败的原始原因，供调用方与结果未知分开处理。 */
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause })
    this.name = 'DataSetSavePreflightError'
  }
}

/** 本次提交的原视图及可选行键范围。 */
export type DataSetSaveChangesTarget = {
  /** 持有本次查询与编辑状态的目标视图。 */
  view: DataView
  /** 限定本次处理范围的原始行键集合。 */
  ids?: Array<string | number>
}

/** 场景保存目标与对应的视图分项结果。 */
export type DataSetScenarioSavePlan = {
  /** 限定本阶段要保存的视图和行键。 */
  target: DataSetSaveChangesTarget
  /** 按目标视图记录的本阶段处理结果。 */
  viewResult: DataSetSaveChangesViewResult
}

/** 事务操作和原视图、原行键及动作类别的映射。 */
export type DataSetTransactionOperationPlan = {
  /** 本条计划对应的事务操作。 */
  operation: DataSetTransactionOperation
  /** 持有本次查询与编辑状态的目标视图。 */
  view: DataView
  /** 在本次操作范围内关联原行的键。 */
  id: string | number
  /** 区分本次事务计划中的行操作。 */
  kind: DataSetTransactionOperation['op']
}

/** 同一视图的事务操作集合及其结果归口。 */
export type DataSetTransactionViewPlan = {
  /** 按目标视图记录的本阶段处理结果。 */
  viewResult: DataSetSaveChangesViewResult
  /** 按执行顺序排列的事务操作。 */
  operations: DataSetTransactionOperationPlan[]
}

/** 保存日志中的原视图、派发证明和待处理草稿匹配状态。 */
export type DataSetSaveJournalViewRecord = {
  /** 持有本次查询与编辑状态的目标视图。 */
  readonly view: DataView
  /** 在所属数据空间内定位表的键。 */
  tableName: string
  /** 在所属表内定位命名视图。 */
  viewId: string
  /** 限定本次处理范围的原始行键集合。 */
  ids: Array<string | number>
  /** 区分数据资源的执行方式，决定交给哪类执行器。 */
  resourceType: TableMetadata['resourceType'] | undefined
  /** 实际承担本项写入与核验的资源方。 */
  owner: DataSetSaveJournalView['owner']
  /** 记录该视图在本阶段的处理进度。 */
  state: DataSetSaveJournalView['state']
  /** 已有确认依据的目标数量。 */
  confirmedCount: number
  /** 保留首次执行异常，供恢复时区分后续核验失败。 */
  originalError: Error | undefined
  /** 保留请求发出时的核验依据。 */
  dispatch?: DataViewSaveDispatchProof
  /** 检查待提交草稿是否仍与捕获内容一致。 */
  matchesPendingDraft: (allowWithdrawn?: boolean) => boolean
  /** 核对暂存草稿是否仍属于原提交。 */
  matchesStagedDraft?: (allowWithdrawn?: boolean) => boolean
  /** 按确认结果结束本项保存意图。 */
  completeIntent?: DataViewSaveIntent
  /** 记录对应草稿是否已被显式放弃。 */
  draftDiscarded: boolean
}

/** 单阶段的提交选项、原视图记录及预检和派发标记。 */
export type DataSetSaveJournalPhaseRecord = {
  /** 本阶段采用的保存选项。 */
  readonly options: DataSetSaveChangesOptions
  /** 纳入本次处理范围的命名视图。 */
  readonly views: DataSetSaveJournalViewRecord[]
  /** 写入前核对本阶段目标与提交条件。 */
  preflight?: symbol
  /** 标记本阶段是否已经发出写入请求。 */
  dispatched?: true
}

/** 以原批次标识关联有序阶段和完成状态的内部日志。 */
export type DataSetSaveJournalRecord = {
  /** 在保存日志中定位原始批次。 */
  readonly batchId: string
  /** 按执行顺序保存各阶段的目标和状态。 */
  readonly phases: readonly DataSetSaveJournalPhaseRecord[]
  /** 本批次是否已完成准备。 */
  prepared: boolean
  /** 记录已完成的阶段，恢复时避免重复提交。 */
  completedPhases: number
  /** 标记本批次或阶段是否已完成。 */
  completed: boolean
  /** 标记是否还有需保留的草稿。 */
  retainedDraft: boolean
}

/** 原批次经核验或部分确认后的同步通知。仅登记后续工作，禁止在回调中派发。 */
export type DataSetSaveRecoveryHandler = (result: DataSetSaveChangesResult) => undefined

/** 原批完成后应执行的后续动作登记。 */
export type DataSetSaveCompletionRegistration = Readonly<{
  /** 保存完成后由注册方执行的回调。 */
  handler: DataSetSaveCompletionHandler
  /** 原提交经核验恢复后执行的回调。 */
  onRecovered: DataSetSaveRecoveryHandler | undefined
}>

/** 原次保存核验所需的视图和结果信息。 */
export type DataSetSaveVerification = Readonly<{
  /** 追踪原批次各阶段执行与核验状态的保存日志。 */
  journal: DataSetSaveJournal
  /** 仅包含已得到确认的视图结果。 */
  confirmedViewResults?: readonly DataSetSaveChangesViewResult[]
  /** 本次处理未完成时保留的异常信息。 */
  error?: Error
}>

/** 同一次执行的局部派发证据，与公开日志当前指针独立。 */
export type DataSetSaveExecution = Readonly<{
  /** 本批实际执行的保存选项。 */
  options: DataSetSaveChangesOptions
  /** 本次执行追踪的保存记录。 */
  records: readonly DataSetSaveJournalViewRecord[]
  /** 派发前核对当前草稿与原捕获是否一致。 */
  dispatchDraftMatches: ReadonlyMap<DataView, () => boolean>
  /** 标记本阶段是否已经发出写入请求。 */
  dispatched: Map<DataView, DataViewSaveDispatchProof | true>
  /** 记录实际发出请求的凭据，供失败后判断恢复路径。 */
  recordDispatch(view: DataView, proof: DataViewSaveDispatchProof | true): void
  /** 确定本次写入的派发归属，防止重复执行。 */
  claimDispatch(): void
  /** 核对当前阶段的所有目标均已处理。 */
  assertCompletePhase?: (checkpoint?: 'staged' | 'dispatch') => void
}>
