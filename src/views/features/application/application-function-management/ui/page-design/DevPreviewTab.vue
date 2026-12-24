<!--
@module app:views/features/application/application-function-management/ui/page-design/DevPreviewTab
职责：蓝图页“页面设计”的工具真实运行实例预览。
边界：不作为运行中页面配置真源，也不绕过 ProjectWorkspace 保存链路。
AI用途：需要理解页面设计如何预览工具时，用本模块定位。
-->
<template>
  <div class="dev-preview-tab">
    <!-- 工具栏 -->
    <div class="preview-toolbar">
      <div class="preview-toolbar__left">
        <RendererForm v-if="previewInputView && previewInputViewKey" :key="previewInputScopeKey"
          :data-view-key="previewInputViewKey" :data-source="previewInputView" context-data-member="currentRow"
          :auto-columns="false" :grid-columns="2" :grid-gap="8" :show-data-view-meta="false" :show-aggregate-summary="false" :show-selection-summary="false">
          <FieldSwitch :data-view-key="previewInputViewKey" data-member="currentRow" data-field="livePreview"
            active-text="实时预览" inactive-text="手动" @update:model-value="notifyPreviewInputChanged('livePreview')" />
          <FieldSwitch :data-view-key="previewInputViewKey" data-member="currentRow" data-field="autoRefresh"
            active-text="切Tab刷新" inactive-text="—" @update:model-value="notifyPreviewInputChanged('autoRefresh')" />
        </RendererForm>
      </div>
      <div class="preview-toolbar__right">
        <RendererButton label="刷新预览" button-type="default" :loading="loading" :disabled="contextSuspended || awaitingReview" @click="refresh" />
      </div>
    </div>

    <!-- 预览区域 -->
    <DisplayAlert v-if="awaitingReview" title="预览暂停刷新" :description="reviewMessage" alert-type="info" />
    <div class="preview-container">
      <template v-if="loading">
        <DisplayAlert title="正在加载预览…" alert-type="info" />
      </template>
      <template v-else-if="parseError && !previewRuntime">
        <div class="error-panel">
          <DisplayAlert title="解析失败" :description="parseError" alert-type="error" />
        </div>
      </template>
      <template v-else>
        <DisplayAlert v-if="parseError" title="预览未刷新" :description="parseError" alert-type="warning" />
        <SparkPageRenderer v-if="previewRuntime"
          :page-runtime="previewRuntime"
          :route-snapshot="routeSnapshot"
        />
        <DisplayEmpty v-else-if="!awaitingReview && !loading && !parseError" description="暂无可预览的内容，请先编辑页面配置" />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch, onMounted, onBeforeUnmount } from 'vue'
import { buildDataViewKey, ensureDataSetStaticInputTable, restrictPreviewDataSet } from '@spark-appworks/spark-data'
import type {DataSet, DataTable, DataView, DataViewKey} from '@spark-appworks/spark-data'
import { DisplayAlert,DisplayEmpty,FieldSwitch,RendererButton,RendererForm,SparkPageRenderer,PAGE_RUNTIME,useSparkComponent } from '@spark-appworks/spark-component'
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import {PageTool, parseConfigToolPageId, ScenarioDefinitionDocument, ScenarioViewConfig, type PageRuntime} from '@spark-appworks/spark-project-model'
import type { PageRoute } from '@spark-appworks/spark-component/runtime'
import { assembleLowcodeRuntimeScenario, readLowcodeExecutionProject } from '@/platform-adapters/data-space/runtime'
import { buildApplicationPath, buildConfigPageNavigationPath } from '@/platform-adapters/application-access/application-scope'
import { resolvePageToolCall } from '@/services/page-design/page-tool-call'
import type { DevState } from '../blueprint-state/useDevState'

const props = defineProps<{
  state: DevState
  /** 外部通知刷新（如切 Tab 时 ++） */
  refreshToken?: number
  registerPreviewGuard?: (guard: () => boolean) => () => void
}>()

const loading = ref(false)
const parseError = ref<string | null>(null)
const previewRuntime = shallowRef<PageRuntime | null>(null)
const routeSnapshot = shallowRef<PageRoute>({path:'',fullPath:'',name:null,params:{},query:{},hash:''})
const previewInputView = shallowRef<DataView>()
const previewInputViewKey = ref<DataViewKey | undefined>()
const previewInputScopeKey = ref('')
const previewInputRevision = ref(0)
let previewInputDataSet: DataSet | undefined
let previewInputTableName: string | undefined
let previewInputTable: DataTable | undefined
let previewInputProvidedRuntime=false
const {sparkProvide,sparkRemove}=useSparkComponent({type:'blueprint-preview-tab'})
const previewSession=new NativePageRuntimeSession()
const livePreview = computed(() => {
  void previewInputRevision.value
  return readPreviewInput('livePreview', true)
})
const autoRefresh = computed(() => {
  void previewInputRevision.value
  return readPreviewInput('autoRefresh', true)
})
let generation = 0
let disposed = false
let contextSuspensions = 0
let notifyingPreviewChange = false
const contextSuspended = ref(false)
let releaseRuntimeSubscriptions: Array<() => void> = []
type PreviewInputScope = Readonly<{
  projectId: string
  workspace: DevState['editor']
  owner: NonNullable<DevState['blueprintWorkspaceDataView']['value']>
  ownerRuntime: PageRuntime
  pageId: string
  nodeId: string
  navigationTarget: string
  mainScenarioId?: string
}>
type PreviewTarget = PreviewInputScope & Readonly<{
  externalRevision: number
}>

function currentInputScope(): PreviewInputScope | undefined {
  const state=props.state,owner=state.blueprintWorkspaceDataView.value,runtime=state.blueprintPageRuntime.value
  const pageId=state.activePageId.value,selectedNode=state.selectedNode.value
  if(!owner||!runtime?.isLoaded||runtime.destroyed||owner.projectId!==state.projectId||owner.nodeId!==selectedNode?.nodeId
    ||!pageId||!selectedNode||state.project.getActivePage()?.pageId!==pageId||typeof owner.dataSet.scenarioId!=='string'
    ||runtime.getDataSet(owner.dataSet.scenarioId)!==owner.dataSet)return undefined
  if (!owner.canRead('conid') || !owner.canRead('NavigationUrl')) return undefined
  const mainScenarioId=String(owner.value('conid') ?? '').trim()
  const navigationTarget=String(owner.value('NavigationUrl') ?? '')
  return {projectId:state.projectId,workspace:state.editor,owner,ownerRuntime:runtime,pageId,nodeId:selectedNode.nodeId,navigationTarget,
    ...(mainScenarioId?{mainScenarioId}:{})}
}

function currentTarget(): PreviewTarget | undefined {
  const scope=currentInputScope()
  return scope?{...scope,externalRevision:props.state.externalDataViewRevision.value}:undefined
}

function sameTarget(left:PreviewInputScope,right:PreviewInputScope):boolean {
  return left.projectId===right.projectId&&left.workspace===right.workspace&&left.owner===right.owner
    &&left.ownerRuntime===right.ownerRuntime&&left.ownerRuntime.instanceId===right.ownerRuntime.instanceId
    &&left.pageId===right.pageId&&left.nodeId===right.nodeId&&left.mainScenarioId===right.mainScenarioId
    &&left.navigationTarget===right.navigationTarget
}

function assertTargetCurrent(target:PreviewInputScope,expectedGeneration:number):void {
  const current=currentInputScope()
  if(expectedGeneration!==generation||!current||!sameTarget(target,current)
    ||props.state.blueprintWorkspaceDataView.value!==target.owner
    ||props.state.blueprintPageRuntime.value!==target.ownerRuntime
    ||target.owner.nodeId!==target.nodeId||props.state.projectId!==target.projectId)
    throw new Error('PAGE_PREVIEW_STALE: 预览目标或编辑owner已改变')
}

function hasPendingPreview():boolean {
  const runtime=previewRuntime.value
  if (!runtime || runtime.destroyed) return false
  if (runtime.isDirty) return true
  return runtime.call.scenarioIds.some(id => {
    const dataSet=runtime.getDataSet(id)
    return dataSet!==undefined && Object.values(dataSet.tables).some(table =>
      Object.values(table.views).some(view => view.mutating || view.hasUnconfirmedSave))
  })
}

function notifyPreviewChange():void {
  notifyingPreviewChange=true
  try {props.state.notifyExternalDataViewChanged()}
  finally {notifyingPreviewChange=false}
}

function releasePreviewRuntime():void {
  for (const release of releaseRuntimeSubscriptions.splice(0)) release()
  previewRuntime.value=null
  previewSession.dispose()
}

function watchPreviewRuntime(runtime:PageRuntime):void {
  releaseRuntimeSubscriptions.push(runtime.onContentChange(notifyPreviewChange))
  for (const id of runtime.call.scenarioIds) {
    const dataSet=runtime.getDataSet(id)
    if (!dataSet) continue
    releaseRuntimeSubscriptions.push(dataSet.onAnyViewChange({
      rowsChanged:notifyPreviewChange,
      editingFieldChanged:notifyPreviewChange,
      editingChanged:notifyPreviewChange,
      editingDiscarded:notifyPreviewChange,
      mutatingChanged:notifyPreviewChange,
      requestCompleted:notifyPreviewChange,
    }))
  }
}

function releasePreviewInput():void {
  const dataSet=previewInputDataSet,tableName=previewInputTableName,table=previewInputTable,view=previewInputView.value
  if(dataSet&&!dataSet.destroyed&&tableName&&table&&view&&dataSet.getTable(tableName)===table
    &&dataSet.getView(tableName,'default')===view)dataSet.removeTable(tableName)
  if(previewInputProvidedRuntime){sparkRemove(PAGE_RUNTIME);previewInputProvidedRuntime=false}
  previewInputDataSet=undefined;previewInputTableName=undefined;previewInputTable=undefined
  previewInputView.value=undefined;previewInputViewKey.value=undefined;previewInputScopeKey.value=''
  previewInputRevision.value++
}

function bindPreviewInput(target:PreviewInputScope):void {
  const dataSet=target.owner.dataSet
  const tableName=`DevPreviewInput${crypto.randomUUID().replaceAll('-','')}`
  if(dataSet.getTable(tableName))throw new Error('预览开关临时表名称冲突')
  ensureDataSetStaticInputTable(dataSet,tableName,[
    {name:'inputId',primary:true},
    {name:'livePreview',type:'boolean',defaultValue:true,label:'实时预览'},
    {name:'autoRefresh',type:'boolean',defaultValue:true,label:'切Tab刷新'},
  ])
  const table=dataSet.getTable(tableName),view=dataSet.getView(tableName,'default')
  if(!table||!view)throw new Error('预览开关 DataView 未装配')
  try {
    view.commitMode='staged'
    view.appendRow({inputId:'preview-options',livePreview:true,autoRefresh:true})
    view.setCurrentRowById('preview-options')
    const key=buildDataViewKey(tableName,'default',dataSet.scenarioId)
    if(target.ownerRuntime.resolveView(key)!==view)throw new Error('预览开关 DataView 不属于当前编辑运行时')
    previewInputDataSet=dataSet;previewInputTableName=tableName;previewInputTable=table
    previewInputView.value=view;previewInputViewKey.value=key
    previewInputScopeKey.value=`${target.ownerRuntime.instanceId}:${target.projectId}:${target.nodeId}:${target.pageId}:${key}`
    sparkProvide(PAGE_RUNTIME,target.ownerRuntime)
    previewInputProvidedRuntime=true
    previewInputRevision.value++
  } catch(error) {
    if(dataSet.getTable(tableName)===table)dataSet.removeTable(tableName)
    throw error
  }
}

function readPreviewInput(field:'livePreview'|'autoRefresh',fallback:boolean):boolean {
  const view=previewInputView.value
  if(!view||view.destroyed)return fallback
  const row=view.currentRow,id=row&&view.getPkKey(row)
  if(!row||id===undefined||id===null||view.fieldAccess(row,field).read!=='visible')return fallback
  const value=(view.getEditingRow(id)??row)[field]
  return typeof value==='boolean'?value:fallback
}

function notifyPreviewInputChanged(field:'livePreview'|'autoRefresh'):void {
  previewInputRevision.value++
  if(field!=='livePreview')return
  if(!livePreview.value){if(_liveTimer!==null){clearTimeout(_liveTimer);_liveTimer=null}}
  else scheduleLiveRefresh()
}

const inputScopeSources=[
  () => props.state.projectId,
  () => props.state.editor,
  () => props.state.blueprintWorkspaceDataView.value,
  () => props.state.blueprintPageRuntime.value,
  () => props.state.activePageId.value,
  () => props.state.selectedNode.value?.nodeId,
  () => props.state.selectedNode.value?.dataSpace?.scenarioId,
]
watch(inputScopeSources,()=>{
  releasePreviewInput()
  const target=currentInputScope()
  if(target)bindPreviewInput(target)
},{immediate:true,flush:'sync'})

const previewIdentitySources=[
  () => props.state.projectId,
  () => props.state.editor,
  () => props.state.blueprintWorkspaceDataView.value,
  () => props.state.blueprintPageRuntime.value,
  () => props.state.activePageId.value,
  () => props.state.selectedNode.value?.nodeId,
  () => props.state.selectedNode.value?.dataSpace?.scenarioId,
]
const previewConfigurationSources=[
  () => props.state.externalDataViewRevision.value,
  () => props.state.scenarioDefinitionRevision.value,
  () => props.state.scenarioDefinitionDocument.value?.getText(),
]
const unregisterPreviewGuard=props.registerPreviewGuard?.(hasPendingPreview)
const unregisterExternalSession=props.state.registerExternalDataViewSession({
  isDirty:hasPendingPreview,
  save:async()=>{throw new Error('预览不能提交正式数据。请在预览中取消本地试填。如有待核验写入，请先核对原提交结果，勿重复提交。')},
  prepareContextChange:()=>{
    if (hasPendingPreview()) throw new Error('预览存在未保存业务数据或待核验写入')
    contextSuspensions++
    contextSuspended.value=true
    invalidatePendingPreview()
    releasePreviewRuntime()
    return ()=>{
      contextSuspensions--
      if (contextSuspensions===0) {
        contextSuspended.value=false
        if (!disposed && !previewRuntime.value && livePreview.value) scheduleLiveRefresh()
      }
    }
  },
})
const awaitingReview = computed(() => {
  const state = props.state
  // 撤回待核文件可能没有可见审查项，原文件变更后须重新核对本页。
  void state.externalDataViewRevision.value
  return state.pageDesignAiRunning.value || state.hasUnresolvedPageAiFiles(state.activePageId.value)
})
const reviewMessage = '请先完成页面 AI 编辑，核对待审查或未撤回的文件，再刷新预览'
async function refresh():Promise<void> {
  if(awaitingReview.value)return
  if(contextSuspended.value){parseError.value='工作区目标正在切换，暂不能刷新预览';return}
  if(hasPendingPreview()){previewRuntime.value?.markConfigPending();parseError.value='预览仍有未保存业务数据或待核验写入，请处理后刷新';return}
  invalidatePendingPreview()
  releasePreviewRuntime()
  const target=currentTarget()
  if(!target){parseError.value='当前编辑工作区尚未就绪，无法创建预览';return}
  const current = generation
  loading.value = true
  parseError.value = null
  let runtime:PageRuntime | undefined
  try {
    const {pageId,workspace,projectId,mainScenarioId,navigationTarget} = target
    const execution = readLowcodeExecutionProject()
    if (execution.projectId !== projectId) throw Error('场景预览需要当前运行应用与编辑项目一致')
    const fileChecks: Array<() => void> = []
    const assertScope = () => {
      assertTargetCurrent(target,current)
      execution.assertCurrent()
      for (const check of fileChecks) check()
    }
    const active = props.state.project.getActivePage()
    if (!active || active.pageId !== pageId) throw new Error('请先选择一个配置页面')
    if (parseConfigToolPageId(navigationTarget) !== pageId) throw new Error('配置工具调用目标与页面身份不符')
    const fileViews=await Promise.all(props.state.pageFileNames.map(fileName=>props.state.loadPageToolFileDataView({pageId,fileName})))
    assertScope()
    const tool = new PageTool({pageId})
    for(let index=0;index<props.state.pageFileNames.length;index++){
      const fileName=props.state.pageFileNames[index]!
      const view = fileViews[index]!, row = view.currentRow
      const readText = () => {
        if (view.destroyed || view.loadingError || !row || view.currentRow !== row
          || ['pageId', 'fileName', 'text'].some(field => view.fieldAccess(row, field).read !== 'visible')) {
          throw Error(`PAGE_PREVIEW_FILE_ACCESS: ${fileName} 的原文件已失效或不可读`)
        }
        const file = props.state.pageToolFileDataViewState(pageId, fileName)
        if (file.view !== view || file.row !== row) throw Error(`PAGE_PREVIEW_FILE_STALE: ${fileName} 的原文件视图已更换`)
        if (file.unconfirmed) throw Error(`PAGE_PREVIEW_FILE_UNKNOWN: ${fileName} 的保存回执仍待核验`)
        const edited = view.getEditingRow(file.id) ?? row
        if (edited['pageId'] !== pageId || edited['fileName'] !== fileName || typeof edited['text'] !== 'string') {
          throw Error(`PAGE_PREVIEW_FILE: ${fileName} 的 DataView 行身份或文本无效`)
        }
        return {id: file.id, text: edited['text']}
      }
      // 场景异步装配和后续查询都要复核原文件，不能把较新的草稿拼入旧预览。
      const original = readText()
      fileChecks.push(() => {
        const latest = readText()
        if (latest.id !== original.id || latest.text !== original.text) {
          throw Error(`PAGE_PREVIEW_FILE_STALE: ${fileName} 已变化，请刷新预览`)
        }
      })
      tool.hydrateFileText(fileName, original.text)
    }
    tool.markLoaded()
    const call = resolvePageToolCall(tool, navigationTarget, {mainScenarioId})
    // 版本与装配共用同一组定义文本，未参与本次调用的编辑器文档不进入预览。
    const snapshots = new Map<string,string>()
    for (const scenarioId of call.scenarioIds) {
      const definitions=await workspace.loadScenarioDefinitions({scenarioId})
      assertScope()
      const document=await ScenarioDefinitionDocument.open(definitions,scenarioId)
      try {assertScope();snapshots.set(scenarioId,document.getText())} finally {document.dispose()}
    }
    const temporaryRevision = `preview:${JSON.stringify([
      projectId, target.nodeId, pageId, navigationTarget, mainScenarioId, target.externalRevision,
      [...snapshots],
      ...props.state.pageFileNames.map(fileName => [fileName, tool.getFileText(fileName)]),
    ])}`
    runtime=previewSession.acquire({tool,scenarioIds:call.scenarioIds,targetId:`${projectId}:${pageId}`,
      source:{mode:'preview',sourceRevision:temporaryRevision,publicationRef:null,scenarioIds:call.scenarioIds},
      ...(mainScenarioId ? {mainScenarioId} : {}),
      ...(call.scenarioInputs === undefined ? {} : {scenarioInputs:call.scenarioInputs}),
      loadScenario:async scenarioId=>{
        assertScope()
        const text=snapshots.get(scenarioId)
        if(text===undefined)throw new Error(`PAGE_PREVIEW_SCENARIO: 缺少预览场景 ${scenarioId} 的定义`)
        const config=new ScenarioViewConfig(scenarioId,text)
        return restrictPreviewDataSet(await assembleLowcodeRuntimeScenario({projectId,scenarioId,config,assertCurrent:assertScope,getPage:()=>runtime}))
      }})
    await runtime.load()
    assertScope()
    if(!previewSession.isCurrent(runtime))return
    runtime.materialize()
    const path=buildApplicationPath({projectId},buildConfigPageNavigationPath(target.nodeId))
    const fullPath=buildApplicationPath({projectId},buildConfigPageNavigationPath(target.nodeId,mainScenarioId,navigationTarget))
    const query:PageRoute['query']={}
    if(mainScenarioId)query['scenarioId']=mainScenarioId
    const additionalIds=call.additionalIds
    const firstAdditional=additionalIds[0]
    if(firstAdditional!==undefined){
      query['additionalScenarioIds']=additionalIds.length===1?firstAdditional:Object.freeze(additionalIds)
    }
    if(call.inputText!==undefined)query['scenarioInputs']=call.inputText
    routeSnapshot.value=Object.freeze({path,fullPath,name:null,params:Object.freeze({projectId}),query:Object.freeze(query),hash:''})
    if(current===generation&&previewSession.isCurrent(runtime)){
      previewRuntime.value=runtime
      watchPreviewRuntime(runtime)
    }
  } catch(error) {
    if(runtime&&previewSession.isCurrent(runtime))previewSession.dispose()
    if(current===generation)parseError.value=error instanceof Error ? error.message : String(error)
  } finally { if(current===generation)loading.value=false }
}

// 外部 refreshToken 变化时触发刷新（切 Tab 驱动）
watch(() => props.refreshToken, () => {
  if (autoRefresh.value) void refresh()
},{flush:'sync'})

let _liveTimer: ReturnType<typeof setTimeout> | null = null
function scheduleLiveRefresh() {
  if (!livePreview.value || awaitingReview.value || contextSuspended.value || disposed) return
  if (_liveTimer !== null) clearTimeout(_liveTimer)
  _liveTimer = setTimeout(() => {
    _liveTimer = null
    if (loading.value) return // 正在手动刷新中，跳过
    void refresh()
  }, 500)
}

// 监听内存 PageNode 的可渲染输入，而不是监听通用 editor revision。
// 相同工具文本及场景视图不会因其它编辑事件重建运行实例。
function invalidatePendingPreview():void {
  generation++
  // 未挂载的装配实例不持有用户试填，配置失效时立即释放，无需等待场景返回。
  if (!previewRuntime.value) previewSession.dispose()
  if(_liveTimer!==null){clearTimeout(_liveTimer);_liveTimer=null}
  loading.value=false
}

// 中止尚未显示的装载，保留已打开实例中的业务编辑和待核验结果。
watch(awaitingReview, pending => {
  if (pending) {
    invalidatePendingPreview()
  } else {
    scheduleLiveRefresh()
  }
}, {flush:'sync'})

watch(previewIdentitySources,()=>{
  invalidatePendingPreview()
  if(hasPendingPreview()){parseError.value='预览仍有未保存业务数据或待核验写入，当前目标不能替换';return}
  releasePreviewRuntime()
  parseError.value=null
  if(livePreview.value)scheduleLiveRefresh()
},{flush:'sync'})

watch(previewConfigurationSources,()=>{
  // 原预览的查询及编辑通知更新全局脏态，只有外部配置变化才使本次调用失效。
  if(notifyingPreviewChange)return
  invalidatePendingPreview()
  const current=previewRuntime.value
  if(hasPendingPreview()){current?.markConfigPending();parseError.value='预览仍有未保存业务数据或待核验写入，配置变化暂不能应用';return}
  if(livePreview.value)scheduleLiveRefresh()
},{flush:'sync'})
onBeforeUnmount(() => {
  disposed=true
  if (hasPendingPreview()) props.state.addStatus('预览仍有未处理业务修改或待核验写入，运行实例被强制释放', 'error')
  invalidatePendingPreview()
  releasePreviewInput()
  releasePreviewRuntime()
  unregisterPreviewGuard?.()
  notifyingPreviewChange=true
  try {unregisterExternalSession()}
  finally {notifyingPreviewChange=false}
})

onMounted(() => {
  void refresh()
})
</script>

<style scoped>
.dev-preview-tab {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.preview-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  flex-shrink: 0;
  background: var(--el-bg-color);
}
.preview-toolbar__left,
.preview-toolbar__right {
  display: flex;
  align-items: center;
  gap: 8px;
}
.preview-container {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 8px;
}
.preview-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding-top: 80px;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

.error-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
</style>
