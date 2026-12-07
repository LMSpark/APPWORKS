<!--
@module app:views/features/organization/organization-structure/ui/organization-structure-page
职责：展示当前租户机构目录并提供查询、重置、刷新和分页。
边界：只读取正式机构 DataView，不提供机构编辑或跨租户切换。
AI用途：恢复组织机构目录时，核对正式导航身份及只读数据绑定。
-->
<template>
  <RendererTabs v-model="activeTab">
    <RendererTabPane name="list" label="机构列表" :index="0">
      <RendererSection :title="ready ? '' : '机构管理'" :bordered="false" :grid-columns="1" :grid-gap="12"
        :status="loading ? '正在读取机构…' : ''" :error="error" :retryable="!loading && !ready" @retry="loadCurrentRoute">
        <SparkPageRenderer v-if="runtime" :page-runtime="runtime" :route-snapshot="routeSnapshot" :auto-load="false" />
      </RendererSection>
    </RendererTabPane>
    <RendererTabPane v-if="inEnterpriseDirectory" name="tree" label="机构树" :index="1" lazy>
      <EnterpriseDepartmentTree v-if="runtime && activeTab === 'tree'" :scenario-id="scenarioId" />
    </RendererTabPane>
  </RendererTabs>
</template>

<script setup lang="ts">
import {computed, ref, watch} from 'vue'
import {useRoute} from 'vue-router'
import {RendererSection, RendererTabPane, RendererTabs, SparkPageRenderer} from '@spark-appworks/spark-component'
import {PageTool} from '@spark-appworks/spark-project-model'
import {APPLICATION_CATALOG_PROJECT_ID, resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {getSystemScenarioResource} from '@/registries/system-scenario-registry'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import EnterpriseDepartmentTree from './enterprise-department-tree.vue'
import rule from './tool/rule.json?raw'
import script from './tool/script.js?raw'
import style from './tool/style.css?raw'

const {scenarioId} = getSystemScenarioResource('organizationStructure')
const {session, ready, loading, error, loadCurrentRoute} = useFeaturePageRuntime({
  scenarioId, modelName: 'Base_DepartInfo', componentType: 'organization-structure-page', title: '机构管理',
  tool: pageId => {
    const tool = new PageTool({pageId})
    tool.hydrateFileText('rule.json', rule)
    tool.hydrateFileText('script.js', script)
    tool.hydrateFileText('style.css', style)
    tool.markLoaded()
    return tool
  },
})
const runtime = computed(() => ready.value ? session.runtime : undefined)
const route = useRoute()
const inEnterpriseDirectory = computed(() => resolveExecutionProjectId(route.path) === APPLICATION_CATALOG_PROJECT_ID)
const activeTab = ref<string | number>('list')
watch(inEnterpriseDirectory, allowed => {if (!allowed) activeTab.value = 'list'})
const routeSnapshot = computed(() => {
  const {path, fullPath, name, params, query, hash} = route
  return {path, fullPath, name: name ?? null, params, query, hash}
})
</script>
