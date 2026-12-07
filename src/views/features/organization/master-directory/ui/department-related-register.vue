<!--
@module app:views/features/organization/master-directory/ui/department-related-register
职责：按当前机构档案装配适用岗位或任职登记的只读列表。
边界：两类查询各自核对原机构编号和结果范围，也各自保留本次查询的权限、分页与释放。
AI用途：编排或核查机构详情中的岗位适用范围与任职记录时，从这里定位机构核验和两个原表的正式视图。
-->
<template>
  <RendererSection :title="title" :bordered="false" :grid-columns="1" :error="error"
    :status="loading ? `正在核对机构并读取${title}…` : status">
    <RendererButton v-if="canRead && !ready" :label="`查看${title}`" :disabled="loading" @click="read" />
    <RendererTable v-if="ready" :data-view-key="registerKey" :children="fields" :auto-columns="false"
      :show-data-view-meta="false" :pagination="{pageSizes: [20, 50, 100]}" />
  </RendererSection>
</template>

<script setup lang="ts">
import {onBeforeUnmount, ref} from 'vue'
import {buildDataViewKey, RequestState, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererButton, RendererSection, RendererTable, useSparkComponent} from '@spark-appworks/spark-component'

const props = defineProps<{detailKey: string; kind: 'positions' | 'appointments'}>()
const positions = props.kind === 'positions'
const title = positions ? '适用岗位' : '任职登记'
const qualifierField = positions ? 'DepLevelCode' : 'DepName'
const qualifierLabel = positions ? '级别' : '名称'
const qualifierParam = positions ? 'departmentLevelCode' : 'departmentName'
const targetModel = positions ? 'Base_JobInfo' : 'Base_User_DJ'
const primaryKey = positions ? 'ID' : 'rowid'
const {sparkConsume} = useSparkComponent({type: `department-${props.kind}`})
const registrationFields = ['rowid', 'DepID', qualifierField] as const
const resultFields = positions ? ['ID', 'Depid', 'DepLevelCode'] : registrationFields
const runtime = sparkConsume(PAGE_RUNTIME), detail = runtime?.resolveView(props.detailKey), record = detail?.currentRow
const dataSet = detail?.getDataSet()
const registerKey = dataSet ? buildDataViewKey(targetModel, 'default', dataSet.scenarioId) : ''
const register = registerKey ? runtime?.resolveView(registerKey) : undefined
const codeCheck = dataSet ? runtime?.resolveView(buildDataViewKey('Base_DepartInfo', positions ? 'byPositionCode' : 'byRosterCode', dataSet.scenarioId)) : undefined
const status = ref(''), error = ref(''), loading = ref(false), ready = ref(false)
const generalPosition = (value: unknown): boolean => value === null || value === ''
const fields: SparkNode[] = positions ? [
  {type: 'r-text', props: {field: 'JobName', label: '岗位名称', readonly: true}},
  {type: 'r-text', props: {field: 'JobCode', label: '岗位编号', readonly: true}},
  {type: 'r-text', props: {field: 'Depid', label: '适用范围', readonly: true,
    emptyText: '级别通用', displayFormatter: (value: unknown) => generalPosition(value) ? '级别通用' : '本机构'}},
] : [
  {type: 'r-text', props: {field: 'JobName', label: '登记岗位', readonly: true}},
  {type: 'r-text', props: {field: 'UserName', label: '登记人员', readonly: true}},
]

function captureDepartment(): {id: string; code: string; qualifier: string; assertCurrent: () => void} | undefined {
  if (!detail?.dataTable || !record || detail.primaryKey !== 'rowid') throw Error('缺少原机构档案')
  if (detail.fieldAccess(record, 'DepID').read !== 'visible' || detail.fieldAccess(record, qualifierField).read !== 'visible') {
    status.value = `机构编号或${qualifierLabel}不可读取`
    return undefined
  }
  const id = record['rowid'], code = record['DepID'], qualifier = record[qualifierField]
  if (typeof id !== 'string' || !id.trim() || detail.getPkKey(record) !== id) throw Error('无法确认原机构档案键')
  if (typeof code !== 'string' || !code.trim() || typeof qualifier !== 'string' || !qualifier.trim()) {
    status.value = `原档案缺少机构编号或${qualifierLabel}`
    return undefined
  }
  const assertRow = detail.captureReadRow(record, registrationFields)
  return {id, code, qualifier, assertCurrent() {
    if (runtime?.destroyed || detail.currentRow !== record) throw Error('原机构档案已失效')
    assertRow()
  }}
}

const department = (() => {
  try {return captureDepartment()} catch (cause) {error.value = cause instanceof Error ? cause.message : String(cause); return undefined}
})()
const canRead = ref(department !== undefined)
const previousValidation = register?.validateQueryResult
const originalRegisterContext = register?.queryContext, originalCheckContext = codeCheck?.queryContext
let active = true, used = false
let assertCodeCheck: (() => void) | undefined

function assertDepartment(): void {
  if (!active || !canRead.value || !department) throw Error('原机构档案已失效')
  department.assertCurrent()
}

const validateRegister: NonNullable<DataView['validateQueryResult']> = async result => {
  await previousValidation?.(result)
  assertDepartment()
  if (!department || !assertCodeCheck) throw Error('缺少本次机构编号核对')
  assertCodeCheck()
  if (result.countReported === true && result.total < result.rows.length
    || result.countReported !== true && result.rows.length === 0 && result.nextPageAvailable !== false) {
    throw Error(`无法确认${title}的分页结果`)
  }
  const keys = new Set<string>()
  const invalidResult = positions ? '岗位结果含有无法核对的适用范围或岗位键' : '任职结果含有无法核对的机构登记或任职键'
  for (const row of result.rows) {
    const id = result.rowKey(row)
    if (typeof id !== 'string' || !id.trim() || keys.has(id) || resultFields.some(field => result.readFieldAccess(row, field) !== 'visible')
      || row[primaryKey] !== id) throw Error(invalidResult)
    const sameScope = positions
      ? row['DepLevelCode'] === department.qualifier && (row['Depid'] === department.code || generalPosition(row['Depid']))
      : row['DepID'] === department.code && row['DepName'] === department.qualifier
    if (!sameScope) throw Error(invalidResult)
    keys.add(id)
  }
}

function registerStateChanged(state: RequestState): void {
  if (state !== RequestState.Failed) return
  ready.value = false
  status.value = ''
  error.value = register?.loadingError?.message ?? `${title}读取未完成`
}

function releaseReads(): void {
  assertCodeCheck = undefined
  if (!used) return
  if (codeCheck && !codeCheck.destroyed) {
    codeCheck.resetState()
    codeCheck.queryContext = originalCheckContext ?? {}
  }
  if (register && !register.destroyed) {
    register.events.off('requestStateChanged', registerStateChanged)
    if (register.validateQueryResult === validateRegister) register.validateQueryResult = previousValidation
    register.resetState()
    register.queryContext = originalRegisterContext ?? {}
  }
  used = false
}

function invalidateDepartment(): void {
  if (!canRead.value) return
  try {assertDepartment(); assertCodeCheck?.()} catch {
    canRead.value = false
    ready.value = false
    loading.value = false
    status.value = ''
    error.value = '原机构档案已变化，请重新打开详情'
    releaseReads()
  }
}

async function checkRegistration(): Promise<() => void> {
  if (!department || !codeCheck || codeCheck.dataTable !== detail?.dataTable || codeCheck.primaryKey !== 'rowid') {
    throw Error('缺少原场景的机构编号核对视图')
  }
  codeCheck.queryContext = {...originalCheckContext, departmentCode: department.code}
  const checked = await codeCheck.requestRefresh({defer: false})
  assertDepartment()
  if (!checked.success || checked.refreshStatus !== 'read') throw codeCheck.loadingError ?? Error('机构编号核对未完成')
  if (codeCheck.countReported === true && codeCheck.total > 1) throw Error(`当前可见范围内存在同编号机构，无法确认${title}对象`)
  const row = codeCheck.rows[0]
  if (codeCheck.countReported !== true || codeCheck.total !== 1 || codeCheck.nextPageAvailable === true || codeCheck.rows.length !== 1
    || !row || registrationFields.some(field => codeCheck.fieldAccess(row, field).read !== 'visible')
    || row['rowid'] !== department.id || codeCheck.getPkKey(row) !== department.id
    || row['DepID'] !== department.code || row[qualifierField] !== department.qualifier) {
    throw Error('未能按编号确认同一原机构档案')
  }
  const assertResult = codeCheck.captureReadResult(), assertRow = codeCheck.captureReadRow(row, registrationFields)
  return () => {assertResult(); assertRow()}
}

async function read(): Promise<void> {
  if (!active || !canRead.value || !department || loading.value) return
  if (!register || register.getDataSet() !== dataSet || register.primaryKey !== primaryKey) {
    error.value = `缺少原场景的正式${title}视图`
    return
  }
  status.value = ''; error.value = ''; ready.value = false; loading.value = true
  if (!used) register.page = 1
  used = true
  assertCodeCheck = undefined
  try {
    assertDepartment()
    assertCodeCheck = await checkRegistration()
    assertDepartment(); assertCodeCheck()
    if (register.validateQueryResult !== validateRegister) {
      register.validateQueryResult = validateRegister
      register.events.on('requestStateChanged', registerStateChanged)
    }
    register.queryContext = {...originalRegisterContext, departmentCode: department.code, [qualifierParam]: department.qualifier}
    const result = await register.requestRefresh({defer: false})
    assertDepartment(); assertCodeCheck()
    if (!result.success || result.refreshStatus !== 'read') throw register.loadingError ?? Error(`${title}读取未完成`)
    register.captureReadResult()()
    status.value = register.countReported === true && register.total === 0 && register.nextPageAvailable !== true
      ? `当前查询没有匹配的可见${title}` : ''
    ready.value = true
  } catch (cause) {
    if (active && canRead.value) error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {if (active) loading.value = false}
}

detail?.events.on('currentRowChanged', invalidateDepartment)
detail?.events.on('requestStateChanged', invalidateDepartment)
detail?.events.on('configChanged', invalidateDepartment)
codeCheck?.events.on('configChanged', invalidateDepartment)
codeCheck?.events.on('requestStateChanged', invalidateDepartment)
onBeforeUnmount(() => {
  active = false
  detail?.events.off('currentRowChanged', invalidateDepartment)
  detail?.events.off('requestStateChanged', invalidateDepartment)
  detail?.events.off('configChanged', invalidateDepartment)
  codeCheck?.events.off('configChanged', invalidateDepartment)
  codeCheck?.events.off('requestStateChanged', invalidateDepartment)
  releaseReads()
})
</script>
