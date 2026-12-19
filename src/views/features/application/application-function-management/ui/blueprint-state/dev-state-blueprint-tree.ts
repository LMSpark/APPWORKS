/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-blueprint-tree
 * 职责：从工作区视图读取蓝图树，处理分支加载、定位和节点移动。
 * 边界：树投影随原视图刷新，纳入外部编辑会话的变更检查。
 * AI用途：定位移动失败时核对原节点、目标位置及当前工作区。
 */
import type * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'
import type { ComputedRef, Ref, ShallowRef } from 'vue'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import type { ExternalDataViewSession } from './dev-state-shared'

/** 绑定当前编辑器、树投影与外部视图会话，供加载和移动节点时核对。 */
export type DevStateBlueprintTreeContext = Readonly<{
  /** 当前蓝图是否有未提交的修改。 */
  blueprintDirty: ComputedRef<boolean>
  /** 跟踪已接入当前编辑器的外部视图会话。 */
  externalDataViewSessions: Set<ExternalDataViewSession>
  /** 用于识别外接视图的变更轮次。 */
  externalDataViewRevision: Ref<number>
  /** 区分当前项目工作区的执行范围。 */
  currentScopeKey: () => string
  /** 持有当前蓝图稿件及选择状态的编辑器。 */
  currentEditor: ShallowRef<ProjectBlueprintDomain.ProjectWorkspace>
  /** 当前项目工作区的修订号。 */
  projectRevision: Ref<number>
  /** 记录无法取得蓝图树的执行域。 */
  blueprintTreeUnavailableScope: Ref<string>
  /** 承载本次设计的项目蓝图。 */
  project: ProjectBlueprintDomain.ProjectBlueprint
  /** 按当前应用与会话装载蓝图工作视图。 */
  loadBlueprintWorkspaceDataView: () => Promise<BlueprintWorkspaceDataView>
  /** 通知工作区外接视图的编辑状态已变化。 */
  notifyExternalDataViewChanged: () => void
}>

export function createDevStateBlueprintTreeApi(ctx: DevStateBlueprintTreeContext) {
  function refreshBlueprintTreeProjection(session?: ExternalDataViewSession): void {
    // ingestBlueprintTree marks the ProjectBlueprint draft clean. Never let a
    // DataView projection erase the independent node-basic-info draft.
    if (ctx.blueprintDirty.value) return
    const owner = session ?? [...ctx.externalDataViewSessions].find(candidate => candidate.treeProjection)
    if (!owner) throw new Error('BLUEPRINT_TREE_DATAVIEW_REQUIRED: 没有可读取树投影的 DataView owner')
    if (!owner.treeProjection || owner.hasTreeProjection?.() === false) return
    ctx.currentEditor.value.ingestBlueprintTree(owner.treeProjection(), { selectedNodeId: ctx.project.session.session.selectedNodeId })
    ctx.projectRevision.value = ctx.project.revision
  }

  async function moveBlueprintNodeInDataView(nodeId: string, parentId: string | null, index: number): Promise<void> {
    if (ctx.blueprintDirty.value) throw new Error('节点基本信息有未保存草稿，请先保存或取消后再移动树节点')
    const owners = [...ctx.externalDataViewSessions].filter(session => session.moveBlueprintNode)
    const owner = owners[0]
    if (owners.length !== 1 || !owner?.moveBlueprintNode) throw new Error('BLUEPRINT_TREE_DATAVIEW_REQUIRED: 当前项目必须恰有一个树行 DataView owner')
    await owner.moveBlueprintNode(nodeId, parentId, index)
    refreshBlueprintTreeProjection(owner)
    ctx.notifyExternalDataViewChanged()
  }

  async function moveBlueprintNodeRelative(command: Readonly<{ nodeId: string; targetNodeId: string; position: 'before' | 'after' | 'inner' }>): Promise<void> {
    if (ctx.blueprintDirty.value) throw new Error('节点基本信息有未保存草稿，请先保存或取消后再移动树节点')
    const owners = [...ctx.externalDataViewSessions].filter(session => session.moveBlueprintNodeRelative)
    const owner = owners[0]
    if (owners.length !== 1 || !owner?.moveBlueprintNodeRelative) throw new Error('BLUEPRINT_TREE_DATAVIEW_REQUIRED: 当前项目必须恰有一个相对移动 DataView owner')
    const scope = ctx.currentScopeKey(), workspace = ctx.currentEditor.value
    await owner.moveBlueprintNodeRelative(command)
    if (ctx.currentScopeKey() !== scope || ctx.currentEditor.value !== workspace) throw new Error('相对移动结果所属项目或工作区已切换')
    refreshBlueprintTreeProjection(owner)
    ctx.notifyExternalDataViewChanged()
  }

  async function loadBlueprintTreeFromDataView(): Promise<ProjectBlueprintDomain.ProjectBlueprintTreeData> {
    const scope = ctx.currentScopeKey(), workspace = ctx.currentEditor.value
    const owner = await ctx.loadBlueprintWorkspaceDataView()
    const tree = await owner.loadProjectTree()
    if (ctx.currentScopeKey() !== scope || ctx.currentEditor.value !== workspace) throw new Error('蓝图 DataView 树结果所属项目已切换')
    if (ctx.blueprintDirty.value) throw new Error('节点基本信息有未保存草稿，不能用 DataView 首载覆盖')
    workspace.ingestBlueprintTree(tree, { selectedNodeId: workspace.project.session.session.selectedNodeId })
    ctx.projectRevision.value = workspace.project.revision
    ctx.blueprintTreeUnavailableScope.value = ''
    return tree
  }

  /** 页面首载：沿同一 DataView owner 只装载根层与下一层预读，后续按父节点增量装载。 */
  async function loadBlueprintLazyTreeFromDataView(): Promise<ProjectBlueprintDomain.ProjectBlueprintTreeData | undefined> {
    const scope = ctx.currentScopeKey(), workspace = ctx.currentEditor.value
    const owner = await ctx.loadBlueprintWorkspaceDataView()
    const tree = await owner.loadProjectTreeLazy()
    if (ctx.currentScopeKey() !== scope || ctx.currentEditor.value !== workspace) throw new Error('蓝图 DataView 树结果所属项目已切换')
    if (ctx.blueprintDirty.value) throw new Error('节点基本信息有未保存草稿，不能用 DataView 首载覆盖')
    if (tree) workspace.ingestBlueprintTree(tree, { selectedNodeId: workspace.project.session.session.selectedNodeId })
    ctx.projectRevision.value = workspace.project.revision
    ctx.blueprintTreeUnavailableScope.value = ''
    ctx.externalDataViewRevision.value++
    return tree
  }

  async function runBlueprintTreeLoad(load: (owner: BlueprintWorkspaceDataView) => Promise<unknown>): Promise<void> {
    const scope = ctx.currentScopeKey(), workspace = ctx.currentEditor.value
    const owner = await ctx.loadBlueprintWorkspaceDataView()
    await load(owner)
    if (ctx.currentScopeKey() !== scope || ctx.currentEditor.value !== workspace) throw new Error('蓝图懒加载结果所属项目已切换')
    if (owner.hasTreeProjection && owner.view.rows.length > 0) refreshBlueprintTreeProjection()
    ctx.externalDataViewRevision.value++
  }

  /** 按父节点增量装载直接子行（含下一层预读）。 */
  async function loadBlueprintChildrenFromDataView(nodeId: string): Promise<void> {
    await runBlueprintTreeLoad(owner => owner.loadChildren(nodeId))
  }

  /** 按 nodeId 沿父链定位并装载祖先子行；返回自根到目标的身份链。 */
  async function locateBlueprintNodeFromDataView(nodeId: string): Promise<readonly string[]> {
    let path: readonly string[] = []
    await runBlueprintTreeLoad(async owner => { path = await owner.locateNode(nodeId) })
    return path
  }

  function hasExternalDataViewChanges(): boolean {
    void ctx.externalDataViewRevision.value
    return [...ctx.externalDataViewSessions].some(session => session.isDirty() || session.hasUnconfirmedSave?.() === true)
  }

  function childCreateActionState(parentNodeId: string): 'enabled' | 'hidden' | 'disabled' | 'unknown' {
    void ctx.externalDataViewRevision.value
    const owners = [...ctx.externalDataViewSessions].filter(session => session.childCreateActionState)
    if (owners.length !== 1) return 'unknown'
    const owner = owners[0]
    if (!owner?.childCreateActionState) return 'unknown'
    try { return owner.childCreateActionState(parentNodeId) } catch { return 'unknown' }
  }

  return {
    refreshBlueprintTreeProjection,
    moveBlueprintNodeInDataView,
    moveBlueprintNodeRelative,
    loadBlueprintTreeFromDataView,
    loadBlueprintLazyTreeFromDataView,
    loadBlueprintChildrenFromDataView,
    locateBlueprintNodeFromDataView,
    hasExternalDataViewChanges,
    childCreateActionState,
  }
}