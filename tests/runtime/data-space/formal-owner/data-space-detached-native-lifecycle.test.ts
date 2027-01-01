import {flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h, watch} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {DataSet, bindDataSetReadonlyCommandQuery, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
import {PageTool} from '@spark-appworks/spark-project-model'
import {Spark} from '@spark-appworks/spark-component'
import {SystemPageIdentityPool} from '../../../../packages/spark-app/src/router/system-page-identity/system-page-identity-pool'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {expect, expectTypeOf, it, vi} from 'vitest'
import {DataSpaceFixtureHttpClient, connectedView} from './runtime-api.fixture'

const nativeLoader = vi.hoisted(() => vi.fn())
vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => ({
  ...await importOriginal<typeof import('@/platform-adapters/data-space/runtime')>(),
  loadLowcodeRuntimeScenario: nativeLoader,
}))

it.each([
  ['edit','discard'],['remove','discard'],['edit','revoked'],['remove','revoked'],
] as const)('preserves the original native runtime for retained %s intent before %s',async (operation, exit)=>{
  const http=new DataSpaceFixtureHttpClient()
  const {ds,view}=connectedView(http)
  nativeLoader.mockReset()
  nativeLoader.mockResolvedValue(ds)
  let awaitingReadback = false
  let feature!:ReturnType<typeof useFeaturePageRuntime>
  const page = defineComponent({setup(){
    feature=useFeaturePageRuntime({scenarioId:'FORM-1',modelName:'Payroll',viewId:'list',componentType:'native-receipt',title:'Payroll',
      preserveRuntime:()=>awaitingReadback})
    return()=>h('main')
  }})
  const path='/apps/APP-A/native-receipt'
  const router=createRouter({history:createMemoryHistory(),routes:[{path,component:page,meta:{
    nodeId:'formal-node',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
  }}]})
  await router.push(path)
  const pool=new SystemPageIdentityPool()
  const native=pool.get(router.currentRoute.value,{scope:'application',projectId:'APP-A',nodeId:'formal-node',
    path,pageId:'formal-node',title:'Payroll',explicitQuery:{},component:page,blueprintScenarioId:'FORM-1'})
  const wrapper=mount(native.view,{global:{plugins:[router,Spark.createPlugin()]}})
  let originalUnmounted=false
  let release=()=>{}
  try {
    await vi.waitFor(()=>expect(feature.ready.value, feature.error.value).toBe(true))
    const runtime=feature.session.runtime
    if (!runtime) throw new Error('Original native runtime missing')
    awaitingReadback = true
    expect(runtime.isDirty).toBe(false)
    await feature.loadCurrentRoute()
    expect(feature.reloadBlocked.value).toBe(true)
    expect(native.isDirty).toBe(true)
    expect(()=>pool.close(native.instanceId)).toThrow('待核验')
    expect(()=>pool.assertClean()).toThrow('待核验')
    expect(pool.getById(native.instanceId, () => true)?.isDirty).toBe(true)
    awaitingReadback = false
    expect(native.isDirty).toBe(false)
    expect(()=>pool.assertClean()).not.toThrow()
    const original=view.queryContext
    const draft=await view.addRow({salary:200})
    if ('success' in draft) throw new Error('Fixture create failed')
    const id=view.getPkKey(draft)
    if(id===undefined)throw new Error('Missing temporary key')
    http.saveResult={maplistadd:[{physical:[{rowid:'ROW-2',salary:210}]}]}
    http.saveGate=new Promise<void>(resolve=>{release=resolve})
    const started=new Promise<void>(resolve=>{http.saveStarted=resolve})
    const save=Promise.allSettled([ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId,ids:[id]}]})])
    try {
      await Promise.race([started, save.then(([result]) => {
        if (result?.status === 'rejected') throw result.reason
        throw Error('Expected the original write to reach its owner')
      })])
      expect(()=>pool.close(native.instanceId)).toThrow('正在提交')
      expect(()=>pool.assertClean()).toThrow('正在提交')
      if (operation==='edit') await view.editRowById(id,{salary:250})
      else await view.removeRow(id)
      view.queryContext={...original,successor:true}
      view.queryContext=original
    } finally {release(); await save}
    expect(ds.saveJournal.views).toMatchObject([{state: 'applied', confirmedCount: 1}])
    expect(runtime.isDirty).toBe(true)
    expect(native.isDirty).toBe(true)
    expect(()=>pool.close(native.instanceId)).toThrow('未保存')
    expect(()=>pool.assertClean()).toThrow('未保存')
    await feature.loadCurrentRoute()
    expect(feature.reloadBlocked.value).toBe(true)
    expect(feature.session.runtime).toBe(runtime)
    expect(runtime.destroyed).toBe(false)
    expect(http.saveRequests).toHaveLength(1)
    if (exit==='discard') {
      http.result = {primaryKeyField: 'rowid', data: {Count: 1, Items: [
        {rowid: 'ROW-2', salary: 210, lingma_sys_key: 'REOPENED-ROW', lingma_sys_params: {e: ['salary'], d: true}},
      ]}}
      expect((await view.requestRefresh({defer: false})).refreshStatus).toBe('read')
      expect(native.isDirty).toBe(true)
      expect(() => pool.close(native.instanceId)).toThrow('未保存')
      expect(view.discardPendingChanges()).toBe(1)
      expect(pool.close(native.instanceId)).toBe(true)
    } else {
      expect(pool.reset()).toBe(true)
      expect(pool.getById(native.instanceId, () => true)).toBeUndefined()
      wrapper.unmount()
      originalUnmounted=true
      expect(runtime.destroyed).toBe(true)
      const freshHttp=new DataSpaceFixtureHttpClient()
      freshHttp.result={primaryKeyField:'rowid',data:{Count:1,Items:[
        {rowid:'ROW-2',salary:210,lingma_sys_key:'FRESH-ROW',lingma_sys_params:{r:['salary','rowid'],e:['salary'],d:true}},
      ]}}
      const fresh=connectedView(freshHttp)
      nativeLoader.mockResolvedValue(fresh.ds)
      await router.push(path)
      const reopened=pool.get(router.currentRoute.value,{scope:'application',projectId:'APP-A',nodeId:'formal-node',
        path,pageId:'formal-node',title:'Payroll',explicitQuery:{},component:page,blueprintScenarioId:'FORM-1'})
      const reopenedWrapper=mount(reopened.view,{global:{plugins:[router,Spark.createPlugin()]}})
      try {
        await vi.waitFor(()=>expect(feature.ready.value, feature.error.value).toBe(true))
        expect(feature.session.runtime).not.toBe(runtime)
        expect(fresh.view.rows.find(row => fresh.view.getPkKey(row) === 'ROW-2')).toMatchObject({salary:210})
        expect(fresh.view.getEditingPatch('ROW-2')).toBeUndefined()
        expect(fresh.view.dirtyTracking.isPendingDelete('ROW-2')).toBe(false)
        expect(reopened.isDirty).toBe(false)
        expect(freshHttp.saveRequests).toHaveLength(0)
      } finally {reopenedWrapper.unmount()}
    }
  } finally {release();if (!originalUnmounted) wrapper.unmount();await flushPromises();pool.reset()}
})

it.each(['valid','override','overlap','replace','remove','append','inject','nested','hidden-node','getter-node','equivalent','reused'])('checks native node inputs before first query (%s)', async mode => {
  const http = new DataSpaceFixtureHttpClient()
  const {ds,view} = connectedView(http)
  const shared = {kind:'original'}
  nativeLoader.mockReset().mockImplementation(async () => {
    if (mode === 'reused') Object.assign(shared,{kind:'later',recordKey:'ROW-2',expanded:'yes'})
    return ds
  })
  let feature!: ReturnType<typeof useFeaturePageRuntime>
  const page = defineComponent({setup() {
    feature = useFeaturePageRuntime({scenarioId:'FORM-1', modelName:'Payroll', viewId:'list',
      componentType:'native-input',title:'Payroll',
      ...(mode === 'reused' ? {queryContext:()=>shared} : {}),
      prepareView(item) {
        const filter = item.queryContext['filter']
        if (mode === 'nested' && filter && typeof filter === 'object') Object.assign(filter,{active:true})
        if (mode === 'equivalent') item.queryContext = {...item.queryContext,filter:{limit:0,active:false}}
        if (mode === 'hidden-node') Object.defineProperty(item.queryContext, 'recordKey', {enumerable: false})
        if (mode === 'getter-node') Object.defineProperty(item.queryContext, 'recordKey', {get: () => 'ROW-1'})
        if (mode === 'replace') item.queryContext = {recordKey:'ROW-2'}
        if (mode === 'remove') item.queryContext = {}
        if (mode === 'append') item.queryContext = {...item.queryContext,kind:'public'}
        if (mode === 'inject') item.queryContext = {...item.queryContext,expanded:true}
      },
      nodeInputs:()=>({declarations:{expanded:{type:'boolean',fixed:false},
        filter:{type:'object',fixed:{active:false,limit:0},viewKey:'FORM-1@Payroll@list'},
        recordKey:{type:'string',required:true,viewKey:'FORM-1@Payroll@list'}},
        args:{recordKey:'ROW-1',...(mode === 'override' ? {expanded:true} : {})}}),
      ...(mode === 'overlap' ? {queryContext:()=>({recordKey:'ROW-2'})} : {}),
    })
    return () => h('main')
  }})
  const path = '/apps/APP-A/native-input'
  const router = createRouter({history:createMemoryHistory(),routes:[{path,component:page,meta:{
    nodeId:'formal-node',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
  }}]})
  await router.push(`${path}?recordKey=ROW-2`)
  const wrapper = mount(page,{global:{plugins:[router,Spark.createPlugin()]}})
  try {
    await flushPromises()
    if (mode !== 'valid' && mode !== 'append' && mode !== 'equivalent' && mode !== 'reused') {
      expect(feature.ready.value).toBe(false)
      expect(feature.error.value).toMatch(/nodeInputs|覆盖/)
      expect(http.queryRequests).toHaveLength(0)
      return
    }
    await vi.waitFor(()=>expect(feature.ready.value,feature.error.value).toBe(true))
    expect(feature.session.runtime?.call.pageInputs).toEqual({expanded:false})
    expect(view.queryContext).toMatchObject({recordKey:'ROW-1'})
    if (mode === 'reused') expect(view.queryContext).toMatchObject({kind:'original'})
    if (mode === 'append') expect(view.queryContext).toMatchObject({kind:'public'})
    expect(view.queryContext).not.toHaveProperty('expanded')
    expect(ds.getView('Payroll','default')?.queryContext).not.toHaveProperty('recordKey')
    expect(http.queryRequests).toHaveLength(1)
    expect(JSON.stringify(http.queryRequests[0])).toContain('ROW-1')
  } finally {wrapper.unmount(); ds.destroy()}
})

it.each(['missing','late','required','available','edit-first','detail-first','edit-input','detail-input','retained','pending','changed-input'])('isolates optional peer assembly from required native reads (%s)', async mode => {
  const http = new DataSpaceFixtureHttpClient()
  const {ds,view} = connectedView(http)
  const key: DataViewKey = 'DEVICE@Device@detail'
  const edit: DataViewKey = 'DEVICE@Device@edit'
  const optionalViews: DataViewKey[] = ['edit-first','edit-input'].includes(mode) ? [edit,key] : ['detail-first','detail-input'].includes(mode) ? [key,edit] : [key]
  let release = () => {}
  const delay = new Promise<void>(resolve => {release = resolve})
  const shared = {kind:'original'}
  const switching = mode === 'retained' || mode === 'pending'
  let retain = false
  const next = switching ? connectedView(new DataSpaceFixtureHttpClient()) : undefined
  let primaryLoaded = false
  const resource = {resourceType:'service-query',resourceId:'device'}
  const peer = DataSet.fromJson({scenarioId:'DEVICE',tables:{Device:{...resource,tableName:'Device',
    columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{},detail:{}}}}})
  const device = peer.getView('Device','detail')!
  const read = vi.fn(async () => [{id:'D1'}])
  bindDataSetReadonlyCommandQuery(device,{resource,guard:()=>{},loadRows:read})
  nativeLoader.mockReset().mockImplementation(async ({scenarioId}:{scenarioId:string}) => {
    if (scenarioId === 'FORM-1') {
      if (primaryLoaded && next) return next.ds
      primaryLoaded = true
      return ds
    }
    if (next && ds.destroyed) throw Error('新节点无设备来源')
    if (mode === 'missing') throw Error('设备来源不可用')
    if (mode === 'available') shared.kind = 'later'
    if (mode === 'late' || mode === 'pending' || mode === 'changed-input') await delay
    return peer
  })
  let feature!:ReturnType<typeof useFeaturePageRuntime>
  const page = defineComponent({setup() {
    feature = useFeaturePageRuntime({scenarioId:'FORM-1',modelName:'Payroll',viewId:'list',
      componentType:'native-peer',title:'Payroll',optionalViews,queryContext:()=>shared,
      preserveRuntime:()=>retain,
      tool:()=>{const tool = new PageTool({pageId:'orders'}); tool.markLoaded(); return tool},
      nodeInputs:()=>({declarations:{mode:{type:'string',fixed:router.currentRoute.value.meta['nodeId']},
        ...(mode.endsWith('-input') && mode !== 'changed-input' ? {editKey:{type:'string' as const,fixed:'K',viewKey:edit},active:{type:'boolean' as const,fixed:false,viewKey:key}} : {}),
        ...(mode === 'changed-input' ? {limit:{type:'number' as const,fixed:0,viewKey:key}} : {})},args:{}}),
      ...(mode === 'required' ? {optionViews:['FORM-1@Payroll@absent']} : {})})
    return () => h('main')
  }})
  const other = '/apps/APP-A/dispatch'
  const path = '/apps/APP-A/native-peer'
  const router = createRouter({history:createMemoryHistory(),routes:[{path,component:page,meta:{
    nodeId:'formal-node',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
  }},{path:other,component:page,meta:{
    nodeId:'dispatch',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
  }}]})
  await router.push(path)
  const wrapper = mount(page,{global:{plugins:[router,Spark.createPlugin()]}})
  try {
    await flushPromises()
    if (mode === 'required') {
      expect(feature.error.value).toContain('缺少正式选项视图')
      expect(view.destroyed).toBe(true)
      expect(http.queryRequests).toHaveLength(0)
      expect(nativeLoader).toHaveBeenCalledOnce()
      return
    }
    await vi.waitFor(()=>expect(feature.ready.value,feature.error.value).toBe(true))
    expect(nativeLoader).toHaveBeenCalledTimes(2)
    expect(view.destroyed).toBe(false)
    expect(http.queryRequests).toHaveLength(1)
    if (mode === 'changed-input') {
      feature.session.runtime!.onDeferredScenarioLoaded(() => { device.queryContext = {limit:10} })
      release()
      await flushPromises()
      expect(read).not.toHaveBeenCalled()
      expect(feature.optionalResults.value.get(key)).toBeInstanceOf(Error)
      expect(feature.ready.value).toBe(true)
      return
    }
    if (next) {
      const first = feature.session.runtime!
      expect(first.call.pageInputs).toEqual({mode:'formal-node'})
      retain = mode === 'retained'
      if (retain) await vi.waitFor(()=>expect(feature.optionalResults.value.get(key)).toBe(device))
      await router.push(other)
      await flushPromises()
      if (retain) {
        expect(feature.reloadBlocked.value).toBe(true)
        expect(feature.ready.value).toBe(false)
        expect(feature.session.runtime).toBe(first)
        expect(view.destroyed).toBe(false)
        expect(feature.optionalResults.value.size).toBe(0)
        retain = false
        await feature.loadCurrentRoute()
      }
      await vi.waitFor(()=>expect(feature.optionalResults.value.get(key)).toMatchObject({message:'新节点无设备来源'}))
      const second = feature.session.runtime!
      expect(second.call.instanceId).not.toBe(first.call.instanceId)
      expect(second.call.pageInputs).toEqual({mode:'dispatch'})
      expect(next.view.queryContext).not.toHaveProperty('mode')
      release()
      await flushPromises()
      expect(peer.destroyed).toBe(true)
      expect(view.destroyed).toBe(true)
      expect(feature.ready.value).toBe(true)
      expect(feature.optionalResults.value.get(key)).toMatchObject({message:'新节点无设备来源'})
      expect(read).toHaveBeenCalledTimes(mode === 'pending' ? 0 : 1)
      return
    }
    if (optionalViews.includes(edit)) {
      await vi.waitFor(()=>expect(feature.optionalResults.value.get(edit)).toBeInstanceOf(Error))
      expect(feature.session.runtime?.resolveView(edit)).toBeFalsy()
      expect(feature.session.runtime?.resolveView(key)).toBe(device)
      expect(feature.ready.value).toBe(true)
      expect(peer.destroyed).toBe(false)
      expect(http.saveRequests).toHaveLength(0)
    }
    if (mode === 'available' || optionalViews.includes(edit)) {
      await vi.waitFor(()=>expect(device.rows).toMatchObject([{id:'D1'}]))
      expect(feature.optionalResults.value.get(key)).toBe(device)
      expect(view.queryContext['kind']).toBe('original')
      expect(device.queryContext['kind']).toBe('original')
      if (mode.endsWith('-input')) {
        expect(device.queryContext['active']).toBe(false)
        expect(device.queryContext).not.toHaveProperty('editKey')
        expect(view.queryContext).not.toHaveProperty('editKey')
      }
      expect(read).toHaveBeenCalledOnce()
    } else expect(read).not.toHaveBeenCalled()
    if (mode === 'missing') expect(feature.optionalResults.value.get(key)).toMatchObject({message:'设备来源不可用'})
  } finally {
    wrapper.unmount()
    release()
    await flushPromises()
    if (mode === 'required' || mode === 'missing') peer.destroy()
  }
  if (mode === 'late' || mode === 'available' || optionalViews.includes(edit)) {
    expect(view.destroyed).toBe(true)
    expect(device.destroyed).toBe(true)
    expect(peer.destroyed).toBe(true)
    expect(feature.optionalResults.value.size).toBe(0)
  }
})

it.each(['drop-view','drop-model','append','short','undeclared'])('uses the required declarations of the original native call (%s)',async mode=>{
  const http = new DataSpaceFixtureHttpClient()
  const {ds} = connectedView(http)
  const prepare = vi.fn(), replacement = vi.fn()
  const hooks = {prepareView:prepare}
  const optionModels = mode === 'drop-model' ? ['MissingModel'] : []
  const optionViews: DataViewKey[] = mode === 'drop-view' ? ['FORM-1@Payroll@missing']
    : mode === 'short' ? ['Payroll@list'] : mode === 'undeclared' ? ['OTHER@Payroll@list'] : []
  nativeLoader.mockReset().mockImplementation(async () => {
    if (mode === 'append') hooks.prepareView = replacement
    optionModels.length = 0
    optionViews.length = 0
    if (mode === 'append') optionViews.push('FORM-1@Payroll@later')
    return ds
  })
  let feature!:ReturnType<typeof useFeaturePageRuntime>
  const page = defineComponent({setup(){
    feature = useFeaturePageRuntime({scenarioId:'FORM-1',modelName:'Payroll',viewId:'list',
      componentType:'native-required',title:'Payroll',optionModels,optionViews,get prepareView(){return hooks.prepareView}})
    return () => h('main')
  }})
  const path = '/apps/APP-A/native-required'
  const router = createRouter({history:createMemoryHistory(),routes:[{path,component:page,meta:{
    nodeId:'formal-node',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
  }}]})
  await router.push(path)
  const wrapper = mount(page,{global:{plugins:[router,Spark.createPlugin()]}})
  try {
    await flushPromises()
    expect(replacement).not.toHaveBeenCalled()
    expect(prepare).toHaveBeenCalledTimes(mode === 'append' ? 1 : 0)
    if (mode === 'append') {
      await vi.waitFor(()=>expect(feature.ready.value,feature.error.value).toBe(true))
      expect(http.queryRequests).toHaveLength(1)
      return
    }
    expect(feature.ready.value).toBe(false)
    expect(http.queryRequests).toHaveLength(0)
    if (mode.startsWith('drop')) {
      expect(feature.error.value).toContain(mode === 'drop-model' ? 'MissingModel' : 'Payroll@missing')
      expect(ds.destroyed).toBe(true)
    } else {
      expect(feature.error.value).toContain('必需选项视图')
      expect(nativeLoader).not.toHaveBeenCalled()
    }
  } finally {wrapper.unmount();if (!ds.destroyed) ds.destroy()}
})

it.each(['fixed','default','null','absent','page','preset','stable','release-main','release-option'])('protects named view inputs during native preparation (%s)', async mode => {
  const http = new DataSpaceFixtureHttpClient()
  const {ds,executor} = connectedView(http)
  const other = ds.getView('Payroll','default')!
  other.bindQueryExecutor(executor)
  if (mode === 'preset') other.queryContext = {keyword:'configured'}
  const viewKey = 'FORM-1@Payroll@default'
  nativeLoader.mockReset().mockResolvedValue(ds)
  let feature!:ReturnType<typeof useFeaturePageRuntime>
  const page = defineComponent({setup(){
    feature = useFeaturePageRuntime({scenarioId:'FORM-1',modelName:'Payroll',viewId:'list',
      componentType:'named-input',title:'Payroll',optionViews:[viewKey],
      nodeInputs:()=>({declarations:{
        active:{type:'boolean',fixed:false,viewKey},limit:{type:'number',defaultValue:0,viewKey},
        note:{type:'string',nullable:true,defaultValue:'fallback',viewKey},missing:{type:'string',viewKey},keyword:{type:'string',viewKey},
        expanded:{type:'boolean',fixed:true},
      },args:{note:null}}),
      prepareView(main){
        const target = main.getDataSet()!.getView('Payroll','default')!
        if (mode === 'release-main') return main.destroy()
        if (mode === 'release-option') return target.destroy()
        const patch = mode === 'fixed' ? {active:true} : mode === 'default' ? {limit:1}
          : mode === 'null' ? {note:'fallback'} : mode === 'absent' ? {missing:''}
            : mode === 'page' ? {expanded:true} : {filter:'open'}
        target.queryContext = {...target.queryContext,...patch}
      },
    })
    return () => h('main')
  }})
  const path = '/apps/APP-A/named-input'
  const router = createRouter({history:createMemoryHistory(),routes:[{path,component:page,meta:{
    nodeId:'formal-node',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
  }}]})
  await router.push(path)
  const wrapper = mount(page,{global:{plugins:[router,Spark.createPlugin()]}})
  try {
    await flushPromises()
    if (mode === 'stable' || mode === 'preset') {
      await vi.waitFor(()=>expect(feature.ready.value,feature.error.value).toBe(true))
      expect(other.queryContext).toMatchObject({active:false,limit:0,note:null,filter:'open'})
      expect(other.queryContext).not.toHaveProperty('missing')
      expect(other.queryContext).not.toHaveProperty('expanded')
      expect(http.queryRequests.map(request => request.data)).toContainEqual(expect.objectContaining({
        Table:[expect.objectContaining({inputParams:expect.arrayContaining([
          ...(mode === 'preset' ? [{Name:'keyword',Value:'configured'}] : []),
          {Name:'active',Value:false},{Name:'limit',Value:0},{Name:'note',Value:null},{Name:'filter',Value:'open'},
        ])})],
      }))
      expect(JSON.stringify(http.queryRequests.map(request => request.data))).not.toMatch(/"Name":"(expanded|missing)"/)
      expect(http.queryRequests).toHaveLength(2)
    } else {
      expect(feature.error.value).toContain(mode === 'release-main' ? '必需视图已变化'
        : mode === 'release-option' ? '缺少正式选项视图' : '不允许页面准备视图时覆盖参数')
      expect(feature.ready.value).toBe(false)
      expect(http.queryRequests).toHaveLength(0)
      expect(ds.destroyed).toBe(true)
    }
  } finally {wrapper.unmount();ds.destroy()}
})

it.each([undefined,null,false,0,''])('stops before scenario loading when the declared input provider returns %s', async value=>{
  const http = new DataSpaceFixtureHttpClient()
  const {ds} = connectedView(http)
  nativeLoader.mockReset().mockResolvedValue(ds)
  const nodeInputs = vi.fn().mockReturnValue(value)
  let feature!:ReturnType<typeof useFeaturePageRuntime>
  const page = defineComponent({setup(){
    feature = useFeaturePageRuntime({scenarioId:'FORM-1',modelName:'Payroll',viewId:'list',
      componentType:'native-input',title:'Payroll',nodeInputs})
    return ()=>h('main')
  }})
  const path = '/apps/APP-A/native-input'
  const router = createRouter({history:createMemoryHistory(),routes:[{path,component:page,meta:{
    nodeId:'formal-node',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
  }}]})
  await router.push(path)
  const wrapper = mount(page,{global:{plugins:[router,Spark.createPlugin()]}})
  try {
    await flushPromises()
    expect(nodeInputs).toHaveBeenCalledOnce()
    expect(nativeLoader).not.toHaveBeenCalled()
    expect(http.queryRequests).toHaveLength(0)
    expect(feature.ready.value).toBe(false)
    expect(feature.error.value).toContain('nodeInputs')
  } finally {wrapper.unmount();if (!ds.destroyed) ds.destroy()}
})

it.each(['stable','replace','late','plain-replace','plain-late','active','limit','note','extra','page','sync',
  'prepare-change','prepare-drop','prepare-independent',
])('keeps optional native node inputs on the original view (%s)', async mode => {
  const http = new DataSpaceFixtureHttpClient()
  const {ds,view,executor} = connectedView(http)
  const table = ds.getTable('Payroll')!
  const original = table.addView('options')
  original.bindQueryExecutor(executor)
  const viewKey = 'FORM-1@Payroll@options'
  const exposed = vi.fn()
  const replace = () => {
    table.destroyView('options')
    table.addView('options').bindQueryExecutor(executor)
  }
  if (mode.endsWith('late') || ['active','limit','note','extra','page'].includes(mode)) {
    const refresh = view.requestRefresh.bind(view)
    vi.spyOn(view,'requestRefresh').mockImplementationOnce(async (...args) => {
      const result = await refresh(...args)
      if (mode.endsWith('late')) replace()
      else if (mode === 'limit') original.queryContext = {active:false,note:null}
      else original.queryContext = {...original.queryContext,[mode]:true}
      return result
    })
  }
  nativeLoader.mockReset().mockResolvedValue(ds)
  let feature!:ReturnType<typeof useFeaturePageRuntime>
  const page = defineComponent({setup(){
    feature = useFeaturePageRuntime({scenarioId:'FORM-1',modelName:'Payroll',viewId:'list',
      componentType:'optional-input',title:'Payroll',optionalViews:[viewKey],
      ...(mode.startsWith('plain-') ? {} : {nodeInputs:()=>({declarations:{
        active:{type:'boolean',fixed:false,viewKey},limit:{type:'number',fixed:0,viewKey},
        note:{type:'string',nullable:true,viewKey},page:{type:'boolean',fixed:false},
      },args:{note:null}})}),
      prepareView() {
        if (mode.endsWith('replace')) replace()
        if (mode === 'prepare-change' || mode === 'prepare-independent') original.queryContext = {...original.queryContext, active: true}
        if (mode === 'prepare-drop') original.queryContext = {active: false, note: null}
      },
      independentInitialReads: mode === 'prepare-independent',
    })
    watch(feature.optionalResults, results => {
      if (results.get(viewKey) !== original) return
      exposed()
      if (mode === 'sync') original.queryContext = {...original.queryContext,limit:9}
    }, {flush:'sync'})
    return () => h('main')
  }})
  const path = '/apps/APP-A/optional-input'
  const router = createRouter({history:createMemoryHistory(),routes:[{path,component:page,meta:{
    nodeId:'formal-node',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
  }}]})
  await router.push(path)
  const wrapper = mount(page,{global:{plugins:[router,Spark.createPlugin()]}})
  try {
    await flushPromises()
    expect(feature.ready.value,feature.error.value).toBe(true)
    const option = feature.optionalResults.value.get(viewKey)
    if (mode === 'stable' || mode === 'extra') {
      expect(option).toBe(original)
      expect(exposed).toHaveBeenCalledOnce()
      expect(original.queryContext).toMatchObject({active:false,limit:0,note:null})
      expect(http.queryRequests).toHaveLength(2)
    } else {
      expect(exposed).toHaveBeenCalledTimes(mode === 'sync' ? 1 : 0)
      expect(original.destroyed).toBe(mode.endsWith('late') || mode.endsWith('replace'))
      expect(option).toBeInstanceOf(Error)
      expect(http.queryRequests).toHaveLength(1)
    }
  } finally {wrapper.unmount();ds.destroy()}
})

it.each(['draft','receipt'])('keeps the original %s when a required view changes after early display', async mode => {
  const {ds,view} = connectedView(new DataSpaceFixtureHttpClient())
  let release = () => {}
  const pending = new Promise<void>(resolve => {release = resolve})
  let finishPeer = () => {}
  const peerRead = new Promise<void>(resolve => {finishPeer = resolve})
  const peer = ds.getTable('Payroll')!.addView('peer')
  vi.spyOn(peer,'refresh').mockImplementationOnce(() => peerRead)
  const refresh = view.refresh.bind(view)
  vi.spyOn(view,'refresh').mockImplementationOnce(async () => {await refresh();await pending})
  const next = connectedView(new DataSpaceFixtureHttpClient())
  next.ds.getTable('Payroll')!.addView('peer').bindQueryExecutor(next.executor)
  nativeLoader.mockReset().mockResolvedValueOnce(ds).mockResolvedValueOnce(next.ds)
  let feature!:ReturnType<typeof useFeaturePageRuntime>
  let receipt = false
  const page = defineComponent({setup(){
    feature = useFeaturePageRuntime({scenarioId:'FORM-1', modelName:'Payroll',viewId:'list',
      componentType:'native-retain', title:'Payroll',independentInitialReads:true,preserveRuntime:()=>receipt,
      ...(mode === 'draft' ? {optionViews:['FORM-1@Payroll@peer']} : {})})
    return () => h('main')
  }})
  const path = '/apps/APP-A/native-retain'
  const router = createRouter({history:createMemoryHistory(),routes:[{path,component:page,meta:{
    nodeId:'formal-node',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
  }}]})
  await router.push(path)
  const wrapper = mount(page,{global:{plugins:[router,Spark.createPlugin()]}})
  try {
    await flushPromises()
    expect(feature.ready.value).toBe(true)
    const runtime = feature.session.runtime!
    const source = {isDirty:mode === 'draft',subscribe:()=>()=>{}}
    runtime.setExternalDirtySource('pending',source)
    receipt = mode === 'receipt'
    const table = ds.getTable('Payroll')!
    table.destroyView('list')
    table.addView('list')
    release()
    await flushPromises()
    expect(feature.ready.value).toBe(false)
    expect(feature.error.value).toContain('必需视图已变化')
    expect(feature.reloadBlocked.value).toBe(true)
    await feature.loadCurrentRoute()
    expect(feature.session.runtime).toBe(runtime)
    expect(ds.destroyed).toBe(false)
    expect(nativeLoader).toHaveBeenCalledOnce()
    finishPeer()
    source.isDirty = false
    receipt = false
    await feature.loadCurrentRoute()
    expect(ds.destroyed).toBe(true)
    expect(feature.session.runtime?.resolveView(feature.viewKey.value)).toBe(next.view)
    expect(feature.ready.value).toBe(true)
    expect(nativeLoader).toHaveBeenCalledTimes(2)
  } finally {release();finishPeer();wrapper.unmount();next.ds.destroy()}
})

it.each([undefined,null,false,0,'',{pageId:'formal-node',toDefinition:()=>({})}])('rejects an invalid declared page tool %j before data access and retries with the actual tool',async value=>{
  const http = new DataSpaceFixtureHttpClient()
  const {ds} = connectedView(http)
  nativeLoader.mockReset().mockResolvedValue(ds)
  const valid = new PageTool({pageId:'payroll-tool'})
  valid.markLoaded()
  const provider = vi.fn().mockReturnValueOnce(value).mockReturnValue(valid)
  const source = vi.fn(()=>provider)
  let feature!:ReturnType<typeof useFeaturePageRuntime>
  const page = defineComponent({setup(){
    feature = useFeaturePageRuntime({scenarioId:'FORM-1',modelName:'Payroll',viewId:'list',
      componentType:'native-tool',title:'Payroll',get tool(){return source()}})
    return ()=>h('main')
  }})
  const path = '/apps/APP-A/native-tool'
  const router = createRouter({history:createMemoryHistory(),routes:[{path,component:page,meta:{
    nodeId:'formal-node',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
  }}]})
  await router.push(path)
  const wrapper = mount(page,{global:{plugins:[router,Spark.createPlugin()]}})
  try {
    await flushPromises()
    expect(nativeLoader).not.toHaveBeenCalled()
    expect(http.queryRequests).toHaveLength(0)
    expect(feature.session.runtime).toBeUndefined()
    expect(feature.ready.value).toBe(false)
    expect(feature.error.value).toContain('页面工具')
    expect(source).toHaveBeenCalledOnce()
    expect(provider).toHaveBeenCalledWith('formal-node')
    await feature.loadCurrentRoute()
    expect(feature.ready.value,feature.error.value).toBe(true)
    expect(feature.session.runtime?.tool).toBe(valid)
    expect(feature.session.runtime?.call.pageId).toBe('payroll-tool')
    expect(source).toHaveBeenCalledTimes(2)
    expect(provider).toHaveBeenCalledTimes(2)
    expect(nativeLoader).toHaveBeenCalledOnce()
    expect(http.queryRequests).toHaveLength(1)
  } finally {wrapper.unmount();if (!ds.destroyed) ds.destroy()}
})

it.each(['missing','null','array','date','number','nested','empty-key','getter','hidden','tool-overlap','empty','valid'])(
  'checks shared native context before the first query (%s)',async mode=>{
    const http = new DataSpaceFixtureHttpClient()
    const {ds,view} = connectedView(http)
    nativeLoader.mockReset().mockResolvedValue(ds)
    const read = vi.fn(()=>'unread')
    const values = new Map<string,unknown>([
      ['missing',undefined],['null',null],['array',[]],['date',new Date()],['number',{scope:0}],
      ['nested',{scope:{id:'A'}}],['empty-key',{' ':'A'}],['getter',{get scope(){return read()}}],
      ['hidden',Object.defineProperty({},'scope',{value:'A'})],['empty',{}],['valid',{scope:''}],
      ['tool-overlap',{scope:'wrong'}],
    ])
    const context = vi.fn().mockReturnValue(values.get(mode))
    const source = vi.fn(()=>context)
    const declarations = {expanded:{type:'boolean',fixed:false},limit:{type:'number',fixed:0}} as const
    let feature!:ReturnType<typeof useFeaturePageRuntime>
    const page = defineComponent({setup(){
      feature = useFeaturePageRuntime({scenarioId:'FORM-1',modelName:'Payroll',viewId:'list',
        componentType:'native-context',title:'Payroll',get queryContext(){return source()},
        nodeInputs:()=>({declarations,args:{}}),
        tool:()=>{
          if (mode==='tool-overlap') Object.assign(declarations,{scope:{type:'string',fixed:'original',viewKey:'FORM-1@Payroll@list'}})
          const tool = new PageTool({pageId:'payroll-tool'})
          tool.markLoaded()
          return tool
        }})
      return ()=>h('main')
    }})
    const path = '/apps/APP-A/native-context'
    const router = createRouter({history:createMemoryHistory(),routes:[{path,component:page,meta:{
      nodeId:'formal-node',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
    }}]})
    await router.push(path)
    const wrapper = mount(page,{global:{plugins:[router,Spark.createPlugin()]}})
    try {
      await flushPromises()
      if (mode==='valid'||mode==='empty') {
        expect(feature.ready.value,feature.error.value).toBe(true)
        expect(feature.session.runtime?.call.pageInputs).toEqual({expanded:false,limit:0})
        if (mode==='valid') expect(view.queryContext['scope']).toBe('')
        expect(http.queryRequests).toHaveLength(1)
      } else {
        expect(nativeLoader).not.toHaveBeenCalled()
        expect(http.queryRequests).toHaveLength(0)
        expect(feature.ready.value).toBe(false)
        expect(feature.error.value).toContain('共有查询参数')
      }
      expect(read).not.toHaveBeenCalled()
      expect(source).toHaveBeenCalledOnce()
      expect(context).toHaveBeenCalledOnce()
    } finally {wrapper.unmount();if (!ds.destroyed) ds.destroy()}
  })

it.each(['before','independent-before','independent-after','independent-last','optional','optional-missing','optional-filter','stable'])('checks the native declaration through initial reads (%s)',async mode=>{
  const http = new DataSpaceFixtureHttpClient()
  const {ds,view,executor} = connectedView(http)
  const other = ds.getView('Payroll','default')!
  other.bindQueryExecutor(executor)
  const key = 'FORM-1@Payroll@default'
  const optional = mode.startsWith('optional')
  const independent = mode.startsWith('independent')
  const replace = () => {
    other.queryContext = {...other.queryContext,...(mode==='optional-missing' ? {absent:undefined}
      : mode==='optional-filter' ? {filter:'open'} : {limit:9})}
  }
  if (mode==='before') {
    const read = view.requestRefresh.bind(view)
    vi.spyOn(view,'requestRefresh').mockImplementationOnce(options=>{replace();return read(options)})
  } else if (mode==='independent-before') {
    const read = view.refresh.bind(view)
    vi.spyOn(view,'refresh').mockImplementationOnce((...args)=>{replace();return read(...args)})
  } else if (mode==='independent-last') {
    const read = other.refresh.bind(other)
    vi.spyOn(other,'refresh').mockImplementationOnce((...args)=>{
      const pending = read(...args)
      replace()
      return pending
    })
  } else if (optional || mode==='independent-after') {
    const read = other.refresh.bind(other)
    vi.spyOn(other,'refresh').mockImplementationOnce(async (...args)=>{
      const result = await read(...args)
      replace()
      return result
    })
  }
  nativeLoader.mockReset().mockResolvedValue(ds)
  let feature!:ReturnType<typeof useFeaturePageRuntime>
  const states:boolean[]=[]
  const page = defineComponent({setup(){
    feature = useFeaturePageRuntime({scenarioId:'FORM-1',modelName:'Payroll',viewId:'list',
      componentType:'input-delivery',title:'Payroll',independentInitialReads:independent,
      ...(optional ? {optionalViews:[key]} : {optionViews:[key]}),
      nodeInputs:()=>({declarations:{active:{type:'boolean',fixed:false,viewKey:key},
        limit:{type:'number',defaultValue:0,viewKey:key},absent:{type:'string',viewKey:key},
        note:{type:'string',nullable:true,viewKey:key}},args:{note:null}})})
    watch(feature.ready,value=>states.push(value),{flush:'sync'})
    return () => h('main')
  }})
  const path='/apps/APP-A/input-delivery'
  const router=createRouter({history:createMemoryHistory(),routes:[{path,component:page,meta:{
    nodeId:'formal-node',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
  }}]})
  await router.push(path)
  const wrapper=mount(page,{global:{plugins:[router,Spark.createPlugin()]}})
  try {
    await flushPromises()
    expect(JSON.stringify(http.queryRequests.map(request=>request.data))).not.toContain('"Name":"limit","Value":9')
    if(mode==='independent-last')expect(states).not.toContain(true)
    if (optional || mode==='stable') {
      expect(feature.ready.value,feature.error.value).toBe(true)
      if (mode==='optional-filter') expect(feature.optionalResults.value.get(key)).toBe(other)
      else if (optional) expect(feature.optionalResults.value.get(key)).toBeInstanceOf(Error)
      expect(http.queryRequests).toHaveLength(2)
    } else {
      expect(feature.ready.value).toBe(false)
      expect(feature.error.value).toContain('nodeInputs')
      expect(ds.destroyed).toBe(true)
      if (mode.endsWith('before')) expect(http.queryRequests.length).toBeLessThanOrEqual(1)
    }
  } finally {wrapper.unmount();if(!ds.destroyed)ds.destroy()}
})

it.each(['主视图','独立主视图','隐藏主视图','隐藏选项','必需选项','独立选项','可选视图','完整','独立完整'] as const)(
  '原生入口首读不采用同步替换的办理企业 %s', async mode => {
    const http = new DataSpaceFixtureHttpClient()
    const {ds, view, executor} = connectedView(http)
    const other = ds.getView('Payroll', 'default')
    if (!other) throw Error('缺少命名选项')
    other.bindQueryExecutor(executor)
    const option = 'FORM-1@Payroll@default'
    const attacked = mode.endsWith('主视图') ? view : other
    const safe = mode.endsWith('完整')
    const mutate = vi.fn(() => {
      if (attacked.queryContext['entShortName'] !== 'ME') return
      attacked.events.off('configChanged', mutate)
      if (mode.startsWith('隐藏')) {
        Object.defineProperty(attacked.queryContext, 'entShortName', {enumerable: false})
        return
      }
      attacked.queryContext = {...attacked.queryContext, ...(safe ? {kind: 'independent'} : {entShortName: 'OTHER'})}
    })
    attacked.events.on('configChanged', mutate)
    nativeLoader.mockReset().mockResolvedValue(ds)
    let feature!: ReturnType<typeof useFeaturePageRuntime>
    const page = defineComponent({setup() {
      feature = useFeaturePageRuntime({scenarioId: 'FORM-1', modelName: 'Payroll', viewId: 'list',
        componentType: 'native-scope', title: 'Payroll', independentInitialReads: mode.startsWith('独立'),
        ...(mode === '可选视图' ? {optionalViews: [option]} : {optionViews: [option]}),
        queryContext: () => ({entShortName: 'ME'})})
      return () => h('main')
    }})
    const path = '/apps/APP-A/initial-scope'
    const router = createRouter({history: createMemoryHistory(), routes: [{path, component: page, meta: {
      nodeId: 'formal-node', blueprintScenarioId: 'FORM-1', systemPageIdentityState: 'resolved',
    }}]})
    await router.push(path)
    const wrapper = mount(page, {global: {plugins: [router, Spark.createPlugin()]}})
    try {
      await flushPromises()
      expect(mutate).toHaveBeenCalled()
      expect.soft(JSON.stringify(http.queryRequests.map(request => request.data))).not.toContain('OTHER')
      expect.soft(http.queryRequests).toHaveLength(safe ? 2 : mode === '可选视图' ? 1 : 0)
      if (mode === '可选视图') {
        expect(feature.ready.value).toBe(true)
        expect(feature.optionalResults.value.get(option)).toBeInstanceOf(Error)
      } else {
        expect(feature.ready.value).toBe(safe)
        if (!safe) expect(feature.error.value).toContain('共有查询参数')
      }
    } finally {
      attacked.events.off('configChanged', mutate)
      wrapper.unmount()
      if (!ds.destroyed) ds.destroy()
    }
  },
)

it('首读只接受同步提供的只读字符串范围，选项必须声明视图键', () => {
  type Input = Parameters<typeof useFeaturePageRuntime>[0]
  type Scope = NonNullable<Input['queryContext']>
  expectTypeOf<Scope>().toEqualTypeOf<() => Readonly<Record<string, string>>>()
  expectTypeOf<() => {entShortName: number}>().not.toMatchTypeOf<Scope>()
  expectTypeOf<() => Promise<{entShortName: string}>>().not.toMatchTypeOf<Scope>()
  expectTypeOf<NonNullable<Input['optionViews']>>().toEqualTypeOf<readonly DataViewKey[]>()
})

it('keeps optional native view results on DataViewKey', () => {
  expectTypeOf<ReturnType<typeof useFeaturePageRuntime>['optionalResults']['value']>()
    .toEqualTypeOf<ReadonlyMap<DataViewKey, DataView | Error>>()
})

it('rejects duplicate optional view declarations before scenario loading', async () => {
  const http = new DataSpaceFixtureHttpClient()
  const {ds} = connectedView(http)
  nativeLoader.mockReset().mockResolvedValue(ds)
  let feature!: ReturnType<typeof useFeaturePageRuntime>
  const page = defineComponent({setup() {
    feature = useFeaturePageRuntime({scenarioId: 'FORM-1', modelName: 'Payroll', viewId: 'list',
      componentType: 'duplicate-optional', title: 'Payroll',
      optionalViews: ['FORM-1@Payroll@list', 'FORM-1@Payroll@list']})
    return () => h('main')
  }})
  const path = '/apps/APP-A/duplicate-optional'
  const router = createRouter({history: createMemoryHistory(), routes: [{path, component: page, meta: {
    nodeId: 'formal-node', blueprintScenarioId: 'FORM-1', systemPageIdentityState: 'resolved',
  }}]})
  await router.push(path)
  const wrapper = mount(page, {global: {plugins: [router, Spark.createPlugin()]}})
  try {
    await flushPromises()
    expect(feature.ready.value).toBe(false)
    expect(feature.error.value).toContain('重复')
    expect(nativeLoader).not.toHaveBeenCalled()
    expect(http.queryRequests).toHaveLength(0)
  } finally {wrapper.unmount(); if (!ds.destroyed) ds.destroy()}
})
