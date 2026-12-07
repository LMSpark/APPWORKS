<!--
@module app:views/features/application/application-manager/ui/application-reference-dialog
职责：分页搜索并选择应用负责人或新应用的默认数据库。
边界：各自使用显式正式候选视图。弹窗只交回原候选行，关系保存归应用记录。
-->
<template>
  <RendererDialog :model-value="true" :title="title" width="min(1200px, 94vw)" :append-to-body="true" :close-disabled="pending" @update:model-value="close">
    <p v-if="message || issue" role="alert">{{ message || issue }}</p>
    <RendererTable :data-view-key="pickerKey" :children="fields" :filter="filter" :actions="actions" :auto-columns="false"
      :highlight-current-row="true" :show-data-view-meta="false" :pagination="{pageSizes: [10, 20, 50, 100], showJumper: true}" />
    <template #footer>
      <RendererButton label="取消" :disabled="pending" @click="close" />
      <RendererButton label="确定" button-type="primary" :disabled="pending" @click="confirm" />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import {buildDataViewKey, type DataRow, type SparkNode} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererButton, RendererDialog, RendererTable, useSparkComponent, type RFilterProps, type RToolbarProps} from '@spark-appworks/spark-component'
import {DATABASE_RELATIONS_SCENARIO} from '../model/application-manager-model'
import {applicationOwnerPickerKey} from '../model/application-owner-candidates'

const emit = defineEmits<{close: []; choose: [row: Readonly<DataRow>]}>()
const props = defineProps<{kind: 'database' | 'owner'; pending: boolean; issue: string}>()
const isOwner = props.kind === 'owner'
const title = isOwner ? '选择负责人' : '选择数据库'
const pickerKey = isOwner ? applicationOwnerPickerKey : buildDataViewKey('_base_dbInfo', 'picker', DATABASE_RELATIONS_SCENARIO)
const {sparkConsume} = useSparkComponent({type: 'application-reference-dialog'})
const message = ref('')
const column = (field: string, label: string, minWidth = 120): SparkNode =>
  ({type: 'r-text', props: {field, label, readonly: true, minWidth, showOverflowTooltip: true}})
const fields: SparkNode[] = isOwner ? [column('UserName', '姓名', 180)] : [column('Name', '数据库名', 180), column('ServerName', '服务器名称', 180), column('Port', '端口', 100),
  column('Type', '类型', 100), column('SchemaName', '架构名称', 120), column('Remark', '描述', 220)]
const filter: RFilterProps = {
  autoQuery: false, queryOnReset: true, firstPageOnSearch: true, showExpressionEditor: false, showDataViewMeta: false,
  children: (isOwner ? [['UserName', '姓名']] : [['Name', '数据库名'], ['ServerName', '服务器名称'], ['Port', '端口'], ['Type', '类型'], ['SchemaName', '架构名称'], ['Remark', '描述']])
    .map(([field, label]) => ({type: 'r-text', props: {field, label, filterTrim: true}})),
}
const actions = computed<RToolbarProps>(() => ({children: [{type: 'r-button', props: {label: '确定', link: true, buttonType: 'primary',
  disabled: props.pending, onClick: choose}}]}))
const picker = () => {
  const view = sparkConsume(PAGE_RUNTIME)?.resolveView(pickerKey)
  if (!view) throw new Error(title + '缺少正式视图')
  return view
}

function confirm(): void {
  const row = picker().currentRow
  if (!row) { message.value = isOwner ? '请选择负责人' : '请选择数据库'; return }
  choose(row)
}
function choose(row: DataRow): void {
  if (props.pending) return
  message.value = ''
  emit('choose', row)
}
function close(): void {if (!props.pending) emit('close')}
onMounted(async () => {
  try {
    const view = picker()
    if (isOwner) {
      view.filterExpression = undefined
      view.page = 1
      view.pageSize = 20
    }
    await view.refresh()
    if (view.loadingError) message.value = title + '查询失败：' + view.loadingError.message
  } catch (cause) { message.value = cause instanceof Error ? cause.message : String(cause) }
})
onBeforeUnmount(() => {
  if (!isOwner) return
  const view = sparkConsume(PAGE_RUNTIME)?.resolveView(pickerKey)
  if (view && !view.destroyed) view.resetState()
})
</script>
