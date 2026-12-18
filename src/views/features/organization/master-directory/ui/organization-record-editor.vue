<!--
@module app:views/features/organization/master-directory/ui/organization-record-editor
职责：沿原正式组织记录提交指定字段，并核对原回执、回读与失败恢复。
边界：只提交原视图和原键的登记字段，未确认保存须核对原请求。
AI用途：按回执区分未确认和已确认待回读，恢复时避免重复写入。
-->
<template>
  <Components.RendererDialog :model-value="true" :data-view-key="dataViewKey" :title="spec.title" :width="520"
    :append-to-body="true" :close-disabled="busy || ownUnconfirmed || rejected" @update:model-value="close">
    <p v-if="hint || error" role="alert">{{ hint || error }}</p>
    <p v-if="verified && spec.verifiedStatus" role="status">{{ spec.verifiedStatus }}</p>
    <Components.RendererDetail v-if="verified && spec.verifiedStatus" :data-view-key="dataViewKey" context-data-member="currentRow"
      :children="verifiedFields" :auto-columns="false" :show-data-view-meta="false" />
    <Components.RendererForm v-if="!confirmed" :data-view-key="dataViewKey" :context-row-id="recordId"
      :auto-columns="false" :show-data-view-meta="false" :grid-columns="1">
      <Components.FieldText v-for="field in spec.identifiers" :key="field.name" :field="field.name" :label="field.label" readonly />
      <component v-for="field in spec.fields" :is="field.control === 'textarea' ? Components.FieldTextarea : Components.FieldText"
        :key="field.name" :field="field.name" :label="field.label" :placeholder="field.placeholder"
        v-bind="field.maxLength === undefined ? {} : {maxlength: field.maxLength}"
        :readonly="locked || busy || confirmed || !canEdit(field.name)" />
    </Components.RendererForm>
    <template #footer>
      <Components.RendererButton :label="confirmed ? '关闭' : spec.cancelLabel ?? '关闭'"
        :disabled="busy || ownUnconfirmed || rejected" @click="close(false)" />
      <Components.RendererButton v-if="canSubmit" :label="submitLabel" button-type="primary" :disabled="busy" @click="submit" />
    </template>
  </Components.RendererDialog>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref} from 'vue'
import * as Components from '@spark-appworks/spark-component'
import type {SparkNode} from '@spark-appworks/spark-data'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {saveOrganizationRecord} from '@/platform-adapters/resources/system/organization/organization-record-save'
import type {OrganizationRecordEditField, OrganizationRecordEditorProps} from './organization-record-editor.props'

const props = defineProps<OrganizationRecordEditorProps>()
const emit = defineEmits<{finish: [saved: boolean]}>()
const spec = props.spec
const verifiedFields: SparkNode[] = [...(spec.identifiers ?? []), ...spec.fields].map(field => ({
  type: 'control' in field && field.control === 'textarea' ? 'r-textarea' : 'r-text',
  props: {field: field.name, label: field.label, readonly: true},
}))
const {sparkConsume} = Components.useSparkComponent({type: 'organization-record-editor'})
const runtime = sparkConsume(Components.PAGE_RUNTIME)
const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
const confirmed = ref(false), verified = ref(false), checking = ref(false), hint = ref('')
let active = true
let submitted: ReadonlyMap<OrganizationRecordEditField, string> | undefined
const {view, row, originalRow, save, cancel, discardNotApplied, recoverableAction, ownUnconfirmed,
  foreignRecovery, recoveryEnded, busy: saving, locked, current, error} = Components.useDataViewRecordEditing({
  mode: 'edit', runtime: () => sparkConsume(Components.PAGE_RUNTIME), dataViewKey: () => props.dataViewKey, recordId: () => props.recordId,
  editableFields: spec.fields.map(field => field.name),
  onFinish(result) {
    if (result === 'saved') confirmed.value = true
    else emit('finish', false)
  },
})
onBeforeUnmount(() => {active = false})

function canEdit(field: string): boolean {
  const access = view.fieldAccess(originalRow, field)
  return access.read === 'visible' && access.write === 'allowed'
}

function normalizeValue(field: OrganizationRecordEditField, value: unknown): string | undefined {
  if (field.normalize) return field.normalize(value)
  if (value === null || value === undefined) return ''
  return typeof value === 'string' ? value : undefined
}

const busy = computed(() => saving.value || checking.value)
const rejected = computed(() => recoverableAction.value === 'discard-not-applied')
const canSubmit = computed(() => !verified.value && (confirmed.value || rejected.value || ownUnconfirmed.value
  || current.value && !foreignRecovery.value && !recoveryEnded.value && spec.fields.some(field => canEdit(field.name))))
const submitLabel = computed(() => {
  if (confirmed.value) return spec.readbackLabel
  if (ownUnconfirmed.value) return '核验原保存结果'
  return rejected.value ? '放弃未生效的修改' : spec.saveLabel
})

function assertScope(): void {
  if (!active || !authenticationIsCurrent() || !runtime || runtime.destroyed || sparkConsume(Components.PAGE_RUNTIME) !== runtime
    || view.destroyed || runtime.resolveView(props.dataViewKey) !== view || props.spec !== spec
    || view.primaryKey !== spec.primaryKey || view.viewId !== spec.viewId
    || view.dataTable?.modelBinding?.modelName !== spec.modelName || view.getPkKey(originalRow) !== props.recordId) {
    throw Error(`${spec.recordName}办理范围已失效`)
  }
  props.assertEntry()
}

function close(open: boolean): void {
  if (open || busy.value || ownUnconfirmed.value || rejected.value) return
  if (confirmed.value) emit('finish', verified.value)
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
    if (!saved || !submitted || !view.isCompleteResult(1)
      || view.getPkKey(saved) !== props.recordId) throw Error('未读取到唯一的原记录')
    view.captureReadRow(saved, [view.primaryKey, ...Array.from(submitted.keys(), field => field.name)])()
    if ([...submitted.keys()].some(field => !Object.hasOwn(saved, field.name) || saved[field.name] === undefined)) {
      throw Error('原记录未返回全部提交字段')
    }
    if ([...submitted].some(([field, value]) => normalizeValue(field, saved[field.name]) !== value)) {
      throw Error(`${spec.recordName}与本次提交不一致`)
    }
    if (spec.verifiedStatus) view.setCurrentRow(saved)
    verified.value = true
    if (!spec.verifiedStatus) emit('finish', true)
  } catch (cause) {
    if (active) hint.value = `${spec.readbackFailure}：${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    if (active) checking.value = false
  }
}

function captureChanges(): ReadonlyMap<OrganizationRecordEditField, string> {
  const names = new Set([...Object.keys(view.getDirtyChanges(props.recordId)), ...Object.keys(view.getEditingPatch(props.recordId) ?? {})])
  const values = new Map<OrganizationRecordEditField, string>()
  for (const name of names) {
    const field = spec.fields.find(item => item.name === name)
    if (!field || !canEdit(name)) throw Error('本次保存包含无权改动的字段')
    const draft = row.value?.[name], value = normalizeValue(field, draft)
    if (value === undefined || (field.maxLength !== undefined && value.length > field.maxLength)) {
      throw Error(field.invalidValueMessage ?? `${field.label}的输入无效`)
    }
    if (value !== normalizeValue(field, originalRow[name])) values.set(field, value)
    if (draft !== value) view.updateEditingValue(props.recordId, name, value)
  }
  return values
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
      submitted = captureChanges()
      if (!submitted.size) {cancel(); return}
      await saveOrganizationRecord(view, assertScope, save)
    }
    if (confirmed.value) await readBack()
  } catch (cause) {
    if (active) hint.value = cause instanceof Error ? cause.message : String(cause)
  }
}
</script>
