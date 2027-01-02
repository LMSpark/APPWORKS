<!--
@module app:views/features/data-platform/data-set-management/ui/data-set-auth-page
职责：按目录传入的目标空间维护默认权限、功能标签和权限明细。
边界：只接受一个目标空间身份；读写走授权场景原 DataView，保存核回执。
AI用途：核对授权配置入口、原键回读和未知提交核验。
-->
<template>
  <RendererSection class="data-set-auth-page" :title="title" :bordered="false" :grid-columns="1" :grid-gap="16"
    :status="loading ? '正在读取数据空间授权…' : ''" :error="error">
    <template v-if="ready" #header-actions>
      <RendererButton v-if="unconfirmed" label="核验原提交" :disabled="busy" @click="verifyOriginal" />
      <RendererButton v-else label="保存" button-type="primary" :disabled="busy || !dirty" @click="save" />
    </template>
    <template v-if="ready && host">
      <DisplayAlert v-if="message" alert-type="warning" :closable="false" :show-icon="true" :title="message" />
      <RendererSection title="功能级默认权限" :bordered="true" :grid-columns="1">
        <label v-for="item in permissionOptions" :key="item.value" class="data-set-auth-page__choice">
          <input type="radio" name="default-permission" :value="item.value" :checked="permission === item.value"
            :disabled="busy || unconfirmed" @change="changePermission(item.value)">
          {{ item.label }}
        </label>
      </RendererSection>
      <RendererSection title="功能标签" :bordered="true" :grid-columns="1">
        <RendererButton label="新增" button-type="primary" :disabled="busy || unconfirmed" @click="beginNode('create')" />
        <RendererButton label="编辑" :disabled="busy || unconfirmed || !currentNodeId" @click="beginNode('edit')" />
        <RendererButton label="删除" button-type="danger" :disabled="busy || unconfirmed || !currentNodeId" @click="removeNode" />
        <p v-if="!nodes.length" role="status">暂无功能标签</p>
        <label v-for="node in nodes" :key="nodeId(node)" class="data-set-auth-page__choice">
          <input type="radio" name="function-node" :value="nodeId(node)" :checked="currentNodeId === nodeId(node)"
            :disabled="busy" @change="selectNode(nodeId(node))">
          {{ nodeName(node) }}
        </label>
      </RendererSection>
      <RendererSection title="资源模型" :bordered="true" :grid-columns="1">
        <label v-for="item in scopeOptions" :key="item.value" class="data-set-auth-page__choice">
          <input type="radio" name="resource-scope" :value="item.value" :checked="scope === item.value"
            :disabled="busy" @change="changeScope(item.value)">
          {{ item.label }}
        </label>
        <p v-if="!resources.length" role="status">暂无资源可显示</p>
        <RendererButton v-for="item in resources" :key="item.rowid" :label="item.name"
          :button-type="currentResourceId === item.rowid ? 'primary' : 'default'"
          :disabled="busy" @click="selectResource(item.rowid)" />
      </RendererSection>
      <RendererSection title="权限明细" :bordered="true" :grid-columns="1">
        <p v-if="!currentNodeId || !currentResource" role="status">请选择功能标签和资源模型</p>
        <template v-else-if="detailReady">
          <label class="data-set-auth-page__choice">
            <input type="checkbox" :checked="allowAdd" :disabled="busy || unconfirmed" @change="toggleAllowAdd">
            允许添加当前表
          </label>
          <RendererFilterExpression :data-view-key="detailKey" data-member="currentRow" field="AllowAddChildFilter"
            format="spark-json" display="inline" title="子级条件" :disabled="busy || unconfirmed" />
          <RendererFilterExpression v-if="permission !== 'all_visible'" :data-view-key="detailKey" data-member="currentRow"
            field="ShowFilter" format="spark-json" display="inline" title="显示条件" :disabled="busy || unconfirmed" />
          <RendererFilterExpression :data-view-key="detailKey" data-member="currentRow" field="AllowEditFilter"
            format="spark-json" display="inline" title="编辑条件" :disabled="busy || unconfirmed" />
          <RendererFilterExpression :data-view-key="detailKey" data-member="currentRow" field="AllowDeleteFilter"
            format="spark-json" display="inline" title="删除条件" :disabled="busy || unconfirmed" />
          <RendererFilterExpression :data-view-key="detailKey" data-member="currentRow" field="EditDataSaveFilter"
            format="spark-json" display="inline" title="保存条件" :disabled="busy || unconfirmed" />
          <div v-if="fields.length" class="data-set-auth-page__toolbar">
            <RendererButton label="全部必填" :disabled="busy || unconfirmed" @click="setAllEditMode('required')" />
            <RendererButton label="全部可编辑" :disabled="busy || unconfirmed" @click="setAllEditMode('editable')" />
            <RendererButton label="全部不编辑" :disabled="busy || unconfirmed" @click="setAllEditMode('none')" />
            <RendererButton label="全部显示" :disabled="busy || unconfirmed" @click="setAllShowMode('display')" />
            <RendererButton label="全部脱敏" :disabled="busy || unconfirmed" @click="setAllShowMode('masked')" />
            <RendererButton label="全部不显示" :disabled="busy || unconfirmed" @click="setAllShowMode('displayNone')" />
          </div>
          <div v-for="field in fields" :key="field.name" class="data-set-auth-page__field">
            <strong>{{ field.label }}</strong>
            <label><input type="radio" :name="`edit-${field.name}`" :checked="field.required"
              :disabled="busy || unconfirmed" @change="setEditMode(field.name, 'required')">必填</label>
            <label><input type="radio" :name="`edit-${field.name}`" :checked="field.editable && !field.required"
              :disabled="busy || unconfirmed" @change="setEditMode(field.name, 'editable')">可编辑</label>
            <label><input type="radio" :name="`edit-${field.name}`" :checked="!field.editable && !field.required"
              :disabled="busy || unconfirmed" @change="setEditMode(field.name, 'none')">不编辑</label>
            <label><input type="radio" :name="`show-${field.name}`" :checked="field.showMode === 'display'"
              :disabled="busy || unconfirmed" @change="setShowMode(field.name, 'display')">显示</label>
            <label><input type="radio" :name="`show-${field.name}`" :checked="field.showMode === 'masked'"
              :disabled="busy || unconfirmed" @change="setShowMode(field.name, 'masked')">脱敏显示</label>
            <label><input type="radio" :name="`show-${field.name}`" :checked="field.showMode === 'displayNone'"
              :disabled="busy || unconfirmed" @change="setShowMode(field.name, 'displayNone')">不显示</label>
          </div>
        </template>
      </RendererSection>
      <RendererDialog v-if="nodeDialog" :model-value="true" :title="nodeDialog.mode === 'create' ? '新增功能标签' : '编辑功能标签'"
        :width="420" :close-disabled="busy">
        <label>功能名称
          <input v-model="nodeDialog.name" maxlength="100" :disabled="busy">
        </label>
        <template #footer>
          <RendererButton label="取消" :disabled="busy" @click="nodeDialog = undefined" />
          <RendererButton label="确定" button-type="primary" :disabled="busy" @click="submitNode" />
        </template>
      </RendererDialog>
    </template>
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref, shallowRef, watch} from 'vue'
import {buildDataViewKey, type DataRow} from '@spark-appworks/spark-data'
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import * as SparkComponent from '@spark-appworks/spark-component'
import {loadLowcodeRuntimeScenario, readLowcodeExecutionProject} from '@/platform-adapters/data-space/runtime'
import {DataSetAuthHost, type DataSetAuthScope} from './data-set-auth-host'
import type {DataSetAuthFieldRow, DataSetAuthShowMode} from './data-set-auth-fields'
import type {DataSetAuthPageProps} from './data-set-auth-page.props'

const props = defineProps<DataSetAuthPageProps>()
const {PAGE_RUNTIME, RendererSection, RendererButton, RendererDialog, RendererFilterExpression, DisplayAlert,
  useSparkComponent, consumeRequiredPageService} = SparkComponent
const {sparkProvide, sparkRemove, sparkConsume} = useSparkComponent({type: 'data-set-auth-page'})
consumeRequiredPageService(sparkConsume, 'data-set-auth-page')
const session = new NativePageRuntimeSession({
  provide: current => sparkProvide(PAGE_RUNTIME, current),
  remove: () => sparkRemove(PAGE_RUNTIME),
})
const host = shallowRef<DataSetAuthHost>()
const loading = ref(false), ready = ref(false), busy = ref(false), error = ref(''), message = ref('')
const permission = ref(''), scope = ref<DataSetAuthScope>('space'), currentNodeId = ref(''), currentResourceId = ref('')
const fields = ref<DataSetAuthFieldRow[]>([]), detailReady = ref(false), revision = ref(0)
const nodeDialog = ref<{mode: 'create' | 'edit'; name: string}>()
const permissionOptions = [
  {label: '可见（页面默认功能）', value: 'edit'},
  {label: '可见（自动脱敏）', value: 'visible'},
  {label: '不可见（操作码）', value: 'none'},
  {label: '公众可见（自动脱敏）', value: 'all_visible'},
] as const
const scopeOptions = [
  {label: '本空间模型', value: 'space'},
  {label: '显示公共数据', value: 'public'},
  {label: '显示参照表', value: 'reference'},
  {label: '显示业务表', value: 'business'},
] as const
let generation = 0, active = true
const title = computed(() => host.value ? `数据空间授权 · ${host.value.spaceName()}` : '数据空间授权')
const dirty = computed(() => {revision.value; return host.value?.hasPending() === true})
const unconfirmed = computed(() => {revision.value; return host.value?.unconfirmed() === true})
const nodes = computed(() => {revision.value; return host.value?.nodes() ?? []})
const resources = computed(() => {revision.value; return host.value?.resources(scope.value) ?? []})
const currentResource = computed(() => resources.value.find(item => item.rowid === currentResourceId.value)
  ?? host.value?.resources('space').find(item => item.rowid === currentResourceId.value)
  ?? host.value?.resources('public').find(item => item.rowid === currentResourceId.value))
const detailKey = computed(() => buildDataViewKey('Base_FunctionDetail', 'default', '70E2F859E011F351D8BC0FF0411FFBA6'))
const allowAdd = computed(() => {
  revision.value
  const row = host.value?.detailRow()
  return row?.['allowAddData'] === 1 || row?.['allowAddData'] === true
})
const nodeId = (row: DataRow) => typeof row['rowid'] === 'string' ? row['rowid'] : ''
const nodeName = (row: DataRow) => typeof row['Nodetext'] === 'string' && row['Nodetext'].trim() ? row['Nodetext'] : nodeId(row)
const hasPending = () => host.value?.hasPending() === true
defineExpose({hasPending})

async function run(operation: (current: DataSetAuthHost) => Promise<void> | void): Promise<void> {
  const current = host.value
  if (!current || busy.value) return
  busy.value = true; message.value = ''
  try {await operation(current); revision.value++}
  catch (cause) {message.value = cause instanceof Error ? cause.message : String(cause)}
  finally {busy.value = false}
}

async function load(): Promise<void> {
  const own = ++generation
  ready.value = false; loading.value = true; error.value = ''; host.value = undefined
  session.dispose()
  try {
    const targetId = props.targetId
    if (!targetId.trim() || targetId !== targetId.trim()) throw new Error('数据空间授权缺少正式目标身份')
    const execution = readLowcodeExecutionProject()
    const projectId = execution.projectId
    if (!projectId) throw new Error('数据空间授权缺少执行域')
    const runtime = session.acquire({
      pageId: '/features/data-platform/data-set-management/ui/data-set-auth-page',
      scenarioIds: ['70E2F859E011F351D8BC0FF0411FFBA6'],
      targetId: `${projectId}:${targetId}`,
      loadScenario: id => loadLowcodeRuntimeScenario({projectId, scenarioId: id}),
    })
    await runtime.load()
    if (!active || own !== generation || !session.isCurrent(runtime)) return
    const next = new DataSetAuthHost(runtime, targetId)
    await next.load()
    if (!active || own !== generation || !session.isCurrent(runtime)) return
    host.value = next
    permission.value = next.defaultPermission()
    currentNodeId.value = ''
    currentResourceId.value = ''
    fields.value = []
    detailReady.value = false
    ready.value = true
    revision.value++
  } catch (cause) {
    if (active && own === generation) error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    if (active && own === generation) loading.value = false
  }
}

async function refreshDetail(): Promise<void> {
  const current = host.value
  const resource = currentResource.value
  if (!current || !currentNodeId.value || !resource) {
    detailReady.value = false
    fields.value = []
    return
  }
  await current.selectDetail(currentNodeId.value, resource)
  const detail = current.detailRow()
  if (!detail) await current.ensureDetail(currentNodeId.value, resource)
  const row = current.detailRow()
  if (row) current.view('Base_FunctionDetail').setCurrentRow(row)
  fields.value = current.fieldRows(resource).map(item => ({...item}))
  detailReady.value = true
}

function changePermission(value: string): void {
  void run(async current => {await current.ensureConfig(value); permission.value = value})
}
function changeScope(value: DataSetAuthScope): void {
  scope.value = value
  currentResourceId.value = ''
  detailReady.value = false
}
function selectNode(id: string): void {
  currentNodeId.value = id
  void run(() => refreshDetail())
}
function selectResource(id: string): void {
  currentResourceId.value = id
  void run(() => refreshDetail())
}
function beginNode(mode: 'create' | 'edit'): void {
  const current = nodes.value.find(row => nodeId(row) === currentNodeId.value)
  nodeDialog.value = {mode, name: mode === 'edit' && current ? nodeName(current) : ''}
}
function submitNode(): void {
  const dialog = nodeDialog.value
  if (!dialog) return
  void run(async current => {
    if (dialog.mode === 'create') await current.createNode(dialog.name)
    else {
      const row = current.nodes().find(item => nodeId(item) === currentNodeId.value)
      if (!row) throw new Error('请先选择一个功能标签')
      current.renameNode(row, dialog.name)
    }
    nodeDialog.value = undefined
  })
}
function removeNode(): void {
  void run(async current => {
    const row = current.nodes().find(item => nodeId(item) === currentNodeId.value)
    if (!row) throw new Error('请先选择一个功能标签')
    current.deleteNode(row)
    currentNodeId.value = ''
    detailReady.value = false
  })
}
function toggleAllowAdd(): void {
  void run(async current => {
    const resource = currentResource.value
    if (!resource || !currentNodeId.value) throw new Error('请选择功能标签和资源模型')
    const detail = await current.ensureDetail(currentNodeId.value, resource)
    const view = current.view('Base_FunctionDetail')
    const id = view.getPkKey(detail)
    if (id === undefined) throw new Error('权限明细主键不可读')
    view.updateEditingValue(id, 'allowAddData', allowAdd.value ? 0 : 1)
  })
}
function applyEditMode(item: DataSetAuthFieldRow, mode: 'required' | 'editable' | 'none'): DataSetAuthFieldRow {
  return {...item, required: mode === 'required', editable: mode !== 'none'}
}
function setEditMode(name: string, mode: 'required' | 'editable' | 'none'): void {
  fields.value = fields.value.map(item => item.name === name ? applyEditMode(item, mode) : item)
  persistFields()
}
function setAllEditMode(mode: 'required' | 'editable' | 'none'): void {
  fields.value = fields.value.map(item => applyEditMode(item, mode))
  persistFields()
}
function setShowMode(name: string, showMode: DataSetAuthShowMode): void {
  fields.value = fields.value.map(item => item.name === name ? {...item, showMode} : item)
  persistFields()
}
function setAllShowMode(showMode: DataSetAuthShowMode): void {
  fields.value = fields.value.map(item => ({...item, showMode}))
  persistFields()
}
function persistFields(): void {
  const current = host.value
  const detail = current?.detailRow()
  if (!current || !detail) return
  current.applyFields(detail, fields.value)
  revision.value++
}
function save(): void {
  void run(async current => {
    await current.save()
    permission.value = current.defaultPermission()
    await refreshDetail()
  })
}
function verifyOriginal(): void {
  void run(async current => {
    await current.verifyOriginal()
    permission.value = current.defaultPermission()
    await refreshDetail()
  })
}

watch(() => props.targetId, () => {void load()}, {immediate: true})
onBeforeUnmount(() => {active = false; generation++; session.dispose()})
</script>

<style scoped>
.data-set-auth-page {padding: 8px}
.data-set-auth-page__choice, .data-set-auth-page__field, .data-set-auth-page__toolbar {display: flex; gap: 12px; align-items: center; margin: 6px 0; flex-wrap: wrap}
</style>
