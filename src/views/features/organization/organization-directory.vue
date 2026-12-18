<!--
@module app:views/features/organization/organization-directory
职责：装配组织名单与其机构选项，分别显示两条正式查询的结果及恢复入口。
边界：只消费同次页面实例内的两个视图，名单和选项各自沿原 DataView 查询。
AI用途：分别处理名单和机构候选的读取失败，保留仍然有效的视图。
-->
<template>
  <RendererSection :title="ready ? '' : title" :bordered="false" :grid-columns="1" :grid-gap="12"
    :status="loading ? loadingText : readingOptions ? '正在读取机构选项…' : ''"
    :error="error || optionError" :retryable="error ? !loading && !ready : Boolean(optionError) && !readingOptions"
    :retry-text="error ? '重试' : '重试机构选项'" @retry="error ? loadCurrentRoute() : retryOptions()">
    <slot v-if="runtime" name="directory-actions" :runtime="runtime" />
    <SparkPageRenderer v-if="runtime" :page-runtime="runtime" :route-snapshot="routeSnapshot" :auto-load="false" />
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, shallowRef} from 'vue'
import {useRoute} from 'vue-router'
import {RendererSection, SparkPageRenderer, useDataViewState} from '@spark-appworks/spark-component'
import {buildDataViewKey, RequestState, type DataView} from '@spark-appworks/spark-data'
import type {PageTool} from '@spark-appworks/spark-project-model'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'

const props = defineProps<{
  scenarioId: string
  modelName: string
  departmentViewId: string
  componentType: string
  title: string
  loadingText: string
  tool: PageTool | ((navigationId: string) => PageTool)
}>()

const departmentModel = 'Base_DepartInfo'
const optionKey = buildDataViewKey(departmentModel, props.departmentViewId, props.scenarioId)
const {session, ready, loading, error, loadCurrentRoute} = useFeaturePageRuntime({
  scenarioId: props.scenarioId, modelName: props.modelName, componentType: props.componentType,
  title: props.title, tool: props.tool, optionViews: [optionKey], independentInitialReads: true,
  prepareView(main) {
    const dataSet = main.getDataSet()
    for (const [tableName, viewId] of [[main.tableName, main.viewId], [departmentModel, props.departmentViewId]] as const) {
      if (dataSet?.getParentCascades(tableName, viewId).length) {
        throw new Error(`${props.title}视图 ${tableName}@${viewId} 存在查询级联，无法独立读取`)
      }
    }
  },
})
const runtime = computed(() => ready.value ? session.runtime : undefined)
const optionView = computed(() => runtime.value?.resolveView(optionKey) ?? null)
const {requestState, loadingError} = useDataViewState(optionView)
const readingOptions = computed(() => requestState.value === RequestState.Preparing || requestState.value === RequestState.Loading)
const retryError = shallowRef<{view: DataView; message: string} | null>(null)
const optionError = computed(() => {
  const retry = retryError.value
  const message = retry && retry.view === optionView.value ? retry.message : loadingError.value?.message
  return message ? `机构选项读取失败：${message}` : ''
})

async function retryOptions(): Promise<void> {
  const view = optionView.value
  if (!view || view.destroyed || readingOptions.value || !optionError.value) return
  retryError.value = null
  try {
    const receipt = await view.requestRefresh({defer: false})
    if (!receipt.success && optionView.value === view && !view.destroyed && !loadingError.value) {
      retryError.value = {view, message: receipt.message ?? '机构选项尚未读取完成'}
    }
  } catch (cause) {
    if (optionView.value === view && !view.destroyed) {
      retryError.value = {view, message: cause instanceof Error ? cause.message : String(cause)}
    }
  }
}

const route = useRoute()
const routeSnapshot = computed(() => {
  const {path, fullPath, name, params, query, hash} = route
  return {path, fullPath, name: name ?? null, params, query, hash}
})
</script>
