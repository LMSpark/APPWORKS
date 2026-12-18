<!--
@module app:views/features/application/crm/ui/customer-permission-page
职责：客户数据权限原生入口进入权限设置列表。
边界：只装配权限设置列表，个人入口与查询范围由当前运行实例核验。
AI用途：检查权限设置入口及 permission 类型，不将客户移交记录作为授权依据。
-->
<template>
  <CustomerSettingList setting-kind="permission" />
</template>

<script setup lang="ts">
import CustomerSettingList from './customer-setting-list.vue'
</script>
