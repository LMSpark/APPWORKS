/**
 * @module app:views/features/data-platform/data-set-management/design/ui/use-data-set-design-layout
 * 职责：关系画布的本地布局编辑：未绑定节点/连线、拖动与对齐、布局保存/核验/预览/采用、重建预览与新建模型后的节点绑定。
 * 边界：布局状态由 DataSpaceLayoutEdit 持有；本簇只转发动作并呈现错误，不自行提交布局文件，也不决定模型保存。
 * AI用途：画布拖动、布局保存未确认、重建预览或新建模型后位置未落盘时从这里入手。
 */
import {computed} from 'vue'
import {buildDataViewKey, RequestState} from '@spark-appworks/spark-data'
import type {GraphArrange, GraphNodeMove} from '@spark-appworks/spark-component'
import type {DataSetDesignPending} from './use-data-set-design-pending'
import type {DataSetDesignState} from './use-data-set-design-state'

/** 布局簇输入：共享页面状态与待处理判定。 */
export type DataSetDesignLayoutOptions = Readonly<{
  /** 本次设计会话持有的选择与编辑状态。 */
  state: DataSetDesignState;
  /** 当前尚未完成的编辑或写入。 */
  pending: DataSetDesignPending
}>

/** 创建布局簇。 */
export function useDataSetDesignLayout(options: DataSetDesignLayoutOptions) {
  const {
    session, revision, busy, error, selectedId, detailOpen, parameterOpen, layoutEdit, layoutError, layoutMessage, layoutPreview,
    changed, readError, isActive,
  } = options.state
  const {isPending, definitionPending} = options.pending
  const layoutState = computed(() => {revision.value; return layoutEdit.value?.state()})
  const layoutPending = computed(() => {revision.value; return layoutEdit.value?.pending === true})
  const unboundViewKey = computed(() => layoutEdit.value ? buildDataViewKey(layoutEdit.value.nodes.tableName, 'default', session.value?.metadataDataSet.scenarioId) : undefined)
  const unboundEdgeViewKey = computed(() => layoutEdit.value ? buildDataViewKey(layoutEdit.value.edges.tableName, 'default', session.value?.metadataDataSet.scenarioId) : undefined)
  const unboundEdgeSelectedId = computed(() => {
    revision.value
    const id = selectedId.value.startsWith('unbound-edge:') ? selectedId.value.slice(13) : ''
    return layoutEdit.value?.connection(id) ? id : ''
  })
  const unboundSelectedId = computed(() => {
    revision.value
    const id = selectedId.value.startsWith('unbound:') ? selectedId.value.slice(8) : ''
    return layoutEdit.value?.nodes.rows.some(row => row['rowid'] === id) ? id : ''
  })
  const rebuildPreview = computed(() => {revision.value; return layoutEdit.value?.rebuild})
  const rebuildEdgeViewKey = computed(() => layoutEdit.value ? buildDataViewKey(layoutEdit.value.rebuildEdges.tableName, 'default', session.value?.metadataDataSet.scenarioId) : undefined)
  function addModelNode(): void {
    if (definitionPending.value || parameterOpen.value || detailOpen.value && selectedId.value !== 'models') return
    try {const id = layoutEdit.value?.addNode(); if (id) {selectedId.value = `unbound:${id}`; error.value = ''; changed()}}
    catch (cause) {error.value = readError(cause)}
  }
  function removeUnboundNode(): void {
    if (definitionPending.value || parameterOpen.value || !unboundSelectedId.value) return
    try {layoutEdit.value?.removeNode(unboundSelectedId.value); selectedId.value = 'space'; detailOpen.value = false; error.value = ''; changed()}
    catch (cause) {error.value = readError(cause)}
  }
  function removeUnboundEdge(): void {
    if (definitionPending.value || parameterOpen.value || !unboundEdgeSelectedId.value) return
    try {layoutEdit.value?.removeEdge(unboundEdgeSelectedId.value); selectedId.value = 'space'; detailOpen.value = false; error.value = ''; changed()}
    catch (cause) {error.value = readError(cause)}
  }
  const moveLayout: NonNullable<(event: GraphNodeMove) => void> = position => {
    if (parameterOpen.value || isPending(false)) return
    layoutError.value = ''; layoutMessage.value = ''; layoutPreview.value = undefined
    try {layoutEdit.value?.move(position)} catch (cause) {layoutError.value = readError(cause)}
    changed()
  }
  const arrangeLayout: NonNullable<(event: GraphArrange) => void> = event => {
    if (parameterOpen.value || detailOpen.value || isPending(false) || !layoutEdit.value) {event.control.cancel = true; return}
    layoutError.value = ''; layoutMessage.value = ''; layoutPreview.value = undefined
    try {layoutEdit.value.arrange(event.nodes)} catch (cause) {event.control.cancel = true; layoutError.value = readError(cause)}
    changed()
  }
  async function layoutAction(action: 'save' | 'cancel' | 'verify' | 'preview' | 'adopt'): Promise<void> {
    const editor = layoutEdit.value
    if (!editor || busy.value) return
    busy.value = true; layoutError.value = ''; layoutMessage.value = ''
    try {
      if (action === 'save') {await editor.save(); layoutMessage.value = editor.pending ? '本轮布局保存已确认，仍有修改待保存' : '布局已保存并回读确认'}
      else if (action === 'cancel') {editor.cancel(); layoutMessage.value = '已取消本地布局修改'}
      else if (action === 'verify') {
        await editor.verify()
        layoutMessage.value = editor.pending ? '本轮布局保存已确认，仍有修改待保存；未重复提交' : '布局已回读确认；未重复提交'
      }
      else if (action === 'preview') layoutPreview.value = await editor.preview()
      else if (layoutPreview.value) {await editor.adopt(layoutPreview.value); layoutMessage.value = '已采用远端共享配置'}
      error.value = ''
      if (action !== 'preview') layoutPreview.value = undefined
    } catch (cause) {if (isActive() && layoutEdit.value === editor) layoutError.value = readError(cause)}
    finally {if (isActive() && layoutEdit.value === editor) {busy.value = false; changed()}}
  }
  async function rebuildLayout(action: 'prepare' | 'confirm' | 'cancel'): Promise<void> {
    const editor = layoutEdit.value
    if (!editor || busy.value || action === 'prepare' && (isPending() || parameterOpen.value || detailOpen.value)) return
    busy.value = true; layoutError.value = ''; layoutMessage.value = ''
    try {
      if (action === 'prepare') await editor.prepareRebuild()
      else if (action === 'cancel') editor.cancelRebuild()
      else if (editor.rebuild) {await editor.confirmRebuild(editor.rebuild); layoutMessage.value = editor.pending ? '本轮布局重建已确认，仍有修改待保存' : '布局已重建并回读确认'}
    } catch (cause) {if (isActive() && layoutEdit.value === editor) layoutError.value = readError(cause)}
    finally {if (isActive() && layoutEdit.value === editor) {busy.value = false; changed()}}
  }
  async function selectCreatedModel(id: string): Promise<void> {
    const current = session.value
    if (!current) return
    const pendingId = unboundSelectedId.value, layout = layoutEdit.value
    busy.value = true; error.value = ''
    try {
      if (pendingId) layout?.bindCreatedNode(pendingId, id)
      await current.refresh()
      const directory = current.metadataDataSet.getView('Base_DataModel_Field', 'default')
      if (directory && (directory.requestState !== RequestState.Idle || directory.rows.length > 0)) {
        // A failed directory read belongs to the DataView; it must not replay or roll back the confirmed model create.
        await directory.requestRefresh()
      }
      if (pendingId && isActive() && session.value === current) {await layout?.save(); layoutMessage.value = layout?.pending
        ? '模型已创建，本轮节点位置保存已确认，仍有修改待保存' : '模型已创建，节点位置已保存并回读确认'}
    }
    catch (cause) {if (isActive() && session.value === current) error.value = `新模型已创建；${pendingId ? '布局或' : ''}目标视图装配仍需处理：${readError(cause)}`}
    finally {
      if (isActive() && session.value === current) {
        selectedId.value = JSON.stringify(['Base_DataModel', id])
        if (pendingId && layout?.pending) detailOpen.value = false
        busy.value = false; changed()
      }
    }
  }
  return {
    /** 记录当前布局编辑状态。 */
    layoutState,
      /** 关系图布局是否仍有待处理的变更。 */
      layoutPending,
      /** 定位未绑定节点的视图地址。 */
      unboundViewKey,
      /** 定位未绑定连线的视图地址。 */
      unboundEdgeViewKey,
      /** 当前选中的未绑定连线标识。 */
      unboundEdgeSelectedId,
      /** 当前未绑定节点的选择标识。 */
      unboundSelectedId,
      /** 刷新重建操作的预览。 */
      rebuildPreview,
    /** 定位重新生成的连线视图。 */
    rebuildEdgeViewKey,
      /** 向关系图加入模型节点。 */
      addModelNode,
      /** 移除没有模型绑定的图节点。 */
      removeUnboundNode,
      /** 移除没有正式关系绑定的连线。 */
      removeUnboundEdge,
      /** 更新选中节点的位置。 */
      moveLayout,
      /** 按当前节点与关系排列图形。 */
      arrangeLayout,
      /** 发起指定的布局操作。 */
      layoutAction,
    /** 按当前模型关系重建布局。 */
    rebuildLayout,
      /** 定位新建并确认的模型。 */
      selectCreatedModel,
  }
}

/** 布局簇的返回形状。 */
export type DataSetDesignLayout = ReturnType<typeof useDataSetDesignLayout>
