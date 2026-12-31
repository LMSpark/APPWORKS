/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/useDevState
 * 职责：项目蓝图页的工作区状态：蓝图 DataView owner、节点选择、工具文件 DataView、数据空间设计与页面设计 AI。
 * 边界：不作为运行中页面配置真源，也不绕过 ProjectWorkspace 保存链路；提交只由页面显式触发。
 * AI用途：需要理解蓝图页如何编辑节点、工具文件和场景定义时，用本模块定位。
 */
/**
 * 项目蓝图工作区状态 — 当前编辑 scope 的项目蓝图设计器状态。
 *
 * 本质：经 `ProjectBlueprint` 领域实例编辑 `projectId` 指向的应用模型。
 *
 * - `workspace` = `getAppProjectBlueprintWorkspace(scope)`；领域真源在 `workspace.project`
 * - `project` = `workspace.project`（ProjectBlueprint；API、事件、revision、projection）
 * - 项目蓝图树 / 节点表单 / dirty：经模型 API + 显式投影 API 到 Vue ref
 * - 配置页内容：文本与编辑状态由按 pageId/fileName 隔离的文件 DataView 持有，保存经 DataSet/ProjectWorkspace 文件资源适配
 * - 本模块只编排：Vue ref、localStorage 活动页、SSE、状态消息
 */
import { ref, shallowRef, reactive, computed, getCurrentScope, onScopeDispose } from 'vue'
import type { NativePageRuntimeSession } from '@spark-appworks/spark-app'
import * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'
import type { PageRuntime } from '@spark-appworks/spark-project-model'

import { getAppProjectBlueprintWorkspace, reloadAndSyncNavigation } from '@/platform-adapters/project/project-shell'
import type { ProjectWorkspaceScope } from '@/platform-adapters/project/project-shell'
import { lowcodeApi, readLowcodePrincipal } from '@/platform-adapters/lowcode-http'
import { APPLICATION_CATALOG_PROJECT_ID } from '@/platform-adapters/application-access/application-scope'
import { hasPendingPageFileViews, hasUnconfirmedPageFileViews } from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import {describeBlueprintBatch} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import { BlueprintOwnerSession } from '@/services/project/blueprint-owner-session'
import {
  PAGE_FILE_TABLE,
  createLiveTargetProxy,
  type StatusMessage,
  type ExternalDataViewSession,
  type PendingPageOperation,
  type PendingMountedPageDelete,
} from './dev-state-shared'
import { createDevStateWorkspaceRuntime } from './dev-state-workspace-runtime'
import { createDevStateBlueprintTreeApi } from './dev-state-blueprint-tree'
import { createDevStateTreeMutations } from './dev-state-tree-mutations'
import { createDevStateScenarioDocumentApi } from './dev-state-scenario-document'
import { createDevStateAiWorkflows } from './dev-state-ai-workflows'
import { createDevStateBlueprintLoadSave } from './dev-state-blueprint-load-save'
import { scenarioHistoryViews } from './dev-state-scenario-helpers'
import { createDevStateNodeForm } from './dev-state-node-form'
import { createDevStateAiRunState } from './dev-state-ai-run-state'
import { captureSelectionKey, readPersistedPageSelection, persistActivePageId as persistActivePageIdForProject } from './dev-state-active-page-persistence'

export {
  BLUEPRINT_NODE_STATUS_SCENARIO_ID,
  BLUEPRINT_APPLICATION_MEMBER_SCENARIO_ID,
  BLUEPRINT_DIMENSION_DESIGN_SCENARIO_ID,
  BLUEPRINT_DIMENSION_LEDGER_SCENARIO_ID,
} from './dev-state-shared'
export type { StatusMessage, DevContextConfig, ExternalDataViewSession } from './dev-state-shared'

const {
  isConfigFilesPageSurface,
  isConfigNodeKind,
  findNodeById,
  resolvePageNodePageId,
  normalizePageIdFromPath,
  PAGE_TOOL_FILE_NAMES,
} = ProjectBlueprintDomain

// ═══════════════════════════════════════════════════════════
// 共享状态工厂
// ═══════════════════════════════════════════════════════════

/** 蓝图 workspace 会话契约锚点（实现见 `dev-state-workspace-runtime.ts`）：`new NativePageRuntimeSession`、`runtimeSession.isCurrent(runtime)`。 */

export function useDevState() {
  const workspaceScope=getCurrentScope()
  const selectionKey = captureSelectionKey()
  const initialPrincipal = readLowcodePrincipal()
  const initialScope: ProjectWorkspaceScope = {
    projectId: initialPrincipal?.applicationId ?? APPLICATION_CATALOG_PROJECT_ID,
  }
  const activeEditScope = ref<ProjectWorkspaceScope>(initialScope)
  const currentEditor = shallowRef<ProjectBlueprintDomain.ProjectWorkspace>(getAppProjectBlueprintWorkspace(initialScope))
  const editor = createLiveTargetProxy<ProjectBlueprintDomain.ProjectWorkspace>(() => currentEditor.value)
  const project = createLiveTargetProxy<ProjectBlueprintDomain.ProjectBlueprint>(() => currentEditor.value.project)
  const projectId = computed(() => activeEditScope.value.projectId)
  const projectPicker = reactive({
    projectId: initialScope.projectId,
  })
  const externalDataViewRevision = ref(0)
  const externalDataViewSessions = new Set<ExternalDataViewSession>()
  const blueprintWorkspaceDataView = shallowRef<BlueprintWorkspaceDataView>()
  const blueprintPageRuntime = shallowRef<PageRuntime>()
  let pendingMountedPageDelete:PendingMountedPageDelete|undefined
  let pendingPageBindingCreate:PendingPageOperation|undefined
  const ownerSession=new BlueprintOwnerSession(()=>{const requestScope=lowcodeApi.readRequestScope();return {token:requestScope.token,appId:requestScope.headers['X-AppId']}})
  const pageFileNames = PAGE_TOOL_FILE_NAMES
  const pendingState = {
    get pendingMountedPageDelete() { return pendingMountedPageDelete },
    set pendingMountedPageDelete(value: PendingMountedPageDelete | undefined) { pendingMountedPageDelete = value },
    get pendingPageBindingCreate() { return pendingPageBindingCreate },
    set pendingPageBindingCreate(value: PendingPageOperation | undefined) { pendingPageBindingCreate = value },
  }
  const pendingPageBindingCreateSlot = {
    get value(): PendingPageOperation | undefined { return pendingPageBindingCreate },
    set value(next: PendingPageOperation | undefined) { pendingPageBindingCreate = next },
  }
  const activeBlueprintSessionSlot: { value: NativePageRuntimeSession | undefined } = { value: undefined }
  const blueprintWorkspaceLoadSlot: { value: Promise<BlueprintWorkspaceDataView> | undefined } = { value: undefined }
  const blueprintWorkspaceLoadRevisionSlot = { value: 0 }
  const unregisterBlueprintWorkspaceSessionSlot: { value: (() => void) | undefined } = { value: undefined }

  // ── 项目蓝图树（ProjectBlueprint 投影，非独立真源）──
  const blueprintLoading = ref(false)
  const blueprintSaving = ref(false)
  const blueprintDraftRevision = ref(0)
  const projectRevision = ref(project.revision)
  const loadedBlueprintScopeKeys = new Set<string>()
  const blueprintTreeLoadFlights = new Map<string,Promise<void>>()
  const blueprintTreeUnavailableScope = ref('')
  const blueprintLoadRevision = { value: 0 }

  function currentScopeKey(): string {
    return activeEditScope.value.projectId
  }

  function isDefaultUserProjectScope(): boolean {
    const principal = readLowcodePrincipal()
    const runtimeProjectId = principal?.applicationId ?? initialScope.projectId
    return activeEditScope.value.projectId === runtimeProjectId
  }

  function readBlueprintProjection() {
    void projectRevision.value
    void blueprintTreeUnavailableScope.value
    if(blueprintTreeUnavailableScope.value===currentScopeKey())return { tree: [], selectedNode: null, selectedNodeId: null, blueprintLocation: null, blueprintDraft: null, pageDeliveries: [] }
    return project.hasLoadedBlueprint ? project.readBlueprintProjection() : { tree: [], selectedNode: null, selectedNodeId: null, blueprintLocation: null, blueprintDraft: null, pageDeliveries: [] }
  }

  const blueprintProjection = computed(() => readBlueprintProjection())
  const activePageProjection = computed(() => {
    void projectRevision.value
    return project.readActivePageProjection()
  })
  const dirtyProjection = computed(() => {
    void projectRevision.value
    return project.readDirtyProjection()
  })
  const treeData = computed(() => blueprintProjection.value.tree)
  const pageList = computed(() => blueprintProjection.value.pageDeliveries)
  const selectedNode = computed(() => blueprintProjection.value.selectedNode)
  const blueprintEmpty = computed(() => blueprintProjection.value.tree.length === 0)
  const activePageId = computed(() => activePageProjection.value.pageId)

  function handleProjectBlueprintEvent(): void {
    projectRevision.value = project.revision
    refreshBlueprintDraftBindings()
  }

  let unsubscribeProjectBlueprint = currentEditor.value.project.subscribe(handleProjectBlueprintEvent)

  function bindProjectBlueprintEvents(): void {
    unsubscribeProjectBlueprint()
    unsubscribeProjectBlueprint = currentEditor.value.project.subscribe(handleProjectBlueprintEvent)
    projectRevision.value = currentEditor.value.project.revision
    refreshBlueprintDraftBindings()
  }

  function normalizeEditScope(scope: Partial<ProjectWorkspaceScope>): ProjectWorkspaceScope {
    const scopedProjectId = scope.projectId?.trim()
    const pickerProjectId = projectPicker.projectId.trim()
    const normalizedProjectId = scopedProjectId && scopedProjectId.length > 0
      ? scopedProjectId
      : (pickerProjectId.length > 0 ? pickerProjectId : projectId.value)
    if (!normalizedProjectId) throw new Error('projectId 不能为空')
    return { projectId: normalizedProjectId }
  }

  function sameEditScope(scope: ProjectWorkspaceScope): boolean {
    return projectId.value === scope.projectId
  }

  async function openEditingProject(
    scope: Partial<ProjectWorkspaceScope>,
    options: { force?: boolean } = {},
  ): Promise<boolean> {
    const nextScope = normalizeEditScope(scope)
    if (sameEditScope(nextScope) && options.force !== true) return true

    if(pendingPageBindingCreate){
      addStatus('工具页面创建流程尚未完成，请在原项目中保存并核验后再切换','warning')
      projectPicker.projectId=projectId.value
      return false
    }

    if(pendingMountedPageDelete){
      addStatus('挂载页面删除流程尚未完成，请在原项目中保存并核验后再切换','warning')
      projectPicker.projectId=projectId.value
      return false
    }

    if([...externalDataViewSessions].some(session=>session.hasUnconfirmedSave?.())){
      addStatus('DataView 保存回执仍未确认，先核验原目标后才能切换项目', 'warning')
      projectPicker.projectId=projectId.value
      return false
    }

    const fileDataSet=blueprintWorkspaceDataView.value?.dataSet
    const pageFilesPending=fileDataSet!==undefined&&(hasPendingPageFileViews(fileDataSet)||hasUnconfirmedPageFileViews(fileDataSet))
    if ((project.readDirtyProjection().hasAnyDirty || editor.hasPendingScenarioChanges || hasExternalDataViewChanges() || pageFilesPending) && options.force !== true) {
      addStatus('当前项目模型还有未保存改动，请先保存后再切换编辑项目', 'warning')
      projectPicker.projectId = projectId.value
      return false
    }

    let resume:()=>void
    try {resume=prepareExternalContextChange()}
    catch(error) {
      addStatus(`预览工作尚未处理，不能切换项目：${String(error)}`, 'warning')
      projectPicker.projectId=projectId.value
      return false
    }
    try {
      blueprintLoadRevision.value++
      blueprintTreeLoadFlights.clear()
      releaseBlueprintWorkspaceDataView()
      loadedBlueprintScopeKeys.clear()
      activeEditScope.value = nextScope
      projectPicker.projectId = nextScope.projectId
      installScenarioDocument(null)
      currentEditor.value = getAppProjectBlueprintWorkspace(nextScope)
      bindProjectBlueprintEvents()
      await loadBlueprint(readPersistedPageSelection(selectionKey(projectId.value)))
      return true
    } finally {resume()}
  }

  async function openProjectPickerScope(options?: { force?: boolean }): Promise<boolean> {
    return openEditingProject({
      projectId: projectPicker.projectId,
    }, options)
  }

  /** 已完成的蓝图操作只刷新运行导航，刷新失败不改变业务回执。 */
  async function syncRuntimeNavigationIfDefaultProject(outcome = '节点已保存'): Promise<void> {
    if (!isDefaultUserProjectScope()) return
    const workspace = currentEditor.value
    const owner = blueprintWorkspaceDataView.value
    const scope = currentScopeKey()
    try {
      await reloadAndSyncNavigation()
    } catch (error) {
      if (workspace === currentEditor.value && owner === blueprintWorkspaceDataView.value && scope === currentScopeKey()) {
        addStatus(`${outcome}，导航刷新失败。请重新打开应用查看，无需重复操作。${String(error)}`, 'warning')
      }
    }
  }

  function refreshBlueprintDraftBindings(): void {
    blueprintDraftRevision.value++
  }

  const {
    blueprintDraft,
    blueprintNodeFieldAccess,
    persistedDataSpaceId,
    sceneBindingPending,
    blueprintNodeFieldsWritable,
    blueprintNodeSectionWritable,
  } = createDevStateNodeForm({
    projectId,
    selectedNode,
    blueprintWorkspaceDataView,
    blueprintDraftRevision,
    externalDataViewRevision,
    refreshBlueprintTreeProjection: () => refreshBlueprintTreeProjection(),
  })

  // ── 页面文件状态（经 ProjectWorkspace 加载/保存）──
  const pageIoBusy = ref(false)
  const allSaving = ref(false)

  function bumpPageCache(
    pageId: string,
    filename: ProjectBlueprintDomain.PageToolFileName | '__created' | '__deleted' | '__bulk',
  ): void {
    editor.notifyPageFileChanged(pageId, filename)
  }

  // ── 状态消息 ──
  const statusMessages = ref<StatusMessage[]>([])

  let selectionRequest = 0
  const nodeSelectionRevisionSlot = ref(0)

  const {
    pageDesignAiAdapter,
    aiToolApprovals,
    pageDesignAiRunning,
    aiToolApprovalPending,
    projectPlanningDocumentImportDialogVisible,
    projectPlanningDocumentUploading,
    projectPlanningAiRunning,
    projectPlanningDocumentFileName,
    projectPlanningAttachmentRef,
    projectPlanningAdapter,
    projectPlanningAiRunRevision,
    projectPlanningAiTimeline,
    approveAiTool,
    rejectAiTool,
    abortAiTool,
  } = createDevStateAiRunState({ addStatus })

  // ═══════════════════════════════════════════════════════════
  // 计算属性
  // ═══════════════════════════════════════════════════════════

  function isPageToolFileDirty(fileName:ProjectBlueprintDomain.PageToolFileName):boolean{
    void externalDataViewRevision.value
    const pageId=activePageId.value,dataSet=blueprintWorkspaceDataView.value?.dataSet
    const table=dataSet?.getTable(PAGE_FILE_TABLE)
    if(!pageId||!table)return false
    return table.viewList.some(view=>view.viewId!=='default'&&view.rows.some(row=>{
      if(row['pageId']!==pageId||row['fileName']!==fileName)return false
      const id=view.getPkKey(row)
      return id!==undefined&&(view.hasUnconfirmedSave||view.hasEditingChanges(id)||view.dirtyTracking.hasPendingChanges(id))
    }))
  }
  const hasAnyFileDirty = computed(() => pageFileNames.some(isPageToolFileDirty))

  const blueprintDirty = computed(() => {
    return dirtyProjection.value.blueprintDirty
  })

  function registerExternalDataViewSession(session: ExternalDataViewSession): () => void {
    externalDataViewSessions.add(session)
    externalDataViewRevision.value++
    return () => { externalDataViewSessions.delete(session); externalDataViewRevision.value++ }
  }
  function notifyExternalDataViewChanged(): void { externalDataViewRevision.value++ }
  function prepareExternalContextChange(): () => void {
    const resumes: Array<() => void> = []
    try {
      for (const session of externalDataViewSessions) {
        if (session.prepareContextChange) resumes.push(session.prepareContextChange())
      }
    } catch (error) {
      for (const resume of resumes.reverse()) resume()
      throw error
    }
    return () => { for (const resume of resumes.reverse()) resume() }
  }

  function persistActivePageId(pageId: string): void {
    persistActivePageIdForProject(selectionKey(projectId.value), pageId, selectedNode.value?.nodeId)
  }

  function hasPendingBlueprintWrite(): boolean {
    const dataSet=blueprintWorkspaceDataView.value?.dataSet
    return (dataSet?hasPendingPageFileViews(dataSet):false)||(dataSet?hasUnconfirmedPageFileViews(dataSet):false)
      || blueprintWorkspaceDataView.value?.hasPendingBlueprintCommand === true
      || ownerSession.lease?.workspace.hasPendingScenarioVersionAttempt === true
      || hasUnknownScenarioHistoryAttempt()
  }
  function hasUnconfirmedBlueprintWrite(): boolean {
    const owner = blueprintWorkspaceDataView.value
    return !!pendingMountedPageDelete || !!pendingPageBindingCreate || owner?.hasPendingBlueprintCommand === true
      || (owner !== undefined && hasUnconfirmedPageFileViews(owner.dataSet))
  }

  /** 仅返回原批的查证动作，点击时不得借当前工作区代验其他命令。 */
  function capturePlanningBatchCheck(){
    void externalDataViewRevision.value
    const owner=blueprintWorkspaceDataView.value, generation=ownerSession.generation
    const check=owner?.capturePendingBatchVerification()
    if(!check)return undefined
    return async()=>owner===blueprintWorkspaceDataView.value&&generation===ownerSession.generation?verifyWrites(check):undefined
  }

  async function verifyUnconfirmedBlueprintWrites():Promise<void>{await verifyWrites()}
  async function verifyWrites(original?:NonNullable<ReturnType<BlueprintWorkspaceDataView['capturePendingBatchVerification']>>){
    const owner=blueprintWorkspaceDataView.value,lease=ownerSession.lease
    if(!owner||!lease||allSaving.value||pageIoBusy.value||blueprintSaving.value||!hasUnconfirmedBlueprintWrite())return
    if(original&&(projectPlanningAiRunning.value||projectPlanningDocumentUploading.value))return
    const generation=ownerSession.generation, workspace=currentEditor.value
    const isCurrent=()=>{
      if(ownerSession.generation!==generation||currentEditor.value!==workspace||blueprintWorkspaceDataView.value!==owner)return false
      try{ownerSession.assertCurrent(lease);return true}catch{return false}
    }
    if(!isCurrent())return
    const report=(text:string,type:StatusMessage['type'])=>{
      if(!isCurrent())return
      addStatus(text,type)
      return {text,type}
    }
    allSaving.value=true
    try{
      let confirmed='原提交已确认'
      if(original){
        const result=await original()
        if(!isCurrent()||result.projectId!==owner.projectId)return
        confirmed=describeBlueprintBatch(result)
        if(!result.complete)return report(confirmed,'warning')
      }else if(pendingMountedPageDelete)await completePendingMountedPageDelete()
      else if(pendingPageBindingCreate)await resumePendingPageBindingCreate()
      else if(owner.hasPendingBlueprintCommand)await owner.save()
      else await savePendingPageFiles(owner.dataSet,true)
      if(!isCurrent())return
      if(hasUnconfirmedBlueprintWrite())return report(`${original?`${confirmed}。`:''}仍有待核验的提交，请继续核对原命令及回执，勿重复提交。`,'warning')
      try{refreshBlueprintTreeProjection()}catch(error){
        return report(`${confirmed}，蓝图刷新失败，请重新加载，勿重复提交。${String(error)}`,'warning')
      }
      return report(confirmed,'success')
    }catch(error){
      return report(`原提交仍待核验：${String(error)}`,'error')
    }finally{
      allSaving.value=false
      if(isCurrent())notifyExternalDataViewChanged()
    }
  }

  const scenarioDefinitionDocument = shallowRef<ProjectBlueprintDomain.ScenarioDefinitionDocument | null>(null)
  const scenarioDefinitionRevision = ref(0)
  const scenarioLoadSlot = { value: 0 }
  const pageDataError = ref<string | null>(null)
  const pageDataDirty = computed(() => {
    void scenarioDefinitionRevision.value
    const document = scenarioDefinitionDocument.value
    return document?.isDirty === true || !!document && scenarioHistoryViews(document).some(view =>
      view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())
  })
  function hasUnknownScenarioHistoryAttempt(): boolean {
    const document = scenarioDefinitionDocument.value
    if (!document || document.dataSet.destroyed) return false
    try {
      const source = document.dataSet.getView('DataViewDefinition')
      const state = source?.getSourceHistoryStatus().state
      return state === 'unknown' || state === 'pending'
    } catch {return true}
  }

  const {
    installScenarioDocument,
    loadSelectedScenarioViews,
    createSelectedScenarioViews,
    writeScenarioViewText,
    saveScenarioViewText,
    listScenarioVersions,
    previewScenarioVersion,
    createScenarioVersion,
    restoreScenarioVersion,
  } = createDevStateScenarioDocumentApi({
    scenarioDefinitionDocument,
    scenarioDefinitionRevision,
    pageDataError,
    scenarioLoad: scenarioLoadSlot,
    persistedDataSpaceId,
    sceneBindingPending,
    selectedNode,
    currentEditor,
    addStatus,
  })

  // ═══════════════════════════════════════════════════════════
  // 工具：地址 / 持久化 pageId
  // ═══════════════════════════════════════════════════════════


  function isBackendConfigPage(pageId: string): boolean {
    const pageMeta = pageList.value.find((page: ProjectBlueprintDomain.ProjectPageNodeSummary) => page.pageId === pageId)
    if (!pageMeta) return treeData.value.length === 0
    return isConfigFilesPageSurface(pageMeta.designSurface)
  }

  // ═══════════════════════════════════════════════════════════
  // 页面上下文切换
  // ═══════════════════════════════════════════════════════════

  function setActivePageContext(pageId: string, forceReset = false): boolean {
    const normalizedPageId = pageId.trim()
    if (!normalizedPageId || !isBackendConfigPage(normalizedPageId)) {
      clearActivePageContext()
      return false
    }

    const shouldReset = forceReset || activePageId.value !== normalizedPageId
    project.setActivePage(normalizedPageId, { forceReset: shouldReset })
    persistActivePageId(normalizedPageId)
    return true
  }

  function clearActivePageContext(): void {
    project.clearActivePage()
    persistActivePageId('')
  }

  // ═══════════════════════════════════════════════════════════
  // 项目蓝图树工具
  // ═══════════════════════════════════════════════════════════

  function syncActivePageContextByPath(path: string): void {
    const pageId = normalizePageIdFromPath(path)
    if (pageId && selectedNode.value && selectedNode.value.kind !== 'unknown' && isConfigNodeKind(ProjectBlueprintDomain.projectNodeDeliveryKind(selectedNode.value))) {
      setActivePageContext(pageId, activePageId.value !== pageId)
      return
    }
    clearActivePageContext()
  }

  function handlePathChange(val: string): void {
    markBlueprintDirty()
    syncActivePageContextByPath(val)
  }

  // ═══════════════════════════════════════════════════════════
  // 状态消息
  // ═══════════════════════════════════════════════════════════

  function addStatus(text: string, type: StatusMessage['type'] = 'info'): void {
    const now = new Date()
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
    statusMessages.value.unshift({ text, type, time })
    if (statusMessages.value.length > 80) {
      statusMessages.value = statusMessages.value.slice(0, 80)
    }
  }

  let refreshBlueprintTreeProjection: (session?: ExternalDataViewSession) => void = () => {}
  const workspaceApi = createDevStateWorkspaceRuntime({
    assertPageFileSaveAllowed,
    workspaceScope,
    ownerSession,
    blueprintWorkspaceDataView,
    blueprintPageRuntime,
    activeBlueprintSession: activeBlueprintSessionSlot,
    pendingState,
    blueprintWorkspaceLoad: blueprintWorkspaceLoadSlot,
    blueprintWorkspaceLoadRevision: blueprintWorkspaceLoadRevisionSlot,
    unregisterBlueprintWorkspaceSession: unregisterBlueprintWorkspaceSessionSlot,
    projectId,
    currentEditor,
    activeEditScope,
    initialScope,
    externalDataViewSessions,
    externalDataViewRevision,
    selectedNode,
    activePageId,
    project,
    addStatus,
    currentScopeKey,
    handlePathChange,
    bumpPageCache,
    setActivePageContext,
    clearActivePageContext,
    syncRuntimeNavigationIfDefaultProject,
    isDefaultUserProjectScope,
    refreshBlueprintTreeProjection: (session) => refreshBlueprintTreeProjection(session),
    registerExternalDataViewSession,
    blueprintDraftRevision,
    notifyExternalDataViewChanged,
  })
  const {
    currentPageFileView,
    pageFileOperationScope,
    getPagePublicationManifestDataView,
    readPageToolFileDataViewText,
    pageToolFileDataViewState,
    savePendingPageFiles,
    releaseBlueprintWorkspaceDataView,
    loadBlueprintWorkspaceDataView,
    loadNavigationDictionaryOptions,
    restorePageToolVersion,
    savePageToolFile: saveBoundPageFile,
    loadPageToolFileDataView,
    stagePageToolFileDataView,
    completePendingMountedPageDelete,
    resumePendingPageBindingCreate,
  } = workspaceApi

  const treeApi = createDevStateBlueprintTreeApi({
    blueprintDirty,
    externalDataViewSessions,
    externalDataViewRevision,
    currentScopeKey,
    currentEditor,
    projectRevision,
    blueprintTreeUnavailableScope,
    project,
    loadBlueprintWorkspaceDataView,
    notifyExternalDataViewChanged,
  })
  refreshBlueprintTreeProjection = treeApi.refreshBlueprintTreeProjection
  const {
    moveBlueprintNodeInDataView,
    moveBlueprintNodeRelative,
    loadBlueprintTreeFromDataView,
    loadBlueprintLazyTreeFromDataView,
    loadBlueprintChildrenFromDataView,
    locateBlueprintNodeFromDataView,
    hasExternalDataViewChanges,
    childCreateActionState,
  } = treeApi

  const {
    addRootNode,
    addChildNode,
    addChildNodeById,
    addBlueprintModuleNode,
    saveBlueprintModuleCandidate,
    removeNodeFromTree,
    removeNodeById,
    removeNodeByIdAndWait,
    moveNodeInTree,
  } = createDevStateTreeMutations({
    projectId,
    project,
    selectedNode,
    treeData,
    blueprintSaving,
    externalDataViewRevision,
    pendingState,
    addStatus,
    hasExternalDataViewChanges,
    loadBlueprintWorkspaceDataView,
    refreshBlueprintTreeProjection: () => refreshBlueprintTreeProjection(),
    syncRuntimeNavigationIfDefaultProject,
    prepareExternalContextChange,
    clearActivePageContext,
    completePendingMountedPageDelete,
    resumePendingPageBindingCreate,
    pageFileOperationScope,
    moveBlueprintNodeInDataView,
    blueprintWorkspaceDataView,
  })

  const hasAnyDirty = computed(() => {
    void scenarioDefinitionRevision.value
    const fileDataSet = blueprintWorkspaceDataView.value?.dataSet
    return dirtyProjection.value.hasAnyDirty || editor.hasPendingScenarioChanges || fileDataSet !== undefined && hasUnconfirmedPageFileViews(fileDataSet)
      || fileDataSet !== undefined && hasPendingPageFileViews(fileDataSet)
      || hasExternalDataViewChanges()
  })

  type SelectNodeFn = (node: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData) => Promise<void>
  const selectNodeBinding: { run?: SelectNodeFn } = {}
  const selectNode: SelectNodeFn = (node) => {
    const run = selectNodeBinding.run
    if (run === undefined) throw new Error('selectNode 尚未完成初始化')
    return run(node)
  }

  const {
    runPageDesignAi,
    hasPendingPageReview,
    assertCandidateRecovery,
    capturePageAiDecisions,
    hasUnresolvedPageAiFiles,
    pageAiReview,
    planningRequirement, planningNodes, planningTargets, planningAdjustment,
    planningFeedback,
    planningToolChecks,
    openProjectPlanningDocumentImportDialog,
    closeProjectPlanningDocumentImportDialog,
    planningFileReview,
    recheckPlanningFile,
    handleProjectPlanningDocumentFileSelected,
    runProjectPlanningDocumentImportAi,
  } = createDevStateAiWorkflows({
    projectRevision,
    isBlueprintSaving: () => blueprintSaving.value || allSaving.value || pageIoBusy.value,
    hasUnconfirmedBlueprintWrite,
    notifyExternalDataViewChanged,
    projectId,
    activePageId,
    currentEditor,
    editor,
    project,
    pageFileNames,
    ownerSession,
    nodeSelectionRevision: nodeSelectionRevisionSlot,
    externalDataViewRevision,
    pageDesignAiAdapter,
    pageDesignAiRunning,
    projectPlanningAdapter,
    projectPlanningAiRunning,
    projectPlanningAiRunRevision,
    projectPlanningDocumentImportDialogVisible,
    projectPlanningDocumentUploading,
    projectPlanningDocumentFileName,
    projectPlanningAttachmentRef,
    aiToolApprovals,
    addStatus,
    currentScopeKey,
    loadBlueprintWorkspaceDataView,
    loadPageToolFileDataView,
    savePageToolFile: saveBoundPageFile,
  })

  function assertPageFileSaveAllowed(input?: Parameters<typeof saveBoundPageFile>[0]) {
    if (pageDesignAiRunning.value || hasPendingPageReview(input)) {
      throw new Error('PAGE_AI_REVIEW_PENDING: 请先完成页面 AI 编辑和文件审查')
    }
    assertCandidateRecovery(input)
  }

  async function savePageToolFile(input: Parameters<typeof saveBoundPageFile>[0]) {
    assertPageFileSaveAllowed(input)
    return saveBoundPageFile(input)
  }

  const {
    loadBlueprint,
    saveNodeChanges,
    saveAll,
    createPageForSelectedNode,
  } = createDevStateBlueprintLoadSave({
    projectId,
    project,
    selectedNode,
    blueprintDirty,
    hasAnyDirty,
    blueprintLoading,
    blueprintSaving,
    blueprintLoadRevision,
    blueprintTreeUnavailableScope,
    loadedBlueprintScopeKeys,
    blueprintTreeLoadFlights,
    allSaving,
    pageIoBusy,
    pendingPageBindingCreate: pendingPageBindingCreateSlot,
    blueprintWorkspaceDataView,
    externalDataViewSessions,
    scenarioDefinitionRevision,
    currentEditor,
    addStatus,
    currentScopeKey,
    readBlueprintProjection,
    refreshBlueprintDraftBindings,
    refreshBlueprintTreeProjection: () => refreshBlueprintTreeProjection(),
    notifyExternalDataViewChanged,
    syncRuntimeNavigationIfDefaultProject,
    loadBlueprintTreeFromDataView,
    loadBlueprintWorkspaceDataView,
    assertPageFileSaveAllowed,
    savePageToolFile,
    resumePendingPageBindingCreate,
    pageFileOperationScope,
    hasExternalDataViewChanges,
    findNodeById,
    resolvePageNodePageId,
    clearActivePageContext,
    selectNode,
  })

  if (getCurrentScope() !== undefined) {
    onScopeDispose(() => {
      unsubscribeProjectBlueprint()
      installScenarioDocument(null)
      releaseBlueprintWorkspaceDataView()
    })
  }

  // ═══════════════════════════════════════════════════════════
  // 节点表单
  // ═══════════════════════════════════════════════════════════

  function loadNodeToForm(node: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData): void {
    const pageId = resolvePageNodePageId(node)
    if (pageId) project.setActivePage(pageId)
    else clearActivePageContext()
    project.selectNode(node.nodeId)
  }

  /** 蓝图编辑覆盖已变化：只刷新投影；提交由页面显式保存或取消。 */
  function markBlueprintDirty(): void {
    blueprintDraftRevision.value++
    externalDataViewRevision.value++
    refreshBlueprintTreeProjection()
  }

  function selectPage(pageId: string): void {
    if (!isBackendConfigPage(pageId)) {
      clearActivePageContext()
      addStatus(`页面 ${pageId} 为宿主页面，不提供后端配置文件编辑`, 'warning')
      return
    }
    setActivePageContext(pageId, activePageId.value !== pageId)
  }

  // ═══════════════════════════════════════════════════════════
  // 节点选中
  // ═══════════════════════════════════════════════════════════

  async function selectBlueprintNodeAndLoad(node: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData): Promise<void> {
    if(pendingPageBindingCreate&&pendingPageBindingCreate.nodeId!==node.nodeId){addStatus('工具页面创建流程尚未完成，请保存或核验后再切换节点','warning');return}
    if(currentEditor.value.hasPendingScenarioVersionAttempt&&selectedNode.value?.nodeId!==node.nodeId){
      addStatus('原场景快照结果尚未核验；请打开场景历史核验原编号和原文后再切换节点','warning');return
    }
    const request = ++selectionRequest, scope = currentScopeKey(), workspace = currentEditor.value
    if (hasExternalDataViewChanges()) {
      addStatus('当前蓝图节点有 DataView 未保存修改，请先保存或取消后再切换节点', 'warning')
      return
    }
    const resume=prepareExternalContextChange()
    try {
      if (blueprintDirty.value && selectedNode.value) void saveNodeChanges()
      const owner=await loadBlueprintWorkspaceDataView()
      if (request !== selectionRequest || currentScopeKey() !== scope || currentEditor.value !== workspace) return
      if (hasExternalDataViewChanges()) {
        addStatus('节点切换期间出现未保存修改，请先处理后再切换', 'warning')
        return
      }
      // 等待工作区期间仍可产生草稿。通过两次检查后，才让原 AI 审查失效并切换目标行。
      nodeSelectionRevisionSlot.value++
      await owner.load(node.nodeId)
      const projection=readBlueprintProjection()
      const currentNode='blueprint' in projection&&projection.blueprint.nodeId===node.nodeId
        ?projection.blueprint:findNodeById(projection.tree,node.nodeId)
      if(request!==selectionRequest||currentScopeKey()!==scope||currentEditor.value!==workspace
        ||currentNode?.projectId!==scope)throw new Error('节点选择期间当前项目树已变化')
      if (selectedNode.value?.nodeId !== currentNode.nodeId || selectedNode.value.dataSpace?.scenarioId !== currentNode.dataSpace?.scenarioId) {
        scenarioLoadSlot.value++; installScenarioDocument(null); pageDataError.value = null
      }
      loadNodeToForm(currentNode)
      const pageId = resolvePageNodePageId(currentNode)
      if (pageId && isConfigNodeKind(ProjectBlueprintDomain.projectNodeDeliveryKind(currentNode))) {
        // The active file and preview load the original file DataViews on demand.
        persistActivePageId(pageId)
      }
    } finally {resume()}
  }
  selectNodeBinding.run = selectBlueprintNodeAndLoad

  async function selectNodeById(nodeId:string):Promise<void>{
    const owner=await loadBlueprintWorkspaceDataView()
    if(!owner.hasTreeProjection)throw new Error('蓝图 DataView 项目树尚未加载')
    const projection=owner.treeProjection()
    const node=projection.nodeId===nodeId?projection:findNodeById(projection.children,nodeId)
    if(node?.nodeId!==nodeId||node.projectId!==owner.projectId)throw new Error('蓝图 DataView 选择行身份不匹配')
    await selectNode(node)
  }

  async function listReferenceProjects(): Promise<ProjectBlueprintDomain.ProjectSummary[]> {
    return editor.listReferenceProjects()
  }

  async function listReferenceProjectPages(targetProjectId: string): Promise<ProjectBlueprintDomain.ProjectPageReference[]> {
    return editor.listReferenceProjectPages(targetProjectId)
  }

  // ═══════════════════════════════════════════════════════════
  // 初始化
  // ═══════════════════════════════════════════════════════════

  async function initialize(): Promise<void> {
    await loadBlueprint(readPersistedPageSelection(selectionKey(projectId.value)))
  }

  return {
    // 项目蓝图树
    /** 定位本次业务所属的应用，不能替代认证租户。 */ get projectId(): string { return projectId.value },
    /** 承载当前可选择项目及选择状态。 */ projectPicker,
    /** 按节点父子关系构造的树数据。 */ treeData,
    /** 依据原父行的查询许可判断新增子项是否可用。 */ childCreateActionState,
    /** 蓝图树是否正在读取。 */ blueprintLoading,
    /** 当前蓝图提交是否仍在处理中。 */ blueprintSaving,
    /** 当前蓝图是否有未提交的修改。 */ blueprintDirty,
    /** 蓝图树中当前选中的节点。 */ selectedNode,

    // 编辑表单读取及字段覆盖都由正式 Base_NavigationInfo DataView 提供
    /** 当前尚未正式确认的蓝图编辑稿。 */ blueprintDraft,
    /** 读取当前节点各字段的访问约束。 */ blueprintNodeFieldAccess,
    /** 逐字段检查目标修改是否可写。 */ blueprintNodeFieldsWritable,
    /** 核对当前节点分区内的编辑权限。 */ blueprintNodeSectionWritable,
    /** 最近确认保存的数据空间标识。 */ persistedDataSpaceId,
    /** 标记场景引用是否尚待确认。 */ sceneBindingPending,

    // 空蓝图状态
    /** 已装载蓝图是否缺少节点。 */ blueprintEmpty,

    // 页面 4 文件
    /** 页面工具需要逐项处理的文件名称。 */ pageFileNames,
    /** 当前设计所定位的页面工具标识。 */ activePageId,
    /** 页面工具是否仍有文件读写未结束。 */ pageIoBusy,
    /** 整组保存是否正在进行。 */ allSaving,
    /** 当前项目工作区的修订号。 */ projectRevision,
    /** 用于识别外接视图的变更轮次。 */ externalDataViewRevision,
    /** 保留页面数据场景的装配错误。 */ pageDataError,
    /** 本次设计所用的共享场景定义。 */ scenarioDefinitionDocument,
    /** 区分同一场景定义的不同编辑版本。 */ scenarioDefinitionRevision,
    /** 按所选节点读取共享场景配置。 */ loadSelectedScenarioViews,
    /** 按所选场景创建视图定义。 */ createSelectedScenarioViews,
    /** 更新当前场景配置的编辑文本。 */ writeScenarioViewText,
    /** 经配置文件视图提交场景正文。 */ saveScenarioViewText,
    /** 列出当前场景文件可读取的历史版本。 */ listScenarioVersions,
    /** 仅读取选定的场景历史版本供比较。 */ previewScenarioVersion,
    /** 为当前场景内容建立版本记录。 */ createScenarioVersion,
    /** 采用指定场景历史版本的内容。 */ restoreScenarioVersion,
    /** 本次页面引用的场景配置是否有待保存变更。 */ pageDataDirty,

    // 页面列表
    /** 当前蓝图可定位的页面摘要。 */ pageList,

    // 状态
    /** 工作区内按发生顺序保留的操作提示。 */ statusMessages,
    /** 标记页面设计任务是否仍在执行。 */ pageDesignAiRunning,
    /** 检查工具调用是否仍在等待决定。 */ aiToolApprovalPending,

    // 项目策划文档导入
    /** 控制策划文档导入对话框的显示。 */ projectPlanningDocumentImportDialogVisible,
    /** 标记策划附件是否正在上传。 */ projectPlanningDocumentUploading,
    /** 指示项目策划任务是否尚未结束。 */ projectPlanningAiRunning,
    /** 本次选定的策划文件名。 */ projectPlanningDocumentFileName,
    /** 上传后供策划任务引用的附件身份。 */ projectPlanningAttachmentRef,
    /** 按轮次记录项目策划进度。 */ projectPlanningAiTimeline,

    // 计算属性
    /** 检查是否仍有工具文件未保存。 */ hasAnyFileDirty,
    /** 核对指定文件内容是否已有本地修改。 */ isPageToolFileDirty,
    /** 检查蓝图、页面与关联视图是否仍有草稿。 */ hasAnyDirty,
    /** 检查蓝图是否有在途或未决提交。 */ hasPendingBlueprintWrite,
    /** 检查蓝图是否存在结果待核验的原提交。 */ hasUnconfirmedBlueprintWrite,
    /** 按已派发的原节点批次回读，不能启动新保存。 */ capturePlanningBatchCheck,
    /** 依据原提交记录核实未决蓝图写入。 */ verifyUnconfirmedBlueprintWrites,
    /** 将其他编辑视图纳入本次工作区的状态检查。 */ registerExternalDataViewSession,
    /** 通知工作区外接视图的编辑状态已变化。 */ notifyExternalDataViewChanged,
    /** 将节点位置变化应用到原查询视图。 */ moveBlueprintNodeInDataView,
    /** 按目标节点的相对位置调整层级或顺序。 */ moveBlueprintNodeRelative,
    /** 从正式蓝图视图装载树节点。 */ loadBlueprintTreeFromDataView,
    /** 按当前展开范围装载蓝图树。 */ loadBlueprintLazyTreeFromDataView,
    /** 按父级读取正式子节点。 */ loadBlueprintChildrenFromDataView,
    /** 按原查询定位目标节点。 */ locateBlueprintNodeFromDataView,
    /** 从当前查询重建蓝图树的展示数据。 */ refreshBlueprintTreeProjection,
    /** 持有正式蓝图原行及权限的工作视图。 */ blueprintWorkspaceDataView,
    /** 为蓝图工作区装配视图的页面实例。 */ blueprintPageRuntime,
    /** 按当前应用与会话装载蓝图工作视图。 */ loadBlueprintWorkspaceDataView,
    /** 经原文件视图提交选定工具文件。 */ savePageToolFile,
    /** 定位指定工具文件对应的视图。 */ getPageToolFileDataView: currentPageFileView,
    /** 取得页面发布清单对应的视图。 */ getPagePublicationManifestDataView,
    /** 按目标页面及文件名装载文件视图。 */ loadPageToolFileDataView,
    /** 读取指定工具文件视图的正文。 */ readPageToolFileDataViewText,
    /** 按工具文件跟踪视图装载与编辑状态。 */ pageToolFileDataViewState,
    /** 将工具文件修改暂存到所属视图。 */ stagePageToolFileDataView,
    /** 按选定版本恢复工具文件内容。 */ restorePageToolVersion,
    /** 读取导航配置所用的字典候选。 */ loadNavigationDictionaryOptions,

    /** 负责本次节点与页面编辑的实例。 */ editor,
    /** 承载本次设计的项目蓝图。 */ project,

    // 方法
    /** 向当前工作区追加有类别的进度消息。 */ addStatus,
    /** 按所选应用进入项目编辑会话。 */ openEditingProject,
    /** 打开当前执行域的项目选择入口。 */ openProjectPickerScope,
    /** 装载所选项目的正式蓝图。 */ loadBlueprint,
    /** 释放当前设计页面的调用上下文。 */ clearActivePageContext,
    /** 切换至指定设计页面。 */ selectPage,
    /** 为当前所选节点建立页面工具。 */ createPageForSelectedNode,
    /** 将所选节点允许读取的内容带入编辑表单。 */ loadNodeToForm,
    /** 登记当前蓝图已有待保存修改。 */ markBlueprintDirty,
    /** 仅提交所选节点的实际修改。 */ saveNodeChanges,
    /** 按各自写入范围处理蓝图、工具与场景修改。 */ saveAll,
    /** 基于当前工具与场景启动页面设计任务。 */ runPageDesignAi,
    /** 保留本次页面工具审查决定。 */ capturePageAiDecisions,
    /** 检查由智能任务产生的文件是否仍需处理。 */ hasUnresolvedPageAiFiles,
    pageAiReview,
    /** 送交策划任务的业务要求。 */ planningRequirement,
    /** 原窗口默认送审的材料。 */ planningNodes,
    /** 局部重新生成的可选非根节点，含空说明节点。 */ planningTargets,
    /** 当前待审蓝图的名称和说明，返回审批前不进入保存。 */ planningAdjustment,
    /** 本轮项目策划的审查意见。 */ planningFeedback,
    /** 本工作区未获回执的工具消息，只读核对，不重发。 */ planningToolChecks,
    /** 允许执行本次待审的工具操作。 */ approveAiTool,
    /** 拒绝本次待审的工具调用。 */ rejectAiTool,
    /** 中止本轮尚未完成的智能工具调用。 */ abortAiTool,
    /** 将蓝图选择切换到目标节点。 */ selectNode,
    /** 按节点标识更新当前选择。 */ selectNodeById,
    /** 路由变化后重新定位设计目标。 */ handlePathChange,
    /** 在蓝图根层新增节点。 */ addRootNode,
    /** 向当前父节点追加子项。 */ addChildNode,
    /** 按明确的父节点标识新增子项。 */ addChildNodeById,
    /** 在蓝图中建立模块节点。 */ addBlueprintModuleNode,
    /** 提交已核对的模块候选。 */ saveBlueprintModuleCandidate,
    /** 读取当前允许引用的项目。 */ listReferenceProjects,
    /** 读取可引用项目的页面目录。 */ listReferenceProjectPages,
    /** 同步移除已处理的树节点。 */ removeNodeFromTree,
    /** 按原节点标识移除目标。 */ removeNodeById,
    /** 按节点身份发起移除并等待结果。 */ removeNodeByIdAndWait,
    /** 更新目标节点在设计树中的位置。 */ moveNodeInTree,
    /** 进入策划文档导入流程。 */ openProjectPlanningDocumentImportDialog,
    /** 结束本次策划文档选择。 */ closeProjectPlanningDocumentImportDialog,
    /** 当次个人资料登记与核对结果。 */ planningFileReview,
    /** 只按原回执核对，不重新上传。 */ recheckPlanningFile,
    /** 显式登记本人文件或核对已有原件。 */ handleProjectPlanningDocumentFileSelected,
    /** 以已确认需求和附件发起整项策划或所选节点的局部修改。 */ runProjectPlanningDocumentImportAi,
    /** 按当前项目准备蓝图与编辑会话。 */ initialize,
  }
}

/** 向应用功能管理界面提供工作区和蓝图编辑状态，并暴露页面设计候选的审阅能力。 */
export type DevState = Omit<ReturnType<typeof useDevState>, 'pageAiReview'> & {
  /** 当前节点可审查的页面文件候选。逐文件决定只影响工作稿，不代表正式发布。 */
  readonly pageAiReview: ReturnType<typeof createDevStateAiWorkflows>['pageAiReview']
}
