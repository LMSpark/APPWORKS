<!--
@module app:views/features/integration/report/ui/report-model-dialog
职责：为报表的启用版本绑定数据模型（数据空间）：按名称分页查找，确定后报表头与启用版本在同一次DataSet保存中写入。
边界：只修改报表头 version_dataid 与启用版本 DataFormID；候选来自Base_DataSet的picker视图。
-->
<template>
  <RendererDialog :model-value="true" :data-view-key="pickerKey" title="选择模型" :width="760" :append-to-body="true" :close-disabled="busy"
    @update:model-value="close">
    <DisplayAlert v-if="message" alert-type="error" :closable="false" :title="message" />
    <DisplayAlert v-if="selectedName" alert-type="success" :closable="false" :title="`已选择：${selectedName}`" />
    <SparkComponentRenderer v-if="ready" :config="tableRule" />
    <template #footer>
      <SparkComponentRenderer :config="footerConfig" />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import {computed, onMounted, ref} from 'vue'
import {getSparkNodeChildren, nodeId, type DataRow, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import * as Components from '@spark-appworks/spark-component'
import {activeVersion, reference, textOf} from './report-format'
import {commitReportChangesAndRead, reportPendingReason, stageReportUpdate} from './report-save'
const {PAGE_RUNTIME, RendererDialog, SparkComponentRenderer, DisplayAlert, useSparkComponent} = Components
const props = defineProps<{infoKey: string; reportKey: string; tableRule: SparkNode; footerRule: SparkNode | undefined; infoId: string | number}>()
const emit = defineEmits<{close: [result?: {modelReadbackError: string | undefined}]}>()
const {sparkConsume} = useSparkComponent({type: 'report-model-dialog'})
const busy = ref(false), ready = ref(false), message = ref(''), selectedId = ref(''), selectedName = ref('')

const binding = props.tableRule.props?.['dataViewKey']
const pickerKey = typeof binding === 'string' ? binding : ''
if (!pickerKey) throw new Error('模型候选列表缺少正式视图绑定')

let originalVersion: ReturnType<typeof captureBinding> | undefined
let assertSelection: (() => void) | undefined

const footerConfig = computed<SparkNode>(() => {
  const footer = props.footerRule
  if (!footer) throw new Error('模型选择缺少确认操作规则')
  return {...footer, children: getSparkNodeChildren(footer.children).map(node => ({
    ...node, props: {...node.props, disabled: busy.value || nodeId(node) === 'submitReportModel' && !selectedId.value},
  }))}
})
function view(key: string): DataView {
  const found = sparkConsume(PAGE_RUNTIME)?.resolveView(key)
  if (!found) throw new Error(`选择模型缺少正式视图 ${key}`)
  return found
}
const failure = (cause: unknown) => cause instanceof Error ? cause.message : String(cause)
/** 两侧模型值允许分别修正，启用行必须唯一且仍由原报表引用。 */
function captureBinding() {
  const info = view(props.infoKey), report = view(props.reportKey)
  const head = info.rows.find(row => info.getPkKey(row) === props.infoId)
  if (!head) throw Error('该报表缺少当前正式记录')
  const assertHead = info.captureReadRow(head, [...info.effectivePkFields, 'version_id', 'version_dataid'])
  const id = reference(head['version_id'])
  const version = id && report.rows.find(row => String(report.getPkKey(row)) === id)
  if (!version) throw Error('该报表的启用版本不存在，请先在历史版本中启动一个版本')
  const assertVersion = report.captureReadRow(version, [...report.effectivePkFields, 'RptID', 'State', 'DataFormID'])
  const key = report.getPkKey(version)
  if (key === undefined) throw Error('启用版本缺少原生身份')
  const assertCurrent = () => {
    assertHead()
    assertVersion()
    if (view(props.infoKey) !== info || view(props.reportKey) !== report || info.dataSet !== report.dataSet
      || info.commitMode !== 'staged' || report.commitMode !== 'staged'
      || info.rows.filter(row => info.getPkKey(row) === props.infoId).length !== 1) throw Error('原报表已变化')
    if (report.queryConfig.allPages !== true || report.queryConfig.maxRows !== undefined || report.countReported !== true
      || report.nextPageAvailable === true || report.total !== report.rows.length) throw Error('报表版本未完整读取')
    const active = report.rows.filter(row => {
      report.captureReadRow(row, [...report.effectivePkFields, 'RptID'])()
      if (reference(row['RptID']) !== String(props.infoId)) return false
      report.captureReadRow(row, ['State'])()
      return activeVersion(row['State'])
    })
    if (active.length !== 1 || active[0] !== version || report.rows.filter(row => String(report.getPkKey(row)) === id).length !== 1) {
      throw Error('该版本不是当前报表的唯一启用版本')
    }
  }
  assertCurrent()
  return {head, version, key, assertCurrent}
}
onMounted(async () => {
  busy.value = true
  try {
    originalVersion = captureBinding()
    const picker = view(pickerKey)
    await picker.refresh()
    if (picker.loadingError) throw picker.loadingError
    originalVersion.assertCurrent()
    ready.value = true
  } catch (cause) { message.value = failure(cause) } finally { busy.value = false }
})

function choose(row: DataRow): void {
  if (busy.value) return
  assertSelection = undefined; selectedId.value = ''; selectedName.value = ''; message.value = ''
  try {
    const picker = view(pickerKey)
    const id = picker.getPkKey(row)
    if (id === undefined) throw new Error('模型候选缺少正式身份')
    const nameReadable = picker.fieldAccess(row, 'Name').read === 'visible'
    const assertRow = picker.captureReadRow(row, [...picker.effectivePkFields, ...(nameReadable ? ['Name'] : [])])
    assertSelection = () => {
      assertRow()
      // 预计算键不能证明同页其他候选的正式主键字段仍与原查询一致。
      const matches = picker.rows.filter(item => {
        picker.captureReadRow(item, picker.effectivePkFields)()
        return String(picker.getPkKey(item)) === String(id)
      })
      if (!reference(id) || view(pickerKey) !== picker || matches.length !== 1 || matches[0] !== row) {
        throw Error('模型候选身份不唯一或已失效')
      }
    }
    assertSelection()
    selectedId.value = String(id)
    selectedName.value = nameReadable ? textOf(row, 'Name') : ''
  } catch (cause) { message.value = failure(cause) }
}
async function submit(): Promise<void> {
  if (busy.value || !selectedId.value || !originalVersion || !assertSelection) return
  busy.value = true; message.value = ''
  const info = view(props.infoKey), report = view(props.reportKey)
  let versionId: string | number | undefined
  let dispatched = false
  try {
    const reason = reportPendingReason([info, report], true)
    if (reason) throw new Error(reason)
    try { originalVersion.assertCurrent() }
    catch (cause) { ready.value = false; selectedId.value = ''; selectedName.value = ''; throw new Error(`${failure(cause)}；请关闭后重新打开模型选择`) }
    try { assertSelection() }
    catch (cause) { selectedId.value = ''; selectedName.value = ''; assertSelection = undefined; throw new Error(`${failure(cause)}；请选择当前查询中的模型`) }
    const {head, version, key} = originalVersion
    if (info.hasEditingChanges(props.infoId) || info.dirtyTracking.hasPendingChanges(props.infoId)
      || report.hasEditingChanges(key) || report.dirtyTracking.hasPendingChanges(key)) throw Error('绑定目标已有待处理修改，请先处理原草稿')
    versionId = key
    const headChanged = stageReportUpdate(info, head, {version_dataid: selectedId.value})
    const versionChanged = stageReportUpdate(report, version, {DataFormID: selectedId.value})
    if (!headChanged && !versionChanged) {
      message.value = '当前报表已绑定该模型，无需修改'
      return
    }
    dispatched = true
    let modelReadbackError = await commitReportChangesAndRead({label: '绑定模型', kind: 'update', targets: [
      {view: info, ids: headChanged ? [props.infoId] : []}, {view: report, ids: versionChanged ? [versionId] : []},
    ]}, {views: [info, report], scope: '模型绑定'})
    if (!modelReadbackError) {
      try {
        const current = captureBinding()
        if (current.key !== key || reference(current.head['version_dataid']) !== selectedId.value
          || reference(current.version['DataFormID']) !== selectedId.value) {
          modelReadbackError = '回读与原目标不一致，请核对启用版本及模型，勿重复提交'
        }
      } catch (cause) {modelReadbackError = `模型绑定回读失败，请核对原记录，勿重复提交。${failure(cause)}`}
    }
    emit('close', {modelReadbackError})
  } catch (cause) {
    message.value = failure(cause)
    if (!dispatched && versionId !== undefined) {
      try {
        if (info.hasEditingChanges(props.infoId) || info.dirtyTracking.hasPendingChanges(props.infoId)) info.discardPendingChanges([props.infoId])
        if (report.hasEditingChanges(versionId) || report.dirtyTracking.hasPendingChanges(versionId)) report.discardPendingChanges([versionId])
      } catch (discard) { message.value += `；撤销本地修改失败：${failure(discard)}` }
    }
  } finally { busy.value = false }
}
function invoke(command: string, row?: DataRow): void | Promise<void> {
  if (command === 'choose' && row && ready.value) return choose(row)
  if (command === 'submit') return submit()
  if (command === 'cancel') return close()
}
defineExpose({invoke})
function close(): void {
  if (!busy.value) emit('close')
}
</script>
