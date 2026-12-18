/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-view-application-picker
 * 职责：视图设计用独立分页视图选择应用，按原键查询应用名称。
 * 边界：只向打开选择器时的设计行暂存应用键，名称读取不改变应用目录的选择。
 * AI用途：按原应用键查名称，确认候选和编辑目标在选择期间均未失效。
 */
import {computed, ref, shallowRef, watch} from 'vue'
import type {DataViewEntityPickerProof} from '@spark-appworks/spark-component'
import {buildDataViewKey, type DataRow} from '@spark-appworks/spark-data'
import {
  DATABASE_CATALOG_APP_SYSTEM_MODEL, DATABASE_VIEW_APPLICATION_CANDIDATES, DATABASE_VIEW_APPLICATION_LABEL,
} from '@/platform-adapters/resources/database/catalog/table-view'
import type {TableAndViewState} from './use-table-and-view-state'
import type {TableAndViewAction} from './use-table-and-view-action'

const labelFields = ['AppDesc', 'AppName'] as const
/** 操作只对打开窗口时的目录行和执行域有效。名称来自本次按键读取的正式行。 */
export function useViewApplicationPicker(state: TableAndViewState, action: TableAndViewAction) {
  const {viewDesignOpen, viewView, dataSet, revision, generations} = state
  const candidate = computed(() => dataSet.value?.getView(DATABASE_CATALOG_APP_SYSTEM_MODEL, DATABASE_VIEW_APPLICATION_CANDIDATES))
  const labelView = computed(() => dataSet.value?.getView(DATABASE_CATALOG_APP_SYSTEM_MODEL, DATABASE_VIEW_APPLICATION_LABEL))
  const candidateKey = computed(() => buildDataViewKey(DATABASE_CATALOG_APP_SYSTEM_MODEL, DATABASE_VIEW_APPLICATION_CANDIDATES, state.catalogScenarioId.value))
  const designRow = computed(() => {
    revision.value
    const catalog = viewView.value
    if (!viewDesignOpen.value || catalog?.getSelectedValues().length !== 1) return undefined
    const [key] = catalog.getSelectedValues()
    const matches = catalog.rows.filter(row => catalog.getPkKey(row) === key)
    return matches.length === 1 ? matches[0] : undefined
  })
  const applicationId = computed(() => {
    revision.value
    const row = designRow.value
    if (!row || viewView.value?.fieldAccess(row, 'modid').read !== 'visible') return ''
    return typeof row['modid'] === 'string' ? row['modid'] : ''
  })
  const labelLoaded = ref(false)
  let labelGeneration = 0
  watch([labelView, applicationId, viewDesignOpen], async ([view, id, opened], _, onCleanup) => {
    const request = ++labelGeneration
    onCleanup(() => { labelGeneration++ })
    labelLoaded.value = false
    const pk = view?.effectivePkFields[0]
    if (!opened || id === '' || id.trim() !== id || view?.effectivePkFields.length !== 1 || !pk) return
    try {
      const result = await view.loadFromServer({page: 1, pageSize: 2, filter: {field: pk, operator: 'eq', value: id}})
      if (request === labelGeneration) labelLoaded.value = result.success
    } catch { /* 名称查询失效时，仍可呈现原设计行的可读应用键。 */ }
  }, {immediate: true})
  const selectedApplicationLabel = computed(() => {
    revision.value
    const id = applicationId.value
    const view = labelView.value
    const row = view?.rows[0]
    const pk = view?.reportedPrimaryKey
    if (!id || !labelLoaded.value || !view?.isCompleteResult(1) || !row || !pk
      || view.effectivePkFields[0] !== pk || row[pk] !== id || view.getPkKey(row) !== id) return id
    try { view.captureReadRow(row, [pk, ...labelFields])() } catch { return id }
    const desc = row['AppDesc'], name = row['AppName']
    return typeof desc === 'string' && desc && typeof name === 'string' && name ? `${desc}[${name}]` : id
  })

  const target = shallowRef<{readId: () => string; isCurrent: () => boolean}>()
  function closePicker(): void { target.value = undefined }
  watch([viewDesignOpen, viewView, designRow], closePicker, {flush: 'sync'})
  function openPicker(): void {
    const view = viewView.value
    const row = designRow.value
    const pk = view?.reportedPrimaryKey
    const id = view && row ? view.getPkKey(row) : undefined
    try {
      if (!candidate.value || !view || !row || typeof id !== 'string' || !pk) throw new Error('缺少视图设计目标或正式应用候选')
      const assertResult = view.captureReadResult()
      const generation = generations.selection
      const assertTarget = () => {
        assertResult()
        if (viewView.value !== view || designRow.value !== row || generations.selection !== generation
          || view.effectivePkFields.length !== 1 || pk !== view.effectivePkFields[0] || view.getPkKey(row) !== id) {
          throw new Error('原视图设计目标已变化')
        }
        const access = view.fieldAccess(row, 'modid')
        if (view.fieldAccess(row, pk).read !== 'visible' || access.read !== 'visible' || access.write !== 'allowed'
          || view.hasUnconfirmedSave || view.commitMode !== 'staged') throw new Error('原视图的应用字段不可编辑')
      }
      assertTarget()
      const original = row['modid']
      state.actionError.value = ''
      const readId = () => {
        assertTarget()
        if (row['modid'] !== original) throw new Error('原视图的应用草稿已变化')
        return id
      }
      target.value = {
        readId,
        isCurrent() {
          if (target.value?.readId !== readId) return false
          try {readId(); return true} catch {return false}
        },
      }
    } catch (cause) { state.actionError.value = cause instanceof Error ? cause.message : String(cause) }
  }
  async function chooseApplication(row: DataRow, proof: DataViewEntityPickerProof): Promise<void> {
    await action.act(async () => {
      const view = viewView.value
      const captured = target.value
      if (!captured || !view) throw new Error('原视图设计目标已关闭')
      proof.assertCurrent()
      const id = captured.readId()
      const appId = candidate.value?.getPkKey(row)
      if (typeof appId !== 'string' || appId === '' || appId.trim() !== appId) throw new Error('所选应用缺少正式主键')
      if (designRow.value?.['modid'] !== appId && await view.editRowById(id, {modid: appId}) !== true) throw new Error('应用字段未暂存')
      if (target.value === captured) closePicker()
    })
  }
  return {target, openPicker, closePicker, chooseApplication, selectedApplicationLabel, candidateKey, labelFields}
}
