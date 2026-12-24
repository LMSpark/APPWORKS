<!--
@module app:views/features/workflow/flow-model/design/ui/node-panel/flow-design-node-auth-panel
职责：选中节点的 FunctionNodeAuth 授权行，绑定设计场景 nodeAuth 视图。
边界：展示设计中的节点授权配置，不据此判断当前用户可否办理。
AI用途：核对选中节点与授权配置行的关联。
-->
<template>
  <RendererSection title="节点功能权限" :bordered="true" :grid-columns="1">
    <DisplayAlert v-if="!selectedNodeId" alert-type="info" :closable="false" :show-icon="true"
      title="请先在画布或节点表选中一个节点，再维护 FunctionNodeAuth 授权。" />
    <DisplayAlert v-else-if="modelMissing" alert-type="warning" :closable="false" :show-icon="true"
      title="设计场景未装配 FunctionNodeAuth 模型；请完成 G0 modelId 回写或检查元数据空间。" />
    <RendererTable v-else-if="viewKey" :data-view-key="viewKey" :children="columns" :toolbar="toolbar"
      :stripe="true" :show-data-view-meta="false" :highlight-current-row="true"
      :pagination="{pageSizes: [5, 10, 20], showJumper: true}" />
  </RendererSection>
</template>

<script setup lang="ts">
import type { DataViewKey } from '@spark-appworks/spark-data'

import {computed, ref} from 'vue'
import {buildDataViewKey, type SparkNode} from '@spark-appworks/spark-data'
import {
  DisplayAlert,
  PAGE_RUNTIME,
  RendererSection,
  RendererTable,
  consumeRequiredPageService,
  useSparkComponent,
  useDataViewState,
  type RToolbarProps,
} from '@spark-appworks/spark-component'
import {
  FLOW_DESIGN_SCENARIO_ID,
  captureFlowDesignNodeAuthSelection,
  defaultFlowDesignNodeAuthRow,
} from '@/platform-adapters/resources/system/workflow/manage'
import {
  featureTableToolbar,
  runFeatureTableAction,
  type FeatureTableAction,
} from '@/views/features/shared/table/feature-table-actions'

const props = defineProps<{viewKey: DataViewKey; selectedNodeId: string; flowModelId: string}>()
const {sparkConsume} = useSparkComponent({type: 'flow-design-node-auth-panel'})
const pageService = consumeRequiredPageService(sparkConsume, 'flow-design-node-auth-panel')
const busy = ref(false)

const optionDataViewKey = buildDataViewKey('_Base_FunctionNode', 'flowDesignOptions', FLOW_DESIGN_SCENARIO_ID)

const view = computed(() => props.viewKey ? sparkConsume(PAGE_RUNTIME)?.resolveView(props.viewKey) ?? null : null)
const modelMissing = computed(() => !!props.viewKey && !view.value)
const viewState = useDataViewState(view)

const columns: SparkNode[] = [
  {type: 'r-select', props: {field: 'functionoption', label: '功能标签', minWidth: 160, filterable: true, optionDataViewKey}},
  {type: 'r-text', props: {field: 'QID', label: '主体', minWidth: 120}},
  {type: 'r-text', props: {field: 'granttype', label: '授权类型', minWidth: 100}},
  {type: 'r-text', props: {field: 'masterId', label: '组织', minWidth: 120}},
  {type: 'r-text', props: {field: 'mastervaluefield', label: '组织字段', minWidth: 120}},
  {type: 'r-text', props: {field: 'status', label: '状态', minWidth: 80}},
  {type: 'r-text', props: {field: 'businessId', label: '业务标识', minWidth: 120, showOverflowTooltip: true}},
]

const toolbar = computed((): RToolbarProps => {
  viewState.currentRow.value
  viewState.editingRows.value
  viewState.resultReplacementBlocked.value
  const original = view.value
  if (!original || original.destroyed) return {children: []}
  return featureTableToolbar({
    view: original,
    order: ['add', 'remove', 'save', 'cancel'],
    locked: busy.value || viewState.mutating.value,
    addBlocked: !props.selectedNodeId.trim(),
    run: action => void runAuthAction(action),
  })
})

async function runAuthAction(action: FeatureTableAction): Promise<void> {
  if (busy.value) return
  busy.value = true
  try {
    const original = view.value
    if (!original || original.destroyed) throw new Error('节点权限视图尚未就绪')
    if (action !== 'cancel') captureFlowDesignNodeAuthSelection(original)
    if (action === 'add') {
      const defaults = defaultFlowDesignNodeAuthRow({
        flowModelId: props.flowModelId,
        selectedNodeId: props.selectedNodeId,
      })
      original.setCurrentRow(await original.addRow(defaults))
      return
    }
    await runFeatureTableAction(original, action, {ui: pageService})
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    pageService.showMessage(message, 'error')
  } finally {
    busy.value = false
  }
}
</script>
