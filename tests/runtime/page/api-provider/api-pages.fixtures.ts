import {afterEach, beforeEach, expect, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import {defineComponent, h, type Component} from 'vue'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import ElementPlus, {ElSelect} from 'element-plus'
import VXETable from 'vxe-table'
import {Spark, registerAllRenderers, RendererButton, FieldSelect, PAGE_SERVICE, useSparkComponent, type PageServiceCapability} from '@spark-appworks/spark-component'
import {createDynamicRouter} from '../../../../packages/spark-app/src/router/dynamic'
import {seed, NAV, API} from './api-provider.fixture'
import type {Mock} from 'vitest'

/** Per-file mock holder: each test file owns its own hoisted instance because vi.mock factories cannot be shared across modules. */
export type ApiProviderHolder = {current: ReturnType<typeof import('./api-provider.fixture')['createApiService']>}
export type ApiPagesConfirmBox = Mock<(message: string, title: string, _options?: unknown) => Promise<string>>
export type ApiPagesHarnessOptions = {api: ApiProviderHolder, confirmBox: ApiPagesConfirmBox, InterfacePage: Component}

/** Registers the shared beforeEach/afterEach for the calling test file and returns the page mount helpers bound to its own mocks. */
export function createApiPagesHarness(options: ApiPagesHarnessOptions) {
  const {api, confirmBox, InterfacePage} = options
const wrappers: VueWrapper[] = []
const messages = vi.fn<PageServiceCapability['showMessage']>()
const originalStubs = {...config.global.stubs}
beforeEach(() => {
  api.current.reset(seed)
  messages.mockClear()
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {wrappers.splice(0).forEach(w => w.unmount()); vi.restoreAllMocks(); vi.unstubAllGlobals(); config.global.stubs = originalStubs})

async function mountAt(component: Component, props: Record<string, unknown> = {}) {
  const page = defineComponent({setup: () => () => h(component, props)})
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const dynamic = createDynamicRouter({router, pageComponent: page, componentMap: {'/providers': page}, applicationPathPrefix: '/apps/:projectId',
    loadNavigation: async () => ({id: 'root', title: 'Root', childPlacement: 'header', items: [
      {id: NAV, title: '外部服务管理', path: '/providers', itemKind: 'system-page', blueprintScenarioId: NAV}]})})
  await dynamic.registerRoutes(); await router.push('/apps/APP/providers'); await router.isReady()
  const wrapper = mount(defineComponent({
    setup() {
      const {sparkProvide} = useSparkComponent({type: 'api-page-test-host'})
      const service: PageServiceCapability = {
        copyText: async () => {},
        showMessage: messages,
        showConfirm: async (message, title, options) => confirmBox(message, title ?? '确认', options).then(() => true, () => false),
        showPrompt: async () => null,
        showAlert: async () => {},
        showDialog: async () => 'cancel',
        selectEntities: async () => [],
        browseFiles: async () => [],
        downloadFile: async () => {},
        openUrl: async () => {},
        assignUrl: async () => {},
        replaceUrl: async () => {},
        toggleFullscreen: async () => {},
        readDesktopNotificationPermission: () => 'unsupported' as const,
        requestDesktopNotificationPermission: async () => 'unsupported' as const,
        showDesktopNotification: async () => {},
        uploadFiles: async () => { throw new Error('API provider page fixture must not upload files') },
        showLoading: () => {},
        navigate: () => {},
      }
      sparkProvide(PAGE_SERVICE, service)
      return () => h(RouterView)
    },
  }), {attachTo: document.body, global: {plugins: [router, ElementPlus, VXETable, Spark.createPlugin()]}})
  wrappers.push(wrapper)
  // 先完成本次挂载触发的异步渲染。轮询只检查当前 DOM，不再把下一轮事件循环排进每次断言。
  await flushPromises()
  await vi.waitFor(() => expect(wrapper.text()).not.toContain('正在读取'))
  await flushPromises()
  return wrapper
}
const button = (wrapper: VueWrapper, label: string) => wrapper.findAll('button').find(item => item.text() === label)
const records = (table: string) => api.current.state.http.records[table]!
async function bindingFixture(parameterPatch:Record<string,unknown>={}){
  records('Base_Interface_PublicParam').push({rowid:'Q3',providerId:'P1',paramName:'second_token',desc:'保留说明',interfaceId:'I2',outputfield:'data',interfaceName:'查询',accessPath:'/query',...parameterPatch})
  const observed=new Set<PageRuntime>(),original=PageRuntime.prototype.load
  vi.spyOn(PageRuntime.prototype,'load').mockImplementation(function(this:PageRuntime){observed.add(this);return original.call(this)})
  const wrapper=await mountAt(InterfacePage,{providerId:'P1'}),runtime=[...observed].find(p=>p.getDataSet(API))!,ds=runtime.getDataSet(API)!,parent=ds.getView('Base_DataServiceInterface')!
  parent.setCurrentRowById('I1');parent.setSelectedRows([parent.currentRow!]);await flushPromises()
  await wrapper.findAll('.el-tabs__item').find(item=>item.text()==='输出内容')!.trigger('click');await flushPromises()
  const outputs=ds.getView('Base_TblField')!;await vi.waitFor(()=>expect(outputs.rows).toHaveLength(1))
  await vi.waitFor(()=>expect(button(wrapper,'设置公共参数')).toBeDefined());await button(wrapper,'设置公共参数')!.trigger('click');await flushPromises()
  const parameters=ds.getView('Base_Interface_PublicParam','outputBinding')!;await vi.waitFor(()=>expect(parameters.rows).toHaveLength(2))
  const selector=wrapper.findAllComponents(FieldSelect).find(item=>item.props('dataMember')==='value'&&!item.props('field'))!
  expect(selector).toBeDefined();selector.getComponent(ElSelect).vm.$emit('update:modelValue','Q3');await flushPromises()
  expect(parameters.getSelectedValues()).toEqual(['Q3'])
  const click=async(label:string)=>{const action=wrapper.findAllComponents(RendererButton).find(item=>item.props('label')===label);expect(action).toBeDefined();action!.vm.$emit('click');await flushPromises()}
  await click('编辑选中参数绑定')
  return{wrapper,runtime,ds,parent,outputs,parameters,selector,click,http:api.current.state.http}
}
async function interfaceFixture(){
  const observed=new Set<PageRuntime>(),original=PageRuntime.prototype.load
  vi.spyOn(PageRuntime.prototype,'load').mockImplementation(function(this:PageRuntime){observed.add(this);return original.call(this)})
  const wrapper=await mountAt(InterfacePage,{providerId:'P1',providerName:'服务甲'}),ds=[...observed].find(p=>p.getDataSet(API))!.getDataSet(API)!
  const interfaces=ds.getView('Base_DataServiceInterface')!
  const select=(id:string)=>{interfaces.setCurrentRowById(id);interfaces.setSelectedRows([interfaces.currentRow!])}
  const tab=async(label:string)=>{await vi.waitFor(()=>expect(wrapper.findAll('.el-tabs__item').some(item=>item.text()===label)).toBe(true));await wrapper.findAll('.el-tabs__item').find(item=>item.text()===label)!.trigger('click');await flushPromises()}
  return{wrapper,ds,interfaces,select,tab,http:api.current.state.http}
}
  return {mountAt, button, records, messages, wrappers, bindingFixture, interfaceFixture}
}
