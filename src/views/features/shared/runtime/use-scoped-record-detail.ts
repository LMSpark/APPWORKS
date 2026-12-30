/**
 * @module app:views/features/shared/runtime/use-scoped-record-detail
 * 职责：从原列表查询打开同一场景内的唯一正式详情。
 * 边界：调用者声明详情键及业务校验。关闭、重查或导航变动后释放原读取。
 * AI用途：核对原行、常驻范围及唯一详情，识别切换后的失效读取。
 */
import {onBeforeUnmount, ref, shallowRef, toRaw, watch} from 'vue'
import type {DataRow, DataView, DataViewKey} from '@spark-appworks/spark-data'
import type {useFeaturePageRuntime} from './use-feature-page-runtime'

/** 详情请求所需的常驻参数及原列表和详情共同满足的字段条件。 */
type RecordDetailScope = Readonly<{
  /** 保留用于本次详情读取的原查询上下文。 */
  queryContext: Readonly<Record<string, string>>
  /** 限定允许载入的目标记录条件。 */
  rowConditions: Readonly<Record<string, string>>
}>

/** 在原视图校验之外对本次详情结果执行的业务核验。 */
type DetailResultValidator = NonNullable<DataView['validateQueryResult']>
type DetailRead<Row> = Readonly<{
  rows: readonly Row[]
  total: number
  countReported?: boolean | undefined
  nextPageAvailable?: boolean | undefined
}>
/** 指定列表入口、详情视图、正式键和范围校验的宿主约定。 */
type RecordDetailOptions = Readonly<{
  /** 向当前详情页提供视图解析的宿主。 */
  host: Readonly<{ready: ReturnType<typeof useFeaturePageRuntime>['ready']; session: ReturnType<typeof useFeaturePageRuntime>['session']; viewKey: Readonly<{value: DataViewKey | undefined}>}>
  /** 定位详情数据所需的声明键。 */
  detailKey: DataViewKey | undefined
  /** 从页面输入取得目标行键的参数名。 */
  keyParameter: string
  /** 按记录合同定位目标的主键字段。 */
  primaryKey: string
  /** 覆盖默认的非空文本键校验，仅由正式模型明确允许的页面传入。 */
  isValidPrimaryKey?: (value: unknown) => value is string | number
  /** 用于编辑和回读提示的对象名称。 */
  recordName: string
  /** 可显式纳入同表的另一命名视图，并沿该视图核对原行。 */
  alternateSourceKey?: DataViewKey
  /** 常驻范围参与详情请求及两次原行的核对，不传列表临时筛选。 */
  readScope?: (list: DataView, original: Readonly<DataRow>) => RecordDetailScope
  /** 读取后核对详情记录身份与范围。 */
  validateDetail?: DetailResultValidator
}>

type DetailOpening = Readonly<{view: DataView; id: string | number; assertCurrent: () => void; release: () => void}>

function isNonEmptyTextPrimaryKey(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

function detailQueryShape(view: DataView): string {
  return JSON.stringify([view.scopeFilter, view.filterExpression, view.sortExpression,
    view.page, view.pageSize, view.queryConfig, view.fieldProjection])
}

/** 列表和详情共用同一正式模型和主键；详情只接纳有完整计数的原行。 */
export function useScopedRecordDetail(options: RecordDetailOptions) {
  const {ready, session, viewKey} = options.host
  const {detailKey, keyParameter, primaryKey, recordName} = options
  const isValidPrimaryKey = options.isValidPrimaryKey ?? isNonEmptyTextPrimaryKey
  const opening = shallowRef<DetailOpening>()
  const selectionError = ref(''), detailError = ref(''), detailLoading = ref(false), detailReady = ref(false)

  function captureScopedRow(view: DataView, row: DataRow, scope?: RecordDetailScope): () => void {
    const conditions = Object.entries(scope?.rowConditions ?? {})
    const assertRow = view.captureReadRow(row, [primaryKey, ...conditions.map(([field]) => field)])
    if (conditions.some(([field, value]) => row[field] !== value)) throw Error(`${recordName}与原查询范围不一致`)
    return assertRow
  }

  function closeDetail(open: boolean): void {
    if (open) return
    const current = opening.value
    opening.value = undefined
    current?.release()
    if (current && !current.view.destroyed && !current.view.hasUnconfirmedSave
      && !current.view.hasEditingChanges() && !current.view.dirtyTracking.hasPendingChanges()) current.view.resetState()
    detailReady.value = false
    detailLoading.value = false
    detailError.value = ''
  }

  async function openFrom(row: DataRow, readSourceKey: () => DataViewKey | undefined): Promise<void> {
    closeDetail(false)
    selectionError.value = ''
    const runtime = ready.value ? session.runtime : undefined
    const sourceKey = readSourceKey()
    const list = sourceKey ? runtime?.resolveView(sourceKey) : undefined, detail = detailKey ? runtime?.resolveView(detailKey) : undefined
    const original = toRaw(row), id = original[primaryKey]
    if (!runtime || !sourceKey || !list?.dataTable || detail?.dataTable !== list.dataTable
      || list.primaryKey !== primaryKey || detail.primaryKey !== primaryKey || !isValidPrimaryKey(id) || list.getPkKey(original) !== id) {
      selectionError.value = `无法按正式${recordName}键打开详情`
      return
    }
    if (detail.hasUnconfirmedSave || detail.hasEditingChanges() || detail.dirtyTracking.hasPendingChanges()) {
      selectionError.value = `原${recordName}详情仍有待处理的保存或编辑`
      return
    }
    let assertOriginal: () => void
    let scope: RecordDetailScope | undefined
    try {
      scope = options.readScope?.(list, original)
      assertOriginal = captureScopedRow(list, original, scope)
    } catch {
      selectionError.value = `当前查询的原${recordName}键不可读取或已失效`
      return
    }
    const onListChanged = () => {
      try {assertOriginal()} catch {closeDetail(false)}
    }
    const previousValidation = detail.validateQueryResult
    const conditions = Object.entries(scope?.rowConditions ?? {})
    const requiredFields = [primaryKey, ...conditions.map(([field]) => field)]
    const originalTable = detail.dataTable
    const originalScope = JSON.stringify(scope)
    const queryShape = detailQueryShape(detail)
    const context = {...scope?.queryContext, [keyParameter]: id}
    const parameters = Object.entries(context)
    const assertCurrent = (): void => {
      if (opening.value !== attempt || !ready.value || !session.isCurrent(runtime)
        || readSourceKey() !== sourceKey || runtime.resolveView(sourceKey) !== list || !detailKey || runtime.resolveView(detailKey) !== detail) {
        throw Error(`原${recordName}详情入口已失效`)
      }
      assertOriginal()
      if (detail.destroyed || detail.dataTable !== originalTable || list.dataTable !== originalTable
        || detail.primaryKey !== primaryKey || detail.validateQueryResult !== validate
        || detail.filterExpression !== undefined || detailQueryShape(detail) !== queryShape
        || JSON.stringify(options.readScope?.(list, original)) !== originalScope
        || Object.keys(detail.queryContext).length !== parameters.length
        || parameters.some(([key, value]) => detail.queryContext[key] !== value)) {
        throw Error(`原${recordName}详情查询范围已变化`)
      }
    }

    const requireOriginalRow = <Row extends Readonly<Record<string, unknown>>>(read: DetailRead<Row>): Row => {
      const [saved] = read.rows
      if (!saved || read.countReported !== true || read.nextPageAvailable === true || read.total !== 1
        || read.rows.length !== 1 || saved[primaryKey] !== id) throw Error(`未能按原${recordName}键确认唯一详情`)
      return saved
    }
    const validate: DetailResultValidator = async result => {
      assertCurrent()
      if (previousValidation) await previousValidation(result)
      if (options.validateDetail) await options.validateDetail(result)
      assertCurrent()
      const resultRow = requireOriginalRow(result)
      if (result.rowKey(resultRow) !== id) throw Error(`未能按原${recordName}键确认唯一详情`)
      const unreadable = requiredFields.find(field => result.readFieldAccess(resultRow, field) !== 'visible')
      if (unreadable) throw Error(`原正式字段不可读：${unreadable}`)
      if (conditions.some(([field, value]) => resultRow[field] !== value)) throw Error(`${recordName}与原查询范围不一致`)
    }
    const attempt = {view: detail, id, assertCurrent, release() {
      if (!detail.destroyed && detail.validateQueryResult === validate) detail.validateQueryResult = previousValidation
      list.events.off('requestStateChanged', onListChanged)
      list.events.off('configChanged', onListChanged)
    }}
    opening.value = attempt
    detail.validateQueryResult = validate
    list.events.on('requestStateChanged', onListChanged)
    list.events.on('configChanged', onListChanged)
    detailLoading.value = true
    try {
      // 写入参数会同步通知订阅者。用捕获的原输入核对派发范围和后续结果。
      detail.queryContext = context
      assertCurrent()
      const result = await detail.requestRefresh({defer: false})
      assertCurrent()
      if (!result.success || result.refreshStatus !== 'read') throw detail.loadingError ?? Error(`${recordName}详情未读取完成`)
      const saved = requireOriginalRow(detail)
      if (detail.getPkKey(saved) !== id) throw Error(`未能按原${recordName}键确认唯一详情`)
      const assertDetail = captureScopedRow(detail, saved, scope)
      detail.setCurrentRow(saved)
      assertCurrent()
      assertDetail()
      detailReady.value = true
    } catch (cause) {
      if (opening.value === attempt) detailError.value = cause instanceof Error ? cause.message : String(cause)
    } finally {
      if (opening.value === attempt) detailLoading.value = false
    }
  }

  watch(ready, value => {if (!value) closeDetail(false)})
  onBeforeUnmount(() => closeDetail(false))
  return {
    opening, selectionError, detailError, detailLoading, detailReady, closeDetail,
    openDetail(row: DataRow) {return openFrom(row, () => viewKey.value)},
    openAlternateDetail(row: DataRow) {return openFrom(row, () => options.alternateSourceKey)},
  }
}
