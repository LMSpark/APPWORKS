import {afterEach,expect,it,vi} from 'vitest'
import {existsSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {mount,flushPromises,config} from '@vue/test-utils'
import ElementPlus from 'element-plus'
import {defineComponent,h,reactive,toRaw} from 'vue'
import {pagedCacheFixture} from '../../runtime/data-space/cache/cache-scenario.fixture'
import {DataSet,bindDataSetCommandSubmit,type DataRow} from '@spark-appworks/spark-data'
import {Spark,RendererSection,RendererTable,RendererButton,RendererToolbar,FieldText,type RToolbarProps} from '@spark-appworks/spark-component'
import {isRecord} from '@spark-appworks/spark-utils'
import Page from '@/views/features/system/cache-management/ui/cache-management-page.vue'

const mocks=vi.hoisted(()=>({load:vi.fn(),route:{path:'/apps/APP/features/system/cache-management/ui/cache-management-page',params:{},query:{},hash:'',get fullPath():string{return this.path},meta:{blueprintScenarioId:'348D1C50B204C779AABBE2489C5E2FDF',nodeId:'CACHE_NODE',systemPageIdentityState:'resolved'}}}))
vi.mock('vue-router',async importOriginal=>({...(await importOriginal<typeof import('vue-router')>()),useRoute:()=>route,useRouter:()=>undefined}))
vi.mock('@/platform-adapters/data-space/runtime',()=>({loadLowcodeRuntimeScenario:mocks.load}))
vi.mock('@spark-appworks/spark-app',async()=>{
 const {NativePageRuntimeSession}=await import('../../../packages/spark-app/src/router/native-page-runtime-session')
 return {NativePageRuntimeSession,useSystemPageDirtySource:()=>undefined}
})
const cleanups:(()=>void)[]=[]
const originalStubs=config.global.stubs
const route=reactive(mocks.route)
afterEach(()=>{cleanups.splice(0).reverse().forEach(fn=>fn());config.global.stubs=originalStubs;vi.unstubAllGlobals();route.path='/apps/APP/features/system/cache-management/ui/cache-management-page';route.meta.nodeId='CACHE_NODE';vi.clearAllMocks()})
async function dataFixture(keyless=false,commandReadFailure=false){
 const scene='348D1C50B204C779AABBE2489C5E2FDF'
 const ds=DataSet.fromJson({scenarioId:scene,tables:{
  CacheCategories:{modelBinding:{modelId:'84e3c2b4-0df0-4b5d-b148-885c7c812baf',modelName:'缓存过滤条件'},columns:[{name:'txt',type:'string'},{name:'val',type:'string'}],views:{default:{autoLoad:false,queryConfig:{pagination:'none'}}}},
  CacheEntries:{modelBinding:{modelId:'4f22a823-4da7-472c-8b0e-5dc8a7c23b18',modelName:'获取缓存信息'},columns:[...(keyless?[]:[{name:'sourceId',type:'string',isPrimaryKey:true}]),{name:'cacheKey',type:'string'},{name:'cacheValue',type:'string'}],views:{default:{autoLoad:false,queryConfig:{pagination:'none'}}}},
  CacheDeleteRequest:{resourceType:'command',resourceId:'system:cache-delete',columns:[{name:'commandId',type:'string',isPrimaryKey:true},{name:'key',type:'string'},{name:'outcome',type:'string'}],views:{default:{autoLoad:false,commitMode:'staged',queryConfig:{pagination:'none'}}}},
 }})
 const list=ds.getView('CacheEntries')!,commands=ds.getView('CacheDeleteRequest')!,submit=vi.fn(async()=>({commandId:'ONE',key:'A',outcome:'confirmed'}))
 list.bindQueryExecutor({executeQuery:async()=>({rows:[{...(keyless?{}:{sourceId:'ROW-A'}),cacheKey:'A',cacheValue:'value'},{...(keyless?{}:{sourceId:'ROW-B'}),cacheKey:'B',cacheValue:'value2'}],total:2,resultPrimaryKey:keyless?'':'sourceId',assertIdentity:()=>undefined,rowKey:row=>row['sourceId'],
  fieldAccess:()=>({read:'visible' as const,write:'denied' as const,component:'readonly' as const,required:false,writeMode:'readonly' as const}),readFieldAccess:()=> 'visible' as const,
  addActionState:()=> 'hidden',editActionState:()=> 'hidden',deleteActionState:()=> keyless?'hidden':'enabled',createChildActionState:()=> 'hidden',viewActionState:()=> 'enabled'})})
 await list.refresh()
 const categories=ds.getView('CacheCategories')!
 categories.bindQueryExecutor({executeQuery:async()=>({rows:[],total:0,assertIdentity:()=>undefined,rowKey:()=>undefined,fieldAccess:()=>({read:'visible' as const,write:'denied' as const,component:'readonly' as const,required:false,writeMode:'readonly' as const}),readFieldAccess:()=> 'visible' as const,addActionState:()=> 'hidden',editActionState:()=> 'hidden',deleteActionState:()=> 'hidden',createChildActionState:()=> 'hidden',viewActionState:()=> 'enabled'})})
 const verify=vi.fn(async()=>{throw Error('UNKNOWN')})
 bindDataSetCommandSubmit(commands,{resource:{resourceType:'command',resourceId:'system:cache-delete'},inputFields:['key'],guard:()=>{if(commandReadFailure)throw Error('缓存命令查询失败')},createKey:()=> 'ONE',submit,verify,isUnconfirmed:failure=>failure instanceof Error&&failure.message==='UNKNOWN'})
 return{ds,list,commands,submit,verify}
}
async function fixture(realTable=false,keyless=false,fault?:'command'|'CacheCategories'|'CacheDeleteRequest'){
 const data=await dataFixture(keyless,fault==='command')
 if(fault&&fault!=='command')vi.spyOn(data.ds.getView(fault)!,'requestRefresh').mockResolvedValueOnce({success:false,refreshStatus:'invalidated',message:'缓存读取失效'})
 return {wrapper:await mountCache(data.ds,realTable),...data}
}
async function mountCache(ds:DataSet,realTable:boolean){
 mocks.load.mockResolvedValue(ds)
 const TableStub=defineComponent({name:'RendererTable',props:['dataViewKey','actions','children','currentPageSearch'],setup:()=>()=>h('div',{'data-standard-table':''})})
 const ButtonStub=defineComponent({name:'RendererButton',props:['label','disabled'],emits:['click'],setup:(props,{emit})=>()=>h('button',{disabled:props['disabled'],onClick:()=>emit('click')},String(props['label']))})
 const DialogStub=defineComponent({name:'RendererDialog',setup:(_,{slots})=>()=>h('div',[slots['default']?.(),slots['footer']?.()])})
 const registry=Spark.createRegistry()
 registry.register({type:'r-section',component:RendererSection});registry.register({type:'r-table',component:RendererTable})
 registry.register({type:'r-text',component:FieldText});registry.register({type:'r-button',component:RendererButton});registry.register({type:'r-toolbar',component:RendererToolbar})
 const stubs={...config.global.stubs}
 for(const name of ['SparkComponentRenderer','spark-component-renderer'])delete stubs[name]
 if(realTable){
  for(const name of ['el-table','el-table-column','el-button','el-input'])delete stubs[name]
  vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}})
 }
 config.global.stubs=stubs
 const wrapper=mount(Page,{global:{plugins:[ElementPlus,Spark.createPlugin({registry})],stubs:{RendererTable:realTable?false:TableStub,RendererButton:realTable?false:ButtonStub,RendererDialog:DialogStub,RendererForm:true,FieldText:!realTable}}})
 cleanups.push(()=>wrapper.unmount());await flushPromises()
 return wrapper
}
async function activateDelete(actions:RToolbarProps|undefined,row:DataRow|undefined):Promise<void>{
 const node=actions?.children?.[0]
 if(!node||typeof node!=='object'||!row)throw Error('Missing original row action')
 const click=node.props?.['onClick']
 if(typeof click!=='function')throw Error('Missing original delete callback')
 await click(row)
}
it('hosts the cache manager runtime through the shared native session',()=>{
 const source=readFileSync(resolve(process.cwd(),'src/views/features/system/cache-management/ui/cache-management-page.vue'),'utf8')
 expect(source).toContain('loadLowcodeRuntimeScenario({projectId,scenarioId:id})')
})
it('keeps the cache workspace unavailable after a command query failure',async()=>{
 const f=await fixture(false,false,'command')
 expect(f.wrapper.text()).toContain('缓存命令查询失败')
 expect(f.wrapper.findAllComponents(RendererTable)).toHaveLength(0)
 expect(f.submit).not.toHaveBeenCalled()
})
it('binds the original two workspaces, stages the row delete and cancels with zero command dispatch',async()=>{
 const f=await fixture(),tables=f.wrapper.findAllComponents(RendererTable)
 expect(tables).toHaveLength(2)
 expect(tables[0]!.props('dataViewKey')).toBe('348D1C50B204C779AABBE2489C5E2FDF@缓存过滤条件@default')
 expect(tables[1]!.props('currentPageSearch')).toEqual({fields:['cacheKey'],placeholder:'搜索当前页缓存键'})
 const actions=tables[1]!.props('actions')
 await activateDelete(actions,f.list.rows[0]);await flushPromises()
 expect(f.commands.rows[0]?.['key']).toBe('A');expect(f.submit).not.toHaveBeenCalled()
 const cancel=f.wrapper.findAll('button').find(button=>button.text()==='取消删除')
 expect(cancel).toBeDefined();await cancel!.trigger('click');await flushPromises()
 expect(f.commands.rows).toEqual([]);expect(f.submit).not.toHaveBeenCalled()
})
it('confirms the original staged command through the shared record helper exactly once',async()=>{
 const f=await fixture(),table=f.wrapper.findAllComponents(RendererTable)[1]!
 await activateDelete(table.props('actions'),f.list.rows[0]);await flushPromises()
 await f.wrapper.findAll('button').find(button=>button.text()==='确定删除')!.trigger('click');await flushPromises()
 await vi.waitFor(() => {
  expect(f.submit).toHaveBeenCalledTimes(1)
  expect(f.commands.hasUnconfirmedSave).toBe(false)
  expect(f.wrapper.text()).not.toContain('确定删除以下缓存键吗？')
 })
})
it('删除已确认但列表读取失败时阻止旧行再次删除，只重读列表',async()=>{
 const f=await fixture(),actions=f.wrapper.findAllComponents(RendererTable)[1]!.props('actions')
 const row=f.list.rows[0]
 await activateDelete(actions,row);await flushPromises()
 const read=vi.spyOn(f.list,'requestRefresh').mockRejectedValueOnce(Error('列表暂不可用'))
 await f.wrapper.findAll('button').find(button=>button.text()==='确定删除')!.trigger('click');await flushPromises()
 await vi.waitFor(()=>expect(f.wrapper.text()).toContain('删除已确认，缓存列表刷新失败'))
 expect(f.wrapper.text()).toContain('列表暂不可用')
 await activateDelete(actions,row);await flushPromises()
 expect(f.wrapper.text()).not.toContain('确定删除以下缓存键吗？')
 await f.wrapper.findAll('button').find(button=>button.text()==='重新读取缓存列表')!.trigger('click');await flushPromises()
 expect(read).toHaveBeenCalledTimes(2)
 expect(f.wrapper.text()).not.toContain('列表暂不可用')
 expect(f.wrapper.text()).not.toContain('重新读取缓存列表')
 expect(f.submit).toHaveBeenCalledTimes(1)
 expect(f.verify).not.toHaveBeenCalled()
})
it('keeps a lost receipt in the original dialog and verifies without a second dispatch',async()=>{
 const f=await fixture();f.submit.mockRejectedValueOnce(Error('UNKNOWN'))
 await activateDelete(f.wrapper.findAllComponents(RendererTable)[1]!.props('actions'),f.list.rows[0]);await flushPromises()
 await f.wrapper.findAll('button').find(button=>button.text()==='确定删除')!.trigger('click');await flushPromises()
 await vi.waitFor(() => {
  expect(f.submit).toHaveBeenCalledTimes(1)
  expect(f.commands.hasUnconfirmedSave).toBe(true)
 })
 expect(f.wrapper.text()).not.toContain('确定删除以下缓存键吗？')
 expect(f.wrapper.text()).toContain('删除结果未知')
 const destroy=vi.spyOn(f.ds,'destroy')
 route.path='/apps/OTHER/features/system/cache-management/ui/cache-management-page';await flushPromises()
 expect(destroy).not.toHaveBeenCalled();expect(mocks.load).toHaveBeenCalledTimes(1)
 expect(f.wrapper.findAll('button').find(button=>button.text()==='切换到当前导航')!.attributes('disabled')).toBeDefined()
 expect(f.wrapper.findAll('button').find(button=>button.text()==='取消删除')!.attributes('disabled')).toBeDefined()
 await f.wrapper.findAll('button').find(button=>button.text()==='核验原删除结果')!.trigger('click');await flushPromises()
 expect(f.verify).toHaveBeenCalledTimes(1);expect(f.submit).toHaveBeenCalledTimes(1);expect(f.commands.hasUnconfirmedSave).toBe(true)
 expect(f.wrapper.text()).toContain('列表中找不到该键')
 expect(f.wrapper.text()).not.toContain('删除已确认')
})
it('takes the authorized original source row from a real standard table action',async()=>{
 const f=await fixture(true)
 const button=f.wrapper.findAll('button').find(item=>item.text()==='删除')
 expect(button).toBeDefined();await button!.trigger('click');await flushPromises()
 expect(f.commands.rows[0],f.wrapper.text()).toMatchObject({key:'A'});expect(f.submit).not.toHaveBeenCalled()
})
it('disables the real standard table action when a keyless row has no delete authorization',async()=>{
 const f=await fixture(true,true)
 const button=f.wrapper.findAll('button').find(item=>item.text()==='删除')
 expect(button).toBeDefined();expect(button!.attributes('disabled')).toBeDefined()
 await button!.trigger('click');await flushPromises()
 expect(f.commands.rows).toEqual([]);expect(f.submit).not.toHaveBeenCalled()
})
it('rejects a direct stale or unauthorized row callback before staging',async()=>{
 const f=await fixture(false,true),table=f.wrapper.findAllComponents(RendererTable)[1]!
 await activateDelete(table.props('actions'),f.list.rows[0]);await flushPromises()
 expect(f.wrapper.text()).toContain('当前缓存无法确认删除权限')
 expect(f.commands.rows).toEqual([]);expect(f.submit).not.toHaveBeenCalled()
})
it.each(['切换应用','切换节点后返回'])('%s 后原确认只能取消，不能再发起删除',async change=>{
 const f=await fixture()
 await activateDelete(f.wrapper.findAllComponents(RendererTable)[1]!.props('actions'),f.list.rows[0]);await flushPromises()
 const confirm=f.wrapper.findAll('button').find(button=>button.text()==='确定删除')!
 if(change==='切换应用')route.path='/apps/OTHER/features/system/cache-management/ui/cache-management-page'
 else{route.meta.nodeId='OTHER';await flushPromises();route.meta.nodeId='CACHE_NODE'}
 await flushPromises()
 await confirm.trigger('click');await flushPromises()
 expect(confirm.attributes('disabled')).toBeDefined()
 expect(f.submit).not.toHaveBeenCalled()
 expect(f.wrapper.text()).toContain('原导航已变化')
 await f.wrapper.findAll('button').find(button=>button.text()==='取消删除')!.trigger('click');await flushPromises()
 expect(f.commands.rows).toEqual([])
})
it('preserves an open command across route changes and explicitly continues to the new target after cancel',async()=>{
 const f=await fixture(),destroy=vi.spyOn(f.ds,'destroy')
 await activateDelete(f.wrapper.findAllComponents(RendererTable)[1]!.props('actions'),f.list.rows[0]);await flushPromises()
 route.path='/apps/OTHER/features/system/cache-management/ui/cache-management-page';route.meta.nodeId='NEW_CACHE_NODE';await flushPromises()
 expect(destroy).not.toHaveBeenCalled();expect(mocks.load).toHaveBeenCalledTimes(1);expect(f.submit).not.toHaveBeenCalled()
 await f.wrapper.findAll('button').find(button=>button.text()==='取消删除')!.trigger('click');await flushPromises()
 const next=await dataFixture();mocks.load.mockResolvedValueOnce(next.ds)
 await f.wrapper.findAll('button').find(button=>button.text()==='切换到当前导航')!.trigger('click');await flushPromises()
 expect(mocks.load).toHaveBeenLastCalledWith({projectId:'OTHER',scenarioId:'348D1C50B204C779AABBE2489C5E2FDF'})
 expect(destroy).toHaveBeenCalledTimes(1);expect(next.ds.destroyed).toBe(false);expect(f.submit).not.toHaveBeenCalled()
})
it('routes the original cache URL to its business page and keeps no separate cache tool',()=>{
 const source:unknown=JSON.parse(readFileSync('config/navigation/vue-pages.json','utf8'))
 if(!isRecord(source)||!Array.isArray(source['pages']))throw Error('Missing page registry')
 const pages=source['pages'].filter(isRecord)
 expect(pages.find(page=>page['path']==='/features/system/cache-management/ui/cache-management-page')?.['source']).toBe('src/views/features/system/cache-management/ui/cache-management-page.vue')
 expect(pages.find(page=>page['path']==='/cache-manager')).toBeUndefined()
 expect(existsSync(resolve(process.cwd(),'src/views/app/CacheManager.vue'))).toBe(false)
})

it.each(['invalidated','deferred','navigation'] as const)('keeps confirmed deletion locked until an actual list read after %s',async mode=>{
 const f=await fixture(),actions=f.wrapper.findAllComponents(RendererTable)[1]!.props('actions')
 const row=f.list.rows[0]
 await activateDelete(actions,row);await flushPromises()
 const request=f.list.requestRefresh.bind(f.list)
 const read=vi.spyOn(f.list,'requestRefresh')
 if(mode==='navigation'){
  // 原方法在安装监听前保存，避免重入监听。
  read.mockImplementationOnce(async options=>{
   const result=await request(options)
   route.meta.nodeId='OTHER'
   await flushPromises()
   route.meta.nodeId='CACHE_NODE'
   return result
  })
 }else read.mockResolvedValueOnce({success:mode==='deferred',refreshStatus:mode,message:'未完成列表读取'})
 await f.wrapper.findAll('button').find(button=>button.text()==='确定删除')!.trigger('click');await flushPromises()
 await vi.waitFor(()=>expect(f.wrapper.text()).toContain('删除已确认，缓存列表刷新失败'))
 expect(read).toHaveBeenCalledWith({defer:false})
 await activateDelete(actions,f.list.rows[0]);await flushPromises()
 expect(f.wrapper.text()).not.toContain('确定删除以下缓存键吗？')
 await f.wrapper.findAll('button').find(button=>button.text()==='重新读取缓存列表')!.trigger('click');await flushPromises()
 expect(read).toHaveBeenCalledTimes(2)
 expect(f.wrapper.text()).not.toContain('重新读取缓存列表')
 expect(f.submit).toHaveBeenCalledTimes(1)
 expect(f.verify).not.toHaveBeenCalled()
})

it.each(['CacheCategories','CacheDeleteRequest'] as const)('does not open a cache workspace with an invalidated %s read',async fault=>{
 const f=await fixture(false,false,fault)
 expect(f.wrapper.text()).toContain('缓存读取失效')
 expect(f.wrapper.findAllComponents(RendererTable)).toHaveLength(0)
 expect(f.submit).not.toHaveBeenCalled()
})

it('searches only the visible cache page and releases the term on native page and category changes',async()=>{
 const {ds,http}=pagedCacheFixture()
 const list=ds.getView('CacheEntries')!,categories=ds.getView('CacheCategories')!
 list.pageSize=2
 const wrapper=await mountCache(ds,true)
 await vi.waitFor(()=>expect(list.rows.map(row=>row['cacheKey']),wrapper.text()).toEqual(['A','B']))
 const search=wrapper.get<HTMLInputElement>('input[aria-label="搜索当前页缓存键"]')
 const shown=()=>wrapper.findAllComponents({name:'ElTable'})[1]!.props('data')
 const reads=http.requests.length
 await search.setValue('C');await flushPromises()
 expect(shown()).toHaveLength(0)
 expect(list.nextPageAvailable).toBe(true)
 await search.setValue(' b ');await flushPromises()
 expect(shown()).toHaveLength(1)
 expect(toRaw(shown()[0])).toBe(toRaw(list.rows[1]))
 expect(http.requests).toHaveLength(reads)
 await list.setPage(2);await flushPromises()
 expect(search.element.value).toBe('')
 expect(shown()).toMatchObject([{cacheKey:'C'}])
 await search.setValue('C')
 categories.setCurrentRow(categories.rows[1]!)
 await vi.waitFor(()=>expect(shown()).toMatchObject([{cacheKey:'Other-key'}]))
 expect(search.element.value).toBe('')
 expect(list.page).toBe(1)
 expect(list.nextPageAvailable).toBe(false)
 expect(http.deletes).toBe(0)
})

it.each([false,true])('keeps the clicked filtered cache row across selection callbacks (redirect %s)',async redirect=>{
 const f=await fixture(true)
 const first=f.list.rows[0]!,clicked=f.list.rows[1]!
 f.list.setCurrentRow(first)
 if(redirect)f.list.events.on('currentRowChanged',row=>{if(row===clicked)f.list.setCurrentRow(first)})
 await f.wrapper.get('input[aria-label="搜索当前页缓存键"]').setValue('B')
 await flushPromises()
 const buttons=f.wrapper.findAll('button').filter(item=>item.text()==='删除')
 expect(buttons).toHaveLength(1)
 await buttons[0]!.trigger('click');await flushPromises()
 if(redirect){
  expect(f.commands.rows).toHaveLength(0)
  expect(f.wrapper.text()).toContain('缓存选择已变化')
 }else{
  expect(f.list.currentRow).toBe(clicked)
  expect(f.commands.rows).toMatchObject([{key:'B'}])
 }
 expect(f.submit).not.toHaveBeenCalled()
})
