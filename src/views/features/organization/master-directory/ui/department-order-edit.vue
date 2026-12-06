<!--
@module app:views/features/organization/master-directory/ui/department-order-edit
职责：从部门原详情调整排序，按原部门键确认已保存的排序。
-->
<template>
  <RendererDialog :model-value="true" :data-view-key="dataViewKey" title="调整部门排序" :width="480"
    :append-to-body="true" :close-disabled="busy || ownUnconfirmed" @update:model-value="close">
    <p v-if="hint || error" role="alert">{{ hint || error }}</p>
    <RendererForm v-if="!confirmed" :data-view-key="dataViewKey" :context-row-id="recordId"
      :auto-columns="false" :show-data-view-meta="false" :grid-columns="1">
      <FieldText :field="field" label="部门排序" placeholder="输入整数排序" :maxlength="16" :readonly="locked || busy" />
    </RendererForm>
    <template #footer>
      <RendererButton :label="confirmed ? '关闭' : '取消'" :disabled="busy || ownUnconfirmed" @click="close(false)" />
      <RendererButton :label="submitLabel" button-type="primary"
        :disabled="busy || !confirmed && !ownUnconfirmed && !current" @click="submit" />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref} from 'vue'
import {PAGE_RUNTIME, FieldText, RendererButton, RendererDialog, RendererForm,
  useDataViewRecordEditing, useSparkComponent} from '@spark-appworks/spark-component'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {DEPARTMENT_ORDER_FIELD, normalizeDepartmentOrder, saveDepartmentOrder} from '@/platform-adapters/resources/system/organization/department-order'

const props = defineProps<{dataViewKey: string; recordId: string | number}>()
const emit = defineEmits<{finish: [saved: boolean]}>()
const field = DEPARTMENT_ORDER_FIELD.name
const {sparkConsume} = useSparkComponent({type: 'department-order-edit'})
const runtime = sparkConsume(PAGE_RUNTIME), authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
const confirmed = ref(false), checking = ref(false), hint = ref('')
let active = true
let submitted: string | undefined
const {view, row, originalRow, save, cancel, ownUnconfirmed, busy: saving, locked, current, error} = useDataViewRecordEditing({
  mode: 'edit', runtime: () => sparkConsume(PAGE_RUNTIME), dataViewKey: () => props.dataViewKey, recordId: () => props.recordId,
  editableFields: [field], onFinish: result => {
    if (result === 'saved') confirmed.value = true
    else emit('finish', false)
  },
})
onBeforeUnmount(() => {active = false})
const busy = computed(() => saving.value || checking.value)
const submitLabel = computed(() => confirmed.value ? '核对部门排序' : ownUnconfirmed.value ? '核验原保存结果' : '保存部门排序')

function assertScope(): void {
  if (!active || !authenticationIsCurrent() || !runtime || runtime.destroyed || sparkConsume(PAGE_RUNTIME) !== runtime
    || view.destroyed || runtime.resolveView(props.dataViewKey) !== view || view.queryContext['masterRecordId'] !== props.recordId) {
    throw Error('原部门排序办理范围已失效')
  }
}

function close(open: boolean): void {
  if (open || busy.value || ownUnconfirmed.value) return
  if (confirmed.value) emit('finish', false)
  else cancel()
}

async function readBack(): Promise<void> {
  checking.value = true
  try {
    assertScope()
    const result = await view.requestRefresh({defer: false})
    assertScope()
    if (result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '查询未完成')
    const [saved] = view.rows
    if (!saved || view.total !== 1 || view.countReported !== true || view.rows.length !== 1 || view.nextPageAvailable === true
      || view.getPkKey(saved) !== props.recordId) throw Error('未读取到唯一的原部门记录')
    view.captureReadRow(saved, [view.primaryKey, field])()
    if (submitted === undefined || normalizeDepartmentOrder(saved[field]) !== submitted) throw Error('原部门排序与本次提交不一致')
    emit('finish', true)
  } catch (cause) {
    if (active) hint.value = `排序已保存，原部门回读未完成：${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    if (active) checking.value = false
  }
}

async function submit(): Promise<void> {
  if (busy.value) return
  hint.value = ''
  if (confirmed.value) {await readBack(); return}
  try {
    assertScope()
    if (ownUnconfirmed.value) {
      await save()
      if (confirmed.value) await readBack()
      return
    }
    const value = row.value?.[field]
    const order = normalizeDepartmentOrder(value)
    if (order === undefined) throw Error('请输入有效的整数排序')
    const scope = new Set([...Object.keys(view.getDirtyChanges(props.recordId)), ...Object.keys(view.getEditingPatch(props.recordId) ?? {})])
    if ([...scope].some(name => name !== field)) throw Error('本次排序保存包含其它字段修改')
    if (order === normalizeDepartmentOrder(originalRow[field])) {cancel(); return}
    if (value !== order) view.updateEditingValue(props.recordId, field, order)
    submitted = order
    await saveDepartmentOrder(view, assertScope, save)
    if (confirmed.value) await readBack()
  } catch (cause) {
    if (active) hint.value = cause instanceof Error ? cause.message : String(cause)
  }
}
</script>
