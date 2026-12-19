/**
 * @module lowcode/data-space/model-source/removal/model-remove-session
 * 职责：预览并删除一个正式模型及其字段、直接关系，逐项确认回执与回读（无独立命令类 FSM）。
 * 边界：数据和权限仍归原DataView；不跨入独立功能标签体系改删配置。
 * AI用途：删除模型前逐项核对所属字段和直接关系，分别跟踪提交结果与配置接续。
 */
import type {ModelChangeStatus} from '../model-source-shared'
import {queryContextIdentity, RequestState, resolveDataSetCommandStatus, type DataRow, type DataSet, type DataView} from '@spark-appworks/spark-data'
import * as SparkData from '@spark-appworks/spark-data'
import {ScenarioDefinitionRecords, ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {DataSpaceDefinitionSave, definitionTargetDraftSignature, verifyDataSpaceDefinitionCapture, type DataSpaceDefinitionCaptureBatch, type DataSpaceDefinitionSavePart, type DesignSessionCommandGate} from '../data-space-definition-save'
import {LowcodeDataSpaceModelRemoveReferences} from './model-remove-references'
import {LowcodeDataSpaceModelDependencies} from '../model/model-dependencies'

/** 原删除目标的视图、行键、记录与变更前快照。 */
type Removal = {
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView;
  /** 在本次元数据查询中定位目标记录的键。 */
  id: string;
  /** 持有原查询身份的目标元数据行。 */
  row: DataRow;
  /** 保留操作开始时的状态供后续核验。 */
  snapshot: string
}
/** 按视图和行键集合保留删除前的本地修改签名。 */
type RemovalDraftSignatures = ReadonlyArray<readonly [DataView, readonly string[], string]>
/** 在恢复模型删除时识别原批与后续草稿之间的变化。 */
type ModelRemoveRecoverySignatures = Readonly<{
  /** 本次需要逐项确认的变更目标。 */
  targets: ReadonlyArray<readonly [DataView, readonly string[], string]>
  /** 限定本次变更适用的模型和查询上下文。 */
  scope: RemovalDraftSignatures
}>

function removalDraftSignatures(host: ModelRemoveHost, capture?: DataSpaceDefinitionCaptureBatch): RemovalDraftSignatures {
  const targets = new Map<string, Set<string>>()
  for (const target of capture?.targets ?? []) {
    const ids = targets.get(target.tableName) ?? new Set<string>()
    target.ids.forEach(id => ids.add(id)); targets.set(target.tableName, ids)
  }
  const views = new Set(host.views.flatMap(view => view.dataTable?.viewList ?? [view]))
  return [...views].map(view => {
    const ignored = [...targets.get(view.tableName) ?? []].sort()
    return [view, ignored, removalDraftState(view, new Set(ignored))] as const
  })
}

function assertNoRemovalUnconfirmedCaptures(host: ModelRemoveHost): void {
  const view = host.views.flatMap(source => source.dataTable?.viewList ?? [source]).find(candidate => candidate.hasUnconfirmedSave)
  if (view) throw new Error(`删除恢复范围仍有其他未确认保存：${view.tableName}@${view.viewId}`)
}

function assertRemovalDraftSignatures(signatures: RemovalDraftSignatures, message: string): void {
  if (!removalDraftSignaturesMatch(signatures)) throw new Error(message)
}

function removalDraftSignaturesMatch(signatures: RemovalDraftSignatures): boolean {
  return signatures.every(([view, ignoredIds, signature]) => !view.destroyed && removalDraftState(view, new Set(ignoredIds)) === signature)
}

function targetDraftSignaturesMatch(signatures: ModelRemoveRecoverySignatures['targets']): boolean {
  return signatures.every(([view, ids, signature]) => !view.destroyed && definitionTargetDraftSignature(view, ids) === signature)
}

function removalDraftState(view: DataView, ignored: ReadonlySet<string>): string {
  const ids = new Set<string>([...view.dirtyTracking.pendingCreateIds, ...view.dirtyTracking.dirtyRowIds, ...view.dirtyTracking.pendingDeleteIds].map(String))
  for (const row of view.rows) {const id = view.getPkKey(row); if (id !== undefined && view.hasEditingChanges(id)) ids.add(String(id))}
  return definitionTargetDraftSignature(view, [...ids].filter(id => !ignored.has(id)).sort())
}

function watchRemovalEdits(host: ModelRemoveHost): {assertUnchanged(): void; dispose(): void} {
  const views = new Set(host.views.flatMap(view => view.dataTable?.viewList ?? [view]))
  const edited = new Set<DataView>(), listeners = new Map<DataView, (event: unknown) => void>()
  for (const view of views) {const listener = () => edited.add(view); view.events.on('editingFieldChanged', listener); listeners.set(view, listener)}
  return {assertUnchanged: () => {if (edited.size) throw new Error('删除操作等待期间出现新编辑；修改已保留，请重新核验')},
    dispose: () => listeners.forEach((listener, view) => view.events.off('editingFieldChanged', listener))}
}

/** 删除预览的场景文件基线及数据库删除后的局部收尾。 */
export type LowcodeDataSpaceModelRemovalFilePlan = Readonly<{
  /** 捕获修改前的值，供比较后续变更与回读结果。 */
  baseline: string | null
  /** 标记本次变更是否涉及布局。 */
  layout: boolean
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent(): void
  /** 记录本轮处理是否已涵盖全部目标。 */
  complete(reconcile: boolean): Promise<void>
}>

/** 跟踪本次模型、字段和关系删除条目及配置续办进度。 */
export type ModelRemoveFlow = {
  /** 区分当前编辑尝试所处的处理阶段。 */
  status: ModelChangeStatus
  /** 需要按项核验的变更明细。 */
  entries: Removal[]
  /** 标记本次修改是否已经进入待保存范围。 */
  staged: Set<Removal>
  /** 捕获修改前的值，供比较后续变更与回读结果。 */
  baseline: string
  /** 在当前设计范围内识别模型、字段或来源的名称。 */
  name: string
  /** 标明本次提交是否已得到确认。 */
  confirmed: boolean
  /** 标记数据库变更是否全部处理完毕。 */
  databaseComplete: boolean
  /** 与元数据变更配套的文件写入方案。 */
  filePlan: LowcodeDataSpaceModelRemovalFilePlan | null
  /** 保留核验本次变更所需的目标与预期信息。 */
  verification: Array<{table: string; id: string; result: string}>
  /** 待恢复的原始变更与目标集合。 */
  recoveryCapture?: DataSpaceDefinitionCaptureBatch
  /** 按正式回读核验后的内容快照。 */
  verifiedSnapshot: string
  /** 供恢复时逐项比对的原始签名。 */
  recoverySignatures?: ModelRemoveRecoverySignatures
}

/** 删除前核对原域和受影响视图的文件配置。 */
export type ModelRemoveLifecycle = Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent(): void
  /** 核对配套文件与当前模型定义是否一致。 */
  validateFile(views: readonly DataView[]): Promise<LowcodeDataSpaceModelRemovalFilePlan>
  /** 记录请求已实际发出，供后续区分未提交与结果未知。 */
  onDispatch(): void
}>

/** 汇集模型、字段和关系的删除视图与原批状态。 */
export type ModelRemoveHost = {
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  readonly dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  readonly targetId: string
  /** 定位正式模型，独立于显示名和场景内表键。 */
  readonly modelId: string
  /** 跟踪本次编辑的有效期与释放状态。 */
  readonly lifecycle: ModelRemoveLifecycle
  /** 列出本次定义变更需要核对的依赖。 */
  readonly dependencies: LowcodeDataSpaceModelDependencies
  /** 需要同步或复核的命名视图集合。 */
  readonly views: DataView[]
  /** 本项编辑持有的草稿、提交与核验进度。 */
  flow: ModelRemoveFlow
}

/** 通过目标空间与元数据集初始化模型删除预览。 */
export type ModelRemoveHostInput = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 定位正式模型，独立于显示名和场景内表键。 */
  modelId: string
  /** 跟踪本次编辑的有效期与释放状态。 */
  lifecycle: ModelRemoveLifecycle
}>

export function createModelRemoveHost(input: ModelRemoveHostInput): ModelRemoveHost {
  const {dataSet, targetId, modelId, lifecycle} = input
  const dependencies = new LowcodeDataSpaceModelDependencies({dataSet, targetId, modelId, operation: 'remove', assertCurrent: () => lifecycle.assertCurrent()})
  return {dataSet, targetId, modelId, lifecycle, dependencies, views: dependencies.views,
    flow: {status: 'idle', entries: [], staged: new Set(), baseline: '', name: '', confirmed: false, databaseComplete: false, filePlan: null, verification: [], verifiedSnapshot: ''}}
}

function assertOwner(host: ModelRemoveHost): void {
  host.dependencies.assertOwner()
}

function assertClean(host: ModelRemoveHost, readback = false): void {
  assertOwner(host)
  host.dependencies.assertSiblingsClean()
  if (!readback) host.dependencies.assertFieldScope()
  const {views, flow, targetId} = host
  for (const view of views) {
    if (view.mutating || view.hasUnconfirmedSave || view.requestState === RequestState.Loading || !readback && view.requestState !== RequestState.Loaded) throw new Error('删除所需数据尚未完整读取或仍在操作')
    if (view.hasEditingChanges() || view.dirtyTracking.pendingCreateIds.size || view.dirtyTracking.dirtyRowIds.size
      || [...view.dirtyTracking.pendingDeleteIds].some(id => ![...flow.staged].some(item => item.view === view && item.id === id))) throw new Error('请先处理其他草稿，不能合并或覆盖')
    if (!readback && !flow.staged.size && view.total !== view.rows.length) throw new Error('删除所需数据未完整读取')
    const ids = new Set<string>()
    for (const row of view.rows) {
      if (typeof row['rowid'] !== 'string' || !row['rowid'] || ids.has(row['rowid']) || view.getPkKey(row) !== row['rowid']
        || row['dataSetId'] !== targetId || ['rowid', 'dataSetId'].some(key => view.fieldAccess(row, key).read !== 'visible')) throw new Error('删除数据身份、唯一性或目标归属不可核验')
      ids.add(row['rowid'])
    }
  }
}

function snapshot(host: ModelRemoveHost): string {
  return JSON.stringify(host.views.map(view => [...view.rows, ...[...host.flow.staged].filter(item => item.view === view).map(item => item.row)]
    .sort((left, right) => String(left['rowid']).localeCompare(String(right['rowid'])))))
}

function modelRemovePrepare(host: ModelRemoveHost): void {
  assertClean(host)
  const [models, fields, relations] = host.views
  if (!models || !fields || !relations) throw new Error('删除所需正式视图缺失')
  const row = models.rows.find(item => item['rowid'] === host.modelId)
  if (!row || models.fieldAccess(row, 'Name').read !== 'visible' || typeof row['Name'] !== 'string' || !row['Name']) throw new Error('模型身份或注册名不可读取')
  host.flow.name = row['Name']
  for (const [view, keys] of [[fields, ['dataModelId']], [relations, ['parentModId', 'childModId']]] as const) {
    if (view.rows.some(item => keys.some(key => view.fieldAccess(item, key).read !== 'visible' || typeof item[key] !== 'string' || !item[key]))) throw new Error('字段或关系归属不可核验，不能删除')
  }
  LowcodeDataSpaceModelRemoveReferences.validate({views:host.views,modelId:host.modelId,modelName:host.flow.name})
  host.flow.entries = host.views.flatMap(view => view.rows.filter(item => view === models ? item['rowid'] === host.modelId
    : view === fields ? item['dataModelId'] === host.modelId : item['parentModId'] === host.modelId || item['childModId'] === host.modelId)
    .map(item => ({view, id: String(item['rowid']), row: item, snapshot: JSON.stringify(item)})))
  assertPermissions(host)
  host.flow.baseline = snapshot(host)
}

function assertPermissions(host: ModelRemoveHost): void {
  for (const item of host.flow.entries) {
    if (item.view.deleteActionState(item.row) !== 'enabled') throw new Error(`缺少删除权限：${item.view.tableName}/${item.id}`)
    if (host.flow.staged.has(item) && JSON.stringify(item.view.dirtyTracking.getPendingDeleteSnapshot(item.id)) !== item.snapshot) throw new Error('待删记录快照已变化')
  }
}

export function modelRemoveGetState(host: ModelRemoveHost) {
  const status = resolveDataSetCommandStatus(host.flow.status, host.views)
  const {flow} = host
  return {status, pending: status !== 'idle', preview: flow.entries.length ? {name: flow.name, layout: flow.filePlan?.layout === true,
    records: host.views.map(view => ({table: view.tableName, ids: flow.entries.filter(item => item.view === view).map(item => item.id)})).filter(item => item.ids.length)} : null,
  canDiscardNotApplied: status === 'different' && flow.recoveryCapture?.resolution === 'not-applied' && !flow.recoveryCapture.discarded && !!flow.recoverySignatures
    && targetDraftSignaturesMatch(flow.recoverySignatures.targets) && removalDraftSignaturesMatch(flow.recoverySignatures.scope),
  verification: flow.verification.map(item => ({...item}))}
}

export async function modelRemovePreview(host: ModelRemoveHost): Promise<void> {
  if (resolveDataSetCommandStatus(host.flow.status, host.views) !== 'idle') throw new Error('请先处理当前删除操作')
  host.flow.status = 'previewing'
  try {
    assertClean(host, true); await host.dependencies.load()
    modelRemovePrepare(host)
    const filePlan = await host.lifecycle.validateFile(host.views)
    filePlan.assertCurrent(); assertClean(host); assertPermissions(host)
    if (host.flow.baseline !== snapshot(host)) throw new Error('预览期间元数据已变化')
    host.flow.filePlan = filePlan
    host.flow.status = 'ready'
  } catch (error) {modelRemoveFinish(host); throw error}
}

function modelRemoveFinish(host: ModelRemoveHost): void {
  host.flow.status = 'idle'; host.flow.entries = []; host.flow.staged.clear(); host.flow.verification = []
  host.flow.confirmed = false; host.flow.databaseComplete = false; host.flow.filePlan = null; host.flow.baseline = ''
  host.flow.verifiedSnapshot = ''; delete host.flow.recoveryCapture; delete host.flow.recoverySignatures
}

export function modelRemoveCancel(host: ModelRemoveHost): void {
  assertOwner(host)
  if (resolveDataSetCommandStatus(host.flow.status, host.views) !== 'ready') throw new Error('只能取消尚未提交的删除预览')
  modelRemoveFinish(host)
}

export async function modelRemoveSave(host: ModelRemoveHost): Promise<boolean> {
  if (resolveDataSetCommandStatus(host.flow.status, host.views) !== 'ready') throw new Error('请先预览；未决删除不能重复提交')
  host.flow.status = 'saving'
  let filePlan: LowcodeDataSpaceModelRemovalFilePlan | undefined
  let editGuard: ReturnType<typeof watchRemovalEdits> | undefined
  const check = () => {
    const plan = filePlan ?? host.flow.filePlan
    plan?.assertCurrent(); assertClean(host); assertPermissions(host)
    if (snapshot(host) !== host.flow.baseline) throw new Error('提交前元数据已变化')
  }
  const part: DataSpaceDefinitionSavePart = {
    dataSet: host.dataSet, targetId: host.targetId, modelId: host.modelId,
    prepare: async () => {
      assertClean(host); assertPermissions(host)
      if (snapshot(host) !== host.flow.baseline) throw new Error('删除预览已过期，请取消后重新预览')
      await host.dependencies.load(true); assertClean(host)
      if (snapshot(host) !== host.flow.baseline) throw new Error('正式定义已变化，请重新预览删除')
      modelRemovePrepare(host)
      filePlan = await host.lifecycle.validateFile(host.views)
      if (host.flow.filePlan?.baseline !== filePlan.baseline) throw new Error('删除预览的文件已变化，请取消后重新预览')
      host.flow.filePlan = filePlan; check()
    },
    apply: async () => {
      check()
      for (const item of host.flow.entries) {
        check()
        if (await item.view.removeRow(item.id) !== true) throw new Error('记录删除尚未暂存')
        host.flow.staged.add(item)
      }
    },
    check,
    targets: () => host.views.map(view => ({tableName: view.tableName, viewId: view.viewId,
      ids: host.flow.entries.filter(item => item.view === view).map(item => item.id)})).filter(view => view.ids.length),
    dispatched: capture => {host.flow.recoveryCapture = capture; host.flow.status = 'saving'; editGuard = watchRemovalEdits(host); host.lifecycle.onDispatch()},
    confirm: async () => {
      editGuard?.assertUnchanged()
      host.flow.confirmed = true; host.flow.staged.clear()
      if (!await modelRemoveReadback(host)) throw new Error('删除回读仍有记录，不能确认完整成功')
      editGuard?.assertUnchanged()
      await modelRemoveCompleteConfiguration(host, false)
      editGuard?.assertUnchanged()
      modelRemoveFinish(host)
    },
    settled: () => {editGuard?.dispose(); editGuard = undefined; delete host.flow.recoveryCapture},
    failed: stage => {
      editGuard?.dispose(); editGuard = undefined
      if (stage === 'confirmed') host.flow.status = host.flow.databaseComplete ? 'configuration' : 'readback'
      else if (stage === 'dispatched') host.flow.status = 'unknown'
      else {
        host.flow.status = 'readback'
        try {modelRemoveDiscardOwned(host); host.flow.status = 'ready'} catch { /* 保留被外部改变的草稿，不能自动覆盖。 */ }
      }
    },
  }
  await DataSpaceDefinitionSave.run([part])
  return true
}

function modelRemoveDiscardOwned(host: ModelRemoveHost): void {
  assertClean(host, true)
  for (const item of host.flow.staged) {
    if (item.view.dirtyTracking.pendingDeleteIds.has(item.id)) {
      if (JSON.stringify(item.view.dirtyTracking.getPendingDeleteSnapshot(item.id)) !== item.snapshot) throw new Error('删除草稿已变化，不能覆盖')
    } else if (item.view.dirtyTracking.hasPendingChanges(item.id)) throw new Error('待删记录出现其他修改')
  }
  for (const view of host.views) view.discardPendingChanges([...host.flow.staged].filter(item => item.view === view).map(item => item.id))
  host.flow.staged.clear()
}

async function modelRemoveReadback(host: ModelRemoveHost): Promise<boolean> {
  host.flow.databaseComplete = false; host.flow.verification = []
  assertClean(host, true)
  await host.dependencies.load(true)
  assertClean(host)
  const discovered: Array<{table: string; id: string; result: string}> = []
  for (const view of host.views) {
    const ownerKeys = view.tableName === 'Base_DataModel_Field' ? ['dataModelId']
      : view.tableName === 'Base_DataModel_Relation' ? ['parentModId', 'childModId'] : []
    for (const row of view.rows) {
      if (ownerKeys.some(key => view.fieldAccess(row, key).read !== 'visible' || typeof row[key] !== 'string' || !row[key])) {
        throw new Error('删除回读的从属归属不可核验，不能确认完成')
      }
      if (ownerKeys.some(key => row[key] === host.modelId) && !host.flow.entries.some(item => item.view === view && item.id === row['rowid'])) {
        discovered.push({table: view.tableName, id: String(row['rowid']), result: '新增从属记录仍存在；不在原删除清单'})
      }
    }
  }
  host.flow.verification = [...host.flow.entries.map(item => ({table: item.view.tableName, id: item.id,
    result: item.view.rows.some(row => row['rowid'] === item.id) ? '记录仍存在' : host.flow.confirmed ? '回执与回读一致' : '未读取到记录；缺少完整删除回执，结果未确认'})), ...discovered]
  const confirmed = host.flow.confirmed && host.flow.verification.every(item => item.result === '回执与回读一致')
  host.dependencies.invalidate(host.flow.entries.map(item => ({table: item.view.tableName, id: item.id})))
  host.flow.verifiedSnapshot = snapshot(host)
  return confirmed
}

async function modelRemoveCompleteConfiguration(host: ModelRemoveHost, reconcile: boolean): Promise<void> {
  host.flow.databaseComplete = true
  assertClean(host)
  if (!host.flow.filePlan) throw new Error('删除文件计划已丢失，不能确认完成')
  await host.flow.filePlan.complete(reconcile)
  assertOwner(host); assertClean(host)
}

export async function modelRemoveVerify(host: ModelRemoveHost): Promise<boolean> {
  const recovery = resolveDataSetCommandStatus(host.flow.status, host.views)
  if (!['unknown', 'readback', 'different', 'configuration'].includes(recovery)) throw new Error('没有可核验的删除')
  const reconcile = recovery === 'configuration'
  const capture = host.flow.recoveryCapture
  if (capture?.resolution === 'not-applied' && capture.discarded) {
    host.flow.status = 'saving'
    try {
      await host.dependencies.load(true); assertClean(host)
      if (snapshot(host) !== host.flow.baseline) {
        host.flow.verification = [{table: 'Base_DataSet', id: host.targetId, result: 'SPARK 未执行原删除，但正式元数据已变化；保留操作并处理差异'}]
        host.flow.status = 'different'
        return false
      }
      modelRemoveFinish(host)
      return false
    } catch (error) {host.flow.status = 'readback'; throw error}
  }
  if (!capture) {
    if (!['readback', 'different'].includes(recovery) || host.flow.confirmed || host.flow.databaseComplete) throw new Error('缺少原删除批次捕获；不能根据当前数据推断删除结果')
    modelRemoveDiscardOwned(host)
    host.flow.status = 'ready'; host.flow.verification = []
    return false
  }
  for (const target of capture.targets) {
    if (host.dataSet.getView(target.tableName, target.viewId) !== target.view || target.view.destroyed
      || queryContextIdentity(target.view.queryContext) !== target.queryContext) throw new Error('原删除批次视图或查询上下文已变化；未知结果仍保留')
  }
  const priorNotApplied = capture.resolution === 'not-applied' ? host.flow.recoverySignatures : undefined
  const targetSignatures = priorNotApplied?.targets ?? capture.targets.map(target => [target.view, target.ids, definitionTargetDraftSignature(target.view, target.ids)] as const)
  const unrelatedSignatures = priorNotApplied?.scope ?? removalDraftSignatures(host, capture)
  if (priorNotApplied && (!targetDraftSignaturesMatch(targetSignatures) || !removalDraftSignaturesMatch(unrelatedSignatures))) {
    throw new Error('原 SPARK 未执行结论后出现新草稿或native delta；保留修改，不能重新盖章删除意图')
  }
  host.flow.recoverySignatures ??= {targets: targetSignatures, scope: unrelatedSignatures}
  host.flow.status = 'saving'
  const nativeGuard = watchRemovalEdits(host)
  try {
    let nativeResolution = capture.resolution
    if (nativeResolution !== 'confirmed' && nativeResolution !== 'not-applied' && nativeResolution !== 'accepted-current') {
      const outcome = await verifyDataSpaceDefinitionCapture(host.dataSet, capture)
      nativeResolution = outcome === 'already-confirmed' ? capture.resolution : outcome
    }
    nativeGuard.assertUnchanged()
    assertRemovalDraftSignatures(unrelatedSignatures, '原删除批次核验期间出现非目标草稿或native delta；修改已保留')
    for (const target of capture.targets) {
      if (host.dataSet.getView(target.tableName, target.viewId) !== target.view || target.view.destroyed
        || queryContextIdentity(target.view.queryContext) !== target.queryContext) throw new Error('原删除批次视图或查询上下文已变化；未知结果仍保留')
    }
    if (nativeResolution === 'not-applied') {
      if (targetSignatures.some(([view, ids, signature]) => definitionTargetDraftSignature(view, ids) !== signature)) throw new Error('SPARK 核验期间原删除目标出现新草稿；保留修改并重新核验')
      host.flow.recoverySignatures = {targets: targetSignatures, scope: unrelatedSignatures}
      host.flow.verification = host.flow.entries.map(item => ({table: item.view.tableName, id: item.id, result: 'SPARK 确认原批次未执行；原删除意图保留，须明确放弃后重读'}))
      host.flow.status = 'different'
      return false
    }
    if (nativeResolution !== 'confirmed') throw new Error('原删除批次未取得正式 SPARK 回执；删除仍未确认')
    nativeGuard.dispose()
    assertNoRemovalUnconfirmedCaptures(host)
    host.flow.confirmed = true
    delete host.flow.recoverySignatures
    modelRemoveDiscardOwned(host)
    const readbackSignatures = removalDraftSignatures(host, capture), readbackGuard = watchRemovalEdits(host)
    try {
      const confirmed = await modelRemoveReadback(host)
      readbackGuard.assertUnchanged()
      assertRemovalDraftSignatures(readbackSignatures, '删除领域回读期间出现非目标草稿或native delta；修改已保留')
      if (confirmed) {
        await modelRemoveCompleteConfiguration(host, reconcile)
        readbackGuard.assertUnchanged()
        assertRemovalDraftSignatures(readbackSignatures, '文件完成期间出现模型删除范围内的新草稿或native delta；修改已保留')
        modelRemoveFinish(host)
      } else {host.flow.databaseComplete = false; host.flow.status = 'different'}
      return confirmed
    } finally {readbackGuard.dispose()}
  } catch (error) {
    host.flow.status = capture.resolution === undefined ? 'unknown' : host.flow.databaseComplete ? 'configuration' : 'readback'
    throw error
  }
  finally {nativeGuard.dispose()}
}

export async function modelRemoveDiscardNotApplied(host: ModelRemoveHost): Promise<void> {
  const capture = host.flow.recoveryCapture
  const signatures = host.flow.recoverySignatures
  if (host.flow.status !== 'different' || capture?.resolution !== 'not-applied' || !signatures
    || !targetDraftSignaturesMatch(signatures.targets) || !removalDraftSignaturesMatch(signatures.scope)) {
    throw new Error('只有原 SPARK 批次确认未执行且目标没有后续改动时，才能明确放弃删除意图')
  }
  assertOwner(host)
  assertNoRemovalUnconfirmedCaptures(host)
  for (const target of capture.targets) {
    if (host.dataSet.getView(target.tableName, target.viewId) !== target.view || target.view.destroyed
      || queryContextIdentity(target.view.queryContext) !== target.queryContext) throw new Error('原删除目标或查询上下文已变化；保留删除状态')
    if (target.view.mutating || target.view.requestState === RequestState.Loading) {
      throw new Error(`原删除目标视图正忙，未放弃任何删除意图：${target.tableName}@${target.viewId}`)
    }
  }
  host.flow.status = 'saving'
  const refreshGuard = watchRemovalEdits(host)
  try {
    for (const target of capture.targets) target.view.discardPendingChanges([...target.ids])
    host.flow.staged.clear()
    capture.discarded = true
    await host.dependencies.load(true)
    refreshGuard.assertUnchanged()
    assertRemovalDraftSignatures(signatures.scope, '放弃删除意图后的正式重读期间出现新草稿或native delta；修改已保留')
    assertClean(host)
    if (snapshot(host) !== host.flow.baseline) {
      host.flow.status = 'different'; host.flow.verifiedSnapshot = snapshot(host)
      throw new Error('原定义已变化；删除意图已放弃但数据差异仍保留待处理')
    }
    modelRemoveFinish(host)
  } catch (error) {if (host.flow.status === 'saving') host.flow.status = capture.discarded ? 'readback' : 'different'; throw error}
  finally {refreshGuard.dispose()}
}

/** 提供删除预览、办理和原批状态查询入口。 */
export type ModelRemoveHandle = {
  /** 读取当前编辑尝试的进度和核验状态。 */
  getState(): ReturnType<typeof modelRemoveGetState>
  /** 准备本次来源或字段变更的预览。 */
  preview(): Promise<void>
  /** 放弃当前未提交的编辑并释放占用。 */
  cancel(): void
  /** 仅提交本次编辑捕获的变更，结果不明时保留原尝试。 */
  save(): Promise<boolean>
  /** 核对原提交是否生效，避免重复写入。 */
  verify(): Promise<boolean>
  /** 仅在核验为未生效后放弃原尝试。 */
  discardNotApplied(): Promise<void>
}

export function createModelRemoveHandle(host: ModelRemoveHost): ModelRemoveHandle {
  return {
    getState: () => modelRemoveGetState(host),
    preview: () => modelRemovePreview(host),
    cancel: () => modelRemoveCancel(host),
    save: () => modelRemoveSave(host),
    verify: () => modelRemoveVerify(host),
    discardNotApplied: () => modelRemoveDiscardNotApplied(host),
  }
}

export async function validateDesignModelRemoval(gate: DesignSessionCommandGate, modelId: string, views: readonly SparkData.DataView[]) {
    gate.assertOwner(); gate.assertMetadataClean()
    const file = gate.file, text = file?.getText() ?? null, revision = file?.revision
    const layoutView = gate.metadataDataSet.getView('DataSpaceLayoutDefinition', 'default')
    if (!layoutView || layoutView.dataTable?.resourceId !== ScenarioDefinitionRecords.resources.DataSpaceLayoutDefinition) throw new Error('布局定义视图缺失')
    const assertLayoutClean = () => {
      if (layoutView.dataTable?.viewList.some(view => view.mutating || view.requestState === SparkData.RequestState.Loading
        || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())) throw new Error('请先处理布局草稿或查询，再删除模型')
    }
    const assertCurrent = () => {
      gate.assertOwner(); gate.assertMetadataClean()
      assertLayoutClean()
      const space = gate.metadataDataSet.getView('Base_DataSet', 'default')
      // 本操作暂存的删除也会被编辑owner看作pending；草稿由删除owner检查，这里只拦其他未决提交。
      if (space?.hasEditingChanges() || space?.dirtyTracking.hasPendingChanges()
        || [...gate.modelEdits.values(), ...gate.fieldEdits.values(), ...gate.sourceInputs.values()].some(owner => owner.getState().status !== 'idle')
        || gate.hasPendingModelCreate() || gate.hasPendingModelSourceEdits()) throw new Error('请先处理其他定义操作，再删除模型')
      if (gate.file !== file || file?.isDirty || file?.revision !== revision || (file?.getText() ?? null) !== text
        || gate.viewState && gate.viewState.saveStatus !== 'idle') throw new Error('视图配置已变化或尚未确认，请先处理配置')
    }
    assertCurrent()
    const config = file?.value.toJSON(), tables = config?.['tables']
    const models = gate.metadataDataSet.getView('Base_DataModel', 'default')
    const modelName = models?.rows.find(row => row['rowid'] === modelId)?.['Name']
    if (isRecord(tables)) for (const [name, table] of Object.entries(tables)) {
      if (isRecord(table) && isRecord(table['modelBinding']) && (table['modelBinding']['modelId'] === modelId
        || typeof modelName === 'string' && table['modelBinding']['modelName'] === modelName)) throw new Error(`模型仍有视图绑定：${name}，请先解除并保存`)
    }
    const removedRelations = new Set(views.find(view => view.tableName === 'Base_DataModel_Relation')?.rows
      .filter(row => row['parentModId'] === modelId || row['childModId'] === modelId).map(row => row['rowid']))
    if (!file?.value.usesNativeResourceRelations && Array.isArray(config?.['resourceRelations']) && config['resourceRelations'].some(relation => isRecord(relation)
      && removedRelations.has(relation['sourceRelationId']))) throw new Error('文件仍有来源关系扩展，请先解除并保存')
    const remote = await gate.previewRemoteViews()
    assertCurrent()
    if (remote !== text) throw new Error('远端视图配置已变化，请重新打开后预览删除')
    const layout = config?.['layout']
    const hasLayout = isRecord(layout) && (isRecord(layout['modelPositions']) && Object.hasOwn(layout['modelPositions'], modelId)
      || isRecord(layout['unboundEdges']) && Object.values(layout['unboundEdges']).some(edge => isRecord(edge) && (edge['source'] === modelId || edge['target'] === modelId)))
    if (hasLayout) {
      await layoutView.refresh()
      if (layoutView.loadingError) throw layoutView.loadingError
      assertCurrent()
    }
    const layoutRow = () => {
      if (layoutView.destroyed || gate.metadataDataSet.getView(layoutView.tableName, layoutView.viewId) !== layoutView
        || layoutView.queryContext['dataSpaceId'] !== gate.targetId || layoutView.requestState !== SparkData.RequestState.Loaded
        || layoutView.rows.length !== 1 || layoutView.total !== 1 || layoutView.rows[0]?.['dataSetId'] !== gate.targetId) throw new Error('布局查询身份已变化')
      const id = layoutView.getPkKey(layoutView.rows[0])
      if (id === undefined) throw new Error('布局定义记录缺少主键')
      const row = layoutView.getEditingRow(id)
      if (!row) throw new Error('布局定义记录缺失')
      return {id, row}
    }
    const layoutSignature = () => JSON.stringify(Object.entries(layoutRow().row).sort(([a], [b]) => a.localeCompare(b)))
    let ownedLayout = hasLayout ? layoutSignature() : null
    let ownedText = text
    const assertCompletion = (): void => {
      gate.assertLive(); gate.assertMetadataClean()
      if (hasLayout && (layoutSignature() !== ownedLayout || layoutView.mutating
        || layoutView.dataTable?.viewList.some(view => view !== layoutView && (view.mutating || view.requestState === SparkData.RequestState.Loading
          || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())))) throw new Error('布局清理期间出现外来草稿或查询，不能覆盖')
      if (gate.file !== file || gate.options.workspace.getScenarioViews(gate.targetId) !== file
        || (file?.getText() ?? null) !== ownedText) throw new Error('布局清理期间文件或外来草稿已变化，不能覆盖')
      for (const tableName of ['Base_DataModel', 'Base_DataModel_Field', 'Base_DataModel_Relation']) {
        const view = views.find(item => item.tableName === tableName)
        if (view?.requestState !== SparkData.RequestState.Loaded || gate.metadataDataSet.getView(tableName, view.viewId) !== view || view.mutating || view.rows.length !== view.total
          || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) throw new Error('布局清理所需元数据已变化或仍有草稿')
        if (view.rows.some(row => tableName === 'Base_DataModel' ? row['rowid'] === modelId
          : tableName === 'Base_DataModel_Field' ? row['dataModelId'] === modelId : row['parentModId'] === modelId || row['childModId'] === modelId)) {
          throw new Error('模型或从属定义仍存在，不能清理布局')
        }
      }
    }
    const refreshProjection = async (): Promise<void> => {
      await gate.refresh({deferDefinition: true})
    }
    const submitLayout = async (): Promise<void> => {
      assertCompletion()
      try {
        const result = await gate.metadataDataSet.saveChanges({views: [{tableName: layoutView.tableName, viewId: layoutView.viewId}]})
        if (!result.success) throw new Error(result.message ?? '模型已删除，布局清理尚未确认')
        if (file && !file.isDirty && file.saveStatus === 'idle') ownedText = file.getText()
      } finally {
        if (file?.saveStatus === 'unknown' && file.getText() === file.submittedText) ownedText = file.getText()
      }
      assertCompletion()
      if (layoutView.hasEditingChanges() || layoutView.dirtyTracking.hasPendingChanges()) throw new Error('布局还有未确认修改')
    }
    const assertRemovedReferences = (value: ScenarioViewConfig): void => {
      const candidate = value.toJSON(), candidateTables = candidate['tables']
      if (isRecord(candidateTables) && Object.values(candidateTables).some(table => isRecord(table) && isRecord(table['modelBinding'])
        && (table['modelBinding']['modelId'] === modelId || table['modelBinding']['modelName'] === modelName))) {
        throw new Error('当前文件仍绑定已删除模型，请先修复配置后继续')
      }
      if (!value.usesNativeResourceRelations && Array.isArray(candidate['resourceRelations']) && candidate['resourceRelations'].some(relation => isRecord(relation)
        && removedRelations.has(relation['sourceRelationId']))) throw new Error('当前文件仍引用已删除模型关系，请先修复配置后继续')
    }
    return {baseline: text, layout: hasLayout, assertCurrent, complete: async (reconcile: boolean) => {
      assertCompletion()
      if (!file || !hasLayout) return
      if (file.saveStatus === 'pending') throw new Error('布局文件仍在提交，请等待完成')
      if (file.saveStatus === 'unknown') {
        try {
          await submitLayout()
          await refreshProjection(); return
        } catch (error) {
          if (!reconcile || !(error instanceof Error) || !error.message.startsWith('SCENARIO_VIEW_CONFLICT:')) throw error
        }
      }
      if (reconcile) {
        const currentRemote = await gate.previewRemoteViews()
        assertCompletion()
        if (currentRemote !== null) assertRemovedReferences(new ScenarioViewConfig(gate.targetId, currentRemote))
        if (currentRemote !== file.savedText || file.saveStatus !== 'idle') {
          await gate.adoptViews({expectedRevision: file.revision, previewText: currentRemote,
            discardViews: [{tableName: layoutView.tableName, viewId: layoutView.viewId}]})
          gate.assertLive()
          if (currentRemote === null) {await refreshProjection(); return}
          ownedText = currentRemote
          ownedLayout = layoutSignature()
          assertCompletion()
        }
      }
      assertRemovedReferences(file.value)
      const {id, row} = layoutRow()
      if (isRecord(row['unboundEdges'])) {
        const edges = Object.fromEntries(Object.entries(row['unboundEdges'])
          .filter(([, edge]) => !isRecord(edge) || edge['source'] !== modelId && edge['target'] !== modelId))
        if (Object.keys(edges).length !== Object.keys(row['unboundEdges']).length) layoutView.updateEditingValue(id, 'unboundEdges', edges)
      }
      if (isRecord(row['modelPositions']) && Object.hasOwn(row['modelPositions'], modelId)) {
        const positions = {...row['modelPositions']}
        Reflect.deleteProperty(positions, modelId)
        layoutView.updateEditingValue(id, 'modelPositions', positions)
      }
      ownedLayout = layoutSignature()
      assertCompletion()
      if (layoutView.hasEditingChanges() || layoutView.dirtyTracking.hasPendingChanges()) await submitLayout()
      assertCompletion()
      if (file.isDirty || file.saveStatus !== 'idle') throw new Error('模型已删除，布局清理尚未确认')
      await refreshProjection()
    }}
}
