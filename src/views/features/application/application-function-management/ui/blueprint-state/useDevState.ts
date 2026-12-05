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
import { createAiRunAdapter, createAiToolApprovalBridge } from '@spark-appworks/spark-app'
import type { AiRunTimelineEvent, NativePageRuntimeSession } from '@spark-appworks/spark-app'
import * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'
import type { PageRuntime } from '@spark-appworks/spark-project-model'

import type { ToolApprovalDisplayItem } from '@spark-appworks/spark-component'
import { getAppProjectBlueprintWorkspace, reloadAndSyncNavigation } from '@/platform-adapters/project/project-shell'
import type { ProjectWorkspaceScope } from '@/platform-adapters/project/project-shell'
import { lowcodeApi, readLowcodePrincipal } from '@/platform-adapters/lowcode-http'
import { APPLICATION_CATALOG_PROJECT_ID } from '@/platform-adapters/application-access/application-scope'
import { hasPendingPageFileViews, hasUnconfirmedPageFileViews } from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace-dataview'
import type { BlueprintNodeFormData } from '@/platform-adapters/project/blueprint-node-form'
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
import { toToolApprovalDisplayItem } from './dev-state-ai-tool-display'
import { NODE_FORM_GROUP_FIELDS, nodeFormGroup } from './dev-state-node-form-fields'
import { readPersistedActivePageId as readPersistedActivePageIdForProject, persistActivePageId as persistActivePageIdForProject } from './dev-state-active-page-persistence'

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
  findPageNodeByPageId,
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
    if ((project.readDirtyProjection().hasAnyDirty || editor.dirtyScenarioIds.length > 0 || hasExternalDataViewChanges() || pageFilesPending) && options.force !== true) {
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
      await loadBlueprint({ preserveActivePageId: readPersistedActivePageId() })
      return true
    } finally {resume()}
  }

  async function openProjectPickerScope(options?: { force?: boolean }): Promise<boolean> {
    return openEditingProject({
      projectId: projectPicker.projectId,
    }, options)
  }

  async function syncRuntimeNavigationIfDefaultProject(): Promise<void> {
    if (isDefaultUserProjectScope()) {
      await reloadAndSyncNavigation()
    }
  }

  function refreshBlueprintDraftBindings(): void {
    blueprintDraftRevision.value++
  }

  const emptyDraft: BlueprintNodeFormData = { nodeId: '', parentNodeId: '', projectId: projectId.value, kind: 'unknown', capability: {}, source: {} }

  function readNodeFormTarget():BlueprintNodeFormData{
    void blueprintDraftRevision.value
    const session=blueprintWorkspaceDataView.value
    if(session?.nodeId&&session.nodeId===selectedNode.value?.nodeId){try{return session.nodeData()}catch{/* no node form values until the selected DataView row is valid */}}
    return emptyDraft
  }
  function writeNodeFormSection(section:string,value:unknown):void{
    const session=blueprintWorkspaceDataView.value,node=readNodeFormTarget()
    if(!session?.nodeId||session.nodeId!==node.nodeId||session.projectId!==projectId.value)throw new Error('当前节点 DataView 尚未就绪，不能编辑蓝图字段')
    const next={...node}
    Object.defineProperty(next,section,{value,configurable:true,enumerable:true,writable:true})
    session.updateNodeData(next)
    blueprintDraftRevision.value++;externalDataViewRevision.value++
    refreshBlueprintTreeProjection()
  }
  const nestedFormProxies=new Map<string,object>()
  function nodeFormSectionProxy(section:string):object{
    const existing=nestedFormProxies.get(section);if(existing)return existing
    const proxy=new Proxy({}, {
      get(_target,property){const group=nodeFormGroup(readNodeFormTarget(),section);if(group===undefined)return undefined;const value:unknown=Object.getOwnPropertyDescriptor(group,property)?.value;return value},
      set(_target:object,property:PropertyKey,value:unknown){const group=nodeFormGroup(readNodeFormTarget(),section);if(!group)throw new Error(`当前蓝图节点没有 ${section} 配置`);const next=Object.assign({},group,{[property]:value});writeNodeFormSection(section,next);return true},
      deleteProperty(){throw new Error('蓝图节点字段不能直接删除')},
      has(_target,property){const group=nodeFormGroup(readNodeFormTarget(),section);return group!==undefined&&Reflect.has(group,property)},
      ownKeys(){const group=nodeFormGroup(readNodeFormTarget(),section);return group===undefined?[]:Reflect.ownKeys(group)},
      getOwnPropertyDescriptor(_target,property){const group=nodeFormGroup(readNodeFormTarget(),section);const descriptor=group===undefined?undefined:Reflect.getOwnPropertyDescriptor(group,property);return descriptor?{...descriptor,configurable:true}:undefined},
    })
    nestedFormProxies.set(section,proxy);return proxy
  }
  const blueprintDraft=reactive(new Proxy(emptyDraft,{
    get(_target,property){const node=readNodeFormTarget(),value:unknown=Reflect.get(node,property,node);return typeof property==='string'&&['capability','navigation','dataSpace','prototype'].includes(property)&&value!==undefined?nodeFormSectionProxy(property):value},
    set(_target,property,value){if(typeof property!=='string'||!['kind','capability','navigation','dataSpace','prototype'].includes(property))throw new Error('蓝图节点身份字段只读');writeNodeFormSection(property,value);return true},
    deleteProperty(_target,property){if(typeof property!=='string'||!['navigation','dataSpace','prototype'].includes(property))throw new Error('蓝图节点身份字段不能删除');writeNodeFormSection(property,undefined);return true},
    has(_target,property){return property in readNodeFormTarget()},
    ownKeys(){return Reflect.ownKeys(readNodeFormTarget())},
    getOwnPropertyDescriptor(_target,property){const node=readNodeFormTarget();const descriptor=Reflect.getOwnPropertyDescriptor(node,property);return descriptor?{...descriptor,configurable:true}:undefined},
  }))
  function blueprintNodeFieldAccess(field:string):Readonly<{read:boolean;write:boolean}>{
    const session=blueprintWorkspaceDataView.value
    if(session!==undefined&&session.nodeId===selectedNode.value?.nodeId)return {read:session.canRead(field),write:session.canWrite(field)}
    return {read:false,write:false}
  }
  /** The designer target is the raw value returned by the formal DataView query. */
  const persistedDataSpaceId = computed(() => {
    void externalDataViewRevision.value
    const session=blueprintWorkspaceDataView.value
    const node=selectedNode.value
    const row=session?.row
    if(!node||!row||session.nodeId!==node.nodeId||session.projectId!==projectId.value
      ||!session.canRead('conid'))return ''
    const raw=row['conid']
    return typeof raw==='string'?raw.trim():''
  })
  /** A staged conid edit fences every designer operation until top-level save/readback. */
  const sceneBindingPending = computed(() => {
    void externalDataViewRevision.value
    const session=blueprintWorkspaceDataView.value
    const node=selectedNode.value
    const row=session?.row
    if(!node||!row||session.nodeId!==node.nodeId||session.projectId!==projectId.value
      ||!session.canRead('conid'))return false
    const raw=row['conid']
    const overlay=session.value('conid')
    const current=overlay===undefined?raw:overlay
    return String(current??'').trim()!==String(raw??'').trim()
  })
  function blueprintNodeFieldsWritable(fields:readonly string[]):boolean{
    const session=blueprintWorkspaceDataView.value
    return session!==undefined&&session.nodeId===selectedNode.value?.nodeId?session.canWriteFields(fields):false
  }
  function blueprintNodeSectionWritable(section:string):boolean{return blueprintNodeFieldsWritable(NODE_FORM_GROUP_FIELDS[section]??[])}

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

  const nodeSelectionRevisionSlot = { value: 0 }

  // ── SPARK AI tool approval bridge + pageDesign entry ──
  const pageDesignAiAdapter = createAiRunAdapter()
  const pageDesignAiRunRevision = ref(0)
  const aiToolApprovals = createAiToolApprovalBridge()
  const aiToolApprovalRevision = ref(0)
  const pageDesignAiRunning = computed(() => {
    void pageDesignAiRunRevision.value
    return pageDesignAiAdapter.isRunning()
  })
  const aiToolApprovalPending = computed<readonly ToolApprovalDisplayItem[]>(() => {
    void aiToolApprovalRevision.value
    return aiToolApprovals.listPending().map(toToolApprovalDisplayItem)
  })

  aiToolApprovals.subscribe(() => {
    aiToolApprovalRevision.value += 1
  })

  // ── SPARK AI project planning document import ──
  const projectPlanningDocumentImportDialogVisible = ref(false)
  const projectPlanningDocumentUploading = ref(false)
  const projectPlanningAiRunning = ref(false)
  const projectPlanningDocumentFileName = ref('')
  const projectPlanningAttachmentRef = ref('')
  const projectPlanningAdapter = createAiRunAdapter()
  const projectPlanningAiRunRevision = ref(0)
  const projectPlanningAiTimeline = computed<readonly AiRunTimelineEvent[]>(() => {
    void projectPlanningAiRunRevision.value
    return projectPlanningAdapter.snapshot().timeline.slice(-8).reverse()
  })

  projectPlanningAdapter.subscribe(() => {
    projectPlanningAiRunRevision.value += 1
  })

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

  function readPersistedActivePageId(): string {
    return readPersistedActivePageIdForProject(projectId.value)
  }

  function persistActivePageId(pageId: string): void {
    persistActivePageIdForProject(projectId.value, pageId)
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

  /** 只核验已捕获的提交或续办原命令。普通编辑仍由其保存入口处理。 */
  async function verifyUnconfirmedBlueprintWrites(): Promise<void> {
    const owner = blueprintWorkspaceDataView.value
    if (!owner || allSaving.value || pageIoBusy.value || blueprintSaving.value || !hasUnconfirmedBlueprintWrite()) return
    allSaving.value = true
    try {
      if (pendingMountedPageDelete) await completePendingMountedPageDelete()
      else if (pendingPageBindingCreate) await resumePendingPageBindingCreate()
      else if (owner.hasPendingBlueprintCommand) await owner.save()
      else await savePendingPageFiles(owner.dataSet, true)
      if (blueprintWorkspaceDataView.value === owner) {
        refreshBlueprintTreeProjection()
        addStatus('原提交已确认', 'success')
      }
    } catch (error) {
      addStatus(`原提交仍待核验：${String(error)}`, 'error')
    } finally {
      allSaving.value = false
      notifyExternalDataViewChanged()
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
    if (pageId && selectedNode.value && isConfigNodeKind(ProjectBlueprintDomain.projectNodeDeliveryKind(selectedNode.value))) {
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
    savePageToolFile,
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
    return dirtyProjection.value.hasAnyDirty || editor.dirtyScenarioIds.length > 0 || fileDataSet !== undefined && hasUnconfirmedPageFileViews(fileDataSet)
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
    openProjectPlanningDocumentImportDialog,
    closeProjectPlanningDocumentImportDialog,
    handleProjectPlanningDocumentFileSelected,
    runProjectPlanningDocumentImportAi,
  } = createDevStateAiWorkflows({
    projectId,
    activePageId,
    currentEditor,
    editor,
    project,
    pageFileNames,
    ownerSession,
    nodeSelectionRevision: nodeSelectionRevisionSlot,
    pageDesignAiAdapter,
    pageDesignAiRunRevision,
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
    savePageToolFile,
  })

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
    savePageToolFile,
    resumePendingPageBindingCreate,
    pageFileOperationScope,
    hasExternalDataViewChanges,
    findNodeById,
    findPageNodeByPageId,
    resolvePageNodePageId,
    setActivePageContext,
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

  function approveAiTool(requestId: string): void {
    if (!aiToolApprovals.decide(requestId, { status: 'allow' })) return
    addStatus('AI 工具调用已允许', 'info')
  }

  function rejectAiTool(requestId: string, reason: string): void {
    const normalizedReason = reason.trim()
    if (!aiToolApprovals.decide(requestId, {
      status: 'reject',
      reason: normalizedReason || '用户拒绝工具调用',
      fix: '请根据用户拒绝原因调整方案；必要时先询问用户。',
    })) return
    addStatus('AI 工具调用已拒绝', 'warning')
  }

  function abortAiTool(requestId: string, reason: string): void {
    const normalizedReason = reason.trim()
    if (!aiToolApprovals.decide(requestId, {
      status: 'abort',
      reason: normalizedReason || '用户中止工具调用',
    })) return
    addStatus('AI 工具调用已中止', 'warning')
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
    const selectionRevision=++nodeSelectionRevisionSlot.value,scope=currentScopeKey(),workspace=currentEditor.value
    if (hasExternalDataViewChanges()) {
      addStatus('当前蓝图节点有 DataView 未保存修改，请先保存或取消后再切换节点', 'warning')
      return
    }
    const resume=prepareExternalContextChange()
    try {
      if (blueprintDirty.value && selectedNode.value) void saveNodeChanges()
      const owner=await loadBlueprintWorkspaceDataView()
      if (hasExternalDataViewChanges()) {
        addStatus('节点切换期间出现未保存修改，请先处理后再切换', 'warning')
        return
      }
      await owner.load(node.nodeId)
      const projection=readBlueprintProjection()
      const currentNode='blueprint' in projection&&projection.blueprint.nodeId===node.nodeId
        ?projection.blueprint:findNodeById(projection.tree,node.nodeId)
      if(selectionRevision!==nodeSelectionRevisionSlot.value||currentScopeKey()!==scope||currentEditor.value!==workspace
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
    const persistedActivePageId = readPersistedActivePageId()
    await loadBlueprint({ preserveActivePageId: persistedActivePageId })
  }

  return {
    // 项目蓝图树
    get projectId(): string { return projectId.value },
    projectPicker,
    treeData,
    childCreateActionState,
    blueprintLoading,
    blueprintSaving,
    blueprintDirty,
    selectedNode,

    // 编辑表单读取及字段覆盖都由正式 Base_NavigationInfo DataView 提供
    blueprintDraft,
    blueprintNodeFieldAccess,
    blueprintNodeFieldsWritable,
    blueprintNodeSectionWritable,
    persistedDataSpaceId,
    sceneBindingPending,

    // 空蓝图状态
    blueprintEmpty,

    // 页面 4 文件
    pageFileNames,
    activePageId,
    pageIoBusy,
    allSaving,
    projectRevision,
    externalDataViewRevision,
    pageDataError,
    scenarioDefinitionDocument,
    scenarioDefinitionRevision,
    loadSelectedScenarioViews,
    createSelectedScenarioViews,
    writeScenarioViewText,
    saveScenarioViewText,
    listScenarioVersions,
    previewScenarioVersion,
    createScenarioVersion,
    restoreScenarioVersion,
    pageDataDirty,

    // 页面列表
    pageList,

    // 状态
    statusMessages,
    pageDesignAiRunning,
    aiToolApprovalPending,

    // 项目策划文档导入
    projectPlanningDocumentImportDialogVisible,
    projectPlanningDocumentUploading,
    projectPlanningAiRunning,
    projectPlanningDocumentFileName,
    projectPlanningAttachmentRef,
    projectPlanningAiTimeline,

    // 计算属性
    hasAnyFileDirty,
    isPageToolFileDirty,
    hasAnyDirty,
    hasPendingBlueprintWrite,
    hasUnconfirmedBlueprintWrite,
    verifyUnconfirmedBlueprintWrites,
    registerExternalDataViewSession,
    notifyExternalDataViewChanged,
    moveBlueprintNodeInDataView,
    moveBlueprintNodeRelative,
    loadBlueprintTreeFromDataView,
    loadBlueprintLazyTreeFromDataView,
    loadBlueprintChildrenFromDataView,
    locateBlueprintNodeFromDataView,
    refreshBlueprintTreeProjection,
    blueprintWorkspaceDataView,
    blueprintPageRuntime,
    loadBlueprintWorkspaceDataView,
    savePageToolFile,
    getPageToolFileDataView: currentPageFileView,
    getPagePublicationManifestDataView,
    loadPageToolFileDataView,
    readPageToolFileDataViewText,
    pageToolFileDataViewState,
    stagePageToolFileDataView,
    restorePageToolVersion,
    loadNavigationDictionaryOptions,

    editor,
    project,

    // 方法
    addStatus,
    openEditingProject,
    openProjectPickerScope,
    loadBlueprint,
    clearActivePageContext,
    selectPage,
    createPageForSelectedNode,
    loadNodeToForm,
    markBlueprintDirty,
    saveNodeChanges,
    saveAll,
    runPageDesignAi,
    approveAiTool,
    rejectAiTool,
    abortAiTool,
    selectNode,
    selectNodeById,
    handlePathChange,
    addRootNode,
    addChildNode,
    addChildNodeById,
    addBlueprintModuleNode,
    saveBlueprintModuleCandidate,
    listReferenceProjects,
    listReferenceProjectPages,
    removeNodeFromTree,
    removeNodeById,
    removeNodeByIdAndWait,
    moveNodeInTree,
    openProjectPlanningDocumentImportDialog,
    closeProjectPlanningDocumentImportDialog,
    handleProjectPlanningDocumentFileSelected,
    runProjectPlanningDocumentImportAi,
    initialize,
  }
}

/** Dev State 的运行状态。 */
export type DevState = ReturnType<typeof useDevState>
