<!--
@module app:views/app/AppList
职责：提供主应用 AppList 能力，围绕应用目录连接视图、服务、布局和应用路由。
边界：只处理 app 层编排和 UI 入口，不定义底层包的核心协议，也不绕过配置真源。
AI用途：需要理解应用入口、平台视图或业务服务接线时，用本模块定位 views/app/AppList。
-->
<template>
  <div class="app-list-page">
    <RendererSection :bordered="false" :grid-columns="1" :status="catalogStatus" :error="runtimeError"
      :retryable="!loading" retry-text="重试读取应用目录" @retry="loadProjects">
      <RendererPageHeader
        v-if="scenarioView"
        :data-view-key="scenarioDataViewKey"
        title="返回"
        content="应用列表"
        @back="router.go(-1)"
      />

      <div v-if="scenarioView?.rows.length" class="app-list-content">
        <RendererList
          class="app-scenario-list"
          :data-view-key="scenarioDataViewKey"
          :children="scenarioRowChildren"
          :columns="4"
          :grid-columns="24"
          :grid-gap="20"
          :item-grid-gap="0"
          :show-pagination="false"
          :use-card="true"
          card-shadow="hover"
          row-key="rowid"
        />
      </div>
    </RendererSection>
  </div>
</template>

<script setup lang="ts">
/**
 * @description 应用列表页面，以卡片网格展示已创建的项目/应用及入口；不作为 SparkNode 组件配置生成。
 */
import { ref, shallowRef, onMounted, onActivated, onDeactivated, computed, onBeforeUnmount, toRaw } from 'vue'
import { isNavigationFailure, NavigationFailureType, useRouter } from 'vue-router'
import { lowcodeApi, readLowcodePrincipal } from '@/platform-adapters/lowcode-http'
import { APPLICATION_CATALOG_PROJECT_ID } from '@/platform-adapters/application-access/application-scope'
import { pushApplicationHome } from '@/services/project/navigation/project-navigation-guard'
import { isCommittedApplicationPage } from '@/platform-adapters/project/project-shell'
import { NativePageRuntimeSession } from '@spark-appworks/spark-app'
import {PAGE_RUNTIME, RendererList, RendererPageHeader, RendererSection, useSparkComponent, consumeRequiredPageService} from '@spark-appworks/spark-component'
import {buildDataViewKey, type DataRow, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import {getSystemScenarioResource} from '@/registries/system-scenario-registry'
import {loadLowcodeApplicationCatalog, projectLowcodeApplication, readCatalogApplicationStatus, readCatalogSystemFlag, readLowcodeApplicationCatalogView, STOPPED_APPLICATION_STATUS} from '@/platform-adapters/application-access/lowcode-application-catalog'

const router = useRouter()
const { sparkProvide, sparkRemove, sparkConsume } = useSparkComponent({ type: 'app-list' })
const pageService = consumeRequiredPageService(sparkConsume, 'app-list')
const runtimeError = ref('')
const loading = ref(false)
const catalog = shallowRef<Awaited<ReturnType<typeof readLowcodeApplicationCatalogView>>>()
const scenarioView = computed(() => catalog.value?.view)
const catalogStatus = computed(() => loading.value ? '正在读取应用目录…'
  : scenarioView.value?.rows.length === 0 ? '当前没有可见应用' : '')
const session = new NativePageRuntimeSession({
  provide: current => sparkProvide(PAGE_RUNTIME, current),
  remove: () => sparkRemove(PAGE_RUNTIME),
})
let active = true
let generation = 0
let switchAttempt = 0
let unsubscribe: (() => void) | undefined

const scenarioId = getSystemScenarioResource('projectBlueprint').scenarioId
const scenarioViewId = 'catalogApps'
const scenarioDataViewKey = computed(() => buildDataViewKey('Base_AppSystemList', scenarioViewId, scenarioId))

function rowButton(type: string, id: string, props: Record<string, unknown>): SparkNode {
  return {type, id, props}
}

const scenarioRowChildren = computed<SparkNode[]>(() => {
  const dataViewKey = scenarioDataViewKey.value
  const field = (id: string, dataField: string, extra: Record<string, unknown> = {}) => rowButton('r-text', id, {
    dataViewKey, dataMember: 'currentRow', dataField, ...extra,
  })
  const button = (id: string, label: string, extra: Record<string, unknown> = {}) => rowButton('r-button', id, {
    dataViewKey, label, buttonSize: 'small', ...extra,
  })
  const condition = (fieldName: string, predicate: (row: DataRow, view: DataView) => boolean) => (
    ({ row, dataSource }: { row?: DataRow | null; dataSource?: DataView | null }) => Boolean(row && dataSource
      && Object.hasOwn(row, fieldName) && dataSource.fieldAccess(row, fieldName).read === 'visible' && predicate(row, dataSource))
  )
  return [
    rowButton('display-icon', 'app-icon', { icon: 'Box', iconSize: 32 }),
    field('app-name', 'AppDesc', { displayFallbackFields: ['AppName', 'rowid'], label: '应用名称' }),
    field('app-description', 'Memo', { emptyText: '暂无描述', label: '描述' }),
    {
      type: 'r-toolbar',
      id: 'app-actions',
      props: {wrap: true, gridColSpan: 24},
      children: [
      button('app-home-tag', '应用工场', { disabled: true, buttonType: 'warning', onBeforeRender: condition('IsSys', (row, view) => readCatalogSystemFlag(view, row) === true) }),
      button('app-standard-tag', '应用', { disabled: true, buttonType: 'info', onBeforeRender: condition('IsSys', (row, view) => readCatalogSystemFlag(view, row) === false) }),
      button('app-stopped', '已停用，刷新目录', {buttonType: 'warning', onClick: loadProjects,
        onBeforeRender: condition('rowid', (row, view) => readCatalogApplicationStatus(view, row) === STOPPED_APPLICATION_STATUS)}),
      button('app-switch', '进入应用', {buttonType: 'primary', onClick: handleSwitch,
        onBeforeRender: condition('rowid', (row, view) => row['rowid'] !== currentProjectId.value
          && readCatalogApplicationStatus(view, row) !== STOPPED_APPLICATION_STATUS)}),
      button('app-current-tag', '当前应用', { disabled: true, buttonType: 'success', onBeforeRender: condition('rowid', row => String(row['rowid'] ?? '') === currentProjectId.value) }),
      ],
    },
  ]
})

const currentProjectId = ref(APPLICATION_CATALOG_PROJECT_ID)

/** 目录事件和应用选择结束时都复核原读取，旧操作不能撤下新企业的目录。 */
function retireInvalidCatalog(read: typeof catalog.value): void {
  if (!read || catalog.value !== read) return
  try {read.assertCurrent()} catch (cause) {
    catalog.value = undefined
    runtimeError.value = cause instanceof Error ? cause.message : String(cause)
    unsubscribe?.(); unsubscribe = undefined
    session.dispose()
  }
}

async function loadProjects(): Promise<void> {
  if (!active || loading.value) return
  switchAttempt++
  const own = ++generation
  loading.value = true
  runtimeError.value = ''
  catalog.value = undefined
  unsubscribe?.(); unsubscribe = undefined
  session.dispose()
  try {
    // 装配和查询必须沿用同一次登录，不能在两个异步阶段之间换企业后接用旧场景。
    const originalLogin = lowcodeApi.platform.captureAuthenticationScope()
    const assertAttempt = () => {
      if (!originalLogin()) throw new Error('应用目录所属登录已失效，请重新读取')
      if (!active || own !== generation) throw new Error('应用目录读取已失效')
    }
    assertAttempt()
    const current = session.acquire({pageId: 'app-list', scenarioIds: [scenarioId], targetId: scenarioId,
      loadScenario: () => loadLowcodeApplicationCatalog(assertAttempt)})
    await current.load()
    if (!active || own !== generation || !session.isCurrent(current)) return
    assertAttempt()
    const loaded = current.getDataSet(scenarioId)
    if (!loaded) throw new Error('缺少正式应用目录场景')
    const read = await readLowcodeApplicationCatalogView(loaded, () => {
      assertAttempt()
      if (!session.isCurrent(current)) throw new Error('应用目录运行实例已失效')
    })
    read.assertCurrent()
    const invalidate = () => retireInvalidCatalog(read)
    const {view} = read
    view.events.on('configChanged', invalidate)
    view.events.on('requestStateChanged', invalidate)
    view.events.on('rowsChanged', invalidate)
    unsubscribe = () => {
      view.events.off('configChanged', invalidate)
      view.events.off('requestStateChanged', invalidate)
      view.events.off('rowsChanged', invalidate)
    }
    currentProjectId.value = lowcodeApi.application.get()?.application.id ?? APPLICATION_CATALOG_PROJECT_ID
    catalog.value = read
  } catch (cause) {
    if (active && own === generation) {
      runtimeError.value = cause instanceof Error ? cause.message : String(cause)
      unsubscribe?.(); unsubscribe = undefined
      session.dispose()
      catalog.value = undefined
    }
  } finally {
    if (active && own === generation) loading.value = false
  }
}


async function handleSwitch(row: DataRow) {
  const read = catalog.value
  const attempt = ++switchAttempt
  const currentLogin = lowcodeApi.platform.captureAuthenticationScope()
  const currentSelection = () => attempt === switchAttempt && currentLogin()
  try {
    const principal = readLowcodePrincipal()
    if (!principal) throw new Error('未登录，无法切换应用')
    if (!read) throw new Error('应用目录已失效，请重试读取')
    read.assertCurrent()
    const original = toRaw(row)
    const assertRow = read.view.captureReadRow(original, ['rowid'])
    const project = projectLowcodeApplication(read.view, original)
    const failure = await pushApplicationHome(router, project.id, () => {
      if (!currentSelection()) throw new Error('原应用选择已失效')
      read.assertCurrent()
      assertRow()
    })
    // 成功切换会卸载目录，按原登录和选择确认消息，不能仅检查页面是否仍在。
    if (!currentSelection()) return
    if (failure) {
      if (isNavigationFailure(failure, NavigationFailureType.cancelled)) return
      throw new Error('应用页面导航未完成')
    }
    if (!isCommittedApplicationPage(router.currentRoute.value, project.id)) return
    pageService.showMessage(`已切换到「${project.name}」`, 'success')
  } catch (error: unknown) {
    if (active && currentSelection()) pageService.showMessage(error instanceof Error ? error.message : '切换应用失败', 'error')
  } finally {
    retireInvalidCatalog(read)
  }
}

onMounted(loadProjects)
// 缓存页离开后原目录行不再可选。已提交的切换仍按目标路由确认，返回时再废止旧提示。
function releaseCatalog(): void {
  if (!active) return
  active = false
  generation++
  unsubscribe?.()
  unsubscribe = undefined
  catalog.value = undefined
  loading.value = false
  session.dispose()
}

onDeactivated(releaseCatalog)
onBeforeUnmount(releaseCatalog)
onActivated(() => {
  if (active) return
  active = true
  void loadProjects()
})
</script>

<style scoped>
.app-list-page {
  padding: 20px;
}

.app-list-content {
  margin-top: 20px;
}

</style>
