<!--
@module app:views/features/organization/master-directory/ui/department-related-register
职责：按当前机构档案或其原岗位查询下级、适用岗位及任职登记。
边界：各命名视图持有独立的原机构编号核验、权限、分页与释放。直接下级只描述当次可见的登记关系。
-->
<template>
  <RendererSection :title="title" :bordered="false" :grid-columns="1" :error="error || positionDetail?.selectionError.value || appointmentDetail?.selectionError.value || ''"
    :status="loading ? `正在核对机构并读取${title}…` : status">
    <RendererButton v-if="canRead && !ready" :label="`查看${title}`" :disabled="loading" @click="read" />
    <RendererTable v-if="ready" :data-view-key="registerKey" :children="fields" v-bind="tableOptions" :auto-columns="false"
      :show-data-view-meta="false" :pagination="{pageSizes: [20, 50, 100]}" />
    <PositionDetailDialog v-if="positionDetail?.opening.value" :data-view-key="positionDetailKey" :fields="fields"
      :loading="positionDetail.detailLoading.value" :error="positionDetail.detailError.value" :ready="positionDetail.detailReady.value"
      @close="positionDetail.closeDetail(false)">
      <slot name="position-detail" :position-key="positionDetailKey" />
    </PositionDetailDialog>
    <template v-if="appointmentDetail?.opening.value">
      <OrganizationRecordEditor v-if="appointmentDetail.detailReady.value" :spec="positionAppointmentEditor"
        :data-view-key="appointmentDetailKey" :record-id="appointmentDetail.opening.value.id"
        :assert-entry="appointmentDetail.opening.value.assertCurrent" @finish="appointmentDetail.closeDetail(false)" />
      <RendererDialog v-else :model-value="true" title="任职详情" :append-to-body="true"
        @update:model-value="appointmentDetail.closeDetail">
        <p v-if="appointmentDetail.detailLoading.value" role="status">正在读取任职详情…</p>
        <p v-else-if="appointmentDetail.detailError.value" role="alert">{{ appointmentDetail.detailError.value }}</p>
        <template #footer><RendererButton label="关闭" @click="appointmentDetail.closeDetail(false)" /></template>
      </RendererDialog>
    </template>
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref} from 'vue'
import {buildDataViewKey, RequestState, type DataRow, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import type {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import {PAGE_RUNTIME, RendererButton, RendererDialog, RendererSection, RendererTable, useSparkComponent, type RToolbarProps} from '@spark-appworks/spark-component'
import {assertMasterDataRelationPage} from '@/views/features/shared/runtime/master-data-relationship-page'
import {useScopedRecordDetail} from '@/views/features/shared/runtime/use-scoped-record-detail'
import PositionDetailDialog from '../../job-management/ui/position-detail-dialog.vue'
import {positionAppointmentEditor} from './hr-record-maintenance'
import OrganizationRecordEditor from './organization-record-editor.vue'

const generalPosition = (value: unknown): boolean => value === null || value === ''
const rootParentCodes = new Set(['0', '000000', 'null', 'undefined'])

type AppointmentPosition = Readonly<{jobReference: string; assertCurrent: () => void}>
type DepartmentReference = Readonly<{
  id: string
  code: string
  qualifierValue: string | undefined
  position?: AppointmentPosition
  assertCurrent: () => void
}>
type DepartmentRegister = Readonly<{
  title: string
  model: string
  view: string
  codeCheckView: string
  primaryKey: string
  qualifier?: Readonly<{field: string; label: string; param: string}>
  resultScopeFields: readonly string[]
  matchesScope: (row: DataRow, reference: DepartmentReference) => boolean
  invalidRowMessage: string
  fields: SparkNode[]
}>

const appointmentFields: SparkNode[] = [
  {type: 'r-text', props: {field: 'JobName', label: '登记岗位', readonly: true}},
  {type: 'r-text', props: {field: 'UserName', label: '登记人员', readonly: true}},
]
const appointmentDepartment = {field: 'DepName', label: '名称', param: 'departmentName'}
const matchesDepartment = (row: DataRow, reference: DepartmentReference) =>
  row['DepID'] === reference.code && row['DepName'] === reference.qualifierValue

type RegisterKind = 'directReports' | 'positions' | 'appointments' | 'positionAppointments'
const registers: Record<RegisterKind, DepartmentRegister> = {
  directReports: {
    title: '直接下级', model: 'Base_DepartInfo', view: 'directReports', codeCheckView: 'byChildParentCode', primaryKey: 'rowid',
    resultScopeFields: ['Prowid'],
    matchesScope: (row, reference) => row['Prowid'] === reference.code && row['rowid'] !== reference.id,
    invalidRowMessage: '下级结果含有无法核对的上级编号或机构键',
    fields: [
      {type: 'r-text', props: {field: 'DepName', label: '机构名称', readonly: true}},
      {type: 'r-text', props: {field: 'DepID', label: '机构编号', readonly: true}},
    ],
  },
  positions: {
    title: '适用岗位', model: 'Base_JobInfo', view: 'default', codeCheckView: 'byPositionCode', primaryKey: 'ID',
    qualifier: {field: 'DepLevelCode', label: '级别', param: 'departmentLevelCode'},
    resultScopeFields: ['Depid', 'DepLevelCode'],
    matchesScope: (row, reference) => row['DepLevelCode'] === reference.qualifierValue
      && (row['Depid'] === reference.code || generalPosition(row['Depid'])),
    invalidRowMessage: '岗位结果含有无法核对的适用范围或岗位键',
    fields: [
      {type: 'r-text', props: {field: 'JobName', label: '岗位名称', readonly: true}},
      {type: 'r-text', props: {field: 'JobCode', label: '岗位编号', readonly: true}},
      {type: 'r-text', props: {field: 'Depid', label: '适用范围', readonly: true,
        emptyText: '级别通用', displayFormatter: (value: unknown) => generalPosition(value) ? '级别通用' : '本机构'}},
    ],
  },
  appointments: {
    title: '任职登记', model: 'Base_User_DJ', view: 'default', codeCheckView: 'byRosterCode', primaryKey: 'rowid',
    qualifier: appointmentDepartment,
    resultScopeFields: ['DepID', 'DepName'],
    matchesScope: matchesDepartment,
    invalidRowMessage: '任职结果含有无法核对的机构登记或任职键',
    fields: appointmentFields,
  },
  positionAppointments: {
    title: '岗位任职', model: 'Base_User_DJ', view: 'byDepartmentAndJob', codeCheckView: 'byPositionRosterCode', primaryKey: 'rowid',
    qualifier: appointmentDepartment,
    resultScopeFields: ['DepID', 'DepName', 'JobID'],
    matchesScope: (row, reference) => reference.position !== undefined && matchesDepartment(row, reference)
      && row['JobID'] === reference.position.jobReference,
    invalidRowMessage: '任职结果含有无法核对的岗位或机构登记',
    fields: appointmentFields,
  },
}

const props = defineProps<{detailKey: string; kind: RegisterKind; runtimeSession?: NativePageRuntimeSession; positionKey?: string}>()
const relation = registers[props.kind]
const {title, qualifier, primaryKey, fields} = relation
const {sparkConsume} = useSparkComponent({type: `department-${props.kind}`})
const registrationFields = qualifier ? ['rowid', 'DepID', qualifier.field] : ['rowid', 'DepID']
const referenceLabel = qualifier ? `机构编号或${qualifier.label}` : '机构编号'
const runtime = sparkConsume(PAGE_RUNTIME), detail = runtime?.resolveView(props.detailKey), record = detail?.currentRow
const dataSet = detail?.getDataSet()
const byPosition = props.kind === 'positionAppointments'
const positionView = byPosition && props.positionKey ? runtime?.resolveView(props.positionKey) : undefined
const registerKey = dataSet ? buildDataViewKey(relation.model, relation.view, dataSet.scenarioId) : ''
const register = registerKey ? runtime?.resolveView(registerKey) : undefined
const codeCheck = dataSet ? runtime?.resolveView(buildDataViewKey('Base_DepartInfo', relation.codeCheckView, dataSet.scenarioId)) : undefined
const status = ref(''), error = ref(''), loading = ref(false), ready = ref(false)

/** 任职 JobID 使用已核岗位的物理行标识。ID 确认岗位详情身份。 */
function capturePosition(code: string): AppointmentPosition | undefined {
  const view = positionView, row = view?.currentRow
  if (!view || !row || view.getDataSet() !== dataSet || view.viewId !== 'byDepartmentAndId'
    || view.dataTable?.modelBinding?.modelName !== 'Base_JobInfo' || view.primaryKey !== 'ID') {
    throw Error('缺少同一原机构的岗位详情')
  }
  const jobReference = row['rowid']
  if (view.fieldAccess(row, 'rowid').read !== 'visible') {
    status.value = '岗位引用键不可读取'
    return undefined
  }
  if (typeof jobReference !== 'string' || !jobReference.trim()) {
    status.value = '原岗位缺少任职引用'
    return undefined
  }
  const id = view.getPkKey(row)
  const level = view.queryContext['departmentLevelCode']
  if (typeof id !== 'string' || !id.trim() || view.queryContext['jobRecordId'] !== id
    || view.queryContext['departmentCode'] !== code || typeof level !== 'string' || !level.trim()
    || row['DepLevelCode'] !== level || (row['Depid'] !== code && !generalPosition(row['Depid']))) {
    throw Error('原岗位与当前机构适用范围不一致')
  }
  const assertResult = view.captureReadResult()
  const assertRow = view.captureReadRow(row, ['ID', 'rowid', 'Depid', 'DepLevelCode'])
  return {jobReference, assertCurrent() {
    if (view.currentRow !== row || view.queryContext['jobRecordId'] !== id
      || view.queryContext['departmentCode'] !== code || view.queryContext['departmentLevelCode'] !== level) {
      throw Error('原岗位详情已失效')
    }
    assertResult()
    assertRow()
  }}
}

function captureDepartment(): DepartmentReference | undefined {
  if (!detail?.dataTable || !record || detail.primaryKey !== 'rowid') throw Error('缺少原机构档案')
  if (registrationFields.slice(1).some(field => detail.fieldAccess(record, field).read !== 'visible')) {
    status.value = `${referenceLabel}不可读取`
    return undefined
  }
  const id = record['rowid'], code = record['DepID']
  const seenQualifier = qualifier ? record[qualifier.field] : undefined
  const qualifierValue = typeof seenQualifier === 'string' && seenQualifier.trim() ? seenQualifier : undefined
  if (typeof id !== 'string' || !id.trim() || detail.getPkKey(record) !== id) throw Error('无法确认原机构档案键')
  if (typeof code !== 'string' || !code.trim() || (qualifier && qualifierValue === undefined)) {
    status.value = `原档案缺少${referenceLabel}`
    return undefined
  }
  if (props.kind === 'directReports' && rootParentCodes.has(code.trim().toLowerCase())) {
    status.value = '机构编号是根占位值，无法确认直接下级'
    return undefined
  }
  const assertRow = detail.captureReadRow(record, registrationFields)
  const position = byPosition ? capturePosition(code) : undefined
  if (byPosition && !position) return undefined
  return {id, code, qualifierValue, ...(position ? {position} : {}), assertCurrent() {
    if (runtime?.destroyed || detail.currentRow !== record) throw Error('原机构档案已失效')
    assertRow()
    position?.assertCurrent()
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

const positionDetailKey = dataSet && props.kind === 'positions'
  ? buildDataViewKey(relation.model, 'byDepartmentAndId', dataSet.scenarioId) : ''
const positionDetail = props.runtimeSession && positionDetailKey ? useScopedRecordDetail({
  host: {ready, session: props.runtimeSession, viewKey: computed(() => registerKey)},
  detailKey: positionDetailKey, keyParameter: 'jobRecordId', primaryKey, recordName: '适用岗位',
  readScope(list) {
    assertDepartment()
    const level = department?.qualifierValue, code = department?.code
    if (!level || !code || !assertCodeCheck || list !== register || list.queryContext['departmentLevelCode'] !== level
      || list.queryContext['departmentCode'] !== code) throw Error('原适用岗位查询范围已失效')
    assertCodeCheck()
    return {queryContext: {departmentCode: code, departmentLevelCode: level}, rowConditions: {DepLevelCode: level}}
  },
  validateDetail(result) {
    if (!department || result.rows.some(row => relation.resultScopeFields.some(field => result.readFieldAccess(row, field) !== 'visible')
      || !relation.matchesScope(row, department))) throw Error(relation.invalidRowMessage)
  },
}) : undefined
const appointmentDetailKey = dataSet && byPosition ? buildDataViewKey(relation.model, 'byAppointmentId', dataSet.scenarioId) : ''
const appointmentDetail = props.runtimeSession && appointmentDetailKey ? useScopedRecordDetail({
  host: {ready, session: props.runtimeSession, viewKey: computed(() => registerKey)},
  detailKey: appointmentDetailKey, keyParameter: 'appointmentRecordId', primaryKey, recordName: '任职',
  readScope(list) {
    assertDepartment()
    const code = department?.code, name = department?.qualifierValue, job = department?.position?.jobReference
    if (!code || !name || !job || !assertCodeCheck || list !== register || list.queryContext['departmentCode'] !== code
      || list.queryContext['departmentName'] !== name || list.queryContext['assignmentJobId'] !== job) {
      throw Error('原岗位任职查询范围已失效')
    }
    assertCodeCheck()
    return {
      queryContext: {departmentCode: code, departmentName: name, assignmentJobId: job},
      rowConditions: {DepID: code, DepName: name, JobID: job},
    }
  },
}) : undefined
const tableOptions: {actions?: RToolbarProps} = positionDetail || appointmentDetail ? {actions: {children: [
  positionDetail
    ? {type: 'r-button', props: {dataViewKey: registerKey, label: '查看岗位详情', link: true, onClick: positionDetail.openDetail}}
    : {type: 'r-button', props: {dataViewKey: registerKey, label: '查看任职详情', link: true, onClick: appointmentDetail?.openDetail}},
]}} : {}

const validateRegister: NonNullable<DataView['validateQueryResult']> = async result => {
  await previousValidation?.(result)
  assertDepartment()
  if (!department || !assertCodeCheck || !register) throw Error('缺少本次机构编号核对')
  assertCodeCheck()
  const reference = department
  assertMasterDataRelationPage({
    view: register, result, title, primaryKey, scopeFields: relation.resultScopeFields,
    matchesScope: row => relation.matchesScope(row, reference), invalidRowMessage: relation.invalidRowMessage,
  })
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
    error.value = byPosition ? '原岗位或机构范围已变化，请重新打开详情' : '原机构档案已变化，请重新打开详情'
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
    || row['DepID'] !== department.code || (qualifier && row[qualifier.field] !== department.qualifierValue)) {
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
    const context = {...originalRegisterContext, departmentCode: department.code,
      ...(qualifier ? {[qualifier.param]: department.qualifierValue} : {}),
      ...(department.position ? {assignmentJobId: department.position.jobReference} : {})}
    register.queryContext = context
    assertDepartment(); assertCodeCheck()
    if (Object.entries(context).some(([key, value]) => register.queryContext[key] !== value)) {
      throw Error(`原${title}查询参数已变化`)
    }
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
positionView?.events.on('currentRowChanged', invalidateDepartment)
positionView?.events.on('requestStateChanged', invalidateDepartment)
positionView?.events.on('configChanged', invalidateDepartment)
codeCheck?.events.on('configChanged', invalidateDepartment)
codeCheck?.events.on('requestStateChanged', invalidateDepartment)
onBeforeUnmount(() => {
  active = false
  detail?.events.off('currentRowChanged', invalidateDepartment)
  detail?.events.off('requestStateChanged', invalidateDepartment)
  detail?.events.off('configChanged', invalidateDepartment)
  positionView?.events.off('currentRowChanged', invalidateDepartment)
  positionView?.events.off('requestStateChanged', invalidateDepartment)
  positionView?.events.off('configChanged', invalidateDepartment)
  codeCheck?.events.off('configChanged', invalidateDepartment)
  codeCheck?.events.off('requestStateChanged', invalidateDepartment)
  releaseReads()
})
</script>
