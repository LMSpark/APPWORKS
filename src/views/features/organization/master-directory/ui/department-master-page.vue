<!--
@module app:views/features/organization/master-directory/ui/department-master-page
职责：在原人力资源部门入口读取机构主档。
-->
<template>
  <HrMasterDirectory entry-path="/depmangement" title="机构主档" model-name="Base_DepartInfo"
    primary-key="rowid" name-field="DepName" code-field="DepID" parent-field="Prowid" search-label="搜索机构名称、编号或代字"
    :additional-code="{name: 'DepShortName', label: '部门代字'}" :editable-field="DEPARTMENT_ORDER_FIELD" department-tree>
    <template #detail="{detailKey, runtimeSession}">
      <DepartmentParentCheck :detail-key="detailKey" />
      <DepartmentRelatedRegister :detail-key="detailKey" kind="directReports" />
      <DepartmentRelatedRegister :detail-key="detailKey" kind="positions" :runtime-session="runtimeSession">
        <template #position-detail="{positionKey}">
          <DepartmentRelatedRegister :detail-key="detailKey" :position-key="positionKey" kind="positionAppointments"
            :runtime-session="runtimeSession" />
        </template>
      </DepartmentRelatedRegister>
      <DepartmentRelatedRegister :detail-key="detailKey" kind="appointments" />
    </template>
    <template #edit="{detailKey, recordId, finish}">
      <DepartmentOrderEdit :data-view-key="detailKey" :record-id="recordId" @finish="finish" />
    </template>
  </HrMasterDirectory>
</template>

<script setup lang="ts">
import {DEPARTMENT_ORDER_FIELD} from '@/platform-adapters/resources/system/organization/department-order'
import DepartmentOrderEdit from './department-order-edit.vue'
import DepartmentParentCheck from './department-parent-check.vue'
import DepartmentRelatedRegister from './department-related-register.vue'
import HrMasterDirectory from './hr-master-directory.vue'
</script>
