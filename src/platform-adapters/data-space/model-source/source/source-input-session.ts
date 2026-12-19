/**
 * @module lowcode/data-space/model-source/source/source-input-session
 * 职责：正式来源入参 ValueFun 编辑与原生批次提交（无独立命令类 FSM）。
 * 边界：仅维护当前模型的正式入参，不替运行时提供实参。
 * AI用途：修改来源参数取值函数时先核对引用目录，再按原批确认实际更新字段。
 */
import {DataViewFilter, RequestState, type DataSet, type DataView} from '@spark-appworks/spark-data'
import * as SparkData from '@spark-appworks/spark-data'
import {LowcodeDataSpaceFieldValue} from '../field/field-value'
import { DataSpaceDesignApi } from '@/platform-adapters/api'
import {DataSpaceDefinitionSave, definitionTargetDraftSignature, verifyDataSpaceDefinitionCapture, type DataSpaceDefinitionCaptureBatch, type DataSpaceDefinitionSavePart, type DesignSessionCommandGate} from '../data-space-definition-save'

/** 区分来源入参未提交、处理中、结果未知与待回读。 */
export type SourceInputStatus = 'idle' | 'pending' | 'unsubmitted' | 'unknown' | 'readback'

/** 核验参数编辑上下文并通知实际分派。 */
export type SourceInputLifecycle = Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent(): void
  /** 记录请求已实际发出，供后续区分未提交与结果未知。 */
  onDispatch(): void
  /** 检查目标和编辑会话当前仍允许修改。 */
  assertEditable?(): void
  /** 重新读取当前目标的元数据目录。 */
  refreshDirectory?(): Promise<void>
}>

/** 关联正式入参视图与取值函数编辑范围。 */
export type SourceInputHost = {
  /** 在所属模型内定位目标字段的标识。 */
  readonly fieldId: string
  /** 持有当前查询与编辑状态的视图实例。 */
  readonly view: DataView
  /** 保留本次元数据查询的身份与权限信息。 */
  readonly queryContext: string
  /** 定位正式模型，独立于显示名和场景内表键。 */
  readonly modelId: string
  /** 在当前设计范围内识别模型、字段或来源的名称。 */
  readonly name: string
  /** 捕获修改前的值，供比较后续变更与回读结果。 */
  baseline: unknown
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  readonly dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  readonly targetId: string
  /** 在目标表内精确定位命名视图。 */
  readonly viewId: 'default' | 'sourceInputFields'
  /** 本项编辑持有的草稿、提交与核验进度。 */
  flow: {status: SourceInputStatus}
  /** 待恢复的原始变更与目标集合。 */
  recoveryCapture?: DataSpaceDefinitionCaptureBatch
  /** 跟踪本次编辑的有效期与释放状态。 */
  lifecycle: SourceInputLifecycle
}

const hostByHandle = new WeakMap<SourceInputHandle, SourceInputHost>()

/** 用原元数据集和空间键建立来源入参编辑上下文。 */
export type SourceInputHostInput = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 在所属模型内定位目标字段的标识。 */
  fieldId: string
  /** 跟踪本次编辑的有效期与释放状态。 */
  lifecycle: SourceInputLifecycle
  /** 在目标表内精确定位命名视图。 */
  viewId?: 'default' | 'sourceInputFields'
}>

export function createSourceInputHost(input: SourceInputHostInput): SourceInputHost {
  const viewId = input.viewId ?? 'default'
  const {dataSet, targetId, fieldId, lifecycle} = input
  const view = dataSet.getView('Base_DataModel_Field', viewId)
  if (!view) throw new Error('DATA_SPACE_SOURCE_INPUT_CONTEXT: 缺少正式字段视图')
  const queryContext = JSON.stringify(view.queryContext)
  const row = view.rows.find(item => view.getPkKey(item) === fieldId)
  if (!row || ['rowid', 'dataSetId', 'dataModelId', 'Name', 'type'].some(field => view.fieldAccess(row, field).read !== 'visible')
    || typeof row['dataModelId'] !== 'string' || typeof row['Name'] !== 'string' || !row['Name'].trim()) {
    throw new Error('DATA_SPACE_SOURCE_INPUT_CONTEXT: 来源入参身份必须唯一且可读')
  }
  const host: SourceInputHost = {fieldId, view, queryContext, modelId: row['dataModelId'], name: row['Name'],
    baseline: row['ValueFun'], dataSet, targetId, viewId, flow: {status: 'idle'}, lifecycle}
  sourceInputRow(host, false)
  return host
}

function flowStatus(host: SourceInputHost): SourceInputStatus {
  if (host.flow.status === 'pending') return 'pending'
  if (host.flow.status === 'readback') return 'readback'
  if (host.flow.status === 'unknown' || host.view.hasUnconfirmedSave && host.flow.status !== 'idle') return 'unknown'
  return host.flow.status
}

function assertOwner(host: SourceInputHost): void {
  host.lifecycle.assertCurrent()
  if (host.dataSet.destroyed || host.dataSet.getView('Base_DataModel_Field', host.viewId) !== host.view
    || host.view.dataTable?.modelBinding?.modelName !== 'Base_DataModel_Field'
    || JSON.stringify(host.view.queryContext) !== host.queryContext || host.view.queryContext['dataSpaceId'] !== host.targetId
    || host.viewId === 'sourceInputFields' && host.view.queryContext['modelId'] !== host.modelId) {
    throw new Error('DATA_SPACE_SOURCE_INPUT_CONTEXT: 来源查询 owner 或目标已变化')
  }
}

function sourceInputRow(host: SourceInputHost, writable: boolean) {
  assertOwner(host)
  const view = host.view
  const rows = view.rows.filter(item => view.getPkKey(item) === host.fieldId)
  const row = rows[0]
  if (!row || rows.length !== 1 || view.requestState !== RequestState.Loaded || view.mutating
    || ['rowid', 'dataSetId', 'dataModelId', 'Name', 'type', 'ValueFun'].some(field => view.fieldAccess(row, field).read !== 'visible')
    || row['rowid'] !== host.fieldId || row['dataSetId'] !== host.targetId || row['dataModelId'] !== host.modelId
    || row['Name'] !== host.name || row['type'] !== 'inputParams') throw new Error('DATA_SPACE_SOURCE_INPUT_CONTEXT: 来源入参身份、归属或读取状态无效')
  const modelView = host.dataSet.getView('Base_DataModel', 'default')
  const models = modelView?.rows.filter(item => modelView.getPkKey(item) === host.modelId) ?? []
  const model = models[0]
  if (!model || !modelView || models.length !== 1
    || modelView.requestState !== RequestState.Loaded || modelView.mutating || modelView.queryContext['dataSpaceId'] !== host.targetId
    || modelView.dataTable?.modelBinding?.modelName !== 'Base_DataModel'
    || ['rowid', 'dataSetId', 'Type'].some(field => modelView.fieldAccess(model, field).read !== 'visible')
    || model['rowid'] !== host.modelId || model['dataSetId'] !== host.targetId || !['接口', '平台接口', '视图'].includes(String(model['Type']))) {
    throw new Error('DATA_SPACE_SOURCE_INPUT_CONTEXT: 所属模型不是可确认的接口或逻辑视图')
  }
  if (writable && (view.fieldAccess(row, 'ValueFun').write !== 'allowed' || view.editActionState(row) !== 'enabled')) {
    throw new Error('DATA_SPACE_SOURCE_INPUT_PERMISSION: 当前来源入参不可写')
  }
  return row
}

export function sourceInputReadParameters(dataSet: DataSet, targetId: string) {
  const view = dataSet.getView('Base_DataSet', 'default')
  const row = view?.rows[0]
  if (!view || !row || view.rows.length !== 1 || view.total !== 1 || view.getPkKey(row) !== targetId
    || view.queryContext['dataSpaceId'] !== targetId || view.dataTable?.modelBinding?.modelName !== 'Base_DataSet'
    || view.fieldAccess(row, 'rowid').read !== 'visible' || row['rowid'] !== targetId
    || view.requestState !== RequestState.Loaded || view.mutating || view.fieldAccess(row, 'inputParams').read !== 'visible') {
    throw new Error('空间参数声明当前不可读，不能确认参数引用')
  }
  if (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) throw new Error('请先保存或放弃空间参数声明修改，再选择参数引用')
  return DataSpaceDesignApi.readInputParameters({value: row['inputParams'], editable: true}).flatMap(item => {
    const name = item['Name'] ?? item['name']; const description = item['Description'] ?? item['description']
    return typeof name === 'string' && name.trim() ? [{value: name, label: typeof description === 'string' && description ? description : name}] : []
  })
}

export function sourceInputGetState(host: SourceInputHost) {
  return {status: flowStatus(host), pending: host.view.hasEditingChanges(host.fieldId) || host.view.dirtyTracking.hasPendingChanges(host.fieldId)}
}

export function sourceInputRead(host: SourceInputHost) {
  const row = sourceInputRow(host, false)
  const value = host.view.getEditingRow(host.fieldId)?.['ValueFun']
  if (value !== undefined && value !== null && typeof value !== 'string') throw new Error('ValueFun不是文本；原始记录保留')
  let inputParams: Array<{value: string; label: string}> = []
  let parameterWarning = ''
  try {inputParams = sourceInputReadParameters(host.dataSet, host.targetId)} catch (cause) {parameterWarning = cause instanceof Error ? cause.message : String(cause)}
  return {name: host.name, value, inputParams, parameterWarning,
    writable: host.view.fieldAccess(row, 'ValueFun').write === 'allowed' && host.view.editActionState(row) === 'enabled'}
}

/** 在目标空间核对指定参数名与待保存的取值配置。 */
export type SourceInputValidateValueInput = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 在当前设计范围内识别模型、字段或来源的名称。 */
  name: string
  /** 按当前字段约束处理的输入值。 */
  value: unknown
}>

export function sourceInputValidateValue(input: SourceInputValidateValueInput): void {
  const {dataSet, targetId, name, value} = input
  if (typeof value !== 'string') throw new Error('ValueFun必须是值函数字符串')
  if (value === '') return
  const expression = DataSpaceDesignApi.parseValueFunction(value)
  if (expression?.Type === 'GetInputParam') {
    if (sourceInputReadParameters(dataSet, targetId).filter(item => item.value === expression['ParamName']).length !== 1) throw new Error('空间参数引用未声明或名称不唯一')
  } else if (expression?.Type !== 'GetConstValue' || expression['Value'] === undefined
    || !DataViewFilter.parse({field: name, operator: 'eq', value: expression}).ok) {
    throw new Error('来源入参仅支持显式空间参数引用或JSON常量；旧原文不会自动转换')
  }
}

function validateHost(host: SourceInputHost, value: unknown): void {sourceInputValidateValue({dataSet: host.dataSet, targetId: host.targetId, name: host.name, value})}

function assertEditable(host: SourceInputHost, status: 'idle' | 'pending' = 'idle', writable = true): void {
  host.lifecycle.assertEditable?.()
  if (flowStatus(host) !== status || host.view.dirtyTracking.hasPendingChanges()) throw new Error('请先核验待提交或结果未知的来源入参')
  if (sourceInputRow(host, writable)['ValueFun'] !== host.baseline) throw new Error('来源入参原文已变化，请重新核验')
  if (Object.keys(host.view.getEditingPatch(host.fieldId) ?? {}).some(field => field !== 'ValueFun')) throw new Error('来源入参只允许修改ValueFun')
}

export function sourceInputStage(host: SourceInputHost, value: string): void {
  assertEditable(host); validateHost(host, value)
  host.view.updateEditingValue(host.fieldId, 'ValueFun', value)
}

export function sourceInputDiscard(host: SourceInputHost): void {
  assertOwner(host)
  if (flowStatus(host) !== 'idle') throw new Error('请通过重新核验处理已派发的修改')
  host.view.discardEditingRows([host.fieldId])
}

async function sourceInputSaveHandle(handle: SourceInputHandle): Promise<void> {
  const part = sourceInputPrepareSave([handle])
  if (part) await DataSpaceDefinitionSave.run([part])
}

export function sourceInputBelongsTo(host: SourceInputHost, modelId: string, viewId: 'default' | 'sourceInputFields'): boolean {
  return host.modelId === modelId && host.viewId === viewId
}

export function sourceInputAssertWorkspaceChanges(host: SourceInputHost): void {
  if (!['idle', 'pending'].includes(flowStatus(host))) throw new Error('请先核验结果未确认的来源入参')
  host.lifecycle.assertEditable?.()
  const row = sourceInputRow(host, false), value = host.view.getEditingRow(host.fieldId)?.['ValueFun']
  if (host.view.dirtyTracking.isPendingCreate(host.fieldId) || host.view.dirtyTracking.isPendingDelete(host.fieldId)
    || Object.keys(host.view.getEditingPatch(host.fieldId) ?? {}).some(key => key !== 'ValueFun')
    || Object.keys(host.view.dirtyTracking.getDiff(host.fieldId, row)).some(key => key !== 'ValueFun')) throw new Error('来源入参只允许修改ValueFun')
  if (sourceInputGetState(host).pending || value !== host.baseline) {sourceInputRow(host, true); validateHost(host, value)}
}

function batchHosts(owners: readonly SourceInputHost[]): SourceInputHost {
  const first = owners[0]
  if (!first || new Set(owners.map(owner => owner.fieldId)).size !== owners.length || owners.some(owner =>
    owner.dataSet !== first.dataSet || owner.targetId !== first.targetId || owner.modelId !== first.modelId || owner.view !== first.view)) {
    throw new Error('来源入参批次必须属于同一实例、空间、模型和视图，且身份唯一')
  }
  owners.forEach(assertOwner)
  return first
}

export function sourceInputPrepareSave(owners: readonly SourceInputHandle[]): DataSpaceDefinitionSavePart | undefined {
  const hosts = owners.map(o => hostByHandle.get(o)).filter((h): h is SourceInputHost => !!h)
  if (!hosts.length) return
  return sourceInputPrepareSaveHosts(hosts)
}

function sourceInputPrepareSaveHosts(owners: readonly SourceInputHost[]): DataSpaceDefinitionSavePart | undefined {
  if (!owners.length) return
  const first = batchHosts(owners), view = first.view
  owners.forEach(owner => assertEditable(owner, 'idle', view.hasEditingChanges(owner.fieldId)))
  const changes = owners.filter(owner => view.hasEditingChanges(owner.fieldId)).map(owner => {
    const value = view.getEditingRow(owner.fieldId)?.['ValueFun']; validateHost(owner, value)
    return {owner, value}
  })
  if (!changes.length) return
  const changedIds = changes.map(({owner}) => owner.fieldId)
  const assertDraft = (status: 'idle' | 'pending') => {
    owners.forEach(owner => assertEditable(owner, status, view.hasEditingChanges(owner.fieldId)))
    for (const {owner, value} of changes) {
      if (view.getEditingRow(owner.fieldId)?.['ValueFun'] !== value) throw new Error('来源入参草稿已变化')
      validateHost(owner, value)
    }
  }
  return {
    dataSet: first.dataSet, targetId: first.targetId, modelId: first.modelId,
    prepare: () => {assertDraft('idle'); owners.forEach(owner => {owner.flow.status = 'pending'}); return Promise.resolve()},
    apply: async () => {
      assertDraft('pending')
      const applied = await view.applyEditingRows(changedIds)
      if (!applied.success || applied.data?.appliedCount !== changes.length || applied.data.failedCount !== 0) throw new Error('来源入参编辑尚未完整应用')
    },
    check: () => {
      if (changedIds.some(id => view.hasEditingChanges(id))) throw new Error('提交前来源配置草稿已变化')
      for (const {owner, value} of changes) {
        owner.lifecycle.assertEditable?.()
        if (sourceInputRow(owner, true)['ValueFun'] !== value) throw new Error('提交前来源入参已变化')
        validateHost(owner, value)
      }
    },
    targets: () => [{tableName: view.tableName, viewId: view.viewId, ids: changedIds}],
    dispatched: capture => {owners.forEach(owner => {owner.recoveryCapture = capture}); first.lifecycle.onDispatch()},
    confirm: async () => {
      await first.lifecycle.refreshDirectory?.()
      for (const {owner, value} of changes) if (sourceInputRow(owner, false)['ValueFun'] !== value) throw new Error('来源入参确认结果与提交值不一致')
      owners.forEach(owner => {owner.baseline = sourceInputRow(owner, false)['ValueFun']; owner.flow.status = 'idle'})
    },
    settled: () => {owners.forEach(owner => {delete owner.recoveryCapture})},
    failed: stage => {owners.forEach(owner => {
      owner.flow.status = stage === 'confirmed' ? 'readback'
        : stage === 'dispatched' ? (owner.view.hasUnconfirmedSave ? 'unsubmitted' : 'unknown')
        : stage === 'applying' ? 'unsubmitted' : 'idle'
    })},
  }
}

async function readbackHost(host: SourceInputHost): Promise<void> {
  assertOwner(host)
  if (host.view.hasEditingChanges() || host.view.dirtyTracking.hasPendingChanges()) throw new Error('请先明确处理字段草稿，不能用回读覆盖修改')
  const result = await host.view.loadFromServer({filter: host.view.filterExpression ?? {field: 'dataSetId', operator: 'eq', value: host.targetId}, sort: 'rowid:asc', allPages: true, maxRows: 50000})
  assertOwner(host)
  if (!result.success || host.view.loadingError || host.view.rows.some(row => host.view.fieldAccess(row, 'dataSetId').read !== 'visible' || row['dataSetId'] !== host.targetId)) {
    throw new Error('来源入参回读失败或包含其他空间记录')
  }
  if (host.viewId === 'sourceInputFields' && host.view.rows.some(row => row['dataModelId'] !== host.modelId || row['type'] !== 'inputParams')) throw new Error('来源入参回读包含其他模型或字段用途')
  await host.lifecycle.refreshDirectory?.()
  host.baseline = sourceInputRow(host, false)['ValueFun']
}

export async function sourceInputReloadBatch(owners: readonly SourceInputHandle[], discardPending: boolean): Promise<void> {
  await sourceInputPrepareReloadBatch(owners, discardPending)()
}

export function sourceInputPrepareReloadBatch(owners: readonly SourceInputHandle[], discardPending: boolean): () => Promise<void> {
  const hosts = owners.map(o => hostByHandle.get(o)).filter((h): h is SourceInputHost => !!h)
  if (!hosts.length) return async () => {}
  const first = batchHosts(hosts), view = first.view, ids = hosts.map(owner => owner.fieldId)
  if (hosts.some(owner => owner.flow.status === 'pending') || view.mutating || view.requestState === RequestState.Loading) throw new Error('来源入参请求仍在进行')
  if (hosts.some(owner => sourceInputGetState(owner).pending) && !discardPending) throw new Error('本地修改尚未明确放弃')
  if (view.rows.some(row => !ids.includes(String(view.getPkKey(row)))
    && (view.hasEditingChanges(view.getPkKey(row)) || view.dirtyTracking.hasPendingChanges(view.getPkKey(row))))) throw new Error('请先处理其他字段草稿，不能用回读覆盖修改')
  const capture = first.recoveryCapture
  if (capture && !capture.verified && capture.targets.some(target => target.tableName !== view.tableName || target.viewId !== view.viewId
    || target.ids.some(id => !ids.includes(id)))) throw new Error('原联合批次包含来源入参以外目标；请从完整字段工作区统一核验')
  const discardIds = capture ? capture.targets.filter(target => target.view === view).flatMap(target => target.ids) : ids
  const snapshot = () => definitionTargetDraftSignature(view, ids)
  const before = snapshot()
  return async () => {
    if (hosts.some(owner => owner.flow.status === 'pending') || view.mutating || view.requestState === RequestState.Loading) throw new Error('来源入参请求仍在进行')
    hosts.forEach(owner => {owner.flow.status = 'pending'})
    try {
      if (snapshot() !== before) throw new Error('准备回读后来源入参草稿已变化；保留修改，请重新核验')
      if (capture && !capture.verified && (capture.receiptInvalid || capture.targets.some(target => target.view.hasUnconfirmedSave))) {
        await verifyDataSpaceDefinitionCapture(first.dataSet, capture, discardPending)
      }
      if (discardPending && !capture?.acceptedCurrent) view.discardPendingChanges(discardIds)
      hosts.forEach(owner => {delete owner.recoveryCapture})
      await readbackHost(first)
      hosts.forEach(owner => {owner.baseline = sourceInputRow(owner, false)['ValueFun']; owner.flow.status = 'idle'})
    } catch (cause) {
      const status = capture?.targets.some(target => target.view.hasUnconfirmedSave) ? 'unknown' : 'readback'
      hosts.forEach(owner => {owner.flow.status = status})
      throw cause
    }
  }
}

/** 提供来源入参编辑状态、回执检查和提交核验入口。 */
export type SourceInputHandle = {
  /** 读取当前编辑尝试的进度和核验状态。 */
  getState(): ReturnType<typeof sourceInputGetState>
  /** 检查保存回执是否无法匹配原提交。 */
  hasInvalidReceipt(): boolean
  /** 取得恢复原提交所需的变更快照。 */
  getRecoveryCapture(): DataSpaceDefinitionCaptureBatch | undefined
  /** 读取当前绑定的来源输入。 */
  read(): ReturnType<typeof sourceInputRead>
  /** 将编辑内容加入当前待提交范围。 */
  stage(value: string): void
  /** 放弃当前尚未提交的本地修改。 */
  discard(): void
  /** 仅提交本次编辑捕获的变更，结果不明时保留原尝试。 */
  save(): Promise<void>
  /** 检查输入编辑是否仍归目标模型。 */
  belongsTo(modelId: string, viewId: 'default' | 'sourceInputFields'): boolean
  /** 核对工作区中尚未完成的定义变更。 */
  assertWorkspaceChanges(): void
  /** 按当前目标重新载入输入配置。 */
  reload(discardPending: boolean): Promise<void>
}

export function createSourceInputHandle(host: SourceInputHost): SourceInputHandle {
  const handle: SourceInputHandle = {
    getState: () => sourceInputGetState(host),
    hasInvalidReceipt: () => host.recoveryCapture?.receiptInvalid === true,
    getRecoveryCapture: () => host.recoveryCapture,
    read: () => sourceInputRead(host),
    stage: (value: string) => sourceInputStage(host, value),
    discard: () => sourceInputDiscard(host),
    save: () => sourceInputSaveHandle(handle),
    belongsTo: (modelId: string, viewId: 'default' | 'sourceInputFields') => sourceInputBelongsTo(host, modelId, viewId),
    assertWorkspaceChanges: () => sourceInputAssertWorkspaceChanges(host),
    reload: (discardPending: boolean) => sourceInputReloadBatch([handle], discardPending),
  }
  hostByHandle.set(handle, host)
  return handle
}

export async function loadDesignSourceInputFields(gate: DesignSessionCommandGate, modelId: string) {
    gate.assertLive()
    const models = gate.metadataDataSet.getView('Base_DataModel', 'default')
    const rows = models?.rows.filter(row => models.getPkKey(row) === modelId) ?? [], model = rows[0]
    const view = gate.metadataDataSet.getView('Base_DataModel_Field', 'sourceInputFields')
    if (!models || !model || rows.length !== 1 || !view || models.dataTable?.modelBinding?.modelName !== 'Base_DataModel'
      || view.dataTable?.modelBinding?.modelName !== 'Base_DataModel_Field' || models.requestState !== SparkData.RequestState.Loaded
      || models.queryContext['dataSpaceId'] !== gate.targetId || model['dataSetId'] !== gate.targetId
      || ['rowid', 'dataSetId', 'Type'].some(field => models.fieldAccess(model, field).read !== 'visible')
      || !['接口', '平台接口', '视图'].includes(String(model['Type']))) throw new Error('来源入参所属模型不是当前空间可确认的接口或逻辑视图')
    if (gate.hasPendingSourceInputs() || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()
      || view.requestState === SparkData.RequestState.Loading || view.mutating) throw new Error('请先处理来源入参草稿或在途查询')
    for (const key of gate.sourceInputs.keys()) if (key.startsWith('sourceInputFields@')) gate.sourceInputs.delete(key)
    view.configure({queryContext: {dataSpaceId: gate.targetId, modelId}})
    const modelContext = JSON.stringify(models.queryContext), sourceType = model['Type']
    const context = JSON.stringify(view.queryContext)
    const assertContext = (): void => {
      gate.assertLive()
      const currentModels = gate.metadataDataSet.getView('Base_DataModel', 'default')
      if (currentModels !== models || models.requestState !== SparkData.RequestState.Loaded || JSON.stringify(models.queryContext) !== modelContext
        || models.rows.filter(row => row['rowid'] === modelId && row['dataSetId'] === gate.targetId && row['Type'] === sourceType
          && ['rowid', 'dataSetId', 'Type'].every(field => models.fieldAccess(row, field).read === 'visible')).length !== 1) throw new Error('来源入参读取期间模型身份已变化')
      if (JSON.stringify(view.queryContext) !== context) throw new Error('来源入参查询已过期')
    }
    view.validateQueryResult = result => {
      assertContext()
      if (result.total !== result.rows.length || result.rows.some(row =>
        ['rowid', 'dataSetId', 'dataModelId', 'type'].some(field => result.fieldAccess(result.rowKey(row), field).read !== 'visible')
        || row['dataSetId'] !== gate.targetId || row['dataModelId'] !== modelId || row['type'] !== 'inputParams')) throw new Error('来源入参未完整读取或返回范围不符')
    }
    const result = await view.loadFromServer()
    assertContext()
    if (!result.success) throw new Error('来源入参未完整读取或返回范围不符')
    return view
}

export async function loadDesignModelInputFields(gate: DesignSessionCommandGate, modelId: string) {
    gate.assertOwner()
    const generation = gate.generation
    if (gate.file && !gate.file.value.usesNativeResourceRelations && !gate.definition) await gate.metadata.load(['Base_DataModel_Relation'])
    gate.assertOwner()
    if (generation !== gate.generation) throw new Error('模型输入参数查询已过期')
    const definition = gate.readFunctionDefinition()
    if (!definition) throw new Error('模型关系尚未装配，暂不能确认模型输入参数')
    const models = gate.metadataDataSet.getView('Base_DataModel', 'default')
    const view = gate.metadataDataSet.getView('Base_DataModel_Field', 'modelInputFields')
    if (!models || !view || models.dataTable?.modelBinding?.modelName !== 'Base_DataModel'
      || view.dataTable?.modelBinding?.modelName !== 'Base_DataModel_Field'
      || models.requestState !== SparkData.RequestState.Loaded || models.mutating
      || models.queryContext['dataSpaceId'] !== gate.targetId) throw new Error('模型输入参数缺少当前模型查询或命名视图')
    const identity = (id: string, name?: string): void => {
      const rows = models.rows.filter(row => models.getPkKey(row) === id), row = rows[0]
      if (!row || rows.length !== 1 || row['rowid'] !== id || row['dataSetId'] !== gate.targetId
        || ['rowid', 'dataSetId', 'Name'].some(field => models.fieldAccess(row, field).read !== 'visible')
        || name !== undefined && row['Name'] !== name) throw new Error('模型输入参数的模型身份不可确认')
    }
    identity(modelId)
    const hasPendingInput = (): boolean => view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()
      || view.mutating || [SparkData.RequestState.Preparing, SparkData.RequestState.Loading].includes(view.requestState)
    if (hasPendingInput()) {
      throw new Error('模型输入参数仍有草稿或在途查询')
    }
    const references = new LowcodeDataSpaceFieldValue({dataSet: gate.metadataDataSet, targetId: gate.targetId, modelId})
    const ids = references.readAncestorModelIds(definition), modelIds = new Set(ids)
    view.configure({queryContext: {dataSpaceId: gate.targetId, modelId, modelIds: ids}})
    const queryContext = JSON.stringify(view.queryContext)
    view.replaceRows([])
    const assertContext = (): void => {
      gate.assertOwner()
      if (generation !== gate.generation || gate.readFunctionDefinition() !== definition || JSON.stringify(view.queryContext) !== queryContext) throw new Error('模型输入参数查询已过期')
      identity(modelId)
      if (JSON.stringify(references.readAncestorModelIds(definition)) !== JSON.stringify(ids)) throw new Error('模型输入参数的上游范围已变化')
    }
    view.validateQueryResult = result => {
      assertContext()
      if (result.total !== result.rows.length || result.rows.some(row =>
        ['rowid', 'dataSetId', 'dataModelId'].some(field => result.fieldAccess(result.rowKey(row), field).read !== 'visible')
        || row['dataSetId'] !== gate.targetId || !modelIds.has(String(row['dataModelId'])))) throw new Error('模型输入参数未完整读取或返回范围不符')
    }
    if (!ids.length) return view
    const result = await view.loadFromServer()
    try {
      assertContext()
      if (!result.success) throw new Error('模型输入参数未完整读取或返回范围不符')
    } catch (cause) {
      // 已接纳的合法结果也可能在订阅回调后过期；仅撤下本次投影，不动新查询或草稿。
      if (result.success && !view.destroyed && JSON.stringify(view.queryContext) === queryContext
        && !hasPendingInput()) view.clearAll()
      throw cause
    }
    return view
}
