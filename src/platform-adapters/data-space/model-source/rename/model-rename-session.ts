/**
 * @module lowcode/data-space/model-source/rename/model-rename-session
 * 职责：预览并提交模型注册名及本空间结构化引用，接续原场景配置保存（无独立命令类 FSM）。
 * 边界：原DataView承担权限与批量保存；未知回执只回读，不重放数据库写入。
 * AI用途：从改名预览核对定义、工具引用和配置差异，避免配置续办时重交已确认的模型变更。
 */
import type {ModelChangeStatus} from '../model-source-shared'
import {queryContextIdentity, RequestState, resolveDataSetCommandStatus, type DataRow, type DataSet, type DataView} from '@spark-appworks/spark-data'
import * as SparkData from '@spark-appworks/spark-data'
import {ScenarioDefinitionRecords, ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceArrayConfiguration} from '../array/array-configuration'
import {LowcodeDataSpaceViewFields} from '../../view-design/view-fields'
import {LowcodeDataSpaceModelRenameTools} from './model-rename-tools'
import type {SourceContractChange, SourceContractPlan} from '../source/model-source-edit-session'
import type {ArrayDefinitionChange} from '../array/array-session'
import {DataSpaceDefinitionSave, definitionTargetDraftSignature, verifyDataSpaceDefinitionCapture, type DataSpaceDefinitionCaptureBatch, type DesignSessionCommandGate} from '../data-space-definition-save'
import {LowcodeDataSpaceModelRenameReferences, type ModelNameChange} from './model-rename-references'
import {LowcodeDataSpaceModelDependencies} from '../model/model-dependencies'

/** 原场景文件owner提供的绑定变更计划，不提供第二条文件写入通道。 */
export type ModelRenameFilePlan = Readonly<{
  /** 可能受当前引用改写影响的数据表。 */
  tables: string[]
  /** 需要核对场景引用的页面工具。 */
  tools: string[]
  /** 本次更名需要同步的下游引用。 */
  references: ModelNameChange[]
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent(): Promise<void>
  /** 记录本轮处理是否已涵盖全部目标。 */
  complete(reconcile: boolean): Promise<void>
}>

/** 保留改名进度、定义变更和后续配置保存状态。 */
export type ModelRenameFlow = {
  /** 区分当前编辑尝试所处的处理阶段。 */
  status: ModelChangeStatus
  /** 本次编辑需要应用的差异项目。 */
  changes: ModelNameChange[]
  /** 捕获修改前的值，供比较后续变更与回读结果。 */
  baseline: string
  /** 在当前设计范围内识别模型、字段或来源的名称。 */
  name: string
  /** 本次编辑关联的共享场景文件。 */
  file: ModelRenameFilePlan | null
  /** 本次提交前捕获的定义变更，供回读核验。 */
  capture: DataSpaceDefinitionCaptureBatch | null
  /** 保留提交前逐项计算的签名。 */
  captureSignatures: Array<{view: DataView; ids: string[]; signature: string}> | null
  /** 保留核验本次变更所需的目标与预期信息。 */
  verification: Array<{table: string; id: string; property: string; result: string}>
  /** 登记独立回读已核实的目标。 */
  verified: string
}

/** 改名前验证当前工作区并记录分派时点。 */
export type ModelRenameLifecycle = Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent(): void
  /** 记录请求已实际发出，供后续区分未提交与结果未知。 */
  onDispatch(): void
  /** 标记本项编辑流程是否结束。 */
  completed(): void
  /** 按改名范围准备待修改文件。 */
  prepareFile(oldName: string, nextName: string): Promise<ModelRenameFilePlan>
}>

/** 协调目标模型、引用视图和工具配置的改名处理。 */
export type ModelRenameHost = {
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  readonly dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  readonly targetId: string
  /** 定位正式模型，独立于显示名和场景内表键。 */
  readonly modelId: string
  /** 跟踪本次编辑的有效期与释放状态。 */
  readonly lifecycle: ModelRenameLifecycle
  /** 当前编辑流程接收的输入或来源视图。 */
  readonly input: DataView
  /** 承载变更记录的视图。 */
  readonly changesView: DataView
  /** 列出本次定义变更需要核对的依赖。 */
  readonly dependencies: LowcodeDataSpaceModelDependencies
  /** 需要同步或复核的命名视图集合。 */
  readonly views: DataView[]
  /** 本项编辑持有的草稿、提交与核验进度。 */
  flow: ModelRenameFlow
}

/** 以原元数据集和空间身份初始化注册名编辑。 */
export type ModelRenameHostInput = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 定位正式模型，独立于显示名和场景内表键。 */
  modelId: string
  /** 跟踪本次编辑的有效期与释放状态。 */
  lifecycle: ModelRenameLifecycle
}>

export function createModelRenameHost(hostInput: ModelRenameHostInput): ModelRenameHost {
  const {dataSet, targetId, modelId, lifecycle} = hostInput
  const dependencies = new LowcodeDataSpaceModelDependencies({dataSet, targetId, modelId, operation: 'rename', assertCurrent: () => lifecycle.assertCurrent()})
  const prefix = `ModelRename_${crypto.randomUUID().replaceAll('-', '')}`
  const local = (name: string, columns: string[]) => {
    const table = dataSet.addTable(name, columns.map(column => ({name: column, type: 'string', isPrimaryKey: column === 'id'})))
    table.resourceType = 'static-data'; return table.getOrCreateView('default')
  }
  const input = local(`${prefix}_input`, ['id', 'name'])
  input.commitMode = 'staged'
  const changesView = local(`${prefix}_changes`, ['id', 'table', 'record', 'property', 'before', 'after'])
  changesView.selectionDelimiter = ''
  const host: ModelRenameHost = {dataSet, targetId, modelId, lifecycle, dependencies, views: dependencies.views, input, changesView,
    flow: {status: 'idle', changes: [], baseline: '', name: '', file: null, capture: null, captureSignatures: null, verification: [], verified: ''}}
  input.replaceRows([{id: 'rename', name: modelRenameFormalName(host)}]); input.setCurrentRowById('rename')
  return host
}

function assertOwner(host: ModelRenameHost): void {
  host.dependencies.assertOwner()
  if (host.input.destroyed || host.changesView.destroyed) throw new Error('改名输入或预览已释放')
}

function assertClean(host: ModelRenameHost, owned = false, readback = false): void {
  assertOwner(host)
  host.dependencies.assertSiblingsClean()
  if (!readback) host.dependencies.assertFieldScope()
  const {views, targetId, flow} = host
  for (const view of views) {
    if (view.mutating || view.requestState === RequestState.Loading || !readback && (view.requestState !== RequestState.Loaded || view.total !== view.rows.length)) throw new Error('改名所需数据未完整读取或仍在操作')
    const ids = new Set(owned ? flow.changes.filter(change => change.table === view.tableName).map(change => change.id) : [])
    if (view.dirtyTracking.pendingCreateIds.size || view.dirtyTracking.pendingDeleteIds.size
      || [...view.dirtyTracking.dirtyRowIds].some(id => !ids.has(String(id)))
      || view.rows.some(row => view.hasEditingChanges(view.getPkKey(row)) && !ids.has(String(view.getPkKey(row))))) throw new Error('请先处理其他定义草稿，不能覆盖')
    const found = new Set<string>()
    for (const row of view.rows) {
      const id = row['rowid']
      if (typeof id !== 'string' || !id || found.has(id) || view.getPkKey(row) !== id
        || row['dataSetId'] !== targetId || ['rowid', 'dataSetId'].some(key => view.fieldAccess(row, key).read !== 'visible')) throw new Error('正式记录身份或空间归属不可核验')
      found.add(id)
    }
  }
}

function snapshot(host: ModelRenameHost): string {return JSON.stringify(host.views.map(view => view.rows))}

function modelRenameFormalName(host: ModelRenameHost): string {
  const view = host.views[0], row = view?.rows.find(item => item['rowid'] === host.modelId)
  return view && row && view.fieldAccess(row, 'Name').read === 'visible' && typeof row['Name'] === 'string' ? row['Name'] : ''
}

function inputName(host: ModelRenameHost): string {
  const value = host.input.getEditingRow('rename')?.['name'] ?? host.input.rows[0]?.['name']
  return typeof value === 'string' ? value : ''
}

export function modelRenameGetState(host: ModelRenameHost) {
  const status = resolveDataSetCommandStatus(host.flow.status, host.views)
  const {flow, input} = host
  const hasTargetChanges = !!flow.capture?.targets.some(target => target.ids.some(id => target.view.hasEditingChanges(id) || target.view.dirtyTracking.hasPendingChanges(id)))
  return {status, pending: status !== 'idle' || inputName(host) !== input.rows[0]?.['name'], canAbandonNotApplied: flow.capture?.resolution === 'not-applied',
    canDiscardLocalChanges: flow.capture?.resolution === 'confirmed' && hasTargetChanges,
    changes: flow.changes, tables: flow.file?.tables ?? [], tools: flow.file?.tools ?? [], verification: flow.verification}
}

export async function modelRenamePreview(host: ModelRenameHost): Promise<void> {
  if (!['idle', 'ready'].includes(resolveDataSetCommandStatus(host.flow.status, host.views))) throw new Error('请先核验上次改名')
  assertClean(host, false, true); host.flow.status = 'previewing'; host.flow.changes = []; host.flow.file = null; host.changesView.replaceRows([])
  try {
    await host.dependencies.load()
    const name = inputName(host)
    assertClean(host)
    const baseline = snapshot(host)
    const changes = LowcodeDataSpaceModelRenameReferences.prepare({views: host.views, modelId: host.modelId, nextName: name})
    const oldName = changes.find(change => change.table === 'Base_DataModel' && change.id === host.modelId && change.property === 'Name')?.before
    if (!oldName) throw new Error('注册名变更缺失')
    const file = await host.lifecycle.prepareFile(oldName, name)
    assertClean(host)
    if (snapshot(host) !== baseline || inputName(host) !== name) throw new Error('预览期间定义或输入已改变')
    host.flow.name = name; host.flow.baseline = baseline; host.flow.changes = changes; host.flow.file = file; host.flow.status = 'ready'
    host.changesView.replaceRows([...changes, ...file.references].map((change, index) => ({...change, id: String(index), record: change.id})))
  } catch (error) {host.flow.status = 'idle'; throw error}
}

function modelRenameRows(host: ModelRenameHost): Array<{view: DataView; id: string; row: DataRow; patch: Record<string, string>}> {
  return host.views.flatMap(view => [...new Set(host.flow.changes.filter(change => change.table === view.tableName).map(change => change.id))].map(id => {
    const row = view.rows.find(value => value['rowid'] === id)
    if (!row) throw new Error('改名记录已消失')
    return {view, id, row, patch: Object.fromEntries(host.flow.changes.filter(change => change.table === view.tableName && change.id === id).map(change => [change.property, change.after]))}
  }))
}

function modelRenameDiscardOwned(host: ModelRenameHost): void {
  assertOwner(host)
  host.dependencies.assertSiblingsClean()
  const rows = modelRenameRows(host)
  const targets = new Set(rows.map(item => item.view))
  for (const view of host.views) {
    if (view.mutating || view.requestState === RequestState.Loading || view.hasUnconfirmedSave) throw new Error('改名目标正在操作或仍有未确认保存；保留本地修改')
    if (!targets.has(view) && (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())) throw new Error('请先处理其他定义草稿，不能覆盖')
    if (view.rows.some(row => {
      const id = row['rowid']
      return typeof id !== 'string' || !id || view.getPkKey(row) !== id || row['dataSetId'] !== host.targetId
    })) throw new Error('正式记录身份或空间归属不可核验')
  }
  for (const item of rows) {
    const patch = item.view.getEditingPatch(item.id)
    if (patch && Object.entries(patch).some(([key, value]) => item.patch[key] !== value)) throw new Error('改名草稿已被其他编辑改变，不能覆盖')
    if (item.view.dirtyTracking.hasPendingChanges(item.id)) {
      const diff = item.view.dirtyTracking.getDiff(item.id, item.row)
      if (Object.keys(diff).length !== Object.keys(item.patch).length
        || Object.entries(item.patch).some(([key, value]) => !diff[key] || !Object.is(diff[key].to, value))) throw new Error('待提交记录已被其他编辑改变，不能覆盖')
    }
  }
  for (const {view, id} of rows) {view.discardPendingChanges([id]); view.discardEditingRows([id])}
}

export async function modelRenameSave(host: ModelRenameHost): Promise<void> {
  if (resolveDataSetCommandStatus(host.flow.status, host.views) !== 'ready' || !host.flow.file) throw new Error('请先预览改名')
  const file = host.flow.file
  assertClean(host); host.flow.status = 'saving'
  try {
    await file.assertCurrent(); assertClean(host)
    if (host.flow.baseline !== snapshot(host) || host.flow.name !== inputName(host)) throw new Error('定义或名称已变化，请重新预览')
    await host.dependencies.load(true); assertClean(host)
    if (host.flow.baseline !== snapshot(host) || host.flow.name !== inputName(host)) throw new Error('正式定义或名称已变化，请重新预览')
    const changes = LowcodeDataSpaceModelRenameReferences.prepare({views: host.views, modelId: host.modelId, nextName: host.flow.name})
    if (JSON.stringify(changes) !== JSON.stringify(host.flow.changes)) throw new Error('改名引用已变化，请重新预览')
    const rows = modelRenameRows(host)
    const expected = JSON.stringify(host.views.map(view => view.rows.map(row => ({...row,
      ...Object.fromEntries(host.flow.changes.filter(change => change.table === view.tableName && change.id === row['rowid']).map(change => [change.property, change.after]))}))))
    for (const {view, id, patch} of rows) for (const [key, value] of Object.entries(patch)) view.updateEditingValue(id, key, value)
    for (const {view, id} of rows) {
      const result = await view.applyEditingRows([id]); assertOwner(host)
      if (!result.success || result.data?.appliedCount !== 1 || result.data.failedCount !== 0) throw new Error('改名草稿未完整应用')
    }
    assertClean(host, true); await file.assertCurrent(); assertClean(host, true)
    if (snapshot(host) !== expected) throw new Error('应用期间元数据被其他编辑改变，请重新核验')
    for (const {view, id, patch} of modelRenameRows(host)) {
      const row = view.rows.find(value => value['rowid'] === id)
      if (!row || view.hasEditingChanges() || Object.entries(patch).some(([key, value]) => row[key] !== value || view.fieldAccess(row, key).write !== 'allowed'
        || view.fieldAccess(row, key).read !== 'visible') || view.editActionState(row) !== 'enabled') throw new Error('提交前改名草稿或数据权限已变化')
    }
    const targets = host.views.map(view => ({tableName: view.tableName, viewId: view.viewId, ids: rows.filter(item => item.view === view).map(item => item.id)})).filter(view => view.ids.length)
    if (!targets.length) throw new Error('改名没有可提交的正式定义目标')
    await DataSpaceDefinitionSave.run([{
      dataSet: host.dataSet, targetId: host.targetId, modelId: host.modelId,
       prepare: () => Promise.resolve().then(() => assertOwner(host)), apply: () => Promise.resolve(),
      check: async () => {
        assertClean(host, true)
        if (snapshot(host) !== expected) throw new Error('派发前改名定义已变化')
        for (const {view, id, patch} of modelRenameRows(host)) {
          const row = view.rows.find(value => value['rowid'] === id)
          if (!row || view.hasEditingChanges() || Object.entries(patch).some(([key, value]) => row[key] !== value
            || view.fieldAccess(row, key).write !== 'allowed' || view.fieldAccess(row, key).read !== 'visible') || view.editActionState(row) !== 'enabled') {
            throw new Error('提交前改名草稿或数据权限已变化')
          }
        }
        await file.assertCurrent(); assertOwner(host)
      },
      targets: () => targets,
      dispatched: capture => {
        host.flow.capture = capture
        host.flow.captureSignatures = capture.targets.map(target => ({view: target.view, ids: [...target.ids], signature: definitionTargetDraftSignature(target.view, target.ids)}))
        host.lifecycle.onDispatch()
      },
      confirm: async () => {
        assertOwner(host)
        if (!await modelRenameReadback(host)) {host.flow.status = 'different'; throw new Error('改名回读与预览不一致')}
        host.flow.status = 'configuration'
        await file.complete(false)
        modelRenameFinish(host)
      },
      failed: stage => {
        if (stage === 'dispatched' || stage === 'confirmed') {
          host.flow.status = ['configuration', 'different'].includes(host.flow.status) ? host.flow.status : host.flow.capture?.resolution === 'confirmed' ? 'readback' : 'unknown'
          return
        }
        host.flow.status = 'readback'
        try {modelRenameDiscardOwned(host); host.flow.status = 'ready'} catch { /* 保留外来草稿供人工处理。 */ }
      },
    }])
  } catch (error) {
    if (host.flow.capture?.resolution === 'confirmed' && !['configuration', 'different'].includes(host.flow.status)) host.flow.status = 'readback'
    if (!host.flow.capture) {
      try {modelRenameDiscardOwned(host); host.flow.status = 'ready'}
      catch {host.flow.status = 'readback'}
    }
    throw error
  }
}

async function modelRenameReadback(host: ModelRenameHost): Promise<boolean> {
  assertClean(host, false, true); host.flow.verification = []
  await host.dependencies.load(true)
  assertClean(host)
  host.flow.verification = host.flow.changes.map(change => {
    const view = host.views.find(item => item.tableName === change.table), row = view?.rows.find(item => item['rowid'] === change.id)
    return {table: change.table, id: change.id, property: change.property, result: view && row && view.fieldAccess(row, change.property).read === 'visible'
      && row[change.property] === change.after ? '回读一致' : '未读取到预期值'}
  })
  const before = host.flow.changes.find(change => change.table === 'Base_DataModel' && change.id === host.modelId && change.property === 'Name')?.before
  if (!before) throw new Error('原注册名预览已丢失')
  const remaining = LowcodeDataSpaceModelRenameReferences.prepare({views: host.views, modelId: host.modelId, nextName: host.flow.name, previousName: before})
  host.flow.verification.push(...remaining.map(change => ({table: change.table, id: change.id, property: change.property, result: '当前仍有旧注册名或引用；未自动补写'})))
  host.flow.verified = snapshot(host)
  if (host.flow.verification.every(item => item.result === '回读一致')) {
    host.dependencies.invalidate(host.flow.changes)
  }
  return host.flow.verification.every(item => item.result === '回读一致')
}

export async function modelRenameVerify(host: ModelRenameHost, options: Readonly<{discardLocalChanges?: boolean}> = {}): Promise<boolean> {
  const recovery = resolveDataSetCommandStatus(host.flow.status, host.views)
  if (!['unknown', 'readback', 'different', 'configuration'].includes(recovery) || !host.flow.file) throw new Error('没有待核验的改名')
  const reconcile = recovery === 'configuration'
  const batch = host.flow.capture
  const file = host.flow.file
  if (!batch) throw new Error('缺少模型改名原始SPARK捕获；不能推断提交结果')
  for (const target of batch.targets) {
    const view = host.dataSet.getView(target.tableName, target.viewId)
    if (view !== target.view || view.destroyed || queryContextIdentity(view.queryContext) !== target.queryContext) throw new Error('原改名目标视图或查询上下文已变化；未知结果仍保留')
    if (view.mutating || view.requestState === RequestState.Loading) throw new Error('原改名目标视图正忙；未修改任何本地状态')
  }
  if (batch.resolution === 'not-applied' && host.flow.captureSignatures?.some(item => definitionTargetDraftSignature(item.view, item.ids) !== item.signature)) {
    throw new Error('原SPARK确认未执行后改名目标已有新修改；保留修改，不能放弃原意图')
  }
  if (options.discardLocalChanges && (batch.resolution === 'not-applied' || batch.resolution === 'accepted-current')) {
    throw new Error('只有原改名批次已确认或仍待原批次核验时，才能明确放弃目标本地新修改')
  }
  const clickSignatures = batch.targets.map(target => [target, definitionTargetDraftSignature(target.view, target.ids)] as const)
  if (options.discardLocalChanges && batch.resolution !== 'confirmed'
    && (host.flow.captureSignatures?.length !== clickSignatures.length
      || clickSignatures.some(([target, signature], index) => {
        const original = host.flow.captureSignatures?.[index]
        if (!original) return true
        return original.view !== target.view || JSON.stringify(original.ids) !== JSON.stringify(target.ids) || original.signature !== signature
      }))) throw new Error('原改名批次存在点击前的目标新修改；先核验原提交并再次明确选择放弃')
  const lateEdits = new Set<DataView>(), listeners = new Map<DataView, (event: unknown) => void>()
  const watchLateEdits = () => {for (const view of new Set(clickSignatures.map(([target]) => target.view))) {
    const listener = () => lateEdits.add(view)
    view.events.on('editingFieldChanged', listener); listeners.set(view, listener)
  }}
  const disposeGuard = () => listeners.forEach((listener, view) => view.events.off('editingFieldChanged', listener))
  host.flow.status = 'saving'
  try {
    const discardAtClick = () => {
      if (clickSignatures.some(([target, signature]) => definitionTargetDraftSignature(target.view, target.ids) !== signature)) throw new Error('核验点击后目标草稿已变化；保留修改')
      disposeGuard()
      for (const [target] of clickSignatures) {target.view.discardPendingChanges([...target.ids]); target.view.discardEditingRows([...target.ids])}
      lateEdits.clear(); watchLateEdits()
    }
    if (options.discardLocalChanges && batch.resolution === 'confirmed') discardAtClick()
    else watchLateEdits()
    if (batch.resolution !== 'confirmed' && batch.resolution !== 'not-applied' && batch.resolution !== 'accepted-current') {
      const outcome = await verifyDataSpaceDefinitionCapture(host.dataSet, batch)
      assertOwner(host)
      if (lateEdits.size) throw new Error('原改名核验期间出现新字段编辑；修改已保留，请重新核验')
      if (outcome === 'not-applied') {
        host.flow.status = 'different'
        host.flow.verification = [{table: 'Base_DataModel', id: host.modelId, property: 'Name', result: 'SPARK确认原改名未执行；原意图保留，须明确放弃后才能重试'}]
        return false
      }
      if (outcome !== 'confirmed' && outcome !== 'already-confirmed') throw new Error('原改名批次尚未取得正式SPARK回执')
      if (options.discardLocalChanges) discardAtClick()
    }
    if (batch.resolution === 'not-applied') {
      host.flow.status = 'different'
      host.flow.verification = [{table: 'Base_DataModel', id: host.modelId, property: 'Name', result: 'SPARK确认原改名未执行；原意图保留，须明确放弃后才能重试'}]
      return false
    }
    if (batch.resolution !== 'confirmed' && batch.resolution !== 'accepted-current') throw new Error('原改名批次仍待核验')
    if (lateEdits.size) throw new Error('原改名核验期间出现新字段编辑；修改已保留，请重新核验')
    if (batch.targets.some(target => target.ids.some(id => target.view.hasEditingChanges(id) || target.view.dirtyTracking.hasPendingChanges(id)))) {
      throw new Error(options.discardLocalChanges ? '明确放弃目标本地修改后仍出现新编辑；修改已保留' : '原改名已确认，但目标存在后续本地修改；保留修改并先处理')
    }
    if (!await modelRenameReadback(host)) {host.flow.status = 'different'; return false}
    if (lateEdits.size) throw new Error('原改名领域回读期间出现新字段编辑；修改已保留')
    host.flow.status = 'configuration'; await file.complete(reconcile)
    if (lateEdits.size) throw new Error('原改名文件完成期间出现新字段编辑；修改已保留')
    modelRenameFinish(host); return true
  } catch (error) {if (host.flow.status !== 'configuration') host.flow.status = batch.resolution === 'confirmed' ? 'readback' : 'unknown'; throw error}
  finally {disposeGuard()}
}

function modelRenameFinish(host: ModelRenameHost, notifyCompleted = true): void {
  host.input.discardEditingRows(['rename']); host.input.replaceRows([{id: 'rename', name: modelRenameFormalName(host)}]); host.input.setCurrentRowById('rename'); host.changesView.replaceRows([])
  host.flow.status = 'idle'; host.flow.changes = []; host.flow.file = null; host.flow.capture = null; host.flow.captureSignatures = null; host.flow.verification = []
  if (notifyCompleted) host.lifecycle.completed()
}

export function modelRenameCancel(host: ModelRenameHost): void {
  assertOwner(host)
  if (!['idle', 'ready'].includes(resolveDataSetCommandStatus(host.flow.status, host.views))) throw new Error('已派发改名须先核验')
  modelRenameFinish(host)
}

export function modelRenameAbandonNotApplied(host: ModelRenameHost): void {
  const batch = host.flow.capture, signatures = host.flow.captureSignatures
  if (host.flow.status !== 'different' || batch?.resolution !== 'not-applied' || !signatures
    || signatures.some(item => definitionTargetDraftSignature(item.view, item.ids) !== item.signature)) {
    throw new Error('只有原SPARK批次确认未执行且原改名意图未变化时，才能明确放弃本次改名')
  }
  assertOwner(host)
  for (const target of batch.targets) {
    if (host.dataSet.getView(target.tableName, target.viewId) !== target.view || target.view.destroyed
      || queryContextIdentity(target.view.queryContext) !== target.queryContext || target.view.mutating || target.view.requestState === RequestState.Loading
      || target.view.hasUnconfirmedSave) throw new Error('原改名目标或查询状态已变化；未放弃任何改名意图')
  }
  for (const target of batch.targets) {target.view.discardPendingChanges([...target.ids]); target.view.discardEditingRows([...target.ids])}
  modelRenameFinish(host, false)
}

export function modelRenameRelease(host: ModelRenameHost): void {
  if (host.dataSet.destroyed) return
  if (modelRenameGetState(host).pending) throw new Error('注册名操作尚未结束，不能释放')
  host.dependencies.release()
  host.dataSet.removeTable(host.input.tableName); host.dataSet.removeTable(host.changesView.tableName)
}

/** 通过输入视图和差异视图提供改名预览与提交入口。 */
export type ModelRenameHandle = {
  /** 当前编辑流程接收的输入或来源视图。 */
  readonly input: DataView
  /** 承载变更记录的视图。 */
  readonly changesView: DataView
  /** 需要逐个核对写入目标的视图。 */
  readonly targetViews: readonly DataView[]
  /** 读取当前编辑尝试的进度和核验状态。 */
  getState(): ReturnType<typeof modelRenameGetState>
  /** 准备本次来源或字段变更的预览。 */
  preview(): Promise<void>
  /** 放弃当前未提交的编辑并释放占用。 */
  cancel(): void
  /** 仅提交本次编辑捕获的变更，结果不明时保留原尝试。 */
  save(): Promise<void>
  /** 核对原提交是否生效，避免重复写入。 */
  verify(options?: Readonly<{discardLocalChanges?: boolean}>): Promise<boolean>
  /** 确认原写入未生效后结束该次尝试。 */
  abandonNotApplied(): void
  /** 释放本次编辑持有的目标与监听。 */
  release(): void
}

export function createModelRenameHandle(host: ModelRenameHost): ModelRenameHandle {
  return {
    input: host.input,
    changesView: host.changesView,
    targetViews: host.views,
    getState: () => modelRenameGetState(host),
    preview: () => modelRenamePreview(host),
    cancel: () => modelRenameCancel(host),
    save: () => modelRenameSave(host),
    verify: options => modelRenameVerify(host, options),
    abandonNotApplied: () => modelRenameAbandonNotApplied(host),
    release: () => modelRenameRelease(host),
  }
}

export async function prepareDesignModelConfigurationChange(gate: DesignSessionCommandGate, input: Readonly<{modelId: string; before: string; after: string; arrayChange?: ArrayDefinitionChange; sourceChange?: SourceContractChange}>) {
    const {modelId, before, after, arrayChange, sourceChange} = input
    gate.assertOwner(); gate.assertMetadataClean()
    const file = gate.file, text = file?.getText() ?? null, revision = file?.revision
    const check = () => {
      gate.assertOwner(); gate.assertMetadataClean()
      for (const name of Object.keys(ScenarioDefinitionRecords.resources)) {
        if (gate.metadataDataSet.getTable(name)?.viewList.some(view => view.mutating || view.requestState === SparkData.RequestState.Loading
          || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())) throw new Error('请先处理定义视图草稿或查询')
      }
      const space = gate.metadataDataSet.getView('Base_DataSet')
      if (space?.hasEditingChanges() || space?.dirtyTracking.hasPendingChanges() || gate.hasPendingModelCreate() || gate.hasPendingModelRemovals()
        || [...gate.modelSources].some(([id, owner]) => (!sourceChange || id !== modelId) && owner.getState().pending)
        || [...gate.modelEdits.values(), ...gate.fieldEdits.values(), ...gate.sourceInputs.values()].some(owner => owner.getState().status !== 'idle')) throw new Error('请先处理其他定义操作')
      if (gate.file !== file || file?.isDirty || file?.revision !== revision || (file?.getText() ?? null) !== text
        || file && file.saveStatus !== 'idle') throw new Error('场景配置已变化或尚未确认，请先处理配置')
    }
    check()
    const config = file ? structuredClone((arrayChange ? LowcodeDataSpaceArrayConfiguration.rewrite(file.value, arrayChange) : file.value).toJSON()) : null, tables: string[] = []
    const viewChanges: SourceContractPlan['viewChanges'] = []
    if (config && isRecord(config['tables'])) for (const [name, value] of Object.entries(config['tables'])) {
      if (!isRecord(value) || !isRecord(value['modelBinding'])) continue
      const binding = value['modelBinding']
      if (binding['modelId'] === modelId) {
        if (binding['modelName'] !== before) throw new Error('场景模型身份与正式注册名不一致')
        binding['modelName'] = after; tables.push(name)
        if (sourceChange && isRecord(value['views'])) for (const [viewId, view] of Object.entries(value['views'])) {
          if (!isRecord(view) || !Array.isArray(view['fieldProjection'])) continue
          const original = sourceChange.previous()
          if (!original) throw new Error(`${name}@${viewId} 原模型尚无数据字段，不能沿用已有固定投影`)
          LowcodeDataSpaceViewFields.validateProjection(view, original, `${name}@${viewId}`)
          for (const column of view['fieldProjection']) {
            if (!isRecord(column)) continue
            const field = sourceChange.after.fields.find(candidateField => candidateField.id === column['resourceFieldId'])
            if (!field || field.canonicalName !== column['resourceField'] || !field.output) throw new Error(`${name}@${viewId} 字段身份或输出发生变化，不能套用类型/主键迁移`)
            const type = field.type || 'string'
            if (column['type'] === type && column['primaryKey'] === field.primaryKey) continue
            viewChanges.push({tableName: name, viewId, fieldId: field.id,
              before: `类型 ${String(column['type'])}；主键 ${String(column['primaryKey'])}`,
              after: `类型 ${type}；主键 ${String(field.primaryKey)}`})
            column['type'] = type; column['primaryKey'] = field.primaryKey
          }
        }
      } else if (binding['modelName'] === before || binding['modelName'] === after) throw new Error('场景存在其他同名模型绑定，请先处理')
    }
    const candidate = config && tables.length && JSON.stringify(config) !== JSON.stringify(file?.value.toJSON()) ? JSON.stringify(config) : text
    if (candidate !== null) new ScenarioViewConfig(gate.targetId, candidate)
    if (sourceChange) await gate.validateModelViewConfiguration(sourceChange.after, candidate === null ? undefined : new ScenarioViewConfig(gate.targetId, candidate), true)
    if (await gate.previewRemoteViews() !== text) throw new Error('远端场景配置已变化，请重新打开')
    const fieldNames = arrayChange ? LowcodeDataSpaceArrayConfiguration.names(arrayChange) : undefined
    const tools = before !== after || fieldNames?.size
      ? await LowcodeDataSpaceModelRenameTools.prepare({
        dataSet: gate.metadataDataSet,
        targetId: gate.targetId,
        before,
        after,
        assertLive: () => gate.assertLive(),
        ...(fieldNames !== undefined ? { fieldNames } : {}),
      })
      : undefined
    check()
    let owned = text
    const commandViews = new Map<string, SparkData.DataView>(), signatures = new Map<SparkData.DataView, string>()
    const signature = (view: SparkData.DataView) => JSON.stringify([view.queryContext, view.filterExpression, view.rows.map(row => {
      const id = view.getPkKey(row)
      if (id === undefined) throw new Error('定义查询行缺少主键')
      return Object.entries(view.getEditingRow(id) ?? row).filter(([key]) => key !== '_pk' && key !== 'dataModelName').sort(([a], [b]) => a.localeCompare(b))
    })])
    const selectors = () => [...commandViews.values()].map(view => ({tableName: view.tableName, viewId: view.viewId}))
    const assertCompletion = () => {
      gate.assertOwner(); gate.assertMetadataClean()
      for (const name of Object.keys(ScenarioDefinitionRecords.resources)) {
        if (gate.metadataDataSet.getTable(name)?.viewList.some(view => ![...commandViews.values()].includes(view)
          && (view.mutating || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()))) throw new Error('改名期间其他定义视图出现草稿，不能覆盖')
      }
      for (const [view, expected] of signatures) {
        if (view.destroyed || view.mutating || view.requestState !== SparkData.RequestState.Loaded
          || gate.metadataDataSet.getView(view.tableName, view.viewId) !== view || signature(view) !== expected) throw new Error('改名期间定义命令视图出现外来修改，不能覆盖')
      }
      if (gate.file !== file || (file?.getText() ?? null) !== owned) throw new Error('改名期间场景配置被其他编辑改变，不能覆盖')
      const models = gate.metadataDataSet.getView('Base_DataModel'), row = models?.rows.find(item => item['rowid'] === modelId)
      if (!models || !row || models.requestState !== SparkData.RequestState.Loaded || models.rows.length !== models.total || row['Name'] !== after
        || models.fieldAccess(row, 'Name').read !== 'visible' || models.hasEditingChanges() || models.dirtyTracking.hasPendingChanges()) throw new Error('正式注册名未确认，不能保存场景绑定')
    }
    const stageDefinitions = async (nextText: string): Promise<void> => {
      if (!file) return
      const next = new ScenarioViewConfig(gate.targetId, nextText)
      for (const [name, resource] of Object.entries(ScenarioDefinitionRecords.resources)) {
        const previous = ScenarioDefinitionRecords.read(file.value, resource), candidateRows = ScenarioDefinitionRecords.read(next, resource)
        const source = gate.metadataDataSet.getView(name, 'default')
        if (!source || source.dataTable?.resourceId !== resource) throw new Error('正式定义资源缺失或已改变')
        // 配置投影尚未进入SparkData.DataView，不含其计算主键；先按正式主键字段匹配，再从查询行取得实际主键。
        const identity = (row: SparkData.DataRow) => JSON.stringify(source.pk.effectivePkFields.map(field => row[field]))
        const candidates = new Map(candidateRows.map(row => [identity(row), row]))
        if (previous.length !== candidates.size || previous.some(row => !candidates.has(identity(row)))) throw new Error('定义改名不能隐式增删模型或视图')
        const updates = previous.flatMap(row => {
          const rowIdentity = identity(row), candidateRow = candidates.get(rowIdentity)
          if (!candidateRow) throw new Error('定义改名缺少原记录对应项')
          const patch = Object.fromEntries([...new Set([...Object.keys(row), ...Object.keys(candidateRow)])]
            .filter(key => key !== '_pk' && key !== 'dataModelName' && JSON.stringify(row[key]) !== JSON.stringify(candidateRow[key]))
            .map(key => [key, candidateRow[key]]))
          return Object.keys(patch).length ? [{rowIdentity, patch}] : []
        })
        if (!updates.length) continue
        let view = commandViews.get(name)
        if (view?.requestState !== SparkData.RequestState.Loaded) {
          if (!view) {view = source.createQueryView(`modelDefinition:${modelId}`); commandViews.set(name, view)}
          if (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) throw new Error('定义查询已失效，未提交修改继续保留')
          const result = await view.loadFromServer({allPages: true, maxRows: 50000})
          if (!result.success || view.loadingError || view.queryContext['dataSpaceId'] !== gate.targetId) throw new Error('定义命令查询未完成')
          signatures.set(view, signature(view))
          assertCompletion()
        }
        for (const {rowIdentity, patch} of updates) {
          const row = view.rows.find(value => identity(value) === rowIdentity), id = row && view.getPkKey(row)
          if (id === undefined || row?.['dataSetId'] !== gate.targetId) throw new Error('修改定义不在本次查询结果内')
          for (const [key, value] of Object.entries(patch)) view.updateEditingValue(id, key, value)
        }
        signatures.set(view, signature(view))
      }
    }
    const submitDefinitions = async (): Promise<void> => {
      assertCompletion()
      try {
        const result = await gate.metadataDataSet.saveChanges({views: selectors()})
        if (!result.success) throw new Error(result.message ?? '模型已修改，定义提交尚未确认')
        if (file && !file.isDirty && file.saveStatus === 'idle') owned = file.getText()
      } finally {
        if (file?.saveStatus === 'unknown' && file.getText() === file.submittedText) owned = file.getText()
      }
      assertCompletion()
      if ([...commandViews.values()].some(view => view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())) throw new Error('定义还有未确认修改')
    }
    const adoptDefinitions = async (remote: string): Promise<void> => {
      if (!file) return
      await gate.adoptDefinitionViews({expectedRevision: file.revision, previewText: remote, discardViews: selectors()}, false)
      owned = remote
      for (const view of commandViews.values()) signatures.set(view, signature(view))
      assertCompletion()
    }
    return {tables, tools: tools?.pageIds ?? [], references: tools?.changes ?? [], viewChanges, check,
      assertCurrent: async () => {
        check(); await tools?.assertCurrent()
        if (sourceChange && await gate.previewRemoteViews() !== text) throw new Error('远端视图配置已变化，请重新预览来源合同')
        check()
      }, complete: async (reconcile: boolean) => {
      assertCompletion()
      if (file && candidate !== text && candidate !== null) {
        let nextText = candidate
        if (file.saveStatus === 'pending') throw new Error('场景文件仍在提交')
        if (file.saveStatus === 'unknown') {
          try {await submitDefinitions(); assertCompletion()}
          catch (cause) {if (!reconcile || !(cause instanceof Error) || !cause.message.startsWith('SCENARIO_VIEW_CONFLICT:')) throw cause}
        }
        if (reconcile && (arrayChange || sourceChange)) {
          const remote = await gate.previewRemoteViews()
          assertCompletion()
          if (remote === null || remote !== text && remote !== candidate) throw new Error('定义迁移期间远端配置已改变，请先核查冲突；不会重复替换字段')
          if (remote !== file.savedText || file.saveStatus !== 'idle') {
            await adoptDefinitions(remote)
          }
        } else if (reconcile) {
          const remote = await gate.previewRemoteViews()
          assertCompletion()
          if (remote === null) throw new Error('远端场景配置已删除，请先处理该冲突')
          const current = structuredClone(new ScenarioViewConfig(gate.targetId, remote).toJSON()), currentTables = current['tables']
          if (!isRecord(currentTables)) throw new Error('远端场景模型配置无效')
          for (const value of Object.values(currentTables)) {
            if (!isRecord(value) || !isRecord(value['modelBinding'])) continue
            const binding = value['modelBinding']
            if (binding['modelId'] === modelId) {
              if (binding['modelName'] !== before && binding['modelName'] !== after) throw new Error('远端模型绑定已指向其他注册名，不能覆盖')
              binding['modelName'] = after
            } else if (binding['modelName'] === before || binding['modelName'] === after) throw new Error('远端存在同名模型绑定，不能覆盖')
          }
          nextText = JSON.stringify(current)
          if (remote !== file.savedText || file.saveStatus !== 'idle') {
            await adoptDefinitions(remote)
          }
        }
        if (file.getText() !== nextText) {
          if (!reconcile && await gate.previewRemoteViews() !== text) throw new Error('远端场景配置已变化，保留原文供处理')
          assertCompletion(); await stageDefinitions(nextText)
        }
        assertCompletion()
        if ([...commandViews.values()].some(view => view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())) await submitDefinitions()
        if (file.saveStatus !== 'idle' || file.isDirty) throw new Error('场景绑定保存尚未确认')
      }
      await tools?.complete(reconcile)
      assertCompletion()
      for (const view of commandViews.values()) view.dataTable?.destroyView(view.viewId)
      commandViews.clear(); signatures.clear()
      if (!sourceChange) await gate.refresh({deferDefinition: true})
    }}
}
