<!--
@module app:views/features/application/crm/ui/attendance-page
职责：在 CRM 原外勤签到入口消费正式签到的列表与按键详情。
边界：历史快照直接展示，当前任职通过同场景获准读取独立呈现。
-->
<template>
  <RendererSection title="外勤签到" :bordered="false" :grid-columns="1" :grid-gap="16"
    :status="loading ? '正在读取签到记录…' : ''" :error="error || selectionError"
    :retryable="!loading && !ready" @retry="loadCurrentRoute">
    <RendererTable v-if="ready" :data-view-key="viewKey" :children="listFields" :filter="filter" :actions="actions"
      :auto-columns="false" :show-data-view-meta="false" :stripe="true" :pagination="{pageSizes: [10, 20, 50]}" />
    <RendererDialog v-if="opening" :model-value="true" :data-view-key="detailKey" title="签到详情"
      :append-to-body="true" :width="760" @update:model-value="closeDetail">
      <p v-if="detailLoading" role="status">正在读取原签到详情…</p>
      <p v-if="detailError" role="alert">{{ detailError }}</p>
      <RendererDetail v-if="detailReady" :data-view-key="detailKey" context-data-member="currentRow"
        :children="detailFields" :auto-columns="false" :show-data-view-meta="false" :grid-columns="2" />
      <AttendanceAppointments v-if="detailReady" :detail-key="detailKey" />
      <template #footer><RendererButton label="关闭" @click="closeDetail(false)" /></template>
    </RendererDialog>
  </RendererSection>
</template>

<script setup lang="ts">
import {computed} from 'vue'
import {useRoute} from 'vue-router'
import {buildDataViewKey, type SparkNode} from '@spark-appworks/spark-data'
import {RendererButton, RendererDetail, RendererDialog, RendererSection, RendererTable,
  type RFilterProps, type RToolbarProps} from '@spark-appworks/spark-component'
import {resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {getVuePageEntry, matchesLegacyVueTarget} from '@/registries/vue-page-registry'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import AttendanceAppointments from './attendance-appointments.vue'
import {useScopedRecordDetail} from '@/views/features/shared/runtime/use-scoped-record-detail'

const path = '/AttendanceView', modelName = 'pmp_crm_attendance', route = useRoute()
const entry = getVuePageEntry(path)
if (!entry?.dataSpaceId || !entry.navigationId) throw Error('外勤签到缺少原导航和数据空间登记')
const scenarioId = entry.dataSpaceId, detailKey = buildDataViewKey(modelName, 'byId', scenarioId)
const today = new Date(), month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
const startDate = `${month}-01`, endDate = `${month}-${String(today.getDate()).padStart(2, '0')}`
const host = useFeaturePageRuntime({scenarioId, navigationId: entry.navigationId, modelName,
  componentType: 'crm-attendance', title: entry.title,
  queryContext() {
    if (matchesLegacyVueTarget({target: `vue:${path}`, projectId: resolveExecutionProjectId(route.path),
      nodeId: route.meta['nodeId'], scenarioId: route.meta['blueprintScenarioId']}) !== true) {
      throw Error('外勤签到入口与原 CRM 导航不一致')
    }
    return {}
  },
  prepareView(view) {
    view.filterExpression = {logic: 'and', filters: [
      {field: 'attendance_date', operator: 'gte', value: startDate},
      {field: 'attendance_date', operator: 'lte', value: endDate},
    ]}
  },
})
const {viewKey, ready, loading, error, loadCurrentRoute} = host
const {opening, selectionError, detailError, detailLoading, detailReady, openDetail, closeDetail} = useScopedRecordDetail({
  host, detailKey, keyParameter: 'attendanceId', primaryKey: 'id', recordName: '签到',
})

const labels = {
  attendance_date: '签到日期', attendance_time: '签到时间', attendance_no: '签到单号',
  customer_name_snapshot: '签到时客户名称', contact_name: '联系人', visitor_user_name: '签到时外勤姓名',
  sign_type: '签到类型', visit_address: '签到地址', remark: '备注', status: '状态',
}
function readFields(fields: Readonly<Record<string, string>>): SparkNode[] {
  return Object.entries(fields).map(([field, label]) => ({type: 'r-text', props: {field, label, readonly: true}}))
}
const listFields = readFields(labels)
const detailFields = readFields({...labels, customer_code: '客户编号', visitor_user_id: '外勤人员引用',
  visit_no: '来源拜访单号', longitude: '经度', latitude: '纬度'})
const filter: RFilterProps = {autoQuery: false, firstPageOnSearch: true, queryOnReset: true, initialValues: {attendance_date: [startDate, endDate]},
  showExpressionEditor: false, showDataViewMeta: false, children: [
    {type: 'r-text', props: {field: 'customer_name_snapshot', label: '客户名称或编号', placeholder: '客户名称或编号', filterTrim: true,
      filterAlternatives: [{field: 'customer_name_snapshot', operator: 'contains'}, {field: 'customer_code', operator: 'contains'}]}},
    {type: 'r-text', props: {field: 'visitor_user_id', label: '外勤人员编号', filterOp: 'eq', filterTrim: true}},
    {type: 'r-text', props: {field: 'status', label: '状态', filterOp: 'eq', filterTrim: true}},
    {type: 'r-date', props: {field: 'attendance_date', label: '签到日期', dateType: 'daterange', valueFormat: 'YYYY-MM-DD'}},
  ]}
const actions = computed<RToolbarProps>(() => ({children: [
  {type: 'r-button', props: {dataViewKey: viewKey.value, label: '查看详情', link: true, onClick: openDetail}},
]}))
</script>
