/**
 * @module app:views/features/system/data-recovery/ui/data-recovery-session
 * 职责：核对恢复登记和撤销的原对象、授权及回执。
 * 边界：只经原视图提交和核验；登记确认后仍须按原业务键独立回读全部数据。
 * AI用途：追踪确认前后的来源键、登记键和应用库表选择，识别未知结果的核验入口。
 */
import {ref, shallowRef} from 'vue'
import {registrationReader, type RegistrationProof} from './recovery-registration-readback'
import {businessRowReader, type BusinessRowProof} from './recovery-business-readback'
import type {DataRow, DataView, DataSetSaveChangesViewResult} from '@spark-appworks/spark-data'
import {toErrorMessage} from '@spark-appworks/spark-utils'

const RECOVERY_TABLE = 'Base_TableData_Recovery'
const SCOPE_FIELDS = ['table_id', 'db_id', 'sys_id'] as const
const RESTORE_FIELDS = ['data_id', ...SCOPE_FIELDS] as const

const dispatchChecks = new WeakMap<DataView, () => void>()

/** 首次派发沿用本次确认的来源。原批次核验由 DataSet 独立处理。 */
function captureRecoveryDispatch(view: DataView): () => void {
  const check = dispatchChecks.get(view)
  const assertCurrent = () => {
    if (!check || dispatchChecks.get(view) !== check) throw Error('恢复登记提交已失效')
    check()
  }
  assertCurrent()
  return assertCurrent
}

/** 当前应用、库和表选择的原视图。 */
type DataRecoveryOwners = Readonly<{
  /** 对应目标表的资源处理方。 */
  table: DataView;
  /** 对应数据库范围的资源处理方。 */
  database: DataView;
  /** 对应应用范围的资源处理方。 */
  application: DataView
}>
/** 恢复登记对应的三个正式范围键。 */
type RecoveryScope = Readonly<{tableId: string; dbId: string; appId: string}>
/** 确认前固定的范围及其原查询行。 */
type RecoverySelection = Readonly<{scope: RecoveryScope; tableRow: DataRow; databaseRow: DataRow; applicationRow: DataRow}>
/** 本次登记或撤销的行键、范围及未生效时的清理动作。 */
type RecoveryCommit = RegistrationProof & Readonly<{
  /** 原操作所在的应用、库和目录。 */
  scope: RecoveryScope
  discard: () => void
  label: '恢复登记' | '撤销恢复登记'
  business: BusinessRowProof
}>
/** 已确认登记仅保留本实例回读所需的标量和只读动作，切换选择时不丢弃。 */
type RegistrationRead = Readonly<{
  scope: RecoveryScope
  notice: string
  read: ReturnType<typeof registrationReader>
  business: ReturnType<typeof businessRowReader>
  error: string
}>
/** 仅按原保存批次核验的未确认操作。 */
type PendingRecoveryReceipt = Readonly<{batchId: string; operation: RecoveryCommit}>
/** 恢复会话的视图来源、确认入口和运行范围检查。 */
export type DataRecoverySessionInput = Readonly<{
  /** 承载本次恢复目标的视图。 */
  target: DataView
  /** 提供恢复依据的原始来源。 */
  source: DataView
  /** 当前表的全部数据视图，用于确认后按原业务键独立回读。 */
  business: DataView
  /** 按恢复范围选择相应资源处理方。 */
  owners: DataRecoveryOwners
  /** 执行前向用户说明并确认当前恢复范围。 */
  confirm: (message: string) => Promise<boolean>
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
  /** 派发或采纳结果前核对原目标仍有效。 */
  assertOperationCurrent: () => void
  /** 检查当前表与原恢复目标是否一致。 */
  isCurrentTable: (tableId: string) => boolean
}>

function validIdentity(raw: unknown): raw is string | number {
  if (typeof raw === 'number') return Number.isFinite(raw)
  return typeof raw === 'string' && raw.length > 0 && raw.trim() === raw
}

function visibleKey(view: DataView, row: DataRow, field: string): string {
  if (view.fieldAccess(row, field).read !== 'visible') return ''
  const raw = row[field]
  return validIdentity(raw) ? String(raw) : ''
}

/** 数据恢复提交会话：记录变更仍只由绑定的恢复记录DataView暂存、提交和核验。 */
export class DataRecoverySession {
  private readonly busyState = ref(false)
  private readonly pendingState = shallowRef<PendingRecoveryReceipt>()
  private readonly resultScope = shallowRef<RecoveryScope>()
  private readonly messageState = ref('')
  private readonly heldReads = shallowRef<readonly RegistrationRead[]>([])
  private readonly noticeState = ref('')

  /** 校验恢复登记目标，阻止向其他表写入。 */
  public constructor(private readonly input: DataRecoverySessionInput) {
    if (input.target.tableName !== RECOVERY_TABLE) throw new Error(`DATA_RECOVERY_VIEW: 恢复会话必须绑定 ${RECOVERY_TABLE}`)
    if (input.business.tableName !== '获取表数据') throw new Error('DATA_RECOVERY_VIEW: 恢复会话必须绑定 获取表数据')
  }

  /** 标记是否仍有恢复操作在途。 */
  public get busy(): boolean { return this.busyState.value }
  /** 向调用方说明当前处理结果或阻断原因。 */
  public get message(): string {
    const pending = this.pendingState.value
    const scope = pending?.operation.scope ?? this.resultScope.value
    const visible = !scope || this.isCurrentScope(scope)
    const detail = visible ? this.messageState.value : ''
    if (!pending) return [detail, this.registrationHeld?.error].filter(Boolean).join('。')
    if (!visible) return '原范围有未确认登记，请核验原保存结果，不要重复提交'
    const status = `${pending.operation.label}结果待核验，请勿重复提交`
    return detail ? `${status}：${detail}` : status
  }
  /** 展示恢复进度或核验提示。 */
  public get notice(): string {
    const held = this.registrationHeld
    if (held) return held.notice
    const scope = this.resultScope.value
    return scope && this.isCurrentScope(scope) ? this.noticeState.value : ''
  }
  /** 原操作中仍待独立回读的目标。 */
  public get pendingVerification(): boolean { return this.pendingState.value !== undefined }
  /** 当前操作是否需暂时锁定交互。 */
  public get locked(): boolean {
    return this.busy || this.pendingVerification || this.input.target.hasUnconfirmedSave
  }

  /** 清除当前会话的临时提示。 */
  public clearMessage(): void {
    this.messageState.value = ''
    this.noticeState.value = ''
    // 切表只清空普通提示，已确认登记的回读按原范围保留。
    this.resultScope.value = undefined
  }

  /** 解释本次恢复不能执行的原因。 */
  public restoreBlocker(row: DataRow | null | undefined): string {
    if (!row || this.dataIdentity(row) === undefined) return '正式查询未返回可读取的唯一来源主键'
    const selection = this.readSelection()
    if (!selection) return '恢复缺少当前应用、数据库或数据表身份'
    const blocker = this.sourceBlocker(selection)
    if (blocker) return blocker
    const {target} = this.input
    const pending = this.pendingTargetBlocker()
    if (pending) return pending
    if (target.addActionState() !== 'enabled') return '当前无恢复记录新增权限'
    const denied = RESTORE_FIELDS.find(field => target.newRowFieldAccess(field).write !== 'allowed')
    return denied ? `恢复记录字段不可新增：${denied}` : ''
  }

  /** 解释当前撤销条件尚未满足的原因。 */
  public undoBlocker(row: DataRow | null | undefined): string {
    const {target} = this.input
    if (!row || !target.rows.includes(row) || !validIdentity(target.getPkKey(row))) return '恢复记录身份已失效'
    const pending = this.pendingTargetBlocker()
    if (pending) return pending
    if (!visibleKey(target, row, 'data_id')) return '无法确认恢复记录对应的原数据'
    if (target.fieldAccess(row, 'status').read !== 'visible' || row['status'] !== 0) {
      return '未确认登记处于可撤销的已恢复状态'
    }
    const scope = this.readSelection()?.scope
    if (scope?.tableId !== visibleKey(target, row, 'table_id')
      || visibleKey(target, row, 'db_id') !== scope.dbId || visibleKey(target, row, 'sys_id') !== scope.appId) {
      return '恢复记录不属于当前应用、数据库和数据表'
    }
    return target.editActionState(row) === 'enabled' && target.fieldAccess(row, 'status').write === 'allowed'
      ? ''
      : '当前无撤销该恢复记录的权限'
  }

  /** 检查本次目标是否允许发起恢复。 */
  public canRestore(row: DataRow | null | undefined): boolean {
    return !this.locked && this.restoreBlocker(row) === ''
  }

  /** 检查最近一次恢复是否允许撤销。 */
  public canUndo(row: DataRow | null | undefined): boolean {
    return !this.locked && this.undoBlocker(row) === ''
  }

  private get registrationHeld(): RegistrationRead | undefined {
    if (this.pendingVerification || !this.heldReads.value.length) return undefined
    return this.heldReads.value.find(item => this.isCurrentScope(item.scope))
  }

  /** 跟踪原请求及其核验结果。 */
  public verification(): Readonly<{visible: boolean; disabled: boolean; label?: string}> {
    if (this.registrationHeld?.read) {
      return {visible: true, disabled: this.busy, label: '重新读取原登记'}
    }
    return {visible: this.pendingVerification, disabled: this.busy}
  }

  /** 按已确认的目标范围发起恢复。 */
  public async restore(row: DataRow): Promise<void> {
    if (this.registrationHeld) return
    if (this.locked) return
    this.busyState.value = true
    this.clearMessage()
    try {
      this.input.assertOperationCurrent()
      const blocker = this.restoreBlocker(row)
      if (blocker) throw new Error(`无法恢复：${blocker}`)
      const sourceIdentity = this.dataIdentity(row)
      const selection = this.readSelection()
      if (!sourceIdentity || !selection) throw new Error('恢复缺少当前来源身份')
      const {scope} = selection
      const checkRow = this.input.source.captureReadRow(row, [sourceIdentity.field])
      const checkTable = this.input.owners.table.captureReadRow(selection.tableRow, ['tblname', 'dbid'])
      const checkDatabase = this.input.owners.database.captureReadRow(selection.databaseRow, ['conName'])
      const assertSource = () => {
        checkRow()
        checkTable()
        checkDatabase()
        const reason = this.sourceBlocker(selection)
        if (reason) throw Error(reason)
      }
      const assertSelection = this.captureSelection(selection)
      if (!await this.input.confirm('确认恢复该条数据吗？')) return
      this.input.assertOperationCurrent()
      assertSource()
      assertSelection()
      const currentBlocker = this.restoreBlocker(row)
      if (currentBlocker) throw new Error(currentBlocker)
      const created = await this.input.target.addRow({
        data_id: String(sourceIdentity.id), table_id: scope.tableId, db_id: scope.dbId, sys_id: scope.appId,
      })
      const id = this.input.target.getPkKey(created)
      if (id === undefined) throw new Error('恢复记录新增缺少正式行身份')
      const tableName = visibleKey(this.input.owners.table, selection.tableRow, 'tblname')
      const dbId = visibleKey(this.input.owners.database, selection.databaseRow, 'conid')
      if (!tableName || !dbId) throw new Error('恢复缺少当前数据表或数据库名称')
      await this.commit({
        context: {...this.input.target.queryContext},
        fields: {data_id: String(sourceIdentity.id), table_id: scope.tableId, db_id: scope.dbId, sys_id: scope.appId, status: 0},
        id, scope, discard: () => this.input.target.discardPendingChanges([id]), label: '恢复登记',
        business: {dataId: sourceIdentity.id, tableName, dbId, expect: 'present'},
      }, () => {
        assertSource()
        assertSelection()
        const draft = this.input.target.getEditingRow(id)
        if (draft?.['data_id'] !== String(sourceIdentity.id) || draft['table_id'] !== scope.tableId
          || draft['db_id'] !== scope.dbId || draft['sys_id'] !== scope.appId) throw Error('待提交的恢复对象已变化')
      })
    } catch (cause) {
      this.messageState.value = `恢复失败：${toErrorMessage(cause)}`
    } finally {
      this.busyState.value = false
    }
  }

  /** 按原恢复身份申请撤销。 */
  public async undo(row: DataRow): Promise<void> {
    if (this.registrationHeld) return
    if (this.locked) return
    this.busyState.value = true
    this.clearMessage()
    try {
      this.input.assertOperationCurrent()
      const {target} = this.input
      const id = target.rows.includes(row) ? target.getPkKey(row) : undefined
      const selection = this.readSelection()
      const blocker = this.undoBlocker(row)
      if (id === undefined || !selection || blocker) throw new Error(`无法撤销恢复：${blocker || '恢复记录身份已失效'}`)
      const assertOriginal = target.captureReadRow(row, [...new Set([...target.effectivePkFields, ...RESTORE_FIELDS, 'status'])])
      const assertSelection = this.captureSelection(selection)
      if (!await this.input.confirm('撤销恢复后，原数据将重新进入回收站。确认继续吗？')) return
      this.input.assertOperationCurrent()
      assertOriginal()
      assertSelection()
      const currentBlocker = this.undoBlocker(row)
      if (currentBlocker) throw new Error(currentBlocker)
      // 撤销草稿已是 1，派发前另核原查询行和编辑前快照仍为 0。
      const assertQuery = target.captureReadResult()
      const identity = RESTORE_FIELDS.map(field => [field, row[field]] as const)
      const assertRegistration = () => {
        assertQuery()
        const current = target.getEditingRow(id)
        const baseline = target.dirtyTracking.getOriginal(id) ?? row
        if (row['status'] !== 0 || baseline['status'] !== 0 || target.fieldAccess(row, 'status').read !== 'visible') {
          throw Error('原恢复登记状态已变化')
        }
        if (current?.['status'] !== 1) throw Error('待提交的撤销状态已变化')
        if (target.getPkKey(row) !== id || identity.some(([field, value]) =>
          row[field] !== value || current[field] !== value || target.fieldAccess(current, field).read !== 'visible')) {
          throw Error('恢复登记对应的原数据已变化')
        }
      }
      const dataId = row['data_id']
      const tableName = visibleKey(this.input.owners.table, selection.tableRow, 'tblname')
      const dbId = visibleKey(this.input.owners.database, selection.databaseRow, 'conid')
      if (!validIdentity(dataId) || !tableName || !dbId) throw new Error('撤销恢复缺少原业务键或当前表库身份')
      target.updateEditingValue(id, 'status', 1)
      await this.commit({
        context: {...target.queryContext},
        fields: {data_id: row['data_id'], table_id: row['table_id'], db_id: row['db_id'], sys_id: row['sys_id'], status: 1},
        id, scope: selection.scope, discard: () => target.discardPendingChanges([id]), label: '撤销恢复登记',
        business: {dataId, tableName, dbId, expect: 'absent'},
      }, () => {assertRegistration(); assertSelection()})
    } catch (cause) {
      this.messageState.value = `撤销恢复失败：${toErrorMessage(cause)}`
    } finally {
      this.busyState.value = false
    }
  }

  /** 核对原始操作的实际结果，避免重复提交。 */
  public async verify(): Promise<void> {
    const held = this.registrationHeld
    if (!this.busy && held) {
      this.busyState.value = true
      try { await this.readRegistration(held) }
      finally { this.busyState.value = false }
      return
    }
    const pending = this.pendingState.value
    if (!pending || this.busy) return
    this.busyState.value = true
    this.messageState.value = ''
    this.resultScope.value = pending.operation.scope
    try {
      this.input.assertCurrent()
      const {target} = this.input
      const {batchId, operation} = pending
      const dataSet = target.dataSet
      if (!dataSet || target.destroyed || dataSet.saveJournal.batchId !== batchId
        || !target.hasUnconfirmedSaveFor([operation.id])) {
        throw new Error('原保存查询已失效，不能重新派发恢复操作')
      }
      const result = await dataSet.verifySaveJournalAndRead({
        batchId, receiptViews: [target], readbackViews: [], discardNotApplied: true, requireOriginalReceipt: true,
      })
      if (result.settlement === 'confirmed') {
        this.pendingState.value = undefined
        await this.refreshAfterCommit(operation, result.confirmedViewResults?.[0])
      } else if (result.settlement === 'not-applied') {
        this.pendingState.value = undefined
        this.messageState.value = result.draftCleanup === 'discarded'
          ? '原恢复登记未生效，原草稿已撤销' : '原恢复登记未生效，草稿保留'
      } else {
        this.messageState.value = result.verificationError?.message ?? '原保存结果尚未核定'
      }
    } catch (cause) {
      this.messageState.value = toErrorMessage(cause)
    } finally {
      this.busyState.value = false
    }
  }

  private dataIdentity(row: DataRow): Readonly<{field: string; id: string | number}> | undefined {
    const {source} = this.input
    const [field] = source.effectivePkFields
    if (!source.requiresExplicitIdentitySubmission || source.effectivePkFields.length !== 1 || !field
      || !source.rows.includes(row) || source.fieldAccess(row, field).read !== 'visible') return undefined
    const id = source.getPkKey(row)
    if (!validIdentity(id)) return undefined
    return {field, id}
  }

  /** 软删接口按库和表名读取，登记使用目录键，二者须指向同一目标。 */
  private sourceBlocker(selection: RecoverySelection): string {
    const {source, owners: {table, database}} = this.input
    const {tableRow, databaseRow} = selection
    const context = source.queryContext
    const name = tableRow['tblname'], dbName = databaseRow['conName'], dbId = databaseRow['conid']
    if (!visibleKey(table, tableRow, 'tblname') || !visibleKey(database, databaseRow, 'conName')
      || !visibleKey(table, tableRow, 'dbid') || tableRow['dbid'] !== dbId
      || context['table'] !== name || context['dbname'] !== dbName || context['dbid'] !== dbId) {
      return '软删除来源与当前数据库或数据表不一致'
    }
    const ambiguous = table.rows.some(item => item !== tableRow
      && table.fieldAccess(item, 'tblname').read === 'visible' && item['tblname'] === name
      && (table.fieldAccess(item, 'dbid').read !== 'visible' || item['dbid'] === dbId))
    return ambiguous ? '当前目录有同库同名表，无法确认软删除来源' : ''
  }

  private readSelection(): RecoverySelection | undefined {
    const {table, database, application} = this.input.owners
    const tableRow = table.currentRow, databaseRow = database.currentRow, applicationRow = application.currentRow
    if (!tableRow || !databaseRow || !applicationRow) return undefined
    const tableId = visibleKey(table, tableRow, 'rowid')
    const dbId = visibleKey(database, databaseRow, 'conid')
    const appId = visibleKey(application, applicationRow, 'rowid')
    return tableId && dbId && appId ? {scope: {tableId, dbId, appId}, tableRow, databaseRow, applicationRow} : undefined
  }

  private captureSelection(selection: RecoverySelection): () => void {
    const {table, database, application} = this.input.owners
    const checks = [
      table.captureReadRow(selection.tableRow, ['rowid']),
      database.captureReadRow(selection.databaseRow, ['conid']),
      application.captureReadRow(selection.applicationRow, ['rowid']),
    ]
    return () => {
      if (table.currentRow !== selection.tableRow || database.currentRow !== selection.databaseRow
        || application.currentRow !== selection.applicationRow) throw new Error('恢复对象已变化，请重新选择')
      for (const check of checks) check()
    }
  }

  private isCurrentScope(scope: RecoveryScope): boolean {
    if (!this.input.isCurrentTable(scope.tableId)) return false
    const selected = this.readSelection()?.scope
    return selected?.tableId === scope.tableId && selected.dbId === scope.dbId && selected.appId === scope.appId
  }

  private pendingTargetBlocker(): string {
    const {target} = this.input
    if (this.registrationHeld) return '请先重新读取原登记'
    if (target.hasUnconfirmedSave || target.mutating || target.hasPendingSavedRowPermissions
      || target.hasEditingChanges() || target.dirtyTracking.hasPendingChanges()) {
      return '原恢复记录提交仍待处理'
    }
    return ''
  }

  private async commit(operation: RecoveryCommit, assertOrigin: () => void): Promise<void> {
    const {target} = this.input
    const dataSet = target.dataSet
    const previousBatch = dataSet?.saveJournal.batchId
    let receipt: DataSetSaveChangesViewResult | undefined
    let followUpError: Error | undefined
    try {
      this.input.assertOperationCurrent()
      if (!this.isCurrentScope(operation.scope)) throw new Error('恢复对象已变化，请重新选择')
      if (!dataSet) throw new Error('恢复记录视图缺少DataSet')
      const table = target.dataTable
      if (!table || dispatchChecks.has(target)) throw Error('无法接管本次恢复登记提交')
      table.bindFormalSaveGuard(captureRecoveryDispatch)
      dispatchChecks.set(target, () => {
        this.input.assertOperationCurrent()
        assertOrigin()
        if (!this.isCurrentScope(operation.scope)) throw Error('恢复对象已变化，请重新选择')
      })
      try {
        const result = await dataSet.saveRecord(target, operation.id)
        receipt = result.viewResults[0]
        followUpError = result.followUpError
      } finally {
        dispatchChecks.delete(target)
      }
    } catch (cause) {
      this.resultScope.value = operation.scope
      const journal = dataSet?.saveJournal
      const original = journal?.views[0]
      if (journal?.batchId && journal.batchId !== previousBatch && journal.views.length === 1
        && original?.tableName === target.tableName && original.viewId === target.viewId
        && original.state === 'unknown' && original.ids.length === 1 && original.ids[0] === operation.id) {
        this.pendingState.value = {batchId: journal.batchId, operation}
        this.messageState.value = toErrorMessage(cause)
        return
      } else if (!target.destroyed && !target.hasUnconfirmedSaveFor([operation.id])) {
        operation.discard()
      }
      throw cause
    }
    await this.refreshAfterCommit(operation, receipt, followUpError)
  }

  private async readRegistration(item: RegistrationRead): Promise<void> {
    const {scope, read, business} = item
    const others = this.heldReads.value.filter(entry => entry.scope !== scope)
    const owners = Object.values(this.input.owners)
    let changed = false
    let registrationRead = false
    const invalidate = () => { changed = true }
    const assertCurrent = () => {
      this.input.assertCurrent()
      if (changed || !this.isCurrentScope(scope)) throw Error('原登记范围已变化')
    }
    for (const view of owners) view.events.on('currentRowChanged', invalidate)
    try {
      if (!read) throw Error('原登记回执缺少唯一正式键，请核实原回执')
      await read(assertCurrent)
      registrationRead = true
      await business(assertCurrent)
      assertCurrent()
      this.heldReads.value = others
    } catch (cause) {
      const prefix = registrationRead ? '登记已确认，原业务行回读失败' : '登记已确认，原登记回读失败'
      const error = this.isCurrentScope(scope) ? `${prefix}：${toErrorMessage(cause)}` : '登记已确认，请在原范围重新读取原登记'
      this.heldReads.value = [...others, {...item, error}]
    } finally {
      for (const view of owners) view.events.off('currentRowChanged', invalidate)
    }
  }

  private async refreshAfterCommit(operation: RecoveryCommit, receipt?: Readonly<DataSetSaveChangesViewResult>, followUpError?: Error): Promise<void> {
    const notice = `${operation.label}已确认`
    this.resultScope.value = operation.scope
    this.noticeState.value = notice
    await this.readRegistration({
      scope: operation.scope, notice, error: '',
      read: registrationReader(this.input.target, operation, receipt),
      business: businessRowReader(this.input.business, operation.business),
    })
    if (!this.isCurrentScope(operation.scope)) return
    const lists = [['待恢复数据', this.input.source], ['已恢复数据', this.input.target]] as const
    const diagnostics = await Promise.all(lists.map(async ([label, view]) => {
      if (!this.isCurrentScope(operation.scope)) return undefined
      try {
        const result = await view.requestRefresh({defer: false})
        if (result.refreshStatus === 'read') return undefined
        return `${label}（${result.message ?? '列表未完成读取'}）`
      } catch (cause) {
        return `${label}（${toErrorMessage(cause)}）`
      }
    }))
    if (!this.isCurrentScope(operation.scope)) {
      this.noticeState.value = ''
      return
    }
    const failures = diagnostics.filter(message => message !== undefined)
    const issues: string[] = []
    if (failures.length) issues.push(`列表回读失败：${failures.join('、')}`)
    if (followUpError) issues.push(`后续处理失败：${followUpError.message}`)
    if (issues.length) this.messageState.value = `恢复记录已确认，${issues.join('。')}`
  }
}
