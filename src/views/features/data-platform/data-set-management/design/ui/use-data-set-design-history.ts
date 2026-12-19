/**
 * @module app:views/features/data-platform/data-set-management/design/ui/use-data-set-design-history
 * 职责：空间级场景历史的定义草稿恢复、保存、撤销/重做与草稿脏判定。
 * 边界：历史文档与保存仍走元数据 DataSet/DataView；本簇不直连 HTTP，不复制历史快照。
 * AI用途：排查历史面板恢复、保存回读或“草稿未处理”阻断时从这里入手。
 */
import {computed} from 'vue'
import type {DataView} from '@spark-appworks/spark-data'
import {ScenarioDefinitionDocument} from '@spark-appworks/spark-project-model'
import {prepareScenarioDefinitionSave} from '@/services/project/scenario-definition-save-receipt'
import type {DataSetDesignState} from './use-data-set-design-state'

/** 历史簇输入：共享页面状态。 */
export type DataSetDesignHistoryOptions = Readonly<{
  /** 本次设计会话持有的选择与编辑状态。 */
  state: DataSetDesignState
}>

const DEFINITION_CHANGE_EVENTS = ['rowsChanged', 'configChanged', 'requestStateChanged', 'mutatingChanged', 'cleared',
  'editingChanged', 'editingFieldChanged', 'editingDiscarded'] as const

/** 创建场景历史簇；历史草稿文档由页面状态持有，随重新打开与卸载释放。 */
export function useDataSetDesignHistory(options: DataSetDesignHistoryOptions) {
  const {session, revision, historyDocument, historyPending, targetId, changed, readError, currentGeneration} = options.state
  const historyView = computed(() => {revision.value; return session.value?.metadataDataSet.getView('DataViewDefinition', 'default')})
  const historyDefinitionViews = computed(() => {
    revision.value
    const dataSet = session.value?.metadataDataSet
    if (!dataSet || dataSet.destroyed) return []
    return Object.values(dataSet.tables).filter(table => table.resourceType === 'file'
      && typeof table.resourceId === 'string' && table.resourceId.startsWith('pagedata:'))
      .flatMap(table => table.viewList)
  })
  const historyDraftDirty = computed(() => {
    revision.value
    return historyDocument.value?.isDirty === true || historyDefinitionViews.value.some(view =>
      view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())
  })
  const historyCanCreate = computed(() => !!historyView.value && !historyPending.value && !historyDraftDirty.value)
  // 经函数读取：await 之后须重新读取脏状态，不能沿用 await 之前的收窄结果。
  const draftDirty = (): boolean => historyDraftDirty.value
  async function restoreHistoryDraft(version: string | number, preview: string): Promise<void> {
    const current = session.value, source = historyView.value, ownGeneration = currentGeneration()
    if (!current || !source || current.targetId !== targetId.value || historyDraftDirty.value) throw new Error('SCENARIO_VIEW_UNSAVED: 请先处理当前定义修改')
    const watch = watchDefinitionViews(historyDefinitionViews.value)
    let document: ScenarioDefinitionDocument | null = null
    try {
      const text = await source.previewSourceVersion(version)
      if (session.value !== current || ownGeneration !== currentGeneration() || historyView.value !== source) throw new Error('SCENARIO_VIEW_SCOPE_STALE: 历史恢复目标已切换')
      if (draftDirty() || watch.changed()) throw new Error('SCENARIO_VIEW_UNSAVED: 预览期间定义已变化')
      if (text !== preview) throw new Error('SCENARIO_VIEW_PREVIEW_CHANGED: 快照与预览不一致')
      document = await ScenarioDefinitionDocument.open(current.metadataDataSet, current.targetId)
      if (session.value !== current || ownGeneration !== currentGeneration() || historyView.value !== source) throw new Error('SCENARIO_VIEW_SCOPE_STALE: 历史恢复目标已切换')
      if (draftDirty() || watch.changed()) throw new Error('SCENARIO_VIEW_UNSAVED: 打开定义期间内容已变化')
      watch.stop()
      await document.setText(text)
      if (session.value !== current || ownGeneration !== currentGeneration() || historyView.value !== source) throw new Error('SCENARIO_VIEW_SCOPE_STALE: 历史恢复目标已切换')
    } catch (cause) {document?.dispose(); throw cause}
    finally {watch.stop()}
    historyDocument.value?.dispose(); historyDocument.value = document
    changed()
  }
  async function saveHistoryDraft(): Promise<string | undefined> {
    const current = session.value, document = historyDocument.value, ownGeneration = currentGeneration()
    if (!current || document?.dataSet !== current.metadataDataSet || !document.isDirty) throw new Error('SCENARIO_VIEW_DRAFT_STALE: 没有待保存的历史定义草稿')
    const documentDirty = (): boolean => document.isDirty
    const isCurrent = () => session.value === current && ownGeneration === currentGeneration() && historyDocument.value === document
    const save = prepareScenarioDefinitionSave({dataSet: document.dataSet, scenarioId: document.scenarioId, views: document.viewSelectors,
      assertCurrent: () => {if (!isCurrent()) throw Error('SCENARIO_VIEW_SCOPE_STALE: 历史定义保存目标已切换')}})
    const receipt = await save()
    if (receipt.state === 'not-submitted') throw Error('缺少历史定义保存回执')
    const followUpError = receipt.followUpError?.message
    if (documentDirty()) {changed(); return followUpError}
    let readbackError: string | undefined
    try {await current.refresh({deferDefinition: true})}
    catch (cause) {readbackError = `历史定义回读失败：${readError(cause)}`}
    if (!isCurrent()) throw new Error('SCENARIO_VIEW_SCOPE_STALE: 历史定义保存回读目标已切换')
    if (!documentDirty()) {document.dispose(); historyDocument.value = null}
    changed()
    return [followUpError, readbackError].filter(Boolean).join('；') || undefined
  }
  function watchDefinitionViews(views: readonly DataView[]): {changed: () => boolean; stop: () => void} {
    let touched = false
    const touch = () => {touched = true}
    const release = views.flatMap(view => DEFINITION_CHANGE_EVENTS.map(event => {
      view.events.on(event, touch)
      return () => view.events.off(event, touch)
    }))
    return {
      changed: () => touched || views.some(view => view.destroyed) || historyDefinitionViews.value.length !== views.length
        || historyDefinitionViews.value.some((view, index) => view !== views[index]),
      stop: () => {release.splice(0).forEach(off => off())},
    }
  }
  async function undoHistoryDraft(): Promise<void> {
    const document = historyDocument.value
    if (!document || !(await document.undo())) throw new Error('没有可撤销的历史定义操作')
    changed()
  }
  async function redoHistoryDraft(): Promise<void> {
    const document = historyDocument.value
    if (!document || !(await document.redo())) throw new Error('没有可重做的历史定义操作')
    changed()
  }
  return {
    /** 提供已保存版本的视图。 */
    historyView,
      /** 供版本检查使用的定义视图。 */
      historyDefinitionViews,
      /** 历史草稿是否偏离原始内容。 */
      historyDraftDirty,
      /** 是否允许为当前配置建立新版本。 */
      historyCanCreate,
    /** 采用指定版本恢复本地编辑内容。 */
    restoreHistoryDraft,
      /** 保存已核对的历史版本草稿。 */
      saveHistoryDraft,
      /** 撤回最近一次版本草稿编辑。 */
      undoHistoryDraft,
      /** 重做最近撤销的版本草稿修改。 */
      redoHistoryDraft,
  }
}

/** 场景历史簇的返回形状。 */
export type DataSetDesignHistory = ReturnType<typeof useDataSetDesignHistory>
