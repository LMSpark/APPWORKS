<!--
@module app:views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page
职责：管理工作流定义目录、触发表、定时配置及设计入口。
边界：定义及设计分别收口，触发表操作核对原定义目标。
AI用途：编辑触发方式时沿原定义校验触发表及定时输入。
-->
<template>
  <section class="structured-catalog-page">
    <header><h1>数据工作流</h1><p>工作流目录（与 Agent Workflow 分离）。</p></header>
    <p v-if="loading" role="status">正在读取工作流目录…</p>
    <p v-if="error || selectionState.error" role="alert">{{ error || selectionState.error }}</p>
    <p v-if="creationMessage" role="status">{{ creationMessage }}</p>
    <p v-if="pendingCreation" role="status">原定义 {{ pendingCreation.rowId }} 待{{ creationSteps[pendingCreation.phase] }}。
      <SparkComponent.RendererButton :label="pendingCreation.unknown?'核验原操作':'继续处理原定义'" :disabled="creating" @click="createFlow('resume')" />
      <SparkComponent.RendererButton v-if="!pendingCreation.unknown" label="结束本次处理" :disabled="creating" @click="leaveCreation" />
    </p>
    <p v-if="instanceSummary" role="status">{{ instanceSummary }}</p>
    <SparkComponent.RendererTable v-if="ready" :data-view-key="catalogKey" :children="fields" :toolbar="toolbar"
      :stripe="true" :highlight-current-row="true" :on-row-click="choose" :show-data-view-meta="false" />
    <WorkflowRunDialog v-if="runs" :source="runs" @close="runs=undefined" @result="text=>{instanceSummary=text;runs=undefined}" />
    <WorkflowTriggerTableDialog v-if="triggerOpen && editTarget" :workflow-id="editTarget" :data-view-key="editKey" :validate-target="validateTriggerTarget" @applied="revision++" @close="triggerOpen = false" />
    <SparkComponent.RendererDialog v-if="editTarget" :model-value="true" title="映射信息设置" :data-view-key="editKey" width="920px" :append-to-body="true" :destroy-on-close="true" :close-disabled="definitionPending" @update:model-value="closeDefinition">
      <p>保存定义仅核对目录中的配置。实际调度、在途实例和历史保留须另行核实。</p>
      <p v-if="editBusy" role="status">正在处理工作流定义…</p>
      <p v-if="error" role="alert">{{ error }}</p>
      <SparkComponent.RendererForm v-if="editReady" :data-view-key="editKey" :grid-columns="1" :auto-columns="false" :show-data-view-meta="false">
        <SparkComponent.FieldText field="name" label="名称" :readonly="definitionLocked" />
        <SparkComponent.FieldSelect field="status" label="状态" :option-data-view-key="statusKey" :readonly="definitionLocked" />
        <SparkComponent.FieldText field="workflow_key" label="编码" :readonly="true" />
        <SparkComponent.FieldText field="version" label="版本号" :readonly="definitionLocked" />
        <SparkComponent.FieldText field="sysid" label="所属应用ID" :readonly="true" />
        <SparkComponent.FieldRadio field="activeType" label="触发类型" :options="triggerTypes" :readonly="definitionLocked" />
        <SparkComponent.FieldText field="timeExp" label="时间表达式" placeholder="请输入时间表达式（Cron）" :readonly="definitionLocked" />
        <SparkComponent.RendererButton v-if="!pendingCron" label="AI 生成时间表达式" :disabled="!canAssistCron || !!cronRequest" @click="assistCron" />
        <SparkComponent.RendererButton v-if="pendingCron" label="复查原时间表达式" :disabled="!canAssistCron || !!cronRequest" @click="assistCron" />
        <SparkComponent.RendererButton label="核对原 AI 工具" :disabled="!canAssistCron || !!cronRequest" @click="inspectTools" />
        <p v-if="toolSummary" role="status">{{ toolSummary }}</p>
        <SparkComponent.RendererButton v-if="pendingCron && !cronRequest" label="放弃本次候选" @click="cancelCronRequest" />
        <SparkComponent.RendererButton v-if="cronRequest" :label="pendingCron?'停止复查':'取消时间表达式生成'" @click="cancelCronRequest" />
        <SparkComponent.FieldText field="tblName" label="触发表" :readonly="true" />
        <SparkComponent.RendererButton label="选择触发表" :disabled="definitionLocked || conditionEditing" @click="triggerOpen = true" />
        <SparkComponent.FieldCheckboxGroup field="tableOperate" label="操作方式" :options="triggerOperations" value-mode="separated-string" value-separator="," :readonly="definitionLocked" />
        <WorkflowTriggerCondition :workflow-id="editTarget" :data-view-key="editKey" :readonly="definitionLocked" @editing="value=>conditionEditing=value" />
        <SparkComponent.FieldTextarea field="description" label="描述" :readonly="definitionLocked" />
      </SparkComponent.RendererForm>
      <template #footer>
        <SparkComponent.RendererButton :label="definitionUnconfirmed ? '核验定义保存结果' : pendingCatalogRead?.view===editor() && pendingCatalogRead?.id===editTarget ? '重读定义目录' : '保存定义'" :disabled="editBusy || !editReady" @click="saveDefinition" />
        <SparkComponent.RendererButton label="取消定义修改" :disabled="definitionLocked" @click="cancelDefinition" />
        <SparkComponent.RendererButton :label="pendingCatalogRead ? '结束核对并关闭' : '关闭定义'" :disabled="definitionEditing" @click="finishDefinition" />
      </template>
    </SparkComponent.RendererDialog>
    <SparkComponent.RendererDialog v-if="designTarget" :model-value="true" title="数据工作流设计" :data-view-key="catalogKey"
      width="94vw" top="3vh" :append-to-body="true" :destroy-on-close="true" :close-disabled="designPending" @update:model-value="closeDesign">
      <WorkflowDesign ref="designPage" :rowid="designTarget" />
      <template #footer>
        <SparkComponent.RendererButton v-if="designPage?.hasPending" label="放弃修改并关闭" :disabled="designPage?.busy || designPage?.unconfirmed" @click="discardDesign" />
        <SparkComponent.RendererButton label="关闭" :disabled="designPending" @click="closeDesign(false)" />
      </template>
    </SparkComponent.RendererDialog>
  </section>
</template>
<script setup lang="ts">
import {leaveWorkflowCreation, pendingWorkflowCreation, saveWorkflowCreation} from '@/platform-adapters/resources/structured-config/workflow-definition/creation'
import {captureWorkflowInstanceQuery} from '@/platform-adapters/resources/structured-config/workflow-definition/instance'
import {settleWorkflowSave} from '@/platform-adapters/resources/structured-config/workflow-definition/save-receipt'
import {computed, onBeforeUnmount, ref, shallowRef, watch} from 'vue'
import {useRoute,onBeforeRouteLeave,onBeforeRouteUpdate} from 'vue-router'
import {buildDataViewKey, type DataRow, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import * as SparkComponent from '@spark-appworks/spark-component'
import {NativePageRuntimeSession, useSystemPageDirtySource} from '@spark-appworks/spark-app'
import {readLowcodeExecutionProject} from '@/platform-adapters/data-space/runtime'
import {LowcodeWorkflowDefinition} from '@/platform-adapters/resources/structured-config/workflow-definition/resource'
import {inspectCronTools, captureCronReadback, captureWorkflowCronTarget, requestWorkflowCronCandidate} from '@/platform-adapters/resources/structured-config/workflow-definition/trigger/cron-assistance'
import {resolveExecutionProjectId, APPLICATION_CATALOG_PROJECT_ID} from '@/platform-adapters/application-access/application-scope'
import WorkflowRunDialog from './workflow-run-dialog.vue'
import WorkflowTriggerTableDialog from './workflow-trigger-table-dialog.vue'
import WorkflowTriggerCondition from './workflow-trigger-condition.vue'
import WorkflowDesign from '../design/ui/workflow-design-page.vue'

const route = useRoute()
const designTarget=ref(''),designPage=ref<{hasPending:boolean;busy:boolean;unconfirmed:boolean;discardChanges:()=>boolean}>()
const designPending=computed(()=>designPage.value?.hasPending===true||designPage.value?.busy===true)
const {sparkConsume, sparkProvide, sparkRemove} = SparkComponent.useSparkComponent({type: 'workflow-definition-page'})
const pageService = SparkComponent.consumeRequiredPageService(sparkConsume, 'workflow-definition-page')
const session = new NativePageRuntimeSession({
  provide: () => undefined,
  remove: () => sparkRemove(SparkComponent.PAGE_RUNTIME),
})
const view = shallowRef<DataView>(), loading = ref(false), ready = ref(false), error = ref(''), revision = ref(0)
const triggerOpen = ref(false)
const conditionEditing=ref(false)
const triggerTypes=[{label:'表',value:'table'},{label:'时间',value:'time'}]
const triggerOperations=[{label:'删除',value:'delete'},{label:'添加',value:'add'},{label:'编辑',value:'edit'}]
const editTarget=ref(''),editReady=ref(false),editBusy=ref(false)
const cronRequest = shallowRef<AbortController>()
const editor=()=>session.runtime?.resolveView(editKey.value)
const definitionUnconfirmed=computed(()=>{revision.value;return editor()?.hasUnconfirmedSave===true})
const definitionLocked=computed(()=>editBusy.value||definitionUnconfirmed.value)
const definitionEditing=computed(()=>{revision.value;const target=editor();return conditionEditing.value||editBusy.value||!!target&&(target.hasUnconfirmedSave||target.hasEditingChanges()||target.dirtyTracking.hasPendingChanges())})
const pendingCatalogRead=shallowRef<Readonly<{view:DataView;id:string;verify:((catalog:DataView)=>void)|undefined}>>()
let verifyRuns: Awaited<ReturnType<typeof LowcodeWorkflowDefinition.prepareLifecycle>>['verifyRuns']
const definitionPending=computed(()=>definitionEditing.value||!!pendingCatalogRead.value)
const canAssistCron = computed(() => {
  revision.value
  const target = editor()
  if (!target || !editReady.value || definitionLocked.value || conditionEditing.value) return false
  try { captureWorkflowCronTarget(target, editTarget.value); return true } catch { return false }
})
let unsubscribe: (() => void) | undefined, generation = 0, active = true
const selectionState = computed(() => {
  revision.value
  return SparkComponent.readCatalogSelection(view.value)
})
const selected=computed(()=>selectionState.value.id)
const projectId = computed(() => resolveExecutionProjectId(route.path))
const scenarioId = computed(() => typeof route.meta['blueprintScenarioId'] === 'string' ? route.meta['blueprintScenarioId'] : '')
const catalogKey = computed(() => buildDataViewKey(LowcodeWorkflowDefinition.catalogMetaName, 'default', scenarioId.value))
const editKey=computed(()=>buildDataViewKey(LowcodeWorkflowDefinition.catalogMetaName,'edit',scenarioId.value))
const statusKey=computed(()=>buildDataViewKey('workflowStatus','default',scenarioId.value))
const creating=ref(false),creationMessage=ref('')
const pendingCreation=computed(()=>{revision.value;return view.value?pendingWorkflowCreation(view.value):undefined})
const creationLocked=computed(()=>creating.value||!!pendingCreation.value)
const creationSteps={insert:'保存禁用初版',created:'按原行领码',allocate:'确认领码结果',write:'回写原号',readback:'复读原定义'}
function hasCode(){
  const catalog=view.value,row=catalog?.rows.find(item=>catalog.getPkKey(item)===selected.value)
  if(!row||catalog?.fieldAccess(row,'workflow_key').read!=='visible'||typeof row['workflow_key']!=='string'||!row['workflow_key'].trim()){
    error.value='请先核对并完成工作流赋码'
    return false
  }
  return true
}
function leaveCreation(){
  const catalog=view.value
  if(!catalog||creating.value)return
  try{
    leaveWorkflowCreation(catalog)
    creationMessage.value='本次处理已结束。已保存记录和已领编号仍保留。'
    error.value=''
  }catch(cause){error.value=cause instanceof Error?cause.message:String(cause)}
  revision.value++
}
async function createFlow(kind:'new'|'recover'|'resume'){
  const catalog=view.value,own=generation,rowId=selected.value
  if(!catalog||loading.value||creating.value||editTarget.value||designTarget.value||runs.value||readingInstance.value)return
  creating.value=true
  error.value='';creationMessage.value=''
  const current=()=>active&&own===generation&&catalog===view.value
  try{
    const name=kind==='new'?await pageService.showPrompt('输入名称。将创建禁用的第 1 版，按该行领码并回写，不会启动流程。','新增工作流'):''
    if(!current()||name===null)return
    if(kind==='recover'&&!await pageService.showConfirm('只核对本人原分配，向所选禁用初版补写已有编码，不会重新领码。','补写工作流编码'))return
    if(!current()||kind==='recover'&&selected.value!==rowId)return
    const result=await saveWorkflowCreation(catalog,kind==='new'?{kind,name}:kind==='recover'?{kind,rowId}:{kind})
    if(!current())return
    if(!result){creationMessage.value='原操作已核验。请确认后继续。';return}
    creationMessage.value=`已完成工作流赋码，编号 ${result.code}，第 ${result.version} 版仍禁用。`
    const refreshed=await catalog.requestRefresh({defer:false})
    if(current()&&refreshed.refreshStatus!=='read')error.value='赋码已确认，目录刷新失败，请刷新目录。'
  }catch(cause){
    if(current())error.value=cause instanceof Error?cause.message:String(cause)
  }finally{
    if(current()){creating.value=false;revision.value++}
  }
}
useSystemPageDirtySource({get isDirty(){return designPending.value||definitionPending.value||creationLocked.value}})
onBeforeRouteLeave(()=>!creationLocked.value&&!designPending.value&&!definitionPending.value)
onBeforeRouteUpdate(()=>!creationLocked.value&&!designPending.value&&!definitionPending.value)
const instanceSummary = ref(''), readingInstance = ref(false)
const runs = shallowRef<ReturnType<typeof captureWorkflowInstanceQuery>>()
async function inspectInstance(mode:'catalog'|'instance'|'start'|'event') {
  const catalog = view.value, own = generation
  if (creationLocked.value || !catalog || runs.value || readingInstance.value || editTarget.value || designTarget.value) return
  instanceSummary.value = ''; error.value = ''; readingInstance.value = true
  try {
    const source = captureWorkflowInstanceQuery(catalog,()=>{
      if (!active || own !== generation || view.value !== catalog || editTarget.value || designTarget.value) throw Error('请从原目录重新选择')
    })
    if (mode==='catalog') {runs.value=source;return}
    const id = mode==='start' || mode==='event'
      ? await pageService.showPrompt('输入起始节点的执行记录 ID，按该记录定位实例。不会重新触发流程。','按起始执行查实例')
      : await pageService.showPrompt('输入本次执行的实例 ID。仅查询本人可见的运行和节点记录。','核对运行实例')
    if (id !== null) {
      if (mode==='event') {
        source.assertCurrent()
        const eventField=await pageService.showPrompt('输入业务回执中记录本次事件键的字段名。','核对原事件')
        if (eventField===null) return
        source.assertCurrent()
        const eventKey=await pageService.showPrompt('输入本次事件独有的文本键。同一业务行可触发多次，请勿使用行主键。','核对原事件')
        if (eventKey===null) return
        const result=await source.fromEvent({executionId:id.trim(),eventField,eventKey,business:null})
        if (active && own===generation) instanceSummary.value=result.summary
        return
      }
      const result = mode==='start' ? await source.fromStart(id.trim()) : await source.read(id.trim())
      if (active && own === generation) instanceSummary.value = result.summary
    }
  } catch (cause) {
    if (active && own === generation) error.value = `未能核对运行实例。${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    if (own === generation) readingInstance.value = false
  }
}
watch(editTarget,()=>{pendingCron.value=undefined;toolSummary.value=''},{flush:'sync'})
watch([revision,editTarget,designTarget],()=>{instanceSummary.value='';runs.value=undefined}, {flush:'sync'})

const toolbar = computed<SparkComponent.RToolbarProps>(() => ({wrap: true, children: [
  {type: 'r-button', props: {label: '新增工作流', permAction: 'create', disabled: loading.value||creationLocked.value, onClick: ()=>createFlow('new')}},
  {type: 'r-button', props: {label: '补写工作流编码', disabled: !selected.value||loading.value||creationLocked.value, onClick: ()=>createFlow('recover')}},
  {type: 'r-button', props: {label: '打开设计', disabled: !selected.value || loading.value, onClick: openDesign}},
  {type: 'r-button', props: {label:'编辑定义',disabled:!selected.value||loading.value||!!editTarget.value,onClick:openDefinition}},
  {type: 'r-button', props: {label: '触发表…', disabled: !selected.value || loading.value, onClick: openTrigger}},
  {type:'r-button', props:{label:'运行记录',disabled:!selected.value||loading.value||readingInstance.value||!!editTarget.value||!!designTarget.value,onClick:()=>inspectInstance('catalog')}},
  {type:'r-button', props:{label:'按起始执行查实例',disabled:!selected.value||loading.value||readingInstance.value||!!editTarget.value||!!designTarget.value,onClick:()=>inspectInstance('start')}},
  {type:'r-button', props:{label:'核对原事件',disabled:!selected.value||loading.value||readingInstance.value||!!editTarget.value||!!designTarget.value,onClick:()=>inspectInstance('event')}},
  {type:'r-button', props:{label:'核对运行实例',disabled:!selected.value||loading.value||readingInstance.value||!!editTarget.value||!!designTarget.value,onClick:()=>inspectInstance('instance')}},
  {type: 'r-button', props: {label: '刷新', disabled: creationLocked.value, action: 'refresh'}},
]}))
const fields = computed<SparkNode[]>(() => [
  {type: 'r-text', props: {field: 'name', label: '工作流名称', width: 260}},
  {type: 'r-text', props: {field: 'workflow_key', label: '工作流编码', width: 180}},
  {type: 'r-text', props: {field: 'description', label: '描述', width: 320}},
  {type: 'r-select', props: {field: 'status', label: '状态', width: 120,
    optionDataViewKey: statusKey.value}},
])
function choose(row: DataRow): void {view.value?.setSelectedRows([row])}
function openDesign(): void {if(!creationLocked.value&&selected.value&&!designTarget.value&&!editTarget.value&&hasCode())designTarget.value=selected.value}
async function openTrigger():Promise<void>{if(conditionEditing.value){error.value='请先应用或取消触发条件编辑';return}await openDefinition();if(editReady.value)triggerOpen.value=true}
function validateTriggerTarget():void{
 const target=editor(),row=target?.currentRow
 if(conditionEditing.value||editBusy.value||!editReady.value||!row||target?.getPkKey(row)!==editTarget.value||target.queryContext['definitionId']!==editTarget.value||target.hasUnconfirmedSave)throw Error('工作流定义目标已变化或正在保存')
}
async function openDefinition():Promise<void>{
 if(creationLocked.value||!selected.value||editTarget.value||designTarget.value||!hasCode())return
 const id=selected.value,target=editor(),own=generation
 if(!target){error.value='工作流定义编辑视图缺失';return}
 editTarget.value=id;editReady.value=false;editBusy.value=true;error.value=''
 try{
  target.queryContext={...target.queryContext,definitionId:id}
  const status=session.runtime?.resolveView(statusKey.value);if(!status)throw Error('工作流状态视图缺失')
  await Promise.all([target.refresh(),status.refresh()]);if(target.loadingError)throw target.loadingError;if(status.loadingError)throw status.loadingError
  if(target.rows.length!==1||target.getPkKey(target.rows[0]!)!==id)throw Error('工作流定义不存在或身份不唯一')
  const row=target.rows[0]
  if(!row||target.fieldAccess(row,'workflow_key').read!=='visible'||typeof row['workflow_key']!=='string'||!row['workflow_key'].trim())throw Error('请先核对并完成工作流赋码')
  if(active&&own===generation)editReady.value=true
 }catch(cause){if(active&&own===generation)error.value=cause instanceof Error?cause.message:String(cause)}
 finally{if(active&&own===generation)editBusy.value=false}
}
type CronReadback = Readonly<{
  /** 中断前的原行、执行域与字段草稿复核。 */
  assertOriginal():void
  /** 只从已确认轮次取回原候选。 */
  read:NonNullable<ReturnType<typeof captureCronReadback>>
}>
const pendingCron = shallowRef<CronReadback>()
function cancelCronRequest(): void {
  if (!cronRequest.value) pendingCron.value = undefined
  cronRequest.value?.abort()
  cronRequest.value = undefined
}
const toolSummary=ref('')
async function inspectTools():Promise<void> {
  const view=editor(),dataSet=view?.dataSet,own=generation,id=editTarget.value
  if (!view || !dataSet || !canAssistCron.value || cronRequest.value) return
  const request=new AbortController()
  cronRequest.value=request
  toolSummary.value=''
  error.value=''
  try {
    const target=captureWorkflowCronTarget(view,id)
    const result=await inspectCronTools(dataSet,label=>pageService.showPrompt(label,'核对原 AI 工具'),request.signal)
    request.signal.throwIfAborted()
    target.assertCurrent()
    if (active && own===generation && id===editTarget.value && editor()===view) toolSummary.value=result
  } catch(cause) {
    if (!request.signal.aborted && active && own===generation && editTarget.value===id) error.value=cause instanceof Error?cause.message:String(cause)
  } finally {
    if (cronRequest.value===request) cronRequest.value=undefined
  }
}
async function assistCron(): Promise<void> {
  toolSummary.value=''
  const view = editor(), runtime = session.runtime, dataSet = view?.dataSet
  const id = editTarget.value, own = generation
  if (!view || !runtime || !dataSet || !canAssistCron.value || cronRequest.value) return
  const request = new AbortController()
  cronRequest.value = request
  error.value = ''
  try {
    const execution = readLowcodeExecutionProject()
    const target = captureWorkflowCronTarget(view, id)
    const pending=pendingCron.value
    const assertOriginal = pending?.assertOriginal ?? (()=>{execution.assertCurrent();target.assertCurrent()})
    const assertCurrent = () => {
      request.signal.throwIfAborted()
      execution.assertCurrent()
      if (!active || own !== generation || !session.isCurrent(runtime) || editor() !== view
        || id !== editTarget.value || !editReady.value || definitionLocked.value || conditionEditing.value) {
        throw Error('时间触发定义已变化，请重新生成候选')
      }
      pending?.assertOriginal()
      target.assertCurrent()
    }
    const requirement = pending ? undefined : await pageService.showPrompt('描述计划运行的时间，例如每天上午九点。', '生成时间表达式')
    if (requirement === null) return
    assertCurrent()
    let candidate: string
    try {
      if (pending) candidate = await pending.read(request.signal)
      else if (requirement) candidate = await requestWorkflowCronCandidate(dataSet,requirement,request.signal)
      else throw Error('请输入调度说明')
      assertCurrent()
      pendingCron.value = undefined
    } catch (cause) {
      if (!request.signal.aborted && active && own===generation && editTarget.value===id) {
        const read=captureCronReadback(dataSet)
        pendingCron.value=read ? {read,assertOriginal} : undefined
      }
      throw cause
    }
    const confirmed = await pageService.showConfirm(`采用 ${candidate}？这会更新定义草稿，保存后才提交。`, '确认时间表达式')
    if (!confirmed) return
    assertCurrent()
    target.apply(candidate)
  } catch (cause) {
    if (!request.signal.aborted && active && own === generation) {
      error.value = cause instanceof Error ? cause.message : String(cause)
    }
  } finally {
    if (cronRequest.value === request) cronRequest.value = undefined
  }
}
function closeDefinition(open:boolean):void{if(!open&&!definitionPending.value){cancelCronRequest();pendingCatalogRead.value=undefined;verifyRuns=undefined;triggerOpen.value=false;editTarget.value='';editReady.value=false}}
function cancelDefinition():void{if(definitionLocked.value)return;cancelCronRequest();try{editor()?.discardPendingChanges([editTarget.value]);error.value=pendingCatalogRead.value?'定义已保存，目录尚未核实。请重读定义目录。':'';revision.value++}catch(cause){error.value=cause instanceof Error?cause.message:String(cause)}}
function finishDefinition():void{
 if(definitionEditing.value)return
 if(pendingCatalogRead.value){
  pendingCatalogRead.value=undefined
  error.value='定义已保存，目录尚未核实。请刷新目录并按原定义与版本核对。'
 }
 closeDefinition(false)
}
async function saveDefinition():Promise<void>{
 if(conditionEditing.value){error.value='请先应用或取消触发条件编辑';return}
 const target=editor(),ds=session.runtime?.getDataSet(scenarioId.value),catalog=view.value,id=editTarget.value,own=generation
 if(editBusy.value||!editReady.value||!target||!ds)return
 if(target.queryContext['definitionId']!==id||target.rows.length!==1||target.getPkKey(target.rows[0]!)!==id){error.value='工作流定义编辑目标已变化';return}
 cancelCronRequest()
 editBusy.value=true;error.value=''
 let saved=false
 try{
  const rereading=pendingCatalogRead.value?.view===target&&pendingCatalogRead.value.id===id
  if(pendingCatalogRead.value&&!rereading)throw Error('待核对的定义与当前目标不一致')
  if(!rereading){
   if(!target.hasUnconfirmedSave&&!target.hasEditingChanges(id)&&!target.dirtyTracking.hasPendingChanges(id))
    throw Error('本次未提交定义变更')
   if(!target.hasUnconfirmedSave){
    try{
     const review=await LowcodeWorkflowDefinition.prepareLifecycle(target,id,ds.getView('workflowStatus'))
     if(!active||own!==generation||target!==editor()||id!==editTarget.value)return
     review.check()
     verifyRuns=review.verifyRuns
    }catch(cause){throw Error(`定义保存前核对失败：${cause instanceof Error?cause.message:String(cause)}`,{cause})}
   }
   if(await settleWorkflowSave(target,id)==='not-submitted')throw Error('本次未提交定义变更')
   if(!active||own!==generation||target!==editor()||id!==editTarget.value)return
   saved=true
   pendingCatalogRead.value={view:target,id,verify:undefined}
   pendingCatalogRead.value={view:target,id,verify:LowcodeWorkflowDefinition.captureCatalogReadback(target,id)}
  }
  saved=true
  const verify=pendingCatalogRead.value?.verify
  if(!catalog||!verify)throw Error('缺少工作流目录或原定义')
  const readback=await catalog.requestRefresh({defer:false})
  if(!active||own!==generation||target!==editor()||id!==editTarget.value||catalog!==view.value)return
  if(!readback.success||readback.refreshStatus!=='read')throw Error(readback.message??'目录未完成本次读取')
  verify(catalog)
  if(verifyRuns){
   const check=catalog.captureReadResult()
   await verifyRuns(()=>{
    if(!active||own!==generation||target!==editor()||id!==editTarget.value||catalog!==view.value)throw Error('原定义调用已变化')
    check()
    verify(catalog)
   })
   verifyRuns=undefined
  }
  if(pendingCatalogRead.value?.view===target&&pendingCatalogRead.value.id===id)pendingCatalogRead.value=undefined
 }
 catch(cause){if(active&&own===generation)error.value=(saved?'定义保存已确认，目录刷新失败：':'')+(cause instanceof Error?cause.message:String(cause))}
 finally{if(active&&own===generation){editBusy.value=false;revision.value++}}
}
function closeDesign(open:boolean):void{if(!open&&!designPending.value)designTarget.value=''}
function discardDesign():void{if(designPage.value?.busy||designPage.value?.unconfirmed)return;if(designPage.value?.discardChanges()===true)closeDesign(false)}
watch([scenarioId, projectId], async ([id, project]) => {
  const own = ++generation
  cancelCronRequest()
  ready.value = false; loading.value = true; error.value = ''; instanceSummary.value = ''; readingInstance.value = false
  creating.value=false;creationMessage.value=''
  designTarget.value=''; editTarget.value=''; editReady.value=false; editBusy.value=false
  pendingCatalogRead.value=undefined; verifyRuns=undefined; triggerOpen.value=false; conditionEditing.value=false
  unsubscribe?.(); view.value = undefined; session.dispose()
  try {
    if (!id) throw new Error('数据工作流入口缺少导航绑定的数据空间ID')
    if (!project || project === APPLICATION_CATALOG_PROJECT_ID) throw Error('数据工作流入口缺少正式应用身份')
    const execution = readLowcodeExecutionProject()
    if (project !== execution.projectId) throw Error('工作流目录导航与当前执行应用不一致')
    const current = session.acquire({pageId: 'workflow-definition-page', scenarioIds: [id], targetId: `${project}:${id}`,
      loadScenario: scenario => LowcodeWorkflowDefinition.loadCatalog(scenario)})
    await current.load()
    if (!active || own !== generation || !session.isCurrent(current)) return
    execution.assertCurrent()
    const dataSet = current.getDataSet(id)
    const catalog = current.resolveView(catalogKey.value)
    if (!dataSet || !catalog) throw Error('工作流目录视图缺失')
    view.value = catalog
    const changed=()=>revision.value++
    unsubscribe = dataSet.onAnyViewChange({selectedRowsChanged:changed,editingChanged:changed,rowsChanged:changed,requestStateChanged:changed,mutatingChanged:changed})
    if (active && own === generation && session.isCurrent(current)) {sparkProvide(SparkComponent.PAGE_RUNTIME, current); ready.value = true}
    dataSet.triggerAutoLoad()
  } catch (cause) {
    if (active && own === generation) {session.dispose(); error.value = cause instanceof Error ? cause.message : String(cause)}
  }
  finally {if (active && own === generation) loading.value = false}
}, {immediate: true})
onBeforeUnmount(() => {active = false; generation++; cancelCronRequest(); unsubscribe?.(); session.dispose()})
</script>

<style scoped>
.structured-catalog-page { display: grid; gap: 16px; padding: 24px; }
.structured-catalog-page h1 { margin: 0; font-size: 1.25rem; }
</style>
