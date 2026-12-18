<!--
@module app:views/features/organization/master-directory/ui/personnel-master-page
职责：在原人力资源人员入口按一档一行读取人员主档。
边界：主档和任职分别定位，人员身份不授予任职维护资格。
AI用途：以原人员档案进入详情，按原编号核对关联任职。
-->
<template>
  <HrMasterDirectory entry-path="/usermangement" title="人员主档" model-name="Base_UserInfo"
    primary-key="ID" name-field="UserName" code-field="rowid" original-code-mode="required" search-label="搜索姓名、人员编号或工号"
    :additional-code="{name: 'WorkNo', label: '工号'}" :record-editor="personnelProfileEditor">
    <template #detail="{detailKey}"><PersonnelAppointmentRegister :detail-key="detailKey" /></template>
  </HrMasterDirectory>
</template>

<script setup lang="ts">
import HrMasterDirectory from './hr-master-directory.vue'
import {personnelProfileEditor} from './hr-record-maintenance'
import PersonnelAppointmentRegister from './personnel-appointment-register.vue'
</script>
