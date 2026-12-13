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
  view: DataView
  ids?: Array<string | number>
}

/** 场景保存目标与对应的视图分项结果。 */
export type DataSetScenarioSavePlan = {
  target: DataSetSaveChangesTarget
  viewResult: DataSetSaveChangesViewResult
}

/** 事务操作和原视图、原行键及动作类别的映射。 */
export type DataSetTransactionOperationPlan = {
  operation: DataSetTransactionOperation
  view: DataView
  id: string | number
  kind: DataSetTransactionOperation['op']
}

/** 同一视图的事务操作集合及其结果归口。 */
export type DataSetTransactionViewPlan = {
  viewResult: DataSetSaveChangesViewResult
  operations: DataSetTransactionOperationPlan[]
}

/** 保存日志中的原视图、派发证明和待处理草稿匹配状态。 */
export type DataSetSaveJournalViewRecord = {
  readonly view: DataView
  tableName: string
  viewId: string
  ids: Array<string | number>
  resourceType: TableMetadata['resourceType'] | undefined
  owner: DataSetSaveJournalView['owner']
  state: DataSetSaveJournalView['state']
  confirmedCount: number
  originalError: Error | undefined
  dispatch?: DataViewSaveDispatchProof
  matchesPendingDraft: (allowWithdrawn?: boolean) => boolean
  matchesStagedDraft?: (allowWithdrawn?: boolean) => boolean
  completeIntent?: DataViewSaveIntent
  draftDiscarded: boolean
}

/** 单阶段的提交选项、原视图记录及预检和派发标记。 */
export type DataSetSaveJournalPhaseRecord = {
  readonly options: DataSetSaveChangesOptions
  readonly views: DataSetSaveJournalViewRecord[]
  preflight?: symbol
  dispatched?: true
}

/** 以原批次标识关联有序阶段和完成状态的内部日志。 */
export type DataSetSaveJournalRecord = {
  readonly batchId: string
  readonly phases: readonly DataSetSaveJournalPhaseRecord[]
  prepared: boolean
  completedPhases: number
  completed: boolean
  retainedDraft: boolean
}

/** 原批次经核验或部分确认后的同步通知。仅登记后续工作，禁止在回调中派发。 */
export type DataSetSaveRecoveryHandler = (result: DataSetSaveChangesResult) => undefined

/** 原批完成后应执行的后续动作登记。 */
export type DataSetSaveCompletionRegistration = Readonly<{
  handler: DataSetSaveCompletionHandler
  onRecovered: DataSetSaveRecoveryHandler | undefined
}>

/** 原次保存核验所需的视图和结果信息。 */
export type DataSetSaveVerification = Readonly<{
  journal: DataSetSaveJournal
  confirmedViewResults?: readonly DataSetSaveChangesViewResult[]
  error?: Error
}>

/** 同一次执行的局部派发证据，与公开日志当前指针独立。 */
export type DataSetSaveExecution = Readonly<{
  options: DataSetSaveChangesOptions
  records: readonly DataSetSaveJournalViewRecord[]
  dispatchDraftMatches: ReadonlyMap<DataView, () => boolean>
  dispatched: Map<DataView, DataViewSaveDispatchProof | true>
  recordDispatch(view: DataView, proof: DataViewSaveDispatchProof | true): void
  claimDispatch(): void
  assertCompletePhase?: (checkpoint?: 'staged' | 'dispatch') => void
}>
