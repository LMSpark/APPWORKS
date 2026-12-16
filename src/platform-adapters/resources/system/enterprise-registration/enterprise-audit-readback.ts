/**
 * @module app:platform-adapters/resources/system/enterprise-registration/enterprise-audit-readback
 * 职责：审核通过和不通过共用原企业审核状态的只读核验。
 * 边界：消费本次 DataView 的完整结果。任务回执和开通就绪由各自的服务合同确认。
 * AI用途：办理结果需要复核企业状态时，使用当前审核实例的具名视图和原企业主键。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'

/** 一个企业键在本次列表中只允许命中一行。英文简称不能消解同键冲突。 */
export function uniqueEnterpriseRow(view: DataView, enterpriseId: string): DataRow | undefined {
  const matches = view.rows.filter(row => view.getPkKey(row) === enterpriseId)
  if (matches.length > 1) throw Error('企业记录身份不唯一，请刷新列表核对')
  return matches[0]
}

/** 捕获本次审核回读，调用方在使用结果时复核查询、原行、字段与完整性。 */
export async function readEnterpriseAuditState(view: DataView, enterpriseId: string, assertCurrent: () => void): Promise<() => {state: string; row: DataRow}> {
  assertCurrent()
  if (view.primaryKey !== 'rowid' || view.dataTable?.modelBinding?.modelName !== 'Base_Enterprise_Info') {
    throw Error('原企业审核回读视图身份不匹配')
  }
  view.queryContext = {...view.queryContext, enterpriseId}
  const result = await view.requestRefresh({defer: false})
  assertCurrent()
  if (!result.success || result.refreshStatus !== 'read') {
    throw Error('暂无法回读原企业状态', {cause: result.error ?? view.loadingError})
  }
  const row = view.rows[0]
  if (!row) throw Error('未查到唯一的原企业记录')
  const checkResult = view.captureReadResult()
  const checkRow = view.captureReadRow(row, ['rowid', 'CheckState'])
  return () => {
    assertCurrent()
    checkResult()
    checkRow()
    if (view.rows[0] !== row || view.queryContext['enterpriseId'] !== enterpriseId || !view.isCompleteResult(1)
      || row['rowid'] !== enterpriseId || view.getPkKey(row) !== enterpriseId) {
      throw Error('未查到唯一的原企业记录')
    }
    const state = row['CheckState']
    if (typeof state !== 'string' && typeof state !== 'number') throw Error('原企业审核状态不可读')
    return {state: String(state), row}
  }
}
