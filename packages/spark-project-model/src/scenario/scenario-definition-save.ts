/**
 * @module @spark-appworks/spark-project-model:scenario/scenario-definition-save
 * 职责：沿原场景数据集提交定义变化并按原次日志续核。
 * 边界：结果未知时只核验原批，后续回读失败不能触发重复提交。
 * AI用途：区分未提交、正式确认和确认后处理失败。
 */
import type {DataSet, DataSetSaveJournal, DataView} from '@spark-appworks/spark-data'
import {ScenarioDefinitionRecords} from './scenario-definition-records'

/** 在原数据集内按表、视图和可选行键限定本次定义提交。 */
type DefinitionSelector = Readonly<{
  /** 按所属空间定位数据表的名称。 */
  tableName: string;
  /** 在目标表内精确定位命名视图。 */
  viewId: string;
  /** 只处理原查询中的这些正式行键，省略时接收本视图的整项回执。 */
  ids?: Array<string | number>
}>
/** 场景定义提交所属的数据集、场景身份、视图范围和有效性检查。 */
type ScenarioDefinitionSaveInput = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 本次需要保存并核验的场景视图。 */
  views: readonly DefinitionSelector[]
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent?: () => void
  /** 本地接收原次快照，在失败批次释放前保留分项。 */
  onJournal?: (journal: DataSetSaveJournal) => void
}>
/** 区分已确认与未提交，并单独记录确认后的后续处理错误。 */
type ScenarioDefinitionSaveResult = Readonly<{
  /** 区分已核实写入与未提交。 */
  state: 'confirmed' | 'not-submitted'
  /** 原提交后续处理发生的异常。 */
  followUpError?: Error
}>

function requireOriginalDefinitionView(input: ScenarioDefinitionSaveInput, target: Pick<DefinitionSelector, 'tableName' | 'viewId'>): DataView {
  const {dataSet, scenarioId} = input
  const view = dataSet.getView(target.tableName, target.viewId)
  if (!view || view.destroyed || view.dataSet !== dataSet || view.dataTable?.resourceType !== 'file'
    || !Object.entries(ScenarioDefinitionRecords.resources).some(([tableName, resource]) =>
      tableName === target.tableName && resource === view.dataTable?.resourceId)
    || view.queryContext['dataSpaceId'] !== scenarioId) throw Error('场景定义原视图已失效')
  return view
}

function settleDefinitionSave(journal: DataSetSaveJournal, error?: Error, followUpError?: Error): ScenarioDefinitionSaveResult {
  const intended = journal.views.reduce((count, view) => count + view.ids.length, 0)
  const confirmed = journal.views.reduce((count, view) => count + view.confirmedCount, 0)
  if (confirmed === 0) {
    if (error) throw error
    return {state: 'not-submitted'}
  }
  if (error || !journal.completed || !journal.views.every(view => view.state === 'applied' && view.confirmedCount === view.ids.length)) {
    const details = [error?.message, followUpError?.message].filter(Boolean).join('；')
    throw Error(`场景定义保存仅部分确认：${confirmed} / ${intended}${details ? `；${details}` : ''}`)
  }
  return {state: 'confirmed', ...(followUpError === undefined ? {} : {followUpError})}
}

/** 指定了行键时，原回执必须覆盖同一组行，不能把前一行的确认交给后一次选择。 */
function matchesSelection(selector: DefinitionSelector, ids: ReadonlyArray<string | number>): boolean {
  if (selector.ids === undefined) return true
  const selected = new Set(selector.ids)
  return selected.size === ids.length && ids.every(id => selected.has(id))
}

/**
 * 提交正式场景定义或核验原次结果。数据库、工具文件和未选定的视图不参与。
 * @param input 目标空间、原元数据集及获准的视图与行键，可在宿主失效后阻止后续处理。
 * @returns 执行本批的动作，分别报告未提交、已确认和确认后的处理异常。
 */
export function prepareScenarioDefinitionSave(input: ScenarioDefinitionSaveInput): () => Promise<ScenarioDefinitionSaveResult> {
  input.assertCurrent?.()
  const {dataSet} = input
  const views = input.views.map(({tableName, viewId, ids}) => ({tableName, viewId, ...(ids ? {ids: [...ids]} : {})}))
  const allowed = views.map(target => ({target, view: requireOriginalDefinitionView(input, target)}))
  // 同一视图只能交接一组明确的行。不能让其中一组匹配就替另一组确认。
  if (new Set(allowed.map(item => item.view)).size !== allowed.length
    || views.some(target => target.ids && new Set(target.ids).size !== target.ids.length)) {
    throw Error('场景定义原提交范围不能重复指定视图或行键')
  }
  const original = dataSet.saveJournal
  const recovering = original.views.some(view => view.state === 'unknown')
  if (!recovering && allowed.some(({view}) => view.hasUnconfirmedSave)) throw Error('场景定义缺少待核验的原保存批次')
  const prepared = recovering ? original : dataSet.prepareSaveJournal({views})
  const batchId = prepared.batchId
  if (!batchId || prepared.phases.length !== 1) throw Error('场景定义缺少可用的原保存批次')

  return async () => {
    let scopeChecked = false
    let failedJournal: DataSetSaveJournal | undefined
    const assertCurrent = () => {
      input.assertCurrent?.()
      if (dataSet.saveJournal.batchId !== batchId) throw Error('场景定义原保存批次已变化')
    }
    try {
      assertCurrent()
      const originalViews = prepared.views.map(target => {
        const view = requireOriginalDefinitionView(input, target)
        if (!allowed.some(candidate => candidate.view === view && matchesSelection(candidate.target, target.ids))) {
          throw Error('场景定义回执不属于本次办理范围')
        }
        return {target, view}
      })
      if (allowed.some(candidate => (candidate.target.ids?.length ?? 0) > 0
        && !originalViews.some(item => item.view === candidate.view))) {
        throw Error('场景定义回执不属于本次办理范围')
      }
      scopeChecked = true
      if (recovering) {
        const receiptViews = originalViews.filter(({target}) => target.state === 'unknown').map(({view}) => view)
        const verified = await dataSet.verifySaveJournalAndRead({batchId, receiptViews, readbackViews: []})
        assertCurrent()
        if (verified.settlement === 'unknown') throw verified.verificationError ?? Error('场景定义原提交仍待核验')
        if (verified.settlement === 'not-applied') throw Error('场景定义原提交明确未生效')
        return settleDefinitionSave(verified.journal)
      }
      const result = await dataSet.savePreparedChanges(batchId)
      assertCurrent()
      return settleDefinitionSave(dataSet.saveJournal, result.success ? undefined : result.error ?? Error(result.message ?? '场景定义保存失败'),
        result.data?.followUpError)
    } catch (cause) {
      const current = dataSet.saveJournal
      failedJournal = current
      if (current.batchId === batchId && !current.completed
        && current.views.every(view => view.state !== 'unknown' && allowed.some(candidate =>
          candidate.target.tableName === view.tableName && candidate.target.viewId === view.viewId))) {
        // 本次已无待核回执。保留草稿，下一次显式保存才能捕获新内容。
        try {dataSet.abandonPreparedSaveJournal(batchId)} catch { /* 在途批次仍由原执行者持有。 */ }
      }
      throw cause
    } finally {
      if (scopeChecked && input.onJournal) {
        const journal = failedJournal ?? dataSet.saveJournal
        if (journal.batchId === batchId) input.onJournal(journal)
      }
    }
  }
}
