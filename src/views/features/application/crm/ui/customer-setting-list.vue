<!--
@module app:views/features/application/crm/ui/customer-setting-list
职责：在客户权限或移交原入口展示正式设置及按原键打开的详情。
边界：两入口使用独立的个人导航、场景与设置类型。
AI用途：按入口类型核对原设置键、详情与关联读取，不沿用另一入口的查询。
-->
<template>
  <RendererSection :title="title" :bordered="false" :grid-columns="1" :grid-gap="16"
    :status="loading ? `正在读取${title}设置…` : ''" :error="error || selectionError"
    :retryable="!loading && !ready" @retry="loadCurrentRoute">
    <RendererTable v-if="ready" :data-view-key="viewKey" :children="columns" :filter="filter" :actions="actions"
      :auto-columns="false" :show-data-view-meta="false" :stripe="true" />
    <RendererDialog v-if="opening" :model-value="true" :data-view-key="detailKey" :title="presentation.detailTitle"
      :append-to-body="true" :width="760" @update:model-value="closeDetail">
      <p v-if="detailLoading" role="status">正在读取原设置详情…</p>
      <p v-if="detailError" role="alert">{{ detailError }}</p>
      <RendererDetail v-if="detailReady" :data-view-key="detailKey" context-data-member="currentRow"
        :children="detailFields" :auto-columns="false" :show-data-view-meta="false" :grid-columns="2" />
      <CustomerSettingReferences v-if="detailReady" :detail-key="detailKey" />
      <template #footer><RendererButton label="关闭" @click="closeDetail(false)" /></template>
    </RendererDialog>
  </RendererSection>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { buildDataViewKey, type DataView, type SparkNode } from '@spark-appworks/spark-data'
import { RendererButton, RendererDetail, RendererDialog, RendererSection, RendererTable,
  type RFilterProps, type RToolbarProps } from '@spark-appworks/spark-component'
import { resolveExecutionProjectId } from '@/platform-adapters/application-access/application-scope'
import { getVuePageEntry, matchesLegacyVueTarget } from '@/registries/vue-page-registry'
import { useFeaturePageRuntime } from '@/views/features/shared/runtime/use-feature-page-runtime'
import CustomerSettingReferences from './customer-setting-references.vue'
import { useScopedRecordDetail } from '@/views/features/shared/runtime/use-scoped-record-detail'

const props = defineProps<{settingKind: 'permission' | 'transfer'}>()
const kind = props.settingKind
/** 列表与详情均只接纳本次查询中可核对类型的正式记录。 */
const validateSettingKind: NonNullable<DataView['validateQueryResult']> = result => {
  if (result.rows.some(row => result.readFieldAccess(row, 'setting_kind') !== 'visible' || row['setting_kind'] !== kind)) {
    throw Error('当前查询无法核对原设置类型')
  }
}
const presentation = {
  permission: {path: '/CustomerPermissionView', detailTitle: '客户权限设置详情', scope: '客户范围', source: '授权人引用', target: '被授权人引用'},
  transfer: {path: '/CustomerTransferView', detailTitle: '客户移交详情', scope: '移交客户范围', source: '移交人引用', target: '接收人引用'},
}[kind]
const path = presentation.path
const entry = getVuePageEntry(path)
if (!entry?.dataSpaceId || !entry.navigationId) throw Error(`${path} 缺少原导航和数据空间登记`)
const scenarioId = entry.dataSpaceId, title = entry.title, modelName = 'pmp_crm_setting', route = useRoute()
const detailKey = buildDataViewKey(modelName, 'byId', scenarioId)
const host = useFeaturePageRuntime({
  scenarioId, navigationId: entry.navigationId, modelName, componentType: `crm-customer-${kind}`, title,
  queryContext() {
    if (matchesLegacyVueTarget({target: `vue:${path}`, projectId: resolveExecutionProjectId(route.path),
      nodeId: route.meta['nodeId'], scenarioId: route.meta['blueprintScenarioId']}) !== true) {
      throw Error(`${title}入口与原 CRM 导航不一致`)
    }
    return {}
  },
  prepareView: requireSettingKind,
})
const {viewKey, ready, loading, error, loadCurrentRoute} = host
const {opening, selectionError, detailError, detailLoading, detailReady, openDetail, closeDetail} = useScopedRecordDetail({
  host, detailKey, keyParameter: 'settingId', primaryKey: 'id', recordName: '设置', validateDetail: validateSettingKind,
})

const listLabels = {
  setting_no: '设置编号', customer_scope: presentation.scope, customer_id: '客户键',
  source_owner_user_id: presentation.source, target_owner_user_id: presentation.target,
  permission_level: '权限级别', status: '设置状态', setting_date: '设置日期',
}
const detailLabels = {...listLabels, notify_user_id: '通知人员引用', department_name: '记录部门', data_range: '数据范围',
  approval_status: '审批状态', effective_date: '生效日期', expire_date: '到期日期', remark: '备注'}
function readFields(labels: Readonly<Record<string, string>>): SparkNode[] {
  return Object.entries(labels).map(([field, label]) => ({type: 'r-text', props: {field, label, readonly: true}}))
}
function flagLabel(value: unknown): string {
  if (value === true || value === 1 || value === '1') return '是'
  if (value === false || value === 0 || value === '0') return '否'
  return '待确认'
}
const columns = readFields(listLabels)
const detailFields: SparkNode[] = [...readFields(detailLabels), ...Object.entries({allow_view: '允许查看', allow_edit: '允许编辑', allow_transfer: '允许移交'})
  .map(([field, label]) => ({type: 'r-text', props: {field, label, readonly: true, displayFormatter: flagLabel}}))]
const filter: RFilterProps = {autoQuery: false, firstPageOnSearch: true, queryOnReset: true,
  showExpressionEditor: false, showDataViewMeta: false, children: [
    {type: 'r-text', props: {field: 'setting_no', label: '设置编号', filterOp: 'contains', filterTrim: true}},
    {type: 'r-text', props: {field: 'customer_id', label: '客户键', filterOp: 'eq', filterTrim: true}},
    {type: 'r-text', props: {field: 'department_name', label: '部门', filterOp: 'contains', filterTrim: true}},
    {type: 'r-text', props: {field: 'status', label: '设置状态', filterOp: 'eq', filterTrim: true}},
  ]}
const actions = computed<RToolbarProps>(() => ({children: [
  {type: 'r-button', props: {dataViewKey: viewKey.value, label: '查看详情', link: true, onClick: openDetail}},
]}))

function requireSettingKind(view: DataView): () => void {
  const previous = view.validateQueryResult
  const validate: NonNullable<DataView['validateQueryResult']> = async result => {
    if (previous) await previous(result)
    await validateSettingKind(result)
  }
  view.validateQueryResult = validate
  return () => {if (!view.destroyed && view.validateQueryResult === validate) view.validateQueryResult = previous}
}
</script>
