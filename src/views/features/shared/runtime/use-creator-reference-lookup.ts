/**
 * @module app:views/features/shared/runtime/use-creator-reference-lookup
 * 职责：解析当前列表中可读的创建人引用，将姓名留在同一页面实例的正式人员视图。
 * 边界：仅查询原列表可见引用，人员引用和正式人员主键分别核验。
 * AI用途：跟踪来源刷新、人员视图重查和未解析的创建人。
 */
import {ref, watch} from 'vue'
import {DataViewFilter, RequestState, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'

/** 同一页面调用中的来源视图、创建人引用字段和人员视图定位方式。 */
type CreatorLookup = Readonly<{
  /** 为本次页面提供独立视图的运行实例。 */
  runtime: () => PageRuntime | undefined
  /** 定位创建人信息的来源视图。 */
  sourceKey: () => DataViewKey
  /** 在候选记录中用于匹配身份的键。 */
  lookupKey: DataViewKey
  /** 原记录中引用创建人的字段。 */
  referenceField: string
}>

/** 判定值为可用正式行键：非空白字符串或有限数字。 */
export function isKey(value: unknown): value is string | number {
  return typeof value === 'string' ? value.trim().length > 0 : typeof value === 'number' && Number.isFinite(value)
}

/** 业务引用匹配人员 rowid，正式行身份以该人员模型登记的主键校验。 */
export function useCreatorReferenceLookup(options: CreatorLookup) {
  const lookupIssue = ref('')
  const unresolvedCreators = ref(false)
  let retry: (() => void) | undefined

  watch([options.runtime, options.sourceKey], ([runtime, sourceKey], _previous, onCleanup) => {
    lookupIssue.value = ''
    unresolvedCreators.value = false
    if (!runtime || runtime.destroyed) return
    const source = runtime.resolveView(sourceKey)
    const users = runtime.resolveView(options.lookupKey)
    if (!source || !users || source.dataSet !== users.dataSet) {
      lookupIssue.value = '缺少当前场景的正式创建人视图'
      return
    }

    const validateOwnerResult = users.validateQueryResult
    let generation = 0
    let assertSource: (() => void) | undefined
    const clear = () => {
      generation++
      assertSource = undefined
      if (users.destroyed) return
      users.validateQueryResult = validateOwnerResult
      users.resetState()
    }
    const reload = (state: RequestState): void => {
      clear()
      lookupIssue.value = ''
      unresolvedCreators.value = false
      if (state !== RequestState.Loaded || runtime.destroyed || users.destroyed) return
      const request = generation
      const isCurrent = () => request === generation && !runtime.destroyed && options.runtime() === runtime
      const load = async () => {
        const original = source.captureReadResult()
        assertSource = original
        const references = visibleReferences(source, options.referenceField)
        if (references.size === 0) return
        if (users.primaryKey !== 'ID') throw Error('创建人视图缺少正式人员主键 ID')
        const assertCurrent = () => {
          if (!isCurrent()) throw Error('创建人查询已失效')
          original()
        }
        users.validateQueryResult = async result => {
          await validateOwnerResult?.(result)
          assertCurrent()
          if (!result.countReported || result.total !== result.rows.length || result.nextPageAvailable === true) {
            throw Error('创建人查询未返回完整结果')
          }
          const seenReferences = new Set<string | number>()
          const seenPeople = new Set<string | number>()
          for (const row of result.rows) {
            const key = result.rowKey(row), reference = row['rowid']
            if (!isKey(key) || row[users.primaryKey] !== key || result.readFieldAccess(row, users.primaryKey) !== 'visible'
              || result.readFieldAccess(row, 'rowid') !== 'visible' || !isKey(reference)
              || !references.has(reference) || seenReferences.has(reference) || seenPeople.has(key)) {
              throw Error('创建人查询返回了无法确认的人员键')
            }
            seenReferences.add(reference)
            seenPeople.add(key)
          }
        }
        users.filterExpression = DataViewFilter.condition({field: 'rowid', operator: 'in', value: [...references]}).toJSON()
        const result = await users.requestRefresh({defer: false})
        assertCurrent()
        if (result.refreshStatus !== 'read') throw users.loadingError ?? Error('创建人查询未取得当前结果')
        const readable = users.rows.filter(row => users.fieldAccess(row, 'UserName').read === 'visible' && isKey(row['UserName']))
        unresolvedCreators.value = readable.length !== references.size
      }
      void load().catch(cause => {
        if (isCurrent()) lookupIssue.value = cause instanceof Error ? cause.message : String(cause)
      })
    }
    const onConfigured = () => {
      try {assertSource?.()}
      catch {reload(RequestState.Idle)}
    }
    retry = () => reload(source.requestState)
    source.events.on('requestStateChanged', reload)
    source.events.on('configChanged', onConfigured)
    onCleanup(() => {
      retry = undefined
      source.events.off('requestStateChanged', reload)
      source.events.off('configChanged', onConfigured)
      clear()
    })
    reload(source.requestState)
  }, {immediate: true})

  function retryCreators(): boolean {
    if (!retry) return false
    retry()
    return true
  }
  return {lookupIssue, unresolvedCreators, retryCreators}
}

function visibleReferences(source: DataView, field: string): Set<string | number> {
  return new Set(source.rows.flatMap(row => {
    if (source.fieldAccess(row, field).read !== 'visible') return []
    const reference = row[field]
    return isKey(reference) ? [reference] : []
  }))
}
