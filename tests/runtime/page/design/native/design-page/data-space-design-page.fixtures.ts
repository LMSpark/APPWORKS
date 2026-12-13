import {afterEach, beforeAll, beforeEach, expect, vi} from 'vitest'
import {DOMWrapper, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {computed, defineComponent, h, inject, markRaw, onBeforeUnmount, provide, type PropType} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import ElementPlus, {ElButton, ElSelect, ElOption, ElTabs, ElTabPane, ElRadioGroup, ElRadio, ElCheckbox, ElTree, ElTable, ElTableColumn} from 'element-plus'
import {getVuePageEntry} from '@/registries/vue-page-registry'
import {createDynamicRouter} from '../../../../../../packages/spark-app/src/router/dynamic'
import {dataSpacePageFixture, designPageHost} from '../data-space-page.fixture'
import {openLowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/design'
import {Spark, registerAllRenderers, FilterValueFunctionDialog, JsonTreeEditor, FieldJson, FieldValueFunction, FieldCheckbox, FieldRadio, FieldSelect, FieldText, FieldTextarea, FieldNumber, RendererButton, RendererTable, RendererTabs, RendererDialog, RendererSection, PAGE_RUNTIME, useSparkComponent} from '@spark-appworks/spark-component'
import {DataSet, resolveDataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'
import blueprintConfig from '../../../../../../config/pages/application/project-blueprint/pagedata.json'
import DataSpaceModelEditor from '@/views/features/data-platform/data-set-management/design/ui/node-panel/data-set-design-node-panel.vue'
import DataSpaceModelSource from '@/views/features/data-platform/data-set-management/design/model/source/DataSpaceModelSource.vue'
import DataSpaceBindingEditor from '@/views/features/data-platform/data-set-management/design/ui/cascades/binding/DataSpaceBindingEditor.vue'
import {isRecord} from '@spark-appworks/spark-utils'
import {VueFlow} from '@vue-flow/core'

export const wrappers: ReturnType<typeof mount>[] = []
const fixtures: ReturnType<typeof dataSpacePageFixture>[] = []
const sourceRuntimes: PageRuntime[] = []
/** 每个设计页测试文件在顶层调用一次，复现原单文件顶层的渲染器注册、重置与清理钩子。 */
export function installDesignPageHooks() {
  beforeAll(async () => {registerAllRenderers(); await getVuePageEntry('/features/data-platform/data-set-management/design/ui/data-set-design-page')?.load()}, 30000)
  beforeEach(() => {
    vi.mocked(openLowcodeDataSpaceDesignSession).mockReset()
    vi.mocked(loadLowcodeRuntimeScenario).mockReset().mockImplementation(async () => DataSet.fromJson({
      scenarioId: LOWCODE_APPLICATION_CATALOG_FORM_KEY,
      tables: {Base_NavigationInfo: {...blueprintConfig.tables.Base_NavigationInfo, columns: [], views: {default: {}}}},
    }))
    vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  })
  afterEach(() => {
    wrappers.splice(0).forEach(wrapper => wrapper.unmount()); sourceRuntimes.splice(0).forEach(runtime => runtime.dispose()); fixtures.splice(0).forEach(f => f.dispose()); vi.restoreAllMocks(); vi.unstubAllGlobals()
    // 卸载后仍可能残留 append-to-body 的弹层；后续用例按 document 查询，必须从干净 body 开始。
    document.body.innerHTML = ''
  })
}
export const SourceTable = defineComponent({props: {data: {type: Array as PropType<Record<string, unknown>[]>, default: () => []}},
  setup(props, {slots}) {provide('source-test-rows', computed(() => props.data)); return () => h('div', slots['default']?.())}})
const SourceColumn = defineComponent({props: {prop: String}, setup(props, {slots}) {
  const rows = inject<Readonly<{value: Record<string, unknown>[]}>>('source-test-rows')
  return () => h('div', [slots['header']?.(), ...(rows?.value ?? []).map(row => h('div', slots['default']?.({row}) ?? String(row[props.prop ?? ''] ?? '')))])
}})
export function fixture(options: Parameters<typeof dataSpacePageFixture>[0] = {}) {
  const f = dataSpacePageFixture(options); fixtures.push(f)
  vi.mocked(openLowcodeDataSpaceDesignSession).mockImplementation(id => f.open(id, {deferDefinition: true}))
  return f
}
export async function modelEditor(session: Awaited<ReturnType<ReturnType<typeof dataSpacePageFixture>['open']>>) {
  const scenarioId = session.metadataDataSet.scenarioId
  if (!scenarioId) throw new Error('元数据空间缺少正式身份')
  const runtime = new PageRuntime({pageId: '/data-space-design', scenarioIds: [scenarioId],
    loadScenario: async () => session.metadataDataSet})
  await runtime.load()
  const Host = defineComponent({props: {modelId: {type: String, default: 'M1'}, revision: {type: Number, default: 0}, disabled: Boolean},
    setup(props) {
      const {sparkProvide} = useSparkComponent({type: 'data-space-design'})
      sparkProvide(PAGE_RUNTIME, runtime)
      onBeforeUnmount(() => runtime.dispose())
      return () => h(DataSpaceModelEditor, {...props, session: markRaw(session)})
    }})
  return mount(Host, {global: {plugins: [ElementPlus]}})
}
export async function sourceEditor(session: Awaited<ReturnType<ReturnType<typeof dataSpacePageFixture>['open']>>, realTable = false) {
  const scenarioId = session.metadataDataSet.scenarioId
  if (!scenarioId) throw Error('元数据空间缺少正式身份')
  // 同一页面的两个编辑器共享页面场景，各自释放控件视图。
  const existing = sourceRuntimes.find(page => !page.destroyed && page.getDataSet(scenarioId) === session.metadataDataSet)
  const runtime = existing ?? new PageRuntime({pageId: '/data-space-design', scenarioIds: [scenarioId], loadScenario: async () => session.metadataDataSet})
  if (!existing) {
    sourceRuntimes.push(runtime)
    await runtime.load()
  }
  const Host = defineComponent({props: {revision: {type: Number, default: 0}, disabled: Boolean}, setup(props) {
    const {sparkProvide} = useSparkComponent({type: 'source-test-host'})
    sparkProvide(PAGE_RUNTIME, runtime)
    return () => h(DataSpaceModelSource, {...props, session: markRaw(session)})
  }})
  const wrapper = mount(Host, {attachTo: document.body, global: {plugins: [ElementPlus, Spark.createPlugin()],
    stubs: {SparkComponentRenderer: false, 'spark-component-renderer': false,
      'el-table': realTable ? ElTable : SourceTable, 'el-table-column': realTable ? ElTableColumn : SourceColumn}}})
  await sourceButton(wrapper, 'open-sources').trigger('click'); await flushPromises()
  return wrapper
}
export async function openSourcePicker(editor: Pick<VueWrapper, 'findAllComponents'>) {
  await sourceButton(editor, 'open-sources').trigger('click'); await flushPromises()
}
export function sourceButton(editor: Pick<VueWrapper, 'findAllComponents'>, action: string) {
  return editor.findAllComponents(RendererButton).find(button => button.attributes('data-action') === action)!.get('button')
}
export async function previewGraphModelRemoval(wrapper: ReturnType<typeof mount>) {
  await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
  await sourceButton(wrapper, 'remove-graph-selection').trigger('click'); await flushPromises()
}
export async function editParameter(wrapper: VueWrapper, label: string, value: string) {
  const [name, ordinal] = label.split(' ')
  await parameterCell(wrapper, Number(ordinal) - 1, name === '名称' ? 0 : 1).get('input').setValue(value)
  await flushPromises()
}
export function parameterCell(wrapper: VueWrapper, index: number, field: number) {
  return parameterEditor(wrapper).findAll('.el-table__body tbody tr')[index]!.findAll('td')[field]!
}
export function parameterEditor(wrapper: VueWrapper) {return wrapper.findAllComponents(FieldJson).find(field => field.props('field') === 'inputParams')!}
export function parameterField(wrapper: Pick<VueWrapper, 'findAllComponents'>, label: string) {
  return wrapper.findAllComponents(FieldText).find(component => component.props('label') === label)
}
export function parameterInput(wrapper: Pick<VueWrapper, 'findAllComponents'>, label: string) {
  const field = parameterField(wrapper, label)
  if (!field) throw new Error(`Missing parameter input ${label}`)
  return field.get('input')
}
export async function previewSource(editor: Pick<VueWrapper, 'findAllComponents' | 'getComponent' | 'find'>, dataSet: Parameters<typeof resolveDataViewKey>[1]) {
  const table = editor.getComponent(RendererTable)
  const view = resolveDataViewKey(table.props('dataViewKey'), dataSet)!
  expect(sourceButton(editor, 'preview-source').attributes('disabled')).toBeDefined()
  table.getComponent(SourceTable).vm.$emit('current-change', view.rows[0]); await flushPromises()
  expect(view.currentRow).toEqual(view.rows[0])
  expect(sourceButton(editor, 'preview-source').attributes('disabled'), `state=${view.requestState}, row=${JSON.stringify(view.currentRow)}`).toBeUndefined()
  await sourceButton(editor, 'preview-source').trigger('click'); await flushPromises()
  expect(editor.getComponent(RendererDialog).props('modelValue'), editor.getComponent(DataSpaceModelSource).text()).toBe(false)
  editor.getComponent(RendererDialog).vm.$emit('update:modelValue', false); await flushPromises()
  expect(sourcePreviewDom().text()).toContain('预览')
}
export function sourcePreviewDom() {return new DOMWrapper(document.body).get('[data-source-preview]')}
export async function page(query = '?scenarioId=A', realTable = false) {
  const path = '/features/data-platform/data-set-management/design/ui/data-set-design-page'
  const entry = getVuePageEntry(path)
  expect(entry).toBeDefined()
  const component = (await entry!.load()).default
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const dynamic = createDynamicRouter({router, pageComponent: designPageHost(component), componentMap: {[path]: designPageHost(component)},
    loadNavigation: async () => ({id: 'root', title: 'Root', childPlacement: 'header',
      items: [{id: 'design', title: '数据空间设计', path, itemKind: 'system-page'}]})})
  await dynamic.registerRoutes()
  await router.push(`${path}${query}`)
  const instance = dynamic.getSystemPageInstance(router.currentRoute.value)!
  const wrapper = mount(instance.view, {attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()],
    stubs: {SparkComponentRenderer: false, 'spark-component-renderer': false, JsonTreeEditor: true, SparkJsonEditor: true, 'el-button': ElButton,
      'el-table': realTable ? ElTable : SourceTable, 'el-table-column': realTable ? ElTableColumn : SourceColumn}}})
  wrappers.push(wrapper)
  await flushPromises()
  return {wrapper, instance, dynamic}
}
export function treePath(items: readonly unknown[], label: string): string[] | undefined {
  for (const item of items) {
    if (!isRecord(item) || typeof item['id'] !== 'string') continue
    if (item['label'] === label) return [item['id']]
    const child = Array.isArray(item['children']) ? treePath(item['children'], label) : undefined
    if (child) return [item['id'], ...child]
  }
  return undefined
}
export async function select(wrapper: ReturnType<typeof mount>, label: string) {
  await flushPromises()
  const tree = wrapper.getComponent(ElTree)
  const path = treePath(tree.props('data') ?? [], label)
  for (const id of path?.slice(0, -1) ?? []) {
    const parent = tree.vm.getNode(id)
    if (parent.expanded) continue
    const button = wrapper.findAll('[data-design-node]').find(item => item.attributes('data-design-node') === id)
    const arrow = button?.element.closest('.el-tree-node__content')?.querySelector('.el-tree-node__expand-icon')
    if (!arrow) throw new Error(`missing tree expansion ${parent.label}`)
    await new DOMWrapper(arrow).trigger('click'); await flushPromises()
  }
  const node = wrapper.findAll('[data-design-node]').find(item => item.text() === label)
  if (!node) throw new Error(`missing tree node ${label}`)
  await node.trigger('click'); await flushPromises()
}
export async function openModelFieldsTab(wrapper: ReturnType<typeof mount>) {
  const tabs = wrapper.find('.node-panel-tabs').getComponent(RendererTabs)
  await tabs.get('#tab-fields').trigger('click')
  for (let attempt = 0; attempt < 80; attempt++) {
    await flushPromises()
    const workspace = wrapper.find('[aria-label="模型字段工作区"]')
    if (!workspace.exists()) continue
    const loading = workspace.find('[role="status"]')
    if (loading.exists() && loading.text().includes('正在读取')) continue
    if (workspace.find('[aria-label="字段配置编辑"]').exists()) return
    if (workspace.text().includes('此模型尚无字段定义')) return
    if (workspace.find('[role="alert"]').exists()) return
  }
  throw new Error(`model fields tab did not finish loading: ${wrapper.find('[aria-label="模型字段工作区"]').text()}`)
}
export function writes(f: ReturnType<typeof dataSpacePageFixture>) {
  return f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')
}
export function afterMetadataSave(f: ReturnType<typeof dataSpacePageFixture>, onReceipt: () => void) {
  const dataSet = f.sessions[0]!.metadataDataSet
  const save = dataSet.saveChanges.bind(dataSet)
  vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
    const result = await save(options)
    expect(result.success).toBe(true)
    onReceipt()
    return result
  })
}
export async function createDirectoryNode(wrapper: VueWrapper) {
  await select(wrapper, '模型（2）')
  await sourceButton(wrapper, 'add-directory-model').trigger('click'); await flushPromises()
}
type DesignTreeNode = {id: string; label?: string; children?: DesignTreeNode[]}
function designTreeNodes(wrapper: Pick<VueWrapper, 'getComponent'>): DesignTreeNode[] {
  const visit = (nodes: DesignTreeNode[]): DesignTreeNode[] => nodes.flatMap(node => [node, ...(node.children ? visit(node.children) : [])])
  return visit(wrapper.getComponent(ElTree).props('data') as DesignTreeNode[])
}
export function createdFieldCountLabel(wrapper: Pick<VueWrapper, 'getComponent'>, modelId: string): string | undefined {
  const model = designTreeNodes(wrapper).find(node => node.id === JSON.stringify(['Base_DataModel', modelId]))
  return model?.children?.find(node => node.id.endsWith(':fields'))?.label
}
export function defaultFieldDirectoryReads(f: ReturnType<typeof dataSpacePageFixture>, start = 0) {
  return f.requests.slice(start).filter(request => request.url === '/api/DataOperation/GetData'
    && isRecord(request.data) && Array.isArray(request.data['Table']) && isRecord(request.data['Table'][0])
    && request.data['Table'][0]['Name'] === 'Base_DataModel_Field'
    && JSON.stringify(request.data['Table'][0]['Filter']).includes('dataSetId')
    && !JSON.stringify(request.data['Table'][0]['Filter']).includes('dataModelId'))
}
export async function createDictionaryModelFromDirectory(wrapper: VueWrapper, f: ReturnType<typeof dataSpacePageFixture>, lost = false): Promise<string> {
  await createDirectoryNode(wrapper)
  const editor = wrapper.getComponent(DataSpaceModelSource)
  await openSourcePicker(editor)
  const table = editor.getComponent(RendererTable)
  const candidates = resolveDataViewKey(table.props('dataViewKey'), f.sessions[0]!.metadataDataSet)!
  table.getComponent(SourceTable).vm.$emit('current-change', candidates.rows[0]); await flushPromises()
  await select(wrapper, 'Orders')
  if (lost) f.loseNextResponse()
  await sourceButton(editor, 'preview-source').trigger('click'); await flushPromises()
  if (lost) {
    expect(sourceButton(editor, 'verify-create').text()).toBe('核验原模型及字段批次（保留本地修改）')
    await sourceButton(editor, 'verify-create').trigger('click'); await flushPromises()
  }
  const row = f.created.get('Base_DataModel')?.[0]
  if (typeof row?.['rowid'] !== 'string') throw new Error('model creation did not return a formal row identity')
  return row['rowid']
}
export async function cancelDirectoryNode(wrapper: VueWrapper) {
  await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
  await sourceButton(wrapper, 'cancel-layout').trigger('click'); await flushPromises()
}
export async function dragLayout(wrapper: VueWrapper, title = 'Orders', position = {x: 280, y: 180}) {
  const flow = wrapper.getComponent(VueFlow)
  const node = flow.props('nodes')!.find(item => item.data?.title === title)!
  expect(node.draggable).toBe(true)
  flow.vm.$emit('nodeDragStart', {node})
  flow.vm.$emit('nodeDragStop', {node: {...node, position}})
  await flushPromises()
}
export async function chooseSourceParameter(wrapper: ReturnType<typeof mount>) {
  await wrapper.getComponent(FieldValueFunction).get('[data-function-open]').trigger('click'); await flushPromises()
  const dialog = wrapper.getComponent(FilterValueFunctionDialog)
  dialog.getComponent(ElTabs).vm.$emit('update:modelValue', 'GetInputParam')
  await flushPromises()
  dialog.findAllComponents(ElSelect)[0]!.vm.$emit('update:modelValue', 'customer')
  await new DOMWrapper(document.body).get('[data-function-confirm]').trigger('click'); await flushPromises()
}

export function bindingPicker(wrapper: ReturnType<typeof mount>, label: string) {
  const picker = wrapper.findAllComponents(DataSpaceBindingEditor).find(component => component.props('label') === label)
  if (!picker) throw new Error(`missing bound picker ${label}`)
  return picker
}
export function boundChoiceProps(wrapper: Pick<VueWrapper, 'findAllComponents'>, label: string) {
  const radio = wrapper.findAllComponents(FieldRadio).find(component => component.props('label') === label)
  if (radio) return radio.getComponent(ElRadioGroup).props()
  const checkbox = wrapper.findAllComponents(FieldCheckbox).find(component => component.props('label') === label)
  if (checkbox) return checkbox.getComponent(ElCheckbox).props()
  return boundSelect(wrapper, label).props()
}
export function boundSelect(wrapper: Pick<VueWrapper, 'findAllComponents'>, label: string) {
  const field = wrapper.findAllComponents(FieldSelect).find(component => component.props('label') === label)
  if (!field) throw new Error(`missing bound field ${label}`)
  expect(field.props('modelValue')).toBeUndefined()
  return field.getComponent(ElSelect)
}
export async function openBoundSelect(wrapper: Pick<VueWrapper, 'findAllComponents'>, label: string) {
  const control = boundSelect(wrapper, label)
  if (control.get('input').attributes('aria-expanded') !== 'true') {
    await control.get('.el-select__wrapper').trigger('click'); await flushPromises()
  }
  return control
}
export function sourceTypeDisabled(wrapper: Pick<VueWrapper, 'findAllComponents'>): boolean {
  const field = wrapper.findAllComponents(FieldSelect).find(component => component.props('label') === '来源类型')
  if (!field) throw new Error('missing source type binding')
  const panes = field.findAllComponents(ElTabPane)
  expect(panes).toHaveLength(6)
  return panes.every(pane => pane.props('disabled'))
}
export async function chooseBound(wrapper: Pick<VueWrapper, 'findAllComponents'>, label: string, value: string | number) {
  if (['自动加载', '自动选中首行', '自动定位首行', '取值字段候选', '显示字段', '提交方式'].includes(label)) await openViewProperties(wrapper)
  const tabs = wrapper.findAllComponents(FieldSelect).find(field => field.props('label') === label && field.props('presentation') === 'tabs')
  if (tabs) {
    expect(tabs.props('modelValue')).toBeUndefined()
    const pane = tabs.findAllComponents(ElTabPane).find(item => item.props('name') === value)
    expect(pane?.props('disabled')).toBe(false)
    tabs.getComponent(ElTabs).vm.$emit('update:modelValue', value); await flushPromises(); return
  }
  const radio = wrapper.findAllComponents(FieldRadio).find(field => field.props('label') === label)
  if (radio) {
    expect(radio.props('modelValue')).toBeUndefined()
    const control = radio.getComponent(ElRadioGroup)
    expect(control.props('disabled')).toBe(false)
    expect(control.findAllComponents(ElRadio).map(option => option.props('value'))).toContain(value)
    control.vm.$emit('update:modelValue', value); await flushPromises(); return
  }
  const checkbox = wrapper.findAllComponents(FieldCheckbox).find(field => field.props('label') === label)
  if (checkbox) {
    expect(checkbox.props('field')).toBeTruthy()
    const control = checkbox.getComponent(ElCheckbox)
    expect(control.props('disabled')).toBe(false)
    control.vm.$emit('update:modelValue', value === 1); await flushPromises(); return
  }
  await vi.waitFor(() => expect(boundSelect(wrapper, label).props('disabled')).toBe(false))
  const select = await openBoundSelect(wrapper, label)
  await vi.waitFor(() => expect(select.findAllComponents(ElOption).map(option => option.props('value'))).toContain(value))
  const selectedOption = select.findAllComponents(ElOption).find(option => {
    const optionValue: unknown = option.props('value')
    return optionValue === value
  })
  await selectedOption!.trigger('click'); await flushPromises()
}
export async function writeBound(wrapper: Pick<VueWrapper, 'findAllComponents'>, field: string, value: string) {
  const component = [...wrapper.findAllComponents(FieldText), ...wrapper.findAllComponents(FieldTextarea)].find(component => (component.props().dataField ?? component.props().field) === field && component.find('input, textarea').exists())
  if (!component) throw new Error(`missing bound field ${field}`)
  expect(component.props().modelValue).toBeUndefined()
  await component.get('input, textarea').setValue(value); await flushPromises()
}
export async function writeJsonBound(wrapper: Pick<VueWrapper, 'findAllComponents'>, field: string, value: unknown) {
  const component=wrapper.findAllComponents(FieldJson).find(item=>(item.props('dataField')??item.props('field'))===field)
  if(!component)throw new Error(`missing bound JSON field ${field}`)
  expect(component.props('modelValue')).toBeUndefined();expect(component.props('valueFormat')).toBe('native')
  expect(component.props('dataViewKey')).toContain('@')
  if (component.props('mode') === 'form') {
    const toggle = wrapper.findAllComponents(RendererButton).find(button => button.attributes('data-action') === 'toggle-query-json')!
    await toggle.get('button').trigger('click'); await flushPromises()
  }
  if (component.props('mode') === 'properties' && field === 'queryContext') {
    const toggle = wrapper.findAllComponents(RendererButton).find(button => button.attributes('data-action') === 'toggle-context-json')!
    await toggle.get('button').trigger('click'); await flushPromises()
  }
  component.getComponent(JsonTreeEditor).vm.$emit('update:modelValue',JSON.stringify({value}));await flushPromises()
  expect(JSON.parse(component.getComponent(JsonTreeEditor).props('modelValue')!)).toEqual({value})
}
export function fieldContractDom() {
  const dialog = document.body.querySelector('.data-space-field-contract')?.closest('.el-dialog')
  if (!dialog) throw new Error('missing field contract dialog')
  return new DOMWrapper(dialog)
}
export async function openViewProperties(wrapper: Pick<VueWrapper, 'findAllComponents'>, title?: string) {
  const groups = wrapper.findAllComponents(RendererSection).filter(section =>
    (title ? [title] : ['其他请求配置与完整编辑', '结果组织与编辑配置']).includes(section.props('title') ?? ''))
  for (const group of groups) {
    const toggle = group.get('.renderer-section-toggle')
    if (toggle.attributes('aria-expanded') === 'false') {await toggle.trigger('click'); await flushPromises()}
  }
}
export async function boundNumber(wrapper: Pick<VueWrapper, 'findAllComponents'>, field: string) {
  await openViewProperties(wrapper)
  const component = wrapper.findAllComponents(FieldNumber).find(component => (component.props('dataField') ?? component.props('field')) === field)
  if (!component) throw new Error(`missing bound number ${field}`)
  expect(component.props('modelValue')).toBeUndefined()
  return component.get('input')
}
