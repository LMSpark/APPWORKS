/**
 * @module @spark-appworks/spark-data:types/dataset-save-and-journal
 * 职责：对外描述保存选择范围、事务请求及分阶段结果。
 * 边界：提交范围限于显式选择的视图和记录，日志不能替代正式回读。
 * AI用途：从调用参数追踪每个目标的分项结果。
 */
import type { DataView } from '../data-view/data-view'
import type { HttpEndpoint, TableResourceType } from './column-and-table'
import type { CrudResult, DataViewRefreshResult } from './view-and-query'

// ═══════════════════════════════════════════════════════
// 15. 保存 & 事务类型
//
// DataSet.saveChanges 相关的选择器、模式、事务、结果类型。
// ═══════════════════════════════════════════════════════

/** DataSet 级保存目标：用于一次提交一个主从编辑范围 */
export type DataSetSaveChangesViewSelector = {
  /** 表名 */
  tableName: string
  /** 视图 ID（省略则提交该表所有有变更的视图） */
  viewId?: string
  /** 行 ID 列表（省略则提交该视图所有有变更的行） */
  ids?: Array<string | number>}

/** DataSet 级保存模式 */
export type DataSetSaveChangesMode = 'perView' | 'transaction'

/** 事务中的单个 CRUD 操作 */
export type DataSetTransactionOperation = {
  /** 操作 ID（可选，用于追踪） */
  operationId?: string
  /** 表名 */
  tableName: string
  /** 操作类型 */
  op: 'create' | 'update' | 'delete'
  /** 操作数据（create/update 时有效） */
  data?: Record<string, unknown>
  /** 主键（delete/update 时有效） */
  pk?: Record<string, unknown>}

/** 事务请求：包含一组事务操作 */
export type DataSetTransactionRequest = {
  /** 请求 ID（可选，用于追踪） */
  requestId?: string
  /** 操作列表 */
  operations: DataSetTransactionOperation[]}

/** 事务中单个操作的结果 */
export type DataSetTransactionOperationResult = {
  /** 对应的操作 ID */
  operationId?: string
  /** 操作状态 */
  status?: string
  /** 操作结果数据 */
  result?: unknown
  /** 错误消息（失败时有效） */
  error?: string}

/** 事务响应：服务端返回的完整事务结果 */
export type DataSetTransactionResponse = {
  /** 事务是否全部成功 */
  success?: boolean
  /** 事务 ID */
  transactionId?: string
  /** 对应的请求 ID */
  requestId?: string
  /** 操作总数 */
  operationCount?: number
  /** 各操作结果列表 */
  results?: DataSetTransactionOperationResult[]
  /** 是否为重放结果 */
  replayed?: boolean}

/** DataSetMetadata.saveChanges 的事务配置；正式场景配置不支持 transaction 模式。 */
export type DataSetSaveChangesTransactionConfig = {
  /** 事务端点 */
  endpoint: HttpEndpoint
  /** 请求 ID（可选） */
  requestId?: string}

/** DataSet.saveChanges 事务选项（运行时传递用） */
export type DataSetSaveChangesTransactionOptions = {
  /** 事务端点（可选） */
  endpoint?: HttpEndpoint
  /** 请求 ID（可选） */
  requestId?: string}

/** DataSetMetadata.saveChanges 的默认提交配置；正式场景配置仅支持 perView。 */
export type DataSetSaveChangesConfig = {
  /** 提交模式（默认 'perView'） */
  mode?: DataSetSaveChangesMode
  /** 事务配置（mode='transaction' 时有效） */
  transaction?: DataSetSaveChangesTransactionConfig}

/** DataSet 级保存选项（运行时传递给 saveChanges） */
export type DataSetSaveChangesOptions = {
  /** 指定要提交的视图选择器列表（省略则提交所有有变更的视图） */
  views?: DataSetSaveChangesViewSelector[]
  /** 是否先应用编辑态行再提交 */
  applyEditingRows?: boolean
  /** 正式场景首次派发前要求原组视图、记录及变更完整。首派后仍按各来源实际回执结算。 */
  requireCompletePhase?: boolean
  /** 提交模式（覆盖 ViewMetadata 中的默认值） */
  mode?: DataSetSaveChangesMode
  /** 事务选项 */
  transaction?: DataSetSaveChangesTransactionOptions}

/** 单记录保存的本地失败处理；未知来源仍由原批次核验。 */
export type DataSetSaveRecordOptions = Readonly<{
  /** 明确未应用时撤销仍与原批次完全匹配的草稿。保留同键后来编辑。 */
  discardNotApplied?: boolean
}>

/** DataSet 原生保存已确认后执行的同一调用域后续动作。 */
export type DataSetSaveCompletionHandler = (
  result: CrudResult<DataSetSaveChangesResult>,
  options: DataSetSaveChangesOptions | undefined,
) => void | Promise<void>

/** DataSet.discardAndReload 的目标视图，按顺序丢弃后重新查询。 */
export type DataSetDiscardAndReloadOptions = {
  /** 纳入本次处理范围的命名视图。 */
  views: ReadonlyArray<Readonly<{ tableName: string; viewId: string }>>
}

/** DataSet.saveChangesInPhases 的结果；completedPhases 为已确认完成的连续阶段数。 */
export type DataSetPhasedSaveResult = {
  /** 原批次的全部阶段已结算。提交后新编辑另属一次保存。 */
  success: boolean
  /** 自第一阶段起已确认完成的阶段数；失败或未确认时为停止阶段的下标 */
  completedPhases: number
  /** 本次实际执行的各阶段 saveChanges 回执 */
  results: Array<CrudResult<DataSetSaveChangesResult>>
}

/** 当前 DataSet 实例中同一批次的原视图、选择范围及实际结算状态。 */
export type DataSetSaveJournalView = Readonly<{
  /** 在所属数据空间内定位表的键。 */
  tableName: string
  /** 在所属表内定位命名视图。 */
  viewId: string
  /** 限定本次处理范围的原始行键集合。 */
  ids: ReadonlyArray<string | number>
  /** 区分数据资源的执行方式，决定交给哪类执行器。 */
  resourceType: TableResourceType | undefined
  /** 实际承担本项写入与核验的资源方。 */
  owner: 'database' | 'file' | 'command' | 'pagedata'
  /** 正式回执已接纳，或本项明确未写入且原草稿已处理。 */
  completed: boolean
  /** 只有实际接纳本次回执才记为 applied。未到达其来源时保持 pending。 */
  state: 'pending' | 'applied' | 'not-applied' | 'unknown'
  /** 已接纳原回执的新增、更新和删除行数。原选择范围仍由 ids 表达。 */
  confirmedCount: number
  /** 保留首次执行异常，供恢复时区分后续核验失败。 */
  originalError: Error | undefined
}>

/** One explicit DataSet save phase, with its original target projection retained. */
export type DataSetSaveJournalPhase = Readonly<{
  /** 节点在父级子列表中的位置。 */
  index: number
  /** 标记本批次或阶段是否已完成。 */
  completed: boolean
  /** 该阶段已交给原 owner 派发，此后不能当作零派发批次取消。 */
  dispatched?: true
  /** 记录当前保存阶段的执行与核验状态。 */
  state: 'pending' | 'completed' | 'not-applied' | 'unknown'
  /** 纳入本次处理范围的命名视图。 */
  views: readonly DataSetSaveJournalView[]
}>

/** The only shared action the caller may offer for the journal's current state. */
export type DataSetSaveRecoverableAction =
  | 'verify-original-receipt'
  | 'continue-phase'
  | 'retain-draft'
  | 'discard-not-applied'
  | 'none'

/** Read-only projection of the original DataSet save capture and its current recovery facts. */
export type DataSetSaveJournal = Readonly<{
  /** 在保存日志中定位原始批次。 */
  batchId: string | null
  /** 标记本批次或阶段是否已完成。 */
  completed: boolean
  /** 记录已完成的阶段，恢复时避免重复提交。 */
  completedPhases: number
  /** 保留首次执行异常，供恢复时区分后续核验失败。 */
  originalError: Error | undefined
  /** 依据确认状态给出本批可执行的恢复方式。 */
  currentRecoverableAction: DataSetSaveRecoverableAction
  /** 标记是否还有需保留的草稿。 */
  retainedDraft: boolean
  /** 按执行顺序保存各阶段的目标和状态。 */
  phases: readonly DataSetSaveJournalPhase[]
  /** 纳入本次处理范围的命名视图。 */
  views: readonly DataSetSaveJournalView[]
}>

/** 原保存核验范围与其后由调用者指定的独立读取目标，均使用当次 DataSet 的视图实例。 */
export type DataSetSaveJournalReadOptions = Readonly<{
  /** 在保存日志中定位原始批次。 */
  batchId: string
  /** 指定需要核验原始回执的视图。 */
  receiptViews: readonly DataView[]
  /** 指定需要重新读取的视图。 */
  readbackViews: readonly DataView[]
  /** 必须由原来源给出请求终态。仅按键读到当前业务值仍保留原批次。 */
  requireOriginalReceipt?: boolean
  /** 按原签名清理明确未应用的草稿。遇到新草稿时保留，并尝试释放已结算的批次。 */
  discardNotApplied?: boolean
}>

/** 原回执、可执行的恢复动作及读取结果分别保留。后置读取失败不会改写原回执。 */
export type DataSetSaveJournalReadResult = Readonly<{
  /** 追踪原批次各阶段执行与核验状态的保存日志。 */
  journal: DataSetSaveJournal
  /** 核验各阶段回执后得到的处理结论。 */
  settlement: 'confirmed' | 'partial' | 'not-applied' | 'unknown' | 'pending'
  /** 已确认目标的草稿清理结果。 */
  draftCleanup: 'untouched' | 'discarded' | 'retained'
  /** 指示原批次日志是否已释放。 */
  journalReleased: boolean
  /** 本次核验实际接纳的原视图分项回执，包含回执所提供的创建键映射。无新回执时省略。 */
  confirmedViewResults?: ReadonlyArray<Readonly<DataSetSaveChangesViewResult>>
  /** 本次原提交核验的来源诊断。日志中的 originalError 仍保留首次失败。 */
  verificationError?: Error
  /** 清理已处理草稿时出现的异常。 */
  cleanupError?: Error
  /** 释放原保存日志时出现的异常。 */
  releaseError?: Error
  /** 按目标视图收集的独立回读结果。 */
  readbacks: ReadonlyArray<Readonly<DataViewRefreshResult & {view: DataView}>>
}>

/** DataSet 级单视图保存结果 */
export type DataSetSaveChangesViewResult = {
  /** 表名 */
  tableName: string
  /** 视图 ID */
  viewId: string
  /** 成功应用的编辑态行数 */
  appliedEditingRows: number
  /** 失败的编辑态行数 */
  failedEditingRows: number
  /** 新增记录数 */
  createdCount: number
  /** 本视图已接纳新增回执的提交主键与正式主键；缺省表示保存路径未提供映射。 */
  createdIdentities?: ReadonlyArray<Readonly<{submittedId: string | number; savedId: string | number}>>
  /** 保存（更新）记录数 */
  savedCount: number
  /** 删除记录数 */
  deletedCount: number
  /** 失败记录数 */
  failedCount: number
  /** 失败的行 ID 列表 */
  failedIds: Array<string | number>
  /** 失败的行 ID -> 错误消息映射 */
  failedErrors: Record<string, string>}

/** DataSet 级跨视图保存结果 */
export type DataSetSaveChangesResult = {
  /** 原批次已确认后执行的后续动作失败。原保存成功、分项结果和原回执均有效。 */
  followUpError?: Error
  /** 涉及的视图总数 */
  viewCount: number
  /** 成功应用的编辑态行数 */
  appliedEditingRows: number
  /** 失败的编辑态行数 */
  failedEditingRows: number
  /** 新增记录总数 */
  createdCount: number
  /** 保存（更新）记录总数 */
  savedCount: number
  /** 删除记录总数 */
  deletedCount: number
  /** 失败记录总数 */
  failedCount: number
  /** 失败的视图列表 */
  failedViews: Array<{ tableName: string; viewId: string }>
  /** 各视图的保存结果详情 */
  viewResults: DataSetSaveChangesViewResult[]
  /** 事务响应（mode='transaction' 时有效） */
  transaction?: DataSetTransactionResponse}

/** 单视图实际提交的结算。后续失败保留已确认的原回执。 */
export type DataSetViewSaveOutcome =
  | Readonly<{
    /** 记录当前保存阶段的执行与核验状态。 */
    state: 'not-submitted'
  }>
  | Readonly<{
    /** 记录当前保存阶段的执行与核验状态。 */
    state: 'failed' | 'unknown'; error: Error}>
  | Readonly<{
    /** 记录当前保存阶段的执行与核验状态。 */
    state: 'partial'; receipt: DataSetSaveChangesResult; error: Error}>
  | Readonly<{
    /** 记录当前保存阶段的执行与核验状态。 */
    state: 'confirmed'; receipt: DataSetSaveChangesResult}>
  | Readonly<{
    /** 记录当前保存阶段的执行与核验状态。 */
    state: 'follow-up-failed'; receipt: DataSetSaveChangesResult; error: Error}>
