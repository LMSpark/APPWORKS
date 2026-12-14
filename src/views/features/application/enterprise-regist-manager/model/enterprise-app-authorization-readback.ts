/**
 * @module app:views/features/application/enterprise-regist-manager/model/enterprise-app-authorization-readback
 * 职责：按原授权模型复核撤销前的关系和提交后的应用使用结果。
 * 边界：复用原 DataView 的查询 owner，在独立查询中核对正式键和本次可读结果。
 * AI用途：识别直授或撤销后的并发生效关系，冲突时仅重查原次结果。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'

/** 授权或撤销回执所对应的原目标和预期生效值。 */
export type EnterpriseAppAuthorizationTarget = Readonly<{
  enterpriseId: string
  appId: string
  authorized: '0' | '1'
  /** 只核本次提交的撤销说明，未改动时不要求该字段可读。 */
  description?: unknown
}>

/** 撤销前额外验证当次字段写权限，回执确认后的读取只核对原目标。 */
type OriginalAuthorizationRelation = EnterpriseAppAuthorizationTarget & Readonly<{relationId: string | number; beforeRevoke?: boolean}>

/** 按三种原键精确回读。响应须完整、唯一且同次授权可读。 */
export async function readOriginalAppAuthorization(
  source: DataView, target: OriginalAuthorizationRelation, assertCurrent: () => void,
): Promise<void> {
  assertCurrent()
  const [key] = source.effectivePkFields
  if (!key || key === '_pk' || source.effectivePkFields.length !== 1) throw Error('原应用授权模型缺少唯一正式主键')
  const fields = [key, 'enterprise_id', 'app_id', 'authorized']
  const checkDescription = Object.hasOwn(target, 'description')
  if (checkDescription) fields.push('description')
  await withQueryView(source, 'enterpriseAppAuthorizationReadback', async probe => {
    probe.queryContext = {...source.queryContext}
    probe.queryConfig = {...probe.queryConfig, allPages: false, pagination: 'paged', cacheType: 'none', fields}
    const result = await probe.loadFromServer({page: 1, pageSize: 2, filter: {logic: 'and', filters: [
      // 直授和撤销都核对原关系及同一目标的其他生效授权。
      {logic: 'or', filters: [
        {field: key, operator: 'eq', value: target.relationId},
        {field: 'authorized', operator: 'eq', value: 1},
      ]},
      {field: 'enterprise_id', operator: 'eq', value: target.enterpriseId},
      {field: 'app_id', operator: 'eq', value: target.appId},
    ]}})
    assertCurrent()
    if (!result.success) throw Error(result.message ?? '读取原应用授权关系失败')
    const row = probe.rows[0]
    if (!row || !probe.isCompleteResult(1)) {
      throw Error('未读到唯一的原企业应用授权关系')
    }
    probe.captureReadResult()()
    probe.captureReadRow(row, fields)()
    if (probe.getPkKey(row) !== target.relationId || row[key] !== target.relationId || row['enterprise_id'] !== target.enterpriseId
      || row['app_id'] !== target.appId) throw Error('回读关系与本次原目标不一致')
    if (row['authorized'] !== target.authorized && row['authorized'] !== Number(target.authorized)) {
      throw Error('原授权状态尚未达到本次办理的预期')
    }
    if (target.beforeRevoke && (probe.fieldAccess(row, 'authorized').write !== 'allowed'
      || checkDescription && probe.fieldAccess(row, 'description').write !== 'allowed')) throw Error('当前无权修改原授权或撤销说明')
    if (checkDescription && !Object.is(row['description'], target.description)) {
      throw Error(target.beforeRevoke ? '原授权说明已变化，请重新核对' : '原授权撤销说明与本次提交不一致')
    }
  })
}
