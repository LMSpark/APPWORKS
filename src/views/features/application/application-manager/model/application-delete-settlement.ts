/**
 * @module app:views/features/application/application-manager/model/application-delete-settlement
 * 职责：在原应用管理实例核验删除批次、精确回读原键及结束未派发阶段。
 * 边界：派发与回执状态以原 DataSet 日志为准。核验、回读与结束不派发写入。
 */
import type {DataRow, DataSet, DataSetSaveJournalView, DataView} from '@spark-appworks/spark-data'

type RecordId = string | number
type Target = Readonly<{view: DataView; ids: readonly RecordId[]; context: string; scope: string | undefined}>
export type StagedApplicationDelete = Readonly<{view: DataView; id: RecordId; snapshot: DataRow}>

type ApplicationDeletionInput = Readonly<{
  dataSet: DataSet
  batchId: string
  appId: string
  main: DataView
  targets: readonly Target[]
  staged: readonly StagedApplicationDelete[]
  assertOwner: () => void
  reason: string
}>

type Outcome = Readonly<{action: 'verify' | 'finish' | 'none'; message: string}>

function failure(cause: unknown): string {return cause instanceof Error ? cause.message : String(cause)}

/** 仅原暂存删除快照仍在时可以撤回，不碰同键后来编辑。 */
export function isOriginalStagedDelete(item: StagedApplicationDelete): boolean {
  return !item.view.destroyed && item.view.dirtyTracking.getPendingDeleteSnapshot(item.id) === item.snapshot
}

/** 原删除批次在同一页面内的只读核验入口，保留原视图和正式行键。 */
export class ApplicationDeletion {
  private readonly input: ApplicationDeletionInput

  constructor(input: ApplicationDeletionInput) {this.input = input}

  /** 只在用户明确请求时核验未知项。已有完整回执时独立重读原目标。 */
  async inspect(verifyUnknown: boolean): Promise<Outcome> {
    const {dataSet, batchId, main, reason} = this.input
    let facts = this.facts(), verificationError: Error | undefined
    const unknown = facts.filter(item => item.receipt.state === 'unknown')
    if (verifyUnknown && unknown.length) {
      const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: unknown.map(item => item.target.view), readbackViews: []})
      verificationError = result.verificationError
      facts = this.facts()
    }
    if (facts.some(item => item.receipt.state === 'unknown')) {
      return {action: 'verify', message: `应用删除结果未知，请核验原提交${verificationError ? `：${verificationError.message}` : ''}`}
    }
    const applied = facts.filter(item => item.receipt.state === 'applied')
    if (applied.length !== facts.length) {
      const companions = applied.filter(item => item.target.view !== main).length
      const confirmed = companions ? `已确认 ${companions} 组关联记录的删除回执。` : ''
      const mainState = facts.find(item => item.target.view === main)?.receipt.state
      const status = mainState === 'pending' ? '应用删除未完成，主记录尚未提交。' : `应用删除未确认${reason ? `：${reason}` : '。'}`
      return {action: 'finish', message: `${confirmed}${status}`}
    }
    const problem = await this.readDeleted(applied.map(item => item.target))
    return problem ? {action: 'verify', message: `删除回执已确认，按原键回读失败：${problem}`}
      : {action: 'none', message: '原应用删除已确认并回读'}
  }

  /** 结束原批次，只撤回原来尚未派发或明确未应用且快照未改变的草稿。 */
  async finish(): Promise<Outcome> {
    const facts = this.facts(), {dataSet, batchId, staged, main} = this.input
    if (facts.some(item => item.receipt.state === 'unknown' || item.target.view.hasUnconfirmedSave || item.target.view.mutating)) {
      throw new Error('原删除结果尚未核验，不能结束办理')
    }
    const remaining = facts.filter(item => item.receipt.state !== 'applied')
    if (!remaining.length) throw new Error('该删除批次已确认，请核对原键回读')
    const original = staged.filter(item => remaining.some(({target}) => target.view === item.view && target.ids.includes(item.id)))
    const drafts = original.filter(item => item.view.dirtyTracking.hasPendingChanges(item.id) || item.view.hasEditingChanges(item.id))
    if (drafts.some(item => !isOriginalStagedDelete(item) || item.view.hasEditingChanges(item.id))) {
      throw new Error('原删除草稿已变化，仍保留当前办理和后来修改')
    }
    for (const item of drafts) item.view.discardPendingChanges([item.id])
    if (dataSet.saveJournal.completed) dataSet.releaseSettledSaveJournal(batchId)
    else dataSet.abandonPreparedSaveJournal(batchId)
    const applied = facts.filter(item => item.receipt.state === 'applied')
    const problem = await this.readDeleted(applied.map(item => item.target))
    const count = applied.filter(item => item.target.view !== main).length
    const confirmed = count ? `已确认 ${count} 组关联记录的删除回执。` : ''
    return {action: 'none', message: `${confirmed}原删除办理已结束${problem ? `，已确认目标回读未完成：${problem}` : ''}`}
  }

  private assertOwner(): void {
    const {assertOwner, dataSet, targets} = this.input
    assertOwner()
    if (dataSet.destroyed || targets.some(({view, context, scope}) => view.destroyed || view.getDataSet() !== dataSet
      || dataSet.getView(view.tableName, view.viewId) !== view || view.queryContext['appId'] !== this.input.appId
      || JSON.stringify(view.queryContext) !== context || JSON.stringify(view.scopeFilter) !== scope)) {
      throw new Error('原应用删除的查询范围或页面已变化')
    }
  }

  private facts(): Array<{target: Target; receipt: DataSetSaveJournalView}> {
    this.assertOwner()
    const {dataSet, batchId, targets} = this.input, journal = dataSet.saveJournal
    if (journal.batchId !== batchId || journal.views.length !== targets.length) throw new Error('应用删除原批次已变化')
    return targets.map(target => {
      const receipt = journal.views.find(item => item.tableName === target.view.tableName && item.viewId === target.view.viewId
        && item.ids.length === target.ids.length && target.ids.every(id => item.ids.includes(id)))
      if (!receipt) throw new Error('应用删除原批次目标已变化')
      return {target, receipt}
    })
  }

  private async readDeleted(targets: readonly Target[]): Promise<string | undefined> {
    const results = await Promise.allSettled(targets.map(target => this.readAbsent(target)))
    this.assertOwner()
    const incomplete = results.find(result => result.status === 'rejected')
    return incomplete ? failure(incomplete.reason) : undefined
  }

  private async readAbsent({view, ids}: Target): Promise<void> {
    this.assertOwner()
    const [field] = view.effectivePkFields
    if (!field || field === '_pk' || view.effectivePkFields.length !== 1) throw new Error('应用删除回读缺少唯一正式主键')
    const probe = view.createQueryView(`applicationDeleteReadback_${crypto.randomUUID()}`)
    try {
      probe.queryContext = {...view.queryContext, appId: this.input.appId}
      probe.queryConfig = {...probe.queryConfig, allPages: false, pagination: 'paged', cacheType: 'none', fields: [field]}
      const exact = await probe.loadFromServer({page: 1, pageSize: 1, filter: {field, operator: 'in', value: [...ids]}})
      this.assertOwner()
      if (!exact.success || probe.countReported !== true || probe.total !== 0 || probe.rows.length !== 0 || probe.nextPageAvailable === true) {
        throw new Error(exact.message ?? `${view.tableName} 尚未按原键确认删除`)
      }
      probe.captureReadResult()()
    } finally {
      if (!probe.destroyed) probe.dataTable?.destroyView(probe.viewId)
    }
  }
}
