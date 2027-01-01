import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {flushPromises,mount,config,type VueWrapper} from '@vue/test-utils'
import {createMemoryHistory,createRouter,RouterView} from 'vue-router'
import {defineComponent,h} from 'vue'
import ElementPlus from 'element-plus'
import VXETable from 'vxe-table'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import { LowcodeApiError } from '@/platform-adapters/api'
import {isRecord,type HttpResponse,type RequestConfig} from '@spark-appworks/spark-utils'
import {PageTool} from '@spark-appworks/spark-project-model'
import {FieldJson,FieldText,JsonTreeEditor,RendererTable,Spark,SparkPageRenderer,registerAllRenderers,PAGE_SERVICE,PAGE_RUNTIME_SERVICES,useSparkComponent,type PageServiceCapability,type PageSelectedFile,type PageBrowseFilesOptions} from '@spark-appworks/spark-component'
import {LowcodeJsonData} from '@/platform-adapters/resources/semi-structured/json-data/resource'
import {LowcodeDataSpaceSourceCatalog} from '@/platform-adapters/data-space/model-source/source-catalog'
import JsonPage from '@/views/features/data-platform/semi-structured/json-data/ui/json-data-page.vue'
import {createJsonDataScriptHost} from '@/views/features/data-platform/semi-structured/json-data/ui/json-data-script-host'
import {ApiBackend} from '../api-provider/api-provider.fixture'
import {buildFormalModels} from '../structured-config/catalog/structured-config-catalog.fixture'
const SCENE='FFDEF2AED3E19A38C0FCDDC748CF939B'
const text=readFileSync('config/pages/semi-structured/json-data/pagedata.json','utf8')
const state=vi.hoisted(()=>({picked:[] as PageSelectedFile[],browseCalls:[] as PageBrowseFilesOptions[],http:undefined as unknown as ApiBackend,runtime:undefined as unknown as DataSpaceRuntimeApi,files:new Map<string,string>(),reads:[] as string[],uploads:[] as string[],lose:false,dirty:[] as Array<{isDirty:boolean}>}))
vi.mock('@spark-appworks/spark-app',async()=>{
  const {NativePageRuntimeSession}=await import('../../../../packages/spark-app/src/router/native-page-runtime-session')
  return {NativePageRuntimeSession,useSystemPageDirtySource:(source:{isDirty:boolean})=>state.dirty.push(source)}
})
vi.mock('@/platform-adapters/project/project-gateways',()=>({createLowcodeProjectGateways:()=>({scenarioViews:{readText:async(id:string)=>id===SCENE?text:null}})}))
vi.mock('@/platform-adapters/lowcode-http',()=>{const runtimeModule={readLowcodeCatalogRuntimeRequestScope:()=>({token:'scope',headers:{}}),get lowcodeCatalogRuntimeDataSpace(){return {runtime:new DataSpaceRuntimeApi({http:state.http,readScope:()=>({token:'scope',headers:{}})}),design:runtimeModule.lowcodeApi.dataSpace.design}},get lowcodeHttp(){return state.http},lowcodeDesignFileUpload:{uploadTextVersion:async(input:{fileName:string;text:string})=>{if(state.files.has(input.fileName))throw new Error('File exists');state.files.set(input.fileName,input.text);state.uploads.push(input.fileName);if(state.lose){state.lose=false;throw new Error('response lost')}return {}},uploadWorkingText:async(input:{fileName:string;text:string})=>{state.files.set(input.fileName,input.text);state.uploads.push(input.fileName);if(state.lose){state.lose=false;throw new Error('response lost')}return {}}},lowcodeApi:{application:{get:()=>null},readAuthenticatedRequestScope:()=>({token:'scope',headers:{}}),readRequestScope:()=>({token:'scope',headers:{'X-AppId':'APP'}}),design:{readTextFile:async(input:{fileName:string})=>{state.reads.push(input.fileName);const value=state.files.get(input.fileName);if(value===undefined)throw new LowcodeApiError(404,'文件不存在');return value}},dataSpace:{get runtime(){return state.runtime},design:{readSpaceDefinition:async({dataSpaceId}:{dataSpaceId:string})=>({dataSpaceId,name:'JSON数据'}),readModelBatch:async()=>buildFormalModels({Base_JsonData:['rowid','name','description','path','createuser','createtime'],Base_UserInfo:['ID','rowid','UserName']}).map(model=>({...model,id:SCENE+(model.metaName==='Base_JsonData'?'p000':'p001'),fields:model.fields.map(field=>({...field,modelId:SCENE+(model.metaName==='Base_JsonData'?'p000':'p001')}))})),readRelations:async()=>[]}}}};return runtimeModule})
const wrappers:VueWrapper[]=[],original={...config.global.stubs}
beforeEach(()=>{
 state.picked=[];state.browseCalls=[];state.http=new ApiBackend();state.http.records={Base_JsonData:[{rowid:'J1',name:'样例JSON',path:'/NewApp/data.json'},{rowid:'J2',name:'另一份JSON',path:null}],Base_UserInfo:[]};state.files=new Map([['data.json','{"flag":false,"nested":[[1,null],{}]}']]);state.reads=[];state.uploads=[];state.lose=false;state.dirty=[]
 state.runtime=new DataSpaceRuntimeApi({http:state.http,readScope:()=>({token:'scope',headers:{'X-AppId':'APP'}})});registerAllRenderers();const stubs={...original};for(const name of ['SparkComponentRenderer','spark-component-renderer','el-table','el-table-column'])Reflect.deleteProperty(stubs,name);config.global.stubs=stubs
})
afterEach(()=>{wrappers.splice(0).forEach(w=>w.unmount());config.global.stubs=original})
async function open(path='/json',meta:Record<string,unknown>={blueprintScenarioId:SCENE},routePath=path){
 const router=createRouter({history:createMemoryHistory(),routes:[{path:routePath,component:JsonPage,meta},{path:'/other',component:{template:'<div>other</div>'}}]});await router.push(path);await router.isReady()
 const wrapper=mount(defineComponent({setup(){const {sparkProvide}=useSparkComponent({type:'json-page-test-host'});const service:PageServiceCapability={copyText:async()=>{},showMessage:()=>{},showConfirm:async()=>true,showPrompt:async()=>null,showAlert:async()=>{},showDialog:async()=> 'cancel',selectEntities:async()=>[],browseFiles:async options=>{state.browseCalls.push(options??{});return state.picked},downloadFile:async()=>{},openUrl:async()=>{},assignUrl:async()=>{},replaceUrl:async()=>{},toggleFullscreen:async()=>{},readDesktopNotificationPermission:()=>'unsupported',requestDesktopNotificationPermission:async()=>'unsupported',showDesktopNotification:async()=>{},uploadFiles:async()=>{throw new Error('Direct host upload is forbidden in this JSON flow')},showLoading:()=>{},navigate:()=>{}};sparkProvide(PAGE_SERVICE,service);sparkProvide(PAGE_RUNTIME_SERVICES,{logger:{debug:vi.fn(),info:vi.fn(),warn:vi.fn(),error:vi.fn()},pageService:service});return()=>h(RouterView)}}),{attachTo:document.body,global:{plugins:[router,ElementPlus,VXETable,Spark.createPlugin()]}});wrappers.push(wrapper);await flushPromises()
 const click=async(requested:string)=>{const label=({'保存':'保存目录','取消':'取消目录修改','关闭':'关闭正文'} as Record<string,string>)[requested]??requested;const button=wrapper.findAll('button').find(b=>b.text()===label&&b.attributes('disabled')===undefined);expect(button,label).toBeDefined();await button!.trigger('click');await flushPromises()}
 const choose=async(index=0)=>{await vi.waitFor(()=>expect(wrapper.findComponent(RendererTable).exists()).toBe(true));await wrapper.getComponent(RendererTable).findAll('tbody tr')[index]!.get('button').trigger('click');await flushPromises()}
 const edit=async(value:string)=>{wrapper.getComponent(FieldJson).getComponent(JsonTreeEditor).vm.$emit('update:modelValue',value);await flushPromises()}
 return {wrapper,router,click,choose,edit}
}
function documentValue(wrapper:VueWrapper):unknown{const value=wrapper.getComponent(FieldJson).getComponent(JsonTreeEditor).props('modelValue');if(typeof value!=='string')throw new Error('JSON editor text is absent');return JSON.parse(value)}
it('releases the JSON tool without querying when the same route changes to a different application',async()=>{
 const f=await open('/apps/APP/json',{blueprintScenarioId:SCENE},'/apps/:app/json')
 await f.choose()
 await vi.waitFor(()=>expect(documentValue(f.wrapper)).toEqual({flag:false,nested:[[1,null],{}]}))
 const original=f.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(SCENE)!
 const directoryReads=state.http.reads.length
 await f.router.push('/apps/other-app/json')
 await vi.waitFor(()=>expect(f.wrapper.text()).toContain('JSON目录导航与当前执行应用不一致'))
 expect(original.destroyed).toBe(true)
 expect(f.wrapper.findComponent(FieldJson).exists()).toBe(false)
 expect(state.http.reads).toHaveLength(directoryReads)
 expect(state.reads).toEqual(['data.json'])
 expect(state.uploads).toEqual([])
})
it('pins document editing across cursor changes and renews the form only after confirmed saves',async()=>{
 const opening=vi.spyOn(LowcodeJsonData,'openDocument');const f=await open();await f.choose();const loaded=opening.mock.results[0];opening.mockRestore();if(loaded?.type!=='return')throw new Error('Document open missing');loaded.value.setCurrentRow(null);await flushPromises()
 await f.edit('{"pinned":false}');await f.click('保存内容');expect(state.files.get('data.json')).toBe('{"pinned":false}')
 await f.edit('{"pinned":0}');await f.click('保存内容');expect(state.files.get('data.json')).toBe('{"pinned":0}');expect(state.uploads).toHaveLength(2)
})
it('assembles the declared document resource before opening any JSON file',async()=>{
 const opening=vi.spyOn(LowcodeJsonData,'loadCatalog');await open();const loaded=opening.mock.results[0];opening.mockRestore();if(loaded?.type!=='return')throw new Error('Catalog load missing');const instance=await loaded.value
 expect(instance.getTable('JsonDocumentFile')?.resourceId).toBe('json-data:document-file');expect(instance.getView('JsonDocumentFile','default')).toBeDefined();expect(state.reads).toEqual([])
})
it('renders the shared JSON catalog through the three tool files without reading any document',async()=>{
 const {NativePageRuntimeSession}=await import('../../../../packages/spark-app/src/router/native-page-runtime-session')
 const tool=new PageTool({pageId:'json-tool-fixture'})
 const directory='src/views/features/data-platform/semi-structured/json-data/ui'
 for(const file of ['rule.json','script.js','style.css'] as const){
  tool.hydrateFileText(file,readFileSync(resolve(directory,file),'utf8'))
 }
 tool.markLoaded()
 const session=new NativePageRuntimeSession()
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/',component:JsonPage}]})
 await router.push('/')
 let wrapper:VueWrapper|undefined
 try{
  const runtime=session.acquire({tool,targetId:SCENE,scenarioIds:[SCENE],loadScenario:id=>LowcodeJsonData.loadCatalog(id)})
  const {path,fullPath,name,params,query,hash}=router.currentRoute.value
  const host=createJsonDataScriptHost({runtime,scenarioId:SCENE,assertCurrent:()=>{
    if(!session.isCurrent(runtime))throw new Error('Stale JSON session')
  },editable:true})
  const Host=defineComponent({setup(){
   const {sparkProvide}=useSparkComponent({type:'json-tool-test-host'})
   const picker:Pick<PageServiceCapability,'browseFiles'>={browseFiles:async()=>state.picked}
   sparkProvide(PAGE_RUNTIME_SERVICES,{logger:{debug:vi.fn(),info:vi.fn(),warn:vi.fn(),error:vi.fn()},pageService:picker})
   return ()=>h(SparkPageRenderer,{pageRuntime:runtime,host,routeSnapshot:{path,fullPath,name:name??null,params,query,hash}})
  }})
  wrapper=mount(Host,{global:{plugins:[router,ElementPlus,VXETable,Spark.createPlugin()]}})
  const rendered=wrapper
  await vi.waitFor(()=>expect(rendered.getComponent(RendererTable).findAll('input').some(item=>item.element.value==='样例JSON')).toBe(true))
  expect(rendered.getComponent(RendererTable).props('dataViewKey')).toBe(`${SCENE}@Base_JsonData@default`)
  expect(rendered.getComponent(RendererTable).text()).toContain('/NewApp/data.json')
  expect(rendered.getComponent(RendererTable).text()).toMatch(/文件地址.*创建人.*创建时间/)
  const dataSet=runtime.getDataSet(SCENE)
  expect(dataSet?.getView('JsonDocumentFile')).toBeDefined()
  expect(state.reads).toEqual([])
  const row=dataSet!.getView('Base_JsonData')!.rows.find(item=>item['rowid']==='J1')!
  const originalPath=row['path']
  row['path']='/NewApp/another.json'
  await expect(host.invoke('jsonData.openDocument','J1',new AbortController().signal)).rejects.toThrow('原正式字段已变化')
  expect(state.reads).toEqual([])
  row['path']=originalPath
  await rendered.getComponent(RendererTable).get('tbody tr').trigger('click')
  await flushPromises()
  expect(state.reads).toEqual([])
  await rendered.getComponent(RendererTable).get('tbody tr').get('button').trigger('click')
  await vi.waitFor(()=>expect(documentValue(rendered)).toEqual({flag:false,nested:[[1,null],{}]}))
  expect(state.reads).toEqual(['data.json'])
  const signal=new AbortController().signal
  await host.invoke('jsonData.setInputPending',true,signal)
  await expect(host.invoke('jsonData.closeDocument','J1',signal)).rejects.toThrow('请先处理当前修改')
  await expect(host.invoke('jsonData.openDocument','J2',signal)).rejects.toThrow('JSON_DOCUMENT_REQUEST')
  await expect(host.invoke('jsonData.saveDocument','J1',signal)).rejects.toThrow('请先处理当前正文输入')
  expect(state.reads).toEqual(['data.json'])
  expect(documentValue(rendered)).toEqual({flag:false,nested:[[1,null],{}]})
  await host.invoke('jsonData.setInputPending',false,signal)
  state.files.set('J2.json','[false,0]')
  await rendered.getComponent(RendererTable).findAll('tbody tr')[1]!.get('button').trigger('click')
  await vi.waitFor(()=>expect(documentValue(rendered)).toEqual([false,0]))
  expect(dataSet?.getView('JsonDocumentFile','document-J1')).toBeUndefined()
  expect(state.reads).toEqual(['data.json','J2.json'])
  expect(state.uploads).toEqual([])
  const click=async(label:string)=>{
   const button=rendered.findAll('button').find(item=>item.text()===label)
   expect(button).toBeDefined()
   await button!.trigger('click')
  }
  rendered.getComponent(JsonTreeEditor).vm.$emit('update:modelValue','[99]')
  await flushPromises()
  await click('取消修改')
  await vi.waitFor(()=>expect(documentValue(rendered)).toEqual([false,0]))
  expect(state.uploads).toEqual([])
  rendered.getComponent(JsonTreeEditor).vm.$emit('update:modelValue','[false,88]')
  await flushPromises()
  state.lose=true
  await click('保存内容')
  await vi.waitFor(()=>expect(rendered.text()).toContain('核验内容保存结果'))
  await click('核验内容保存结果')
  await flushPromises()
  expect(dataSet?.getView('JsonDocumentFile','document-J2')?.hasUnconfirmedSave).toBe(false)
  await vi.waitFor(()=>expect(rendered.text()).not.toContain('核验内容保存结果'))
  expect(state.files.get('J2.json')).toBe('[false,88]')
  expect(state.uploads).toEqual(['J2.json'])
  expect(state.http.saves).toEqual([])
  await click('关闭正文')
  await flushPromises()
  const nameInput=()=>rendered.getComponent(RendererTable).findAll('input').find(item=>['样例JSON','修改目录'].includes(item.element.value))
  await vi.waitFor(()=>expect(nameInput()?.element.value).toBe('样例JSON'))
  await nameInput()!.setValue('修改目录')
  await flushPromises()
  await click('取消目录修改')
  await vi.waitFor(()=>expect(nameInput()?.element.value).toBe('样例JSON'))
  expect(state.http.saves).toEqual([])
  await nameInput()!.setValue('修改目录')
  await flushPromises()
  await click('保存目录')
  await flushPromises()
  expect(state.http.saves).toHaveLength(1)
  expect(state.http.records['Base_JsonData']?.[0]?.['name']).toBe('修改目录')
  expect(state.uploads).toEqual(['J2.json'])
  await click('新增')
  await flushPromises()
  await vi.waitFor(()=>expect(documentValue(rendered)).toEqual({}))
  await click('取消新增')
  await flushPromises()
  expect(state.uploads).toEqual(['J2.json'])
  expect(state.http.saves).toHaveLength(1)
  await click('新增')
  await flushPromises()
  await setNewName(rendered,'配置页新增')
  state.http.beforeSave=async()=>{expect(state.uploads).toHaveLength(2)}
  await click('创建JSON')
  await flushPromises()
  expect(state.http.saves).toHaveLength(2)
  expect(state.http.saves[1]?.added[0]?.['name']).toBe('配置页新增')
  await vi.waitFor(()=>expect(documentValue(rendered)).toEqual({}))
  await click('关闭正文')
  await flushPromises()
  delete state.http.beforeSave
  pickJson('bad.json','invalid JSON')
  await click('导入JSON')
  await flushPromises()
  expect(state.uploads).toHaveLength(2)
  expect(state.http.saves).toHaveLength(2)
  const imported='[false,null,[0]]'
  pickJson('配置导入.json',imported)
  state.lose=true
  await click('导入JSON')
  await flushPromises()
  expect(state.uploads).toHaveLength(3)
  expect(state.http.saves).toHaveLength(2)
  await click('核验内容保存结果')
  await flushPromises()
  expect(state.uploads).toHaveLength(3)
  expect(state.http.saves).toHaveLength(2)
  await click('继续保存目录')
  await flushPromises()
  expect(state.http.saves).toHaveLength(3)
  const record=state.http.saves[2]?.added[0]
  expect(record?.['name']).toBe('配置导入.json')
  expect(state.files.get(`${String(record?.['rowid'])}.json`)).toBe(imported)
  let finishRead:(text:string)=>void=()=>{}
  const pendingRead=new Promise<string>(resolve=>{finishRead=resolve})
  pickJson('待选文件.json','',()=>pendingRead)
  await click('导入JSON')
  await vi.waitFor(()=>expect(host.isDirty).toBe(true))
  expect(runtime.isDirty).toBe(false)
  finishRead('invalid JSON')
  await vi.waitFor(()=>expect(host.isDirty).toBe(false))
  expect(state.uploads).toHaveLength(3)
  expect(state.http.saves).toHaveLength(3)
  state.files.delete('J2.json')
  await rendered.getComponent(RendererTable).findAll('tbody tr')[1]!.get('button').trigger('click')
  await vi.waitFor(()=>expect(rendered.text()).toContain('文件不存在'))
  expect(rendered.findComponent(FieldJson).exists()).toBe(false)
  expect(rendered.findAll('button').find(item=>item.text()==='保存内容')?.attributes('disabled')).toBeDefined()
  await click('关闭正文')
  await vi.waitFor(()=>expect(rendered.text()).not.toContain('文件不存在'))
 }finally{wrapper?.unmount();session.dispose()}
})
it('displays a failed catalog query once through the standard table with metadata hidden',async()=>{
 state.http.interceptors.request.use({onRequest:request=>{const body=request.data as {Table?:Array<{Name?:string}>}|undefined;if(request.url==='/api/DataOperation/GetData'&&body?.Table?.[0]?.Name==='Base_JsonData')throw new Error('catalog query denied');return request}})
 const f=await open();const errors=f.wrapper.findAll('[role="alert"]').filter(item=>item.text().includes('catalog query denied'));expect(errors).toHaveLength(1);expect(f.wrapper.find('[data-testid="data-view-meta"]').exists()).toBe(false)
})
describe('JSON document page on the formal DataSet',()=>{
 it('hosts the JSON tool runtime through the shared native session',()=>{
  const source=readFileSync(resolve(process.cwd(),'src/views/features/data-platform/semi-structured/json-data/ui/json-data-page.vue'),'utf8')
  expect(source).toContain('SparkPageRenderer')
 })
 it('loads files only after selecting a record and binds the actual document rather than wire tree rows',async()=>{
  const f=await open();expect(state.reads).toEqual([]);await f.choose()
  await vi.waitFor(()=>expect(f.wrapper.findComponent(FieldJson).exists()).toBe(true))
  expect(f.wrapper.getComponent(FieldJson).props('dataViewKey')).toBe(`${SCENE}@JsonDocumentFile@document-J1`)
  expect(documentValue(f.wrapper)).toEqual({flag:false,nested:[[1,null],{}]})
  await f.edit('{"flag":false,"nested":[[1,null],{}],"new":0}');await f.click('保存内容')
  expect(JSON.parse(state.files.get('data.json')!)).toEqual({flag:false,nested:[[1,null],{}],new:0});expect(state.http.saves).toEqual([])
 })
 it('protects the JSON dialog and route until edits are cancelled',async()=>{
  const f=await open();await f.choose();await f.edit('{"changed":1}');await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/json')
  const dialog=f.wrapper.getComponent({name:'RendererDialog'})
  expect(dialog.props('closeDisabled')).toBe(true)
  await f.click('取消修改');expect(state.dirty[0]?.isDirty).toBe(false);expect(state.uploads).toEqual([])
  expect(dialog.props('closeDisabled')).toBe(false)
  dialog.vm.$emit('update:modelValue',false)
  await vi.waitFor(()=>expect(f.wrapper.findComponent({name:'RendererDialog'}).exists()).toBe(false))
  await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/other')
 })
 it('reports a missing file and disables save without fabricating an empty document',async()=>{
  const f=await open();await f.choose(1);await vi.waitFor(()=>expect(f.wrapper.text()).toContain('文件不存在'))
  expect(f.wrapper.findComponent(FieldJson).exists()).toBe(false);expect(f.wrapper.findAll('button').find(b=>b.text()==='保存内容')?.attributes('disabled')).toBeDefined();expect(state.uploads).toEqual([])
  await f.click('关闭')
  await f.choose(0)
  await vi.waitFor(()=>expect(documentValue(f.wrapper)).toEqual({flag:false,nested:[[1,null],{}]}))
  expect(f.wrapper.text()).not.toContain('文件不存在')
  expect(state.reads.slice(-2)).toEqual(['J2.json','data.json'])
  expect(state.http.saves).toEqual([])
  expect(state.uploads).toEqual([])
 })
 it('verifies an unknown raw file write without replaying it',async()=>{
  const f=await open();await f.choose();await f.edit('{"saved":true}');state.lose=true;await f.click('保存内容');expect(state.uploads).toHaveLength(1)
  expect(f.wrapper.text()).toContain('正文保存结果尚未确认')
  const discard=f.wrapper.findAll('button').find(button=>button.text()==='放弃修改并关闭')
  expect(discard?.attributes('disabled')).toBeDefined()
  await f.click('核验内容保存结果');expect(state.uploads).toHaveLength(1);expect(state.dirty[0]?.isDirty).toBe(false)
 })
 it('discards only the open document and closes without writing',async()=>{
  const f=await open();await f.choose();await f.edit('{"changed":1}')
  await f.click('放弃修改并关闭')
  expect(f.wrapper.findComponent({name:'RendererDialog'}).exists()).toBe(false)
  expect(state.dirty[0]?.isDirty).toBe(false)
  expect(state.uploads).toEqual([]);expect(state.http.saves).toEqual([])
  await f.choose()
  expect(documentValue(f.wrapper)).toEqual({flag:false,nested:[[1,null],{}]})
 })
 it('uses the real metadata fallback filename and preserves an array root',async()=>{
  state.files.set('J2.json','[false,[],null]');const f=await open();await f.choose(1)
  await vi.waitFor(()=>expect(f.wrapper.findComponent(FieldJson).exists()).toBe(true))
  expect(state.reads).toContain('J2.json');expect(documentValue(f.wrapper)).toEqual([false,[],null])
 })
})

it('edits metadata through standard table fields, cancels and saves only the catalog view',async()=>{
 const f=await open();const input=()=>f.wrapper.getComponent(RendererTable).findAll('input').find(item=>item.element.value==='样例JSON'||item.element.value==='改名')
 expect(input(),'metadata name editor').toBeDefined();await input()!.setValue('改名');await flushPromises()
 await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/json');await f.click('取消');expect(input()?.element.value).toBe('样例JSON');expect(state.http.saves).toEqual([])
 await input()!.setValue('改名');await flushPromises();await f.click('保存');expect(state.http.saves).toHaveLength(1);expect(state.http.records['Base_JsonData']?.[0]?.['name']).toBe('改名');expect(state.uploads).toEqual([]);expect(state.reads).toEqual([])
})

it('keeps catalog edits out of an open content operation',async()=>{
 const f=await open();await f.choose();const input=f.wrapper.getComponent(RendererTable).findAll('input').find(item=>item.element.value==='样例JSON');expect(input?.attributes('disabled')).toBeDefined()
 await f.edit('{"contentOnly":true}');await f.click('保存内容');expect(state.http.saves).toEqual([]);expect(state.http.records['Base_JsonData']?.[0]?.['name']).toBe('样例JSON')
})
it('keeps a catalog save unknown when the original database receipt is lost',async()=>{
 const f=await open();const input=f.wrapper.getComponent(RendererTable).findAll('input').find(item=>item.element.value==='样例JSON');expect(input).toBeDefined();await input!.setValue('改名');await flushPromises();state.http.failAfterWrite=true;await f.click('保存');expect(state.http.saves).toHaveLength(1)
 const ds=f.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(SCENE)!
 const save=vi.spyOn(ds,'saveChanges'),verify=vi.spyOn(ds,'verifySaveJournalAndRead')
 const cancel=f.wrapper.findAll('button').find(b=>b.text()==='取消目录修改');expect(cancel?.attributes('disabled')).toBeDefined();await f.click('核验目录保存结果');expect(state.http.saves).toHaveLength(1);expect(state.dirty[0]?.isDirty).toBe(false);expect(state.uploads).toEqual([])
 expect(save).not.toHaveBeenCalled();expect(verify).toHaveBeenCalledOnce()
 expect(f.wrapper.text()).not.toContain('SPARK_SAVE_UNVERIFIABLE')
})

async function setNewName(wrapper:VueWrapper,name:string){const field=wrapper.findAllComponents(FieldText).find(item=>item.props('field')==='name'&&item.props('dataViewKey')===`${SCENE}@Base_JsonData@default`);expect(field,'new catalog name field').toBeDefined();await field!.get('input').setValue(name);await flushPromises()}
it.each(['create','import'] as const)('does not create a catalog record when %s submits no document',async mode=>{
 const f=await open()
 const ds=f.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(SCENE)!
 if(mode==='create'){await f.click('新增');await setNewName(f.wrapper,'已撤回正文')}
 else pickJson('withdrawn.json','{"withdrawn":true}')
 const save=ds.saveChanges.bind(ds)
 vi.spyOn(ds,'saveChanges').mockImplementationOnce(options=>{
  const selected=options?.views?.[0]
  expect(selected?.tableName).toBe('JsonDocumentFile')
  ds.getView('JsonDocumentFile',selected?.viewId)!.discardPendingChanges()
  return save(options)
 })
 await f.click(mode==='create'?'创建JSON':'导入JSON')
 expect(state.uploads).toEqual([])
 expect(state.http.saves).toEqual([])
 expect(f.wrapper.text()).toContain('本次未提交变更')
})
it('keeps the new catalog form on its original row when the shared view cursor changes',async()=>{
 const opening=vi.spyOn(LowcodeJsonData,'loadCatalog');const f=await open();const loaded=opening.mock.results[0];opening.mockRestore();if(loaded?.type!=='return')throw new Error('Catalog load missing');const instance=await loaded.value
 await f.click('新增');const catalog=instance.getView('Base_JsonData')!;const id=catalog.getPkKey(catalog.dirtyTracking.pendingCreateRows[0]!)
 catalog.setCurrentRowById('J1');await flushPromises();await setNewName(f.wrapper,'固定新增目标');await f.click('创建JSON')
 expect(state.http.saves).toHaveLength(1);expect(state.http.saves[0]?.added[0]).toMatchObject({rowid:id,name:'固定新增目标'});expect(state.http.records['Base_JsonData']?.find(row=>row['rowid']==='J1')?.['name']).toBe('样例JSON')
})
it('creates JSON through native file and catalog views, file first, with both records readable afterwards',async()=>{
 const opening=vi.spyOn(LowcodeJsonData,'loadCatalog');const f=await open();const loaded=opening.mock.results[0];opening.mockRestore();if(loaded?.type!=='return')throw new Error('Formal catalog load did not return');const instance=await loaded.value;await f.click('新增');await setNewName(f.wrapper,'  新增JSON  ');await f.edit('{"new":[false,null,[]]}');state.http.beforeSave=async()=>{expect(state.uploads).toHaveLength(1)};await f.click('创建JSON')
 expect(state.http.saves).toHaveLength(1);const added=state.http.saves[0]!.added[0];expect(added?.['name']).toBe('新增JSON');expect(state.files.get(`${String(added?.['rowid'])}.json`)).toBe('{"new":[false,null,[]]}');expect(state.dirty[0]?.isDirty).toBe(false)
 const catalog=instance.getView('Base_JsonData')!;await catalog.refresh();const row=catalog.rows.find(item=>item['rowid']===added?.['rowid']);if(!row)throw new Error('Created catalog record missing on reread');expect(LowcodeDataSpaceSourceCatalog.source('json',catalog,row)).toMatchObject({id:added?.['rowid'],name:'新增JSON',type:'json'})
 const fileName=`${String(added?.['rowid'])}.json`
 await f.edit('{"updated":2}');await f.click('保存内容')
 expect(state.files.get(fileName)).toBe('{"updated":2}')
 expect(state.uploads).toEqual([fileName,fileName])
 expect(state.http.saves).toHaveLength(1)
 expect(state.dirty[0]?.isDirty).toBe(false)

})
it('closes the confirmed creation when the directory reread fails and reopens the same record without another write',async()=>{
 const f=await open()
 await f.click('新增')
 await setNewName(f.wrapper,'回读暂不可用')
 state.http.beforeDefinitionRead=async table=>{
  if(table==='Base_JsonData'&&state.http.saves.length)throw new Error('catalog read unavailable')
 }
 await f.click('创建JSON')
 await vi.waitFor(()=>expect(f.wrapper.text()).toContain('正文和目录已保存，但目录回读失败。'))
 expect(f.wrapper.findAll('button').some(button=>button.text()==='创建JSON')).toBe(false)
 expect(state.dirty[0]?.isDirty).toBe(true)
 const id=state.http.saves[0]?.added[0]?.['rowid']
 expect(typeof id).toBe('string')
 expect(state.uploads).toEqual([`${String(id)}.json`])
 delete state.http.beforeDefinitionRead
 await f.click('重新读取目录')
 expect(f.wrapper.text()).not.toContain('目录回读失败')
 expect(state.dirty[0]?.isDirty).toBe(false)
 const row=f.wrapper.getComponent(RendererTable).findAll('tbody tr').find(item=>item.findAll('input').some(input=>input.element.value==='回读暂不可用'))
 expect(row).toBeDefined()
 await row!.get('button').trigger('click')
 await vi.waitFor(()=>expect(documentValue(f.wrapper)).toEqual({}))
 expect(state.http.saves).toHaveLength(1)
 expect(state.uploads).toHaveLength(1)
})
it('cancels a new JSON before either source is written',async()=>{
 const f=await open();await f.click('新增');await setNewName(f.wrapper,'cancel');await f.edit('{"cancel":true}');await f.click('取消新增');expect(state.http.saves).toEqual([]);expect(state.uploads).toEqual([]);expect(state.http.records['Base_JsonData']).toHaveLength(2);expect(state.dirty[0]?.isDirty).toBe(false);await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/other')
})
it('keeps a confirmed creation distinct from a directory read blocked by a later draft',async()=>{
 const f=await open()
 await f.click('新增')
 await setNewName(f.wrapper,'原目录已确认')
 const ds=f.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(SCENE)!
 const list=ds.getView('Base_JsonData')!
 const release=ds.setSaveCompletionHandler(()=>{
  if(state.http.saves.length===1)list.updateEditingValue('J1','name','后到目录草稿')
 })
 try{
  await f.click('创建JSON')
  expect(state.uploads).toHaveLength(1)
  expect(state.http.saves).toHaveLength(1)
  expect(list.getEditingRow('J1')?.['name']).toBe('后到目录草稿')
  expect(f.wrapper.text()).toContain('正文和目录已保存，但目录回读失败')
  expect(f.wrapper.findAll('button').some(button=>button.text()==='创建JSON')).toBe(false)
  list.discardPendingChanges(['J1'])
  await flushPromises()
  await f.click('重新读取目录')
  expect(f.wrapper.text()).not.toContain('目录回读失败')
  expect(state.uploads).toHaveLength(1)
  expect(state.http.saves).toHaveLength(1)
 }finally{release()}
})
it('holds the created file and unknown catalog result without replaying either write',async()=>{
 const f=await open();await f.click('新增');await setNewName(f.wrapper,'unknown');state.http.failAfterWrite=true;await f.click('创建JSON');expect(state.uploads).toHaveLength(1);expect(state.http.saves).toHaveLength(1);await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/json');expect(f.wrapper.findAll('button').find(b=>b.text()==='取消新增')?.attributes('disabled')).toBeDefined()
 expect(f.wrapper.text()).toContain('正文已保存，目录保存结果尚未确认')
 await f.click('核验目录保存结果');expect(state.uploads).toHaveLength(1);expect(state.http.saves).toHaveLength(1);expect(state.dirty[0]?.isDirty,f.wrapper.text()).toBe(false)
 expect(f.wrapper.text()).not.toContain('SPARK_SAVE_UNVERIFIABLE')
})
it('verifies an unknown new file before saving metadata and never uploads it twice',async()=>{
 const f=await open();await f.click('新增');await setNewName(f.wrapper,'file unknown');state.lose=true;await f.click('创建JSON');expect(state.uploads).toHaveLength(1);expect(state.http.saves).toEqual([]);expect(f.wrapper.findAll('button').find(b=>b.text()==='取消新增')?.attributes('disabled')).toBeDefined()
 await f.click('核验内容保存结果');expect(state.uploads).toHaveLength(1);expect(state.http.saves).toEqual([])
 await f.click('继续保存目录');expect(state.uploads).toHaveLength(1);expect(state.http.saves).toHaveLength(1);expect(state.dirty[0]?.isDirty).toBe(false)
})
it('retains the confirmed file when a follow-up fails, then saves only its catalog row',async()=>{
 const f=await open();await f.click('新增');await setNewName(f.wrapper,'正文已确认')
 const ds=f.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(SCENE)!
 const removeFollowUp=ds.setSaveCompletionHandler(async()=>{throw new Error('后续读取中断')})
 await f.click('创建JSON')
 expect(f.wrapper.text()).toContain('正文已确认，后续处理失败')
 expect(state.uploads).toHaveLength(1);expect(state.http.saves).toEqual([])
 removeFollowUp()
 await f.click('继续保存目录')
 expect(state.uploads).toHaveLength(1);expect(state.http.saves).toHaveLength(1);expect(state.dirty[0]?.isDirty).toBe(false)
})
it('retries a definitively rejected catalog insert without writing its confirmed file again',async()=>{
 const f=await open();await f.click('新增');await setNewName(f.wrapper,'目录续办');state.http.rejectNextSave=true
 await f.click('创建JSON')
 expect(f.wrapper.text()).toContain('Rejected before write')
 expect(state.uploads).toHaveLength(1);expect(state.http.saves).toEqual([])
 await f.click('继续保存目录')
 expect(state.uploads).toHaveLength(1);expect(state.http.saves).toHaveLength(1);expect(state.dirty[0]?.isDirty).toBe(false)
})
it('treats a mismatched catalog receipt key as unknown and verifies the key that names the file',async()=>{
 const http=new class extends ApiBackend{
  protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>>{
   const response=await super.executeRequest(request)
   const envelope=response.data
   if(request.url==='/api/DataOperation/BatchTableOperateRequestByCRUD'&&isRecord(envelope)&&isRecord(envelope['Result'])){
    const created=envelope['Result']['maplistadd']
    if(Array.isArray(created)&&isRecord(created[0])){
     const rows=created[0]['Base_JsonData']
     if(Array.isArray(rows)&&isRecord(rows[0]))rows[0]['rowid']='WRONG'
    }
   }
   return response
  }
 }()
 http.records=state.http.records;state.http=http
 state.runtime=new DataSpaceRuntimeApi({http,readScope:()=>({token:'scope',headers:{'X-AppId':'APP'}})})
 const f=await open();await f.click('新增');await setNewName(f.wrapper,'原目录键');await f.click('创建JSON')
 expect(f.wrapper.text()).toContain('核验目录保存结果')
 expect(state.uploads).toHaveLength(1);expect(http.saves).toHaveLength(1)
 const stored=http.records['Base_JsonData']?.find(row=>row['name']==='原目录键')
 expect(state.uploads[0]).toBe(`${String(stored?.['rowid'])}.json`)
 await f.click('核验目录保存结果')
 expect(state.dirty[0]?.isDirty).toBe(false)
 expect(state.uploads).toHaveLength(1);expect(http.saves).toHaveLength(1)
})
it('keeps a confirmed file and unknown metadata capture after empty verification without replaying either source',async()=>{
 const f=await open();await f.click('新增');await setNewName(f.wrapper,'retry metadata');state.http.beforeSave=async()=>{delete state.http.beforeSave;throw new Error('no database receipt')};await f.click('创建JSON');expect(state.uploads).toHaveLength(1);expect(state.http.saves).toEqual([])
 await f.click('核验目录保存结果');expect(state.uploads).toHaveLength(1);expect(state.http.saves).toEqual([]);expect(state.dirty[0]?.isDirty).toBe(true)
 await f.click('核验目录保存结果');expect(state.uploads).toHaveLength(1);expect(state.http.saves).toEqual([]);expect(state.dirty[0]?.isDirty).toBe(true)
 expect(f.wrapper.text()).toContain('SPARK_SAVE_UNVERIFIABLE')
 expect(f.wrapper.findAll('button').some(button=>button.text()==='创建JSON'&&button.attributes('disabled')===undefined)).toBe(false)
})

it('does not create a file when the catalog has no usable source name',async()=>{
 const f=await open();await f.click('新增');await f.click('创建JSON');expect(state.uploads).toEqual([]);expect(state.http.saves).toEqual([]);expect(f.wrapper.text()).toContain('不能为空')
})
it('rejects whitespace-only names through the native catalog column rule',async()=>{
 const f=await open();const input=f.wrapper.getComponent(RendererTable).findAll('input').find(item=>item.element.value==='样例JSON');expect(input).toBeDefined();await input!.setValue('   ');await flushPromises();await f.click('保存');expect(state.http.saves).toEqual([]);expect(f.wrapper.text()).toContain('不能为空')
})

function pickJson(name:string,text:string,read?:()=>Promise<string>){const file=new File([text],name,{type:'application/json'});Object.defineProperty(file,'text',{value:read??(async()=>text)});state.picked=[{name:file.name,size:file.size,type:file.type,lastModified:file.lastModified,file}]}
it('imports a chosen JSON through the same file-first native creation flow',async()=>{
 const f=await open();const raw='{"items":[false,null,[]],"unicode":"中文"}';pickJson('导入.json',raw);state.http.beforeSave=async()=>{expect(state.uploads).toHaveLength(1)};await f.click('导入JSON');expect(state.browseCalls).toEqual([{title:'导入JSON',accept:'.json,application/json',multiple:false}]);expect(state.http.saves).toHaveLength(1);const added=state.http.saves[0]!.added[0];expect(added?.['name']).toBe('导入.json');expect(added?.['description']).toBe('导入.json');expect(state.files.get(`${String(added?.['rowid'])}.json`)).toBe(raw);expect(state.dirty[0]?.isDirty).toBe(false)
})
it('rejects invalid imported JSON before creating any native drafts or persistence',async()=>{
 const f=await open();pickJson('bad.json','not JSON');await f.click('导入JSON');expect(state.http.saves).toEqual([]);expect(state.uploads).toEqual([]);expect(state.dirty[0]?.isDirty).toBe(false);expect(f.wrapper.findComponent(FieldJson).exists()).toBe(false);expect(f.wrapper.find('[role="alert"]').exists()).toBe(true)
})
it('cancels file picking without drafts or writes',async()=>{
 const f=await open();await f.click('导入JSON');expect(state.browseCalls).toHaveLength(1);expect(state.http.saves).toEqual([]);expect(state.uploads).toEqual([]);expect(state.dirty[0]?.isDirty).toBe(false);await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/other')
})
it('holds an uncertain import and verifies its file once before creating the catalog record',async()=>{
 const f=await open();pickJson('unknown.json','{"imported":true}');state.lose=true;await f.click('导入JSON');expect(state.uploads).toHaveLength(1);expect(state.http.saves).toEqual([])
 await f.click('核验内容保存结果');expect(state.uploads).toHaveLength(1);expect(state.http.saves).toEqual([])
 await f.click('继续保存目录');expect(state.uploads).toHaveLength(1);expect(state.http.saves).toHaveLength(1);expect(state.dirty[0]?.isDirty).toBe(false)
})
it('reports local file read failure without creating resources',async()=>{
 const f=await open();pickJson('unreadable.json','{}',async()=>{throw new Error('File read failed')});await f.click('导入JSON');expect(state.http.saves).toEqual([]);expect(state.uploads).toEqual([]);expect(state.dirty[0]?.isDirty).toBe(false);expect(f.wrapper.text()).toContain('File read failed')
})
it('ignores a late imported file after the navigation scenario changes',async()=>{
 let complete:((text:string)=>void)|undefined;const pending=new Promise<string>(resolve=>{complete=resolve});const f=await open();pickJson('late.json','{}',()=>pending);await f.click('导入JSON');expect(state.dirty[0]?.isDirty).toBe(true)
 await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/json')
 f.router.currentRoute.value={...f.router.currentRoute.value,meta:{blueprintScenarioId:'OTHER'}};await flushPromises();complete?.('{}');await flushPromises();expect(state.http.saves).toEqual([]);expect(state.uploads).toEqual([]);expect(f.wrapper.text()).toContain('JSON目录场景身份不匹配');expect(state.dirty[0]?.isDirty).toBe(false)
})
it('preserves an imported array root and nested primitive values',async()=>{
 const f=await open();const raw='[false,null,[0],{"x":[]}]';pickJson('array.json',raw);await f.click('导入JSON');const added=state.http.saves[0]?.added[0];expect(added).toBeDefined();expect(state.files.get(`${String(added?.['rowid'])}.json`)).toBe(raw);expect(state.dirty[0]?.isDirty).toBe(false)
})

it('requires a navigation scenario before reading the catalog or document',async()=>{
 const {wrapper}=await open('/json',{})
 expect(wrapper.text()).toContain('JSON数据入口缺少导航数据空间ID')
 expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
 expect(state.http.reads).toEqual([])
 expect(state.reads).toEqual([])
 expect(state.http.saves).toEqual([])
 expect(state.uploads).toEqual([])
})

it('reads only the JSON directory from the enterprise homepage',async()=>{
 const resourceId=`repository:scenario-view:${SCENE}`
 const fetchScenario=vi.spyOn(globalThis,'fetch').mockImplementation(async url=>{
  expect(url).toBe(`/__spark/repository-scenarios?resourceId=${encodeURIComponent(resourceId)}`)
  return Response.json({resourceId,scenarioId:SCENE,text,sourceRevision:createHash('sha256').update(text).digest('hex')})
 })
 try{
  const {wrapper}=await open('/apps/homepage/json')
  await vi.waitFor(()=>expect(wrapper.text()).toContain('样例JSON'))
  expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(true)
  expect(wrapper.getComponent(RendererTable).text()).toMatch(/文件地址.*创建时间/)
  expect(wrapper.getComponent(RendererTable).text()).not.toContain('创建人')
  await wrapper.getComponent(RendererTable).get('tbody tr').trigger('click')
  await flushPromises()
  expect(new Set(state.http.reads.map(read=>read.table))).toEqual(new Set(['Base_JsonData']))
  expect(wrapper.text()).not.toMatch(/编辑文件|导入JSON|新增|保存目录|JSON 内容/)
  expect(state.reads).toEqual([])
  expect(state.http.saves).toEqual([])
 }finally{fetchScenario.mockRestore()}
})

it('retains the original version and unknown fields after a tree edit and independent reopen',async()=>{
 const {ElInput}=await import('element-plus')
 const {VxeTable}=await import('vxe-table')
 const raw='{"title":"legacy","version":1,"__proto__":{"flag":false},"extra":[{"__proto__":0,"":null,"a.b":[],"0":{}}]}'
 state.files.set('data.json',raw)
 const first=await open()
 await first.choose()
 const editor=first.wrapper.getComponent(JsonTreeEditor)
 const table=editor.getComponent(VxeTable)
 const title=table.props('data')!.find(row=>row.segment==='title')
 expect(title).toBeDefined()
 table.vm.$emit('current-row-change',{newValue:title})
 await flushPromises()
 const input=editor.findAllComponents(ElInput).find(item=>item.props('modelValue')==='legacy')!
 expect(input).toBeDefined()
 input.vm.$emit('update:modelValue','revised')
 input.vm.$emit('change','revised')
 await flushPromises()
 await first.click('保存内容')
 const expected=JSON.parse(raw.replace('"legacy"','"revised"'))
 expect(state.uploads).toHaveLength(1)
 expect(JSON.parse(state.files.get('data.json')!)).toStrictEqual(expected)
 await first.click('关闭')
 const reopened=await open()
 await reopened.choose()
 expect(documentValue(reopened.wrapper)).toStrictEqual(expected)
 expect(state.uploads).toHaveLength(1)
 expect(state.http.saves).toEqual([])
})

it.each(['create','import'] as const)('keeps the original JSON locator pending across missing and redirected catalog rereads for %s',async mode=>{
 const f=await open()
 const rows=state.http.records['Base_JsonData']!
 let original:typeof rows[number]|undefined
 state.http.beforeDefinitionRead=async table=>{
  if(table!=='Base_JsonData'||!state.http.saves.length||original)return
  original=rows.find(row=>row['rowid']===state.http.saves[0]?.added[0]?.['rowid'])
  if(!original)throw new Error('missing fixture record')
  state.http.records['Base_JsonData']=rows.filter(row=>row!==original)
 }
 if(mode==='create'){
  await f.click('新增')
  await setNewName(f.wrapper,'原文件')
  await f.click('创建JSON')
 }else{
  pickJson('原文件.json','[null,0,false]')
  await f.click('导入JSON')
 }
 expect(f.wrapper.text()).toContain('正文和目录已保存，但目录回读失败')
 if(!original)throw new Error('missing original JSON record')
 state.http.records['Base_JsonData']!.push({...original,path:'/NewApp/data.json'})
 await f.click('重新读取目录')
 expect(f.wrapper.text()).toContain('目录回读失败')
 expect(state.reads).not.toContain('data.json')
 state.http.records['Base_JsonData']=[...rows.filter(row=>row!==original),{...original,path:`/OtherApp/${String(original['rowid'])}.json`}]
 await f.click('重新读取目录')
 expect(f.wrapper.text()).toContain('目录回读失败')
 state.http.records['Base_JsonData']=rows
 await f.click('重新读取目录')
 expect(f.wrapper.text()).not.toContain('目录回读失败')
 expect(state.uploads).toHaveLength(1)
 expect(state.http.saves).toHaveLength(1)
})

it.each(['other-file','same-name'] as const)('never binds a replacement file when the first JSON catalog reread redirects the same key (%s)',async mode=>{
 const f=await open()
 await f.click('新增')
 await setNewName(f.wrapper,'改指')
 state.http.beforeDefinitionRead=async table=>{
  if(table!=='Base_JsonData'||!state.http.saves.length)return
  const added=state.http.records[table]?.find(row=>row['rowid']===state.http.saves[0]?.added[0]?.['rowid'])
  if(added)added['path']=mode==='same-name'?`/OtherApp/${String(added['rowid'])}.json`:'/NewApp/data.json'
 }
 await f.click('创建JSON')
 expect(state.reads).not.toContain('data.json')
 expect(f.wrapper.findComponent(FieldJson).exists()).toBe(false)
 expect(f.wrapper.text()).toContain('正文和目录已保存，但目录回读失败')
 expect(state.http.saves).toHaveLength(1)
 expect(state.uploads).toHaveLength(1)
})

it.each(['','  \n\t'])('distinguishes blank stored JSON from an empty object and array (%j)',async raw=>{
 state.files.set('data.json',raw)
 const f=await open()
 await f.choose()
 expect(f.wrapper.text()).toContain('JSON 文件正文为空')
 expect(f.wrapper.findComponent(FieldJson).exists()).toBe(false)
 expect(f.wrapper.findAll('button').find(button=>button.text()==='保存内容')?.attributes('disabled')).toBeDefined()
 for(const valid of ['{}','[]']){
  await f.click('关闭')
  state.files.set('data.json',valid)
  await f.choose()
  expect(documentValue(f.wrapper)).toStrictEqual(JSON.parse(valid))
 }
 expect(state.uploads).toEqual([])
 expect(state.http.saves).toEqual([])
})

it.each(['replaced','missing','redirected','import'] as const)('rechecks the original uploaded JSON before retrying registration (%s)',async mode=>{
 const f=await open()
 state.http.rejectNextSave=true
 if(mode==='import'){
  pickJson('订单.json','[false,0,null]')
  await f.click('导入JSON')
 }else{
  await f.click('新增')
  await setNewName(f.wrapper,'原目录')
  await f.click('创建JSON')
 }
 expect(f.wrapper.text()).toContain('Rejected before write')
 expect(state.uploads).toHaveLength(1)
 const file=state.uploads[0]!,id=file.slice(0,-5),text=state.files.get(file)!
 const catalog=f.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(SCENE)!.getView('Base_JsonData')!
 if(mode==='missing')state.files.delete(file)
 else if(mode==='redirected')catalog.updateEditingValue(id,'path','/NewApp/data.json')
 else state.files.set(file,'{"other":true}')
 await f.click('继续保存目录')
 expect(state.http.saves).toEqual([])
 expect(state.uploads).toEqual([file])
 expect(state.dirty[0]?.isDirty).toBe(true)
 expect(f.wrapper.text()).toContain('暂不能登记')
 if(mode==='redirected')catalog.updateEditingValue(id,'path','')
 state.files.set(file,text)
 await f.click('继续保存目录')
 expect(state.http.saves).toHaveLength(1)
 expect(state.http.saves[0]?.added[0]?.['rowid']).toBe(id)
 expect(state.uploads).toEqual([file])
 expect(state.dirty[0]?.isDirty).toBe(false)
})

it.each(['name','description','stable'])('JSON 新增只提交点击时的目录输入 %s',async field=>{
 const f=await open()
 await f.click('新增')
 await setNewName(f.wrapper,'原登记')
 const ds=f.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(SCENE)!
 const catalog=ds.getView('Base_JsonData')!
 const release=ds.setSaveCompletionHandler(()=>{
  if(field!=='stable')catalog.updateEditingValue(state.uploads[0]!.slice(0,-5),field,'后改草稿')
 })
 await f.click('创建JSON')
 release()
 const id=state.uploads[0]!.slice(0,-5)
 expect(state.http.saves).toHaveLength(field==='stable'?1:0)
 if(field!=='stable'){
  expect(catalog.getEditingRow(id)?.[field]).toBe('后改草稿')
  await f.click('继续保存目录')
  expect(state.http.saves).toHaveLength(1)
  expect(state.http.saves[0]?.added[0]?.[field]).toBe('后改草稿')
 }
 expect(state.uploads).toHaveLength(1)
})

it('refuses a replaced JSON between upload confirmation and the first catalog insert',async()=>{
 const f=await open()
 await f.click('新增')
 await setNewName(f.wrapper,'原登记')
 const ds=f.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(SCENE)!
 const release=ds.setSaveCompletionHandler(()=>{
  state.files.set(state.uploads[0]!,'{"replaced":true}')
 })
 await f.click('创建JSON')
 release()
 expect(f.wrapper.text()).toContain('原文件正文已变化')
 expect(state.http.saves).toEqual([])
 expect(state.uploads).toHaveLength(1)
 expect(state.dirty[0]?.isDirty).toBe(true)
})

it('verifies only the pending catalog request for a previously uploaded JSON import',async()=>{
 const f=await open()
 pickJson('原登记.json','[false,0,null]')
 state.http.failAfterWrite=true
 await f.click('导入JSON')
 expect(f.wrapper.text()).toContain('核验目录保存结果')
 const reads=state.reads.length
 await f.click('核验目录保存结果')
 expect(state.reads).toHaveLength(reads)
 expect(state.uploads).toHaveLength(1)
 expect(state.http.saves).toHaveLength(1)
 expect(state.dirty[0]?.isDirty).toBe(false)
})

it('preserves a damaged registered import on independent reopen until explicit repair and save',async()=>{
 const author=await open()
 const raw='[false,0,null,{"items":[]}]'
 pickJson('原始单据.json',raw)
 await author.click('导入JSON')
 const key=state.http.saves[0]?.added[0]?.['rowid']
 if(typeof key!=='string'||!key)throw new Error('missing original registration')
 const file=`${key}.json`
 expect(state.uploads).toEqual([file])
 expect(state.files.get(file)).toBe(raw)
 await author.router.push('/other')
 state.files.set(file,'{"unfinished":')
 const reader=await open()
 const catalog=reader.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(SCENE)!.getView('Base_JsonData')!
 const index=catalog.rows.findIndex(row=>catalog.getPkKey(row)===key)
 expect(index).toBeGreaterThanOrEqual(0)
 await reader.choose(index)
 expect(state.reads.at(-1)).toBe(file)
 const tree=reader.wrapper.getComponent(JsonTreeEditor)
 expect(tree.props('modelValue')).toBe('{"unfinished":')
 expect(tree.text()).toContain('应用修复')
 const {ElInput}=await import('element-plus')
 const repair=tree.findAllComponents(ElInput).find(input=>input.props('type')==='textarea')!
 repair.vm.$emit('update:modelValue',raw)
 await flushPromises()
 await reader.click('应用修复')
 expect(documentValue(reader.wrapper)).toStrictEqual(JSON.parse(raw))
 expect(state.files.get(file)).toBe('{"unfinished":')
 expect(state.uploads).toEqual([file])
 await reader.click('保存内容')
 expect(JSON.parse(state.files.get(file)!)).toStrictEqual(JSON.parse(raw))
 await reader.click('关闭')
 await reader.choose(index)
 expect(documentValue(reader.wrapper)).toStrictEqual(JSON.parse(raw))
 expect(state.uploads).toEqual([file,file])
 expect(state.http.saves).toHaveLength(1)
})

it('distinguishes a damaged upload from a changed document before retrying the original registration',async()=>{
 const f=await open()
 state.http.rejectNextSave=true
 pickJson('原件.json','[null,0,false]')
 await f.click('导入JSON')
 const file=state.uploads[0]!
 state.files.set(file,'{"unfinished":')
 await f.click('继续保存目录')
 expect(f.wrapper.text()).toContain('JSON 文件正文格式无效')
 expect(state.http.saves).toEqual([])
 state.files.set(file,'[null,0,false]')
 await f.click('继续保存目录')
 expect(state.http.saves).toHaveLength(1)
 expect(state.uploads).toEqual([file])
})

it('keeps the confirmed JSON text when both the live row and file change before registration retry',async()=>{
 const f=await open()
 await f.click('新增')
 await setNewName(f.wrapper,'原目录')
 state.http.rejectNextSave=true
 await f.click('创建JSON')
 expect(f.wrapper.text()).toContain('Rejected before write')
 const file=state.uploads[0]!,id=file.slice(0,-5),original=state.files.get(file)!
 const ds=f.wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(SCENE)!
 const row=ds.getTable('JsonDocumentFile')!.getView(`document-${id}`)!.rows[0]!
 expect(row['content']).toBe(original)
 row['content']='{"other":true}'
 state.files.set(file,'{"other":true}')
 await f.click('继续保存目录')
 expect(state.http.saves).toEqual([])
 expect(f.wrapper.text()).toContain('暂不能登记')
 row['content']=original
 state.files.set(file,original)
 await f.click('继续保存目录')
 expect(state.http.saves).toHaveLength(1)
 expect(state.http.saves[0]?.added[0]?.['rowid']).toBe(id)
 expect(state.uploads).toEqual([file])
})
