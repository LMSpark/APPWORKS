/**
 * @module app:platform-adapters/data-space/formal-record-absence
 * 职责：在原模型 owner 上按记录正式主键回读删除结果。
 * 边界：本函数只验证本次查询中的精确空结果，提交回执由调用方确认。
 */
import type {DataView} from '@spark-appworks/spark-data'

type FormalRecordAbsence = Readonly<{
  view: DataView
  ids: ReadonlyArray<string | number>
  queryContext: DataView['queryContext']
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
  const probe = view.createQueryView(`deletedRecord_${crypto.randomUUID()}`)
  try {
    probe.queryContext = queryContext
    probe.queryConfig = {...probe.queryConfig, allPages: false, pagination: 'paged', cacheType: 'none', fields: [field]}
    const result = await probe.loadFromServer({page: 1, pageSize: 1, filter: {field, operator: 'in', value: [...ids]}})
    assertCurrent()
    if (!result.success || probe.countReported !== true || probe.total !== 0 || probe.rows.length !== 0 || probe.nextPageAvailable === true) {
      throw Error(result.message ?? `${view.tableName} 尚未按原键确认删除`)
    }
    probe.captureReadResult()()
  } finally {
    if (!probe.destroyed) probe.dataTable?.destroyView(probe.viewId)
  }
}
