/**
 * @module app:views/features/application/enterprise-regist-manager/model/enterprise-default-candidate
 * 职责：确认办理范围内的一个自有项目仍可作为默认应用候选。
 * 边界：资格沿正式入驻模型的原查询范围核验。状态仅作服务筛选，不读取字段值或推导个人权限。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {STOPPED_APPLICATION_STATUS} from '@/platform-adapters/application-access/lowcode-application-catalog'

type Candidate = Readonly<{enterpriseId: string; applicationId: string}>

/** 按登记视图筛选目标企业与项目。只接受唯一、可读且仍属本次办理的原键。 */
export async function verifyEnterpriseDefaultCandidate(view: DataView, target: Candidate): Promise<void> {
  const {enterpriseId, applicationId} = target
  const context = {enterpriseId, applicationId, stoppedStatus: STOPPED_APPLICATION_STATUS}
  view.queryContext = context
  const result = await view.requestRefresh({defer: false})
  if (view.destroyed || Object.entries(context).some(([key, value]) => view.queryContext[key] !== value)) {
    throw Error('默认应用核验的办理对象已变化')
  }
  if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '目标项目资格查询未完成')
  const row = view.rows[0]
  if (view.countReported !== true || view.nextPageAvailable === true || view.total !== view.rows.length || view.total > 1) {
    throw Error('未能确认完整唯一的默认应用候选结果')
  }
  if (!row) throw Error('目标项目已不符合默认应用候选条件')
  view.captureReadRow(row, ['rowid'])()
  if (row['rowid'] !== applicationId || view.getPkKey(row) !== applicationId) throw Error('默认应用候选回读的项目身份不匹配')
}
