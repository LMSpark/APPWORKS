/**
 * @module app:views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model
 * 职责：企业应用授权三页共用的正式场景身份、会话参数、申请时间呈现及单条记录提交。
 * 边界：申请方核对企业主键与简称，审核方核对原目标企业，实际操作受原视图权限约束。
 * AI用途：按原申请键和发起企业回读，同一用户切换企业后必须终止原操作。
 */
import type {PageServiceCapability} from '@spark-appworks/spark-component'
import type {DataSetSaveChangesResult, DataSetSaveChangesViewResult, DataSetSaveJournal, DataSetSaveJournalView, DataView} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {requireCurrentEnterpriseId} from '@/platform-adapters/tenant/enterprise-identity'
import {isAppAuthRelationId, isAppAuthTextKey} from '@/platform-adapters/resources/system/application-authorization/authorization-identity'
import {matchesAuthorizationChange, saveAuthorizationRelation} from '@/platform-adapters/resources/system/application-authorization/authorization-relation-save'

export const APP_AUTH_SCENARIOS = {
  myRequests: '47DA54EA853C8780976D43CF2369B096',
  apply: '02215DFBCA2079FBC076CEF7D91FBF6E',
  review: 'C06D41607B6258106F35A0A319B71804',
} as const

/** 审核调用方提交的命令，不等同于初始化阶段的关系状态。 */
export type AppAuthReviewDecision = 'approve' | 'reject'

/** 应用授权关系当前允许由前端办理写入的正式状态值。 */
export type AppAuthWriteStatus = 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'PENDING'

/** 已确认的一次新增提交。关系键缺失时，由页面呈现已确认且无法精确读取。 */
export type ConfirmedAppAuthSubmission = Readonly<{
  /** 明确指定请求关联的应用身份，独立于企业身份。 */
  appId: string
  /** 申请企业的展示简称，核对关系仍使用正式身份。 */
  entShortName: string
  /** 定位相关用户的正式身份，不能据此推导权限。 */
  userId: string
  /** 原办理登录的存活检查，仅随本次运行实例传递。 */
  authenticationIsCurrent: () => boolean
  /** 在所属范围内关联原关系记录的标识。 */
  relationId?: string | number
}>

/** 已收到原审核行的更新回执。查询范围为办理来源，目标企业继续按原值核对。 */
export type ConfirmedAppAuthDecision = ConfirmedAppAuthSubmission & Readonly<{
  /** 在所属范围内关联原关系记录的标识。 */
  relationId: string | number
  /** 本次申请所对应的审批决定。 */
  decision: AppAuthReviewDecision
  /** 仅本次实际写入的拒绝意见，用于原键回读比对，不作显示来源。 */
  submittedComment?: string
  /** 仅核对原申请可读的原始申请时间。缺失时不能匹配意见，同值也不能替代正式版本。 */
  requestedAt: string | null
  /** 原申请指定的企业标识。 */
  targetEnterpriseId: string
  /** 用于展示审批目标的企业简称。 */
  targetEntShortName: string
}>

/** 申请方更新原关系的已确认动作；当前关系状态由正式视图另读。 */
export type ConfirmedAppAuthRequestUpdate = ConfirmedAppAuthSubmission & Readonly<{
  /** 在所属范围内关联原关系记录的标识。 */
  relationId: string | number
  /** 原申请列表中本次获准读取的来源企业。 */
  sourceEnt: string
  /** 本次决定要写回原申请的内容。 */
  requestUpdate: 'CANCELLED' | 'PENDING'
}>

/** 原关系键及本次必须与原申请一致的可读字段。 */
type AppAuthRelationReadTarget = Readonly<{
  /** 定位本笔授权关系或原申请的正式键。 */
  id: string | number
  /** 精确回读原关系时需要核对的字段。 */
  fields: Readonly<Record<string, string>>
}>

/** 验证原关系的完整唯一读取，返回仍绑定同次查询的可读状态。 */
export function verifyAppAuthRelationRead(view: DataView, target: AppAuthRelationReadTarget) {
  const row = view.rows[0]
  if (!isAppAuthRelationId(target.id) || view.primaryKey !== 'id' || !row || !view.isCompleteResult(1)
    || row['id'] !== target.id || view.getPkKey(row) !== target.id) {
    throw Error('未读到唯一可核对的原申请关系')
  }
  const conditions = Object.entries(target.fields)
  const assertRow = view.captureReadRow(row, ['id', 'auth_status', ...conditions.map(([field]) => field)])
  if (conditions.some(([field, value]) => row[field] !== value)) throw Error('读回的关系与原申请范围不一致')
  const status = row['auth_status']
  if (!isAppAuthTextKey(status)) throw Error('未取得可读的当前关系状态')
  return {
    /** 保留正式查询身份的原关系行。 */
    row,
    /** 核验时实际读取到的关系状态。 */
    status,
    /** 检查原行归属及身份仍符合本次审核目标。 */
    assertRow}
}

/** 以原查询范围和目标关系组成独立核验请求。 */
type AppAuthRelationQuery = Readonly<{
  /** 本次关系读取持有的查询上下文。 */
  queryContext: DataView['queryContext'];
  /** 本次审核与回读需要匹配的原始对象。 */
  target: AppAuthRelationReadTarget
}>
/** 只在临时视图存活期间消费本次读取和行权限。 */
type AppAuthRelationInspection = Readonly<{
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView
}> & ReturnType<typeof verifyAppAuthRelationRead>

/** 正式拒读或成功读取后原关系无法成立。只在这两种情形撤下旧入口，瞬时故障仍可重查。 */
export class AppAuthRelationInvalidated extends Error {}

/** 在同一模型的派生视图核原关系。检查在视图仍存活时完成，只可返回值或结束检查。 */
export async function readAppAuthRelation<Result extends string | void>(
  source: DataView, query: AppAuthRelationQuery, inspect: (read: AppAuthRelationInspection) => Result,
): Promise<Result> {
  return await withQueryView(source, 'appAuthRelation', async probe => {
    probe.queryContext = query.queryContext
    const result = await probe.requestRefresh({defer: false})
    if (probe.readDenial) throw new AppAuthRelationInvalidated('原申请关系读取已被拒绝', {cause: probe.readDenial})
    if (!result.success || result.refreshStatus !== 'read') throw probe.loadingError ?? Error('原申请关系未读取完成')
    let relation: ReturnType<typeof verifyAppAuthRelationRead>
    try {
      relation = verifyAppAuthRelationRead(probe, query.target)
    } catch (cause) {
      throw new AppAuthRelationInvalidated(cause instanceof Error ? cause.message : '无法核对原申请关系', {cause})
    }
    return inspect({view: probe, ...relation})
  })
}

/** 企业主键与简称共同限定申请方查询，审核方仍从原关系读取申请企业。 */
export function readAppAuthSession(): Readonly<{enterpriseId: string; entShortName: string; userId: string}> {
  const session = lowcodeApi.session.get()
  const enterpriseId = requireCurrentEnterpriseId(session)
  const entShortName = session?.enterprise.shortName, userId = session?.identity.userId
  if (!entShortName || !userId) throw new Error('当前会话缺少企业英文简称或用户身份')
  if (!isAppAuthTextKey(entShortName) || !isAppAuthTextKey(userId)) throw Error('企业英文简称或用户身份格式无效')
  return {enterpriseId, entShortName, userId}
}

/** 捕获办理开始时的登录。同一人重新登录会终止旧办理，同一登录续期仍然有效。 */
export function captureAppAuthSession() {
  const actor = readAppAuthSession()
  const isCurrent = lowcodeApi.platform.captureAuthenticationScope()
  return {...actor, authenticationIsCurrent() {
    if (!isCurrent()) return false
    try {
      const current = readAppAuthSession()
      return current.enterpriseId === actor.enterpriseId && current.userId === actor.userId && current.entShortName === actor.entShortName
    } catch {return false}
  }}
}

/** 每个页面实例独立绑定列表装配时的登录。重新加载前，旧列表不能借后来的同名企业或同一人重新登录继续办理。 */
export function createAppAuthListScope() {
  let actor: ReturnType<typeof captureAppAuthSession> | undefined
  return {
    load() {
      actor = undefined
      actor = captureAppAuthSession()
      if (!actor.authenticationIsCurrent()) throw Error('授权列表所属登录已失效')
      return actor
    },
    current() {
      if (!actor?.authenticationIsCurrent()) throw Error('授权列表所属登录已失效，请重新打开')
      return actor
    },
  }
}

/** 申请时间按 yyyy-MM-dd HH:mm:ss 截取前19位，空值显示“-”。 */
export function formatRequestedAt(value: unknown): string {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
  return text ? text.slice(0, 19) : '-'
}

export async function confirmAppAuth(
  message: string,
  title: string,
  ui: Pick<PageServiceCapability, 'showConfirm'>,
): Promise<boolean> {
  return ui.showConfirm(message, title, {type: 'warning'})
}

/** 审核或申请状态变更允许提交的原次值。仅明确填写的拒绝意见可以覆盖备注。 */
type AppAuthUpdate = Readonly<{
  /** 本次审核拟写入的服务状态值。 */
  auth_status: AppAuthWriteStatus;
  /** 原审批记录对应的办理人。 */
  operator: string;
  /** 随本次决定记录的审核意见。 */
  review_comment?: string
}>

/** 在正式保存守卫中核对原关系与本次变更，避免同一行的后来编辑随本次决定发出。 */
export function assertAppAuthUpdate(view: DataView, id: string | number, expected: AppAuthUpdate): void {
  if (view.getEditingRow(id)?.['id'] !== id || !matchesAuthorizationChange(view, id, {added: false, values: expected})) {
    throw Error('原申请的办理内容已变化，未提交。请保留所需意见，取消后重新打开办理')
  }
}

/**
 * 只提交本条记录。明确未应用时由原批次核对草稿再清理；未知结果留待核验。
 */
export async function commitAppAuthRecord(view: DataView, id: string | number, assertCurrent: () => void): Promise<DataSetSaveChangesResult> {
  if (!view.dataSet) throw new Error('授权视图未接入数据空间')
  if (view.dirtyTracking.isPendingDelete(id)) throw new Error('授权记录保存不允许删除')
  try {
    return await saveAuthorizationRelation(view, id, assertCurrent)
  } catch (cause) {
    const unknown = view.hasUnconfirmedSaveFor([id])
    const reason = cause instanceof Error ? cause.message : String(cause)
    throw new Error(unknown ? `保存结果未知，请核验原提交，不要重复操作：${reason}` : `保存失败：${reason}`)
  }
}

/** 原批次中本视图单条记录的核验结论。applied 附本次接纳的原回执；unknown 附仍未确认的原因。 */
export type AppAuthReceiptVerification =
  | Readonly<{
    /** 区分已确认结果与未解决的回执状态。 */
    state: 'applied';
    /** 定位本笔授权关系或原申请的正式键。 */
    id: string | number; receipt: Readonly<DataSetSaveChangesViewResult>}>
  | Readonly<{
    /** 区分已确认结果与未解决的回执状态。 */
    state: 'draft-pending';
    /** 定位本笔授权关系或原申请的正式键。 */
    id: string | number; message: string}>
  | Readonly<{
    /** 区分已确认结果与未解决的回执状态。 */
    state: 'not-applied';
    /** 定位本笔授权关系或原申请的正式键。 */
    id: string | number
  }>
  | Readonly<{
    /** 区分已确认结果与未解决的回执状态。 */
    state: 'unknown';
    /** 定位本笔授权关系或原申请的正式键。 */
    id: string | number; message: string}>

/** 将原业务目标和本次核验入口一起保留，结算状态仍由原 DataSet 管理。 */
export type PendingAppAuthReceipt<T> = Readonly<{
  /** 本次审核与回读需要匹配的原始对象。 */
  target: T
  /** 按原关系身份回读已提交的决定。 */
  verify: (current: DataView) => Promise<AppAuthReceiptVerification>
}>

/** 在原保存返回未知时固定视图、批次和提交键，不以核验时最新的日志代替原请求。 */
export function captureAppAuthReceipt<T>(view: DataView, id: string | number, target: T): PendingAppAuthReceipt<T> {
  const dataSet = view.dataSet
  const readJournal = () => dataSet?.saveJournal
  const captured = readJournal()
  const batchId = captured?.batchId
  const scenario = dataSet?.scenarioId
  const {tableName, viewId} = view
  const matches = (item: DataSetSaveJournalView) => item.owner === 'database' && item.resourceType === 'database-table'
    && item.tableName === tableName && item.viewId === viewId && item.ids.length === 1 && item.ids[0] === id
  // 单笔授权只派发一个数据库阶段。阶段和汇总均须指向原行，不凭批次号接纳替换后的目标。
  function originalRecord(journal: DataSetSaveJournal | undefined) {
    if (!journal || journal.batchId !== batchId || journal.views.length !== 1 || journal.phases.length !== 1) return
    const record = journal.views[0], phase = journal.phases[0]
    const detail = phase?.views[0]
    if (!record || !detail || phase.views.length !== 1 || !matches(record) || !matches(detail)
      || record.state !== detail.state || record.confirmedCount !== detail.confirmedCount) return
    return record
  }
  const originalView = () => dataSet && !dataSet.destroyed && !view.destroyed && view.dataSet === dataSet
    && dataSet.scenarioId === scenario && dataSet.getView(tableName, viewId) === view
  const changed = '原授权提交范围已变化，请核对原提交，不要重复操作'
  async function verify(current: DataView): Promise<AppAuthReceiptVerification> {
    const journal = readJournal()
    if (!dataSet || !batchId || current !== view || !originalView()
      || originalRecord(captured)?.state !== 'unknown' || originalRecord(journal)?.state !== 'unknown'
      || !view.hasUnconfirmedSaveFor([id])) throw Error(changed)
    const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: [],
      requireOriginalReceipt: true, discardNotApplied: true})
    // 明确未应用且保留新草稿时允许原日志已释放，但不能接纳另一批次。
    const live = readJournal()
    const currentRecord = originalRecord(live)
    const record = originalRecord(result.journal)
    const released = result.journalReleased && result.settlement === 'not-applied' && result.draftCleanup === 'retained'
      && live?.batchId === null && live.views.length === 0 && live.phases.length === 0
    if (!originalView() || !record || result.journalReleased !== released
      || (!released && (currentRecord?.state !== record.state || currentRecord.confirmedCount !== record.confirmedCount))
      || result.settlement !== (record.state === 'applied' ? 'confirmed' : record.state)) throw Error(changed)
    if (record.state === 'applied') {
      // 进入核验前仍是未知。本次若新确认一行，必须同时取得这次接纳的唯一视图分项。
      const receipts = result.confirmedViewResults
      const receipt = receipts?.[0]
      if (record.confirmedCount !== 1 || !Array.isArray(receipts) || receipts.length !== 1) throw Error(changed)
      const mapping = receipt?.createdIdentities?.[0]
      const creating = dataSet.scenarioId === APP_AUTH_SCENARIOS.apply
      if (receipt?.tableName !== tableName
        || receipt.viewId !== viewId || receipt.appliedEditingRows !== 0 || receipt.failedCount !== 0 || receipt.failedEditingRows !== 0
        || receipt.failedIds.length !== 0 || Object.keys(receipt.failedErrors).length !== 0
        || (receipt.createdIdentities !== undefined && (!Array.isArray(receipt.createdIdentities)
          || receipt.createdIdentities.length !== receipt.createdCount
          || creating && (mapping?.submittedId !== id || !isAppAuthRelationId(mapping.savedId))))
        || receipt.deletedCount !== 0 || receipt.createdCount !== (creating ? 1 : 0)
        || receipt.savedCount !== (creating ? 0 : 1)) throw Error(changed)
      return {state: 'applied', id, receipt}
    }
    // 本次只有一条申请。未生效或未知时不能同时存在已确认分项，否则不得提示重新办理。
    if (record.confirmedCount !== 0 || result.confirmedViewResults?.length) throw Error(changed)
    if (record.state === 'not-applied') {
      if (result.draftCleanup === 'discarded') return {state: 'not-applied', id}
      const draft = result.draftCleanup === 'retained' ? '已保留后续修改' : '草稿尚未清理'
      const next = result.journalReleased ? '请先核对草稿再办理' : '原批次尚未释放，请勿重复提交'
      return {state: 'draft-pending', id, message: `原提交未生效，${draft}，${next}`}
    }
    return {state: 'unknown', id, message: result.verificationError?.message ?? record.originalError?.message ?? '原授权提交仍未确认'}
  }
  return {target, verify}
}

/** 列表刷新只更新展示，失败时保留原提交结论，不重发业务操作。 */
export async function refreshAppAuthList(view: DataView, status: string): Promise<string> {
  const failure = await refreshAppAuthView(view)
  return failure === undefined ? '' : `${status}，列表刷新失败，请先刷新再办理：${failure}`
}

/** 仅本次成功读取且当前结果仍可消费时恢复办理。刷新异常不能改变此前收到的提交回执。 */
export async function refreshAppAuthView(view: DataView): Promise<string | undefined> {
  try {
    const result = await view.requestRefresh({defer: false})
    if (result.success !== true || result.refreshStatus !== 'read') return result.message?.trim() ?? '读取未完成'
    view.captureReadResult()()
    return undefined
  } catch (cause) {
    return (cause instanceof Error ? cause.message : String(cause)).trim() || '读取未完成'
  }
}
