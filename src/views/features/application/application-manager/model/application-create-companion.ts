/**
 * @module app:views/features/application/application-manager/model/application-create-companion
 * 职责：核对原应用开通时默认数据库及导航根的新增回执与独立回读。
 * 边界：只接纳本批原视图的唯一新增分项，独立回读不触碰表单视图。
 * AI用途：按原提交键追踪正式键和原字段，缺失回执时不能重建依附记录。
 */
import type {DataRow, DataSetSaveChangesViewResult, DataSetSaveJournal, DataView} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'

/** 区分可回写正式键的默认数据库关系与必须保留原键的导航根。 */
type CompanionKind = 'database' | 'navigation'
/** 保留原提交键的字符串或数值类型，供分项回执精确匹配。 */
type OriginalKey = string | number
const databaseFields = ['sysid', 'type', 'isRef', 'conid', 'conName', 'cnName']
/** 默认数据库从原新增行取核对值，导航根按原应用登记值及原提交键复核。 */
type CompanionSource = 'database' | Readonly<{navigation: Readonly<DataRow>}>

/** 跟踪单项开通记录的回执和字段回读，核实后才提供正式键。 */
export class ApplicationCreateCompanion {
  private readonly kind: CompanionKind
  private applied = false
  private savedId: OriginalKey | undefined
  private read = false
  private readonly expected: ReadonlyArray<Readonly<{field: string; value: unknown}>>

  /** 从原视图的待新增行捕获核对字段，缺少原草稿时停止。 */
  constructor(private readonly view: DataView, private readonly submittedId: OriginalKey, source: CompanionSource) {
    this.kind = source === 'database' ? 'database' : 'navigation'
    const row = view.getEditingRow(submittedId)
    if (!row || !view.dirtyTracking.isPendingCreate(submittedId)) throw Error(`${this.label}缺少原新增行`)
    if (source === 'database') {
      this.expected = databaseFields.map(field => ({field, value: row[field]}))
      return
    }
    // 根的应用键和父键由正式视图作用域填充，其余字段与初始化共用同一份登记值。
    const values = {...source.navigation, SysId: submittedId, prowid: '000000'}
    this.expected = Object.entries(values).map(([field, value]) => ({field, value}))
    if (view.getPkKey(row) !== submittedId || this.expected.some(({field, value}) => !Object.is(row[field], value))) {
      throw Error('导航根草稿与原应用登记不一致')
    }
  }

  /** 标记应用主记录是否已有受理依据。 */
  get accepted(): boolean {return this.applied}
  /** 标记继续处理前是否还需按原键回读。 */
  get needsReadback(): boolean {return !this.read}
  /** 由正式回执确认的应用标识。 */
  get confirmedId(): OriginalKey | undefined {return this.read ? this.savedId : undefined}
  private get label(): string {return this.kind === 'database' ? '默认数据库' : '导航根'}

  /** 核对回执后记录创建结果。 */
  accept(journal: DataSetSaveJournal, receipts: ReadonlyArray<Readonly<DataSetSaveChangesViewResult>>): void {
    const {view, submittedId} = this
    const matchesView = (item: Readonly<{tableName: string; viewId: string}>) => item.tableName === view.tableName && item.viewId === view.viewId
    if (this.applied || !journal.views.some(item => matchesView(item) && item.state === 'applied'
      && item.ids.length === 1 && item.ids[0] === submittedId)) return
    this.applied = true
    const savedId = companionReceiptKey({journal, receipts, view, submittedId, added: true})
    if (this.kind === 'database' || savedId === submittedId) this.savedId = savedId
  }

  /** 按确认的原始应用标识核验关联记录。 */
  async verify(appId: string): Promise<void> {
    if (this.read) return
    const id = this.savedId
    try {
      if (id === undefined) throw Error('新增回执缺少对应的正式键')
      await withQueryView(this.view, 'applicationCompanion', async view => {
        const key = view.primaryKey, fields = [key, ...this.expected.map(item => item.field)]
        view.queryConfig = {...view.queryConfig, cacheType: 'none', fields}
        view.queryContext = {...view.queryContext, appId}
        const result = await view.requestRefresh({defer: false})
        if (result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '未完成独立读取')
        const row = view.rows[0]
        if (!row || !view.isCompleteResult(1)
          || row[key] !== id || view.getPkKey(row) !== id) throw Error('未返回唯一原记录')
        view.captureReadRow(row, fields)()
        if (this.expected.some(({field, value}) => !Object.hasOwn(row, field) || !Object.is(row[field], value))) {
          throw Error('回读字段与原提交不一致')
        }
        this.read = true
      })
    } catch (cause) {
      throw Error(`${this.label}回读未确认：${cause instanceof Error ? cause.message : String(cause)}`)
    }
  }
}

/** 关联分项可分别结算。只从原视图唯一、操作计数一致的分项取得正式键。 */
export function companionReceiptKey(input: Readonly<{
  journal: DataSetSaveJournal
  receipts: ReadonlyArray<Readonly<DataSetSaveChangesViewResult>>
  view: DataView
  submittedId: OriginalKey
  added: boolean
}>): OriginalKey | undefined {
  const {journal, receipts, view, submittedId, added} = input
  const matches = (item: Readonly<{tableName: string; viewId: string}>) => item.tableName === view.tableName && item.viewId === view.viewId
  const entries = journal.views.filter(matches), results = receipts.filter(matches)
  const [entry] = entries, [receipt] = results
  if (entries.length !== 1 || !entry?.completed || entry.state !== 'applied' || entry.confirmedCount !== 1
    || entry.ids.length !== 1 || entry.ids[0] !== submittedId || results.length !== 1
    || receipt?.failedCount !== 0 || receipt.failedEditingRows !== 0 || receipt.failedIds.length !== 0 || receipt.deletedCount !== 0
    || receipt.createdCount !== (added ? 1 : 0) || receipt.savedCount !== (added ? 0 : 1)) return undefined
  const identities = receipt.createdIdentities
  if (!added) return identities?.length ? undefined : submittedId
  const identity = identities?.[0]
  return identities?.length === 1 && identity?.submittedId === submittedId && identity.savedId !== '' ? identity.savedId : undefined
}
