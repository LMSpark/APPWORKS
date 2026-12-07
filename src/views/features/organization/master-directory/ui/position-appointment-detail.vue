<!--
@module app:views/features/organization/master-directory/ui/position-appointment-detail
职责：维护原岗位任职的职责与备注，按原任职键和执行域确认回执及回读。
-->
<template>
  <RendererDialog :model-value="true" :data-view-key="dataViewKey" title="任职详情" :width="520"
    :append-to-body="true" :close-disabled="busy || ownUnconfirmed || rejected" @update:model-value="close">
    <p v-if="hint || error" role="alert">{{ hint || error }}</p>
    <p v-if="verified" role="status">已保存并核对原任职</p>
    <RendererForm :data-view-key="dataViewKey" :context-row-id="recordId"
      :auto-columns="false" :show-data-view-meta="false" :grid-columns="1">
      <FieldText field="UserName" label="登记人员" readonly />
      <FieldText field="JobName" label="登记岗位" readonly />
      <FieldTextarea v-for="field in fields" :key="field.name" :field="field.name" :label="field.label"
        :placeholder="field.placeholder" :maxlength="field.max" :readonly="locked || busy || confirmed || !canEdit(field.name)" />
    </RendererForm>
    <template #footer>
      <RendererButton label="关闭" :disabled="busy || ownUnconfirmed || rejected" @click="close(false)" />
      <RendererButton v-if="canSubmit" :label="submitLabel" button-type="primary" :disabled="busy" @click="submit" />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref} from 'vue'
import {PAGE_RUNTIME, FieldText, FieldTextarea, RendererButton, RendererDialog, RendererForm,
  useDataViewRecordEditing, useSparkComponent} from '@spark-appworks/spark-component'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {saveOrganizationRecord} from '@/platform-adapters/resources/system/organization/organization-record-save'

const props = defineProps<{dataViewKey: string; recordId: string; assertEntry: () => void}>()
const emit = defineEmits<{close: []}>()

/** 职责以参考 MySQL 和 DM8 共同的长度为上限，备注沿用原任职办理页的输入限制。 */
const fields = [
  {name: 'JobRespon', label: '任职职责', placeholder: '填写任职职责', max: 200},
  {name: 'Memo', label: '备注', placeholder: '填写任职备注', max: 255},
] as const
const {sparkConsume} = useSparkComponent({type: 'position-appointment-detail'})
const runtime = sparkConsume(PAGE_RUNTIME)
const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
const confirmed = ref(false), verified = ref(false), checking = ref(false), hint = ref('')
let active = true
let submitted: ReadonlyMap<string, string> | undefined
const {view, row, originalRow, save, cancel, discardNotApplied, recoverableAction, ownUnconfirmed,
  foreignRecovery, recoveryEnded, busy: saving, locked, current, error} = useDataViewRecordEditing({
  mode: 'edit', runtime: () => sparkConsume(PAGE_RUNTIME), dataViewKey: () => props.dataViewKey, recordId: () => props.recordId,
  editableFields: fields.map(field => field.name),
  onFinish(result) {
    if (result === 'saved') confirmed.value = true
    else emit('close')
  },
})
onBeforeUnmount(() => {active = false})

function canEdit(field: string): boolean {
  const access = view.fieldAccess(originalRow, field)
  return access.read === 'visible' && access.write === 'allowed'
}

const busy = computed(() => saving.value || checking.value)
const rejected = computed(() => recoverableAction.value === 'discard-not-applied')
const canSubmit = computed(() => !verified.value && (confirmed.value || rejected.value || ownUnconfirmed.value
  || current.value && !foreignRecovery.value && !recoveryEnded.value && fields.some(field => canEdit(field.name))))
const submitLabel = computed(() => {
  if (confirmed.value) return '核对原任职'
  if (ownUnconfirmed.value) return '核验原保存结果'
  return rejected.value ? '放弃未生效的修改' : '保存任职'
})

function assertScope(): void {
  if (!active || !authenticationIsCurrent() || !runtime || runtime.destroyed || sparkConsume(PAGE_RUNTIME) !== runtime
    || view.destroyed || runtime.resolveView(props.dataViewKey) !== view || view.primaryKey !== 'rowid'
    || view.dataTable?.modelBinding?.modelName !== 'Base_User_DJ' || view.viewId !== 'byAppointmentId'
    || view.queryContext['appointmentRecordId'] !== props.recordId) throw Error('原任职办理范围已失效')
  props.assertEntry()
}

function close(open: boolean): void {
  if (open || busy.value || ownUnconfirmed.value || rejected.value) return
  if (confirmed.value) emit('close')
  else cancel()
}

async function readBack(): Promise<void> {
  checking.value = true
  try {
    assertScope()
    const result = await view.requestRefresh({defer: false})
    assertScope()
    if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '查询未完成')
    const [saved] = view.rows
    if (!saved || !submitted || view.total !== 1 || view.countReported !== true || view.rows.length !== 1
      || view.nextPageAvailable === true || view.getPkKey(saved) !== props.recordId) throw Error('未读取到唯一的原任职记录')
    view.captureReadRow(saved, [view.primaryKey, ...submitted.keys()])()
    if ([...submitted].some(([name, value]) => (saved[name] ?? '') !== value)) throw Error('原任职与本次提交不一致')
    verified.value = true
  } catch (cause) {
    if (active) hint.value = `任职已保存，原记录回读未完成：${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    if (active) checking.value = false
  }
}

async function submit(): Promise<void> {
  if (busy.value || verified.value) return
  hint.value = ''
  if (confirmed.value) {await readBack(); return}
  try {
    assertScope()
    if (rejected.value) {discardNotApplied(); return}
    if (ownUnconfirmed.value) {
      await save()
    } else {
      const names = new Set([...Object.keys(view.getDirtyChanges(props.recordId)), ...Object.keys(view.getEditingPatch(props.recordId) ?? {})])
      const values = new Map<string, string>()
      for (const name of names) {
        const field = fields.find(item => item.name === name)
        if (!field || !canEdit(name)) throw Error('本次任职保存包含无权改动的字段')
        const value = row.value?.[name]
        if (typeof value !== 'string' || value.length > field.max) throw Error(`${field.label}最多填写 ${field.max} 个字符`)
        values.set(name, value)
      }
      if (!values.size) {cancel(); return}
      submitted = values
      await saveOrganizationRecord(view, assertScope, save)
    }
    if (confirmed.value) await readBack()
  } catch (cause) {
    if (active) hint.value = cause instanceof Error ? cause.message : String(cause)
  }
}
</script>
