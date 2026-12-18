<!--
@module app:views/features/organization/master-directory/ui/hr-workbench-page
职责：由原人力资源首页进入本次个人导航中已交付的主档目录。
边界：只投影动态导航结果。工作台不加载人员、机构及统计数据。
AI用途：仅为已有正式导航的主档生成入口，打开后由目标目录加载数据。
-->
<template>
  <RendererSection title="人力资源工作台" :bordered="false" :grid-columns="1" :grid-gap="16"
    :status="links.length === 0 ? '当前没有已授权的目录入口' : ''">
    <ul v-if="links.length" class="hr-directory-links">
      <li v-for="link in links" :key="link.id">
        <RouterLink :to="link.href">{{ link.title }}</RouterLink>
      </li>
    </ul>
  </RendererSection>
</template>

<script setup lang="ts">
import {computed} from 'vue'
import {RouterLink, useRoute} from 'vue-router'
import {getDynamicRouter, getNavTree} from '@spark-appworks/spark-app'
import {RendererSection} from '@spark-appworks/spark-component'
import {buildApplicationPath, resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {readLowcodeBusinessHomeCandidates} from '@/platform-adapters/application-access/lowcode-navigation'
import {getVuePageEntry, matchesLegacyVueTarget} from '@/registries/vue-page-registry'

const route = useRoute()
const directoryPaths = ['/depmangement', '/jobmangement', '/usermangement']
const links = computed(() => {
  // 导航投影更新时重新读取同一执行项目的正式授权候选。
  void getDynamicRouter()?.systemPageRevision.value
  const projectId = resolveExecutionProjectId(route.path), navigation = getNavTree()
  if (!projectId || navigation?.projectId !== projectId || route.meta['systemPageIdentityState'] !== 'resolved'
    || matchesLegacyVueTarget({target: 'vue:/workbench', projectId, nodeId: route.meta['nodeId'],
      scenarioId: route.meta['blueprintScenarioId']}) !== true) return []
  const authorizedPaths = new Map(Array.from(readLowcodeBusinessHomeCandidates(navigation), item => [item.nodeId, item.path]))
  return directoryPaths.flatMap(path => {
    const entry = getVuePageEntry(path), id = entry?.navigationId
    const target = id ? authorizedPaths.get(id) : undefined
    return entry && id && target ? [{id, title: entry.title, href: buildApplicationPath({projectId}, target)}] : []
  })
})
</script>

<style scoped>
.hr-directory-links {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  list-style: none;
  padding: 0;
  margin: 0;
}
.hr-directory-links a {
  display: block;
  padding: 10px 16px;
  color: var(--el-color-primary);
  border: 1px solid var(--el-border-color);
  border-radius: var(--el-border-radius-base);
}
</style>
