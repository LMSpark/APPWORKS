<!--
@module app:views/features/workflow/flow-model/design/ui/form-panel/flow-design-form-panel
职责：流程设计关联表单列表，绑定 WFM_WORKFORM 正式视图。
边界：表单关联由设计场景提供，不加载办理实例的业务数据。
AI用途：查找节点关联表单的配置来源。
-->
<template>
  <RendererSection title="关联表单" :bordered="true" :grid-columns="1">
    <RendererTable v-if="viewKey" :data-view-key="viewKey" :children="columns" :stripe="true" :show-data-view-meta="false"
      :pagination="{pageSizes: [10, 20, 50], showJumper: true}" />
  </RendererSection>
</template>

<script setup lang="ts">
import {computed} from 'vue'
import type {SparkNode, DataViewKey} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererSection, RendererTable, useSparkComponent} from '@spark-appworks/spark-component'

const props = defineProps<{viewKey: DataViewKey}>()
const {sparkConsume} = useSparkComponent({type: 'flow-design-form-panel'})

/** 尺寸按当前正式字段类型编辑，避免将原文本单位转成数字或将数字写成文本。 */
function sizeColumn(field: 'Width' | 'Height', label: string): SparkNode {
  const type = sparkConsume(PAGE_RUNTIME)?.resolveView(props.viewKey)?.getColumn(field)?.type.toLowerCase() ?? ''
  const numeric = /^(number|int|integer|decimal|float|double)$/.test(type)
  const editable = numeric || /^(string|varchar|char|text)$/.test(type)
  return {type: numeric ? 'r-number' : 'r-text', props: {field, label, minWidth: 100,
    editOnDblclick: editable, readonly: !editable}}
}

const columns = computed<SparkNode[]>(() => [
  {type: 'r-text', props: {field: 'FormName', label: '表单名称', minWidth: 160, editOnDblclick: true}},
  {type: 'r-text', props: {field: 'FORMID', label: '表单 ID', minWidth: 140, editOnDblclick: true}},
  {type: 'r-text', props: {field: 'URL', label: '桌面地址', minWidth: 200, showOverflowTooltip: true, editOnDblclick: true}},
  {type: 'r-text', props: {field: 'mobileUrl', label: '移动端地址', minWidth: 200, showOverflowTooltip: true, editOnDblclick: true}},
  {type: 'r-text', props: {field: 'BusTable', label: '业务表', minWidth: 120, editOnDblclick: true}},
  {type: 'r-text', props: {field: 'BusField', label: '业务字段', minWidth: 120, editOnDblclick: true}},
  {type: 'r-text', props: {field: 'TitleField', label: '标题字段', minWidth: 120, editOnDblclick: true}},
  {type: 'r-text', props: {field: 'CnPath', label: '中文路径', minWidth: 160, editOnDblclick: true}},
  sizeColumn('Width', '宽度'),
  sizeColumn('Height', '高度'),
])
</script>
