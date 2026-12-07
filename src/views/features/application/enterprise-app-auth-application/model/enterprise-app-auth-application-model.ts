/**
 * @module app:views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model
 * 职责：企业应用授权三页共用的正式场景身份、会话参数、申请时间呈现及单条记录提交。
 * 边界：只读取当前会话的企业简称与用户ID作为查询参数和操作人，不判断身份放行；提交只经所属DataSet按记录ID保存。
 */
import type {PageServiceCapability} from '@spark-appworks/spark-component'
import type {DataSetSaveChangesResult, DataView} from '@spark-appworks/spark-data'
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

/**
 * 只提交本条记录。明确未应用时由原批次核对草稿再清理；未知结果留待核验。
 */
export async function commitAppAuthRecord(view: DataView, id: string | number): Promise<DataSetSaveChangesResult> {
  if (!view.dataSet) throw new Error('授权视图未接入数据空间')
  if (view.dirtyTracking.isPendingDelete(id)) throw new Error('授权记录保存不允许删除')
  try {
    return await view.dataSet.saveRecord(view, id, {discardNotApplied: true})
  } catch (cause) {
    const unknown = view.hasUnconfirmedSaveFor([id])
    const reason = cause instanceof Error ? cause.message : String(cause)
    throw new Error(unknown ? `保存结果未知，请刷新核对，不要重复操作：${reason}` : `保存失败：${reason}`)
  }
}
