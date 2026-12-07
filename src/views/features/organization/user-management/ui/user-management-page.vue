<!--
@module app:views/features/organization/user-management/ui/user-management-page
职责：展示当前租户人员任职目录并提供姓名、机构查询、重置、刷新和分页。
边界：人员及机构选项在同一实例内各自读取机构空间正式 DataView，不提供人员编辑或跨租户切换。
AI用途：恢复人员目录时，核对导航身份与所消费机构空间的绑定。
-->
<template>
  <OrganizationDirectory :scenario-id="scenarioId" :tool="createTool"
    model-name="View_UserDJAndDepCSR" department-view-id="options" component-type="user-management-page"
    title="人员管理" loading-text="正在读取人员…" />
</template>

<script setup lang="ts">
import {PageTool} from '@spark-appworks/spark-project-model'
import {getSystemScenarioResource} from '@/registries/system-scenario-registry'
import OrganizationDirectory from '../../organization-directory.vue'
import rule from './tool/rule.json?raw'
import script from './tool/script.js?raw'
import style from './tool/style.css?raw'
import DepartmentAppointmentScope from './department-appointment-scope.vue'
import UnassignedPeopleDirectory from './unassigned-people-directory.vue'

const {scenarioId} = getSystemScenarioResource('organizationStructure')
function createTool(pageId: string): PageTool {
  const tool = new PageTool({pageId})
  tool.hydrateFileText('rule.json', rule)
  tool.hydrateFileText('script.js', script)
  tool.hydrateFileText('style.css', style)
  tool.markLoaded()
  return tool
}
</script>
