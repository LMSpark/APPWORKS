/**
 * @module app:views/features/application/enterprise-app-auth-application/ui/app-auth-review
 * 职责：承接单次 C06D 审核工具的原记录选择、按键读回、审核决定和撤销未提交意见。
 * 边界：列表只提供展示和原行读取证明，查询审核详情、编辑和提交全部沿独立审核 DataView。
 * AI用途：接入审核规则回调时复用这一能力，保持原记录、会话与操作结果的归属。
 */
import {ref, shallowRef, toRaw} from 'vue'
import {isDataRow, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {canWriteAppAuthStatus, captureAppAuthAuthentication, capturePendingAppAuthReceipt, commitAppAuthRecord, formatRequestedAt, readAppAuthRelation,
  readAppAuthSession, verifyAppAuthOriginalReceipt, type ConfirmedAppAuthDecision,
  type PendingAppAuthReceipt} from '../model/enterprise-app-auth-application-model'

/** Single-call bindings supplied by the native review entry after it resolves both formal views. */
type ReviewOptions = {
  /** Original list view for finding the selected request and retaining its read proof. */
  list: DataView
  /** Record-scoped view for reading the formal request and saving authorized decision fields. */
  audit: DataView
  /** Confirm that this review tool still belongs to the authorized page invocation. */
  isCurrent: () => boolean
  /** Continue from the confirmed original audit row into the independent result read. */
  onConfirmed: (decision: ConfirmedAppAuthDecision) => void
}
type ReviewRecord = {
  id: string | number
  publisher: string
  target: Pick<ConfirmedAppAuthDecision, 'appId' | 'targetEnterpriseId' | 'targetEntShortName'>
  listRow: DataRow
  assertList: () => void
  read?: {row: DataRow; assertCurrent: () => void; editComment: boolean; originalComment: unknown; disconnect: () => void}
}

const pendingScopeFields = ['auth_status', 'source_ent', 'request_type'] as const
const targetFields = ['enterprise_id', 'ent_shortname', 'app_id'] as const
const reviewFields = [...pendingScopeFields, ...targetFields] as const
const observableDetails = ['requested_at', 'review_comment'] as const

function readableDetails(view: DataView, row: DataRow) {
  return observableDetails.filter(field => view.fieldAccess(row, field).read === 'visible')
}

function isPendingRequest(view: DataView, row: DataRow, publisher: unknown): publisher is string {
  return typeof publisher === 'string' && publisher !== ''
    && pendingScopeFields.every(field => view.fieldAccess(row, field).read === 'visible')
    && row['auth_status'] === 'PENDING' && row['source_ent'] === publisher && row['request_type'] === 'REQUEST'
}

/** Preserve the original list and audit query proofs through the user's review decision. */
export function createAppAuthReview({list, audit, isCurrent, onConfirmed}: ReviewOptions) {
  const active = shallowRef<ReviewRecord>()
  const pendingReceipt = shallowRef<PendingAppAuthReceipt & Readonly<{decision: ConfirmedAppAuthDecision}>>()
  const loading = ref(false), ready = ref(false), busy = ref(false), error = ref('')

  const canAudit = (row: unknown) => !pendingReceipt.value && isDataRow(row) && listAccess(toRaw(row))
  const listAccess = (row: DataRow) => list.fieldAccess(row, 'auth_status').write === 'allowed'
    && isPendingRequest(list, row, list.queryContext['entShortName'])
  const owns = (record: ReviewRecord) => isCurrent() && active.value === record

  function originalComment(): string {
    const record = active.value, read = record?.read
    if (!record || !read || !owns(record) || !ready.value || audit.fieldAccess(read.row, 'review_comment').read !== 'visible') return ''
    try {read.assertCurrent()} catch {return ''}
    const value = read.row['review_comment']
    return typeof value === 'string' && value.trim() ? value : '-'
  }

  async function open(row: unknown): Promise<void> {
    if (active.value || pendingReceipt.value || busy.value || !isCurrent() || !isDataRow(row)) return
    error.value = ''
    const original = toRaw(row)
    const id = list.getPkKey(original)
    let record: ReviewRecord | undefined
    try {
      if (id === undefined || id === '') throw new Error('缺少申请记录')
      const publisher = list.queryContext['entShortName']
      if (!isPendingRequest(list, original, publisher) || list.fieldAccess(original, 'auth_status').write !== 'allowed') {
        throw new Error('无权审核该申请')
      }
      const targetEnterpriseId = original['enterprise_id'], targetEntShortName = original['ent_shortname'], appId = original['app_id']
      if (typeof targetEnterpriseId !== 'string' || !targetEnterpriseId.trim()
        || typeof targetEntShortName !== 'string' || !targetEntShortName.trim() || typeof appId !== 'string' || !appId.trim()) {
        throw new Error('无法确认原申请企业和应用')
      }
      const listDetails = readableDetails(list, original)
      record = {id, publisher, target: {targetEnterpriseId, targetEntShortName, appId}, listRow: original,
        assertList: list.captureReadRow(original, [list.primaryKey, ...reviewFields, ...listDetails])}
      active.value = record
      loading.value = true
      if (audit.hasEditingChanges() || audit.dirtyTracking.hasPendingChanges() || audit.hasUnconfirmedSave) {
        throw new Error('上一次审核尚未提交或取消')
      }
      audit.queryContext = {...audit.queryContext, recordId: String(id), entShortName: publisher}
      const result = await audit.requestRefresh({defer: false})
      if (!owns(record)) return
      record.assertList()
      if (audit.loadingError) throw audit.loadingError
      const auditRow = audit.rows.length === 1 ? audit.rows[0] : undefined
      if (!result.success || result.refreshStatus !== 'read' || !auditRow || audit.countReported !== true || audit.total !== 1
        || audit.nextPageAvailable === true || audit.getPkKey(auditRow) !== id || !isPendingRequest(audit, auditRow, publisher)) {
        throw new Error('未读取到当前待审范围内唯一可读的原申请记录')
      }
      if (!canWriteAppAuthStatus(audit, auditRow)) throw new Error('无权审核该申请')
      const auditDetails = readableDetails(audit, auditRow)
      const assertAudit = audit.captureReadRow(auditRow, [audit.primaryKey, ...reviewFields, ...auditDetails])
      if (targetFields.some(field => original[field] !== auditRow[field])
        || listDetails.some(field => auditDetails.includes(field) && !Object.is(original[field], auditRow[field]))) {
        throw new Error('申请内容已变化，请关闭窗口后重新审核')
      }
      const editComment = audit.fieldAccess(auditRow, 'review_comment').write === 'allowed'
        && auditDetails.includes('review_comment')
      const selected = record
      const assertCurrent = () => {
        assertAudit()
        if (audit.currentRow !== auditRow) throw Error('原审核行已变化，请关闭窗口后重新审核')
      }
      audit.setCurrentRow(auditRow)
      selected.assertList()
      assertCurrent()
      const invalidate = () => {
        if (!owns(selected) || !ready.value || busy.value || audit.hasUnconfirmedSave) return
        try {selected.assertList(); assertCurrent()} catch (cause) {
          ready.value = false
          error.value = cause instanceof Error ? cause.message : String(cause)
        }
      }
      for (const view of [list, audit]) {
        view.events.on('requestStateChanged', invalidate)
        view.events.on('configChanged', invalidate)
      }
      audit.events.on('currentRowChanged', invalidate)
      selected.read = {row: auditRow, assertCurrent, editComment, originalComment: editComment ? auditRow['review_comment'] : undefined,
        disconnect() {
          for (const view of [list, audit]) {
            view.events.off('requestStateChanged', invalidate)
            view.events.off('configChanged', invalidate)
          }
          audit.events.off('currentRowChanged', invalidate)
        }}
      if (editComment) audit.updateEditingValue(id, 'review_comment', '')
      ready.value = true
    } catch (cause) {
      if (isCurrent() && (!record || owns(record))) error.value = `申请读取失败：${cause instanceof Error ? cause.message : String(cause)}`
    } finally {
      if (record && owns(record)) loading.value = false
    }
  }

  async function decide(status: unknown): Promise<void> {
    const record = active.value, read = record?.read
    if (!record || !read || !owns(record) || !ready.value || busy.value || audit.hasUnconfirmedSave) return
    if (status !== 'INITIALIZING' && status !== 'REJECTED') return
    busy.value = true
    error.value = ''
    const authenticationIsCurrent = captureAppAuthAuthentication()
    let submitted: ConfirmedAppAuthDecision | undefined
    try {
      const assertLocalReview = () => {
        record.assertList()
        read.assertCurrent()
        if (!listAccess(record.listRow) || !isPendingRequest(audit, read.row, record.publisher) || !canWriteAppAuthStatus(audit, read.row)) {
          throw new Error('无权审核该申请')
        }
      }
      assertLocalReview()
      const {entShortName, userId} = readAppAuthSession()
      if (entShortName !== record.publisher) throw Error('原审核来源范围已失效')
      const assertDecisionOwner = () => {
        const actor = readAppAuthSession()
        if (!owns(record) || !authenticationIsCurrent() || actor.userId !== userId || actor.entShortName !== entShortName) {
          throw Error('原审核会话或办理范围已失效')
        }
      }
      const draft = read.editComment ? audit.getEditingRow(record.id)?.['review_comment'] : undefined
      const comment = status === 'REJECTED' && typeof draft === 'string' ? draft.trim() : ''
      const nextComment = comment || read.originalComment
      const writesComment = read.editComment && !Object.is(nextComment, read.originalComment)
      const details = readableDetails(audit, read.row)
      await readAppAuthRelation(audit, {queryContext: {...audit.queryContext}, target: {id: record.id, fields: {
        source_ent: record.publisher, request_type: 'REQUEST', enterprise_id: record.target.targetEnterpriseId,
        ent_shortname: record.target.targetEntShortName, app_id: record.target.appId,
      }}}, ({view, row, status: currentStatus}) => {
        if (currentStatus !== 'PENDING' || !canWriteAppAuthStatus(view, row)) throw Error('原申请已退出待审或当前人不能办理')
        if (details.length > 0) view.captureReadRow(row, details)()
        if (details.some(field => !Object.is(read.row[field], row[field]))) throw Error('申请内容已变化，请关闭窗口后重新审核')
        if (writesComment && view.fieldAccess(row, 'review_comment').write !== 'allowed') throw Error('无权修改审核意见')
      }).catch(cause => {throw Error(`原待审关系复核失败：${cause instanceof Error ? cause.message : String(cause)}`)})
      if (!owns(record)) return
      assertDecisionOwner()
      assertLocalReview()
      const assertAuditQuery = audit.captureReadResult()
      if (read.editComment) {
        if (audit.fieldAccess(read.row, 'review_comment').write !== 'allowed') throw new Error('无权修改审核意见')
        if (!Object.is(audit.getEditingRow(record.id)?.['review_comment'], draft)) throw Error('审核意见已变化，请确认后重新提交')
        audit.updateEditingValue(record.id, 'review_comment', nextComment)
      }
      audit.updateEditingValue(record.id, 'auth_status', status)
      audit.updateEditingValue(record.id, 'operator', userId)
      submitted = {...record.target, entShortName, userId, relationId: record.id, authenticationIsCurrent,
        decision: status === 'INITIALIZING' ? 'approve' : 'reject'}
      const result = await commitAppAuthRecord(audit, record.id, () => {
        assertDecisionOwner()
        record.assertList()
        assertAuditQuery()
        if (!audit.currentRow || audit.getPkKey(audit.currentRow) !== record.id) throw Error('原审核行已变化')
      })
      if (!owns(record) || !authenticationIsCurrent()) return
      if (result.viewResults[0]?.savedCount !== 1) throw Error('审核未返回原行更新的确认回执')
      complete(submitted)
    } catch (cause) {
      if (owns(record)) {
        const pending = submitted && capturePendingAppAuthReceipt(audit, submitted.relationId, authenticationIsCurrent)
        if (pending && submitted) pendingReceipt.value = {...pending, decision: submitted}
        error.value = cause instanceof Error ? cause.message : String(cause)
      }
    } finally {
      busy.value = false
    }
  }

  function complete(decision: ConfirmedAppAuthDecision): void {
    reset()
    onConfirmed(decision)
    void list.refresh()
  }

  async function verifyOriginalReceipt(): Promise<void> {
    const pending = pendingReceipt.value
    if (!pending || busy.value || !isCurrent()) return
    const current = () => isCurrent() && pendingReceipt.value === pending && pending.view === audit
    busy.value = true
    try {
      const result = await verifyAppAuthOriginalReceipt(pending, current, '审核')
      if (!result || !current() || !pending.authenticationIsCurrent()) return
      if (result.state === 'unknown') {
        error.value = result.message
        return
      }
      pendingReceipt.value = undefined
      if (result.state === 'applied') complete(pending.decision)
      else {
        ready.value = false
        error.value = '原审核未生效，请重新核对记录'
      }
    } catch (cause) {
      if (current()) error.value = cause instanceof Error ? cause.message : String(cause)
    } finally {
      busy.value = false
    }
  }

  function reset(): void {
    active.value?.read?.disconnect()
    active.value = undefined
    ready.value = false
    loading.value = false
    error.value = ''
  }

  function close(): void {
    const record = active.value
    if (!record || !owns(record) || busy.value) return
    if (record.read && !audit.hasUnconfirmedSaveFor([record.id])) audit.discardPendingChanges([record.id])
    const pendingError = pendingReceipt.value ? error.value : ''
    reset()
    error.value = pendingError
    void list.refresh()
  }

  return {formatRequestedAt, originalComment, canAudit, open, close, decide, verifyOriginalReceipt, state: () => ({
    recordId: active.value?.id, ready: ready.value, loading: loading.value, busy: busy.value,
    commentEditable: active.value?.read?.editComment === true, error: error.value, unconfirmed: audit.hasUnconfirmedSave,
    verifyReceipt: pendingReceipt.value !== undefined,
  })}
}
