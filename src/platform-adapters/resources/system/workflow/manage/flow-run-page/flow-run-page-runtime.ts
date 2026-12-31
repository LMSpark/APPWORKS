/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime
 * 职责：办理页装配：刷新实例、表单候选与步骤上下文。
 * 边界：按运行实例核表单和步骤，页面装配不提交审批。
 * AI用途：按实例及模型装配业务表单与历史，切换目标后重新取得证明。
 */
import {captureUniqueFlowStep} from '../flow-step-identity'
import {buildDataViewKey, type DataSet, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {FLOW_DESIGN_SCENARIO_ID} from '../flow-design-client'
import {FLOW_MONITOR_SCENARIO_ID, FLOW_WORKBENCH_SCENARIO_ID} from '../flow-runtime-client'
import type {FlowAppendUserContext} from '../flow-append-user'
import {captureFlowAppendStep} from '../flow-append-user/flow-append-user-list'
import {text as formText} from '@/platform-adapters/resources/wire-value-shared'

const FLOW_OBJ_MODEL = 'WFOBJ_FLOW'
const FORM_MODEL = 'WFM_WORKFORM'
const OBJ_FORM_MODEL = 'WFOBJ_FLOW_FORM'
const STEP_MODEL = 'WFOBJ_FLOW_RELATIONLINE_STEP'

/** 业务表单页签的身份、标签、来源路径、参数和表单键。 */
export type FlowRunFormRecord = Readonly<{
  /** 在本次调用内定位办理标签页。 */
  tabKey: string
  /** 展示给使用者的名称，独立于关联键。 */
  label: string
  /** 表单登记采用的来源路径。 */
  sourcePath: string
  /** 打开表单时附带的查询内容。 */
  queryString: string
  /** 在办理实例内定位对应表单的键。 */
  formKey: string
}>

/** 办理页本次实例、模型、业务行与步骤身份，以及表单、历史和人员视图的使用条件。 */
export type FlowRunPreparedPage = Readonly<{
  /** 当前流程实例的展示标题。 */
  instanceTitle: string
  /** 定位本次办理所对应的流程对象。 */
  flowObjectId: string
  /** 流程实例或节点所属的流程模型标识。 */
  flowModelId: string
  /** 关联业务单据的原始行键。 */
  busRowId: string
  /** 关联本次办理或回读的原步骤标识。 */
  stepId: string
  /** 当前办理页可打开的表单标签。 */
  formTabs: readonly FlowRunFormRecord[]
  /** 办理时重核原表单来源与可读字段。空键仅适用于原查询确无可用表单。 */
  assertFormCurrent: (key: string) => void
  /** 用于选择办理人的用户目录视图地址。 */
  userDirectoryViewKey: DataViewKey
  /** 用于读取办理历史的视图地址。 */
  stepHistoryViewKey: DataViewKey
  /** 业务详情没有办理步骤，也须复核装配时的实例与整次步骤查询。 */
  assertHistoryCurrent: () => void
  /** 撤回依赖原实例和指定步骤的查询，不要求业务表单参与。 */
  assertStepCurrent: () => void
}>

/** 无需办理资格的查证输入，业务详情、运行详情和办理页共用同一份查询范围。 */
export type FlowHandoverSource=Pick<FlowRunPreparedPage,'flowObjectId'|'flowModelId'|'busRowId'|'assertHistoryCurrent'>

function requireView(view: DataView | undefined, modelName: string): DataView {
  if (!view || view.destroyed) throw new Error(`流程办理缺少正式 ${modelName} 视图`)
  return view
}

/** 工作台选项和命令对同一正式实例需要核验的输入。 */
type FlowWorkbenchInstanceTarget = Readonly<{
  /** 取自原步骤所属的流程实例或待提交命令。 */
  objectId: unknown
  /** 选项和办理提交指定的流程模型键。 */
  modelId?: string
  /** 选项和办理提交使用的业务行键，空串代表正式无业务行。 */
  businessRowId?: string
}>

/** 从工作台原查询捕获完整唯一的目标及可读字段，供选项接纳与命令派发重核。 */
export function captureFlowWorkbenchInstance(view: DataView | undefined, target: FlowWorkbenchInstanceTarget): () => void {
  const object = view?.rows[0]
  if (!view || view.loadingError || view.rows.length !== 1 || view.total !== 1 || view.countReported === false
    || view.nextPageAvailable === true || !object || typeof target.objectId !== 'string' || !target.objectId.trim()
    || object['rowid'] !== target.objectId) {
    throw Error('审批工作台缺少匹配的唯一正式实例')
  }
  const assertObject = view.captureReadRow(object, target.businessRowId === undefined
    ? ['rowid', 'WFMID'] : ['rowid', 'WFMID', 'BusTblObjID'])
  const modelId = object['WFMID']
  if (typeof modelId !== 'string' || !modelId.trim() || (target.modelId !== undefined && modelId !== target.modelId)) {
    throw Error('审批流程模型与正式实例不符')
  }
  if (target.businessRowId !== undefined) {
    const businessRowId = object['BusTblObjID']
    if ((businessRowId === null ? '' : businessRowId) !== target.businessRowId) throw Error('审批业务行与正式实例不符')
  }
  return assertObject
}

/** 独立重读原流程实例。决定发送和后继交接只复核绑定，结束状态由结束分支另核。 */
export async function queryHandlingInstance(ds: DataSet, target: Required<FlowWorkbenchInstanceTarget>, guard: () => void) {
  guard()
  const view = ds.getView(FLOW_OBJ_MODEL, 'handlingInstance')
  if (!view || view === ds.getView(FLOW_OBJ_MODEL) || view.queryConfig.cacheType !== 'none'
    || typeof target.objectId !== 'string' || !target.objectId.trim()) throw Error('缺少独立的原实例复查视图')
  view.queryContext = {rowid: target.objectId}
  const result = await view.requestRefresh({defer:false})
  guard()
  if (result.refreshStatus !== 'read' || !view.isCompleteResult(1)) throw Error('原实例复查失败')
  const checkRow = captureFlowWorkbenchInstance(view, target)
  const checkResult = view.captureReadResult()
  const assertCurrent = () => {
    guard()
    checkResult()
    checkRow()
    if (ds.getView(FLOW_OBJ_MODEL, 'handlingInstance') !== view || view.queryContext['rowid'] !== target.objectId
      || view.queryConfig.cacheType !== 'none') throw Error('原实例复查结果已变化')
  }
  assertCurrent()
  return {view, assertCurrent}
}

function assertCompleteForms(view: DataView): void {
  if (view.total !== view.rows.length || view.countReported === false || view.nextPageAvailable === true) {
    throw Error('流程表单查询结果不完整')
  }
  const keys = new Set<string>()
  for (const row of view.rows) {
    view.captureReadRow(row, ['rowid'])()
    const key = row['rowid']
    if (typeof key !== 'string' || key.length === 0 || key !== key.trim() || keys.has(key)) throw Error('流程表单行键无效或重复')
    keys.add(key)
  }
}

function formLabel(view: DataView, row: DataView['rows'][number], fallback: string): string {
  if (view.fieldAccess(row, 'FormName').read !== 'visible') return fallback
  view.captureReadRow(row, ['FormName'])()
  return formText(row['FormName']) || fallback
}

function assertUniqueFormKeys(tabs: readonly FlowRunFormRecord[]): void {
  if (new Set(tabs.map(tab => tab.formKey)).size !== tabs.length) throw Error('正式流程表单身份重复')
}

function readInstanceForms(view: DataView, objectId: string, proofs: Map<string, () => void>): FlowRunFormRecord[] {
  assertCompleteForms(view)
  const tabs = view.rows.map((row, index) => {
    const assertRow = view.captureReadRow(row, ['rowid', 'WFOBJID', 'FORMID', 'FormPath', 'FormParams'])
    assertRow()
    if (row['WFOBJID'] !== objectId) throw Error('业务表单与当前流程实例不符')
    const key = formText(row['FORMID'])
    const sourcePath = formText(row['FormPath'])
    const params = row['FormParams']
    if (!key || key !== row['FORMID'] || !sourcePath || (params !== null && typeof params !== 'string')) throw Error('正式业务表单身份、路径或参数无效')
    proofs.set(key, assertRow)
    return {tabKey: key, formKey: key, sourcePath, queryString: formText(params), label: formLabel(view, row, `业务页 ${index + 1}`)}
  })
  assertUniqueFormKeys(tabs)
  return tabs
}

type DesignFormSource = Readonly<{objectId: string; modelId: string; preferMobile: boolean}>
function readDesignForms(view: DataView, instance: DesignFormSource, proofs: Map<string, () => void>): FlowRunFormRecord[] {
  assertCompleteForms(view)
  const tabs: FlowRunFormRecord[] = []
  const emptyPaths: Array<() => void> = []
  const [preferredPath, alternatePath] = instance.preferMobile ? ['mobileUrl', 'URL'] as const : ['URL', 'mobileUrl'] as const
  for (const [index, row] of view.rows.entries()) {
    const assertPath = view.captureReadRow(row, ['rowid', 'FlowID', preferredPath])
    assertPath()
    if (row['FlowID'] !== instance.modelId) throw Error('设计表单与当前流程模型不符')
    let sourcePath = formText(row[preferredPath])
    const assertAlternate = sourcePath ? undefined : view.captureReadRow(row, [alternatePath])
    if (assertAlternate) {
      assertAlternate()
      sourcePath = formText(row[alternatePath])
    }
    if (!sourcePath) {
      emptyPaths.push(() => {assertPath(); assertAlternate?.()})
      continue
    }
    const assertKey = view.captureReadRow(row, ['FORMID'])
    assertKey()
    const key = formText(row['FORMID'])
    if (!key || key !== row['FORMID']) throw Error('正式设计表单身份无效')
    proofs.set(key, () => {assertPath(); assertAlternate?.(); assertKey()})
    const queryString = `flowobjid=${encodeURIComponent(instance.objectId)}&formkey=${encodeURIComponent(key)}`
    tabs.push({tabKey: key, formKey: key, sourcePath, queryString, label: formLabel(view, row, `表单 ${index + 1}`)})
  }
  assertUniqueFormKeys(tabs)
  if (!tabs.length) proofs.set('', () => emptyPaths.forEach(check => check()))
  return tabs
}

/** 原页面和流程实例、模型与适用步骤，含移动表单偏好及宿主检查。 */
export type PrepareFlowRunPageCommand = Readonly<{
  /** 本次实例用于装配视图或执行数据操作的运行环境。 */
  runtime: PageRuntime
  /** 从工作台入口传递的工作流标识。 */
  wfid: string
  /** 定位当前工作台关联的流程记录。 */
  flowid: string
  /** 关联本次办理或回读的原步骤标识。 */
  stepId?: string
  /** 移动入口对已证为空的实例表单，优先读取设计表单的移动地址。 */
  preferMobileForm?: boolean
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent?: () => void
}>

export async function prepareFlowRunPage(command: PrepareFlowRunPageCommand): Promise<FlowRunPreparedPage> {
  const wfid = typeof command.wfid === 'string' ? command.wfid.trim() : ''
  const flowid = typeof command.flowid === 'string' ? command.flowid.trim() : ''
  if (!wfid || !flowid) throw new Error('办理页缺少 wfid 或 flowid')
  command.assertCurrent?.()
  const monitor = command.runtime.getDataSet(FLOW_MONITOR_SCENARIO_ID)
  if (!monitor) throw new Error('流程办理场景尚未装配')
  const workbench = command.runtime.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)
  if (!workbench) throw new Error('流程办理缺少运行工作台场景伙伴')
  const flowView = requireView(monitor.getView(FLOW_OBJ_MODEL, 'default'), FLOW_OBJ_MODEL)
  flowView.queryContext = {...flowView.queryContext, rowid: wfid, wfid}
  flowView.page = 1
  await flowView.refresh()
  command.assertCurrent?.()
  if (flowView.loadingError) throw flowView.loadingError
  const instance = flowView.rows[0]
  if (!instance || flowView.rows.length !== 1 || flowView.total !== 1 || flowView.countReported === false || flowView.nextPageAvailable === true
    || instance['rowid'] !== wfid || instance['WFMID'] !== flowid) {
    throw new Error('流程办理缺少匹配的唯一正式实例')
  }
  const titleVisible = flowView.fieldAccess(instance, 'TITLE').read === 'visible'
  const assertInstance = flowView.captureReadRow(instance, titleVisible ? ['rowid', 'WFMID', 'BusTblObjID', 'TITLE'] : ['rowid', 'WFMID', 'BusTblObjID'])
  const businessKey = instance['BusTblObjID']
  if (businessKey !== null && (typeof businessKey !== 'string' || businessKey !== businessKey.trim())) {
    throw new Error('流程办理正式业务行键无效')
  }
  const title = titleVisible && typeof instance['TITLE'] === 'string' ? instance['TITLE'].trim() : ''
  const objectFormView = requireView(workbench.getView(OBJ_FORM_MODEL, 'default'), OBJ_FORM_MODEL)
  const stepView = requireView(workbench.getView(STEP_MODEL, 'default'), STEP_MODEL)
  const commandInstanceView = requireView(workbench.getView(FLOW_OBJ_MODEL, 'default'), FLOW_OBJ_MODEL)
  const assertViews = (includeForms = true) => {
    command.assertCurrent?.()
    assertInstance()
    const current = command.runtime.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)
    if (command.runtime.getDataSet(FLOW_MONITOR_SCENARIO_ID)?.getView(FLOW_OBJ_MODEL, 'default') !== flowView ||
      current?.getView(FLOW_OBJ_MODEL, 'default') !== commandInstanceView ||
      (includeForms && current.getView(OBJ_FORM_MODEL, 'default') !== objectFormView) ||
      current.getView(STEP_MODEL, 'default') !== stepView) throw Error('流程办理原查询已变化')
  }
  assertViews()
  commandInstanceView.queryContext = {...commandInstanceView.queryContext, rowid: wfid, wfid}
  commandInstanceView.page = 1
  await commandInstanceView.refresh()
  assertViews()
  if (commandInstanceView.loadingError) throw commandInstanceView.loadingError
  const assertWorkbench = captureFlowWorkbenchInstance(commandInstanceView, {
    objectId: wfid, modelId: flowid, businessRowId: businessKey ?? '',
  })
  assertWorkbench()
  objectFormView.queryContext = {...objectFormView.queryContext, WFOBJID: wfid, wfid}
  stepView.queryContext = {...stepView.queryContext, WFOBJID: wfid}
  await Promise.all([objectFormView.refresh(), stepView.refresh()])
  assertViews()
  assertWorkbench()
  if (objectFormView.loadingError) throw objectFormView.loadingError
  if (stepView.loadingError) throw stepView.loadingError
  const assertHistory = captureStepHistory(stepView, wfid, flowid)
  const stepId = command.stepId?.trim() ?? ''
  const steps = stepId ? stepView.rows.filter(row => row['rowid'] === stepId) : []
  const step = steps[0]
  if (stepId && (steps.length !== 1 || step?.['WFOBJID'] !== wfid)) {
    throw new Error('指定办理步骤不在本次实例正式查询结果中')
  }
  const assertStep = step && captureUniqueFlowStep(stepView, step, ['rowid','WFOBJID'])
  assertStep?.()
  const proofs = new Map<string, () => void>()
  const assertForms = objectFormView.captureReadResult()
  assertForms()
  let assertDesign: (() => void) | undefined
  let formTabs = readInstanceForms(objectFormView, wfid, proofs)
  if (!formTabs.length) {
    // 仅原实例正式空结果允许使用设计表单。等待伙伴查询期间不得沿用已替换的空结果。
    const design = command.runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)
    if (!design) throw new Error('流程办理缺少设计场景伙伴')
    const formView = requireView(design.getView(FORM_MODEL, 'default'), FORM_MODEL)
    formView.queryContext = {...formView.queryContext, FlowID: flowid, WFMID: flowid, FLOWID: flowid}
    await formView.refresh()
    assertViews()
    assertWorkbench()
    assertStep?.()
    assertHistory()
    assertForms()
    if (objectFormView.rows.length || objectFormView.total !== 0 ||
      command.runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)?.getView(FORM_MODEL,'default') !== formView) {
      throw Error('流程表单原查询已变化')
    }
    if (formView.loadingError) throw formView.loadingError
    const assertResult = formView.captureReadResult()
    assertResult()
    assertDesign = () => {
      if (command.runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)?.getView(FORM_MODEL, 'default') !== formView) throw Error('设计表单视图已变化')
      assertResult()
    }
    formTabs = readDesignForms(formView, {objectId: wfid, modelId: flowid, preferMobile: command.preferMobileForm === true}, proofs)
  }
  const assertHistoryCurrent=()=>{
    assertViews(false)
    assertWorkbench()
    assertHistory()
  }
  assertHistoryCurrent()
  return {
    assertHistoryCurrent,
    instanceTitle: title || wfid,
    flowObjectId: wfid,
    flowModelId: flowid,
    busRowId: businessKey ?? '',
    stepId,
    formTabs,
    assertStepCurrent: () => {
      if (!assertStep) throw Error('未定位到原办理步骤')
      assertHistoryCurrent()
      assertStep()
    },
    assertFormCurrent: key => {
      try {
        assertViews()
        assertWorkbench()
        assertForms()
        assertDesign?.()
        const assertRow = proofs.get(key)
        if (!assertRow) throw Error('未找到原表单行')
        assertRow()
      } catch (cause) {
        throw Error('原业务表单或实例已变化，请重新加载后办理', {cause})
      }
    },
    userDirectoryViewKey: buildDataViewKey('Base_UserInfo', 'default', FLOW_MONITOR_SCENARIO_ID),
    stepHistoryViewKey: buildDataViewKey(STEP_MODEL, 'default', FLOW_WORKBENCH_SCENARIO_ID),
  }
}

/** 从当前原步骤行证明加签关系与可读描述，再生成仅供本次窗口消费的上下文。 */
export function buildAppendUserContext(
  view: DataView, step: DataView['rows'][number],
): FlowAppendUserContext {
  const target = {
    rowid: formText(step['rowid']), WFOBJID: formText(step['WFOBJID']),
    SendNodeModelId: formText(step['SendNodeModelId']), ReceiveNodeModelId: formText(step['ReceiveNodeModelId']),
    LastStepID: formText(step['LastStepID']),
  }
  if (!view.rows.includes(step)) throw Error('追加参与人缺少原步骤查询行')
  captureFlowAppendStep(view, target)()
  let title = ''
  if (view.fieldAccess(step, 'description').read === 'visible') {
    view.captureReadRow(step, ['description'])()
    title = formText(step['description'])
  }
  return {...target, TITLE: title || '当前步骤'}
}

/** 申请人可不指定步骤。两种入口都只能展示本次实例内可核对的历史，不能从步骤推断实际接收。 */
export function captureStepHistory(view: DataView, objectId: string, modelId: string): () => void {
  const assertResult = view.captureReadResult()
  const proofs = new Map(view.rows.map(row => {
    const models = ['WFMID','FlowID'].filter(field => Object.hasOwn(row,field))
    const assertRow = view.captureReadRow(row, ['rowid','WFOBJID',...models])
    return [row, {models, assertRow}] as const
  }))
  const check = () => {
    assertResult()
    if (!view.isCompleteResult() || view.queryContext['WFOBJID'] !== objectId) throw Error('流程步骤查询范围变化或结果不完整')
    const seen = new Set<string>()
    for (const row of view.rows) {
      const proof = proofs.get(row)
      if (!proof) throw Error('流程历史步骤已替换')
      const {models, assertRow} = proof
      if (['WFMID','FlowID'].some(field => Object.hasOwn(row,field) !== models.includes(field))) throw Error('流程步骤模型来源已变化')
      assertRow()
      const id = row['rowid']
      if (typeof id !== 'string' || !id.trim() || id.trim() !== id) throw Error('流程历史步骤键无效')
      if (seen.has(id)) throw Error('流程历史步骤键不唯一')
      if (row['WFOBJID'] !== objectId) throw Error('流程历史步骤与原实例不符')
      if (models.some(field => row[field] !== modelId)) throw Error('流程历史步骤与原模型不符')
      seen.add(id)
    }
  }
  check()
  return check
}
