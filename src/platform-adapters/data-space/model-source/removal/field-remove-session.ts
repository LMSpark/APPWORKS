/**
 * @module lowcode/data-space/model-source/removal/field-remove-session
 * 职责：计算字段定义的删除预览、原批次提交及精确回读（无独立命令类 FSM）。
 * 边界：不删除物理字段或自动改写引用；数据权限、暂存及写入归原DataView/DataSet。
 * AI用途：删除计算字段前检查引用并预览影响范围，确认后按原字段键回读。
 */
import {buildDataViewKey, RequestState, resolveDataSetCommandStatus, type DataRow, type DataSet, type DataSetCommandStatus, type DataView} from '@spark-appworks/spark-data'
import {LowcodeDataSpaceFieldOutput} from '../field/field-output'
import {DataSpaceDefinitionSave, verifyDataSpaceDefinitionCapture, type DataSpaceDefinitionCaptureBatch, type DataSpaceDefinitionSavePart, type DesignSessionCommandGate} from '../data-space-definition-save'
import {LowcodeDataSpaceModelDependencies} from '../model/model-dependencies'
import {LowcodeDataSpaceFieldRemoveReferences} from './field-remove-references'

/** 在命令状态之外区分已暂存但尚未提交的字段删除。 */
export type FieldRemoveStatus = DataSetCommandStatus | 'staged'

/** 持有原字段行、删除进度与后续核验依据。 */
export type FieldRemoveFlow = {
  /** 区分当前编辑尝试所处的处理阶段。 */
  status: FieldRemoveStatus
  /** 持有原查询身份的目标元数据行。 */
  row: DataRow | null
  /** 捕获修改前的值，供比较后续变更与回读结果。 */
  baseline: string
  /** 标记本次修改是否已经进入待保存范围。 */
  staged: boolean
  /** 标明本次提交是否已得到确认。 */
  confirmed: boolean
  /** 保留核验本次变更所需的目标与预期信息。 */
  verification: string
  /** 按正式回读核验后的内容快照。 */
  verifiedSnapshot: string
}

/** 删除字段前检查会话并标记原批分派。 */
export type FieldRemoveLifecycle = Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent(): void
  /** 记录请求已实际发出，供后续区分未提交与结果未知。 */
  onDispatch(): void
  /** 在暂存前检查当前输入与引用约束。 */
  validate(row: DataRow, views: readonly DataView[]): Promise<() => void>
  /** 按模型组织字段编辑工作区。 */
  fieldWorkspaces?(modelId: string): ReadonlyArray<Readonly<{view: DataView; ids: readonly string[]; allowPending?: boolean}>>
}>

/** 绑定待删字段、原查询视图与依赖检查状态。 */
export type FieldRemoveHost = {
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  readonly dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  readonly targetId: string
  /** 在所属模型内定位目标字段的标识。 */
  readonly fieldId: string
  /** 在字段表内定位本次编辑所用的视图。 */
  readonly fieldViewId: 'default' | 'modelFields'
  /** 跟踪本次编辑的有效期与释放状态。 */
  readonly lifecycle: FieldRemoveLifecycle
  /** 需要同步或复核的命名视图集合。 */
  views: DataView[]
  /** 为本次映射提供原始字段的来源。 */
  readonly source: DataView
  /** 读取来源记录时持有的查询上下文。 */
  readonly sourceContext: string
  /** 列出本次定义变更需要核对的依赖。 */
  dependencies: LowcodeDataSpaceModelDependencies | undefined
  /** 待恢复的原始变更与目标集合。 */
  recoveryCapture?: DataSpaceDefinitionCaptureBatch
  /** 本项编辑持有的草稿、提交与核验进度。 */
  flow: FieldRemoveFlow
}

/** 指定删除计算字段所用的元数据集及目标空间。 */
export type FieldRemoveHostInput = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 在所属模型内定位目标字段的标识。 */
  fieldId: string
  /** 跟踪本次编辑的有效期与释放状态。 */
  lifecycle: FieldRemoveLifecycle
  /** 在字段表内定位本次编辑所用的视图。 */
  fieldViewId?: 'default' | 'modelFields'
}>

export function createFieldRemoveHost(input: FieldRemoveHostInput): FieldRemoveHost {
  const fieldViewId = input.fieldViewId ?? 'default'
  const {dataSet, targetId, fieldId, lifecycle} = input
  const views = ['Base_DataModel', 'Base_DataModel_Field', 'Base_DataModel_Relation'].map(name => {
    const view = dataSet.getView(name, name === 'Base_DataModel_Field' ? fieldViewId : 'default')
    if (!view) throw new Error(`缺少正式视图：${name}`)
    return view
  })
  const fields = views[1]
  if (!fields) throw new Error('缺少正式字段视图')
  return {dataSet, targetId, fieldId, fieldViewId, lifecycle, views, source: fields,
    sourceContext: JSON.stringify(fields.queryContext), dependencies: undefined,
    flow: {status: 'idle', row: null, baseline: '', staged: false, confirmed: false, verification: '', verifiedSnapshot: ''}}
}

function assertClean(host: FieldRemoveHost, readback = false): void {
  host.lifecycle.assertCurrent()
  host.dependencies?.assertSiblingsClean()
  const {source, sourceContext, views, dataSet, targetId} = host
  if (source.destroyed || sourceContext !== JSON.stringify(source.queryContext)) throw new Error('字段删除的原绑定视图已变化')
  if (source.mutating || source.requestState === RequestState.Loading) throw new Error('字段删除的原绑定视图仍有请求')
  if (!readback && (source.requestState !== RequestState.Loaded || source.total !== source.rows.filter(row => !source.dirtyTracking.isPendingCreate(String(row['rowid']))).length + source.dirtyTracking.pendingDeleteIds.size)) throw new Error('字段删除的原绑定视图未完整读取')
  if (dataSet.destroyed || views.some(view => view.destroyed || dataSet.getView(view.tableName, view.viewId) !== view
    || view.dataTable?.modelBinding?.modelName !== view.tableName || view.queryContext['dataSpaceId'] !== targetId)) throw new Error('字段删除查询或目标已变化')
  for (const view of views) {
    if (view.mutating || view.requestState === RequestState.Loading || !readback && (view.requestState !== RequestState.Loaded
      || view.rows.length !== view.total)) throw new Error('删除所需元数据未完整读取')
    if (view.hasEditingChanges() || view.dirtyTracking.pendingCreateIds.size || view.dirtyTracking.dirtyRowIds.size
      || view.dirtyTracking.pendingDeleteIds.size) throw new Error('请先处理其他元数据草稿')
    const ids = new Set<string>()
    for (const row of view.rows) {
      if (typeof row['rowid'] !== 'string' || !row['rowid'] || view.getPkKey(row) !== row['rowid'] || ids.has(row['rowid'])
        || row['dataSetId'] !== targetId || ['rowid', 'dataSetId'].some(key => view.fieldAccess(row, key).read !== 'visible')) throw new Error('字段删除身份或空间归属不可核验')
      ids.add(row['rowid'])
    }
  }
}

function snapshot(host: FieldRemoveHost): string {
  return JSON.stringify(host.views.map(view => [...view.rows]
    .sort((left, right) => String(left['rowid']).localeCompare(String(right['rowid'])))))
}

function assertPermission(host: FieldRemoveHost): void {
  const {source, fieldId, flow} = host
  if (!flow.row || source.deleteActionState(flow.row) !== 'enabled') throw new Error('当前查询不允许删除字段')
  if (flow.staged && JSON.stringify(source.dirtyTracking.getPendingDeleteSnapshot(fieldId)) !== JSON.stringify(flow.row)) throw new Error('字段删除草稿已变化')
}

function flowStatus(host: FieldRemoveHost): FieldRemoveStatus {
  return resolveDataSetCommandStatus(host.flow.status, [host.source])
}

export function fieldRemoveGetState(host: FieldRemoveHost) {
  const status = flowStatus(host)
  const {flow, source, dataSet, fieldId} = host
  return {status, pending: status !== 'idle', verification: flow.verification,
    dataViewKey: buildDataViewKey(source.tableName, source.viewId, dataSet.scenarioId),
    preview: flow.row ? {id: fieldId, modelId: String(flow.row['dataModelId']), name: String(flow.row['Name']),
      outputName: typeof flow.row['AsName'] === 'string' && flow.row['AsName'].length > 0 ? flow.row['AsName'] : String(flow.row['Name'])} : null}
}

export async function fieldRemovePreview(host: FieldRemoveHost): Promise<void> {
  if (flowStatus(host) !== 'idle') throw new Error('请先处理当前字段删除')
  host.flow.status = 'previewing'
  try {
    if (!host.dependencies) {
      host.lifecycle.assertCurrent()
      const source = host.source, original = source.rows.find(row => row['rowid'] === host.fieldId)
      if (source.requestState !== RequestState.Loaded || !original || source.fieldAccess(original, 'dataModelId').read !== 'visible'
        || typeof original['dataModelId'] !== 'string' || original['dataSetId'] !== host.targetId
        || host.sourceContext !== JSON.stringify(source.queryContext)) throw new Error('计算字段的绑定视图或所属模型不可确认')
      const models = host.dataSet.getView('Base_DataModel')
      if (!models) throw new Error('缺少正式模型视图')
      host.dependencies = new LowcodeDataSpaceModelDependencies({
        dataSet: host.dataSet, targetId: host.targetId, modelId: original['dataModelId'], operation: `fieldRemove:${host.fieldId}:${source.viewId}`,
        assertCurrent: () => host.lifecycle.assertCurrent(),
        ...(source.viewId === 'modelFields' ? {editing: {view: models, id: original['dataModelId']}} : {}),
        fieldEditing: {view: source, get ids() {return source.viewId === 'modelFields' ? [...source.rows.map(row => String(row['rowid'])), ...[...source.dirtyTracking.pendingDeleteIds].map(String)] : [String(original['rowid'])]}, allowPending: true},
        fieldWorkspaces: () => host.lifecycle.fieldWorkspaces?.(String(original['dataModelId'])) ?? [],
      })
      host.views.splice(0, host.views.length, ...host.dependencies.views)
    }
    await host.dependencies.load()
    assertClean(host)
    const row = host.source.rows.find(item => item['rowid'] === host.fieldId)
    if (!row || ['dataModelId', 'type', 'FieldType', 'Name', 'AsName', 'IsPKey', 'IsOutput'].some(key => host.source.fieldAccess(row, key).read !== 'visible')
      || row['type'] !== 'dataModel' || row['FieldType'] !== '计算字段') throw new Error('只能删除身份可读的计算字段定义')
    if (Number(row['IsPKey']) !== 0) throw new Error('不能删除主键或主键标志无法确认的字段')
    const models = host.views[0], model = models?.rows.find(item => item['rowid'] === row['dataModelId'])
    if (!models || !model || ['Name', 'MetaName', 'Type'].some(key => models.fieldAccess(model, key).read !== 'visible')) throw new Error('计算字段所属模型不可确认')
    host.flow.row = {...row}; assertPermission(host); host.flow.baseline = snapshot(host)
    const check = await host.lifecycle.validate(host.flow.row, host.views)
    check(); assertClean(host); assertPermission(host)
    if (snapshot(host) !== host.flow.baseline) throw new Error('预览期间元数据已变化')
    host.flow.status = 'ready'
  } catch (error) {fieldRemoveFinish(host); throw error}
}

function fieldRemoveFinish(host: FieldRemoveHost): void {
  host.flow.status = 'idle'; host.flow.row = null; host.flow.baseline = ''; host.flow.staged = false
  host.flow.confirmed = false; host.flow.verification = ''; host.flow.verifiedSnapshot = ''
}

export function fieldRemoveCancel(host: FieldRemoveHost): void {
  host.lifecycle.assertCurrent()
  if (!['ready', 'staged'].includes(host.flow.status)) throw new Error('只能取消未提交的字段删除')
  if (host.flow.staged) fieldRemoveDiscardOwned(host)
  fieldRemoveFinish(host)
}

export async function fieldRemoveStage(host: FieldRemoveHost): Promise<void> {
  if (host.flow.status !== 'ready' || !host.flow.row) throw new Error('请先预览字段删除')
  assertClean(host); assertPermission(host)
  if (snapshot(host) !== host.flow.baseline) throw new Error('删除预览已过期')
  const original = host.source.rows.find(row => row['rowid'] === host.fieldId)
  if (!original || JSON.stringify(original) !== JSON.stringify(host.flow.row)) throw new Error('原绑定字段已变化')
  try {if (await host.source.removeRow(host.fieldId) !== true) throw new Error('字段删除未暂存')}
  finally {host.flow.staged = host.source.dirtyTracking.pendingDeleteIds.has(host.fieldId); if (host.flow.staged) host.flow.status = 'staged'}
  host.lifecycle.assertCurrent(); assertPermission(host)
  host.source.discardEditingRows([host.fieldId])
  host.flow.status = 'staged'
}

export function fieldRemovePrepareSave(host: FieldRemoveHost): DataSpaceDefinitionSavePart {
  if (!['ready', 'staged'].includes(host.flow.status) || !host.flow.row || !host.dependencies) throw new Error('请先预览；未决字段删除不能重复提交')
  const previous = host.flow.status, dependencies = host.dependencies, row = host.flow.row, modelId = String(row['dataModelId'])
  let check: (() => void) | undefined
  return {
    dataSet: host.dataSet, targetId: host.targetId, modelId,
    prepare: async () => {
      assertClean(host); assertPermission(host)
      if (snapshot(host) !== host.flow.baseline) throw new Error('删除预览已过期，请取消后重新预览')
      await dependencies.load(true); assertClean(host)
      if (snapshot(host) !== host.flow.baseline) throw new Error('字段或引用已变化，请重新预览删除')
      check = await host.lifecycle.validate(row, host.views)
      check(); assertPermission(host)
    },
    apply: async () => {if (!host.flow.staged) await fieldRemoveStage(host)},
    check: () => {check?.(); assertPermission(host); if (snapshot(host) !== host.flow.baseline) throw new Error('提交前字段或依赖已变化')},
    targets: () => [{tableName: host.source.tableName, viewId: host.source.viewId, ids: [host.fieldId]}],
    dispatched: capture => {host.recoveryCapture = capture; host.flow.status = 'saving'; host.lifecycle.onDispatch()},
    confirm: async () => {
      host.flow.confirmed = true; host.flow.staged = false
      if (!await fieldRemoveReadback(host)) throw new Error(host.flow.verification)
      fieldRemoveFinish(host)
    },
    settled: () => {delete host.recoveryCapture},
    failed: stage => {
      if (!host.flow.row) return
      if (stage === 'confirmed') {host.flow.confirmed = true; host.flow.staged = false}
      if (stage === 'dispatched' || stage === 'confirmed') host.flow.status = host.flow.confirmed ? 'readback' : 'unknown'
      else host.flow.status = host.flow.staged ? 'staged' : previous
    },
  }
}

export async function fieldRemoveSave(host: FieldRemoveHost): Promise<boolean> {
  if (host.source.rows.some(row => row['rowid'] !== host.fieldId && (host.source.hasEditingChanges(String(row['rowid'])) || host.source.dirtyTracking.hasPendingChanges(String(row['rowid']))))) throw new Error('请由模型顶部统一保存字段草稿')
  await DataSpaceDefinitionSave.run([fieldRemovePrepareSave(host)])
  return true
}

function fieldRemoveDiscardOwned(host: FieldRemoveHost): void {
  assertClean(host, true)
  if (host.flow.staged) {
    if (host.source.dirtyTracking.pendingDeleteIds.has(host.fieldId)) {
      if (JSON.stringify(host.source.dirtyTracking.getPendingDeleteSnapshot(host.fieldId)) !== JSON.stringify(host.flow.row)) throw new Error('字段删除草稿已被其他操作修改')
    } else if (host.source.dirtyTracking.hasPendingChanges(host.fieldId)) throw new Error('待删字段出现其他修改')
    host.source.discardPendingChanges([host.fieldId]); host.flow.staged = false
  }
}

async function fieldRemoveReadback(host: FieldRemoveHost): Promise<boolean> {
  const dependencies = host.dependencies
  if (!dependencies) throw new Error('字段删除尚未读取依赖')
  assertClean(host, true)
  await dependencies.load(true)
  const loaded = await host.source.loadFromServer({allPages: true, maxRows: 50000})
  if (!loaded.success) throw new Error('字段删除后回读失败')
  assertClean(host)
  if (host.source.loadingError) throw new Error('字段删除后回读失败')
  const present = host.source.rows.some(row => row['rowid'] === host.fieldId)
  host.flow.verification = present ? '字段记录仍存在，不能确认删除成功' : host.flow.confirmed ? '字段删除回执与回读一致' : '未读取到字段；缺少完整删除回执，结果未确认'
  let dependenciesValid = true
  if (!present && host.flow.row) try {LowcodeDataSpaceFieldRemoveReferences.validate(host.views, host.flow.row)} catch (cause) {
    dependenciesValid = false; host.flow.verification = `删除后引用已变化：${cause instanceof Error ? cause.message : String(cause)}`
  }
  if (!present) {
    dependencies.invalidate([{table: host.source.tableName, id: host.fieldId}], [host.source])
  }
  host.flow.verifiedSnapshot = snapshot(host)
  return !present && host.flow.confirmed && dependenciesValid
}

export async function fieldRemoveVerify(host: FieldRemoveHost): Promise<boolean> {
  const recovery = flowStatus(host)
  if (!['unknown', 'readback', 'different'].includes(recovery)) throw new Error('没有待核验的字段删除')
  const capture = host.recoveryCapture
  if (capture && !capture.verified && capture.targets.some(target => target.tableName !== host.source.tableName
    || target.viewId !== host.source.viewId || target.ids.length !== 1 || target.ids[0] !== host.fieldId)) {
    throw new Error('原删除属于联合定义批次；请从完整字段工作区统一核验')
  }
  host.flow.status = 'saving'
  try {
    if (capture && !capture.verified && (capture.receiptInvalid || capture.targets.some(target => target.view.hasUnconfirmedSave))) {
      await verifyDataSpaceDefinitionCapture(host.dataSet, capture, capture.receiptInvalid === true)
    }
    if (!capture?.discarded) fieldRemoveDiscardOwned(host)
    const confirmed = await fieldRemoveReadback(host)
    delete host.recoveryCapture
    if (confirmed) fieldRemoveFinish(host); else host.flow.status = 'different'
    return confirmed
  } catch (error) {host.flow.status = 'readback'; throw error}
}

export function fieldRemoveAcceptCurrent(host: FieldRemoveHost): void {
  assertClean(host)
  if (host.flow.status !== 'different' || host.flow.verifiedSnapshot !== snapshot(host)) throw new Error('请先核验当前正式状态')
  fieldRemoveFinish(host)
}

/** 供调用者检查删除状态、异常回执并办理核验。 */
export type FieldRemoveHandle = {
  /** 读取当前编辑尝试的进度和核验状态。 */
  getState(): ReturnType<typeof fieldRemoveGetState>
  /** 检查保存回执是否无法匹配原提交。 */
  hasInvalidReceipt(): boolean
  /** 取得恢复原提交所需的变更快照。 */
  getRecoveryCapture(): DataSpaceDefinitionCaptureBatch | undefined
  /** 准备本次来源或字段变更的预览。 */
  preview(): Promise<void>
  /** 放弃当前未提交的编辑并释放占用。 */
  cancel(): void
  /** 将编辑内容加入当前待提交范围。 */
  stage(): Promise<void>
  /** 提交前准备变更快照与回读依据。 */
  prepareSave(): DataSpaceDefinitionSavePart
  /** 仅提交本次编辑捕获的变更，结果不明时保留原尝试。 */
  save(): Promise<boolean>
  /** 核对原提交是否生效，避免重复写入。 */
  verify(): Promise<boolean>
  /** 采纳已核验的当前定义作为编辑基线。 */
  acceptCurrent(): void
}

export function createFieldRemoveHandle(host: FieldRemoveHost): FieldRemoveHandle {
  return {
    getState: () => fieldRemoveGetState(host),
    hasInvalidReceipt: () => host.recoveryCapture?.receiptInvalid === true,
    getRecoveryCapture: () => host.recoveryCapture,
    preview: () => fieldRemovePreview(host),
    cancel: () => fieldRemoveCancel(host),
    stage: () => fieldRemoveStage(host),
    prepareSave: () => fieldRemovePrepareSave(host),
    save: () => fieldRemoveSave(host),
    verify: () => fieldRemoveVerify(host),
    acceptCurrent: () => fieldRemoveAcceptCurrent(host),
  }
}

export async function validateDesignFieldRemoval(gate: DesignSessionCommandGate, command: {
  row: DataRow
  views: readonly DataView[]
  ownerKey: string
}) {
  const {row, views, ownerKey} = command
    gate.assertOwner(); gate.assertMetadataClean()
    const file = gate.file, text = file?.getText() ?? null, revision = file?.revision
    const workspace = ownerKey.startsWith('modelFields@') ? gate.metadataDataSet.getView('Base_DataModel_Field', 'modelFields') : undefined
    const check = () => {
      gate.assertOwner(); gate.assertMetadataClean()
      if (workspace) gate.getModelSourceInputs(String(row['dataModelId'])).forEach(input => input.assertWorkspaceChanges())
      const space = gate.metadataDataSet.getView('Base_DataSet')
      if (space?.hasEditingChanges() || space?.dirtyTracking.hasPendingChanges()
        || [...gate.fieldEdits].some(([key, owner]) => owner.getState().status !== 'idle' && !(workspace && key.startsWith('modelFields@')))
        || [...gate.sourceInputs.values()].some(owner => owner.getState().status !== 'idle' && !(workspace && owner.belongsTo(String(row['dataModelId']), 'sourceInputFields')))
        || [...gate.fieldCreates.values()].some(owner => owner.getState().pending)
        || [...gate.fieldRemovals].some(([id, owner]) => id !== ownerKey && owner.getState().pending && !(workspace && id.startsWith('modelFields@') && owner.getState().preview?.modelId === row['dataModelId']))
        || [...gate.modelEdits].some(([id, owner]) => (owner.getState().pending || owner.getState().status !== 'idle') && !(workspace && id === row['dataModelId']))
        || gate.hasPendingModelCreate() || gate.hasPendingModelSourceEdits() || gate.hasPendingModelRemovals()) throw new Error('请先处理其他定义操作，再删除字段')
      if (gate.file !== file || file?.isDirty || file?.revision !== revision || (file?.getText() ?? null) !== text
        || file && file.saveStatus !== 'idle') throw new Error('字段删除的视图配置已变化或尚未确认')
    }
    check()
    const models = views[0], model = models?.rows.find(item => item['rowid'] === row['dataModelId'])
    if (!model || typeof model['rowid'] !== 'string' || typeof model['Name'] !== 'string') throw new Error('删除字段所属模型不可确认')
    const formal = await gate.readModel({scenarioId: gate.targetId, modelId: model['rowid'], modelName: model['Name']})
    check()
    if (formal.id !== model['rowid'] || formal.metaName !== model['Name'] || formal.sourceName !== model['MetaName']) throw new Error('正式模型身份或来源已变化')
    const fields = formal.fields.filter(item => item.id === row['rowid']), field = fields[0]
    if (fields.length !== 1 || !field || field.raw['FieldType'] !== row['FieldType'] || field.raw['ValueFun'] !== row['ValueFun']) throw new Error('删除字段的正式定义已变化')
    if (field.primaryKey) throw new Error('不能删除正式主键字段')
    LowcodeDataSpaceFieldOutput.validate({model: formal, original: row, patch: {}, operation: 'remove',
      config: file?.value ?? null, metadata: gate.metadataDataSet, targetId: gate.targetId, definitionViews: views})
    LowcodeDataSpaceFieldRemoveReferences.validate(views, row, workspace ? {fieldView: workspace} : {})
    const remote = await gate.previewRemoteViews()
    check()
    if (remote !== text) throw new Error('远端视图配置已变化，请重新打开后删除字段')
    return () => {check(); LowcodeDataSpaceFieldRemoveReferences.validate(views, row, workspace ? {fieldView: workspace} : {})}
}
