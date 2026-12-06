/**
 * @module app:views/features/application/application-manager/model/application-create-main
 * 职责：沿原正式主表证明新应用记录及用于导航根的已提交值。
 * 边界：回读使用同表独立视图，保留弹窗中的后来编辑，失败时由原创建入口重试读取。
 */
import type {DataRow, DataView, DataSetSaveChangesViewResult, DataSetSaveJournal} from '@spark-appworks/spark-data'

const fields = ['AppName', 'AppDesc', 'Memo', 'WebUrl', 'EntId'] as const
export type ApplicationCreateMain = Readonly<Record<typeof fields[number], string>>

export function applicationCreateMain(row: Readonly<DataRow> | null | undefined): ApplicationCreateMain {
  function text(field: typeof fields[number]): string {
    const value = row?.[field]
    return typeof value === 'string' ? value.trim() : ''
  }
  return {AppName: text('AppName'), AppDesc: text('AppDesc'), Memo: text('Memo'), WebUrl: text('WebUrl'), EntId: text('EntId')}
}

export function confirmsApplicationCreate(input: Readonly<{
  main: DataView
  appId: string
  journal: DataSetSaveJournal
  receipts: ReadonlyArray<Readonly<DataSetSaveChangesViewResult>>
}>): boolean {
  const {main, appId, journal, receipts} = input
  const original = journal.views.some(view => view.tableName === main.tableName && view.viewId === main.viewId && view.state === 'applied'
    && view.ids.length === 1 && view.ids[0] === appId)
  const receipt = receipts.find(item => item.tableName === main.tableName && item.viewId === main.viewId)
  const identity = receipt?.createdIdentities?.[0]
  return original && receipt?.createdCount === 1 && receipt.failedCount === 0 && receipt.failedEditingRows === 0
    && receipt.createdIdentities?.length === 1 && identity?.submittedId === appId && identity.savedId === appId
}

export async function readCreatedApplicationMain(input: Readonly<{
  main: DataView
  appId: string
  expected: ApplicationCreateMain
}>): Promise<ApplicationCreateMain> {
  const {main, appId, expected} = input
  const view = main.createQueryView(`applicationCreatedMain_${crypto.randomUUID()}`)
  try {
    view.queryContext = {...view.queryContext, appId}
    view.queryConfig = {...view.queryConfig, cacheType: 'none', fields: ['rowid', ...fields]}
    const result = await view.requestRefresh({defer: false})
    if (result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '应用主记录未读取完成')
    const row = view.rows[0]
    if (!row || view.countReported !== true || view.nextPageAvailable === true || view.total !== 1 || view.rows.length !== 1
      || row['rowid'] !== appId || view.getPkKey(row) !== appId) throw Error('应用主记录未返回唯一原键')
    view.captureReadRow(row, ['rowid', ...fields])()
    const original = applicationCreateMain(row)
    if (fields.some(field => original[field] !== expected[field])) throw Error('回读结果与原应用主记录提交不一致')
    return original
  } finally {view.dataTable?.destroyView(view.viewId)}
}
