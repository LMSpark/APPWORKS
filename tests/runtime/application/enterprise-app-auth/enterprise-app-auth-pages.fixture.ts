import {afterEach, beforeEach, vi} from 'vitest'
import {config, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h, type Component} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus from 'element-plus'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import type {DataViewKey} from '@spark-appworks/spark-data'
import {Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import {api, BASE, pagedataText, settle, resetEnterpriseAppAuthFixture, session} from './enterprise-app-auth.fixture'
import {provideTestPageService} from '../../../support/helpers/page-service-host'
const confirmBox = vi.hoisted(() => vi.fn<(message: string, title: string) => Promise<string>>())
const openBusinessHome = vi.hoisted(() => vi.fn())
let authenticationGeneration = 0
vi.mock('@/services/project/navigation/project-navigation-guard', () => ({
  pushApplicationBusinessHome: openBusinessHome,
}))
vi.mock('element-plus', async importOriginal => {
  const original = await importOriginal<typeof import('element-plus')>()
  return {...original, ElMessageBox: {...original.ElMessageBox, confirm: confirmBox}}
})
vi.mock('@/views/features/application/enterprise-app-auth-application/ui/request-tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/application/enterprise-app-auth-application/ui/request-tool/style.css', 'utf8')}
})
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return api.state.http},
  lowcodeApi: {
    readRequestScope: (...args: unknown[]) => api.service.readRequestScope(...args),
    session: {get: () => session},
    platform: {captureAuthenticationScope() {
      const original = authenticationGeneration
      return () => original === authenticationGeneration
    }},
    dataSpace: {get design() {return api.service}, get runtime() {return api.state.runtime}},
  },
  lowcodeDesignFileUpload: {
    uploadWorkingText: async () => {throw new Error('企业应用授权页不写场景文件')},
    uploadTextVersion: async () => {throw new Error('企业应用授权页不写场景版本')},
  },
  readLowcodePrincipal: () => ({applicationId: 'APP'}),
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({scenarioViews: {
    readScope: () => 'scope',
    readText: async (id: string) => pagedataText[id] ?? null,
    writeText: async () => {throw new Error('企业应用授权页不写场景文件')},
  }}),
}))

const {default: MyPage} = await import('@/views/features/application/enterprise-app-auth-application/ui/my-app-auth-request-page.vue')
const {default: ApplyPage} = await import('@/views/features/application/enterprise-app-auth-application/ui/apply-app-auth-page.vue')
const {default: ReviewPage} = await import('@/views/features/application/enterprise-app-auth-application/ui/enterprise-app-auth-application-page.vue')
const {useFeaturePageRuntime} = await import('@/views/features/shared/runtime/use-feature-page-runtime')

const wrappers: VueWrapper[] = []
const originalStubs = {...config.global.stubs}
let http: ReturnType<typeof resetEnterpriseAppAuthFixture>
beforeEach(() => {
  authenticationGeneration = 0
  http = resetEnterpriseAppAuthFixture()
  session.enterprise.id = session.identity.enterpriseId = 'E-ME'
  session.enterprise.shortName = 'ME'
  session.identity.userId = 'U1'
  confirmBox.mockReset().mockResolvedValue('confirm')
  openBusinessHome.mockReset()
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks(); vi.unstubAllGlobals()
  config.global.stubs = originalStubs
})

const loadPageRuntime = PageRuntime.prototype.load
async function open(component: Component, scenario: string) {
  const observed = new Set<PageRuntime>()
  vi.spyOn(PageRuntime.prototype, 'load').mockImplementation(function(this: PageRuntime) {
    observed.add(this)
    return loadPageRuntime.call(this)
  })
  const router = createRouter({history: createMemoryHistory(), routes: [
    {path: `/apps/:projectId${BASE}/page`, component, meta: {blueprintScenarioId: scenario, nodeId: scenario, systemPageIdentityState: 'resolved'}},
  ]})
  await router.push(`/apps/APP${BASE}/page`)
  await router.isReady()
  const wrapper = mount(defineComponent({setup: () => {
    provideTestPageService(router)
    return () => h(RouterView)
  }}), {
    attachTo: document.body, global: {stubs: {transition: false}, plugins: [router, ElementPlus, Spark.createPlugin()]},
  })
  wrappers.push(wrapper)
  await settle()
  const runtime = (): PageRuntime => {
    const [current] = observed
    if (!current) throw new Error('缺少页面运行实例')
    return current
  }
  const rows = (key: DataViewKey) => (runtime().resolveView(key)?.rows ?? []).map(row => row['id'] ?? row['rowid'])
  return {wrapper, observed, runtime, rows}
}

/** 模拟办理人重新登录，旧页面保留原登录的捕获结果。 */
export function replaceLogin(): void {authenticationGeneration++}

export {open, http, MyPage, ApplyPage, ReviewPage, useFeaturePageRuntime, confirmBox, openBusinessHome}

export function bindRequestScope(): void {
  api.service.readRequestScope.mockImplementation(() => ({
    token: session.identity.userId === 'U1' ? 'reviewer-fixture-scope' : 'applicant-fixture-scope',
    headers: {'X-AppId': 'APP'},
  }))
}

export function login(review: boolean): void {
  replaceLogin()
  session.enterprise.id = session.identity.enterpriseId = review ? 'E-ME' : 'E-OTHER'
  session.enterprise.shortName = review ? 'ME' : 'OTHER'
  session.identity.userId = review ? 'U1' : 'U-APPLICANT'
}
