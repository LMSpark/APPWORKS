<!--
@module app:views/features/data-platform/structured-config/logic-view/ui/logic-view-design-page
职责：组织逻辑视图设计、参数维护、发布和输出退役。
边界：设计保存、发布核验与输出处理分别跟踪。
AI用途：沿当前设计目标判断待核操作，先处理原结果再继续发布。
-->
<template>
  <section class="structured-editor-page">
    <header><h1>逻辑视图设计</h1><p v-if="viewId">视图 ID：{{ viewId }}</p></header>
    <p v-if="loading" role="status">正在读取设计…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="ready">
      <RendererTabs :data-view-key="catalogKey" :model-value="activeTab" @update:model-value="value => activeTab = String(value)">
        <RendererTabPane :index="0" name="basic" label="视图基本信息" :data-view-key="catalogKey">
          <RendererForm :data-view-key="catalogKey" :children="basicFields" :grid-columns="1" :show-data-view-meta="false" />
          <h2>视图参数</h2>
          <p v-if="!parametersReady" role="status">正在读取视图参数…</p>
          <template v-else>
          <RendererTable :data-view-key="parameterKey" :children="parameterFields" :toolbar="parameterToolbar" :show-pagination="false" :show-data-view-meta="false" />
          <RendererButton :data-view-key="parameterKey" label="核验参数保存结果" :disabled="busy || parameterState.mutating || !parameterState.unknown" @click="verifyParameters" />
          <template v-if="parameterState.unknown && deleteId===undefined">
            <p role="status">参数保存结果未知。当前值不能确认原请求。</p>
            <RendererButton :data-view-key="parameterKey" label="退出参数核验" :disabled="busy || parameterState.mutating" @click="confirmParameterExit=true" />
          </template>
          <RendererButton :data-view-key="parameterKey" label="取消参数修改" :disabled="busy || parameterState.mutating || parameterState.unknown" @click="cancelParameters" />
          </template>
        </RendererTabPane>
        <RendererTabPane :index="1" name="design" label="视图数据设计" :data-view-key="designKey">
          <template v-if="designView">
      <LogicViewNodeEditor :view-key="designKey" :view="designView" :parameter-view-key="parameterKey" :metadata="metadataReady ? runtime?.getDataSet(LowcodeLogicView.parameterScenarioId) : undefined" :disabled="busy || publicationState.pending || designView.hasUnconfirmedSave || completeEditing" @editing-change="nodeEditing=$event" />
      <details><summary>完整设计</summary><RendererForm :data-view-key="designKey" :auto-columns="false" :show-data-view-meta="false" :grid-columns="1">
        <FieldJson field="designJson" label="完整设计" mode="tree" :height="360" :readonly="busy || publicationState.pending || nodeEditing" :on-editing-change="value=>completeEditing=value" />
      </RendererForm></details>
      <p v-if="publicationState.pending && publicationState.fileConfirmed" role="status">已回读当前设计，输出尚未完成。</p>
      <p v-else-if="publicationState.published" role="status">已回读当前设计，输出登记已核对。</p>
      <p v-else-if="publicationState.finished" role="status">本次发布已结束；已确认的设计不会回滚。</p>
      <RendererButton :data-view-key="designKey" :label="publicationState.needsVerification ? '核验发布结果' : publicationState.pending && publicationState.fileConfirmed ? '继续保存输出' : '保存设计'" button-type="primary" :disabled="busy || nodeEditing || completeEditing || !publicationState.canSave && !publicationState.needsVerification" @click="save" />
      <template v-if="publicationState.needsVerification && (designView.hasUnconfirmedSave || publicationState.canExitOutputs)">
        <p v-if="publicationState.canExitOutputs" role="status">输出登记结果未知。当前值不能确认原请求。</p>
        <p v-else role="status">原设计保存结果未知。读取当前内容不能确认原请求，输出尚未提交。</p>
        <RendererButton v-if="!confirmExit" :data-view-key="designKey" label="退出本次核验" :disabled="busy" @click="confirmExit=true" />
        <template v-else>
          <p v-if="publicationState.canExitOutputs">退出将丢弃本次输出草稿并重读登记。服务端操作不会撤销。</p>
          <p v-else>退出将丢弃本次设计和输出草稿，重新读取当前设计，不会撤销服务端操作。</p>
          <RendererButton :data-view-key="designKey" label="确认退出并重读" :disabled="busy" @click="exitVerification" />
          <RendererButton :data-view-key="designKey" label="保留原核验" :disabled="busy" @click="confirmExit=false" />
        </template>
      </template>
      <RendererButton v-if="publicationState.canAcceptCurrent" :data-view-key="designKey" label="采用当前正式结果并结束发布" :disabled="busy" @click="acceptCurrent" />
      <RendererButton v-if="publicationState.canRetireNotAppliedOutputs" :data-view-key="designKey" label="放弃未生效的输出修改" :disabled="busy" @click="retireOutputs" />
      <RendererButton v-if="publicationState.pending && publicationState.canCancelBeforeDispatch" :data-view-key="designKey" label="取消未提交输出" :disabled="busy" @click="cancelOutputs" />
      <RendererButton :data-view-key="designKey" label="放弃修改并重读" :disabled="busy || parameterState.unknown || designView?.hasUnconfirmedSave === true || publicationState.pending && !publicationState.canCancelBeforeDispatch" @click="reload" />
          </template>
          <template v-else><p role="alert">{{ designError }}</p><RendererButton :data-view-key="designKey" label="重试读取设计" :disabled="busy || parameterState.unknown" @click="retryDesign" /></template>
        </RendererTabPane>
      </RendererTabs>
      <RendererDialog v-if="confirmParameterExit" :data-view-key="parameterKey" :model-value="true" title="退出参数核验" :close-disabled="busy || parameterBusy" @update:model-value="open=>{if(!open)confirmParameterExit=false}">
        <p>退出将丢弃本次参数草稿并重读。原请求结果仍未知，服务端操作不会撤销。</p>
        <RendererButton :data-view-key="parameterKey" label="确认退出参数核验并重读" :disabled="busy || parameterState.mutating" @click="exitParameters" />
        <RendererButton :data-view-key="parameterKey" label="保留参数核验" :disabled="busy || parameterState.mutating" @click="confirmParameterExit=false" />
      </RendererDialog>
      <RendererDialog v-else-if="deleteId !== undefined" :data-view-key="parameterKey" :model-value="true" title="删除参数" :close-disabled="parameterBusy || parameterState.unknown" @update:model-value="open => {if (!open) cancelDelete()}">
        <p v-if="parameterState.unknown">参数删除结果未知。查不到记录不能确认原请求。</p>
        <p v-else>确定删除选中的视图参数？</p>
        <RendererButton v-if="parameterState.unknown" :data-view-key="parameterKey" label="退出参数核验" :disabled="busy || parameterState.mutating" @click="confirmParameterExit=true" />
        <RendererButton :data-view-key="parameterKey" :label="parameterState.unknown ? '核验删除结果' : '确认删除'" :disabled="parameterBusy" @click="confirmDelete" />
        <RendererButton :data-view-key="parameterKey" label="取消" :disabled="parameterBusy || parameterState.unknown" @click="cancelDelete" />
      </RendererDialog>
    </template>
  </section>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref, shallowRef, triggerRef, watch} from 'vue'
import {onBeforeRouteLeave, onBeforeRouteUpdate, useRoute} from 'vue-router'
import {useSystemPageDirtySource} from '@spark-appworks/spark-app'
import {buildDataViewKey, type SparkNode} from '@spark-appworks/spark-data'
import {FieldJson, RendererButton, RendererDialog, RendererForm, RendererTable, RendererTabs, RendererTabPane, type RToolbarProps} from '@spark-appworks/spark-component'
import LogicViewNodeEditor from './logic-view-node-editor.vue'
import {LOGIC_VIEW_DESIGN_VIEW} from '@/platform-adapters/resources/structured-config/logic-view/design-ops'
import {LowcodeLogicView} from '@/platform-adapters/resources/structured-config/logic-view/resource'
import {captureLogicViewExit} from '@/platform-adapters/resources/structured-config/logic-view/verification'
import {LogicViewPublication} from '@/platform-adapters/resources/structured-config/logic-view/output/publication'
import {useStagedDesignPage} from '@/views/features/data-platform/shared/model/use-staged-design-page'

const route = useRoute()
const scenarioId = computed(() => typeof route.meta['blueprintScenarioId'] === 'string' ? route.meta['blueprintScenarioId'] : '')
const viewId = computed(() => typeof route.query['viewId'] === 'string' ? route.query['viewId'] : '')
const designKey = computed(() => buildDataViewKey(LOGIC_VIEW_DESIGN_VIEW, 'default', scenarioId.value))
const catalogKey = computed(() => buildDataViewKey(LowcodeLogicView.catalogMetaName, 'editorTarget', scenarioId.value))
const parameterKey = buildDataViewKey(LowcodeLogicView.parameterModelName, LowcodeLogicView.parameterViewId, LowcodeLogicView.parameterScenarioId)
const activeTab = ref('basic'), revision = ref(0), parameterBusy = ref(false)
const confirmParameterExit=ref(false),exitOriginalParameter=shallowRef<()=>void>()
const confirmExit=ref(false),nodeEditing=ref(false),completeEditing=ref(false)
const publication=shallowRef<LogicViewPublication>()
const publicationState=computed(()=>{
 const command=publication.value
 return{pending:command?.pending===true,finished:command?.finished===true,published:command?.published===true,
  fileConfirmed:command?.fileConfirmed===true,needsVerification:command?.needsVerification===true,
  canExitOutputs:command?.canExitOutputs===true,canAcceptCurrent:command?.canAcceptCurrent===true,canRetireNotAppliedOutputs:command?.canRetireNotAppliedOutputs===true,
  canCancelBeforeDispatch:command?.canCancelBeforeDispatch===true,canSave:!command?.pending||command.canSave}
})
useSystemPageDirtySource({get isDirty(){return nodeEditing.value||completeEditing.value||publication.value?.pending===true}})
const retainInput=()=>!(nodeEditing.value||completeEditing.value||publication.value?.pending||parameterState.value.unknown||parameterBusy.value||parameterView.value?.mutating)
onBeforeRouteUpdate(retainInput)
onBeforeRouteLeave(retainInput)
const {runtime, designView, designError, loading, ready, busy, error, saveChanges, verifyOriginalSave, refreshDesign} = useStagedDesignPage({
  pageId: 'logic-view-design-page',
  scenarioId,
  scopeId: viewId,
  scopeField: 'viewId',
  designViewTable: LOGIC_VIEW_DESIGN_VIEW,
  runtimeOptions: input => LowcodeLogicView.editorRuntimeOptions({scenarioId: input.scenarioId, viewId: input.scopeId}),
  prepareRuntime: page => LowcodeLogicView.prepareEditor(page),
  hasPendingIntent:()=>publication.value?.pending===true,
  missingScopeMessage: '缺少 viewId 参数',
})
const parametersReady=ref(false),metadataReady=ref(false)
watch([ready,runtime,activeTab],async()=>{
 const page=runtime.value
 if(!ready.value||!page){parametersReady.value=false;metadataReady.value=false;return}
 metadataReady.value=!!page.getDataSet(LowcodeLogicView.parameterScenarioId)
 if(activeTab.value==='basic'?parametersReady.value:!!page.getDataSet(LowcodeLogicView.parameterScenarioId))return
 parameterBusy.value=true
 try{
  if(activeTab.value==='basic'){await LowcodeLogicView.ensureParameters(page);if(runtime.value===page)parametersReady.value=true}
  else await page.ensureScenarioLoaded(LowcodeLogicView.parameterScenarioId)
  if(runtime.value===page)metadataReady.value=true
 }
 catch(cause){if(runtime.value===page)error.value=cause instanceof Error?cause.message:String(cause)}
 finally{if(runtime.value===page)parameterBusy.value=false}
},{immediate:true})
const parameterView = computed(() => ready.value && parametersReady.value ? runtime.value?.resolveView(parameterKey) : undefined)
watch(runtime, () => {confirmExit.value=false;deletion.value = undefined;publication.value?.dispose();publication.value=undefined})
onBeforeUnmount(()=>publication.value?.dispose())
watch(parameterView, (view, _, cleanup) => {
  if (!view) return
  const bump = () => {revision.value++}
  const events = ['editingChanged', 'rowsChanged', 'mutatingChanged', 'currentRowChanged', 'requestStateChanged'] as const
  for (const event of events) view.events.on(event, bump)
  cleanup(() => {for (const event of events) view.events.off(event, bump)})
})
const parameterState = computed(() => {
  revision.value
  const view = parameterView.value
  return {pending: !!view && (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()),
    unknown: view?.hasUnconfirmedSave === true, mutating: view?.mutating === true || parameterBusy.value}
})
watch([parameterView,()=>parameterState.value.unknown],([view,unknown])=>{
 confirmParameterExit.value=false
 exitOriginalParameter.value=undefined
 if(!view||!unknown)return
 const target=view.dataSet?.saveJournal.views[0]
 if(target&&target.tableName===view.tableName&&target.viewId===view.viewId){
  exitOriginalParameter.value=captureLogicViewExit(view,target.ids)
 }
})
const basicFields: SparkNode[] = [{type: 'r-text', props: {field: 'name', label: '名称', readonly: true}},
  {type: 'r-text', props: {field: 'description', label: '摘要', readonly: true}}]
const parameterFields = computed<SparkNode[]>(()=>['parname', 'pardesc', 'testvalue'].map((field, index) => ({type: 'r-text',
  props: {field, label: ['参数名', '中文名', '测试值'][index], editOnDblclick: true, saveOnCellExit: true, readonly: parameterState.value.unknown || publicationState.value.canExitOutputs}})))
/** 删除确认只对应打开弹窗时的查询行，同键刷新也须重新确认。 */
type ParameterDeletion = Readonly<{id: string | number; isCurrent: () => boolean}>
const deletion = shallowRef<ParameterDeletion>()
const deleteId = computed(() => deletion.value?.id)
function requestParameterDeletion(): void {
  const view = parameterView.value, row = view?.currentRow
  if (!view || !row) return
  const id = view.getPkKey(row), parent = row['pid'], name = row['parname']
  if (id === undefined) return
  deletion.value = {id, isCurrent: () => parameterView.value === view && view.currentRow === row &&
    view.getPkKey(row) === id && row['pid'] === parent && row['parname'] === name}
}
const parameterToolbar = computed<RToolbarProps>(() => ({children: [
  {type: 'r-button', props: {label: '新增参数', action: 'append-row', setCurrentRowOnSuccess: true,
    appendPayload: {parname: '', pardesc: '', testvalue: ''}, disabled: busy.value || publicationState.value.canExitOutputs || parameterState.value.pending || parameterState.value.unknown || parameterState.value.mutating}},
  {type: 'r-button', props: {label: '删除参数', permAction: 'delete', disabled: busy.value || publicationState.value.canExitOutputs || parameterState.value.unknown || parameterState.value.mutating,
    onClick: requestParameterDeletion}},
]}))
async function runPublication(action:()=>Promise<void>|void):Promise<void>{
 if(busy.value||nodeEditing.value||completeEditing.value)return
 busy.value=true;error.value=''
 try{await action()}
 catch(cause){error.value=cause instanceof Error?cause.message:String(cause)}
 finally{busy.value=false;triggerRef(publication)}
}
async function exitVerification():Promise<void>{
 const command=publication.value
 if(!command||!confirmExit.value)return
 confirmExit.value=false
 if(command.canExitOutputs){await runPublication(()=>command.abandonOutputVerification());return}
 await runPublication(()=>command.abandonFileVerification())
 if(command===publication.value&&command.finished)await reload()
}
async function save(): Promise<void> {
 confirmExit.value=false
 await runPublication(async()=>{
  if(!publication.value?.pending){
   const page=runtime.value,id=viewId.value,view=designView.value,scenario=scenarioId.value
   if(!page||!view)throw Error('原设计工作区尚未读取完成')
   publication.value?.dispose()
   publication.value=new LogicViewPublication({page,viewId:id,assertCurrent:()=>{
    if(runtime.value!==page||viewId.value!==id||scenarioId.value!==scenario||designView.value!==view)throw Error('原设计发布目标已变化')
   }})
  }
  if(publication.value.needsVerification)await publication.value.verify()
  else await publication.value.save()
 })
}
async function acceptCurrent():Promise<void>{await runPublication(()=>publication.value?.acceptCurrentAndRetire())}
async function retireOutputs():Promise<void>{await runPublication(()=>publication.value?.retireNotAppliedOutputs())}
async function cancelOutputs():Promise<void>{await runPublication(()=>publication.value?.cancelBeforeDispatch())}
async function reload(): Promise<void> {
 if(parameterState.value.unknown)return
 if(busy.value||nodeEditing.value||completeEditing.value)return
 try{
  if(publication.value&&!publication.value.finished)publication.value.cancelBeforeDispatch()
  publication.value?.dispose();publication.value=undefined
  await refreshDesign({discardChanges:true})
 }catch(cause){error.value=cause instanceof Error?cause.message:String(cause);triggerRef(publication)}
}
async function retryDesign(): Promise<void> {if(!parameterState.value.unknown)await refreshDesign()}
async function exitParameters():Promise<void>{
 const view=parameterView.value,exit=exitOriginalParameter.value
 if(!view||!confirmParameterExit.value||busy.value||parameterState.value.mutating)return
 confirmParameterExit.value=false;parameterBusy.value=true;error.value=''
 try{
  if(!exit||view.queryContext['viewId']!==viewId.value)throw Error('缺少原参数核验目标')
  exit()
  deletion.value=undefined
  await view.refresh()
  if(view.loadingError)throw view.loadingError
  if(!view.isCompleteResult())throw Error('参数核验已退出，当前参数未完整读取')
 }catch(cause){if(parameterView.value===view)error.value=cause instanceof Error?cause.message:String(cause)}
 finally{parameterBusy.value=false;revision.value++}
}
async function verifyParameters(): Promise<void> {await verifyOriginalSave(parameterKey)}
function cancelParameters(): void {
  const view = parameterView.value
  if (!view || parameterState.value.mutating || view.hasUnconfirmedSave) return
  try {view.discardPendingChanges(); revision.value++}
  catch (cause) {error.value = cause instanceof Error ? cause.message : String(cause)}
}
function cancelDelete(): void {
  const view = parameterView.value, id = deleteId.value
  if (!view || id === undefined || parameterBusy.value || view.hasUnconfirmedSave) return
  try {if (view.dirtyTracking.pendingDeleteIds.has(id)) view.discardPendingChanges([id]); deletion.value = undefined; revision.value++}
  catch (cause) {error.value = cause instanceof Error ? cause.message : String(cause)}
}
async function confirmDelete(): Promise<void> {
  const view = parameterView.value, id = deleteId.value
  if (!view || id === undefined || parameterBusy.value) return
  parameterBusy.value = true
  try {
    if (!view.hasUnconfirmedSave && !view.dirtyTracking.pendingDeleteIds.has(id)) {
      if (!deletion.value?.isCurrent()) {
        deletion.value = undefined
        throw new Error('参数查询或目标已变化，请重新选择后确认删除')
      }
      const result = await view.removeRow(id)
      if (result === false || typeof result === 'object' && !result.success) throw new Error('参数删除未成功')
    }
    if (view.hasUnconfirmedSave) await verifyOriginalSave(parameterKey)
    else await saveChanges({viewKey: parameterKey, ids: [id]})
    if (!view.hasUnconfirmedSave && !view.dirtyTracking.pendingDeleteIds.has(id)) deletion.value = undefined
  } catch (cause) {error.value = cause instanceof Error ? cause.message : String(cause)}
  finally {parameterBusy.value = false; revision.value++}
}
</script>

<style scoped>
.structured-editor-page { display: grid; gap: 12px; padding: 24px; }
</style>
