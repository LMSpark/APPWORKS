import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import ElementPlus from 'element-plus'
import {createMemoryHistory, createRouter} from 'vue-router'
import {defineComponent, h} from 'vue'
import {readFileSync} from 'node:fs'
import {DataSet, bindDataSetCommandSubmit, bindDataSetReadonlyCommandQuery} from '@spark-appworks/spark-data'
import { LowcodeApiError, PlatformAuthResource } from '@/platform-adapters/api'
import { LOGIN_STARTUP_NOTICE } from '@/services/tenant/enterprise-session-startup'
import {FieldSelect, FieldText, PAGE_SERVICE, RendererButton, RendererDrawer, Spark, registerAllRenderers, useSparkComponent, type PageServiceCapability} from '@spark-appworks/spark-component'
import LoginView from '@/views/platform/LoginView.vue'

const state = vi.hoisted(() => ({
  captureAuthenticationScope: vi.fn(() => (): boolean => true),
  login: vi.fn(async (_credentials: unknown) => ({})),
  listEnterprises: vi.fn(async () => [{id: 'E1', name: '领码科技', shortName: 'lingma', shortCode: 'LM'}]),
  registerUser: vi.fn(async (_input: unknown) => ({raw: {userId: 'U1'}})),
  registerEnterprise: vi.fn(async (_input: unknown) => ({raw: {rowid: 'E1'}})),
  sendVerificationCode: vi.fn(async (_request: unknown) => undefined),
  reload: vi.fn(async () => undefined),
  landing: vi.fn(async (): Promise<void | (() => boolean)> => undefined),
  dataSets: new Set<DataSet>(),
}))

vi.mock('@/platform-adapters/data-space/lowcode-public-scenario', () => ({
  loadLowcodePublicScenario: async ({scenarioId, assertCurrent}: {scenarioId: string; assertCurrent: () => void}) => {
    const config: unknown = JSON.parse(readFileSync('config/pages/platform/login/pagedata.json', 'utf8'))
    if (typeof config !== 'object' || config === null || !('tables' in config)) throw Error('bad pagedata')
    const dataSet = DataSet.fromJson({scenarioId, tables: config.tables})
    state.dataSets.add(dataSet)
    const resource = new PlatformAuthResource({platform: state, assertCurrent})
    const view = (name: string) => {const found = dataSet.getView(name); if (!found) throw Error(name); return found}
    bindDataSetReadonlyCommandQuery(view('EnterpriseCatalog'), resource.enterpriseCatalog(view('EnterpriseCatalog')))
    bindDataSetCommandSubmit(view('LoginRequest'), resource.login(view('LoginRequest')))
    bindDataSetCommandSubmit(view('UserRegistrationRequest'), resource.userRegistration(view('UserRegistrationRequest')))
    bindDataSetCommandSubmit(view('EnterpriseRegistrationRequest'), resource.enterpriseRegistration(view('EnterpriseRegistrationRequest')))
    bindDataSetCommandSubmit(view('VerificationCodeRequest'), resource.verificationCode(view('VerificationCodeRequest')))
    return dataSet
  },
}))
vi.mock('@/platform-adapters/project/project-shell', () => ({reloadAndSyncNavigation: state.reload}))
vi.mock('@/services/tenant/enterprise-landing', () => ({enterEnterpriseLanding: state.landing}))

const wrappers: VueWrapper[] = []
beforeEach(() => {
  registerAllRenderers()
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  state.dataSets.clear()
  localStorage.clear(); sessionStorage.clear()
  vi.clearAllMocks(); vi.unstubAllGlobals()
})

async function open(startupNotice?: string) {
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/', component: defineComponent({setup: () => () => h('div')})}]})
  const pageService: PageServiceCapability = {
    copyText: async () => {},
    showMessage: vi.fn(),
    showConfirm: async () => true,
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
    uploadFiles: async () => { throw new Error('login fixture must not upload') },
    showLoading: () => {},
    navigate: () => {},
  }
  const Host = defineComponent({
    setup() {
      const {sparkProvide} = useSparkComponent({type: 'login-view-test-host'})
      sparkProvide(PAGE_SERVICE, pageService)
      return () => h(LoginView)
    },
  })
  const wrapper = mount(Host, {attachTo: document.body, global: {plugins: [ElementPlus, Spark.createPlugin(), router],
    ...(startupNotice ? {provide:{[LOGIN_STARTUP_NOTICE]:() => startupNotice}} : {}),
  }})
  wrappers.push(wrapper)
  const input = (placeholder: string, scope: ParentNode = document.body) => {
    const found = scope.querySelector<HTMLInputElement>(`input[placeholder="${placeholder}"]`)
    if (!found) throw new Error(`输入框不存在: ${placeholder}`)
    return found
  }
  await vi.waitFor(() => input('密码', wrapper.element))
  const type = async (placeholder: string, value: string, scopeSelector?: string) => {
    const scope = scopeSelector ? document.body.querySelector(scopeSelector) : document.body
    if (!scope) throw new Error(`区域不存在: ${scopeSelector}`)
    const target = input(placeholder, scope); target.value = value
    target.dispatchEvent(new Event('input')); target.dispatchEvent(new Event('change'))
    await flushPromises()
  }
  const click = async (label: string, drawerTitle?: string) => {
    const host = drawerTitle ? wrapper.findAllComponents(RendererDrawer).find(item => item.props('title') === drawerTitle) : wrapper
    if (!host) throw new Error(`抽屉不存在: ${drawerTitle}`)
    const found = host.findAllComponents(RendererButton).find(item => item.props('label') === label)
    if (!found) throw new Error(`按钮不存在: ${label}`)
    await found.get('button').trigger('click')
  }
  return {wrapper, input, type, click, pageService}
}

describe('LoginView on the public login scenario', () => {
  it('shows the startup recovery notice alongside an available login form', async () => {
    const {wrapper, input} = await open('此标签页的登录记录已损坏，请重新登录。')
    expect(wrapper.text()).toContain('此标签页的登录记录已损坏，请重新登录。')
    expect(input('密码', wrapper.element).disabled).toBe(false)
    expect(state.login).not.toHaveBeenCalled()
  })

  it('withholds the sent message and cooldown when the code command was withdrawn', async () => {
    sessionStorage.setItem('spark_login_tab', 'register')
    const f=await open()
    await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(1))
    await f.type('企业英文简称','lingma','.el-drawer')
    await f.type('验证邮箱','b@example.com','.el-drawer')
    const view=[...state.dataSets][0]?.getView('VerificationCodeRequest')
    if(!view)throw Error('Missing verification command')
    const add=view.addRow.bind(view)
    const drop=vi.spyOn(view,'addRow').mockImplementationOnce(async input=>{
      const row=await add(input),id=view.getPkKey(row)
      if(id===undefined)throw Error('Missing code command key')
      view.discardPendingChanges([id])
      return row
    })
    try{
      await f.click('发送验证码')
      await vi.waitFor(() => expect(f.pageService.showMessage).toHaveBeenCalledWith('原记录没有已确认的保存回执','error'))
      expect(drop).toHaveBeenCalledOnce()
      expect(state.sendVerificationCode).not.toHaveBeenCalled()
      expect(f.pageService.showMessage).not.toHaveBeenCalledWith('验证码已发送','success')
      await f.click('发送验证码')
      await vi.waitFor(() => expect(f.pageService.showMessage).toHaveBeenCalledWith('验证码已发送','success'))
      expect(state.sendVerificationCode).toHaveBeenCalledOnce()
    }finally{drop.mockRestore()}
  })


  it.each(['spark_login_enterprise', 'spark_login_tab'])('keeps login and registration available without %s', async blocked => {
    const original = Storage.prototype.getItem
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key) {
      if (key === blocked) throw new Error('preference unavailable')
      return original.call(this, key)
    })
    try {
      const f = await open()
      await f.click('注册账号')
      await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(1))
      expect(state.login).not.toHaveBeenCalled()
    } finally { read.mockRestore() }
  })

  it('enters the enterprise exactly once even when saving the preference fails', async () => {
    localStorage.setItem('spark_login_enterprise', 'lingma')
    const f = await open()
    await f.type('登录账号', 'alice')
    await f.type('密码', 'secret1')
    const original = Storage.prototype.setItem
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === 'spark_login_enterprise') throw new Error('preference unavailable')
      original.call(this, key, value)
    })
    try {
      await f.click('登 录')
      await vi.waitFor(() => expect(state.landing).toHaveBeenCalledOnce())
      expect(state.login).toHaveBeenCalledOnce()
    } finally { write.mockRestore() }
  })

  it('hands a confirmed login directly to the enterprise landing before any navigation refresh can close the login page', async () => {
    localStorage.setItem('spark_login_enterprise', 'lingma')
    const f = await open()
    expect(f.wrapper.findComponent(FieldSelect).props('optionDataViewKey')).toContain('EnterpriseCatalog')
    await f.type('登录账号', 'alice')
    await f.type('密码', 'secret1')
    let completeLogin: (() => void) | undefined
    const response = new Promise<Record<string, never>>(resolve => {
      completeLogin = () => resolve({})
    })
    state.login.mockImplementationOnce(() => response)
    try {
      await f.click('登 录')
      await vi.waitFor(() => expect(state.login).toHaveBeenCalledOnce())
      expect(state.landing).not.toHaveBeenCalled()
    } finally {
      completeLogin?.()
    }
    await vi.waitFor(() => expect(state.landing).toHaveBeenCalledOnce())
    expect(state.login).toHaveBeenCalledWith({enterpriseName: 'lingma', account: 'alice', password: 'secret1'})
    expect(state.reload).not.toHaveBeenCalled()
    expect(localStorage.getItem('spark_login_enterprise')).toBe('lingma')
  })

  it('shows an explicit rejection, reopens a fresh login command with the same account, and retries', async () => {
    localStorage.setItem('spark_login_enterprise', 'lingma')
    state.login.mockRejectedValueOnce(new LowcodeApiError(401, '账号或密码错误'))
    const f = await open()
    await f.type('登录账号', 'alice')
    await f.type('密码', 'bad')
    await f.click('登 录')
    await vi.waitFor(() => expect(f.wrapper.get('[role="alert"]').text()).toContain('账号或密码错误'))
    expect(state.reload).not.toHaveBeenCalled()
    expect(f.input('登录账号').value).toBe('alice')
    expect(f.input('密码').value).toBe('')
    const [dataSet] = state.dataSets
    expect(dataSet?.getView('LoginRequest')?.rows).toHaveLength(1)
    await f.type('密码', 'secret1')
    await f.click('登 录')
    await vi.waitFor(() => expect(state.landing).toHaveBeenCalledOnce())
    expect(state.login).toHaveBeenLastCalledWith({enterpriseName: 'lingma', account: 'alice', password: 'secret1'})
  })

  it('falls back to a text input when the enterprise directory is unavailable', async () => {
    state.listEnterprises.mockRejectedValueOnce(new Error('目录不可达'))
    const f = await open()
    expect(f.wrapper.text()).toContain('企业目录暂不可用')
    expect(f.wrapper.findComponent(FieldSelect).exists()).toBe(false)
    expect(f.input('企业英文简称')).toBeTruthy()
  })

  it('opens registration in a drawer from the home-page request and keeps the login card single-purpose', async () => {
    sessionStorage.setItem('spark_login_tab', 'register')
    const f = await open()
    expect(sessionStorage.getItem('spark_login_tab')).toBeNull()
    await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(1))
    const drawers = f.wrapper.findAllComponents(RendererDrawer)
    expect(drawers).toHaveLength(1)
    expect(drawers[0]?.props('title')).toBe('注册账号')
    expect(f.wrapper.findAllComponents(FieldText).filter(item => item.element.closest('.login-card')).map(item => item.props('field'))).toEqual(['account', 'password'])
    await f.click('注册租户')
    await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererDrawer).map(item => item.props('title'))).toEqual(['注册账号', '注册租户']))
  })

  it('registers a user from the drawer, sends a code through the command view, and signs in', async () => {
    const f = await open()
    await f.click('注册账号')
    const drawer = '.el-drawer'
    await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(1))
    await f.type('企业英文简称', 'lingma', drawer)
    await f.type('登录账号', 'bob', drawer)
    await f.type('显示名称', 'Bob', drawer)
    await f.type('验证邮箱', 'b@example.com', drawer)
    await f.click('发送验证码')
    await vi.waitFor(() => expect(f.pageService.showMessage).toHaveBeenCalledWith('验证码已发送','success'))
    expect(state.sendVerificationCode).toHaveBeenCalledWith({enterpriseName: 'lingma', channel: 'EMAIL', account: 'b@example.com', scene: 'REGISTER'})
    await f.type('验证码', '123456', drawer)
    await f.type('至少 6 位', 'secret1', drawer)
    await f.type('再次输入密码', 'secret1', drawer)
    await f.click('注册')
    await vi.waitFor(() => expect(state.landing).toHaveBeenCalledOnce())
    expect(state.registerUser).toHaveBeenCalledWith(expect.objectContaining({enterpriseName: 'lingma', account: 'bob', email: 'b@example.com'}))
    expect(state.login).toHaveBeenCalledWith({enterpriseName: 'lingma', account: 'bob', password: 'secret1'})
    await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(0))
  })

  it('keeps the existing enterprise login rules for a short name containing a digit', async () => {
    state.listEnterprises.mockRejectedValueOnce(new Error('目录不可达'))
    const f = await open()
    await f.type('企业英文简称', 'Acme2')
    await f.type('登录账号', 'alice')
    await f.type('密码', 'secret1')
    await f.click('登 录')
    await vi.waitFor(() => expect(state.login).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({enterpriseName: 'Acme2'})))
  })

  it('does not use the new tenant or preferred login as the issuer when the platform cannot resolve it', async () => {
    state.sendVerificationCode.mockRejectedValueOnce(new Error('服务端尚未确认入驻发码企业'))
    localStorage.setItem('spark_login_enterprise', 'lingma')
    const f = await open()
    await f.click('注册租户')
    await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(1))
    await f.type('如 Acme', 'Acme', '.el-drawer')
    await f.type('管理员手机号', '13800000000', '.el-drawer')
    await f.click('发送验证码')
    await vi.waitFor(() => expect(f.pageService.showMessage).toHaveBeenCalledWith(expect.stringContaining('入驻发码企业'), 'error'))
    expect(state.sendVerificationCode).toHaveBeenCalledExactlyOnceWith({scene:'REGISTER_ENT', channel:'MOBILE', account:'13800000000'})
    expect(f.pageService.showMessage).not.toHaveBeenCalledWith('验证码已发送', 'success')
    expect(f.wrapper.findAllComponents(RendererButton).some(item => item.props('label')?.includes('秒后重发'))).toBe(false)
  })

  it.each(['Acme2', 'Ac_me', 'Ac-me', 'Ac me', 'Ab', 'A'.repeat(33)])('rejects invalid new short name %s before registration', async shortName => {
    const {drawer} = await submitTenant(shortName)
    await vi.waitFor(() => expect(document.body.querySelector(drawer)?.textContent).toContain('英文字母'))
    expect(state.registerEnterprise).not.toHaveBeenCalled()
    expect(state.login).not.toHaveBeenCalled()
  })

  it.each(['Abc', 'A'.repeat(32)])('reuses the exact accepted short name %s for login', async shortName => {
    await submitTenant(shortName)
    await vi.waitFor(() => expect(state.login).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({enterpriseName: shortName})))
    expect(state.registerEnterprise).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({domainKey: shortName}))
  })

  async function submitTenant(shortName = 'Acme') {
    const f = await open()
    await f.click('注册租户')
    const drawer = '.el-drawer'
    await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(1))
    await f.type('如 Acme', shortName, drawer)
    await f.type('企业英文名称', 'New App', drawer)
    await f.type('企业中文名称', '新应用', drawer)
    await f.type('企业中文简称', '新应用', drawer)
    await f.type('至少 6 位', 'Example7!', drawer)
    await f.type('管理员手机号', '13800000000', drawer)
    await f.type('验证码', '000000', drawer)
    await f.click('注册租户', '注册租户')
    return {f, drawer}
  }

  it('separates a tenant registration receipt from activation when automatic login fails', async () => {
    state.login.mockRejectedValueOnce(new LowcodeApiError(500, '企业待审核'))
    const {f} = await submitTenant()
    await vi.waitFor(() => expect(f.pageService.showMessage).toHaveBeenCalledWith(
      expect.stringContaining('企业开通状态请向平台核实'), 'warning'))
    expect(state.registerEnterprise).toHaveBeenCalledOnce()
    expect(state.login).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({enterpriseName: 'Acme'}))
  })

  it('shows the tenant receipt without navigating when a newer login takes over', async () => {
    let current = true
    state.captureAuthenticationScope.mockImplementationOnce(() => () => current)
    state.registerEnterprise.mockImplementationOnce(async () => {
      current = false
      return {raw: {rowid: 'E1'}}
    })
    const {f} = await submitTenant()
    await vi.waitFor(() => expect(f.pageService.showMessage).toHaveBeenCalledWith(
      expect.stringContaining('登录状态已变化'), 'warning'))
    expect(state.registerEnterprise).toHaveBeenCalledOnce()
    expect(state.login).not.toHaveBeenCalled()
    expect(state.landing).not.toHaveBeenCalled()
    expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(0)
  })

  it('keeps the tenant drawer open after an explicit rejection with the non-secret inputs and an empty password', async () => {
    state.registerEnterprise.mockRejectedValueOnce(new LowcodeApiError(400, '验证码错误'))
    const {f, drawer} = await submitTenant()
    await vi.waitFor(() => expect(document.body.querySelector(`${drawer} [role="alert"]`)?.textContent).toContain('验证码错误'))
    expect(state.registerEnterprise).toHaveBeenCalledOnce()
    expect(state.login).not.toHaveBeenCalled()
    const scope = document.body.querySelector(drawer) ?? document.body
    expect(f.input('如 Acme', scope).value).toBe('Acme')
    expect(f.input('管理员手机号', scope).value).toBe('13800000000')
    expect(f.input('验证码', scope).value).toBe('')
    expect(f.input('至少 6 位', scope).value).toBe('')
    const [dataSet] = state.dataSets
    expect(dataSet?.getView('EnterpriseRegistrationRequest')?.rows).toHaveLength(1)
  })
  it('preserves a pending registerUser command when reopening the drawer', async () => {
    state.registerUser.mockRejectedValueOnce(new Error('timeout'))
    const f = await open()
    await f.click('注册账号')
    const drawer = '.el-drawer'
    await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(1))
    await f.type('企业英文简称', 'lingma', drawer)
    await f.type('登录账号', 'bob', drawer)
    await f.type('显示名称', 'Bob', drawer)
    await f.type('验证邮箱', 'b@example.com', drawer)
    await f.click('发送验证码')
    await vi.waitFor(() => expect(f.pageService.showMessage).toHaveBeenCalledWith('验证码已发送','success'))
    expect(state.sendVerificationCode).toHaveBeenCalledWith({enterpriseName: 'lingma', channel: 'EMAIL', account: 'b@example.com', scene: 'REGISTER'})
    await f.type('验证码', '123456', drawer)
    await f.type('至少 6 位', 'secret1', drawer)
    await f.type('再次输入密码', 'secret1', drawer)
    await f.click('注册')
    const pending = () => expect(document.body.querySelector(drawer)?.textContent).toContain('返回登录')
    await vi.waitFor(pending)
    await f.click('返回登录', '注册账号')
    await vi.waitFor(() => expect(f.wrapper.findComponent(RendererDrawer).props('modelValue')).toBe(false))
    await f.click('注册账号')
    await vi.waitFor(() => expect(f.wrapper.findComponent(RendererDrawer).props('modelValue')).toBe(true))
    await vi.waitFor(pending)
    expect(state.registerUser).toHaveBeenCalledOnce()
    expect(state.login).not.toHaveBeenCalled()
  })
  it('preserves a pending registerEnterprise command when reopening the drawer', async () => {
    state.registerEnterprise.mockRejectedValueOnce(new Error('timeout'))
    const {f, drawer} = await submitTenant()
    const pending = () => expect(document.body.querySelector(drawer)?.textContent).toContain('返回登录')
    await vi.waitFor(pending)
    await f.click('返回登录', '注册租户')
    await vi.waitFor(() => expect(f.wrapper.findComponent(RendererDrawer).props('modelValue')).toBe(false))
    await f.click('注册租户')
    await vi.waitFor(() => expect(f.wrapper.findComponent(RendererDrawer).props('modelValue')).toBe(true))
    await vi.waitFor(pending)
    expect(state.registerEnterprise).toHaveBeenCalledOnce()
    expect(state.login).not.toHaveBeenCalled()
  })
  it.each([['注册账号','UserRegistrationRequest'],['注册租户','EnterpriseRegistrationRequest']] as const)(
    'merges simultaneous opens of %s into one command', async (label,table) => {
      const f=await open()
      await Promise.all([f.click(label),f.click(label)])
      await flushPromises()
      expect([...state.dataSets][0]?.getView(table)?.rows).toHaveLength(1)
      expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(1)
    })

  it('clears the verification code on a rejected user registration',async()=>{
    state.registerUser.mockRejectedValueOnce(new LowcodeApiError(400,'验证码错误'))
    const f=await open()
    await f.click('注册账号')
    const drawer='.el-drawer'
    await vi.waitFor(()=>expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(1))
    await f.type('企业英文简称','lingma',drawer)
    await f.type('登录账号','bob',drawer)
    await f.type('显示名称','Bob',drawer)
    await f.type('验证邮箱','b@example.com',drawer)
    await f.type('验证码','123456',drawer)
    await f.type('至少 6 位','secret1',drawer)
    await f.type('再次输入密码','secret1',drawer)
    await f.click('注册')
    await vi.waitFor(()=>expect(document.body.querySelector('.el-drawer [role="alert"]')?.textContent).toContain('验证码错误'))
    const scope=document.body.querySelector(drawer)??document.body
    expect(f.input('验证邮箱',scope).value).toBe('b@example.com')
    expect(f.input('验证码',scope).value).toBe('')
    expect(f.input('至少 6 位',scope).value).toBe('')
    expect(state.registerUser).toHaveBeenCalledOnce()
    expect(state.login).not.toHaveBeenCalled()
  })
})

describe('enterprise preference and current directory', () => {
  it.each(['absent', 'unavailable'])('does not prefill an unverified enterprise when %s', async mode => {
    localStorage.setItem('spark_login_enterprise', 'old-enterprise')
    if (mode === 'unavailable') state.listEnterprises.mockRejectedValueOnce(new Error('目录不可达'))
    const f = await open()
    const [ds] = state.dataSets
    expect(ds?.getView('LoginRequest')?.rows[0]?.['enterpriseName']).toBe('')
    await f.click('注册账号')
    await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(1))
    expect(ds?.getView('UserRegistrationRequest')?.rows[0]?.['enterpriseName']).toBe('')
    expect(state.login).not.toHaveBeenCalled()
  })
})

describe('registration request identity', () => {
  it.each(['close', 'replace', 'roundtrip', 'rename', 'late', 'late-error'])('keeps code delivery on the original registration (%s)', async mode => {
    const late = mode.startsWith('late')
    const tenant = mode !== 'close'
    sessionStorage.setItem('spark_login_tab', tenant ? 'register-tenant' : 'register')
    const f = await open()
    await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(1))
    await f.type(tenant ? '如 Acme' : '企业英文简称', 'Acme', '.el-drawer')
    const field = tenant ? '管理员手机号' : '验证邮箱'
    const original = tenant ? '13800000000' : 'first@example.com'
    await f.type(field, original, '.el-drawer')
    const view = [...state.dataSets][0]?.getView('VerificationCodeRequest')
    if (!view) throw Error('Missing code view')
    let resume!: () => void
    const pending = new Promise<void>(resolve => {resume = resolve})
    const add = view.addRow.bind(view)
    const spy = vi.spyOn(view, 'addRow').mockImplementationOnce(async input => {
      const row = await add(input)
      if (!late) await pending
      return row
    })
    if (late) state.sendVerificationCode.mockImplementationOnce(async () => {
      await pending
      if (mode === 'late-error') throw new LowcodeApiError(400, '原请求被拒绝')
      return undefined
    })
    try {
      await f.click('发送验证码')
      await vi.waitFor(() => expect(view.rows).toHaveLength(1))
      if (tenant) {
        expect(spy.mock.calls[0]?.[0]).not.toHaveProperty('enterpriseName')
        expect(view.rows[0]?.['enterpriseName']).toBe('')
      }
      if (late) await vi.waitFor(() => expect(state.sendVerificationCode).toHaveBeenCalledOnce())
      if (mode === 'close') {
        await f.click('取消', '注册账号')
        await vi.waitFor(() => expect(f.wrapper.findAllComponents(RendererDrawer)).toHaveLength(0))
      } else if (mode === 'rename') {
        await f.type('如 Acme', 'Other', '.el-drawer')
      } else {
        await f.type(field, '13900000000', '.el-drawer')
        if (mode === 'roundtrip') await f.type(field, original, '.el-drawer')
      }
    } finally {resume(); spy.mockRestore(); await flushPromises()}
    expect(f.pageService.showMessage).not.toHaveBeenCalledWith('验证码已发送', 'success')
    if (late) {
      expect(state.sendVerificationCode).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({account: original}))
      expect(f.pageService.showMessage).toHaveBeenCalledWith(expect.stringContaining('原验证账号'), 'warning')
      expect(f.wrapper.findAllComponents(RendererButton).some(button => button.props('label')?.includes('秒后重发'))).toBe(mode === 'late')
    } else {
      expect(state.sendVerificationCode).not.toHaveBeenCalled()
      expect(view.rows).toHaveLength(0)
      if (mode === 'replace') {
        await f.click('发送验证码')
        await vi.waitFor(() => expect(state.sendVerificationCode).toHaveBeenCalledExactlyOnceWith({account: '13900000000', scene: 'REGISTER_ENT', channel: 'MOBILE'}))
      }
    }
  })
})

it.each(['current','stale'])('retries only the confirmed landing with a %s navigation',async mode=>{
  localStorage.setItem('spark_login_enterprise','lingma')
  let current=true
  state.landing.mockResolvedValueOnce(()=>current)
  const f=await open()
  await f.type('登录账号','alice')
  await f.type('密码','secret1')
  await f.click('登 录')
  await vi.waitFor(()=>expect(f.wrapper.text()).toContain('重新进入企业'))
  current=mode==='current'
  await f.click('重新进入企业')
  await flushPromises()
  expect(state.login).toHaveBeenCalledOnce()
  expect(state.landing).toHaveBeenCalledTimes(current?2:1)
  if(!current){
    expect(f.input('密码').value).toBe('')
    expect(f.input('登录账号').value).toBe('')
    expect(f.pageService.showMessage).toHaveBeenCalledWith(expect.stringContaining('请重新登录'),'warning')
  }
})
