<!--
@module app:views/features/integration/report/ui/report-version-dialog
职责：报表历史版本：列出本报表的版本，新增/改名/删除版本，启动选中版本（原启用版本停用，报表头切换启用版本及模型）。
边界：版本列表按 RptID 过滤（修正参考实现未过滤且新增遗漏 RptID 的缺陷）；启动在同一次DataSet保存中提交版本状态与报表头。
-->
<template>
  <RendererDialog :model-value="true" :data-view-key="versionKey" title="报表设计" :width="900" :append-to-body="true" :close-disabled="busy"
    @update:model-value="close">
    <DisplayAlert v-if="loading" alert-type="info" :closable="false" title="正在读取版本…" />
    <DisplayAlert v-if="message" alert-type="error" :closable="false" :title="message" />
    <DisplayAlert v-if="lookupIssue" alert-type="warning" :closable="false" :title="`创建人姓名读取失败：${lookupIssue}`" />
    <DisplayAlert v-else-if="unresolvedCreators" alert-type="info" :closable="false" title="部分版本创建人姓名不可用，已保留可读的原编号。" />
    <RendererButton v-if="lookupIssue" label="重试姓名读取" @click="retryCreators" />
    <SparkComponentRenderer v-if="ready" :config="toolbarConfig" />
    <SparkComponentRenderer v-if="ready" :config="tableConfig" />
    <FeatureRecordDialog v-if="editor" :key="editor.epoch" :data-view-key="versionKey" :record-id="editor.id" :created="editor.created"
      :title="editor.created ? '新增版本' : '编辑版本'" :form-rule="formRule" @close="closeEditor" />
  </RendererDialog>
</template>

<script setup lang="ts">
import {computed, onMounted, ref, shallowRef} from 'vue'
import {buildDataViewKey, getSparkNodeChildren, type DataRow, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import * as Components from '@spark-appworks/spark-component'
import FeatureRecordDialog from '@/views/features/shared/record/feature-record-dialog.vue'
import {isOn, textOf} from './report-format'
import {commitReportChangesAndRead, reportPendingReason, stageReportUpdate} from './report-save'
import {useCreatorReferenceLookup} from '@/views/features/shared/runtime/use-creator-reference-lookup'
const {PAGE_RUNTIME, RendererButton, RendererDialog, SparkComponentRenderer, DisplayAlert, useSparkComponent} = Components
const props = defineProps<{infoKey: string; infoId: string | number; scenarioId: string; tableRule: SparkNode; toolbarRule: SparkNode | undefined; formRule: SparkNode | undefined}>()
const emit = defineEmits<{close: []}>()
const {sparkConsume} = useSparkComponent({type: 'report-version-dialog'})
const formRule = props.formRule
if (!formRule) throw new Error('报表版本缺少编辑表单')
const binding = props.tableRule.props?.['dataViewKey']
const versionKey = typeof binding === 'string' ? binding : ''
if (!versionKey) throw new Error('报表版本列表缺少正式视图绑定')
const busy = ref(false), loading = ref(true), ready = ref(false), message = ref('')
const editor = shallowRef<Readonly<{id: string | number; created: boolean; epoch: number}>>()
let epoch = 0
const {lookupIssue, unresolvedCreators, retryCreators} = useCreatorReferenceLookup({
  runtime: () => ready.value ? sparkConsume(PAGE_RUNTIME) ?? undefined : undefined,
  sourceKey: () => versionKey, lookupKey: buildDataViewKey('Base_UserInfo', 'versionCreators', props.scenarioId), referenceField: 'createuser'})

function view(key: string): DataView {
  const found = sparkConsume(PAGE_RUNTIME)?.resolveView(key)
  if (!found) throw new Error(`报表版本缺少正式视图 ${key}`)
  return found
}
const failure = (cause: unknown) => cause instanceof Error ? cause.message : String(cause)
async function guarded(action: () => Promise<void>): Promise<void> {
  if (busy.value) return
  busy.value = true; message.value = ''
  try { await action() } catch (cause) { message.value = failure(cause) } finally { busy.value = false }
}
function assertSettled(): void {
  const reason = reportPendingReason([view(versionKey), view(props.infoKey)])
  if (reason) throw new Error(reason)
}
async function loadVersions(): Promise<void> {
  const versions = view(versionKey)
  versions.queryContext = {reportId: String(props.infoId)}
  await versions.refresh()
  if (versions.loadingError) throw versions.loadingError
}
onMounted(() => void guarded(async () => {
  try {
    await loadVersions()
    ready.value = true
  } finally { loading.value = false }
}))

const toolbarConfig = computed<SparkNode>(() => {
  const toolbar = props.toolbarRule
  if (!toolbar) throw new Error('报表版本缺少新增操作规则')
  return {...toolbar, children: getSparkNodeChildren(toolbar.children).map(node => ({
    ...node, props: {...node.props, disabled: busy.value || !!editor.value},
  }))}
})

const tableConfig = computed<SparkNode>(() => {
  const actions = props.tableRule.props?.['actions']
  if (!actions || typeof actions !== 'object' || !('children' in actions) || !Array.isArray(actions.children)) {
    throw new Error('报表版本列表缺少操作规则')
  }
  const children = getSparkNodeChildren(actions.children).map(node => ({
    ...node, props: {...node.props, disabled: busy.value || !!editor.value},
  }))
  return {...props.tableRule, props: {...props.tableRule.props, actions: {...actions, children}}}
})

function idOf(target: DataView, row: DataRow): string | number {
  const id = target.getPkKey(row)
  if (id === undefined) throw new Error('版本缺少原生身份')
  return id
}
function reference(value: unknown): string {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value !== 'string' || value.trim() !== value) throw Error('报表头与启用版本不一致，请核对原引用')
  return value
}
function captureVersion(versions: DataView, row: DataRow, fields: readonly string[] = []): string | number {
  versions.captureReadRow(row, [...versions.effectivePkFields, 'RptID', ...fields])()
  if (reference(row['RptID']) !== String(props.infoId)) throw new Error('版本与当前报表不一致')
  return idOf(versions, row)
}
/** 报表头、唯一启用行及其模型必须来自同一报表。未启用时允许首次启动。 */
function captureVersionSet(versions: DataView) {
  const info = view(props.infoKey)
  const heads = info.rows.filter(item => info.getPkKey(item) === props.infoId)
  const head = heads[0]
  if (!head || heads.length !== 1) throw Error('该报表缺少唯一正式记录')
  const assertHead = info.captureReadRow(head, [...info.effectivePkFields, 'version_id', 'version_dataid'])
  const assertVersions = versions.captureReadResult()
  const assertCurrent = () => {
    assertHead()
    assertVersions()
    if (view(props.infoKey) !== info || view(versionKey) !== versions || versions.dataSet !== info.dataSet
      || versions.queryContext['reportId'] !== String(props.infoId) || versions.commitMode !== 'staged'
      || info.commitMode !== 'staged') throw Error('原报表或版本视图已变化')
  }
  assertCurrent()
  if (versions.queryConfig.allPages !== true || versions.queryConfig.maxRows !== undefined
    || versions.nextPageAvailable === true || versions.countReported !== true || versions.total !== versions.rows.length) {
    throw Error('报表版本未完整读取')
  }
  const keys = new Set<string>()
  let active: DataRow | undefined
  for (const item of versions.rows) {
    const key = reference(captureVersion(versions, item, ['State']))
    if (!key.trim() || keys.has(key)) throw Error('报表版本键缺失或重复')
    keys.add(key)
    if (isOn(item['State'])) {
      if (active) throw Error('报表头与启用版本不一致')
      active = item
    } else if (![false, 0, '0', 'false'].some(value => item['State'] === value)) throw Error('报表版本状态无效')
  }
  if (active) captureVersion(versions, active, ['DataFormID'])
  if ((active ? String(idOf(versions, active)) : '') !== reference(head['version_id'])
    || reference(active?.['DataFormID']) !== reference(head['version_dataid'])) throw Error('报表头与启用版本不一致')
  return {head, info, active, assertCurrent}
}
const add = () => guarded(async () => {
  assertSettled()
  const versions = view(versionKey)
  const {active, assertCurrent} = captureVersionSet(versions)
  if (active) captureVersion(versions, active, ['isMerg', 'isDashboards'])
  const created = await versions.addRow({RptID: String(props.infoId), Version: '', State: '0',
    isMerg: isOn(active?.['isMerg']) ? '1' : '0', isDashboards: isOn(active?.['isDashboards']) ? '1' : '0'})
  const id = idOf(versions, created)
  try {
    assertCurrent()
    editor.value = {id, created: true, epoch: ++epoch}
  } catch (cause) {
    if (!versions.destroyed && versions.dirtyTracking.isPendingCreate(id) && versions.rows.includes(created)) {
      versions.discardPendingChanges([id])
    }
    throw cause
  }
})
function edit(row: DataRow): void {
  if (busy.value || editor.value) return
  try {
    assertSettled()
    editor.value = {id: captureVersion(view(versionKey), row), created: false, epoch: ++epoch}
  } catch (cause) { message.value = failure(cause) }
}
async function closeEditor(): Promise<void> {
  editor.value = undefined
  await guarded(loadVersions)
}
const remove = (row: DataRow) => guarded(async () => {
  assertSettled()
  const versions = view(versionKey), id = captureVersion(versions, row, ['State'])
  const {assertCurrent} = captureVersionSet(versions)
  if (isOn(row['State'])) throw new Error('启用中的版本不能删除，请先启动其他版本')
  let dispatched = false
  let readback: string | undefined
  try {
    const removed = await versions.removeRow(id)
    if (removed !== true || !versions.dirtyTracking.isPendingDelete(id)) throw Error('版本未标记删除，请重新查询')
    assertCurrent()
    dispatched = true
    readback = await commitReportChangesAndRead(
      {label: '删除版本', kind: 'delete', targets: [{view: versions, ids: [id]}]},
      {views: [versions], scope: '版本'},
    )
  } catch (cause) {
    if (!dispatched && versions.dirtyTracking.hasPendingChanges(id)) versions.discardPendingChanges([id])
    throw cause
  }
  message.value = readback ? '删除成功。' + readback : '删除成功'
})
const activate = (row: DataRow) => guarded(async () => {
  assertSettled()
  const versions = view(versionKey)
  const {head, info, active} = captureVersionSet(versions)
  const id = captureVersion(versions, row, ['State', 'DataFormID'])
  const model = reference(row['DataFormID'])
  const label = versions.fieldAccess(row, 'Version').read === 'visible' ? textOf(row, 'Version') : ''
  const ids: Array<string | number> = []
  let dispatched = false
  let readback: string | undefined
  try {
    if (active && active !== row && stageReportUpdate(versions, active, {State: '0'})) ids.push(idOf(versions, active))
    if (stageReportUpdate(versions, row, {State: '1'})) ids.push(id)
    const headChanged = stageReportUpdate(info, head, {version_id: String(id), version_dataid: model})
    if (!ids.length && !headChanged) {
      message.value = '当前版本已启动，无需修改'
      return
    }
    dispatched = true
    readback = await commitReportChangesAndRead({label: '启动版本', kind: 'update', targets: [
      {view: versions, ids}, {view: info, ids: headChanged ? [props.infoId] : []},
    ]}, {views: [versions, info], scope: '版本'})
  } catch (cause) {
    if (!dispatched) {
      if (versions.hasEditingChanges() || versions.dirtyTracking.hasPendingChanges()) versions.discardPendingChanges(ids)
      if (info.hasEditingChanges(props.infoId) || info.dirtyTracking.hasPendingChanges(props.infoId)) info.discardPendingChanges([props.infoId])
    }
    throw cause
  }
  if (!readback) {
    try {
      const current = captureVersionSet(versions).active
      if (!current || idOf(versions, current) !== id || reference(current['DataFormID']) !== model) {
        message.value = '启动版本已确认，回读与本次目标不一致，请核对当前版本及模型，勿重复提交'
        return
      }
    } catch (cause) {
      message.value = `启动版本已确认，版本回读失败，请核对原记录，勿重复提交。${failure(cause)}`
      return
    }
  }
  const confirmed = label ? `已启动版本 ${label}` : '已启动版本'
  message.value = readback ? confirmed + '。' + readback : confirmed
})
function invoke(command: string, row?: DataRow): void | Promise<void> {
  if (busy.value || editor.value || !ready.value) return
  if (command === 'add') return add()
  if (!row) return
  if (command === 'edit') return edit(row)
  if (command === 'remove') return remove(row)
  if (command === 'activate') return activate(row)
}
defineExpose({invoke})

function close(): void {
  if (!busy.value) emit('close')
}
</script>
