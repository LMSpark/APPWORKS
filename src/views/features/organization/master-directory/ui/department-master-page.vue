<!--
@module app:views/features/organization/master-directory/ui/department-master-page
职责：在原人力资源部门入口读取机构主档。
边界：机构详情和关联登记各自沿原查询读取。
AI用途：从部门主档进入原机构详情，区分档案键和业务编号。
-->
<template>
  <HrMasterDirectory entry-path="/depmangement" title="机构主档" model-name="Base_DepartInfo"
    primary-key="rowid" name-field="DepName" code-field="DepID" original-code-mode="when-visible" parent-field="Prowid" search-label="搜索机构名称、编号或代字"
    :additional-code="{name: 'DepShortName', label: '部门代字'}" :record-editor="departmentOrderEditor" department-tree>
    <template #detail="{detailKey, runtimeSession}">
      <DepartmentParentCheck :detail-key="detailKey" />
      <DepartmentRelatedRegister :detail-key="detailKey" kind="directReports" />
      <DepartmentRelatedRegister :detail-key="detailKey" kind="positions" :runtime-session="runtimeSession">
        <template #position-detail="{positionKey}">
          <DepartmentRelatedRegister :detail-key="detailKey" :position-key="positionKey" kind="positionAppointments"
            :runtime-session="runtimeSession" />
        </template>
      </DepartmentRelatedRegister>
      <DepartmentRelatedRegister :detail-key="detailKey" kind="appointments" :runtime-session="runtimeSession" />
    </template>
  </HrMasterDirectory>
</template>

<script setup lang="ts">
import {departmentOrderEditor} from './hr-record-maintenance'
import DepartmentParentCheck from './department-parent-check.vue'
import DepartmentRelatedRegister from './department-related-register.vue'
import HrMasterDirectory from './hr-master-directory.vue'
</script>
