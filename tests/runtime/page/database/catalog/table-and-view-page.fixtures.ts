import {expect} from 'vitest'
import {config, DOMWrapper, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus from 'element-plus'
import {RendererTable, Spark} from '@spark-appworks/spark-component'
import TableAndViewPage from '@/views/features/data-platform/database-management/table-and-view/ui/table-and-view-page.vue'
import {createDynamicRouter} from '../../../../../packages/spark-app/src/router/dynamic'

export const wrappers: VueWrapper[] = []

export const systemHosts: Array<ReturnType<typeof createDynamicRouter>> = []

export const originalStubs = {...config.global.stubs}

export function pageButton(wrapper: VueWrapper, label: string) {
  const button = wrapper.findAll('button').find(item => item.text() === label)
  expect(button).toBeTruthy()
  return button!
}

export async function selectDatabase(wrapper: VueWrapper): Promise<void> {
  const tables = wrapper.findAllComponents(RendererTable)
  expect(tables.length).toBeGreaterThan(0)
  await tables[0]!.find('.el-table__body-wrapper tbody tr').trigger('click')
  await flushPromises()
  await flushPromises()
}

export async function selectPhysicalTableByName(wrapper: VueWrapper, name: string): Promise<void> {
  await selectDatabase(wrapper)
  const tables = wrapper.findAllComponents(RendererTable)
  const tableList = tables[1]!
  const row = tableList.findAll('.el-table__body-wrapper tbody tr').find(item => item.text().includes(name))
  expect(row).toBeTruthy()
  await row!.trigger('click')
  await flushPromises()
  await flushPromises()
}

export async function openTableDesignOnTable(wrapper: VueWrapper, tableName: string): Promise<DOMWrapper<Element>> {
  await selectPhysicalTableByName(wrapper, tableName)
  await pageButton(wrapper, '表设计').trigger('click')
  await flushPromises()
  const designDialog = findTableDesignDialog(tableName)
  expect(designDialog).toBeTruthy()
  return designDialog!
}

export function findTableDesignDialog(tableName?: string): DOMWrapper<Element> | undefined {
  const body = new DOMWrapper(document.body)
  return body.findAll('.el-dialog').find(dialog => {
    if (!dialog.text().includes('表设计')) return false
    if (!tableName) return true
    return dialog.findAll('input').some(input => (input.element as HTMLInputElement).value === tableName)
  })
}

export async function open(scenarioId: string, query: Record<string, string | string[]> = {}): Promise<VueWrapper> {
  return (await openAsSystemPage(scenarioId, query)).wrapper
}

export async function openAsSystemPage(scenarioId: string, query: Record<string, string | string[]> = {}): Promise<Readonly<{wrapper: VueWrapper; dynamic: ReturnType<typeof createDynamicRouter>}>> {
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const dynamic = createDynamicRouter({router, pageComponent: TableAndViewPage, componentMap: {
    '/features/data-platform/database-management/table-and-view/ui/table-and-view-page': TableAndViewPage,
  }, loadNavigation: async () => ({title: 'Root', childPlacement: 'sidebar', items: [{
    id: 'table-view', title: '表和视图管理', path: '/features/data-platform/database-management/table-and-view/ui/table-and-view-page',
    itemKind: 'system-page', blueprintScenarioId: scenarioId,
  }]})})
  systemHosts.push(dynamic)
  await dynamic.registerRoutes()
  await router.push({path: '/features/data-platform/database-management/table-and-view/ui/table-and-view-page', query})
  await router.isReady()
  const wrapper = mount(defineComponent({setup: () => () => h(RouterView)}), {
    attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()]},
  })
  wrappers.push(wrapper)
  await flushPromises()
  await flushPromises()
  return {wrapper, dynamic}
}
