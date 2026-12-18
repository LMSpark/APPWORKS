<!--
@module app:views/features/application/application-manager/ui/application-manager-form-dialog
职责：新增或编辑应用系统：名称、简称、负责人、站点运行地址、状态、租户门户、项目/SAAS/小程序开关、图标、小程序地址与图片、描述、默认数据库。
边界：主表字段绑定 Base_AppSystemList@form 固定行，负责人经负责人视图当前行读写，默认数据库写入关联视图待新增行；保存由应用记录分阶段编排。
租户门户即企业默认应用（ent_config），仅编辑时按其写权限呈现，在应用保存确认后单独保存。小程序图片上传区未获批，只读展示原值。
AI用途：应用保存与企业默认应用分别核验，未知结果只沿原批次续办。
-->
<template>
  <RendererDialog :model-value="true" :title="record.created ? '新增应用系统' : '编辑应用系统'" width="min(980px, 94vw)"
    :append-to-body="true" :close-disabled="busy || pendingSave || Boolean(choosing)" @update:model-value="cancel">
    <p v-if="message" role="alert">{{ message }}</p>
    <RendererForm v-if="!portalSubmitted" :data-view-key="mainKey" :context-row-id="record.appId" :children="children" :auto-columns="false"
      :show-data-view-meta="false" :grid-gap="16" :form-props="{labelPosition: 'top'}" />
    <template #footer>
      <RendererButton :label="portalSubmitted ? '关闭' : '取消'" :disabled="busy || pendingSave || Boolean(choosing)" @click="cancel" />
      <RendererButton v-if="!portalSubmitted || portalRecovery" :label="saveLabel" button-type="primary" :disabled="busy || Boolean(choosing)" @click="submit" />
    </template>
  </RendererDialog>
  <ApplicationReferenceDialog v-if="choosing === 'owner' && referenceTarget" :is-target-current="referenceTarget" :pending="selecting" :issue="selectionIssue"
    @close="choosing = null" @choose="chooseOwner" />
  <DataViewEntityPickerDialog v-if="choosing === 'database' && referenceTarget" :is-target-current="referenceTarget" :data-view-key="databasePickerKey" title="选择数据库"
    :fields="databaseFields" :filter-fields="databaseFilterFields" :required-fields="databaseRequiredFields"
    :pending="selecting" :issue="selectionIssue" choose-label="确定" confirm-label="确定" missing-selection-message="请选择数据库"
    @close="choosing = null" @choose="chooseDatabase" />
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref} from 'vue'
import {buildDataViewKey, type DataRow, type SparkNode} from '@spark-appworks/spark-data'
import {DataViewEntityPickerDialog, RendererButton, RendererDialog, RendererForm, useSparkComponent, consumeRequiredPageService, type DataViewEntityPickerProof} from '@spark-appworks/spark-component'
import type {EnterpriseDefaultApplication} from '@/services/tenant/enterprise-landing'
import {APPLICATION_MANAGER_SCENARIO, DATABASE_RELATIONS_SCENARIO, type ApplicationManagerRecord} from '../model/application-manager-model'
import ApplicationReferenceDialog from './application-reference-dialog.vue'

const {sparkConsume} = useSparkComponent({type: 'application-manager-form-dialog'})
const pageService = consumeRequiredPageService(sparkConsume, 'application-manager-form-dialog')
const props = defineProps<{record: ApplicationManagerRecord; portal: EnterpriseDefaultApplication | null}>()
const emit = defineEmits<{close: []; saved: []}>()
const mainKey = buildDataViewKey('Base_AppSystemList', 'form', APPLICATION_MANAGER_SCENARIO)
const statusKey = buildDataViewKey('应用系统状态', 'default', APPLICATION_MANAGER_SCENARIO)
const databasePickerKey = buildDataViewKey('_base_dbInfo', 'picker', DATABASE_RELATIONS_SCENARIO)
const databaseRequiredFields = ['Id', 'Name', 'Remark'] as const
const databaseColumns = [
  {field: 'Name', label: '数据库名', minWidth: 180},
  {field: 'ServerName', label: '服务器名称', minWidth: 180},
  {field: 'Port', label: '端口', minWidth: 100},
  {field: 'Type', label: '类型', minWidth: 100},
  {field: 'SchemaName', label: '架构名称', minWidth: 120},
  {field: 'Remark', label: '描述', minWidth: 220},
]
const databaseFields: SparkNode[] = databaseColumns.map(column =>
  ({type: 'r-text', props: {...column, readonly: true, showOverflowTooltip: true}}))
const databaseFilterFields: SparkNode[] = databaseColumns.map(({field, label}) =>
  ({type: 'r-text', props: {field, label, filterTrim: true}}))
const busy = ref(false), message = ref(''), revision = ref(0)
const choosing = ref<'database' | 'owner' | null>(null), selecting = ref(false), selectionIssue = ref('')
const pendingSave = computed(() => { void revision.value; return props.record.hasUnconfirmedSave })
const runtimeEditReadback = computed(() => { void revision.value; return props.record.runtimeEditReadback })
const ownerReadback = computed(() => { void revision.value; return props.record.needsOwnerReadback })
const creationReadback = computed(() => { void revision.value; return props.record.needsCreationReadback })
const companionReadback = computed(() => { void revision.value; return props.record.needsCompanionReadback })
const portalSubmitted = ref(false)
const portalRecovery = ref<EnterpriseDefaultApplication['recoveryAction']>(null)
const saveLabel = computed(() => {
  if (portalRecovery.value === 'receipt') return '核验原租户门户提交'
  if (portalRecovery.value === 'readback') return '核对租户门户回读'
  if (pendingSave.value) return '核验原提交'
  if (creationReadback.value) return '核验应用主记录'
  if (ownerReadback.value) return '核验负责人'
  if (companionReadback.value) return '核验开通关联'
  return runtimeEditReadback.value ? `核验${runtimeEditReadback.value}` : '保存'
})
const portal = props.portal
const portalExpectedId = (() => {
  try {return portal?.recoveryAction === null ? portal.applicationId : undefined} catch {return undefined}
})()
const portalInitial = !props.record.created && portalExpectedId === props.record.appId
const portalChecked = ref(portalInitial)
const portalEditable = !props.record.created && portalExpectedId !== undefined && Boolean(portal?.writable)

const HALF = 12, FULL = 24
const text = (field: string, label: string, extra: Record<string, unknown> = {}): SparkNode =>
  ({type: 'r-text', props: {field, label, colSpan: HALF, ...extra}})
const switcher = (field: string, label: string): SparkNode => ({type: 'r-switch', props: {field, label, colSpan: HALF}})
const children = computed<SparkNode[]>(() => {
  revision.value
  const nodes: SparkNode[] = [
    text('AppName', '应用系统名称', {maxlength: 100}),
    text('AppDesc', '应用系统简称', {maxlength: 100}),
    {type: 'r-text', props: {label: '负责人', modelValue: props.record.ownerSummary, readonly: true, colSpan: 8,
      emptyText: '未读取到负责人姓名'}},
    {type: 'r-button', props: {label: '选择负责人', disabled: busy.value || !props.record.canChooseOwner, colSpan: 4,
      onClick: () => openReference('owner')}},
    text('WebUrl', '站点运行地址', {maxlength: 512, placeholder: '例如 /products/example/'}),
    {type: 'r-select', props: {field: 'AppType', label: '应用系统状态', placeholder: '请选择状态', optionDataViewKey: statusKey,
      optionValueField: 'val', optionLabelField: 'txt', colSpan: HALF}},
  ]
  if (!props.record.created) {
    nodes.push({type: 'r-switch', props: {label: '租户门户', modelValue: portalChecked.value, disabled: busy.value || !portalEditable,
      colSpan: HALF, 'onUpdate:modelValue': (value: boolean | null) => { portalChecked.value = value === true }}})
  }
  nodes.push(
    switcher('IsProjectRelation', '是否软件项目'), switcher('isSass', '是否 SAAS 应用'), switcher('isWeChat', '是否为微信小程序'),
    {type: 'r-icon', props: {field: 'Icon', label: '系统图标', placeholder: '请选择系统图标', colSpan: HALF}},
    text('WeChatUrl', '微信小程序地址', {maxlength: 255}),
    {type: 'r-image', props: {field: 'WeChartimg', label: '微信小程序图片', action: '#', accept: 'image/*', colSpan: FULL}},
    {type: 'r-textarea', props: {field: 'Memo', label: '系统描述', maxlength: 500, rows: 4, showWordLimit: true, colSpan: FULL}},
    {type: 'r-text', props: {label: '默认数据库', modelValue: props.record.databaseSummary, readonly: true, colSpan: 20,
      emptyText: props.record.created ? '请选择默认数据库' : '未配置默认数据库'}},
    {type: 'r-button', props: {label: '选择', disabled: busy.value || !props.record.canChooseCreationDatabase, colSpan: 4,
      onClick: () => openReference('database')}},
  )
  return nodes
})

const failure = (cause: unknown) => cause instanceof Error ? cause.message : String(cause)

const referenceTarget = ref<() => boolean>()
onBeforeUnmount(() => {referenceTarget.value = undefined})
function openReference(kind: 'database' | 'owner'): void {
  selectionIssue.value = ''
  if (choosing.value || busy.value) return
  try {
    const record = props.record
    const current = kind === 'database' ? record.captureDatabaseTarget() : record.captureOwnerTarget()
    const check = (): boolean => {
      if (choosing.value !== kind || referenceTarget.value !== check || props.record !== record) return false
      try {return current()} catch {return false}
    }
    referenceTarget.value = check
    choosing.value = kind
  } catch (cause) {message.value = failure(cause)}
}

function chooseOwner(row: Readonly<DataRow>): Promise<void> {
  const current = referenceTarget.value
  if (!current) return Promise.resolve()
  return chooseReference('owner', () => props.record.chooseOwner(row, current))
}

function chooseDatabase(row: Readonly<DataRow>, proof: DataViewEntityPickerProof): Promise<void> {
  const current = referenceTarget.value
  if (!current) return Promise.resolve()
  return chooseReference('database', () => props.record.chooseDatabase(row, proof, current))
}

async function chooseReference(kind: 'database' | 'owner', apply: () => Promise<void>): Promise<void> {
  if (choosing.value !== kind || selecting.value || busy.value) return
  selecting.value = true
  selectionIssue.value = ''
  try {
    await apply()
    choosing.value = null
    revision.value++
  } catch (cause) { selectionIssue.value = failure(cause) }
  finally { selecting.value = false }
}

function cancel(): void {
  if (busy.value) return
  try {
    if (!portalSubmitted.value) props.record.cancel()
    emit('close')
  } catch (cause) { message.value = failure(cause) }
}

async function submit(): Promise<void> {
  if (busy.value) return
  busy.value = true; message.value = ''
  try {
    if (portalSubmitted.value) {
      if (!portal || portal !== props.portal) {
        portalRecovery.value = null
        message.value = '应用已保存，原租户门户工作区已失效'
        return
      }
      if (!portalRecovery.value) return
      try {
        await portal.verifyOriginalSave()
        pageService.showMessage('原租户门户提交已核对', 'success')
        emit('close')
      } catch (cause) {
        message.value = `应用已保存，租户门户核验未完成：${failure(cause)}`
      } finally {
        portalRecovery.value = portal.recoveryAction
        emit('saved')
      }
      return
    }
    const outcome = await props.record.save()
    if (!outcome.success) {
      message.value = outcome.message
      if (outcome.mainSaved) emit('saved')
      return
    }
    if (portalEditable && portal && portalExpectedId !== undefined && portalChecked.value !== portalInitial) {
      portalSubmitted.value = true
      try {
        if (portal !== props.portal) throw Error('默认项目配置工作区已变化')
        await portal.save(portalChecked.value ? props.record.appId : null, portalExpectedId)
      } catch (cause) {
        portalRecovery.value = portal === props.portal ? portal.recoveryAction : null
        message.value = portalRecovery.value === 'receipt' ? `应用已保存，租户门户未确认：${failure(cause)}` : `应用已保存，租户门户：${failure(cause)}`
        emit('saved')
        return
      }
    }
    pageService.showMessage(outcome.message, 'success')
    emit('saved')
    emit('close')
  } finally { busy.value = false; revision.value++ }
}
</script>
