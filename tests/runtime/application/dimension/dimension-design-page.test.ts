import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus, {ElButton, ElTable, ElTableColumn} from 'element-plus'
import {RequestState} from '@spark-appworks/spark-data'
import {DimensionRuleDefinitions} from '@spark-appworks/spark-reference-data'
import {isRecord} from '@spark-appworks/spark-utils'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {RendererButton, RendererTable, Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import {createDynamicRouter} from '../../../../packages/spark-app/src/router/dynamic'
import {createDimensionRuntime, keys, scenario, seedDimensionRule, validRuleDefinition} from './dimension.fixture'
import {provideTestPageService} from '../../../support/helpers/page-service-host'

const state: {runtime: PageRuntime | undefined} = vi.hoisted(() => ({runtime: undefined}))
vi.mock('@/views/features/shared/runtime/use-feature-page-runtime', async () => {
  const {ref} = await import('vue')
  const {PAGE_RUNTIME, useSparkComponent} = await import('@spark-appworks/spark-component')
  return {useFeaturePageRuntime: () => {
    if (!state.runtime) throw new Error('缺少测试运行实例')
    const {sparkProvide} = useSparkComponent({type: 'dimension-test-runtime'})
    sparkProvide(PAGE_RUNTIME, state.runtime)
    return {viewKey: ref(keys.binding), session: {runtime: state.runtime},
      ready: ref(true), loading: ref(false), error: ref(''), loadCurrentRoute: vi.fn()}
  }}
})

const {default: DimensionDesignPage} = await import('@/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue')
const wrappers: VueWrapper[] = [], runtimes: PageRuntime[] = []
const originalStubs = {...config.global.stubs}
beforeEach(() => {
  registerAllRenderers()
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  runtimes.splice(0).forEach(runtime => runtime.dispose())
  state.runtime = undefined
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  config.global.stubs = {...originalStubs}
})

type OpenOptions = Readonly<{
  realRender?: boolean
  existing?: boolean
  preload?: boolean
  tab?: string
  prepare?: (fixture: Awaited<ReturnType<typeof createDimensionRuntime>>) => void
}>

async function open(options: OpenOptions = {}) {
  const {existing = false, preload = true, tab = '规则治理', prepare} = options
  const f = await createDimensionRuntime('R1', true, preload)
  runtimes.push(f.runtime)
  if (existing) await seedDimensionRule(f)
  prepare?.(f)
  if (preload) {
    for (const name of ['Bil_Dimension_Definition', 'Bil_Dimension_Dict_Type', 'Bil_Dimension_Biz_Category']) {
      await f.dataSet.getView(name)?.refresh()
    }
  } else await f.bindings.refresh()
  state.runtime = f.runtime
  const clean = defineComponent({render: () => h('div', 'clean')})
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const dynamic = createDynamicRouter({router, pageComponent: clean,
    loadNavigation: async () => ({id: 'root', title: 'Root', childPlacement: 'header', items: [
      {id: 'dimension', title: '维度', path: '/dimension', itemKind: 'system-page'},
      {id: 'clean', title: 'Clean', path: '/clean', itemKind: 'system-page'},
    ]}), componentMap: {'/dimension': DimensionDesignPage, '/clean': clean}})
  await dynamic.registerRoutes()
  await router.push('/dimension')
  if (options.realRender) {
    const stubs = {...originalStubs}
    for (const name of ['el-table', 'el-table-column', 'el-button', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[name]
    config.global.stubs = stubs
  }
  const wrapper = mount(defineComponent({setup: () => {
    provideTestPageService(router)
    return () => h(RouterView)
  }}), {
    attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()],
      ...(options.realRender ? {stubs: {'el-table': ElTable, 'el-table-column': ElTableColumn, 'el-button': ElButton,
        SparkComponentRenderer: false, 'spark-component-renderer': false}} : {})},
  })
  wrappers.push(wrapper)
  await flushPromises()
  const instance = dynamic.getSystemPageInstance(router.currentRoute.value)
  if (!instance) throw new Error('维度系统页实例缺失')
  const switchTab = async (label: string) => {
    const pane = wrapper.findAll('[role="tab"]').find(item => item.text().includes(label))
    if (!pane) throw new Error(`页签缺失: ${label}`)
    await pane.trigger('click')
    await flushPromises()
  }
  if (tab !== '来源锚点') await switchTab(tab)
  const button = (label: string) => {
    const found = wrapper.findAllComponents(RendererButton).find(item => item.props('label') === label)
    if (!found) throw new Error(`按钮不存在: ${label}`)
    return found
  }
  const click = async (label: string) => {
    await button(label).get('button').trigger('click')
    await flushPromises()
  }
  return {...f, router, dynamic, instance, wrapper, button, click, switchTab}
}

const directoryDeleteCases = [
  {table: 'Bil_Dimension_Definition', tab: '维度定义', id: 'D1', key: 'id', code: 'definition_code', ref: 'Bil_Dimension_Source_Mapping',
    row: validRuleDefinition(),
    reference: {id: 'REF-1', target_definition_id: 'D1', target_definition_code: 'cost'}},
  {table: 'Bil_Dimension_Biz_Category', tab: '业务分类', id: 'C1', key: 'rowid', code: 'biz_category_code', ref: 'Bil_Dimension_Rule',
    row: {rowid: 'C1', biz_category_code: 'unused', biz_category_name: '未引用分类', status: true},
    reference: {rowid: 'REF-1', biz_category: 'unused'}},
] as const

const directorySaveCases = [
  {...directoryDeleteCases[0], addLabel: '新增维度', name: 'definition_name', duplicate: '维度编码已存在',
    row: {...validRuleDefinition(), value_type: 'string', cardinality: 'single', null_policy: 'allow'}},
  {...directoryDeleteCases[1], addLabel: '新增分类', name: 'biz_category_name', duplicate: '分类编码已存在'},
] as const

type DirectoryCase = typeof directorySaveCases[number]

async function createDirectoryDraft(entry: DirectoryCase, occupied?: string) {
  const f = await open({tab: entry.tab, prepare: fixture => {
    fixture.http.records[entry.table] = occupied ? [{...entry.row, [entry.code]: occupied}] : []
  }})
  await f.click(entry.addLabel)
  const view = f.dataSet.getView(entry.table)!
  const id = [...view.dirtyTracking.pendingCreateIds][0]
  if (id === undefined) throw Error('目录缺少新增行')
  view.updateEditingValue(id, entry.code, 'newCode')
  view.updateEditingValue(id, entry.name, '新增目录')
  await flushPromises()
  return {f, view, id}
}

async function editDirectoryDraft(entry: DirectoryCase, initial: Record<string, unknown> = {}) {
  const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row, ...initial}]}})
  const view = f.dataSet.getView(entry.table)!
  const rendered = f.wrapper.findAllComponents(RendererTable).find(item => item.props('dataViewKey')?.endsWith(`@${entry.table}@default`))
  const edit = rendered?.props('actions')?.children?.find(item => typeof item === 'object' && item?.props?.['label'] === '编辑')
  const row = view.rows.find(item => view.getPkKey(item) === entry.id)
  if (!row || typeof edit !== 'object' || typeof edit.props?.['onClick'] !== 'function') throw Error('缺少目录编辑入口')
  edit.props['onClick'](row)
  await flushPromises()
  return {f, view, id: entry.id}
}

describe('目录编码保存', () => {
  it.each(directorySaveCases)('$tab 新增首写前出现停用同码，保留草稿改码后仅写一次并在新实例重开', async entry => {
    const {f, view, id} = await createDirectoryDraft(entry)
    f.http.records[entry.table] = [{...entry.row, [entry.code]: 'newCode', status: false}]
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(document.body.textContent).toContain(entry.duplicate)
    expect(view.getEditingRow(id)?.[entry.code]).toBe('newCode')
    expect(f.instance.isDirty).toBe(true)
    view.updateEditingValue(id, entry.code, 'freeCode')
    await f.click('确定')
    expect(f.http.saves, document.body.textContent ?? '').toHaveLength(1)
    expect(f.http.saves[0]?.added).toMatchObject([{[entry.code]: 'freeCode'}])
    const reopened = await createDimensionRuntime('R1', true, false)
    runtimes.push(reopened.runtime)
    reopened.http.records = structuredClone(f.http.records)
    const fresh = reopened.dataSet.getView(entry.table)!
    await fresh.refresh()
    expect(fresh.rows.find(row => fresh.getPkKey(row) === id)).toMatchObject({[entry.code]: 'freeCode', [entry.name]: '新增目录'})
    expect(reopened.http.saves).toHaveLength(0)
  })

  it.each(directorySaveCases)('$tab 重查已读编码的空白差异，已释放的旧值不再阻断', async entry => {
    const {f} = await createDirectoryDraft(entry, ' newCode ')
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(document.body.textContent).toContain(entry.duplicate)
    f.http.records[entry.table] = [{...entry.row, [entry.code]: 'anotherCode'}]
    await f.click('确定')
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.saves[0]?.added).toMatchObject([{[entry.code]: 'newCode'}])
  })

  it.each(directorySaveCases)('$tab 改码拒绝新占用和原行换码', async entry => {
    const {f, view, id} = await editDirectoryDraft(entry)
    view.updateEditingValue(id, entry.code, 'occupied')
    f.http.records[entry.table]?.push({...entry.row, [entry.key]: 'elsewhere', [entry.code]: 'occupied'})
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(document.body.textContent).toContain(entry.duplicate)
    f.http.records[entry.table] = [{...entry.row, [entry.code]: 'changed'}]
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(document.body.textContent).toContain('原目录编码')
    expect(view.getEditingRow(id)?.[entry.code]).toBe('occupied')
  })

  it.each(directorySaveCases)('$tab 改码只按原码和拟用码核对，原提交未知只读原键不重复查重', async entry => {
    const {f, view, id} = await editDirectoryDraft(entry)
    const start = f.http.reads.length
    f.http.failAfterWrite = true
    view.updateEditingValue(id, entry.code, 'newCode')
    await f.click('确定')
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.reads.slice(start)).toHaveLength(1)
    expect(f.http.reads[start]?.data).toMatchObject({Table: [{Filter: {Field: entry.code, Operator: 'in',
      ValueFun: {Type: 'GetConstValue', Value: ['newCode', entry.key === 'id' ? entry.row.definition_code : entry.row.biz_category_code]}}}], PageParam: {index: 1, size: 3}})
    const seen = f.http.reads.length
    await f.click('核验原保存结果')
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.reads.slice(seen).map(read => read.data)).not.toContainEqual(expect.objectContaining({
      Table: [expect.objectContaining({Filter: expect.objectContaining({Field: entry.code})})],
    }))
    expect(view.rows.find(row => view.getPkKey(row) === id)?.[entry.code]).toBe('newCode')
  })

  it.each(directorySaveCases)('$tab 查重等待期间改码，旧结果不能派发新值', async entry => {
    const {f, view, id} = await createDirectoryDraft(entry)
    f.http.beforeDefinitionRead = async name => {
      if (name !== entry.table) return
      delete f.http.beforeDefinitionRead
      view.updateEditingValue(id, entry.code, 'changedLater')
    }
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(view.getEditingRow(id)?.[entry.code]).toBe('changedLater')
    await f.click('确定')
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.saves[0]?.added).toMatchObject([{[entry.code]: 'changedLater'}])
  })

  it.each(directorySaveCases)('$tab 不采纳缺行的空结果和不可读编码', async entry => {
    const {f, view, id} = await createDirectoryDraft(entry)
    const release = f.http.interceptors.response.use({onResponse: response => {
      release()
      const result = isRecord(response.data) ? response.data['Result'] : undefined
      const page = isRecord(result) ? result['data'] : undefined
      if (!isRecord(page)) throw Error('缺少目录查重响应')
      page['Count'] = 1
      return response
    }})
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(document.body.textContent).toContain('无法完整核对')
    f.http.records[entry.table] = [{...entry.row, [entry.code]: 'newCode'}]
    f.http.hiddenFields[entry.table] = [entry.code]
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(document.body.textContent).toContain('不可读')
    expect(view.getEditingRow(id)?.[entry.code]).toBe('newCode')
  })

  it.each(directorySaveCases)('$tab 只改名称不查重，不拦截本行', async entry => {
    const {f, view, id} = await editDirectoryDraft(entry)
    const reads = f.http.reads.length
    view.updateEditingValue(id, entry.name, '更名')
    f.http.beforeSave = async () => {expect(f.http.reads).toHaveLength(reads)}
    await f.click('确定')
    expect(f.http.saves, document.body.textContent ?? '').toHaveLength(1)
    expect(f.http.saves[0]?.changed).toMatchObject([{[entry.key]: id, [entry.name]: '更名'}])
  })
})

describe('定义版本交接', () => {
  const entry = directorySaveCases[0]

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])('新增拒绝版本 %s，原窗改正后仅写一次', async invalid => {
    const {f, view, id} = await createDirectoryDraft(entry)
    view.updateEditingValue(id, 'version_no', invalid)
    const reads = f.http.reads.length
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(f.http.reads).toHaveLength(reads)
    expect(document.body.textContent).toContain('定义版本')
    expect(view.getEditingRow(id)?.['version_no']).toBe(invalid)
    view.updateEditingValue(id, 'version_no', 2)
    await f.click('确定')
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.saves[0]?.added).toMatchObject([{version_no: 2}])
  })

  it('已有定义拒绝小数版本，修正后由独立规则实例采用，后续同键换版须重新确认', async () => {
    const {f, view, id} = await editDirectoryDraft(entry)
    view.updateEditingValue(id, 'version_no', 7.5)
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(view.getEditingRow(id)?.['version_no']).toBe(7.5)
    view.updateEditingValue(id, 'version_no', 8)
    await f.click('确定')
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.saves[0]?.changed).toMatchObject([{id, version_no: 8}])
    const reopened = await createDimensionRuntime('R1', true, false)
    runtimes.push(reopened.runtime)
    reopened.http.records = structuredClone(f.http.records)
    const verification = reopened.dataSet.getView(entry.table, 'bindingValidation')!
    const input = {verification, codes: [{code: entry.row.definition_code, line: 1}],
      readFlag: (v: unknown) => v === true ? 1 as const : undefined, assertCurrent: () => undefined}
    const confirmed = await DimensionRuleDefinitions.resolve(input)
    const saved = reopened.http.records[entry.table]?.find(row => row['id'] === id)
    expect(saved?.['version_no']).toBe(8)
    if (!saved) throw Error('缺少原定义')
    saved['version_no'] = 9
    const changed = await DimensionRuleDefinitions.resolve(input)
    expect(() => changed.assertUnchanged(confirmed)).toThrow('版本')
    expect(reopened.http.saves).toHaveLength(0)
  })

  it.each([
    {field: 'version_no', value: 8, fresh: {version_no: 9}, reason: '版本'},
    {field: 'effective_from', value: '2030-01-01', fresh: {version_no: 9}, reason: '版本'},
    {field: 'status', value: 0, fresh: {effective_to: '2031-06-01'}, reason: '有效期'},
    {field: 'definition_code', value: 'newCode', fresh: {version_no: 8}, reason: '版本'},
    {field: 'version_no', value: 10, fresh: {status: false}, reason: '状态'},
  ])('提交 $field 时原定义的$reason 已变，拒绝覆盖并保留草稿', async ({field, value, fresh, reason}) => {
    const {f, view, id} = await editDirectoryDraft(entry)
    view.updateEditingValue(id, field, value)
    f.http.records[entry.table] = [{...entry.row, ...fresh}]
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(document.body.textContent).toContain(reason)
    expect(view.getEditingRow(id)?.[field]).toBe(value)
  })

  it('仅改版本按原键读取，兼容等价的正式状态与同码历史，断线只核原回执', async () => {
    const {f, view, id} = await editDirectoryDraft(entry)
    f.http.records[entry.table] = [{...entry.row, status: 1}, {...entry.row, id: 'past', version_no: 2, status: 0}]
    const before = f.http.reads.length
    view.updateEditingValue(id, 'version_no', 8)
    f.http.failAfterWrite = true
    await f.click('确定')
    expect(f.http.saves, document.body.textContent ?? '').toHaveLength(1)
    expect(f.http.reads.slice(before)).toHaveLength(1)
    expect(f.http.reads[before]?.data).toMatchObject({Table: [{Filter: {Field: 'id', Operator: 'in',
      ValueFun: {Type: 'GetConstValue', Value: [id]}}}], PageParam: {index: 1, size: 2}})
    expect(view.hasUnconfirmedSave).toBe(true)
    await f.click('核验原保存结果')
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(f.http.saves).toHaveLength(1)
    expect(view.rows.find(row => row['id'] === id)?.['version_no']).toBe(8)
    expect(f.http.records[entry.table]?.find(row => row['id'] === 'past')?.['version_no']).toBe(2)
  })

  it('历史零版本可停用，重新启用前必须修正', async () => {
    const active = await editDirectoryDraft(entry, {version_no: 0})
    active.view.updateEditingValue(active.id, 'status', 0)
    await active.f.click('确定')
    expect(active.f.http.saves).toHaveLength(1)
    const {f, view, id} = await editDirectoryDraft(entry, {version_no: 0, status: 0})
    view.updateEditingValue(id, 'status', 1)
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(document.body.textContent).toContain('定义版本')
    view.updateEditingValue(id, 'version_no', 4)
    await f.click('确定')
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.saves[0]?.changed).toMatchObject([{id, version_no: 4, status: 1}])
  })

  it('复查期间再次改版，按旧输入取得的结果不能派发新版本', async () => {
    const {f, view, id} = await editDirectoryDraft(entry)
    view.updateEditingValue(id, 'version_no', 8)
    f.http.beforeDefinitionRead = async name => {
      if (name !== entry.table) return
      delete f.http.beforeDefinitionRead
      view.updateEditingValue(id, 'version_no', 9)
    }
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(view.getEditingRow(id)?.['version_no']).toBe(9)
    await f.click('确定')
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.saves[0]?.changed).toMatchObject([{id, version_no: 9}])
  })

  it('修订版本时原键换成同码记录或版本不可读，不能提交', async () => {
    const {f, view, id} = await editDirectoryDraft(entry)
    view.updateEditingValue(id, 'version_no', 10)
    f.http.records[entry.table] = [{...entry.row, id: 'other'}]
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    f.http.records[entry.table] = [{...entry.row}]
    f.http.hiddenFields[entry.table] = ['version_no']
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(document.body.textContent).toContain('不可读')
  })
})

async function directoryDeleteConfirmation(f: Awaited<ReturnType<typeof open>>, entry: typeof directoryDeleteCases[number]) {
  const view = f.dataSet.getView(entry.table)
  if (!view) throw Error('缺少原目录视图')
  const rendered = f.wrapper.findAllComponents(RendererTable).find(item => item.props('dataViewKey')?.endsWith(`@${entry.table}@default`))
  const action = rendered?.props('actions')?.children?.find(item => typeof item === 'object' && item?.props?.['label'] === '删除')
  const row = view.rows.find(item => view.getPkKey(item) === entry.id)
  if (!row || typeof action !== 'object' || typeof action.props?.['onClick'] !== 'function') throw Error('缺少原目录删除入口')
  action.props['onClick'](row)
  await flushPromises()
  const confirm = Array.from(document.querySelectorAll<HTMLButtonElement>('.el-message-box__btns button'))
    .reverse().find(button => button.textContent?.trim() === '确定')
  if (!confirm) throw Error('缺少原目录删除确认')
  return confirm
}

describe('维度规则页面入口与生命周期', () => {
  it.each([
    {change: {version_no: 8}, reason: '定义版本'},
    {change: {effective_to: '2099-01-01'}, reason: '有效期'},
    {change: {effective_from: '2025-02-29'}, reason: '有效期'},
    {change: {status: false}, reason: '状态'},
    {change: {definition_name: '新名称'}, reason: '名称'},
  ])('删除前拒绝同键同码变化 $change', async ({change, reason}) => {
    const entry = directoryDeleteCases[0]
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    const confirm = await directoryDeleteConfirmation(f, entry)
    f.http.records[entry.table] = [{...entry.row, ...change}]
    confirm.click()
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.wrapper.text()).toContain(reason)
    expect(f.instance.isDirty).toBe(false)
  })

  it.each(directoryDeleteCases)('$tab 删除前核对最后一次引用查询期间发生的变更', async entry => {
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    const confirm = await directoryDeleteConfirmation(f, entry)
    const last = entry.key === 'id' ? 'Bil_Dimension_Rule_Result' : 'Bil_Dimension_Rule_Template'
    f.http.beforeDefinitionRead = async table => {
      if (table === last) f.http.records[entry.table] = [{...entry.row, status: false}]
    }
    confirm.click()
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.wrapper.text()).toContain('状态')
  })

  it.each([
    {entry: directoryDeleteCases[0], model: 'Bil_Dimension_Source_Mapping', view: 'byDefinition'},
    {entry: directoryDeleteCases[0], model: 'Bil_Dimension_Rule_Result', view: 'byDimCode'},
    {entry: directoryDeleteCases[1], model: 'Bil_Dimension_Rule', view: 'byCategory'},
    {entry: directoryDeleteCases[1], model: 'Bil_Dimension_Rule_Template', view: 'byCategory'},
  ])('删除前拒绝 $model 的局部空集', async ({entry, model, view}) => {
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    f.http.records[model] = view === 'byDimCode' ? [{rowid: 'R1', dim_code: 'cost'}] : [{...entry.reference}]
    const ref = f.dataSet.getView(model, view)!
    ref.filterExpression = {logic: 'and', filters: [ref.filterExpression!, {field: ref.primaryKey, operator: 'eq', value: 'other'}]}
    const confirm = await directoryDeleteConfirmation(f, entry)
    const start = f.http.reads.length
    confirm.click()
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.http.reads).toHaveLength(start)
    expect(f.wrapper.text()).toContain('引用范围')
  })

  it.each([
    {mapping: {target_definition_id: 'D1', target_definition_code: 'prior'}},
    {mapping: {target_definition_id: 'other', target_definition_code: 'cost'}},
  ])('删除前按定义键或编码任一命中即保护映射 $mapping', async ({mapping}) => {
    const entry = directoryDeleteCases[0]
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    const confirm = await directoryDeleteConfirmation(f, entry)
    f.http.records[entry.ref] = [{id: 'M1', ...mapping}]
    confirm.click()
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.wrapper.text()).toContain('该维度已被来源映射引用')
  })

  it('删除前拒绝原查询已刷新后沿用上个窗口的确认', async () => {
    const entry = directoryDeleteCases[0]
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    const confirm = await directoryDeleteConfirmation(f, entry)
    expect(confirm.closest('.el-message-box')?.textContent).toContain('成本（cost） 第 7 版')
    await f.dataSet.getView(entry.table)!.refresh()
    const start = f.http.reads.length
    confirm.click()
    await flushPromises()
    expect(f.http.reads).toHaveLength(start)
    expect(f.http.saves).toHaveLength(0)
    expect(f.wrapper.text()).toContain('原查询')
  })

  it('删除前取消不派发核验和保存', async () => {
    const entry = directoryDeleteCases[0]
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    const start = f.http.reads.length
    const confirm = await directoryDeleteConfirmation(f, entry)
    const cancel = confirm.closest('.el-message-box__btns')?.querySelector<HTMLButtonElement>('button')
    expect(cancel?.textContent?.trim()).toBe('取消')
    cancel?.click()
    await flushPromises()
    expect(f.http.reads).toHaveLength(start)
    expect(f.http.saves).toHaveLength(0)
    expect(f.instance.isDirty).toBe(false)
  })

  it('删除前重核先查完的映射范围，不将缺少编码分支的结果沿用到提交', async () => {
    const entry = directoryDeleteCases[0]
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    const ref = f.dataSet.getView(entry.ref, 'byDefinition')!
    const confirm = await directoryDeleteConfirmation(f, entry)
    f.http.beforeDefinitionRead = async table => {
      if (table === 'Bil_Dimension_Rule_Result') {
        ref.filterExpression = {field: 'target_definition_id', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'definitionId'}}
      }
    }
    confirm.click()
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.wrapper.text()).toContain('范围')
  })

  it('删除前拒绝末次原键查询已不可读的定义版本', async () => {
    const entry = directoryDeleteCases[0]
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    const confirm = await directoryDeleteConfirmation(f, entry)
    f.http.hiddenFields[entry.table] = ['version_no']
    confirm.click()
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.wrapper.text()).not.toContain('删除成功')
  })

  it('删除前复核同版停用历史定义，按原许可只提交一次并由独立实例重开', async () => {
    const entry = directoryDeleteCases[0]
    const row = {...entry.row, status: false, effective_to: '2000-01-01'}
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [row]}})
    const confirm = await directoryDeleteConfirmation(f, entry)
    confirm.click()
    await flushPromises()
    expect(f.http.saves, f.wrapper.text()).toHaveLength(1)
    expect(f.wrapper.text()).toContain('删除成功')
    const reopened = await createDimensionRuntime('R1', true, false)
    runtimes.push(reopened.runtime)
    reopened.http.records = structuredClone(f.http.records)
    const directory = reopened.dataSet.getView(entry.table)!
    await directory.refresh()
    expect(directory.isCompleteResult(0)).toBe(true)
    expect(reopened.http.saves).toHaveLength(0)
  })

  it.each(directoryDeleteCases)('$tab blocks deletion when the reference response claims missing rows', async entry => {
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    f.http.beforeDefinitionRead = async table => {
      if (table !== entry.ref) return
      const release = f.http.interceptors.response.use({onResponse: response => {
        release()
        const envelope = response.data
        const result = isRecord(envelope) ? envelope['Result'] : undefined
        const page = isRecord(result) ? result['data'] : undefined
        if (!isRecord(page)) throw Error('缺少引用回包')
        page['Count'] = 1
        return response
      }})
    }
    const confirm = await directoryDeleteConfirmation(f, entry)
    confirm.click()
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.wrapper.text()).toContain('无法确认原目录引用')
  })

  it.each(directoryDeleteCases)('$tab rechecks references created while confirmation is open', async entry => {
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    const confirm = await directoryDeleteConfirmation(f, entry)
    f.http.records[entry.ref] = [{...entry.reference}]
    confirm.click()
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.wrapper.text()).toContain('不能删除')
  })

  it.each(directoryDeleteCases)('$tab blocks deletion when the original directory code has changed', async entry => {
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    const confirm = await directoryDeleteConfirmation(f, entry)
    f.http.records[entry.table] = [{...entry.row, [entry.code]: 'new-directory-code'}]
    confirm.click()
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.wrapper.text()).toContain('原目录编码已变化')
  })

  it.each(directoryDeleteCases)('$tab honors the current original-record deletion decision', async entry => {
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    const confirm = await directoryDeleteConfirmation(f, entry)
    f.http.denyDelete.add(entry.table)
    confirm.click()
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.wrapper.text()).toContain('当前原目录记录不允许删除')
  })

  it.each(directoryDeleteCases)('$tab retains read-only retry until the original record is absent', async entry => {
    const f = await open({tab: entry.tab, prepare: fixture => {fixture.http.records[entry.table] = [{...entry.row}]}})
    f.http.beforeDefinitionRead = async table => {
      if (table === entry.table && f.http.saves.length === 1) f.http.records[entry.table] = [{...entry.row}]
    }
    const confirm = await directoryDeleteConfirmation(f, entry)
    confirm.click()
    await flushPromises()
    expect(f.http.saves).toHaveLength(1)
    expect(f.wrapper.text()).toContain('删除已确认，但目录回读失败')
    expect(f.wrapper.text()).not.toContain('删除成功')
    expect(f.instance.isDirty).toBe(true)
    delete f.http.beforeDefinitionRead
    f.http.records[entry.table] = []
    await f.click('重试目录删除回读')
    expect(f.http.saves).toHaveLength(1)
    expect(f.wrapper.text()).toContain('删除成功')
    expect(f.http.reads.filter(read => read.table === entry.table).map(read => read.data)).toContainEqual(expect.objectContaining({
      Table: [expect.objectContaining({Filter: expect.objectContaining({Field: entry.key})})],
      PageParam: {index: 1, size: 1},
    }))
  })

  it.each(directoryDeleteCases.flatMap(entry => (['withdrawn', 'unknown'] as const).map(outcome => ({entry, outcome}))))(
    '$entry.tab separates deletion dispatch and receipt ($outcome)', async ({entry, outcome}) => {
    const {table, tab, id} = entry
    const f=await open({tab,prepare:fixture=>{fixture.http.records[table]=[{...entry.row}]}}),view=f.dataSet.getView(table)!
    const begin = async () => {
      const confirm = await directoryDeleteConfirmation(f, entry)
      confirm.click()
      await flushPromises()
    }
    if(outcome==='withdrawn'){
      const original=f.dataSet.saveChanges.bind(f.dataSet)
      vi.spyOn(f.dataSet,'saveChanges').mockImplementationOnce(options=>{view.discardPendingChanges([id]);return original(options)})
      await begin()
      expect(f.http.saves).toEqual([])
      expect(f.wrapper.text()).not.toContain('删除成功')
      expect(f.wrapper.text()).toContain('原记录没有已确认的保存回执')
      return
    }
    f.http.failAfterWrite=true
    await begin()
    expect(view.hasUnconfirmedSave,f.wrapper.text()).toBe(true)
    expect(f.instance.isDirty).toBe(true)
    f.http.beforeDefinitionRead=async name=>{
      if(name!==table)return
      delete f.http.beforeDefinitionRead
      f.http.beforeDefinitionRead=async next=>{if(next===table)throw new Error('目录暂不可读')}
    }
    const save=vi.spyOn(f.dataSet,'saveChanges')
    await f.click('核验目录删除结果')
    expect(save).not.toHaveBeenCalled()
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(f.wrapper.text()).toContain('删除已确认，但目录回读失败')
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.records[table]?.some(row=>(row['id']??row['rowid'])===id)).toBe(false)
    delete f.http.beforeDefinitionRead
    await f.click('重试目录删除回读')
    expect(f.http.saves).toHaveLength(1)
    expect(f.wrapper.text()).toContain('删除成功')
  })
  it('实际标准表行按钮传递原生行并打开事件锚点所属应用节点', async () => {
    vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
    const f = await open({realRender: true, preload: false, tab: '事件合同', prepare: fixture => {
      fixture.http.records['Bil_Dimension_Source_Binding'] = [
        {id: 'A', binding_code: '事件锚点', event_code: 'expense', source_application_id: 'APP-B', source_node_id: 'SAME-NODE'},
      ]
    }})
    f.events.setCurrentRowById('EVENT1')
    const eventBindings = f.dataSet.getView('Bil_Dimension_Source_Binding', 'byEvent')
    await vi.waitFor(() => expect(eventBindings?.rows).toHaveLength(1))
    const push = vi.spyOn(f.router, 'push').mockResolvedValue(undefined)
    const button = f.wrapper.findAll('button').find(item => item.text().includes('打开节点'))
    if (!button) throw new Error(`标准行按钮缺失；来源明细=${eventBindings?.rows.length}`)
    await button.trigger('click')
    await flushPromises()
    expect(push).toHaveBeenCalledWith({
      path: '/apps/APP-B/features/application/application-function-management/ui/application-function-page',
      query: {__sparkNavigationId: '7AB874097A1E8711A42FD845939A6E05', nodeId: 'SAME-NODE', blueprintTab: 'dataSpace'},
    })
    expect(f.http.saves).toHaveLength(0)
  })
  it.each(['hidden', 'missing', 'copy', 'stale', 'path'] as const)('来源身份%s时不派发导航', async kind => {
    const f = await open({preload: false, tab: '来源锚点', prepare: fixture => {
      if (kind === 'hidden') fixture.http.hiddenFields['Bil_Dimension_Source_Binding'] = ['source_application_id']
      fixture.http.records['Bil_Dimension_Source_Binding'] = [
        {id: 'A', source_application_id: kind === 'path' ? 'APP/OTHER' : 'APP-A', source_node_id: kind === 'missing' ? '' : 'NODE-A'},
      ]
    }})
    const table = f.wrapper.findAllComponents(RendererTable).find(item => item.props('dataViewKey') === keys.binding)
    const original = f.bindings.rows[0]
    const action = table?.props('actions')?.children?.find(item => typeof item === 'object' && item !== null && item.props?.['label'] === '打开节点')
    if (!original || !action || typeof action !== 'object' || typeof action.props?.['onClick'] !== 'function') throw new Error('来源节点入口缺失')
    if (kind === 'stale') await f.bindings.refresh()
    const push = vi.spyOn(f.router, 'push').mockResolvedValue(undefined)
    action.props['onClick'](kind === 'copy' ? {...original} : original)
    await flushPromises()
    expect(push).not.toHaveBeenCalled()
    expect(f.wrapper.text()).toContain('打开来源节点失败')
    expect(f.http.saves).toHaveLength(0)
  })
  it('来源锚点按原查询的应用与节点进入正式蓝图数据空间', async () => {
    const f = await open({preload: false, tab: '来源锚点', prepare: fixture => {
      fixture.http.records['Bil_Dimension_Source_Binding'] = [
        {id: 'A', binding_code: '锚点', source_application_id: 'APP-A', source_node_id: 'NODE-A'},
      ]
    }})
    const table = f.wrapper.findAllComponents(RendererTable).find(item => item.props('dataViewKey') === keys.binding)
    const row = f.bindings.rows[0]
    const action = table?.props('actions')?.children?.find(item => typeof item === 'object' && item !== null && item.props?.['label'] === '打开节点')
    if (!row || !action || typeof action !== 'object' || typeof action.props?.['onClick'] !== 'function') throw new Error('来源节点入口缺失')
    const push = vi.spyOn(f.router, 'push').mockResolvedValue(undefined)
    action.props['onClick'](row)
    await flushPromises()
    expect(push).toHaveBeenCalledWith({
      path: '/apps/APP-A/features/application/application-function-management/ui/application-function-page',
      query: {__sparkNavigationId: '7AB874097A1E8711A42FD845939A6E05', nodeId: 'NODE-A', blueprintTab: 'dataSpace'},
    })
    expect(f.http.saves).toHaveLength(0)
    push.mockClear()
    await f.bindings.refresh()
    action.props['onClick'](row)
    await flushPromises()
    expect(push).not.toHaveBeenCalled()
  })

  it('新规则和结果在一个编辑器提交，草稿期间阻止路由切换', async () => {
    const f = await open()
    await f.click('新增规则')
    await vi.waitFor(() => expect(f.instance.isDirty).toBe(true))
    await f.router.push('/clean')
    expect(f.router.currentRoute.value.path).toBe('/dimension')
    const id = [...f.rule.dirtyTracking.pendingCreateIds][0]
    if (id === undefined) throw new Error('缺少新增规则身份')
    f.rule.updateEditingValue(id, 'rule_code', 'page-rule')
    f.rule.updateEditingValue(id, 'rule_name', '页面规则')
    f.rule.updateEditingValue(id, 'event_code', 'expense')
    await f.click('添加结果')
    const result = f.result.rows[0], resultId = result && f.result.getPkKey(result)
    if (resultId === undefined) throw new Error('缺少新增结果身份')
    f.result.updateEditingValue(resultId, 'dim_category', 'finance')
    f.result.updateEditingValue(resultId, 'dim_code', 'cost')
    f.result.updateEditingValue(resultId, 'value_expr', 'item.code')
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.instance.isDirty).toBe(false))
    expect(f.http.records['Bil_Dimension_Rule']).toMatchObject([{rowid: id, rule_code: 'page-rule', biz_category: 'finance'}])
    expect(f.http.records['Bil_Dimension_Rule_Result']).toMatchObject([{rowid: resultId, rule_id: String(id)}])
    expect(f.http.saves).toHaveLength(2)
    await f.router.push('/clean')
    expect(f.router.currentRoute.value.path).toBe('/clean')
  })

  it('规则治理保留固定编码草稿，补入唯一有效定义后保存并在独立实例重开', async () => {
    const f = await open({preload: false})
    await f.click('新增规则')
    const id = [...f.rule.dirtyTracking.pendingCreateIds][0]
    if (id === undefined) throw Error('缺少规则身份')
    f.rule.updateEditingValue(id, 'rule_code', 'approved')
    f.rule.updateEditingValue(id, 'rule_name', '正式启用')
    f.rule.updateEditingValue(id, 'event_code', 'expense')
    f.rule.updateEditingValue(id, 'status', true)
    await f.click('添加结果')
    const resultId = f.result.getPkKey(f.result.rows[0]!)!
    f.result.updateEditingValue(resultId, 'dim_category', 'finance')
    f.result.updateEditingValue(resultId, 'dim_code', 'cost')
    f.result.updateEditingValue(resultId, 'value_expr', 'item.code')
    f.http.records['Bil_Dimension_Source_Binding'] = [{id: 'B', binding_code: 'cost', source_application_id: 'APP',
      source_node_id: 'NODE', source_kind: 'data-model', source_model_id: 'MODEL', source_model_meta_name: 'Expense',
      source_contract_id: null, event_code: 'expense', payload_version: 1, binding_version: 1,
      effective_from: null, effective_to: null, status: 1}]
    f.http.records['Bil_Dimension_Definition'] = []
    await f.click('保存规则')
    expect(f.http.saves).toHaveLength(0)
    expect(document.querySelector('.rule-editor [role=alert]')?.textContent).toContain('固定维度')
    expect(f.instance.isDirty).toBe(true)
    f.http.records['Bil_Dimension_Definition'] = [validRuleDefinition()]
    const source = f.http.records['Bil_Dimension_Source_Binding']![0]!
    source['payload_version'] = '1e0'
    await f.click('保存规则')
    expect(f.http.saves).toHaveLength(0)
    expect(document.querySelector('.rule-editor [role=alert]')?.textContent).toContain('来源锚点')
    expect(f.instance.isDirty).toBe(true)
    source['payload_version'] = 1
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.instance.isDirty).toBe(false))
    expect(f.http.saves).toHaveLength(2)
    const reopened = await createDimensionRuntime(String(id), true, false)
    runtimes.push(reopened.runtime)
    reopened.http.records = structuredClone(f.http.records)
    await Promise.all([reopened.rule.refresh(), reopened.result.refresh()])
    expect(reopened.rule.rows).toMatchObject([{rowid: id, status: true, event_code: 'expense'}])
    expect(reopened.result.rows).toMatchObject([{rowid: resultId, rule_id: String(id), dim_code_type: 'CONST', dim_code: 'cost'}])
    expect(reopened.http.saves).toHaveLength(0)
  })

  it('取消新规则时不留下规则或子项草稿', async () => {
    const f = await open()
    await f.click('新增规则')
    await f.click('添加结果')
    await f.click('取消')
    expect(f.rule.rows).toHaveLength(0)
    expect(f.result.rows).toHaveLength(0)
    expect(f.http.saves).toHaveLength(0)
    expect(f.instance.isDirty).toBe(false)
  })


  async function beginRuleDeletion(f: Awaited<ReturnType<typeof open>>, beforeConfirm?: () => Promise<void>) {
    const table = f.wrapper.findAllComponents(RendererTable).find(item => item.props('dataViewKey') === keys.rule)
    const row = f.rule.rows.find(item => item['rowid'] === 'R1')
    const action = table?.props('actions')?.children?.find(item =>
      typeof item === 'object' && item !== null && item.props?.['label'] === '删除')
    if (!row || !action || typeof action !== 'object' || typeof action.props?.['onClick'] !== 'function') {
      throw new Error('缺少 R1 原删除入口')
    }
    action.props['onClick'](row)
    await flushPromises()
    const confirm = Array.from(document.querySelectorAll<HTMLButtonElement>('.el-message-box__btns button')).reverse()
      .find(button => button.textContent?.trim() === '确定')
    if (!confirm) throw new Error('缺少删除确认按钮')
    await beforeConfirm?.()
    confirm.click()
    await flushPromises()
  }

  it('规则同键重查后旧确认不能删除新目标', async () => {
    const f = await open({existing: true})
    await beginRuleDeletion(f, async () => {
      f.http.records['Bil_Dimension_Rule']![0]!['rule_name'] = '替代规则'
      await f.rule.refresh()
    })
    expect(f.http.saves).toHaveLength(0)
    expect(f.rule.rows[0]?.['rule_name']).toBe('替代规则')
    expect(f.instance.isDirty).toBe(false)
  })

  it('allows original child receipt with another rule draft', async () => {
    const f = await open({existing: true, prepare: fixture => {
      const records = fixture.http.records['Bil_Dimension_Rule']!
      records.push({...records[0], rowid: 'R2', rule_code: 'second', rule_name: '另一个规则'})
    }})
    await f.rule.refresh()
    f.http.failAfterWrite = true
    await beginRuleDeletion(f)
    await vi.waitFor(() => expect(f.condition.hasUnconfirmedSave).toBe(true))
    f.rule.updateEditingValue('R2', 'rule_name', '后来修改')
    await f.click('核验原删除结果')
    expect(f.wrapper.text()).toContain('原删除阶段已确认')
    expect(f.condition.hasUnconfirmedSave).toBe(false)
    expect(f.result.hasUnconfirmedSave).toBe(false)
    expect(f.rule.getEditingRow('R2')?.['rule_name']).toBe('后来修改')
    expect(f.rule.dirtyTracking.isPendingDelete('R1')).toBe(true)
    expect(f.http.records['Bil_Dimension_Rule']?.map(row => row['rowid'])).toEqual(['R1', 'R2'])
    expect(f.http.saves).toHaveLength(2)
  })

  it('requires a fresh deletion readback when its own read was replaced', async () => {
    const f = await open({existing: true})
    let release!: () => void
    let waiting = false
    const gate = new Promise<void>(done => {release = done})
    f.http.beforeDefinitionRead = async table => {
      if (table !== 'Bil_Dimension_Rule_Condition' || f.http.saves.length !== 3 || waiting) return
      waiting = true
      await gate
    }
    try {
      await beginRuleDeletion(f)
      await vi.waitFor(() => expect(waiting).toBe(true))
      expect(f.http.saves).toHaveLength(3)
      await f.condition.refresh()
      expect(f.condition.requestState).toBe(RequestState.Loaded)
      release()
      await vi.waitFor(() => expect(f.wrapper.text()).toContain('删除已提交，但回读失败'))
      expect(f.wrapper.text()).not.toContain('规则已删除并回读确认')
      delete f.http.beforeDefinitionRead
      await f.click('重试删除回读')
      expect(f.wrapper.text()).toContain('规则已删除并回读确认')
      expect(f.http.saves).toHaveLength(3)
      expect(f.http.records['Bil_Dimension_Rule']).toHaveLength(0)
      expect(f.http.records['Bil_Dimension_Rule_Condition']).toHaveLength(0)
      expect(f.http.records['Bil_Dimension_Rule_Result']).toHaveLength(0)
    } finally {
      release()
      delete f.http.beforeDefinitionRead
    }
  })

  it('删除回执中断后页面保留核验入口并阻止离开', async () => {
    const f = await open({existing: true})
    const table = f.wrapper.findAllComponents(RendererTable).find(item => item.props('dataViewKey') === keys.rule)
    const row = f.rule.rows[0]
    if (!table || !row) throw new Error('规则表或记录缺失')
    const actions = table.props('actions')
    const action = actions?.children?.find(item => typeof item === 'object' && item !== null && item.props?.['label'] === '删除')
    if (!action || typeof action !== 'object' || typeof action.props?.['onClick'] !== 'function') throw new Error('规则删除入口缺失')
    f.http.failAfterWrite = true
    action.props['onClick'](row)
    await flushPromises()
    const confirm = Array.from(document.querySelectorAll<HTMLButtonElement>('.el-message-box__btns button')).reverse()
      .find(button => button.textContent?.trim() === '确定')
    if (!confirm) throw new Error('删除确认按钮缺失')
    confirm.click()
    await flushPromises()
    await vi.waitFor(() => expect(f.condition.hasUnconfirmedSave).toBe(true))
    expect(f.instance.isDirty).toBe(true)
    await f.router.push('/clean')
    expect(f.router.currentRoute.value.path).toBe('/dimension')
    await f.click('核验原删除结果')
    expect(f.http.saves).toHaveLength(2)
    expect(f.http.records['Bil_Dimension_Rule']).toHaveLength(1)
    expect(f.wrapper.text()).toContain('原删除阶段已确认')
    expect(f.wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '继续删除规则')).toBe(true)
    expect(f.instance.isDirty).toBe(true)
    expect(f.condition.hasUnconfirmedSave).toBe(false)
    expect(f.result.hasUnconfirmedSave).toBe(false)
    await f.router.push('/clean')
    expect(f.router.currentRoute.value.path).toBe('/dimension')
    expect(f.http.records['Bil_Dimension_Rule_Condition']).toHaveLength(0)
    expect(f.http.records['Bil_Dimension_Rule_Result']).toHaveLength(0)
    expect(f.http.saves).toHaveLength(2)
  })
})
  it('来源节点导航取消保留原行且不写数据', async () => {
    const f = await open({preload: false, tab: '来源锚点', prepare: fixture => {
      fixture.http.records['Bil_Dimension_Source_Binding'] = [
        {id: 'A', binding_code: '锚点', source_application_id: 'APP-A', source_node_id: 'NODE-A'},
      ]
    }})
    const original = f.bindings.rows[0]
    vi.spyOn(f.router, 'push').mockRejectedValue(new Error('导航取消'))
    const table = f.wrapper.findAllComponents(RendererTable).find(item => item.props('dataViewKey') === keys.binding)
    const action = table?.props('actions')?.children?.find(item => typeof item === 'object' && item !== null && item.props?.['label'] === '打开节点')
    if (!original || !action || typeof action !== 'object' || typeof action.props?.['onClick'] !== 'function') throw new Error('来源节点入口缺失')
    action.props['onClick'](original)
    await flushPromises()
    expect(f.wrapper.text()).toContain('导航取消')
    expect(f.bindings.rows[0]).toBe(original)
    expect(f.http.saves).toHaveLength(0)
    expect(f.router.currentRoute.value.path).toBe('/dimension')
  })

describe('维度工作区查询与主从身份', () => {
  it('首开只读来源锚点，访问工作区才加载所需视图', async () => {
    const f = await open({preload: false, tab: '来源锚点'})
    expect(f.http.reads.map(item => item.table)).toEqual(['Bil_Dimension_Source_Binding'])
    await f.switchTab('规则治理')
    expect(f.http.reads.map(item => item.table)).toEqual(expect.arrayContaining([
      'Bil_Dimension_Rule_Template', 'Bil_Dimension_Rule',
    ]))
    for (const name of ['Bil_Dimension_Definition', 'Bil_Dimension_Dict_Type', 'Bil_Dimension_Biz_Category']) {
      expect(f.http.reads.map(item => item.table)).not.toContain(name)
    }
    await f.click('刷新')
    for (const name of ['Bil_Dimension_Definition', 'Bil_Dimension_Dict_Type', 'Bil_Dimension_Biz_Category']) {
      expect(f.http.reads.map(item => item.table)).not.toContain(name)
    }
    await f.switchTab('业务分类')
    expect(f.http.reads.map(item => item.table)).toContain('Bil_Dimension_Biz_Category')
  })

  it.each([false, true])('连续选择来源锚点时，迟到的旧查询不能覆盖当前明细（旧请求失败：%s）', async lateFailure => {
    const f = await open({tab: '来源锚点'})
    f.http.records['Bil_Dimension_Source_Binding'] = [
      {id: 'A', binding_code: '锚点甲', event_code: 'first'},
      {id: 'B', binding_code: '锚点乙', event_code: 'second'},
    ]
    f.http.records['Bil_Dimension_Source_Mapping'] = [
      {id: 'MA', binding_id: 'A', source_field_name: '甲字段'},
      {id: 'MB', binding_id: 'B', source_field_name: '乙字段'},
    ]
    await f.bindings.refresh()
    let release = () => {}
    const first = new Promise<void>(resolve => {release = resolve})
    let reads = 0
    f.http.beforeDefinitionRead = async name => {
      if (name === 'Bil_Dimension_Source_Mapping' && ++reads === 1) {
        await first
        if (lateFailure) throw new Error('旧来源请求失败')
      }
    }
    expect(f.bindings.setCurrentRowById('A')).toBe(true)
    await vi.waitFor(() => expect(reads).toBe(1))
    expect(f.bindings.setCurrentRowById('B')).toBe(true)
    const mapping = f.dataSet.getView('Bil_Dimension_Source_Mapping', 'byBinding')
    if (!mapping) throw new Error('来源映射视图缺失')
    await vi.waitFor(() => expect(mapping.rows.map(row => row['id'])).toEqual(['MB']))
    release()
    await flushPromises()
    expect(mapping.rows.map(row => row['id'])).toEqual(['MB'])
    expect(mapping.requestState).toBe(RequestState.Loaded)
    expect(f.bindings.currentRow?.['id']).toBe('B')
    expect(f.wrapper.text()).toContain('映射明细：锚点乙')
    expect(f.wrapper.text()).not.toContain('旧来源请求失败')
  })

  it('其他工作区查询失败不阻塞来源锚点，显式刷新后可恢复', async () => {
    let fail = true
    const f = await open({preload: false, tab: '来源锚点', prepare: fixture => {
      fixture.http.beforeDefinitionRead = async name => {
        if (name === 'Bil_Dimension_Biz_Category' && fail) throw new Error('分类查询失败')
      }
    }})
    expect(f.bindings.requestState).toBe(RequestState.Loaded)
    expect(f.wrapper.text()).toContain('维度中心')
    await f.switchTab('业务分类')
    const category = f.dataSet.getView('Bil_Dimension_Biz_Category')
    if (!category) throw new Error('业务分类视图缺失')
    await vi.waitFor(() => expect(category.requestState).toBe(RequestState.Failed))
    expect(f.wrapper.text()).toContain('分类查询失败')
    expect(f.bindings.requestState).toBe(RequestState.Loaded)
    fail = false
    await f.click('刷新')
    expect(category.requestState).toBe(RequestState.Loaded)
    expect(f.http.reads.map(item => item.table)).not.toContain('Bil_Dimension_Definition')
  })

  it('事件与字典明细分别跟随各自正式视图的当前值，清空选择不留旧结果', async () => {
    const f = await open({preload: false, tab: '来源锚点', prepare: fixture => {
      fixture.http.records['Bil_Dimension_Rule_Template'] = [
        {rowid: 'E1', event_code: 'expense', template_name: '费用'},
        {rowid: 'E2', event_code: 'invoice', template_name: '发票'},
      ]
      fixture.http.records['Bil_Dimension_Source_Binding'] = [
        {id: 'A', binding_code: '甲', event_code: 'expense'},
        {id: 'B', binding_code: '乙', event_code: 'invoice'},
      ]
      fixture.http.records['Bil_Dimension_Dict_Type'] = [
        {rowid: 'D1', dict_type_code: 'country', dict_type_name: '国家'},
        {rowid: 'D2', dict_type_code: 'currency', dict_type_name: '币种'},
      ]
      fixture.http.records['Bil_Dimension_Dict_Item'] = [
        {rowid: 'I1', dict_type_code: 'country', item_code: 'CN'},
        {rowid: 'I2', dict_type_code: 'currency', item_code: 'CNY'},
      ]
    }})
    await f.switchTab('事件合同')
    const eventBindings = f.dataSet.getView('Bil_Dimension_Source_Binding', 'byEvent')
    const types = f.dataSet.getView('Bil_Dimension_Dict_Type')
    const items = f.dataSet.getView('Bil_Dimension_Dict_Item', 'byType')
    if (!eventBindings || !types || !items) throw new Error('事件或字典视图缺失')
    expect(f.events.setCurrentRowById('E1')).toBe(true)
    await vi.waitFor(() => expect(eventBindings.rows.map(row => row['id'])).toEqual(['A']))
    expect(f.wrapper.text()).toContain('蓝图锚点：expense')
    expect(f.events.setCurrentRowById('E2')).toBe(true)
    await vi.waitFor(() => expect(eventBindings.rows.map(row => row['id'])).toEqual(['B']))
    f.events.setCurrentRowById(null)
    await vi.waitFor(() => expect(eventBindings.rows).toHaveLength(0))
    expect(f.wrapper.text()).not.toContain('蓝图锚点：')
    await f.switchTab('已有映射')
    expect(types.setCurrentRowById('D1')).toBe(true)
    await vi.waitFor(() => expect(items.rows.map(row => row['rowid'])).toEqual(['I1']))
    expect(f.wrapper.text()).toContain('字典项：country')
    expect(types.setCurrentRowById('D2')).toBe(true)
    await vi.waitFor(() => expect(items.rows.map(row => row['rowid'])).toEqual(['I2']))
    types.setCurrentRowById(null)
    await vi.waitFor(() => expect(items.rows).toHaveLength(0))
    expect(f.wrapper.text()).not.toContain('字典项：')
  })

  it('切换明细失败时不展示上一来源的数据，可对当前来源重试', async () => {
    const f = await open({preload: false, tab: '来源锚点', prepare: fixture => {
      fixture.http.records['Bil_Dimension_Source_Binding'] = [
        {id: 'A', binding_code: '锚点甲'}, {id: 'B', binding_code: '锚点乙'},
      ]
      fixture.http.records['Bil_Dimension_Source_Mapping'] = [
        {id: 'MA', binding_id: 'A'}, {id: 'MB', binding_id: 'B'},
      ]
    }})
    const mapping = f.dataSet.getView('Bil_Dimension_Source_Mapping', 'byBinding')
    if (!mapping) throw new Error('来源映射视图缺失')
    f.bindings.setCurrentRowById('A')
    await vi.waitFor(() => expect(mapping.rows.map(row => row['id'])).toEqual(['MA']))
    let fail = true
    f.http.beforeDefinitionRead = async name => {
      if (name === 'Bil_Dimension_Source_Mapping' && fail) throw new Error('映射查询失败')
    }
    f.bindings.setCurrentRowById('B')
    await vi.waitFor(() => expect(mapping.requestState).toBe(RequestState.Failed))
    expect(mapping.rows).toHaveLength(0)
    expect(f.wrapper.text()).toContain('映射明细：锚点乙')
    expect(f.wrapper.text()).toContain('映射查询失败')
    fail = false
    await f.click('重试明细')
    await vi.waitFor(() => expect(mapping.rows.map(row => row['id'])).toEqual(['MB']))
    expect(f.http.saves).toHaveLength(0)
  })

  it('来源身份不可读时级联明确失败，不使用受限字段查询', async () => {
    const f = await open({preload: false, tab: '来源锚点', prepare: fixture => {
      fixture.http.hiddenFields['Bil_Dimension_Source_Binding'] = ['id']
      fixture.http.records['Bil_Dimension_Source_Binding'] = [{id: 'A', binding_code: '锚点甲'}]
    }})
    f.bindings.setCurrentRowById('A')
    const mapping = f.dataSet.getView('Bil_Dimension_Source_Mapping', 'byBinding')
    if (!mapping) throw new Error('来源映射视图缺失')
    await vi.waitFor(() => expect(mapping.requestState).toBe(RequestState.Failed))
    expect(f.wrapper.text()).toContain('字段不可读')
    expect(f.http.reads.map(item => item.table)).not.toContain('Bil_Dimension_Source_Mapping')
  })
})

describe('已有映射的只读父链', () => {
  const type = 'Bil_Dimension_Dict_Type', item = 'Bil_Dimension_Dict_Item'
  async function loaded(realRender = false) {
    const f = await open({tab: '已有映射', realRender, preload: false, prepare: ({http}) => {
      http.records[type] = [{rowid: 'T1', dict_type_code: 'area'}, {rowid: 'T2', dict_type_code: 'unit'}]
      http.records[item] = [
        {rowid: 'I1', dict_type_code: 'area', item_code: 'city', parent_code: 'region'},
        {rowid: 'I2', dict_type_code: 'area', item_code: 'region', parent_code: 'country'},
        {rowid: 'I3', dict_type_code: 'area', item_code: 'country', parent_code: null},
        {rowid: 'I4', dict_type_code: 'unit', item_code: 'city', parent_code: 'city'},
      ]
    }})
    const types = f.dataSet.getView(type)!, items = f.dataSet.getView(item, 'byType')!
    expect(types.setCurrentRowById('T1')).toBe(true)
    await vi.waitFor(() => expect(items.rows).toHaveLength(3))
    await flushPromises()
    return {...f, types, items}
  }

  it('点击真实明细行读取当前父链，切类型即撤旧链，重新进入按新结果检查', async () => {
    const f = await loaded(true)
    expect(f.wrapper.text()).toContain('父项编码')
    expect(f.items.currentRow).toBeNull()
    const child = f.wrapper.findAll('.el-table__row').find(row => row.text().includes('city'))
    if (!child) throw Error('没有字典项行')
    await child.trigger('click')
    await flushPromises()
    expect(f.wrapper.text()).toContain('country → region → city')
    expect(f.http.reads.filter(read => read.table === item)).toHaveLength(1)
    f.types.setCurrentRowById('T2')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('循环'))
    expect(f.wrapper.text()).not.toContain('country →')
    f.types.setCurrentRowById(null)
    await flushPromises()
    expect(f.wrapper.text()).not.toContain('循环')
    expect(f.http.saves).toEqual([])
    await f.router.push('/clean')
    const fresh = await loaded()
    expect(fresh.wrapper.text()).not.toContain('循环')
    fresh.items.setCurrentRowById('I2')
    await flushPromises()
    expect(fresh.wrapper.text()).toContain('country → region')
    expect(fresh.http.saves).toEqual([])
  })

  it('切换后迟到的循环不能覆盖新选择，查询失败后仅重读明细', async () => {
    const f = await loaded()
    f.items.setCurrentRowById('I1')
    await flushPromises()
    expect(f.wrapper.text()).toContain('country → region → city')
    let release = () => {}
    const pending = new Promise<void>(resolve => {release = resolve})
    let calls = 0
    f.http.beforeDefinitionRead = async name => {
      if (name !== item) return
      if (++calls === 1) await pending
      else if (calls === 2) throw Error('本次字典项读取失败')
    }
    f.types.setCurrentRowById('T2')
    await vi.waitFor(() => expect(calls).toBe(1))
    expect(f.wrapper.text()).not.toContain('country →')
    f.types.setCurrentRowById('T1')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('本次字典项读取失败'))
    const reads = f.http.reads.length
    await f.click('重试明细')
    await vi.waitFor(() => expect(f.items.rows).toHaveLength(3))
    f.items.setCurrentRowById('I1')
    release()
    await flushPromises()
    expect(f.wrapper.text()).toContain('country → region → city')
    expect(f.wrapper.text()).not.toContain('循环')
    expect(f.http.reads.slice(reads).map(read => read.table)).toEqual([item])
    expect(f.http.saves).toEqual([])
  })

  it('两个类型同码时不混用明细，隐藏类型时不展示旧类型和父链', async () => {
    const f = await loaded()
    f.http.records[type]!.push({rowid: 'T3', dict_type_code: 'area'})
    await f.types.refresh()
    f.types.setCurrentRowById('T1')
    await flushPromises()
    expect(f.wrapper.text()).toContain('字典类型编码不唯一')
    expect(f.wrapper.text()).not.toContain('字典项：area')
    f.http.hiddenFields[type] = ['dict_type_code']
    await f.types.refresh()
    f.types.setCurrentRowById('T1')
    await flushPromises()
    expect(f.wrapper.text()).toContain('字典类型不可读')
    expect(f.wrapper.text()).not.toContain('字典项：area')
    expect(f.http.saves).toEqual([])
  })

  it('隐藏或脱敏父项不能当作顶层，原查询重读恢复，另一类型同码不补缺项', async () => {
    const f = await loaded()
    for (const permissions of [f.http.hiddenFields, f.http.maskedFields]) {
      permissions[item] = ['parent_code']
      await f.items.refresh()
      f.items.setCurrentRowById('I1')
      await flushPromises()
      expect(f.wrapper.text()).toContain('无法核对层级')
      expect(f.wrapper.text()).not.toContain('country →')
      permissions[item] = []
    }
    f.http.records[item] = f.http.records[item]!.filter(row => row['rowid'] !== 'I2')
    await f.items.refresh()
    await flushPromises()
    expect(f.wrapper.text()).toContain('可读范围内无法定位')
    expect(f.http.saves).toEqual([])
  })
})
