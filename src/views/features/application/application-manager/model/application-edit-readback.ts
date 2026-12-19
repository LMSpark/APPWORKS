/**
 * @module app:views/features/application/application-manager/model/application-edit-readback
 * 职责：捕获应用维护本次改动的字段，按原应用键核对正式结果。
 * 边界：不从当前列表或后来编辑推导原值，不读取本次未改的应用资料。
 * AI用途：应用资料、状态及地址同批提交共用一次独立回读，全部核对后才可继续设置门户。
 */
import {withQueryView, type DataView} from '@spark-appworks/spark-data'

/** 本次提交的字段和值在派发前固定，供回执恢复和独立查询使用。 */
export type ApplicationEdit = Readonly<{
  /** 界面显示的应用或人员名称。 */
  label: string
  /** 当前记录实际需要提交的字段变化。 */
  changes: ReadonlyArray<Readonly<{field: string; value: unknown}>>
}>

export function captureApplicationEdit(main: DataView, appId: string): ApplicationEdit | undefined {
  const patch = main.getEditingPatch(appId) ?? {}, dirty = main.getDirtyChanges(appId)
  const fields = new Set([...Object.keys(dirty), ...Object.keys(patch)])
  if (!fields.size) return undefined
  const changes = Array.from(fields, field => {
    const value = Object.hasOwn(patch, field) ? patch[field] : dirty[field]?.to
    if ((field === 'AppType' || field === 'WebUrl') && typeof value !== 'string') throw Error('应用状态和运行地址必须是文本')
    if (value === undefined || (value !== null && typeof value === 'object')) throw Error('应用资料缺少可核对的字段值')
    return {field, value}
  })
  const label = fields.has('AppType') ? '应用状态' : fields.has('WebUrl') ? '运行地址' : '应用资料'
  return {label, changes}
}

export async function verifyApplicationEdit(main: DataView, appId: string, edit: ApplicationEdit): Promise<void> {
  await withQueryView(main, 'applicationRuntimeEdit', async view => {
    const fields = ['rowid', ...edit.changes.map(item => item.field)]
    view.queryContext = {...view.queryContext, appId}
    view.queryConfig = {...view.queryConfig, cacheType: 'none', fields}
    const result = await view.requestRefresh({defer: false})
    if (result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '原应用未读取完成')
    const row = view.rows[0]
    if (!view.isCompleteResult(1) || row?.['rowid'] !== appId || view.getPkKey(row) !== appId) {
      throw Error('原应用未返回唯一可读结果')
    }
    view.captureReadRow(row, fields)()
    for (const {field, value} of edit.changes) {
      if (!Object.hasOwn(row, field) || !Object.is(row[field], value)) throw Error(`应用字段 ${field} 与原提交不一致`)
    }
  })
}
