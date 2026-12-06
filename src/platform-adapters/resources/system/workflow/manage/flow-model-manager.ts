/**
 * @module app:lowcode/resources/system/workflow/manage/flow-model-manager
 * 职责：流程模型目录的正式读取与写入，供模型列表页编排新建、编辑与删除。
 * 边界：经 spark-data DataView 提交变更，不从前端 Vue 直接调用 lowcodeApi。
 */
import {DataViewFilter, type DataView, type DataRow, type DataSetSaveChangesViewResult, RequestState} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {readLowcodePrincipal} from '@/platform-adapters/lowcode-http'

export type FlowModelListResult = Readonly<{
  unresolvedCreateUserIds: ReadonlyArray<string | number>
  error?: Error
}>

type FlowModelSaveResult = Readonly<{readbackError?: Error}>
type FlowModelWrite = Readonly<{id: string | number; kind: 'create' | 'update' | 'delete'; expected: Readonly<DataRow>}>

function normalizeText(value: unknown): string {
  return String(value ?? '').trim()
}

function isCreatorKey(value: unknown): value is string | number {
  return typeof value === 'string' && value.trim().length > 0 || typeof value === 'number' && Number.isFinite(value)
}

function firstTextByKeys(source: DataRow, keys: readonly string[]): string {
  for (const key of keys) {
    const raw = source[key]
    if (raw === undefined || raw === null || typeof raw === 'boolean') continue
    const value = normalizeText(raw)
    if (value) return value
  }
  return ''
}

function requireView(view: DataView | undefined, title: string): DataView {
  if (!view || view.destroyed) throw new Error(`${title}缺少正式 WFM_FLOW_MODLE 视图`)
  return view
}

/** 绑定当前页正式模型列表视图的编排入口。 */
export class WorkflowFlowModelManager {
  readonly #view: DataView
  readonly #userView: DataView | undefined
  readonly #assertCurrent: () => void
  #editingId: string | number | undefined
  #pending: Readonly<{batchId: string; write: FlowModelWrite}> | undefined

  constructor(view: DataView, options: Readonly<{userView?: DataView | undefined; assertCurrent?: () => void}> = {}) {
    this.#view = requireView(view, '流程模型')
    this.#userView = options.userView
    this.#assertCurrent = options.assertCurrent ?? (() => undefined)
    Object.freeze(this)
  }

  async refresh(): Promise<void> {
    this.#assertCurrent()
    await this.#view.refresh()
    this.#assertCurrent()
    if (this.#view.loadingError) throw this.#view.loadingError
    if (this.#view.requestState !== RequestState.Loaded) throw new Error('流程模型列表尚未加载')
  }

  canAdd(): boolean {
    return this.#view.newRowFieldAccess('TITLE').write === 'allowed'
  }

  canEditRow(row: DataRow): boolean {
    return this.#view.getPkKey(row) !== undefined && this.#view.fieldAccess(row, 'TITLE').write === 'allowed'
  }

  canDeleteRow(row: DataRow): boolean {
    return this.#view.deleteActionState(row) === 'enabled'
  }

  async beginAdd(): Promise<void> {
    this.#assertCurrent()
    this.#assertNoUnknown()
    if (!this.canAdd()) throw new Error('当前不允许新增流程模型')
    const principal = readLowcodePrincipal()
    if (!principal?.userId.trim()) throw new Error('流程模型新建缺少当前登录用户')
    const now = new Date()
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const row = await this.#view.addRow({TITLE: '', MEMO: '', CRTUSER: principal.userId,
      CRTDATE: date, STATE: '1', BusinessTable: '', sysid: principal.applicationId ?? ''})
    this.#assertCurrent()
    const id = isRecord(row) ? this.#view.getPkKey(row) : undefined
    if (id === undefined) throw new Error('无法取得流程模型新增键')
    this.#editingId = id
    this.#view.setCurrentRow(row)
  }

  beginEdit(row: DataRow): void {
    this.#assertCurrent()
    this.#assertNoUnknown()
    const id = this.#view.getPkKey(row)
    if (id === undefined || !this.canEditRow(row)) throw new Error('当前不允许编辑该流程模型')
    this.#view.captureReadRow(row, [this.#view.primaryKey])()
    this.#editingId = id
    this.#view.setCurrentRow(row)
  }

  cancelCurrent(): void {
    this.#assertCurrent()
    this.#assertNoUnknown()
    if (this.#editingId !== undefined) this.#view.discardPendingChanges([this.#editingId])
    this.#editingId = undefined
    this.#view.setCurrentRow(null)
  }

  async saveCurrent(): Promise<FlowModelSaveResult> {
    this.#assertCurrent()
    this.#assertNoUnknown()
    const current = this.#view.currentRow
    const key = this.#editingId
    if (key === undefined || !current || this.#view.getPkKey(current) !== key) throw new Error('原流程模型编辑对象已变化')
    const row = this.#view.getEditingRow(key)
    if (!row) throw new Error('尚未选择要保存的流程模型')
    const title = normalizeText(row['TITLE'])
    if (!title) throw new Error('请输入流程名称')
    const creating = this.#view.dirtyTracking.isPendingCreate(key)
    if (creating && !normalizeText(row['sysid'])) throw new Error('请选择应用系统')
    for (const field of ['TITLE', 'MEMO']) {
      if (typeof row[field] !== 'string') continue
      const value = normalizeText(row[field])
      if (row[field] !== value) this.#view.updateEditingValue(key, field, value)
    }
    const patch = this.#view.getEditingPatch(key)
    const draft = this.#view.getEditingRow(key)
    if (!draft) throw new Error('原流程模型草稿已失效')
    const fields = creating ? ['TITLE', 'MEMO', 'sysid']
      : [...new Set([...Object.keys(patch ?? {}), ...Object.keys(this.#view.dirtyTracking.getDiff(key, draft))])]
    const result = fields.length
      ? await this.#save({id: key, kind: creating ? 'create' : 'update',
        expected: Object.fromEntries(fields.map(field => [field, draft[field]]))})
      : {}
    this.#editingId = undefined
    return result
  }

  async removeRow(row: DataRow): Promise<FlowModelSaveResult> {
    this.#assertCurrent()
    this.#assertNoUnknown()
    if (!this.canDeleteRow(row)) throw new Error('当前不允许删除该流程模型')
    const id = this.#view.getPkKey(row)
    if (id === undefined) throw new Error('流程模型缺少 rowid')
    this.#view.captureReadRow(row, [this.#view.primaryKey])()
    await this.#view.removeRow(id)
    return this.#save({id, kind: 'delete', expected: {}})
  }

  #assertNoUnknown(): void {
    if (this.#view.hasUnconfirmedSave) throw new Error('保存结果未知，请核验原保存结果')
  }

  async #save(write: FlowModelWrite): Promise<FlowModelSaveResult> {
    this.#assertCurrent()
    const dataSet = this.#view.dataSet
    if (!dataSet) throw new Error('流程模型 DataSet 已失效')
    let receipt: DataSetSaveChangesViewResult | undefined
    try {
      const result = await dataSet.saveRecord(this.#view, write.id, {discardNotApplied: write.kind === 'delete'})
      receipt = result.viewResults[0]
      if (result.followUpError) return {readbackError: result.followUpError}
    } catch (cause) {
      const journal = dataSet.saveJournal, [entry] = journal.views
      if (this.#view.hasUnconfirmedSave && journal.batchId && journal.views.length === 1
        && entry?.tableName === this.#view.tableName && entry.viewId === this.#view.viewId
        && entry.state === 'unknown' && entry.ids.length === 1 && entry.ids[0] === write.id) {
        this.#pending = {batchId: journal.batchId, write}
      }
      throw cause
    }
    return this.#readBack(write, receipt)
  }

  /** 原提交未知时只调用此次 DataSet 的正式核验入口。明确未生效可继续处理原编辑。 */
  async verifyOriginalSave(): Promise<FlowModelSaveResult | undefined> {
    this.#assertCurrent()
    const dataSet = this.#view.dataSet, original = this.#pending
    if (!dataSet || !original || !this.#view.hasUnconfirmedSave) throw new Error('原流程模型保存批次已失效')
    const {batchId, write} = original
    const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [this.#view], readbackViews: [],
      discardNotApplied: write.kind === 'delete'})
    this.#assertCurrent()
    if (result.settlement === 'not-applied') {
      if (!result.journal.completed) dataSet.releaseSettledSaveJournal(batchId)
      this.#pending = undefined
      return undefined
    }
    if (result.settlement !== 'confirmed') throw result.verificationError ?? new Error('原流程模型保存结果仍待核验')
    this.#pending = undefined
    this.#editingId = undefined
    const receipt = result.confirmedViewResults?.find(item => item.tableName === this.#view.tableName && item.viewId === this.#view.viewId)
    return this.#readBack(write, receipt)
  }

  async #readBack(write: FlowModelWrite, receipt: DataSetSaveChangesViewResult | undefined): Promise<FlowModelSaveResult> {
    try {
      this.#assertCurrent()
      await this.#readSavedRow(write, receipt)
      if (!this.#view.hasEditingChanges() && !this.#view.dirtyTracking.hasPendingChanges()) await this.refresh()
      return {}
    } catch (cause) {
      this.#assertCurrent()
      return {readbackError:cause instanceof Error ? cause : new Error(String(cause))}
    }
  }

  #savedRowKey(write: FlowModelWrite, receipt: DataSetSaveChangesViewResult | undefined): string | number {
    if (write.kind === 'create') {
      const identity = receipt?.createdIdentities?.[0]
      if (receipt?.createdCount === 1 && receipt.createdIdentities?.length === 1
        && identity?.submittedId === write.id && identity.savedId !== '') return identity.savedId
    } else if (write.kind === 'update' ? receipt?.savedCount === 1 : receipt?.deletedCount === 1) return write.id
    throw new Error('原流程模型保存回执缺少对应行键')
  }

  async #readSavedRow(write: FlowModelWrite, receipt: DataSetSaveChangesViewResult | undefined): Promise<void> {
    const key = this.#view.primaryKey
    const id = this.#savedRowKey(write, receipt)
    const readback = this.#view.createQueryView(`flowModelReadback_${crypto.randomUUID()}`)
    try {
      const fields = [key, ...Object.keys(write.expected)]
      readback.queryContext = {...this.#view.queryContext}
      readback.queryConfig = {...readback.queryConfig, fields, cacheType: 'none', allPages: false}
      readback.filterExpression = DataViewFilter.condition({field: key, operator: 'eq', value: id}).toJSON()
      const result = await readback.requestRefresh({defer: false})
      this.#assertCurrent()
      if (result.refreshStatus !== 'read') throw result.error ?? new Error(result.message ?? '原流程模型未完成回读')
      readback.captureReadResult()()
      const count = write.kind === 'delete' ? 0 : 1
      if (!readback.countReported || readback.nextPageAvailable === true || readback.total !== count || readback.rows.length !== count) {
        throw new Error(count === 0 ? '原流程模型仍可读或未确认消失' : '回读未返回唯一原流程模型')
      }
      const [row] = readback.rows
      if (!row) return
      readback.captureReadRow(row, fields)()
      if (row[key] !== id || readback.getPkKey(row) !== id
        || Object.entries(write.expected).some(([field, value]) => !Object.is(row[field], value))) {
        throw new Error('流程模型回读与原提交不一致')
      }
    } finally {readback.dataTable?.destroyView(readback.viewId)}
  }

  readModelKey(row: DataRow): string {
    return firstTextByKeys(row, ['rowid', 'ROWID'])
  }

  readWorkFormId(row: DataRow): string {
    return firstTextByKeys(row, ['workFormId', 'WorkFormId', 'WORKFORMID'])
  }

  /** 姓名投影跟随同一次正式列表读取，失败只报告姓名状态。 */
  observeCreateUsers(report: (result: FlowModelListResult) => void): () => void {
    const list = this.#view, users = this.#userView
    if (!users) {
      report({unresolvedCreateUserIds:[],error:new Error('缺少正式人员视图')})
      return () => undefined
    }
    let generation = 0
    let assertOriginalList: (() => void) | undefined
    const originalValidator = users.validateQueryResult
    const clear = () => {
      generation++
      assertOriginalList = undefined
      if (!users.destroyed) {
        users.validateQueryResult = originalValidator
        users.resetState()
      }
    }
    const reload = (state: RequestState): void => {
      clear()
      const current = generation
      report({unresolvedCreateUserIds:[]})
      if (state !== RequestState.Loaded || users.destroyed) return
      const load = async (): Promise<void> => {
        this.#assertCurrent()
        const originalList = list.captureReadResult()
        assertOriginalList = originalList
        const assertCurrent = () => {
          if (current !== generation) throw new Error('创建人查询已失效')
          this.#assertCurrent()
          originalList()
        }
        const ids = new Set(list.rows.flatMap(row => {
          if (list.fieldAccess(row, 'createuser').read !== 'visible') return []
          const id = row['createuser']
          return isCreatorKey(id) ? [id] : []
        }))
        if (ids.size === 0) return
        users.filterExpression = DataViewFilter.condition({field:'rowid', operator:'in', value:[...ids]}).toJSON()
        users.validateQueryResult = async result => {
          await originalValidator?.(result)
          assertCurrent()
          if (!result.countReported || result.total !== result.rows.length || result.nextPageAvailable === true) {
            throw new Error('创建人查询未返回完整结果')
          }
          const seen = new Set<unknown>()
          for (const row of result.rows) {
            const reference = row['rowid'], key = result.rowKey(row)
            if (key === undefined || row[users.primaryKey] !== key || result.readFieldAccess(row, users.primaryKey) !== 'visible'
              || result.readFieldAccess(row, 'rowid') !== 'visible' || !isCreatorKey(reference)
              || !ids.has(reference) || seen.has(reference)) {
              throw new Error('创建人查询返回了无法确认的人员键')
            }
            seen.add(reference)
          }
        }
        const result = await users.requestRefresh({defer:false})
        assertCurrent()
        if (result.refreshStatus !== 'read') throw users.loadingError ?? new Error('创建人查询未取得当前结果')
        const resolved = new Set(users.rows.filter(row => users.fieldAccess(row, 'UserName').read === 'visible'
          && normalizeText(row['UserName']).length > 0).map(row => row['rowid']))
        report({unresolvedCreateUserIds:[...ids].filter(id => !resolved.has(id))})
      }
      void load().catch(cause => {
        if (current !== generation) return
        report({unresolvedCreateUserIds:[],error:cause instanceof Error ? cause : new Error(String(cause))})
      })
    }
    const onConfigured = () => {
      try {assertOriginalList?.()}
      catch {reload(RequestState.Idle)}
    }
    list.events.on('requestStateChanged', reload)
    list.events.on('configChanged', onConfigured)
    reload(list.requestState)
    return () => {
      list.events.off('requestStateChanged', reload)
      list.events.off('configChanged', onConfigured)
      clear()
    }
  }
}
