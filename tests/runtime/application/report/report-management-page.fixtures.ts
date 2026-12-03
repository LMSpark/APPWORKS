import {afterEach, beforeEach, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus from 'element-plus'
import {PageTool, type PageRuntime} from '@spark-appworks/spark-project-model'
import {RendererButton, RendererTable, Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import {createDynamicRouter} from '../../../../packages/spark-app/src/router/dynamic'
import {createReportRuntime} from './report.fixture'
import {provideTestPageService} from '../../../support/helpers/page-service-host'
import rule from '@/views/features/integration/report/ui/tool/rule.json?raw'
import script from '@/views/features/integration/report/ui/tool/script.js?raw'
import style from '@/views/features/integration/report/ui/tool/style.css?raw'

export const state: {runtime: PageRuntime | undefined; preserveRuntime?: () => boolean; setReloadBlocked?: (value: boolean) => void} = {runtime: undefined}
export const scenario = 'FB291E325272007AEED8921C28B93CFD'

const wrappers: VueWrapper[] = []
const runtimes: PageRuntime[] = []
const originalStubs = config.global.stubs

export function installReportPageLifecycle() {
  beforeEach(() => {
    registerAllRenderers()
    vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
    const stubs = {...originalStubs}
    delete stubs['SparkComponentRenderer']
    delete stubs['spark-component-renderer']
    config.global.stubs = stubs
  })
  afterEach(() => {
    wrappers.splice(0).forEach(wrapper => wrapper.unmount())
    runtimes.splice(0).forEach(runtime => runtime.dispose())
    state.runtime = undefined
    delete state.preserveRuntime
    delete state.setReloadBlocked
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    config.global.stubs = originalStubs
  })
}

export async function open() {
  const {default: ReportManagementPage} = await import('@/views/features/integration/report/ui/report-management-page.vue')
  const tool = new PageTool({pageId: 'report-test'})
  tool.hydrateFileText('rule.json', rule)
  tool.hydrateFileText('script.js', script)
  tool.hydrateFileText('style.css', style)
  tool.markLoaded()
  const f = await createReportRuntime(scenario, undefined, tool)
  runtimes.push(f.runtime)
  state.runtime = f.runtime
  const clean = defineComponent({render: () => h('div', 'clean')})
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const dynamic = createDynamicRouter({router, pageComponent: clean,
    loadNavigation: async () => ({id: 'root', title: 'Root', childPlacement: 'header', items: [
      {id: 'report', title: '报表', path: '/report', itemKind: 'system-page'},
      {id: 'clean', title: 'Clean', path: '/clean', itemKind: 'system-page'},
    ]}), componentMap: {'/report': ReportManagementPage, '/clean': clean}})
  await dynamic.registerRoutes()
  await router.push('/report')
  const wrapper = mount(defineComponent({setup: () => {provideTestPageService(router); return () => h(RouterView)}}), {
    attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()]},
  })
  wrappers.push(wrapper)
  await flushPromises()
  const instance = dynamic.getSystemPageInstance(router.currentRoute.value)
  if (!instance) throw new Error('报表系统页实例缺失')
  const click = async (label: string) => {
    const button = wrapper.findAllComponents(RendererButton).find(item => item.props('label') === label)
    if (!button) throw new Error(`按钮不存在: ${label}`)
    await button.get('button').trigger('click')
    await flushPromises()
  }
  return {...f, router, dynamic, instance, wrapper, click}
}

export async function seed(f: Awaited<ReturnType<typeof open>>) {
  f.http.records['Base_ReportInfo'] = [{rowid: 'R1', RptName: '报表一', modid: 'APP', modname: '应用', RptDesc: '', version_id: 'V1', version_dataid: 'D1'}]
  f.http.records['Base_Report'] = [
    {rowid: 'V1', RptID: 'R1', Version: '一', State: '1', isMerg: '0', isDashboards: '0', DataFormID: 'D1'},
    {rowid: 'V2', RptID: 'R1', Version: '二', State: '0', isMerg: '0', isDashboards: '0', DataFormID: 'D2'},
  ]
  await Promise.all([f.info.refresh(), f.report.refresh()])
  await flushPromises()
}
type ActionNode = {props?: {label?: string; onClick?: (row: Record<string, unknown>) => void}}
export async function rowAction(f: Awaited<ReturnType<typeof open>>, label: string, row: Record<string, unknown>, table = 0) {
  const target = f.wrapper.findAllComponents(RendererTable).at(table)
  const actions = target?.props('actions') as {children?: ActionNode[]} | undefined
  const action = actions?.children?.find(item => item.props?.label === label)?.props?.onClick
  if (!action) throw new Error(`行按钮不存在: ${label} ${f.wrapper.text()} ${JSON.stringify(actions)}`)
  action(row)
  await flushPromises()
}
export function infoRow(f: Awaited<ReturnType<typeof open>>) {
  const row = f.info.rows[0]
  if (!row) throw new Error('缺少报表行')
  return row
}
export async function confirmBox(accept: boolean) {
  const box = Array.from(document.querySelectorAll<HTMLElement>('.el-message-box__btns')).reverse()[0]
  const button = box?.querySelectorAll<HTMLButtonElement>('button')[accept ? 1 : 0]
  if (!button) throw new Error('删除确认框缺少按钮')
  button.click()
  await flushPromises()
}
