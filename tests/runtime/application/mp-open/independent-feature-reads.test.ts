import { describe, expect, it, vi } from 'vitest'
import { config, flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import ElementPlus from 'element-plus'
import { RendererForm, RendererTable, Spark, registerAllRenderers } from '@spark-appworks/spark-component'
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

async function openFeature(feature: Feature, withCatalog:boolean|'blank'|'missing'|'hidden' = false, counts: 'reported' | 'unknown' | 'bothReported' = 'reported') {
  const {scenarioId, page, members, rows} = cases[feature]
  const tables = Object.fromEntries(members.map(([tableName, viewId]) => [tableName, {
    tableName, resourceType: 'service-query',
    resourceId: tableName,
    columns: [
      {name: 'id', type: 'string', isPrimaryKey: true}, {name:'nickName',type:'string'}, {name:'authorizerAppId',type:'string'},
      {name: 'channel_account_id', type: 'string'}, {name:'deployment_id',type:'string'}, {name:'provider',type:'string'},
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
  const totals=new Map<string,number>()
  const pages=new Map<string,DataRow[]>()
  const views = members.map(([tableName, viewId], index) => {
    const view = dataSet.getView(tableName, viewId)
    if (!view) throw new Error('Missing fixture named view')
    bindDataSetReadonlyCommandQuery(view, {
      resource: {resourceType: 'service-query', resourceId: tableName},
      guard: () => {},
      ...(feature==='relations'||(feature==='channels'&&index===1&&counts==='bothReported')?{loadPage:async()=>{
        const page=pages.get(viewId)
        if(page)return {rows:page,total:totals.get(viewId)??page.length}
        if(index===0)return readFast()
        const items=index===1?await readSlow():[]
        return {rows:items,total:items.length}
      }}:index === 0 && counts !== 'unknown' ? {loadPage: readFast} :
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
      columns:[{name:'id',type:'string',isPrimaryKey:true},{name:'account_type',type:'string'},{name:'provider',type:'string'}],
      views:{default:{},accounts:{}},
    }}})
    const accounts = directory.getView(tableName,'accounts')
    if (!accounts) throw new Error('Missing account directory')
    accountDirectory = accounts
    bindDataSetReadonlyCommandQuery(accounts,{
      resource:{resourceType:'service-query',resourceId:tableName}, guard:()=>{},
      loadPage:async()=>({rows:[{id:accounts.page===2?'ACCOUNT-B':'ACCOUNT',account_type:'MINIAPP',provider:withCatalog==='blank'?' ':withCatalog==='missing'?undefined:accounts.page===2?'DOUYIN_OPEN':'WECHAT_OPEN'}],total:accounts.pageSize+1}),
    })
    if(withCatalog==='hidden'){
      const access=accounts.fieldAccess.bind(accounts)
      vi.spyOn(accounts,'fieldAccess').mockImplementation((row,field)=>{
        const current=access(row,field)
        return field==='provider'?{...current,read:'invisible',component:'hidden'}:current
      })
    }
    loadScenario.mockResolvedValueOnce(directory)
  }
  loadScenario.mockResolvedValueOnce(dataSet)
  const component = defineComponent({
    render: () => withCatalog ? h(MyMiniapp) : feature === 'channels' ? h(Channels) : h(Relations, {accountKey: 'ACCOUNT',provider:'WECHAT_OPEN'}),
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
  return {wrapper, router, loadScenario, fast, slow, readFast, readSlow, settle, deny, accountDirectory, tables, pages, totals, views}
}

describe('independent mp-open initial reads', () => {
  it('翻页打开第二账号后，原部署回包不改变新账号的三项范围和结果',async()=>{
    const f=await openFeature('relations',true)
    const second=DataSet.fromJson({scenarioId:cases.relations.scenarioId,tables:f.tables})
    try{
      await vi.waitFor(()=>expect(f.readSlow).toHaveBeenCalledOnce())
      const directory=f.accountDirectory!
      directory.page=2
      await directory.refresh()
      await flushPromises()
      expect(directory.rows[0]?.['id']).toBe('ACCOUNT-B')
      const views=cases.relations.members.map(([tableName,viewId])=>{
        const view=second.getView(tableName,viewId)!
        bindDataSetReadonlyCommandQuery(view,{
          resource:{resourceType:'service-query',resourceId:tableName},guard:()=>{},
          loadRows:async()=>[{id:viewId,channel_account_id:'ACCOUNT-B',provider:'DOUYIN_OPEN',usage_code:'RUNTIME',status:'ACTIVE'}],
        })
        return view
      })
      f.loadScenario.mockResolvedValueOnce(second)
      const node=f.wrapper.getComponent(RendererTable).props('actions')?.children?.[0]
      const action=typeof node==='object'?node.props?.['onClick']:undefined
      if(typeof action!=='function')throw Error('Missing account action')
      action(directory.rows[0])
      await vi.waitFor(()=>expect(views.every(view=>view.requestState===RequestState.Loaded)).toBe(true))
      f.settle([{id:'LATE',channel_account_id:'ACCOUNT'}])
      await flushPromises()
      const account={field:'channel_account_id',operator:'eq',value:'ACCOUNT-B'}
      expect(views.map(view=>view.scopeFilter)).toEqual([account,{logic:'and',filters:[account,{field:'provider',operator:'eq',value:'DOUYIN_OPEN'}]},{logic:'and',filters:[account,
        {field:'usage_code',operator:'eq',value:'RUNTIME'},{field:'status',operator:'eq',value:'ACTIVE'}]}])
      for(const view of views)expect(view.rows).toMatchObject([{id:view.viewId,channel_account_id:'ACCOUNT-B'}])
      expect(f.loadScenario).toHaveBeenCalledTimes(3)
    }finally{
      f.wrapper.unmount()
      if(!second.destroyed)second.destroy()
      f.settle([])
      await flushPromises()
    }
  })
  it.each(['同键重查','翻页','清空'] as const)('账号目录%s后释放原关联并拒绝迟到部署',async change=>{
    const f=await openFeature('relations',true)
    try{
      await vi.waitFor(()=>expect(f.readSlow).toHaveBeenCalledOnce())
      const directory=f.accountDirectory!
      const original=directory.rows[0]
      expect(f.wrapper.findComponent(Relations).exists()).toBe(true)
      if(change==='清空')directory.resetState()
      else{
        if(change==='翻页')directory.page=2
        await directory.refresh()
      }
      await flushPromises()
      expect(f.wrapper.findComponent(Relations).exists()).toBe(false)
      expect(f.fast.destroyed).toBe(true)
      expect(f.slow.destroyed).toBe(true)
      f.settle([{id:'LATE',channel_account_id:'ACCOUNT'}])
      await flushPromises()
      expect(f.wrapper.text()).not.toContain('LATE')
      const actionNode=f.wrapper.getComponent(RendererTable).props('actions')?.children?.[0]
      const action=typeof actionNode==='object'?actionNode.props?.['onClick']:undefined
      if(typeof action!=='function')throw Error('Missing account action')
      action(original)
      await flushPromises()
      expect(f.loadScenario).toHaveBeenCalledTimes(2)
      expect(f.wrapper.findComponent(Relations).exists()).toBe(false)
    }finally{
      f.wrapper.unmount()
      f.settle([])
      await flushPromises()
    }
  })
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
        f.settle([{id: 'DEP-1', channel_account_id: 'ACCOUNT', provider:'WECHAT_OPEN'}])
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
      f.settle([{id:'PENDING-ROW',channel_account_id:'ACCOUNT',provider:'WECHAT_OPEN'}])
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

it('keeps operators usable when the account view disappears during the first read', async () => {
  const f = await openFeature('channels')
  try {
    await vi.waitFor(() => expect(f.readSlow).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(f.fast.requestState).toBe(RequestState.Loaded))
    f.slow.getDataSet()!.removeTable('WechatChannelsAccounts')
    expect(f.slow.destroyed).toBe(true)
    f.settle([{id:'late-account'}])
    await flushPromises()
    expect(f.wrapper.get('[aria-label="视频号账号"] [role="alert"]').text()).toContain('可选视图已变化')
    expect(f.wrapper.get('[aria-label="运营号"]').text()).toContain('没有符合条件的运营号')
    expect(f.readFast).toHaveBeenCalledOnce()
    expect(f.readSlow).toHaveBeenCalledOnce()
  } finally { f.wrapper.unmount(); f.settle([]) }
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

it.each([
  ['applications',{channel_account_id:'OTHER'}],
  ['deployments',{channel_account_id:'OTHER'}],
  ['bindings',{channel_account_id:'OTHER'}],
  ['bindings',{usage_code:'DESIGN'}],
  ['bindings',{status:'INACTIVE'}],
  ['applications',{channel_account_id:null}],
  ['applications',{id:'ONE'}],
  ['bindings',{id:' '}],
  ['deployments',{channel_account_id:' ACCOUNT '}],
  ['deployments',{provider:'DOUYIN_OPEN'}],['deployments',{provider:null}],
] as const)('账号关联 %s 拒收整页异常记录 %o 并可独立重查',async (name,patch)=>{
  const f=await openFeature('relations')
  try{
    f.settle([{id:'DEP',channel_account_id:'ACCOUNT',provider:'WECHAT_OPEN'}])
    await vi.waitFor(()=>expect(f.views.every(view=>view.requestState===RequestState.Loaded)).toBe(true))
    const target=f.views.find(view=>view.viewId===name)!
    const others=f.views.filter(view=>view!==target).map(view=>view.captureReadResult())
    const valid={id:'ONE',channel_account_id:'ACCOUNT',provider:'WECHAT_OPEN',usage_code:'RUNTIME',status:'ACTIVE'}
    f.pages.set(name,[valid,{...valid,id:'TWO',...patch}])
    expect((await target.requestRefresh()).refreshStatus).toBe('failed')
    expect(target.loadingError?.message).toContain('账号关联查询范围')
    await flushPromises()
    expect(f.wrapper.text()).toContain('账号关联查询范围')
    expect(()=>target.captureReadResult()).toThrow()
    expect(target.rows.some(row=>row['id']==='TWO')).toBe(false)
    for(const verify of others)verify()
    f.pages.set(name,[valid])
    expect((await target.requestRefresh()).refreshStatus).toBe('read')
    expect(target.rows).toMatchObject([{id:'ONE',channel_account_id:'ACCOUNT'}])
    await flushPromises()
    expect(f.wrapper.text()).not.toContain('账号关联查询范围')
    for(const verify of others)verify()
  }finally{
    f.wrapper.unmount()
    f.settle([])
    await flushPromises()
  }
})

it.each(['同页','跨页','首屏缺行'] as const)('同一账号生效运行绑定异常时拒绝采用并允许独立重查 %s',async mode=>{
  const f=await openFeature('relations')
  try{
    f.settle([{id:'DEP',channel_account_id:'ACCOUNT',provider:'WECHAT_OPEN'}])
    await vi.waitFor(()=>expect(f.views.every(view=>view.requestState===RequestState.Loaded)).toBe(true))
    const target=f.views.find(view=>view.viewId==='bindings')
    if(!target)throw Error('缺少运行绑定视图')
    const others=f.views.filter(view=>view!==target).map(view=>view.captureReadResult())
    const one={id:'FIRST',channel_account_id:'ACCOUNT',usage_code:'RUNTIME',status:'ACTIVE'}
    f.pages.set('bindings',mode==='同页'?[one,{...one,id:'SECOND'}]:mode==='首屏缺行'?[]:[one])
    f.totals.set('bindings',mode==='首屏缺行'?1:2)
    expect((await target.requestRefresh()).refreshStatus).toBe('failed')
    expect(target.loadingError?.message).toContain(mode==='首屏缺行'?'生效运行绑定不完整':'生效运行绑定不唯一')
    expect(()=>target.captureReadResult()).toThrow()
    await flushPromises()
    expect(f.wrapper.text()).not.toContain('FIRST')
    for(const verify of others)verify()
    if(mode==='首屏缺行'){
      f.totals.set('bindings',0)
      expect((await target.requestRefresh()).refreshStatus).toBe('read')
      expect(target.readSnapshot().rows).toHaveLength(0)
      for(const verify of others)verify()
    }
    f.totals.delete('bindings')
    f.pages.set('bindings',[one])
    expect((await target.requestRefresh()).refreshStatus).toBe('read')
    expect(target.rows).toMatchObject([one])
    for(const verify of others)verify()
  }finally{f.wrapper.unmount();f.settle([]);await flushPromises()}
})

describe('原申请部署',()=>{
  const exact={id:'D2',channel_account_id:'ACCOUNT',provider:'WECHAT_OPEN',status:'READY'}
  async function setup(){
    const f=await openFeature('relations')
    f.settle([{...exact,id:'D1'}])
    try{
      await vi.waitFor(()=>expect(f.views.every(view=>view.requestState===RequestState.Loaded)).toBe(true))
      f.pages.set('applications',[
        {id:'A1',channel_account_id:'ACCOUNT',deployment_id:'D1'},
        {id:'A2',channel_account_id:'ACCOUNT',deployment_id:'D2'},
        {id:'A3',channel_account_id:'ACCOUNT',deployment_id:null},
      ])
      await f.fast.refresh()
      f.fast.setCurrentRow(f.fast.rows[0]!)
      await flushPromises()
      const table=f.wrapper.findAllComponents(RendererTable).find(item=>item.props('dataViewKey')?.endsWith('@applications'))
      const node=table?.props('actions')?.children?.[0]
      const action=typeof node==='object'?node.props?.['onClick']:undefined
      if(typeof action!=='function')throw Error('申请缺少查看部署入口')
      const query=(loadPage:()=>Promise<{rows:DataRow[];total:number}>,index=1)=>{
        const ds=DataSet.fromJson({scenarioId:cases.relations.scenarioId,tables:f.tables})
        const [name,id]=cases.relations.members[1]
        const view=ds.getView(name,id)!
        bindDataSetReadonlyCommandQuery(view,{resource:{resourceType:'service-query',resourceId:name},guard:()=>{},loadPage})
        f.loadScenario.mockResolvedValueOnce(ds)
        if(index>=0)action(f.fast.rows[index])
        return view
      }
      return {...f,action,query}
    }catch(error){f.wrapper.unmount();throw error}
  }
  it('按触发行账号和部署键读取本页之外的部署，不改列表',async()=>{
    const f=await setup()
    try{
      const original=f.slow.captureReadResult()
      const view=f.query(async()=>({rows:[exact],total:1}))
      await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererForm).exists()).toBe(true))
      expect(view.scopeFilter).toEqual({logic:'and',filters:[
        {field:'channel_account_id',operator:'eq',value:'ACCOUNT'},{field:'provider',operator:'eq',value:'WECHAT_OPEN'},{field:'id',operator:'eq',value:'D2'},
      ]})
      expect(view.currentRow).toMatchObject(exact)
      expect(f.slow.rows).toMatchObject([{id:'D1'}])
      original()
    }finally{f.wrapper.unmount()}
  })
  it.each([
    {rows:[],total:0},{rows:[exact],total:2},{rows:[{...exact,id:'D1'}],total:1},
    {rows:[{...exact,channel_account_id:'OTHER'}],total:1},
    {rows:[{...exact,provider:'DOUYIN_OPEN'}],total:1},{rows:[{...exact,provider:undefined}],total:1},
    {rows:[exact,{...exact,id:'D3'}],total:2},
  ])('拒绝未唯一匹配的部署 %o',async page=>{
    const f=await setup()
    try{
      f.query(async()=>page)
      await vi.waitFor(()=>expect(f.wrapper.find('[aria-label="原申请部署"] [role="alert"]').exists()).toBe(true))
      expect(f.wrapper.findComponent(RendererForm).exists()).toBe(false)
      expect(f.slow.rows).toMatchObject([{id:'D1'}])
    }finally{f.wrapper.unmount()}
  })
  it('切换申请不接受前一次迟到的部署',async()=>{
    const f=await setup()
    let release=()=>{}
    try{
      const old=f.query(()=>new Promise(resolve=>{release=()=>resolve({rows:[exact],total:1})}))
      await vi.waitFor(()=>expect(old.requestState).toBe(RequestState.Loading))
      const current=f.query(async()=>({rows:[{...exact,id:'D1'}],total:1}),0)
      await vi.waitFor(()=>expect(current.currentRow?.['id']).toBe('D1'))
      expect(old.destroyed).toBe(true)
      release()
      await flushPromises()
      expect(current.currentRow?.['id']).toBe('D1')
      expect(f.wrapper.get('[aria-label="原申请部署"] h4').text()).toContain('A1')
      expect(f.loadScenario).toHaveBeenCalledTimes(3)
    }finally{release();f.wrapper.unmount()}
  })
  it('部署重试只重读原申请引用，不刷新关联列表',async()=>{
    const f=await setup()
    try{
      const originals=f.views.map(view=>view.captureReadResult())
      const first=f.query(async()=>({rows:[],total:0}))
      await vi.waitFor(()=>expect(f.wrapper.text()).toContain('未能按原申请确认唯一部署'))
      const second=f.query(async()=>({rows:[exact],total:1}),-1)
      const retry=f.wrapper.get('[aria-label="原申请部署"]').findAll('button').find(button=>button.text()==='重试')
      expect(retry).toBeDefined()
      await retry!.trigger('click')
      await vi.waitFor(()=>expect(second.currentRow?.['id']).toBe('D2'))
      expect(first.destroyed).toBe(true)
      for(const check of originals)check()
    }finally{f.wrapper.unmount()}
  })
  it('缺部署引用时不发请求，原申请重查使迟到详情失效',async()=>{
    const f=await setup()
    let release=()=>{}
    try{
      f.action(f.fast.rows[2])
      await flushPromises()
      expect(f.wrapper.text()).toContain('缺少可用的部署编号')
      expect(f.loadScenario).toHaveBeenCalledOnce()
      const view=f.query(()=>new Promise(resolve=>{release=()=>resolve({rows:[exact],total:1})}))
      await vi.waitFor(()=>expect(view.requestState).toBe(RequestState.Loading))
      await f.fast.refresh()
      await flushPromises()
      expect(view.destroyed).toBe(true)
      release()
      await flushPromises()
      expect(f.wrapper.find('[aria-label="原申请部署"]').exists()).toBe(false)
    }finally{release();f.wrapper.unmount()}
  })
})

it.each([false,true])('专用账号零行按覆盖证明展示，完整性 %s',async complete=>{
  const f=await openFeature('channels',false,complete?'bothReported':'reported')
  try{
    f.settle([])
    await vi.waitFor(()=>expect(f.slow.requestState).toBe(RequestState.Loaded))
    await flushPromises()
    const section=f.wrapper.get('[aria-label="视频号账号"]')
    expect(f.slow.isCompleteResult()).toBe(complete)
    expect(section.text()).toContain(complete?'没有符合条件的视频号账号':'本次未返回视频号账号，未确认完整范围')
    expect(section.find('.renderer-table-layout').exists()).toBe(false)
    expect(f.readSlow).toHaveBeenCalledOnce()
  }finally{f.wrapper.unmount();f.settle([])}
})
it('专用账号仅展示本次结果，不提供无效排序',async({onTestFinished})=>{
  const original=config.global.stubs
  const stubs={...original}
  for(const key of ['el-table','el-table-column','SparkComponentRenderer','spark-component-renderer'])delete stubs[key]
  config.global.stubs=stubs
  onTestFinished(()=>{config.global.stubs=original})
  const f=await openFeature('channels')
  try{
    f.settle([{id:'ONE',nickName:'账号样本',authorizerAppId:'WX-ONE'}])
    await vi.waitFor(()=>expect(f.slow.requestState).toBe(RequestState.Loaded))
    await flushPromises()
    const section=f.wrapper.get('[aria-label="视频号账号"]')
    expect(section.text()).toContain('仅显示本次返回的视频号账号，未确认完整范围')
    expect(section.find('.el-table').exists()).toBe(true)
    expect(section.text()).toContain('账号样本')
    expect(section.findAll('th').length).toBeGreaterThan(1)
    expect(section.find('th.is-sortable').exists()).toBe(false)
    expect(f.readSlow).toHaveBeenCalledOnce()
  }finally{f.wrapper.unmount();f.settle([])}
})

it.each(['blank','missing','hidden'] as const)('账号渠道 %s 时不查部署，申请和运行绑定仍独立可读',async mode=>{
  const f=await openFeature('relations',mode)
  try{
    await vi.waitFor(()=>expect(f.wrapper.text()).toContain('原账号渠道缺失或不可读'))
    expect(f.readSlow).not.toHaveBeenCalled()
    expect(f.fast.rows).toMatchObject([{id:'AP-1'}])
    expect(f.views[2]?.requestState).toBe(RequestState.Loaded)
    expect(f.wrapper.findAllComponents(RendererTable).some(table=>table.props('dataViewKey')?.endsWith('@deployments'))).toBe(false)
    const applications=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.endsWith('@applications'))
    expect(applications?.props('actions')?.children?.length??0).toBe(0)
  }finally{f.wrapper.unmount();f.settle([])}
})
it.each(['applications','deployments'])('withdraws the original account relations if the required %s view is replaced during initial reads', async viewId => {
  const f = await openFeature('relations')
  try {
    await vi.waitFor(() => expect(f.readSlow).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(f.fast.requestState).toBe(RequestState.Loaded))
    expect(f.wrapper.find('[aria-label="安装申请"]').exists()).toBe(true)
    const original = viewId === 'applications' ? f.fast : f.slow
    const table = original.dataTable!
    table.destroyView(viewId)
    const replacement = table.addView(viewId)
    const refresh = vi.spyOn(replacement,'refresh')
    f.settle([{id:'OLD'}])
    await flushPromises()
    expect(f.wrapper.text()).toContain('必需视图已变化')
    expect(f.wrapper.find('[aria-label="安装申请"]').exists()).toBe(false)
    expect(f.wrapper.text()).toContain('重试')
    expect(refresh).not.toHaveBeenCalled()
    expect(replacement.destroyed).toBe(true)
    expect(f.readFast).toHaveBeenCalledOnce()
    expect(f.readSlow).toHaveBeenCalledOnce()
  } finally {
    f.wrapper.unmount()
    f.settle([])
  }
})
