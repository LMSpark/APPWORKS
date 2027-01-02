<!--
@module app:views/features/organization/user-management/ui/user-app-permission-entry
职责：按当前任职人员读取其应用名单，并打开只读应用权限。
边界：人员编号取自原任职查询当前行，应用身份取自人员导航视图。
AI用途：核对选人、应用入口和权限对话框的正式键。
-->
<template>
  <RendererButton label="查看应用权限" :disabled="!selectedUserId" @click="openApps" />
  <p v-if="message" role="status">{{ message }}</p>
  <RendererDialog v-if="appsOpen" :model-value="true" title="人员应用权限" :width="720" :append-to-body="true" @update:model-value="closeApps">
    <p v-if="appsLoading">正在读取人员应用…</p>
    <p v-else-if="appsError" role="alert">{{ appsError }}</p>
    <p v-else-if="!apps.length" role="status">当前人员没有可查看的应用权限记录</p>
    <RendererButton v-for="item in apps" :key="item.sysId" :label="item.appName" @click="openAuth(item)" />
  </RendererDialog>
  <RendererDialog v-if="auth" :model-value="true" :title="authTitle" :width="1080" :append-to-body="true" @update:model-value="closeAuth">
    <UserAppAuthorizationPage :sys-id="auth.sysId" :user-id="auth.userId" :user-name="auth.userName"
      :app-name="auth.appName" embedded />
  </RendererDialog>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue'
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import type {DataRow} from '@spark-appworks/spark-data'
import * as SparkComponent from '@spark-appworks/spark-component'
import {loadLowcodeRuntimeScenario, readLowcodeExecutionProject} from '@/platform-adapters/data-space/runtime'
import UserAppAuthorizationPage from '@/views/features/governance/user-app-authorization/ui/user-app-authorization-page.vue'
import {UserAppAuthorizationHost} from '@/views/features/governance/user-app-authorization/ui/user-app-authorization-host'
import {createUserAppAuthorizationTitle} from '@/views/features/governance/user-app-authorization/model/user-app-authorization-model'

const ORGANIZATION_SCENARIO = '4138A7C47ECB96EA85CA61A8A8B7191F'
const {PAGE_RUNTIME, RendererButton, RendererDialog, useSparkComponent} = SparkComponent
const {sparkConsume} = useSparkComponent({type: 'user-app-permission-entry'})
const runtime = sparkConsume(PAGE_RUNTIME)
const session = new NativePageRuntimeSession({provide: () => undefined, remove: () => undefined})
const host = shallowRef<UserAppAuthorizationHost>()
const appsOpen = ref(false), appsLoading = ref(false), appsError = ref(''), message = ref('')
const apps = ref<Array<Readonly<{sysId: string; appName: string; userName: string}>>>([])
const auth = ref<Readonly<{sysId: string; userId: string; userName: string; appName: string}>>()
const selectionRevision = ref(0)
let generation = 0, active = true
const directoryView = runtime?.resolveView(`${ORGANIZATION_SCENARIO}@View_UserDJAndDepCSR@default`)
const bumpSelection = () => {selectionRevision.value++}
directoryView?.events.on('currentRowChanged', bumpSelection)
directoryView?.events.on('rowsChanged', bumpSelection)
directoryView?.events.on('cleared', bumpSelection)

function field(row: DataRow | null | undefined, name: string): string {
  const value = row?.[name]
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''
}

const currentRow = computed(() => {
  void selectionRevision.value
  return directoryView?.currentRow ?? null
})
const selectedUserId = computed(() => field(currentRow.value, 'UserID'))
const selectedUserName = computed(() => field(currentRow.value, 'UserName'))
const authTitle = computed(() => auth.value
  ? createUserAppAuthorizationTitle({userName: auth.value.userName, appName: auth.value.appName})
  : '权限查看')

async function openApps(): Promise<void> {
  const userId = selectedUserId.value
  if (!userId) {
    message.value = '请先在人员列表中选择一名人员'
    return
  }
  const own = ++generation
  message.value = ''; appsOpen.value = true; appsLoading.value = true; appsError.value = ''; apps.value = []
  session.dispose(); host.value = undefined
  try {
    const execution = readLowcodeExecutionProject()
    const projectId = execution.projectId
    if (!projectId) throw new Error('人员应用权限缺少执行域')
    const nextRuntime = session.acquire({
      pageId: '/features/organization/user-management/ui/user-management-page',
      scenarioIds: ['1B7FD70E326717B8E4B611D0431FFCBA', '4119F3A7046AA680AF67BBF02094EDE8'],
      mainScenarioId: '1B7FD70E326717B8E4B611D0431FFCBA',
      targetId: `${projectId}:${userId}`,
      loadScenario: id => loadLowcodeRuntimeScenario({projectId, scenarioId: id}),
    })
    await nextRuntime.load()
    if (!active || own !== generation || !session.isCurrent(nextRuntime)) return
    const next = new UserAppAuthorizationHost(nextRuntime)
    await next.loadApps(userId)
    if (!active || own !== generation || !session.isCurrent(nextRuntime)) return
    host.value = next
    apps.value = next.apps(userId)
  } catch (cause) {
    if (active && own === generation) appsError.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    if (active && own === generation) appsLoading.value = false
  }
}

function openAuth(item: Readonly<{sysId: string; appName: string; userName: string}>): void {
  const userId = selectedUserId.value
  if (!userId || !item.sysId) {
    appsError.value = '当前权限记录缺少 sysId 或 userId，无法查看详情'
    return
  }
  auth.value = {sysId: item.sysId, userId, userName: selectedUserName.value || item.userName || '当前用户', appName: item.appName}
}

function closeApps(): void {
  appsOpen.value = false
}

function closeAuth(): void {
  auth.value = undefined
}

onBeforeUnmount(() => {
  active = false; generation++; session.dispose()
  directoryView?.events.off('currentRowChanged', bumpSelection)
  directoryView?.events.off('rowsChanged', bumpSelection)
  directoryView?.events.off('cleared', bumpSelection)
})
</script>
