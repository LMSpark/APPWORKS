<!--
@module app:views/features/workflow/flow-runtime/run-page/ui/flow-run-page-mobile
职责：流程办理移动端入口，按本次导航身份复用办理工具和数据视图。
边界：沿用当前办理范围，移动布局不另设流程提交渠道。
AI用途：定位移动端导航参数与办理工具的交接。
-->
<template>
  <div class="flow-run-page-mobile">
    <FlowRunPage mobile />
  </div>
</template>

<script setup lang="ts">
import FlowRunPage from './flow-run-page.vue'
</script>

<style scoped>
.flow-run-page-mobile {padding: 4px}
</style>
