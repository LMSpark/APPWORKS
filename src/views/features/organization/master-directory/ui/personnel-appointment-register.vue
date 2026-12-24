<!--
@module app:views/features/organization/master-directory/ui/personnel-appointment-register
职责：从原人员档案按编号查看当前执行域获准的任职登记。
边界：先独立核同一原人员档案，再经本人正式部门入口装配原任职模型，逐页验证返回记录与字段许可。
AI用途：编排人员详情的按编号任职查询或复核来源入口撤权时，从此处定位原档案与独立任职查询的生命周期。
-->
<template>
  <RendererSection title="任职登记" :bordered="false" :grid-columns="1" :error="error || appointmentDetail.selectionError.value"
    :status="loading ? '正在核对人员编号并读取任职登记…' : status">
    <RendererButton v-if="canRead && !ready" :disabled="loading" label="查看任职登记" @click="read" />
    <RendererTable v-if="ready && appointmentKey" :data-view-key="appointmentKey" :children="fields" :actions="actions" :auto-columns="false"
      :show-data-view-meta="false" :pagination="{pageSizes: [20, 50, 100]}" />
    <AppointmentRecordDetail v-if="appointmentDetailKey" :details="appointmentDetail" :data-view-key="appointmentDetailKey" :view-id="appointmentViewId" />
  </RendererSection>
</template>

<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {computed, onBeforeUnmount, ref, watch} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {getDynamicRouter, NativePageRuntimeSession, type RuntimeNavigationItem} from '@spark-appworks/spark-app'
import {buildDataViewKey, RequestState, type SparkNode} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererButton, RendererSection, RendererTable, useSparkComponent, type RToolbarProps} from '@spark-appworks/spark-component'
import {resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'
import {getVuePageEntry, matchesLegacyVueTarget} from '@/registries/vue-page-registry'
import {assertMasterDataRelationPage} from '@/views/features/shared/runtime/master-data-relationship-page'
import {useScopedRecordDetail} from '@/views/features/shared/runtime/use-scoped-record-detail'
import AppointmentRecordDetail from './appointment-record-detail.vue'
import {appointmentIdentity} from './hr-record-maintenance'

const props = defineProps<{detailKey: DataViewKey}>()
const {sparkConsume, sparkProvide, sparkRemove} = useSparkComponent({type: 'personnel-appointment-register'})
const route = useRoute(), router = useRouter()
const parent = sparkConsume(PAGE_RUNTIME), detail = parent?.resolveView(props.detailKey), original = detail?.currentRow
const personnelSpace = detail?.getDataSet()
const numberView = personnelSpace ? parent?.resolveView(buildDataViewKey('Base_UserInfo', 'byAssignmentNumber', personnelSpace.scenarioId)) : undefined
const departmentPath = '/depmangement', department = getVuePageEntry(departmentPath)
const appointmentKey = department?.dataSpaceId ? buildDataViewKey('Base_User_DJ', 'byPersonnelNumber', department.dataSpaceId) : undefined
const appointmentViewId = 'byPersonnelAppointmentId'
const appointmentDetailKey = department?.dataSpaceId ? buildDataViewKey('Base_User_DJ', appointmentViewId, department.dataSpaceId) : undefined
const runtimeSession = new NativePageRuntimeSession({provide: () => undefined, remove: () => sparkRemove(PAGE_RUNTIME)})
const ready = ref(false), loading = ref(false), error = ref(''), message = ref(''), invalidated = ref(false)
const fields: SparkNode[] = [
  {type: 'r-text', props: {field: 'DepName', label: '登记机构', readonly: true}},
  {type: 'r-text', props: {field: 'JobName', label: '登记岗位', readonly: true}},
  {type: 'r-text', props: {field: 'JobID', label: '岗位引用键', readonly: true}},
]
let active = true, generation = 0, numberUsed = false
let assertCurrentRead: (() => void) | undefined

function hasDepartmentEntry(items: readonly RuntimeNavigationItem[], projectId: string): boolean {
  return items.some(item => !item.disabled && (
    item.itemKind === 'system-page' && item.path === departmentPath && matchesLegacyVueTarget({target: `vue:${item.path}`,
      projectId, nodeId: item.id, scenarioId: item.blueprintScenarioId}) === true
    || hasDepartmentEntry(item.children ?? [], projectId)
  ))
}

function currentDepartmentProject(): string | undefined {
  const projectId = resolveExecutionProjectId(route.path)
  const navigation = getDynamicRouter()?.getApplicationNavTree()
  if (projectId && navigation?.projectId === projectId && hasDepartmentEntry(navigation.items, projectId)) return projectId
  return undefined
}

const grantedProject = computed(() => {
  void getDynamicRouter()?.systemPageRevision.value
  return currentDepartmentProject()
})
const personnelNumber = original && detail?.fieldAccess(original, 'rowid').read === 'visible' ? original['rowid'] : undefined
const canRead = computed(() => !invalidated.value && Boolean(grantedProject.value)
  && typeof personnelNumber === 'string' && Boolean(personnelNumber.trim()))
const appointmentDetail = useScopedRecordDetail({
  host: {ready, session: runtimeSession, viewKey: computed(() => appointmentKey)},
  detailKey: appointmentDetailKey, keyParameter: 'appointmentRecordId', primaryKey: 'rowid', recordName: '任职',
  readScope(list, original) {
    if (!assertCurrentRead || typeof personnelNumber !== 'string' || list.queryContext['personnelNumber'] !== personnelNumber) {
      throw Error('原人员任职查询范围已失效')
    }
    assertCurrentRead()
    return {queryContext: {personnelNumber}, rowConditions: {...appointmentIdentity(original), UserID: personnelNumber}}
  },
})
const actions: RToolbarProps = {children: [{type: 'r-button', props: {dataViewKey: appointmentKey,
  label: '查看任职详情', link: true, onClick: appointmentDetail.openDetail}}]}
const status = computed(() => {
  if (!grantedProject.value) return '当前没有获准的部门任职读取入口'
  if (typeof personnelNumber !== 'string' || !personnelNumber.trim()) return '原人员编号不可读取或未登记'
  return message.value
})

function clearRead(): void {
  generation++
  assertCurrentRead = undefined
  ready.value = false
  appointmentDetail.closeDetail(false)
  loading.value = false
  message.value = ''
  runtimeSession.dispose()
  if (numberUsed && numberView && !numberView.destroyed) {
    numberView.resetState()
    numberView.queryContext = {}
  }
  numberUsed = false
}

async function verifyNumber(input: Readonly<{id: string; number: string; assertCurrent: () => void}>): Promise<() => void> {
  if (!numberView || numberView.dataTable !== detail?.dataTable || numberView.primaryKey !== 'ID') throw Error('缺少正式人员编号核验视图')
  numberUsed = true
  numberView.queryContext = {personnelNumber: input.number}
  const result = await numberView.requestRefresh({defer: false})
  input.assertCurrent()
  if (!result.success || result.refreshStatus !== 'read') throw numberView.loadingError ?? Error('人员编号核验未完成')
  if (numberView.countReported === true && numberView.total > 1) throw Error('当前可见范围内存在同编号人员，无法关联任职登记')
  const row = numberView.rows[0]
  if (!row || !numberView.isCompleteResult(1)) {
    throw Error('未能按编号确认同一原人员档案')
  }
  const assertResult = numberView.captureReadResult(), assertRow = numberView.captureReadRow(row, ['ID', 'rowid'])
  if (row['ID'] !== input.id || numberView.getPkKey(row) !== input.id || row['rowid'] !== input.number) throw Error('未能按编号确认同一原人员档案')
  return () => {assertResult(); assertRow()}
}

async function loadAppointments(input: Readonly<{projectId: string; number: string; assertCurrent: () => void}>): Promise<void> {
  const scenarioId = department?.dataSpaceId, nodeId = department?.navigationId
  if (!scenarioId || !nodeId || !appointmentKey) throw Error('缺少原部门任职场景登记')
  const runtime = runtimeSession.acquire({pageId: nodeId, scenarioIds: [scenarioId], targetId: input.number,
    async loadScenario(id) {
      input.assertCurrent()
      const dataSet = await loadLowcodeRuntimeScenario({projectId: input.projectId, scenarioId: id})
      try {
        input.assertCurrent()
        dataSet.bindFormalQueryGuard(input.assertCurrent)
        return dataSet
      } catch (cause) {dataSet.destroy(); throw cause}
    },
  })
  await runtime.load()
  input.assertCurrent()
  const view = runtime.resolveView(appointmentKey)
  if (!runtimeSession.isCurrent(runtime) || !view || view.primaryKey !== 'rowid') throw Error('缺少本次场景的正式任职视图')
  const previousValidation = view.validateQueryResult
  view.validateQueryResult = async result => {
    await previousValidation?.(result)
    input.assertCurrent()
    assertMasterDataRelationPage({
      view, result, title: '任职登记', primaryKey: 'rowid', scopeFields: ['UserID'],
      matchesScope: row => row['UserID'] === input.number,
      invalidRowMessage: '任职结果含有无法核对的人员编号或任职键',
    })
  }
  view.events.on('requestStateChanged', state => {
    if (state === RequestState.Failed && runtimeSession.isCurrent(runtime)) {
      ready.value = false
      message.value = ''
      error.value = view.loadingError?.message ?? '任职登记读取未完成'
    }
  })
  view.queryContext = {personnelNumber: input.number}
  const result = await view.requestRefresh({defer: false})
  input.assertCurrent()
  if (!result.success || result.refreshStatus !== 'read') throw view.loadingError ?? Error('任职登记读取未完成')
  view.captureReadResult()()
  message.value = view.isCompleteResult(0)
    ? '当前查询没有匹配的可见任职登记' : '按本次核对的人员编号显示可见任职登记'
  sparkProvide(PAGE_RUNTIME, runtime)
  ready.value = true
}

async function read(): Promise<void> {
  const projectId = currentDepartmentProject()
  if (!active || !canRead.value || loading.value || !projectId || !parent || !detail || !original || typeof personnelNumber !== 'string') return
  clearRead()
  error.value = ''
  loading.value = true
  const attempt = generation, originalRoute = router.currentRoute.value
  try {
    const id = original['ID']
    if (detail.primaryKey !== 'ID' || typeof id !== 'string' || !id.trim() || detail.getPkKey(original) !== id) throw Error('缺少原人员档案键')
    const assertPerson = detail.captureReadRow(original, ['ID', 'rowid'])
    const assertCurrent = () => {
      if (!active || generation !== attempt || parent.destroyed || router.currentRoute.value !== originalRoute || detail.currentRow !== original
        || currentDepartmentProject() !== projectId) throw Error('原人员档案或部门任职入口已失效')
      assertPerson()
    }
    assertCurrentRead = assertCurrent
    const assertNumber = await verifyNumber({id, number: personnelNumber, assertCurrent})
    assertCurrentRead = () => {assertCurrent(); assertNumber()}
    await loadAppointments({projectId, number: personnelNumber, assertCurrent: assertCurrentRead})
  } catch (cause) {
    if (active && generation === attempt) error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {if (active && generation === attempt) loading.value = false}
}

function invalidateRead(): void {
  try {assertCurrentRead?.()} catch {
    invalidated.value = detail?.currentRow !== original
    clearRead()
  }
}

detail?.events.on('currentRowChanged', invalidateRead)
detail?.events.on('requestStateChanged', invalidateRead)
detail?.events.on('configChanged', invalidateRead)
numberView?.events.on('requestStateChanged', invalidateRead)
numberView?.events.on('configChanged', invalidateRead)
watch(router.currentRoute, invalidateRead, {flush: 'sync'})
watch(grantedProject, project => {
  if (!project) {clearRead(); error.value = ''}
  else invalidateRead()
}, {flush: 'sync'})
onBeforeUnmount(() => {
  active = false
  detail?.events.off('currentRowChanged', invalidateRead)
  detail?.events.off('requestStateChanged', invalidateRead)
  detail?.events.off('configChanged', invalidateRead)
  numberView?.events.off('requestStateChanged', invalidateRead)
  numberView?.events.off('configChanged', invalidateRead)
  clearRead()
})
</script>
