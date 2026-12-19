/**
 * @module app:views/features/data-platform/data-set-management/design/ui/use-data-set-design-parameters
 * 职责：输入参数设置窗口、运行 Plan 状态与续发布，以及参数引用检查。
 * 边界：参数保存、重读与引用检查均经设计会话/元数据视图；本簇只组织窗口状态与结果呈现，未知提交不自动重发。
 * AI用途：输入参数保存/核验提示、运行 Plan 状态条或参数窗口无法关闭时从这里入手。
 */
import {computed} from 'vue'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import { DataSpaceDesignApi } from '@/platform-adapters/resources/data-space/design/data-space-design-contract'
import type {DataSetDesignPending} from './use-data-set-design-pending'
import type {DataSetDesignState} from './use-data-set-design-state'

/** 参数簇输入：共享页面状态与待处理判定。 */
export type DataSetDesignParametersOptions = Readonly<{
  /** 本次设计会话持有的选择与编辑状态。 */
  state: DataSetDesignState;
  /** 当前尚未完成的编辑或写入。 */
  pending: DataSetDesignPending
}>

/** 创建输入参数簇。 */
export function useDataSetDesignParameters(options: DataSetDesignParametersOptions) {
  const {
    session, revision, busy, error, actionError, actionMessage, selectedId, parameterOpen, parameterRowEditing, view, changed, readError, isActive,
  } = options.state
  const {releasedSession} = options.pending
  const canCloseParameters = computed(() => !busy.value && parameterState.value.status === 'idle')
  const parameterVisible = computed({get: () => parameterOpen.value, set: value => {if (!value) closeParameters()}})
  const parameterViewKey = computed(() => session.value?.metadataDataSet.scenarioId
    ? buildDataViewKey('Base_DataSet', 'default', session.value.metadataDataSet.scenarioId) : undefined)
  const runtimePlanLabels = {
    pending: '正在处理运行 Plan',
    deferred: '运行 Plan 待发布。请先处理其他元数据草稿，再继续。',
    retry: '运行 Plan 发布仍待处理。核对当前错误后可继续。',
    unknown: '运行 Plan 提交结果未知，请核验原文件。',
  }
  const runtimePlanState = computed(() => {
    revision.value
    const current = session.value
    if (!current || current.metadataDataSet.destroyed) return {status: 'idle', message: undefined} as const
    return current.getRuntimeDataSetPlanState()
  })
  const parameterState = computed(() => {
    revision.value
    try {
      const current = session.value
      const currentView = view('Base_DataSet')
      const row = currentView?.rows[0]
      if (!current || !currentView || !row || currentView.rows.length !== 1 || currentView.getPkKey(row) !== current.targetId
        || currentView.fieldAccess(row, 'inputParams').read !== 'visible') throw new Error('当前参数声明不可读')
      const state = current.getInputParameterState()
      DataSpaceDesignApi.readInputParameters({value: currentView.getEditingRow(current.targetId)?.['inputParams'], editable: true})
      return {...state, error: '', writable: currentView.fieldAccess(row, 'inputParams').write === 'allowed'
        && currentView.editActionState(row) === 'enabled'}
    } catch (cause) {return {status: 'idle', pending: false, writable: false, error: readError(cause)}}
  })
  const inspection = computed(() => {
    revision.value
    if (selectedId.value !== 'parameters') return {result: null, error: ''}
    try {return {result: session.value?.inspectInputParameters() ?? null, error: ''}} catch (cause) {return {result: null, error: readError(cause)}}
  })
  async function resumeRuntimeDataSetPlan(): Promise<void> {
    const current = session.value
    if (!current || busy.value) return
    busy.value = true
    try {
      const operation = current.resumeRuntimeDataSetPlan()
      changed()
      await operation
    } catch (cause) {
      if (session.value === current && releasedSession(cause)) error.value = readError(cause)
    } finally {
      if (isActive() && session.value === current) {busy.value = false; changed()}
    }
  }
  async function parameterAction(action: 'save' | 'verify'): Promise<void> {
    const current = session.value
    if (!current || busy.value) return
    busy.value = true; actionError.value = ''; actionMessage.value = ''
    try {
      if (action === 'save') await current.saveInputParameters({})
      else await current.reloadInputParameters({discardPending: parameterState.value.status === 'unsubmitted'
        || (parameterState.value.status === 'readback' && parameterState.value.pending)})
      if (!isActive() || session.value !== current) return
      const parameterFlow = current.getInputParameterState()
      if (parameterFlow.pending) actionMessage.value = '原输入参数提交已回读确认；仍有未保存修改，请继续保存或放弃'
      else {
        if (action === 'save') parameterOpen.value = false
        actionMessage.value = action === 'save' ? '输入参数已保存并回读确认' : '已重新读取当前原生声明；未重复提交'
      }
    } catch (cause) {if (isActive() && session.value === current) actionError.value = readError(cause)}
    finally {if (isActive() && session.value === current) {busy.value = false; changed()}}
  }
  function saveParameters(): Promise<void> {
    if (parameterRowEditing.value) return Promise.resolve()
    if (!parameterState.value.pending) {closeParameters(); return Promise.resolve()}
    return parameterAction('save')
  }
  function verifyParameters(): Promise<void> {return parameterAction('verify')}
  function cancelParameters(): void {
    const current = session.value
    if (!current || busy.value) return
    try {
      if (current.getInputParameterState().status !== 'idle') return
      view('Base_DataSet')?.discardPendingChanges([current.targetId])
      actionError.value = ''; actionMessage.value = '已放弃本地修改'; changed()
    } catch (cause) {actionError.value = readError(cause)}
  }
  function closeParameters(): void {
    // Dialog may emit false again after a successful save's close animation.
    if (!parameterOpen.value || !canCloseParameters.value) return
    if (parameterState.value.pending) cancelParameters()
    if (!parameterState.value.pending) parameterOpen.value = false
  }
  return {
    /** 检查参数草稿能否安全关闭。 */
    canCloseParameters,
      /** 标记参数区域是否可见。 */
      parameterVisible,
      /** 定位输入参数的视图地址。 */
      parameterViewKey,
      /** 向使用者解释运行方案各阶段的名称。 */
      runtimePlanLabels,
      /** 运行方案的生成与持久化进度。 */
      runtimePlanState,
      /** 维护参数编辑与提交状态。 */
      parameterState,
      /** 记录当前参数检查的结果。 */
      inspection,
    /** 按原提交状态继续核验运行方案。 */
    resumeRuntimeDataSetPlan,
      /** 提交当前输入参数修改。 */
      saveParameters,
      /** 核对原参数提交的正式结果。 */
      verifyParameters,
      /** 结束当前输入参数编辑。 */
      closeParameters,
  }
}

/** 参数簇的返回形状。 */
export type DataSetDesignParameters = ReturnType<typeof useDataSetDesignParameters>
