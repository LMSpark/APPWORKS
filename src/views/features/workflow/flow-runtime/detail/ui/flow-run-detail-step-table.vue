<!--
@module app:views/features/workflow/flow-runtime/detail/ui/flow-run-detail-step-table
职责：按需派生原步骤查询视图，标准表格消费原生过滤、请求状态及字段权限。
边界：沿用原步骤来源和权限，钻取条件只收窄查询范围。
AI用途：核对步骤钻取的查询条件和可见字段。
-->
<template>
  <RendererSection :error="error || (statusError ?? '')" :bordered="false" :grid-columns="1">
    <!-- 新的派生视图会复用原键，表格和待办标记要随查询实例一起重建。 -->
    <SparkComponentRenderer v-if="detailView" :key="generation" :config="tableConfig" />
  </RendererSection>
</template>

<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {computed, onBeforeUnmount, ref, shallowRef, useId, watch} from 'vue'
import {assertFlowStepDrilldown} from '@/platform-adapters/resources/system/workflow/manage'
import {buildDataViewKey, parseDataViewKey, RequestState, type DataView, type DataViewFilterTree, type SparkNode} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererSection, SparkComponentRenderer, useSparkComponent} from '@spark-appworks/spark-component'

const props = defineProps<{rule: SparkNode; viewKey: DataViewKey; receivedNodeId?: string; sentNodeId?: string; showVoided?: boolean; statusError?: string}>()
const {sparkConsume} = useSparkComponent({type: 'flow-run-detail-step-table'})
const detailView = shallowRef<DataView>(), detailViewKey = ref<DataViewKey | undefined>(), error = ref('')
const viewId = `step-detail-${useId()}`
let generation = 0
let stopObserving: (() => void) | undefined
const tableConfig = computed(() => ({
  ...props.rule,
  id: viewId,
  props: {...props.rule.props, dataViewKey: detailViewKey.value},
}))
function release(): void {
  stopObserving?.(); stopObserving = undefined
  const previous = detailView.value
  detailView.value = undefined; detailViewKey.value = undefined
  if (previous && !previous.destroyed) previous.dataTable?.destroyView(previous.viewId)
}
watch(() => [sparkConsume(PAGE_RUNTIME), props.viewKey, props.receivedNodeId, props.sentNodeId, props.showVoided] as const, async ([runtime, key, received, sent, showVoided]) => {
  const own = ++generation
  release(); error.value = ''
  if (!key) return
  try {
    const descriptor = parseDataViewKey(key), source = runtime?.resolveView(key)
    if (!descriptor?.scope || !source || source.destroyed || source.dataSet?.scenarioId !== descriptor.scope) throw Error('步骤钻取缺少原完整视图绑定')
    const assertSource = source.captureReadResult()
    assertSource()
    const sourceChanged = () => {
      if (own !== generation) return
      try {assertSource()} catch (cause) {generation++; release(); error.value = cause instanceof Error ? cause.message : String(cause)}
    }
    source.events.on('configChanged', sourceChanged)
    source.events.on('requestStateChanged', sourceChanged)
    const sourceDisposing = () => {if (own === generation) {generation++; release(); error.value = '步骤来源视图已释放'}}
    source.events.on('disposing', sourceDisposing)
    stopObserving = () => {source.events.off('configChanged', sourceChanged); source.events.off('requestStateChanged', sourceChanged); source.events.off('disposing', sourceDisposing)}
    const view = source.createQueryView(viewId)
    detailView.value = view
    let checkRows: (() => void) | undefined
    const fail = (cause: unknown) => {
      generation++
      release()
      error.value = '步骤钻取失败：' + (cause instanceof Error ? cause.message : String(cause))
    }
    const rowsChanged = () => {
      if (own !== generation) return
      try {checkRows?.()} catch (cause) {fail(cause)}
    }
    const checkDetail = (state: RequestState) => {
      // 排序重新发起查询后，下一次成功加载要重新取得明细行证据。
      checkRows = undefined
      if (own !== generation || state !== RequestState.Loaded) return
      try {
        assertSource()
        checkRows = assertFlowStepDrilldown(source, view, {received, sent, showVoided})
      } catch (cause) {fail(cause)}
    }
    view.events.on('requestStateChanged', checkDetail)
    source.events.on('rowsChanged', rowsChanged)
    view.events.on('rowsChanged', rowsChanged)
    const stopSource = stopObserving
    stopObserving = () => {
      stopSource()
      view.events.off('requestStateChanged', checkDetail)
      source.events.off('rowsChanged', rowsChanged)
      view.events.off('rowsChanged', rowsChanged)
    }
    detailViewKey.value = buildDataViewKey(descriptor.tableName, view.viewId, descriptor.scope)
    const filters: DataViewFilterTree[] = []
    if (view.filterExpression) filters.push(view.filterExpression)
    if (received !== undefined) filters.push({field: 'ReceiveNodeModelId', operator: 'eq', value: received})
    if (sent !== undefined) filters.push({field: 'SendNodeModelId', operator: 'eq', value: sent})
    if (!showVoided) filters.push({field: 'StepState', operator: 'in', value: ['0', '1']})
    await view.executeFilter(filters.length ? {logic: 'and', filters} : undefined, true)
    if (own !== generation) return
    assertSource()
  } catch (cause) {
    if (own === generation) {release(); error.value = cause instanceof Error ? cause.message : String(cause)}
  }
}, {immediate: true})
onBeforeUnmount(() => {generation++; release()})
</script>
