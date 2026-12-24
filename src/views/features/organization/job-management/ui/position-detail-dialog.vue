<!--
@module app:views/features/organization/job-management/ui/position-detail-dialog
职责：展示一次正式岗位详情的原视图，复用职责、任职要求及状态呈现。
边界：调用方持有自己的岗位范围与详情读取，组件只消费当前视图。
AI用途：复用已装配的岗位详情视图，按原查询显示岗位状态与任职要求。
-->
<template>
  <RendererDialog :model-value="true" :data-view-key="dataViewKey" title="岗位详情"
    :append-to-body="true" :close-disabled="closeDisabled ?? false" @update:model-value="emit('close')">
    <p v-if="loading" role="status">正在读取岗位详情…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <RendererDetail v-if="ready" :data-view-key="dataViewKey" context-data-member="currentRow"
      :children="detailFields" :auto-columns="false" :show-data-view-meta="false" />
    <slot v-if="ready" />
    <template #footer>
      <slot name="actions" />
      <RendererButton label="关闭" :disabled="closeDisabled ?? false" @click="emit('close')" />
    </template>
  </RendererDialog>
</template>

<script setup lang="ts">
import {computed} from 'vue'
import {RendererButton, RendererDetail, RendererDialog} from '@spark-appworks/spark-component'
import type {SparkNode, DataViewKey} from '@spark-appworks/spark-data'

const props = defineProps<{
  dataViewKey: DataViewKey
  fields: readonly SparkNode[]
  loading: boolean
  ready: boolean
  error: string
  /** 正式岗位管理打开编辑时，由原宿主保留详情范围。 */
  closeDisabled?: boolean
}>()
const emit = defineEmits<{close: []}>()
const detailFields = computed<SparkNode[]>(() => [...props.fields,
  {type: 'r-textarea', props: {field: 'JobDuty', label: '岗位职责', readonly: true}},
  {type: 'r-textarea', props: {field: 'JobQualifications', label: '任职要求', readonly: true}},
])
</script>
