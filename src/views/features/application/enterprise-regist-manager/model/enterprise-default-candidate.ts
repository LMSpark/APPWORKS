/**
 * @module app:views/features/application/enterprise-regist-manager/model/enterprise-default-candidate
 * 职责：确认办理范围内的一个自有项目仍可作为默认应用候选。
 * 边界：资格沿正式入驻模型的原查询范围核验。状态仅作服务筛选，不读取字段值或推导个人权限。
 * AI用途：首派前同时复核原候选与独立资格查询，按企业和应用原键核对，不能按名称替换。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {STOPPED_APPLICATION_STATUS} from '@/platform-adapters/application-access/lowcode-application-catalog'

/** 绑定本次默认应用选择的企业和应用原键，用于候选列表及提交前资格复查。 */
type Candidate = Readonly<{
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId: string;
  /** 定位本次操作所属应用的正式标识。 */
  applicationId: string
}>

/** 两个候选视图都按企业过滤，返回结果必须能逐行证明企业归属。 */
export function assertEnterpriseCandidates(view: DataView, enterpriseId: string): void {
  if (view.dataTable?.modelBinding?.modelName !== 'Base_AppSystemList' || view.primaryKey !== 'rowid'
    || !enterpriseId.trim() || view.queryContext['enterpriseId'] !== enterpriseId || !view.isCompleteResult()) {
    throw Error('默认应用候选查询范围不完整')
  }
  view.captureReadResult()()
  const ids = new Set<string>()
  for (const row of view.rows) {
    view.captureReadRow(row, ['rowid', 'EntId'])()
    const id = row['rowid']
    if (row['EntId'] !== enterpriseId || typeof id !== 'string' || !id.trim() || id.trim() !== id
      || view.getPkKey(row) !== id || ids.has(id)) throw Error('默认应用候选身份或所属企业不匹配')
    ids.add(id)
  }
}

/** 只在首次提交期间持有原选择行，重新查询同键也必须重新确认。 */
export function captureDefaultCandidate(view: DataView, target: Candidate): () => void {
  const {enterpriseId, applicationId} = target
  assertEnterpriseCandidates(view, enterpriseId)
  const row = view.rows.find(item => view.getPkKey(item) === applicationId)
  if (!row) throw Error('默认应用不在本企业候选列表中')
  const check = view.captureReadRow(row, ['rowid', 'EntId'])
  return () => {
    check()
    if (view.queryContext['enterpriseId'] !== enterpriseId || row['EntId'] !== enterpriseId || row['rowid'] !== applicationId) {
      throw Error('默认应用候选已变化，请重新确认')
    }
  }
}

/** 原企业和候选的有效性须由原窗口同步核对，不能沿用其他窗口的核验视图。 */
type QualificationRequest = Readonly<{
  view: DataView
  target: Candidate
  assertCurrent: () => undefined
}>

/** 按登记视图筛选目标企业与项目。只接受唯一、可读且仍属本次办理的原键。 */
export async function verifyEnterpriseDefaultCandidate({view, target, assertCurrent}: QualificationRequest): Promise<() => void> {
  const {enterpriseId, applicationId} = target
  const assertTarget = () => {
    if (view.destroyed || view.queryContext['enterpriseId'] !== enterpriseId
      || view.queryContext['applicationId'] !== applicationId || view.queryContext['stoppedStatus'] !== STOPPED_APPLICATION_STATUS) {
      throw Error('默认应用核验的办理对象已变化')
    }
  }
  assertCurrent()
  view.queryContext = {enterpriseId, applicationId, stoppedStatus: STOPPED_APPLICATION_STATUS}
  assertCurrent()
  assertTarget()
  const result = await view.requestRefresh({defer: false})
  assertCurrent()
  assertTarget()
  if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '目标项目资格查询未完成')
  const row = view.rows[0]
  if (!view.isCompleteResult() || view.total > 1) {
    throw Error('未能确认完整唯一的默认应用候选结果')
  }
  if (!row) throw Error('目标项目已不符合默认应用候选条件')
  const check = captureDefaultCandidate(view, target)
  return () => {
    check()
    assertTarget()
  }
}
