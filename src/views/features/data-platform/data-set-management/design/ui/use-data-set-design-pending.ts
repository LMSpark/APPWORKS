/**
 * @module app:views/features/data-platform/data-set-management/design/ui/use-data-set-design-pending
 * 职责：汇总设计页各编辑簇、元数据视图与输入参数的待处理/未确认状态。
 * 边界：只读判定；不决定保存、不替代各 DataView 的 dirty/pending 来源；会话已释放时按释放语义放行。
 * AI用途：关闭保护、切换阻断与“请先处理本地修改”提示的统一判定入口。
 */
import {computed} from 'vue'
import type {DataSetDesignHistory} from './use-data-set-design-history'
import type {DataSetDesignState} from './use-data-set-design-state'

/** 待处理判定输入：共享页面状态与历史簇的只读状态。 */
export type DataSetDesignPendingOptions = Readonly<{
  /** 本次设计会话持有的选择与编辑状态。 */
  state: DataSetDesignState;
  /** 当前配置的历史操作与版本。 */
  history: DataSetDesignHistory
}>

/** 创建待处理判定簇。 */
export function useDataSetDesignPending(options: DataSetDesignPendingOptions) {
  const {
    session, revision, busy, historyPending, parameterRowEditing, layoutEdit, activeFieldRemovalId, dataProcessPending,
    fileFieldEditing, fieldCreatePending, modelRemovalPending, viewEditorPending, sourceEditorPending, fieldEditorPending,
    modelConfigPending, modelCreatePending, modelSourcePending, relationEditorPending, cascadeEditorPending, view,
  } = options.state
  const {historyView} = options.history
  function releasedSession(cause: unknown): boolean {
    const message = cause instanceof Error ? cause.message : String(cause)
    return session.value?.metadataDataSet.destroyed === true
      || message.startsWith('DATA_SPACE_METADATA_SCOPE')
      || message.startsWith('DATA_SPACE_DESIGN_SESSION_DISPOSED')
      || message.startsWith('DATA_SPACE_DESIGN_SESSION_STALE')
      || message.startsWith('SPARK_EXECUTION_SCOPE_STALE')
      || message.startsWith('DATA_VIEW_SOURCE_STALE')
      || message.startsWith('DATA_VIEW_QUERY_IDENTITY')
  }
  function isPending(includeLayout = true): boolean {
    if (session.value?.metadataDataSet.destroyed) return false
    if (historyPending.value) return true
    try {
      if ((historyView.value?.getSourceHistoryStatus().state === 'unknown')
        || historyView.value?.getSourceHistoryStatus().state === 'pending') return true
    } catch (cause) {if (!releasedSession(cause)) return true}
    if (parameterRowEditing.value) return true
    if (layoutEdit.value?.rebuild) return true
    if (activeFieldRemovalId.value) return true
    if (includeLayout && layoutEdit.value?.pending) return true
    if (busy.value || dataProcessPending.value || fileFieldEditing.value || fieldCreatePending.value || modelRemovalPending.value || viewEditorPending.value || sourceEditorPending.value || fieldEditorPending.value || modelConfigPending.value || modelCreatePending.value || modelSourcePending.value || relationEditorPending.value || cascadeEditorPending.value) return true
    const current = session.value
    if (!current) return false
    try {
      const state = current.getInputParameterState()
      const definitions = ['DataTableBindingDefinition', 'DataViewDefinition', 'DataResourceRelationDefinition', 'DataViewCascadeDefinition'].map(view)
      const fields = view('Base_DataModel_Field')
      const models = view('Base_DataModel')
      return state.pending || state.status !== 'idle' || current.hasPendingSourceInputs() || current.hasPendingFieldEdits() || fields?.hasEditingChanges() === true || fields?.dirtyTracking.hasPendingChanges() === true
        || current.hasPendingModelEdits() || current.hasPendingModelRemovals() || current.hasPendingModelCreate() || current.hasPendingModelSourceEdits() || models?.hasEditingChanges() === true || models?.dirtyTracking.hasPendingChanges() === true
        || definitions.some(definition => definition?.hasEditingChanges() === true || definition?.dirtyTracking.hasPendingChanges() === true)
        || current.viewState?.dirty === true || current.viewState?.saveStatus !== 'idle' && current.viewState !== null
    } catch (cause) {return !releasedSession(cause)}
  }
  const hasPending = computed(() => {revision.value; return isPending()})
  const definitionPending = computed(() => {revision.value; return isPending(false)})
  return {
    /** 已经结束的原设计会话。 */
    releasedSession,
    /** 判断指定操作是否仍待确认。 */
    isPending,
    /** 检查本次会话是否存在未决编辑。 */
    hasPending,
    /** 场景定义是否仍有待处理的变更。 */
    definitionPending}
}

/** 待处理判定簇的返回形状。 */
export type DataSetDesignPending = ReturnType<typeof useDataSetDesignPending>
