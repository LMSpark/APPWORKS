/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-blueprint-load-save
 * 职责：协调蓝图首载、节点恢复、保存及新工具创建。
 * 边界：仅按当前工作区的交付投影恢复唯一页面入口，保存期间核对项目、工作区及目标。
 * AI用途：同页多节点要传原节点标识，入口失效时提示重选。
 */
import type { ComputedRef, Ref, ShallowRef } from 'vue'
import type * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/resources/application/catalog-scenario-identity'
import type { BlueprintNodeFormData } from '@/platform-adapters/project/blueprint-workspace/blueprint-node-form'
import type { blueprintPageFileOperationScope } from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import { capturePendingPageFiles, hasUnconfirmedPageFileViews, pendingPageToolFileTargets, type PageFileBatchCheck } from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import { beginPageToolFileCreation } from '@/platform-adapters/page-delivery/page-tool-file-operations'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import type { ExternalDataViewSession, PendingPageOperation, StatusMessage } from './dev-state-shared'
import type { PageToolSaveOutcome } from './dev-state-workspace-runtime'

/** 提供当前蓝图、编辑目标、变更标记及加载保存所需的视图操作。 */
export type DevStateBlueprintLoadSaveOptions = Readonly<{
  projectId: ComputedRef<string>
  project: ProjectBlueprintDomain.ProjectBlueprint
  selectedNode: ComputedRef<ProjectBlueprintDomain.ProjectBlueprintTreeNodeData | null>
  blueprintDirty: ComputedRef<boolean>
  hasAnyDirty: ComputedRef<boolean>
  blueprintLoading: Ref<boolean>
  blueprintSaving: Ref<boolean>
  blueprintLoadRevision: { value: number }
  blueprintTreeUnavailableScope: Ref<string>
  loadedBlueprintScopeKeys: Set<string>
  blueprintTreeLoadFlights: Map<string, Promise<void>>
  allSaving: Ref<boolean>
  pageIoBusy: Ref<boolean>
  pendingPageBindingCreate: { value: PendingPageOperation | undefined }
  blueprintWorkspaceDataView: ShallowRef<BlueprintWorkspaceDataView | undefined>
  externalDataViewSessions: Set<ExternalDataViewSession>
  scenarioDefinitionRevision: Ref<number>
  currentEditor: ShallowRef<ProjectBlueprintDomain.ProjectWorkspace>
  addStatus: (text: string, type?: StatusMessage['type']) => void
  currentScopeKey: () => string
  readBlueprintProjection: () => Pick<ReturnType<ProjectBlueprintDomain.ProjectBlueprint['readBlueprintProjection']>, 'tree' | 'pageDeliveries'>
  refreshBlueprintDraftBindings: () => void
  refreshBlueprintTreeProjection: () => void
  notifyExternalDataViewChanged: () => void
  syncRuntimeNavigationIfDefaultProject: () => Promise<void>
  loadBlueprintTreeFromDataView: () => Promise<ProjectBlueprintDomain.ProjectBlueprintTreeData>
  loadBlueprintWorkspaceDataView: () => Promise<BlueprintWorkspaceDataView>
  assertPageFileSaveAllowed: () => void
  savePageToolFile: (input: { pageId: string; fileName: ProjectBlueprintDomain.PageToolFileName; requireActive?: boolean; fileBatch?: PageFileBatchCheck }) => Promise<PageToolSaveOutcome | undefined>
  resumePendingPageBindingCreate: () => Promise<void>
  pageFileOperationScope: (pageId: string) => ReturnType<typeof blueprintPageFileOperationScope>
  hasExternalDataViewChanges: () => boolean
  findNodeById: (tree: readonly ProjectBlueprintDomain.ProjectBlueprintTreeNodeData[], nodeId: string) => ProjectBlueprintDomain.ProjectBlueprintTreeNodeData | null
  resolvePageNodePageId: (node: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData) => string
  clearActivePageContext: () => void
  selectNode: (node: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData) => Promise<void>
}>

export function createDevStateBlueprintLoadSave(options: DevStateBlueprintLoadSaveOptions) {
  async function ensureCurrentProjectBlueprintLoaded(): Promise<void> {
    const scopeKey = options.currentScopeKey()
    if (options.loadedBlueprintScopeKeys.has(scopeKey)) return
    const current = options.blueprintTreeLoadFlights.get(scopeKey)
    if (current) { await current; return }
    const loading = (async () => {
      await options.loadBlueprintTreeFromDataView()
      if (options.currentScopeKey() !== scopeKey) throw new Error('蓝图 DataView 树首载项目作用域已切换')
      options.loadedBlueprintScopeKeys.add(scopeKey)
    })()
    options.blueprintTreeLoadFlights.set(scopeKey, loading)
    try { await loading } finally { if (options.blueprintTreeLoadFlights.get(scopeKey) === loading) options.blueprintTreeLoadFlights.delete(scopeKey) }
  }

  async function loadBlueprint(loadOptions?: { preserveSelectedNodeId?: string | null; preserveActivePageId?: string | null }): Promise<void> {
    const loadingScope = options.currentScopeKey()
    const revision = ++options.blueprintLoadRevision.value
    const preservedSelectedNodeId = loadOptions?.preserveSelectedNodeId ?? options.selectedNode.value?.nodeId ?? null
    const preservedActivePageId = loadOptions?.preserveActivePageId?.trim() ?? ''
    options.blueprintTreeUnavailableScope.value = loadingScope
    options.blueprintLoading.value = true
    try {
      await ensureCurrentProjectBlueprintLoaded()
      if (revision !== options.blueprintLoadRevision.value || options.currentScopeKey() !== loadingScope) return
      options.blueprintTreeUnavailableScope.value = ''
      options.refreshBlueprintDraftBindings()
      options.addStatus(`应用 ${options.projectId.value} 蓝图已就绪`, 'success')
    } catch (error) {
      if (revision === options.blueprintLoadRevision.value && options.currentScopeKey() === loadingScope) {
        options.blueprintTreeUnavailableScope.value = loadingScope
        options.addStatus(`项目蓝图加载失败: ${String(error)}`, 'error')
      }
      return
    } finally {
      if (revision === options.blueprintLoadRevision.value) options.blueprintLoading.value = false
    }

    const {tree: snapTree, pageDeliveries} = options.readBlueprintProjection()

    if (preservedActivePageId) {
      // 原节点丢失或改绑后不能改选另一个同页入口。旧记录只在交付节点唯一时恢复。
      const nodeId = loadOptions?.preserveSelectedNodeId
      const matches = pageDeliveries.filter(item => item.designSurface === 'config-files'
        && item.pageId === preservedActivePageId
        && (nodeId === undefined || nodeId === null || item.nodeId === nodeId))
      const entry = matches.length === 1 ? matches[0] : undefined
      const matchedNode = entry && options.findNodeById(snapTree, entry.nodeId)
      if (matchedNode) await options.selectNode(matchedNode)
      else {
        options.project.selectNode(null)
        options.clearActivePageContext()
        options.addStatus('原页面入口已变化或不唯一，请重新选择蓝图节点', 'warning')
      }
      return
    }

    if (preservedSelectedNodeId) {
      const matchedNode = options.findNodeById(snapTree, preservedSelectedNodeId)
      if (matchedNode) {
        await options.selectNode(matchedNode)
        return
      }
    }

    if (snapTree.length === 0) {
      options.project.selectNode(null)
      options.clearActivePageContext()
      return
    }

    const firstNode = snapTree[0]
    if (firstNode) {
      await options.selectNode(firstNode)
    }
  }

  async function saveNodeChanges(): Promise<boolean> {
    if (options.blueprintSaving.value || !options.selectedNode.value) return false
    const node = options.selectedNode.value
    const scope = options.currentScopeKey(), workspace = options.currentEditor.value
    options.blueprintSaving.value = true
    try {
      options.assertPageFileSaveAllowed()
      const owner = await options.loadBlueprintWorkspaceDataView()
      if (options.currentScopeKey() !== scope || options.currentEditor.value !== workspace || options.selectedNode.value.nodeId !== node.nodeId) throw new Error('节点保存目标已切换')
      if (owner.nodeId !== node.nodeId) await owner.load(node.nodeId)
      options.assertPageFileSaveAllowed()
      await owner.saveSelectedNode()
      if (options.currentScopeKey() !== scope || options.currentEditor.value !== workspace || options.selectedNode.value.nodeId !== node.nodeId) throw new Error('节点已保存，但工作区目标随后发生变化')
      options.refreshBlueprintTreeProjection()
      options.notifyExternalDataViewChanged()
      await options.syncRuntimeNavigationIfDefaultProject()
      options.addStatus(`节点 ${node.navigation?.title ?? node.capability.name} 已保存`, 'success')
      return true
    } catch (e) {
      options.addStatus(`节点保存失败: ${String(e)}`, 'error')
      return false
    } finally {
      options.blueprintSaving.value = false
    }
  }

  async function saveCurrentNavScope(): Promise<boolean> {
    if (options.selectedNode.value) {
      return saveNodeChanges()
    }
    options.addStatus('未选中节点，无需保存蓝图属性', 'info')
    return true
  }

  async function saveAll(): Promise<void> {
    if (options.allSaving.value || options.pageIoBusy.value || options.blueprintSaving.value) return
    if (options.blueprintDirty.value && options.hasExternalDataViewChanges()) {
      options.addStatus('节点基本信息与树行 DataView 同时存在未保存修改；请分别保存或取消，避免交叉覆盖', 'warning')
      return
    }
    const workspace = options.currentEditor.value, scope = options.currentScopeKey()
    const assertCurrent = () => { if (options.currentEditor.value !== workspace || options.currentScopeKey() !== scope) throw new Error('保存期间工作区已切换') }
    let stage = '蓝图属性'
    options.allSaving.value = true
    try {
      options.assertPageFileSaveAllowed()
      stage = '蓝图 DataView'
      // 创建中的文件由原创建操作核验，尚无普通工作稿的当前行。本次只接续原操作。
      if (options.pendingPageBindingCreate.value) {
        stage = '工具页面创建'
        await options.resumePendingPageBindingCreate()
        return
      }
      const fileDataSet = options.blueprintWorkspaceDataView.value?.dataSet
      const fileBatch = capturePendingPageFiles(fileDataSet)
      for (const session of options.externalDataViewSessions) if (session.isDirty()) await session.save(fileBatch)
      assertCurrent()
      options.assertPageFileSaveAllowed()
      stage = '蓝图属性'
      if ((options.blueprintDirty.value || !options.hasAnyDirty.value) && !await saveCurrentNavScope()) throw new Error('蓝图属性未保存；后续文件尚未提交')
      assertCurrent(); stage = '工具工作文件'
      const pendingAfterExternalSave = pendingPageToolFileTargets(fileDataSet)
      for (const target of pendingAfterExternalSave) {
        if (!fileBatch(target.view)) continue
        const result = await options.savePageToolFile({ pageId: target.pageId, fileName: target.fileName, requireActive: false, fileBatch })
        assertCurrent()
        if (result?.state === 'not-submitted') throw new Error(`工具工作文件 ${target.pageId}/${target.fileName} 本轮未提交`)
        options.addStatus(`工具工作文件 ${target.pageId}/${target.fileName} 提交已确认`, 'success')
      }
      stage = '场景定义'
      await workspace.saveDirtyScenarioDefinitions(); assertCurrent()
      options.scenarioDefinitionRevision.value++
      options.addStatus(options.hasAnyDirty.value ? '本轮提交已确认，仍有新修改待保存' : '全部保存已确认', options.hasAnyDirty.value ? 'info' : 'success')
    } catch (cause) {
      if (options.currentEditor.value === workspace && options.currentScopeKey() === scope) options.addStatus(
        `${stage}保存未完成：${String(cause)}。已确认部分保留，未确认修改仍待处理${stage === '场景定义' ? '' : '；后续场景定义尚未提交'}${options.blueprintWorkspaceDataView.value !== undefined && hasUnconfirmedPageFileViews(options.blueprintWorkspaceDataView.value.dataSet)
          ? '；再次保存先核验原工具提交' : ''}`, 'error')
    } finally { options.allSaving.value = false; options.scenarioDefinitionRevision.value++ }
  }

  async function createPageForSelectedNode(params: { pageId: string; title: string; icon: string }): Promise<boolean> {
    const pageId = params.pageId.trim()
    const selected = options.selectedNode.value
    if (!pageId || !selected || options.pageIoBusy.value || options.pendingPageBindingCreate.value) return false
    if (pageId !== params.pageId || /[\\/%\u0000-\u001f\u007f?#]/.test(pageId) || pageId === '.' || pageId === '..') {
      options.addStatus('工具页面 ID 无效', 'warning'); return false
    }
    if (selected.projectId !== options.projectId.value) { options.addStatus('所选蓝图节点不属于当前项目', 'warning'); return false }

    options.pageIoBusy.value = true
    let saga: PendingPageOperation | undefined
    try {
      const scope = options.currentScopeKey(), workspace = options.currentEditor.value
      const owner = await options.loadBlueprintWorkspaceDataView()
      if (options.currentScopeKey() !== scope || options.currentEditor.value !== workspace || options.selectedNode.value.nodeId !== selected.nodeId
        || owner.projectId !== options.projectId.value || owner.nodeId && owner.nodeId !== selected.nodeId) throw new Error('工具创建目标已切换或身份不匹配')
      const tree = await owner.loadProjectTree()
      if (options.currentScopeKey() !== scope || options.currentEditor.value !== workspace || options.selectedNode.value.nodeId !== selected.nodeId) throw new Error('工具创建期间项目或节点已切换')
      const targetExists = (items: readonly ProjectBlueprintDomain.ProjectBlueprintTreeNodeData[]): boolean => items.some(item =>
        options.resolvePageNodePageId(item) === pageId || item.children !== undefined && targetExists(item.children))
      if (targetExists(tree.children) || options.project.findPageTool(pageId)) throw new Error(`工具页面 ${pageId} 已存在，不能重复创建`)
      if (owner.nodeId !== selected.nodeId) await owner.load(selected.nodeId)
      if (options.currentScopeKey() !== scope || options.currentEditor.value !== workspace || options.selectedNode.value.nodeId !== selected.nodeId) throw new Error('工具创建期间项目或节点已切换')
      if (owner.dirty || owner.hasPendingBlueprintCommand) throw new Error('蓝图 DataView 有待保存或待核验修改，请先完成保存或取消')
      const before = owner.nodeData()
      const title = params.title.trim() ? params.title.trim() : before.capability.name ?? ''
      const navigation = { ...(before.navigation ?? { order: 0 }), title, target: `cfg:${pageId}`, icon: params.icon,
        publishInMenu: true, showChildren: true, beginGroup: false }
      const next: BlueprintNodeFormData = { ...before, kind: 'page', navigation }
      owner.preflightNodeData(next)
      if (owner.dataSet.scenarioId !== LOWCODE_APPLICATION_CATALOG_FORM_KEY) throw new Error('工具创建所需正式 Blueprint DataSet 身份无效')
      const parentId = `page-binding:${selected.nodeId}`
      saga = { kind: 'binding', pageId, parentId, nodeId: selected.nodeId, projectId: selected.projectId, title, icon: params.icon, fileCreation: beginPageToolFileCreation(options.pageFileOperationScope(pageId)), stage: 'files' }
      options.pendingPageBindingCreate.value = saga
      await options.resumePendingPageBindingCreate()
      return true
    } catch (e) {
      const owner = options.blueprintWorkspaceDataView.value
      if (saga?.stage === 'verify' && !owner?.hasUnconfirmedSave) {
        options.addStatus('工具绑定尚待回读，保留页面文件，请核验原提交', 'warning')
      } else if (saga?.stage === 'verify' && owner?.hasUnconfirmedSave === true) {
        options.addStatus(`工具绑定回执未知，已保留原文件创建命令 ${pageId}；核验待定提交 将先核验页面文件，再核验蓝图绑定`, 'warning')
      } else if (saga?.stage === 'files' && options.blueprintWorkspaceDataView.value && hasUnconfirmedPageFileViews(options.blueprintWorkspaceDataView.value.dataSet)) {
        options.addStatus(`工具文件创建回执未知，页面 DataView ${pageId} 已保留；核验待定提交 将先核验原文件结果再保存蓝图`, 'warning')
      } else if (saga?.stage === 'compensate' && options.pendingPageBindingCreate.value === saga) {
        options.addStatus(`工具绑定失败，默认页面文件补偿命令 ${pageId} 尚待保存`, 'warning')
      } else if (saga?.stage === 'done') {
        options.addStatus(`导航绑定已保存；后续页面打开或导航刷新失败，保留页面文件 ${pageId} 以匹配正式记录`, 'warning')
      }
      options.addStatus(`创建页面失败: ${String(e)}`, 'error')
      return false
    } finally {
      options.pageIoBusy.value = false
    }
  }

  return {
    ensureCurrentProjectBlueprintLoaded,
    loadBlueprint,
    saveNodeChanges,
    saveCurrentNavScope,
    saveAll,
    createPageForSelectedNode,
  }
}