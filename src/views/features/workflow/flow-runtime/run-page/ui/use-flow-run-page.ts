/**
 * @module app:views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page
 * 职责：办理页装配、办理侧栏与提交流程编排。
 * 边界：消费本次办理上下文与原命令状态，页面回调不能替代审批回执。
 * AI用途：定位办理侧栏、表单前置保存与审批命令的调用顺序。
 */
import {captureHandlingReadback} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback'
import {queryHandlingWaiting} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/command/handling-waiting'
import {flowRouteSignal} from '../../flow-monitor-inputs'
import {computed, onBeforeUnmount, ref, shallowRef, watch} from 'vue'
import {useRouter} from 'vue-router'
import {useSystemPageDirtySource} from '@spark-appworks/spark-app'
import {buildDataViewKey, DataView, RequestState} from '@spark-appworks/spark-data'
import {useDataViewState} from '@spark-appworks/spark-component'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {
  FLOW_DESIGN_SCENARIO_ID,
  FLOW_WORKBENCH_SCENARIO_ID,
  buildAppendUserContext,
  prepareFlowRunDetailPage,
  prepareFlowRunPage,
  type readFlowRuntimeRouteQuery,
  type FlowAppendUserContext,
  type FlowRunPreparedPage,
} from '@/platform-adapters/resources/system/workflow/manage'
import {
  assertFlowRunCurrentNode, readFlowRunBackTargets,
  readFlowRunAllowCreator, readFlowRunForceTargets,
} from '@spark-appworks/spark-approval'
import {FlowRunApprovalInputWorkspace} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace'
import {submitFlowBusinessPage} from '../model/flow-run-business-submit'
import {
  createFlowBusinessPageRegistry,
  createFlowBusinessTabBuilder,
} from '../model/flow-run-business-tab'
import {assertApprovalCommandAvailable, submitApprovalCommand, verifyApprovalCommand} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/command/submit'
import {getVuePageOptions} from '@/registries/vue-page-registry'

const STEP_MODEL = 'WFOBJ_FLOW_RELATIONLINE_STEP'

/** 当前办理入口、运行实例与切换保护。移动入口只改变设计表单的地址优先级。 */
type FlowRunPageOptions = Readonly<{
  /** 从当前系统页的路由快照读取正式流程、模型和步骤身份。 */
  routeQuery: () => ReturnType<typeof readFlowRuntimeRouteQuery>
  /** 获取本次页面调用持有的运行实例，尚未装配时返回空。 */
  getRuntime: () => PageRuntime | undefined
  /** 原办理有待处理工作且导航目标变化时，保护原实例和参数。 */
  navigationBlocked: () => boolean
  /** 由已登记的移动入口决定设计表单地址的优先顺序。 */
  preferMobileForm: boolean
}>

/** 同一次命令按原目标只读核查，保留回执类别，不带入下一次命令。 */
type HandoffQuery=()=>ReturnType<ReturnType<typeof captureHandlingReadback>>

/** 业务回执与复核入口。撤回命令没有提交分支。 */
type ReadbackReceipt=Readonly<{
  /** 已正式确认的动作说明。 */
  label:string
  /** 原提交捕获的只读分支查询，不能用当前参数重建。 */
  readHandoff?:HandoffQuery
}>

export function useFlowRunPage({routeQuery, getRuntime, navigationBlocked, preferMobileForm}: FlowRunPageOptions) {
  const router = useRouter()
  const approvalWorkspace = shallowRef<FlowRunApprovalInputWorkspace>()
  function hasPendingApproval(): boolean {
    const view = getRuntime()?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)?.getView('ApprovalCommand', 'default')
    return view !== undefined && (view.mutating || view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())
  }
  const prepared = shallowRef<FlowRunPreparedPage>()
  const pageLoading = ref(false)
  const pageError = ref('')
  const handleOpen = ref(false)
  const handleLoading = ref(false)
  const handleError = ref('')
  const optionsView = computed(() => {
    prepared.value
    return getRuntime()?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)?.getView('ApprovalOptions', 'default') ?? null
  })
  const optionsState = useDataViewState(optionsView)
  const optionData = computed<Record<string, unknown>>(() => {
    const rows = optionsState.rows.value
    optionsState.requestState.value
    const view = optionsView.value
    if (!view || view.loadingError || rows.length !== 1) return {}
    const row = rows[0]
    if (!row) return {}
    try {view.captureReadRow(row, ['payload'])(); return isRecord(row['payload']) ? row['payload'] : {}}
    catch {return {}}
  })
  const commandView = computed(() => {
    prepared.value
    const view = getRuntime()?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)?.getView('ApprovalCommand')
    return view instanceof DataView ? view : null
  })
  const commandState = useDataViewState(commandView)
  const appendOptionsView = computed(() => {prepared.value; return getRuntime()?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)?.getView('AppendOptions') ?? null})
  const appendOptionsState = useDataViewState(appendOptionsView)
  const appendInputView = computed(() => {appendOptionsState.requestState.value; return getRuntime()?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)?.getView('AppendInput') ?? null})
  const appendInputState = useDataViewState(appendInputView)
  function hasPendingAppendInput(): boolean {
    const ds = getRuntime()?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID), view = ds?.getView('AppendInput')
    return ds?.getView('AppendOptions')?.requestState === RequestState.Loading || (view !== undefined
      && (view.mutating || view.hasUnconfirmedSave || view.rows.length > 0 || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()))
  }
  function hasPendingWork(): boolean {
    return handleLoading.value || hasPendingApproval() || approvalWorkspace.value?.dirty === true || hasPendingAppendInput()
  }
  useSystemPageDirtySource({get isDirty() { return hasPendingWork() }})
  const appendCloseDisabled = computed(() => handleLoading.value || commandState.resultReplacementBlocked.value
    || commandState.mutating.value || appendOptionsState.requestState.value === RequestState.Loading
    || appendInputState.mutating.value || appendInputState.rows.value.length > 0 || appendInputState.resultReplacementBlocked.value)
  const inputLocked = computed(() => {commandState.mutating.value; commandState.requestState.value; return handleLoading.value || hasPendingApproval()})
  const activeFormId = ref('')
  const appendOpen = ref(false)
  const appendContext = shallowRef<FlowAppendUserContext | null>(null)
  const chartOpen = ref(false)
  const chartLoading = ref(false)
  const chartError = ref('')
  const chartPrepared = shallowRef<Awaited<ReturnType<typeof prepareFlowRunDetailPage>> | null>(null)
  const businessRegistry = createFlowBusinessPageRegistry()
  const registeredPaths = computed(() => new Set(getVuePageOptions().map(item => item.path)))
  const buildTab = createFlowBusinessTabBuilder(() => registeredPaths.value)
  let generation = 0
  onBeforeUnmount(() => {
    generation += 1
    unknownRead=undefined
    confirmedRead=undefined
    businessRegistry.clear()
  })

  const businessTabs = computed(() => {
    const source = prepared.value
    return source ? source.formTabs.map(tab => buildTab(tab, router, source)) : []
  })

  function selectBusinessForm(value: string | number): void {
    const key = String(value)
    if (key === activeFormId.value) return
    if (handleLoading.value || hasPendingApproval() || hasPendingAppendInput() || approvalWorkspace.value?.active) {
      handleError.value = '请先确认、核验或取消原办理参数后切换业务表单'
      return
    }
    if (!businessTabs.value.some(tab => tab.tabKey === key)) {handleError.value = '未定位到目标业务表单'; return}
    activeFormId.value = key
    handleError.value = ''
  }

  const activeTab = computed(() => businessTabs.value.find(tab => tab.tabKey === activeFormId.value) ?? businessTabs.value[0])

  const stepViewKey = computed(() => prepared.value?.stepHistoryViewKey
    ?? buildDataViewKey(STEP_MODEL, 'default', FLOW_WORKBENCH_SCENARIO_ID))

  function readCurrentStep() {
    const stepId = prepared.value?.stepId
    if (!stepId) return undefined
    const runtime = getRuntime()
    return runtime?.resolveView(stepViewKey.value)?.rows.find(row => isRecord(row) && String(row['rowid'] ?? '') === stepId && String(row['WFOBJID'] ?? '') === prepared.value?.flowObjectId)
  }

  function assertGeneration(value: number): void {
    if (value !== generation) throw new Error('流程办理目标已失效')
  }

  // 撤回与原次复查须沿用装配时的指定步骤，即使当前路由或新查询仍返回同名记录。
  function assertOriginalStep(prep: FlowRunPreparedPage): void {
    const query = routeQuery()
    if (navigationBlocked() || prep !== prepared.value || query.wfid !== prep.flowObjectId ||
      query.flowid !== prep.flowModelId || query.stepid !== prep.stepId) {
      throw Error('原办理入口或当前步骤已切换')
    }
    prep.assertStepCurrent()
  }

  async function queryHandleOptions(own: number): Promise<Record<string, unknown>> {
    assertGeneration(own)
    const prep = prepared.value, step = readCurrentStep(), view = optionsView.value
    if (!prep || !step || !view) throw Error('办理选项视图或当前步骤尚未装配')
    Object.assign(view.queryContext, {modelId: prep.flowModelId, stepId: String(step['rowid'] ?? ''), busRowId: prep.busRowId, formid: activeTab.value?.tabKey ?? ''})
    await view.refresh()
    assertGeneration(own)
    if (view !== optionsView.value || view.loadingError) throw view.loadingError ?? Error('办理选项视图已变化')
    const row = view.rows[0]
    if (view.rows.length !== 1 || !row) throw Error('办理选项缺少唯一查询结果')
    view.captureReadRow(row, ['payload'])()
    if (!isRecord(row['payload'])) throw Error('办理选项响应结构无效')
    return row['payload']
  }

  // 只保留原命令批次和仍有效的只读入口，不持有另一份审批数据。
  let unknownRead:Readonly<{batchId:string; read:HandoffQuery}>|undefined
  let confirmedRead:Readonly<{source:FlowRunPreparedPage;read:HandoffQuery}>|undefined
  async function verifyOriginalApproval(): Promise<void> {
    if (handleLoading.value) return
    const own = generation
    handleLoading.value = true
    handleError.value = ''
    try {
      const ds = getRuntime()?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)
      if (!ds) throw Error('原审批命令空间未装配')
      const pending=unknownRead
      if (pending?.batchId && ds.saveJournal.batchId===pending.batchId && ds.getView('ApprovalCommand')?.hasUnconfirmedSave) {
        const result=await pending.read()
        assertGeneration(own)
        if (pending!==unknownRead || ds.saveJournal.batchId!==pending.batchId || !ds.getView('ApprovalCommand')?.hasUnconfirmedSave) {
          throw Error('原审批命令已变化，请重查')
        }
        result.assertCurrent()
        handleError.value=result.message
        return
      }
      const confirmed=confirmedRead
      if (confirmed && !hasPendingApproval() && !hasPendingAppendInput()) {
        const ensureOriginal=()=>{
          assertGeneration(own)
          if (confirmed!==confirmedRead || ds!==getRuntime()?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)) throw Error('原办理实例已变化')
          assertOriginalStep(confirmed.source)
        }
        readbackStatus.value='审批提交已确认，正在复查后继办理情况'
        try {
          ensureOriginal()
          const proof=await confirmed.read()
          ensureOriginal()
          proof.assertCurrent()
          readbackStatus.value=`审批提交已确认，已复查原步骤。${proof.message}`
        } catch {
          if (own===generation && confirmed===confirmedRead) readbackStatus.value='审批提交已确认，后继复查失败。请重新核验，勿重复提交。'
        }
        return
      }
      await verifyApprovalCommand(ds)
      assertGeneration(own)
    } catch (error) {
      if (own === generation) handleError.value = error instanceof Error ? error.message : '原审批结果核验失败'
    } finally {
      if (own === generation) handleLoading.value = false
    }
  }

  const readbackStatus = ref('')
  // 只保留本实例已确认动作的原键，重试不创建命令，也不把新实例当作原次回读。
  let pendingReadback: ReadbackReceipt & Readonly<{runtime: PageRuntime; objectId: string; modelId: string; stepId: string; businessKey: string}> | undefined

  async function readConfirmedStep(runtime: PageRuntime, source: FlowRunPreparedPage, receipt: ReadbackReceipt): Promise<void> {
    const {label} = receipt
    if (navigationBlocked() || getRuntime() !== runtime || prepared.value !== source) throw Error(`${label}，原办理目标已变化，请核对原步骤，勿重复操作`)
    pendingReadback = {runtime, objectId: source.flowObjectId, modelId: source.flowModelId, stepId: source.stepId, businessKey: source.busRowId, ...receipt}
    await loadPage()
  }

  async function loadPage(): Promise<void> {
    if (navigationBlocked()) return
    if (hasPendingApproval() || hasPendingAppendInput()) {handleError.value = '原审批命令尚有待提交或待核验状态，请先处理原命令'; return}
    if (approvalWorkspace.value?.dirty) {handleError.value = '请先确认或取消原办理参数'; return}
    if (approvalWorkspace.value?.active) approvalWorkspace.value.close()
    const own = ++generation
    unknownRead=undefined
    confirmedRead=undefined
    readbackStatus.value = ''
    let receipt = pendingReadback
    handleOpen.value = false
    appendOpen.value = false
    appendContext.value = null
    chartOpen.value = false
    chartLoading.value = false
    chartError.value = ''
    chartPrepared.value = null
    pageLoading.value = true
    pageError.value = ''
    prepared.value = undefined
    try {
      const runtime = getRuntime()
      if (!runtime) throw new Error('办理页场景尚未就绪')
      const query = routeQuery()
      if (receipt && (receipt.runtime !== runtime || receipt.objectId !== query.wfid ||
        receipt.modelId !== query.flowid || receipt.stepId !== query.stepid)) {
        pendingReadback = undefined
        receipt = undefined
      }
      const result = await prepareFlowRunPage({
        runtime,
        wfid: query.wfid,
        flowid: query.flowid,
        preferMobileForm,
        ...(query.stepid ? {stepId: query.stepid} : {}),
        assertCurrent: () => assertGeneration(own),
      })
      if (own !== generation) return
      if (receipt) {
        result.assertStepCurrent()
        if (result.flowObjectId !== receipt.objectId || result.flowModelId !== receipt.modelId ||
          result.busRowId !== receipt.businessKey || result.stepId !== receipt.stepId) throw Error('原流程、业务行或步骤已变化')
        const handoff=await receipt.readHandoff?.()
        if (own !== generation) return
        result.assertStepCurrent()
        handoff?.assertCurrent()
        if (receipt.readHandoff) confirmedRead={source:result,read:receipt.readHandoff}
        readbackStatus.value = `${receipt.label}，已回读原步骤。${handoff?.message??'后继办理结果请在工作台核对。'}`
        pendingReadback = undefined
      }
      prepared.value = result
      activeFormId.value = prepared.value.formTabs[0]?.tabKey ?? ''
    } catch (error) {
      if (own !== generation) return
      const message = error instanceof Error ? error.message : '加载办理页失败'
      pageError.value = receipt ? `${receipt.label}，原步骤回读失败。重试只重新查询，请勿重复操作。${message}` : message
    } finally {
      if (own === generation) pageLoading.value = false
    }
  }

  async function retryPage(reload: () => Promise<void>): Promise<void> {
    if (handleLoading.value) return
    if (hasPendingApproval() || hasPendingAppendInput()) {handleError.value = '原审批命令尚有待提交或待核验状态，不能重建运行实例'; return}
    if (approvalWorkspace.value?.dirty) {handleError.value = '请先确认或取消原办理参数，不能重建运行实例'; return}
    if (pendingReadback && !navigationBlocked()) {
      if (!pageLoading.value) await loadPage()
      return
    }
    await reload()
    await loadPage()
  }

  async function openHandlePanel(): Promise<void> {
    if (navigationBlocked()) return
    const own = generation
    handleLoading.value = true
    handleError.value = ''
    try {
      if (hasPendingApproval() || hasPendingAppendInput()) throw Error('请先处理或核验原审批命令')
      if (approvalWorkspace.value?.active) {handleOpen.value = true; return}
      const step = readCurrentStep(), prep = prepared.value
      if (!prep || !step) throw Error('未定位到当前办理步骤')
      const ds = getRuntime()?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)
      if (!ds) throw Error('办理参数空间未装配')
      // 同键重读也会替换原步骤查询，选项和参数不能沿用上一轮的办理依据。
      const history = getRuntime()?.resolveView(stepViewKey.value)
      if (!history) throw Error('未定位到原办理步骤视图')
      const checkStep = history.captureReadRow(step, ['rowid', 'WFOBJID'])
      if (activeTab.value?.routeError) throw Error(activeTab.value.routeError)
      const formid = activeTab.value?.tabKey ?? ''
      const originalQuery = routeQuery()
      // 读取本人待办前先验证入口，读回后同时复核两次查询。
      const assertSource = () => {
        assertGeneration(own)
        const currentQuery = routeQuery()
        if (currentQuery.wfid !== originalQuery.wfid || currentQuery.flowid !== originalQuery.flowid || currentQuery.stepid !== originalQuery.stepid) throw Error('流程办理目标已变化，请取消原参数后重新加载')
        if ((activeTab.value?.tabKey ?? '') !== formid) throw Error('业务表单已变化，请取消原办理参数后重新打开')
        try {
          checkStep()
          if (getRuntime()?.resolveView(stepViewKey.value) !== history || readCurrentStep() !== step) throw Error('步骤视图或原行已替换')
        } catch (cause) {throw Error('原办理步骤查询已变化，请关闭后重新办理', {cause})}
        prep.assertFormCurrent(formid)
      }
      assertSource()
      const assertWaiting = await queryHandlingWaiting(ds, step, prep.flowModelId)
      const assertTarget = () => {assertSource(); assertWaiting()}
      assertTarget()
      assertFlowRunCurrentNode(await queryHandleOptions(own), step['ReceiveNodeModelId'])
      assertTarget()
      let workspace = approvalWorkspace.value
      if (workspace?.inputs.dataSet !== ds) {
        workspace = new FlowRunApprovalInputWorkspace({dataSet: ds, userDirectory: () => {
          const key = prepared.value?.userDirectoryViewKey
          const view = key ? getRuntime()?.resolveView(key) : undefined
          if (!view) throw Error('办理人员正式目录未装配')
          return view
        }, assertCurrent: () => {
          if (getRuntime()?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID) !== ds || ds.destroyed) throw Error('原办理参数实例已失效')
        }})
        approvalWorkspace.value = workspace
      }
      await workspace.open({flowObjectId: prep.flowObjectId, modelId: prep.flowModelId, stepId: prep.stepId, busRowId: prep.busRowId, formid}, assertTarget)
      assertTarget()
      handleOpen.value = true
    } catch (error) {
      if (own === generation) handleError.value = error instanceof Error ? error.message : '加载办理选项失败'
    } finally {
      if (own === generation) handleLoading.value = false
    }
  }

  function closeHandlePanel(): void {
    if (handleLoading.value) return
    try {approvalWorkspace.value?.close(); handleOpen.value = false; handleError.value = ''}
    catch (error) {handleError.value = error instanceof Error ? error.message : '取消办理参数失败'}
  }

  async function runParameterAction(action: 'submit' | 'back' | 'forceBack' | 'toCreator'): Promise<void> {
    if (handleLoading.value) return
    const own = generation
    handleLoading.value = true
    handleError.value = ''
    confirmedRead=undefined
    readbackStatus.value = ''
    const workspace = approvalWorkspace.value
    const submission = {confirmed: false}
    try {
      const source = prepared.value, runtime = getRuntime()
      if (!workspace || !source || !runtime) throw Error('请先打开办理参数')
      // 异步预检前固定本次业务表单。无表单流程可直接办理，已声明的表单须等待挂载。
      const formKey = activeTab.value?.tabKey
      const activePage = formKey ? businessRegistry.get(formKey) : null
      if (formKey && !activePage) throw Error('业务表单尚未就绪，请加载后再办理')
      if (action === 'submit') await workspace.refreshContinuation()
      const captured = workspace.capture(action)
      const ds = workspace.inputs.dataSet
      if (!ds) throw Error('原办理参数空间已失效')
      const command = ds.getView('ApprovalCommand', 'default')
      if (!command) throw Error('原审批命令视图未装配')
      const readHandoff = captureHandlingReadback(ds, source, {
        selectedTargets:captured.selectedTargets, current:() => getRuntime()?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID),
      })
      await assertApprovalCommandAvailable(ds, captured.input)
      const assertCurrent = () => {
        assertGeneration(own)
        if (command.destroyed || ds.getView('ApprovalCommand', 'default') !== command) throw Error('原审批命令视图已变化')
        captured.assertCurrent()
        if (activeTab.value?.tabKey !== formKey || (formKey && businessRegistry.get(formKey) !== activePage)) {
          throw Error('业务表单实例已变化，请核对表单后再办理')
        }
      }
      const submitted = await submitFlowBusinessPage({page: activePage, payload: captured.payload,
        assertCurrent,
        isUnconfirmed: () => command.hasUnconfirmedSave,
        submit: async assertReady => {
          assertCurrent()
          try {
            await submitApprovalCommand(ds, captured.input, assertReady)
            submission.confirmed = true
          } catch (error) {
            const batchId=ds.saveJournal.batchId
            if (own===generation && batchId && command.hasUnconfirmedSave) {
              unknownRead={batchId,read:()=>{
                assertOriginalStep(source)
                return readHandoff('unknown')
              }}
            }
            throw error
          }
        },
      })
      assertGeneration(own)
      if (!submitted) return
      workspace.close(); handleOpen.value = false; handleLoading.value = false
      await readConfirmedStep(runtime, source, {label:'审批提交已确认', readHandoff:()=>readHandoff('confirmed')})
    } catch (error) {
      if (own === generation) {
        if (submission.confirmed && workspace) {workspace.close(); handleOpen.value = false}
        const message = error instanceof Error ? error.message : '办理失败'
        handleError.value = submission.confirmed && !message.includes('已确认') ? `审批提交已确认；请核对后续页面结果，不重复办理：${message}` : message
      }
    } finally {
      if (own === generation) handleLoading.value = false
    }
  }

  const submitFlow = () => runParameterAction('submit')
  const backByHistory = () => runParameterAction('back')
  const forceBack = () => runParameterAction('forceBack')
  const backToCreator = () => runParameterAction('toCreator')

  function openAppendDialog(): void {
    if (navigationBlocked() || appendOpen.value) return
    if (approvalWorkspace.value?.active || hasPendingApproval() || hasPendingAppendInput()) {handleError.value = '请先确认、取消办理参数或核验原审批命令'; return}
    handleError.value = ''
    try {
      const view = getRuntime()?.resolveView(stepViewKey.value)
      const step = readCurrentStep()
      if (!view || !step) throw Error('当前步骤不支持加签')
      appendContext.value = buildAppendUserContext(view, step)
      appendOpen.value = true
    } catch (error) {
      handleError.value = error instanceof Error ? error.message : '读取加签步骤失败'
    }
  }

  async function revokeCurrentStep(): Promise<void> {
    if (handleLoading.value) return
    if (navigationBlocked()) return
    const own = generation
    handleLoading.value = true
    handleError.value = ''
    try {
      if (approvalWorkspace.value?.active) throw Error('请先确认或取消原办理参数后再撤回')
      confirmedRead=undefined
      readbackStatus.value = ''
      const step = readCurrentStep()
      const prep = prepared.value
      if (!prep || !step) throw new Error('未定位到当前办理步骤')
      const runtime = getRuntime()
      const ds = runtime?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)
      const command = ds?.getView('ApprovalCommand', 'default')
      if (!runtime || !ds || !command) throw Error('审批命令视图未装配')
      const assertCurrent = () => {
        try {
          assertGeneration(own)
          assertOriginalStep(prep)
          if (getRuntime() !== runtime || runtime.getDataSet(FLOW_WORKBENCH_SCENARIO_ID) !== ds ||
            ds.getView('ApprovalCommand', 'default') !== command || command.destroyed || readCurrentStep() !== step) {
            throw Error('撤回实例或原步骤行已替换')
          }
        } catch (cause) {throw Error('原撤回目标已变化，请重新加载后核对', {cause})}
      }
      assertCurrent()
      await submitApprovalCommand(ds, {action: 'revoke', flowObjectId: prep.flowObjectId, stepId: prep.stepId}, assertCurrent)
      try {assertCurrent()}
      catch (cause) {throw Error('撤回已确认，原目标已变化，请核对原步骤，不重复撤回', {cause})}
      handleOpen.value = false
      handleLoading.value = false
      await readConfirmedStep(runtime, prep, {label:'撤回已确认'})
    } catch (error) {
      if (own === generation) handleError.value = error instanceof Error ? error.message : '撤回失败'
    } finally {
      if (own === generation) handleLoading.value = false
    }
  }

  watch(() => chartOpen.value ? chartPrepared.value : null, (graph, _, cleanup) => {
    if (!graph) return
    cleanup(graph.observeHistory(() => {
      if (!chartOpen.value || chartPrepared.value !== graph) return
      chartPrepared.value = null
      chartError.value = '流程设计、步骤或待办查询已变化，请重新读取流程图'
    }))
  })

  // 弹窗自己持有加载状态。关闭后立即允许重开，旧请求不得继续查询或更新新弹窗。
  let chartRevision = 0
  watch(chartOpen, open => {
    if (open) return
    chartRevision++
    chartLoading.value = false
    chartPrepared.value = null
    chartError.value = ''
  }, {flush: 'sync'})

  function openFlowChart(): void {
    if (chartOpen.value || navigationBlocked()) return
    void loadFlowChart(++chartRevision)
  }

  async function loadFlowChart(revision: number): Promise<void> {
    const own = generation
    const active = () => revision === chartRevision && chartOpen.value && own === generation
    chartOpen.value = true
    chartLoading.value = true
    chartError.value = ''
    chartPrepared.value = null
    try {
      const runtime = getRuntime()
      if (!runtime) throw new Error('缺少页面运行实例')
      const query = routeQuery()
      const assertChart = () => {
        if (!active() || runtime !== getRuntime()) throw Error('原流程图已关闭或切换')
      }
      const result = await prepareFlowRunDetailPage({
        runtime,
        wfid: query.wfid,
        flowid: query.flowid,
        assertCurrent: assertChart,
      })
      assertChart()
      chartPrepared.value = result
    } catch (error) {
      if (active()) chartError.value = error instanceof Error ? error.message : '加载流程图失败'
    } finally {
      if (active()) chartLoading.value = false
    }
  }

  const backNodeOptions = computed(() => readFlowRunBackTargets(optionData.value))
  const forceBackNodeOptions = computed(() => readFlowRunForceTargets(optionData.value))
  const allowCreator = computed(() => readFlowRunAllowCreator(optionData.value))
  watch(() => [getRuntime(), flowRouteSignal(routeQuery)] as const, () => {
    if (getRuntime()) void loadPage()
  }, {immediate: true})

  return {
    FLOW_DESIGN_SCENARIO_ID,
    prepared,
    pageLoading,
    pageError,
    readbackStatus,
    handleOpen,
    handleLoading,
    handleError,
    inputLocked,
    backNodeOptions,
    forceBackNodeOptions,
    allowCreator,
    businessTabs,
    activeFormId,
    selectBusinessForm,
    activeTab,
    businessRegistry,
    appendOpen,
    appendCloseDisabled,
    appendContext,
    chartOpen,
    chartLoading,
    chartError,
    chartPrepared,
    stepViewKey,
    loadPage,
    retryPage,
    hasPendingWork,
    openHandlePanel,
    closeHandlePanel,
    submitFlow,
    verifyOriginalApproval,
    revokeCurrentStep,
    backByHistory,
    forceBack,
    backToCreator,
    openAppendDialog,
    openFlowChart,
  }
}
