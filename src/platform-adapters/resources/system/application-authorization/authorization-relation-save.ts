/**
 * @module app:platform-adapters/resources/system/application-authorization/authorization-relation-save
 * 职责：应用与模块授权关系共用首次派发校验。
 * 边界：调用方提供本次查询和办理范围，正式模型只经原 DataView 保存。
 * AI用途：派发前复核运行域和原查询，未知回执交原视图核验，禁止自动重发。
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

/** 本次授权关系允许写入的字段和值，新增和更新分别核对。 */
type RelationChange = Readonly<{
  /** 区分新增授权关系与调整既有记录。 */
  added: boolean;
  /** 准备交给服务处理的输入值。 */
  values: Readonly<Record<string, unknown>>
}>

/** 只校验当前行，不把同视图其他关系的编辑纳入本次办理。 */
export function matchesAuthorizationChange(view: DataView, id: string | number, change: RelationChange): boolean {
  const row = view.getEditingRow(id)
  if (!row || view.getPkKey(row) !== id || view.dirtyTracking.isPendingCreate(id) !== change.added
    || view.dirtyTracking.isPendingDelete(id)) return false
  const fields = [...Object.keys(view.getDirtyChanges(id)), ...Object.keys(view.getEditingPatch(id) ?? {})]
  // 新增行直接持有输入，未必产生编辑补丁。只核正式非计算列，主键由视图分配。
  if (change.added) {
    for (const {name} of view.columns) {
      if (name !== view.primaryKey && !view.computedColumnNames.has(name) && row[name] !== undefined) fields.push(name)
    }
  }
  return fields.every(field => Object.hasOwn(change.values, field))
    && Object.entries(change.values).every(([field, value]) => Object.is(row[field], value))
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
