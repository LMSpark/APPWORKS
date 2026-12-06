/**
 * @module app:views/features/shared/runtime/use-scoped-record-detail
 * 职责：从原列表查询打开同一场景内的唯一正式详情。
 * 边界：调用者声明详情键及业务校验。关闭、重查或导航变动后释放原读取。
 */
import {onBeforeUnmount, ref, shallowRef, toRaw, watch} from 'vue'
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import type {useFeaturePageRuntime} from './use-feature-page-runtime'

type RecordDetailScope = Readonly<{
  queryContext: Readonly<Record<string, string>>
  rowConditions: Readonly<Record<string, string>>
}>

type DetailResultValidator = NonNullable<DataView['validateQueryResult']>
type DetailRead<Row> = Readonly<{
  rows: readonly Row[]
  total: number
  countReported?: boolean | undefined
  nextPageAvailable?: boolean | undefined
}>
type RecordDetailOptions = Readonly<{
  host: ReturnType<typeof useFeaturePageRuntime>
  detailKey: string
  keyParameter: string
  primaryKey: string
  recordName: string
  /** 常驻范围参与详情请求及两次原行的核对，不传列表临时筛选。 */
  readScope?: (list: DataView) => RecordDetailScope
  validateDetail?: DetailResultValidator
}>

type DetailOpening = Readonly<{view: DataView; release: () => void}>

/** 列表和详情共用同一正式模型和主键；详情只接纳有完整计数的原行。 */
export function useScopedRecordDetail(options: RecordDetailOptions) {
  const {ready, session, viewKey} = options.host
  const {detailKey, keyParameter, primaryKey, recordName} = options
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
    if (current && !current.view.destroyed) current.view.resetState()
    detailReady.value = false
    detailLoading.value = false
    detailError.value = ''
  }

  async function openDetail(row: DataRow): Promise<void> {
    closeDetail(false)
    selectionError.value = ''
    const runtime = ready.value ? session.runtime : undefined
    const list = runtime?.resolveView(viewKey.value), detail = runtime?.resolveView(detailKey)
    const original = toRaw(row), id = original[primaryKey]
    if (!runtime || !list?.dataTable || detail?.dataTable !== list.dataTable
      || list.primaryKey !== primaryKey || detail.primaryKey !== primaryKey || typeof id !== 'string' || !id.trim()) {
      selectionError.value = `无法按正式${recordName}键打开详情`
      return
    }
    let assertOriginal: () => void
    let scope: RecordDetailScope | undefined
    try {
      scope = options.readScope?.(list)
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
    const requireOriginalRow = <Row extends Readonly<Record<string, unknown>>>(read: DetailRead<Row>): Row => {
      const [saved] = read.rows
      if (!saved || read.countReported !== true || read.nextPageAvailable === true || read.total !== 1
        || read.rows.length !== 1 || saved[primaryKey] !== id) throw Error(`未能按原${recordName}键确认唯一详情`)
      return saved
    }
    const validate: DetailResultValidator = async result => {
      if (previousValidation) await previousValidation(result)
      if (options.validateDetail) await options.validateDetail(result)
      if (opening.value !== attempt || !session.isCurrent(runtime)) throw Error(`原${recordName}详情入口已失效`)
      assertOriginal()
      const resultRow = requireOriginalRow(result)
      if (result.rowKey(resultRow) !== id) throw Error(`未能按原${recordName}键确认唯一详情`)
      const unreadable = requiredFields.find(field => result.readFieldAccess(resultRow, field) !== 'visible')
      if (unreadable) throw Error(`原正式字段不可读：${unreadable}`)
      if (conditions.some(([field, value]) => resultRow[field] !== value)) throw Error(`${recordName}与原查询范围不一致`)
    }
    const attempt = {view: detail, release() {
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
      detail.queryContext = {...scope?.queryContext, [keyParameter]: id}
      const result = await detail.requestRefresh({defer: false})
      if (opening.value !== attempt || !session.isCurrent(runtime)) return
      assertOriginal()
      if (!result.success || result.refreshStatus !== 'read') throw detail.loadingError ?? Error(`${recordName}详情未读取完成`)
      const saved = requireOriginalRow(detail)
      if (detail.getPkKey(saved) !== id) throw Error(`未能按原${recordName}键确认唯一详情`)
      const assertDetail = captureScopedRow(detail, saved, scope)
      detail.setCurrentRow(saved)
      if (opening.value !== attempt || !session.isCurrent(runtime)) return
      assertOriginal()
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
  return {opening, selectionError, detailError, detailLoading, detailReady, openDetail, closeDetail}
}
