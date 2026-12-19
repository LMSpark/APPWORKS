/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime
 * 职责：管理蓝图工作区运行会话、文件视图装配和工具创建删除的分步执行。
 * 边界：核对当前工作区、租约及页面对象，文件写入与节点变更分别结算。
 * AI用途：按原文件和回执定位未完成步骤，区分未提交、已确认及后续处理失败。
 */
import { NativePageRuntimeSession } from '@spark-appworks/spark-app'
import * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'
import type { ComputedRef, Ref, ShallowRef } from 'vue'
import type { DataView, DataSet, DataSetSaveChangesResult, DataViewSourceWriteAttemptStatus } from '@spark-appworks/spark-data'
import type { PageRuntime } from '@spark-appworks/spark-project-model'
import { lowcodeApi } from '@/platform-adapters/lowcode-http'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/resources/application/catalog-scenario-identity'
import { LowcodeDictionary } from '@/platform-adapters/resources/structured-config/dictionary/resource'
import { assembleLowcodeRuntimeScenario, loadLowcodeRuntimeScenario } from '@/platform-adapters/data-space/runtime'
import { readRepositoryScenarioText } from '@/platform-adapters/resources/repository/scenarios/resource'
import { formatFileSnapshotName } from '@/platform-adapters/resources/repository/file-snapshot-name'
import { RequestState } from '@spark-appworks/spark-data'
import { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import {BLUEPRINT_DATA_SPACE_CATALOG_KEY} from '@/platform-adapters/project/blueprint-workspace/blueprint-binding-catalog'
import type { BlueprintNodeFormData } from '@/platform-adapters/project/blueprint-workspace/blueprint-node-form'
import { fingerprintBlueprintOwnerScope } from '@/platform-adapters/project/blueprint-workspace/blueprint-owner-lease'
import type { BlueprintOwnerSession } from '@/services/project/blueprint-owner-session'
import type { ProjectWorkspaceScope } from '@/platform-adapters/project/project-shell'
import { capturePendingPageFiles, type PageFileBatchCheck, blueprintPageFileOperationScope, createPagePublicationManifestFileView, hasPendingPageFileViews, hasUnconfirmedPageFileViews, loadedBlueprintPageFileView, openBlueprintPageFileView } from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import { createPageToolFiles, compensatePageToolFiles, deletePageToolFiles, preparePageToolFileDeletion, retainSharedPageToolFiles, assertPageToolFileDeletionReady, findPendingPageToolFileHistory } from '@/platform-adapters/page-delivery/page-tool-file-operations'
import { findPageNodeByPageId } from '@spark-appworks/spark-project-model'
import {
  PAGE_FILE_TABLE,
  DATA_SPACE_CATALOG_SCENARIO_ID,
  BLUEPRINT_OPTION_SCENARIO_IDS,
  BLUEPRINT_REPOSITORY_SCENARIOS,
  BlueprintLeaseAttachment,
  blueprintLeaseAttachment,
  captureOwnerBundleOperation,
  devSystemOwnerKey,
  type ExternalDataViewSession,
  type PendingMountedPageDelete,
  type PendingPageOperation,
  type StatusMessage,
} from './dev-state-shared'

/** 在工作区内跟踪未结束的挂载页删除或页面创建操作。 */
export type DevStatePendingState = {
  /** 尚待核验的已挂载页面删除记录。 */
  pendingMountedPageDelete: PendingMountedPageDelete | undefined
  /** 保留尚待确认的页面绑定创建尝试。 */
  pendingPageBindingCreate: PendingPageOperation | undefined
}

/** 为蓝图运行会话提供工作区租约、视图、实例和当前目标检查。 */
export type DevStateWorkspaceRuntime = Readonly<{
  /** 限定本次编辑所属的应用与执行域。 */
  workspaceScope: { active: boolean } | undefined
  /** 持有原蓝图查询与操作权限的会话。 */
  ownerSession: BlueprintOwnerSession
  /** 持有正式蓝图原行及权限的工作视图。 */
  blueprintWorkspaceDataView: ShallowRef<BlueprintWorkspaceDataView | undefined>
  /** 为蓝图工作区装配视图的页面实例。 */
  blueprintPageRuntime: ShallowRef<PageRuntime | undefined>
  /** 当前持有工作区的编辑会话。 */
  activeBlueprintSession: { value: NativePageRuntimeSession | undefined }
  /** 当前未决变更的阶段与目标。 */
  pendingState: DevStatePendingState
  /** 跟踪当前蓝图工作区的异步加载。 */
  blueprintWorkspaceLoad: { value: Promise<BlueprintWorkspaceDataView> | undefined }
  /** 识别本次工作区加载是否仍有效的轮次。 */
  blueprintWorkspaceLoadRevision: { value: number }
  /** 解除原工作区与编辑会话的登记。 */
  unregisterBlueprintWorkspaceSession: { value: (() => void) | undefined }
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: ComputedRef<string>
  /** 持有当前蓝图稿件及选择状态的编辑器。 */
  currentEditor: ShallowRef<ProjectBlueprintDomain.ProjectWorkspace>
  /** 限定当前编辑实际生效的项目范围。 */
  activeEditScope: Ref<ProjectWorkspaceScope>
  /** 启动工作区时捕获的原始执行域。 */
  initialScope: ProjectWorkspaceScope
  /** 跟踪已接入当前编辑器的外部视图会话。 */
  externalDataViewSessions: Set<ExternalDataViewSession>
  /** 用于识别外接视图的变更轮次。 */
  externalDataViewRevision: Ref<number>
  /** 蓝图树中当前选中的节点。 */
  selectedNode: ComputedRef<ProjectBlueprintDomain.ProjectBlueprintTreeNodeData | null>
  /** 当前设计所定位的页面工具标识。 */
  activePageId: ComputedRef<string>
  /** 工作区批量保存逐次核对 AI 编辑与待审查文件，原回执核验不产生新提交。 */
  assertPageFileSaveAllowed: (target?: PageFileSaveTarget) => void
  /** 承载本次设计的项目蓝图。 */
  project: ProjectBlueprintDomain.ProjectBlueprint
  /** 向当前工作区追加有类别的进度消息。 */
  addStatus: (text: string, type?: StatusMessage['type']) => void
  /** 区分当前项目工作区的执行范围。 */
  currentScopeKey: () => string
  /** 路由变化后重新定位设计目标。 */
  handlePathChange: (val: string) => void
  /** 使受影响的页面缓存失效。 */
  bumpPageCache: (pageId: string, filename: ProjectBlueprintDomain.PageToolFileName | '__created' | '__deleted' | '__bulk') => void
  /** 登记当前工具与设计场景。 */
  setActivePageContext: (pageId: string, forceReset?: boolean) => boolean
  /** 释放当前设计页面的调用上下文。 */
  clearActivePageContext: () => void
  /** 仅在当前设计对应默认项目时同步运行导航。 */
  syncRuntimeNavigationIfDefaultProject: (outcome?: string) => Promise<void>
  /** 判断当前操作是否对应登录人的默认项目。 */
  isDefaultUserProjectScope: () => boolean
  /** 从当前查询重建蓝图树的展示数据。 */
  refreshBlueprintTreeProjection: (session?: ExternalDataViewSession) => void
  /** 将其他编辑视图纳入本次工作区的状态检查。 */
  registerExternalDataViewSession: (session: ExternalDataViewSession) => () => void
  /** 当前蓝图草稿的修订号。 */
  blueprintDraftRevision: Ref<number>
  /** 通知工作区外接视图的编辑状态已变化。 */
  notifyExternalDataViewChanged: () => void
}>

/** 区分文件原次写入结果、未提交和后续失败，确认时保留回执与正文。 */
export type PageToolSaveOutcome = DataViewSourceWriteAttemptStatus
  | Readonly<{state:'confirmed'; receipt:DataSetSaveChangesResult; text:string; message:null}>
  | Readonly<{ state: 'not-submitted' }>
  | Readonly<{ state: 'follow-up-failed'; message: string }>

export function createDevStateWorkspaceRuntime(ctx: DevStateWorkspaceRuntime) {
function currentPageFileView(pageId:string,fileName:ProjectBlueprintDomain.PageToolFileName):DataView{
  return openBlueprintPageFileView({lease:ctx.ownerSession.lease,blueprint:ctx.blueprintWorkspaceDataView.value,pageId,fileName})
}
/** 读取或暂存只定位已加载的原文件 DataView；不重新绑定，避免替换在途保存所依赖的绑定。 */
function loadedPageFileView(pageId:string,fileName:ProjectBlueprintDomain.PageToolFileName):DataView{
  return loadedBlueprintPageFileView({lease:ctx.ownerSession.lease,blueprint:ctx.blueprintWorkspaceDataView.value,pageId,fileName,assertCurrent:lease=>ctx.ownerSession.assertCurrent(lease)})
}
function pageFileOperationScope(pageId:string){
  return blueprintPageFileOperationScope({lease:ctx.ownerSession.lease,blueprint:ctx.blueprintWorkspaceDataView.value,pageId})
}
/** 发布工作清单复用工作台文件 owner，文件操作捕获当次租约。 */
function getPagePublicationManifestDataView(pageId:string):DataView{
  const {dataSet,appId,viewScope}=pageFileOperationScope(pageId)
  return createPagePublicationManifestFileView({dataSet,appId,pageId,workspace:ctx.currentEditor.value,...viewScope})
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
async function savePendingPageFiles(dataSet:DataSet, verifyOnly = false, fileBatch?: PageFileBatchCheck):Promise<void>{
  const owner=ctx.ownerSession.lease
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
  const includesFile = fileBatch ?? capturePendingPageFiles(dataSet)
  let confirmed = 0
  try {
    for (const view of table.viewList) {
      if (view.viewId === 'default' || !view.dirtyTracking.hasPendingChanges() && !view.hasEditingChanges() && !view.hasUnconfirmedSave) continue
      ctx.assertPageFileSaveAllowed()
      if (!includesFile(view)) continue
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
    if (confirmed > 0) ctx.addStatus(`已确认 ${confirmed} 个工具工作文件视图的提交`, 'info')
    throw cause
  }
  if (confirmed > 0) ctx.addStatus('工具工作文件本轮提交已确认', 'success')
}
function releaseBlueprintWorkspaceDataView():void{
  ctx.blueprintWorkspaceLoadRevision.value++
  ctx.unregisterBlueprintWorkspaceSession.value?.();ctx.unregisterBlueprintWorkspaceSession.value=undefined
  const bundle=ctx.ownerSession.lease
  let retainHistoryOwner=false
  if(bundle?.leaseGeneration===ctx.ownerSession.generation){
    const parkedState=blueprintLeaseAttachment(bundle)
    parkedState.pendingMountedPageDelete=ctx.pendingState.pendingMountedPageDelete
    parkedState.pendingPageBindingCreate=ctx.pendingState.pendingPageBindingCreate
    const pending=!!ctx.pendingState.pendingMountedPageDelete||!!ctx.pendingState.pendingPageBindingCreate||bundle.blueprint.hasPendingBlueprintCommand
      ||bundle.blueprint.isBusy||bundle.blueprint.dirty
      ||(bundle.blueprint.dataSet.getTable(PAGE_FILE_TABLE)?.viewList.some(view=>view.dirtyTracking.hasPendingChanges()||view.hasEditingChanges()||view.hasUnconfirmedSave)??false)
      ||findPendingPageToolFileHistory(bundle.blueprint.dataSet)!==undefined
      ||bundle.workspace.hasPendingScenarioVersionAttempt
    retainHistoryOwner=bundle.workspace.hasPendingScenarioVersionAttempt
    if(!pending){for(const page of bundle.workspace.project.design.pages)page.unbindCleanFileDataViews();BlueprintWorkspaceDataView.release(bundle);bundle.blueprint.dispose();bundle.session.dispose()}
    bundle.assertCurrent=undefined
    bundle.holderCheck=undefined
  }else if(!bundle){
    ctx.blueprintWorkspaceDataView.value?.dispose()
    ctx.activeBlueprintSession.value?.dispose()
  }
  ctx.ownerSession.release({retain:retainHistoryOwner})
  ctx.blueprintWorkspaceDataView.value=undefined
  ctx.activeBlueprintSession.value=undefined
  ctx.blueprintPageRuntime.value=undefined
  ctx.blueprintWorkspaceLoad.value=undefined
  ctx.externalDataViewRevision.value++
}
async function loadBlueprintWorkspaceDataView():Promise<BlueprintWorkspaceDataView>{
  if(ctx.workspaceScope?.active===false)throw new Error('DEV_SYSTEM_OWNER_LEASE_STALE: 请求工作区已关闭')
  const projectKey=ctx.projectId.value,workspace=ctx.currentEditor.value
  if(ctx.blueprintWorkspaceDataView.value?.projectId===projectKey){if(ctx.ownerSession.lease)ctx.ownerSession.assertCurrent(ctx.ownerSession.lease);return ctx.blueprintWorkspaceDataView.value}
  if(ctx.blueprintWorkspaceLoad.value)return ctx.blueprintWorkspaceLoad.value
  const bundleKey=devSystemOwnerKey(ctx.activeEditScope.value)
  const requestScope=lowcodeApi.readRequestScope()
  const scopeToken=requestScope.token
  const executionProjectId=requestScope.headers['X-AppId']
  if(!executionProjectId)throw new Error('SPARK_EXECUTION_SCOPE_REQUIRED: 蓝图场景缺少当前执行应用身份')
  const revision=++ctx.blueprintWorkspaceLoadRevision.value
  const loading=(async()=>{
    const parked=BlueprintWorkspaceDataView.findOwnerLease(workspace,bundleKey)
    if(parked){
      if(parked.assertCurrent!==undefined)throw new Error('DEV_SYSTEM_OWNER_LEASE_ACTIVE: 同项目 DataView owner 仍由另一 SPA scope 持有')
      const parkedGeneration=parked.leaseGeneration
      const fingerprint=await fingerprintBlueprintOwnerScope(scopeToken)
      if(revision!==ctx.blueprintWorkspaceLoadRevision.value||ctx.projectId.value!==projectKey||ctx.currentEditor.value!==workspace)throw new Error('DEV_SYSTEM_OWNER_LEASE_STALE: 请求工作区已关闭或切换')
      const guard=()=>{if(ctx.projectId.value!==projectKey||ctx.currentEditor.value!==workspace||lowcodeApi.readRequestScope().token!==scopeToken||lowcodeApi.readRequestScope().headers['X-AppId']!==executionProjectId)throw new Error('蓝图 owner lease 已失效')}
      BlueprintWorkspaceDataView.resume({
        lease:parked,parkedGeneration,fingerprint,executionProjectId,
        scopeUnchanged:()=>lowcodeApi.readRequestScope().token===scopeToken&&lowcodeApi.readRequestScope().headers['X-AppId']===executionProjectId,
        confirmIdentity:()=>{if(parked.blueprint.projectId!==projectKey||parked.runtime.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)!==parked.blueprint.dataSet)throw new Error('DEV_SYSTEM_OWNER_IDENTITY: parked owner 不属于当前项目或运行时')},
        assertCurrent:guard,holderCheck:()=>ctx.ownerSession.assertCurrent(parked),
      })
      parked.blueprint.rebindScope(()=>ctx.ownerSession.assertCurrent(parked))
      ctx.ownerSession.hold(parked,scopeToken)
      const parkedState=blueprintLeaseAttachment(parked)
      ctx.pendingState.pendingMountedPageDelete=parkedState.pendingMountedPageDelete
      ctx.pendingState.pendingPageBindingCreate=parkedState.pendingPageBindingCreate
      ctx.blueprintPageRuntime.value=parked.runtime
      ctx.activeBlueprintSession.value=parked.session
      ctx.blueprintWorkspaceDataView.value=parked.blueprint
      const session=parked.blueprint
      const external:ExternalDataViewSession={isDirty:()=>session.dirty||hasPendingPageFileViews(session.dataSet)||!!ctx.pendingState.pendingMountedPageDelete||!!ctx.pendingState.pendingPageBindingCreate,hasUnconfirmedSave:()=>session.hasPendingBlueprintCommand||hasUnconfirmedPageFileViews(session.dataSet),save:async fileBatch=>{
        ctx.ownerSession.assertCurrent(parked)
        if(ctx.pendingState.pendingMountedPageDelete){await completePendingMountedPageDelete();return}
        if(ctx.pendingState.pendingPageBindingCreate){await resumePendingPageBindingCreate();return}
        if(hasPendingPageFileViews(session.dataSet)||hasUnconfirmedPageFileViews(session.dataSet))await savePendingPageFiles(session.dataSet, false, fileBatch)
        if(session.dirty)await session.save()
        ctx.refreshBlueprintTreeProjection()
        return
      },
        moveBlueprintNode:(id,parent,index)=>session.moveNode(id,parent,index),moveBlueprintNodeRelative:command=>session.moveNodeRelative(command),treeProjection:()=>session.treeProjection(),hasTreeProjection:()=>session.hasTreeProjection,
        childCreateActionState:id=>session.childCreateActionState(id)}
      ctx.unregisterBlueprintWorkspaceSession.value=ctx.registerExternalDataViewSession(external)
      return session
    }
    let loadScopeToken=scopeToken
    const runtimeSession=new NativePageRuntimeSession()
    const runtime=runtimeSession.acquire({pageId:'project-blueprint-workspace',scenarioIds:[LOWCODE_APPLICATION_CATALOG_FORM_KEY,DATA_SPACE_CATALOG_SCENARIO_ID,LowcodeDictionary.editorScenarioId,...BLUEPRINT_OPTION_SCENARIO_IDS],deferredScenarioIds:BLUEPRINT_OPTION_SCENARIO_IDS,mainScenarioId:LOWCODE_APPLICATION_CATALOG_FORM_KEY,targetId:projectKey,
      loadScenario:async scenarioId=>{
        if(BLUEPRINT_OPTION_SCENARIO_IDS.includes(scenarioId)){
          // 按需空间在首载之后装配：核对同一 owner 的项目、工作区、认证令牌与执行应用，不复用已清空的首载令牌。
          const assertDeferred=()=>{if(ctx.projectId.value!==projectKey||ctx.currentEditor.value!==workspace||lowcodeApi.readRequestScope().token!==scopeToken||lowcodeApi.readRequestScope().headers['X-AppId']!==executionProjectId)throw new Error('蓝图按需空间装配期间项目或认证作用域已切换')}
          assertDeferred()
          const repository=BLUEPRINT_REPOSITORY_SCENARIOS.get(scenarioId)
          const dataSet=repository
            ?await assembleLowcodeRuntimeScenario({projectId:executionProjectId,scenarioId,assertCurrent:assertDeferred,
              config:new ProjectBlueprintDomain.ScenarioViewConfig(scenarioId,await readRepositoryScenarioText(repository,assertDeferred))})
            :await loadLowcodeRuntimeScenario({projectId:executionProjectId,scenarioId})
          try{assertDeferred()}catch(error){dataSet.destroy();throw error}
          return dataSet
        }
        const assertCurrent=()=>{if(revision!==ctx.blueprintWorkspaceLoadRevision.value||ctx.projectId.value!==projectKey||ctx.currentEditor.value!==workspace||lowcodeApi.readRequestScope().token!==loadScopeToken||lowcodeApi.readRequestScope().headers['X-AppId']!==executionProjectId)throw new Error('蓝图 DataView 项目或认证作用域已切换')}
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
    if(revision!==ctx.blueprintWorkspaceLoadRevision.value||ctx.projectId.value!==projectKey||ctx.currentEditor.value!==workspace||lowcodeApi.readRequestScope().token!==scopeToken||lowcodeApi.readRequestScope().headers['X-AppId']!==executionProjectId||!runtimeSession.isCurrent(runtime)){releaseAttempt();throw new Error('蓝图 DataView 项目或认证作用域已切换')}
    const scopeFingerprint=await fingerprintBlueprintOwnerScope(scopeToken)
    if(revision!==ctx.blueprintWorkspaceLoadRevision.value||ctx.projectId.value!==projectKey||ctx.currentEditor.value!==workspace||lowcodeApi.readRequestScope().token!==scopeToken||lowcodeApi.readRequestScope().headers['X-AppId']!==executionProjectId||!runtimeSession.isCurrent(runtime)){releaseAttempt();throw new Error('蓝图 DataView 项目或认证作用域已切换')}
    if(BlueprintWorkspaceDataView.findOwnerLease(workspace,bundleKey)){releaseAttempt();throw new Error('DEV_SYSTEM_OWNER_LEASE_ACTIVE: 同项目 DataView owner 已被其他工作区接管')}
    let session:BlueprintWorkspaceDataView
    try{
      let assertLease:()=>void=()=>{throw new Error('蓝图 DataView owner 尚未取得活动租约')}
      session=BlueprintWorkspaceDataView.forEditing(dataSet,projectKey,{assertCurrent:()=>assertLease(),
        dataSpaceCatalog:()=>runtime.resolveView(BLUEPRINT_DATA_SPACE_CATALOG_KEY)})
      const bundle=BlueprintWorkspaceDataView.acquire({key:bundleKey,workspace,scopeFingerprint,executionProjectId,runtime,session:runtimeSession,blueprint:session,attachment:new BlueprintLeaseAttachment()})
      assertLease=()=>ctx.ownerSession.assertCurrent(bundle)
      bundle.assertCurrent=()=>{if(ctx.projectId.value!==projectKey||ctx.currentEditor.value!==workspace)throw new Error('蓝图 DataView scope 已失效')}
      bundle.holderCheck=()=>ctx.ownerSession.assertCurrent(bundle)
      ctx.ownerSession.hold(bundle,scopeToken)
    }catch(error){releaseAttempt();throw error}
    ctx.activeBlueprintSession.value=runtimeSession
    ctx.blueprintPageRuntime.value=runtime;ctx.blueprintWorkspaceDataView.value=session
    const external:ExternalDataViewSession={isDirty:()=>session.dirty||hasPendingPageFileViews(session.dataSet)||!!ctx.pendingState.pendingMountedPageDelete||!!ctx.pendingState.pendingPageBindingCreate,hasUnconfirmedSave:()=>session.hasPendingBlueprintCommand||hasUnconfirmedPageFileViews(session.dataSet),save:async fileBatch=>{
      if(ctx.pendingState.pendingMountedPageDelete){await completePendingMountedPageDelete();return}
      if(ctx.pendingState.pendingPageBindingCreate){await resumePendingPageBindingCreate();return}
      if(hasPendingPageFileViews(session.dataSet)||hasUnconfirmedPageFileViews(session.dataSet))await savePendingPageFiles(session.dataSet, false, fileBatch)
      if(session.dirty)await session.save()
      ctx.refreshBlueprintTreeProjection()
    },
      moveBlueprintNode:(id,parent,index)=>session.moveNode(id,parent,index),moveBlueprintNodeRelative:command=>session.moveNodeRelative(command),treeProjection:()=>session.treeProjection(),hasTreeProjection:()=>session.hasTreeProjection,
      childCreateActionState:id=>session.childCreateActionState(id)}
    ctx.unregisterBlueprintWorkspaceSession.value=ctx.registerExternalDataViewSession(external)
    return session
  })().finally(()=>{if(ctx.blueprintWorkspaceLoad.value===loading)ctx.blueprintWorkspaceLoad.value=undefined})
  ctx.blueprintWorkspaceLoad.value=loading
  return loading
}
async function loadNavigationDictionaryOptions():Promise<void>{
  const runtime=ctx.blueprintPageRuntime.value
  if(!runtime?.isLoaded)throw new Error('导航字典候选所需 PAGE_RUNTIME 未就绪')
  const projectKey=ctx.projectId.value,revision=ctx.blueprintWorkspaceLoadRevision.value
  const scenarioId=LowcodeDictionary.editorScenarioId
  for(const viewId of ['NavigationType','NavigationShowType_Content','NavChildrenLocation','Navigationposition','DataCatalogParamType','Dict_Page_Popup','Dict_Desktop_AppType','DesktopStyle']){
    const view=runtime.resolveView(`${scenarioId}@_Base_DictData@${viewId}`)
    if(!view)throw new Error(`导航字典视图缺失 ${viewId}`)
    if(view.rows.length>0&&!view.loadingError)continue
    await view.refresh()
    if(ctx.blueprintPageRuntime.value!==runtime||runtime.destroyed||ctx.projectId.value!==projectKey||ctx.blueprintWorkspaceLoadRevision.value!==revision||view.destroyed)throw new Error('导航字典候选查询已因项目切换失效')
    if(view.loadingError)throw view.loadingError
  }
}
async function restorePageToolVersion(input:Readonly<{projectId:string;pageId:string;customPath:string;fileName:ProjectBlueprintDomain.PageToolFileName;version:number;assertCurrent:()=>void;assertVersion?:()=>void}>):Promise<string|undefined>{
  const workspace=ctx.currentEditor.value,scope=ctx.currentScopeKey()
  await loadBlueprintWorkspaceDataView()
  const page=workspace.project.findPageTool(input.pageId)
  if(input.projectId!==ctx.projectId.value||input.customPath!==`${input.projectId}/${input.pageId}`
    ||!page||workspace.project.getActivePage()!==page) {
    throw new Error('PAGE_TOOL_RESTORE_SCOPE: 活跃项目或页面 DataView 身份不匹配')
  }
  const assertBeforeRestore=()=>{assertCurrent();input.assertVersion?.()}
  const assertCurrent=()=>{
    input.assertCurrent()
    if(ctx.currentEditor.value!==workspace||ctx.currentScopeKey()!==scope||ctx.projectId.value!==input.projectId
      ||workspace.project.findPageTool(input.pageId)!==page||workspace.project.getActivePage()!==page) {
      throw new Error('PAGE_TOOL_RESTORE_STALE: 工作区、页面或本地文件目标已改变')
    }
  }
  assertBeforeRestore()
  ctx.assertPageFileSaveAllowed(input)
  const sourceView=await loadPageToolFileDataView({pageId:input.pageId,fileName:input.fileName})
  assertBeforeRestore()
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
  const assertRead = sourceView.captureReadResult()
  const versions=await sourceView.listSourceVersions()
  assertBeforeRestore()
  assertOriginalFile()
  assertRead()
  const versionedFileName=formatFileSnapshotName(input.version,input.fileName)
  if(!versions.some(item=>item.version===input.version&&item.label===versionedFileName))throw new Error('PAGE_TOOL_RESTORE_VERSION_MISSING: 目标版本不存在')
  const sourceText=await sourceView.previewSourceVersion(input.version)
  assertBeforeRestore()
  if(typeof sourceText!=='string')throw new Error('PAGE_TOOL_RESTORE_VERSION_UNREADABLE: 目标版本不是有效文本')
  assertOriginalFile()
  assertRead()
  if(sourceText===baselineText)return undefined
  ctx.assertPageFileSaveAllowed(input)
  await sourceView.editRowById(sourceId,{text:sourceText})
  assertBeforeRestore()
  if(sourceView.getEditingRow(sourceId)?.['text']!==sourceText) {
    throw new Error('PAGE_TOOL_RESTORE_LOCAL_PENDING: 历史正文暂存后已有其他修改')
  }
  ctx.assertPageFileSaveAllowed(input)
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
async function savePageToolFile(input:{pageId:string;fileName:ProjectBlueprintDomain.PageToolFileName;submittedText?:string;requireActive?:boolean;reportUnconfirmed?:boolean;fileBatch?:PageFileBatchCheck}):Promise<PageToolSaveOutcome | undefined>{
  const {pageId,fileName,submittedText,requireActive=true,reportUnconfirmed=false}=input
  const workspace=ctx.currentEditor.value,scope=ctx.currentScopeKey()
  // 保存只消费点击时已加载的原行。等待期间不能重绑文件，也不能把新稿纳入原提交。
  const page=workspace.project.findPageTool(pageId)
  const owner=ctx.ownerSession.lease
  if(!owner||!page||(requireActive&&workspace.project.getActivePage()!==page))throw new Error('PAGE_TOOL_FILE_SAVE_SCOPE: 活跃文件 DataView 或页面身份不可用')
  const assertLease=captureOwnerBundleOperation(owner)
  const assertCurrent=()=>{assertLease();if(ctx.currentEditor.value!==workspace||ctx.currentScopeKey()!==scope||workspace.project.findPageTool(pageId)!==page||requireActive&&workspace.project.getActivePage()!==page)throw new Error('PAGE_TOOL_FILE_SAVE_STALE: 工作区或页面身份已变化')}
  const {view,row,id,dirty,unconfirmed:recovering}=pageToolFileDataViewState(pageId,fileName)
  const candidate=submittedText!==undefined
  if(recovering&&candidate)throw new Error('PAGE_TOOL_FILE_SAVE_UNKNOWN: 请先独立核验原提交')
  const assertDelivery=requireActive||candidate?page.captureFileDelivery(fileName):undefined
  const assertQuery=assertDelivery?undefined:view.captureReadResult()
  const text=submittedText??(view.getEditingRow(id)??row)['text']
  if(typeof text!=='string'||typeof row['text']!=='string')throw new Error('PAGE_TOOL_FILE_SAVE_ROW: DataView目标文件文本无效')
  await loadBlueprintWorkspaceDataView()
  assertCurrent()
  assertQuery?.()
  if(assertDelivery?.()===false){
    if(candidate)throw new Error('PAGE_TOOL_FILE_SAVE_DRAFT: 本次候选草稿已撤回或替换')
    return {state:'not-submitted'}
  }
  if(view!==loadedPageFileView(pageId,fileName)||view.currentRow!==row||view.getPkKey(row)!==id||
    row['pageId']!==pageId||row['fileName']!==fileName||view.hasUnconfirmedSave!==recovering){
    throw new Error('PAGE_TOOL_FILE_VIEW_IDENTITY: 文件视图、查询行或待核状态已变化')
  }
  if(input.fileBatch && !input.fileBatch(view))return {state:'not-submitted'}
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
    view.acknowledgeSourceWriteAttempt()
    return {state:'not-submitted'}
  }
  if(!dirty||(view.getEditingRow(id)??row)['text']!==text||(!view.hasEditingChanges(id)&&!view.dirtyTracking.hasPendingChanges(id))){
    if(candidate)throw new Error('PAGE_TOOL_FILE_SAVE_DRAFT: 本次候选没有匹配的待提交修改')
    return {state:'not-submitted'}
  }
  const dataSet=view.dataSet
  if(!dataSet)throw new Error('文件视图缺少原 DataSet')
  const receipt=await dataSet.saveRecord(view,id)
  assertCurrent()
  if(candidate)return {state:'confirmed',receipt,text,message:null}
  if(receipt.followUpError){
    if(reportUnconfirmed)return {state:'follow-up-failed',message:receipt.followUpError.message}
    throw new Error(`文件已确认保存，后续处理失败：${receipt.followUpError.message}`,{cause:receipt.followUpError})
  }
  return undefined
}
async function loadPageToolFileDataView(input:{pageId:string;fileName:ProjectBlueprintDomain.PageToolFileName;discardPending?:boolean;forceReload?:boolean}):Promise<DataView>{
  const workspace=ctx.currentEditor.value,scope=ctx.currentScopeKey()
  await loadBlueprintWorkspaceDataView()
  const page=workspace.project.findPageTool(input.pageId)
  if(!page)throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 文件 DataView 或页面身份不可用')
  const owner=ctx.ownerSession.lease
  if(!owner)throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 当前文件 owner 不可用')
  const assertLease=captureOwnerBundleOperation(owner)
  const view=currentPageFileView(input.pageId,input.fileName)
  const assertCurrent=()=>{assertLease();if(ctx.currentEditor.value!==workspace||ctx.currentScopeKey()!==scope||workspace.project.findPageTool(input.pageId)!==page)throw new Error('PAGE_TOOL_FILE_VIEW_STALE: 项目、页面或owner已切换')}
  const assertPageToolEditCurrent=()=>{assertCurrent();if(ctx.activePageId.value!==input.pageId||workspace.project.getActivePage()!==page)throw new Error('PAGE_TOOL_FILE_VIEW_STALE: 当前页面目标已切换')}
  const bindPageToolView=()=>page.bindFileDataView(input.fileName,view,{assertCurrent:assertPageToolEditCurrent,onChanged:()=>{assertPageToolEditCurrent();ctx.externalDataViewRevision.value++;workspace.notifyPageFileChanged(input.pageId,input.fileName)}})
  if(view.hasUnconfirmedSave&&view.queryContext['fileName']!==input.fileName)throw new Error('PAGE_TOOL_FILE_SAVE_UNKNOWN: 原文件提交仍待核验')
  if(view.dirtyTracking.hasPendingChanges()||view.hasEditingChanges()){
    const current=view.rows.find(row=>row['pageId']===input.pageId&&row['fileName']===input.fileName)
    if(!input.discardPending&&current){const id=view.getPkKey(current);if(id!==undefined)view.setCurrentRowById(id);bindPageToolView();return view}
    if(!input.discardPending)throw new Error('PAGE_TOOL_FILE_SAVE_PENDING: 当前页面 DataView 草稿目标不匹配')
    if(view.hasUnconfirmedSave)throw new Error('PAGE_TOOL_FILE_SAVE_UNKNOWN: 原提交须先核验，不能取消')
    view.discardPendingChanges()
  }
  view.queryContext={...view.queryContext,appId:ctx.projectId.value,pageId:input.pageId,fileName:input.fileName,versionId:''}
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
  const workspace=ctx.currentEditor.value,scope=ctx.currentScopeKey(),page=workspace.project.findPageTool(input.pageId)
  if(!page||workspace.project.getActivePage()!==page)throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: 活跃文件 DataView 或页面身份不匹配')
  const view=loadedPageFileView(input.pageId,input.fileName),row=view.currentRow,id=row&&view.getPkKey(row),edited=id===null||id===undefined?null:view.getEditingRow(id)??row
  if(!row||!edited||id===null||id===undefined||row['fileName']!==input.fileName||row['pageId']!==input.pageId||edited['text']!==input.text)throw new Error('PAGE_TOOL_FILE_VIEW_DRAFT: 标准字段更新没有写入目标 DataView')
  if(ctx.currentEditor.value!==workspace||ctx.currentScopeKey()!==scope||workspace.project.findPageTool(input.pageId)!==page||workspace.project.getActivePage()!==page)throw new Error('PAGE_TOOL_FILE_SAVE_STALE: 工作区或页面身份已变化')
  ctx.externalDataViewRevision.value++
}
async function completePendingMountedPageDelete():Promise<void>{
  const pending=ctx.pendingState.pendingMountedPageDelete
  if(!pending)return
  if(ctx.projectId.value!==pending.projectId)throw new Error('MOUNTED_PAGE_DELETE_SCOPE: 项目身份已切换')
  let blueprintDeleted=pending.stage==='files'
  try{
    const owner=await loadBlueprintWorkspaceDataView()
    if(ctx.pendingState.pendingMountedPageDelete!==pending||owner.projectId!==pending.projectId)throw new Error('MOUNTED_PAGE_DELETE_SCOPE: 原挂载删除目标已变化')
    const files=pageFileOperationScope(pending.pageId)
    let tree:ProjectBlueprintDomain.ProjectBlueprintTreeData
    if(pending.stage==='blueprint'){
      await preparePageToolFileDeletion(files)
      tree=await owner.removeLeafNode({nodeId:pending.nodeId,projectId:pending.projectId,parentNodeId:pending.parentNodeId,
        beforeStage:()=>assertPageToolFileDeletionReady(files)})
      pending.stage='files';blueprintDeleted=true
      files.assertCurrent()
      ctx.refreshBlueprintTreeProjection();ctx.externalDataViewRevision.value++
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
      ctx.project.closePageDesign(pending.pageId);ctx.project.markPageLoadedChanged(pending.pageId,false)
      ctx.bumpPageCache(pending.pageId,'__deleted')
    }
    if(ctx.selectedNode.value?.nodeId===pending.nodeId){ctx.project.selectNode(null);ctx.clearActivePageContext()}
    ctx.pendingState.pendingMountedPageDelete=undefined
    void ctx.syncRuntimeNavigationIfDefaultProject('蓝图节点已删除')
    ctx.addStatus(shared?`已解除挂载 ${pending.title}，其他节点仍引用该工具，剩余文件已保留`:`已删除 ${pending.title}`,'info')
  }catch(error){
    if(blueprintDeleted)throw new Error(`MOUNTED_PAGE_FILE_DELETE_PARTIAL: 蓝图节点已删除，文件清理待确认：${String(error)}`)
    throw error
  }
}
async function resumePendingPageBindingCreate():Promise<void>{
  const pending=ctx.pendingState.pendingPageBindingCreate
  if(!pending)return
  if(ctx.projectId.value!==pending.projectId||ctx.currentEditor.value.project.projectId!==pending.projectId)throw new Error('PAGE_BINDING_SCOPE: 项目身份已切换')
  const bundle=ctx.ownerSession.lease
  if(!bundle)throw new Error('PAGE_BINDING_SCOPE: 创建流程没有当前工作区租约')
  const assertLease=captureOwnerBundleOperation(bundle)
  if(pending.kind==='child'){
    const scope=ctx.currentScopeKey(),workspace=ctx.currentEditor.value,owner=await loadBlueprintWorkspaceDataView()
    const assertTarget=()=>{assertLease();if(ctx.currentScopeKey()!==scope||ctx.currentEditor.value!==workspace||ctx.projectId.value!==pending.projectId
      ||owner.projectId!==pending.projectId)throw new Error('PAGE_TOOL_CHILD_CREATE_STALE: 项目或父节点已切换')}
    assertTarget()
    if(pending.stage==='compensate'){
      await compensatePageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertLease();ctx.pendingState.pendingPageBindingCreate=undefined
      ctx.addStatus(`工具 ${pending.pageId} 子节点创建失败，未修改的默认文件已补偿清理`,'warning');return
    }
    if(pending.stage==='files'||!owner.hasPendingChildCreate)owner.preflightChildNode(pending.parentId,pending.childInput)
    if(pending.stage==='files'){
      try{await createPageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertTarget()}
      catch(error){
        assertLease()
        if(hasUnconfirmedPageFileViews(bundle.blueprint.dataSet))throw error
        pending.stage='compensate'
        try{await compensatePageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertLease();ctx.pendingState.pendingPageBindingCreate=undefined}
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
      try{await compensatePageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertLease();ctx.pendingState.pendingPageBindingCreate=undefined}
      catch(cleanupError){throw new Error(`PAGE_TOOL_CHILD_COMPENSATION_PENDING: ${String(error)}; ${String(cleanupError)}`)}
      throw error
    }
    pending.stage='done';ctx.pendingState.pendingPageBindingCreate=undefined
    ctx.refreshBlueprintTreeProjection();ctx.externalDataViewRevision.value++
    await ctx.syncRuntimeNavigationIfDefaultProject()
    assertLease()
    ctx.addStatus(`已在 ${owner.projectId} 项目下创建工具页面 ${pending.pageId}`,'info')
    return
  }
  // 新工作区接管同一操作对象，树可能尚未装载。只接收原结果，不重新绑定。
  if(pending.stage==='submitting')throw new Error('工具绑定正在提交，请等待原操作返回')
  if(pending.stage==='done'){
    assertLease()
    ctx.pendingState.pendingPageBindingCreate=undefined
    ctx.refreshBlueprintTreeProjection();ctx.notifyExternalDataViewChanged()
    return
  }
  if(pending.stage==='rejected'){
    const owner=bundle.blueprint
    assertLease()
    if(owner.projectId!==pending.projectId||owner.nodeId!==pending.nodeId)throw new Error('原绑定节点已变化，不能补偿')
    if(owner.dirty)owner.cancel()
    pending.stage='compensate'
  }
  if(pending.stage==='compensate'){
    await compensatePageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation)
    assertLease()
    ctx.pendingState.pendingPageBindingCreate=undefined
    ctx.addStatus(`工具 ${pending.pageId} 蓝图绑定失败，默认页面文件已按原补偿命令清理`,'warning')
    return
  }
  const scope=ctx.currentScopeKey(),workspace=ctx.currentEditor.value
  const verifying=pending.stage==='verify'
  const assertTarget=()=>{assertLease();if(ctx.currentScopeKey()!==scope||ctx.currentEditor.value!==workspace
    ||(!verifying&&ctx.selectedNode.value?.nodeId!==pending.nodeId))throw new Error('工具创建期间原项目或节点目标已切换')}
  assertTarget()
  if(pending.stage==='files'){
    try{await createPageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertTarget()}
    catch(error){
      assertLease()
      if(hasUnconfirmedPageFileViews(bundle.blueprint.dataSet))throw error
      pending.stage='compensate'
      try{await compensatePageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertLease();ctx.pendingState.pendingPageBindingCreate=undefined}
      catch(cleanupError){throw new Error(`PAGE_BINDING_COMPENSATION_PENDING: ${String(error)}; ${String(cleanupError)}`)}
      throw error
    }
    pending.stage='blueprint'
  }
  const owner=await loadBlueprintWorkspaceDataView();assertTarget()
  if(owner.projectId!==pending.projectId||owner.nodeId!==pending.nodeId)throw new Error('PAGE_BINDING_IDENTITY: 蓝图 DataView 目标身份不匹配')
  try{
    if(verifying){
      if(!owner.hasPendingPageBinding(pending.nodeId,pending.pageId))throw new Error('工具绑定缺少原提交记录，不能重新提交')
    }else{
      if(owner.dirty)throw new Error('蓝图 DataView 有待保存修改，请先完成保存或取消')
      const before=owner.nodeData()
      const navigation={...(before.navigation??{order:0}),title:pending.title,target:`cfg:${pending.pageId}`,icon:pending.icon
      }
      const next:BlueprintNodeFormData={...before,kind:'page',navigation}
      owner.preflightNodeData(next);owner.updateNodeData(next)
      ctx.blueprintDraftRevision.value++;ctx.externalDataViewRevision.value++
    }
    pending.stage='submitting'
    await owner.saveSelectedNode()
  }catch(error){
    // 先把回执状态留给原操作，只有仍持有租约的工作区可以撤销编辑或清理文件。
    pending.stage=owner.hasPendingPageBinding(pending.nodeId,pending.pageId)||verifying?'verify':'rejected'
    assertLease()
    if(pending.stage==='verify')throw error
    if(owner.dirty)owner.cancel()
    pending.stage='compensate'
    try{await compensatePageToolFiles(pageFileOperationScope(pending.pageId),pending.fileCreation);assertLease();ctx.pendingState.pendingPageBindingCreate=undefined}
    catch(cleanupError){throw new Error(`PAGE_BINDING_COMPENSATION_PENDING: ${String(error)}; ${String(cleanupError)}`)}
    throw error
  }
  pending.stage='done'
  assertLease()
  ctx.pendingState.pendingPageBindingCreate=undefined
  assertTarget()
  ctx.refreshBlueprintTreeProjection();ctx.notifyExternalDataViewChanged()
  if(ctx.isDefaultUserProjectScope())await ctx.syncRuntimeNavigationIfDefaultProject()
  assertLease()
  if(ctx.selectedNode.value?.nodeId!==pending.nodeId)return
  ctx.handlePathChange(`/${pending.pageId}`);ctx.bumpPageCache(pending.pageId,'__created')
  assertTarget()
  if(!ctx.setActivePageContext(pending.pageId))throw new Error('PAGE_BINDING_ACTIVE_PAGE: 新建工具未能绑定活动页面')
  ctx.addStatus(`工具 ${pending.pageId} 的导航绑定已通过 Base_NavigationInfo DataView 保存`,'success')
}
  return {
    currentPageFileView,
    loadedPageFileView,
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
  }
}

/** 用原页面与文件名核对历史恢复目标的待审状态。 */
type PageFileSaveTarget = Readonly<{
  /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */
  pageId: string;
  /** 在目标资源或版本内定位文件的名称。 */
  fileName: ProjectBlueprintDomain.PageToolFileName
}>
