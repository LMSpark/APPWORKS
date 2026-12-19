/**
 * @module app:views/features/data-platform/data-set-management/design/ui/use-data-set-design-state
 * 职责：数据空间设计页的共享页面状态（ref、选择、待处理标志与视图读取入口），供各簇组合函数显式接收。
 * 边界：只持有本次页面实例的 UI 状态与只读投影；不读取数据、不保存，也不创建全局单例。
 * AI用途：新增设计页状态时先判断是否被多个簇共用；仅单簇使用的状态留在该簇内。
 */
import {computed, ref, shallowRef} from 'vue'
import {buildDataViewKey, type DataView} from '@spark-appworks/spark-data'
import type {ScenarioDefinitionDocument} from '@spark-appworks/spark-project-model'
import type {LowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/view-design/view-design'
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
    /** 本次打开定义创建的设计会话。 */
    session,
      /** 历史版本编辑所依据的文档。 */
      historyDocument,
      /** 标记版本历史是否已打开。 */
      historyOpen,
      /** 历史版本是否仍有待处理的变更。 */
      historyPending,
      /** 标记当前选择的资源是否仍在装载。 */
      loading,
      /** 场景定义装载是否尚未完成。 */
      definitionLoading,
      /** 标记目标设计工作区是否仍在装载。 */
      workspaceLoading,
      /** 指示当前工作区是否仍在处理任务。 */
      busy,
      /** 保留当前操作的异常原因。 */
      error,
      /** 记录当前设计命令是否满足执行条件。 */
      gateStatus,
    /** 保留本次操作失败的原因。 */
    actionError,
      /** 展示当前操作的处理结果。 */
      actionMessage,
      /** 展示接口配置核对结果。 */
      apiMessage,
      /** 当前目录选中记录的正式标识。 */
      selectedId,
      /** 标记当前关系图是否仅允许移除操作。 */
      graphRemovalOnly,
      /** 用于构建当前目录树的配置。 */
      treeOptions,
      /** 承载当前设计目录的导航视图。 */
      navigationView,
      /** 定位导航目录的视图地址。 */
      navigationViewKey,
      /** 用于核对当前编辑基线的修订号。 */
      revision,
    /** 控制空间目录是否可见。 */
    showDirectory,
      /** 承载当前数据空间各编辑模块的工作台。 */
      workbench,
      /** 工作台装配或操作时出现的异常。 */
      workbenchError,
      /** 切换目标后用于区分工作台实例的键。 */
      workbenchKey,
      /** 本次布局尚未保存的变化。 */
      layoutEdit,
      /** 记录布局处理失败的原因。 */
      layoutError,
      /** 展示当前布局操作的结果。 */
      layoutMessage,
      /** 提交前供核对的布局预览。 */
      layoutPreview,
    /** 命名视图是否仍有待处理的变更。 */
    viewEditorPending,
      /** 数据源配置是否仍有待处理的变更。 */
      sourceEditorPending,
      /** 字段编辑是否仍有待处理的变更。 */
      fieldEditorPending,
      /** 新增字段是否仍有待处理的变更。 */
      fieldCreatePending,
      /** 模型编辑是否仍有待处理的变更。 */
      modelEditorPending,
      /** 模型请求配置是否仍有待处理的变更。 */
      modelRequestPending,
    /** 计算列配置是否仍有待处理的变更。 */
    computedConfigPending,
      /** 模型更名是否仍有待处理的变更。 */
      modelRenamePending,
      /** 数据处理规则是否仍有待处理的变更。 */
      dataProcessPending,
      /** 数组定义是否仍有待处理的变更。 */
      arrayEditorPending,
      /** 模型配置是否仍有待处理的变更。 */
      modelConfigPending,
      /** 新建模型是否仍有待处理的变更。 */
      modelCreatePending,
    /** 模型来源是否仍有待处理的变更。 */
    modelSourcePending,
      /** 当前准备移除的模型标识。 */
      activeRemovalId,
      /** 正在移除的字段标识。 */
      activeFieldRemovalId,
      /** 本次字段移除关联的视图标识。 */
      activeFieldRemovalViewId,
      /** 解释移除操作的影响或结果。 */
      removalMessage,
      /** 删除模型是否仍有待处理的变更。 */
      modelRemovalPending,
    /** 模型关系是否仍有待处理的变更。 */
    relationEditorPending,
      /** 视图级联是否仍有待处理的变更。 */
      cascadeEditorPending,
      /** 控制输入参数编辑器的开关。 */
      parameterOpen,
      /** 标记是否仍有参数行处于编辑中。 */
      parameterRowEditing,
      /** 控制模型查询预览的显示。 */
      modelPreviewOpen,
      /** 标记对象详情是否可见。 */
      detailOpen,
    /** 目录传入的目标数据空间标识。 */
    targetId,
      /** 保留最近一次正式读取异常。 */
      readError,
      /** 标明本次编辑是否改变原始内容。 */
      changed,
      /** 持有当前查询与编辑状态的视图实例。 */
      view,
        /** 文件绑定是否存在未保存的修改。 */
        fileBindingDirty,
        /** 当前文件配置的编辑分区。 */
        activeFileSection,
        /** 标记文件字段是否处于编辑中。 */
        fileFieldEditing,
        /** 检查当前实例仍处于有效会话。 */
        isActive,
        /** 区分当前编辑与过期异步工作的轮次。 */
        currentGeneration,
  }
}

/** 共享页面状态的返回形状，各簇组合函数以此接收。 */
export type DataSetDesignState = ReturnType<typeof useDataSetDesignState>
