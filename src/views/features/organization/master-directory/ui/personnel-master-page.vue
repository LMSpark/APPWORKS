<!--
@module app:views/features/organization/master-directory/ui/personnel-master-page
职责：在原人力资源人员入口按一档一行读取人员主档。
-->
<template>
  <HrMasterDirectory entry-path="/usermangement" title="人员主档" model-name="Base_UserInfo"
    primary-key="ID" name-field="UserName" code-field="rowid" search-label="搜索人员姓名或编号">
    <template #detail="{detailKey}"><PersonnelAppointmentRegister :detail-key="detailKey" /></template>
  </HrMasterDirectory>
</template>

<script setup lang="ts">
import HrMasterDirectory from './hr-master-directory.vue'
import PersonnelAppointmentRegister from './personnel-appointment-register.vue'
</script>
