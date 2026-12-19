/**
 * @module app:views/features/application/enterprise-regist-manager/model/enterprise-module-authorization-readback
 * 职责：撤销派发前与回执确认后复核原企业的模块生效关系。
 * 边界：只消费已登记的有效授权范围，不能据此推断非生效关系或个人运行许可。
 * AI用途：核对模块撤销后同节点是否仍有生效关系。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'

/** 原模块关系撤销所指的企业与蓝图节点。 */
export type EnterpriseModuleRevocationTarget = Readonly<{
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId: string;
    /** 精确定位本次撤销涉及的模块入口。 */
    navId: string
  }>

/** 固定原企业、模块节点和关系键，撤销前核对父节点，撤销后核查是否仍有生效授权。 */
type ModuleReadTarget = EnterpriseModuleRevocationTarget & Readonly<{
  /** 在所属范围内关联原关系记录的标识。 */
  relationId: string | number
}> &
  ({
    /** 区分授权调整前后各次读取的目的。 */
    phase: 'before'; parentId: string} | {
    /** 区分授权调整前后各次读取的目的。 */
    phase: 'after'
  })

/** 撤销前必须唯一匹配原关系和父节点，撤销后原键及同节点都不能再有生效关系。 */
export async function verifyModuleRevocation(
  source: DataView, target: ModuleReadTarget, assertCurrent: () => void,
): Promise<void> {
  assertCurrent()
  const [key] = source.effectivePkFields
  if (!key || key === '_pk' || source.effectivePkFields.length !== 1) throw Error('原模块授权模型缺少唯一正式主键')
  await withQueryView(source, 'enterpriseModuleRevocationReadback', async probe => {
    probe.queryContext = {...source.queryContext}
    const fields = [key, 'enterprise_id', 'nav_id', 'authorized']
    if (target.phase === 'before') fields.push('parent_nav_id')
    probe.queryConfig = {...probe.queryConfig, allPages: false, pagination: 'paged', cacheType: 'none',
      fields}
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
    if (!probe.isCompleteResult()) {
      throw Error('原模块的生效授权查询结果不完整')
    }
    if (target.phase === 'after') {
      if (probe.total !== 0) throw Error('原关系或同节点仍有生效授权')
      return
    }
    const row = probe.rows[0]
    if (!row || !probe.isCompleteResult(1)) throw Error('无法确认唯一生效的原模块授权')
    probe.captureReadRow(row, fields)()
    if (probe.getPkKey(row) !== target.relationId || row[key] !== target.relationId
      || row['enterprise_id'] !== target.enterpriseId || row['nav_id'] !== target.navId
      || row['parent_nav_id'] !== target.parentId || (row['authorized'] !== 1 && row['authorized'] !== '1')
      || probe.deleteActionState(row) !== 'enabled') throw Error('原模块授权已变化或不可取消')
  })
}
