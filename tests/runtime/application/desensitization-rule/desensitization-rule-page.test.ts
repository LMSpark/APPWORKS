import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus from 'element-plus'
import {PageRuntime, PageTool, ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {delayOriginalSaveReceipt} from '../enterprise-regist-manager/original-save-receipt.fixture'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {FieldSelect, RendererButton, RendererDialog, RendererForm, RendererTable, Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {createDynamicRouter} from '../../../../packages/spark-app/src/router/dynamic'
import {ApiBackend} from '../../page/api-provider/api-provider.fixture'
import {buildFormalModels} from '../../page/structured-config/catalog/structured-config-catalog.fixture'
import {provideTestPageService} from '../../../support/helpers/page-service-host'
import pagedata from '../../../../config/pages/governance/desensitization-rule/pagedata.json?raw'
import rule from '@/views/features/governance/desensitization-rule/ui/tool/rule.json?raw'
import script from '@/views/features/governance/desensitization-rule/ui/tool/script.js?raw'
import style from '@/views/features/governance/desensitization-rule/ui/tool/style.css?raw'
import {buildRuleSample} from '@/views/features/governance/desensitization-rule/ui/desensitization-rule-sample'

const scenario = '3A45C53F29C2C005FF21AA06B2BCA133'
const state: {runtime: PageRuntime | undefined} = vi.hoisted(() => ({runtime: undefined}))
vi.mock('@/views/features/shared/runtime/use-feature-page-runtime', async () => {
  const {ref} = await import('vue')
  const {PAGE_RUNTIME, useSparkComponent} = await import('@spark-appworks/spark-component')
  return {useFeaturePageRuntime: () => {
    if (!state.runtime) throw new Error('缺少测试运行实例')
    const {sparkProvide} = useSparkComponent({type: 'rules-test-runtime'})
    sparkProvide(PAGE_RUNTIME, state.runtime)
    return {viewKey: ref(`${scenario}@Base_Desensitization_Rule@default`),
      session: {runtime: state.runtime, isCurrent: (runtime: PageRuntime) => runtime === state.runtime},
      ready: ref(true), loading: ref(false), error: ref(''), reloadBlocked: ref(false), loadCurrentRoute: vi.fn()}
  }}
})
const {default: RulePage} = await import('@/views/features/governance/desensitization-rule/ui/desensitization-rule-page.vue')
const wrappers: VueWrapper[] = [], runtimes: PageRuntime[] = []
const originalStubs = config.global.stubs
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
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  config.global.stubs = originalStubs
})

async function open(values: Readonly<{type?: string | number; global?: string | number | null}> = {}, backend?: ApiBackend) {
  const http = backend ?? new ApiBackend()
  if (!backend) http.records = {
    Base_Desensitization_Rule: [{rowid: 'R1', type: values.type ?? '1', name: '规则一', description: '', regex: 'a', template: '*',
      original_sample: 'aba', desensitized_sample: '*ba', is_gabale: values.global === undefined ? '0' : values.global}],
    脱敏分类: [{rowid: 'C1', val: '1', txt: '个人信息类'}],
    脱敏全局替换: [{rowid: 'G0', val: '0', txt: '否'}, {rowid: 'G1', val: '1', txt: '是'}],
  }
  const config = new ScenarioViewConfig(scenario, pagedata)
  const bindings = config.toJSON()['tables']
  if (!bindings || typeof bindings !== 'object') throw new Error('场景表缺失')
  const fields = {
    Base_Desensitization_Rule: ['rowid', 'type', 'name', 'description', 'regex', 'template', 'original_sample', 'desensitized_sample', 'is_gabale'],
    脱敏分类: ['rowid', 'val', 'txt', 'ordIdx'], 脱敏全局替换: ['rowid', 'val', 'txt', 'ordIdx'],
  }
  const modelIds: Record<string, string> = {'Base_Desensitization_Rule': '6c0aa89f-a132-4082-8a68-73f0dcaca8b6',
    '脱敏分类': '3406a885-ac20-4f53-bca1-9c1921717763', '脱敏全局替换': 'fbc9a4d7-103b-4360-9ff9-a2202cf53f79'}
  const models = buildFormalModels(fields).map(model => {
    const id = modelIds[model.name]
    if (!id) throw new Error(`缺少模型身份: ${model.name}`)
    return {...model, id, fields: model.fields.map(field => ({...field, modelId: id}))}
  })
  const api = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'scope', headers: {'X-AppId': 'APP'}})})
  const dataSet = new LowcodeDataSpaceAssembler(api, http).assemble({
    config, space: {dataSpaceId: scenario, name: '脱敏规则'}, models, relations: [],
  }).dataSet
  const tool = new PageTool({pageId: 'rule-test'})
  tool.hydrateFileText('rule.json', rule)
  tool.hydrateFileText('script.js', script)
  tool.hydrateFileText('style.css', style)
  tool.markLoaded()
  const runtime = new PageRuntime({tool, scenarioIds: [scenario], loadScenario: async () => dataSet})
  await runtime.load()
  const rules = dataSet.getView('Base_Desensitization_Rule')
  const categories = dataSet.getView('脱敏分类')
  const globals = dataSet.getView('脱敏全局替换')
  if (!rules || !categories || !globals) throw new Error('规则视图缺失')
  await Promise.all([rules.refresh(), categories.refresh(), globals.refresh()])
  runtimes.push(runtime); state.runtime = runtime
  const clean = defineComponent({render: () => h('div', 'clean')})
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const dynamic = createDynamicRouter({router, pageComponent: clean,
    loadNavigation: async () => ({id: 'root', title: 'Root', childPlacement: 'header', items: [
      {id: 'rules', title: '规则', path: '/rules', itemKind: 'system-page'},
      {id: 'clean', title: 'Clean', path: '/clean', itemKind: 'system-page'},
    ]}), componentMap: {'/rules': RulePage, '/clean': clean}})
  await dynamic.registerRoutes()
  await router.push('/rules')
  const wrapper = mount(defineComponent({setup: () => {provideTestPageService(router); return () => h(RouterView)}}), {
    attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()]},
  })
  wrappers.push(wrapper)
  await flushPromises()
  const click = async (label: string) => {
    const button = wrapper.findAllComponents(RendererButton).find(item => item.props('label') === label)
    if (!button) throw new Error(`按钮不存在: ${label}`)
    await button.get('button').trigger('click')
    await flushPromises()
  }
  const action = (label: string) => {
    const table = wrapper.findComponent(RendererTable)
    const node = table.props('actions')?.children?.find(item => typeof item === 'object' && item !== null && item.props?.['label'] === label)
    if (!node || typeof node !== 'object' || typeof node.props?.['onClick'] !== 'function') throw new Error(`行动作不存在: ${label}`)
    return node.props['onClick']
  }
  return {api, http, dataSet, rules, wrapper, router, click, action}
}

describe('脱敏规则页面', () => {
  it('requires the original receipt for rule writes', async () => {
    const f = await open()
    expect(f.rules.crudConfig).toMatchObject({requireOriginalReceipt: true})
  })

  it.each([{global: 0, expected: '#ba'}, {global: 1, expected: '#b#'}])('保留数值字典原值并按全局值 $global 计算', async ({global, expected}) => {
    const f = await open({type: 1, global})
    f.action('编辑')(f.rules.rows[0]!)
    await flushPromises()
    f.rules.updateEditingValue('R1', 'template', '#')
    await f.click('确定')
    await vi.waitFor(() => expect(f.http.records['Base_Desensitization_Rule']?.[0]?.['desensitized_sample']).toBe(expected))
    expect(f.http.records['Base_Desensitization_Rule']?.[0]).toMatchObject({type: 1, is_gabale: global})
    expect(f.http.saves).toHaveLength(1)
  })

  it.each(['original_sample', 'regex', 'template', 'type', 'is_gabale', 'desensitized_sample'])(
    '不从不可读字段推算脱敏样例 %s', async field => {
      const f = await open()
      const model = 'Base_Desensitization_Rule'
      if (field === 'original_sample' || field === 'is_gabale') f.http.maskedFields[model] = [field]
      else f.http.hiddenFields[model] = [field]
      await f.rules.refresh()
      f.action('编辑')(f.rules.rows[0]!)
      await flushPromises()
      f.rules.updateEditingValue('R1', 'description', '仅修改描述')
      await f.click('确定')
      expect(f.http.saves).toHaveLength(0)
      expect(document.body.textContent).toContain('当前查询无法核对脱敏样例')
      expect(f.rules.getEditingRow('R1')?.['description']).toBe('仅修改描述')
    },
  )

  it('样例只读时不暂存计算结果，保留原编辑', async () => {
    const f = await open()
    f.http.readonlyFields['Base_Desensitization_Rule'] = ['desensitized_sample']
    await f.rules.refresh()
    f.action('编辑')(f.rules.rows[0]!)
    await flushPromises()
    f.rules.updateEditingValue('R1', 'template', '#')
    await f.click('确定')
    expect(document.body.textContent).toContain('当前查询不允许更新脱敏样例')
    expect(f.rules.getEditingRow('R1')).toMatchObject({template: '#', desensitized_sample: '*ba'})
    expect(f.http.saves).toHaveLength(0)
  })

  it('编辑字典值0时仅替换首次匹配，字典值1时替换全部并保存', async () => {
    const f = await open()
    const row = f.rules.rows[0]!
    f.action('编辑')(row)
    await flushPromises()
    expect(f.wrapper.findComponent(RendererDialog).exists()).toBe(true)
    f.rules.updateEditingValue('R1', 'template', '#')
    await f.click('确定')
    await vi.waitFor(() => expect(f.http.records['Base_Desensitization_Rule']?.[0]?.['desensitized_sample']).toBe('#ba'))
    f.action('编辑')(f.rules.rows[0]!)
    await flushPromises()
    f.rules.updateEditingValue('R1', 'is_gabale', '1')
    await f.click('确定')
    await vi.waitFor(() => expect(f.http.records['Base_Desensitization_Rule']?.[0]?.['desensitized_sample']).toBe('#b#'))
    expect(f.http.saves).toHaveLength(2)
  })

  it('新增只按可见输入生成首次匹配样例，独立重开读取原规则', async () => {
    const f = await open()
    await f.click('新增')
    const [id] = f.rules.dirtyTracking.pendingCreateIds
    if (id === undefined) throw Error('缺少新增规则原键')
    for (const [field, value] of Object.entries({type: '1', name: '规则二', regex: 'a', template: '#', original_sample: 'aba'})) {
      f.rules.updateEditingValue(id, field, value)
    }
    await f.click('确定')
    await vi.waitFor(() => expect(f.http.saves).toHaveLength(1))
    const added = f.http.saves[0]?.added[0]
    expect(added).toMatchObject({name: '规则二', desensitized_sample: '#ba'})
    expect(added).not.toHaveProperty('is_gabale')
    const reopened = await open({}, f.http)
    expect(reopened.rules.rows.find(row => row['rowid'] === added?.['rowid'])).toMatchObject({
      name: '规则二', original_sample: 'aba', desensitized_sample: '#ba',
    })
    expect(f.http.saves).toHaveLength(1)
  })

  it('新增可取消；无效正则不派发保存', async () => {
    const f = await open()
    await f.click('新增')
    expect(f.wrapper.getComponent(RendererDialog).findAllComponents(FieldSelect).map(field => field.props('field'))).toEqual(['type'])
    await f.router.push('/clean')
    expect(f.router.currentRoute.value.path).toBe('/rules')
    const id = [...f.rules.dirtyTracking.pendingCreateIds][0]
    if (id === undefined) throw new Error('新增草稿缺少身份')
    for (const [field, value] of Object.entries({type: '1', name: '规则二', regex: '[', template: '*', original_sample: 'abc'})) {
      f.rules.updateEditingValue(id, field, value)
    }
    await f.click('确定')
    expect(document.body.textContent).toContain('输入正则不合法')
    expect(f.http.saves).toHaveLength(0)
    await f.click('取消')
    expect(f.rules.dirtyTracking.hasPendingChanges()).toBe(false)
  })

  it('删除可取消，回执中断不重复派发删除', async () => {
    const f = await open()
    f.action('删除')(f.rules.rows[0]!)
    await flushPromises()
    await f.click('取消')
    expect(f.http.saves).toHaveLength(0)
    f.action('删除')(f.rules.rows[0]!)
    await flushPromises()
    f.http.failAfterWrite = true
    await f.click('确定删除')
    await vi.waitFor(() => expect(f.rules.hasUnconfirmedSave).toBe(true))
    expect(f.http.saves).toHaveLength(1)
    expect(document.body.textContent).toContain('删除结果未知，保留原提交，不会重复删除。')
    await f.router.push('/clean')
    expect(f.router.currentRoute.value.path).toBe('/rules')
    const batchId = f.dataSet.saveJournal.batchId
    const assertPending = () => {
      expect(f.rules.hasUnconfirmedSave).toBe(true)
      expect(f.dataSet.saveJournal).toMatchObject({batchId, currentRecoverableAction: 'verify-original-receipt',
        views: [{ids: ['R1'], state: 'unknown'}]})
      expect(f.http.saves).toHaveLength(1)
      expect(document.body.textContent).not.toContain('原保存结果已确认')
    }
    const reads = f.http.reads.length
    await f.click('核验原删除结果')
    assertPending()
    expect(f.http.reads.slice(reads).some(read => read.table === 'Base_Desensitization_Rule'
      && JSON.stringify(read.data).includes('R1'))).toBe(true)
    await f.click('关闭并保留修改')
    await f.click('核验原保存结果')
    expect(f.wrapper.text()).toContain('原保存结果仍未确认')
    assertPending()
    await f.router.push('/clean')
    expect(f.router.currentRoute.value.path).toBe('/rules')
  })

  it('本次删除未落地，他人随后删除同一条规则不能结清原提交', async () => {
    const f = await open()
    const interrupted = vi.fn(async () => {throw new Error('请求中断，未取得回执')})
    f.http.beforeSave = interrupted
    f.action('删除')(f.rules.rows[0]!)
    await flushPromises()
    await f.click('确定删除')
    await vi.waitFor(() => expect(f.rules.hasUnconfirmedSave).toBe(true))
    const batchId = f.dataSet.saveJournal.batchId
    expect(f.http.records['Base_Desensitization_Rule']).toMatchObject([{rowid: 'R1'}])
    f.http.records['Base_Desensitization_Rule'] = []
    const start = f.http.reads.length
    await f.click('核验原删除结果')
    expect(f.http.reads.slice(start).some(read => read.table === 'Base_Desensitization_Rule'
      && JSON.stringify(read.data).includes('R1'))).toBe(true)
    expect(f.dataSet.saveJournal).toMatchObject({batchId, views: [{ids: ['R1'], state: 'unknown'}]})
    expect(f.rules.hasUnconfirmedSave).toBe(true)
    expect(interrupted).toHaveBeenCalledTimes(1)
    expect(f.http.saves).toHaveLength(0)
  })

  it('原删除回执延迟到达后才能结清原批次并离开页面', async () => {
    const f = await open()
    delayOriginalSaveReceipt(f.api)
    f.action('删除')(f.rules.rows[0]!)
    await flushPromises()
    await f.click('确定删除')
    await vi.waitFor(() => expect(f.rules.hasUnconfirmedSave).toBe(true))
    await f.click('核验原删除结果')
    await vi.waitFor(() => expect(f.rules.hasUnconfirmedSave).toBe(false))
    expect(f.rules.rows).toEqual([])
    expect(f.http.saves).toHaveLength(1)
    await f.router.push('/clean')
    expect(f.router.currentRoute.value.path).toBe('/clean')
  })

  it('confirms the chosen rule and reads the remaining original rule in a new instance', async () => {
    const f = await open()
    const records = f.http.records['Base_Desensitization_Rule']!
    records.push({...records[0], rowid: 'R2', name: '规则二'})
    await f.rules.refresh()
    f.action('删除')(f.rules.rows.find(row => row['rowid'] === 'R2')!)
    await flushPromises()
    const dialog = f.wrapper.getComponent(RendererDialog)
    expect(dialog.props('id')).toBe('ruleDeleteDialog')
    expect(dialog.text()).toContain('确定要删除此脱敏规则吗？')
    expect(dialog.getComponent(RendererForm).props('contextRowId')).toBe('R2')
    await f.click('确定删除')
    await vi.waitFor(() => expect(f.wrapper.findComponent(RendererDialog).exists()).toBe(false))
    expect(f.http.saves).toMatchObject([{table: 'Base_Desensitization_Rule', deleted: [{rowid: 'R2'}]}])
    const reopened = await open({}, f.http)
    expect(reopened.rules.rows.map(row => row['rowid'])).toEqual(['R1'])
    expect(f.http.saves).toHaveLength(1)
  })

  it('preserves the confirmed deletion when the rule directory cannot be read', async () => {
    const f = await open()
    f.action('删除')(f.rules.rows[0]!)
    await flushPromises()
    delayOriginalSaveReceipt(f.api)
    await f.click('确定删除')
    await vi.waitFor(() => expect(f.rules.hasUnconfirmedSave).toBe(true))
    const dataSet = f.rules.dataSet
    if (!dataSet) throw new Error('Missing original rule DataSet')
    const batchId = dataSet.saveJournal.batchId
    await f.click('关闭并保留修改')
    expect(f.wrapper.findComponent(RendererDialog).exists()).toBe(false)
    expect(f.rules.hasUnconfirmedSave).toBe(true)
    f.http.beforeDefinitionRead = async table => {
      if (table === 'Base_Desensitization_Rule' && !f.rules.hasUnconfirmedSave) throw new Error('脱敏规则目录暂不可用')
    }
    try {
      await f.click('核验原保存结果')
      await vi.waitFor(() => expect(f.wrapper.text()).toContain('原保存结果已确认'))
      expect(f.wrapper.text()).toContain('脱敏规则目录暂不可用')
      expect(dataSet.saveJournal).toMatchObject({batchId, completed: true})
      expect(f.http.saves).toHaveLength(1)
    } finally {
      delete f.http.beforeDefinitionRead
    }
    const reopened = await open({}, f.http)
    expect(reopened.rules.rows).toEqual([])
    expect(f.http.saves).toHaveLength(1)
  })

  it.each(['错批次', '错规则', '缺回读', '错视图'])('核验原删除遇到%s时区分原提交与目录回读', async mode => {
    const f = await open()
    f.action('删除')(f.rules.rows[0]!)
    await flushPromises()
    delayOriginalSaveReceipt(f.api)
    await f.click('确定删除')
    await vi.waitFor(() => expect(f.rules.hasUnconfirmedSave).toBe(true))
    await f.click('关闭并保留修改')
    const verify = f.dataSet.verifySaveJournalAndRead.bind(f.dataSet)
    vi.spyOn(f.dataSet, 'verifySaveJournalAndRead').mockImplementationOnce(async options => {
      const result = await verify(options)
      const {journal, readbacks} = result
      if (mode === '错批次') return {...result, journal: {...journal, batchId: 'OTHER'}}
      if (mode === '错规则') return {...result, journal: {...journal, views: journal.views.map(item => ({...item, ids: ['OTHER']}))}}
      if (mode === '缺回读') return {...result, readbacks: []}
      return {...result, readbacks: readbacks.map(item => ({...item, view: f.dataSet.getView('脱敏分类')!}))}
    })
    await f.click('核验原保存结果')
    if (mode === '错批次' || mode === '错规则') {
      expect(f.wrapper.text()).toContain('核验结果与原脱敏规则提交不一致')
      expect(f.wrapper.text()).not.toContain('原保存结果已确认')
    } else expect(f.wrapper.text()).toContain('原保存结果已确认。脱敏规则目录回读失败')
    expect(f.http.saves).toHaveLength(1)
  })

  it('keeps a hidden original name out of the delete dialog and reports a rejected write', async () => {
    const f = await open()
    f.http.hiddenFields['Base_Desensitization_Rule'] = ['name']
    await f.rules.refresh()
    f.action('删除')(f.rules.rows[0]!)
    await flushPromises()
    expect(f.wrapper.getComponent(RendererDialog).text()).not.toContain('规则一')
    f.http.rejectNextSave = true
    await f.click('确定删除')
    await vi.waitFor(() => expect(document.body.textContent).toContain('Rejected before write'))
    expect(f.http.saves).toEqual([])
    expect(f.http.records['Base_Desensitization_Rule']?.map(row => row['rowid'])).toEqual(['R1'])
  })
})

describe('脱敏样例', () => {
  it('拒绝不匹配和无效正则', () => {
    expect(buildRuleSample({regex: '[', template: '*', original: 'abc', global: false}).error).toContain('正则不合法')
    expect(buildRuleSample({regex: 'z', template: '*', original: 'abc', global: false}).error).toContain('原文不合法')
  })
})

it.each(['脱敏分类', '脱敏全局替换'])('%s 缺少有效名称时保留原草稿，字典恢复后仅保存一次', async model => {
  const f = await open()
  const record = f.http.records[model]![0]!
  const label = record['txt']
  const options = f.dataSet.getView(model)!
  f.action('编辑')(f.rules.rows[0]!)
  await flushPromises()
  f.rules.updateEditingValue('R1', 'template', '#')
  for (const invalid of ['  ', null]) {
    record['txt'] = invalid
    await options.refresh()
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(f.rules.getEditingRow('R1')).toMatchObject({template: '#', desensitized_sample: '*ba'})
    expect(document.body.textContent).toContain(model === '脱敏分类' ? '请选择有效的分类' : '请选择有效的全局匹配方式')
  }
  record['txt'] = label
  await options.refresh()
  await f.click('确定')
  await vi.waitFor(() => expect(f.http.records['Base_Desensitization_Rule']?.[0]?.['desensitized_sample']).toBe('#ba'))
  expect(f.http.saves).toHaveLength(1)
})

it.each(['脱敏分类', '脱敏全局替换'])('%s 不能靠局部或不可读的选项证明编码唯一', async model => {
  const f = await open()
  const options = f.dataSet.getView(model)!
  const records = f.http.records[model]!
  const selected = records[0]!
  f.action('编辑')(f.rules.rows[0]!)
  await flushPromises()
  f.rules.updateEditingValue('R1', 'template', '#')
  const blocked = async (message: string) => {
    await f.click('确定')
    expect(document.body.textContent).toContain(message)
    expect(f.http.saves).toHaveLength(0)
    expect(f.rules.getEditingRow('R1')).toMatchObject({template: '#', desensitized_sample: '*ba'})
  }
  records.push({...selected, rowid: 'OTHER', txt: '另一个选项'})
  options.filterExpression = {field: 'rowid', operator: 'eq', value: String(selected['rowid'])}
  await options.refresh()
  expect(options.isCompleteResult(1)).toBe(true)
  await blocked('未按登记范围完整读取')
  options.filterExpression = undefined
  f.http.hiddenFieldsById[model] = {OTHER: ['val']}
  await options.refresh()
  expect(options.rows).toHaveLength(records.length)
  await blocked('脱敏字典含不可读编码')
  delete f.http.hiddenFieldsById[model]
  await options.refresh()
  await blocked('字典选项编码不唯一')
  records.pop()
  await options.refresh()
  const incomplete = vi.spyOn(options, 'isCompleteResult').mockReturnValue(false)
  await blocked('未按登记范围完整读取')
  incomplete.mockRestore()
  await f.click('确定')
  await vi.waitFor(() => expect(f.http.records['Base_Desensitization_Rule']?.[0]?.['desensitized_sample']).toBe('#ba'))
  expect(f.http.saves).toHaveLength(1)
})

it.each(['脱敏分类', '脱敏全局替换', '另一实例'])('%s 同码换源时不能计算或提交，恢复原绑定后只保存一次', async model => {
  const foreign = model === '另一实例' ? await open() : undefined
  const f = await open({global: '1'})
  const runtime = state.runtime!
  const resolve = runtime.resolveView.bind(runtime)
  const other = foreign?.dataSet.getView('脱敏分类') ?? f.dataSet.getView(model === '脱敏分类' ? '脱敏全局替换' : '脱敏分类')!
  f.action('编辑')(f.rules.rows[0]!)
  await flushPromises()
  f.rules.updateEditingValue('R1', 'template', '#')
  const binding = vi.spyOn(runtime, 'resolveView').mockImplementation(key =>
    key === `${scenario}@${foreign ? '脱敏分类' : model}@default` ? other : resolve(key))
  try {
    await f.click('确定')
    expect(f.http.saves).toHaveLength(0)
    expect(document.body.textContent).toContain('脱敏字典与原规则场景不一致')
    expect(f.rules.getEditingRow('R1')).toMatchObject({template: '#', desensitized_sample: '*ba'})
  } finally {binding.mockRestore()}
  await f.click('确定')
  await vi.waitFor(() => expect(f.http.records['Base_Desensitization_Rule']?.[0]?.['desensitized_sample']).toBe('#b#'))
  expect(f.http.saves).toHaveLength(1)
})
