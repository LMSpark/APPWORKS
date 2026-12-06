/**
 * @module app:views/features/application/enterprise-regist-manager/model/enterprise-module-authorization-readback
 * 职责：撤销回执确认后复核原企业的模块生效关系。
 * 边界：只消费已登记的有效授权范围，不能据此推断非生效关系或个人运行许可。
 */
import type {DataView} from '@spark-appworks/spark-data'

/** 原模块关系撤销所指的企业与蓝图节点。 */
export type EnterpriseModuleRevocationTarget = Readonly<{enterpriseId: string; navId: string}>

/** 原关系或同节点另有生效关系时，当前可见授权仍不能确认已取消。 */
export async function readRevokedModuleAuthorization(
  source: DataView, target: EnterpriseModuleRevocationTarget & Readonly<{relationId: string}>, assertCurrent: () => void,
): Promise<void> {
  assertCurrent()
  const [key] = source.effectivePkFields
  if (!key || key === '_pk' || source.effectivePkFields.length !== 1) throw Error('原模块授权模型缺少唯一正式主键')
  const probe = source.createQueryView(`enterpriseModuleRevocationReadback_${crypto.randomUUID()}`)
  try {
    probe.queryContext = {...source.queryContext}
    probe.queryConfig = {...probe.queryConfig, allPages: false, pagination: 'paged', cacheType: 'none',
      fields: [key, 'enterprise_id', 'nav_id', 'authorized']}
    const result = await probe.loadFromServer({page: 1, pageSize: 2, filter: {logic: 'and', filters: [
      {field: 'enterprise_id', operator: 'eq', value: target.enterpriseId},
      {field: 'authorized', operator: 'eq', value: 1},
      {logic: 'or', filters: [
        {field: key, operator: 'eq', value: target.relationId},
        {field: 'nav_id', operator: 'eq', value: target.navId},
      ]},
    ]}})
    assertCurrent()
    if (!result.success) throw Error(result.message ?? '读取原模块授权关系失败')
    probe.captureReadResult()()
    if (probe.countReported !== true || probe.nextPageAvailable === true || probe.total !== probe.rows.length) {
      throw Error('原模块的生效授权查询结果不完整')
    }
    if (probe.total !== 0) throw Error('原关系或同节点仍有生效授权')
  } finally {
    if (!probe.destroyed) probe.dataTable?.destroyView(probe.viewId)
  }
}
