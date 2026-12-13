import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h, type Component} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus, {ElDialog} from 'element-plus'
import {SparkNodeTree, type DataView} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {RendererButton, RendererDetail, RendererDialog, RendererForm, RendererTable, Spark, SparkPageRenderer, registerAllRenderers} from '@spark-appworks/spark-component'
import {api, APPLY, BASE, buttons, click, MY, pagedataText, settle, typeInput, resetEnterpriseAppAuthFixture, REVIEW, session} from './enterprise-app-auth.fixture'
import {provideTestPageService} from '../../../support/helpers/page-service-host'
import myRequests from '../../../../config/pages/application/enterprise-app-auth/my-requests/pagedata.json'
import reviewRequests from '../../../../config/pages/application/enterprise-app-auth/review/pagedata.json'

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
  const rows = (key: string) => (runtime().resolveView(key)?.rows ?? []).map(row => row['id'] ?? row['rowid'])
  return {wrapper, observed, runtime, rows}
}
const authReads = () => http.reads.filter(read => read.table === 'enterprise_app_auth').map(read => JSON.stringify(read.data))

function expectOriginalRelationQuery(enterprise: string, id: string): void {
  const query = http.reads.filter(read => read.table === 'enterprise_app_auth').at(-1)?.data
  const required = Object.entries({enterprise_id: session.enterprise.id, ent_shortname: enterprise, request_type: 'REQUEST', id}).map(([field, value]) =>
    expect.objectContaining({Field: field, Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: value}}))
  expect(query).toMatchObject({Table: [{Filter: {Type: 'and', Filters: expect.arrayContaining(required)}}],
    PageParam: {index: 1, size: 2}})
  expect(JSON.stringify(query)).not.toContain('"Value":"PENDING"')
}

/** Wait until the real formal write reaches the transport, then add another draft before its rejection. */
async function declineAfterAnotherDraft(view: DataView, id: string | number, label: string): Promise<void> {
  let reject = () => {}
  const response = new Promise<void>(resolve => {reject = resolve})
  const arrived = vi.fn(() => response)
  http.beforeDeclinedWrite = arrived
  const pending = click(label)
  try {
    await vi.waitFor(() => expect(arrived).toHaveBeenCalledTimes(1))
    view.updateEditingValue(id, 'review_comment', '后来编辑的申请草稿')
  } finally {reject(); await pending}
  await vi.waitFor(() => expect(document.body.textContent).toContain('保存失败'))
}

describe('我的申请', () => {
  it.each([['app_id', 'APP-Y'], ['source_ent', 'THIRD']])('原申请同键改指 %s 时不开放替代结果', async (field, replacement) => {
    await open(MyPage, MY)
    const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'A1')
    if (!original) throw Error('缺少原申请关系')
    Object.assign(original, {[field]: replacement, auth_status: 'ACTIVE', review_comment: '改指后的结果'})
    await click('查看当前结果')
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog?.textContent).toContain('申请关系与原查询范围不一致')
    expect(dialog?.textContent).not.toContain('改指后的结果')
    expect(buttons('进入应用')).toHaveLength(0)
    expect(openBusinessHome).not.toHaveBeenCalled()
    expect(http.saves).toHaveLength(0)
  })

  it('在独立打开的原申请详情中只提交正式应用键，并呈现当前目录拒绝', async () => {
    const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'A1')
    if (!original) throw Error('缺少原申请关系')
    original['auth_status'] = 'ACTIVE'
    openBusinessHome.mockRejectedValueOnce(Error('当前应用不存在或无权访问'))
    await open(MyPage, MY)
    await click('查看当前结果')
    await click('进入应用')
    expect(openBusinessHome).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'APP-X', expect.any(Function))
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('当前应用不存在或无权访问')
    expect(http.saves).toHaveLength(0)
  })

  it.each(['non-active', 'hidden-app'] as const)('申请详情 %s 时没有应用打开按钮', async mode => {
    if (mode === 'hidden-app') {
      const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'A1')
      if (!original) throw Error('缺少原申请关系')
      original['auth_status'] = 'ACTIVE'
      http.hiddenFieldsById['enterprise_app_auth'] = {A1: ['app_id']}
    }
    await open(MyPage, MY)
    await click('查看当前结果')
    expect(buttons('进入应用')).toHaveLength(0)
    expect(openBusinessHome).not.toHaveBeenCalled()
  })

  it('uses formal view identities for initial queries, dictionary labels and the original request action', async () => {
    const original = pagedataText[MY]!
    const {enterprise_app_auth: requestRows, app_auth_status: statusOptions, ...other} = myRequests.tables
    pagedataText[MY] = JSON.stringify({...myRequests, tables: {requestRows, statusOptions, ...other}})
    try {
      const {runtime, rows} = await open(MyPage, MY)
      expect(document.body.textContent).toContain('待审批')
      expect(rows(`${MY}@enterprise_app_auth@default`)).toEqual(['A1', 'A2', 'A3'])
      expect(runtime().resolveView(`${MY}@enterprise_app_auth@default`)?.tableName).toBe('requestRows')
      expect(runtime().resolveView(`${MY}@app_auth_status@default`)?.tableName).toBe('statusOptions')
      expect(runtime().resolveView(`${MY}@requestRows@default`)).toBeUndefined()
      await click('取消申请')
      expect(http.saves).toEqual([{table: 'enterprise_app_auth', added: [], deleted: [],
        changed: [expect.objectContaining({id: 'A1', auth_status: 'CANCELLED'})]}])
      expect(runtime().resolveView(`${MY}@enterprise_app_auth@default`)?.rows.find(row => row['id'] === 'A1')?.['auth_status'])
        .toBe('CANCELLED')
    } finally {
      pagedataText[MY] = original
    }
  })

  it('在同一运行实例装配 47DA、0221 与 C06D，常驻范围只列本企业的 REQUEST，名称经选项视图显示', async () => {
    const {wrapper, observed, runtime, rows} = await open(MyPage, MY)
    expect(observed.size).toBe(1)
    const renderer = wrapper.getComponent(SparkPageRenderer)
    expect(renderer.props('pageRuntime')).toBe(runtime())
    expect(runtime().call.mainScenarioId).toBe(MY)
    const list = renderer.getComponent(RendererTable)
    expect(runtime().resolveView(list.props('dataViewKey')!)).toBe(runtime().getDataSet(MY)?.getView('enterprise_app_auth', 'default'))
    expect(renderer.get('style').text()).toContain(`[data-page="${runtime().instanceId}"].spark-page-container .my-app-auth`)
    for (const id of [MY, APPLY, REVIEW]) expect(runtime().getDataSet(id)).toBeDefined()
    expect(rows(`${MY}@enterprise_app_auth@default`)).toEqual(['A1', 'A2', 'A3'])
    const actions = wrapper.findAllComponents(RendererButton).filter(item => ['取消申请', '重新申请'].includes(item.props('label') ?? ''))
    expect(actions).toHaveLength(3)
    for (const action of actions) {
      expect(typeof action.props('dataViewKey')).toBe('string')
      expect(action.props('dataViewKey')).toBe(`${MY}@enterprise_app_auth@default`)
    }
    expect(authReads()[0]).toContain('{"Name":"entShortName","Value":"ME"}')
    const text = document.body.textContent ?? ''
    for (const expected of ['客户管理[crm]', '资源计划[erp]', '办公[oa]', '他企业', '待审批', '记录备注', '不合适', '2026-11-01 10:00:00']) expect(text).toContain(expected)
    expect(text).not.toContain('初始化超时')
    expect(text).not.toContain('请批准')
    const tags = [...document.body.querySelectorAll('.el-tag-global-stub')].map(tag => tag.getAttribute('type'))
    expect(tags).toEqual(['warning', 'danger', 'danger'])
  })

  it.each(['', 'E-OTHER', ' E-ME '])('企业键缺失或冲突时不查我的申请 %s', async id => {
    session.enterprise.id = id
    await open(MyPage, MY)
    expect(authReads()).toHaveLength(0)
    expect(document.body.textContent).toContain('企业主键')
  })

  it.each(['企业主键', '人员企业键', '企业简称', '人员键'])('确认取消时%s出现空白差异，保留原申请', async field => {
    await open(MyPage, MY)
    confirmBox.mockImplementationOnce(async () => {
      if (field === '企业主键') session.enterprise.id += ' '
      if (field === '人员企业键') session.identity.enterpriseId += ' '
      if (field === '企业简称') session.enterprise.shortName += ' '
      if (field === '人员键') session.identity.userId += ' '
      return 'confirm'
    })
    await click('取消申请')
    expect(confirmBox).toHaveBeenCalledOnce()
    expect(http.saves).toHaveLength(0)
  })

  it('同简称异企业不能混入我的申请', async () => {
    const records = http.records['enterprise_app_auth']!
    records.push({...records[0], enterprise_id: 'E-OTHER', id: 'FOREIGN'})
    const {rows} = await open(MyPage, MY)
    const keys = rows(`${MY}@enterprise_app_auth@default`)
    expect(keys.length).toBeGreaterThan(0)
    expect(keys).not.toContain('FOREIGN')
  })

  it('同简称异企业接管原申请键后不派发撤销', async () => {
    await open(MyPage, MY)
    confirmBox.mockImplementationOnce(async () => {
      const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'A1')
      if (!original) throw Error('缺少原申请')
      original['enterprise_id'] = 'E-OTHER'
      return 'confirm'
    })
    await click('取消申请')
    expect(http.saves).toHaveLength(0)
  })

  it('同简称异企业切换后不取消原申请', async () => {
    await open(MyPage, MY)
    confirmBox.mockImplementationOnce(async () => {
      session.enterprise.id = session.identity.enterpriseId = 'E-OTHER'
      return 'confirm'
    })
    await click('取消申请')
    expect(http.saves).toHaveLength(0)
  })

  it('会话缺少企业简称时入口失败，不发出无范围查询', async () => {
    session.enterprise.shortName = ''
    await open(MyPage, MY)
    expect(document.body.textContent).toContain('当前会话缺少企业英文简称或用户身份')
    expect(authReads()).toHaveLength(0)
  })

  it('独立重开我的申请按原关系键定位并读取审核后的当前状态', async () => {
    api.service.readRequestScope.mockImplementation(() => ({
      token: session.identity.userId === 'U1' ? 'reviewer-fixture-scope' : 'applicant-fixture-scope',
      headers: {'X-AppId': 'APP'},
    }))
    const {wrapper: reviewer} = await open(ReviewPage, REVIEW)
    await click('审核')
    await click('不通过')
    expect(http.saves[0]?.changed).toEqual([expect.objectContaining({id: 'R1', auth_status: 'REJECTED'})])
    reviewer.unmount()
    const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1')
    if (!original) throw Error('缺少原申请关系')
    original['init_error'] = '上一轮初始化错误'
    http.records['enterprise_app_auth']?.push({...original, id: 'R-NEXT', auth_status: 'PENDING',
      requested_at: '2026-11-02 09:45:00', review_comment: '另一笔新申请'},
    {...original, ent_shortname: 'THIRD', review_comment: '同键异企'})
    session.enterprise.id = session.identity.enterpriseId = 'E-OTHER'
    session.enterprise.shortName = 'OTHER'
    session.identity.userId = 'U-APPLICANT'
    const {rows} = await open(MyPage, MY)
    expect(rows(`${MY}@enterprise_app_auth@default`)).toContain('R-NEXT')
    await typeInput('输入申请关系键', 'R1')
    await click('查询')
    expect(rows(`${MY}@enterprise_app_auth@default`)).toEqual(['R1'])
    const beforeDetail = authReads().length
    await click('查看当前结果')
    expect(authReads()).toHaveLength(beforeDetail + 1)
    expectOriginalRelationQuery('OTHER', 'R1')
    const result = document.querySelector('[role="dialog"]')?.textContent ?? ''
    for (const expected of ['申请关系当前结果', 'R1', '已拒绝', '记录备注', '请批准']) expect(result).toContain(expected)
    for (const absent of ['上一轮初始化错误', '另一笔新申请', '同键异企', '拒绝原因']) expect(result).not.toContain(absent)
    expect(http.saves).toHaveLength(1)
  })

  it.each(['readable', 'hidden'] as const)('初始化失败详情按本次字段许可显示信息 %s', async mode => {
    if (mode === 'hidden') http.hiddenFieldsById['enterprise_app_auth'] = {A3: ['init_error', 'review_comment']}
    await open(MyPage, MY)
    await click('查看当前结果', 2)
    const result = document.querySelector('[role="dialog"]')?.textContent ?? ''
    expect(result).toContain('初始化失败')
    if (mode === 'hidden') {
      expect(result).not.toContain('初始化超时')
      expect(result).not.toContain('说明')
    } else {
      expect(result).toContain('初始化超时')
      expect(result).toContain('说明')
    }
    expect(http.saves).toHaveLength(0)
  })

  it('当前结果采用原关系的新状态，不继承列表的待审筛选', async () => {
    const {runtime} = await open(MyPage, MY)
    const list = runtime().resolveView(`${MY}@enterprise_app_auth@default`)
    if (!list) throw Error('缺少正式申请列表')
    await list.setFilter({field: 'auth_status', operator: 'eq', value: 'PENDING'})
    await settle()
    expect(list.rows.map(row => row['id'])).toEqual(['A1'])
    const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'A1')
    if (!original) throw Error('缺少原申请关系')
    original['auth_status'] = 'REJECTED'
    await click('查看当前结果')
    expectOriginalRelationQuery('ME', 'A1')
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('已拒绝')
    expect(http.saves).toHaveLength(0)
  })

  it.each(['duplicate', 'missing'] as const)('关系回读 %s 时不将列表旧值呈现为当前结果', async mode => {
    await open(MyPage, MY)
    const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'A1')
    if (!original) throw Error('缺少原申请关系')
    if (mode === 'duplicate') http.records['enterprise_app_auth']?.push({...original, review_comment: '重复关系'})
    else http.records['enterprise_app_auth'] = http.records['enterprise_app_auth']!.filter(row => row !== original)
    await click('查看当前结果')
    const result = document.querySelector('[role="dialog"]')?.textContent ?? ''
    expect(result).toContain('未能按原申请关系键确认唯一详情')
    expect(result).not.toContain('申请甲')
    expect(result).not.toContain('重复关系')
    expect(http.saves).toHaveLength(0)
  })

  it('原列表刷新后关闭尚未完成的申请关系读取', async () => {
    const {runtime} = await open(MyPage, MY)
    let release = () => {}
    const pending = new Promise<void>(resolve => {release = resolve})
    const arrived = vi.fn(() => pending)
    http.beforeDefinitionRead = async model => {
      if (model === 'enterprise_app_auth' && authReads().length === 2) await arrived()
    }
    const button = buttons('查看当前结果')[0]
    expect(button).toBeDefined()
    button?.click()
    try {
      await vi.waitFor(() => expect(arrived).toHaveBeenCalledTimes(1))
      const list = runtime().resolveView(`${MY}@enterprise_app_auth@default`)
      expect((await list?.requestRefresh({defer: false}))?.refreshStatus).toBe('read')
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
    } finally {release(); await settle()}
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(http.saves).toHaveLength(0)
  })

  it('取消申请与重新申请经确认后只提交本行状态与操作人；确认取消不写入', async () => {
    confirmBox.mockRejectedValueOnce('cancel')
    await open(MyPage, MY)
    expect(buttons('取消申请')).toHaveLength(1)
    expect(buttons('重新申请')).toHaveLength(2)
    await click('取消申请')
    expect(http.saves).toHaveLength(0)
    await click('取消申请')
    expect(http.saves).toEqual([{table: 'enterprise_app_auth', added: [], deleted: [],
      changed: [expect.objectContaining({id: 'A1', auth_status: 'CANCELLED', operator: 'U1'})]}])
    expect(confirmBox).toHaveBeenLastCalledWith('确定要取消对「客户管理[crm]」的申请吗？', '取消申请确认', expect.anything())
    expect(buttons('取消申请')).toHaveLength(0)
    await click('重新申请', 1)
    expect(http.saves[1]).toEqual({table: 'enterprise_app_auth', added: [], deleted: [],
      changed: [expect.objectContaining({id: 'A2', auth_status: 'PENDING', operator: 'U1'})]})
    expect(http.records['enterprise_app_auth']?.find(row => row['id'] === 'A2')?.['review_comment']).toBe('不合适')
  })

  it.each([
    {action: '取消申请', id: 'A1', status: '已取消'},
    {action: '重新申请', id: 'A2', status: '待审批'},
  ])('reads the original relation after acknowledging $action', async ({action, id, status}) => {
    const {wrapper} = await open(MyPage, MY)

    await click(action)

    const result = wrapper.get('.app-auth-submission-result')
    expect(result.text()).toContain(`已收到「${action}」的保存回执`)
    expect(result.text()).toContain(id)
    expect(result.text()).toContain(status)
    expect(authReads().filter(query => query.includes(`"Name":"recordId","Value":"${id}"`))).toHaveLength(2)
    expect(http.saves).toHaveLength(1)
  })

  it.each([['取消申请', 'A1'], ['重新申请', 'A2']])('%s 提交前来源企业改指不写入', async (action, id) => {
    const {wrapper} = await open(MyPage, MY)
    const original = http.records['enterprise_app_auth']?.find(row => row['id'] === id)
    if (!original) throw Error('缺少原申请关系')
    original['source_ent'] = 'THIRD'
    await click(action)
    expect(wrapper.text()).toContain('读回的关系与原申请范围不一致')
    expect(http.saves).toHaveLength(0)
  })

  it('取消申请回执后来源企业改指只补读原关系', async () => {
    const {wrapper} = await open(MyPage, MY)
    http.beforeDefinitionRead = async table => {
      if (table !== 'enterprise_app_auth' || !http.saves.length) return
      const original = http.records[table]?.find(row => row['id'] === 'A1')
      if (original) original['source_ent'] = 'THIRD'
    }
    await click('取消申请')
    const result = wrapper.get('.app-auth-submission-result')
    expect(result.text()).toContain('已收到「取消申请」的保存回执')
    expect(result.text()).toContain('读回的关系与原申请范围不一致')
    expect(result.text()).not.toContain('已取消')
    delete http.beforeDefinitionRead
    const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'A1')
    if (!original) throw Error('缺少原申请关系')
    original['source_ent'] = 'OTHER'
    await click('重新核对关系')
    expect(result.text()).toContain('已取消')
    expect(http.saves).toHaveLength(1)
  })

  it('preserves a cancellation receipt when the original relation read fails and only retries reading', async () => {
    const {wrapper} = await open(MyPage, MY)
    const isExactRead = (query: string) => query.includes('"Name":"recordId","Value":"A1"')
    http.beforeDefinitionRead = async table => {
      if (table === 'enterprise_app_auth' && http.saves.length > 0 && authReads().at(-1)?.includes('"Name":"recordId","Value":"A1"')) {
        throw Error('原关系查询暂不可用')
      }
    }

    await click('取消申请')

    const result = wrapper.get('.app-auth-submission-result')
    expect(result.text()).toContain('已收到「取消申请」的保存回执')
    expect(result.text()).toContain('原关系查询暂不可用')
    expect(result.text()).not.toContain('已取消')
    expect(http.saves).toHaveLength(1)

    delete http.beforeDefinitionRead
    await click('重新核对关系')

    expect(result.text()).toContain('A1')
    expect(result.text()).toContain('已取消')
    expect(authReads().filter(isExactRead)).toHaveLength(3)
    expect(http.saves).toHaveLength(1)
  })

  it('取消申请回执丢失后可核验原操作，确认后呈现办理结果且不再派发', async () => {
    const {wrapper, runtime} = await open(MyPage, MY)
    http.failAfterWrite = true
    await click('取消申请')
    const view = runtime().resolveView(`${MY}@enterprise_app_auth@default`)
    if (!view) throw new Error('缺少原申请列表视图')
    expect(view.hasUnconfirmedSaveFor(['A1'])).toBe(true)
    expect(document.body.textContent).toContain('保存结果未知')
    expect(buttons('核验原申请')).toHaveLength(1)
    http.failAfterWrite = false

    await click('核验原申请')

    expect(http.saves).toHaveLength(1)
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(buttons('核验原申请')).toHaveLength(0)
    const result = wrapper.get('.app-auth-submission-result')
    expect(result.text()).toContain('已收到「取消申请」的保存回执')
    expect(result.text()).toContain('已取消')
  })

  it('does not send cancellation when the original pending relation is already active', async () => {
    await open(MyPage, MY)
    const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'A1')
    if (!original) throw Error('缺少原待审申请')
    confirmBox.mockImplementationOnce(async () => {
      original['auth_status'] = 'ACTIVE'
      return 'confirm'
    })

    await click('取消申请')

    expect(http.saves).toHaveLength(0)
    expect(original['auth_status']).toBe('ACTIVE')
    expect(document.body.textContent).toContain('原申请状态已变化')
  })

  it('shows an acknowledged reapplication separately from its later active state', async () => {
    const {wrapper} = await open(MyPage, MY)
    const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'A2')
    if (!original) throw Error('缺少原重申关系')
    http.beforeDefinitionRead = async table => {
      if (table === 'enterprise_app_auth' && http.saves.length > 0 && authReads().at(-1)?.includes('"Name":"recordId","Value":"A2"')) {
        original['auth_status'] = 'ACTIVE'
      }
    }

    await click('重新申请')

    const result = wrapper.get('.app-auth-submission-result')
    expect(result.text()).toContain('已收到「重新申请」的保存回执')
    expect(result.text()).toContain('已生效')
    expect(result.text()).not.toContain('待审批')
    expect(http.saves).toHaveLength(1)
  })

  it.each([
    {change: 'principal', action: '取消申请', title: '取消申请确认', id: 'A1', status: 'PENDING'},
    {change: 'query', action: '重新申请', title: '重新申请确认', id: 'A2', status: 'REJECTED'},
    {change: 'none', action: '取消申请', title: '取消申请确认', id: 'A1', status: 'PENDING'},
  ])('settles only the original request confirmation after $change', async ({change, action, title, id, status}) => {
    const initialUser = session.identity.userId
    api.service.readRequestScope.mockImplementation(() => ({
      token: session.identity.userId === initialUser ? 'scope' : 'replacement-principal-scope',
      headers: {'X-AppId': 'APP'},
    }))
    const {runtime} = await open(MyPage, MY)
    const view = runtime().resolveView(`${MY}@enterprise_app_auth@default`)
    const original = view?.rows.find(row => row['id'] === id)
    if (!view || !original) throw Error('Expected the original request row')
    const assertOriginal = view.captureReadRow(original, ['id', 'auth_status'])
    const beforeSave = vi.fn(() => Promise.resolve())
    http.beforeSave = beforeSave
    let accept: (() => void) | undefined
    confirmBox.mockImplementationOnce(() => new Promise<string>(resolve => {accept = () => resolve('confirm')}))
    try {
      await click(action)
      expect(confirmBox).toHaveBeenCalledTimes(1)
      expect(confirmBox).toHaveBeenCalledWith(expect.any(String), title, expect.anything())
      if (!accept) throw Error('The original confirmation did not open')
      expect(beforeSave).not.toHaveBeenCalled()
      if (change === 'query') {
        expect((await view.requestRefresh({defer: false})).refreshStatus).toBe('read')
        const replacement = view.rows.find(row => row['id'] === id)
        expect(replacement?.['auth_status']).toBe(status)
        expect(assertOriginal).toThrow()
      }
      if (change !== 'none') {
        view.updateEditingValue('A3', 'review_comment', 'same-view sibling draft')
      }
      const edit = vi.spyOn(view, 'updateEditingValue')
      if (change === 'principal') session.identity.userId = 'U2'
      accept()
      await settle()
      if (change === 'none') {
        expect(beforeSave).toHaveBeenCalledTimes(1)
        expect(http.saves).toEqual([{table: 'enterprise_app_auth', added: [], deleted: [],
          changed: [expect.objectContaining({id, auth_status: 'CANCELLED', operator: initialUser})]}])
        expect(view.rows.find(row => row['id'] === id)?.['auth_status']).toBe('CANCELLED')
        return
      }
      expect.soft(edit).not.toHaveBeenCalled()
      expect.soft(beforeSave).not.toHaveBeenCalled()
      expect.soft(http.saves).toHaveLength(0)
      expect.soft(http.records['enterprise_app_auth']?.find(row => row['id'] === id))
        .toMatchObject({id, auth_status: status, operator: 'U0'})
      expect.soft(view.hasEditingChanges(id)).toBe(false)
      expect(view.getEditingRow('A3')?.['review_comment']).toBe('same-view sibling draft')
    } finally {
      session.identity.userId = initialUser
    }
  })

  it('does not confirm an authorization update when the original DataSet rejects the editing row', async () => {
    const {runtime} = await open(MyPage, MY)
    const view = runtime().resolveView(`${MY}@enterprise_app_auth@default`)
    if (!view) throw Error('Expected the original request view')
    vi.spyOn(view, 'applyEditingRows').mockResolvedValueOnce({success: false, data: {
      appliedCount: 0, failedCount: 1, failedIds: ['A1'], failedErrors: {A1: '当前申请未应用修改'},
    }})
    await click('取消申请')
    expect(http.saves).toHaveLength(0)
    expect(view.hasEditingChanges('A1')).toBe(false)
    expect(document.body.textContent).toContain('当前申请未应用修改')
    expect(document.body.textContent).not.toContain('已取消申请')
    expect(view.rows.find(row => row['id'] === 'A1')?.['auth_status']).toBe('PENDING')
  })

  it('does not confirm a single-record authorization save with no acknowledged mutation', async () => {
    const {runtime} = await open(MyPage, MY)
    const view = runtime().resolveView(`${MY}@enterprise_app_auth@default`)
    if (!view) throw Error('Expected the original request view')
    const {commitAppAuthRecord} = await import('@/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model')
    await expect(commitAppAuthRecord(view, 'A1', view.captureReadResult())).rejects.toThrow('原记录没有已确认的保存回执')
    expect(http.saves).toHaveLength(0)
  })

  it.each([['取消申请', 'A1', 'PENDING'], ['重新申请', 'A2', 'REJECTED']])
  ('preserves a newer exact-row draft after a declined formal request %s', async (label, id, status) => {
    const {runtime} = await open(MyPage, MY)
    const view = runtime().resolveView(`${MY}@enterprise_app_auth@default`)
    if (!view) throw Error('缺少原申请视图')
    view.updateEditingValue('A3', 'review_comment', '同视图其他申请草稿')
    await declineAfterAnotherDraft(view, id, label)
    expect(view.getEditingRow(id)?.['review_comment']).toBe('后来编辑的申请草稿')
    expect(view.getEditingRow('A3')?.['review_comment']).toBe('同视图其他申请草稿')
    expect(view.dataSet?.saveJournal.batchId).toBeNull()
    expect(http.records['enterprise_app_auth']?.find(row => row['id'] === id)?.['auth_status']).toBe(status)
    expect(http.saves).toHaveLength(0)
    const appName = id === 'A1' ? '客户管理' : '资源计划'
    const row = [...document.querySelectorAll('tbody tr')].find(item => item.textContent?.includes(appName))
    const retry = [...row?.querySelectorAll('button') ?? []].find(item => item.textContent?.trim() === label)
    retry?.click()
    await settle()
    expect(view.getEditingRow(id)?.['review_comment']).toBe('后来编辑的申请草稿')
    expect(http.saves).toHaveLength(0)
  })

  it('leaves a different original batch and both drafts intact when single-record save is blocked', async () => {
    const {runtime} = await open(MyPage, MY)
    const view = runtime().resolveView(`${MY}@enterprise_app_auth@default`), dataSet = view?.dataSet
    if (!view || !dataSet) throw Error('缺少原申请视图和 DataSet')
    view.updateEditingValue('A2', 'review_comment', '前一笔原草稿')
    view.updateEditingValue('A1', 'review_comment', '另一笔仍待提交的草稿')
    const batch = dataSet.prepareSaveJournal({views: [{tableName: view.tableName, viewId: view.viewId, ids: ['A2']}]})
    const {commitAppAuthRecord} = await import('@/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model')
    await expect(commitAppAuthRecord(view, 'A1', view.captureReadResult())).rejects.toThrow('原保存批次尚未结算')
    expect(dataSet.saveJournal.batchId).toBe(batch.batchId)
    expect(view.getEditingRow('A2')?.['review_comment']).toBe('前一笔原草稿')
    expect(view.getEditingRow('A1')?.['review_comment']).toBe('另一笔仍待提交的草稿')
    expect(http.saves).toHaveLength(0)
  })

  it('keeps the default single-record save draft when the caller does not select rejection cleanup', async () => {
    const {runtime} = await open(MyPage, MY)
    const view = runtime().resolveView(`${MY}@enterprise_app_auth@default`), dataSet = view?.dataSet
    if (!view || !dataSet) throw Error('缺少原申请视图和 DataSet')
    view.updateEditingValue('A1', 'review_comment', '由原调用方继续处理的草稿')
    http.rejectNextSave = true
    await expect(dataSet.saveRecord(view, 'A1')).rejects.toThrow()
    expect(view.getEditingRow('A1')?.['review_comment']).toBe('由原调用方继续处理的草稿')
    expect(dataSet.saveJournal.batchId).toBeNull()
    expect(http.saves).toHaveLength(0)
  })

  it('rejects a staged deletion before dispatching the authorization save', async () => {
    const {runtime} = await open(MyPage, MY)
    const view = runtime().resolveView(`${MY}@enterprise_app_auth@default`)
    const row = view?.rows.find(item => item['id'] === 'A1')
    if (!view || !row || !view.dataSet) throw Error('Expected the original request row')
    view.dirtyTracking.trackDelete('A1', row)
    const save = vi.spyOn(view.dataSet, 'saveRecord')
    const {commitAppAuthRecord} = await import('@/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model')
    await expect(commitAppAuthRecord(view, 'A1', view.captureReadResult())).rejects.toThrow('授权记录保存不允许删除')
    expect(save).not.toHaveBeenCalled()
    expect(http.saves).toHaveLength(0)
    expect(view.dirtyTracking.isPendingDelete('A1')).toBe(true)
  })

  it('本行 auth_status 不可写时不提供取消与重新申请', async () => {
    http.readonlyFields = {enterprise_app_auth: ['auth_status']}
    await open(MyPage, MY)
    expect(buttons('取消申请')).toHaveLength(0)
    expect(buttons('重新申请')).toHaveLength(0)
  })
})

describe('申请应用授权', () => {
  const publishedKey = `${REVIEW}@Base_AppSystemList@published`
  const applyKey = `${APPLY}@enterprise_app_auth@default`
  function outerApplyDialog(wrapper: VueWrapper) {
    const dialog = wrapper.findAllComponents(RendererDialog).find(item =>
      item.props('title') === '申请应用授权' && item.props('width') === 960)
    if (!dialog) throw new Error('缺少内嵌申请外层弹窗')
    return dialog
  }

  const submissionCard = (wrapper: VueWrapper) => wrapper.get('.app-auth-submission-result')

  it.each([false, true])('跟随保存回执的正式关系键显示已有生效关系 (embedded=%s)', async embedded => {
    const {wrapper} = await open(embedded ? MyPage : ApplyPage, MY)
    if (embedded) await click('申请应用授权')
    await click('申请')
    http.confirmRequest = () => ({id: 'A1', enterprise_id: 'E-ME', ent_shortname: 'ME', app_id: 'APP-X', source_ent: 'OTHER',
      request_type: 'REQUEST', auth_status: 'ACTIVE', operator: null})
    http.records['enterprise_app_auth']?.push({id: 'NEWER', enterprise_id: 'E-ME', ent_shortname: 'ME', app_id: 'APP-X', source_ent: 'OTHER',
      request_type: 'REQUEST', auth_status: 'PENDING', requested_at: '2026-12-06 00:00:00'})
    await click('提交申请')
    expect(http.saves).toHaveLength(1)
    expect(http.saves[0]?.added[0]?.['id']).not.toBe('A1')
    const card = submissionCard(wrapper)
    expect(card.text()).toContain('A1')
    expect(card.text()).toContain('已生效')
    expect(card.text()).not.toContain('NEWER')
    expect(card.text()).not.toContain('等待审批')
    expect(card.text()).toContain('进入应用')
    if (embedded) expect(outerApplyDialog(wrapper).props('modelValue')).toBe(false)
    const reads = authReads().filter(query => query.includes('"Name":"recordId","Value":"A1"')
      && query.includes('"Name":"entShortName","Value":"ME"'))
    expect(reads).toHaveLength(1)
  })

  it('回执确认后的关系读取失败只重试同一关系，保留原申请表刷新次数', async () => {
    const {wrapper, runtime} = await open(ApplyPage, MY)
    await click('申请')
    const form = runtime().resolveView(applyKey)
    if (!form) throw Error('缺少原申请表单视图')
    const refresh = vi.spyOn(form, 'requestRefresh')
    http.confirmRequest = () => ({id: 'R-SAVED', enterprise_id: 'E-ME', ent_shortname: 'ME', app_id: 'APP-X', source_ent: 'OTHER',
      request_type: 'REQUEST', auth_status: 'PENDING', operator: null})
    http.beforeDefinitionRead = async table => {
      if (table === 'enterprise_app_auth' && authReads().at(-1)?.includes('"Name":"recordId","Value":"R-SAVED"')) {
        throw Error('本次关系读取暂不可用')
      }
    }
    await click('提交申请')
    expect(submissionCard(wrapper).text()).toContain('已收到保存回执')
    expect(submissionCard(wrapper).text()).toContain('本次关系读取暂不可用')
    delete http.beforeDefinitionRead
    await click('重新核对关系')
    expect(submissionCard(wrapper).text()).toContain('R-SAVED')
    expect(submissionCard(wrapper).text()).toContain('待审批')
    expect(submissionCard(wrapper).text()).not.toContain('本次关系读取暂不可用')
    expect(refresh).toHaveBeenCalledExactlyOnceWith({defer: false})
    expect(http.saves).toHaveLength(1)
  })

  it.each(['other-app', 'hidden-status'] as const)('已确认回执仍须验证返回行 %s', async mode => {
    const {wrapper} = await open(ApplyPage, MY)
    await click('申请')
    http.confirmRequest = () => ({id: 'R-SAVED', enterprise_id: 'E-ME', ent_shortname: 'ME', app_id: 'APP-X',
      request_type: 'REQUEST', auth_status: 'ACTIVE', operator: null})
    http.beforeDefinitionRead = async table => {
      if (table !== 'enterprise_app_auth' || !authReads().at(-1)?.includes('"Name":"recordId","Value":"R-SAVED"')) return
      if (mode === 'other-app') {
        const saved = http.records['enterprise_app_auth']?.find(row => row['id'] === 'R-SAVED')
        if (saved) saved['app_id'] = 'APP-Y'
      } else http.hiddenFieldsById['enterprise_app_auth'] = {'R-SAVED': ['auth_status']}
    }
    await click('提交申请')
    const card = submissionCard(wrapper)
    expect(card.text()).toContain('已收到保存回执')
    expect(card.text()).toContain('重新核对关系')
    expect(card.text()).not.toContain('已生效')
    expect(card.text()).not.toContain('R-SAVED')
    expect(http.saves).toHaveLength(1)
  })

  it.each([false, true])('keeps the original application form with a newer draft after declined save (embedded=%s)', async embedded => {
    const {wrapper, runtime} = await open(embedded ? MyPage : ApplyPage, MY)
    if (embedded) await click('申请应用授权')
    const original = embedded ? outerApplyDialog(wrapper).getComponent(SparkPageRenderer).props('pageRuntime') : runtime()
    await click('申请')
    const view = original.resolveView(applyKey), row = view?.rows[0]
    if (!view || !row) throw Error('缺少原申请表单视图')
    const id = view.getPkKey(row)
    if (id === undefined) throw Error('缺少原申请记录键')
    await declineAfterAnotherDraft(view, id, '提交申请')
    expect(view.getEditingRow(id)?.['review_comment']).toBe('后来编辑的申请草稿')
    expect(view.dirtyTracking.isPendingCreate(id)).toBe(true)
    expect(view.dataSet?.saveJournal.batchId).toBeNull()
    expect(buttons('提交申请')).toHaveLength(1)
    expect(document.body.textContent).toContain('保存失败')
    expect(http.saves).toHaveLength(0)
  })

  it('独立路由与内嵌入口各自调用同一申请工具，表格读 C06D，表单编辑本次 0221', async () => {
    const embedded = await open(MyPage, MY)
    const parent = embedded.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')
    await click('申请应用授权')
    const renderer = outerApplyDialog(embedded.wrapper).getComponent(SparkPageRenderer)
    const child = renderer.props('pageRuntime')
    expect(embedded.observed.size).toBe(2)
    expect(child.instanceId).not.toBe(parent.instanceId)
    const requests = child.resolveView(applyKey)
    const parentRequests = parent.resolveView(applyKey)
    if (!requests || !parentRequests) throw new Error('缺少 0221 申请视图')
    expect(requests).not.toBe(parentRequests)
    expect(renderer.getComponent(RendererTable).props('dataViewKey')).toBe(publishedKey)
    await click('申请')
    const form = renderer.getComponent(RendererForm)
    expect(form.props('dataViewKey')).toBe(applyKey)
    const added = requests.rows[0]
    if (!added) throw new Error('子调用缺少原新增申请')
    expect(form.props('contextRowId')).toBe(requests.getPkKey(added))
    expect(parentRequests.rows).toHaveLength(0)
    const direct = await open(ApplyPage, MY)
    const directRenderer = direct.wrapper.getComponent(SparkPageRenderer)
    const independent = directRenderer.props('pageRuntime')
    expect(direct.observed.size).toBe(1)
    expect(independent.instanceId).not.toBe(child.instanceId)
    expect(independent.resolveView(applyKey)?.rows).toEqual([])
    expect(directRenderer.getComponent(RendererTable).props('dataViewKey')).toBe(publishedKey)
    expect(independent.call.mainScenarioId).toBe(MY)
    expect(child.call.mainScenarioId).toBe(MY)
    expect(child.tool.pageId).toBe('apply-app-auth-page')
    expect(independent.materialize()).toEqual(child.materialize())
    expect(http.saves).toHaveLength(0)
  })

  it('内嵌于我的申请：只列别家已发布的应用，关键字按名称或描述匹配，提交只新增一行', async () => {
    const {wrapper} = await open(MyPage, MY)
    await click('申请应用授权')
    const child = outerApplyDialog(wrapper).getComponent(SparkPageRenderer).props('pageRuntime')
    const published = child.resolveView(publishedKey)
    const requests = child.resolveView(applyKey)
    if (!published || !requests) throw new Error('缺少申请工具的正式视图')
    expect(published.rows.map(row => row['rowid'])).toEqual(['APP-X', 'APP-Y', 'APP-Z'])
    await typeInput('搜索应用名称', '资源')
    await click('查询', buttons('查询').length - 1)
    expect(published.rows.map(row => row['rowid'])).toEqual(['APP-Y'])
    await click('申请')
    expect(document.body.textContent).toContain('应用：资源计划[erp]')
    await typeInput('请填写申请说明（可选）', '请开通')
    await click('提交申请')
    expect(http.saves).toHaveLength(1)
    const [save] = http.saves
    expect(save).toMatchObject({table: 'enterprise_app_auth', changed: [], deleted: []})
    expect(save?.added).toHaveLength(1)
    expect(save?.added[0]).toMatchObject({app_id: 'APP-Y', review_comment: '请开通', operator: 'U1'})
    expect(save?.added[0]).not.toHaveProperty('auth_status')
    expect(requests.rows).toEqual([])
    expect(document.body.textContent).not.toContain('应用：资源计划[erp]')
  })

  it('reports the confirmed direct request and the failed form refresh without replay', async () => {
    const initial = await open(ApplyPage, MY)
    const originalId = initial.runtime().instanceId
    await click('申请')
    const form = initial.runtime().resolveView(`${APPLY}@enterprise_app_auth@default`)
    if (!form) throw Error('缺少原申请表单视图')
    const refresh = vi.spyOn(form, 'requestRefresh')
    const failReadback = vi.fn()
    http.beforeDefinitionRead = async table => {
      if (table === 'enterprise_app_auth' && http.saves.length > 0) {
        failReadback()
        throw Error('申请表单隔离回读失败')
      }
    }
    await click('提交申请')
    expect(http.saves).toHaveLength(1)
    const [saved] = http.saves[0]!.added
    expect(saved).toMatchObject({app_id: 'APP-X', operator: 'U1'})
    expect(http.records['enterprise_app_auth']).toContainEqual(saved)
    expect(refresh).toHaveBeenCalledExactlyOnceWith({defer: false})
    expect(failReadback).toHaveBeenCalled()
    expect(document.body.textContent).toContain('申请已提交，申请表单刷新失败：申请表单隔离回读失败')
    expect(buttons('申请').filter(button => !button.disabled)).toHaveLength(0)

    delete http.beforeDefinitionRead
    initial.wrapper.unmount()
    const reopened = await open(ApplyPage, MY)
    expect(reopened.runtime().instanceId).not.toBe(originalId)
    expect(buttons('申请').filter(button => !button.disabled).length).toBeGreaterThan(0)
    expect(http.saves).toHaveLength(1)
  })

  it('内嵌申请关闭外层后清掉未提交草稿，再打开仍能选择应用', async () => {
    const {wrapper} = await open(MyPage, MY)
    await click('申请应用授权')
    await click('申请')
    const outer = outerApplyDialog(wrapper)
    outer.getComponent(ElDialog).vm.$emit('update:modelValue', false)
    await settle()
    expect(http.saves).toHaveLength(0)
    await click('申请应用授权')
    expect(document.body.textContent).not.toContain('上一次申请尚未提交或取消')
    expect(buttons('申请').length).toBeGreaterThan(0)
    await click('申请')
    outerApplyDialog(wrapper).getComponent(ElDialog).vm.$emit('update:modelValue', false)
    await settle()
    expect(outerApplyDialog(wrapper).props('modelValue')).toBe(false)
    expect(http.saves).toHaveLength(0)
  })

  it('内嵌申请已确认且表单读取失败，重开仅重读原视图并按结果恢复新增', async () => {
    const {wrapper} = await open(MyPage, MY)
    await click('申请应用授权')
    const child = outerApplyDialog(wrapper).getComponent(SparkPageRenderer).props('pageRuntime')
    const form = child.resolveView(applyKey)
    if (!form) throw new Error('缺少原内嵌申请表单')
    await click('申请')
    const original = form.requestRefresh.bind(form)
    let readingForm = false
    const refresh = vi.spyOn(form, 'requestRefresh').mockImplementation(async options => {
      readingForm = true
      try {return await original(options)} finally {readingForm = false}
    })
    http.beforeDefinitionRead = async table => {
      if (readingForm && table === 'enterprise_app_auth') throw new Error('内嵌表单隔离回读失败')
    }
    await click('提交申请')
    expect(http.saves).toHaveLength(1)
    expect(refresh).toHaveBeenCalledExactlyOnceWith({defer: false})
    expect(form.hasUnconfirmedSave).toBe(false)
    expect(form.loadingError?.message).toBe('内嵌表单隔离回读失败')
    expect(outerApplyDialog(wrapper).props('modelValue')).toBe(false)

    await click('申请应用授权')
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(http.saves).toHaveLength(1)
    expect(buttons('申请').filter(button => !button.disabled)).toHaveLength(0)
    outerApplyDialog(wrapper).getComponent(ElDialog).vm.$emit('update:modelValue', false)
    await settle()

    delete http.beforeDefinitionRead
    await click('申请应用授权')
    const reopened = outerApplyDialog(wrapper).getComponent(SparkPageRenderer).props('pageRuntime')
    expect(reopened).toBe(child)
    expect(http.saves).toHaveLength(1)
    expect(refresh).toHaveBeenCalledTimes(3)
    expect(form.loadingError).toBeFalsy()
    expect(buttons('申请').filter(button => !button.disabled).length).toBeGreaterThan(0)
  })

  it('内嵌申请已写入而回执丢失，关闭外层再打开仍持有原批次，不能发起第二笔', async () => {
    const {wrapper, observed} = await open(MyPage, MY)
    await click('申请应用授权')
    const outer = outerApplyDialog(wrapper)
    const renderer = outer.getComponent(SparkPageRenderer)
    const original = renderer.props('pageRuntime')
    const view = original.resolveView(applyKey)
    const dataSet = original.getDataSet(APPLY)
    if (!view || !dataSet) throw new Error('缺少原申请运行视图')
    await click('申请')
    const originalId = renderer.getComponent(RendererForm).props('contextRowId')
    if (typeof originalId !== 'string' && typeof originalId !== 'number') throw new Error('缺少原申请行键')
    http.failAfterWrite = true
    await click('提交申请')
    const batchId = dataSet.saveJournal.batchId
    expect(batchId).toEqual(expect.any(String))
    expect(view.hasUnconfirmedSaveFor([originalId])).toBe(true)
    expect(http.saves).toHaveLength(1)
    const refresh = vi.spyOn(view, 'requestRefresh')
    outer.getComponent(ElDialog).vm.$emit('update:modelValue', false)
    await settle()
    expect(outerApplyDialog(wrapper).props('modelValue')).toBe(false)
    await click('申请应用授权')
    const reopened = outerApplyDialog(wrapper)
    expect(reopened.props('modelValue')).toBe(true)
    const current = reopened.getComponent(SparkPageRenderer).props('pageRuntime')
    expect(current).toBe(original)
    expect(observed.size).toBe(2)
    expect(current.resolveView(applyKey)).toBe(view)
    expect(current.getDataSet(APPLY)?.saveJournal.batchId).toBe(batchId)
    expect(refresh).not.toHaveBeenCalled()
    expect(view.hasUnconfirmedSaveFor([originalId])).toBe(true)
    expect(document.body.textContent).toContain('保存结果未知')
    expect(authReads().filter(query => query.includes('"Name":"recordId"'))).toHaveLength(0)
    expect(buttons('申请').filter(button => !button.disabled)).toHaveLength(0)
    expect(http.saves).toHaveLength(1)
  })

  it('独立入口借我的申请身份装配 0221 与 C06D；取消与明确失败撤销新增，结果未知保留并提示核对', async () => {
    const {rows} = await open(ApplyPage, MY)
    const authKey = `${APPLY}@enterprise_app_auth@default`
    expect(rows(`${REVIEW}@Base_AppSystemList@published`)).toEqual(['APP-X', 'APP-Y', 'APP-Z'])
    await click('申请')
    expect(rows(authKey)).toHaveLength(1)
    await click('取消')
    expect(rows(authKey)).toHaveLength(0)
    http.rejectNextSave = true
    await click('申请')
    await click('提交申请')
    expect(document.body.textContent).toContain('保存失败')
    expect(rows(authKey)).toHaveLength(0)
    expect(http.saves).toHaveLength(0)
    http.failAfterWrite = true
    await click('申请')
    await click('提交申请')
    expect(document.body.textContent).toContain('保存结果未知，请核验原提交，不要重复操作')
    expect(http.saves).toHaveLength(1)
    expect(buttons('提交申请')[0]?.disabled).toBe(true)
  })

  it('申请回执丢失后可核验原批次，确认后呈现申请结果且不再派发', async () => {
    const {wrapper, runtime} = await open(ApplyPage, MY)
    await click('申请')
    http.failAfterWrite = true
    await click('提交申请')
    const view = runtime().resolveView(applyKey)
    if (!view) throw new Error('缺少原申请视图')
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(buttons('核验原申请')).toHaveLength(1)
    http.failAfterWrite = false

    await click('核验原申请')

    expect(http.saves).toHaveLength(1)
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(buttons('核验原申请')).toHaveLength(0)
    expect(submissionCard(wrapper).text()).toContain('申请提交结果')
    expect(buttons('申请').filter(button => !button.disabled).length).toBeGreaterThan(0)
  })
})

describe('申请列表', () => {
  const decisionCard = (wrapper: VueWrapper) => wrapper.get('.app-auth-submission-result')
  const decisionReads = () => authReads().filter(query => query.includes('"Name":"decisionRecordId"'))

  it.each([['INITIALIZING', '初始化中'], ['ACTIVE', '已生效'], ['FAILED', '初始化失败']])(
    '审核回执和原关系现态 %s 分开显示', async (state, label) => {
      const {wrapper} = await open(ReviewPage, REVIEW)
      await click('审核')
      http.beforeDefinitionRead = async table => {
        if (table !== 'enterprise_app_auth' || !authReads().at(-1)?.includes('"Name":"decisionRecordId"')) return
        const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1')
        if (original) original['auth_status'] = state
      }
      await click('通过')
      const card = decisionCard(wrapper)
      expect(card.text()).toContain('已收到「通过」的保存回执')
      expect(card.text()).toContain('R1')
      expect(card.text()).toContain(label)
      expect(decisionReads()).toHaveLength(1)
      expect(decisionReads()[0]).toContain('"Name":"decisionRecordId","Value":"R1"')
      expect(decisionReads()[0]).toContain('"Name":"entShortName","Value":"ME"')
      expect(decisionReads()[0]).not.toContain('"Value":"PENDING"')
      expect(http.saves).toHaveLength(1)
    },
  )

  it('审核已确认且关系读取失败，重试读取原决定目标不再次提交', async () => {
    const {wrapper} = await open(ReviewPage, REVIEW)
    await click('审核')
    http.beforeDefinitionRead = async table => {
      if (table === 'enterprise_app_auth' && authReads().at(-1)?.includes('"Name":"decisionRecordId"')) {
        throw Error('审核结果隔离读取失败')
      }
    }
    await click('不通过')
    expect(decisionCard(wrapper).text()).toContain('已收到「不通过」的保存回执')
    expect(decisionCard(wrapper).text()).toContain('审核结果隔离读取失败')
    delete http.beforeDefinitionRead
    await click('重新核对关系')
    expect(decisionCard(wrapper).text()).toContain('已拒绝')
    expect(decisionReads()).toHaveLength(2)
    expect(http.saves).toHaveLength(1)
  })

  it('待审列表刷新未响应时仍可核对原关系和更新初始化状态', async () => {
    const {wrapper} = await open(ReviewPage, REVIEW)
    await click('审核')
    let release = () => {}
    const pending = new Promise<void>(resolve => {release = resolve})
    const listRefresh = vi.fn(() => pending)
    http.beforeDefinitionRead = async table => {
      const query = authReads().at(-1)
      if (table === 'enterprise_app_auth' && http.saves.length > 0 && query?.includes('"Value":"PENDING"')
        && !query.includes('"Name":"recordId"')) await listRefresh()
    }
    try {
      buttons('通过')[0]?.click()
      await vi.waitFor(() => expect(listRefresh).toHaveBeenCalledTimes(1))
      await vi.waitFor(() => expect(decisionCard(wrapper).text()).toContain('初始化中'))
      const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1')
      if (!original) throw Error('缺少已确认的原审核关系')
      original['auth_status'] = 'ACTIVE'
      buttons('重新核对关系')[0]?.click()
      await vi.waitFor(() => expect(decisionCard(wrapper).text()).toContain('已生效'))
      expect(decisionReads()).toHaveLength(2)
      expect(http.saves).toHaveLength(1)
    } finally {release(); await settle()}
  })

  it.each(['other-enterprise', 'hidden-status'] as const)('审核结果不会接纳 %s', async mode => {
    const {wrapper} = await open(ReviewPage, REVIEW)
    await click('审核')
    http.beforeDefinitionRead = async table => {
      if (table !== 'enterprise_app_auth' || !authReads().at(-1)?.includes('"Name":"decisionRecordId"')) return
      if (mode === 'other-enterprise') {
        const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1')
        if (original) original['enterprise_id'] = 'E-THIRD'
      } else http.hiddenFieldsById['enterprise_app_auth'] = {R1: ['auth_status']}
    }
    await click('通过')
    const card = decisionCard(wrapper)
    expect(card.text()).toContain('已收到「通过」的保存回执')
    expect(card.text()).toContain('重新核对关系')
    expect(card.text()).not.toContain('R1')
    expect(card.text()).not.toContain('初始化中')
    expect(http.saves).toHaveLength(1)
  })

  it.each([
    {action: '通过', field: 'auth_status', changed: 'ACTIVE'},
    {action: '不通过', field: 'enterprise_id', changed: 'E-THIRD'},
    {action: '不通过', field: 'review_comment', changed: '待审期间申请方补充说明'},
  ])('rechecks the exact pending relation after opening the audit when $field changes', async ({action, field, changed}) => {
    const {runtime} = await open(ReviewPage, REVIEW)
    await click('审核')
    await typeInput('可选，拒绝时将写入审批意见', '本次办理意见草稿')
    const audit = runtime().resolveView(`${REVIEW}@enterprise_app_auth@audit`)
    const original = http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1')
    if (!audit || !original) throw Error('缺少原待审关系')
    original[field] = changed

    await click(action)

    expect(http.saves).toHaveLength(0)
    expect(audit.getEditingRow('R1')?.['review_comment']).toBe('本次办理意见草稿')
    expect(audit.getEditingRow('R1')?.['auth_status']).toBe('PENDING')
    expect(authReads().filter(query => query.includes('"Name":"recordId","Value":"R1"'))).toHaveLength(2)
    expect(decisionReads()).toHaveLength(0)
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('原待审关系复核失败')
  })

  it('keeps newer audit input if the draft changes while checking the pending relation', async () => {
    const {runtime} = await open(ReviewPage, REVIEW)
    await click('审核')
    await typeInput('可选，拒绝时将写入审批意见', '确认前意见')
    const audit = runtime().resolveView(`${REVIEW}@enterprise_app_auth@audit`)
    if (!audit) throw Error('缺少原审核视图')
    let release = () => {}, entered = false
    const held = new Promise<void>(resolve => {release = resolve})
    http.beforeDefinitionRead = async table => {
      if (table !== 'enterprise_app_auth' || !authReads().at(-1)?.includes('"Name":"recordId","Value":"R1"')) return
      entered = true
      await held
    }
    try {
      buttons('不通过')[0]?.click()
      await vi.waitFor(() => expect(entered).toBe(true))
      audit.updateEditingValue('R1', 'review_comment', '后来编辑的意见')
      release()
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain('审核意见已变化'))
      expect(audit.getEditingRow('R1')?.['review_comment']).toBe('后来编辑的意见')
      expect(http.saves).toHaveLength(0)
    } finally {release()}
  })

  it.each([{action: '通过', writesComment: false}, {action: '不通过', writesComment: true}])(
    'checks opinion permission only when the decision writes it ($action)', async ({action, writesComment}) => {
      const {runtime} = await open(ReviewPage, REVIEW)
      await click('审核')
      await typeInput('可选，拒绝时将写入审批意见', '本次审核意见')
      const audit = runtime().resolveView(`${REVIEW}@enterprise_app_auth@audit`)
      if (!audit) throw Error('缺少原审核视图')
      http.readonlyFields = {enterprise_app_auth: ['review_comment']}

      await click(action)

      if (writesComment) {
        expect(http.saves).toHaveLength(0)
        expect(audit.getEditingRow('R1')?.['review_comment']).toBe('本次审核意见')
        expect(document.querySelector('[role="dialog"]')?.textContent).toContain('无权修改审核意见')
      } else {
        expect(http.saves).toHaveLength(1)
        expect(http.saves[0]?.changed[0]).toMatchObject({id: 'R1', auth_status: 'INITIALIZING'})
        expect(http.saves[0]?.changed[0]).not.toHaveProperty('review_comment')
      }
    },
  )

  it.each([
    ['requested_at', '2026-11-01 10:00:00.9'],
    ['review_comment', '同一时点重申的说明'],
    ['app_id', 'APP-X'],
    ['enterprise_id', 'E-THIRD'],
  ])('审核前发现同关系的可读 %s 已变化时停在原提交之前', async (field, value) => {
    await open(ReviewPage, REVIEW)
    const original = http.records['enterprise_app_auth']!.find(row => row['id'] === 'R1')!
    original[field] = value
    await click('审核')
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog?.textContent).toContain('申请内容已变化')
    expect(dialog?.textContent).not.toContain('请批准')
    expect(buttons('不通过').filter(button => !button.disabled)).toHaveLength(0)
    expect(http.saves).toHaveLength(0)
    await click('取消')
    await click('审核')
    expect(buttons('不通过').filter(button => !button.disabled)).toHaveLength(1)
  })

  it('待审范围出现同键异企时拒绝两条结果，不开放办理', async () => {
    await open(ReviewPage, REVIEW)
    const original = http.records['enterprise_app_auth']!.find(row => row['id'] === 'R1')!
    http.records['enterprise_app_auth']?.push({...original, enterprise_id: 'E-THIRD', ent_shortname: 'THIRD', review_comment: '另一企业同键'})
    await click('审核')
    const detail = http.reads.filter(read => read.table === 'enterprise_app_auth').at(-1)?.data
    const constraints = Object.entries({source_ent: 'ME', request_type: 'REQUEST', auth_status: 'PENDING', id: 'R1'})
      .map(([field, value]) => expect.objectContaining({Field: field, Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: value}}))
    expect(detail).toMatchObject({Table: [{Filter: {Type: 'and', Filters: expect.arrayContaining(constraints)}}],
      PageParam: {index: 1, size: 2}})
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('唯一可读的原申请记录')
    expect(document.querySelector('[role="dialog"]')?.textContent).not.toContain('请批准')
    expect(document.querySelector('[role="dialog"]')?.textContent).not.toContain('另一企业同键')
    expect(buttons('不通过').filter(button => !button.disabled)).toHaveLength(0)
    expect(http.saves).toHaveLength(0)
  })

  it('审核窗口显示审核查询获准读取的原备注，意见草稿不改变摘要', async () => {
    await open(ReviewPage, REVIEW)
    await click('审核')
    const dialog = () => document.querySelector('[role="dialog"]')
    expect(dialog()?.textContent).toContain('请批准')
    await typeInput('可选，拒绝时将写入审批意见', '刚填写的处理草稿')
    expect(dialog()?.textContent).toContain('请批准')
    expect(http.saves).toHaveLength(0)
    await click('取消')
    const list = http.reads.filter(read => read.table === 'enterprise_app_auth')
    expect(list.length).toBeGreaterThan(2)
    http.hiddenFieldsById['enterprise_app_auth'] = {R1: ['review_comment']}
    await click('审核')
    expect(document.body.textContent).toContain('请批准')
    expect(dialog()?.textContent).not.toContain('请批准')
    expect(dialog()?.querySelector('[placeholder="可选，拒绝时将写入审批意见"]')).toBeNull()
    expect(http.saves).toHaveLength(0)
  })

  it.each(['不通过', '通过'])('preserves a newer audit draft after a declined formal decision %s', async label => {
    const {runtime} = await open(ReviewPage, REVIEW)
    await click('审核')
    const audit = runtime().resolveView(`${REVIEW}@enterprise_app_auth@audit`)
    if (!audit) throw Error('缺少原审核视图')
    await declineAfterAnotherDraft(audit, 'R1', label)
    expect(audit.getEditingRow('R1')?.['review_comment']).toBe('后来编辑的申请草稿')
    expect(audit.dataSet?.saveJournal.batchId).toBeNull()
    expect(buttons(label)).toHaveLength(1)
    expect(http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1')?.['auth_status']).toBe('PENDING')
    expect(http.saves).toHaveLength(0)
  })
  it.each([['auth_status', 'ACTIVE'], ['source_ent', 'OTHER'], ['request_type', 'GRANT'], ['hidden request_type', null]])('refuses to start a review with an invalid pending scope (%s)', async (field, value) => {
    const {runtime, rows} = await open(ReviewPage, REVIEW)
    expect(rows(`${REVIEW}@enterprise_app_auth@default`)).toEqual(['R1'])
    const original = http.records['enterprise_app_auth']!.find(row => row['id'] === 'R1')!
    if (value === null) http.hiddenFieldsById['enterprise_app_auth'] = {R1: ['request_type']}
    else original[field] = value

    await click('审核')

    const audit = runtime().resolveView(`${REVIEW}@enterprise_app_auth@audit`)!
    expect(audit.hasEditingChanges()).toBe(false)
    expect(audit.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(buttons('通过').filter(button => !button.disabled)).toHaveLength(0)
    expect(buttons('不通过').filter(button => !button.disabled)).toHaveLength(0)
    expect(document.body.textContent).toContain('待审范围')
    expect(http.saves).toHaveLength(0)
  })

  it('audits the original request with separately named main and company tables', async () => {
    const original = pagedataText[REVIEW]!
    const {enterprise_app_auth: requestRows, Base_Enterprise_Info: companyRows, ...other} = reviewRequests.tables
    pagedataText[REVIEW] = JSON.stringify({...reviewRequests, tables: {requestRows, companyRows, ...other}})
    try {
      const {wrapper, observed, runtime, rows} = await open(ReviewPage, REVIEW)
      const renderer = wrapper.getComponent(SparkPageRenderer)
      const current = runtime()
      expect(renderer.props('pageRuntime')).toBe(current)
      expect(current.call.scenarioIds).toEqual([REVIEW])
      const rule = SparkNodeTree.fromRuleJson(current.materialize().rule)
      expect(rule.findByType({type: 'r-table'}).total).toBe(1)
      expect(rule.findByType({type: 'r-dialog'}).total).toBe(1)
      expect(rule.findByType({type: 'r-form'}).total).toBe(1)
      expect(rule.findByType({type: 'r-detail'}).total).toBe(1)
      const listKey = `${REVIEW}@enterprise_app_auth@default`
      const auditKey = `${REVIEW}@enterprise_app_auth@audit`
      const requests = current.getDataSet(REVIEW)
      const listView = current.resolveView(listKey)
      const auditView = current.resolveView(auditKey)
      expect(listView).toBeDefined()
      expect(auditView).toBeDefined()
      expect(listView).toBe(requests?.getView('requestRows', 'default'))
      expect(auditView).toBe(requests?.getView('requestRows', 'audit'))
      expect(auditView).not.toBe(listView)
      expect(renderer.getComponent(RendererTable).props('dataViewKey')).toBe(listKey)
      const companyView = runtime().resolveView(`${REVIEW}@Base_Enterprise_Info@byShortName`)
      expect(companyView?.tableName).toBe('companyRows')
      expect(companyView?.rows.some(row => row['ShortName'] === 'OTHER')).toBe(true)
      expect(rows(`${REVIEW}@enterprise_app_auth@default`)).toEqual(['R1'])
      await click('审核')
      expect(observed.size).toBe(1)
      const forms = renderer.getComponent(RendererDialog).findAllComponents(RendererForm)
      expect(forms.map(form => [form.props('dataViewKey'), form.props('contextRowId')]))
        .toEqual([[auditKey, 'R1']])
      const summary = renderer.getComponent(RendererDialog).getComponent(RendererDetail)
      expect(summary.props('dataViewKey')).toBe(auditKey)
      expect(summary.props('contextDataMember')).toBe('currentRow')
      expect(auditView?.queryContext['recordId']).toBe('R1')
      expect(auditView?.queryContext['entShortName']).toBe('ME')
      const detailRequest = authReads().find(request => request.includes('"recordId"'))
      expect(detailRequest).toContain('{"Name":"recordId","Value":"R1"}')
      expect(detailRequest).toContain('{"Name":"entShortName","Value":"ME"}')
      expect(rows(auditKey)).toEqual(['R1'])
      expect(document.body.textContent).toContain('拒绝原因（不通过时填写）')
      await click('通过')
      expect(http.saves).toEqual([{table: 'enterprise_app_auth', added: [], deleted: [],
        changed: [expect.objectContaining({id: 'R1', auth_status: 'INITIALIZING'})]}])
      expect(rows(`${REVIEW}@enterprise_app_auth@default`)).toEqual([])
    } finally {
      pagedataText[REVIEW] = original
    }
  })

  it('常驻范围只列来源为本企业的待审批 REQUEST；通过只写 INITIALIZING 与操作人', async () => {
    const {wrapper, rows} = await open(ReviewPage, REVIEW)
    expect(rows(`${REVIEW}@enterprise_app_auth@default`)).toEqual(['R1'])
    const audit = wrapper.findAllComponents(RendererButton).find(item => item.props('label') === '审核')
    expect(typeof audit?.props('dataViewKey')).toBe('string')
    expect(audit?.props('dataViewKey')).toBe(`${REVIEW}@enterprise_app_auth@default`)
    for (const expected of ['他企业', '我的应用[mine]', '请批准']) expect(document.body.textContent).toContain(expected)
    await click('审核')
    expect(document.body.textContent).toContain('拒绝原因（不通过时填写）')
    await click('通过')
    expect(http.saves).toHaveLength(1)
    expect(http.saves[0]?.changed).toEqual([expect.objectContaining({id: 'R1', auth_status: 'INITIALIZING', operator: 'U1'})])
    expect(http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1')?.['review_comment']).toBe('请批准')
    expect(rows(`${REVIEW}@enterprise_app_auth@default`)).toEqual([])
  })

  it('审核确认拒绝同键后继读取，关闭后可从新读取重新审核', async () => {
    const {runtime} = await open(ReviewPage, REVIEW)
    await click('审核')
    await typeInput('可选，拒绝时将写入审批意见', '本次的拒绝原因')
    const list = runtime().resolveView(`${REVIEW}@enterprise_app_auth@default`)!
    expect((await list.requestRefresh({defer: false})).refreshStatus).toBe('read')
    await click('不通过')
    expect(http.saves).toHaveLength(0)
    expect(document.body.textContent).toContain('原查询身份或行已变化')
    await click('取消')
    await click('审核')
    await click('不通过')
    expect(http.saves).toHaveLength(1)
    expect(http.saves[0]?.changed).toEqual([expect.objectContaining({id: 'R1', auth_status: 'REJECTED'})])
    expect(http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1')?.['review_comment']).toBe('请批准')
  })

  it('keeps a lost review receipt recoverable by its original key after the request leaves PENDING', async () => {
    const {runtime} = await open(ReviewPage, REVIEW)
    await click('审核')
    const audit = runtime().resolveView(`${REVIEW}@enterprise_app_auth@audit`)!
    const dataSet = audit.dataSet!
    http.failAfterWrite = true
    await click('不通过')
    expect(document.body.textContent).toContain('保存结果未知')
    expect(audit.hasUnconfirmedSaveFor(['R1'])).toBe(true)
    expect(decisionReads()).toHaveLength(0)
    expect(buttons('不通过')[0]?.disabled).toBe(true)
    expect(http.saves).toHaveLength(1)
    expect(http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1')?.['auth_status']).toBe('REJECTED')

    const batchId = dataSet.saveJournal.batchId
    if (!batchId) throw Error('缺少原审核批次')
    const recovered = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [audit], readbackViews: []})
    expect(recovered.settlement).toBe('confirmed')
    expect(audit.hasUnconfirmedSaveFor(['R1'])).toBe(false)
    expect(http.saves).toHaveLength(1)
  })

  it('审核回执丢失后可在窗口内核验原审核，确认后呈现原决定结果且不再派发', async () => {
    const {wrapper, runtime} = await open(ReviewPage, REVIEW)
    await click('审核')
    const audit = runtime().resolveView(`${REVIEW}@enterprise_app_auth@audit`)!
    http.failAfterWrite = true
    await click('不通过')
    expect(audit.hasUnconfirmedSaveFor(['R1'])).toBe(true)
    expect(buttons('不通过')[0]?.disabled).toBe(true)
    expect(buttons('核验原审核')).toHaveLength(1)
    http.failAfterWrite = false

    await click('核验原审核')

    expect(http.saves).toHaveLength(1)
    expect(audit.hasUnconfirmedSave).toBe(false)
    expect(buttons('核验原审核')).toHaveLength(0)
    expect(decisionCard(wrapper).text()).toContain('已收到「不通过」的保存回执')
    expect(decisionCard(wrapper).text()).toContain('已拒绝')
    expect(decisionReads().at(-1)).toContain('"Name":"decisionRecordId","Value":"R1"')
  })

  it('不通过写 REJECTED，留空保留申请说明，填写时写入拒绝原因；取消不写入', async () => {
    http.records['enterprise_app_auth']?.push({...http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1'), id: 'R4', review_comment: '第二条'})
    await open(ReviewPage, REVIEW)
    await click('审核')
    await typeInput('可选，拒绝时将写入审批意见', '暂不开放')
    await click('取消')
    expect(http.saves).toHaveLength(0)
    await click('审核')
    await click('不通过')
    expect(http.saves[0]?.changed).toEqual([expect.objectContaining({id: 'R1', auth_status: 'REJECTED', operator: 'U1'})])
    expect(http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1')?.['review_comment']).toBe('请批准')
    await click('审核')
    await typeInput('可选，拒绝时将写入审批意见', '暂不开放')
    await click('不通过')
    expect(http.saves[1]?.changed).toEqual([expect.objectContaining({id: 'R4', auth_status: 'REJECTED', review_comment: '暂不开放'})])
  })
})

describe('授权操作的原登录', () => {
  it.each(['审核', '取消申请', '申请'] as const)('原列表加载后重新登录不得从旧行发起%s', async action => {
    await open(action === '审核' ? ReviewPage : action === '申请' ? ApplyPage : MyPage, action === '审核' ? REVIEW : MY)
    const before = authReads().length
    authenticationGeneration++
    await click(action)
    expect(authReads()).toHaveLength(before)
    expect(http.saves).toHaveLength(0)
    if (action === '申请') expect(buttons('提交申请')).toHaveLength(0)
  })

  it.each(['申请', '审核'] as const)('%s 在首次派发前重新读取同键来源时零写入', async kind => {
    const apply = kind === '申请'
    const {runtime} = await open(apply ? ApplyPage : ReviewPage, apply ? MY : REVIEW)
    await click(kind)
    const source = runtime().resolveView(`${REVIEW}@${apply ? 'Base_AppSystemList@published' : 'enterprise_app_auth@default'}`)
    const write = runtime().resolveView(apply ? `${APPLY}@enterprise_app_auth@default` : `${REVIEW}@enterprise_app_auth@audit`)
    const dataSet = write?.dataSet
    if (!source || !dataSet) throw Error('缺少原来源视图或保存视图')
    const oldKeys = source.rows.map(row => source.getPkKey(row))
    expect(oldKeys.length).toBeGreaterThan(0)
    const save = dataSet.saveRecord.bind(dataSet)
    const dispatch = vi.spyOn(dataSet, 'saveRecord').mockImplementationOnce(async (...args) => {
      await source.requestRefresh({defer: false})
      return save(...args)
    })
    await click(apply ? '提交申请' : '不通过')
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(source.rows.map(row => source.getPkKey(row))).toEqual(oldKeys)
    expect(http.saves).toHaveLength(0)
  })

  it('重新登录后不提交此前打开的申请草稿', async () => {
    await open(ApplyPage, MY)
    await click('申请')
    authenticationGeneration++
    await click('提交申请')
    expect(http.saves).toHaveLength(0)
  })

  it('确认期间重新登录时不再读取或提交原取消申请', async () => {
    await open(MyPage, MY)
    const reads = authReads().length
    confirmBox.mockImplementationOnce(async () => {authenticationGeneration++; return 'confirm'})
    await click('取消申请')
    expect(authReads()).toHaveLength(reads)
    expect(http.saves).toHaveLength(0)
  })

  it('重新登录后不从已确认的取消申请回读原关系', async () => {
    const {wrapper} = await open(MyPage, MY)
    await click('取消申请')
    const result = wrapper.get('.app-auth-submission-result')
    expect(result.text()).toContain('已取消')
    const reads = authReads().length
    authenticationGeneration++
    await click('重新核对关系')
    expect(authReads()).toHaveLength(reads)
    expect(result.text()).not.toContain('已取消')
    expect(http.saves).toHaveLength(1)
  })

  it('重新登录后不从已生效的申请结果进入应用', async () => {
    await open(ApplyPage, MY)
    await click('申请')
    http.confirmRequest = () => ({id: 'R-SAVED', enterprise_id: 'E-ME', ent_shortname: 'ME', app_id: 'APP-X',
      source_ent: 'OTHER', request_type: 'REQUEST', auth_status: 'ACTIVE', operator: null})
    await click('提交申请')
    authenticationGeneration++
    await click('进入应用')
    expect(openBusinessHome).not.toHaveBeenCalled()
    expect(http.saves).toHaveLength(1)
  })

  it('重新登录后不显示迟到的审核关系回读', async () => {
    const {wrapper} = await open(ReviewPage, REVIEW)
    await click('审核')
    await click('不通过')
    const result = wrapper.get('.app-auth-submission-result')
    expect(result.text()).toContain('已拒绝')
    http.beforeDefinitionRead = async table => {
      if (table === 'enterprise_app_auth' && authReads().at(-1)?.includes('"Name":"decisionRecordId"')) authenticationGeneration++
    }
    await click('重新核对关系')
    expect(result.text()).not.toContain('已拒绝')
    expect(http.saves).toHaveLength(1)
  })
})

describe('功能页运行实例的伙伴空间', () => {
  const probe = (options: Partial<Parameters<typeof useFeaturePageRuntime>[0]>) => defineComponent({setup() {
    const state = useFeaturePageRuntime({scenarioId: MY, modelName: 'enterprise_app_auth', componentType: 'probe', title: '探针',
      queryContext: () => ({enterpriseId: 'E-ME', entShortName: 'ME'}), ...options})
    return () => h('p', state.error.value || (state.ready.value ? 'ready' : ''))
  }})

  it.each([[[MY]], [[APPLY, APPLY]], [['']]])('拒绝与主空间相同、重复或空的伙伴空间 %j', async peers => {
    await open(probe({peerScenarioIds: peers}), MY)
    expect(document.body.textContent).toContain('探针伙伴数据空间身份无效或重复')
    expect(authReads()).toHaveLength(0)
  })

  it('选项视图缺失时入口失败，不提供运行实例', async () => {
    await open(probe({peerScenarioIds: [APPLY], optionViews: [`${APPLY}@Base_Enterprise_Info@missing`]}), MY)
    expect(document.body.textContent).toContain(`探针缺少正式选项视图 ${APPLY}@Base_Enterprise_Info@missing`)
  })
})
