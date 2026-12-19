/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-tree-mutations
 * 职责：协调蓝图根节点、子节点与候选模块的变更及树刷新。
 * 边界：正式写入交给蓝图视图，区分命令结果与导航刷新结果。
 * AI用途：导航同步失败时先查原命令是否已确认，避免重复新增。
 */
import * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'
import type { ComputedRef, Ref } from 'vue'
import type { BlueprintModuleCommand } from '@/platform-adapters/project/blueprint-workspace/blueprint-module-candidate'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import type { blueprintPageFileOperationScope } from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import { beginPageToolFileCreation } from '@/platform-adapters/page-delivery/page-tool-file-operations'
import { findNodeById, findNodeLocation, isConfigNodeKind, normalizePageIdFromPath, resolvePageNodePageId } from '@spark-appworks/spark-project-model'
import type { StatusMessage } from './dev-state-shared'
import type { DevStatePendingState } from './dev-state-workspace-runtime'

/** 提供树变更时的原应用、节点、保存状态和刷新入口。 */
export type DevStateTreeMutationContext = Readonly<{
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: ComputedRef<string>
  /** 承载本次设计的项目蓝图。 */
  project: ProjectBlueprintDomain.ProjectBlueprint
  /** 蓝图树中当前选中的节点。 */
  selectedNode: ComputedRef<ProjectBlueprintDomain.ProjectBlueprintTreeNodeData | null>
  /** 按节点父子关系构造的树数据。 */
  treeData: ComputedRef<readonly ProjectBlueprintDomain.ProjectBlueprintTreeNodeData[]>
  /** 当前蓝图提交是否仍在处理中。 */
  blueprintSaving: Ref<boolean>
  /** 用于识别外接视图的变更轮次。 */
  externalDataViewRevision: Ref<number>
  /** 当前未决变更的阶段与目标。 */
  pendingState: DevStatePendingState
  /** 向当前工作区追加有类别的进度消息。 */
  addStatus: (text: string, type?: StatusMessage['type']) => void
  /** 检查外接视图是否存在未提交修改。 */
  hasExternalDataViewChanges: () => boolean
  /** 按当前应用与会话装载蓝图工作视图。 */
  loadBlueprintWorkspaceDataView: () => Promise<BlueprintWorkspaceDataView>
  /** 从当前查询重建蓝图树的展示数据。 */
  refreshBlueprintTreeProjection: () => void
  /** 仅在当前设计对应默认项目时同步运行导航。 */
  syncRuntimeNavigationIfDefaultProject: (outcome?: string) => Promise<void>
  /** 核对外接视图是否允许离开当前上下文。 */
  prepareExternalContextChange: () => () => void
  /** 释放当前设计页面的调用上下文。 */
  clearActivePageContext: () => void
  /** 核对原页面删除并完成后续清理。 */
  completePendingMountedPageDelete: () => Promise<void>
  /** 按原请求继续核验待确认的页面绑定。 */
  resumePendingPageBindingCreate: () => Promise<void>
  /** 为文件操作捕获项目与本次页面身份。 */
  pageFileOperationScope: (pageId: string) => ReturnType<typeof blueprintPageFileOperationScope>
  /** 将节点位置变化应用到原查询视图。 */
  moveBlueprintNodeInDataView: (nodeId: string, parentId: string | null, index: number) => Promise<void>
  /** 持有正式蓝图原行及权限的工作视图。 */
  blueprintWorkspaceDataView: { value: BlueprintWorkspaceDataView | undefined }
}>

export function createDevStateTreeMutations(ctx: DevStateTreeMutationContext) {
  /** 正式回读后的刷新失败只影响显示，保留原节点身份供页面续办。 */
  async function refreshCreatedNode(owner: BlueprintWorkspaceDataView, success: string): Promise<void> {
    const current = () => ctx.blueprintWorkspaceDataView.value === owner && ctx.projectId.value === owner.projectId
    if (!current()) return
    try {
      ctx.refreshBlueprintTreeProjection()
      ctx.externalDataViewRevision.value++
    } catch (error) {
      if (current()) ctx.addStatus(`节点已保存，蓝图树刷新失败。请重新打开应用查看，无需重复新增。${String(error)}`, 'warning')
      return
    }
    if (!current()) return
    ctx.addStatus(success, 'success')
    await ctx.syncRuntimeNavigationIfDefaultProject()
  }

  async function addRootNode(): Promise<void> {
    let session: BlueprintWorkspaceDataView | undefined
    try {
      session = await ctx.loadBlueprintWorkspaceDataView()
      if (ctx.hasExternalDataViewChanges() && !session.hasPendingRootCreate) { ctx.addStatus('树行 DataView 有未保存修改，请先保存或取消后再新增节点', 'warning'); return }
      await session.addRootModule()
      await refreshCreatedNode(session, '已通过 Base_NavigationInfo DataView 保存根模块')
    } catch (e) {
      if (session?.rootReadbackPending) {
        ctx.addStatus(`根模块已保存，回读未完成。请再次执行新增以重读原节点，不会重复写入。${String(e)}`, 'warning')
        return
      }
      const unconfirmed = session?.hasPendingRootCreate === true && session.hasUnconfirmedSave
      ctx.addStatus(unconfirmed
        ? `根模块保存回执未知；请再次执行新增以沿原 DataView 保存入口核验：${String(e)}`
        : `添加根模块失败: ${String(e)}`, unconfirmed ? 'warning' : 'error')
    }
  }

  /** 页面新增根模块/同级/子级：沿原 DataView owner 保存并回读，返回新节点正式身份；失败直接抛出由页面呈现。fields 仅覆盖内容字段；待核验时忽略。 */
  async function addBlueprintModuleNode(parentNodeId: string | null, fields?: Readonly<Record<string, unknown>>): Promise<string> {
    const session = await ctx.loadBlueprintWorkspaceDataView()
    const pending = parentNodeId === null ? session.hasPendingRootCreate : session.hasPendingChildCreate
    if (ctx.hasExternalDataViewChanges() && !pending) throw new Error('树行 DataView 有未保存修改，请先保存或取消后再新增节点')
    const id = parentNodeId === null ? await session.addRootModule(fields) : await session.addModuleNode(parentNodeId, fields)
    await refreshCreatedNode(session, '已通过 Base_NavigationInfo DataView 保存新模块')
    return String(id)
  }

  /** 续办页面候选视图对应的稳定蓝图候选；所有身份与 unknown 捕获仍由原 owner 管理。 */
  async function saveBlueprintModuleCandidate(candidate: BlueprintModuleCommand): Promise<string> {
    const session = await ctx.loadBlueprintWorkspaceDataView()
    const id = await session.saveModuleCandidate(candidate)
    await refreshCreatedNode(session, '已通过 Base_NavigationInfo DataView 保存新模块')
    return id
  }

  async function addChildNodeById(parentNodeId: string): Promise<void> {
    const owner = await ctx.loadBlueprintWorkspaceDataView()
    if (!owner.hasTreeProjection) throw new Error('蓝图 DataView 项目树尚未加载')
    const projection = owner.treeProjection()
    const parent = projection.nodeId === parentNodeId ? projection : findNodeById(projection.children, parentNodeId)
    if (parent?.projectId !== owner.projectId) throw new Error('蓝图 DataView 新增父节点不属于当前项目')
    await addChildNode(parent)
  }

  async function addChildNode(parent: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData): Promise<void> {
    try {
      if (ctx.pendingState.pendingPageBindingCreate) {
        if (ctx.pendingState.pendingPageBindingCreate.kind !== 'child' || ctx.pendingState.pendingPageBindingCreate.parentId !== parent.nodeId) { ctx.addStatus('另一个页面创建流程尚待核验', 'warning'); return }
        await ctx.resumePendingPageBindingCreate(); return
      }
      const session = await ctx.loadBlueprintWorkspaceDataView()
      if (session.hasPendingChildCreate) { await session.addChildNode(parent.nodeId, {}); await refreshCreatedNode(session, '已核验子节点保存回执'); return }
      if (session.dirty || ctx.hasExternalDataViewChanges()) { ctx.addStatus('树行 DataView 有未保存修改，请先保存或取消后再新增节点', 'warning'); return }
      const pageId = normalizePageIdFromPath(`/child-${crypto.randomUUID().slice(0, 8)}`)
      const childInput = { name: '新页面', funCode: '', FunName: '新页面', memo: '', htmlDesc: '', conType: 'Navitem', conid: '', NavigationUrl: `cfg:${pageId}`, VersionId: '',
        DifficultyFactor: '0', Manhour: '0', Number: '0', Sum: '0', Total: '0', personCharge: '', status: '', FunOrderValue: '0', NavigationImageWxz: 'Document', MobileUrl: '',
        IsShowAtNav: '1', IsShowChildItem: '1', BeginGroup: '0', ChildItemLocation: 'Left', HorizontalAlignment: '' }
      session.preflightChildNode(parent.nodeId, childInput)
      ctx.pendingState.pendingPageBindingCreate = { kind: 'child', pageId, parentId: parent.nodeId, nodeId: parent.nodeId, projectId: session.projectId, childInput, fileCreation: beginPageToolFileCreation(ctx.pageFileOperationScope(pageId)), stage: 'files' }
      await ctx.resumePendingPageBindingCreate()
    } catch (e) {
      ctx.addStatus(`添加节点失败: ${String(e)}`, 'error')
    }
  }

  function removeNodeFromTree(data: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData): void {
    void startRemoveNode(data)
  }

  /** 删除命令的唯一实现；返回是否已正式确认删除，失败已写入状态栏。 */
  function startRemoveNode(data: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData): Promise<boolean> {
    if (ctx.hasExternalDataViewChanges()) { ctx.addStatus('树行 DataView 有未保存修改，请先保存或取消后再删除节点', 'warning'); return Promise.resolve(false) }

    const pageId = resolvePageNodePageId(data)
    const shouldRemoveMountedPage = pageId.length > 0 && isConfigNodeKind(ProjectBlueprintDomain.projectNodeDeliveryKind(data))
    if (ctx.blueprintSaving.value) { ctx.addStatus('蓝图节点正在保存，请稍后再删除', 'warning'); return Promise.resolve(false) }
    let resume: () => void
    try { resume = ctx.prepareExternalContextChange() }
    catch (error) { ctx.addStatus(`预览工作尚未处理，不能删除节点：${String(error)}`, 'warning'); return Promise.resolve(false) }
    ctx.blueprintSaving.value = true
    const deletePromise = (async () => {
      try {
        if (shouldRemoveMountedPage) {
          const page = ctx.project.findPageTool(pageId)
          if (page?.isDirty()) throw new Error('挂载页面存在未保存文件修改，请先保存或取消后再删除')
          if (data.projectId !== ctx.projectId.value) throw new Error('蓝图 DataView 删除目标项目身份不匹配')
          ctx.pendingState.pendingMountedPageDelete = { pageId, customPath: `${ctx.projectId.value}/${pageId}`, nodeId: data.nodeId, projectId: data.projectId,
            parentNodeId: data.parentNodeId, title: data.navigation?.title ?? data.capability.name, stage: 'blueprint' }
          await ctx.completePendingMountedPageDelete()
          return
        }
        const owner = await ctx.loadBlueprintWorkspaceDataView()
        await owner.removeLeafNode({ nodeId: data.nodeId, projectId: data.projectId, parentNodeId: data.parentNodeId })
        ctx.refreshBlueprintTreeProjection()
        ctx.externalDataViewRevision.value++
      } finally { ctx.blueprintSaving.value = false; resume() }
    })()
    return deletePromise.then(
      () => {
        if (!shouldRemoveMountedPage && ctx.selectedNode.value?.nodeId === data.nodeId) {
          ctx.project.selectNode(null); ctx.clearActivePageContext()
        }
        if (!shouldRemoveMountedPage) { void ctx.syncRuntimeNavigationIfDefaultProject('蓝图节点已删除'); ctx.addStatus(`已删除 ${data.navigation?.title ?? data.capability.name}`, 'info') }
        return true
      },
      (e: unknown) => {
        const message = String(e)
        ctx.addStatus(message.includes('MOUNTED_PAGE_FILE_DELETE_PARTIAL')
          ? `挂载页面删除部分成功：${message.replace('MOUNTED_PAGE_FILE_DELETE_PARTIAL: ', '')}`
          : `删除节点失败: ${message}`, 'error')
        return false
      },
    )
  }

  function removeNodeById(nodeId: string): void {
    void removeNodeByIdAndWait(nodeId)
  }

  /** 按节点身份删除并等待正式确认；返回 true 表示删除已回读确认。 */
  function removeNodeByIdAndWait(nodeId: string): Promise<boolean> {
    const owner = ctx.blueprintWorkspaceDataView.value
    if (!owner?.hasTreeProjection) { ctx.addStatus('蓝图 DataView 项目树尚未加载，不能删除节点', 'warning'); return Promise.resolve(false) }
    try {
      const projection = owner.treeProjection()
      const node = projection.nodeId === nodeId ? projection : findNodeById(projection.children, nodeId)
      if (node?.projectId !== owner.projectId) throw new Error('蓝图 DataView 删除行身份不匹配')
      return startRemoveNode(node)
    } catch (error) { ctx.addStatus(`删除节点失败: ${String(error)}`, 'error'); return Promise.resolve(false) }
  }

  async function moveNodeInTree(data: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData): Promise<void> {
    const location: ProjectBlueprintDomain.ProjectBlueprintTreeNodeLocation | null = findNodeLocation(ctx.treeData.value, data.nodeId)
    if (!location) return
    ctx.blueprintSaving.value = true
    try {
      await ctx.moveBlueprintNodeInDataView(data.nodeId, location.parentId, location.index)
      ctx.addStatus(`节点 ${data.navigation?.title ?? data.capability.name} 已在 Base_NavigationInfo DataView 暂存；显式保存后生效`, 'info')
    } catch (e) {
      ctx.addStatus(`节点移动失败: ${String(e)}`, 'error')
    } finally {
      ctx.blueprintSaving.value = false
    }
  }

  return {
    addRootNode,
    addBlueprintModuleNode,
    saveBlueprintModuleCandidate,
    addChildNodeById,
    addChildNode,
    removeNodeFromTree,
    removeNodeById,
    removeNodeByIdAndWait,
    moveNodeInTree,
  }
}