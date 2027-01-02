<!--
@module app:views/features/governance/user-app-authorization/ui/user-app-authorization-page
职责：只读展示指定人员在指定应用内的功能信息、默认权限和具体权限。
边界：缺 sysId 或 userId 不查询；页面不直调 HTTP。
AI用途：核对只读权限树、字典标签和缺参提示。
-->
<template>
  <RendererSection class="user-app-authorization-page" :title="embedded ? '' : title" :bordered="false" :grid-columns="1" :grid-gap="12"
    :status="loading ? '正在读取用户应用权限…' : ''" :error="error" :retryable="!loading && Boolean(error)" @retry="load">
    <p v-if="missingParams" role="status">请提供 sysId 和 userId 后再查看用户应用权限。</p>
    <template v-else-if="ready">
      <p v-if="!rows.length" role="status">暂无权限数据</p>
      <table v-else class="user-app-authorization-page__table">
        <thead>
          <tr><th>功能信息</th><th>默认权限</th><th>具体权限</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.rowid">
            <td :style="{paddingLeft: `${row.depth * 16}px`}">{{ row.funName }}</td>
            <td>{{ row.defaultPermissionLabel }}</td>
            <td>
              <span v-if="!row.permCodes.length">-</span>
              <span v-for="(item, index) in row.permCodes" :key="`${row.rowid}-${item.nodetext}-${index}`"
                :class="{'is-denied': !item.hasPermission}">{{ item.nodetext }}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <p class="user-app-authorization-page__legend">有权限以正文显示，无权限以浅色显示。</p>
    </template>
  </RendererSection>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref, shallowRef, watch} from 'vue'
import {useRoute} from 'vue-router'
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import * as SparkComponent from '@spark-appworks/spark-component'
import {loadLowcodeRuntimeScenario, readLowcodeExecutionProject} from '@/platform-adapters/data-space/runtime'
import {UserAppAuthorizationHost} from './user-app-authorization-host'
import {createUserAppAuthorizationTitle} from '../model/user-app-authorization-model'
import type {UserAppAuthorizationPageProps} from './user-app-authorization-page.props'
import type {UserAppAuthTreeNode} from '../model/user-app-authorization-model'

const props = withDefaults(defineProps<UserAppAuthorizationPageProps>(), {
  sysId: '', userId: '', userName: '', appName: '', embedded: false,
})
const route = useRoute()
const {PAGE_RUNTIME, RendererSection, useSparkComponent, consumeRequiredPageService} = SparkComponent
const {sparkProvide, sparkRemove, sparkConsume} = useSparkComponent({type: 'user-app-authorization-page'})
consumeRequiredPageService(sparkConsume, 'user-app-authorization-page')
const session = new NativePageRuntimeSession({
  provide: current => sparkProvide(PAGE_RUNTIME, current),
  remove: () => sparkRemove(PAGE_RUNTIME),
})
const host = shallowRef<UserAppAuthorizationHost>()
const loading = ref(false), ready = ref(false), error = ref('')
const rows = ref<UserAppAuthTreeNode[]>([])
let generation = 0, active = true

function queryText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

const resolvedSysId = computed(() => queryText(props.sysId) || queryText(route.query['sysId']))
const resolvedUserId = computed(() => queryText(props.userId) || queryText(route.query['userId']))
const resolvedUserName = computed(() => queryText(props.userName) || queryText(route.query['userName']))
const resolvedAppName = computed(() => queryText(props.appName) || queryText(route.query['appName']))
const missingParams = computed(() => !resolvedSysId.value || !resolvedUserId.value)
const title = computed(() => createUserAppAuthorizationTitle({userName: resolvedUserName.value, appName: resolvedAppName.value}))
const embedded = computed(() => props.embedded === true)

async function load(): Promise<void> {
  const own = ++generation
  ready.value = false; loading.value = true; error.value = ''; host.value = undefined; rows.value = []
  session.dispose()
  if (missingParams.value) {
    loading.value = false
    return
  }
  try {
    const execution = readLowcodeExecutionProject()
    const projectId = execution.projectId
    if (!projectId) throw new Error('用户应用权限缺少执行域')
    const runtime = session.acquire({
      pageId: '/features/governance/user-app-authorization/ui/user-app-authorization-page',
      scenarioIds: ['1B7FD70E326717B8E4B611D0431FFCBA', '4119F3A7046AA680AF67BBF02094EDE8'],
      mainScenarioId: '1B7FD70E326717B8E4B611D0431FFCBA',
      targetId: `${projectId}:${resolvedSysId.value}:${resolvedUserId.value}`,
      loadScenario: id => loadLowcodeRuntimeScenario({projectId, scenarioId: id}),
    })
    await runtime.load()
    if (!active || own !== generation || !session.isCurrent(runtime)) return
    const next = new UserAppAuthorizationHost(runtime)
    await next.loadMenus({sysId: resolvedSysId.value, userId: resolvedUserId.value})
    if (!active || own !== generation || !session.isCurrent(runtime)) return
    host.value = next
    rows.value = next.tree()
    ready.value = true
  } catch (cause) {
    if (active && own === generation) error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    if (active && own === generation) loading.value = false
  }
}

watch(() => [resolvedSysId.value, resolvedUserId.value], () => {void load()}, {immediate: true})
onBeforeUnmount(() => {active = false; generation++; session.dispose()})
</script>

<style scoped>
.user-app-authorization-page {padding: 8px}
.user-app-authorization-page__table {width: 100%; border-collapse: collapse}
.user-app-authorization-page__table th, .user-app-authorization-page__table td {border-bottom: 1px solid var(--el-border-color); padding: 8px; text-align: left; vertical-align: top}
.user-app-authorization-page__table span {margin-right: 8px}
.user-app-authorization-page__table .is-denied {opacity: 0.45}
.user-app-authorization-page__legend {margin: 8px 0 0; color: var(--el-text-color-secondary)}
</style>
