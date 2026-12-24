<!--
@module app:views/features/application/crm/ui/customer-setting-references
职责：按当前 CRM 设置的原引用查看获准客户、人员任职和任职机构。
边界：只消费同一 CRM 运行实例的命名视图，按原查询证明接纳结果，不推断主岗或设置所属机构。
AI用途：按客户和人员原键排查缺失引用，任职机构沿所选任职单独读取。
-->
<template>
  <RendererSection v-if="states.customer" title="关联客户" :bordered="false" :grid-columns="1"
    :status="states.customer === 'loading' ? '正在读取客户…' : ''" :error="errors.customer">
    <RendererDetail v-if="states.customer === 'ready'" :data-view-key="viewKeys.customer" :children="customerFields"
      :auto-columns="false" :show-data-view-meta="false" :grid-columns="2" />
  </RendererSection>
  <RendererSection v-if="states.appointments" title="相关人员任职" :bordered="false" :grid-columns="1"
    :status="states.appointments === 'loading' ? '正在读取任职…' : ''" :error="errors.appointments">
    <RendererButton v-if="states.appointments === 'unavailable'" label="重试读取任职" @click="retryAppointments" />
    <RendererTable v-if="states.appointments === 'ready'" :data-view-key="viewKeys.appointments"
      :children="appointmentFields" :actions="appointmentActions" :auto-columns="false" :show-data-view-meta="false" />
  </RendererSection>
  <RendererSection v-if="states.department" title="任职引用的机构" :bordered="false" :grid-columns="1"
    :status="states.department === 'loading' ? '正在读取机构…' : ''" :error="errors.department">
    <RendererDetail v-if="states.department === 'ready'" :data-view-key="viewKeys.department" :children="departmentFields"
      :auto-columns="false" :show-data-view-meta="false" :grid-columns="2" />
  </RendererSection>
</template>

<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import { onBeforeUnmount, reactive, toRaw } from 'vue'
import { buildDataViewKey, RequestState, type DataRow, type DataView, type SparkNode } from '@spark-appworks/spark-data'
import { PAGE_RUNTIME, RendererButton, RendererDetail, RendererSection, RendererTable, useSparkComponent, type RToolbarProps } from '@spark-appworks/spark-component'
import { assertMasterDataRelationPage } from '@/views/features/shared/runtime/master-data-relationship-page'

const props = defineProps<{detailKey: DataViewKey}>()
const {sparkConsume} = useSparkComponent({type: 'crm-customer-setting-references'})
const runtime = sparkConsume(PAGE_RUNTIME)
const detail = runtime?.resolveView(props.detailKey)
const dataSet = detail?.getDataSet()
if (!runtime || !detail || !dataSet || !detail.currentRow) throw Error('缺少本次 CRM 设置详情')
const record = detail.currentRow
const scope = dataSet.scenarioId
const viewKeys = {
  customer: buildDataViewKey('pmp_customer', 'default', scope),
  appointments: buildDataViewKey('Base_User_DJ', 'default', scope),
  department: buildDataViewKey('Base_DepartInfo', 'default', scope),
}
const sources = {
  customer: {primaryKey: 'id', referenceField: 'id', label: '客户', unique: true},
  appointments: {primaryKey: 'rowid', referenceField: 'UserID', label: '任职', unique: false},
  department: {primaryKey: 'rowid', referenceField: 'DepID', label: '机构', unique: true},
}
type ReferenceKind = keyof typeof sources
type ReferenceInput = Readonly<{keys: readonly string[]; queryContext: Record<string, string | readonly string[]>; assertSource: () => void}>
type ReferenceRead = Readonly<{view: DataView; assertCurrent: () => void; release: () => void}>
type ReadState = 'loading' | 'ready' | 'unavailable' | null
const states = reactive<Record<ReferenceKind, ReadState>>({customer: null, appointments: null, department: null})
const errors = reactive({customer: '', appointments: '', department: ''})
const activeReads = new Map<ReferenceKind, ReferenceRead>()

const customerFields: SparkNode[] = [
  {type: 'r-text', props: {field: 'customer_no', label: '客户编号', readonly: true}},
  {type: 'r-text', props: {field: 'customer_name', label: '客户名称', readonly: true}},
]
const appointmentFields: SparkNode[] = [
  {type: 'r-text', props: {field: 'UserID', label: '人员引用', readonly: true}},
  {type: 'r-text', props: {field: 'UserName', label: '任职姓名', readonly: true}},
  {type: 'r-text', props: {field: 'DepName', label: '任职记录中的机构', readonly: true}},
  {type: 'r-text', props: {field: 'JobName', label: '岗位', readonly: true}},
]
const departmentFields: SparkNode[] = [
  {type: 'r-text', props: {field: 'DepID', label: '机构编号', readonly: true}},
  {type: 'r-text', props: {field: 'DepName', label: '机构名称', readonly: true}},
]
const appointmentActions: RToolbarProps = {children: [{type: 'r-button', props: {
  dataViewKey: viewKeys.appointments, label: '查看任职机构', link: true, onClick: openDepartment,
}}]}

function readKey(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined
}

function visibleKey(view: DataView, row: DataRow, field: string): string | undefined {
  return view.fieldAccess(row, field).read === 'visible' ? readKey(row[field]) : undefined
}

function clearReference(kind: ReferenceKind): void {
  const current = activeReads.get(kind)
  activeReads.delete(kind)
  states[kind] = null
  errors[kind] = ''
  current?.release()
}

function clearDepartment(): void {clearReference('department')}

async function readReference(kind: ReferenceKind, input: ReferenceInput, retry = false): Promise<void> {
  clearReference(kind)
  const spec = sources[kind], view = runtime?.resolveView(viewKeys[kind])
  if (!view || view.getDataSet() !== dataSet || view.primaryKey !== spec.primaryKey) {
    states[kind] = 'unavailable'
    errors[kind] = `缺少本次场景的正式${spec.label}视图`
    return
  }
  const previousValidation = view.validateQueryResult, originalContext = view.queryContext
  const onAppointmentState = (state: RequestState) => {
    clearDepartment()
    if (state === RequestState.Failed && activeReads.get(kind) === attempt) {
      states.appointments = 'unavailable'
      errors.appointments = view.loadingError?.message ?? '任职读取未完成'
    }
  }
  const attempt: ReferenceRead = {view, assertCurrent() {
    if (activeReads.get(kind) !== attempt || view.destroyed || runtime?.destroyed) throw Error(`原${spec.label}读取已失效`)
    input.assertSource()
  }, release() {
    if (kind === 'appointments') {
      view.events.off('requestStateChanged', onAppointmentState)
      view.events.off('configChanged', clearDepartment)
      clearDepartment()
    }
    if (!view.destroyed && view.validateQueryResult === validate) {
      view.validateQueryResult = previousValidation
      view.resetState()
      view.queryContext = originalContext
    }
  }}
  const validate: NonNullable<DataView['validateQueryResult']> = async result => {
    await previousValidation?.(result)
    attempt.assertCurrent()
    if (kind === 'appointments') {
      assertMasterDataRelationPage({
        view, result, title: spec.label, primaryKey: spec.primaryKey, scopeFields: [spec.referenceField],
        matchesScope: row => input.keys.includes(readKey(row[spec.referenceField]) ?? ''),
        invalidRowMessage: '任职结果包含无法核对的原记录或引用',
      })
      return
    }
    const [row] = result.rows
    if (result.countReported !== true || result.total !== result.rows.length || result.total > 1 || result.nextPageAvailable === true) {
      throw Error(`无法确认唯一${spec.label}`)
    }
    if (!row) return
    const key = readKey(result.rowKey(row)), reference = readKey(row[spec.referenceField])
    if (!key || row[spec.primaryKey] !== key || !reference || !input.keys.includes(reference)
      || result.readFieldAccess(row, spec.primaryKey) !== 'visible' || result.readFieldAccess(row, spec.referenceField) !== 'visible') {
      throw Error(`${spec.label}结果包含无法核对的原记录或引用`)
    }
  }
  activeReads.set(kind, attempt)
  states[kind] = 'loading'
  try {
    attempt.assertCurrent()
    view.validateQueryResult = validate
    if (!retry) view.page = 1
    view.queryContext = input.queryContext
    if (kind === 'appointments') {
      view.events.on('requestStateChanged', onAppointmentState)
      view.events.on('configChanged', clearDepartment)
    }
    const result = await view.requestRefresh({defer: false})
    attempt.assertCurrent()
    if (!result.success || result.refreshStatus !== 'read') throw view.loadingError ?? Error(`${spec.label}读取未完成`)
    view.captureReadResult()()
    if (spec.unique) {
      const [row] = view.rows
      if (!row) throw Error(`未读取到当前可读的${spec.label}`)
      view.setCurrentRow(row)
    }
    states[kind] = 'ready'
  } catch (cause) {
    if (activeReads.get(kind) !== attempt) return
    states[kind] = 'unavailable'
    errors[kind] = cause instanceof Error ? cause.message : `${spec.label}读取失败`
  }
}

function openDepartment(row: DataRow): void {
  clearDepartment()
  const appointments = activeReads.get('appointments'), original = toRaw(row)
  const departmentId = appointments && visibleKey(appointments.view, original, 'DepID')
  if (!appointments || !departmentId) {
    states.department = 'unavailable'
    errors.department = '原任职机构引用不可读取'
    return
  }
  try {
    const assertAppointment = appointments.view.captureReadRow(original, ['rowid', 'DepID'])
    void readReference('department', {keys: [departmentId], queryContext: {departmentId}, assertSource() {
      appointments.assertCurrent()
      assertAppointment()
    }})
  } catch (cause) {
    states.department = 'unavailable'
    errors.department = cause instanceof Error ? cause.message : '原任职已失效'
  }
}

const customerId = detail.fieldAccess(record, 'customer_scope').read === 'visible' ? visibleKey(detail, record, 'customer_id') : undefined
if (customerId) {
  const assertSource = detail.captureReadRow(record, ['id', 'customer_id', 'customer_scope'])
  void readReference('customer', {keys: [customerId], queryContext: {customerId}, assertSource})
}
const personFields = ['source_owner_user_id', 'target_owner_user_id', 'notify_user_id']
const people = personFields.flatMap(field => {
  const id = visibleKey(detail, record, field)
  return id ? [{field, id}] : []
})
const appointmentInput = (() => {
  if (!people.length) return undefined
  const personIds = [...new Set(people.map(person => person.id))]
  const assertSource = detail.captureReadRow(record, ['id', ...people.map(person => person.field)])
  return {keys: personIds, queryContext: {personIds}, assertSource}
})()
if (appointmentInput) void readReference('appointments', appointmentInput)

function retryAppointments(): void {
  if (appointmentInput && states.appointments === 'unavailable') void readReference('appointments', appointmentInput, true)
}
onBeforeUnmount(() => {for (const kind of activeReads.keys()) clearReference(kind)})
</script>
