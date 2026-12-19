/**
 * @module app:views/features/data-platform/data-set-management/design/ui/use-data-set-design-selection
 * 职责：设计层次的选择与定义窗口：切换前的未处理阻断、按需读取定义视图、打开/关闭定义窗口与当前选中节点。
 * 边界：选择只寻址；不授予权限，不把层次节点当正式身份；读取失败呈现为错误而非空结果。
 * AI用途：目录点击无反应、“请先处理…再切换定义”提示或定义窗口无法关闭时从这里入手。
 */
import {computed, watch} from 'vue'
import type {RTreeProps} from '@spark-appworks/spark-component'
import type {DataSetDesignHierarchy, DataSetDesignNode} from './use-data-set-design-hierarchy'
import type {DataSetDesignLayout} from './use-data-set-design-layout'
import type {DataSetDesignPending} from './use-data-set-design-pending'
import type {DataSetDesignState} from './use-data-set-design-state'

/** 选择簇输入：共享页面状态与前序簇。 */
export type DataSetDesignSelectionOptions = Readonly<{
  /** 本次设计会话持有的选择与编辑状态。 */
  state: DataSetDesignState
  /** 按父子层级组织的模型结构。 */
  hierarchy: DataSetDesignHierarchy
  /** 当前尚未完成的编辑或写入。 */
  pending: DataSetDesignPending
  /** 保存关系图节点与连线的布局。 */
  layout: DataSetDesignLayout
}>

/** 创建选择簇；注册选中节点消失后的模型回退观察。 */
export function useDataSetDesignSelection(options: DataSetDesignSelectionOptions) {
  const {
    session, busy, error, selectedId, graphRemovalOnly, detailOpen, parameterOpen, modelPreviewOpen, workspaceLoading,
    definitionLoading, activeFieldRemovalId, cascadeEditorPending, relationEditorPending, viewEditorPending, fileBindingDirty,
    fileFieldEditing, sourceEditorPending, fieldEditorPending, fieldCreatePending, modelConfigPending, modelSourcePending,
    dataProcessPending, modelCreatePending, modelRemovalPending, layoutEdit, view, changed, readError, isActive,
  } = options.state
  const {findNode} = options.hierarchy
  const {hasPending, definitionPending} = options.pending
  const {layoutPending, layoutState, rebuildPreview, unboundSelectedId, unboundEdgeSelectedId} = options.layout
  const canCloseDefinition = computed(() => !(unboundSelectedId.value || unboundEdgeSelectedId.value ? definitionPending.value : hasPending.value) && !parameterOpen.value && !modelPreviewOpen.value)
  const definitionVisible = computed({get: () => detailOpen.value, set: value => {if (!value) closeDefinition()}})
  const selectTreeNode: NonNullable<RTreeProps['onNodeClick']> = (...[data, , , control]) => {
    if (typeof data.id === 'string') selectNode(data.id)
    control.cancel = data.id !== selectedId.value
  }
  async function openDefinition(mode: 'edit' | 'remove' = 'edit'): Promise<void> {
    graphRemovalOnly.value = mode === 'remove'
    if (selectedId.value === 'parameters') {
      if (session.value) view('Base_DataSet')?.setCurrentRowById(session.value.targetId)
      detailOpen.value = false; parameterOpen.value = true
    }
    else {
      const current = session.value, selection = selectedId.value
      if (!current) return
      detailOpen.value = false; busy.value = true; workspaceLoading.value = true
      try {
        const node = findNode(selection)
        const ownsModelView = node?.table === 'Base_DataModel' || node?.table === 'DataViewDefinition' || node?.table === 'DataTableBindingDefinition'
        const ownsRelation = selection === 'native-relations' || selection === 'relations' || node?.table === 'DataResourceRelationDefinition'
        const ownsCascade = selection === 'cascades' || node?.table === 'DataViewCascadeDefinition'
        if (ownsRelation) await current.loadRelationDefinitions()
        if (selection !== 'space' && selection !== 'models' && !ownsModelView && !ownsRelation && !ownsCascade && !node?.viewId && !unboundSelectedId.value) await current.loadMetadataViews(selection === 'source-relations'
          ? ['Base_DataModel_Relation'] : ['Base_DataModel_Field', 'Base_DataModel_Relation'])
        if (isActive() && session.value === current && selectedId.value === selection) {detailOpen.value = true; error.value = ''}
      } catch (cause) {if (isActive() && session.value === current) error.value = readError(cause)}
      finally {if (isActive() && session.value === current) {busy.value = false; workspaceLoading.value = false; changed()}}
    }
  }
  function closeDefinition(): void {
    if (canCloseDefinition.value) {detailOpen.value = false; graphRemovalOnly.value = false}
  }
  function selectDirectoryNode(id: string, rowOrEvent?: unknown, event?: unknown): void {
    const clickEvent = event ?? rowOrEvent
    if (clickEvent instanceof Event) clickEvent.stopPropagation()
    selectNode(id)
  }
  function selectNode(id: string, open = true): void {
    if (definitionLoading.value) return
    if (rebuildPreview.value || busy.value) {error.value = '请先完成或取消当前操作，再切换定义'; return}
    const unbound = id.startsWith('unbound:') && layoutEdit.value?.nodes.rows.some(row => row['rowid'] === id.slice(8)) === true
      || id.startsWith('unbound-edge:') && !!layoutEdit.value?.connection(id.slice(13))
    if (layoutPending.value && (!unbound || layoutState.value?.staged)) {error.value = '请先保存、取消或核验当前布局，再切换定义'; return}
    if (id === selectedId.value) {if (open) void openDefinition(); return}
    if (parameterOpen.value) {error.value = '请先保存、关闭或核验当前输入参数，再切换定义'; return}
    if (modelRemovalPending.value || session.value?.hasPendingModelRemovals()) {error.value = '请先取消或核验当前模型删除，再切换定义'; return}
    if (activeFieldRemovalId.value) {error.value = '请先取消或核验当前字段删除，再切换定义'; return}
    if (cascadeEditorPending.value) {error.value = '请先保存或明确处理当前级联草稿，再切换定义'; return}
    if (relationEditorPending.value) {error.value = '请先保存或明确处理当前关系草稿，再切换定义'; return}
    if (viewEditorPending.value) {error.value = '请先保存或明确处理当前视图草稿，再切换定义'; return}
    if (fileBindingDirty.value || fileFieldEditing.value) {error.value = '请先保存、取消或核验当前文件模型配置，再切换定义'; return}
    if (sourceEditorPending.value) {error.value = '请先保存、取消或核验当前来源入参，再切换定义'; return}
    if (fieldEditorPending.value || fieldCreatePending.value) {error.value = '请先保存、取消或核验当前字段配置，再切换定义'; return}
    if (modelConfigPending.value) {error.value = '请先保存、取消或核验当前模型配置，再切换定义'; return}
    if (modelSourcePending.value || session.value?.hasPendingModelSourceEdits()) {error.value = '请先取消预览、替换或核验当前来源，再切换定义'; return}
    if (dataProcessPending.value) {error.value = '请先保存、取消或核验当前数据处理，再切换定义'; return}
    if (modelCreatePending.value || session.value?.hasPendingModelCreate()) {error.value = '请先取消预览、创建或核验本次新增，再切换定义'; return}
    if (findNode(id) || unbound) {selectedId.value = id; error.value = ''; if (open) void openDefinition()}
  }
  const selected = computed((): DataSetDesignNode | undefined => unboundSelectedId.value ? {id: selectedId.value,
    label: String(layoutEdit.value?.nodes.getEditingRow(unboundSelectedId.value)?.['Name'] ?? '待配置模型')}
    : unboundEdgeSelectedId.value ? {id: selectedId.value, label: '节点关系设置'} : findNode(selectedId.value))
  watch(selected, (current, previous) => {
    if (!current && previous?.removalModelId) {
      const model = JSON.stringify(['Base_DataModel', previous.removalModelId])
      if (findNode(model)) {selectedId.value = model; changed()}
    }
  })
  return {
    /** 按树节点定位对象详情。 */
    selectTreeNode,
    /** 按目录原始身份打开目标定义。 */
    openDefinition,
    /** 退出当前定义设计。 */
    closeDefinition,
    /** 按目录节点切换目标空间。 */
    selectDirectoryNode,
    /** 选择关系图中的目标节点。 */
    selectNode,
    /** 当前选中的空间或模型记录。 */
    selected,
    /** 核对定义是否还有待处理变更。 */
    canCloseDefinition,
    /** 控制定义编辑区的显示。 */
    definitionVisible}
}

/** 选择簇的返回形状。 */
export type DataSetDesignSelection = ReturnType<typeof useDataSetDesignSelection>
