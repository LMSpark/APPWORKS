/**
 * @module app:lowcode/resources/system/workflow/manage/flow-model-manager
 * 职责：流程模型目录的正式读取与写入，供模型列表页编排新建、编辑与删除。
 * 边界：经 spark-data DataView 提交变更，不从前端 Vue 直接调用 lowcodeApi。
 * AI用途：处理模型保存后区分记录回读失败与目录刷新失败。
 */
import {DataViewFilter, type DataSetSaveChangesViewResult, type DataView, type DataRow, RequestState} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'
import {isRecord, toError} from '@spark-appworks/spark-utils'
import {readLowcodePrincipal} from '@/platform-adapters/lowcode-http'

/** 流程目录查询的未解析创建人标识及错误信息。 */
export type FlowModelListResult = Readonly<{
  /** 当前未能匹配到用户的创建人标识。 */
  unresolvedCreateUserIds: ReadonlyArray<string | number>
  /** 记录本次操作未完成的原因。 */
  error?: Error
}>

/** 分别报告原流程模型回读和模型列表刷新中的错误。 */
type FlowModelSaveResult = Readonly<{
  /** 原提交后的按键回读错误。 */
  readbackError?: Error;
  /** 刷新模型列表时出现的异常。 */
  listRefreshError?: Error
}>
type FlowModelKey = string | number
type FlowModelSubmission = Readonly<{
  key: FlowModelKey
  action: 'create' | 'update' | 'delete'
  values: Readonly<Partial<DataRow>>
}>
type FlowModelRecovery =
  | Readonly<{state: 'unknown'; submission: FlowModelSubmission; batchId: string}>
  | Readonly<{state: 'confirmed'; submission: FlowModelSubmission; savedId: FlowModelKey | undefined}>

const createReadbackFields = ['TITLE', 'MEMO', 'sysid', 'CRTUSER', 'CRTDATE', 'BusinessTable'] as const

function normalizeText(value: unknown): string {
  return String(value ?? '').trim()
}

function isReferenceKey(value: unknown): value is string | number {
  return typeof value === 'string' && value.trim().length > 0 || typeof value === 'number' && Number.isFinite(value)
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
  #editingKey: FlowModelKey | undefined
  #recovery: FlowModelRecovery | undefined
  #settling = false

  /** 绑定原模型视图，可注入用户目录及宿主有效性检查。 */
  constructor(view: DataView, options: Readonly<{userView?: DataView | undefined; assertCurrent?: () => void}> = {}) {
    this.#view = requireView(view, '流程模型')
    this.#userView = options.userView
    this.#assertCurrent = options.assertCurrent ?? (() => undefined)
    Object.freeze(this)
  }

  /** 按当前范围重新读取流程模型目录。 */
  async refresh(): Promise<void> {
    this.#assertCurrent()
    await this.#view.refresh()
    this.#assertCurrent()
    if (this.#view.loadingError) throw this.#view.loadingError
    if (this.#view.requestState !== RequestState.Loaded) throw new Error('流程模型列表尚未加载')
  }

  /** 本次正式查询是否允许新增流程模型。 */
  canAdd(): boolean {
    return this.#view.newRowFieldAccess('TITLE').write === 'allowed'
  }

  /** 核对指定行是否具有编辑许可。 */
  canEditRow(row: DataRow): boolean {
    return this.#view.getPkKey(row) !== undefined && this.#view.fieldAccess(row, 'TITLE').write === 'allowed'
  }

  /** 核对指定行是否允许删除。 */
  canDeleteRow(row: DataRow): boolean {
    return this.#view.deleteActionState(row) === 'enabled'
  }

  /** 为新流程模型建立编辑草稿。 */
  async beginAdd(): Promise<void> {
    this.#assertCanChangeDraft()
    if (!this.canAdd()) throw new Error('当前不允许新增流程模型')
    const principal = readLowcodePrincipal()
    if (!principal?.userId.trim()) throw new Error('流程模型新建缺少当前登录用户')
    const now = new Date()
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const row = await this.#view.addRow({TITLE: '', MEMO: '', CRTUSER: principal.userId,
      CRTDATE: date, STATE: '1', BusinessTable: '', sysid: principal.applicationId ?? ''})
    this.#assertCurrent()
    if (!isRecord(row)) throw new Error('无法开始新增流程模型')
    this.#editingKey = this.#requireKey(row)
    this.#view.setCurrentRow(row)
  }

  /** 按原记录启动当前行的编辑。 */
  beginEdit(row: DataRow): void {
    this.#assertCanChangeDraft()
    if (!this.canEditRow(row)) throw new Error('当前不允许编辑该流程模型')
    this.#editingKey = this.#requireKey(row)
    this.#view.setCurrentRow(row)
  }

  /** 撤销本次编辑目标的草稿，其他行的暂存及编辑值继续保留。 */
  cancelCurrent(): void {
    this.#assertCanChangeDraft()
    const key = this.#editingKey
    if (key === undefined) return
    this.#view.discardPendingChanges([key])
    const current = this.#view.currentRow
    if (current && this.#view.getPkKey(current) === key) this.#view.setCurrentRow(null)
    this.#editingKey = undefined
  }

  /** 提交当前模型已捕获的修改。 */
  async saveCurrent(): Promise<FlowModelSaveResult> {
    this.#assertCanChangeDraft()
    const key = this.#editingKey, current = this.#view.currentRow
    const row = key === undefined ? null : this.#view.getEditingRow(key)
    if (key === undefined || !current || !row || this.#view.getPkKey(current) !== key) {
      throw new Error('原流程模型编辑目标已变化')
    }
    const creating = this.#view.dirtyTracking.isPendingCreate(key)
    const title = normalizeText(row['TITLE'])
    if (!title) throw new Error('请输入流程名称')
    if (creating && !normalizeText(row['sysid'])) throw new Error('请选择应用系统')
    for (const field of ['TITLE', 'MEMO']) {
      if (typeof row[field] !== 'string') continue
      const value = normalizeText(row[field])
      if (row[field] !== value) this.#view.updateEditingValue(key, field, value)
    }
    const updated = this.#view.getEditingRow(key)
    if (!updated) throw new Error('原流程模型编辑态已失效')
    const values = creating
      ? Object.fromEntries(createReadbackFields.map(field => [field, updated[field]]))
      : {...Object.fromEntries(Object.entries(this.#view.getDirtyChanges(key)).map(([field, change]) => [field, change.to])),
        ...this.#view.getEditingPatch(key)}
    if (!creating && !Object.keys(values).length) {
      this.#editingKey = undefined
      return {}
    }
    const submission: FlowModelSubmission = {key, action: creating ? 'create' : 'update', values: structuredClone(values)}
    return this.#settle(() => this.#dispatch(submission))
  }

  /** 按原始行键移除指定模型。 */
  async removeRow(row: DataRow): Promise<FlowModelSaveResult> {
    this.#assertCanChangeDraft()
    if (!this.canDeleteRow(row)) throw new Error('当前不允许删除该流程模型')
    const key = this.#requireKey(row)
    if (this.#view.hasEditingChanges(key) || this.#view.dirtyTracking.hasPendingChanges(key)) {
      throw new Error('请先处理该流程模型的草稿')
    }
    return this.#settle(async () => {
      if (await this.#view.removeRow(key) !== true) throw new Error('原流程模型删除未登记')
      return this.#dispatch({key, action: 'delete', values: {}})
    })
  }

  /** 已确认的保存只允许按原键重读。 */
  get awaitingReadback(): boolean { return this.#recovery?.state === 'confirmed' }

  /** 仅核验本次目录操作捕获的原批次，已确认时试读原记录。 */
  async verifyOriginalSave(): Promise<FlowModelSaveResult> {
    return this.#settle(async () => {
      const recovery = this.#recovery
      if (!recovery) throw new Error('缺少当前目录的原保存')
      if (recovery.state === 'confirmed') return this.#readConfirmed(recovery)
      const view = this.#view, {submission, batchId} = recovery
      const dataSet = view.dataSet
      const journal = dataSet?.saveJournal
      if (!dataSet || journal?.batchId !== batchId || !journal.views.some(item => item.state === 'unknown'
        && item.tableName === view.tableName && item.viewId === view.viewId && item.ids.length === 1 && item.ids[0] === submission.key)) {
        throw new Error('原流程模型批次或保存记录已变化')
      }
      const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: [],
        requireOriginalReceipt: true, discardNotApplied: submission.action === 'delete'})
      this.#assertCurrent()
      if (result.settlement === 'not-applied') {
        if (dataSet.saveJournal.batchId === batchId) dataSet.releaseSettledSaveJournal(batchId)
        this.#recovery = undefined
        throw new Error('原保存结果已确认未生效', {cause: result.cleanupError})
      }
      if (result.settlement !== 'confirmed') throw result.verificationError ?? new Error('原保存结果仍待核验')
      return this.#accept(submission, result.confirmedViewResults?.[0])
    })
  }

  #requireKey(row: DataRow): FlowModelKey {
    const view = this.#view, key = view.getPkKey(row)
    if (view.primaryKey !== 'rowid' || view.effectivePkFields.length !== 1 || key === undefined || row['rowid'] !== key) {
      throw new Error('流程模型缺少正式 rowid')
    }
    return key
  }

  #assertCanChangeDraft(): void {
    this.#assertCurrent()
    if (this.#settling || this.#recovery || this.#view.hasUnconfirmedSave) throw new Error('请先核验原流程模型保存')
  }

  async #settle(execute: () => Promise<FlowModelSaveResult>): Promise<FlowModelSaveResult> {
    this.#assertCurrent()
    if (this.#settling) throw new Error('原流程模型操作正在处理')
    this.#settling = true
    try {return await execute()}
    finally {this.#settling = false}
  }

  async #dispatch(submission: FlowModelSubmission): Promise<FlowModelSaveResult> {
    this.#assertCurrent()
    const dataSet = this.#view.dataSet
    if (!dataSet) throw new Error('流程模型 DataSet 已失效')
    const previous = dataSet.saveJournal.batchId
    const saving = dataSet.saveRecord(this.#view, submission.key, {discardNotApplied: submission.action === 'delete'})
    const batchId = dataSet.saveJournal.batchId
    try {
      const receipt = await saving
      this.#assertCurrent()
      return await this.#accept(submission, receipt.viewResults[0], receipt.followUpError)
    } catch (cause) {
      if (batchId && batchId !== previous && dataSet.saveJournal.batchId === batchId && this.#view.hasUnconfirmedSave) {
        this.#recovery = {state: 'unknown', submission, batchId}
      }
      throw cause
    }
  }

  #accept(submission: FlowModelSubmission, receipt?: DataSetSaveChangesViewResult, followUpError?: Error): Promise<FlowModelSaveResult> {
    const confirmed = receipt?.tableName === this.#view.tableName && receipt.viewId === this.#view.viewId
      && receipt.createdCount === Number(submission.action === 'create')
      && receipt.savedCount === Number(submission.action === 'update')
      && receipt.deletedCount === Number(submission.action === 'delete') && !receipt.failedCount
    const savedId = !confirmed ? undefined : submission.action === 'create'
      ? receipt.createdIdentities?.find(entry => entry.submittedId === submission.key)?.savedId
      : submission.key
    const recovery = {state: 'confirmed', submission, savedId} as const
    this.#recovery = recovery
    this.#editingKey = undefined
    if (followUpError) return Promise.resolve({readbackError: followUpError})
    return this.#readConfirmed(recovery)
  }

  async #readConfirmed(recovery: Extract<FlowModelRecovery, {state: 'confirmed'}>): Promise<FlowModelSaveResult> {
    try {
      await this.#readSavedRow(recovery)
      this.#assertCurrent()
    } catch (cause) {
      this.#assertCurrent()
      return {readbackError: toError(cause)}
    }
    this.#recovery = undefined
    try {
      if (this.#view.hasEditingChanges() || this.#view.dirtyTracking.hasPendingChanges()) {
        await this.#view.refreshSavedRowPermissions()
        this.#assertCurrent()
      } else {
        await this.refresh()
      }
      return {}
    } catch (cause) {this.#assertCurrent(); return {listRefreshError: toError(cause)}}
  }

  async #readSavedRow({submission, savedId}: Extract<FlowModelRecovery, {state: 'confirmed'}>): Promise<void> {
    if (savedId === undefined) throw new Error('原保存回执未提供已确认的正式行键')
    const view = this.#view
    await withQueryView(view, 'flowModelReadback', async probe => {
      const fields = Object.keys(submission.values).filter(field => field !== 'rowid')
      probe.queryContext = {...view.queryContext}
      probe.filterExpression = DataViewFilter.condition({field:'rowid', operator:'eq', value:savedId}).toJSON()
      probe.queryConfig = {...probe.queryConfig, cacheType:'none', fields:['rowid', ...fields]}
      const result = await probe.requestRefresh({defer:false})
      this.#assertCurrent()
      if (!result.success || result.refreshStatus !== 'read') throw result.error ?? new Error(result.message ?? '未读取到原流程模型结果')
      const expected = submission.action === 'delete' ? 0 : 1
      if (!probe.isCompleteResult(expected)) {
        throw new Error('原流程模型回读记录数不符')
      }
      if (expected === 0) return
      const row = probe.rows[0]
      if (!row || probe.getPkKey(row) !== savedId || row['rowid'] !== savedId) throw new Error('原流程模型回读行键不符')
      probe.captureReadRow(row, ['rowid', ...fields])()
      if (fields.some(field => !Object.hasOwn(row, field) || !Object.is(submission.values[field], row[field]))) {
        throw new Error('原流程模型回读与本次提交值不一致')
      }
    })
  }

  /** 按模型记录的正式主键取得身份。 */
  readModelKey(row: DataRow): string {
    this.#assertCurrent()
    this.#view.captureReadRow(row, ['rowid'])()
    return String(this.#requireKey(row))
  }

  /** 提取当前流程绑定的办理表单标识。 */
  readWorkFormId(row: DataRow): string {
    this.readModelKey(row)
    const fields = ['workFormId', 'WorkFormId', 'WORKFORMID'].filter(field => this.#view.getColumn(field))
    const field = fields[0]
    if (!field || !Object.hasOwn(row, field)) throw new Error('流程模型目录未读取 workFormId')
    if (fields.length !== 1) throw new Error('流程模型表单字段不唯一')
    this.#view.captureReadRow(row, [field])()
    const value = row[field]
    if (value === null || value === undefined || value === '') return ''
    if (!isReferenceKey(value)) throw new Error('流程模型表单标识无效')
    return String(value)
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
          return isReferenceKey(id) ? [id] : []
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
              || result.readFieldAccess(row, 'rowid') !== 'visible' || !isReferenceKey(reference)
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
