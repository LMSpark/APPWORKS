/**
 * 企业配置写入沿持有原查询的 DataView。两个办理入口共用正式派发前的会话与查询检查，
 * 同表上的其他管理视图沿各自的原操作约束。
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
