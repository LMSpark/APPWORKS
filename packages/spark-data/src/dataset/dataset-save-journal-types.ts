/**
 * @module @spark-appworks/spark-data:dataset-save-journal-types
 * 职责：DataSet 保存日志与分阶段提交相关的类型与预检错误。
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
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause })
    this.name = 'DataSetSavePreflightError'
  }
}

export type DataSetSaveChangesTarget = {
  view: DataView
  ids?: Array<string | number>
}

export type DataSetScenarioSavePlan = {
  target: DataSetSaveChangesTarget
  viewResult: DataSetSaveChangesViewResult
}

export type DataSetTransactionOperationPlan = {
  operation: DataSetTransactionOperation
  view: DataView
  id: string | number
  kind: DataSetTransactionOperation['op']
}

export type DataSetTransactionViewPlan = {
  viewResult: DataSetSaveChangesViewResult
  operations: DataSetTransactionOperationPlan[]
}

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

export type DataSetSaveJournalPhaseRecord = {
  readonly options: DataSetSaveChangesOptions
  readonly views: DataSetSaveJournalViewRecord[]
  preflight?: symbol
  dispatched?: true
}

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

export type DataSetSaveCompletionRegistration = Readonly<{
  handler: DataSetSaveCompletionHandler
  onRecovered: DataSetSaveRecoveryHandler | undefined
}>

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
