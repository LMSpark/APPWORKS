import {beforeEach, describe, expect, it, vi} from 'vitest'
import {APPLICATION_CATALOG_PROJECT_ID, buildApplicationPath} from '@/platform-adapters/application-access/application-scope'
import {EnterpriseDefaultApplication, enterEnterpriseLanding} from '@/services/tenant/enterprise-landing'
import {createMemoryHistory, createRouter} from 'vue-router'
import {defineComponent} from 'vue'
import {DataFieldMember, type DataFieldMemberEdit} from '@spark-appworks/spark-data'
import registration from '../../../../config/pages/application/enterprise-regist-manager/pagedata.json'

type EnterpriseRow = Record<string, unknown>
type LandingState = {
  currentProjectId: string | null
  config: Record<string, unknown>
  rows: EnterpriseRow[]
  authenticationVersion: number
  countReported: boolean
  applications: Array<{id: string; appType?: string}>
  write: string
  refresh: {success: boolean; message?: string; refreshStatus?: 'read' | 'failed'}
  saveError: Error | null
  unconfirmed: boolean
  destroyed: number
  messages: string[]
  pending: {key: string; value: unknown; ent_config: unknown} | null
}

const state = vi.hoisted((): LandingState => ({
  currentProjectId: null, config: {}, rows: [], applications: [], write: 'allowed', refresh: {success: true, refreshStatus: 'read'},
  authenticationVersion: 0, countReported: true,
  saveError: null, unconfirmed: false, destroyed: 0, messages: [], pending: null,
}))

const view = vi.hoisted(() => ({
  tableName: 'Base_Enterprise_Info',
  dataTable: {modelBinding: {modelName: 'Base_Enterprise_Info'}, bindFormalSaveGuard: vi.fn()},
  viewId: 'tenantEnterprise',
  queryContext: {},
  get rows() { return state.rows },
  get countReported() { return state.countReported },
  get total() { return state.rows.length },
  getPkKey: (row: EnterpriseRow) => row['rowid'],
  requestRefresh: vi.fn(async () => state.refresh),
  fieldAccess: () => ({read: 'visible', write: state.write}),
  captureReadResult: () => () => undefined,
  captureReadRow: () => () => undefined,
  readFieldMember: (_row: EnterpriseRow, member: {path: readonly string[]}) => state.config[member.path[0]!],
  hasEditingChanges: () => false,
  dirtyTracking: {hasPendingChanges: vi.fn(() => false), getOriginal: () => undefined},
  getDirtyChanges: () => ({}),
  getEditingPatch: () => state.pending ? {ent_config: state.pending.ent_config} : undefined,
  hasUnconfirmedSave: false,
  hasUnconfirmedSaveFor: () => state.unconfirmed,
  updateEditingMember: vi.fn((id: string, edit: DataFieldMemberEdit) => {
    const ent_config = DataFieldMember.merge(JSON.stringify(state.config), edit)
    state.pending = {key: String(edit.path[0]), value: edit.value, ent_config}
    return {rowid: id, ent_config}
  }),
  discardPendingChanges: vi.fn(() => { state.pending = null }),
}))

const dataSet = vi.hoisted(() => ({
  get saveJournal() {
    return state.unconfirmed ? {batchId: 'ORIGINAL', views: [{tableName: 'Base_Enterprise_Info', viewId: 'tenantEnterprise', ids: ['ENT-1'], state: 'unknown'}]}
      : {batchId: null, views: []}
  },
  saveRecord: vi.fn(async () => {
    if (state.saveError) throw state.saveError
    const pending = state.pending
    if (pending) {
      if (pending.value === undefined) delete state.config[pending.key]
      else state.config[pending.key] = pending.value
      state.rows = state.rows.map(row => row['rowid'] === 'ENT-1' ? {...row, ent_config: pending.ent_config} : row)
      state.pending = null
    }
  }),
  destroy: vi.fn(() => { state.destroyed++ }),
}))

const ui = vi.hoisted(() => ({
  showMessage: (message: string, type: 'info' | 'warning' = 'info') => state.messages.push(`${type}:${message}`),
}))
const navigationState = vi.hoisted((): {revision: number; beforeVerify: (() => void) | undefined; verifyFailure: string} =>
  ({revision: 0, beforeVerify: undefined, verifyFailure: ''}))
vi.mock('@/services/application-entry/application-navigation-guard', () => ({
  captureEnterpriseLandingNavigation: () => {
    const revision = navigationState.revision
    return () => navigationState.revision === revision
  },
  replaceEnterpriseDefaultApplication: async (
    router: Pick<import('vue-router').Router, 'replace'>, projectId: string, verify: () => Promise<void>,
  ) => {
    navigationState.beforeVerify?.()
    try {
      await verify()
    } catch (cause) {
      navigationState.verifyFailure = cause instanceof Error ? cause.message : String(cause)
      return router.replace('/apps/homepage/app-list')
    }
    return router.replace(['/apps', projectId].join('/'))
  },
}))
vi.mock('@spark-appworks/spark-app', () => ({
  getDynamicRouter: () => ({getApplicationNavTree: () => ({projectId: state.currentProjectId})}),
}))
vi.mock('@/platform-adapters/lowcode-http', () => ({
  lowcodeApi: {
    session: {get: () => ({enterprise: {id: 'ENT-1', shortName: 'acme'}, identity: {enterpriseId: 'ENT-1'}})},
    platform: {captureAuthenticationScope: () => {
      const version = state.authenticationVersion
      return () => version === state.authenticationVersion
    }},
  },
  readLowcodePrincipal: () => ({applicationId: state.currentProjectId}),
}))
vi.mock('@/platform-adapters/tenant/enterprise-catalog', () => ({
  loadLowcodeEnterpriseCatalog: vi.fn(async () => dataSet),
}))
vi.mock('@/platform-adapters/data-space/catalog-dataview', () => ({
  getFormalModelView: vi.fn(() => view),
}))
vi.mock('@/platform-adapters/application-access/lowcode-application-catalog', async importOriginal => ({
  ...(await importOriginal<typeof import('@/platform-adapters/application-access/lowcode-application-catalog')>()),
  findLowcodeApplicationById: vi.fn(async (id: string, assertCurrent: () => void) => {
    assertCurrent()
    return state.applications.find(application => application.id === id) ?? null
  }),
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
  Object.assign(state, {currentProjectId: null, config: {}, rows: [{rowid: 'ENT-1', entShortName: 'acme', ent_config: '{}'}], applications: [{id: 'APP-A', appType: '4'}],
    authenticationVersion: 0, countReported: true,
    write: 'allowed', refresh: {success: true, refreshStatus: 'read'}, saveError: null, unconfirmed: false, destroyed: 0, messages: [], pending: null})
  view.queryContext = {}
  navigationState.beforeVerify = undefined
  navigationState.verifyFailure = ''
  vi.clearAllMocks()
})

describe('enterprise landing', () => {
  it('enters the formal application home through the router', async () => {
    state.config['defaultApplicationId'] = 'APP-A'
    const {router} = await land()

    expect(view.queryContext).toEqual({enterpriseId: 'ENT-1'})
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/apps/APP-A')
    expect(router.currentRoute.value.path).toBe('/apps/APP-A/home')
    expect(state.messages).toEqual([])
    expect(state.destroyed).toBe(1)
  })

  it('falls back to the application list with an info message when no default is set', async () => {
    const {router} = await land()

    expect(router.replace).toHaveBeenCalledWith(catalogPath)
    expect(state.messages).toEqual(['info:企业未设置默认应用，已进入应用列表'])
  })

  it('falls back with a warning when the default application is not visible', async () => {
    state.config['defaultApplicationId'] = 'APP-HIDDEN'
    const {router} = await land()

    expect(router.replace).toHaveBeenCalledWith(catalogPath)
    expect(state.messages).toEqual(['warning:企业默认应用不在当前可见应用中，已进入应用列表'])
  })

  it('falls back with a warning when the configured default has stopped', async () => {
    state.config['defaultApplicationId'] = 'APP-A'
    state.applications = [{id: 'APP-A', appType: '6'}]
    const {router} = await land()
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(catalogPath)
    expect(state.messages).toEqual(['warning:企业默认应用已停用，已进入应用列表'])
  })


  it('falls back with a warning when the configured default has no readable system status', async () => {
    state.config['defaultApplicationId'] = 'APP-A'
    state.applications = [{id: 'APP-A'}]
    const {router} = await land()
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(catalogPath)
    expect(state.messages).toEqual(['warning:企业默认应用的系统状态不可读取，已进入应用列表'])
  })

  it('reports a read failure instead of silently landing on an empty default', async () => {
    state.rows = []
    const {router} = await land()

    expect(router.replace).toHaveBeenCalledWith(catalogPath)
    expect(state.messages).toEqual(['warning:企业默认应用读取失败：未读取到唯一的本企业配置记录，已进入应用列表'])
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
  it.each([
    {applications: [], message: '目标项目不再位于当前可见应用目录'},
    {applications: [{id: 'APP-A'}], message: '无法确认目标应用的系统状态'},
    {applications: [{id: 'APP-A', appType: '6'}], message: '停用的应用不能设为企业默认项目'},
  ])('does not dispatch a newly selected default with an ineligible catalog result', async ({applications, message}) => {
    state.applications = applications
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    await expect(config.save('APP-A')).rejects.toThrow(message)
    expect(dataSet.saveRecord).not.toHaveBeenCalled()
    config.destroy()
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

  it('keeps an existing enterprise configuration draft untouched during application exit', async () => {
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    try {
      view.dirtyTracking.hasPendingChanges.mockReturnValueOnce(true)
      await expect(config.assertNotReferenced('APP-A')).rejects.toThrow('上一次企业默认项目配置尚未确认')
      expect(view.requestRefresh).toHaveBeenCalledTimes(1)
      expect(dataSet.saveRecord).not.toHaveBeenCalled()
    } finally {config.destroy()}
  })

  it('rejects application exit when the identity changes during the enterprise read', async () => {
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    try {
      view.requestRefresh.mockImplementationOnce(async () => {
        state.authenticationVersion++
        return state.refresh
      })
      await expect(config.assertNotReferenced('APP-A')).rejects.toThrow('企业配置所属登录会话已变化')
      expect(dataSet.saveRecord).not.toHaveBeenCalled()
    } finally {config.destroy()}
  })

  it('rejects a different original key even when the enterprise nickname matches', async () => {
    state.rows = [{rowid: 'ENT-2', entShortName: 'acme'}]
    await expect(EnterpriseDefaultApplication.load(() => undefined)).rejects.toThrow('唯一的本企业配置记录')
    expect(state.destroyed).toBe(1)
  })

  it('requires a reported count to prove the authenticated enterprise row is unique', async () => {
    state.countReported = false
    await expect(EnterpriseDefaultApplication.load(() => undefined)).rejects.toThrow('唯一的本企业配置记录')
  })

  it('rechecks the original key before dispatch and preserves the other enterprise', async () => {
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    view.requestRefresh.mockImplementationOnce(async () => {
      state.rows = [{rowid: 'ENT-2', entShortName: 'acme'}]
      return state.refresh
    })
    await expect(config.save('APP-A')).rejects.toThrow('唯一的原企业配置记录')
    expect(view.updateEditingMember).not.toHaveBeenCalled()
    expect(dataSet.saveRecord).not.toHaveBeenCalled()
    config.destroy()
  })

  it('preserves a newer default found during the original row preflight', async () => {
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    view.requestRefresh.mockImplementationOnce(async () => {
      state.config['defaultApplicationId'] = 'APP-OTHER'
      return state.refresh
    })
    await expect(config.save('APP-A')).rejects.toThrow('默认项目已变化')
    expect(dataSet.saveRecord).not.toHaveBeenCalled()
    expect(config.applicationId).toBe('APP-OTHER')
    config.destroy()
  })

  it('does not dispatch when authentication changes during the original row preflight', async () => {
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    view.requestRefresh.mockImplementationOnce(async () => {
      state.authenticationVersion++
      return state.refresh
    })
    await expect(config.save('APP-A')).rejects.toThrow('企业配置所属登录会话已变化')
    expect(dataSet.saveRecord).not.toHaveBeenCalled()
    config.destroy()
  })

  it('saves only the enterprise row config member and verifies the reread', async () => {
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

  it('leaves rejected and unconfirmed draft settlement with the original DataSet', async () => {
    const config = await EnterpriseDefaultApplication.load(() => undefined)
    state.saveError = new Error('rejected')
    await expect(config.save('APP-A')).rejects.toThrow('rejected')
    expect(view.discardPendingChanges).not.toHaveBeenCalled()
    expect(config.recoveryAction).toBeNull()

    state.unconfirmed = true
    await expect(config.save('APP-A')).rejects.toThrow('rejected')
    expect(view.discardPendingChanges).not.toHaveBeenCalled()
    expect(config.recoveryAction).toBe('receipt')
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
})

it.each(['same','changed','removed','missing field'] as const)(
  'reuses the original enterprise row at application selection when the default is %s', async condition => {
    state.config['defaultApplicationId'] = 'APP-A'
    navigationState.beforeVerify = () => {
      expect(state.destroyed).toBe(0)
      if (condition === 'changed') state.config['defaultApplicationId'] = 'APP-OTHER'
      if (condition === 'removed') delete state.config['defaultApplicationId']
      if (condition === 'missing field') state.rows = [{rowid: 'ENT-1'}]
    }
    const {router} = await land()
    expect(view.requestRefresh).toHaveBeenCalledTimes(2)
    expect(view.queryContext).toMatchObject({enterpriseId: 'ENT-1'})
    expect(state.destroyed).toBe(1)
    expect(dataSet.saveRecord).not.toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe(condition === 'same' ? '/apps/APP-A/home' : catalogPath)
    expect(navigationState.verifyFailure).toBe(
      condition === 'same' ? '' : condition === 'missing field' ? '原企业查询未返回配置字段' : '企业默认项目已变更，已进入应用列表',
    )
  },
)

it('ignores a late enterprise default application after the user leaves the login route', async () => {
  state.config['defaultApplicationId'] = 'APP-A'
  const router = routerProbe()
  await router.push('/login')
  let settle: ((result: LandingState['refresh']) => void) | undefined
  view.requestRefresh.mockImplementationOnce(() => new Promise(resolve => {settle = resolve}))
  const pending = enterEnterpriseLanding({router, ui})
  await vi.waitFor(() => expect(settle).toBeDefined())
  await router.push('/other')
  settle?.({success: true, refreshStatus: 'read'})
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

it.each(['zero-write','deferred-reload','extra-enterprise','missing-enterprise','wrong-enterprise','hidden-config','different-value','confirmed',
  'clear-retired', 'clear-conflict', 'reject-exact-default-draft', 'reject-with-later-same-row-draft', 'unknown-matching-config',
  'unknown-different-config', 'unknown-changed-login', 'unknown-cleared-config', 'late-login-before-dispatch', 'confirmed-readback-retry',
  'set-with-missing-sibling', 'clear-with-missing-sibling',
  'missing-config-login', 'missing-config-save', 'missing-config-exit', 'missing-config-clear-readback'] as const)(
  'keeps actual enterprise default receipts distinct (%s)', async mode => {
  const {DataSet,DataSpaceRuntimeApi}=await import('@spark-appworks/spark-data')
  const {ApiBackend}=await import('../../../runtime/page/api-provider/api-provider.fixture')
  const {loadLowcodeEnterpriseCatalog}=await import('@/platform-adapters/tenant/enterprise-catalog')
  const {getFormalModelView}=await import('@/platform-adapters/data-space/catalog-dataview')
  const backend=new ApiBackend()
  const model='Base_Enterprise_Info', id='ENT-1'
  const clearing = mode === 'clear-retired' || mode === 'clear-conflict' || mode === 'missing-config-clear-readback' || mode === 'clear-with-missing-sibling'
  const missingSibling = mode === 'set-with-missing-sibling' || mode === 'clear-with-missing-sibling'
  const lostClear = mode === 'unknown-cleared-config'
  backend.records[model]=[{rowid:id,ent_config:clearing || lostClear ? '{"defaultApplicationId":"APP-REMOVED","registerAudit":false}' : '{}'}]
  const ds=DataSet.fromJson({scenarioId:'ENT-SCENE',tables:{enterpriseRows:{
    ...registration.tables.Base_Enterprise_Info,
    columns:[{name:'rowid',type:'string',isPrimaryKey:true},{name:'ent_config',type:'string'}],
    views:{default:{autoLoad:false},tenantEnterprise:{autoLoad:false,commitMode:'staged',queryConfig:{pagination:'none'}}},
  }}})
  const formal=ds.getView('enterpriseRows','tenantEnterprise')
  if(!formal)throw Error('Missing formal enterprise fixture view')
  const runtime=new DataSpaceRuntimeApi({http:backend,readScope:()=>({token:'CATALOG',headers:{}})})
  const modelId = registration.tables.Base_Enterprise_Info.modelBinding.modelId
  runtime.bindModelView(formal,{id:modelId,name:model,metaName:model,sourceName:model,
    sourceId:'DATABASE',sourceType:'table',primaryKey:'rowid',businessMain:false,raw:{},
    fields:['rowid','ent_config'].map(name=>({id:name,modelId,name,canonicalName:name,
      type:'varchar',description:name,primaryKey:name==='rowid',output:true,computed:false,order:0,orderType:'',raw:{}})),
  })
  vi.mocked(loadLowcodeEnterpriseCatalog).mockResolvedValueOnce(ds)
  vi.mocked(getFormalModelView).mockReturnValueOnce(formal)
  if (mode === 'missing-config-login') {
    backend.records[model] = [{rowid: id}]
    const {router} = await land()
    expect(router.currentRoute.value.path).toBe(catalogPath)
    expect(state.messages).toEqual(['warning:企业默认应用读取失败：原企业查询未返回配置字段，已进入应用列表'])
    expect(backend.saves).toHaveLength(0)
    return
  }
  const config=await EnterpriseDefaultApplication.load(()=>undefined)
  try{
    if (mode === 'missing-config-save' || mode === 'missing-config-exit') {
      backend.records[model] = [{rowid: id}]
      const operation = mode === 'missing-config-save' ? config.save('APP-A', '') : config.assertNotReferenced('APP-A')
      await expect(operation).rejects.toThrow('原企业查询未返回配置字段')
      expect(formal.hasEditingChanges(id)).toBe(false)
      expect(backend.saves).toHaveLength(0)
      expect(backend.reads).toHaveLength(2)
    } else if (mode === 'missing-config-clear-readback') {
      let confirmed: EnterpriseRow | undefined
      const stop = ds.setSaveCompletionHandler(() => {
        confirmed = backend.records[model]?.[0]
        backend.records[model] = [{rowid: id}]
      })
      try {
        await expect(config.save(null, 'APP-REMOVED')).rejects.toThrow('回读失败')
      } finally { stop() }
      expect(config.recoveryAction).toBe('readback')
      expect(backend.saves).toHaveLength(1)
      if (!confirmed) throw Error('缺少已写入的企业配置样本')
      backend.records[model] = [confirmed]
      await config.verifyOriginalSave()
      expect(config.recoveryAction).toBeNull()
      expect(config.applicationId).toBe('')
      expect(backend.saves).toHaveLength(1)
      expect(backend.reads).toHaveLength(4)
    } else if (missingSibling) {
      const siblings = {registerAudit: true, policy: {length: 12}}
      const preflight = clearing ? {defaultApplicationId: 'APP-REMOVED', ...siblings} : siblings
      backend.records[model] = [{rowid: id, ent_config: JSON.stringify(preflight)}]
      const accepted = clearing ? siblings : {defaultApplicationId: 'APP-A', ...siblings}
      const stop = ds.setSaveCompletionHandler(() => {
        const partial = clearing ? {registerAudit: true} : {registerAudit: true, defaultApplicationId: 'APP-A'}
        backend.records[model] = [{rowid: id, ent_config: JSON.stringify(partial)}]
      })
      try {
        await expect(config.save(clearing ? null : 'APP-A')).rejects.toThrow('回读结果与提交不一致')
      } finally {stop()}
      expect(config.recoveryAction).toBe('readback')
      expect(backend.saves).toHaveLength(1)
      const raw = backend.saves[0]?.changed[0]?.['ent_config']
      if (typeof raw !== 'string') throw Error('缺少本次提交的企业配置 JSON')
      expect(JSON.parse(raw)).toEqual(accepted)
      const {policy, ...other} = accepted
      backend.records[model] = [{rowid: id, ent_config: JSON.stringify({policy, ...other})}]
      await config.verifyOriginalSave()
      expect(config.recoveryAction).toBeNull()
      expect(config.applicationId).toBe(clearing ? '' : 'APP-A')
      expect(backend.saves).toHaveLength(1)
      expect(backend.reads).toHaveLength(4)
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
    } else if (mode === 'late-login-before-dispatch') {
      const release = backend.interceptors.request.use({onRequest(request) {
        if (request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') state.authenticationVersion++
        return request
      }})
      try {
        await expect(config.save('APP-A')).rejects.toThrow('登录会话已变化')
      } finally {release()}
      expect(state.authenticationVersion).toBe(1)
      expect(backend.saves).toEqual([])
      expect(formal.hasUnconfirmedSave).toBe(false)
    } else if (mode === 'unknown-matching-config' || mode === 'unknown-different-config' || mode === 'unknown-changed-login' || lostClear) {
      backend.failAfterWrite = true
      await expect(config.save(lostClear ? null : 'APP-A')).rejects.toThrow()
      expect(config.recoveryAction).toBe('receipt')
      expect(config.blocksDeparture).toBe(true)
      expect(backend.saves).toHaveLength(1)
      if (mode === 'unknown-changed-login') {
        const readCount = backend.reads.length
        state.authenticationVersion++
        expect(config.recoveryAction).toBeNull()
        expect(config.blocksDeparture).toBe(false)
        await expect(config.verifyOriginalSave()).rejects.toThrow('登录会话已变化')
        expect(backend.reads).toHaveLength(readCount)
        expect(backend.saves).toHaveLength(1)
        return
      }
      if (mode === 'unknown-different-config') {
        backend.records[model] = [{rowid: id, ent_config: '{"defaultApplicationId":"APP-A","registerAudit":true}'}]
        await expect(config.verifyOriginalSave()).rejects.toThrow()
        expect(config.recoveryAction).toBe('receipt')
        expect(backend.saves).toHaveLength(1)
        backend.records[model] = [{rowid: id, ent_config: backend.saves[0]?.changed[0]?.['ent_config']}]
      }
      const reads = backend.reads.length
      await expect(config.verifyOriginalSave()).rejects.toThrow('原默认项目提交仍未确认')
      expect(config.recoveryAction).toBe('receipt')
      expect(config.blocksDeparture).toBe(true)
      expect(ds.saveJournal).toMatchObject({currentRecoverableAction:'verify-original-receipt',views:[{ids:[id],state:'unknown'}]})
      expect(backend.reads).toHaveLength(reads + 1)
      expect(JSON.stringify(backend.reads.at(-1)?.data)).toContain(id)
      await expect(config.save(lostClear ? null : 'APP-A')).rejects.toThrow('上一次企业配置尚未保存或确认')
      expect(backend.saves).toHaveLength(1)
    } else if (mode === 'reject-exact-default-draft' || mode === 'reject-with-later-same-row-draft') {
      backend.rejectNextSave = true
      if (mode === 'reject-with-later-same-row-draft') {
        backend.interceptors.request.use({onRequest(request) {
          if (request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') {
            formal.updateEditingMember(id,{field:'ent_config',path:['note'],value:'later draft'})
          }
          return request
        }})
      }
      await expect(config.save('APP-A')).rejects.toThrow()
      expect(backend.saves).toHaveLength(0)
      expect(config.recoveryAction).toBeNull()
      if (mode === 'reject-with-later-same-row-draft') {
        expect(formal.hasEditingChanges(id)).toBe(true)
        expect(formal.getEditingRow(id)?.['ent_config']).toContain('later draft')
      } else {
        expect(formal.hasEditingChanges(id)).toBe(false)
        await config.save('APP-A')
        expect(config.applicationId).toBe('APP-A')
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
          expect(config.recoveryAction).toBe('readback')
          expect(config.applicationId).toBe('APP-OTHER')
          backend.records[model] = [{rowid: id, ent_config: backend.saves[0]?.changed[0]?.['ent_config']}]
          await config.verifyOriginalSave()
          expect(config.recoveryAction).toBeNull()
          expect(backend.saves).toHaveLength(1)
        }
      }
    }
  }finally{config.destroy()}
})
