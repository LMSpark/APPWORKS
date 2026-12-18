/**
 * @module app:views/features/application/application-manager/model/application-create-main
 * 职责：按原应用键核对创建归属、登记状态、开关、附加资料及导航根所需的主记录文本。
 * 边界：回读使用同表独立视图，保留弹窗中的后来编辑，失败时由原创建入口重试读取。
 * AI用途：主表新增回执与原文核对一致后才可登记负责人、默认数据库与导航根。
 */
import type {DataRow, DataView, DataSetSaveChangesViewResult, DataSetSaveJournal} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'

const fields = ['AppName', 'AppDesc', 'Memo', 'WebUrl', 'EntId', 'CreateUser', 'AppType'] as const
/** 登记时固定的系统标记，不能由表单编辑覆盖。 */
export const creationMarkers = {isdel: 0, IsSys: 1} as const
/** 用户可选开关，由应用表列类型决定写入值。 */
export const applicationFlags = ['IsProjectRelation', 'isSass', 'isWeChat'] as const
/** 记录本次主表创建的登记文本与归属，供独立回读和导航根创建使用。 */
export type ApplicationCreateMain = Readonly<{
  /** 登记全名，供导航根使用。 */
  AppName: string
  /** 登记简称，供导航标题和未填备注时使用。 */
  AppDesc: string
  /** 创建时提交的备注，保留空值。 */
  Memo: string
  /** 提交前已规范化的站点路径，回读时按原值核对。 */
  WebUrl: string
  /** 创建应用的企业，不能据此推断使用企业或生产数据归属。 */
  EntId: string
  /** 主记录的原创建人，与后续指定的负责人分开核对。 */
  CreateUser: string
  /** 本次登记的应用状态码，不能证明企业已启用某个版本。 */
  AppType: string
  /** 创建时实际登记的标记、开关和可选引用，缺项不得冒充零值。 */
  attributes: ReadonlyArray<Readonly<{field: string; value: unknown}>>
}>

export function applicationCreateMain(row: Readonly<DataRow> | null | undefined): ApplicationCreateMain {
  function text(field: typeof fields[number]): string {
    const value = row?.[field]
    if (field === 'Memo' && (value === undefined || value === null)) return ''
    if (typeof value !== 'string') throw Error(`应用主记录字段 ${field} 必须是文本`)
    return value
  }
  const required = [...Object.keys(creationMarkers), ...applicationFlags]
  const optional = ['Icon', 'WeChatUrl', 'WeChartimg'].filter(field => row?.[field] !== undefined)
  const attributes = [...required, ...optional].map(field => {
    const value = row?.[field]
    if (value === undefined || (value !== null && typeof value === 'object')) throw Error(`应用主记录字段 ${field} 缺少可核对的值`)
    return {field, value}
  })
  return {attributes, AppName: text('AppName'), AppDesc: text('AppDesc'), Memo: text('Memo'), WebUrl: text('WebUrl'), EntId: text('EntId'),
    CreateUser: text('CreateUser'), AppType: text('AppType')}
}

export function confirmsApplicationCreate(input: Readonly<{
  main: DataView
  appId: string
  journal: DataSetSaveJournal
  receipts: ReadonlyArray<Readonly<DataSetSaveChangesViewResult>>
}>): boolean {
  const {main, appId, journal, receipts} = input
  // 主记录独占第一阶段，必须只有一个已结算的新增分项，才可继续办理关联。
  const [original] = journal.views, [receipt] = receipts
  if (!journal.completed || journal.views.length !== 1 || !original?.completed || original.state !== 'applied'
    || original.tableName !== main.tableName || original.viewId !== main.viewId || original.confirmedCount !== 1
    || original.ids.length !== 1 || original.ids[0] !== appId) return false
  const identity = receipt?.createdIdentities?.[0]
  return receipts.length === 1 && receipt?.tableName === main.tableName && receipt.viewId === main.viewId
    && receipt.createdCount === 1 && receipt.savedCount === 0 && receipt.deletedCount === 0
    && receipt.failedCount === 0 && receipt.failedIds.length === 0 && receipt.failedEditingRows === 0
    && receipt.createdIdentities?.length === 1 && identity?.submittedId === appId && identity.savedId === appId
}

export async function readCreatedApplicationMain(input: Readonly<{
  main: DataView
  appId: string
  expected: ApplicationCreateMain
}>): Promise<ApplicationCreateMain> {
  const {main, appId, expected} = input
  return await withQueryView(main, 'applicationCreatedMain', async view => {
    view.queryContext = {...view.queryContext, appId}
    const requested = ['rowid', ...fields, ...expected.attributes.map(item => item.field)]
    view.queryConfig = {...view.queryConfig, cacheType: 'none', fields: requested}
    const result = await view.requestRefresh({defer: false})
    if (result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '应用主记录未读取完成')
    const row = view.rows[0]
    if (!row || !view.isCompleteResult(1)
      || row['rowid'] !== appId || view.getPkKey(row) !== appId) throw Error('应用主记录未返回唯一原键')
    view.captureReadRow(row, requested)()
    for (const {field, value} of expected.attributes) {
      if (!Object.hasOwn(row, field) || !Object.is(row[field], value)) throw Error(`应用字段 ${field} 与原登记不一致`)
    }
    const original = applicationCreateMain(row)
    if (fields.some(field => original[field] !== expected[field])) throw Error('回读结果与原应用主记录提交不一致')
    return original
  })
}
