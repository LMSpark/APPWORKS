/**
 * @module app:views/features/application/application-function-management/ui/use-application-function-prototype
 * 职责：项目蓝图页“需求原型”页签：htmlDesc 富文本保存（上传中/上传失败阻断、统一清洗）、清洗后预览，以及 Base_Navigation_Desc_Version 版本的列举、新增、应用与删除。
 * 边界：原型正文只经 owner 的 Base_NavigationInfo DataView 编辑与保存；版本只经同 PageRuntime 的版本 DataView（staged）+ DataSet.saveRecord 提交并回读核验。
 *   结果未知时核验原批次；切换节点或上下文后旧版本请求结果丢弃。
 * AI用途：修改需求原型或版本行为时，在此处保持“清洗→提交→回读核验”与代次校验，不得旁路 DataView。
 */
import {computed, onScopeDispose, ref, shallowRef, toRaw, watch, type Ref} from 'vue'
import {buildDataViewKey, DataViewFilter, type DataRow, type DataView, type DataViewRefreshResult} from '@spark-appworks/spark-data'
import {sanitizeRichTextHtml, type RichTextImageUploadState} from '@spark-appworks/spark-component'
import {toErrorMessage} from '@spark-appworks/spark-utils'
import type {BlueprintTreeContext} from './use-application-function-page'
import {blueprintEditingFields, buildPrototypeVersionName, readBlueprintCurrentText} from './application-function-page-contract'

const VERSION_MODEL = 'Base_Navigation_Desc_Version'

/** 原节点版本列表读取成功后的视图、上下文和有效性复核入口。 */
type HistoryResult = Readonly<{
  /** 标记当前记录的处理状态。 */
  status: 'ready';
    /** 提供本次读取与编辑所需的蓝图树上下文。 */
    context: BlueprintTreeContext;
    /** 在应用蓝图中定位目标节点。 */
    nodeId: string;
    /** 持有当前查询与编辑状态的视图实例。 */
    view: DataView;
      /** 核对本次查询仍可读取目标记录。 */
      assertRead: () => void
}>
type HistoryState = HistoryResult | Readonly<{status: 'loading' | 'blocked'}>
  | Readonly<{status: 'failed'; message: string}>
/** 绑定版本列表原次读取、原行及原生主键，应用或删除前复核。 */
type VersionSelection = Readonly<{
  /** 当前目标对应的历史版本记录。 */
  history: HistoryResult;
  /** 保留原始查询身份的节点或版本记录。 */
  row: DataRow;
  /** 用于回读原记录的正式行键。 */
  id: string | number;
  /** 核对当前行与原始查询目标仍相同。 */
  assertRow: () => void
}>
type VersionTarget = Readonly<{selection: VersionSelection; versionName: string}>
type VersionCommit = Readonly<{id: string | number; expected?: Readonly<{prowid: string; VersionName: string; desc: string}>}>
type PendingVersionCommand = VersionCommit & Readonly<{contextKey: string; nodeId: string; view: DataView; batchId: string}>

/** 页面向原型流程提供的上下文与保存入口。 */
export type ApplicationFunctionPrototypeInput = Readonly<{
  /** 提供本次读取与编辑所需的蓝图树上下文。 */
  context: () => BlueprintTreeContext | undefined
  /** 上下文仍是当前树且选中节点仍为 nodeId。 */
  isLive: (context: BlueprintTreeContext, nodeId: string) => boolean
  /** 当前选中的节点标识，切换节点后按新值重新定位。 */
  selectedNodeId: Readonly<Ref<string>>
  /** 当前页签是否为需求原型；仅在该页签装载版本列表。 */
  active: Readonly<Ref<boolean>>
  /** 当前 DataSet 的富文本图片上传资源（同一 DataSet 复用）。 */
  createUploader: (context: BlueprintTreeContext) => Readonly<{upload: (file: File) => Promise<string>}>
  /** 原型改写节点正文前核对工作区内须由其他入口先行处理的草稿。 */
  blueprintSaveBlockReason: () => string | undefined
  /** 沿 owner 保存全部编辑覆盖；成功返回 true，失败已写入 error。 */
  saveOwner: () => Promise<boolean>
  /** 通知外部工作区当前编辑已变化。 */
  notifyChanged: () => void
  /** 外部 DataView 修订号，供计算属性感知编辑状态变化。 */
  revision: Readonly<Ref<number>>
  /** 读取当前登录人的显示名称。 */
  userName: () => string
  /** 页面输入 DataView 当前值（requirement / versionDescription）。 */
  readInput: (field: string) => string
  /** 清空页面输入 DataView 的指定字段。 */
  resetInput: (field: string) => void
  /** 最近一次处理失败的原因。 */
  error: Ref<string>
  /** 向工作区展示本次处理结果。 */
  notice: Ref<string>
}>

function rowId(row: DataRow | undefined): string {
  const value = row?.['rowid']
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

/** 需求原型与版本状态及动作。 */
export function useApplicationFunctionPrototype(input: ApplicationFunctionPrototypeInput) {
  const uploadState = ref<RichTextImageUploadState>({pending: 0, error: ''})
  const previewHtml = ref<string>()
  const versionDialogOpen = ref(false)
  const selection = shallowRef<VersionSelection>()
  const deletingVersion = shallowRef<VersionTarget>()
  const versionBusy = ref(false)
  const versionHistory = shallowRef<HistoryState>()
  const versionReads = new WeakMap<DataView, Promise<DataViewRefreshResult>>()
  let versionRequest = 0
  let disposed = false
  const pendingCommand = shallowRef<PendingVersionCommand>()

  const versionCommitPending = computed(() => !!pendingCommand.value && !pendingCommand.value.view.destroyed)
  const canVerifyOriginalVersion = computed(() => {
    const pending = pendingCommand.value
    return !!pending && pending.contextKey === input.context()?.key && pending.nodeId === input.selectedNodeId.value
      && !pending.view.destroyed
  })

  const versionViewKey = computed(() => {
    if (versionCommitPending.value) return undefined
    const scenarioId = currentHistory()?.view.dataSet?.scenarioId
    return typeof scenarioId === 'string' ? buildDataViewKey(VERSION_MODEL, 'default', scenarioId) : undefined
  })

  function versionView(context: BlueprintTreeContext): DataView {
    const scenarioId = context.owner.dataSet.scenarioId
    const view = typeof scenarioId === 'string' ? context.runtime.resolveView(buildDataViewKey(VERSION_MODEL, 'default', scenarioId)) : undefined
    if (view?.dataSet !== context.owner.dataSet || view.dataTable?.modelBinding?.modelName !== VERSION_MODEL) {
      throw new Error(`蓝图 PageRuntime 缺少正式视图 ${VERSION_MODEL}@default`)
    }
    if (view.commitMode !== 'staged') view.commitMode = 'staged'
    return view
  }

  function isCurrentIntent(context: BlueprintTreeContext, nodeId: string): boolean {
    const current = input.context()
    return !disposed && input.active.value && current?.owner === context.owner && current.runtime === context.runtime
      && !context.runtime.destroyed && input.isLive(context, nodeId)
  }

  function isCurrentTarget(context: BlueprintTreeContext, nodeId: string): boolean {
    if (!isCurrentIntent(context, nodeId) || context.owner.nodeId !== nodeId) return false
    try {return context.owner.canRead('rowid')} catch {return false}
  }

  function assertHistory(history: HistoryResult): void {
    if (versionHistory.value !== history || !isCurrentIntent(history.context, history.nodeId)
      || versionView(history.context) !== history.view) throw new Error('原型版本查询的节点或工作区已变化')
    history.assertRead()
  }

  function currentHistory(): HistoryResult | undefined {
    const history = versionHistory.value
    if (history?.status !== 'ready') return undefined
    try {assertHistory(history); return history} catch {return undefined}
  }

  function currentSelection(): VersionSelection | undefined {
    const selected = selection.value
    if (!selected || currentHistory() !== selected.history || !isCurrentTarget(selected.history.context, selected.history.nodeId)) return undefined
    try {selected.assertRow(); return selected} catch {return undefined}
  }

  function versionBody(selected: VersionSelection): string | undefined {
    const {view} = selected.history
    try {
      view.captureReadRow(selected.row, ['desc'])()
      const body = selected.row['desc']
      return typeof body === 'string' ? body : undefined
    } catch {return undefined}
  }

  const selectedVersion = computed(() => currentSelection()?.row)
  const canPreviewVersion = computed(() => {
    const selected = currentSelection()
    return selected !== undefined && versionBody(selected) !== undefined
  })
  const uploadBlocked = computed(() => uploadState.value.pending > 0 || uploadState.value.error !== '')

  const canApplyVersion = computed(() => {
    const selected = currentSelection()
    if (uploadBlocked.value || !selected || versionBody(selected) === undefined || input.blueprintSaveBlockReason()) return false
    try {return selected.history.context.owner.canWrite('htmlDesc')} catch {return false}
  })
  const canDeleteVersion = computed(() => {
    const selected = currentSelection()
    return selected !== undefined && versionBody(selected) !== undefined && selected.history.view.deleteActionState(selected.row) === 'enabled'
  })

  function assertVersionSource(history: HistoryResult): void {
    assertHistory(history)
    const {context, nodeId, view} = history
    if (!isCurrentTarget(context, nodeId)) throw new Error('新增版本的当前节点已变化')
    if (!context.owner.canRead('htmlDesc')) throw new Error('当前原型正文不可读')
    if (view.addActionState() !== 'enabled') throw new Error('当前 DataView 不允许新增需求原型版本')
  }

  const canCreateVersion = computed(() => {
    void input.revision.value
    const history = currentHistory()
    if (!history || versionBusy.value || versionCommitPending.value || uploadBlocked.value) return false
    if (input.blueprintSaveBlockReason() && blueprintEditingFields(history.context.owner)?.includes('htmlDesc')) return false
    try {assertVersionSource(history); return true} catch {return false}
  })

  const canSavePrototype = computed(() => {
    void input.revision.value
    const owner = input.context()?.owner
    if (!owner || owner.isBusy || !input.selectedNodeId.value) return false
    const fields = blueprintEditingFields(owner)
    return fields?.length === 1 && fields[0] === 'htmlDesc' && !input.blueprintSaveBlockReason()
  })

  function onImageUploadState(state: RichTextImageUploadState): void {
    uploadState.value = state
  }

  async function imageUploader(file: File): Promise<string> {
    const context = input.context(), nodeId = input.selectedNodeId.value
    if (!context) throw new Error('蓝图上下文未就绪，不能上传图片')
    const isCurrent = () => input.active.value && input.isLive(context, nodeId)
    if (!isCurrent()) throw new Error('蓝图上下文未就绪，不能上传图片')
    const path = await input.createUploader(context).upload(file)
    if (!isCurrent()) throw new Error('原型目标已变化，图片未插入')
    return path
  }

  function assertUploadsSettled(): boolean {
    if (uploadState.value.pending > 0) input.error.value = '图片正在上传，请稍后保存'
    else if (uploadState.value.error) input.error.value = '请先处理原图片上传，再保存原型'
    return !uploadBlocked.value
  }

  function assertBlueprintSaveReady(): void {
    const blocked = input.blueprintSaveBlockReason()
    if (blocked) throw new Error(blocked)
  }

  /** 把当前 htmlDesc 编辑值统一清洗后写回编辑覆盖；值未变化不写。 */
  function normalizeCurrentHtml(context: BlueprintTreeContext): string {
    assertBlueprintSaveReady()
    const raw = readBlueprintCurrentText(context.owner, 'htmlDesc')
    const clean = sanitizeRichTextHtml(raw)
    if (clean !== raw) context.owner.update('htmlDesc', clean)
    return clean
  }

  /** 保存原型：只允许当前行仅 htmlDesc 有编辑覆盖；上传未完成或失败时阻断。 */
  async function savePrototype(): Promise<boolean> {
    const context = input.context()
    if (!context || !canSavePrototype.value || !assertUploadsSettled()) return false
    try {
      normalizeCurrentHtml(context)
    } catch (cause) {
      input.error.value = `原型内容清洗失败：${toErrorMessage(cause)}`
      return false
    }
    const saved = await input.saveOwner()
    if (saved) input.notice.value = '需求原型已保存'
    return saved
  }

  function openPreview(): void {
    const context = input.context()
    if (!context || !isCurrentTarget(context, input.selectedNodeId.value)) return
    try {
      if (!context.owner.canRead('htmlDesc')) throw new Error('当前原型正文不可读')
      previewHtml.value = sanitizeRichTextHtml(readBlueprintCurrentText(context.owner, 'htmlDesc'))
    } catch (cause) {input.error.value = toErrorMessage(cause)}
  }

  function openVersionPreview(): void {
    const selected = currentSelection()
    const body = selected && versionBody(selected)
    if (body === undefined) return
    previewHtml.value = sanitizeRichTextHtml(body)
  }

  function closePreview(): void {
    previewHtml.value = undefined
  }

  function resetHistory(): void {
    const previous = versionHistory.value
    if (previous?.status === 'failed' && input.error.value === previous.message) input.error.value = ''
    selection.value = undefined
    versionHistory.value = undefined
  }

  /** 按当前节点读取全部版本；迟到结果（节点或上下文已变化、被更新请求取代）丢弃。 */
  async function loadVersions(): Promise<boolean> {
    const context = input.context()
    const nodeId = input.selectedNodeId.value
    const request = ++versionRequest
    resetHistory()
    deletingVersion.value = undefined
    versionDialogOpen.value = false
    previewHtml.value = undefined
    if (!context || !nodeId || !isCurrentIntent(context, nodeId)) return false
    try {
      const view = versionView(context)
      if (view.hasUnconfirmedSave) {
        versionHistory.value = {status:'blocked'}
        return false
      }
      versionHistory.value = {status:'loading'}
      // A single formal view owns its query and filter. Yield to its original read before changing the filter.
      const previousRead = versionReads.get(view)
      if (previousRead) await previousRead.catch(() => undefined)
      if (request !== versionRequest || !isCurrentIntent(context, nodeId)) return false
      view.queryConfig = {...view.queryConfig, allPages: true}
      view.filterExpression = DataViewFilter.condition({field: 'prowid', operator: 'eq', value: nodeId}).toJSON()
      const reading = view.requestRefresh({defer:false}).finally(() => {
        if (versionReads.get(view) === reading) versionReads.delete(view)
      })
      versionReads.set(view, reading)
      const readback = await reading
      if (request !== versionRequest || !isCurrentIntent(context, nodeId)) return false
      if (readback.refreshStatus !== 'read') throw new Error(readback.message ?? '原版本读取未完成')
      if (!view.isCompleteResult()) throw new Error('需求原型版本读取不完整')
      const keys = new Set<string | number>()
      const assertRead = view.captureReadResult()
      for (const row of view.rows) {
        view.captureReadRow(row, ['rowid', 'prowid'])()
        const id = view.getPkKey(row)
        if (row['prowid'] !== nodeId || id === undefined || !rowId(row) || String(id) !== rowId(row) || keys.has(id)) {
          throw new Error('需求原型版本缺少唯一原键或所属节点不一致')
        }
        keys.add(id)
      }
      versionHistory.value = {status:'ready', context, nodeId, view, assertRead}
      return true
    } catch (cause) {
      if (request === versionRequest && isCurrentIntent(context, nodeId)) {
        const message = `需求原型版本读取失败：${toErrorMessage(cause)}`
        versionHistory.value = {status:'failed', message}
        input.error.value = message
      }
      return false
    }
  }

  function selectVersion(value: unknown): void {
    const history = currentHistory()
    if (!history || versionCommitPending.value || versionBusy.value) return
    const row = history.view.rows.find(candidate => candidate === toRaw(value))
    if (row?.['prowid'] !== history.nodeId) return
    try {
      const assertRow = history.view.captureReadRow(row, ['rowid', 'prowid'])
      const id = history.view.getPkKey(row)
      if (id !== undefined) selection.value = {history, row, id, assertRow}
    } catch {selection.value = undefined}
  }

  function isSelectedVersion(row: unknown): boolean {
    return row !== undefined && currentSelection()?.row === toRaw(row)
  }

  function versionLabel(row: unknown): string {
    const history = currentHistory()
    const original = history?.view.rows.find(candidate => candidate === toRaw(row))
    if (!original || history?.view.fieldAccess(original, 'VersionName').read !== 'visible') return '版本名称不可读'
    const name = original['VersionName']
    return typeof name === 'string' && name ? name : '未命名版本'
  }

  /** 使用当前节点完整读取的正式主键及实际可读字段核对原操作。 */
  function versionReadbackError(view: DataView, original: VersionCommit): string {
    const row = view.rows.find(candidate => view.getPkKey(candidate) === original.id)
    if (!original.expected) return row ? '需求原型版本删除后仍可读取' : ''
    return row && Object.entries(original.expected).every(([field, value]) =>
      view.fieldAccess(row, field).read === 'visible' && row[field] === value)
      ? '' : '需求原型版本新增后按正式键回读未确认'
  }

  /** 只接受原记录实际回执。结果未知时只保留本次批次身份供显式核验。 */
  async function commitVersion(history: HistoryResult, original: VersionCommit) {
    const {id} = original
    const {context, nodeId, view} = history
    // 原查询仍有效时才可撤销暂存，不能按同键触碰重读后的记录。
    history.assertRead()
    try {
      assertHistory(history)
      if (!isCurrentTarget(context, nodeId)) throw new Error('原型版本的当前节点已变化')
    } catch (cause) {
      if (!view.destroyed && !view.hasUnconfirmedSave) view.discardPendingChanges([id])
      throw cause
    }
    const dataSet = context.owner.dataSet
    const priorBatch = dataSet.saveJournal.batchId
    const submission = dataSet.saveRecord(view, id)
    const batchId = dataSet.saveJournal.batchId
    try {
      return await submission
    } catch (cause) {
      const journal = dataSet.saveJournal
      const owned = journal.views.some(record => record.tableName === view.tableName && record.viewId === view.viewId
        && record.state === 'unknown' && record.ids.length === 1 && record.ids[0] === id)
      if (batchId && batchId !== priorBatch && journal.batchId === batchId && owned) {
        pendingCommand.value = {...original, contextKey: context.key, nodeId, view, batchId}
      } else if (!view.hasUnconfirmedSave && !view.destroyed) view.discardPendingChanges([id])
      throw cause
    }
  }

  /** 原提交核验不依赖新版本输入，也不发普通保存。 */
  async function verifyOriginalVersion(): Promise<void> {
    const context = input.context(), pending = pendingCommand.value
    if (!pending || !context || versionBusy.value || !canVerifyOriginalVersion.value) return
    const {view, nodeId, batchId} = pending
    if (!isCurrentTarget(context, nodeId)) return
    versionBusy.value = true
    try {
      if (versionView(context) !== view) throw new Error('原版本视图已变化')
      const dataSet = context.owner.dataSet
      const journal = dataSet.saveJournal
      const original = journal.views.find(record => record.tableName === view.tableName && record.viewId === view.viewId
        && record.state === 'unknown' && record.ids.length === 1 && record.ids[0] === pending.id)
      if (journal.batchId !== batchId || !original) throw new Error('原版本批次或记录已变化')
      const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: [], discardNotApplied: true})
      if (result.settlement === 'confirmed' || result.settlement === 'not-applied') pendingCommand.value = undefined
      if (!isCurrentTarget(context, nodeId)) return
      if (result.settlement === 'confirmed') {
        input.notice.value = '原需求原型版本提交已确认'
        const receipt = result.confirmedViewResults?.find(item => item.tableName === view.tableName && item.viewId === view.viewId)
        const id = pending.expected ? receipt?.createdIdentities?.find(item => item.submittedId === pending.id)?.savedId : pending.id
        if (await loadVersions() && isCurrentTarget(context, nodeId)) {
          input.error.value = id === undefined ? '原回执未提供正式版本键，回读未确认' : versionReadbackError(view, {...pending, id})
        }
      } else if (result.settlement === 'not-applied') {
        input.error.value = result.draftCleanup === 'discarded' ? '原版本提交未生效，已撤销原草稿' : '原版本提交未生效，草稿仍保留'
      } else input.error.value = result.verificationError?.message ?? '原版本提交仍待核验'
    } catch (cause) {
      if (isCurrentTarget(context, nodeId)) input.error.value = `原版本提交核验失败：${toErrorMessage(cause)}`
    } finally { versionBusy.value = false }
  }

  function canContinueCreation(history: HistoryResult, body: string): boolean {
    if (!versionDialogOpen.value) return false
    assertVersionSource(history)
    if (!assertUploadsSettled()) return false
    const owner = history.context.owner
    if (blueprintEditingFields(owner)?.length !== 0 || sanitizeRichTextHtml(readBlueprintCurrentText(owner, 'htmlDesc')) !== body) {
      throw new Error('原型内容已变化，请核对后重新保存版本')
    }
    return true
  }

  function beginCreateVersion(): void {
    if (!canCreateVersion.value) return
    input.resetInput('versionDescription')
    versionDialogOpen.value = true
  }

  function cancelCreateVersion(): void {
    versionDialogOpen.value = false
  }

  /** 新增版本：先保存当前原型（仅 htmlDesc 待保存时），再以清洗后的正文新增版本行并回读核验。 */
  async function confirmCreateVersion(): Promise<void> {
    const history = currentHistory()
    if (!history || !versionDialogOpen.value || versionBusy.value || versionCommitPending.value) return
    const {context, nodeId, view} = history
    const description = input.readInput('versionDescription').trim()
    if (!description) {
      input.error.value = '请输入版本描述'
      return
    }
    if (!assertUploadsSettled()) return
    versionBusy.value = true
    try {
      assertVersionSource(history)
      const fields = blueprintEditingFields(context.owner)
      if (fields === undefined || fields.some(field => field !== 'htmlDesc')) throw new Error('请先保存或取消基本信息的其他修改')
      const desc = fields.length > 0 ? normalizeCurrentHtml(context) : sanitizeRichTextHtml(readBlueprintCurrentText(context.owner, 'htmlDesc'))
      if (fields.length > 0 && !await input.saveOwner()) return
      if (!canContinueCreation(history, desc)) return
      const expected = {prowid: nodeId, VersionName: buildPrototypeVersionName({userName: input.userName(), description, now: new Date()}),
        desc}
      const created = await view.addRow(expected)
      const id = view.getPkKey(created)
      if (id === undefined) throw new Error('需求原型版本未生成行身份')
      let ready = false
      try {
        ready = canContinueCreation(history, desc)
      } finally {
        if (!ready && !view.destroyed && !view.hasUnconfirmedSave && view.rows.includes(created)) view.discardPendingChanges([id])
      }
      if (!ready) return
      const receipt = await commitVersion(history, {id, expected})
      if (!isCurrentTarget(context, nodeId)) return
      const savedId = receipt.viewResults[0]?.createdIdentities?.find(item => item.submittedId === id)?.savedId
      versionDialogOpen.value = false
      if (receipt.followUpError || savedId === undefined || !await loadVersions()) {
        if (!isCurrentTarget(context, nodeId)) return
        input.notice.value = '历史版本新增已确认'
        if (receipt.followUpError || savedId === undefined) input.error.value = receipt.followUpError?.message ?? '回执未提供正式版本键'
        return
      }
      if (!isCurrentTarget(context, nodeId)) return
      input.error.value = versionReadbackError(view, {id: savedId, expected})
      input.notice.value = input.error.value ? '历史版本新增已确认' : '历史版本保存成功'
    } catch (cause) {
      if (pendingCommand.value) versionDialogOpen.value = false
      if (isCurrentTarget(context, nodeId)) input.error.value = pendingCommand.value ? '版本新增结果未知，请核验原提交' : `保存历史版本失败：${toErrorMessage(cause)}`
    } finally {
      versionBusy.value = false
    }
  }

  /** 应用选中版本：清洗后写入当前节点 htmlDesc 并保存；当前有其他未保存修改时拒绝。 */
  async function applySelectedVersion(): Promise<void> {
    if (!assertUploadsSettled()) return
    const selected = currentSelection()
    if (!selected || versionBusy.value || versionCommitPending.value) return
    const {history} = selected
    const {context, nodeId} = history
    const body = versionBody(selected)
    if (body === undefined) return
    const fields = blueprintEditingFields(context.owner)
    if (fields === undefined || fields.length > 0) {
      input.error.value = '请先保存或取消当前修改后再设置版本'
      return
    }
    versionBusy.value = true
    try {
      assertBlueprintSaveReady()
      const {owner} = context
      const {view} = owner
      const row = view.currentRow
      const key = row && view.getPkKey(row)
      if (key === undefined || key === null || String(key) !== nodeId) throw new Error('接收原型版本的节点已变化')
      const assertRead = view.captureReadResult()
      const html = sanitizeRichTextHtml(body)
      const checkpoint = view.createEditingCheckpoint(key, ['htmlDesc'])
      try {
        owner.update('htmlDesc', html)
        input.notifyChanged()
        assertRead()
        assertHistory(history)
        selected.assertRow()
        if (currentSelection() !== selected || versionBody(selected) !== body || view.currentRow !== row) {
          throw new Error('原版本或接收节点已变化')
        }
        if (uploadBlocked.value) throw new Error('请先处理原型图片上传')
        assertBlueprintSaveReady()
        const edits = blueprintEditingFields(owner)
        if (!edits || edits.some(field => field !== 'htmlDesc') || view.getEditingRow(key)?.['htmlDesc'] !== html
          || !owner.canWrite('htmlDesc')) throw new Error('原型正文、其他编辑或写入权限已变化')
      } catch (cause) {
        if (view.getEditingRow(key)?.['htmlDesc'] === html) {
          checkpoint.restore()
          input.notifyChanged()
        }
        throw cause
      } finally {
        // 只撤回未交给保存入口的本次编辑。派发后的结果由原 owner 核验。
        checkpoint.release()
      }
      if (await input.saveOwner() && isCurrentTarget(context, nodeId)) input.notice.value = '设置当前版本成功'
    } catch (cause) {
      if (isCurrentTarget(context, nodeId)) input.error.value = `设置当前版本失败：${toErrorMessage(cause)}`
    } finally {
      versionBusy.value = false
    }
  }

  function beginDeleteVersion(): void {
    const selected = currentSelection()
    if (!selected || versionBusy.value || versionCommitPending.value || versionBody(selected) === undefined
      || selected.history.view.deleteActionState(selected.row) !== 'enabled') return
    deletingVersion.value = {selection:selected, versionName:versionLabel(selected.row)}
  }

  function cancelDeleteVersion(): void {
    deletingVersion.value = undefined
  }

  async function confirmDeleteVersion(): Promise<void> {
    const target = deletingVersion.value
    deletingVersion.value = undefined
    if (!target || versionBusy.value || versionCommitPending.value) return
    const {history, row, id, assertRow} = target.selection
    const {context, nodeId, view} = history
    if (currentSelection() !== target.selection) {
      input.error.value = '蓝图上下文或选中节点已变化，版本未删除'
      return
    }
    versionBusy.value = true
    try {
      assertHistory(history)
      assertRow()
      if (versionBody(target.selection) === undefined) throw new Error('原版本正文不可读')
      if (view.deleteActionState(row) !== 'enabled') throw new Error('当前 DataView 不允许删除该版本')
      if (await view.removeRow(id) !== true) throw new Error('原版本删除未能暂存')
      const receipt = await commitVersion(history, {id})
      if (!isCurrentTarget(context, nodeId)) return
      if (receipt.followUpError || !await loadVersions()) {
        if (!isCurrentTarget(context, nodeId)) return
        input.notice.value = '删除已确认'
        if (receipt.followUpError) input.error.value = receipt.followUpError.message
        return
      }
      if (!isCurrentTarget(context, nodeId)) return
      input.error.value = versionReadbackError(view, {id})
      input.notice.value = input.error.value ? '删除已确认' : '删除成功'
    } catch (cause) {
      if (isCurrentTarget(context, nodeId)) input.error.value = pendingCommand.value ? '版本删除结果未知，请核验原提交' : `删除历史版本失败：${toErrorMessage(cause)}`
    } finally {
      versionBusy.value = false
    }
  }

  watch(() => [input.active.value, input.selectedNodeId.value, input.context()?.key], () => {
    if (pendingCommand.value?.view.destroyed) pendingCommand.value = undefined
    previewHtml.value = undefined
    versionDialogOpen.value = false
    deletingVersion.value = undefined
    uploadState.value = {pending: 0, error: ''}
    if (input.active.value) void loadVersions()
    else {
      versionRequest++
      resetHistory()
    }
  }, {immediate: true})

  watch(versionHistory, (history, _previous, onCleanup) => {
    if (history?.status !== 'ready') return
    const invalidate = () => {
      if (versionHistory.value !== history || currentHistory() !== undefined) return
      versionHistory.value = {status:'failed', message:'原历史查询已失效，请重新读取'}
      selection.value = undefined
      deletingVersion.value = undefined
      versionDialogOpen.value = false
      previewHtml.value = undefined
    }
    const {events} = history.view
    events.on('requestStateChanged', invalidate)
    events.on('rowsChanged', invalidate)
    events.on('configChanged', invalidate)
    onCleanup(() => {
      events.off('requestStateChanged', invalidate)
      events.off('rowsChanged', invalidate)
      events.off('configChanged', invalidate)
    })
  })
  onScopeDispose(() => {disposed = true; versionRequest++})

  return {
    uploadState,
    uploadBlocked,
    canSavePrototype,
    previewHtml,
    versionViewKey,
    historyStatus: computed(() => versionHistory.value?.status),
    historyMessage: computed(() => versionHistory.value?.status === 'failed' ? versionHistory.value.message : ''),
    canCreateVersion,
    versionDialogOpen,
    selectedVersion,
    canPreviewVersion,
    canApplyVersion,
    canDeleteVersion,
    deletingVersion,
    versionBusy,
    versionCommitPending,
    canVerifyOriginalVersion,
    verifyOriginalVersion,
    onImageUploadState,
    imageUploader,
    savePrototype,
    openPreview,
    openVersionPreview,
    closePreview,
    loadVersions,
    selectVersion,
    isSelectedVersion,
    versionLabel,
    beginCreateVersion,
    cancelCreateVersion,
    confirmCreateVersion,
    applySelectedVersion,
    beginDeleteVersion,
    cancelDeleteVersion,
    confirmDeleteVersion,
  }
}
