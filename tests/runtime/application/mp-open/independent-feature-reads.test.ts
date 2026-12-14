import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import ElementPlus from 'element-plus'
import { RendererTable, Spark, registerAllRenderers } from '@spark-appworks/spark-component'
import { bindDataSetReadonlyCommandQuery, DataSet, RequestState, type DataRow, type DataView } from '@spark-appworks/spark-data'
import Channels from '@/views/features/integration/mp-open/ui/channels-page.vue'
import Relations from '@/views/features/integration/mp-open/ui/my-miniapp-relations.vue'
import MyMiniapp from '@/views/features/integration/mp-open/ui/my-miniapp-page.vue'

const scenarioLoader = vi.hoisted(() => vi.fn())
vi.mock('@/platform-adapters/data-space/runtime', () => ({
  loadLowcodeRuntimeScenario: scenarioLoader,
}))

const cases = {
  channels: {
    scenarioId: '0BBCD14A992018D72F7D0131BBEE6700',
    page: 'channels-page',
    fastSection: '运营号',
    slowSection: '视频号账号',
    members: [['base_channel_operator_account', 'operators'], ['WechatChannelsAccounts', 'default']],
    rows: [],
  },
  relations: {
    scenarioId: '547CB8AD9613D81428C2280A8FC22819',
    page: 'my-miniapp-page',
    fastSection: '安装申请',
    slowSection: '渠道部署',
    members: [['base_channel_miniapp_template_application', 'applications'], ['base_channel_miniapp_deployment', 'deployments'],
      ['base_channel_account_application', 'bindings']],
    rows: [{ id: 'AP-1', channel_account_id: 'ACCOUNT' }],
  },
} as const

type Feature = keyof typeof cases

registerAllRenderers()

async function openFeature(feature: Feature, withCatalog = false, fastCount: 'reported' | 'unknown' = 'reported') {
  const {scenarioId, page, members, rows} = cases[feature]
  const tables = Object.fromEntries(members.map(([tableName, viewId]) => [tableName, {
    tableName, resourceType: 'service-query',
    resourceId: tableName,
    columns: [
      {name: 'id', type: 'string', isPrimaryKey: true},
      {name: 'channel_account_id', type: 'string'},
      {name: 'usage_code', type: 'string'}, {name: 'status', type: 'string'},
    ],
    views: {default: {}, [viewId]: {}},
  }]))
  const dataSet = DataSet.fromJson({scenarioId, tables})
  let settle = (_result: DataRow[]) => {}
  let deny = (_error: Error) => {}
  const pending = new Promise<DataRow[]>((resolve, reject) => {
    settle = resolve
    deny = reject
  })
  const readSlow = vi.fn(() => pending)
  const readFast = vi.fn(async () => ({rows: rows.map(row => ({...row})), total: rows.length}))
  const views = members.map(([tableName, viewId], index) => {
    const view = dataSet.getView(tableName, viewId)
    if (!view) throw new Error('Missing fixture named view')
    bindDataSetReadonlyCommandQuery(view, {
      resource: {resourceType: 'service-query', resourceId: tableName},
      guard: () => {},
      ...(index === 0 && fastCount === 'reported' ? {loadPage: readFast} :
        {loadRows: index === 0 ? async () => (await readFast()).rows : index === 1 ? readSlow : async () => []}),
    })
    return view
  })
  const [fast, slow] = views
  if (!fast || !slow) throw new Error('Missing paired fixture views')
  const loadScenario = vi.fn()
  scenarioLoader.mockImplementation(loadScenario)
  let accountDirectory: DataView | undefined
  if (withCatalog) {
    const tableName = 'base_enterprise_channel_account'
    const directory = DataSet.fromJson({scenarioId,tables:{[tableName]:{
      resourceType:'service-query',resourceId:tableName,
      columns:[{name:'id',type:'string',isPrimaryKey:true},{name:'account_type',type:'string'}],
      views:{default:{},accounts:{}},
    }}})
    const accounts = directory.getView(tableName,'accounts')
    if (!accounts) throw new Error('Missing account directory')
    accountDirectory = accounts
    bindDataSetReadonlyCommandQuery(accounts,{
      resource:{resourceType:'service-query',resourceId:tableName}, guard:()=>{},
      loadPage:async()=>({rows:[{id:'ACCOUNT',account_type:'MINIAPP'}],total:1}),
    })
    loadScenario.mockResolvedValueOnce(directory)
  }
  loadScenario.mockResolvedValueOnce(dataSet)
  const component = defineComponent({
    render: () => withCatalog ? h(MyMiniapp) : feature === 'channels' ? h(Channels) : h(Relations, {accountKey: 'ACCOUNT'}),
  })
  const path = `/apps/APP/features/integration/mp-open/ui/${page}`
  const router = createRouter({history: createMemoryHistory(), routes: [{path, name:'registered-mp-open-feature', component, meta: {
    nodeId: scenarioId, blueprintScenarioId: scenarioId, systemPageIdentityState: 'resolved',
  }}]})
  await router.push(path)
  const wrapper = mount(component, {global: {
    plugins:[router,ElementPlus,Spark.createPlugin()],
    ...(withCatalog ? {stubs:{RendererDialog:{template:'<div><slot /></div>'}}} : {}),
  }})
  if (accountDirectory) {
    try {
      await vi.waitFor(()=>expect(wrapper.findComponent(RendererTable).exists()).toBe(true))
      const actionNode=wrapper.getComponent(RendererTable).props('actions')?.children?.[0]
      const action=typeof actionNode==='object'?actionNode.props?.['onClick']:undefined
      const row=accountDirectory.rows[0]
      if(typeof action!=='function'||!row)throw Error('Missing published account relations action')
      action(row)
    } catch (error) {
      wrapper.unmount()
      settle([])
      throw error
    }
  }
  return {wrapper, router, loadScenario, fast, slow, readFast, readSlow, settle, deny}
}

describe('independent mp-open initial reads', () => {
  it.each(['reported','unknown'] as const)('shows the operator empty state only for a complete current result, total %s', async count => {
    const f = await openFeature('channels', false, count)
    const empty = () => f.wrapper.get('[aria-label="运营号"]').text().includes('没有符合条件的运营号')
    try {
      await vi.waitFor(() => expect(f.fast.requestState).toBe(RequestState.Loaded))
      await flushPromises()
      expect(empty()).toBe(count === 'reported')
      f.fast.queryContext = {...f.fast.queryContext, search: 'another-query'}
      await vi.waitFor(() => expect(empty()).toBe(false))
      f.readFast.mockResolvedValueOnce({rows: [], total: 1})
      await f.fast.refresh()
      await flushPromises()
      expect(empty()).toBe(false)
      await f.fast.refresh()
      await vi.waitFor(() => expect(empty()).toBe(count === 'reported'))
      expect(f.readSlow).toHaveBeenCalledOnce()
    } finally {
      f.wrapper.unmount()
      f.settle([])
      await flushPromises()
    }
  })
  it.each(['channels','relations'] as const)('surfaces the completed view while a peer read is pending on %s', async feature => {
    const f = await openFeature(feature)
    const {fastSection, slowSection} = cases[feature]
    const section = (name: string) => f.wrapper.get(`[aria-label="${name}"]`)
    try {
      await vi.waitFor(() => expect(f.readSlow).toHaveBeenCalledOnce())
      await vi.waitFor(() => expect(f.fast.requestState).toBe(RequestState.Loaded))
      await flushPromises()
      expect(f.wrapper.find(`[aria-label="${fastSection}"]`).exists()).toBe(true)
      expect(f.slow.requestState).toBe(RequestState.Loading)
      if (feature === 'channels') {
        expect(section(fastSection).text()).toContain('没有符合条件的运营号')
        f.deny(new Error('专用账号无权读取'))
        await vi.waitFor(() => expect(section(slowSection).get('[role="alert"]').text()).toContain('专用账号无权读取'))
      } else {
        expect(f.fast.rows).toMatchObject([{id: 'AP-1', channel_account_id: 'ACCOUNT'}])
        f.settle([{id: 'DEP-1', channel_account_id: 'ACCOUNT'}])
        await vi.waitFor(() => expect(f.slow.requestState).toBe(RequestState.Loaded))
        expect(f.slow.rows).toMatchObject([{id: 'DEP-1'}])
      }
      expect(section(fastSection).isVisible()).toBe(true)
      expect(f.readFast).toHaveBeenCalledOnce()
      expect(f.readSlow).toHaveBeenCalledOnce()
    } finally {
      f.wrapper.unmount()
      f.settle([])
      await flushPromises()
    }
  })

  it.each([['channels',false],['relations',false],['relations',true]] as const)('keeps parallel reads on the same authorized instance after a hash change on %s (catalog=%s)', async (feature,withCatalog) => {
    const f=await openFeature(feature,withCatalog)
    try {
      await vi.waitFor(()=>expect(f.readSlow).toHaveBeenCalledOnce())
      await vi.waitFor(()=>expect(f.fast.requestState).toBe(RequestState.Loaded))
      const pendingContext=f.slow.queryContext
      const route=f.router.currentRoute.value
      await f.router.push({path:route.path,query:route.query,hash:'#current-section'})
      await flushPromises()
      expect(f.router.currentRoute.value.hash).toBe('#current-section')
      expect(f.fast.destroyed).toBe(false)
      expect(f.slow.destroyed).toBe(false)
      expect(f.slow.queryContext).toBe(pendingContext)
      expect(f.readFast).toHaveBeenCalledOnce()
      expect(f.readSlow).toHaveBeenCalledOnce()
      await f.router.push({path:route.path,query:route.query,hash:'#another-section'})
      await flushPromises()
      expect(f.slow.destroyed).toBe(false)
      expect(f.loadScenario).toHaveBeenCalledTimes(withCatalog ? 2 : 1)
      f.settle([{id:'PENDING-ROW',channel_account_id:'ACCOUNT'}])
      await vi.waitFor(()=>expect(f.slow.rows).toMatchObject([{id:'PENDING-ROW'}]))
      expect(f.wrapper.get(`[aria-label="${cases[feature].fastSection}"]`).isVisible()).toBe(true)
    }finally{
      f.wrapper.unmount()
      f.settle([])
      await flushPromises()
    }
  })

  it.each(['business-query','navigation'] as const)('retires parallel reads when the %s changes', async change => {
    const f=await openFeature('channels')
    try {
      await vi.waitFor(()=>expect(f.readSlow).toHaveBeenCalledOnce())
      const route=f.router.currentRoute.value
      if(change==='navigation'){
        const component=route.matched[0]?.components?.['default']
        if(!component)throw Error('Missing current authorized route')
        f.router.removeRoute('registered-mp-open-feature')
        f.router.addRoute({name:'replacement-channel-page',path:route.path,component,
          meta:{...route.meta,systemPageIdentityState:'error'}})
      }
      if(change==='business-query')f.loadScenario.mockRejectedValueOnce(new Error('fixture next scenario denied'))
      await f.router.replace(change==='business-query'
        ?{path:route.path,query:{record:'B'},hash:'#another-section'}
        :{name:'replacement-channel-page',hash:'#another-section'})
      await vi.waitFor(()=>expect(f.slow.destroyed).toBe(true))
      f.settle([{id:'LATE'}])
      await flushPromises()
      expect(f.wrapper.find(`[aria-label="${cases.channels.fastSection}"]`).exists()).toBe(false)
      expect(f.loadScenario).toHaveBeenCalledTimes(change==='business-query'?2:1)
      expect(f.readSlow).toHaveBeenCalledOnce()
    }finally{
      f.wrapper.unmount()
      f.settle([])
      await flushPromises()
    }
  })

  it('keeps a late account result in its retired instance after independent reopen', async () => {
    const old = await openFeature('channels')
    try {
      await vi.waitFor(() => expect(old.readSlow).toHaveBeenCalledOnce())
    } finally {
      old.wrapper.unmount()
    }
    const current = await openFeature('channels')
    try {
      await vi.waitFor(() => expect(current.readSlow).toHaveBeenCalledOnce())
      expect(old.slow.destroyed).toBe(true)
      old.settle([{id: 'RETIRED'}])
      await flushPromises()
      expect(current.slow.requestState).toBe(RequestState.Loading)
      expect(current.slow.rows).toEqual([])
      current.settle([{id: 'CURRENT'}])
      await vi.waitFor(() => expect(current.slow.rows).toMatchObject([{id: 'CURRENT'}]))
      expect(current.readSlow).toHaveBeenCalledOnce()
    } finally {
      current.wrapper.unmount()
      current.settle([])
      await flushPromises()
    }
  })
})

it('keeps the operator section live when the separate account view is absent', async () => {
  const {scenarioId,page,members} = cases.channels
  const [tableName,viewId] = members[0]
  const resource = {resourceType:'service-query',resourceId:tableName}
  const ds = DataSet.fromJson({scenarioId,tables:{[tableName]:{...resource,tableName,
    columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{},[viewId]:{}}}}})
  const read = vi.fn(async () => ({rows:[],total:0}))
  bindDataSetReadonlyCommandQuery(ds.getView(tableName,viewId)!,{resource,guard:()=>{},loadPage:read})
  scenarioLoader.mockResolvedValueOnce(ds)
  const path = `/apps/APP/features/integration/mp-open/ui/${page}`
  const router = createRouter({history:createMemoryHistory(),routes:[{path,component:Channels,meta:{
    nodeId:scenarioId,blueprintScenarioId:scenarioId,systemPageIdentityState:'resolved',
  }}]})
  await router.push(path)
  const wrapper = mount(Channels,{global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
  try {
    await flushPromises()
    expect(wrapper.get('[aria-label="视频号账号"] [role="alert"]').text()).toContain('缺少')
    expect(wrapper.get('[aria-label="运营号"]').text()).toContain('没有符合条件的运营号')
    expect(read).toHaveBeenCalledOnce()
  } finally {wrapper.unmount()}
})
