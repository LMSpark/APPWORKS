/**
 * @module app:views/features/application/application-function-management/ui/page-design/use-page-design
 * 职责：项目蓝图页“页面设计”页签：AI 编辑提示词、工具预览/打开运行页、三文件交付发布与待定提交核验。
 * 边界：共享蓝图页的工作区状态；工具文件经文件 DataView 保存，发布指针只经蓝图 owner 的 VersionId 字段写回并回读；
 *   不自动保存，不替蓝图字段或场景定义提交。
 * AI用途：调整页面设计动作或交付发布 saga 时定位本模块。
 */
import { comparePageAiPublication } from '../blueprint-state/page-ai-publication-comparison'
import { createPageFileResourceTarget } from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import { computed, inject, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { getNavTree, resolveNavNodeRuntimeTarget, useNav, type RuntimeNavigationItem } from '@spark-appworks/spark-app'
import { assertRuntimeDataSetPlanViewDefaults, buildDataViewKey, ensureDataSetStaticInputTable, parseRuntimeDataSetPlanFile,
 type DataSet, type DataTable, type DataView } from '@spark-appworks/spark-data'
import * as ProjectModel from '@spark-appworks/spark-project-model'
import { captureComponentVersionCheck, SPARK_REGISTRY_KEY, validatePageScriptSyntax } from '@spark-appworks/spark-component'
import { toErrorMessage } from '@spark-appworks/spark-utils'
import { resolvePageToolCall } from '@/services/page-design/page-tool-call'
import { buildConfigPageNavigationPath, readConfigPageScenarioCall } from '@/platform-adapters/application-access/application-scope'
import { reloadAndSyncNavigation } from '@/platform-adapters/project/project-shell'
import {
  createPageToolPublicationManifest,
  createPageToolDatasetPublicationManifest,
  pendingPageToolPublication,
  withPageToolPublication,
  type PageToolPublication,
  type PageToolPublicationCall,
  type PageToolPublicationFileSource,
  type PageToolPublicationScenarioSource,
} from '@/platform-adapters/page-delivery/page-tool-publication'
import { lowcodeApi } from '@/platform-adapters/lowcode-http'
import { assembleLowcodeRuntimeDataSetPlan, assembleLowcodeRuntimeScenario, RuntimeDataSetPlanModelBindingChangedError } from '@/platform-adapters/data-space/runtime'
import {readRuntimeDataSetPlan,runtimePlanResourceTableNames} from '@/platform-adapters/data-space/runtime-data-set-plan-file'
import type { DevState } from '../blueprint-state/useDevState'
import { formatFileSnapshotName } from '@/platform-adapters/resources/repository/file-snapshot-name'
import { sha256 as digestOf } from '@/platform-adapters/sha256-shared'
import { useWorkingFileNotices } from './use-working-file-notices'
import { pageDeliveryTarget } from './node-target-resources'
const PAGE_DESIGN_PROMPT_ROW = 'page-design-prompt'
const DELIVERY_FILES = ProjectModel.PAGE_TOOL_FILE_NAMES
/** 预览请求：只在同一项目、节点、工具与运行实例下被预览页签接受。 */
export type DevPreviewRequest = Readonly<{
  /** 定位本次业务所属的应用，不能替代认证租户。 */ projectId: string
  /** 在应用蓝图中定位目标节点。 */ nodeId: string
  /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */ pageId: string
  /** 区分并行打开的运行实例。 */ runtimeId: string
  /** 区分同一工作区内多次请求的序号。 */ sequence: number
}>

export function usePageDesign(state: DevState) {
  const navigation = useNav()
  const componentRegistry = inject(SPARK_REGISTRY_KEY, undefined) ?? null
  const previewGuards = new Set<() => boolean>()
  const hasPendingPreview = (): boolean => [...previewGuards].some(guard => guard())
  function registerPreviewGuard(guard: () => boolean): () => void {
    previewGuards.add(guard)
    return () => {previewGuards.delete(guard)}
  }
  /** 预览中的业务修改或工具/场景写入待核验：页面离开与节点切换都须先处理。 */
  const hasPendingWork = (): boolean => state.hasPendingBlueprintWrite() || hasPendingPreview()

  const previewRequest = shallowRef<DevPreviewRequest>()
  let previewSequence = 0
  const pageDesignPromptView = shallowRef<DataView>()
  const pageDesignPromptRevision = ref(0)
  let pageDesignPromptDataSet: DataSet | undefined
  let pageDesignPromptTableName: string | undefined
  let pageDesignPromptTable: DataTable | undefined

  const actionScope = computed(() => {
    const runtime=state.blueprintPageRuntime.value,owner=state.blueprintWorkspaceDataView.value
    const nodeId=state.selectedNode.value?.nodeId
    if (!runtime?.isLoaded || runtime.destroyed || owner?.projectId !== state.projectId || !nodeId || owner.nodeId !== nodeId
      || typeof owner.dataSet.scenarioId !== 'string' || runtime.getDataSet(owner.dataSet.scenarioId) !== owner.dataSet) return undefined
    const key = owner.standardComponentBinding.dataViewKey
    if (!key || runtime.resolveView(key) !== owner.view) return undefined
    return {runtime,owner,projectId:state.projectId,key,nodeId,pageId:state.activePageId.value}
  })
  const actionScopeKey = computed(() => {
    const scope=actionScope.value
    return scope?`${scope.runtime.instanceId}:${scope.projectId}:${scope.nodeId}:${scope.pageId}:${scope.key}`:'page-design-unbound'
  })
  let disposed = false
  onScopeDispose(() => { disposed = true })
  const isCurrentScope = (captured:NonNullable<typeof actionScope.value>):boolean => {
    if (disposed) return false
    const current=actionScope.value
    return !!current&&current.runtime===captured.runtime&&current.owner===captured.owner&&current.projectId===captured.projectId
      &&current.key===captured.key&&current.nodeId===captured.nodeId&&current.pageId===captured.pageId
  }

  function releasePageDesignPromptTable():void {
    const dataSet=pageDesignPromptDataSet,tableName=pageDesignPromptTableName,table=pageDesignPromptTable,view=pageDesignPromptView.value
    if(dataSet&&!dataSet.destroyed&&tableName&&table&&view&&dataSet.getTable(tableName)===table
      &&dataSet.getView(tableName,'default')===view) dataSet.removeTable(tableName)
    pageDesignPromptDataSet=undefined
    pageDesignPromptTableName=undefined
    pageDesignPromptTable=undefined
    pageDesignPromptView.value=undefined
  }

  const pageDesignPromptScope = computed(() => {
    const scope = actionScope.value
    return scope?.pageId ? scope : undefined
  })

  watch(pageDesignPromptScope, (scope) => {
    releasePageDesignPromptTable()
    if (!scope) {
      pageDesignPromptRevision.value++
      return
    }
    const dataSet = scope.owner.dataSet
    const tableName=`PageDesignPromptInput${crypto.randomUUID().replaceAll('-','')}`
    if(dataSet.getTable(tableName))throw new Error('页面设计 AI 提示词临时表名称冲突')
    ensureDataSetStaticInputTable(dataSet, tableName, [
      { name: 'promptId', primary: true },
      { name: 'businessPrompt' },
    ])
    const table=dataSet.getTable(tableName)
    const view = dataSet.getView(tableName, 'default')
    if (!table||!view) throw new Error('页面设计 AI 提示词 DataView 未装配')
    pageDesignPromptDataSet = dataSet
    pageDesignPromptTableName=tableName
    pageDesignPromptTable=table
    pageDesignPromptView.value = view
    try {
      view.commitMode='staged'
      if (!view.rows.some(row => row['promptId'] === PAGE_DESIGN_PROMPT_ROW)) {
        view.appendRow({ promptId: PAGE_DESIGN_PROMPT_ROW, businessPrompt: '' })
      }
      view.setCurrentRowById(PAGE_DESIGN_PROMPT_ROW)
      const key = buildDataViewKey(tableName, 'default', dataSet.scenarioId)
      if (scope.runtime.resolveView(key) !== view) throw new Error('页面设计 AI 提示词 DataView 不属于当前运行时')
    } catch(error) {
      releasePageDesignPromptTable()
      throw error
    }
    pageDesignPromptRevision.value++
  }, { immediate: true, flush: 'sync' })
  onScopeDispose(releasePageDesignPromptTable)

  const pageDesignPromptViewKey = computed(() => {
    void pageDesignPromptRevision.value
    const scope = pageDesignPromptScope.value
    const view = pageDesignPromptView.value
    if (!scope || !view || pageDesignPromptDataSet !== scope.owner.dataSet) return ''
    const key = buildDataViewKey(view.tableName, view.viewId, scope.owner.dataSet.scenarioId)
    return scope.runtime.resolveView(key) === view ? key : ''
  })
  const pageDesignPromptScopeKey = computed(() => pageDesignPromptViewKey.value
    ? `${actionScopeKey.value}:${pageDesignPromptViewKey.value}` : 'page-design-prompt-unbound')
  function currentPageDesignPrompt(): string {
    const view = pageDesignPromptView.value
    if (!pageDesignPromptScope.value || !view || pageDesignPromptViewKey.value === '') return ''
    const row = view.currentRow
    const id = row && view.getPkKey(row)
    if (!row || id === null || id === undefined || view.fieldAccess(row, 'businessPrompt').read !== 'visible') return ''
    const value = view.getEditingRow(id)?.['businessPrompt'] ?? row['businessPrompt']
    return typeof value === 'string' ? value : ''
  }
  function notifyPageDesignPromptChanged(): void { pageDesignPromptRevision.value++ }

  useWorkingFileNotices(state, actionScope)

  const currentNavigationTarget = computed(() => {
    void state.externalDataViewRevision.value
    const owner = actionScope.value?.owner
    return owner ? pageDeliveryTarget(owner) : ''
  })
  const canPreviewCurrentPage = computed(() => Boolean(currentNavigationTarget.value))
  const previewActionLabel = computed(() => currentNavigationTarget.value.startsWith('vue:') ? '打开运行页面' : '预览页面')
  const activePageDescription = computed(() => {
    const scope = pageDesignPromptScope.value
    if (!scope) return ''
    const page = state.pageList.value.find(item => item.nodeId === scope.nodeId && item.pageId === scope.pageId && item.designSurface === 'config-files')
    return page?.effectiveDescription.trim() ?? ''
  })
  const canRunPageDesignAi = computed(() => {
    void pageDesignPromptRevision.value
    return Boolean(currentNavigationTarget.value.startsWith('cfg:') && state.activePageId.value && state.selectedNode.value?.nodeId && pageDesignPromptViewKey.value
      && (currentPageDesignPrompt().trim() || activePageDescription.value))
  })

  function openRuntimePage(scope: NonNullable<typeof actionScope.value>): void {
    const tree=getNavTree()
    if (tree?.projectId!==scope.projectId || !navigation) {
      state.addStatus('当前应用的运行导航身份不可用，无法打开目标页面', 'warning')
      return
    }
    if (!scope.owner.canRead('conid')) {
      state.addStatus('当前节点的数据空间身份不可读取，无法核对运行导航', 'warning')
      return
    }
    const matches:Array<{node:RuntimeNavigationItem; unavailable:boolean}>=[]
    const collect=(items:readonly RuntimeNavigationItem[], unavailable=false):void=>{
      for (const node of items) {
        const blocked=unavailable || node.disabled===true || node.hidden===true
        if (node.id===scope.nodeId) matches.push({node,unavailable:blocked})
        if (node.children) collect(node.children,blocked)
      }
    }
    collect(tree.items)
    const match=matches[0]
    if (!match || matches.length !== 1 || match.unavailable) {
      const warning = !match ? '当前应用的运行导航未返回所选节点'
        : matches.length !== 1 ? '当前应用的运行导航返回了重复的节点身份'
        : '所选运行节点或其上级已隐藏或停用'
      state.addStatus(warning, 'warning')
      return
    }
    const target=currentNavigationTarget.value
    const scenarioId=String(scope.owner.value('conid') ?? '').trim()
    const resource=target.startsWith('vue:') ? target.slice(4).replace(/^\/+/,'') : ''
    const matchesNative=resource!=='' && match.node.itemKind==='system-page' && match.node.path===`/${resource}`
    const toolPageId=ProjectModel.parseConfigToolPageId(target)
    let configPath: string | undefined
    if (toolPageId) {
      try {configPath = buildConfigPageNavigationPath(scope.nodeId, scenarioId, target)}
      catch (error) {state.addStatus(String(error), 'warning');return}
    }
    const matchesConfig=toolPageId!=='' && toolPageId===scope.pageId && match.node.itemKind==='page'
      && match.node.tool?.projectId===scope.projectId && match.node.tool.pageId===toolPageId
      && match.node.path===configPath
    if (!matchesNative && !matchesConfig) {
      state.addStatus('运行导航的页面类型、目标或路径与所选蓝图节点不一致', 'warning')
      return
    }
    if ((match.node.blueprintScenarioId ?? '')!==scenarioId) {
      state.addStatus('运行导航与所选蓝图节点的主数据空间不一致', 'warning')
      return
    }
    const resolved=resolveNavNodeRuntimeTarget(match.node)
    if (resolved.kind!=='route' || resolved.routeKind!=='page') {
      state.addStatus('运行导航目标不是可打开的页面', 'warning')
      return
    }
    navigation.navigateTo(match.node)
  }

  function switchToPreview(scope: NonNullable<typeof actionScope.value>): void {
    if (!canPreviewCurrentPage.value) return
    const target=currentNavigationTarget.value
    if (target.startsWith('vue:')) {openRuntimePage(scope);return}
    if (!scope.pageId || ProjectModel.parseConfigToolPageId(target)!==scope.pageId) {
      state.addStatus('当前节点的配置工具目标身份无效，无法预览', 'warning')
      return
    }
    previewRequest.value={projectId:scope.projectId,nodeId:scope.nodeId,pageId:scope.pageId,
      runtimeId:scope.runtime.instanceId,sequence:++previewSequence}
  }

  async function runPageDesignAiFor(captured:NonNullable<typeof actionScope.value>):Promise<void> {
    if (!isCurrentScope(captured)||!canRunPageDesignAi.value||!pageDeliveryTarget(captured.owner).startsWith('cfg:')) return
    const description = currentPageDesignPrompt().trim() || activePageDescription.value
    if(!description||!isCurrentScope(captured))return
    const revision = pageDesignPromptRevision.value
    const isRequestCurrent = () => isCurrentScope(captured) && pageDeliveryTarget(captured.owner).startsWith('cfg:') && revision === pageDesignPromptRevision.value
      && !!pageDesignPromptViewKey.value && description === (currentPageDesignPrompt().trim() || activePageDescription.value)
    await state.runPageDesignAi({ description }, isRequestCurrent)
  }

  /** 待定提交核验：只在原文件/命令回执未知时出现，沿工作区原 attempt 核验，不重复写入。 */
  let recoverPublication: (() => Promise<void>) | undefined
  const delivering = ref(false)
  function publicationOwner(target: Pick<NonNullable<typeof actionScope.value>, 'projectId' | 'nodeId'>): readonly string[] {
    const session = lowcodeApi.session.get()
    if (!session?.identity.userId || !session.enterprise.shortName) throw new Error('发布需要当前登录身份和企业标识')
    return [JSON.stringify([session.enterprise.id, session.identity.enterpriseId]), session.enterprise.shortName,
      session.identity.userId, target.projectId, target.nodeId]
  }
  const pendingPublication = computed(() => {
    void state.externalDataViewRevision.value
    const target = actionScope.value
    if (!target?.pageId) return undefined
    try {return pendingPageToolPublication(publicationOwner(target))} catch {return undefined}
  })
  const canVerifyPendingWrites = computed(() => {
    void state.externalDataViewRevision.value
    void state.projectRevision.value
    return (state.hasUnconfirmedBlueprintWrite() || pendingPublication.value !== undefined)
      && !delivering.value && !state.allSaving.value && !state.pageIoBusy.value && !state.blueprintSaving.value
  })
  const saveJournal = computed(() => state.blueprintWorkspaceDataView.value?.dataSet.saveJournal)
  const verifyOriginalPublication = computed(() => {
    const action = saveJournal.value?.currentRecoverableAction
    return pendingPublication.value !== undefined && (action === undefined || action === 'none')
  })
  const pendingWriteActionLabel = computed(() => {
    const action=saveJournal.value?.currentRecoverableAction
    if (verifyOriginalPublication.value && pendingPublication.value === 'invalid') return '核验发布恢复记录'
    if (verifyOriginalPublication.value) return pendingPublication.value === 'pointer' ? '核验原发布指针' : '核验原发布快照'
    return action==='verify-original-receipt'?'核验原保存回执'
      :action==='continue-phase'?'继续原保存阶段':'核验待定提交'
  })
  function verifyPendingWrites(): void {
    const target = actionScope.value
    if (target && pendingPublication.value === 'snapshots' && verifyOriginalPublication.value && !recoverPublication) {
      void saveDelivery(target, true)
      return
    }
    if (hasPendingPreview()) {
      state.addStatus('预览页面仍有未保存业务数据或待核验写入，请在预览中处理；页面设计不会代替业务提交', 'warning')
      return
    }
    if (recoverPublication) void recoverPublication()
    else {
      const recoveryTarget = actionScope.value
      if (recoveryTarget && verifyOriginalPublication.value) void saveDelivery(recoveryTarget, true)
      else void state.verifyUnconfirmedBlueprintWrites()
    }
  }

  const canSaveDelivery = computed(() => {
    void state.externalDataViewRevision.value
    const owner=actionScope.value?.owner
    return pendingPublication.value !== 'invalid' && !state.pageDesignAiRunning.value && !!owner && !!actionScope.value.pageId && !state.hasUnresolvedPageAiFiles(actionScope.value.pageId) && currentNavigationTarget.value.startsWith('cfg:') && owner.canRead('VersionId') && owner.canWrite('VersionId')
  })

  /** 四文件交付：工具、pagedata与发布说明均经原 DataView owner 生成不可覆盖快照，再切换 VersionId。 */
  async function saveDelivery(captured:NonNullable<typeof actionScope.value>, verifyOnly = false): Promise<void> {
    if (!isCurrentScope(captured) || delivering.value) return
    delivering.value = true
    try {
      const scope = lowcodeApi.readRequestScope().token
      const review = verifyOnly ? undefined : state.capturePageAiDecisions(captured.nodeId, captured.pageId)
      await withPageToolPublication(publicationOwner(captured), async journal => {
        if (!isCurrentScope(captured)) throw new Error('发布面板已离开或交付目标已变化')
        if (scope !== lowcodeApi.readRequestScope().token) throw new Error('发布请求所属会话已变化')
        await publish(captured, journal, review)
      })
    } catch (error) {
      state.addStatus(`发布未完成：${String(error)}`, 'error')
    } finally {
      delivering.value = false
      state.notifyExternalDataViewChanged()
    }
  }

  async function publish(captured:NonNullable<typeof actionScope.value>, journal:PageToolPublication, review: ReturnType<DevState['capturePageAiDecisions']> | undefined): Promise<void> {
    const verifyOnly = review === undefined
    const {owner:current,runtime,nodeId,pageId,projectId}=captured
    if (!pageId) {state.addStatus('交付工具身份必须与当前项目及页面一致', 'error'); return}
    if (!verifyOnly && (state.pageDesignAiRunning.value || state.hasUnresolvedPageAiFiles(pageId))) {
      state.addStatus('请先完成页面 AI 编辑和文件审查', 'warning')
      return
    }
    if (!verifyOnly && !canSaveDelivery.value) {state.addStatus('发布交付要求节点种类支持配置页，当前 DataView 可读 NavigationUrl、VersionId 且允许写 VersionId', 'warning'); return}
    if (!verifyOnly && (current.dirty || current.hasUnconfirmedSave)) {state.addStatus('请先保存或取消当前节点字段修改，再提交发布文件', 'warning'); return}
    const scopeToken = lowcodeApi.readRequestScope().token
    const originalNavigationUrl = String(current.value('NavigationUrl') ?? '')
    const mainScenarioId = String(current.value('conid') ?? '').trim()
    const originalVersionId = String(current.value('VersionId') ?? '')
    let expectedVersionId = originalVersionId
    const fileViews=new Map<ProjectModel.PageToolFileName, {view:DataView; assertQuery:()=>void; assertFile:()=>void}>()
    const written: string[] = []
    const confirmed: string[] = []
    const attemptedSnapshots: string[] = []
    const attemptedReferences: string[] = []
    const readFileText=(fileName:ProjectModel.PageToolFileName):string=>{
      const file=fileViews.get(fileName)
      if(!file)throw new Error(`${fileName} 缺少本次交付的文件视图`)
      const {view}=file
      try {
        file.assertQuery()
        if(state.pageToolFileDataViewState(pageId,fileName).view!==view)throw new Error('文件视图已更换')
      } catch(cause) {throw new Error(`${fileName} 原查询已变化，请重新核对发布文件`,{cause})}
      const row=view.currentRow
      if(!row || view.destroyed || view.loadingError)throw new Error(`${fileName} 工作文件不可读，不能发布`)
      if (view.dirtyTracking.hasPendingChanges() || view.hasEditingChanges()) throw new Error(`${fileName} 存在未保存的文件 DataView 修改，不能发布`)
      file.assertFile()
      const id=view.getPkKey(row)
      if(id===undefined)throw new Error(`${fileName} 文件 DataView 身份或文本无效`)
      const edited=view.getEditingRow(id)??row
      if(row['pageId']!==pageId||row['fileName']!==fileName||typeof edited['text']!=='string')throw new Error(`${fileName} 文件 DataView 身份或文本无效`)

      if(view.hasUnconfirmedSave)throw new Error(`${fileName} 的文件 DataView 提交回执仍待核验，不能发布`)
      return edited['text']
    }
    const assertTarget = (allowOnlyOwnedVersionPatch = false) => {
      const targetMismatches=[
        !isCurrentScope(captured)?'scope':undefined,
        state.blueprintPageRuntime.value!==runtime?'runtime':undefined,
        state.blueprintWorkspaceDataView.value!==current?'owner':undefined,
        lowcodeApi.readRequestScope().token!==scopeToken?'token':undefined,
        current.projectId!==projectId?'project':undefined,
        current.nodeId!==nodeId?'node':undefined,
      ].filter((field):field is string=>field!==undefined)
      if (targetMismatches.length>0) throw new Error(`交付目标已切换(${targetMismatches.join(',')})，后续交付已停止`)
      if (current.isBusy || current.view.loadingError) throw new Error('交付蓝图 DataView 查询状态已改变，后续交付已停止')
      if (!current.canRead('NavigationUrl') || !current.canRead('conid') || !current.canRead('VersionId') || (!verifyOnly && !current.canWrite('VersionId'))) {
        throw new Error('交付期间正式 DataView 字段权限已改变，后续交付已停止')
      }
      const row = current.row, rowKey = row ? current.view.getPkKey(row) : undefined
      if (!verifyOnly && !pageDeliveryTarget(current).startsWith('cfg:')) throw new Error('节点种类或目标不再支持配置页交付')
      if (!row || rowKey === undefined) throw new Error('交付 DataView 当前行已丢失，后续交付已停止')
      const identityMismatches=[
        row['rowid']!==nodeId?'nodeId':undefined,
        row['SysId']!==projectId?'projectId':undefined,
        String(current.value('NavigationUrl')??'')!==originalNavigationUrl?'NavigationUrl':undefined,
        String(current.value('conid')??'').trim()!==mainScenarioId?'conid':undefined,
        String(current.value('VersionId')??'')!==expectedVersionId?'VersionId':undefined,
      ].filter((field):field is string=>field!==undefined)
      if(identityMismatches.length>0)throw new Error(`交付 DataView 发布身份已改变(${identityMismatches.join(',')})，后续交付已停止`)
      if (verifyOnly) return
      const patch = current.view.getEditingPatch(rowKey)
      const changedFields = Object.keys(patch ?? {})
      const tracking = current.view.dirtyTracking
      const submittedRowIds = current.view.rows.map(candidate => current.view.getPkKey(candidate))
        .filter((key): key is string | number => key !== undefined
          && (current.view.hasEditingChanges(key) || current.view.dirtyTracking.hasPendingChanges(key)))
      if (current.hasUnconfirmedSave || current.hasPendingBlueprintCommand
        || tracking.isPendingCreate(rowKey) || tracking.pendingDeleteIds.has(rowKey)) {
        throw new Error('交付 DataView 保存或命令状态已改变，后续交付已停止')
      }
      if (allowOnlyOwnedVersionPatch) {
        const diff = current.view.getDirtyChanges(rowKey)
        const staged = tracking.hasPendingChanges(rowKey)
        const isOwnedPatch = !staged && changedFields.length === 1 && patch?.['VersionId'] === expectedVersionId
        const isOwnedStage = staged && changedFields.length === 0 && Object.keys(diff).length === 1
          && String(diff['VersionId']?.from ?? '') === originalVersionId && diff['VersionId']?.to === expectedVersionId
        if (submittedRowIds.length !== 1 || submittedRowIds[0] !== rowKey || (!isOwnedPatch && !isOwnedStage)) {
          throw new Error(`交付期间 DataView 出现其他未保存修改(staged=${staged},ownedPatch=${isOwnedPatch},ownedStage=${isOwnedStage},fields=${changedFields.join(',')||'-'},rows=${submittedRowIds.join(',')||'-'})，后续交付已停止`)
        }
      } else if (current.dirty || changedFields.length > 0) {
        throw new Error(`交付期间 DataView 出现未保存修改(owner=${current.dirty},fields=${changedFields.join(',')||'-'},rows=${submittedRowIds.join(',')||'-'})，后续交付已停止`)
      }
    }
    let comparisons: ReturnType<typeof comparePageAiPublication> = []
    let handoff = '仅核原指针，未复核调用清单'
    const finishPublication = async (result: 'published' | 'verified' | 'unchanged') => {
      assertTarget()
      const readbackVersions = String(current.value('VersionId') ?? '').trim()
      const readback = ProjectModel.parsePageToolPublicationVersions(readbackVersions)
      if (ProjectModel.encodePageToolPublicationVersions(readback) !== expectedVersionId) {
        throw new Error('四文件发布指针回读不一致')
      }
      recoverPublication = undefined
      confirmed.push(...written)
      journal.finish()
      try {state.refreshBlueprintTreeProjection()} catch (error) {
        state.addStatus(`发布已确认，蓝图树刷新失败：${String(error)}`, 'warning')
      }
      state.addStatus(`${publicationOutcome[result]} · 应用 ${projectId} · 节点 ${nodeId} · 页面 ${pageId} · 版本 ${readbackVersions} · ${handoff} · 企业启用及运行消费待核验`, 'success')
      if (comparisons.length) state.addStatus(comparisons.map(item => item.text).join('\n'), comparisons.some(item => item.changed) ? 'warning' : 'info')
      try {await reloadAndSyncNavigation()} catch (error) {
        state.addStatus(`发布已确认，运行菜单刷新失败：${String(error)}`, 'warning')
      }
    }
    try {
      const call = await digestOf(JSON.stringify([pageId, originalNavigationUrl, mainScenarioId]))
      assertTarget()
      if (lowcodeApi.readRequestScope().headers['X-AppId'] !== projectId || pageId.trim() !== pageId
        || pageId === '.' || pageId === '..' || /[\\/%\u0000-\u001f\u007f?#]/.test(pageId)
        || ProjectModel.parseConfigToolPageId(originalNavigationUrl) !== pageId) throw new Error('交付工具与主空间身份必须可核验')
      const declaredScenarios = readConfigPageScenarioCall(originalNavigationUrl, mainScenarioId).scenarioIds
      const loadScenarioFile = async (scenarioId: string) => {
        if (!declaredScenarios.includes(scenarioId)) throw new Error('原发布引用的场景不属于当前工具调用')
        const dataSet = await state.editor.loadScenarioDefinitions({scenarioId})
        assertTarget()
        const fileView = dataSet.getView('DataViewDefinition')
        if (!fileView || fileView.destroyed || fileView.queryContext['dataSpaceId'] !== scenarioId) {
          throw new Error(`场景 ${scenarioId} 的正式 pagedata DataView 无效`)
        }
        return {dataSet, fileView}
      }
      const verifySnapshots = async (draft?: Readonly<{digest: string; baseline: string}>) => {
        const verified = await journal.verifyPendingSnapshots({call, assertTarget, ...(draft ? {draft} : {}),
          resolveFileView: name => name === 'publication-manifest.json' ? state.getPagePublicationManifestDataView(pageId)
            : state.getPageToolFileDataView(pageId, name),
          resolveScenarioView: async scenarioId => (await loadScenarioFile(scenarioId)).fileView,
        })
        if (verified.files) state.addStatus('原工具快照已核验，请另行发起当前工作稿发布', 'success')
        if (verified.scenarios) state.addStatus('原场景快照已核验，请另行发起当前工作稿发布', 'success')
        return verified.files + verified.scenarios > 0
      }
      // 原保存已有回执时只读回指针。缺回执由原日志拒绝，不用工作稿或当前行推断。
      const pointer = journal.confirmedPointer(call)
      if (pointer !== undefined) {
        expectedVersionId = pointer
        await current.rereadSelectedNode()
        await finishPublication('verified')
        return
      }
      if (verifyOnly) {
        if (!await verifySnapshots()) state.addStatus('当前工具没有待核验的原发布快照', 'warning')
        return
      }
      const decisions = await review.read()
      assertTarget()
      // 保存回读可能替换工作行。每次交接均以当次查询、正式文件键和字段可见性为准。
      const captureWorkingFile = (view: DataView, fileName: ProjectModel.PageToolFileName | 'publication-manifest.json') => {
        const original = view.currentRow
        if (!original) throw new Error(`${fileName} 文件 DataView 缺少工作行`)
        const target = createPageFileResourceTarget({appId:projectId,pageId,fileName})
        const assertFile = () => {
          if (['fileKey','pageId','fileName','versionId','text'].some(field => view.fieldAccess(original,field).read !== 'visible')) {
            throw new Error(`PAGE_TOOL_FILE_FIELD_HIDDEN: ${fileName} 工作文件身份或正文不可读，不能发布`)
          }
          if (view.currentRow !== original || original['fileKey'] !== target.key || original['versionId'] !== ''
            || original['pageId'] !== pageId || original['fileName'] !== fileName || typeof original['text'] !== 'string') {
            throw new Error(`${fileName} 工作文件或版本已改变，不能发布`)
          }
          return original
        }
        return assertFile
      }
      await Promise.all(DELIVERY_FILES.map(async fileName=>{
        const view=await state.loadPageToolFileDataView({pageId,fileName})
        fileViews.set(fileName,{view,assertQuery:view.captureReadResult(),assertFile:captureWorkingFile(view,fileName)})
      }))
      assertTarget()
      const texts = new Map(DELIVERY_FILES.map(name=>[name,readFileText(name)]))
      const tool = new ProjectModel.PageTool({pageId})
      for (const [fileName, text] of texts) tool.hydrateFileText(fileName, text)
      tool.markLoaded()
      const callDefinition = resolvePageToolCall(tool, originalNavigationUrl, {mainScenarioId})
      const knownWorkingSources = new Map(callDefinition.scenarioIds.flatMap(scenarioId => {
        const file = state.editor.getScenarioViews(scenarioId)
        return file ? [[scenarioId, file.savedText] as const] : []
      }))
      const datasetSources = await Promise.all(callDefinition.scenarioIds.map(async scenarioId => {
        const text=await readRuntimeDataSetPlan({scenarioId,dataSet:current.dataSet,assertCurrent:()=>assertTarget()})
        assertTarget()
        if (text === null) return null
        const plan = parseRuntimeDataSetPlanFile(text, scenarioId)
        return {scenarioId, text, plan, sourceRevision: plan.contentHash}
      }))
      if (datasetSources.some(Boolean) && datasetSources.some(source => source === null)) {
        throw new Error('PAGE_PUBLICATION_DATASET_INCOMPLETE: 同一次页面调用的场景必须统一使用独立 Dataset Plan')
      }
      const useDatasetPublication = datasetSources.every(Boolean)
      const scenarioSources = useDatasetPublication ? [] : await Promise.all(callDefinition.scenarioIds.map(async scenarioId => {
        const {dataSet, fileView} = await loadScenarioFile(scenarioId)
        if (!state.editor.getScenarioViews(scenarioId)) await fileView.refresh()
        assertTarget()
        const source = await fileView.previewSource()
        assertTarget()
        const definitionViews = Object.values(dataSet.tables).flatMap(table => table.viewList)
        const file = state.editor.getScenarioViews(scenarioId)
        if (file?.isDirty || definitionViews.some(view => view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())) {
          throw new Error(`场景 ${scenarioId} 有未保存或未确认的 pagedata 修改`)
        }
        if (source.content === null && !file?.isPersisted) {
          throw new Error(`SCENARIO_VIEW_FILE_MISSING: 场景 ${scenarioId} 缺少 pagedata 文件，请先创建并保存`)
        }
        if (source.content === null || source.version === null) {
          throw new Error(`SCENARIO_VIEW_CONFLICT: 场景 ${scenarioId} 本地与远端的 pagedata 文件状态不一致，请重新加载核对`)
        }
        return {
          scenarioId, fileView, text: source.content, sourceRevision: String(source.version),
        }
      }))
      const digest = await digestOf(JSON.stringify({
        files: [...texts],
        ...(useDatasetPublication
          ? {dataset: datasetSources.map(source => source && [source.scenarioId, source.sourceRevision, source.text])}
          : {pagedata: scenarioSources.map(source => [source.scenarioId, source.sourceRevision, source.text])}),
      }))
      assertTarget()
      if (await verifySnapshots({digest, baseline: originalVersionId})) return
      const assertKnownSource = (scenarioId: string, content: string | null) => {
        const known = knownWorkingSources.get(scenarioId)
        if (known !== undefined && known !== content) {
          throw new Error(`场景 ${scenarioId} 的工作来源在发布期间已保存变更`)
        }
      }
      for (const source of scenarioSources) assertKnownSource(source.scenarioId, source.text)
      const intent = journal.open(call, digest, originalVersionId)
      const originalModelBindings = intent.datasetModelBindings
      if (originalModelBindings && (!useDatasetPublication || Object.keys(originalModelBindings).length !== callDefinition.scenarioIds.length
        || callDefinition.scenarioIds.some(scenarioId => !Object.hasOwn(originalModelBindings, scenarioId)))) {
        throw new Error('原发布的正式模型绑定与本次场景清单不一致')
      }
      // 保留已经写入快照的旧意图字节，新意图从正式装配捕获模型绑定。
      const captureModelBindings = useDatasetPublication && callDefinition.scenarioIds.length > 0
        && !originalModelBindings && Object.keys(intent.snapshots).length === 0
      const planWorkingSources = new Map<string, Readonly<{fileView: DataView; content: string | null}>>()
      const assertComponentVersions = captureComponentVersionCheck(tool.rule.children, componentRegistry, 'standard')
      const assertNewPublicationReady = () => {
        review.assertCurrent()
        assertComponentVersions()
        for (const [fileName, text] of texts) {
          if (readFileText(fileName) !== text) throw new Error(`${fileName} 交付期间 DataView 已修改，未更新发布引用`)
        }
        if (state.pageDesignAiRunning.value || state.hasUnresolvedPageAiFiles(pageId)) {
          throw new Error('请先完成页面 AI 编辑和文件审查')
        }
      }
      const assertPublicationDraftsSettled = () => {
        assertNewPublicationReady()
        for (const scenarioId of callDefinition.scenarioIds) {
          const dataSet = state.editor.getScenarioDefinitions(scenarioId)
          const baseline = knownWorkingSources.get(scenarioId)
          const file = state.editor.getScenarioViews(scenarioId)
          if (baseline !== undefined && file?.savedText !== baseline) {
            throw new Error(`场景 ${scenarioId} 的工作来源在发布期间已保存变更`)
          }
          const active = dataSet && Object.values(dataSet.tables).some(table => table.viewList.some(view =>
            view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()))
          if (file?.isDirty || active) throw new Error(`场景 ${scenarioId} 有未保存或未确认的 pagedata 修改`)
        }
      }
      const assertCapturedFiles = () => {
        assertTarget()
        assertPublicationDraftsSettled()
      }
      const assertPlanViewDefaults = (assembledRuntime?: ProjectModel.PageRuntime) => {
        if (!useDatasetPublication) return
        for (const scenarioId of callDefinition.scenarioIds) {
          const working = state.editor.getScenarioViews(scenarioId)?.savedText ?? planWorkingSources.get(scenarioId)?.content ?? undefined
          const resourceTableNames = runtimePlanResourceTableNames(scenarioId)
          if (resourceTableNames.length && working === undefined) throw new Error(`场景 ${scenarioId} 缺少工作资源定义`)
          if (working === undefined) continue
          const scenarioConfig = new ProjectModel.ScenarioViewConfig(scenarioId, working).toJSON()
          const source = datasetSources.find(candidate => candidate?.scenarioId === scenarioId)
          const runtimeDataSet = assembledRuntime?.getDataSet(scenarioId)
          if (assembledRuntime && !runtimeDataSet) throw new Error(`场景 ${scenarioId} 缺少本次正式装配结果`)
          assertRuntimeDataSetPlanViewDefaults({scenarioId, scenarioConfig, resourceTableNames,
            ...(source ? {plan: source.plan} : {}),
            ...(runtimeDataSet ? {runtimeDataSet} : {})})
        }
      }
      const verifyDatasetSources = async (): Promise<void> => {
        await Promise.all(datasetSources.map(async source => {
          if (!source) return
          const text = await readRuntimeDataSetPlan({
            scenarioId:source.scenarioId, dataSet:current.dataSet, assertCurrent:() => assertTarget(),
          })
          assertTarget()
          if (text !== source.text) throw new Error(`场景 ${source.scenarioId} 的 Dataset Plan 来源已变化`)
        }))
      }
      const verifyPlanWorkingSources = async (): Promise<void> => {
        await Promise.all([...planWorkingSources].map(async ([scenarioId, source]) => {
          const currentSource = await source.fileView.previewSource()
          assertTarget()
          if (currentSource.content !== source.content) throw new Error(`场景 ${scenarioId} 的工作来源在发布期间已保存变更`)
        }))
      }
      const verifyWorkingSources = async (): Promise<void> => {
        await Promise.all([
          ...DELIVERY_FILES.map(async fileName => {
            const view = fileViews.get(fileName)?.view
            if (!view) throw new Error(`${fileName} 缺少本次交付的文件视图`)
            const source = await view.previewSource()
            assertTarget()
            if (source.content !== texts.get(fileName)) throw new Error(`FILE_RESOURCE_SOURCE_CONFLICT: ${fileName} 的工作来源已变化`)
          }),
          ...scenarioSources.map(async source => {
            const currentSource = await source.fileView.previewSource()
            assertTarget()
            if (currentSource.content !== source.text || String(currentSource.version) !== source.sourceRevision) {
              throw new Error(`SCENARIO_VIEW_CONFLICT: 场景 ${source.scenarioId} 的工作来源已变化`)
            }
          }),
          verifyDatasetSources(),
          verifyPlanWorkingSources(),
        ])
      }
      let validated = false
      // 原快照可以继续核验。新增写入要先用本次捕获的来源完成运行时绑定校验。
      async function validateNewPublication(): Promise<void> {
        assertCapturedFiles()
        if (!validated && useDatasetPublication) {
          await Promise.all(callDefinition.scenarioIds.map(async scenarioId => {
            const {fileView} = await loadScenarioFile(scenarioId)
            const {content} = await fileView.previewSource()
            assertTarget()
            assertKnownSource(scenarioId, content)
            planWorkingSources.set(scenarioId, {fileView, content})
          }))
          assertCapturedFiles()
        }
        assertPlanViewDefaults()
        if (validated) return
        const scriptText = texts.get('script.js')
        if (scriptText === undefined) throw new Error('交付脚本文本缺失')
        try {
          validatePageScriptSyntax(scriptText)
        } catch (cause: unknown) {
          throw new Error(`工具 ${pageId} 的 script.js 无法编译：${toErrorMessage(cause)}`, {cause})
        }
        const modelBindings = new Map<string, string>()
        const validationRuntime = new ProjectModel.PageRuntime({
          tool,
          scenarioIds: callDefinition.scenarioIds,
          ...(mainScenarioId ? {mainScenarioId} : {}),
          ...(callDefinition.scenarioInputs ? {scenarioInputs: callDefinition.scenarioInputs} : {}),
          loadScenario: async scenarioId => {
            const command = {projectId, scenarioId, assertCurrent: () => assertTarget()}
            if (useDatasetPublication) {
              const source = datasetSources.find(candidate => candidate?.scenarioId === scenarioId)
              if (!source) throw new Error(`缺少场景 ${scenarioId} 的发布 Dataset Plan`)
              return assembleLowcodeRuntimeDataSetPlan({...command, text: source.text,
                ...(captureModelBindings ? {modelBinding: {version: 2, capture: (sha256: string) => {modelBindings.set(scenarioId, sha256)}}} : {})})
            }
            const source = scenarioSources.find(candidate => candidate.scenarioId === scenarioId)
            if (!source) throw new Error(`缺少场景 ${scenarioId} 的发布 pagedata`)
            return assembleLowcodeRuntimeScenario({...command, config: new ProjectModel.ScenarioViewConfig(scenarioId, source.text)})
          },
        })
        try {
          await validationRuntime.load()
          assertTarget()
          assertPlanViewDefaults(validationRuntime)
          validationRuntime.materialize()
        } finally {
          validationRuntime.dispose()
        }
        assertCapturedFiles()
        assertPlanViewDefaults()
        await verifyWorkingSources()
        assertCapturedFiles()
        assertPlanViewDefaults()
        if (captureModelBindings) {
          if (modelBindings.size !== callDefinition.scenarioIds.length) throw new Error('发布预检未收到完整的正式模型绑定')
          intent.datasetModelBindings = Object.fromEntries(modelBindings)
          intent.datasetModelBindingVersion = 2
          if (intent.callProof) intent.datasetPlanSnapshot = true
        }
        validated = true
      }
      async function verifyDatasetModelBindings(): Promise<void> {
        const expected = intent.datasetModelBindings
        if (!expected) return
        const version = intent.datasetModelBindingVersion
        try {
          await Promise.all(datasetSources.map(async source => {
            const expectedSha256 = source && Object.hasOwn(expected, source.scenarioId) ? expected[source.scenarioId] : undefined
            if (!source || expectedSha256 === undefined) throw new Error('原发布模型绑定未覆盖当前 Dataset Plan')
            const verified = await assembleLowcodeRuntimeDataSetPlan({projectId, scenarioId: source.scenarioId, text: source.text,
              assertCurrent: () => assertTarget(), modelBinding: {expectedSha256, ...(version === undefined ? {} : {version})}})
            verified.destroy()
          }))
        } catch (cause) {
          // 到这里原快照均已确认，发布指针尚未提交。保留已写版本并允许新的发布捕获。
          if (cause instanceof RuntimeDataSetPlanModelBindingChangedError) {
            assertTarget()
            journal.finish()
          }
          throw cause
        }
      }
      let versions = ProjectModel.parsePageToolPublicationVersions(expectedVersionId.trim())
      const fileSources: PageToolPublicationFileSource[] = []
      for (const fileName of DELIVERY_FILES) {
        assertTarget()
        const text = texts.get(fileName)
        if (text === undefined) throw new Error('交付文本缺失')
        const fileView=fileViews.get(fileName)?.view
        if(!fileView)throw new Error(`${fileName} 缺少本次交付的文件视图`)
        if(readFileText(fileName)!==text)throw new Error(`${fileName} 交付期间 DataView 已修改`)
        if (!intent.snapshots[fileName]) await validateNewPublication()
        const version = await journal.snapshot({intent, fileView, fileName, text, assertTarget: () => {
          assertTarget()
          if (!intent.snapshots[fileName]) assertNewPublicationReady()
          if (readFileText(fileName) !== text) throw new Error(`${fileName} 交付期间 DataView 已修改`)
        },
          onAttempt: name => attemptedSnapshots.push(name)})
        assertTarget()
        written.push(formatFileSnapshotName(version,fileName))
        fileSources.push({fileName, version, text})
        if (readFileText(fileName)!==text) throw new Error(`${fileName} 上传期间 DataView 已修改，未更新发布引用`)
        versions = Object.freeze({ ...versions, [ProjectModel.pageToolPublicationVersionKey(fileName)]: version })
      }
      const pagedataSources: PageToolPublicationScenarioSource[] = []
      if (!useDatasetPublication) {
        for (const source of scenarioSources) {
          assertTarget()
          if (!intent.scenarioSnapshots[source.scenarioId]) await validateNewPublication()
          const snapshot = await journal.scenarioSnapshot({
            intent, scenarioId: source.scenarioId, fileView: source.fileView, text: source.text,
            sourceRevision: source.sourceRevision, assertTarget: () => {
              assertTarget()
              if (!intent.scenarioSnapshots[source.scenarioId]) assertNewPublicationReady()
            },
            onAttempt: name => attemptedSnapshots.push(`${source.scenarioId}/${name}`),
          })
          pagedataSources.push(snapshot)
          written.push(`${source.scenarioId}/${formatFileSnapshotName(snapshot.version,'pagedata.json')}`)
        }
      }
      const callProof: PageToolPublicationCall | undefined = intent.callProof ? {
        version: 1, projectId, nodeId, mainScenarioId: mainScenarioId || null,
        navigationSha256: await digestOf(originalNavigationUrl),
      } : undefined
      const manifestSource = {pageId, files: fileSources, ...(callProof === undefined ? {} : {call: callProof})}
      assertCapturedFiles()
      const manifest = useDatasetPublication
        ? await createPageToolDatasetPublicationManifest({
          ...manifestSource,
          ...(intent.datasetPlanSnapshot ? {snapshotPlan: true} : {}),
          dataset: datasetSources.flatMap(source => {
            if (source === null) return []
            const modelBindingSha256 = intent.datasetModelBindings?.[source.scenarioId]
            const modelBindingVersion = intent.datasetModelBindingVersion
            return [{...source, ...(modelBindingSha256 === undefined ? {} : {modelBindingSha256}),
              ...(modelBindingVersion === undefined ? {} : {modelBindingVersion})}]
          }),
        })
        : await createPageToolPublicationManifest({...manifestSource, pagedata: pagedataSources})
      handoff = callProof
        ? `主场景 ${callProof.mainScenarioId ?? '未指定'} · 调用场景 ${declaredScenarios.join('、') || '无'} · 节点调用 SHA-256 ${callProof.navigationSha256}`
        : '清单缺少节点调用证明'
      const manifestText = `${JSON.stringify(manifest, null, 2)}\n`
      assertTarget()
      const manifestView = state.getPagePublicationManifestDataView(pageId)
      let assertManifestSource: (() => void) | undefined
      if (!intent.snapshots['publication-manifest.json']) {
        const refreshManifest = async () => {
          await manifestView.refresh()
          assertTarget()
          if (manifestView.loadingError) throw manifestView.loadingError
        }
        await refreshManifest()
        if (manifestView.hasUnconfirmedSave) {
          const verified = await manifestView.verifySourceWriteAttempt()
          assertTarget()
          if (verified.state !== 'confirmed') throw new Error('发布 manifest 原工作文件提交仍待核验')
          manifestView.acknowledgeSourceWriteAttempt()
        }
        const manifestRow = manifestView.currentRow
        if (!manifestRow && manifestView.rows.length) throw new Error('发布清单工作行未定位，不能创建')
        const assertQuery = manifestView.captureReadResult()
        const assertPrevious = manifestRow ? captureWorkingFile(manifestView, 'publication-manifest.json') : undefined
        assertPrevious?.()
        let manifestId: string | number | undefined
        if (!manifestRow) {
          await validateNewPublication()
          assertQuery()
          const created = await manifestView.addRow({text: manifestText})
          manifestId = manifestView.getPkKey(created)
        } else {
          manifestId = manifestView.getPkKey(manifestRow)
          if (manifestId === undefined) throw new Error('发布 manifest 文件 DataView 缺少身份')
          const edited = manifestView.getEditingRow(manifestId) ?? manifestRow
          if (edited['text'] !== manifestText) {
            await validateNewPublication()
            assertQuery()
            assertPrevious?.()
            await manifestView.editRowById(manifestId, {text: manifestText})
          }
        }
        if (manifestId === undefined) throw new Error('发布 manifest 文件 DataView 缺少身份')
        if (manifestView.dirtyTracking.hasPendingChanges() || manifestView.hasEditingChanges()) {
          const assertEdited = manifestRow ? captureWorkingFile(manifestView, 'publication-manifest.json') : undefined
          await validateNewPublication()
          assertQuery()
          const row = assertEdited?.()
          if (row && (manifestView.getEditingRow(manifestId) ?? row)['text'] !== manifestText) {
            throw new Error('发布清单编辑正文已改变，不能保存')
          }
          const receipt = await current.dataSet.saveRecord(manifestView, manifestId)
          assertTarget()
          if (receipt.followUpError) throw receipt.followUpError
          // 新增成功后原空查询可能仍无当前行，按原文件重新查证保存结果。
          await refreshManifest()
        }
        const assertSavedQuery = manifestView.captureReadResult()
        const assertSaved = captureWorkingFile(manifestView, 'publication-manifest.json')
        assertManifestSource = () => {
          assertSavedQuery()
          if (assertSaved()['text'] !== manifestText) throw new Error('发布清单工作正文已改变，不能创建快照')
        }
        assertManifestSource()
        await validateNewPublication()
      }
      const manifestVersion = await journal.snapshot({
        intent, fileView: manifestView, fileName: 'publication-manifest.json', text: manifestText, assertTarget: () => {
          assertTarget()
          if (!intent.snapshots['publication-manifest.json']) {
            assertNewPublicationReady()
            assertManifestSource?.()
          }
        },
        onAttempt: name => attemptedSnapshots.push(name),
      })
      assertTarget()
      written.push(`${manifestVersion}__publication-manifest.json`)
      if (manifest.call?.projectId === projectId && manifest.call.nodeId === nodeId && manifest.pageId === pageId) {
        comparisons = comparePageAiPublication(manifest, decisions, manifestVersion)
      }
      versions = Object.freeze({...versions, manifest: manifestVersion})
      const nextVersionId = ProjectModel.encodePageToolPublicationVersions(versions)
      const unchanged = originalVersionId === nextVersionId
      assertCapturedFiles()
      if (unchanged) await current.rereadSelectedNode()

      // 指针同版也要验证本次移交的依赖，不能把旧快照当作当前工作来源的证明。
      await validateNewPublication()
      await verifyDatasetModelBindings()
      await verifyWorkingSources()
      assertCapturedFiles()
      assertPlanViewDefaults()
      if (unchanged) {
        await finishPublication('unchanged')
        return
      }
      expectedVersionId = nextVersionId
      current.update('VersionId', expectedVersionId)
      state.notifyExternalDataViewChanged()
      assertTarget(true)
      const progress = {
        beforeSubmit() {
          assertTarget(true)
          assertPublicationDraftsSettled()
          assertPlanViewDefaults()
          for (const file of DELIVERY_FILES) {
            if (readFileText(file) !== texts.get(file)) throw new Error(`${file} 在提交发布指针前已修改`)
          }
          intent.pointer = {value: expectedVersionId, state: 'pending'}
          journal.write(intent)
          attemptedReferences.push(...written)
        },
        accepted() {
          intent.pointer = {value: expectedVersionId, state: 'confirmed', receiptSource: 'original-save'}
          journal.write(intent)
        },
        rejected() { intent.pointer = null; journal.write(intent) },
      }
      try {
        await current.saveSelectedNode(progress)
      } catch (error) {
        if (isCurrentScope(captured) && current.hasPendingBlueprintCommand) {
          recoverPublication = async () => {
            if (delivering.value || !isCurrentScope(captured)) return
            delivering.value = true
            try {
              if (lowcodeApi.readRequestScope().token !== scopeToken || !current.hasPendingBlueprintCommand) {
                throw new Error('原发布指针的核验范围已失效')
              }
              await journal.resume(async () => {
                if (!isCurrentScope(captured) || lowcodeApi.readRequestScope().token !== scopeToken) throw new Error('原发布核验目标已变化')
                await current.saveSelectedNode(progress)
                await finishPublication('published')
              })
            } catch (cause) {
              state.addStatus(`发布指针仍待核验：${String(cause)}`, 'error')
            } finally {
              delivering.value = false
              state.notifyExternalDataViewChanged()
            }
          }
        }
        // 只有当前仍只包含本次发布的覆盖、且没有未知保存时，才释放覆盖以便续办。
        try {assertTarget(true);current.cancel()} catch { /* 保留当前编辑或未知回执 */ }
        throw error
      }
      await finishPublication('published')
    } catch (error) {
      state.addStatus(`交付保存失败: ${String(error)}；已确认快照：${written.join('、') || '无'}；已确认发布引用：${confirmed.join('、') || '无'}；已尝试快照：${attemptedSnapshots.join('、') || '无'}；已尝试发布引用：${attemptedReferences.join('、') || '无'}。未确认的请求须核查远端结果`, 'error')
    }
  }

  const actions=computed(()=>{
    const captured=actionScope.value
    const target=currentNavigationTarget.value
    function openCurrentPage(open: (scope: NonNullable<typeof captured>) => void): void {
      if (!captured || !isCurrentScope(captured)) return
      if (captured.owner.nodeId !== captured.nodeId || !target || pageDeliveryTarget(captured.owner) !== target || currentNavigationTarget.value !== target) {
        state.addStatus('节点种类或导航地址已变化或不可读，请重新选择页面', 'warning')
        return
      }
      open(captured)
    }
    return {
      preview:()=>openCurrentPage(switchToPreview),
      runPageDesignAi:()=>{if(captured)void runPageDesignAiFor(captured)},
      openRuntimePage:()=>openCurrentPage(openRuntimePage),
      saveDelivery:()=>{if(captured)void saveDelivery(captured)},
    }
  })

  return {
    previewRequest,
    registerPreviewGuard,
    hasPendingWork,
    pageDesignPromptViewKey,
    pageDesignPromptScopeKey,
    actionScopeKey,
    actions,
    notifyPageDesignPromptChanged,
    canPreviewCurrentPage,
    previewActionLabel,
    canRunPageDesignAi,
    canVerifyPendingWrites,
    saveJournal,
    pendingWriteActionLabel,
    verifyPendingWrites,
    delivering,
    canSaveDelivery,
  }
}

/** 只陈述本次核验范围，原回执恢复不代表当前工作稿已发布。 */
const publicationOutcome = {
  published: '工具、场景与发布 manifest 快照均已确认，发布指针已一次切换并读回',
  verified: '原发布指针已按原保存回执读回，本次未提交工作稿',
  unchanged: '发布版本未变，本次未写入发布指针',
} as const
