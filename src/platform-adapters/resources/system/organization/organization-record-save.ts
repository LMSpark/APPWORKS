/**
 * @module app:platform-adapters/resources/system/organization/organization-record-save
 * 职责：组织原档案的正式单行保存共用实际派发校验。
 * AI用途：追踪组织档案原查询到实际派发的范围复核，避免复用失效的保存上下文。
 * 边界：业务入口负责原行键、查询范围及允许改动的字段。
 */
import type {DataView} from '@spark-appworks/spark-data'

const activeSaves = new WeakMap<DataView, () => void>()

function captureDispatch(view: DataView): () => void {
  const check = activeSaves.get(view)
  const assertCurrent = () => {
    if (!check || activeSaves.get(view) !== check) throw Error('原组织记录的提交范围已失效')
    check()
  }
  assertCurrent()
  return assertCurrent
}

/** 原查询的身份和当前办理范围保持有效后才允许 DataView 派发。 */
export async function saveOrganizationRecord(
  view: DataView, assertScope: () => void, save: () => Promise<void>,
): Promise<void> {
  const table = view.dataTable
  if (!table || activeSaves.has(view)) throw Error('无法接管当前组织记录的保存')
  assertScope()
  const assertQuery = view.captureReadResult()
  table.bindFormalSaveGuard(captureDispatch)
  activeSaves.set(view, () => {assertScope(); assertQuery()})
  try {
    await save()
  } finally {
    activeSaves.delete(view)
  }
}
