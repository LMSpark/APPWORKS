/**
 * @module app:platform-adapters/resources/system/enterprise-registration/enterprise-config-dispatch
 * 职责：企业配置弹窗和默认应用维护共用首次派发前的会话与原查询检查。
 * 边界：同表其他管理视图保留自己的操作约束，未知回执由原视图核验。
 * AI用途：保存本企业配置前以原视图和会话检查包围本次提交，避免切换登录后仍写入。
 */
import type {DataView} from '@spark-appworks/spark-data'

const configurationSaves = new WeakMap<DataView, (() => void) | null>()

function captureConfigDispatch(view: DataView): () => void {
  const check = configurationSaves.get(view)
  if (check === undefined) return () => undefined
  if (check === null) throw Error('原企业配置提交已失效')
  const assertCurrent = () => {
    if (configurationSaves.get(view) !== check) throw Error('原企业配置提交已失效')
    check()
  }
  assertCurrent()
  return assertCurrent
}

/** 只为本次实际提交保留原会话与查询代次。原批次核验由正式模型接管。 */
export async function saveEnterpriseConfiguration<T>(
  view: DataView, assertScope: () => void, save: () => Promise<T>,
): Promise<T> {
  const table = view.dataTable
  if (table?.modelBinding?.modelName !== 'Base_Enterprise_Info') throw Error('企业配置未接入正式模型')
  if (configurationSaves.get(view)) throw Error('原企业配置正在办理')
  assertScope()
  const assertQuery = view.captureReadResult()
  table.bindFormalSaveGuard(captureConfigDispatch)
  configurationSaves.set(view, () => {assertScope(); assertQuery()})
  try {
    return await save()
  } finally {
    configurationSaves.set(view, null)
  }
}
