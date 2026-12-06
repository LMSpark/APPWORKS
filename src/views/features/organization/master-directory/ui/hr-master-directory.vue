<!--
@module app:views/features/organization/master-directory/ui/hr-master-directory
职责：沿人力资源原个人入口呈现获准读取的主档列表。
边界：仅消费原场景的正式列表和按原行键读取的详情。机构上级编号来自原行。
-->
<template>
  <RendererSection :title="title" :bordered="false" :grid-columns="1" :grid-gap="12"
    :status="loading ? `正在读取${title}…` : ''" :error="error || selectionError" :retryable="!loading && !ready" @retry="loadCurrentRoute">
    <RendererTable v-if="ready" :data-view-key="viewKey" :children="fields" :filter="filter" :actions="actions"
      :auto-columns="false" :show-data-view-meta="false" :stripe="true" :pagination="{pageSizes: [10, 20, 50, 100]}" />
    <RendererDialog v-if="opening" :model-value="true" :data-view-key="detailKey" :title="`${title}详情`"
      :append-to-body="true" @update:model-value="closeDetail">
      <p v-if="detailLoading" role="status">正在读取主档详情…</p>
      <p v-if="detailError" role="alert">{{ detailError }}</p>
      <RendererDetail v-if="detailReady" :data-view-key="detailKey" context-data-member="currentRow"
        :children="detailFields" :auto-columns="false" :show-data-view-meta="false" />
      <slot v-if="detailReady" name="detail" :detail-key="detailKey" />
      <template #footer><RendererButton label="关闭" @click="closeDetail(false)" /></template>
    </RendererDialog>
  </RendererSection>
</template>

<script setup lang="ts">
import {computed} from 'vue'
import {useRoute} from 'vue-router'
import {RendererButton, RendererDetail, RendererDialog, RendererSection, RendererTable, type RFilterProps, type RToolbarProps} from '@spark-appworks/spark-component'
import {buildDataViewKey, type SparkNode} from '@spark-appworks/spark-data'
import {resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {getVuePageEntry, matchesLegacyVueTarget} from '@/registries/vue-page-registry'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {useScopedRecordDetail} from '@/views/features/shared/runtime/use-scoped-record-detail'

const props = defineProps<{
  entryPath: string
  title: string
  modelName: string
  primaryKey: string
  nameField: string
  codeField: string
  parentField?: string
  searchLabel: string
}>()

const route = useRoute(), entry = getVuePageEntry(props.entryPath)
if (!entry?.dataSpaceId || !entry.navigationId) throw Error(`${props.title}缺少原导航和数据空间登记`)
const host = useFeaturePageRuntime({
  scenarioId: entry.dataSpaceId, navigationId: entry.navigationId, modelName: props.modelName,
  title: props.title, componentType: 'hr-master-directory',
  queryContext() {
    if (matchesLegacyVueTarget({target: `vue:${props.entryPath}`, projectId: resolveExecutionProjectId(route.path),
      nodeId: route.meta['nodeId'], scenarioId: route.meta['blueprintScenarioId']}) !== true) {
      throw Error(`${props.title}与原人力资源入口不一致`)
    }
    return {}
  },
})
const {viewKey, ready, loading, error, loadCurrentRoute} = host
const detailKey = buildDataViewKey(props.modelName, 'byId', entry.dataSpaceId)
const {opening, selectionError, detailError, detailLoading, detailReady, openDetail, closeDetail} = useScopedRecordDetail({
  host, detailKey, keyParameter: 'masterRecordId', primaryKey: props.primaryKey, recordName: props.title,
})

const fields: SparkNode[] = [
  {type: 'r-text', props: {field: props.nameField, label: '名称', readonly: true}},
  {type: 'r-text', props: {field: props.codeField, label: '编号', readonly: true}},
]
const detailFields: SparkNode[] = [...fields, {type: 'r-text', props: {field: props.primaryKey, label: '档案键', readonly: true}}]
if (props.parentField) detailFields.push({type: 'r-text', props: {field: props.parentField, label: '登记的上级机构编号', readonly: true}})
const actions = computed<RToolbarProps>(() => ({children: [
  {type: 'r-button', props: {dataViewKey: viewKey.value, label: '查看详情', link: true, onClick: openDetail}},
]}))
const filter: RFilterProps = {autoQuery: false, firstPageOnSearch: true, queryOnReset: true, showExpressionEditor: false,
  showDataViewMeta: false, children: [{type: 'r-text', props: {field: props.nameField, label: props.searchLabel,
    placeholder: props.searchLabel, filterTrim: true, filterAlternatives: [
      {field: props.nameField, operator: 'contains'}, {field: props.codeField, operator: 'contains'},
    ]}}]}
</script>
