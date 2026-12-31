/**
 * @module app:views/features/application/enterprise-app-auth-application/ui/app-auth-review
 * 职责：承接单次 C06D 审核工具的原记录选择、按键读回、审核决定和撤销未提交意见。
 * 边界：列表只提供展示和原行读取证明，查询审核详情、编辑和提交全部沿独立审核 DataView。
 * AI用途：接入审核规则回调时复用这一能力，保持原记录、会话与操作结果的归属。
 */
import {createAppAuthListRefresh} from './app-auth-list-refresh'
import {ref, shallowRef, toRaw} from 'vue'
import {isDataRow, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {isAppAuthRelationId, isAppAuthTextKey} from '@/platform-adapters/resources/system/application-authorization/authorization-identity'
import {type captureAppAuthSession, assertAppAuthUpdate, commitAppAuthRecord, formatRequestedAt, readAppAuthRelation, captureAppAuthReceipt, type PendingAppAuthReceipt,
  type AppAuthReviewDecision, type AppAuthWriteStatus, type ConfirmedAppAuthDecision} from '../model/enterprise-app-auth-application-model'

/** Single-call bindings supplied by the native review entry after it resolves both formal views. */
type ReviewOptions = {
  /** Original list view for finding the selected request and retaining its read proof. */
  list: DataView
  /** 审核必须沿列表装配时的原登录办理。 */
  originalActor: typeof captureAppAuthSession
  /** Record-scoped view for reading the formal request and saving authorized decision fields. */
  audit: DataView
  /** Confirm that this review tool still belongs to the authorized page invocation. */
  isCurrent: () => boolean
  /** 首次派发前核实原列表和办理视图，不干预已发决定的原次核验。 */
  hasOriginalViews: () => boolean
  /** Continue from the confirmed original audit row into the independent result read. */
  onConfirmed: (decision: ConfirmedAppAuthDecision) => void
}
type ReviewRecord = {
  actor: ReturnType<typeof captureAppAuthSession>
  id: string | number
  publisher: string
  target: Pick<ConfirmedAppAuthDecision, 'appId' | 'targetEnterpriseId' | 'targetEntShortName'>
  listRow: DataRow
  /** 本次原列表实际可读的申请内容，只用于与后续可读原值核对。 */
  readonly listDetails: readonly ReviewDetail[]
  assertList: () => void
  read?: {row: DataRow; assertCurrent: () => void; editComment: boolean; originalComment: unknown; disconnect: () => void}
}

function writeStatusForDecision(decision: AppAuthReviewDecision): AppAuthWriteStatus {
  switch (decision) {
    case 'approve': return 'APPROVED'
    case 'reject': return 'REJECTED'
  }
}

const pendingScopeFields = ['auth_status', 'source_ent', 'request_type'] as const
const targetFields = ['enterprise_id', 'ent_shortname', 'app_id'] as const
const reviewFields = [...pendingScopeFields, ...targetFields] as const
const observableDetails = ['requested_at', 'review_comment'] as const
type ReviewDetail = typeof observableDetails[number]

function readableDetails(view: DataView, row: DataRow) {
  return observableDetails.filter(field => view.fieldAccess(row, field).read === 'visible')
}

function isPendingRequest(view: DataView, row: DataRow, publisher: unknown): publisher is string {
  return typeof publisher === 'string' && publisher !== ''
    && pendingScopeFields.every(field => view.fieldAccess(row, field).read === 'visible')
    && row['auth_status'] === 'PENDING' && row['source_ent'] === publisher && row['request_type'] === 'REQUEST'
}

/** Preserve the original list and audit query proofs through the user's review decision. */
export function createAppAuthReview({list, audit, isCurrent, hasOriginalViews, originalActor, onConfirmed}: ReviewOptions) {
  const reload = createAppAuthListRefresh()
  const active = shallowRef<ReviewRecord>()
  const loading = ref(false), ready = ref(false), busy = ref(false), error = ref('')
  /** 回执未知的原审核决定，只用于核验确认后沿原成功路径呈现。 */
  let unconfirmedDecision: PendingAppAuthReceipt<ConfirmedAppAuthDecision> | undefined

  const canAudit = (row: unknown) => isDataRow(row) && listAccess(toRaw(row))
  const listAccess = (row: DataRow) => !reload.blocked.value && list.fieldAccess(row, 'auth_status').write === 'allowed'
    && isPendingRequest(list, row, list.queryContext['entShortName'])
  const canWriteDecision = (view: DataView, row: DataRow) => view.fieldAccess(row, 'auth_status').write === 'allowed'
    && view.fieldAccess(row, 'operator').write === 'allowed'
  const owns = (record: ReviewRecord) => isCurrent() && active.value === record

  function originalComment(): string {
    const record = active.value, read = record?.read
    if (!record || !read || !owns(record) || !ready.value || audit.fieldAccess(read.row, 'review_comment').read !== 'visible') return ''
    try {read.assertCurrent()} catch {return ''}
    const value = read.row['review_comment']
    return typeof value === 'string' && value.trim() ? value : '-'
  }

  async function open(row: unknown): Promise<void> {
    if (reload.blocked.value || active.value || !isCurrent() || !isDataRow(row)) return
    error.value = ''
    const original = toRaw(row)
    const id = list.getPkKey(original)
    let record: ReviewRecord | undefined
    try {
      if (!isAppAuthRelationId(id) || original['id'] !== id) throw new Error('缺少申请记录')
      const publisher = list.queryContext['entShortName']
      if (!isPendingRequest(list, original, publisher) || list.fieldAccess(original, 'auth_status').write !== 'allowed') {
        throw new Error('无权审核该申请')
      }
      const targetEnterpriseId = original['enterprise_id'], targetEntShortName = original['ent_shortname'], appId = original['app_id']
      if (!isAppAuthTextKey(targetEnterpriseId) || !isAppAuthTextKey(targetEntShortName) || !isAppAuthTextKey(appId)) {
        throw new Error('无法确认原申请企业和应用')
      }
      const listDetails = readableDetails(list, original)
      const actor = originalActor()
      if (actor.entShortName !== publisher) throw Error('原审核来源范围已失效')
      const assertRead = list.captureReadRow(original, [list.primaryKey, ...reviewFields, ...listDetails])
      const assertList = () => {
        const matches = list.rows.filter(item => list.getPkKey(item) === id)
        if (!hasOriginalViews() || matches.length !== 1 || toRaw(matches[0]) !== original) {
          throw Error('原审核记录已变化，请关闭窗口后重新审核')
        }
        assertRead()
      }
      assertList()
      record = {id, publisher, actor, target: {targetEnterpriseId, targetEntShortName, appId}, listRow: original,
        listDetails, assertList}
      active.value = record
      loading.value = true
      if (audit.hasEditingChanges() || audit.dirtyTracking.hasPendingChanges() || audit.hasUnconfirmedSave) {
        throw new Error('上一次审核尚未提交或取消')
      }
      audit.queryContext = {...audit.queryContext, recordId: id, entShortName: publisher}
      const result = await audit.requestRefresh({defer: false})
      if (!owns(record)) return
      if (!actor.authenticationIsCurrent()) throw Error('原审核会话已失效')
      record.assertList()
      if (audit.loadingError) throw audit.loadingError
      const auditRow = audit.rows.length === 1 ? audit.rows[0] : undefined
      if (!result.success || result.refreshStatus !== 'read' || !auditRow || !audit.isCompleteResult(1)
        || audit.getPkKey(auditRow) !== id || auditRow['id'] !== id || !isPendingRequest(audit, auditRow, publisher)) {
        throw new Error('未读取到当前待审范围内唯一可读的原申请记录')
      }
      if (!canWriteDecision(audit, auditRow)) throw new Error('无权审核该申请')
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

  async function decide(decision: AppAuthReviewDecision): Promise<void> {
    const record = active.value, read = record?.read
    if (!record || !read || !owns(record) || !ready.value || busy.value || audit.hasUnconfirmedSave) return
    const status = writeStatusForDecision(decision)
    busy.value = true
    error.value = ''
    try {
      const assertLocalReview = () => {
        if (!record.actor.authenticationIsCurrent()) throw Error('原审核会话已失效')
        record.assertList()
        read.assertCurrent()
        if (!listAccess(record.listRow) || !isPendingRequest(audit, read.row, record.publisher) || !canWriteDecision(audit, read.row)) {
          throw new Error('无权审核该申请')
        }
      }
      assertLocalReview()
      const {entShortName, userId, authenticationIsCurrent} = record.actor
      if (entShortName !== record.publisher) throw Error('原审核来源范围已失效')
      const draft = read.editComment ? audit.getEditingRow(record.id)?.['review_comment'] : undefined
      const comment = decision === 'reject' && typeof draft === 'string' ? draft.trim() : ''
      const nextComment = comment || read.originalComment
      const writesComment = read.editComment && !Object.is(nextComment, read.originalComment)
      const details = readableDetails(audit, read.row)
      const requestedAt = details.includes('requested_at') ? read.row['requested_at'] : undefined
      await readAppAuthRelation(audit, {queryContext: {...audit.queryContext}, target: {id: record.id, fields: {
        source_ent: record.publisher, request_type: 'REQUEST', enterprise_id: record.target.targetEnterpriseId,
        ent_shortname: record.target.targetEntShortName, app_id: record.target.appId,
      }}}, ({view, row, status: currentStatus}) => {
        if (currentStatus !== 'PENDING' || !canWriteDecision(view, row)) throw Error('原申请已退出待审或当前人不能办理')
        // 审核详情可能临时隐藏原列表可见的字段。末次查询重新可读时仍须与原列表对照。
        const recovered = record.listDetails.filter(field =>
          !details.includes(field) && view.fieldAccess(row, field).read === 'visible')
        const compared = [...details, ...recovered]
        if (compared.length) view.captureReadRow(row, compared)()
        if (details.some(field => !Object.is(read.row[field], row[field]))
          || recovered.some(field => !Object.is(record.listRow[field], row[field]))) {
          throw Error('申请内容已变化，请关闭窗口后重新审核')
        }
        if (writesComment && view.fieldAccess(row, 'review_comment').write !== 'allowed') throw Error('无权修改审核意见')
      }).catch(cause => {throw Error(`原待审关系复核失败：${cause instanceof Error ? cause.message : String(cause)}`)})
      if (!owns(record)) return
      assertLocalReview()
      const assertQuery = audit.captureReadResult()
      if (read.editComment) {
        if (audit.fieldAccess(read.row, 'review_comment').write !== 'allowed') throw new Error('无权修改审核意见')
        if (!Object.is(audit.getEditingRow(record.id)?.['review_comment'], draft)) throw Error('审核意见已变化，请确认后重新提交')
        audit.updateEditingValue(record.id, 'review_comment', nextComment)
      }
      audit.updateEditingValue(record.id, 'auth_status', status)
      audit.updateEditingValue(record.id, 'operator', userId)
      const confirmed: ConfirmedAppAuthDecision = {...record.target, entShortName, userId, authenticationIsCurrent, relationId: record.id,
        decision, requestedAt: typeof requestedAt === 'string' && requestedAt.trim() ? requestedAt : null,
        ...(writesComment ? {submittedComment: comment} : {})}
      const result = await commitAppAuthRecord(audit, record.id, () => {
        if (!owns(record) || !authenticationIsCurrent()) throw Error('原审核会话已失效')
        record.assertList()
        assertQuery()
        assertAppAuthUpdate(audit, record.id, {auth_status: status, operator: userId, ...(writesComment ? {review_comment: comment} : {})})
        if (!audit.currentRow || audit.getPkKey(audit.currentRow) !== record.id || audit.currentRow['id'] !== record.id) throw Error('原审核行已变化')
      }).catch((cause: unknown) => {
        if (audit.hasUnconfirmedSaveFor([record.id])) unconfirmedDecision = captureAppAuthReceipt(audit, record.id, confirmed)
        throw cause
      })
      if (!owns(record) || !authenticationIsCurrent()) return
      if (result.viewResults[0]?.savedCount !== 1) throw Error('审核未返回原行更新的确认回执')
      reset()
      onConfirmed(confirmed)
      await reload.refresh(list, '审核决定保存已确认', () => isCurrent() && authenticationIsCurrent())
    } catch (cause) {
      if (!owns(record)) return
      error.value = cause instanceof Error ? cause.message : String(cause)
      // 提交期间暂停了失效监听。明确失败后重核原查询，未知提交仍走原批次核验。
      if (!audit.hasUnconfirmedSaveFor([record.id])) {
        try {record.assertList(); read.assertCurrent()} catch {
          ready.value = false
          const hint = '原审核记录已变化，请关闭窗口后重新审核'
          if (!error.value.includes(hint)) error.value += `。${hint}`
        }
      }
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
    reset()
    if (record.actor.authenticationIsCurrent()) {
      void reload.refresh(list, '审核窗口已关闭', () => isCurrent() && record.actor.authenticationIsCurrent())
    }
  }

  /** 回执未知时只核验原审核批次；已应用呈现原决定结果，明确未应用可重新审核。 */
  async function verifyOriginalReceipt(): Promise<void> {
    if (!isCurrent() || busy.value || !audit.hasUnconfirmedSave) return
    busy.value = true
    error.value = ''
    try {
      const pending = unconfirmedDecision
      if (!pending) throw Error('缺少原审核提交，请核对原请求，不要重复操作')
      const decision = pending.target
      if (!decision.authenticationIsCurrent()) throw Error('原审核会话已失效')
      const outcome = await pending.verify(audit)
      if (!isCurrent() || !decision.authenticationIsCurrent()) return
      if (outcome.state === 'draft-pending') {
        error.value = outcome.message
        return
      }
      if (outcome.state === 'unknown') {
        error.value = `原审核仍未确认：${outcome.message}`
        return
      }
      unconfirmedDecision = undefined
      reset()
      if (outcome.state === 'not-applied') error.value = '原审核提交未生效，可重新审核'
      else if (decision.relationId === outcome.id) onConfirmed(decision)
      await reload.refresh(list, outcome.state === 'applied' ? '审核决定保存已确认' : '原审核未生效',
        () => isCurrent() && decision.authenticationIsCurrent())
    } catch (cause) {
      if (isCurrent()) error.value = cause instanceof Error ? cause.message : String(cause)
    } finally {
      busy.value = false
    }
  }

  return {formatRequestedAt, originalComment, canAudit, open, close, approve: () => decide('approve'), reject: () => decide('reject'), verifyOriginalReceipt, state: () => ({
    recordId: active.value?.id, ready: ready.value, loading: loading.value, busy: busy.value,
    commentEditable: active.value?.read?.editComment === true, error: reload.message.value || error.value, unconfirmed: audit.hasUnconfirmedSave,
    verifyReceipt: audit.hasUnconfirmedSave,
  })}
}
