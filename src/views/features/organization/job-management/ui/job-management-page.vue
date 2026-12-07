<!--
@module app:views/features/organization/job-management/ui/job-management-page
职责：展示当前租户岗位目录并提供查询、重置、刷新和分页。
边界：岗位及机构选项在同一实例内各自读取正式 DataView，不提供岗位编辑或跨租户切换。
AI用途：恢复岗位目录时，核对正式导航身份与机构选项绑定。
-->
<template>
  <OrganizationDirectory :scenario-id="scenarioId" :tool="tool" model-name="Base_JobInfo" department-view-id="default"
    component-type="job-management-page" title="岗位管理" loading-text="正在读取岗位…" />
</template>

<script setup lang="ts">
import {PageTool} from '@spark-appworks/spark-project-model'
import OrganizationDirectory from '../../organization-directory.vue'
import rule from './tool/rule.json?raw'
import script from './tool/script.js?raw'
import style from './tool/style.css?raw'

const scenarioId = '0A835EB88AAC2BDFBDE344477C6827BB'
const tool = new PageTool({pageId: scenarioId})
tool.hydrateFileText('rule.json', rule)
tool.hydrateFileText('script.js', script)
tool.hydrateFileText('style.css', style)
tool.markLoaded()
</script>
