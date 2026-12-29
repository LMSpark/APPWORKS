<!--
@module app:views/features/data-platform/structured-config/data-code/ui/data-code-list-page
职责：列出应用编码，衔接新增、编辑和设计返回后的目录读取。
边界：目录选择和设计中的未提交修改分别管理。
AI用途：通过原编码键打开设计，返回时刷新对应目录。
-->
<template>
  <RendererSection class="data-code-catalog" title="数据编码" :bordered="false" :grid-columns="1" :grid-gap="16"
    :status="loading ? '正在读取编码目录…' : ''" :error="error">
    <template v-if="ready" #header-actions>
      <RendererButton label="新增编码" button-type="primary" icon="Plus" :disabled="catalogLocked || !selectedApplication" @click="createCode" />
      <RendererButton label="方案设计" icon="Edit" :disabled="catalogLocked || !selectedApplication || !selected" @click="openEditor" />
      <RendererButton label="刷新" icon="Refresh" :disabled="catalogLocked" @click="refreshCatalog" />
    </template>
    <template v-if="ready">
      <DisplayAlert v-if="queryError" alert-type="error" :closable="false" :show-icon="true" :title="queryError" />
      <RendererForm :data-view-key="appsKey" :show-data-view-meta="false" :auto-columns="false" :grid-columns="3" label-width="80px">
        <FieldSelect :data-view-key="appsKey" data-member="value" :option-data-view-key="appsKey" label="应用" placeholder="请选择应用" :filterable="true"
          option-value-field="rowid" option-label-field="AppDesc" :option-label-fields="['AppDesc', 'AppName']" :disabled="catalogLocked" />
      </RendererForm>
      <div :inert="catalogLocked">
        <RendererTable :data-view-key="catalogKey" :children="fields" :filter="filter" :stripe="true" :border="true"
          :on-row-click="choose" :highlight-current-row="true" :show-data-view-meta="false" />
      </div>
      <RendererDialog v-if="designTarget?.call.reference.mode === 'modal'" :model-value="true" :title="designTarget.create ? '新增编码' : '编码方案设计'"
        :data-view-key="catalogKey" :width="960" :destroy-on-close="true" :close-disabled="designPending"
        @update:model-value="designTarget.close">
        <DataCodeEditor ref="designPage" v-bind="designTarget.inputs" @saved="designTarget.saved" />
        <template #footer>
          <RendererButton v-if="designPage?.hasPending" label="放弃修改并关闭" :disabled="designPage?.busy || designPage?.unconfirmed" @click="designTarget.discard" />
          <RendererButton label="关闭" :disabled="designPending" @click="designTarget.close(false)" />
        </template>
      </RendererDialog>
      <RendererSection v-else-if="designTarget" :title="designTarget.create ? '新增编码' : '编码方案设计'" :grid-columns="1">
        <template #header-actions>
          <RendererButton v-if="designPage?.hasPending" label="放弃修改并返回" :disabled="designPage?.busy || designPage?.unconfirmed" @click="designTarget.discard" />
          <RendererButton label="返回目录" :disabled="designPending" @click="designTarget.close(false)" />
        </template>
        <DataCodeEditor ref="designPage" v-bind="designTarget.inputs" @saved="designTarget.saved" />
      </RendererSection>
    </template>
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, defineAsyncComponent, onBeforeUnmount, ref, shallowRef, watch} from 'vue'
import {useRoute} from 'vue-router'
import {buildDataViewKey, type DataRow, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import {captureCodeDesignEntry} from '@/platform-adapters/resources/structured-config/data-code/design-entry'
import {parseApplicationPathScope} from '@/platform-adapters/application-access/application-scope'
import {NativePageRuntimeSession, type NativeChildCall} from '@spark-appworks/spark-app'
import * as SparkComponent from '@spark-appworks/spark-component'
import {LowcodeDataCode} from '@/platform-adapters/resources/structured-config/data-code/resource'

type RFilterProps = SparkComponent.RFilterProps
const {PAGE_RUNTIME, FieldSelect, RendererSection, RendererForm, RendererTable, RendererDialog, RendererButton, DisplayAlert, useSparkComponent, consumeRequiredPageService} = SparkComponent

const route = useRoute()
const {sparkProvide, sparkRemove, sparkConsume} = useSparkComponent({type: 'data-code-list-page'})
consumeRequiredPageService(sparkConsume, 'data-code-list-page')
const DataCodeEditor = defineAsyncComponent(() => import('./data-code-editor-page.vue'))
const designTarget = shallowRef<ReturnType<typeof bindDesign>>()
const opening = ref(false)
let entry: ReturnType<typeof captureCodeDesignEntry> | undefined
const designPage = ref<{hasPending: boolean; busy: boolean; unconfirmed: boolean; discardChanges: () => boolean}>()
const designPending = computed(() => designPage.value?.hasPending === true || designPage.value?.busy === true)
const session = new NativePageRuntimeSession({
  provide: current => sparkProvide(PAGE_RUNTIME, current),
  remove: () => sparkRemove(PAGE_RUNTIME),
})
const view = shallowRef<DataView>(), loading = ref(false), ready = ref(false), error = ref(''), revision = ref(0)
let unsubscribe: (() => void) | undefined, generation = 0, active = true
const catalogLocked = computed(() => loading.value || opening.value || !!designTarget.value)
const selectionState = computed(() => {
  revision.value
  return SparkComponent.readCatalogSelection(view.value, '当前查询无法读取所选编码身份')
})
const selected = computed(() => selectionState.value.id)
const scenarioId = computed(() => typeof route.meta['blueprintScenarioId'] === 'string' ? route.meta['blueprintScenarioId'] : '')
const catalogKey = computed(() => buildDataViewKey(LowcodeDataCode.catalogMetaName, 'default', scenarioId.value))
const appsKey = computed(() => buildDataViewKey('Base_AppSystemList', 'default', scenarioId.value))
const applicationSelection = computed(() => {
  revision.value
  const apps = session.runtime?.getDataSet(scenarioId.value)?.getView('Base_AppSystemList')
  return SparkComponent.readCatalogSelection(apps, '当前查询无法读取所选应用身份')
})
const selectedApplication = computed(() => applicationSelection.value.id)
const queryError = computed(() => {
  revision.value
  const apps = session.runtime?.getDataSet(scenarioId.value)?.getView('Base_AppSystemList')
  return view.value?.loadingError?.message ?? apps?.loadingError?.message ?? (applicationSelection.value.error || selectionState.value.error)
})
function applicationLabel(value: unknown): string {
  revision.value
  const apps = session.runtime?.getDataSet(scenarioId.value)?.getView('Base_AppSystemList')
  if (!apps || value === null || value === undefined || value === '') return ''
  const row = apps.rows.find(item => item['rowid'] === value)
  if (!row) return String(value)
  const desc = row['AppDesc'] ?? row['AppName']
  return typeof desc === 'string' && desc ? desc : String(value)
}
const fields = computed<SparkNode[]>(() => [
  {type: 'r-text', props: {field: 'AppID', label: '应用', readonly: true, minWidth: 180, showOverflowTooltip: true,
    displayFormatter: (value: unknown) => applicationLabel(value)}},
  {type: 'r-text', props: {field: 'Name', label: '名称', readonly: true, minWidth: 220, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'CodeDescription', label: '编码描述', readonly: true, minWidth: 320, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'CodeExample', label: '编码示例', readonly: true, minWidth: 180, showOverflowTooltip: true}},
  {type: 'r-select', props: {field: 'createuser', label: '创建人', readonly: true, width: 150,
    optionDataViewKey: buildDataViewKey('Base_UserInfo', 'default', scenarioId.value)}},
  {type: 'r-text', props: {field: 'createtime', label: '创建时间', readonly: true, width: 180}},
])
const filter = computed<RFilterProps>(() => ({autoFitMinWidth: '230px', children: [
  {type: 'r-text', props: {field: 'Name', label: '名称', placeholder: '按名称筛选', clearable: true}},
]}))
function choose(row: DataRow): void {
  if (catalogLocked.value) return
  view.value?.setSelectedRows([row])
}
function createCode(): void {
  if (!selectedApplication.value) return
  const id = crypto.randomUUID().replaceAll('-', '').toUpperCase()
  openDesign(id, true)
}
function openEditor(): void {
  if (selected.value) openDesign(selected.value, false)
}
async function openDesign(codeDesignId: string, create: boolean): Promise<void> {
  const origin = entry, applicationId = selectedApplication.value
  if (!origin || !applicationId || catalogLocked.value) return
  opening.value = true
  error.value = ''
  try {
    const call = await session.openChild(origin)
    if (entry !== origin || applicationId !== selectedApplication.value || (!create && selected.value !== codeDesignId)) {
      call.release()
      throw Error('目录选择已经变化，请重新选择编码')
    }
    designTarget.value = bindDesign(call, applicationId, {codeDesignId, create})
  } catch (cause) {
    if (entry === origin) error.value = cause instanceof Error ? cause.message : String(cause)
  } finally { if (entry === origin) opening.value = false }
}
async function refreshCatalog(): Promise<void> {
  if (catalogLocked.value || !view.value) return
  await readCatalog()
}
async function readCatalog(saved = false): Promise<void> {
  const own = generation, current = view.value
  if (!current) return
  error.value = ''
  try {
    const result = await current.requestRefresh({defer: false})
    if (result.refreshStatus !== 'read') throw new Error(result.message ?? '目录读取未完成')
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    if (active && own === generation && view.value === current) error.value = saved ? `保存已确认，目录回读失败：${message}` : message
  }
}
type DesignSelection = Readonly<{codeDesignId: string; create: boolean}>
function bindDesign(call: NativeChildCall, applicationId: string, selection: DesignSelection) {
  const inputs = Object.freeze({applicationId,...selection,call})
  const current = (): boolean => designTarget.value?.call === call
  const close = async (open: boolean, reason?: 'saved' | 'discarded'): Promise<void> => {
    if (open || !current() || designPage.value?.unconfirmed || (reason === 'discarded' ? designPage.value?.hasPending : designPending.value)) return
    call.release()
    designTarget.value = undefined
    if (reason === 'saved') await readCatalog(true)
  }
  const discard = async (): Promise<void> => {
    if (!current() || designPage.value?.busy || designPage.value?.unconfirmed || !designPage.value?.discardChanges()) return
    await close(false, 'discarded')
  }
  const saved = async (original: NativeChildCall): Promise<void> => {
    if (original === call && current()) await close(false, 'saved')
  }
  return {inputs, call, create:selection.create, close, discard, saved}
}
watch([scenarioId, () => route.meta['nodeId'], () => route.meta['blueprintEntry'],
  () => parseApplicationPathScope(route.path)?.projectId], async ([id,nodeId,blueprint,projectId]) => {
  const own = ++generation
  entry = undefined
  designTarget.value?.call.release()
  designTarget.value = undefined
  opening.value = false
  ready.value = false; loading.value = true; error.value = ''
  unsubscribe?.(); view.value = undefined
  session.dispose()
  try {
    if (!id) throw new Error('编码管理入口缺少导航绑定的数据空间ID')
    const origin = captureCodeDesignEntry({projectId,nodeId,scenarioId:id,blueprint:blueprint === true,
      assertCurrent: () => {
        if (!active || own !== generation || route.meta['nodeId'] !== nodeId || route.meta['blueprintEntry'] !== blueprint
          || scenarioId.value !== id || parseApplicationPathScope(route.path)?.projectId !== projectId) throw Error('原编码目录已关闭')
      }})
    await origin.verifyCatalog()
    const dataSet = await LowcodeDataCode.loadCatalog(id)
    if (!active || own !== generation) {dataSet.destroy(); return}
    const current = session.acquire({pageId: 'data-code-list-page', scenarioIds: [id], targetId: id,
      loadScenario: async () => dataSet})
    await current.load()
    if (!active || own !== generation || !session.isCurrent(current)) return
    await origin.verifyCatalog()
    dataSet.bindFormalQueryGuard(origin.assertCurrent)
    entry = origin
    view.value = dataSet.getView(LowcodeDataCode.catalogMetaName, 'default')
    unsubscribe = dataSet.onAnyViewChange({selectedRowsChanged: () => revision.value++, requestStateChanged: () => revision.value++})
    if (active && own === generation && session.isCurrent(current)) ready.value = true
    dataSet.triggerAutoLoad()
  } catch (cause) {if (active && own === generation) error.value = cause instanceof Error ? cause.message : String(cause)}
  finally {if (active && own === generation) loading.value = false}
}, {immediate: true})
onBeforeUnmount(() => {active = false; generation++; entry = undefined; designTarget.value?.call.release(); unsubscribe?.(); session.dispose()})
</script>

<style scoped>
.data-code-catalog {padding: 8px}
</style>
