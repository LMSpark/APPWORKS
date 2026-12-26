import {expect, vi} from 'vitest'
import {flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h, type Component} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus from 'element-plus'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {PAGE_SERVICE, Spark, useSparkComponent, type PageServiceCapability} from '@spark-appworks/spark-component'
import {createDynamicRouter, getNavHomePath, type DynamicRouter, type RuntimeNavigation} from '@spark-appworks/spark-app'
import {ProjectNavigationGuard} from '@/services/project/navigation/project-navigation-guard'
import * as Fixture from './application-manager.fixture'

const {api, APPLICATION_MANAGER_PATH, APPLICATION_MANAGER_SCENARIO: SCENARIO} = Fixture
const menuPath = '/features/application/data-menu/ui/data-menu-page'
export const menuScenarioId = '2CA968B3513084BA2537BB0C85AE945E'

export type ApplicationManagerEntryState = {
  selected: string | null
  pendingActivation: (() => Promise<void>) | null
  dynamic: DynamicRouter | null
}

type ApplicationManagerHarnessOptions = Readonly<{
  ApplicationManagerPage: Component
  wrappers: VueWrapper[]
  entryState: ApplicationManagerEntryState
  clearEntry: () => void
  showMessage: PageServiceCapability['showMessage']
  showConfirm: PageServiceCapability['showConfirm']
}>

export async function settle(): Promise<void> {
  for (let index = 0; index < 6; index++) await flushPromises()
}

/** Mounts the original application routes and installs their real navigation guard for entry tests. */
export function createApplicationManagerPageHarness(options: ApplicationManagerHarnessOptions) {
  const {ApplicationManagerPage, wrappers, entryState} = options

  async function open(wait = true, entry: 'manager' | 'relations' | 'menu' = 'manager') {
    const observed = new Set<PageRuntime>()
    const load = PageRuntime.prototype.load
    vi.spyOn(PageRuntime.prototype, 'load').mockImplementation(function(this: PageRuntime) {
      observed.add(this)
      return load.call(this)
    })
    const router = createRouter({history: createMemoryHistory(), routes: [
      {path: `/apps/:projectId${APPLICATION_MANAGER_PATH}`, component: ApplicationManagerPage,
        meta: {blueprintScenarioId: SCENARIO, nodeId: SCENARIO, systemPageIdentityState: 'resolved'}},
      {path: '/:pathMatch(.*)*', component: defineComponent({setup: () => () => h('div')})},
    ]})
    if (entry === 'relations') api.service.readRequestScope.mockReturnValue({token: 'scope', headers: {'X-AppId': 'APP-1'}})
    if (entry === 'relations') router.addRoute({
      path: '/apps/:projectId/features/application/application-context/ui/application-database-relations-page',
      component: () => import('@/views/features/application/application-context/ui/application-database-relations-page.vue'),
      meta: {blueprintScenarioId: Fixture.DATABASE_RELATIONS_SCENARIO, nodeId: Fixture.DATABASE_RELATIONS_SCENARIO, systemPageIdentityState: 'resolved'},
    })
    if (entry === 'menu') router.addRoute({
      path: `/apps/:projectId${menuPath}`,
      component: () => import('@/views/features/application/data-menu/ui/data-menu-page.vue'),
      meta: {blueprintScenarioId: menuScenarioId, nodeId: menuScenarioId, systemPageIdentityState: 'resolved'},
    })
    await router.push(entry === 'menu' ? `/apps/APP${menuPath}` : entry === 'relations'
      ? '/apps/APP-1/features/application/application-context/ui/application-database-relations-page'
      : `/apps/APP${APPLICATION_MANAGER_PATH}`)
    await router.isReady()
    const pageService: PageServiceCapability = {
      copyText: async () => {},
      showMessage: options.showMessage,
      showConfirm: options.showConfirm,
      showPrompt: async () => null,
      showAlert: async () => {},
      showDialog: async () => 'cancel',
      selectEntities: async () => [],
      browseFiles: async () => [],
      downloadFile: async () => {},
      uploadFiles: async () => { throw new Error('应用管理页测试不模拟上传') },
      showLoading: () => {},
      navigate: () => {},
    }
    const wrapper = mount(defineComponent({
      setup() {
        const {sparkProvide} = useSparkComponent({type: 'application-manager-page-test'})
        sparkProvide(PAGE_SERVICE, pageService)
        return () => h(RouterView)
      },
    }), {
      attachTo: document.body,
      global: {
        stubs: {transition: false},
        plugins: [router, ElementPlus, Spark.createPlugin()],
      },
    })
    wrappers.push(wrapper)
    if (wait) await vi.waitFor(async () => {
      await flushPromises()
      expect(wrapper.text()).not.toContain('正在读取应用目录')
    }, {timeout: 10000})
    await settle()
    const dataSet = () => {
      const runtime = [...observed].find(item => !item.destroyed && item.getDataSet(SCENARIO))
      const found = runtime?.getDataSet(SCENARIO)
      if (!found) throw new Error('应用管理正式数据集未装配')
      return found
    }
    const view = (table: string, viewId = 'default') => {
      const found = dataSet().getView(table, viewId)
      if (!found) throw new Error(`应用管理缺少视图 ${table}@${viewId}`)
      return found
    }
    return {wrapper, router, observed, dataSet, view}
  }

  async function setupEntry(hasSamePath: boolean, hasTargetHome = true) {
    options.clearEntry()
    const {router, wrapper, view} = await open()
    const sourceRoute = router.currentRoute.value.path
    const component = defineComponent({render: () => null})
    const sourceHome = '/source-home', targetHome = '/target-home'
    const item = (id: string, path: string) => ({id, title: id, path, itemKind: 'system-page' as const})
    const loads: string[] = [], submissions: string[] = [], reportRecovery = vi.fn()
    const recordsFor = (project: string): RuntimeNavigation => {
      if (project === 'APP') return {id: 'source-root', title: 'Source', projectId: project, childPlacement: 'header',
        homePath: sourceHome, items: [item('source-home', sourceHome)]}
      if (project === 'APP-1') return {id: 'target-root', title: 'Target', projectId: project, childPlacement: 'header',
        homePath: targetHome, items: [...(hasTargetHome ? [item('target-home', targetHome)] : []),
          ...(hasSamePath ? [item('unrelated-node', sourceHome)] : [])]}
      return {id: 'catalog-root', title: 'Catalog', childPlacement: 'header', projectId: 'homepage',
        homePath: '/app-list', items: [item('directory', '/app-list')]}
    }
    const dynamic = createDynamicRouter({router, pageComponent: component, applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => {
        const project = entryState.selected ?? 'homepage'
        loads.push(project)
        return recordsFor(project)
      }, componentMap: {[sourceHome]: component, [targetHome]: component, '/app-list': component}})
    await dynamic.registerRoutes()
    entryState.dynamic = dynamic
    expect(getNavHomePath()).toBe(sourceHome)
    const guard = new ProjectNavigationGuard({router, publicPaths: new Set(['/login', '/']), publicHomePath: '/',
      isPlatformWorkspacePath: () => false, reportRecovery})
    guard.installRouteSubmission()
    router.beforeEach((to, from) => {
      submissions.push(to.path)
      return guard.resolve(to, from)
    })
    router.beforeResolve(to => guard.commit(to))
    return {router, wrapper, view, sourceHome, sourceRoute, targetHome, submissions, loads, reportRecovery, dynamic}
  }

  return {open, setupEntry}
}
