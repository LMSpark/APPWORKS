<!--
@module app:views/features/data-platform/structured-config/logic-view/ui/logic-view-list-page
职责：提供逻辑视图目录、新建、编辑和设计入口。
边界：目录记录与设计节点分别定位，编辑状态由原视图管理。
AI用途：核对目录键与导航节点后进入设计，返回时刷新目录。
-->
<template>
  <div>
    <SparkPageRenderer v-if="runtime && host" :page-runtime="runtime" :route-snapshot="routeSnapshot" :host="host" :auto-load="false" />
    <RendererSection v-else title="逻辑视图" :bordered="false" :status="loading ? '正在读取逻辑视图目录…' : ''" :error="error" />
    <template v-if="ready">
      <RendererDialog v-if="editing" :data-view-key="catalogKey" :model-value="true" :title="editing.create ? '新增逻辑视图' : '编辑逻辑视图'"
        width="min(700px, 94vw)" :close-disabled="busy || pending || unconfirmed" @update:model-value="closeEditor">
        <DisplayAlert v-if="!editing.create" alert-type="info" :closable="false" title="现有视图暂不支持重命名，可修改描述。" />
        <RendererForm :data-view-key="catalogKey" :children="editorFields" :grid-columns="1" label-width="110px" :show-data-view-meta="false" />
        <template #footer>
          <RendererButton :data-view-key="catalogKey" :label="unconfirmed ? '核验目录保存结果' : '保存目录'" :disabled="busy" @click="saveCatalog" />
          <template v-if="unconfirmed && exitOriginal">
            <RendererButton v-if="!confirmExit" :data-view-key="catalogKey" label="退出目录核验" :disabled="busy" @click="confirmExit=true" />
            <template v-else>
              <p>退出将丢弃本次目录草稿并重读。原请求结果仍未知，服务端操作不会撤销。</p>
              <RendererButton :data-view-key="catalogKey" label="确认退出并重读" :disabled="busy" @click="exitCatalog" />
              <RendererButton :data-view-key="catalogKey" label="保留原核验" :disabled="busy" @click="confirmExit=false" />
            </template>
          </template>
          <RendererButton :data-view-key="catalogKey" label="取消" :disabled="busy || unconfirmed" @click="cancelEditor" />
        </template>
      </RendererDialog>
    </template>
  </div>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref, shallowRef, toRaw, watch} from 'vue'
import {useRoute} from 'vue-router'
import {buildDataViewKey, isDataRow, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import * as SparkComponent from '@spark-appworks/spark-component'
import {NativePageRuntimeSession, SYSTEM_PAGE_NAVIGATION_ID_QUERY, useSystemPageDirtySource} from '@spark-appworks/spark-app'
import {PageTool} from '@spark-appworks/spark-project-model'
import {captureLogicViewExit} from '@/platform-adapters/resources/structured-config/logic-view/verification'
import {LowcodeLogicView} from '@/platform-adapters/resources/structured-config/logic-view/resource'
import {buildApplicationPath, parseApplicationPathScope} from '@/platform-adapters/application-access/application-scope'
import rule from './catalog-tool/rule.json?raw'
import script from './catalog-tool/script.js?raw'
import style from './catalog-tool/style.css?raw'

const {PAGE_RUNTIME, RendererSection, SparkPageRenderer, RendererDialog, RendererForm, RendererButton, DisplayAlert, useSparkComponent, consumeRequiredPageService} = SparkComponent
const route = useRoute()
const {sparkProvide, sparkRemove, sparkConsume} = useSparkComponent({type: 'logic-view-list-page'})
consumeRequiredPageService(sparkConsume, 'logic-view-list-page')
const session = new NativePageRuntimeSession({
  provide: () => undefined,
  remove: () => sparkRemove(PAGE_RUNTIME),
})
const view = shallowRef<DataView>(), loading = ref(false), ready = ref(false), error = ref(''), revision = ref(0)
const confirmExit=ref(false),exitOriginal=shallowRef<()=>void>()
const busy = ref(false), editing = ref<{id: string | number; create: boolean}>()
const pending = computed(() => {revision.value; return view.value?.hasEditingChanges() === true || view.value?.dirtyTracking.hasPendingChanges() === true})
const unconfirmed = computed(() => {revision.value; return view.value?.hasUnconfirmedSave === true})
useSystemPageDirtySource({get isDirty() {return busy.value || pending.value || unconfirmed.value}})
let unsubscribe: (() => void) | undefined, generation = 0, active = true
const selectionState = computed(() => {
  revision.value
  try {
    const values = view.value?.getSelectedValues() ?? []
    return {id: values.length === 1 && typeof values[0] === 'string' ? values[0] : '', error: ''}
  } catch {
    return {id: '', error: '当前查询无法读取所选视图身份'}
  }
})
const selected = computed(() => selectionState.value.id)
const scenarioId = computed(() => typeof route.meta['blueprintScenarioId'] === 'string' ? route.meta['blueprintScenarioId'] : '')
const catalogKey = computed(() => buildDataViewKey(LowcodeLogicView.catalogMetaName, 'default', scenarioId.value))
const designPath = '/features/data-platform/structured-config/logic-view/ui/logic-view-design-page'
const listLocked = computed(() => loading.value || busy.value || !!editing.value || pending.value || unconfirmed.value)
const runtime = computed(() => ready.value ? session.runtime : undefined)
const routeSnapshot = computed(() => {
  const {path, fullPath, name, params, query, hash} = route
  return {path, fullPath, name: name ?? null, params, query, hash}
})
const host = computed(() => {
  const current = runtime.value
  if (!current) return undefined
  const assertCurrent = () => {
    if (!active || !session.isCurrent(current)) throw new Error('逻辑视图目录运行实例已失效')
  }
  return {runtime: current, assertCurrent, async invoke(command: string, input: unknown) {
    assertCurrent()
    if (command === 'logicView.catalog.connect') return {
      state: () => ({error: error.value || selectionState.value.error, locked: listLocked.value, selected: !!selected.value, editing: !!editing.value}),
    }
    if (listLocked.value) return undefined
    if (command === 'logicView.catalog.select' && isDataRow(input)) {
      const target = view.value
      const original = toRaw(input)
      if (target?.rows.includes(original)) {
        target.setCurrentRow(original)
        target.setSelectedRows([original])
      }
    }
    if (command === 'logicView.catalog.create') await createView()
    if (command === 'logicView.catalog.edit') editCatalog()
    if (command === 'logicView.catalog.design' && selected.value) return designTarget(selected.value)
    if (command === 'logicView.catalog.refresh') await refreshCatalog()
    return undefined
  }}
})
async function refreshCatalog(): Promise<void> {
  const target = view.value
  if (listLocked.value || !target) return
  try {await target.refresh()}
  catch (cause) {if (view.value === target) error.value = cause instanceof Error ? cause.message : String(cause)}
}
const editorFields = computed<SparkNode[]>(() => [
  {type: 'r-select', props: {field: 'sysid', label: '应用系统', readonly: busy.value || unconfirmed.value || !editing.value?.create, optionDataViewKey: buildDataViewKey('Base_AppSystemList', 'default', scenarioId.value)}},
  {type: 'r-text', props: {field: 'name', label: '视图名称', readonly: busy.value || unconfirmed.value || !editing.value?.create}},
  {type: 'r-text', props: {field: 'description', label: '描述', readonly: busy.value || unconfirmed.value}},
])
async function createView(): Promise<void> {
  const target = view.value, own = generation
  if (!target || busy.value || editing.value || pending.value || unconfirmed.value) return
  busy.value = true; error.value = ''
  try {
    const row = await target.addRow({name: '', description: '', sysid: ''}), id = target.getPkKey(row)
    if (id === undefined) throw new Error('新增视图缺少正式身份')
    if (!active || own !== generation || view.value !== target) return
    editing.value = {id, create: true}; target.setCurrentRow(row); target.setSelectedRows([row])
  } catch (cause) {if (active && own === generation) error.value = cause instanceof Error ? cause.message : String(cause)}
  finally {if (active && own === generation) {busy.value = false; revision.value++}}
}
function editCatalog(): void {
  const target = view.value, row = target?.rows.find(item => target.getPkKey(item) === selected.value)
  if (!target || !row || busy.value || editing.value || pending.value) return
  if (target.editActionState(row) !== 'enabled') {error.value = '当前查询不允许编辑此视图'; return}
  target.setCurrentRow(row); editing.value = {id: target.getPkKey(row)!, create: false}
}
async function saveCatalog(): Promise<void> {
  const target = view.value, edit = editing.value, current = session.runtime?.getDataSet(scenarioId.value), own = generation
  if (!target || !edit || !current || busy.value) return
  busy.value = true; error.value = ''
  try {
    confirmExit.value=false
    if (target.dataSet !== current) throw new Error('目录原保存视图已失效')
    if (target.hasUnconfirmedSave) {
      const {batchId, views} = current.saveJournal
      if (!batchId || views.length !== 1 || !views.some(item => item.state === 'unknown' && item.tableName === target.tableName && item.viewId === target.viewId
        && item.ids.length === 1 && item.ids[0] === edit.id)) throw new Error('请从原目录记录核验保存结果')
      const result = await current.verifySaveJournalAndRead({batchId, receiptViews: [target], readbackViews: [], requireOriginalReceipt:true})
      if (result.settlement !== 'confirmed') {
        const cause = result.verificationError ?? result.journal.originalError
        if (result.settlement === 'not-applied') {
          current.releaseSettledSaveJournal(batchId)
          throw new Error('原目录保存明确未生效，已保留草稿，请重新确认保存', {cause})
        }
        throw cause ?? new Error('原目录保存未完整确认')
      }
    } else {
      exitOriginal.value=undefined
      const result = await current.saveRecord(target, edit.id).catch((cause:unknown)=>{
        if(active&&own===generation&&target.hasUnconfirmedSave)exitOriginal.value=captureLogicViewExit(target,[edit.id])
        throw cause
      })
      if ((edit.create ? result.createdCount : result.savedCount) !== 1) throw new Error('原记录没有已确认的保存回执')
      if (result.followUpError && active && own === generation) error.value = `目录已确认，但后续处理失败：${result.followUpError.message}`
    }
    if (active && own === generation && !target.hasUnconfirmedSave && !target.hasEditingChanges(edit.id) && !target.dirtyTracking.hasPendingChanges()) editing.value = undefined
  } catch (cause) {if (active && own ===generation) error.value = cause instanceof Error ? cause.message : String(cause)}
  finally {if (active && own === generation) {busy.value = false; revision.value++}}
}
async function exitCatalog():Promise<void>{
 const target=view.value,exit=exitOriginal.value,own=generation
 if(!target||!exit||busy.value||!confirmExit.value||!editing.value)return
 busy.value=true;confirmExit.value=false
 try{
  exit()
  exitOriginal.value=undefined;editing.value=undefined;error.value=''
  await target.refresh()
  if(target.loadingError)throw target.loadingError
 }catch(cause){if(active&&own===generation)error.value=cause instanceof Error?cause.message:String(cause)}
 finally{if(active&&own===generation){busy.value=false;revision.value++}}
}
function cancelEditor(): void {
  if (busy.value || unconfirmed.value || !editing.value) return
  try {view.value?.discardPendingChanges([editing.value.id]); editing.value = undefined; error.value = ''; revision.value++}
  catch (cause) {error.value = cause instanceof Error ? cause.message : String(cause)}
}
function closeEditor(open: boolean): void {if (!open && !busy.value && !pending.value && !unconfirmed.value) editing.value = undefined}
function navigationNodeId(): string {
  const nodeId = route.meta['nodeId']
  return route.meta['systemPageIdentityState'] === 'resolved' && typeof nodeId === 'string' ? nodeId.trim() : ''
}
function designTarget(viewId: string) {
  const nodeId = navigationNodeId()
  if (!scenarioId.value || !nodeId) {
    error.value = '缺少导航绑定的数据空间ID'
    return
  }
  const scope = parseApplicationPathScope(route.path)
  const path = scope ? buildApplicationPath(scope, designPath) : designPath
  return {path, query: {viewId, [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: nodeId}}
}
watch(scenarioId, async id => {
  confirmExit.value=false;exitOriginal.value=undefined
  const own = ++generation
  ready.value = false; loading.value = true; busy.value = false; editing.value = undefined; error.value = ''
  unsubscribe?.(); view.value = undefined; session.dispose()
  try {
    if (!id) throw new Error('逻辑视图入口缺少导航绑定的数据空间ID')
    const dataSet = await LowcodeLogicView.loadCatalog(id)
    if (!active || own !== generation) {dataSet.destroy(); return}
    const tool = new PageTool({pageId: 'logic-view-list-page'})
    tool.hydrateFileText('rule.json', rule)
    tool.hydrateFileText('script.js', script)
    tool.hydrateFileText('style.css', style)
    tool.markLoaded()
    const current = session.acquire({tool, scenarioIds: [id], mainScenarioId: id, targetId: id,
      loadScenario: async () => dataSet})
    await current.load()
    const results=await Promise.allSettled(['Base_DataViewList','Base_UserInfo','Base_AppSystemList'].map(async name=>{const catalogView=dataSet.getView(name);if(!catalogView)throw Error('逻辑视图目录缺少正式视图');await catalogView.refresh();if(catalogView.loadingError)throw catalogView.loadingError}))
    const failure=results.find(result=>result.status==='rejected');if(failure?.status==='rejected')throw failure.reason
    if (!active || own !== generation || !session.isCurrent(current)) return
    view.value = dataSet.getView(LowcodeLogicView.catalogMetaName, 'default')
    unsubscribe = dataSet.onAnyViewChange({selectedRowsChanged: () => revision.value++, rowsChanged: () => revision.value++, editingChanged: () => revision.value++, requestStateChanged: () => revision.value++})
    if (active && own === generation && session.isCurrent(current)) {sparkProvide(PAGE_RUNTIME, current); ready.value = true}
  } catch (cause) {if (active && own === generation) error.value = cause instanceof Error ? cause.message : String(cause)}
  finally {if (active && own === generation) loading.value = false}
}, {immediate: true})
onBeforeUnmount(() => {active = false; generation++; unsubscribe?.(); session.dispose()})
</script>
