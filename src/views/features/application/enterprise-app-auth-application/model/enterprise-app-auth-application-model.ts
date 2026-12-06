/**
 * @module app:views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model
 * 职责：企业应用授权三页共用的正式场景身份、会话参数、申请时间呈现及单条记录提交。
 * 边界：只读取当前会话的企业简称与用户ID作为查询参数和操作人，不判断身份放行；提交只经所属DataSet按记录ID保存。
 */
import type {PageServiceCapability} from '@spark-appworks/spark-component'
import type {DataRow, DataSetSaveChangesResult, DataSetSaveChangesViewResult, DataView} from '@spark-appworks/spark-data'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'

export const APP_AUTH_SCENARIOS = {
  myRequests: '47DA54EA853C8780976D43CF2369B096',
  apply: '02215DFBCA2079FBC076CEF7D91FBF6E',
  review: 'C06D41607B6258106F35A0A319B71804',
} as const

/** 已确认的一次新增提交。关系键缺失时，由页面呈现已确认且无法精确读取。 */
export type ConfirmedAppAuthSubmission = Readonly<{
  appId: string
  entShortName: string
  userId: string
  /** 原提交的登录归属证明，仅由当前前端实例用于结果回读及进入应用。 */
  authenticationIsCurrent: () => boolean
  relationId?: string | number
}>

/** 已收到原审核行的更新回执。查询范围为办理来源，目标企业继续按原值核对。 */
export type ConfirmedAppAuthDecision = ConfirmedAppAuthSubmission & Readonly<{
  relationId: string | number
  decision: 'approve' | 'reject'
  targetEnterpriseId: string
  targetEntShortName: string
}>

/** 申请方更新原关系的已确认动作；当前关系状态由正式视图另读。 */
export type ConfirmedAppAuthRequestUpdate = ConfirmedAppAuthSubmission & Readonly<{
  relationId: string | number
  requestUpdate: 'CANCELLED' | 'PENDING'
}>

type AppAuthRelationReadTarget = Readonly<{
  id: string | number
  fields: Readonly<Record<string, string>>
}>

/** 验证原关系的完整唯一读取，返回仍绑定同次查询的可读状态。 */
export function verifyAppAuthRelationRead(view: DataView, target: AppAuthRelationReadTarget) {
  const row = view.rows[0]
  if (view.primaryKey !== 'id' || !row || view.countReported !== true || view.total !== 1 || view.rows.length !== 1
    || view.nextPageAvailable === true || row['id'] !== target.id || view.getPkKey(row) !== target.id) {
    throw Error('未读到唯一可核对的原申请关系')
  }
  const conditions = Object.entries(target.fields)
  const assertRow = view.captureReadRow(row, ['id', 'auth_status', ...conditions.map(([field]) => field)])
  if (conditions.some(([field, value]) => row[field] !== value)) throw Error('读回的关系与原申请范围不一致')
  const status = row['auth_status']
  if (typeof status !== 'string' || !status.trim()) throw Error('未取得可读的当前关系状态')
  return {row, status, assertRow}
}

type AppAuthRelationQuery = Readonly<{queryContext: DataView['queryContext']; target: AppAuthRelationReadTarget}>
type AppAuthRelationInspection = Readonly<{view: DataView}> & ReturnType<typeof verifyAppAuthRelationRead>

/** 在同一模型的派生视图核原关系。检查在视图仍存活时完成，只可返回值或结束检查。 */
export async function readAppAuthRelation<Result extends string | void>(
  source: DataView, query: AppAuthRelationQuery, inspect: (read: AppAuthRelationInspection) => Result,
): Promise<Result> {
  const probe = source.createQueryView(`appAuthRelation_${crypto.randomUUID()}`)
  try {
    probe.queryContext = query.queryContext
    const result = await probe.requestRefresh({defer: false})
    if (!result.success || result.refreshStatus !== 'read') throw probe.loadingError ?? Error('原申请关系未读取完成')
    return inspect({view: probe, ...verifyAppAuthRelationRead(probe, query.target)})
  } finally {
    if (!probe.destroyed) probe.dataTable?.destroyView(probe.viewId)
  }
}

/** 本企业英文简称（范围查询参数）与当前用户ID（operator）；缺失即失败，不用空值查询。 */
export function readAppAuthSession(): Readonly<{entShortName: string; userId: string}> {
  const session = lowcodeApi.session.get()
  const entShortName = session?.enterprise.shortName.trim() ?? '', userId = session?.identity.userId.trim() ?? ''
  if (!entShortName || !userId) throw new Error('当前会话缺少企业英文简称或用户身份')
  return {entShortName, userId}
}

/** 只在发起原提交的登录代次内核验；同人重新登录也不承接旧实例的捕获。 */
export function captureAppAuthAuthentication(): () => boolean {
  return lowcodeApi.platform.captureAuthenticationScope()
}

/** 状态变更必须同时获准写入本次查询的关系状态和操作人。 */
export function canWriteAppAuthStatus(view: DataView, row: DataRow): boolean {
  return view.fieldAccess(row, 'auth_status').write === 'allowed' && view.fieldAccess(row, 'operator').write === 'allowed'
}

/** 回执留在原 DataSet，只在宿主保留定位和认证证明。 */
export type PendingAppAuthReceipt = Readonly<{
  view: DataView
  id: string | number
  batchId: string
  authenticationIsCurrent: () => boolean
}>

export function capturePendingAppAuthReceipt(view: DataView, id: string | number,
  authenticationIsCurrent: () => boolean): PendingAppAuthReceipt | undefined {
  const journal = view.dataSet?.saveJournal, record = journal?.views[0]
  if (!authenticationIsCurrent() || !view.hasUnconfirmedSaveFor([id]) || !journal?.batchId || journal.views.length !== 1
    || record?.tableName !== view.tableName || record.viewId !== view.viewId || record.state !== 'unknown'
    || record.ids.length !== 1 || record.ids[0] !== id) return undefined
  return {view, id, batchId: journal.batchId, authenticationIsCurrent}
}

type AppAuthReceiptVerification =
  | Readonly<{state: 'applied'; receipt: Readonly<DataSetSaveChangesViewResult> | undefined}>
  | Readonly<{state: 'not-applied'}>
  | Readonly<{state: 'unknown'; message: string}>

/** 按原提交核验正式回执，当前关系状态不足以结算该次请求。 */
export async function verifyAppAuthOriginalReceipt(original: PendingAppAuthReceipt, isCurrent: () => boolean,
  subject: '申请' | '审核'): Promise<AppAuthReceiptVerification | undefined> {
  const {view, id, batchId, authenticationIsCurrent} = original
  const dataSet = view.dataSet
  if (!isCurrent() || !authenticationIsCurrent() || dataSet?.saveJournal.batchId !== batchId
    || !view.hasUnconfirmedSaveFor([id])) throw Error(`原${subject}批次或会话已失效`)
  try {
    const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: [],
      discardNotApplied: true, requireOriginalReceipt: true})
    if (!isCurrent() || !authenticationIsCurrent()) return undefined
    const record = result.journal.views[0]
    if (result.journal.batchId !== batchId || result.journal.views.length !== 1 || record?.tableName !== view.tableName
      || record.viewId !== view.viewId || record.ids.length !== 1 || record.ids[0] !== id) throw Error(`原${subject}批次已失效`)
    if (record.state === 'applied' && record.confirmedCount === 1) {
      if (!result.journalReleased) dataSet.releaseSettledSaveJournal(batchId)
      const receipt = result.confirmedViewResults?.find(item => item.tableName === view.tableName && item.viewId === view.viewId)
      return {state: 'applied', receipt}
    }
    if (record.state === 'not-applied') return {state: 'not-applied'}
    const detail = result.verificationError?.message
    const message = `原${subject}结果仍待核验`
    return {state: 'unknown', message: detail ? `${message}：${detail}` : message}
  } catch (cause) {
    if (isCurrent() && authenticationIsCurrent()) throw cause
    return undefined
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

const appAuthDispatchChecks = new WeakMap<DataView, () => void>()

function captureAppAuthDispatchCheck(view: DataView): () => void {
  const check = appAuthDispatchChecks.get(view)
  if (!check) throw Error('缺少本次原申请或审核的保存范围')
  const assertCurrent = () => {
    if (appAuthDispatchChecks.get(view) !== check) throw Error('原申请或审核的保存范围已失效')
    check()
  }
  assertCurrent()
  return assertCurrent
}

/**
 * 只提交原记录。正式模型在实际派发前复核本次目标，新检查不参与原未知回执核验。
 */
export async function commitAppAuthRecord(
  view: DataView, id: string | number, assertCurrent: () => void,
): Promise<DataSetSaveChangesResult> {
  const dataSet = view.dataSet, table = view.dataTable
  if (!dataSet || table?.modelBinding?.modelName !== 'enterprise_app_auth') throw Error('授权视图未接入正式模型')
  if (view.dirtyTracking.isPendingDelete(id)) throw new Error('授权记录保存不允许删除')
  if (appAuthDispatchChecks.has(view)) throw Error('原授权视图正在办理')
  table.bindFormalSaveGuard(captureAppAuthDispatchCheck)
  appAuthDispatchChecks.set(view, assertCurrent)
  try {
    assertCurrent()
    return await dataSet.saveRecord(view, id, {discardNotApplied: true})
  } catch (cause) {
    const unknown = view.hasUnconfirmedSaveFor([id])
    const reason = cause instanceof Error ? cause.message : String(cause)
    throw new Error(unknown ? `保存结果未知，请刷新核对，不要重复操作：${reason}` : `保存失败：${reason}`)
  } finally {appAuthDispatchChecks.delete(view)}
}
