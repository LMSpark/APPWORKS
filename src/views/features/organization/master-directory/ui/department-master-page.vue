<!--
@module app:views/features/organization/master-directory/ui/department-master-page
职责：在原人力资源部门入口读取机构主档。
-->
<template>
  <HrMasterDirectory entry-path="/depmangement" title="机构主档" model-name="Base_DepartInfo"
    primary-key="rowid" name-field="DepName" code-field="DepID" parent-field="Prowid" search-label="搜索机构名称或编号">
    <template #detail="{detailKey}">
      <DepartmentParentCheck :detail-key="detailKey" />
      <DepartmentRelatedRegister :detail-key="detailKey" kind="positions" />
      <DepartmentRelatedRegister :detail-key="detailKey" kind="appointments" />
    </template>
  </HrMasterDirectory>
</template>

<script setup lang="ts">
import DepartmentParentCheck from './department-parent-check.vue'
import DepartmentRelatedRegister from './department-related-register.vue'
import HrMasterDirectory from './hr-master-directory.vue'
</script>
