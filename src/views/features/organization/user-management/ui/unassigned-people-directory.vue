<!--
@module app:views/features/organization/user-management/ui/unassigned-people-directory
职责：通过原企业组织场景查询未分配任职的人员。
边界：人员编号为显示字段。视图无正式物理主键。
-->
<template>
  <RendererSection :bordered="false" :grid-columns="1" :grid-gap="12"
    :status="loading ? '正在读取未分配人员…' : ''" :error="error" :retryable="!loading && !ready" @retry="loadCurrentRoute">
    <template #header-actions>
      <RendererButton v-if="ready" :data-view-key="viewKey" label="刷新" action="refresh" />
    </template>
    <RendererTable v-if="ready" :data-view-key="viewKey" :children="fields" :filter="filter"
      :auto-columns="false" :show-data-view-meta="false" :stripe="true"
      :pagination="{pageSizes: [10, 20, 50, 100], showJumper: false}" />
  </RendererSection>
</template>

<script setup lang="ts">
import {useRoute} from 'vue-router'
import {RendererButton, RendererSection, RendererTable, type RFilterProps} from '@spark-appworks/spark-component'
import type {SparkNode} from '@spark-appworks/spark-data'
import {APPLICATION_CATALOG_PROJECT_ID, resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'

const props = defineProps<{navigationId: string; scenarioId: string}>()
const route = useRoute()
const {viewKey, ready, loading, error, loadCurrentRoute} = useFeaturePageRuntime({
  navigationId: props.navigationId, scenarioId: props.scenarioId, modelName: 'View_NoJobUsers',
  componentType: 'unassigned-people-directory', title: '未分配人员',
  queryContext() {
    if (resolveExecutionProjectId(route.path) !== APPLICATION_CATALOG_PROJECT_ID) throw Error('未分配人员须从当前企业目录读取')
    return {}
  },
})
const fields: SparkNode[] = [
  {type: 'r-text', props: {field: 'UserName', label: '人员姓名', readonly: true, minWidth: 180}},
  {type: 'r-text', props: {field: 'UserID', label: '人员编号', readonly: true, minWidth: 200}},
]
const filter: RFilterProps = {autoQuery: false, queryOnReset: true, firstPageOnSearch: true, showExpressionEditor: false,
  showDataViewMeta: false, children: [{type: 'r-text', props: {
    field: 'UserName', label: '人员姓名', placeholder: '请输入人员姓名', filterTrim: true,
  }}]}
</script>
