/** 原应用开通的依附项。只接纳本批新增回执，独立回读不触碰表单视图。 */
import type {DataSetSaveChangesViewResult, DataSetSaveJournal, DataView} from '@spark-appworks/spark-data'

type CompanionKind = 'database' | 'navigation'
type OriginalKey = string | number
const proofFields = {
  database: ['sysid', 'type', 'isRef', 'conid', 'conName', 'cnName'],
  navigation: ['SysId', 'prowid', 'modid', 'funCode', 'FromId', 'FunName', 'name', 'caption', 'NavCsrName', 'memo'],
} satisfies Record<CompanionKind, readonly string[]>

export class ApplicationCreateCompanion {
  private applied = false
  private savedId: OriginalKey | undefined
  private read = false
  private readonly expected: ReadonlyArray<Readonly<{field: string; value: unknown}>>

  constructor(private readonly view: DataView, private readonly submittedId: OriginalKey, private readonly kind: CompanionKind) {
    const row = view.getEditingRow(submittedId)
    if (!row || !view.dirtyTracking.isPendingCreate(submittedId)) throw Error(`${this.label}缺少原新增行`)
    this.expected = proofFields[kind].map(field => ({field, value: row[field]}))
  }

  get accepted(): boolean {return this.applied}
  get needsReadback(): boolean {return !this.read}
  get confirmedId(): OriginalKey | undefined {return this.read ? this.savedId : undefined}
  private get label(): string {return this.kind === 'database' ? '默认数据库' : '导航根'}

  accept(journal: DataSetSaveJournal, receipts: ReadonlyArray<Readonly<DataSetSaveChangesViewResult>>): void {
    const {view, submittedId} = this
    const matchesView = (item: Readonly<{tableName: string; viewId: string}>) => item.tableName === view.tableName && item.viewId === view.viewId
    if (this.applied || !journal.views.some(item => matchesView(item) && item.state === 'applied'
      && item.ids.length === 1 && item.ids[0] === submittedId)) return
    this.applied = true
    const results = receipts.filter(matchesView), receipt = results[0]
    const identity = receipt?.createdIdentities?.[0]
    if (results.length === 1 && receipt?.createdCount === 1 && receipt.failedCount === 0 && receipt.failedEditingRows === 0
      && receipt.createdIdentities?.length === 1 && identity?.submittedId === submittedId && identity.savedId !== ''
      && (this.kind === 'database' || identity.savedId === submittedId)) this.savedId = identity.savedId
  }

  async verify(appId: string): Promise<void> {
    if (this.read) return
    const id = this.savedId
    try {
      if (id === undefined) throw Error('新增回执缺少对应的正式键')
      const view = this.view.createQueryView(`applicationCompanion_${crypto.randomUUID()}`)
      const key = view.primaryKey, fields = [key, ...this.expected.map(item => item.field)]
      try {
        view.queryConfig = {...view.queryConfig, cacheType: 'none', fields}
        view.queryContext = {...view.queryContext, appId}
        const result = await view.requestRefresh({defer: false})
        if (result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '未完成独立读取')
        const row = view.rows[0]
        if (!row || view.countReported !== true || view.nextPageAvailable === true || view.total !== 1 || view.rows.length !== 1
          || row[key] !== id || view.getPkKey(row) !== id) throw Error('未返回唯一原记录')
        view.captureReadRow(row, fields)()
        if (this.expected.some(({field, value}) => !Object.hasOwn(row, field) || !Object.is(row[field], value))) {
          throw Error('回读字段与原提交不一致')
        }
        this.read = true
      } finally {view.dataTable?.destroyView(view.viewId)}
    } catch (cause) {
      throw Error(`${this.label}回读未确认：${cause instanceof Error ? cause.message : String(cause)}`)
    }
  }
}
