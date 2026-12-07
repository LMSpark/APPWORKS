<!--
@module app:views/features/organization/user-management/ui/user-management-page
职责：在原企业人员入口组织任职人员和未分配人员查询。
边界：两个目录各自读取同一组织空间中的正式视图。未分配人员按显式选择装配。
AI用途：恢复人员目录时，核对导航身份与所消费机构空间的绑定。
-->
<template>
  <RendererTabs v-model="activeDirectory">
    <RendererTabPane name="assigned" label="任职人员" :index="0">
      <RendererSection :title="ready ? '' : '人员管理'" :bordered="false" :grid-columns="1" :grid-gap="12"
        :status="loading ? '正在读取人员…' : ''" :error="error" :retryable="!loading && !ready" @retry="loadCurrentRoute">
        <RendererButton v-if="runtime && inEnterpriseDirectory" label="按机构查任职" @click="departmentScopeOpen = true" />
        <SparkPageRenderer v-if="runtime" :page-runtime="runtime" :route-snapshot="routeSnapshot" :auto-load="false" />
        <DepartmentAppointmentScope v-if="runtime && inEnterpriseDirectory && departmentScopeOpen" :scenario-id="scenarioId"
          @close="departmentScopeOpen = false" />
      </RendererSection>
    </RendererTabPane>
    <RendererTabPane name="unassigned" label="未分配人员" :index="1" lazy>
      <UnassignedPeopleDirectory v-if="activeDirectory === 'unassigned'" :navigation-id="navigationId" :scenario-id="scenarioId" />
    </RendererTabPane>
  </RendererTabs>
</template>

<script setup lang="ts">
import {computed, ref, watch} from 'vue'
import {useRoute} from 'vue-router'
import {RendererButton, RendererSection, RendererTabPane, RendererTabs, SparkPageRenderer} from '@spark-appworks/spark-component'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import {PageTool} from '@spark-appworks/spark-project-model'
import {APPLICATION_CATALOG_PROJECT_ID, resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import rule from './tool/rule.json?raw'
import script from './tool/script.js?raw'
import style from './tool/style.css?raw'
import DepartmentAppointmentScope from './department-appointment-scope.vue'
import UnassignedPeopleDirectory from './unassigned-people-directory.vue'

const navigationId = '1B7FD70E326717B8E4B611D0431FFCBA'
const scenarioId = '4138A7C47ECB96EA85CA61A8A8B7191F'
const activeDirectory = ref<string | number>('assigned')
const tool = new PageTool({pageId: navigationId})
tool.hydrateFileText('rule.json', rule)
tool.hydrateFileText('script.js', script)
tool.hydrateFileText('style.css', style)
tool.markLoaded()
const {session, ready, loading, error, loadCurrentRoute} = useFeaturePageRuntime({
  navigationId, scenarioId, modelName: 'View_UserDJAndDepCSR', componentType: 'user-management-page', title: '人员管理',
  optionViews: [buildDataViewKey('Base_DepartInfo', 'options', scenarioId)],
  tool,
})
const runtime = computed(() => ready.value ? session.runtime : undefined)
const route = useRoute()
const inEnterpriseDirectory = computed(() => resolveExecutionProjectId(route.path) === APPLICATION_CATALOG_PROJECT_ID)
const departmentScopeOpen = ref(false)
watch([runtime, activeDirectory], () => {departmentScopeOpen.value = false})
const routeSnapshot = computed(() => {
  const {path, fullPath, name, params, query, hash} = route
  return {path, fullPath, name: name ?? null, params, query, hash}
})
</script>
