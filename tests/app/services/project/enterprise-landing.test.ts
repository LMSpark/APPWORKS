import {beforeEach, describe, expect, it, vi} from 'vitest'
import {APPLICATION_CATALOG_PROJECT_ID, buildApplicationPath} from '@/platform-adapters/application-access/application-scope'
import {EnterpriseDefaultApplication, enterEnterpriseLanding} from '@/services/tenant/enterprise-landing'
import {createMemoryHistory, createRouter} from 'vue-router'
import {defineComponent} from 'vue'

type EnterpriseRow = Record<string, unknown>
type LandingState = {
  currentProjectId: string | null
  enterpriseId: string | null
  identityEnterpriseId: string | null
  sessionRevision: number
  config: Record<string, unknown>
  rows: EnterpriseRow[]
  applications: Array<{id: string; appType?: string}>
  rowidRead: 'visible' | 'hidden'
  entConfigRead: 'visible' | 'hidden'
  countReported: boolean
  write: string
  refresh: {success: boolean; message?: string; refreshStatus?: 'read' | 'deferred' | 'failed'}
  saveError: Error | null
  unconfirmed: boolean
  destroyed: number
  messages: string[]
  pending: {key: string; value: unknown} | null
}

const state = vi.hoisted((): LandingState => ({
  enterpriseId: 'ENT-1', identityEnterpriseId: 'ENT-1', sessionRevision: 0,
  currentProjectId: null, config: {}, rows: [], applications: [], rowidRead: 'visible', entConfigRead: 'visible', countReported: true,
  write: 'allowed', refresh: {success: true, refreshStatus: 'read'},
  saveError: null, unconfirmed: false, destroyed: 0, messages: [], pending: null,
}))

const view = vi.hoisted(() => ({
  tableName: 'Base_Enterprise_Info', primaryKey: 'rowid',
  viewId: 'tenantEnterprise',
  dataTable: {modelBinding: {modelName: 'Base_Enterprise_Info'}, bindFormalSaveGuard: vi.fn()},
  captureReadResult: () => () => undefined,
  queryContext: {},
  get rows() { return state.rows },
  get total() {return state.rows.length},
  get countReported() {return state.countReported},
  isCompleteResult: (expected?: number) => state.countReported && (expected === undefined || state.rows.length === expected),
  getPkKey: (row: EnterpriseRow) => row['rowid'],
  requestRefresh: vi.fn(async () => state.refresh),
  fieldAccess: (_row: EnterpriseRow, field: string) => ({read: field === 'rowid' ? state.rowidRead
    : field === 'ent_config' ? state.entConfigRead : 'visible', write: state.write}),
  readFieldMember: (_row: EnterpriseRow, member: {path: readonly string[]}) => state.config[member.path[0]!],
  hasEditingChanges: () => false,
  getEditingPatch: () => state.pending ? {ent_config: JSON.stringify({...state.config, [state.pending.key]: state.pending.value})} : undefined,
  get hasUnconfirmedSave() { return state.unconfirmed },
  updateEditingMember: vi.fn((_id: string, edit: {path: readonly string[]; value: unknown}) => {
    state.pending = {key: edit.path[0]!, value: edit.value}
  }),
  discardPendingChanges: vi.fn(() => { state.pending = null }),
}))

const dataSet = vi.hoisted(() => ({
  saveJournal: {batchId: null, views: []},
  saveRecord: vi.fn(async () => {
    if (state.saveError) throw state.saveError
    const pending = state.pending
    if (pending) {
      if (pending.value === undefined) delete state.config[pending.key]
      else state.config[pending.key] = pending.value
      state.rows[0]!['ent_config'] = JSON.stringify(state.config)
    }
  }),
  destroy: vi.fn(() => { state.destroyed++ }),
}))

const ui = vi.hoisted(() => ({
  showMessage: (message: string, type: 'info' | 'warning' = 'info') => state.messages.push(`${type}:${message}`),
}))
const navigationState = vi.hoisted((): {revision: number; beforeVerify: (() => void) | undefined; verifyFailure: string} =>
  ({revision: 0, beforeVerify: undefined, verifyFailure: ''}))
vi.mock('@/services/project/navigation/project-navigation-guard', () => ({
  captureEnterpriseLandingNavigation: () => {
    const revision = navigationState.revision
    return () => navigationState.revision === revision
  },
  replaceEnterpriseDefaultApplication: async (
    router: Pick<import('vue-router').Router, 'replace'>, projectId: string, verify: () => Promise<void>,
  ) => {
    try {
      navigationState.beforeVerify?.()
      await verify()
    } catch (cause) {
      navigationState.verifyFailure = cause instanceof Error ? cause.message : String(cause)
      return router.replace('/apps/homepage/app-list')
    }
    return router.replace(`/apps/${projectId}`)
  },
}))
vi.mock('@spark-appworks/spark-app', () => ({
  getDynamicRouter: () => ({getApplicationNavTree: () => ({projectId: state.currentProjectId})}),
}))
vi.mock('@/platform-adapters/lowcode-http', () => ({
  lowcodeApi: {
    session: {get: () => ({enterprise: {id: state.enterpriseId, shortName: 'acme'},
      identity: {enterpriseId: state.identityEnterpriseId}})},
    platform: {captureAuthenticationScope: () => {
      const revision = state.sessionRevision
      return () => state.sessionRevision === revision
    }},
  },
  readLowcodePrincipal: () => ({applicationId: state.currentProjectId === 'homepage' ? null : state.currentProjectId}),
}))
vi.mock('@/platform-adapters/tenant/enterprise-catalog', () => ({
  loadLowcodeEnterpriseCatalog: vi.fn(async () => dataSet),
}))
vi.mock('@/platform-adapters/data-space/catalog-dataview', () => ({
  getFormalModelView: vi.fn(() => view),
}))
vi.mock('@/platform-adapters/application-access/lowcode-application-catalog', async importOriginal => ({
  ...await importOriginal<typeof import('@/platform-adapters/application-access/lowcode-application-catalog')>(),
  findLowcodeApplicationById: vi.fn(async (id: string) => state.applications.find(application => application.id === id) ?? null),
}))

function routerProbe() {
  const component = defineComponent({render: () => null})
  const router = createRouter({history: createMemoryHistory(), routes: [
    {path: '/login', component},
    {path: '/other', component},
    {path: '/apps/:projectId', redirect: to => ({path: `${to.path}/home`})},
    {path: '/apps/:projectId/home', component},
    {path: '/apps/:projectId/app-list', component},
  ]})
  router.afterEach((to, _from, failure) => {
    const projectId = to.params['projectId']
    if (failure === undefined) state.currentProjectId = typeof projectId === 'string' ? projectId : null
  })
  return Object.assign(router, {replace: vi.spyOn(router, 'replace')})
}

async function land(router = routerProbe()) {
  await router.push('/login')
  await enterEnterpriseLanding({router, ui})
  return {router}
}

const catalogPath = buildApplicationPath({projectId: APPLICATION_CATALOG_PROJECT_ID}, '/app-list')

beforeEach(() => {
  navigationState.revision = 0
  navigationState.beforeVerify = undefined
  navigationState.verifyFailure = ''
  Object.assign(state, {enterpriseId: 'ENT-1', identityEnterpriseId: 'ENT-1', sessionRevision: 0,
    currentProjectId: null, config: {}, rows: [{rowid: 'ENT-1', ShortName: 'acme', ent_config: '{}'}], applications: [{id: 'APP-A', appType: '4'}],
    rowidRead: 'visible', entConfigRead: 'visible', countReported: true, write: 'allowed', refresh: {success: true, refreshStatus: 'read'},
    saveError: null, unconfirmed: false, destroyed: 0, messages: [], pending: null})
  view.queryContext = {}
  vi.clearAllMocks()
})

describe('enterprise landing', () => {
  it('拒绝将平台管理目标视图用作内部企业配置', async () => {
    view.viewId = 'currentEnterprise'
    view.queryContext = {enterpriseId: 'ENT-2'}
    try {
      await expect(EnterpriseDefaultApplication.load(() => undefined)).rejects.toThrow('本企业配置视图')
      expect(view.queryContext).toEqual({enterpriseId: 'ENT-2'})
      expect(view.requestRefresh).not.toHaveBeenCalled()
      expect(state.destroyed).toBe(1)
    } finally { view.viewId = 'tenantEnterprise' }
  })

  it.each(['stopped','hidden','removed'])('does not save a target changed during enterprise reread (%s)',async mode=>{
    const config=await EnterpriseDefaultApplication.load(()=>undefined)
    try{
      view.requestRefresh.mockImplementationOnce(async()=>{
        state.applications=mode==='removed'?[]:[{id:'APP-A',...(mode==='stopped'?{appType:'6'}:{})}]
        return state.refresh
      })
      await expect(config.save('APP-A')).rejects.toThrow(mode==='removed'?'当前可见应用目录':mode==='stopped'?'停用':'无法确认')
      expect(view.updateEditingMember).not.toHaveBeenCalled()
      expect(dataSet.saveRecord).not.toHaveBeenCalled()
    }finally{config.destroy()}
  })

  it('does not automatically enter a noncanonical default application',async()=>{
    state.config['defaultApplicationId']=' APP-A '
    const {router}=await land()
    expect(router.currentRoute.value.path).toBe(catalogPath)
    expect(state.messages[0]).toContain('企业默认应用配置格式无效')
    expect(dataSet.saveRecord).not.toHaveBeenCalled()
    const config=await EnterpriseDefaultApplication.load(()=>undefined)
    try{
      expect(config.applicationId).toBe(' APP-A ')
      await expect(config.assertNotReferenced('APP-A')).rejects.toThrow('企业默认应用配置格式无效')
      expect(dataSet.saveRecord).not.toHaveBeenCalled()
      await config.save(null)
      expect(config.applicationId).toBe('')
      expect(dataSet.saveRecord).toHaveBeenCalledOnce()
      await expect(config.assertNotReferenced('APP-A')).resolves.toBeUndefined()
    }finally{config.destroy()}
  })

  it('retains a changed enterprise default while checking candidate availability',async()=>{
    const catalog=await import('@/platform-adapters/application-access/lowcode-application-catalog')
    const config=await EnterpriseDefaultApplication.load(()=>undefined)
    try{
      vi.mocked(catalog.findLowcodeApplicationById).mockImplementationOnce(async()=>{
        state.config['defaultApplicationId']='APP-B'
        return {id:'APP-A',name:'A',appType:'4'}
      })
      await expect(config.save('APP-A')).rejects.toThrow('默认项目已变化')
      expect(view.updateEditingMember).not.toHaveBeenCalled()
      expect(dataSet.saveRecord).not.toHaveBeenCalled()
    }finally{config.destroy()}
  })

  it('rejects the catalog scope as a default even when a business row has the same id', async () => {
    state.applications = [{id: APPLICATION_CATALOG_PROJECT_ID, appType: '4'}]
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    try {
      await expect(config.save(APPLICATION_CATALOG_PROJECT_ID)).rejects.toThrow('应用目录')
      expect(dataSet.saveRecord).not.toHaveBeenCalled()
    } finally {config.destroy()}
  })

  it('returns to the catalog for a reserved default and lets an administrator clear it', async () => {
    state.config['defaultApplicationId'] = APPLICATION_CATALOG_PROJECT_ID
    state.applications = [{id: APPLICATION_CATALOG_PROJECT_ID, appType: '4'}]
    const {router} = await land()
    expect(router.currentRoute.value.path).toBe(catalogPath)
    expect(state.messages).toEqual(['warning:企业默认应用读取失败：应用目录不能设为企业默认项目，已进入应用列表'])
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    try {
      await config.save(null)
      expect(config.applicationId).toBe('')
      expect(dataSet.saveRecord).toHaveBeenCalledOnce()
    } finally {config.destroy()}
  })

  it('returns to the catalog for a previously configured but explicitly stopped default application', async () => {
    state.config['defaultApplicationId'] = 'APP-A'
    state.applications = [{id: 'APP-A', appType: '6'}]
    const {router} = await land()
    expect(router.currentRoute.value.path).toBe(catalogPath)
    expect(state.messages).toContain('warning:企业默认应用已停用，已进入应用列表')
    expect(dataSet.saveRecord).not.toHaveBeenCalled()
  })

  it.each([
    ['6', '停用的应用不能设为企业默认项目'],
    [undefined, '无法确认目标应用的系统状态'],
  ] as const)('does not set a new default when the exact application status is %s', async (appType, message) => {
    state.applications = [{id: 'APP-A', ...(appType === undefined ? {} : {appType})}]
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    try {
      await expect(config.save('APP-A')).rejects.toThrow(message)
      expect(view.updateEditingMember).not.toHaveBeenCalled()
      expect(dataSet.saveRecord).not.toHaveBeenCalled()
    } finally {config.destroy()}
  })

  it('checks the original enterprise default using a fresh read without requiring configuration write permission', async () => {
    state.write = 'denied'
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    try {
      await expect(config.assertNotReferenced('APP-A')).resolves.toBeUndefined()
      state.config['defaultApplicationId'] = 'APP-A'
      await expect(config.assertNotReferenced('APP-A')).rejects.toThrow('请先清除或改设企业默认项目')
      state.refresh = {success: false, refreshStatus: 'failed', message: '本企业配置暂不可读'}
      await expect(config.assertNotReferenced('APP-B')).rejects.toThrow('本企业配置暂不可读')
      expect(view.requestRefresh).toHaveBeenCalledTimes(4)
      expect(dataSet.saveRecord).not.toHaveBeenCalled()
    } finally {config.destroy()}
  })

  it('enters the formal application home through the router', async () => {
    state.config['defaultApplicationId'] = 'APP-A'
    state.rows = [{rowid: 'ENT-1', ShortName: 'renamed', ent_config: '{}'}]
    const {router} = await land()

    expect(view.queryContext).toEqual({enterpriseId: 'ENT-1'})
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/apps/APP-A')
    expect(router.currentRoute.value.path).toBe('/apps/APP-A/home')
    expect(state.messages).toEqual([])
    expect(state.destroyed).toBe(1)
  })

  it.each(['same', 'changed', 'removed', 'unreadable'] as const)(
    'rechecks the original enterprise row before activation when the default is %s', async condition => {
      state.config['defaultApplicationId'] = 'APP-A'
      let releasedBeforeVerify: number | undefined
      navigationState.beforeVerify = () => {
        releasedBeforeVerify = state.destroyed
        if (condition === 'changed') state.config['defaultApplicationId'] = 'APP-OTHER'
        if (condition === 'removed') delete state.config['defaultApplicationId']
        if (condition === 'unreadable') state.entConfigRead = 'hidden'
      }
      const {router} = await land()
      expect(view.requestRefresh).toHaveBeenCalledTimes(2)
      expect(releasedBeforeVerify).toBe(0)
      expect(view.queryContext).toEqual({enterpriseId: 'ENT-1'})
      expect(dataSet.saveRecord).not.toHaveBeenCalled()
      expect(state.destroyed).toBe(1)
      expect(router.currentRoute.value.path).toBe(condition === 'same' ? '/apps/APP-A/home' : catalogPath)
      expect(navigationState.verifyFailure).toBe(condition === 'same' ? '' : condition === 'unreadable'
        ? '无权读取企业配置' : '企业默认项目已变更，请从应用列表重新选择')
    },
  )

  it.each(['cancel', 'redirect', 'session', 'wrong-scope', 'invalid-page'] as const)(
    'waits for the committed catalog before reporting entry (%s)', async mode => {
      const router = routerProbe()
      router.beforeEach(to => {
        if (to.path !== catalogPath) return true
        if (mode === 'cancel') return false
        if (mode === 'redirect') return '/other'
        if (mode === 'session') state.sessionRevision++
        if (mode === 'invalid-page') to.meta['type'] = 'invalid-system-page'
        return true
      })
      router.afterEach(to => {
        if (mode === 'wrong-scope' && to.path === catalogPath) state.currentProjectId = 'APP-A'
      })
      await land(router)
      expect(router.replace).toHaveBeenCalledExactlyOnceWith(catalogPath)
      expect(state.messages).toEqual(mode === 'redirect' || mode === 'session' ? [] : ['warning:企业未设置默认应用，应用列表导航未完成'])
      expect(state.destroyed).toBe(1)
    },
  )

  it.each(['same-path','newer-error','session-error','current-error'] as const)(
    'only reports the original catalog navigation outcome (%s)', async mode => {
      const router = routerProbe()
      await router.push('/login')
      const error = Error('catalog unavailable')
      router.replace.mockImplementationOnce(async () => {
        if (mode === 'session-error') state.sessionRevision++
        if (mode === 'same-path' || mode === 'newer-error') navigationState.revision++
        if (mode === 'same-path') return router.push(catalogPath)
        throw error
      })
      const operation = enterEnterpriseLanding({router, ui})
      if (mode === 'current-error') await expect(operation).rejects.toBe(error)
      else await expect(operation).resolves.toBeUndefined()
      expect(state.messages).toEqual([])
      expect(router.replace).toHaveBeenCalledExactlyOnceWith(catalogPath)
      expect(state.destroyed).toBe(1)
    },
  )

  it('falls back to the application list with an info message when no default is set', async () => {
    const {router} = await land()

    expect(router.replace).toHaveBeenCalledWith(catalogPath)
    expect(state.messages).toEqual(['info:企业未设置默认应用，已进入应用列表'])
  })

  it('reports a configuration read failure when the enterprise result omits the configuration field', async () => {
    state.rows = [{rowid: 'ENT-1', ShortName: 'acme'}]
    const {router} = await land()

    expect(router.replace).toHaveBeenCalledExactlyOnceWith(catalogPath)
    expect(state.messages).toEqual(['warning:企业默认应用读取失败：原企业查询缺少企业配置字段，已进入应用列表'])
    expect(dataSet.saveRecord).not.toHaveBeenCalled()
  })

  it('falls back with a warning when the default application is not visible', async () => {
    state.config['defaultApplicationId'] = 'APP-HIDDEN'
    const {router} = await land()

    expect(router.replace).toHaveBeenCalledWith(catalogPath)
    expect(state.messages).toEqual(['warning:企业默认应用不在当前可见应用中，已进入应用列表'])
  })

  it('rejects a matching enterprise value from a different primary key', async () => {
    const original = view.primaryKey
    try {
      view.primaryKey = 'otherKey'
      state.config['defaultApplicationId'] = 'APP-A'
      const {router} = await land()
      expect(router.replace).toHaveBeenCalledWith(catalogPath)
      expect(state.messages).toEqual(['warning:企业默认应用读取失败：未读取到唯一的本企业配置记录，已进入应用列表'])
    } finally {view.primaryKey = original}
  })

  it('reports a read failure instead of silently landing on an empty default', async () => {
    state.rows = []
    const {router} = await land()

    expect(router.replace).toHaveBeenCalledWith(catalogPath)
    expect(state.messages).toEqual(['warning:企业默认应用读取失败：未读取到唯一的本企业配置记录，已进入应用列表'])
    expect(state.destroyed).toBe(1)
  })

  it.each([
    ['read', false, '未读取到唯一的本企业配置记录'],
    ['deferred', true, '企业配置查询尚未完成'],
  ] as const)('requires a complete enterprise configuration result before automatic entry (%s)', async (status, countReported, message) => {
    state.config['defaultApplicationId'] = 'APP-A'
    state.countReported = countReported
    state.refresh = {success: true, refreshStatus: status, message}

    const {router} = await land()

    expect(router.replace).toHaveBeenCalledExactlyOnceWith(catalogPath)
    expect(state.messages).toEqual([`warning:企业默认应用读取失败：${message}，已进入应用列表`])
    expect(dataSet.saveRecord).not.toHaveBeenCalled()
    expect(state.destroyed).toBe(1)
  })

  it('reports a failed default navigation without a second recovery instruction', async () => {
    state.config['defaultApplicationId'] = 'APP-A'
    const router = routerProbe()
    router.replace.mockRejectedValueOnce(new Error('dirty page'))
    await land(router)

    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/apps/APP-A')
    expect(state.messages).toEqual(['warning:企业默认应用进入失败：dirty page'])
  })
})

describe('EnterpriseDefaultApplication', () => {
  it('rejects another enterprise row even when its short name matches', async () => {
    state.rows = [{rowid: 'ENT-2', ShortName: 'acme'}]

    await expect(EnterpriseDefaultApplication.load(() => undefined)).rejects.toThrow('本企业配置记录')
    expect(state.destroyed).toBe(1)
  })

  it('requires the enterprise row identity to be readable', async () => {
    state.rowidRead = 'hidden'

    await expect(EnterpriseDefaultApplication.load(() => undefined)).rejects.toThrow('本企业配置记录')
    expect(state.destroyed).toBe(1)
  })

  it.each([
    {enterpriseId: null, identityEnterpriseId: 'ENT-1', message: '当前会话缺少企业主键'},
    {enterpriseId: ' ENT-1 ', identityEnterpriseId: 'ENT-1', message: '企业主键'},
    {enterpriseId: 'ENT-1', identityEnterpriseId: ' ENT-1', message: '登录人与当前企业身份不一致'},
    {enterpriseId: 'ENT-1', identityEnterpriseId: ' ', message: '登录人与当前企业身份不一致'},
    {enterpriseId: 'ENT-1', identityEnterpriseId: 'ENT-2', message: '登录人与当前企业身份不一致'},
  ])('rejects a missing or inconsistent enterprise identity before querying', async ({enterpriseId, identityEnterpriseId, message}) => {
    state.enterpriseId = enterpriseId
    state.identityEnterpriseId = identityEnterpriseId

    await expect(EnterpriseDefaultApplication.load(() => undefined)).rejects.toThrow(message)
    expect(view.requestRefresh).not.toHaveBeenCalled()
  })

  it('rejects a save from a replaced login session before editing the row', async () => {
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    state.sessionRevision++

    await expect(config.save('APP-A')).rejects.toThrow('企业配置所属登录会话已变化')
    expect(view.updateEditingMember).not.toHaveBeenCalled()
    expect(dataSet.saveRecord).not.toHaveBeenCalled()
    config.destroy()
  })

  it('does not accept a readback when the login session changed while it was pending', async () => {
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    view.requestRefresh.mockResolvedValueOnce(state.refresh).mockImplementationOnce(async () => {
      state.sessionRevision++
      return state.refresh
    })

    await expect(config.save('APP-A')).rejects.toThrow('默认应用已提交，但回读失败')
    expect(dataSet.saveRecord).toHaveBeenCalledTimes(1)
    config.destroy()
  })

  it('saves only the enterprise row config member and verifies the reread', async () => {
    state.identityEnterpriseId = null
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    await config.save('APP-A')

    expect(view.updateEditingMember).toHaveBeenCalledWith('ENT-1', {field: 'ent_config', path: ['defaultApplicationId'], value: 'APP-A'})
    expect(dataSet.saveRecord).toHaveBeenCalledWith(view, 'ENT-1', {discardNotApplied: true})
    expect(config.applicationId).toBe('APP-A')

    await config.save(null)
    expect(view.updateEditingMember).toHaveBeenLastCalledWith('ENT-1', {field: 'ent_config', path: ['defaultApplicationId'], value: undefined})
    expect(config.applicationId).toBe('')
    config.destroy()
  })

  it('delegates draft settlement to the original save and blocks another save when the result is unknown', async () => {
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    state.saveError = new Error('rejected')
    await expect(config.save('APP-A')).rejects.toThrow('rejected')
    expect(dataSet.saveRecord).toHaveBeenCalledWith(view, 'ENT-1', {discardNotApplied: true})
    dataSet.saveRecord.mockImplementationOnce(async () => {state.unconfirmed = true; throw Error('回执中断')})
    await expect(config.save('APP-A')).rejects.toThrow('回执中断')
    await expect(config.save('APP-A')).rejects.toThrow('上一次企业配置尚未保存或确认')
    expect(view.discardPendingChanges).not.toHaveBeenCalled()
    expect(dataSet.saveRecord).toHaveBeenCalledTimes(2)
    config.destroy()
  })

  it('refuses to save without config write access', async () => {
    state.write = 'denied'
    const config = await EnterpriseDefaultApplication.load(() => undefined)

    expect(config.writable).toBe(false)
    await expect(config.save('APP-A')).rejects.toThrow('无权修改企业配置')
    expect(view.updateEditingMember).not.toHaveBeenCalled()
    config.destroy()
  })

  it('does not unset a default that another administrator already replaced', async () => {
    state.config['defaultApplicationId'] = 'APP-REMOVED'
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    view.requestRefresh.mockImplementationOnce(async () => {
      state.config['defaultApplicationId'] = 'APP-B'
      return state.refresh
    })
    try {
      await expect(config.save(null, 'APP-REMOVED')).rejects.toThrow('默认项目已变化')
      expect(config.applicationId).toBe('APP-B')
      expect(view.updateEditingMember).not.toHaveBeenCalled()
      expect(dataSet.saveRecord).not.toHaveBeenCalled()
    } finally {config.destroy()}
  })

  it('does not save a new default that disappeared from the formal application catalog', async () => {
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    state.applications = []
    try {
      await expect(config.save('APP-A', '')).rejects.toThrow('不再位于当前可见应用目录')
      expect(view.updateEditingMember).not.toHaveBeenCalled()
      expect(dataSet.saveRecord).not.toHaveBeenCalled()
    } finally {config.destroy()}
  })

  it('does not edit the enterprise when the preflight read does not report a count', async () => {
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    try {
      view.requestRefresh.mockImplementationOnce(async () => {
        state.countReported = false
        return state.refresh
      })

      await expect(config.save('APP-A', '')).rejects.toThrow('未读取到唯一的原企业配置记录')
      expect(view.requestRefresh).toHaveBeenCalledTimes(2)
      expect(view.updateEditingMember).not.toHaveBeenCalled()
      expect(dataSet.saveRecord).not.toHaveBeenCalled()
    } finally {config.destroy()}
  })

  it('retries incomplete readback of a confirmed save without dispatching another save', async () => {
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    try {
      view.requestRefresh.mockResolvedValueOnce(state.refresh).mockImplementationOnce(async () => {
        state.countReported = false
        return state.refresh
      })

      await expect(config.save('APP-A')).rejects.toThrow('默认应用已提交，但回读失败')
      expect(config.recoveryAction).toBe('readback')

      state.countReported = true
      await config.verifyOriginalSave()
      expect(config.applicationId).toBe('APP-A')
      expect(config.recoveryAction).toBeNull()
      expect(dataSet.saveRecord).toHaveBeenCalledTimes(1)
    } finally {config.destroy()}
  })
})

it('ignores a late enterprise default application after the user leaves the login route', async () => {
  state.config['defaultApplicationId'] = 'APP-A'
  const router = routerProbe()
  await router.push('/login')
  let settle: ((result: LandingState['refresh']) => void) | undefined
  view.requestRefresh.mockImplementationOnce(() => new Promise(resolve => {settle = resolve}))
  const pending = enterEnterpriseLanding({router, ui})
  await vi.waitFor(() => expect(settle).toBeDefined())
  await router.push('/other')
  settle?.({success: true})
  await pending
  expect(router.currentRoute.value.path).toBe('/other')
  expect(router.replace).not.toHaveBeenCalled()
  expect(state.messages).toEqual([])
  expect(state.destroyed).toBe(1)
})

it('does not submit a default application when a newer navigation is still on the login route', async () => {
  state.config['defaultApplicationId'] = 'APP-A'
  const router = routerProbe()
  await router.push('/login')
  let settle: ((result: LandingState['refresh']) => void) | undefined
  view.requestRefresh.mockImplementationOnce(() => new Promise(resolve => {settle = resolve}))
  const pending = enterEnterpriseLanding({router, ui})
  await vi.waitFor(() => expect(settle).toBeDefined())
  navigationState.revision++
  settle?.({success:true})
  await pending
  expect(router.currentRoute.value.path).toBe('/login')
  expect(router.replace).not.toHaveBeenCalled()
  expect(state.messages).toEqual([])
})

it.each(['set-sibling','clear-sibling','retry-sibling','clear-null','reformatted','rebind-login','clear-login','rebind-during-login','changed-landing-target','changed-reference-target','stale-dispatch-query','stale-dispatch-set','stale-dispatch-clear','missing-config-before-write','missing-config-after-clear','explicit-empty-config',
  'zero-write','deferred-reload','extra-enterprise','missing-enterprise','wrong-enterprise','hidden-config','different-value','confirmed',
  'clear-retired', 'clear-conflict', 'unknown-batch','unknown-owner','unknown-incomplete','unknown-wrong-rejection','unknown-target',
  'unknown-next-login','unknown-next-hidden','unknown-same-value', 'unknown-same-clear', 'unknown-different-config', 'unknown-changed-login', 'confirmed-readback-retry','set-overflow','clear-overflow',
  'ambiguous-landing','ambiguous-readback'] as const)(
  'keeps actual enterprise default receipts distinct (%s)', async mode => {
  const {DataSet,DataSpaceRuntimeApi}=await import('@spark-appworks/spark-data')
  const {ApiBackend}=await import('../../../runtime/page/api-provider/api-provider.fixture')
  const {loadLowcodeEnterpriseCatalog}=await import('@/platform-adapters/tenant/enterprise-catalog')
  const {getFormalModelView}=await import('@/platform-adapters/data-space/catalog-dataview')
  const backend=new ApiBackend()
  const model='Base_Enterprise_Info', id='ENT-1'
  const clearing = ['unknown-same-clear', 'rebind-login', 'clear-login', 'rebind-during-login'].includes(mode) || mode === 'stale-dispatch-clear' || mode === 'clear-retired' || mode === 'clear-conflict' || mode === 'missing-config-after-clear'
  backend.records[model]=[{rowid:id,ent_config:clearing ? '{"defaultApplicationId":"APP-REMOVED","registerAudit":false}'
    : mode === 'explicit-empty-config' ? null : '{}'}]
  function bindCatalog() {
    const ds=DataSet.fromJson({scenarioId:'ENT-SCENE',tables:{enterpriseRows:{
      modelBinding:{modelId:'ENT-MODEL',modelName:model},
      columns:[{name:'rowid',type:'string',isPrimaryKey:true},{name:'ent_config',type:'string'}],
      views:{default:{autoLoad:false},tenantEnterprise:{autoLoad:false,commitMode:'staged',queryConfig:{pagination:'none'}}},
    }}})
    const formal=ds.getView('enterpriseRows','tenantEnterprise')
    if(!formal)throw Error('Missing formal enterprise fixture view')
    const runtime=new DataSpaceRuntimeApi({http:backend,readScope:()=>({token:'CATALOG',headers:{}})})
    runtime.bindModelView(formal,{id:'ENT-MODEL',name:model,metaName:model,sourceName:model,
      sourceId:'DATABASE',sourceType:'table',primaryKey:'rowid',businessMain:false,raw:{},
      fields:['rowid','ent_config'].map(name=>({id:name,modelId:'ENT-MODEL',name,canonicalName:name,
        type:'varchar',description:name,primaryKey:name==='rowid',output:true,computed:false,order:0,orderType:'',raw:{}})),
    })
    vi.mocked(loadLowcodeEnterpriseCatalog).mockResolvedValueOnce(ds)
    vi.mocked(getFormalModelView).mockReturnValueOnce(formal)
    return {ds, formal}
  }
  const {ds, formal} = bindCatalog()
  const config=await EnterpriseDefaultApplication.load(()=>undefined)
  try{
    if (mode === 'ambiguous-landing' || mode === 'ambiguous-readback') {
      const conflict = '{"defaultApplicationId":"APP-B","defaultApplic\\u0061tionId":"APP-A"}'
      if (mode === 'ambiguous-landing') {
        backend.records[model] = [{rowid:id,ent_config:conflict}]
        await expect(config.save(null,'APP-A')).rejects.toThrow('字段重复')
        expect(formal.hasEditingChanges(id)).toBe(false)
        expect(backend.records[model]?.[0]?.['ent_config']).toBe(conflict)
        config.destroy()
        state.sessionRevision++
        bindCatalog()
        const {router} = await land()
        expect(router.currentRoute.value.path).toBe(catalogPath)
        expect(state.messages[0]).toContain('字段重复')
        expect(backend.saves).toHaveLength(0)
      } else {
        const stop = ds.setSaveCompletionHandler(() => {backend.records[model] = [{rowid:id,ent_config:conflict}]})
        try {await expect(config.save('APP-A')).rejects.toThrow('默认应用已提交，但回读失败')}
        finally {stop()}
        expect(config.recoveryAction).toBe('readback')
        await expect(config.verifyOriginalSave()).rejects.toThrow('回读失败')
        backend.records[model] = [{rowid:id,ent_config:'{"defaultApplicationId":"APP-A"}'}]
        await config.verifyOriginalSave()
        expect(config.recoveryAction).toBeNull()
        expect(config.applicationId).toBe('APP-A')
        expect(backend.saves).toHaveLength(1)
      }
      return
    }
    if (mode.endsWith('-sibling') || mode === 'reformatted' || mode === 'clear-null') {
      const clear = mode.startsWith('clear-')
      const policy = {limits:[0,2], enabled:false}
      const others = mode === 'clear-null' ? {} : {registerAudit:false,policy}
      backend.records[model] = [{rowid:id,ent_config:JSON.stringify({...others,...(clear ? {defaultApplicationId:'APP-A'} : {})})}]
      const stop = ds.setSaveCompletionHandler(() => {
        const value = mode === 'clear-null' ? null : mode === 'reformatted'
          ? '{"defaultApplicationId":"APP-A", "policy":{"enabled":false,"limits":[0,2]}, "registerAudit":false}'
          : JSON.stringify({registerAudit:true,...(clear ? {} : {defaultApplicationId:'APP-A'})})
        backend.records[model] = [{rowid:id,ent_config:value}]
        if (mode === 'retry-sibling') backend.beforeDefinitionRead = async () => {throw Error('temporary')}
      })
      try {
        const save = config.save(clear ? null : 'APP-A',clear ? 'APP-A' : '')
        if (mode === 'reformatted') await expect(save).resolves.toBeUndefined()
        else if (mode === 'retry-sibling') {
          await expect(save).rejects.toThrow('回读失败')
          expect(config.recoveryAction).toBe('readback')
          delete backend.beforeDefinitionRead
          await expect(config.verifyOriginalSave()).rejects.toThrow('回读结果与提交不一致')
        } else await expect(save).rejects.toThrow('回读结果与提交不一致')
        expect(config.recoveryAction).toBeNull()
        expect(backend.saves).toHaveLength(1)
        expect(JSON.parse(String(backend.saves[0]?.changed[0]?.['ent_config']))).toEqual({...others,...(clear ? {} : {defaultApplicationId:'APP-A'})})
        expect(config.applicationId).toBe(clear ? '' : 'APP-A')
      } finally {stop()}
      return
    }
    if (mode === 'changed-landing-target' || mode === 'changed-reference-target') {
      const before = backend.reads.length
      formal.queryContext = {enterpriseId: 'ENT-2'}
      const check = mode === 'changed-landing-target' ? config.confirmLandingTarget('APP-A') : config.assertNotReferenced('APP-A')
      await expect(check).rejects.toThrow()
      expect(backend.reads).toHaveLength(before)
      expect(backend.saves).toHaveLength(0)
      formal.queryContext = {enterpriseId: id}
      await config.assertNotReferenced('APP-A')
      expect(backend.reads).toHaveLength(before + 1)
      return
    }
    if (mode === 'stale-dispatch-query' || mode === 'stale-dispatch-set' || mode === 'stale-dispatch-clear') {
      const original = ds.saveRecord.bind(ds)
      const before = structuredClone(backend.records[model])
      vi.spyOn(ds, 'saveRecord').mockImplementationOnce((...args) => {
        if (mode === 'stale-dispatch-query') formal.queryContext = {enterpriseId: 'ENT-2'}
        else state.sessionRevision++
        return original(...args)
      })
      await expect(config.save(clearing ? null : 'APP-A')).rejects.toThrow()
      expect(backend.saves).toHaveLength(0)
      expect(backend.records[model]).toEqual(before)
      return
    }
    if (mode === 'missing-config-before-write') {
      backend.records[model] = [{rowid: id}]
      await expect(config.save('APP-A', '')).rejects.toThrow('原企业查询缺少企业配置字段')
      await expect(config.assertNotReferenced('APP-A')).rejects.toThrow('原企业查询缺少企业配置字段')
      expect(backend.saves).toHaveLength(0)
      expect(backend.reads).toHaveLength(3)
    } else if (mode === 'missing-config-after-clear') {
      const stop = ds.setSaveCompletionHandler(() => {backend.records[model] = [{rowid: id}]})
      try {
        await expect(config.save(null, 'APP-REMOVED')).rejects.toThrow('默认应用已提交，但回读失败')
      } finally {stop()}
      expect(config.recoveryAction).toBe('readback')
      expect(backend.saves).toHaveLength(1)
      backend.records[model] = [{rowid: id, ent_config: '{"registerAudit":false}'}]
      await config.verifyOriginalSave()
      expect(config.applicationId).toBe('')
      expect(config.recoveryAction).toBeNull()
      expect(backend.saves).toHaveLength(1)
      expect(backend.reads).toHaveLength(4)
    } else if (mode === 'explicit-empty-config') {
      expect(config.applicationId).toBe('')
      await config.save('APP-A')
      expect(config.applicationId).toBe('APP-A')
      expect(backend.saves).toHaveLength(1)
    } else if (mode === 'rebind-login' || mode === 'clear-login' || mode === 'rebind-during-login') {
      const clear = mode === 'clear-login'
      await config.save(clear ? null : 'APP-A', 'APP-REMOVED')
      const stored = backend.records[model]?.[0]?.['ent_config']
      if (typeof stored !== 'string') throw Error('缺少持久化配置')
      expect(JSON.parse(stored)).toEqual(clear ? {registerAudit: false} : {registerAudit: false, defaultApplicationId: 'APP-A'})
      config.destroy()
      state.sessionRevision++
      const next = bindCatalog()
      const before = backend.reads.length
      if (mode === 'rebind-during-login') navigationState.beforeVerify = () => {
        backend.records[model] = [{rowid: id, ent_config: '{"defaultApplicationId":"APP-B","registerAudit":false}'}]
      }
      const {router} = await land()
      expect(next.ds).not.toBe(ds)
      expect(next.ds.destroyed).toBe(true)
      expect(backend.reads).toHaveLength(before + (clear ? 1 : 2))
      expect(router.currentRoute.value.path).toBe(mode === 'rebind-login' ? '/apps/APP-A/home' : catalogPath)
      if (mode === 'rebind-during-login') expect(navigationState.verifyFailure).toContain('默认项目已变更')
      expect(state.messages).toEqual(clear ? ['info:企业未设置默认应用，已进入应用列表'] : [])
      expect(backend.saves).toHaveLength(1)
    } else if (clearing) {
      const persisted = backend.records[model]?.[0]
      if (!persisted) throw Error('缺少企业配置样本')
      persisted['ent_config'] = JSON.stringify({defaultApplicationId: mode === 'clear-conflict' ? 'APP-B' : 'APP-REMOVED',
        registerAudit: true, policy: {length: 12}})
      state.applications = []
      if (mode === 'clear-conflict') {
        await expect(config.save(null, 'APP-REMOVED')).rejects.toThrow('默认项目已变化')
        expect(config.applicationId).toBe('APP-B')
        expect(backend.saves).toHaveLength(0)
        expect(backend.reads).toHaveLength(2)
      } else {
        await config.save(null, 'APP-REMOVED')
        expect(config.applicationId).toBe('')
        expect(backend.saves).toHaveLength(1)
        const value = backend.saves[0]?.changed[0]?.['ent_config']
        if (typeof value !== 'string') throw Error('配置写入缺少 JSON 字段')
        expect(JSON.parse(value)).toEqual({registerAudit: true, policy: {length: 12}})
        expect(backend.reads).toHaveLength(3)
      }
    } else if (mode.startsWith('unknown-')) {
      backend.failAfterWrite = true
      await expect(config.save(clearing ? null : 'APP-A')).rejects.toThrow()
      expect(config.recoveryAction).toBe('receipt')
      expect(config.blocksDeparture).toBe(true)
      expect(backend.saves).toHaveLength(1)
      if (mode === 'unknown-changed-login') {
        const readCount = backend.reads.length
        state.sessionRevision++
        expect(config.recoveryAction).toBeNull()
        expect(config.blocksDeparture).toBe(false)
        await expect(config.verifyOriginalSave()).rejects.toThrow('登录会话已变化')
        expect(backend.reads).toHaveLength(readCount)
        expect(backend.saves).toHaveLength(1)
        return
      }
      if (mode === 'unknown-target') {
        const verify = vi.spyOn(ds,'verifySaveJournalAndRead')
        formal.queryContext = {enterpriseId:'ENT-2'}
        await expect(config.verifyOriginalSave()).rejects.toThrow('查询目标已变化')
        expect(verify).not.toHaveBeenCalled()
        expect(config.recoveryAction).toBe('receipt')
        formal.queryContext = {enterpriseId:id}
        // 切回相同企业键不能恢复原查询身份。相同配置不证明失效查询的原请求终态。
        await expect(config.verifyOriginalSave()).rejects.toMatchObject({
          cause:expect.objectContaining({message:expect.stringContaining('SPARK_SAVE_RECOVERY_OUTCOME_REQUIRED')}),
        })
        expect(config.recoveryAction).toBe('receipt')
        expect(config.blocksDeparture).toBe(true)
        await expect(config.save('APP-A')).rejects.toThrow('上一次企业配置尚未保存或确认')
        expect(backend.saves).toHaveLength(1)
        return
      }
      if (['unknown-batch','unknown-owner','unknown-incomplete','unknown-wrong-rejection'].includes(mode)) {
        const journal = ds.saveJournal
        const rejected = mode === 'unknown-wrong-rejection'
        const reads = backend.reads.length
        vi.spyOn(ds,'verifySaveJournalAndRead').mockResolvedValueOnce({
          journal:{...journal,batchId:mode === 'unknown-batch' ? 'another' : journal.batchId,
            completed:mode !== 'unknown-incomplete', views:[{...journal.views[0]!,
              ids:rejected ? ['ENT-2'] : [id], owner:mode === 'unknown-owner' ? 'command' : 'database',
              completed:true,state:rejected ? 'not-applied' : 'applied',confirmedCount:rejected ? 0 : 1}]},
          settlement:rejected ? 'not-applied' : 'confirmed',draftCleanup:'untouched',journalReleased:false,readbacks:[],
        })
        await expect(config.verifyOriginalSave()).rejects.toThrow('原默认项目提交仍未确认')
        expect(config.recoveryAction).toBe('receipt')
        expect(config.blocksDeparture).toBe(true)
        expect(backend.reads).toHaveLength(reads)
      }
      if (mode === 'unknown-different-config') {
        backend.records[model] = [{rowid: id, ent_config: '{"defaultApplicationId":"APP-A","registerAudit":true}'}]
        await expect(config.verifyOriginalSave()).rejects.toThrow()
        expect(config.recoveryAction).toBe('receipt')
        expect(backend.saves).toHaveLength(1)
        backend.records[model] = [{rowid: id, ent_config: backend.saves[0]?.changed[0]?.['ent_config']}]
      }
      // 另一位经办人可以写入完全相同的值，当前配置不能证明原请求已应用。
      const originalBatch = ds.saveJournal.batchId
      for (let attempt = 0; attempt < 2; attempt++) {
        await expect(config.verifyOriginalSave()).rejects.toMatchObject({
          cause: expect.objectContaining({message: expect.stringContaining('SPARK_SAVE_RECOVERY_OUTCOME_REQUIRED')}),
        })
        expect(ds.saveJournal.batchId).toBe(originalBatch)
        expect(config.recoveryAction).toBe('receipt')
        expect(config.blocksDeparture).toBe(true)
      }
      await expect(config.save('APP-A')).rejects.toThrow('上一次企业配置尚未保存或确认')
      expect(backend.saves).toHaveLength(1)
      if (mode === 'unknown-next-login' || mode === 'unknown-next-hidden') {
        state.sessionRevision++
        const hidden = mode === 'unknown-next-hidden'
        if (hidden) state.applications = []
        const before = backend.reads.length
        const next = bindCatalog()
        const {router} = await land()
        expect(next.ds).not.toBe(ds)
        expect(next.ds.destroyed).toBe(true)
        expect(backend.reads).toHaveLength(before + (hidden ? 1 : 2))
        expect(router.currentRoute.value.path).toBe(hidden ? catalogPath : '/apps/APP-A/home')
        expect(state.messages).toEqual(hidden ? ['warning:企业默认应用不在当前可见应用中，已进入应用列表'] : [])
        expect(backend.saves).toHaveLength(1)
      }
    } else if (mode === 'confirmed-readback-retry') {
      const stop = ds.setSaveCompletionHandler(() => {
        backend.beforeDefinitionRead = async () => {throw Error('企业读取临时失败')}
      })
      await expect(config.save('APP-A')).rejects.toThrow('回读失败')
      stop()
      expect(config.recoveryAction).toBe('readback')
      expect(config.blocksDeparture).toBe(false)
      const verify = vi.spyOn(ds, 'verifySaveJournalAndRead')
      backend.beforeDefinitionRead = async () => undefined
      await config.verifyOriginalSave()
      expect(verify).not.toHaveBeenCalled()
      expect(config.recoveryAction).toBeNull()
      expect(config.applicationId).toBe('APP-A')
      expect(backend.saves).toHaveLength(1)
    } else if (mode === 'set-overflow' || mode === 'clear-overflow') {
      const clear = mode === 'clear-overflow'
      const initial = clear ? '"defaultApplicationId":"APP-A",' : ''
      const original = `{${initial}"policy":{"limits":[false,1e400]}}`
      backend.records[model] = [{rowid:id,ent_config:original}]
      const save = () => config.save(clear ? null : 'APP-A',clear ? 'APP-A' : '')
      await expect(save()).rejects.toThrow('$.policy.limits[1]')
      expect(backend.saves).toHaveLength(0)
      expect(formal.hasEditingChanges(id)).toBe(false)
      expect(backend.records[model]?.[0]?.['ent_config']).toBe(original)
      expect(config.recoveryAction).toBeNull()
      backend.records[model] = [{rowid:id,ent_config:original.replace('1e400','0,null')}]
      await expect(save()).resolves.toBeUndefined()
      expect(backend.saves).toHaveLength(1)
      expect(backend.saves[0]?.changed[0]?.['rowid']).toBe(id)
      expect(JSON.parse(String(backend.saves[0]?.changed[0]?.['ent_config']))).toStrictEqual({
        policy:{limits:[false,0,null]}, ...(clear ? {} : {defaultApplicationId:'APP-A'}),
      })
      expect(config.applicationId).toBe(clear ? '' : 'APP-A')
    }else if(mode==='zero-write'){
      const original=ds.saveChanges.bind(ds)
      vi.spyOn(ds,'saveChanges').mockImplementationOnce(options=>{
        formal.discardPendingChanges([id])
        backend.records[model]=[{rowid:id,ent_config:'{"defaultApplicationId":"APP-A"}'}]
        return original(options)
      })
      const outcome=await config.save('APP-A').then(()=> 'fulfilled',reason=>reason)
      expect(backend.saves).toEqual([])
      expect(outcome).toMatchObject({message:'原记录没有已确认的保存回执'})
      expect(backend.reads).toHaveLength(2)
    }else if(mode==='deferred-reload'){
      const stop=ds.setSaveCompletionHandler(()=>{
        formal.updateEditingMember(id,{field:'ent_config',path:['note'],value:'later draft'})
      })
      const outcome=await config.save('APP-A').then(()=> 'fulfilled',reason=>reason)
      stop()
      expect(backend.saves).toHaveLength(1)
      expect(outcome).toMatchObject({message:'默认应用已提交，但回读失败，请刷新核对'})
      expect(formal.refreshPending).toBe(false)
      expect(formal.hasEditingChanges(id)).toBe(true)
      expect(backend.reads).toHaveLength(2)
    }else{
      const stop=ds.setSaveCompletionHandler(()=>{
        if(mode==='extra-enterprise') backend.records[model]?.push({rowid:'ENT-2',ent_config:'{}'})
        if(mode==='missing-enterprise') backend.records[model]=[]
        if(mode==='wrong-enterprise') backend.records[model]=[{rowid:'ENT-2',ent_config:'{"defaultApplicationId":"APP-A"}'}]
        if(mode==='hidden-config') backend.hiddenFieldsById[model]={[id]:['ent_config']}
        if(mode==='different-value') backend.records[model]=[{rowid:id,ent_config:'{"defaultApplicationId":"APP-OTHER"}'}]
      })
      const outcome=await config.save('APP-A').then(()=> 'fulfilled',reason=>reason)
      stop()
      expect(backend.saves).toHaveLength(1)
      expect(backend.saves[0]?.changed[0]?.['rowid']).toBe(id)
      expect(backend.reads).toHaveLength(3)
      if(mode==='confirmed'){
        expect(outcome).toBe('fulfilled')
        expect(config.applicationId).toBe('APP-A')
      }else{
        const expected=mode==='different-value'?'回读结果与提交不一致':'回读失败'
        expect(outcome).toMatchObject({message:expect.stringContaining(`默认应用已提交，但${expected}`)})
        if (mode === 'different-value') {
          expect(config.recoveryAction).toBeNull()
          expect(config.applicationId).toBe('APP-OTHER')
        }
      }
    }
  }finally{config.destroy()}
})

it.each(['catalog','default','error'])('offers a current-only retry after a stopped %s landing', async mode=>{
  const router=routerProbe()
  await router.push('/login')
  if(mode!=='catalog')state.config['defaultApplicationId']='APP-A'
  if(mode==='error')router.replace.mockRejectedValueOnce(new Error('dirty page'))
  else router.beforeEach(()=>false)
  const retry=await enterEnterpriseLanding({router,ui})
  expect(retry).toBeTypeOf('function')
  if(typeof retry!=='function')throw Error('missing landing guard')
  expect(retry()).toBe(true)
  if(mode==='catalog')state.sessionRevision++
  else navigationState.revision++
  expect(retry()).toBe(false)
  expect(router.replace).toHaveBeenCalledOnce()
})
