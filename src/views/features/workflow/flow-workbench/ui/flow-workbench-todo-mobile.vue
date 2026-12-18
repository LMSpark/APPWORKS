<!--
@module app:views/features/workflow/flow-workbench/ui/flow-workbench-todo-mobile
职责：使用当前导航节点装配移动待办，办理时进入移动办理页。
边界：复用待办查询与办理身份，移动端不另建任务清单。
AI用途：追踪移动待办到办理入口的原任务身份。
-->
<template>
  <FlowWorkbenchTodoPanel mobile class="flow-workbench-todo-mobile" />
</template>

<script setup lang="ts">
import FlowWorkbenchTodoPanel from './flow-workbench-todo-panel.vue'
</script>