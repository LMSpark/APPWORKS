/**
 * @module app:views/features/data-platform/data-set-management/design/ui/use-data-set-design-state
 * 职责：数据空间设计页的共享页面状态（ref、选择、待处理标志与视图读取入口），供各簇组合函数显式接收。
 * 边界：只持有本次页面实例的 UI 状态与只读投影；不读取数据、不保存，也不创建全局单例。
 * AI用途：新增设计页状态时先判断是否被多个簇共用；仅单簇使用的状态留在该簇内。
 */
import {computed, ref, shallowRef} from 'vue'
import {buildDataViewKey, type DataView} from '@spark-appworks/spark-data'
import type {ScenarioDefinitionDocument} from '@spark-appworks/spark-project-model'
import type {LowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/view-design/lowcode-data-space-view-design'
import type {DataSpaceLayoutEdit} from '../graph/data-space-layout-edit'
import type {DataSpaceWorkbench} from '../workbench/data-space-workbench'

/** 页面状态的宿主输入：目标空间 ID 与页面实例存活/代次读取，均为只读回调。 */
export type DataSetDesignStateOptions = Readonly<{
  /** 宿主传入的唯一目标空间 ID。 */
  targetId: () => string
  /** 页面实例仍存活；卸载后异步结果不得再写入。 */
  isActive: () => boolean
  /** 当前重新打开代次；迟到结果据此丢弃。 */
  currentGeneration: () => number
}>

/** 创建数据空间设计页的共享状态；每个页面实例各自创建一份。 */
export function useDataSetDesignState(options: DataSetDesignStateOptions) {
  const {isActive, currentGeneration} = options
  const session = shallowRef<LowcodeDataSpaceDesignSession | null>(null)
  const historyDocument = shallowRef<ScenarioDefinitionDocument | null>(null)
  const historyOpen = ref(false), historyPending = ref(false)
  const loading = ref(false)
  const definitionLoading = ref(false)
  const workspaceLoading = ref(false)
  const busy = ref(false)
  const error = ref('')
  const gateStatus = computed(() => {
    if (loading.value) return '正在读取空间定义…'
    if (definitionLoading.value) return '正在读取画布关系…'
    if (workspaceLoading.value) return '正在读取工作区数据…'
    return ''
  })
  const actionError = ref('')
  const actionMessage = ref('')
  const apiMessage = ref('')
  const selectedId = ref('space')
  const graphRemovalOnly = ref(false)
  const treeOptions = computed<Record<string, unknown>>(() => ({
    defaultExpandedKeys: ['space', 'models', selectedId.value], highlightCurrent: true, expandOnClickNode: false,
  }))
  const navigationView = shallowRef<DataView>()
  const navigationViewKey = computed(() => navigationView.value
    ? buildDataViewKey(navigationView.value.tableName, navigationView.value.viewId, session.value?.metadataDataSet.scenarioId) : undefined)
  const revision = ref(0)
  const showDirectory = ref(false)
  const workbench = shallowRef<DataSpaceWorkbench>()
  const workbenchError = ref('')
  const workbenchKey = computed(() => workbench.value ? buildDataViewKey(workbench.value.view.tableName, 'default', session.value?.metadataDataSet.scenarioId) : undefined)
  const layoutEdit = shallowRef<DataSpaceLayoutEdit>()
  const layoutError = ref(''), layoutMessage = ref('')
  const layoutPreview = shallowRef<Awaited<ReturnType<DataSpaceLayoutEdit['preview']>>>()
  const viewEditorPending = ref(false)
  const sourceEditorPending = ref(false)
  const fieldEditorPending = ref(false)
  const fieldCreatePending = ref(false)
  const modelEditorPending = ref(false)
  const modelRequestPending = ref(false)
  const computedConfigPending = ref(false)
  const modelRenamePending = ref(false)
  const dataProcessPending = ref(false)
  const arrayEditorPending = ref(false)
  const modelConfigPending = computed(() => modelEditorPending.value || modelRequestPending.value || modelRenamePending.value || dataProcessPending.value || computedConfigPending.value || arrayEditorPending.value)
  const modelCreatePending = ref(false)
  const modelSourcePending = ref(false)
  const activeRemovalId = ref('')
  const activeFieldRemovalId = ref('')
  const activeFieldRemovalViewId = ref<'default' | 'modelFields'>('default')
  const removalMessage = ref('')
  const modelRemovalPending = computed(() => !!activeRemovalId.value)
  const relationEditorPending = ref(false)
  const cascadeEditorPending = ref(false)
  const parameterOpen = ref(false)
  const parameterRowEditing = ref(false)
  const modelPreviewOpen = ref(false)
  const detailOpen = ref(false)
  const readError = (cause: unknown) => cause instanceof Error ? cause.message : String(cause)
  const changed = () => {revision.value++}
  function view(table: string): DataView | undefined {return session.value?.metadataDataSet.getView(table, 'default')}
  const fileBindingDirty = computed(() => {revision.value; const bindings = view('DataTableBindingDefinition'); return bindings?.hasEditingChanges() === true || bindings?.dirtyTracking.hasPendingChanges() === true})
  const activeFileSection = ref<string | number>('source')
  const fileFieldEditing = ref(false)
  const targetId = computed(() => options.targetId())
  return {
    session, historyDocument, historyOpen, historyPending, loading, definitionLoading, workspaceLoading, busy, error, gateStatus,
    actionError, actionMessage, apiMessage, selectedId, graphRemovalOnly, treeOptions, navigationView, navigationViewKey, revision,
    showDirectory, workbench, workbenchError, workbenchKey, layoutEdit, layoutError, layoutMessage, layoutPreview,
    viewEditorPending, sourceEditorPending, fieldEditorPending, fieldCreatePending, modelEditorPending, modelRequestPending,
    computedConfigPending, modelRenamePending, dataProcessPending, arrayEditorPending, modelConfigPending, modelCreatePending,
    modelSourcePending, activeRemovalId, activeFieldRemovalId, activeFieldRemovalViewId, removalMessage, modelRemovalPending,
    relationEditorPending, cascadeEditorPending, parameterOpen, parameterRowEditing, modelPreviewOpen, detailOpen,
    targetId, readError, changed, view, fileBindingDirty, activeFileSection, fileFieldEditing, isActive, currentGeneration,
  }
}

/** 共享页面状态的返回形状，各簇组合函数以此接收。 */
export type DataSetDesignState = ReturnType<typeof useDataSetDesignState>
