<!--
@module @spark-appworks/spark-component:ai/components/approval/AiToolApprovalPanel/AiToolApprovalPanel
职责：将每条待审批请求呈现为独立卡片，列表为空时显示提示。
边界：按原请求标识转发卡片事件，不代替用户决定。
AI用途：跟踪某张卡片的操作如何到达审批处理方。
-->
<template>
  <div :class="$style['approval-panel']">
    <template v-if="pending.length === 0">
      <el-empty :description="emptyText" :image-size="60" />
    </template>
    <template v-else>
      <AiToolApprovalCard
        v-for="request in pending"
        :key="request.id"
        :request="request"
        @allow="(id) => emit('allow', id)"
        @reject="(id, reason) => emit('reject', id, reason)"
        @abort="(id, reason) => emit('abort', id, reason)"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import AiToolApprovalCard from '../AiToolApprovalCard/AiToolApprovalCard.vue'
import type { AiToolApprovalPanelProps } from './AiToolApprovalPanel.props'

defineProps<AiToolApprovalPanelProps>()

const emit = defineEmits<{
  allow: [id: string]
  reject: [id: string, reason: string]
  abort: [id: string, reason: string]
}>()
</script>

<style module>
.approval-panel {
  min-height: 60px;
}
</style>
