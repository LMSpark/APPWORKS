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

  async saveCurrent(): Promise<FlowModelSaveResult> {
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
    return this.#saveAndRefresh()
  }

  async removeRow(row: DataRow): Promise<FlowModelSaveResult> {
    this.#assertCurrent()
    this.#assertNoUnknown()
    if (!this.canDeleteRow(row)) throw new Error('当前不允许删除该流程模型')
    const id = this.#view.getPkKey(row)
    if (id === undefined) throw new Error('流程模型缺少 rowid')
    this.#view.captureReadRow(row, [this.#view.primaryKey])()
    await this.#view.removeRow(id)
    return this.#saveAndRefresh()
  }

  async #saveAndRefresh(): Promise<FlowModelSaveResult> {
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
    if (!result.success) throw result.error ?? new Error(result.message ?? '保存流程模型失败')
    if (result.data?.followUpError) return {readbackError:result.data.followUpError}
    try {
      await this.refresh()
      return {}
    } catch (cause) {
      this.#assertCurrent()
      return {readbackError:cause instanceof Error ? cause : new Error(String(cause))}
    }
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
