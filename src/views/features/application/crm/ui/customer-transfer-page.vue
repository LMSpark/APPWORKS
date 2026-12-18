<!--
@module app:views/features/application/crm/ui/customer-transfer-page
职责：客户移交原生入口进入移交设置列表。
边界：只装配移交设置列表，不在入口执行移交或更改权限。
AI用途：沿 transfer 类型追踪客户移交设置，不据此推断客户权限已变更。
-->
<template>
  <CustomerSettingList setting-kind="transfer" />
</template>

<script setup lang="ts">
import CustomerSettingList from './customer-setting-list.vue'
</script>
