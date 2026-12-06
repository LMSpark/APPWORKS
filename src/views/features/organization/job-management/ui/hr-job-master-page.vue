<!--
@module app:views/features/organization/job-management/ui/hr-job-master-page
职责：在原人力资源岗位场景按选中的机构级别读取岗位列表与原档案。
边界：复用原场景的两本字典。所属机构展示岗位记录的登记值。
-->
<template>
  <RendererSection title="岗位管理" :bordered="false" :grid-columns="1" :grid-gap="12"
    :status="loading ? '正在读取岗位字典…' : ''" :error="error || levelError?.message || levelSelectionError || selectionError"
    :retryable="!loading && Boolean(error || levelError)" @retry="loadCurrentRoute">
    <RendererForm v-if="ready" :auto-columns="false" :show-data-view-meta="false" :grid-columns="1">
      <FieldSelect :model-value="levelCode" label="机构级别" presentation="tabs" :clearable="false"
        :option-data-view-key="levelKey" option-value-field="val" option-label-field="txt" @update:model-value="chooseLevel" />
    </RendererForm>
    <p v-if="ready && !levelError && !levelCode" role="status">请选择机构级别查看岗位。</p>
    <p v-if="typeError" role="alert">岗位类型读取失败：{{ typeError.message }}</p>
    <RendererButton v-if="typeError" label="重试岗位类型" @click="retryTypes" />
    <RendererTable v-if="ready && levelCode && !levelError" :key="levelCode" :data-view-key="jobKey" :children="columns" :filter="filter" :actions="actions"
      :auto-columns="false" :show-data-view-meta="false" :stripe="true" :pagination="{pageSizes: [20, 50, 100]}" />
    <RendererDialog v-if="opening" :model-value="true" :data-view-key="detailKey" title="岗位详情"
      :append-to-body="true" @update:model-value="closeDetail">
      <p v-if="detailLoading" role="status">正在读取岗位详情…</p>
      <p v-if="detailError" role="alert">{{ detailError }}</p>
      <RendererDetail v-if="detailReady" :data-view-key="detailKey" context-data-member="currentRow"
        :children="detailFields" :auto-columns="false" :show-data-view-meta="false" />
      <template #footer><RendererButton label="关闭" @click="closeDetail(false)" /></template>
    </RendererDialog>
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, ref, watch} from 'vue'
import {useRoute} from 'vue-router'
import {buildDataViewKey, type SparkNode} from '@spark-appworks/spark-data'
import * as SparkComponent from '@spark-appworks/spark-component'
import type {RFilterProps, RToolbarProps} from '@spark-appworks/spark-component'
import {resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {getVuePageEntry, matchesLegacyVueTarget} from '@/registries/vue-page-registry'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {useScopedRecordDetail} from '@/views/features/shared/runtime/use-scoped-record-detail'

const {FieldSelect, RendererButton, RendererDetail, RendererDialog, RendererForm, RendererSection, RendererTable,
  useDataViewState} = SparkComponent

const path = '/jobmangement', modelName = 'Base_JobInfo', levelModel = 'pt_depRank', typeModel = 'ISExclusiveJob'
const route = useRoute(), entry = getVuePageEntry(path)
if (!entry?.dataSpaceId || !entry.navigationId) throw Error('岗位管理缺少原导航和数据空间登记')
const scenarioId = entry.dataSpaceId
const levelKey = buildDataViewKey(levelModel, 'default', scenarioId), typeKey = buildDataViewKey(typeModel, 'default', scenarioId)
const jobKey = buildDataViewKey(modelName, 'default', scenarioId), detailKey = buildDataViewKey(modelName, 'byId', scenarioId)
const host = useFeaturePageRuntime({
  scenarioId, navigationId: entry.navigationId, modelName: levelModel, componentType: 'hr-job-master-page', title: '岗位管理',
  optionViews: [typeKey], independentInitialReads: true,
  queryContext() {
    if (matchesLegacyVueTarget({target: `vue:${path}`, projectId: resolveExecutionProjectId(route.path),
      nodeId: route.meta['nodeId'], scenarioId: route.meta['blueprintScenarioId']}) !== true) throw Error('岗位管理与原人力资源入口不一致')
    return {}
  },
})
const {ready, loading, error, session, loadCurrentRoute} = host
const level = computed(() => (ready.value ? session.runtime?.resolveView(levelKey) : undefined) ?? null)
const types = computed(() => (ready.value ? session.runtime?.resolveView(typeKey) : undefined) ?? null)
const {loadingError: levelError} = useDataViewState(level)
const {loadingError: typeError} = useDataViewState(types)
const levelCode = ref(''), levelSelectionError = ref('')
const {opening, selectionError, detailError, detailLoading, detailReady, openDetail, closeDetail} = useScopedRecordDetail({
  host: {...host, viewKey: computed(() => jobKey)}, detailKey, keyParameter: 'jobRecordId', primaryKey: 'ID', recordName: '岗位',
  readScope(list) {
    const departmentLevelCode = levelCode.value
    if (!departmentLevelCode || list.queryContext['departmentLevelCode'] !== departmentLevelCode) {
      throw Error('原岗位列表的机构级别已变化')
    }
    return {queryContext: {departmentLevelCode}, rowConditions: {DepLevelCode: departmentLevelCode}}
  },
})
async function retryTypes(): Promise<void> {await types.value?.requestRefresh({defer: false})}
watch(level, () => {levelCode.value = ''; levelSelectionError.value = ''})

async function chooseLevel(value: string | number): Promise<void> {
  const source = level.value, jobs = session.runtime?.resolveView(jobKey)
  if (typeof value !== 'string' || !value.trim() || levelCode.value === value || !source || !jobs) return
  levelSelectionError.value = ''
  try {
    source.captureReadResult()()
    const matches = source.rows.filter(row => source.fieldAccess(row, 'val').read === 'visible' && row['val'] === value)
    const match = matches[0]
    if (!match || matches.length !== 1 || source.fieldAccess(match, 'txt').read !== 'visible') throw Error('无法确认所选机构级别')
  } catch {
    levelSelectionError.value = '无法确认当前查询中的机构级别'
    return
  }
  closeDetail(false)
  jobs.resetState()
  jobs.filterExpression = undefined
  jobs.queryContext = {...jobs.queryContext, departmentLevelCode: value}
  jobs.page = 1
  levelCode.value = value
  await jobs.requestRefresh({defer: false})
}

const jobType = {field: 'JobType', label: '岗位类型', optionDataViewKey: typeKey, optionValueField: 'val', optionLabelField: 'txt'}
const columns: SparkNode[] = [
  {type: 'r-text', props: {field: 'JobName', label: '岗位名称', readonly: true}},
  {type: 'r-text', props: {field: 'JobCode', label: '岗位编号', readonly: true}},
  {type: 'r-select', props: {...jobType, readonly: true}},
  {type: 'r-text', props: {field: 'DepName', label: '登记的所属机构', readonly: true}},
]
const detailFields: SparkNode[] = [...columns,
  {type: 'r-text', props: {field: 'JobDuty', label: '岗位职责', readonly: true}},
  {type: 'r-text', props: {field: 'JobQualifications', label: '任职要求', readonly: true}},
]
const filter: RFilterProps = {autoQuery: false, firstPageOnSearch: true, queryOnReset: true, showExpressionEditor: false,
  showDataViewMeta: false, children: [
    {type: 'r-text', props: {field: 'JobName', label: '搜索岗位', filterTrim: true, filterAlternatives: [
      {field: 'JobName', operator: 'contains'}, {field: 'JobCode', operator: 'contains'}, {field: 'DepName', operator: 'contains'},
    ]}},
    {type: 'r-select', props: {...jobType, clearable: true, filterOp: 'eq'}},
  ]}
const actions: RToolbarProps = {children: [
  {type: 'r-button', props: {dataViewKey: jobKey, label: '查看详情', link: true, onClick: openDetail}},
]}
</script>
