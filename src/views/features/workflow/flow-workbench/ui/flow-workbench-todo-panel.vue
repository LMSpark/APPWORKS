<!--
@module app:views/features/workflow/flow-workbench/ui/flow-workbench-todo-panel
职责：流程工作台四页签列表，消费 pagedata 命名视图并提供办理/详情入口。
边界：只从当前任务视图进入办理或详情，不直接执行审批。
AI用途：核对四个标签的视图绑定与办理、详情分流。
-->
<template>
  <SparkPageRenderer v-if="runtime && host" :page-runtime="runtime" :route-snapshot="routeSnapshot" :host="host" :auto-load="false" />
  <RendererSection v-else :class="shell.props.class" :title="shell.props.title" :bordered="shell.props.bordered"
    :grid-columns="shell.props.gridColumns" :grid-gap="shell.props.gridGap"
    :status="loading ? '正在读取…' : ''" :error="error" :retryable="!loading && !ready" @retry="loadCurrentRoute">
    <RendererTabs :model-value="activeTab" :class="tabs.props.class" @update:model-value="selectTab">
      <RendererTabPane v-for="(pane, index) of tabs.children" :key="pane.id" :name="pane.props.name" :label="pane.props.label" :index="index" />
    </RendererTabs>
  </RendererSection>
</template>

<script setup lang="ts">
import {computed} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {parseApplicationPathScope} from '@/platform-adapters/application-access/application-scope'
import {PageTool} from '@spark-appworks/spark-project-model'
import {isDataRow, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {
  capturePageRoute,
  RendererSection,
  SparkPageRenderer,
  SparkComponentRenderer,
  RendererTabPane,
  RendererTabs,
  consumeRequiredPageService,
  useSparkComponent,
} from '@spark-appworks/spark-component'
import {buildFlowRunDetailRoute, buildFlowRunPageRoute} from '@/platform-adapters/resources/system/workflow/manage'
import {resolveFlowWorkbenchRoute} from '@/platform-adapters/resources/system/workflow/manage/flow-workbench/flow-workbench-row'
import {useFlowWorkbenchTodo} from '../model/use-flow-workbench-todo'

import rules from './tool/rule.json'
import script from './tool/script.js?raw'
import style from './tool/style.css?raw'

const props = defineProps<{mobile?: boolean}>()
const {sparkConsume} = useSparkComponent({type: 'flow-workbench-todo-panel'})
const pageService = consumeRequiredPageService(sparkConsume, 'flow-workbench-todo-panel')
const router = useRouter()
const route = useRoute()
const appScope = () => {
  const scope = parseApplicationPathScope(route.path)
  if (!scope) throw new Error('流程工作台缺少应用路径作用域')
  return scope
}

const shell = rules[0]
const tabs = shell?.children[0]?.props.tabs
if (!shell || !tabs) throw Error('流程工作台工具缺少标签声明')
const {activeTab, selectTab, viewKey, session, ready, loading, error, loadCurrentRoute} = useFlowWorkbenchTodo(pageId => {
  return PageTool.fromBundledFiles(pageId, {rule: JSON.stringify(rules), script, style})
}, props.mobile)
const runtime = computed(() => ready.value ? session.runtime : undefined)
const routeSnapshot = computed(() => capturePageRoute(route))
const host = computed(() => {
  const current = runtime.value
  if (!current) return undefined
  const tab = activeTab.value, key = viewKey.value
  const assertCurrent = () => {
    if (!ready.value || !session.isCurrent(current) || activeTab.value !== tab || viewKey.value !== key) {
      throw Error('流程工作台运行实例已失效')
    }
  }
  return {runtime: current, assertCurrent, invoke(command: string, input: unknown) {
    assertCurrent()
    if (command === 'workbench.connect') return {
      controls: {tabs: RendererTabs, pane: RendererTabPane, render: SparkComponentRenderer},
      tab,
      select: (value: string | number) => {assertCurrent(); selectTab(value)},
    }
    if (!isDataRow(input)) return undefined
    const row = input
    const source = current.resolveView(key)
    if (!source?.rows.includes(row)) return undefined
    if (command === 'workbench.run' && tab === 'pending') return openRoute(source, row, false)
    if (command === 'workbench.detail') return openRoute(source, row, true)
    return undefined
  }}
})

async function openRoute(source: DataView, row: DataRow, detail: boolean): Promise<void> {
  const current=runtime.value, original=host.value
  const tab = activeTab.value
  try {
    const {route: {wfid, flowid, stepId}, assertCurrent} = await resolveFlowWorkbenchRoute(source, row, tab)
    if (!current || !original || runtime.value!==current || host.value!==original) return
    original.assertCurrent()
    if (!detail && !stepId) throw Error('流程办理缺少步骤')
    const scope = appScope()
    const target = detail ? buildFlowRunDetailRoute({wfid, flowid, ...(stepId ? {stepid:stepId} : {})}, scope)
      : buildFlowRunPageRoute({wfid, flowid, stepid: stepId}, scope, props.mobile ? 'mobile' : 'desktop')
    if (props.mobile && !detail) {
      const {meta} = router.resolve(target)
      if (meta['systemPageIdentityHost'] !== true || meta['systemPageIdentityScope'] !== 'application') {
        void pageService.showMessage('当前应用没有可用的移动办理入口，请核对导航配置', 'warning')
        return
      }
    }
    assertCurrent()
    void router.push(target)
  } catch {
    if (!current || runtime.value!==current || activeTab.value!==tab) return
    void pageService.showMessage('当前流程身份不可读或查询已失效，请重新查询', 'warning')
  }
}

</script>

<style scoped src="./tool/style.css"></style>
