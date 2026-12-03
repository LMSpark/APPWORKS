import {vi} from 'vitest'
import {DOMWrapper, flushPromises, mount} from '@vue/test-utils'
import {createMemoryHistory, createRouter} from 'vue-router'
import ElementPlus, {ElTree, ElButton} from 'element-plus'
import {Spark} from '@spark-appworks/spark-component'
import {dataSpacePageFixture, designPageHost} from '../data-space-page.fixture'
import {openLowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/design'
import DataSpaceDesignPage from '@/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue'
import {createDynamicRouter} from '../../../../../../packages/spark-app/src/router/dynamic'

export const fixtures: ReturnType<typeof dataSpacePageFixture>[] = []
export const wrappers: ReturnType<typeof mount>[] = []

export const originalFields = [
  {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
  {rowid: 'PARENT', dataModelId: 'M1', Name: 'parentId', type: 'dataModel', FieldType: 'string', IsPKey: 0, IsOutput: 1},
  {rowid: 'AMOUNT', dataModelId: 'M1', Name: 'amount', type: 'dataModel', FieldType: 'number', IsPKey: 0, IsOutput: 1,
    description: '原金额', OrderType: '', Order: 0, Group: 0, ValueFun: ' {"Type":"GetConstValue","Value":0} ', Expression: '保留原配置'},
]
export function fixture(options: Parameters<typeof dataSpacePageFixture>[0] = {}) {
  const f = dataSpacePageFixture({sourceFields: originalFields, editableFieldProperties: ['description', 'OrderType', 'Order', 'Group'], ...options})
  fixtures.push(f); vi.mocked(openLowcodeDataSpaceDesignSession).mockImplementation(f.open)
  return f
}

export async function setup(options: Parameters<typeof dataSpacePageFixture>[0] = {}) {
  const f = fixture(options), session = await f.open('A')
  return {f, session, fields: session.metadataDataSet.getView('Base_DataModel_Field', 'default')!,
    owner: session.getFieldEdit('AMOUNT'), writes: () => f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')}
}
export async function page() {
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const dynamic = createDynamicRouter({router, pageComponent: designPageHost(DataSpaceDesignPage), componentMap: {'/data-space-design': designPageHost(DataSpaceDesignPage)},
    loadNavigation: async () => ({id: 'root', title: 'Root', childPlacement: 'header',
      items: [{id: 'design', title: '数据空间设计', path: '/data-space-design', itemKind: 'system-page'}]})})
  await dynamic.registerRoutes()
  await router.push('/data-space-design?scenarioId=A')
  const instance = dynamic.getSystemPageInstance(router.currentRoute.value)!
  const wrapper = mount(instance.view, {attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()], stubs: {SparkComponentRenderer: false, 'spark-component-renderer': false, 'el-button': ElButton, JsonTreeEditor: true}}})
  wrappers.push(wrapper); await flushPromises()
  return wrapper
}
export async function select(wrapper: ReturnType<typeof mount>, label: string) {
  const tree = wrapper.getComponent(ElTree)
  const target = tree.vm.store._getAllNodes().find(node => node.label === label)
  const parents = []
  for (let parent = target?.parent; parent?.level; parent = parent.parent) parents.unshift(parent)
  for (const parent of parents) if (!parent.expanded) {
    const button = wrapper.findAll('[data-design-node]').find(item => item.attributes('data-design-node') === parent.key)
    const arrow = button?.element.closest('.el-tree-node__content')?.querySelector('.el-tree-node__expand-icon')
    if (!arrow) throw new Error(`missing parent ${parent.label}`)
    await new DOMWrapper(arrow).trigger('click'); await flushPromises()
  }
  const node = wrapper.findAll('[data-design-node]').find(item => item.text() === label)
  if (!node) throw new Error(`missing node ${label}`)
  await node.trigger('click'); await flushPromises()
}
