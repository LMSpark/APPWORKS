/**
 * @module app:views/features/workflow/flow-append-user/ui/use-flow-append-user
 * 职责：列表、参数及追加/撤回均复用原DataView与命令owner。
 * 边界：从宿主读取本次步骤及人员目录绑定，结果未知时保留原命令。
 * AI用途：定位步骤上下文、可选人员目录和追加命令的绑定。
 */
import {computed, onBeforeUnmount, reactive, ref, shallowRef, toRaw, watch} from 'vue'
import {buildDataViewKey, type DataView} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, useDataViewState, useSparkComponent} from '@spark-appworks/spark-component'
import {normalizeFlowAppendUserContext, type FlowAppendUserContext} from '@/platform-adapters/resources/system/workflow/manage'
import {FlowAppendInputWorkspace} from '@/platform-adapters/resources/system/workflow/manage/flow-append-user/input-workspace'
import {canRevokeFlowAppendRecord} from '@/platform-adapters/resources/system/workflow/manage/flow-append-user/flow-append-user-records'
import {flowAppendReceiverIds} from '@/platform-adapters/resources/system/workflow/manage/flow-append-user/command-input'
import {captureFlowAppendStep, describeParticipantReadback, queryFlowAppendParticipants} from '@/platform-adapters/resources/system/workflow/manage/flow-append-user/flow-append-user-list'
import {submitApprovalCommand, verifyApprovalCommand} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/command/submit'
const STEP_MODEL = 'WFOBJ_FLOW_RELATIONLINE_STEP'

/** 按调用时的宿主上下文解析步骤视图、嵌入方式及可选人员目录。 */
export type UseFlowAppendUserOptions = Readonly<{
  /** 取得本次加签关联的流程与步骤信息。 */
  context: () => FlowAppendUserContext | Partial<FlowAppendUserContext>
  /** 是否在已有流程页面中嵌入显示。 */
  embedded?: () => boolean
  /** 定位接收人候选的目录视图。 */
  userDirectoryViewKey?: () => string | undefined
  /** 定位当前办理步骤的视图。 */
  stepViewKey: () => string
}>

export function useFlowAppendUser(options: UseFlowAppendUserOptions) {
  const {sparkConsume} = useSparkComponent({type: 'flow-append-user'})
  const pageLoading = ref(false)
  const pageError = ref('')
  const listView = shallowRef<DataView>()
  const listViewKey = computed(() => listView.value?.dataSet?.scenarioId
    ? buildDataViewKey(STEP_MODEL, 'appendParticipants', listView.value.dataSet.scenarioId) : '')
  const stepStateViewKey = computed(() => listView.value?.dataSet?.scenarioId ? buildDataViewKey('AppendStepStates', 'default', listView.value.dataSet.scenarioId) : '')
  const handleStateViewKey = computed(() => listView.value?.dataSet?.scenarioId ? buildDataViewKey('AppendHandleStates', 'default', listView.value.dataSet.scenarioId) : '')
  const revoking = ref(false)
  const commandView = computed(() => {listView.value; return stepView()?.dataSet?.getView('ApprovalCommand') ?? null})
  const commandState = useDataViewState(commandView)
  const commandLocked = computed(() => commandState.resultReplacementBlocked.value || commandState.mutating.value)
  const revokeUnconfirmed = computed(() => {
    commandState.mutating.value; commandState.mutatingError.value; commandState.resultReplacementBlocked.value
    return commandView.value?.hasUnconfirmedSave === true
  })
  const workspace = shallowRef<FlowAppendInputWorkspace>()
  let generation = 0
  let assertListSource: (() => void) | undefined
  let active = true
  const listStatus = ref('')
  // 仅在同一宿主步骤的名单刷新失败时保留核对目标，重试不再发命令。
  let pendingRead: {source: DataView; confirmed: string; target?: readonly string[] | string} | undefined
  const addDialog = reactive({visible: false, loading: false, submitting: false})
  const parameterView = computed(() => workspace.value?.parameters ?? null)
  const parameterState = useDataViewState(parameterView)
  const addCloseDisabled = computed(() => addDialog.loading || addDialog.submitting || commandLocked.value || parameterState.resultReplacementBlocked.value)
  const parameterViewKey = computed(() => workspace.value?.parameters.dataSet?.scenarioId
    ? buildDataViewKey('AppendInput', 'default', workspace.value.parameters.dataSet.scenarioId) : '')
  const optionsViewKey = computed(() => workspace.value?.parameters.dataSet?.scenarioId
    ? buildDataViewKey('AppendOptions', 'default', workspace.value.parameters.dataSet.scenarioId) : '')
  const candidateViewKey = computed(() => {addDialog.loading; addDialog.visible; return workspace.value?.candidateKey ?? ''})
  const contextTitle = computed(() => {addDialog.visible; addDialog.loading; return workspace.value?.active ? workspace.value.title : normalizeFlowAppendUserContext(options.context()).TITLE || '-'})
  const embedded = computed(() => options.embedded?.() === true)

  function stepView(): DataView | undefined {
    const runtime = sparkConsume(PAGE_RUNTIME)
    if (!runtime) return undefined
    const key = options.stepViewKey()
    if (!key) throw Error('追加参与人缺少宿主原步骤完整键')
    return runtime.resolveView(key)
  }
  function assertListCurrent(): DataView {
    const view = listView.value, context = normalizeFlowAppendUserContext(options.context())
    if (!view || pageLoading.value || view.loadingError || (['WFOBJID', 'SendNodeModelId', 'ReceiveNodeModelId', 'LastStepID'] as const).some(field => view.queryContext[field] !== context[field])) throw Error('请先重新查询当前追加参与人列表')
    try {
      if (!assertListSource) throw Error('追加列表缺少原步骤')
      assertListSource()
    } catch (cause) {throw Error('原步骤或列表已变化，请重新查询追加参与人', {cause})}
    return view
  }

  async function loadPageData(): Promise<void> {
    if (!active || revoking.value || addDialog.submitting) return
    await readParticipants()
  }

  async function readParticipants(): Promise<void> {
    if (commandLocked.value || workspace.value?.active || addDialog.loading) {pageError.value = '请先处理或核验原追加/撤回操作'; return}
    const own = ++generation
    listStatus.value = ''
    pageLoading.value = true
    pageError.value = ''
    listView.value = undefined
    assertListSource = undefined
    try {
      const context = normalizeFlowAppendUserContext(options.context())
      const view = stepView()
      if (!view) throw Error('追加参与人原步骤视图未装配')
      if (pendingRead?.source !== view) pendingRead = undefined
      const assertStep = captureFlowAppendStep(view, context)
      const sourceKey = options.stepViewKey()
      const assertTarget = () => {
        const current = normalizeFlowAppendUserContext(options.context())
        if (!active || own !== generation || options.stepViewKey() !== sourceKey || stepView() !== view ||
          (['rowid', 'WFOBJID', 'SendNodeModelId', 'ReceiveNodeModelId', 'LastStepID'] as const).some(field => current[field] !== context[field])) {
          throw Error('追加参与人原目标已变化')
        }
        assertStep()
      }
      const stateViews = ['AppendStepStates', 'AppendHandleStates'].map(name => {
        const state = view.dataSet?.getView(name)
        if (!state) throw Error(`追加参与人缺少正式字典视图:${name}`)
        return state
      })
      const participants = queryFlowAppendParticipants(view, context, assertTarget)
        .then(result => ({result, assertResult: result.captureReadResult()}))
      const [{result, assertResult}] = await Promise.all([participants,
        ...stateViews.map(async state => {await state.refresh(); if (state.loadingError) throw state.loadingError; state.captureReadResult()()})])
      const assertSource = () => {
        assertTarget(); assertResult()
        if (view.dataTable?.getView('appendParticipants') !== result) throw Error('原追加列表已替换')
      }
      assertSource()
      if (pendingRead) {
        const {confirmed, target} = pendingRead
        listStatus.value = target === undefined ? confirmed : `${confirmed}，${describeParticipantReadback(result, target)}`
        pendingRead = undefined
      }
      assertListSource = assertSource
      listView.value = result
    } catch (error) {
      if (own !== generation) return
      const confirmed = pendingRead?.confirmed
      const reason = error instanceof Error ? error.message : '加载追加办理页失败'
      pageError.value = confirmed ? `${confirmed}，列表刷新失败，请重新查询，勿重复提交。${reason}` : reason
    } finally {
      if (own === generation) pageLoading.value = false
    }
  }

  async function refreshConfirmed(confirmed: string, owner?: FlowAppendInputWorkspace, target?: string | readonly string[]): Promise<void> {
    if (!active) return
    if (owner) {
      try {owner.close(); addDialog.visible = false}
      catch (cause) {throw Error(`${confirmed}，原参数清理失败，请核对结果，勿重复提交`, {cause})}
    }
    listStatus.value = ''
    try {
      assertListCurrent()
      const source = stepView()
      if (!source) throw Error('原步骤已释放')
      pendingRead = {source, confirmed, ...(target === undefined ? {} : {target})}
    }
    catch {
      listView.value = undefined
      assertListSource = undefined
      pageError.value = `${confirmed}，原目标已变化，请重新查询，勿重复提交`
      return
    }
    await readParticipants()
  }

  function resetAddDialog(): void {
    if (addDialog.loading || addDialog.submitting || commandLocked.value) return
    try {
      const hadInput = workspace.value?.active === true
      workspace.value?.close(); addDialog.visible = false
      if (hadInput) {try {assertListCurrent()} catch {void loadPageData()}}
    }
    catch (error) {pageError.value = error instanceof Error ? error.message : '原追加参数尚未释放'}
  }

  async function openAddDialog(): Promise<void> {
    if (revoking.value || commandLocked.value || addDialog.loading || workspace.value?.active) return
    pageError.value = ''
    try {
      assertListCurrent()
      const source = stepView(), ds = source?.dataSet, own = generation
      if (!ds) throw Error('追加参数缺少原数据空间')
      if (workspace.value?.parameters.dataSet !== ds) workspace.value = new FlowAppendInputWorkspace({dataSet: ds, stepView, listView: () => listView.value,
        context: options.context, assertCurrent: () => {if (!active || stepView()?.dataSet !== ds) throw Error('原追加数据空间已释放')},
        userDirectory: () => {
          const key = options.userDirectoryViewKey?.(), runtime = sparkConsume(PAGE_RUNTIME)
          const view = key && runtime ? runtime.resolveView(key) : undefined
          if (!view) throw Error('缺少宿主正式人员目录完整键')
          return view
        }})
      addDialog.loading = true; addDialog.visible = true
      await workspace.value.open(() => {if (!active || own !== generation) throw Error('原追加输入已过期')})
    } catch (error) {
      pageError.value = error instanceof Error ? error.message : '加载可追加办理人失败'
      addDialog.visible = false
    } finally {addDialog.loading = false}
  }

  async function submitAddDialog(): Promise<void> {
    if (commandLocked.value || addDialog.loading || addDialog.submitting) return
    addDialog.submitting = true; pageError.value = ''
    try {
      assertListCurrent()
      const owner = workspace.value, ds = owner?.parameters.dataSet
      if (!owner || !ds) throw Error('原追加参数未装配')
      const captured = owner.capture()
      const receivers = flowAppendReceiverIds(captured.input)
      await submitApprovalCommand(ds, captured.input, captured.assertCurrent)
      await refreshConfirmed('加签已确认', owner, receivers)
    } catch (error) {pageError.value = error instanceof Error ? error.message : '添加办理人失败'}
    finally {addDialog.submitting = false}
  }

  async function revokeRecord(value: unknown): Promise<void> {
    if (revoking.value || workspace.value?.active || addDialog.loading || commandLocked.value) return
    const view = listView.value, original = view?.rows.find(row => row === toRaw(value))
    if (!view || !original) return
    revoking.value = true
    pageError.value = ''
    try {
      assertListCurrent()
      const dataSet = view.dataSet, source = stepView(), own = generation, context = normalizeFlowAppendUserContext(options.context())
      if (!dataSet || source?.dataSet !== dataSet) throw Error('撤回追加行缺少原数据空间')
      const assertParent = captureFlowAppendStep(source, context), assertList = view.captureReadResult()
      const assertRow = view.captureReadRow(original, ['rowid', 'WFOBJID', 'STATUS', 'StepState', 'SendNodeModelId', 'ReceiveNodeModelId', 'LastStepID'])
      if (!canRevokeFlowAppendRecord({STATUS: original['STATUS'], StepState: original['StepState']})) return
      const assertInput = () => {
        if (generation !== own || listView.value !== view || stepView() !== source || view.dataSet !== dataSet
          || normalizeFlowAppendUserContext(options.context()).rowid !== context.rowid) throw Error('原撤回追加目标已变化')
        assertListCurrent(); assertParent(); assertList(); assertRow()
      }
      const stepId = original['rowid']
      if (typeof stepId !== 'string' || !stepId.trim()) throw Error('原追加记录缺少步骤键')
      await submitApprovalCommand(dataSet, {action: 'revoke', flowObjectId: original['WFOBJID'], stepId, targetStepViewKey: listViewKey.value}, assertInput)
      await refreshConfirmed('撤回已确认', undefined, stepId)
    } catch (error) {
      pageError.value = error instanceof Error ? error.message : '撤回失败'
    } finally {
      revoking.value = false
    }
  }

  async function verifyOriginalRevoke(): Promise<void> {
    const dataSet = commandView.value?.dataSet
    if (!dataSet || commandState.mutating.value) return
    pageError.value = ''
    try {
      const owner = workspace.value?.active ? workspace.value : undefined
      await verifyApprovalCommand(dataSet)
      await refreshConfirmed('原审批命令已确认', owner)
    }
    catch (error) {pageError.value = error instanceof Error ? error.message : '原审批命令结果仍待核验'}
  }

  watch(() => {const value = normalizeFlowAppendUserContext(options.context()); return [options.stepViewKey(), value.rowid, value.WFOBJID, value.SendNodeModelId, value.ReceiveNodeModelId, value.LastStepID]}, () => {
    pendingRead = undefined
    listStatus.value = ''
    if (!workspace.value?.active && !addDialog.loading && !addDialog.submitting) void loadPageData()
  }, {immediate: true})
  onBeforeUnmount(() => {active = false; generation++; if (!commandLocked.value && !addDialog.loading) workspace.value?.close(); listView.value = undefined})

  return {
    embedded,
    contextTitle,
    pageLoading,
    pageError,
    listStatus,
    listViewKey,
    stepStateViewKey,
    handleStateViewKey,
    revoking,
    commandLocked,
    revokeUnconfirmed,
    verifyOriginalRevoke,
    addDialog,
    parameterViewKey,
    optionsViewKey,
    candidateViewKey,
    addCloseDisabled,
    openAddDialog,
    submitAddDialog,
    resetAddDialog,
    revokeRecord,
    loadPageData,
  }
}
