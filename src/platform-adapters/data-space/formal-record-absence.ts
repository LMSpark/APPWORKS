/**
 * @module app:platform-adapters/data-space/formal-record-absence
 * 职责：在原模型 owner 上按记录正式主键回读删除结果。
 * 边界：本函数只验证本次查询中的精确空结果，提交回执由调用方确认。
 * AI用途：删除回执确认后按原键集合查询，只有完整的零行结果才能证明目标已不存在。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'

/** 原模型视图、删除目标键集合、原查询上下文和执行域复核回调。 */
type FormalRecordAbsence = Readonly<{
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView
  /** 限定本次精确定位的记录标识集合。 */
  ids: ReadonlyArray<string | number>
  /** 保留本次元数据查询的身份与权限信息。 */
  queryContext: DataView['queryContext']
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
}>

/** 原模型的短生命周期只读视图不含列表分页、草稿或已接纳行。 */
export async function readFormalRecordAbsence(input: FormalRecordAbsence): Promise<void> {
  const {view, ids, queryContext, assertCurrent} = input
  assertCurrent()
  const [field] = view.effectivePkFields
  if (!field || field === '_pk' || view.effectivePkFields.length !== 1 || !ids.length) {
    throw Error('删除回读缺少唯一正式主键或原删除目标')
  }
  await withQueryView(view, 'deletedRecord', async probe => {
    probe.queryContext = queryContext
    // 原键存在性查询不投影列表排序列，也不改变原视图的顺序。
    probe.sortExpression = []
    probe.queryConfig = {...probe.queryConfig, allPages: false, pagination: 'paged', cacheType: 'none', fields: [field]}
    const result = await probe.loadFromServer({page: 1, pageSize: 1, filter: {field, operator: 'in', value: [...ids]}})
    assertCurrent()
    if (!result.success || !probe.isCompleteResult(0)) {
      throw Error(result.message ?? `${view.tableName} 尚未按原键确认删除`)
    }
    probe.captureReadResult()()
  })
}
