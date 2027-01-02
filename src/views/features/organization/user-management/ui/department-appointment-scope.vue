<!--
@module app:views/features/organization/user-management/ui/department-appointment-scope
职责：从当前企业组织场景读取本级及可见下级任职。
边界：分页和姓名筛选沿本次机构范围内的正式任职视图。
AI用途：切换机构或下级范围时释放旧查询，任职结果须逐行核对机构编号。
-->
<template>
  <RendererDialog title="按机构查任职" :model-value="true" :append-to-body="true" @update:model-value="emit('close')">
    <RendererSection :bordered="false" :grid-columns="1" :grid-gap="12"
      :status="loading ? '正在读取机构范围…' : ''" :error="error || requestError" :retryable="!!selection && !loading && !!error" @retry="readScope">
      <RendererForm :auto-columns="false" :show-data-view-meta="false" :grid-columns="2">
        <FieldSelect :model-value="selection?.code ?? ''" label="机构" placeholder="请选择机构"
          :option-data-view-key="optionKey" option-label-field="DepName" option-value-field="DepID"
          :option-label-fields="['DepName', 'DepID']" filterable clearable @update:model-value="chooseDepartment($event)" />
        <FieldSwitch :model-value="includeChildren" label="含下级机构" @update:model-value="includeChildren = $event === true" />
      </RendererForm>
      <RendererButton :label="treeOpen ? '关闭机构树' : '从机构树选择'" @click="treeOpen = !treeOpen" />
      <EnterpriseDepartmentTree v-if="treeOpen" :scenario-id="scenarioId" @select="chooseTreeDepartment" />
      <RendererButton label="查看人员" :disabled="!selection" :loading="loading" @click="void readScope()" />
      <RendererTable v-if="ready" :data-view-key="appointmentKey" :children="columns" :filter="filter"
        :auto-columns="false" :show-data-view-meta="false" :stripe="true"
        :pagination="{pageSizes: [10, 20, 50, 100], showJumper: false}" />
    </RendererSection>
  </RendererDialog>
</template>

<script setup lang="ts">
import {onBeforeUnmount, ref, watch} from 'vue'
import {buildDataViewKey, RequestState, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import * as SparkComponent from '@spark-appworks/spark-component'
import type {RFilterProps} from '@spark-appworks/spark-component'
import {assertMasterDataRelationPage} from '@/views/features/shared/runtime/master-data-relationship-page'
import EnterpriseDepartmentTree from '../../organization-structure/ui/enterprise-department-tree.vue'
import {captureSelectedDepartment, readDepartmentScope} from './read-department-scope'

const {FieldSelect, FieldSwitch, PAGE_RUNTIME, RendererButton, RendererDialog, RendererForm, RendererSection, RendererTable,
  useSparkComponent} = SparkComponent
const props = defineProps<{scenarioId: string}>()
const emit = defineEmits<{close: []}>()
const {sparkConsume} = useSparkComponent({type: 'department-appointment-scope'})
const runtime = sparkConsume(PAGE_RUNTIME)
const optionKey = buildDataViewKey('Base_DepartInfo', 'options', props.scenarioId)
const childKey = buildDataViewKey('Base_DepartInfo', 'childrenForAppointments', props.scenarioId)
const appointmentKey = buildDataViewKey('View_UserDJAndDepCSR', 'byDepartmentScope', props.scenarioId)
const options = runtime?.resolveView(optionKey), children = runtime?.resolveView(childKey), appointments = runtime?.resolveView(appointmentKey)
const originalContext = appointments?.queryContext
const previousValidation = appointments?.validateQueryResult
const selection = ref<Readonly<{code: string; key: string}>>(), includeChildren = ref(false)
const treeOpen = ref(false)
const ready = ref(false), loading = ref(false), error = ref(''), requestError = ref('')
let generation = 0, active = true
let assertSelection: (() => void) | undefined
let scope: Readonly<{codes: ReadonlySet<string>; assertCurrent: () => void}> | undefined

function cancelScope(): void {
  generation++
  ready.value = false
  loading.value = false
  error.value = ''
  requestError.value = ''
  assertSelection = undefined
  scope = undefined
  if (appointments && !appointments.destroyed) {
    appointments.resetState()
    appointments.filterExpression = undefined
    appointments.queryContext = originalContext ?? {}
  }
}

function chooseDepartment(value: unknown, expectedKey?: string): void {
  if (!options || typeof value !== 'string' || !value) {
    selection.value = undefined
    return
  }
  try {
    const {code, key} = captureSelectedDepartment(options, value)
    if (expectedKey !== undefined && key !== expectedKey) throw Error('选择的机构无法在原机构候选中确认')
    selection.value = {code, key}
    treeOpen.value = false
  } catch (cause) {
    selection.value = undefined
    error.value = cause instanceof Error ? cause.message : String(cause)
  }
}

function chooseTreeDepartment(department: Readonly<{recordId: string; code: string}>): void {
  chooseDepartment(department.code, department.recordId)
}

function checkSelection(): void {
  try {assertSelection?.()} catch {
    cancelScope()
    error.value = '机构选项已变化，请重新查询'
  }
}

const validateAppointments: NonNullable<DataView['validateQueryResult']> = async result => {
  await previousValidation?.(result)
  if (!scope || !appointments) throw Error('机构查询范围已失效')
  scope.assertCurrent()
  const {codes} = scope
  assertMasterDataRelationPage({
    view: appointments, primaryKey: null, result, title: '机构任职', scopeFields: ['DepID'],
    matchesScope: row => typeof row['DepID'] === 'string' && codes.has(row['DepID']),
    invalidRowMessage: '任职结果含有无法核对的机构编号',
  })
}

function appointmentStateChanged(state: RequestState): void {
  requestError.value = state === RequestState.Failed && ready.value
    ? appointments?.loadingError?.message ?? '机构任职读取失败' : ''
}

async function readScope(): Promise<void> {
  if (!selection.value || loading.value) return
  cancelScope()
  if (!runtime || !options || !children || !appointments || options.dataTable !== children.dataTable) {
    error.value = '缺少原场景的机构与任职查询'
    return
  }
  const own = generation
  loading.value = true
  try {
    const selected = captureSelectedDepartment(options, selection.value.code)
    if (selection.value.key !== selected.key) {
      selection.value = undefined
      error.value = '机构档案已变化，请重新选择机构'
      return
    }
    assertSelection = selected.assertCurrent
    const assertCurrent = () => {
      if (!active || runtime.destroyed || generation !== own) throw Error('本次机构范围已失效')
      selected.assertCurrent()
    }
    const codes = await readDepartmentScope({selected, children, includeChildren: includeChildren.value, assertCurrent})
    assertCurrent()
    scope = {codes: new Set(codes), assertCurrent}
    appointments.queryContext = {...originalContext, departmentScopeIds: [...codes]}
    appointments.page = 1
    assertCurrent()
    const result = await appointments.requestRefresh({defer: false})
    assertCurrent()
    if (!result.success || result.refreshStatus !== 'read') throw appointments.loadingError ?? Error('机构任职读取未完成')
    appointments.captureReadResult()()
    ready.value = true
  } catch (cause) {
    if (active && own === generation) error.value = `无法确认机构查询范围：${cause instanceof Error ? cause.message : String(cause)}`
  } finally {if (active && own === generation) loading.value = false}
}

watch([selection, includeChildren], cancelScope, {flush: 'sync'})
options?.events.on('requestStateChanged', checkSelection)
options?.events.on('configChanged', checkSelection)
if (appointments) {
  appointments.validateQueryResult = validateAppointments
  appointments.events.on('requestStateChanged', appointmentStateChanged)
}
onBeforeUnmount(() => {
  active = false
  options?.events.off('requestStateChanged', checkSelection)
  options?.events.off('configChanged', checkSelection)
  if (appointments && !appointments.destroyed) {
    appointments.events.off('requestStateChanged', appointmentStateChanged)
    if (appointments.validateQueryResult === validateAppointments) appointments.validateQueryResult = previousValidation
  }
  cancelScope()
})

const columns: SparkNode[] = [
  {type: 'r-text', props: {field: 'UserName', label: '人员姓名', readonly: true}},
  {type: 'r-text', props: {field: 'UserID', label: '人员编号', readonly: true}},
  {type: 'r-text', props: {field: 'DepName', label: '所属机构', readonly: true}},
  {type: 'r-text', props: {field: 'JobName', label: '岗位', readonly: true}},
  {type: 'r-text', props: {field: 'JobID', label: '岗位引用键', readonly: true}},
]
const filter: RFilterProps = {autoQuery: false, queryOnReset: true, firstPageOnSearch: true, showExpressionEditor: false,
  showDataViewMeta: false, children: [{type: 'r-text', props: {
    field: 'UserName', label: '人员姓名', placeholder: '请输入人员姓名', filterTrim: true,
  }}]}
</script>
