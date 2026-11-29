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
import { ref, shallowRef, reactive, computed, getCurrentScope, nextTick, onScopeDispose } from 'vue'
import { createAiRunAdapter, createAiToolApprovalBridge, NativePageRuntimeSession } from '@spark-appworks/spark-app'
import type { AiRunTimelineEvent } from '@spark-appworks/spark-app'
import type { AiToolApprovalRequest } from '@spark-appworks/spark-app'
import * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'

import type { ToolApprovalDisplayItem } from '@spark-appworks/spark-component'
import {
  runPageDesignAiSession,
  type PageDesignAiRunOptions,
} from '@/services/page-design/page-design-ai-runner'
import { runProjectPlanningAiSession } from '@/services/project-planning/project-planning-ai-runner'
import {
  isProjectPlanningDocumentFile,
  uploadProjectPlanningAttachment,
} from '@/services/project-planning/project-planning-attachments'
import { getAppProjectBlueprintWorkspace } from '@/services/project/project-shell'
import type { ProjectWorkspaceScope } from '@/services/project/project-shell'
import { reloadAndSyncNavigation } from '@/services/project/project-shell'
import {RequestState,type DataView,type DataSet,type DataViewSourceWriteAttemptStatus} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import { lowcodeApi, readLowcodePrincipal } from '@/platform-adapters/lowcode-runtime'
import { APPLICATION_CATALOG_PROJECT_ID } from '@/services/application-scope'
import {formatFileSnapshotName} from '@/platform-adapters/api/design/lowcode-file-identity'
import { assembleLowcodeRuntimeScenario, loadLowcodeRuntimeScenario } from '@/platform-adapters/data-space/lowcode-data-space-runtime'
import { readRepositoryScenarioText } from '@/platform-adapters/resources/repository/scenarios/resource'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import {LowcodeDictionary} from '@/platform-adapters/resources/structured-config/dictionary/resource'
import {getSystemScenarioResource} from '@/registries/system-scenario-registry'
import {createPageFileResourceView, createPagePublicationManifestFileView, pageFileResourceViewId, type PageToolFileBindingScope} from '@/services/project/page-tool-file-dataview'
import { BlueprintWorkspaceDataView, type BlueprintModuleCreateCandidate, type BlueprintNodeFormData } from '@/services/project/blueprint-workspace-dataview'
import {createPageToolFiles,compensatePageToolFiles,deletePageToolFiles,preparePageToolFileDeletion,retainSharedPageToolFiles,assertPageToolFileDeletionReady,findPendingPageToolFileHistory,beginPageToolFileCreation,type PageToolFileCreation} from '@/services/project/page-tool-file-operations'

const PAGE_FILE_TABLE='ProjectToolFile'

const {
  isConfigFilesPageSurface,
  isConfigNodeKind,
  findNodeById,
  findPageNodeByPageId,
  findNodeLocation,
  resolvePageNodePageId,
  normalizePageIdFromPath,
  PAGE_TOOL_FILE_NAMES,
} = ProjectBlueprintDomain
const DATA_SPACE_CATALOG_SCENARIO_ID = getSystemScenarioResource('dataSpaceCatalog').scenarioId
function isPageToolFileName(value:unknown):value is ProjectBlueprintDomain.PageToolFileName{
  return typeof value==='string'&&PAGE_TOOL_FILE_NAMES.some(name=>name===value)
}

function createLiveTargetProxy<T extends object>(readTarget: () => T): T {
  const initial = readTarget()
  return new Proxy(initial, {
    get(_target, property) {
      const target = readTarget()
      const value: unknown = Reflect.get(target, property, target)
      if (typeof value !== 'function') return value
      const boundValue: unknown = value.bind(target)
      return boundValue
    },
    set(_target, property, value) {
      return Reflect.set(readTarget(), property, value)
    },
    deleteProperty(_target, property) {
      return Reflect.deleteProperty(readTarget(), property)
    },
    has(_target, property) {
      return property in readTarget()
    },
    ownKeys() {
      return Reflect.ownKeys(readTarget())
    },
    getOwnPropertyDescriptor(_target, property) {
      const descriptor = Reflect.getOwnPropertyDescriptor(readTarget(), property)
      if (!descriptor) return undefined
      return { ...descriptor, configurable: true }
    },
  })
}

// ═══════════════════════════════════════════════════════════
// 类型
// ═══════════════════════════════════════════════════════════

/** 蓝图节点阶段字典与用户目录所在空间；在蓝图运行实例中声明为按需装配。 */
export const BLUEPRINT_NODE_STATUS_SCENARIO_ID = 'FB291E325272007AEED8921C28B93CFD'
/** 蓝图节点负责人候选的应用成员关系空间；在蓝图运行实例中声明为按需装配。 */
export const BLUEPRINT_APPLICATION_MEMBER_SCENARIO_ID = '0C70F74793F9E858B71E0DBDEC784D57'
/** 维度来源绑定与映射所在的仓库内置空间；用户应用不持有其配置文件，按需从仓库配置装配。 */
export const BLUEPRINT_DIMENSION_DESIGN_SCENARIO_ID = getSystemScenarioResource('dimensionDesign').scenarioId
/** 正式维度结果台账空间；维度来源保存前核验受保护字段引用，按需从仓库配置装配。 */
export const BLUEPRINT_DIMENSION_LEDGER_SCENARIO_ID = getSystemScenarioResource('dimensionLedger').scenarioId
const BLUEPRINT_REPOSITORY_SCENARIOS = new Map([[BLUEPRINT_DIMENSION_DESIGN_SCENARIO_ID, getSystemScenarioResource('dimensionDesign')],
  [BLUEPRINT_DIMENSION_LEDGER_SCENARIO_ID, getSystemScenarioResource('dimensionLedger')]])
const BLUEPRINT_OPTION_SCENARIO_IDS: readonly string[] = [BLUEPRINT_NODE_STATUS_SCENARIO_ID, BLUEPRINT_APPLICATION_MEMBER_SCENARIO_ID,
  BLUEPRINT_DIMENSION_DESIGN_SCENARIO_ID, BLUEPRINT_DIMENSION_LEDGER_SCENARIO_ID]

/** Status Message 的语义模型。 */
export type StatusMessage = {
    /** 展示文本。 */
text: string
    /** 类型标识。 */
type: 'success' | 'warning' | 'error' | 'info'
    /** time 字段。 */
time: string}

/** Dev Context Config 的配置结构。 */
export type DevContextConfig = {
    /** 占位提示文本。 */
placeholder: string
    /** default Value 字段。 */
defaultValue: string
    /** param Name 名称。 */
paramName: string}

/** DataView-backed page areas register the same dirty/save owner with the 蓝图 shell. */
export type ExternalDataViewSession = Readonly<{
  isDirty: () => boolean
  hasUnconfirmedSave?: () => boolean
  save: () => Promise<void>
  prepareContextChange?: () => () => void
  moveBlueprintNode?: (nodeId: string, parentId: string | null, index: number) => Promise<void>
  moveBlueprintNodeRelative?: (command:Readonly<{nodeId:string;targetNodeId:string;position:'before'|'after'|'inner'}>) => Promise<void>
  treeProjection?: () => ProjectBlueprintDomain.ProjectBlueprintTreeData
  hasTreeProjection?: () => boolean
  childCreateActionState?: (parentNodeId:string) => 'enabled'|'hidden'|'disabled'|'unknown'
}>
type PendingPageBindingCreate={kind:'binding';pageId:string;parentId:string;nodeId:string;projectId:string;title:string;icon:string;fileCreation:PageToolFileCreation;stage:'files'|'blueprint'|'compensate'|'done'}
type PendingChildPageCreate={kind:'child';pageId:string;parentId:string;nodeId:string;projectId:string;childInput:Record<string,unknown>;fileCreation:PageToolFileCreation;stage:'files'|'blueprint'|'compensate'|'done'}
type PendingPageOperation=PendingPageBindingCreate|PendingChildPageCreate
type PendingMountedPageDelete={pageId:string;customPath:string;nodeId:string;projectId:string;parentNodeId:string;title:string;stage:'blueprint'|'files'}
type BlueprintOwnerBundle={key:string;workspace:ProjectBlueprintDomain.ProjectWorkspace;scopeFingerprint:string;executionProjectId:string;leaseGeneration:number;runtime:PageRuntime;session:NativePageRuntimeSession;blueprint:BlueprintWorkspaceDataView;assertCurrent:(()=>void)|undefined;
  /** 当前持有该 owner 的工作区实例所做的完整租约核验；每次取得租约时设置、释放时清除。长期绑定经此跟随续接的持有者。 */
  holderCheck:(()=>void)|undefined;pendingMountedPageDelete:PendingMountedPageDelete|undefined;pendingPageBindingCreate:PendingPageOperation|undefined}
/** 文件 DataView 等长期绑定的守卫：跟随 owner 当前持有者，而不是绑定时的工作区实例。 */
function assertOwnerBundleHeld(bundle:BlueprintOwnerBundle):void{
  const check=bundle.holderCheck
  if(!check)throw new Error('蓝图 DataView owner 当前未被同项目工作区持有')
  check()
}
function captureOwnerBundleOperation(bundle:BlueprintOwnerBundle):()=>void{
  assertOwnerBundleHeld(bundle)
  const generation=bundle.leaseGeneration
  return ()=>{
    if(bundle.leaseGeneration!==generation)throw new Error('PAGE_TOOL_FILE_VIEW_STALE: 原工作区租约已失效')
    assertOwnerBundleHeld(bundle)
  }
}
function pageFileBindingScope(bundle:BlueprintOwnerBundle):PageToolFileBindingScope{
  return {assertCurrent:()=>assertOwnerBundleHeld(bundle),captureOperationScope:()=>captureOwnerBundleOperation(bundle)}
}
const blueprintOwnerBundles=new WeakMap<ProjectBlueprintDomain.ProjectWorkspace,Map<string,BlueprintOwnerBundle>>()
let blueprintLeaseGeneration=0
function devSystemOwnerKey(scope:ProjectWorkspaceScope):string{return scope.projectId}
async function fingerprintRequestScope(token:string):Promise<string>{
  const digest=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('')
}
function getBlueprintOwnerBundle(workspace:ProjectBlueprintDomain.ProjectWorkspace,key:string):BlueprintOwnerBundle|undefined{return blueprintOwnerBundles.get(workspace)?.get(key)}
function setBlueprintOwnerBundle(bundle:BlueprintOwnerBundle):void{let byScope=blueprintOwnerBundles.get(bundle.workspace);if(!byScope){byScope=new Map();blueprintOwnerBundles.set(bundle.workspace,byScope)}byScope.set(bundle.key,bundle)}
function deleteBlueprintOwnerBundle(workspace:ProjectBlueprintDomain.ProjectWorkspace,key:string):void{const byScope=blueprintOwnerBundles.get(workspace);byScope?.delete(key);if(byScope?.size===0)blueprintOwnerBundles.delete(workspace)}

// ═══════════════════════════════════════════════════════════
// 共享状态工厂
// ═══════════════════════════════════════════════════════════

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
  let activeBlueprintSession: NativePageRuntimeSession | undefined
  let pendingMountedPageDelete:PendingMountedPageDelete|undefined
  let pendingPageBindingCreate:PendingPageOperation|undefined
  let activeOwnerBundle:BlueprintOwnerBundle|undefined
  let ownerLeaseGeneration=0
  let ownerScopeToken:string|undefined
  let blueprintWorkspaceLoad: Promise<BlueprintWorkspaceDataView> | undefined
  let blueprintWorkspaceLoadRevision=0
  let unregisterBlueprintWorkspaceSession:(()=>void)|undefined
  const assertOwnerBundleCurrent=(bundle:BlueprintOwnerBundle):void=>{
    if(activeOwnerBundle!==bundle||bundle.leaseGeneration!==ownerLeaseGeneration||bundle.assertCurrent===undefined)throw new Error('蓝图 DataView owner 当前未被同项目工作区持有')
    const requestScope=lowcodeApi.readRequestScope()
    if(ownerScopeToken===undefined||requestScope.token!==ownerScopeToken||requestScope.headers['X-AppId']!==bundle.executionProjectId)throw new Error('蓝图 owner 认证请求作用域已变化')
    bundle.assertCurrent()
  }
  function currentPageFileView(pageId:string,fileName:ProjectBlueprintDomain.PageToolFileName):DataView{
    const bundle=activeOwnerBundle,session=blueprintWorkspaceDataView.value
    if(!bundle||!session||bundle.blueprint!==session)throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 当前 DataSet 未就绪')
    return createPageFileResourceView({dataSet:session.dataSet,appId:session.projectId,pageId,fileName,workspace:bundle.workspace,...pageFileBindingScope(bundle)})
  }
  /** 读取或暂存只定位已加载的原文件 DataView；不重新绑定，避免替换在途保存所依赖的绑定。 */
  function loadedPageFileView(pageId:string,fileName:ProjectBlueprintDomain.PageToolFileName):DataView{
    const bundle=activeOwnerBundle,session=blueprintWorkspaceDataView.value
    if(!bundle||!session||bundle.blueprint!==session)throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 当前 DataSet 未就绪')
    assertOwnerBundleCurrent(bundle)
    const view=session.dataSet.getView('ProjectToolFile',pageFileResourceViewId(pageId,fileName))
    if(!view||view.destroyed)throw new Error('PAGE_TOOL_FILE_VIEW_ROW: 当前文件 DataView 尚未按目标身份加载')
    return view
  }
  function pageFileOperationScope(pageId:string){
    const bundle=activeOwnerBundle,session=blueprintWorkspaceDataView.value
    if(!bundle||!session||bundle.blueprint!==session)throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 当前正式 DataSet 未就绪')
    return {dataSet:session.dataSet,appId:session.projectId,pageId,assertCurrent:captureOwnerBundleOperation(bundle),viewScope:pageFileBindingScope(bundle)}
  }
  /** 发布工作清单复用工作台文件 owner，文件操作捕获当次租约。 */
  function getPagePublicationManifestDataView(pageId:string):DataView{
    const {dataSet,appId,viewScope}=pageFileOperationScope(pageId)
    return createPagePublicationManifestFileView({dataSet,appId,pageId,workspace:currentEditor.value,...viewScope})
  }
  function readPageToolFileDataViewText(pageId:string,fileName:ProjectBlueprintDomain.PageToolFileName):string{
    const view=loadedPageFileView(pageId,fileName)
    const row=view.currentRow
    const id=row&&view.getPkKey(row)
    const edited=id===null||id===undefined?row:view.getEditingRow(id)??row
    if(edited?.['pageId']!==pageId||edited['fileName']!==fileName||typeof edited['text']!=='string')throw new Error('PAGE_TOOL_FILE_VIEW_ROW: 当前文件 DataView 尚未按目标身份加载')
    return edited['text']
  }
  function pageToolFileDataViewState(pageId:string,fileName:ProjectBlueprintDomain.PageToolFileName){
    const view=loadedPageFileView(pageId,fileName),row=view.currentRow,id=row&&view.getPkKey(row)
    if(!row||id===null||id===undefined||row['pageId']!==pageId||row['fileName']!==fileName)throw new Error('PAGE_TOOL_FILE_VIEW_ROW: 当前文件 DataView 尚未按目标身份加载')
    return {view,row,id,dirty:view.dirtyTracking.hasPendingChanges(id)||view.hasEditingChanges(id),unconfirmed:view.hasUnconfirmedSave}
  }
  type PageToolSaveOutcome = DataViewSourceWriteAttemptStatus
    | Readonly<{state: 'not-submitted'}>
    | Readonly<{state: 'follow-up-failed'; message: string}>
  type PendingPageToolFileTarget=Readonly<{pageId:string;fileName:ProjectBlueprintDomain.PageToolFileName;text:unknown}>
  function pendingPageToolFileTargets(dataSet:DataSet|undefined):PendingPageToolFileTarget[]{
    const table=dataSet?.getTable(PAGE_FILE_TABLE)
    if(!table)return []
    const targets=table.viewList.flatMap(view=>view.viewId==='default'?[]:view.rows.flatMap(row=>{
      const id=view.getPkKey(row),pageId=row['pageId'],fileName=row['fileName']
      if(id===undefined||typeof pageId!=='string'||!pageId||!isPageToolFileName(fileName))return []
      const edited=view.getEditingRow(id)??row
      return view.hasUnconfirmedSave||view.hasEditingChanges(id)||view.dirtyTracking.hasPendingChanges(id)?[{pageId,fileName,text:edited['text']}]:[]
    }))
    return [...new Map(targets.map(target=>[`${target.pageId}/${target.fileName}`,target])).values()]
  }
  function hasPendingPageFileViews(dataSet:DataSet):boolean{return pendingPageToolFileTargets(dataSet).length>0}
  function hasUnconfirmedPageFileViews(dataSet:DataSet):boolean{return dataSet.getTable(PAGE_FILE_TABLE)?.viewList.some(view=>view.viewId!=='default'&&view.hasUnconfirmedSave)===true}
  async function savePendingPageFiles(dataSet:DataSet, verifyOnly = false):Promise<void>{
    const owner=activeOwnerBundle
    if(owner?.blueprint.dataSet!==dataSet)throw new Error('PAGE_TOOL_FILE_SAVE_SCOPE: 当前工作区与待保存文件不一致')
    const assertLease=captureOwnerBundleOperation(owner)
    const table=dataSet.getTable(PAGE_FILE_TABLE)
    if(!table)throw new Error('PAGE_TOOL_FILE_MAPPING: 正式 ProjectToolFile DataTable 缺失')
    if(verifyOnly){
      const journal=await dataSet.verifySaveJournal()
      assertLease()
      const unknown=journal.views.find(view=>view.state==='unknown')
      if(unknown)throw unknown.originalError??new Error('PAGE_TOOL_FILE_UNKNOWN: 原文件 DataView 回执仍待核验')
      return
    }
    let confirmed = 0
    try {
      for (const view of table.viewList) {
        if (view.viewId === 'default' || !view.dirtyTracking.hasPendingChanges() && !view.hasEditingChanges() && !view.hasUnconfirmedSave) continue
        const result = await dataSet.saveChanges({views: [{tableName: PAGE_FILE_TABLE, viewId: view.viewId}]})
        assertLease()
        if (!result.success) throw result.error ?? new Error(result.message ?? 'ProjectToolFile DataView 保存失败')
        if (view.hasUnconfirmedSave) throw new Error('PAGE_TOOL_FILE_UNKNOWN: 文件 DataView 回执仍待核验')
        const receipt = result.data?.viewResults.find(item => item.tableName === PAGE_FILE_TABLE && item.viewId === view.viewId)
        if (!receipt || receipt.createdCount + receipt.savedCount + receipt.deletedCount === 0
          || receipt.failedCount > 0 || receipt.failedEditingRows > 0) {
          throw new Error(`工具工作文件 ${view.viewId} 本轮未取得有效提交回执`)
        }
        confirmed++
        if (result.data?.followUpError) throw result.data.followUpError
      }
    } catch (cause) {
      if (confirmed > 0) addStatus(`已确认 ${confirmed} 个工具工作文件视图的提交`, 'info')
      throw cause
    }
    if (confirmed > 0) addStatus('工具工作文件本轮提交已确认', 'success')
  }
  function releaseBlueprintWorkspaceDataView():void{
    blueprintWorkspaceLoadRevision++
    unregisterBlueprintWorkspaceSession?.();unregisterBlueprintWorkspaceSession=undefined
    const bundle=activeOwnerBundle
    let retainHistoryOwner=false
    if(bundle?.leaseGeneration===ownerLeaseGeneration){
      bundle.pendingMountedPageDelete=pendingMountedPageDelete
      bundle.pendingPageBindingCreate=pendingPageBindingCreate
      const pending=!!pendingMountedPageDelete||!!pendingPageBindingCreate||bundle.blueprint.hasPendingBlueprintCommand
        ||bundle.blueprint.isBusy||bundle.blueprint.dirty
        ||(bundle.blueprint.dataSet.getTable(PAGE_FILE_TABLE)?.viewList.some(view=>view.dirtyTracking.hasPendingChanges()||view.hasEditingChanges()||view.hasUnconfirmedSave)??false)
        ||findPendingPageToolFileHistory(bundle.blueprint.dataSet)!==undefined
        ||bundle.workspace.hasPendingScenarioVersionAttempt
      retainHistoryOwner=bundle.workspace.hasPendingScenarioVersionAttempt
      if(!pending){for(const page of bundle.workspace.project.design.pages)page.unbindCleanFileDataViews();deleteBlueprintOwnerBundle(bundle.workspace,bundle.key);bundle.blueprint.dispose();bundle.session.dispose()}
      bundle.assertCurrent=undefined
      bundle.holderCheck=undefined
      ownerScopeToken=undefined
    }else if(!bundle){
      blueprintWorkspaceDataView.value?.dispose()
      activeBlueprintSession?.dispose()
    }
    ownerScopeToken=undefined
    activeOwnerBundle=retainHistoryOwner?bundle:undefined
    blueprintWorkspaceDataView.value=undefined
    activeBlueprintSession=undefined
    blueprintPageRuntime.value=undefined
    blueprintWorkspaceLoad=undefined
    externalDataViewRevision.value++
  }
  async function loadBlueprintWorkspaceDataView():Promise<BlueprintWorkspaceDataView>{
    if(workspaceScope?.active===false)throw new Error('DEV_SYSTEM_OWNER_LEASE_STALE: 请求工作区已关闭')
    const projectKey=projectId.value,workspace=currentEditor.value
    if(blueprintWorkspaceDataView.value?.projectId===projectKey){if(activeOwnerBundle)assertOwnerBundleCurrent(activeOwnerBundle);return blueprintWorkspaceDataView.value}
    if(blueprintWorkspaceLoad)return blueprintWorkspaceLoad
    const bundleKey=devSystemOwnerKey(activeEditScope.value)
    const requestScope=lowcodeApi.readRequestScope()
    const scopeToken=requestScope.token
    const executionProjectId=requestScope.headers['X-AppId']
    if(!executionProjectId)throw new Error('SPARK_EXECUTION_SCOPE_REQUIRED: 蓝图场景缺少当前执行应用身份')
    const revision=++blueprintWorkspaceLoadRevision
    const loading=(async()=>{
      const parked=getBlueprintOwnerBundle(workspace,bundleKey)
      if(parked){
        if(parked.assertCurrent!==undefined)throw new Error('DEV_SYSTEM_OWNER_LEASE_ACTIVE: 同项目 DataView owner 仍由另一 SPA scope 持有')
        const parkedGeneration=parked.leaseGeneration
        const fingerprint=await fingerprintRequestScope(scopeToken)
        if(revision!==blueprintWorkspaceLoadRevision||projectId.value!==projectKey||currentEditor.value!==workspace)throw new Error('DEV_SYSTEM_OWNER_LEASE_STALE: 请求工作区已关闭或切换')
        if(parked.scopeFingerprint!==fingerprint||parked.executionProjectId!==executionProjectId)throw new Error('DEV_SYSTEM_OWNER_AUTH_SCOPE: 同项目存在另一认证上下文的待处理 owner；拒绝交叉续接')
        if(blueprintOwnerBundles.get(workspace)?.get(bundleKey)!==parked||lowcodeApi.readRequestScope().token!==scopeToken||lowcodeApi.readRequestScope().headers['X-AppId']!==executionProjectId)throw new Error('DEV_SYSTEM_OWNER_AUTH_SCOPE: owner 核验期间认证上下文或租约已变化')
        if(parked.leaseGeneration!==parkedGeneration)throw new Error('DEV_SYSTEM_OWNER_LEASE_ACTIVE: 同项目 DataView owner 已被其他工作区接管')
        if(parked.blueprint.projectId!==projectKey||parked.runtime.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)!==parked.blueprint.dataSet)throw new Error('DEV_SYSTEM_OWNER_IDENTITY: parked owner 不属于当前项目或运行时')
        const guard=()=>{if(projectId.value!==projectKey||currentEditor.value!==workspace||lowcodeApi.readRequestScope().token!==scopeToken||lowcodeApi.readRequestScope().headers['X-AppId']!==executionProjectId)throw new Error('蓝图 owner lease 已失效')}
        parked.leaseGeneration=++blueprintLeaseGeneration
        ownerLeaseGeneration=parked.leaseGeneration
        ownerScopeToken=scopeToken
        parked.assertCurrent=guard
        parked.holderCheck=()=>assertOwnerBundleCurrent(parked)
        parked.blueprint.rebindScope(()=>assertOwnerBundleCurrent(parked))
        activeOwnerBundle=parked
        pendingMountedPageDelete=parked.pendingMountedPageDelete
        pendingPageBindingCreate=parked.pendingPageBindingCreate
        blueprintPageRuntime.value=parked.runtime
        activeBlueprintSession=parked.session
        blueprintWorkspaceDataView.value=parked.blueprint
        const session=parked.blueprint
        const external:ExternalDataViewSession={isDirty:()=>session.dirty||hasPendingPageFileViews(session.dataSet)||!!pendingMountedPageDelete||!!pendingPageBindingCreate,hasUnconfirmedSave:()=>session.hasPendingBlueprintCommand||hasUnconfirmedPageFileViews(session.dataSet),save:async()=>{
          assertOwnerBundleCurrent(parked)
          if(pendingMountedPageDelete){await completePendingMountedPageDelete();return}
          if(pendingPageBindingCreate){await resumePendingPageBindingCreate();return}
          if(hasPendingPageFileViews(session.dataSet)||hasUnconfirmedPageFileViews(session.dataSet))await savePendingPageFiles(session.dataSet)
          if(session.dirty)await session.save()
          refreshBlueprintTreeProjection()
          return
        },
          moveBlueprintNode:(id,parent,index)=>session.moveNode(id,parent,index),moveBlueprintNodeRelative:command=>session.moveNodeRelative(command),treeProjection:()=>session.treeProjection(),hasTreeProjection:()=>session.hasTreeProjection,
          childCreateActionState:id=>session.childCreateActionState(id)}
        unregisterBlueprintWorkspaceSession=registerExternalDataViewSession(external)
        return session
      }
      let loadScopeToken=scopeToken
      const runtimeSession=new NativePageRuntimeSession()
      const runtime=runtimeSession.acquire({pageId:'project-blueprint-workspace',scenarioIds:[LOWCODE_APPLICATION_CATALOG_FORM_KEY,DATA_SPACE_CATALOG_SCENARIO_ID,LowcodeDictionary.editorScenarioId,...BLUEPRINT_OPTION_SCENARIO_IDS],deferredScenarioIds:BLUEPRINT_OPTION_SCENARIO_IDS,mainScenarioId:LOWCODE_APPLICATION_CATALOG_FORM_KEY,targetId:projectKey,
        loadScenario:async scenarioId=>{
          if(BLUEPRINT_OPTION_SCENARIO_IDS.includes(scenarioId)){
            // 按需空间在首载之后装配：核对同一 owner 的项目、工作区、认证令牌与执行应用，不复用已清空的首载令牌。
            const assertDeferred=()=>{if(projectId.value!==projectKey||currentEditor.value!==workspace||lowcodeApi.readRequestScope().token!==scopeToken||lowcodeApi.readRequestScope().headers['X-AppId']!==executionProjectId)throw new Error('蓝图按需空间装配期间项目或认证作用域已切换')}
            assertDeferred()
            const repository=BLUEPRINT_REPOSITORY_SCENARIOS.get(scenarioId)
            const dataSet=repository
              ?await assembleLowcodeRuntimeScenario({projectId:executionProjectId,scenarioId,assertCurrent:assertDeferred,
                config:new ProjectBlueprintDomain.ScenarioViewConfig(scenarioId,await readRepositoryScenarioText(repository,assertDeferred))})
              :await loadLowcodeRuntimeScenario({projectId:executionProjectId,scenarioId})
            try{assertDeferred()}catch(error){dataSet.destroy();throw error}
            return dataSet
          }
          const assertCurrent=()=>{if(revision!==blueprintWorkspaceLoadRevision||projectId.value!==projectKey||currentEditor.value!==workspace||lowcodeApi.readRequestScope().token!==loadScopeToken||lowcodeApi.readRequestScope().headers['X-AppId']!==executionProjectId)throw new Error('蓝图 DataView 项目或认证作用域已切换')}
          assertCurrent()
          if(scenarioId===LOWCODE_APPLICATION_CATALOG_FORM_KEY)return loadLowcodeRuntimeScenario({projectId:executionProjectId,scenarioId})
          if(scenarioId===DATA_SPACE_CATALOG_SCENARIO_ID)return loadLowcodeRuntimeScenario({projectId:executionProjectId,scenarioId})
          if(scenarioId===LowcodeDictionary.editorScenarioId)return (await LowcodeDictionary.loadEditor()).dataSet
          throw new Error(`蓝图运行时未声明场景 ${scenarioId}`)
        }})
      const releaseAttempt=()=>{if(runtimeSession.isCurrent(runtime))runtimeSession.dispose()}
      try{await runtime.load()}catch(error){loadScopeToken='';releaseAttempt();throw error}
      loadScopeToken=''
      const dataSet=runtime.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)
      if(!dataSet){releaseAttempt();throw new Error('蓝图运行时缺少正式目录DataSet')}
      if(revision!==blueprintWorkspaceLoadRevision||projectId.value!==projectKey||currentEditor.value!==workspace||lowcodeApi.readRequestScope().token!==scopeToken||lowcodeApi.readRequestScope().headers['X-AppId']!==executionProjectId||!runtimeSession.isCurrent(runtime)){releaseAttempt();throw new Error('蓝图 DataView 项目或认证作用域已切换')}
      const scopeFingerprint=await fingerprintRequestScope(scopeToken)
      if(revision!==blueprintWorkspaceLoadRevision||projectId.value!==projectKey||currentEditor.value!==workspace||lowcodeApi.readRequestScope().token!==scopeToken||lowcodeApi.readRequestScope().headers['X-AppId']!==executionProjectId||!runtimeSession.isCurrent(runtime)){releaseAttempt();throw new Error('蓝图 DataView 项目或认证作用域已切换')}
      if(getBlueprintOwnerBundle(workspace,bundleKey)){releaseAttempt();throw new Error('DEV_SYSTEM_OWNER_LEASE_ACTIVE: 同项目 DataView owner 已被其他工作区接管')}
      let session:BlueprintWorkspaceDataView
      try{
        let assertLease:()=>void=()=>{throw new Error('蓝图 DataView owner 尚未取得活动租约')}
        session=new BlueprintWorkspaceDataView(dataSet,projectKey,()=>assertLease())
        const bundle:BlueprintOwnerBundle={key:bundleKey,workspace,scopeFingerprint,executionProjectId,leaseGeneration:++blueprintLeaseGeneration,runtime,session:runtimeSession,blueprint:session,
          assertCurrent:undefined,holderCheck:undefined,pendingMountedPageDelete:undefined,pendingPageBindingCreate:undefined}
        ownerLeaseGeneration=bundle.leaseGeneration
        ownerScopeToken=scopeToken
        assertLease=()=>assertOwnerBundleCurrent(bundle)
        bundle.assertCurrent=()=>{if(projectId.value!==projectKey||currentEditor.value!==workspace)throw new Error('蓝图 DataView scope 已失效')}
        bundle.holderCheck=()=>assertOwnerBundleCurrent(bundle)
        activeOwnerBundle=bundle
        setBlueprintOwnerBundle(bundle)
      }catch(error){releaseAttempt();throw error}
      activeBlueprintSession=runtimeSession
      blueprintPageRuntime.value=runtime;blueprintWorkspaceDataView.value=session
      const external:ExternalDataViewSession={isDirty:()=>session.dirty||hasPendingPageFileViews(session.dataSet)||!!pendingMountedPageDelete||!!pendingPageBindingCreate,hasUnconfirmedSave:()=>session.hasPendingBlueprintCommand||hasUnconfirmedPageFileViews(session.dataSet),save:async()=>{
        if(pendingMountedPageDelete){await completePendingMountedPageDelete();return}
        if(pendingPageBindingCreate){await resumePendingPageBindingCreate();return}
        if(hasPendingPageFileViews(session.dataSet)||hasUnconfirmedPageFileViews(session.dataSet))await savePendingPageFiles(session.dataSet)
        if(session.dirty)await session.save()
        refreshBlueprintTreeProjection()
      },
        moveBlueprintNode:(id,parent,index)=>session.moveNode(id,parent,index),moveBlueprintNodeRelative:command=>session.moveNodeRelative(command),treeProjection:()=>session.treeProjection(),hasTreeProjection:()=>session.hasTreeProjection,
        childCreateActionState:id=>session.childCreateActionState(id)}
      unregisterBlueprintWorkspaceSession=registerExternalDataViewSession(external)
      return session
    })().finally(()=>{if(blueprintWorkspaceLoad===loading)blueprintWorkspaceLoad=undefined})
    blueprintWorkspaceLoad=loading
    return loading
  }
  async function loadNavigationDictionaryOptions():Promise<void>{
    const runtime=blueprintPageRuntime.value
    if(!runtime?.isLoaded)throw new Error('导航字典候选所需 PAGE_RUNTIME 未就绪')
    const projectKey=projectId.value,revision=blueprintWorkspaceLoadRevision
    const scenarioId=LowcodeDictionary.editorScenarioId
    for(const viewId of ['NavigationType','NavigationShowType_Content','NavChildrenLocation','Navigationposition','DataCatalogParamType','Dict_Page_Popup','Dict_Desktop_AppType','DesktopStyle']){
      const view=runtime.resolveView(`${scenarioId}@_Base_DictData@${viewId}`)
      if(!view)throw new Error(`导航字典视图缺失 ${viewId}`)
      if(view.rows.length>0&&!view.loadingError)continue
      await view.refresh()
      if(blueprintPageRuntime.value!==runtime||runtime.destroyed||projectId.value!==projectKey||blueprintWorkspaceLoadRevision!==revision||view.destroyed)throw new Error('导航字典候选查询已因项目切换失效')
      if(view.loadingError)throw view.loadingError
    }
  }
  async function restorePageToolVersion(input:Readonly<{projectId:string;pageId:string;customPath:string;fileName:ProjectBlueprintDomain.PageToolFileName;version:number;assertCurrent:()=>void}>):Promise<string|undefined>{
    const workspace=currentEditor.value,scope=currentScopeKey()
    await loadBlueprintWorkspaceDataView()
    const page=workspace.project.findPageTool(input.pageId)
    if(input.projectId!==projectId.value||input.customPath!==`${input.projectId}/${input.pageId}`
      ||!page||workspace.project.getActivePage()!==page) {
      throw new Error('PAGE_TOOL_RESTORE_SCOPE: 活跃项目或页面 DataView 身份不匹配')
    }
    const assertCurrent=()=>{
      input.assertCurrent()
      if(currentEditor.value!==workspace||currentScopeKey()!==scope||projectId.value!==input.projectId
        ||workspace.project.findPageTool(input.pageId)!==page||workspace.project.getActivePage()!==page) {
        throw new Error('PAGE_TOOL_RESTORE_STALE: 工作区、页面或本地文件目标已改变')
      }
    }
    assertCurrent()
    const sourceView=await loadPageToolFileDataView({pageId:input.pageId,fileName:input.fileName})
    assertCurrent()
    const sourceRow=sourceView.currentRow
    if(!sourceRow)throw new Error('PAGE_TOOL_RESTORE_LOCAL_PENDING: 当前文件 DataView 没有目标行')
    const sourceId=sourceView.getPkKey(sourceRow)
    const baselineText=sourceRow['text'],dataSet=sourceView.dataSet
    if(sourceId===undefined||typeof baselineText!=='string'||!dataSet)throw new Error('PAGE_TOOL_RESTORE_LOCAL_PENDING: 当前文件缺少原记录或 DataSet')
    const assertOriginalFile=()=>{
      const current=sourceView.currentRow
      if(!current||sourceView.getPkKey(current)!==sourceId||current['pageId']!==input.pageId||current['fileName']!==input.fileName
        ||current['text']!==baselineText||sourceView.hasUnconfirmedSave
        ||sourceView.dirtyTracking.hasPendingChanges(sourceId)||sourceView.hasEditingChanges(sourceId)) {
        throw new Error('PAGE_TOOL_RESTORE_LOCAL_PENDING: 文件基线已改变，或有未保存或未确认修改')
      }
    }
    assertOriginalFile()
    const versions=await sourceView.listSourceVersions()
    assertCurrent()
    const versionedFileName=formatFileSnapshotName(input.version,input.fileName)
    if(!versions.some(item=>item.version===input.version&&item.label===versionedFileName))throw new Error('PAGE_TOOL_RESTORE_VERSION_MISSING: 目标版本不存在')
    const sourceText=await sourceView.previewSourceVersion(input.version)
    assertCurrent()
    if(typeof sourceText!=='string')throw new Error('PAGE_TOOL_RESTORE_VERSION_UNREADABLE: 目标版本不是有效文本')
    assertOriginalFile()
    if(sourceText===baselineText)return undefined
    await sourceView.editRowById(sourceId,{text:sourceText})
    assertCurrent()
    if(sourceView.getEditingRow(sourceId)?.['text']!==sourceText) {
      throw new Error('PAGE_TOOL_RESTORE_LOCAL_PENDING: 历史正文暂存后已有其他修改')
    }
    const saved=await dataSet.saveRecord(sourceView,sourceId)
    assertCurrent()
    if(saved.followUpError)throw new Error(`远端恢复已确认，后续处理失败：${saved.followUpError.message}`,{cause:saved.followUpError})
    if(sourceView.dirtyTracking.hasPendingChanges()) {
      throw new Error('PAGE_TOOL_RESTORE_REMOTE_CONFIRMED_LOCAL_CHANGED: 远端恢复已确认，本地 DataView 新修改已保留')
    }
    const latest=sourceView.currentRow
    const latestId=sourceView.getPkKey(latest)
    if(latestId!==sourceId||sourceView.dirtyTracking.hasPendingChanges(latestId)||latest['text']!==sourceText) {
      throw new Error('PAGE_TOOL_RESTORE_REMOTE_CONFIRMED_LOCAL_CHANGED: 远端恢复已确认，但 DataView 回读与恢复结果不一致')
    }
    return sourceText
  }
  async function savePageToolFile(input:{pageId:string;fileName:ProjectBlueprintDomain.PageToolFileName;submittedText?:string;requireActive?:boolean;reportUnconfirmed?:boolean}):Promise<PageToolSaveOutcome | undefined>{
    const {pageId,fileName,submittedText,requireActive=true,reportUnconfirmed=false}=input
    const workspace=currentEditor.value,scope=currentScopeKey()
    await loadBlueprintWorkspaceDataView()
    const page=workspace.project.findPageTool(pageId)
    const owner=activeOwnerBundle
    if(!owner||!page||(requireActive&&workspace.project.getActivePage()!==page))throw new Error('PAGE_TOOL_FILE_SAVE_SCOPE: 活跃文件 DataView 或页面身份不可用')
    const assertLease=captureOwnerBundleOperation(owner)
    const assertCurrent=()=>{assertLease();if(currentEditor.value!==workspace||currentScopeKey()!==scope||workspace.project.findPageTool(pageId)!==page||requireActive&&workspace.project.getActivePage()!==page)throw new Error('PAGE_TOOL_FILE_SAVE_STALE: 工作区或页面身份已变化')}
    const view=await loadPageToolFileDataView({pageId,fileName});assertCurrent()
    const row=view.currentRow,id=row&&view.getPkKey(row)
    if(!row||id===null||id===undefined||row['pageId']!==pageId||row['fileName']!==fileName||typeof row['text']!=='string')throw new Error('PAGE_TOOL_FILE_SAVE_ROW: 查询没有返回目标文件行')
    const recovering=view.hasUnconfirmedSave
    if(recovering){const recovered=await view.verifySourceWriteAttempt();assertCurrent()
      if(recovered.state==='unknown'||recovered.state==='idle'){
        if(reportUnconfirmed)return recovered
        throw new Error('PAGE_TOOL_FILE_SAVE_UNKNOWN: 原文件提交仍无法核验')
      }
      if(recovered.state==='confirmed'){
        if(typeof recovered.text!=='string')throw new Error('PAGE_TOOL_FILE_SAVE_UNKNOWN: 已确认的原文件提交缺少原文本')
        const originalDataSet=view.dataSet
        if(!originalDataSet)throw new Error('文件视图缺少原 DataSet')
        const resolution=await originalDataSet.resolveUnconfirmedSaves([view])
        assertCurrent()
        const result=resolution.views.find(item=>item.tableName===view.tableName&&item.viewId===view.viewId)
        if(result?.state!=='confirmed')throw result?.error??new Error('PAGE_TOOL_FILE_SAVE_UNKNOWN: 原文件保存捕获仍未确认')
        return undefined
      }
      else view.acknowledgeSourceWriteAttempt()}
    const current=view.rows.find(candidate=>candidate['pageId']===pageId&&candidate['fileName']===fileName),currentId=current&&view.getPkKey(current)
    if(!current||currentId===undefined)throw new Error('PAGE_TOOL_FILE_SAVE_ROW: 查询没有返回目标文件行')
    const edited=view.getEditingRow(currentId)??current
    const text=submittedText??edited['text']
    if(typeof text!=='string')throw new Error('PAGE_TOOL_FILE_SAVE_ROW: DataView目标文件文本无效')
    if(edited['text']!==text){if(view.dirtyTracking.hasPendingChanges(currentId))throw new Error('PAGE_TOOL_FILE_SAVE_DRAFT: DataView草稿与提交文本不一致');await view.editRowById(currentId,{text})}
    if(!view.hasUnconfirmedSave&&!view.hasEditingChanges(currentId)&&!view.dirtyTracking.hasPendingChanges(currentId)){
      return recovering?undefined:{state:'not-submitted'}
    }
    assertCurrent()
    const dataSet=view.dataSet
    if(!dataSet)throw new Error('文件视图缺少原 DataSet')
    if(!recovering){
      const receipt = await dataSet.saveRecord(view, currentId)
      assertCurrent()
      if (receipt.followUpError) {
        if (reportUnconfirmed) return {state: 'follow-up-failed', message: receipt.followUpError.message}
        throw new Error(`文件已确认保存，后续处理失败：${receipt.followUpError.message}`, {cause: receipt.followUpError})
      }
      return
    }
    const receipt=await dataSet.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId,ids:[currentId]}]})
    assertCurrent();if(!receipt.success)throw receipt.error??new Error(receipt.message??'文件 DataView 保存未确认')
    return undefined
  }
  async function loadPageToolFileDataView(input:{pageId:string;fileName:ProjectBlueprintDomain.PageToolFileName;discardPending?:boolean;forceReload?:boolean}):Promise<DataView>{
    const workspace=currentEditor.value,scope=currentScopeKey()
    await loadBlueprintWorkspaceDataView()
    const page=workspace.project.findPageTool(input.pageId)
    if(!page)throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 文件 DataView 或页面身份不可用')
    const owner=activeOwnerBundle
    if(!owner)throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 当前文件 owner 不可用')
    const assertLease=captureOwnerBundleOperation(owner)
    const view=currentPageFileView(input.pageId,input.fileName)
    const assertCurrent=()=>{assertLease();if(currentEditor.value!==workspace||currentScopeKey()!==scope||workspace.project.findPageTool(input.pageId)!==page)throw new Error('PAGE_TOOL_FILE_VIEW_STALE: 项目、页面或owner已切换')}
    const assertPageToolEditCurrent=()=>{assertCurrent();if(activePageId.value!==input.pageId||workspace.project.getActivePage()!==page)throw new Error('PAGE_TOOL_FILE_VIEW_STALE: 当前页面目标已切换')}
    const bindPageToolView=()=>page.bindFileDataView(input.fileName,view,{assertCurrent:assertPageToolEditCurrent,onChanged:()=>{assertPageToolEditCurrent();externalDataViewRevision.value++;workspace.notifyPageFileChanged(input.pageId,input.fileName)}})
    if(view.hasUnconfirmedSave&&view.queryContext['fileName']!==input.fileName)throw new Error('PAGE_TOOL_FILE_SAVE_UNKNOWN: 原文件提交仍待核验')
    if(view.dirtyTracking.hasPendingChanges()||view.hasEditingChanges()){
      const current=view.rows.find(row=>row['pageId']===input.pageId&&row['fileName']===input.fileName)
      if(!input.discardPending&&current){const id=view.getPkKey(current);if(id!==undefined)view.setCurrentRowById(id);bindPageToolView();return view}
      if(!input.discardPending)throw new Error('PAGE_TOOL_FILE_SAVE_PENDING: 当前页面 DataView 草稿目标不匹配')
      if(view.hasUnconfirmedSave)throw new Error('PAGE_TOOL_FILE_SAVE_UNKNOWN: 原提交须先核验，不能取消')
      view.discardPendingChanges()
    }
    view.queryContext={...view.queryContext,appId:projectId.value,pageId:input.pageId,fileName:input.fileName,versionId:''}
    if(input.forceReload!==true&&view.requestState===RequestState.Loaded){
      const loaded=view.rows.find(candidate=>candidate['pageId']===input.pageId&&candidate['fileName']===input.fileName)
      if(loaded){const id=view.getPkKey(loaded);if(id!==undefined){view.setCurrentRowById(id);bindPageToolView();return view}}
    }
    await view.refresh();assertCurrent();if(view.loadingError)throw view.loadingError
    const row=view.rows.find(candidate=>candidate['pageId']===input.pageId&&candidate['fileName']===input.fileName)
    if(!row)throw new Error('FILE_RESOURCE_MISSING: 页面文件 DataView 未返回目标资源')
    const id=view.getPkKey(row);if(id===undefined)throw new Error('PAGE_TOOL_FILE_SAVE_ROW: 查询结果缺少稳定身份')
    view.setCurrentRowById(id)
    bindPageToolView()
    return view
  }
  function stagePageToolFileDataView(input:{pageId:string;fileName:ProjectBlueprintDomain.PageToolFileName;text:string}):void{
    const workspace=currentEditor.value,scope=currentScopeKey(),page=workspace.project.findPageTool(input.pageId)
    if(!page||workspace.project.getActivePage()!==page)throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 活跃文件 DataView 或页面身份不匹配')
    const view=loadedPageFileView(input.pageId,input.fileName),row=view.currentRow,id=row&&view.getPkKey(row),edited=id===null||id===undefined?null:view.getEditingRow(id)??row
    if(!row||!edited||id===null||id===undefined||row['fileName']!==input.fileName||row['pageId']!==input.pageId||edited['text']!==input.text)throw new Error('PAGE_TOOL_FILE_VIEW_DRAFT: 标准字段更新没有写入目标 DataView')
    if(currentEditor.value!==workspace||currentScopeKey()!==scope||workspace.project.findPageTool(input.pageId)!==page||workspace.project.getActivePage()!==page)throw new Error('PAGE_TOOL_FILE_SAVE_STALE: 工作区或页面身份已变化')
    externalDataViewRevision.value++
  }
  function registerExternalDataViewSession(session: ExternalDataViewSession): () => void {
    externalDataViewSessions.add(session)
    externalDataViewRevision.value++
    return () => {externalDataViewSessions.delete(session); externalDataViewRevision.value++}
  }
  function notifyExternalDataViewChanged(): void {externalDataViewRevision.value++}
  function prepareExternalContextChange(): () => void {
    const resumes:Array<() => void>=[]
    try {
      for (const session of externalDataViewSessions) {
        if (session.prepareContextChange) resumes.push(session.prepareContextChange())
      }
    } catch (error) {
      for (const resume of resumes.reverse()) resume()
      throw error
    }
    return () => {for (const resume of resumes.reverse()) resume()}
  }
  async function completePendingMountedPageDelete():Promise<void>{
    const pending=pendingMountedPageDelete
    if(!pending)return
    if(projectId.value!==pending.projectId)throw new Error('MOUNTED_PAGE_DELETE_SCOPE: 项目身份已切换')
    let blueprintDeleted=pending.stage==='files'
    try{
      const owner=await loadBlueprintWorkspaceDataView()
      if(pendingMountedPageDelete!==pending||owner.projectId!==pending.projectId)throw new Error('MOUNTED_PAGE_DELETE_SCOPE: 原挂载删除目标已变化')
      const files=pageFileOperationScope(pending.pageId)
      let tree:ProjectBlueprintDomain.ProjectBlueprintTreeData
      if(pending.stage==='blueprint'){
        await preparePageToolFileDeletion(files)
        tree=await owner.removeLeafNode({nodeId:pending.nodeId,projectId:pending.projectId,parentNodeId:pending.parentNodeId,
          beforeStage:()=>assertPageToolFileDeletionReady(files)})
        pending.stage='files';blueprintDeleted=true
        files.assertCurrent()
        refreshBlueprintTreeProjection();externalDataViewRevision.value++
      }else{
        tree=await owner.loadProjectTree()
      }
      files.assertCurrent()
      const shared=findPageNodeByPageId(tree.children,pending.pageId)!==null
      if(shared){
        await retainSharedPageToolFiles(files)
        files.assertCurrent()
      }else{
        await deletePageToolFiles(files)
        files.assertCurrent()
        project.closePageDesign(pending.pageId);project.markPageLoadedChanged(pending.pageId,false)
        bumpPageCache(pending.pageId,'__deleted')
      }
      if(selectedNode.value?.nodeId===pending.nodeId){project.selectNode(null);clearActivePageContext()}
      pendingMountedPageDelete=undefined
      void syncRuntimeNavigationIfDefaultProject()
      addStatus(shared?`已解除挂载 ${pending.title}，其他节点仍引用该工具，剩余文件已保留`:`已删除 ${pending.title}`,'info')
    }catch(error){
      if(blueprintDeleted)throw new Error(`MOUNTED_PAGE_FILE_DELETE_PARTIAL: 蓝图节点已删除，文件清理待确认：${String(error)}`)
      throw error
    }
  }
  async function resumePendingPageBindingCreate():Promise<void>{
    const pending=pendingPageBindingCreate
    if(!pending)return
    if(projectId.value!==pending.projectId||currentEditor.value.project.projectId!==pending.projectId)throw new Error('PAGE_BINDING_SCOPE: 项目身份已切换')
    const bundle=activeOwnerBundle
    if(!bundle)throw new Error('PAGE_BINDING_SCOPE: 创建流程没有当前工作区租约')
    const assertLease=captureOwnerBundleOperation(bundle)
    if(pending.kind==='child'){
      const scope=currentScopeKey(),workspace=currentEditor.value,owner=await loadBlueprintWorkspaceDataView()
      const assertTarget=()=>{assertLease();if(currentScopeKey()!==scope||currentEditor.value!==workspace||projectId.value!==pending.projectId
        ||owner.projectId!==pending.projectId)throw new Error('PAGE_TOOL_CHILD_CREATE_STALE: 项目或父节点已切换')}
      assertTarget()
      if(pending.stage==='compensate'){
        await compensatePageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertLease();pendingPageBindingCreate=undefined
        addStatus(`工具 ${pending.pageId} 子节点创建失败，未修改的默认文件已补偿清理`,'warning');return
      }
      if(pending.stage==='files'||!owner.hasPendingChildCreate)owner.preflightChildNode(pending.parentId,pending.childInput)
      if(pending.stage==='files'){
        try{await createPageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertTarget()}
        catch(error){
          assertLease()
          if(hasUnconfirmedPageFileViews(bundle.blueprint.dataSet))throw error
          pending.stage='compensate'
          try{await compensatePageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertLease();pendingPageBindingCreate=undefined}
          catch(cleanupError){throw new Error(`PAGE_TOOL_CHILD_COMPENSATION_PENDING: ${String(error)}; ${String(cleanupError)}`)}
          throw error
        }
        pending.stage='blueprint'
      }
      try{
        if(owner.hasPendingChildCreate)await owner.addChildNode(pending.parentId,pending.childInput)
        else{
          if(owner.dirty)throw new Error('蓝图 DataView 有待保存修改，请先完成保存或取消')
          owner.preflightChildNode(pending.parentId,pending.childInput)
          await owner.addChildNode(pending.parentId,pending.childInput)
        }
        assertTarget()
      }catch(error){
        assertLease()
        if(owner.hasPendingChildCreate)throw error
        pending.stage='compensate'
        try{await compensatePageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertLease();pendingPageBindingCreate=undefined}
        catch(cleanupError){throw new Error(`PAGE_TOOL_CHILD_COMPENSATION_PENDING: ${String(error)}; ${String(cleanupError)}`)}
        throw error
      }
      pending.stage='done';pendingPageBindingCreate=undefined
      refreshBlueprintTreeProjection();externalDataViewRevision.value++
      await syncRuntimeNavigationIfDefaultProject()
      assertLease()
      addStatus(`已在 ${owner.projectId} 项目下创建工具页面 ${pending.pageId}`,'info')
      return
    }
    if(pending.stage==='compensate'){
      await compensatePageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation)
      assertLease()
      pendingPageBindingCreate=undefined
      addStatus(`工具 ${pending.pageId} 蓝图绑定失败，默认页面文件已按原补偿命令清理`,'warning')
      return
    }
    const scope=currentScopeKey(),workspace=currentEditor.value
    const assertTarget=()=>{assertLease();if(currentScopeKey()!==scope||currentEditor.value!==workspace
      ||selectedNode.value?.nodeId!==pending.nodeId)throw new Error('工具创建期间原项目或节点目标已切换')}
    assertTarget()
    if(pending.stage==='files'){
      try{await createPageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertTarget()}
      catch(error){
        assertLease()
        if(hasUnconfirmedPageFileViews(bundle.blueprint.dataSet))throw error
        pending.stage='compensate'
        try{await compensatePageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertLease();pendingPageBindingCreate=undefined}
        catch(cleanupError){throw new Error(`PAGE_BINDING_COMPENSATION_PENDING: ${String(error)}; ${String(cleanupError)}`)}
        throw error
      }
      pending.stage='blueprint'
    }
    const owner=await loadBlueprintWorkspaceDataView();assertTarget()
    if(owner.projectId!==pending.projectId||owner.nodeId!==pending.nodeId)throw new Error('PAGE_BINDING_IDENTITY: 蓝图 DataView 目标身份不匹配')
    try{
      if(owner.hasUnconfirmedSave){await owner.saveSelectedNode();assertTarget()}
      else{
        if(owner.dirty)throw new Error('蓝图 DataView 有待保存修改，请先完成保存或取消')
        const before=owner.nodeData()
        const navigation={...(before.navigation??{order:0}),title:pending.title,target:`cfg:${pending.pageId}`,icon:pending.icon,
          publishInMenu:true,showChildren:true,beginGroup:false}
        const next:BlueprintNodeFormData={...before,kind:'page',navigation}
        owner.preflightNodeData(next);owner.updateNodeData(next)
        blueprintDraftRevision.value++;externalDataViewRevision.value++
        await owner.saveSelectedNode();assertTarget()
      }
    }catch(error){
      assertLease()
      if(owner.hasUnconfirmedSave)throw error
      if(owner.dirty)owner.cancel()
      pending.stage='compensate'
      try{await compensatePageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertLease();pendingPageBindingCreate=undefined}
      catch(cleanupError){throw new Error(`PAGE_BINDING_COMPENSATION_PENDING: ${String(error)}; ${String(cleanupError)}`)}
      throw error
    }
    pending.stage='done'
    pendingPageBindingCreate=undefined
    refreshBlueprintTreeProjection();notifyExternalDataViewChanged()
    if(isDefaultUserProjectScope())await reloadAndSyncNavigation()
    assertLease()
    handlePathChange(`/${pending.pageId}`);bumpPageCache(pending.pageId,'__created')
    assertTarget()
    if(!setActivePageContext(pending.pageId))throw new Error('PAGE_BINDING_ACTIVE_PAGE: 新建工具未能绑定活动页面')
    addStatus(`工具 ${pending.pageId} 的导航绑定已通过 Base_NavigationInfo DataView 保存`,'success')
  }
  async function moveBlueprintNodeInDataView(nodeId: string, parentId: string | null, index: number): Promise<void> {
    if (blueprintDirty.value) throw new Error('节点基本信息有未保存草稿，请先保存或取消后再移动树节点')
    const owners = [...externalDataViewSessions].filter(session => session.moveBlueprintNode)
    const owner=owners[0]
    if (owners.length !== 1 || !owner?.moveBlueprintNode) throw new Error('BLUEPRINT_TREE_DATAVIEW_REQUIRED: 当前项目必须恰有一个树行 DataView owner')
    await owner.moveBlueprintNode(nodeId, parentId, index)
    refreshBlueprintTreeProjection(owner)
    notifyExternalDataViewChanged()
  }
  async function moveBlueprintNodeRelative(command:Readonly<{nodeId:string;targetNodeId:string;position:'before'|'after'|'inner'}>):Promise<void>{
    if(blueprintDirty.value)throw new Error('节点基本信息有未保存草稿，请先保存或取消后再移动树节点')
    const owners=[...externalDataViewSessions].filter(session=>session.moveBlueprintNodeRelative)
    const owner=owners[0]
    if(owners.length!==1||!owner?.moveBlueprintNodeRelative)throw new Error('BLUEPRINT_TREE_DATAVIEW_REQUIRED: 当前项目必须恰有一个相对移动 DataView owner')
    const scope=currentScopeKey(),workspace=currentEditor.value
    await owner.moveBlueprintNodeRelative(command)
    if(currentScopeKey()!==scope||currentEditor.value!==workspace)throw new Error('相对移动结果所属项目或工作区已切换')
    refreshBlueprintTreeProjection(owner)
    notifyExternalDataViewChanged()
  }
  async function loadBlueprintTreeFromDataView():Promise<ProjectBlueprintDomain.ProjectBlueprintTreeData>{
    const scope=currentScopeKey(),workspace=currentEditor.value
    const owner=await loadBlueprintWorkspaceDataView()
    const tree=await owner.loadProjectTree()
    if(currentScopeKey()!==scope||currentEditor.value!==workspace)throw new Error('蓝图 DataView 树结果所属项目已切换')
    if(blueprintDirty.value)throw new Error('节点基本信息有未保存草稿，不能用 DataView 首载覆盖')
    workspace.ingestBlueprintTree(tree,{selectedNodeId:workspace.project.session.session.selectedNodeId})
    projectRevision.value=workspace.project.revision
    blueprintTreeUnavailableScope.value=''
    return tree
  }
  /** 页面首载：沿同一 DataView owner 只装载根层与下一层预读，后续按父节点增量装载。 */
  async function loadBlueprintLazyTreeFromDataView():Promise<ProjectBlueprintDomain.ProjectBlueprintTreeData|undefined>{
    const scope=currentScopeKey(),workspace=currentEditor.value
    const owner=await loadBlueprintWorkspaceDataView()
    const tree=await owner.loadProjectTreeLazy()
    if(currentScopeKey()!==scope||currentEditor.value!==workspace)throw new Error('蓝图 DataView 树结果所属项目已切换')
    if(blueprintDirty.value)throw new Error('节点基本信息有未保存草稿，不能用 DataView 首载覆盖')
    if(tree)workspace.ingestBlueprintTree(tree,{selectedNodeId:workspace.project.session.session.selectedNodeId})
    projectRevision.value=workspace.project.revision
    blueprintTreeUnavailableScope.value=''
    externalDataViewRevision.value++
    return tree
  }
  async function runBlueprintTreeLoad(load:(owner:BlueprintWorkspaceDataView)=>Promise<unknown>):Promise<void>{
    const scope=currentScopeKey(),workspace=currentEditor.value
    const owner=await loadBlueprintWorkspaceDataView()
    await load(owner)
    if(currentScopeKey()!==scope||currentEditor.value!==workspace)throw new Error('蓝图懒加载结果所属项目已切换')
    if(owner.hasTreeProjection&&owner.view.rows.length>0)refreshBlueprintTreeProjection()
    externalDataViewRevision.value++
  }
  /** 按父节点增量装载直接子行（含下一层预读）。 */
  async function loadBlueprintChildrenFromDataView(nodeId:string):Promise<void>{
    await runBlueprintTreeLoad(owner=>owner.loadChildren(nodeId))
  }
  /** 按 nodeId 沿父链定位并装载祖先子行；返回自根到目标的身份链。 */
  async function locateBlueprintNodeFromDataView(nodeId:string):Promise<readonly string[]>{
    let path:readonly string[]=[]
    await runBlueprintTreeLoad(async owner=>{path=await owner.locateNode(nodeId)})
    return path
  }
  function refreshBlueprintTreeProjection(session?: ExternalDataViewSession): void {
    // ingestBlueprintTree marks the ProjectBlueprint draft clean. Never let a
    // DataView projection erase the independent node-basic-info draft.
    if (blueprintDirty.value) return
    const owner=session??[...externalDataViewSessions].find(candidate=>candidate.treeProjection)
    if(!owner)throw new Error('BLUEPRINT_TREE_DATAVIEW_REQUIRED: 没有可读取树投影的 DataView owner')
    if(!owner.treeProjection||owner.hasTreeProjection?.()===false)return
    currentEditor.value.ingestBlueprintTree(owner.treeProjection(),{selectedNodeId:project.session.session.selectedNodeId})
    projectRevision.value=project.revision
  }
  function hasExternalDataViewChanges(): boolean {
    void externalDataViewRevision.value
    return [...externalDataViewSessions].some(session => session.isDirty() || session.hasUnconfirmedSave?.() === true)
  }
  function childCreateActionState(parentNodeId:string):'enabled'|'hidden'|'disabled'|'unknown'{
    void externalDataViewRevision.value
    const owners=[...externalDataViewSessions].filter(session=>session.childCreateActionState)
    if(owners.length!==1)return 'unknown'
    const owner=owners[0]
    if(!owner?.childCreateActionState)return 'unknown'
    try{return owner.childCreateActionState(parentNodeId)}catch{return 'unknown'}
  }
  const pageFileNames = PAGE_TOOL_FILE_NAMES

  // ── 项目蓝图树（ProjectBlueprint 投影，非独立真源）──
  const blueprintLoading = ref(false)
  const blueprintSaving = ref(false)
  const blueprintDraftRevision = ref(0)
  const projectRevision = ref(project.revision)
  const loadedBlueprintScopeKeys = new Set<string>()
  const blueprintTreeLoadFlights = new Map<string,Promise<void>>()
  const blueprintTreeUnavailableScope = ref('')
  let blueprintLoadRevision=0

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

  if (getCurrentScope() !== undefined) {
    onScopeDispose(() => {
      unsubscribeProjectBlueprint()
      installScenarioDocument(null)
      releaseBlueprintWorkspaceDataView()
    })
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
      blueprintLoadRevision++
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
  const nodeFormGroupFields:Record<string,readonly string[]>={
    capability:['name','memo','funCode','personCharge','status'],kind:['conType'],
    navigation:['FunName','FunOrderValue','NavigationImageWxz','NavigationUrl','MobileUrl','NavigationType','ChildItemLocation','NavigationShowType','HorizontalAlignment','IsShowAtNav','IsShowChildItem','BeginGroup'],
    dataSpace:['conid'],prototype:['htmlDesc'],
  }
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
  const nodeGroup=(node:BlueprintNodeFormData,section:string):object|undefined=>{
    if(section==='capability')return node.capability
    if(section==='navigation')return node.navigation
    if(section==='dataSpace')return node.dataSpace
    if(section==='prototype')return node.prototype
    return undefined
  }
  function nodeFormSectionProxy(section:string):object{
    const existing=nestedFormProxies.get(section);if(existing)return existing
    const proxy=new Proxy({}, {
      get(_target,property){const group=nodeGroup(readNodeFormTarget(),section);if(group===undefined)return undefined;const value:unknown=Object.getOwnPropertyDescriptor(group,property)?.value;return value},
      set(_target:object,property:PropertyKey,value:unknown){const group=nodeGroup(readNodeFormTarget(),section);if(!group)throw new Error(`当前蓝图节点没有 ${section} 配置`);const next=Object.assign({},group,{[property]:value});writeNodeFormSection(section,next);return true},
      deleteProperty(){throw new Error('蓝图节点字段不能直接删除')},
      has(_target,property){const group=nodeGroup(readNodeFormTarget(),section);return group!==undefined&&Reflect.has(group,property)},
      ownKeys(){const group=nodeGroup(readNodeFormTarget(),section);return group===undefined?[]:Reflect.ownKeys(group)},
      getOwnPropertyDescriptor(_target,property){const group=nodeGroup(readNodeFormTarget(),section);const descriptor=group===undefined?undefined:Reflect.getOwnPropertyDescriptor(group,property);return descriptor?{...descriptor,configurable:true}:undefined},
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
  function blueprintNodeSectionWritable(section:string):boolean{return blueprintNodeFieldsWritable(nodeFormGroupFields[section]??[])}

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

  let nodeSelectionRevision=0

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

  const hasAnyDirty = computed(() => {
    void scenarioDefinitionRevision.value
    const fileDataSet=blueprintWorkspaceDataView.value?.dataSet
    return dirtyProjection.value.hasAnyDirty || editor.dirtyScenarioIds.length > 0 || fileDataSet!==undefined&&hasUnconfirmedPageFileViews(fileDataSet)
      || fileDataSet!==undefined&&hasPendingPageFileViews(fileDataSet)
      || hasExternalDataViewChanges()
  })
  function hasPendingBlueprintWrite(): boolean {
    const dataSet=blueprintWorkspaceDataView.value?.dataSet
    return (dataSet?hasPendingPageFileViews(dataSet):false)||(dataSet?hasUnconfirmedPageFileViews(dataSet):false)
      || blueprintWorkspaceDataView.value?.hasPendingBlueprintCommand === true
      || activeOwnerBundle?.workspace.hasPendingScenarioVersionAttempt === true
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
  let releaseScenarioDocument = () => {}
  let scenarioLoad = 0

  function installScenarioDocument(document: ProjectBlueprintDomain.ScenarioDefinitionDocument | null): void {
    releaseScenarioDocument()
    scenarioDefinitionDocument.value?.dispose()
    scenarioDefinitionDocument.value = document
    const views = document ? scenarioHistoryViews(document) : []
    const changed = () => {scenarioDefinitionRevision.value++}
    const events = ['editingChanged', 'editingDiscarded', 'rowsChanged', 'mutatingChanged'] as const
    for (const view of views) for (const event of events) view.events.on(event, changed)
    releaseScenarioDocument = () => {for (const view of views) for (const event of events) view.events.off(event, changed)}
    changed()
  }

  function definitionViews(document: ProjectBlueprintDomain.ScenarioDefinitionDocument): DataView[] {
    return document.viewSelectors.map(item => {
      const view = document.dataSet.getView(item.tableName, item.viewId)
      if (!view) throw new Error('SCENARIO_DOCUMENT_IDENTITY: 定义视图已释放')
      return view
    })
  }
  function scenarioHistoryViews(document: ProjectBlueprintDomain.ScenarioDefinitionDocument): DataView[] {
    if (document.dataSet.destroyed) return []
    const resources = new Set<string>(Object.values(ProjectBlueprintDomain.ScenarioDefinitionRecords.resources))
    return Object.values(document.dataSet.tables).filter(table => table.resourceType === 'file'
      && typeof table.resourceId === 'string' && resources.has(table.resourceId))
      .flatMap(table => table.viewList.filter(view => view.queryContext['dataSpaceId'] === document.scenarioId))
  }
  function scenarioHistoryViewsFingerprint(views: readonly DataView[]): string {
    return JSON.stringify(views.map(view => ({tableName: view.tableName, viewId: view.viewId,
      resourceId: view.dataTable?.resourceId, queryContext: view.queryContext, definition: view.toJson(),
      rows: view.rows.map(row => {const key = view.getPkKey(row); return [key, key === undefined ? row : view.getEditingRow(key) ?? row]}),
      pending: {unconfirmed: view.hasUnconfirmedSave, editing: view.hasEditingChanges(),
        creates: [...view.dirtyTracking.pendingCreateIds], deletes: [...view.dirtyTracking.pendingDeleteIds]}})))
  }
  function assertScenarioHistoryViewsCurrent(document: ProjectBlueprintDomain.ScenarioDefinitionDocument,
    views: readonly DataView[], baseline?: string): void {
    const current = scenarioHistoryViews(document)
    if (document.dataSet.destroyed || current.length !== views.length || current.some((view, index) => view !== views[index]
      || view.destroyed || view.dataSet !== document.dataSet || view.queryContext['dataSpaceId'] !== document.scenarioId)) {
      throw new Error('SCENARIO_VIEW_SCOPE_STALE: 原定义DataView身份已改变')
    }
    if (baseline !== undefined && scenarioHistoryViewsFingerprint(current) !== baseline) {
      throw new Error('SCENARIO_VIEW_UNSAVED: 同源定义在历史操作期间已变化')
    }
  }
  const pageDataError = ref<string | null>(null)
  function selectedScenarioMatches(id: string): boolean { return persistedDataSpaceId.value === id && !sceneBindingPending.value }
  async function loadSelectedScenarioViews(forceReload = false): Promise<void> {
    const scenarioId = persistedDataSpaceId.value
    const generation = ++scenarioLoad
    pageDataError.value = null
    const previous = scenarioDefinitionDocument.value
    if (previous?.scenarioId !== scenarioId && currentEditor.value.hasPendingScenarioVersionAttempt) {
      throw new Error('SCENARIO_VIEW_VERSION_UNKNOWN: 原场景快照结果未核验，不能切换或释放其定义owner')
    }
    if (!scenarioId || sceneBindingPending.value) {installScenarioDocument(null); return}
    const workspace = currentEditor.value
    if (!forceReload && previous?.scenarioId === scenarioId && workspace.getScenarioDefinitions(scenarioId) === previous.dataSet) return
    if (forceReload && previous?.isDirty) throw new Error('SCENARIO_VIEW_UNSAVED: 请先保存或撤销当前定义修改')
    installScenarioDocument(null)
    try {
      const dataSet = await workspace.loadScenarioDefinitions({scenarioId})
      if (generation !== scenarioLoad || currentEditor.value !== workspace || !selectedScenarioMatches(scenarioId)) return
      if (forceReload) {
        const source = dataSet.getView('DataViewDefinition')
        if (!source) throw new Error('SCENARIO_DOCUMENT_IDENTITY: 正式元数据缺少定义视图')
        const snapshot = await source.previewSource()
        if (snapshot.version !== null) await source.adoptSource(snapshot)
        for (const name of Object.keys(ProjectBlueprintDomain.ScenarioDefinitionRecords.resources)) {
          const view = dataSet.getView(name)
          if (!view) throw new Error('SCENARIO_DOCUMENT_IDENTITY: 正式元数据缺少定义视图')
          await view.refresh()
        }
      }
      const document = await ProjectBlueprintDomain.ScenarioDefinitionDocument.open(dataSet, scenarioId)
      if (generation !== scenarioLoad || currentEditor.value !== workspace || !selectedScenarioMatches(scenarioId)) {document.dispose(); return}
      installScenarioDocument(document)
    } catch(error) {
      if (generation === scenarioLoad && currentEditor.value === workspace && selectedScenarioMatches(scenarioId)) pageDataError.value = `场景 ${scenarioId} 视图配置加载失败: ${String(error)}`
      throw error
    }
  }
  async function createSelectedScenarioViews(): Promise<void> {
    const scenarioId = persistedDataSpaceId.value
    const nodeId = selectedNode.value?.nodeId
    if(sceneBindingPending.value)throw new Error('场景绑定尚未正式保存并回读，不能创建场景视图')
    if (!scenarioId || !nodeId) throw new Error('请先绑定现有业务场景')
    const document = scenarioDefinitionDocument.value
    if (document?.scenarioId !== scenarioId || document.isPersisted || document.isDirty) throw new Error('请先加载尚无配置的正式场景')
    const modelView = document.dataSet.getView('Base_DataModel')
    if (!modelView) throw new Error('正式模型目录尚未加载')
    const models = modelView.rows
    if (models.length === 0) throw new Error('当前场景没有正式模型，不能创建视图草稿')
    const tables: Record<string, unknown> = {}
    for (const model of models) {
      const id = model['rowid'], name = model['Name']
      if (model['dataSetId'] !== scenarioId || modelView.fieldAccess(model, 'rowid').read !== 'visible' || modelView.fieldAccess(model, 'Name').read !== 'visible'
        || typeof id !== 'string' || !id.trim() || typeof name !== 'string' || !name.trim() || Object.hasOwn(tables, name)) throw new Error('正式模型标识或 Name 不可读、无效或重复')
      Object.defineProperty(tables, name, { enumerable: true, value: { modelBinding: { modelId: id, modelName: name }, views: { default: {} } } })
    }
    await document.setText(JSON.stringify({...JSON.parse(document.getText()), tables}))
    scenarioDefinitionRevision.value++
    pageDataError.value = null
    addStatus('已按正式模型新建场景视图草稿，请检查并保存', 'info')
  }

  async function writeScenarioViewText(text: string): Promise<void> {
    const target = captureScenarioVersionTarget()
    await target.document.setText(text)
    target.assertCurrent(); scenarioDefinitionRevision.value++; pageDataError.value = null
  }
  async function saveScenarioViewText(): Promise<string | undefined> {
    const target = captureScenarioVersionTarget()
    const result = await target.document.dataSet.saveChanges({views: target.document.viewSelectors})
    target.assertCurrent()
    if (!result.success) throw result.error ?? new Error(result.message ?? '场景定义保存失败')
    const receipt = result.data
    if (!receipt || receipt.createdCount + receipt.savedCount + receipt.deletedCount === 0) throw Error('缺少场景定义保存回执')
    scenarioDefinitionRevision.value++
    return receipt.followUpError?.message
  }

  /** 版本请求绑定实际工作区、节点与共享文件，迟到结果不能落入新的选择。 */
  function captureScenarioVersionTarget() {
    const workspace = currentEditor.value
    const file = scenarioDefinitionDocument.value
    const nodeId = selectedNode.value?.nodeId
    const token = lowcodeApi.readRequestScope().token
    if(sceneBindingPending.value)throw new Error('场景绑定尚未正式保存并回读，不能操作场景设计器')
    if (!file || !selectedScenarioMatches(file.scenarioId)) throw new Error('场景视图文件尚未加载或选择已切换')
    const assertCurrent = (): void => {
      if (currentEditor.value !== workspace || scenarioDefinitionDocument.value !== file || selectedNode.value?.nodeId !== nodeId
        || !selectedScenarioMatches(file.scenarioId) || lowcodeApi.readRequestScope().token !== token) {
        throw new Error('SCENARIO_VIEW_SCOPE_STALE: 场景版本目标已切换')
      }
    }
    const source = definitionViews(file).find(view => view.tableName === 'DataViewDefinition')
    if (!source) throw new Error('正式定义视图缺失')
    return { document: file, source, scenarioId: file.scenarioId, assertCurrent }
  }

  async function listScenarioVersions(): ReturnType<DataView['listSourceVersions']> {
    const target = captureScenarioVersionTarget()
    const versions = await target.source.listSourceVersions()
    target.assertCurrent()
    return versions
  }

  async function previewScenarioVersion(version: string | number): Promise<string> {
    const target = captureScenarioVersionTarget()
    const text = await target.source.previewSourceVersion(version)
    target.assertCurrent()
    return text
  }

  async function createScenarioVersion(): Promise<void> {
    const target = captureScenarioVersionTarget()
    await target.source.createSourceVersion()
    target.assertCurrent()
  }

  async function restoreScenarioVersion(version: string | number, previewText: string): Promise<void> {
    const target = captureScenarioVersionTarget()
    const views = scenarioHistoryViews(target.document)
    const baseline = scenarioHistoryViewsFingerprint(views)
    const hasChanges = () => target.document.isDirty || views.some(view =>
      view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())
    if (hasChanges()) throw new Error('SCENARIO_VIEW_UNSAVED: 请先处理当前定义修改')
    const current = target.document.getText()
    const verified = await target.source.previewSourceVersion(version)
    target.assertCurrent()
    assertScenarioHistoryViewsCurrent(target.document, views, baseline)
    if (verified !== previewText) throw new Error('SCENARIO_VIEW_PREVIEW_CHANGED: 快照与预览不一致')
    if (hasChanges() || target.document.getText() !== current) throw new Error('SCENARIO_VIEW_UNSAVED: 预览期间定义已改变')
    await target.document.setText(verified)
    target.assertCurrent()
    assertScenarioHistoryViewsCurrent(target.document, views)
    scenarioDefinitionRevision.value++
    pageDataError.value = null
    addStatus('已将所选历史快照恢复到定义草稿，请检查并显式保存', 'info')
  }

  // ═══════════════════════════════════════════════════════════
  // 工具：地址 / 持久化 pageId
  // ═══════════════════════════════════════════════════════════

  function buildActivePageStorageKey(): string {
    return `project-blueprint:active-page:${projectId.value}`
  }

  function readPersistedActivePageId(): string {
    if (typeof window === 'undefined') return ''
    try {
      return window.localStorage.getItem(buildActivePageStorageKey())?.trim() ?? ''
    } catch {
      return ''
    }
  }

  function persistActivePageId(pageId: string): void {
    if (typeof window === 'undefined') return
    const key = buildActivePageStorageKey()
    try {
      if (pageId) window.localStorage.setItem(key, pageId)
      else window.localStorage.removeItem(key)
    } catch {
      // ignore storage failures
    }
  }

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

  function previewApprovalArgs(args: AiToolApprovalRequest['args']): string {
    try {
      const text = JSON.stringify(args, null, 2)
      return text.length > 600 ? `${text.slice(0, 600)}...` : text
    } catch {
      return String(args)
    }
  }

  function toToolApprovalDisplayItem(request: AiToolApprovalRequest): ToolApprovalDisplayItem {
    return {
      id: request.id,
      toolName: request.toolName,
      moduleId: request.moduleId,
      argsPreview: previewApprovalArgs(request.args),
    }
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

  async function hydrateActivePageToolFromDataViews(pageId: string): Promise<void> {
    const workspace=currentEditor.value,scope=currentScopeKey(),page=workspace.project.getActivePage()
    if(page?.pageId!==pageId||activePageId.value!==pageId)throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: AI 编辑页面已切换')
    for(const fileName of pageFileNames){
      const view=await loadPageToolFileDataView({pageId,fileName})
      if(currentEditor.value!==workspace||currentScopeKey()!==scope||activePageId.value!==pageId||workspace.project.getActivePage()!==page)
        throw new Error('PAGE_TOOL_FILE_VIEW_STALE: AI 编辑期间页面或项目已切换')
      const row=view.currentRow
      if(row?.['pageId']!==pageId||row['fileName']!==fileName)
        throw new Error(`PAGE_TOOL_FILE_VIEW_ROW: ${fileName} 的 DataView 身份或文本无效`)
    }
    page.markLoaded()
  }

  async function runPageDesignAi(options: PageDesignAiRunOptions): Promise<void> {
    const pageId = activePageId.value.trim()
    const description = options.description.trim()
    if (!pageId) {
      addStatus('请先选择一个配置页面', 'warning')
      return
    }
    if (!description) {
      addStatus('请先输入 AI 编辑需求', 'warning')
      return
    }
    if (pageDesignAiAdapter.isRunning()) return

    const workspace=currentEditor.value,scope=currentScopeKey(),page=workspace.project.findPageTool(pageId),selectionRevision=nodeSelectionRevision
    if(!page||workspace.project.getActivePage()!==page){addStatus('AI 编辑页面身份不可用','warning');return}
    let runOwner:BlueprintOwnerBundle|undefined
    let runLeaseGeneration:number|undefined
    let runEnded=false
    const assertAiTarget=()=>{if(currentEditor.value!==workspace||currentScopeKey()!==scope||activePageId.value!==pageId
      ||nodeSelectionRevision!==selectionRevision||workspace.project.findPageTool(pageId)!==page||workspace.project.getActivePage()!==page
      ||runEnded||runOwner!==undefined&&(activeOwnerBundle!==runOwner||ownerLeaseGeneration!==runLeaseGeneration))throw new Error('PAGE_TOOL_FILE_VIEW_STALE: AI 编辑目标或工作区已切换')
      if(runOwner)assertOwnerBundleCurrent(runOwner)}

    pageDesignAiRunRevision.value += 1
    await nextTick()

    try {
      addStatus(`AI 开始编辑页面 ${pageId}`, 'info')
      await hydrateActivePageToolFromDataViews(pageId)
      runOwner=activeOwnerBundle
      if(!runOwner)throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: AI 编辑缺少正式 DataView owner租约')
      runLeaseGeneration=ownerLeaseGeneration
      assertAiTarget()
      const result = await runPageDesignAiSession({
        ...options,
        pageId,
        editor:workspace,
        assertCurrent:assertAiTarget,
        savePageFile:async(targetPageId,name,text)=>{assertAiTarget();if(targetPageId!==pageId)throw new Error('PAGE_TOOL_FILE_VIEW_STALE: AI 编辑不能改写其他页面');await savePageToolFile({pageId:targetPageId,fileName:name,submittedText:text})},
        adapter: pageDesignAiAdapter,
        beforeFunctionCall: aiToolApprovals.beforeFunctionCall,
        onAbort: aiToolApprovals.cancelPending,
        events: {
          onToolCall: (record) => {
            const type: StatusMessage['type'] = record.status === 'success' ? 'info' : 'warning'
            addStatus(`AI 工具 ${record.toolName} ${record.status === 'success' ? '完成' : '失败'}`, type)
          },
        },
      })
      assertAiTarget()
      addStatus(
        result.sawToolCall
          ? `AI 已修改页面 ${pageId}，请保存`
          : `AI 已完成页面 ${pageId} 的编辑会话`,
        result.sawToolCall ? 'success' : 'info',
      )
    } catch (error) {
      if(currentEditor.value===workspace&&currentScopeKey()===scope)addStatus(`AI 编辑失败: ${String(error)}`, 'error')
    } finally {
      runEnded=true
      aiToolApprovals.cancelPending('AI 编辑会话已结束。')
      pageDesignAiRunRevision.value += 1
    }
  }

  // ── 项目策划文档导入 ──

  function openProjectPlanningDocumentImportDialog(): void {
    projectPlanningAttachmentRef.value = project.projectInfo.planningAttachmentRef ?? ''
    projectPlanningDocumentImportDialogVisible.value = true
  }

  function closeProjectPlanningDocumentImportDialog(): void {
    projectPlanningDocumentImportDialogVisible.value = false
    projectPlanningDocumentFileName.value = ''
  }

  function bindProjectPlanningAttachmentRef(attachmentRef: string): Promise<void> {
    void attachmentRef
    return Promise.reject(new Error('lowcode 项目附件绑定接口不满足写前镜像、journal、readback 与补偿门禁'))
  }

  async function handleProjectPlanningDocumentFileSelected(file: File): Promise<void> {
    if (!isProjectPlanningDocumentFile(file)) {
      addStatus('请选择 .docx 格式的项目策划文档', 'warning')
      return
    }
    projectPlanningDocumentUploading.value = true
    projectPlanningDocumentFileName.value = file.name
    try {
      const result = await uploadProjectPlanningAttachment({
        projectId: projectId.value,
        file,
      })
      projectPlanningAttachmentRef.value = result.planningAttachmentRef
      await bindProjectPlanningAttachmentRef(result.planningAttachmentRef)
      addStatus(`项目策划文档已上传并绑定: ${result.originalFilename}`, 'success')
    } catch (error) {
      projectPlanningAttachmentRef.value = project.projectInfo.planningAttachmentRef ?? ''
      addStatus(`项目策划文档上传失败: ${String(error)}`, 'error')
    } finally {
      projectPlanningDocumentUploading.value = false
    }
  }

  async function runProjectPlanningDocumentImportAi(): Promise<void> {
    const localAttachmentRef = projectPlanningAttachmentRef.value.trim()
    const modelAttachmentRef = project.projectInfo.planningAttachmentRef?.trim() ?? ''
    const attachmentRef = localAttachmentRef.length > 0 ? localAttachmentRef : modelAttachmentRef
    if (!attachmentRef) {
      addStatus('请先上传并绑定项目策划文档', 'warning')
      return
    }
    if (projectPlanningAdapter.isRunning()) return

    projectPlanningAiRunning.value = true
    projectPlanningAiRunRevision.value += 1
    await nextTick()

    try {
      addStatus('AI 开始读取项目策划附件并生成项目蓝图...', 'info')
      const planningDataView = await loadBlueprintWorkspaceDataView()
      await planningDataView.loadProjectTree()
      const result = await runProjectPlanningAiSession({
        planningAttachmentRef: attachmentRef,
        editor,
        blueprintDataView: planningDataView,
        adapter: projectPlanningAdapter,
        beforeFunctionCall: aiToolApprovals.beforeFunctionCall,
        onAbort: aiToolApprovals.cancelPending,
        saveBlueprintAfterRun: true,
        events: {
          onToolCall: (record) => {
            const type: StatusMessage['type'] = record.status === 'success' ? 'info' : 'warning'
            addStatus(`AI 工具 ${record.toolName} ${record.status === 'success' ? '完成' : '失败'}`, type)
          },
        },
      })
      addStatus(
        result.savedBlueprint
          ? '项目策划完成，项目蓝图已保存'
          : '项目策划完成，请手动保存项目蓝图',
        result.savedBlueprint ? 'success' : 'warning',
      )
      closeProjectPlanningDocumentImportDialog()
    } catch (error) {
      addStatus(`项目策划失败: ${String(error)}`, 'error')
    } finally {
      aiToolApprovals.cancelPending('项目策划会话已结束。')
      projectPlanningAiRunning.value = false
      projectPlanningAiRunRevision.value += 1
    }
  }

  // ═══════════════════════════════════════════════════════════
  // 数据加载
  // ═══════════════════════════════════════════════════════════

  async function ensureCurrentProjectBlueprintLoaded(): Promise<void> {
    const scopeKey = currentScopeKey()
    if (loadedBlueprintScopeKeys.has(scopeKey)) return
    const current=blueprintTreeLoadFlights.get(scopeKey)
    if(current){await current;return}
    const loading=(async()=>{
      await loadBlueprintTreeFromDataView()
      if(currentScopeKey()!==scopeKey)throw new Error('蓝图 DataView 树首载项目作用域已切换')
      loadedBlueprintScopeKeys.add(scopeKey)
    })()
    blueprintTreeLoadFlights.set(scopeKey,loading)
    try{await loading}finally{if(blueprintTreeLoadFlights.get(scopeKey)===loading)blueprintTreeLoadFlights.delete(scopeKey)}
  }

  async function loadBlueprint(options?: { preserveSelectedNodeId?: string | null; preserveActivePageId?: string | null }): Promise<void> {
    const loadingScope=currentScopeKey()
    const revision=++blueprintLoadRevision
    const preservedSelectedNodeId = options?.preserveSelectedNodeId ?? selectedNode.value?.nodeId ?? null
    const preservedActivePageId = options?.preserveActivePageId?.trim() ?? ''
    blueprintTreeUnavailableScope.value=loadingScope
    blueprintLoading.value = true
    try {
      await ensureCurrentProjectBlueprintLoaded()
      if(revision!==blueprintLoadRevision||currentScopeKey()!==loadingScope)return
      blueprintTreeUnavailableScope.value=''
      refreshBlueprintDraftBindings()
      addStatus(`应用 ${projectId.value} 蓝图已就绪`, 'success')
    } catch (error) {
      if(revision===blueprintLoadRevision&&currentScopeKey()===loadingScope){
        blueprintTreeUnavailableScope.value=loadingScope
        addStatus(`项目蓝图加载失败: ${String(error)}`, 'error')
      }
      return
    } finally {
      if(revision===blueprintLoadRevision)blueprintLoading.value = false
    }

    const snapTree = readBlueprintProjection().tree

    if (preservedSelectedNodeId) {
      const matchedNode = findNodeById(snapTree, preservedSelectedNodeId)
      if (matchedNode) {
        await selectNode(matchedNode)
        return
      }
    }

    if (preservedActivePageId) {
      const matchedNode = findPageNodeByPageId(snapTree, preservedActivePageId)
      if (matchedNode) {
        await selectNode(matchedNode)
        return
      }

      if (setActivePageContext(preservedActivePageId, false)) {
        project.selectNode(null)
        return
      }
    }

    if (snapTree.length === 0) {
      project.selectNode(null)
      clearActivePageContext()
      return
    }

    const firstNode = snapTree[0]
    if (firstNode) {
      await selectNode(firstNode)
    }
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

  // ═══════════════════════════════════════════════════════════
  // 保存
  // ═══════════════════════════════════════════════════════════

  async function saveNodeChanges(): Promise<boolean> {
    if (!selectedNode.value) return false
    const node = selectedNode.value
    const scope=currentScopeKey(),workspace=currentEditor.value
    blueprintSaving.value = true
    try {
      const owner=await loadBlueprintWorkspaceDataView()
      if(currentScopeKey()!==scope||currentEditor.value!==workspace||selectedNode.value.nodeId!==node.nodeId)throw new Error('节点保存目标已切换')
      if(owner.nodeId!==node.nodeId)await owner.load(node.nodeId)
      await owner.saveSelectedNode()
      if(currentScopeKey()!==scope||currentEditor.value!==workspace||selectedNode.value.nodeId!==node.nodeId)throw new Error('节点已保存，但工作区目标随后发生变化')
      refreshBlueprintTreeProjection()
      notifyExternalDataViewChanged()
      await syncRuntimeNavigationIfDefaultProject()
      addStatus(`节点 ${node.navigation?.title ?? node.capability.name} 已保存`, 'success')
      return true
    } catch (e) {
      addStatus(`节点保存失败: ${String(e)}`, 'error')
      return false
    } finally {
      blueprintSaving.value = false
    }
  }

  function selectPage(pageId: string): void {
    if (!isBackendConfigPage(pageId)) {
      clearActivePageContext()
      addStatus(`页面 ${pageId} 为宿主页面，不提供后端配置文件编辑`, 'warning')
      return
    }
    setActivePageContext(pageId, activePageId.value !== pageId)
  }

  async function createPageForSelectedNode(params: { pageId: string; title: string; icon: string }): Promise<boolean> {
    const pageId = params.pageId.trim()
    const selected=selectedNode.value
    if(!pageId||!selected||pageIoBusy.value||pendingPageBindingCreate)return false
    if(pageId!==params.pageId||/[\\/%\u0000-\u001f\u007f?#]/.test(pageId)||pageId==='.'||pageId==='..'){
      addStatus('工具页面 ID 无效','warning');return false
    }
    if(selected.projectId!==projectId.value){addStatus('所选蓝图节点不属于当前项目','warning');return false}

    pageIoBusy.value = true
    let saga:PendingPageBindingCreate|undefined
    try {
      const scope=currentScopeKey(),workspace=currentEditor.value
      const owner=await loadBlueprintWorkspaceDataView()
      if(currentScopeKey()!==scope||currentEditor.value!==workspace||selectedNode.value.nodeId!==selected.nodeId
        ||owner.projectId!==projectId.value||owner.nodeId&&owner.nodeId!==selected.nodeId)throw new Error('工具创建目标已切换或身份不匹配')
      const tree=await owner.loadProjectTree()
      if(currentScopeKey()!==scope||currentEditor.value!==workspace||selectedNode.value.nodeId!==selected.nodeId)throw new Error('工具创建期间项目或节点已切换')
      const targetExists=(items:readonly ProjectBlueprintDomain.ProjectBlueprintTreeNodeData[]):boolean=>items.some(item=>
        resolvePageNodePageId(item)===pageId||item.children!==undefined&&targetExists(item.children))
      if(targetExists(tree.children)||project.findPageTool(pageId))throw new Error(`工具页面 ${pageId} 已存在，不能重复创建`)
      if(owner.nodeId!==selected.nodeId)await owner.load(selected.nodeId)
      if(currentScopeKey()!==scope||currentEditor.value!==workspace||selectedNode.value.nodeId!==selected.nodeId)throw new Error('工具创建期间项目或节点已切换')
      if(owner.dirty||owner.hasUnconfirmedSave)throw new Error('蓝图 DataView 有待保存或待核验修改，请先完成保存或取消')
      const before=owner.nodeData()
      const title=params.title.trim()?params.title.trim():before.capability.name??''
      const navigation={...(before.navigation??{order:0}),title,target:`cfg:${pageId}`,icon:params.icon,
        publishInMenu:true,showChildren:true,beginGroup:false}
      const next:BlueprintNodeFormData={...before,kind:'page',navigation}
      owner.preflightNodeData(next)
      if(owner.dataSet.scenarioId!==LOWCODE_APPLICATION_CATALOG_FORM_KEY)throw new Error('工具创建所需正式 Blueprint DataSet 身份无效')
      const parentId=`page-binding:${selected.nodeId}`
      saga={kind:'binding',pageId,parentId,nodeId:selected.nodeId,projectId:selected.projectId,title,icon:params.icon,fileCreation:beginPageToolFileCreation(pageFileOperationScope(pageId)),stage:'files'}
      pendingPageBindingCreate=saga
      await resumePendingPageBindingCreate()
      return true
    } catch (e) {
      const owner=blueprintWorkspaceDataView.value
      if(saga?.stage==='blueprint'&&owner?.hasUnconfirmedSave===true){
        addStatus(`工具绑定回执未知，已保留原文件创建命令 ${pageId}；核验待定提交 将先核验页面文件，再核验蓝图绑定`,'warning')
      }else if(saga?.stage==='files'&&blueprintWorkspaceDataView.value&&hasUnconfirmedPageFileViews(blueprintWorkspaceDataView.value.dataSet)){
        addStatus(`工具文件创建回执未知，页面 DataView ${pageId} 已保留；核验待定提交 将先核验原文件结果再保存蓝图`,'warning')
      }else if(saga?.stage==='compensate'&&pendingPageBindingCreate===saga){
        addStatus(`工具绑定失败，默认页面文件补偿命令 ${pageId} 尚待保存`,'warning')
      }else if(saga?.stage==='done'){
        addStatus(`导航绑定已保存；后续页面打开或导航刷新失败，保留页面文件 ${pageId} 以匹配正式记录`,'warning')
      }
      addStatus(`创建页面失败: ${String(e)}`, 'error')
      return false
    } finally {
      pageIoBusy.value = false
    }
  }

  async function saveCurrentNavScope(): Promise<boolean> {
    if (selectedNode.value) {
      return saveNodeChanges()
    }
    addStatus('未选中节点，无需保存蓝图属性', 'info')
    return true
  }

  async function saveAll(): Promise<void> {
    if (allSaving.value || pageIoBusy.value || blueprintSaving.value) return
    if (blueprintDirty.value && hasExternalDataViewChanges()) {
      addStatus('节点基本信息与树行 DataView 同时存在未保存修改；请分别保存或取消，避免交叉覆盖', 'warning')
      return
    }
    const workspace = currentEditor.value, scope = currentScopeKey()
    const assertCurrent = () => {if (currentEditor.value !== workspace || currentScopeKey() !== scope) throw new Error('保存期间工作区已切换')}
    let stage = '蓝图属性'
    allSaving.value = true
    try {
      stage = '蓝图 DataView'
      const fileDataSet=blueprintWorkspaceDataView.value?.dataSet
      const fileTargetsBeforeExternalSave=pendingPageToolFileTargets(fileDataSet)
      for (const session of externalDataViewSessions) if (session.isDirty()) await session.save()
      assertCurrent()
      stage = '蓝图属性'
      if ((blueprintDirty.value || !hasAnyDirty.value) && !await saveCurrentNavScope()) throw new Error('蓝图属性未保存；后续文件尚未提交')
      assertCurrent(); stage = '工具工作文件'
      const pendingAfterExternalSave=pendingPageToolFileTargets(fileDataSet)
      const capturedTargets=new Map(fileTargetsBeforeExternalSave.map(target=>[`${target.pageId}/${target.fileName}`,target]))
      const dirtyTargets=pendingAfterExternalSave.filter(target=>{
        const captured=capturedTargets.get(`${target.pageId}/${target.fileName}`)
        return captured!==undefined&&Object.is(captured.text,target.text)
      })
      for (const target of dirtyTargets) {
        const result = await savePageToolFile({pageId: target.pageId, fileName: target.fileName, requireActive: false})
        assertCurrent()
        if (result?.state === 'not-submitted') throw new Error(`工具工作文件 ${target.pageId}/${target.fileName} 本轮未提交`)
        addStatus(`工具工作文件 ${target.pageId}/${target.fileName} 提交已确认`, 'success')
      }
      stage = '场景定义'
      await workspace.saveDirtyScenarioDefinitions(); assertCurrent()
      scenarioDefinitionRevision.value++
      addStatus(hasAnyDirty.value ? '本轮提交已确认，仍有新修改待保存' : '全部保存已确认', hasAnyDirty.value ? 'info' : 'success')
    } catch (cause) {
      if (currentEditor.value === workspace && currentScopeKey() === scope) addStatus(
        `${stage}保存未完成：${String(cause)}。已确认部分保留，未确认修改仍待处理${stage === '场景定义' ? '' : '；后续场景定义尚未提交'}${blueprintWorkspaceDataView.value !== undefined && hasUnconfirmedPageFileViews(blueprintWorkspaceDataView.value.dataSet)
          ? '；再次保存先核验原工具提交' : ''}`, 'error')
    } finally {allSaving.value = false; scenarioDefinitionRevision.value++}
  }

  // ═══════════════════════════════════════════════════════════
  // 节点选中
  // ═══════════════════════════════════════════════════════════

  async function selectNode(node: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData): Promise<void> {
    if(pendingPageBindingCreate&&pendingPageBindingCreate.nodeId!==node.nodeId){addStatus('工具页面创建流程尚未完成，请保存或核验后再切换节点','warning');return}
    if(currentEditor.value.hasPendingScenarioVersionAttempt&&selectedNode.value?.nodeId!==node.nodeId){
      addStatus('原场景快照结果尚未核验；请打开场景历史核验原编号和原文后再切换节点','warning');return
    }
    const selectionRevision=++nodeSelectionRevision,scope=currentScopeKey(),workspace=currentEditor.value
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
      if(selectionRevision!==nodeSelectionRevision||currentScopeKey()!==scope||currentEditor.value!==workspace
        ||currentNode?.projectId!==scope)throw new Error('节点选择期间当前项目树已变化')
      if (selectedNode.value?.nodeId !== currentNode.nodeId || selectedNode.value.dataSpace?.scenarioId !== currentNode.dataSpace?.scenarioId) {
        scenarioLoad++; installScenarioDocument(null); pageDataError.value = null
      }
      loadNodeToForm(currentNode)
      const pageId = resolvePageNodePageId(currentNode)
      if (pageId && isConfigNodeKind(ProjectBlueprintDomain.projectNodeDeliveryKind(currentNode))) {
        // The active file and preview load the original file DataViews on demand.
        persistActivePageId(pageId)
      }
    } finally {resume()}
  }

  async function selectNodeById(nodeId:string):Promise<void>{
    const owner=await loadBlueprintWorkspaceDataView()
    if(!owner.hasTreeProjection)throw new Error('蓝图 DataView 项目树尚未加载')
    const projection=owner.treeProjection()
    const node=projection.nodeId===nodeId?projection:findNodeById(projection.children,nodeId)
    if(node?.nodeId!==nodeId||node.projectId!==owner.projectId)throw new Error('蓝图 DataView 选择行身份不匹配')
    await selectNode(node)
  }

  function handlePathChange(val: string): void {
    markBlueprintDirty()
    syncActivePageContextByPath(val)
  }

  async function listReferenceProjects(): Promise<ProjectBlueprintDomain.ProjectSummary[]> {
    return editor.listReferenceProjects()
  }

  async function listReferenceProjectPages(targetProjectId: string): Promise<ProjectBlueprintDomain.ProjectPageReference[]> {
    return editor.listReferenceProjectPages(targetProjectId)
  }

  // ═══════════════════════════════════════════════════════════
  // 树增删
  // ═══════════════════════════════════════════════════════════

  async function addRootNode(): Promise<void> {
    let session:BlueprintWorkspaceDataView|undefined
    try {
      session=await loadBlueprintWorkspaceDataView()
      if (hasExternalDataViewChanges() && !session.hasPendingRootCreate) {addStatus('树行 DataView 有未保存修改，请先保存或取消后再新增节点', 'warning'); return}
      await session.addRootModule()
      refreshBlueprintTreeProjection()
      externalDataViewRevision.value++
      await syncRuntimeNavigationIfDefaultProject()
      addStatus('已通过 Base_NavigationInfo DataView 保存根模块', 'success')
    } catch (e) {
      const unconfirmed=session?.hasPendingRootCreate===true&&session.hasUnconfirmedSave
      addStatus(unconfirmed
        ? `根模块保存回执未知；请再次执行新增以沿原 DataView 保存入口核验：${String(e)}`
        : `添加根模块失败: ${String(e)}`, unconfirmed ? 'warning' : 'error')
    }
  }

  /** 页面新增根模块/同级/子级：沿原 DataView owner 保存并回读，返回新节点正式身份；失败直接抛出由页面呈现。fields 仅覆盖内容字段；待核验时忽略。 */
  async function addBlueprintModuleNode(parentNodeId:string|null,fields?:Readonly<Record<string,unknown>>):Promise<string>{
    const session=await loadBlueprintWorkspaceDataView()
    const pending=parentNodeId===null?session.hasPendingRootCreate:session.hasPendingChildCreate
    if(hasExternalDataViewChanges()&&!pending)throw new Error('树行 DataView 有未保存修改，请先保存或取消后再新增节点')
    const id=parentNodeId===null?await session.addRootModule(fields):await session.addModuleNode(parentNodeId,fields)
    refreshBlueprintTreeProjection()
    externalDataViewRevision.value++
    await syncRuntimeNavigationIfDefaultProject()
    addStatus('已通过 Base_NavigationInfo DataView 保存新模块','success')
    return String(id)
  }

  /** 续办页面候选视图对应的稳定蓝图候选；所有身份与 unknown 捕获仍由原 owner 管理。 */
  async function saveBlueprintModuleCandidate(candidate:BlueprintModuleCreateCandidate):Promise<string>{
    const session=await loadBlueprintWorkspaceDataView()
    const id=await session.saveModuleCandidate(candidate)
    refreshBlueprintTreeProjection()
    externalDataViewRevision.value++
    await syncRuntimeNavigationIfDefaultProject()
    addStatus('已通过 Base_NavigationInfo DataView 保存新模块','success')
    return id
  }

  async function addChildNodeById(parentNodeId:string):Promise<void>{
    const owner=await loadBlueprintWorkspaceDataView()
    if(!owner.hasTreeProjection)throw new Error('蓝图 DataView 项目树尚未加载')
    const projection=owner.treeProjection()
    const parent=projection.nodeId===parentNodeId?projection:findNodeById(projection.children,parentNodeId)
    if(parent?.projectId!==owner.projectId)throw new Error('蓝图 DataView 新增父节点不属于当前项目')
    await addChildNode(parent)
  }

  async function addChildNode(parent: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData): Promise<void> {
    try {
      if(pendingPageBindingCreate){
        if(pendingPageBindingCreate.kind!=='child'||pendingPageBindingCreate.parentId!==parent.nodeId){addStatus('另一个页面创建流程尚待核验','warning');return}
        await resumePendingPageBindingCreate();return
      }
      const session=await loadBlueprintWorkspaceDataView()
      if(session.hasPendingChildCreate){await session.addChildNode(parent.nodeId,{});refreshBlueprintTreeProjection();externalDataViewRevision.value++;await syncRuntimeNavigationIfDefaultProject();addStatus('已核验子节点保存回执','success');return}
      if(session.dirty||hasExternalDataViewChanges()){addStatus('树行 DataView 有未保存修改，请先保存或取消后再新增节点','warning');return}
      const pageId=normalizePageIdFromPath(`/child-${crypto.randomUUID().slice(0, 8)}`)
      const childInput={name:'新页面',funCode:'',FunName:'新页面',memo:'',htmlDesc:'',conType:'Navitem',conid:'',NavigationUrl:`cfg:${pageId}`,VersionId:'',
        DifficultyFactor:'0',Manhour:'0',Number:'0',Sum:'0',Total:'0',personCharge:'',status:'',FunOrderValue:'0',NavigationImageWxz:'Document',MobileUrl:'',
        IsShowAtNav:'1',IsShowChildItem:'1',BeginGroup:'0',ChildItemLocation:'Left',HorizontalAlignment:''}
      session.preflightChildNode(parent.nodeId,childInput)
      pendingPageBindingCreate={kind:'child',pageId,parentId:parent.nodeId,nodeId:parent.nodeId,projectId:session.projectId,childInput,fileCreation:beginPageToolFileCreation(pageFileOperationScope(pageId)),stage:'files'}
      await resumePendingPageBindingCreate()
    } catch (e) {
      addStatus(`添加节点失败: ${String(e)}`, 'error')
    }
  }

  function removeNodeFromTree(data: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData): void {
    void startRemoveNode(data)
  }

  /** 删除命令的唯一实现；返回是否已正式确认删除，失败已写入状态栏。 */
  function startRemoveNode(data: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData): Promise<boolean> {
    if (hasExternalDataViewChanges()) {addStatus('树行 DataView 有未保存修改，请先保存或取消后再删除节点', 'warning'); return Promise.resolve(false)}

    const pageId = resolvePageNodePageId(data)
    const shouldRemoveMountedPage = pageId.length > 0 && isConfigNodeKind(ProjectBlueprintDomain.projectNodeDeliveryKind(data))
    if(blueprintSaving.value){addStatus('蓝图节点正在保存，请稍后再删除','warning');return Promise.resolve(false)}
    let resume:()=>void
    try {resume=prepareExternalContextChange()}
    catch(error){addStatus(`预览工作尚未处理，不能删除节点：${String(error)}`,'warning');return Promise.resolve(false)}
    blueprintSaving.value=true
    const deletePromise = (async()=>{
      try{
        if(shouldRemoveMountedPage){
          const page=project.findPageTool(pageId)
          if(page?.isDirty())throw new Error('挂载页面存在未保存文件修改，请先保存或取消后再删除')
          if(data.projectId!==projectId.value)throw new Error('蓝图 DataView 删除目标项目身份不匹配')
          pendingMountedPageDelete={pageId,customPath:`${projectId.value}/${pageId}`,nodeId:data.nodeId,projectId:data.projectId,
            parentNodeId:data.parentNodeId,title:data.navigation?.title??data.capability.name,stage:'blueprint'}
          await completePendingMountedPageDelete()
          return
        }
        const owner=await loadBlueprintWorkspaceDataView()
        await owner.removeLeafNode({nodeId:data.nodeId,projectId:data.projectId,parentNodeId:data.parentNodeId})
        refreshBlueprintTreeProjection()
        externalDataViewRevision.value++
      }finally{blueprintSaving.value=false;resume()}
    })()
    return deletePromise.then(
      () => {
        if (!shouldRemoveMountedPage && selectedNode.value?.nodeId === data.nodeId) {
          project.selectNode(null);clearActivePageContext()
        }
        if(!shouldRemoveMountedPage){void syncRuntimeNavigationIfDefaultProject();addStatus(`已删除 ${data.navigation?.title ?? data.capability.name}`,'info')}
        return true
      },
      (e: unknown) => {
        const message=String(e)
        addStatus(message.includes('MOUNTED_PAGE_FILE_DELETE_PARTIAL')
          ? `挂载页面删除部分成功：${message.replace('MOUNTED_PAGE_FILE_DELETE_PARTIAL: ','')}`
          : `删除节点失败: ${message}`, 'error')
        return false
      },
    )
  }

  function removeNodeById(nodeId:string):void{
    void removeNodeByIdAndWait(nodeId)
  }

  /** 按节点身份删除并等待正式确认；返回 true 表示删除已回读确认。 */
  function removeNodeByIdAndWait(nodeId:string):Promise<boolean>{
    const owner=blueprintWorkspaceDataView.value
    if(!owner?.hasTreeProjection){addStatus('蓝图 DataView 项目树尚未加载，不能删除节点','warning');return Promise.resolve(false)}
    try{
      const projection=owner.treeProjection()
      const node=projection.nodeId===nodeId?projection:findNodeById(projection.children,nodeId)
       if(node?.projectId!==owner.projectId)throw new Error('蓝图 DataView 删除行身份不匹配')
      return startRemoveNode(node)
    }catch(error){addStatus(`删除节点失败: ${String(error)}`,'error');return Promise.resolve(false)}
  }

  async function moveNodeInTree(data: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData): Promise<void> {
    const location: ProjectBlueprintDomain.ProjectBlueprintTreeNodeLocation | null = findNodeLocation(treeData.value, data.nodeId)
    if (!location) return
    blueprintSaving.value = true
    try {
      await moveBlueprintNodeInDataView(data.nodeId, location.parentId, location.index)
      addStatus(`节点 ${data.navigation?.title ?? data.capability.name} 已在 Base_NavigationInfo DataView 暂存；显式保存后生效`, 'info')
    } catch (e) {
      addStatus(`节点移动失败: ${String(e)}`, 'error')
    } finally {
      blueprintSaving.value = false
    }
  }

  // ═══════════════════════════════════════════════════════════
  // 上下文编辑
  // ═══════════════════════════════════════════════════════════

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
