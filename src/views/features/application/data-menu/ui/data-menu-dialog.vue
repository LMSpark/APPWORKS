<!--
@module app:views/features/application/data-menu/ui/data-menu-dialog
职责：新增或编辑一条导航宿主：名称、用途、数据空间、资源、显示字段及值字段。
边界：值写入原Base_DataMenu视图并由公共记录编辑保存；资源与字段候选按所选空间/资源刷新正式视图，切换上游清空下游。
AI用途：按原空间及唯一注册名确定模型键，同名冲突时保留映射并停止字段查询及首次保存。
-->
<template>
  <RendererDialog :model-value="true" :data-view-key="dataViewKey" :title="created ? '新增导航宿主' : '编辑导航宿主'" :width="620"
    :append-to-body="true" :close-disabled="busy || ownUnconfirmed" @update:model-value="cancel">
    <p v-if="error || hint" role="alert">{{ error || hint }}</p>
    <p v-if="!current" role="status">原导航宿主已变化，请关闭并保留原修改。</p>
    <RendererForm :data-view-key="dataViewKey" :context-row-id="recordId" :auto-columns="false" :show-data-view-meta="false" :grid-columns="1">
      <FieldText field="Name" label="宿主名称" :maxlength="100" :readonly="locked" />
      <FieldTextarea field="Desc" label="用途描述" :maxlength="500" :readonly="locked" />
      <FieldSelect field="dataSetId" label="数据空间" :option-data-view-key="dataSetKey" :option-label-fields="['Name', 'description']"
        :filterable="true" :readonly="locked" />
      <FieldSelect field="DataName" label="资源选择" :option-data-view-key="modelKey" :option-label-fields="['Type', 'Name']"
        :filterable="true" :readonly="locked || !row?.['dataSetId']" />
      <FieldSelect field="TextField" label="显示字段" :option-data-view-key="fieldKey" :option-label-fields="['description', 'Name']"
        :filterable="true" :readonly="locked || !row?.['DataName']" />
      <FieldSelect field="ValueField" label="值字段" :option-data-view-key="fieldKey" :option-label-fields="['description', 'Name']"
        :filterable="true" :readonly="locked || !row?.['DataName']" />
    </RendererForm>
    <template #footer>
      <RendererButton :label="foreignRecovery || recoveryEnded || hasStaged && !created ? '关闭并保留修改' : confirmedCreation ? '关闭' : '取消'"
        :disabled="busy || ownUnconfirmed" @click="cancel" />
      <RendererButton :label="permissionsPending ? '回读已保存权限' : ownUnconfirmed ? '核验原保存结果' : '确定'" button-type="primary"
        :disabled="busy || foreignRecovery || !permissionsPending && (recoveryEnded || !current && !ownUnconfirmed)" @click="submit" />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import {onScopeDispose, ref, watch} from 'vue'
import {captureMenuResource, saveMenuMapping} from '../model/data-menu-resource'
import type {DataRow, DataView, DataViewKey} from '@spark-appworks/spark-data'
import * as Components from '@spark-appworks/spark-component'
const {PAGE_RUNTIME, RendererDialog, RendererForm, RendererButton, FieldText, FieldTextarea, FieldSelect, useSparkComponent,
  useDataViewRecordEditing} = Components
const props = withDefaults(defineProps<{dataViewKey: DataViewKey; recordId: string | number; dataSetKey: DataViewKey; modelKey: DataViewKey
  fieldKey: DataViewKey; created?: boolean}>(), {created: false})
const emit = defineEmits<{close: []}>()
const {sparkConsume} = useSparkComponent({type: 'data-menu-dialog'})
const runtime = () => sparkConsume(PAGE_RUNTIME)
const editable = ['Name', 'Desc', 'dataSetId', 'DataId', 'DataName', 'DataType', 'DbName', 'TextField', 'ValueField', 'ShowType']
const {view, row, busy, current, locked, error, ownUnconfirmed, foreignRecovery, recoveryEnded, hasStaged, permissionsPending,
  confirmedCreation, save, cancel} = useDataViewRecordEditing({mode: 'edit', runtime, dataViewKey: () => props.dataViewKey,
  recordId: () => props.recordId, created: () => props.created, editableFields: editable, onFinish: () => emit('close')})
const hint = ref('')
const text = (source: Readonly<DataRow> | undefined, field: string) => {
  const raw = source?.[field]
  return typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : ''
}
const option = (key: DataViewKey): DataView => {
  const found = runtime()?.resolveView(key)
  if (!found) throw new Error(`导航宿主缺少正式视图 ${key}`)
  return found
}
const write = (field: string, value: string) => {
  if (text(row.value, field) !== value) view.updateEditingValue(props.recordId, field, value)
}
async function reload(key: DataViewKey, context: Record<string, string>): Promise<void> {
  const target = option(key)
  target.queryContext = context
  await target.refresh()
  if (target.loadingError) throw target.loadingError
}

let checkResource: (() => void) | undefined
let revision = 0
onScopeDispose(() => {revision++; checkResource = undefined})

/** 同名资源不能靠列表次序决定。旧查询释放后不得改写新选择。 */
async function applyResource(): Promise<void> {
  const request = ++revision
  checkResource = undefined
  hint.value = ''
  const name = text(row.value, 'DataName')
  option(props.fieldKey).clearAll()
  if (!name) return
  try {
    const models = option(props.modelKey)
    const space = text(row.value, 'dataSetId')
    const resource = captureMenuResource(models, space, name)
    const check = () => {
      const host = view.getEditingRow(props.recordId)
      if (request !== revision || option(props.modelKey) !== models || host?.['DataName'] !== name
        || host['dataSetId'] !== space) throw Error('原导航宿主资源已变化')
      resource.assertCurrent()
    }
    check()
    write('DataType', text(resource.row, 'Type') || 'Table')
    write('DbName', text(resource.row, 'DbName'))
    await reload(props.fieldKey, {modelId: resource.id})
    check()
    checkResource = check
  } catch (cause) {
    if (request === revision) hint.value = cause instanceof Error ? cause.message : String(cause)
  }
}
// 原页面切换空间清空资源及字段、切换资源清空字段；打开编辑时只装载候选，不清原值。
watch(() => text(row.value, 'dataSetId'), async (dataSetId, previous) => {
  if (!row.value) return
  if (previous !== undefined) { write('DataName', ''); write('TextField', ''); write('ValueField', '') }
  write('DataId', dataSetId)
  const request = ++revision
  checkResource = undefined
  if (dataSetId) {
    try {await reload(props.modelKey, {dataSetId})} catch (cause) {
      if (request === revision) hint.value = cause instanceof Error ? cause.message : String(cause)
      return
    }
    if (request !== revision) return
  }
  else option(props.modelKey).clearAll()
  await applyResource()
}, {immediate: true})
watch(() => text(row.value, 'DataName'), async (name, previous) => {
  if (!row.value || previous === undefined) return
  write('TextField', ''); write('ValueField', '')
  await applyResource()
})

async function submit(): Promise<void> {
  hint.value = ''
  if (!ownUnconfirmed.value && !permissionsPending.value) {
    if (!text(row.value, 'Name')) { hint.value = '请输入宿主名称'; return }
    if (!text(row.value, 'Desc')) { hint.value = '请输入用途描述'; return }
    if (!text(row.value, 'ShowType')) write('ShowType', 'ChildItem')
    if (row.value?.['DataName']) {
      try {
        if (!checkResource) throw Error('无法确认原空间的唯一资源，请重新选择')
        await saveMenuMapping(view, checkResource, save)
      } catch (cause) {hint.value = cause instanceof Error ? cause.message : String(cause)}
      return
    }
  }
  await save()
}
</script>
