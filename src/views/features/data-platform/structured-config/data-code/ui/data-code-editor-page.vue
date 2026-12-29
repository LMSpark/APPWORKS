<!--
@module app:views/features/data-platform/structured-config/data-code/ui/data-code-editor-page
职责：编辑数据编码方案的业务表、编码段规则和示例。
边界：原节点及业务表决定规则目标，示例刷新不确认保存。
AI用途：按编码段类别选择规则弹窗，核对业务表后用原视图保存。
-->
<template>
  <section class="structured-editor-page">
    <h1>编码方案设计</h1>
    <p v-if="loading" role="status">正在读取编码设计…</p>
    <p v-if="error || queryError" role="alert">{{ error || queryError }}</p>
    <p v-if="usage" role="status">{{ usage }}</p>
    <p v-if="unconfirmed" role="status">保存结果尚未确认，请核验保存结果。</p>
    <p v-if="newDefinition" role="status">先保存主定义，再进入设计维护分段。</p>
    <p v-if="missingDefinition" role="alert">当前应用下未找到该编码设计</p>
    <template v-if="hasDefinition">
      <RendererForm :data-view-key="mainKey" :show-data-view-meta="false" :auto-columns="false" :grid-columns="2">
        <FieldText field="Name" label="名称" :readonly="saving" />
        <FieldText field="BusTableName" label="业务表" :readonly="true" />
        <RendererButton label="设置业务表及其字段" :disabled="busy || unconfirmed" @click="openBusinessTable" />
        <FieldText field="CodeDescription" label="编码描述" :readonly="true" />
        <FieldText field="CodeExample" label="编码示例" :readonly="true" />
        <RendererButton label="刷新示例" :data-view-key="mainKey" :disabled="busy || unconfirmed" @click="refreshExample" />
      </RendererForm>
      <CodeSegmentEditor ref="segmentEditor" :data-view-key="nodesKey" :interaction-locked="saving || loading || !!openDialog" @select="openRule" />
      <div class="structured-editor-actions">
        <RendererButton :label="unconfirmed ? '核验保存结果' : '保存设计'" button-type="primary" :disabled="busy" @click="save" />
        <RendererButton label="核对业务占用" :disabled="busy || unconfirmed || newDefinition" @click="checkUsage" />
        <RendererButton label="取消修改" :disabled="busy || unconfirmed" @click="cancel" />
        <RendererButton label="编码类选择…" :disabled="busy || unconfirmed" @click="openCurrentClass" />
        <RendererButton label="初始化数据…" :disabled="busy" @click="openInitialization" />
      </div>
    </template>
    <CodeClassSelectorDialog v-if="openDialog === 'classSelector' && ruleTarget" :data-view-key="nodesKey" :node-id="ruleTarget.nodeId" @close="closeRule" />
    <ParentCodeDialog v-if="openDialog === 'parentCode' && ruleTarget" :data-view-key="nodesKey" :node-id="ruleTarget.nodeId" :bus-table-rowid="ruleTarget.busTableRowid" @close="closeRule" />
    <SequenceSelectorDialog v-if="openDialog === 'sequence' && ruleTarget" :data-view-key="nodesKey" :node-id="ruleTarget.nodeId" @close="closeRule" />
    <TimeStringDialog v-if="openDialog === 'timeString' && ruleTarget" :data-view-key="nodesKey" :node-id="ruleTarget.nodeId" :bus-table-rowid="ruleTarget.busTableRowid" @close="closeRule" />
    <CodeInitDialog v-if="openDialog === 'codeInit'" :data-view-key="mainKey" @close="openDialog = ''" />
    <CodeReferenceTableDialog v-if="openDialog === 'businessTable' && businessTarget" :data-view-key="mainKey" :record-id="businessTarget.id"
      target-kind="business" :validate-target="validateBusinessTarget" @close="closeBusinessTable" />
  </section>
</template>
<script setup lang="ts">
import {computed, onBeforeUnmount, ref, shallowRef, watch} from 'vue'
import {onBeforeRouteLeave, onBeforeRouteUpdate} from 'vue-router'
import {buildDataViewKey, RequestState, type DataRow, type DataSet} from '@spark-appworks/spark-data'
import {NativePageRuntimeSession, type NativeChildCall} from '@spark-appworks/spark-app'
import {PAGE_RUNTIME, FieldText, RendererForm, RendererButton, useSparkComponent} from '@spark-appworks/spark-component'
import {LowcodeDataCode} from '@/platform-adapters/resources/structured-config/data-code/resource'
import {codeNodeTypeLabel, getCodeInitializationPlan} from '@spark-appworks/spark-numbering'
import {inspectCodeUsage} from '@/platform-adapters/resources/structured-config/data-code/allocation-readback'
import {saveDataCodeDesign} from '@/platform-adapters/resources/structured-config/data-code/design-ops'
import {readCodeRuleBusinessTable} from '@/platform-adapters/resources/structured-config/data-code/rule-target'
import CodeClassSelectorDialog from './code-class-selector-dialog.vue'
import CodeInitDialog from './code-init-dialog.vue'
import ParentCodeDialog from './parent-code-dialog.vue'
import SequenceSelectorDialog from './sequence-selector-dialog.vue'
import TimeStringDialog from './time-string-dialog.vue'
import CodeReferenceTableDialog from './code-reference-table-dialog.vue'
import CodeSegmentEditor from './code-segment-editor.vue'
const props = defineProps<{
  /** 目录持有的原调用，不接受独立路由补造。 */
  call: NativeChildCall
  /** 被管理应用，不改变宿主执行应用。 */
  applicationId: string
  /** 原设计主键，新增由发起目录生成。 */
  codeDesignId: string
  /** 只消费目录显式选择的新增模式。 */
  create: boolean
}>()
const emit = defineEmits<{saved: [original: NativeChildCall]}>()
const openDialog = ref(''), error = ref(''), saving = ref(false), revision = ref(0)
const ruleTarget = shallowRef<{nodeId: string | number; busTableRowid: string}>()
const businessTarget = shallowRef<{id: string | number; row: DataRow; generation: number; tableId: unknown; create: boolean}>()
function closeRule(): void {openDialog.value = ''; ruleTarget.value = undefined}
const {sparkProvide, sparkRemove} = useSparkComponent({type: 'data-code-editor-page'})
const session = new NativePageRuntimeSession({
  provide: () => undefined,
  remove: () => sparkRemove(PAGE_RUNTIME),
})
const scene = LowcodeDataCode.designScenarioId
const dataSet = shallowRef<DataSet>()
const segmentEditor = ref<InstanceType<typeof CodeSegmentEditor>>()
const usage = ref('')
const opening = ref(false)
let unsubscribe: (() => void) | undefined, generation = 0, active = true
const applicationId = computed(() => props.applicationId)
const codeDesignId = computed(() => props.codeDesignId)
const mainKey = buildDataViewKey('Base_CodeDesign', 'default', scene), nodesKey = buildDataViewKey('Base_CodeNodeDesign', 'default', scene)
const main = computed(() => dataSet.value?.getView('Base_CodeDesign')), nodes = computed(() => dataSet.value?.getView('Base_CodeNodeDesign'))
const loading = computed(() => {revision.value; return opening.value || !!dataSet.value && Object.values(dataSet.value.tables).some(table => table.viewList.some(view =>
  view.requestState === RequestState.Preparing || view.requestState === RequestState.Loading))})
const busy = computed(() => saving.value || loading.value || !!openDialog.value || segmentEditor.value?.busy === true)
const unconfirmed = computed(() => {revision.value; return [main.value, nodes.value].some(view => view?.hasUnconfirmedSave === true)})
const newDefinition = computed(() => {revision.value; return (main.value?.dirtyTracking.pendingCreateIds.size ?? 0) > 0})
const hasDefinition = computed(() => {revision.value; return main.value?.rows.length === 1})
const missingDefinition = computed(() => {revision.value; return main.value?.requestState === RequestState.Loaded && !main.value.rows.length})
const queryError = computed(() => {revision.value; return Object.values(dataSet.value?.tables ?? {}).flatMap(table => table.viewList)
  .find(view => view.loadingError)?.loadingError?.message ?? ''})
const hasPending = computed(() => {revision.value; return saving.value || !!openDialog.value || segmentEditor.value?.busy === true || [main.value, nodes.value].some(view =>
  view && (view.hasUnconfirmedSave || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()))})
defineExpose({hasPending, busy, unconfirmed, discardChanges: cancel})
onBeforeRouteLeave(() => !hasPending.value)
onBeforeRouteUpdate(() => !hasPending.value)
function openBusinessTable(): void {
  if (busy.value || unconfirmed.value) return
  try {
    const view = main.value, row = view?.currentRow, id = row ? view?.getPkKey(row) : undefined
    if (!view || !row || id === undefined) throw new Error('编码业务表目标缺失')
    for (const field of ['BusTableRowid', 'BusTableName', 'KeyFields']) {
      const access = view.fieldAccess(row, field)
      if (access.read !== 'visible' || access.write !== 'allowed') throw new Error('业务表映射字段不可读写')
    }
    businessTarget.value = {id, row, generation, tableId: (view.getEditingRow(id) ?? row)['BusTableRowid'], create: props.create === true}
    validateBusinessTarget(); openDialog.value = 'businessTable'
  } catch (cause) {businessTarget.value = undefined; error.value = cause instanceof Error ? cause.message : String(cause)}
}
function validateBusinessTarget(): void {
  const target = businessTarget.value, view = main.value, row = view?.currentRow
  if (!active || !target || target.generation !== generation || target.create !== (props.create === true) || !view || !row
    || session.runtime?.resolveView(mainKey) !== view || row !== target.row || view.getPkKey(row) !== target.id
    || view.queryContext['applicationId'] !== applicationId.value || view.queryContext['codeDesignId'] !== codeDesignId.value
    || view.hasUnconfirmedSave || view.mutating || view.fieldAccess(row, 'AppID').read !== 'visible'
    || (view.getEditingRow(target.id) ?? row)['AppID'] !== applicationId.value
    || (view.getEditingRow(target.id) ?? row)['BusTableRowid'] !== target.tableId) throw new Error('业务表编辑目标已改变，请重新打开')
}
function closeBusinessTable(): void {businessTarget.value = undefined; openDialog.value = ''}
function openInitialization():void {
  if(!dataSet.value||busy.value)return
  try{getCodeInitializationPlan(dataSet.value);openDialog.value='codeInit'}catch(cause){error.value=cause instanceof Error?cause.message:String(cause)}
}
function openCurrentClass(): void {
  const row = nodes.value?.currentRow
  if (!row || !dataSet.value || !nodes.value || nodes.value.fieldAccess(row, 'NodeType').read !== 'visible'
    || codeNodeTypeLabel(dataSet.value, (nodes.value.getEditingRow(nodes.value.getPkKey(row)!) ?? row)['NodeType']) !== '分类字符串') {error.value = '请选择分类字符串编码段'; return}
  openRule(row)
}
function openRule(row: DataRow): void {
  if (busy.value || unconfirmed.value || !nodes.value || !main.value || !dataSet.value || !row || typeof row !== 'object') return
  const owner = main.value.currentRow
  if (!owner || nodes.value.fieldAccess(row, 'NodeType').read !== 'visible') return
  const label = codeNodeTypeLabel(dataSet.value, (nodes.value.getEditingRow(nodes.value.getPkKey(row)!) ?? row)['NodeType'])
  const dialog = label.includes('时间字符串') ? 'timeString' : label === '父编码串' ? 'parentCode' : label === '顺序号串' ? 'sequence' : label === '分类字符串' ? 'classSelector' : ''
  if (!dialog) {error.value = '该类型规则尚未恢复'; return}
  const needsBusinessFields = dialog === 'timeString' || dialog === 'parentCode'
  const nodeId = nodes.value.getPkKey(row)
  if (typeof nodeId !== 'string' && typeof nodeId !== 'number') {error.value = '缺少编码段身份'; return}
  try {ruleTarget.value = {nodeId, busTableRowid: needsBusinessFields ? readCodeRuleBusinessTable(dataSet.value,nodeId) : ''}; openDialog.value = dialog}
  catch(cause){error.value=cause instanceof Error?cause.message:String(cause)}
}
watch([applicationId, codeDesignId, () => props.create, () => props.call], async ([app, code, create, call]) => {
  const own = ++generation
  unsubscribe?.(); dataSet.value = undefined; session.dispose()
  usage.value = ''; error.value = ''; openDialog.value = ''; businessTarget.value = undefined; opening.value = true; saving.value = false
  try {
    if (!app?.trim() || !code?.trim() || !call || call.reference.scenarioId !== scene) {
      throw new Error('编码设计须由目录提供原调用、applicationId 和 codeDesignId')
    }
    call.assertCurrent()
    const loaded = await LowcodeDataCode.loadEditor(scene)
    if (!active || own !== generation) {loaded.destroy(); return}
    let current: ReturnType<NativePageRuntimeSession['acquire']>
    try {
      await call.verify()
      if (!active || own !== generation) {loaded.destroy(); return}
      loaded.bindFormalQueryGuard(call.assertCurrent)
      current = session.acquire({pageId: call.reference.pageId, scenarioIds: [scene, LowcodeDataCode.referenceScenarioId],
        deferredScenarioIds: [LowcodeDataCode.referenceScenarioId], targetId: `${app}:${code}`,
        scenarioInputs: {[scene]: {applicationId: app, codeDesignId: code}},
        loadScenario: async id => {
          if (id === scene) return loaded
          if (id === LowcodeDataCode.referenceScenarioId) {
            await call.verify()
            const sources = await LowcodeDataCode.loadReferenceSources()
            try {
              call.assertCurrent()
              sources.bindFormalQueryGuard(call.assertCurrent)
              return sources
            } catch (cause) {sources.destroy(); throw cause}
          }
          throw new Error('引用来源空间未声明')
        }})
    } catch (cause) {
      if (!loaded.destroyed) loaded.destroy()
      throw cause
    }
    await current.load()
    if (!active || own !== generation || !session.isCurrent(current)) return
    call.assertCurrent()
    dataSet.value = loaded
    const changed = () => revision.value++
    unsubscribe = loaded.onAnyViewChange({rowsChanged: changed, editingChanged: changed, requestStateChanged: changed, selectedRowsChanged: changed})
    if (active && own === generation && session.isCurrent(current)) sparkProvide(PAGE_RUNTIME, current)
    if (create) {
      const view = loaded.getView('Base_CodeDesign')
      if (!view || view.primaryKey !== 'rowid') throw new Error('新增编码缺少正式主记录视图')
      await view.refresh()
      if (!active || own !== generation) return
      if (view.loadingError) throw view.loadingError
      if (view.rows.length) throw new Error('新增编码身份已存在，请从目录打开原设计')
      const added = await view.addRowWithIdentity({field: 'rowid', value: code}, {AppID: app, Name: '', BusTableRowid: '', BusTableName: '', KeyFields: '', CodeDescription: '', CodeExample: ''})
      if (!active || own !== generation) return
      view.setCurrentRow(added); view.setSelectedRows([added])
    }
    loaded.triggerAutoLoad()
  } catch (cause) {if (active && own === generation) error.value = cause instanceof Error ? cause.message : String(cause)}
  finally {if (active && own === generation) opening.value = false}
}, {immediate: true})
async function checkUsage():Promise<void>{
  const ds=dataSet.value,own=generation
  if(!ds||busy.value||unconfirmed.value||newDefinition.value)return
  saving.value=true;usage.value='';error.value=''
  try{
    const result=await inspectCodeUsage(ds)
    if(!active||own!==generation)return
    usage.value=result?`本次可见业务占用示例：原分配 ${result.allocationId}，业务行 ${result.rowId}。保留原分段。`
      :'本次未查到可见分配。移除分段时仍会复查，不能据此回收编号。'
  }catch(cause){if(active&&own===generation)error.value=cause instanceof Error?cause.message:String(cause)}
  finally{if(active&&own===generation)saving.value=false}
}
async function save(): Promise<void> {
  usage.value=''
  if (!dataSet.value || busy.value || !hasDefinition.value) return
  const own = generation
  saving.value = true; error.value = ''
  const call = props.call, original = dataSet.value
  let saved = false, verified = false
  try {
    await call.verify()
    if (!active || own !== generation || original !== dataSet.value) return
    const result = await saveDataCodeDesign(original)
    if (!result.success) throw new Error(result.message ?? '保存未完成')
    saved = true
    if (!active || own !== generation) return
    await call.verify()
    verified = true
  } catch (cause) {
    if (active && own === generation) {
      const message = cause instanceof Error ? cause.message : String(cause)
      error.value = saved ? '保存已确认，原目录未接收结果。' + message : message
    }
  }
  finally {if (active && own === generation) {saving.value = false; revision.value++}}
  if (verified && active && own === generation) emit('saved', call)
}
async function refreshExample():Promise<void>{
  if(!dataSet.value||busy.value||unconfirmed.value)return
  const own=generation;saving.value=true;error.value=''
  try{await LowcodeDataCode.example(dataSet.value).refresh()}
  catch(cause){if(active&&own===generation)error.value=cause instanceof Error?cause.message:String(cause)}
  finally{if(active&&own===generation){saving.value=false;revision.value++}}
}
function cancel(): boolean {
  if (busy.value) return false
  if (unconfirmed.value) {error.value = '保存结果尚未确认，请先核验保存结果'; return false}
  try {nodes.value?.discardPendingChanges(); main.value?.discardPendingChanges(); error.value = ''; return !hasPending.value}
  catch (cause) {error.value = cause instanceof Error ? cause.message : String(cause); return false}
}
onBeforeUnmount(() => {active = false; generation++; unsubscribe?.(); session.dispose()})
</script>
<style scoped>
.structured-editor-page {display:grid; gap:16px; padding:24px;}
.structured-editor-page h1 {margin:0; font-size:1.25rem;}
.structured-editor-actions {display:flex; gap:8px; flex-wrap:wrap;}
</style>
