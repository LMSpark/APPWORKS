<!--
@module app:views/features/application/crm/ui/customer-permission-page
职责：客户数据权限原生入口进入权限设置列表。
-->
<template>
  <CustomerSettingList setting-kind="permission" />
</template>

<script setup lang="ts">
import CustomerSettingList from './customer-setting-list.vue'
</script>
