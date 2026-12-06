/**
 * 应用与模块授权关系共用的首次派发校验。
 * 调用方提供本次查询和办理范围，正式模型只经原 DataView 保存。
 */
import type {DataSetSaveChangesResult, DataView} from '@spark-appworks/spark-data'

const dispatchChecks = new WeakMap<DataView, () => void>()

function captureDispatchCheck(view: DataView): () => void {
  const check = dispatchChecks.get(view)
  if (!check) throw Error('缺少本次原授权关系的保存范围')
  const assertCurrent = () => {
    if (dispatchChecks.get(view) !== check) throw Error('原授权关系的保存范围已失效')
    check()
  }
  assertCurrent()
  return assertCurrent
}

/** 绑定一次原关系提交。原未知结果由原视图的批次核验。 */
export async function saveAuthorizationRelation(
  view: DataView, id: string | number, assertCurrent: () => void,
): Promise<DataSetSaveChangesResult> {
  const dataSet = view.dataSet, table = view.dataTable
  const model = table?.modelBinding?.modelName
  if (!dataSet || !table || (model !== 'enterprise_app_auth' && model !== 'enterprise_module_auth')) {
    throw Error('授权视图未接入正式模型')
  }
  if (dispatchChecks.has(view)) throw Error('原授权视图正在办理')
  table.bindFormalSaveGuard(captureDispatchCheck)
  dispatchChecks.set(view, assertCurrent)
  try {
    assertCurrent()
    return await dataSet.saveRecord(view, id, {discardNotApplied: true})
  } finally {
    dispatchChecks.delete(view)
  }
}
