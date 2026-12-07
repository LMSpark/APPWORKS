<!--
@module app:views/features/organization/user-management/ui/user-management-page
职责：在原人员入口展示任职目录，并在企业目录提供按机构及未分配人员查询。
边界：机构查询沿原任职实例，未分配人员按需独立装配正式 DataView。
AI用途：恢复人员目录时，核对导航身份与所消费机构空间的绑定。
-->
<template>
  <RendererTabs v-model="activeDirectory">
    <RendererTabPane name="assigned" label="任职人员" :index="0">
      <OrganizationDirectory :scenario-id="scenarioId" :tool="createTool"
        model-name="View_UserDJAndDepCSR" department-view-id="options" component-type="user-management-page"
        title="人员管理" loading-text="正在读取人员…">
        <template #directory-actions="{runtime}">
          <template v-if="inEnterpriseDirectory && activeDirectory === 'assigned'">
            <RendererButton label="按机构查任职" @click="scopeRuntime = runtime" />
            <DepartmentAppointmentScope v-if="scopeRuntime === runtime" :scenario-id="scenarioId"
              @close="scopeRuntime = undefined" />
          </template>
        </template>
      </OrganizationDirectory>
    </RendererTabPane>
    <RendererTabPane v-if="inEnterpriseDirectory" name="unassigned" label="未分配人员" :index="1" lazy>
      <UnassignedPeopleDirectory v-if="activeDirectory === 'unassigned'" :scenario-id="scenarioId" />
    </RendererTabPane>
  </RendererTabs>
</template>

<script setup lang="ts">
import {computed, ref, shallowRef, watch} from 'vue'
import {useRoute} from 'vue-router'
import {RendererButton, RendererTabPane, RendererTabs} from '@spark-appworks/spark-component'
import {PageTool, type PageRuntime} from '@spark-appworks/spark-project-model'
import {APPLICATION_CATALOG_PROJECT_ID, resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {getSystemScenarioResource} from '@/registries/system-scenario-registry'
import OrganizationDirectory from '../../organization-directory.vue'
import DepartmentAppointmentScope from './department-appointment-scope.vue'
import UnassignedPeopleDirectory from './unassigned-people-directory.vue'
import rule from './tool/rule.json?raw'
import script from './tool/script.js?raw'
import style from './tool/style.css?raw'

const {scenarioId} = getSystemScenarioResource('organizationStructure')
const route = useRoute()
const inEnterpriseDirectory = computed(() => resolveExecutionProjectId(route.path) === APPLICATION_CATALOG_PROJECT_ID
  && route.meta['systemPageIdentityState'] === 'resolved')
const activeDirectory = ref<string | number>('assigned')
const scopeRuntime = shallowRef<PageRuntime>()
watch(activeDirectory, () => {scopeRuntime.value = undefined})
watch(inEnterpriseDirectory, allowed => {if (!allowed) activeDirectory.value = 'assigned'})

function createTool(pageId: string): PageTool {
  const tool = new PageTool({pageId})
  tool.hydrateFileText('rule.json', rule)
  tool.hydrateFileText('script.js', script)
  tool.hydrateFileText('style.css', style)
  tool.markLoaded()
  return tool
}
</script>
