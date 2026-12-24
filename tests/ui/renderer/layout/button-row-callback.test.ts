import {afterEach,expect,it,vi} from 'vitest'
import {mount,flushPromises,config} from '@vue/test-utils'
import {defineComponent,h,KeepAlive,ref,shallowReactive,shallowRef} from 'vue'
import ElementPlus from 'element-plus'
import {DataSet,type DataRow, type DataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {createTestPageService} from '../../../support/helpers/page-service-host'
import {RendererButton,Spark,PAGE_SERVICE,PAGE_HOST_COMMAND,PAGE_RUNTIME,PAGE_RUNTIME_SERVICES,DATA_SOURCE,DATA_ROW,useSparkComponent} from '@spark-appworks/spark-component'
import {syncReactiveRow} from '../../../../packages/spark-component/src/components/containers/support/scope/row-mirror-sync'
import RendererHostScope from '../../../../packages/spark-component/src/components/containers/support/scope/RendererHostScope.vue'

const originalStubs=config.global.stubs,cleanups:(()=>void)[]=[]
afterEach(()=>{cleanups.splice(0).reverse().forEach(fn=>fn());config.global.stubs=originalStubs})
function useRealButton(){
 const stubs={...config.global.stubs};delete stubs['el-button'];config.global.stubs=stubs
}
async function fixture(options:{keyless?:boolean;explicit?:boolean;local?:boolean;empty?:boolean;nested?:boolean;state?:'disabled'|'loading'}={}){
 useRealButton()
 const ds=DataSet.fromJson({scenarioId:'SCENE',tables:{Rows:{modelBinding:{modelId:'MODEL',modelName:'Rows'},columns:[{name:'id',type:'string',isPrimaryKey:true},{name:'name',type:'string'}],views:{default:{autoLoad:false,rows:[{id:'A',name:'first'},{id:'B',name:'second'}]},other:{autoLoad:false,rows:[{id:'B',name:'other'}]}}}}})
 const view=ds.getView('Rows')!,other=ds.getView('Rows','other')!
 const nativeRow=view.rows[0]!
 if(options.keyless)view.primaryKey=''
 if(options.nested)view.replaceRows([{id:'PARENT',name:'parent',children:[nativeRow]}])
 view.setCurrentRow(nativeRow);other.setCurrentRow(other.rows[0]!)
 if(options.empty){view.rows.splice(0);view.setCurrentRow(null)}
 const mirror=shallowReactive<DataRow>({});syncReactiveRow(mirror,options.empty?null:nativeRow,options.local?{}:{sourceRow:options.empty?null:nativeRow})
 const itemRow=shallowRef(options.local?mirror:options.empty?undefined:nativeRow)
 const runtime=new PageRuntime({pageId:'callback',scenarioIds:['SCENE'],loadScenario:async()=>ds});await runtime.load()
 const active=ref(true),click=vi.fn(),handler=ref(click),warn=vi.fn(),Host=defineComponent({setup(){
  const {sparkProvide}=useSparkComponent({type:'callback-host'})
  sparkProvide(PAGE_RUNTIME,runtime);if(!options.local)sparkProvide(DATA_SOURCE,view);sparkProvide(DATA_ROW,mirror)
  sparkProvide(PAGE_RUNTIME_SERVICES,{logger:{debug:vi.fn(),info:vi.fn(),warn,error:vi.fn()}})
  const button=()=>h(RendererButton,{label:'Run',onClick:handler.value,...(options.state?{[options.state]:true}:{}),...(options.explicit?{dataViewKey:'SCENE@Rows@other' as DataViewKey}:{})})
  return()=>h(KeepAlive,null,()=>active.value?(options.empty?button():h(RendererHostScope,{row:itemRow.value,rowItem:true},button)):null)
 }})
 const wrapper=mount(Host,{global:{plugins:[ElementPlus,Spark.createPlugin()]}});cleanups.push(()=>runtime.dispose(),()=>wrapper.unmount());await flushPromises()
 return{runtime,active,wrapper,view,other,mirror,click,handler,warn,nativeRow,itemRow}
}
it.each([false,true])('passes the native row rather than its render mirror, keyless=%s',async keyless=>{
 const f=await fixture({keyless});await f.wrapper.get('button').trigger('click')
 expect(f.click).toHaveBeenCalledTimes(1);expect(f.click.mock.calls[0]?.[0]).toBe(f.view.rows[0]);expect(f.click.mock.calls[0]?.[0]).not.toBe(f.mirror)
})
it('rejects an old mirror after same-key rows replace its original source',async()=>{
 const f=await fixture();f.view.rows.splice(0,1,{id:'A',name:'replacement'});await flushPromises()
 await f.wrapper.get('button').trigger('click');expect(f.click).not.toHaveBeenCalled();expect(f.warn).toHaveBeenCalledTimes(1)
})
it('does not adopt an outer item or another view current row for an explicit other-view command',async()=>{
 const f=await fixture({explicit:true});await f.wrapper.get('button').trigger('click')
 expect(f.click.mock.calls[0]?.[0]).toBeInstanceOf(MouseEvent)
 expect(f.click.mock.calls[0]?.[0]).not.toBe(f.other.rows[0])
})
it('keeps local row callbacks without a bound DataView',async()=>{
 const f=await fixture({local:true});await f.wrapper.get('button').trigger('click')
 expect(f.click.mock.calls[0]?.[0]).toBe(f.mirror)
})
it('does not mistake an empty layout context for a stale formal row',async()=>{
 const f=await fixture({empty:true});await f.wrapper.get('button').trigger('click')
 expect(f.click).toHaveBeenCalledTimes(1);expect(f.click.mock.calls[0]?.[0]).toBeInstanceOf(MouseEvent);expect(f.warn).not.toHaveBeenCalled()
})
it('resolves an original nested row without treating another same-key object as the item',async()=>{
 const f=await fixture({nested:true});await f.wrapper.get('button').trigger('click')
 expect(f.click).toHaveBeenCalledTimes(1);expect(f.click.mock.calls[0]?.[0]).toBe(f.nativeRow)
 f.view.replaceRows([{id:'PARENT',name:'parent',children:[{...f.nativeRow}]}]);await flushPromises()
 await f.wrapper.get('button').trigger('click');expect(f.click).toHaveBeenCalledTimes(1)
})

it('rejects repeat dispatch before the next render, releases after settlement and isolates siblings',async()=>{
 const first=await fixture(),second=await fixture()
 let resume:()=>void=vi.fn()
 const pending=new Promise<void>(resolve=>{resume=resolve})
 first.click.mockReturnValueOnce(pending)
 const button=first.wrapper.getComponent({name:'ElButton'})
 const dispatch=()=>button.vm.$emit('click',new MouseEvent('click'))
 try {
  dispatch()
  dispatch()
  expect(first.click).toHaveBeenCalledTimes(1)
  await flushPromises()
  expect(button.props('loading')).toBe(true)
  expect(first.wrapper.get('button').attributes('disabled')).toBeDefined()
  dispatch()
  await second.wrapper.get('button').trigger('click')
  expect(second.click).toHaveBeenCalledTimes(1)
  expect(first.click).toHaveBeenCalledTimes(1)
 } finally {resume();await flushPromises()}
 expect(button.props('loading')).toBe(false)
 expect(first.wrapper.get('button').attributes('disabled')).toBeUndefined()
 dispatch()
 expect(first.click).toHaveBeenCalledTimes(2)
})

it('dispatches the item row independently of the cursor and a disposed sibling',async()=>{
 const retired=await fixture(),live=await fixture()
 const cursor=live.view.rows[1]!
 live.view.setCurrentRow(cursor)
 retired.runtime.dispose()
 await flushPromises()
 await live.wrapper.get('button').trigger('click')
 expect(live.view.currentRow).toBe(cursor)
 expect(live.click).toHaveBeenCalledTimes(1)
 expect(live.click.mock.calls[0]?.[0]).toBe(live.nativeRow)
 expect(retired.click).not.toHaveBeenCalled()
})

it.each([false,true])('rejects retained click listeners after page disposal, local=%s',async local=>{
 const f=await fixture({local})
 const listener:unknown=f.wrapper.getComponent({name:'ElButton'}).vm.$.vnode.props?.['onClick']
 if(typeof listener!=='function')throw Error('missing button listener')
 f.runtime.dispose()
 await listener(new MouseEvent('click'))
 expect(f.click).not.toHaveBeenCalled()
})

it.each(['live','disposed','command','roundtrip','label','late','replace'])('keeps dispatched results on the initiating button binding (%s)',async mode=>{
 useRealButton()
 let finish!:()=>void
 const pending=new Promise<void>(resolve=>{finish=resolve})
 const invoke=vi.fn(()=>pending),showMessage=vi.fn()
 const command=ref('ticket.run'),label=ref('Run')
 const runtime=new PageRuntime({pageId:'command',scenarioIds:[],loadScenario:vi.fn()})
 await runtime.load()
 const replacement=new PageRuntime({pageId:'replacement',scenarioIds:[],loadScenario:vi.fn()})
 await replacement.load()
 let providePage:(page:PageRuntime)=>void=vi.fn()
 const Host=defineComponent({setup(){
  const {sparkProvide}=useSparkComponent({type:'command-host'})
  providePage=page=>sparkProvide(PAGE_RUNTIME,page)
  if(mode!=='late')providePage(runtime)
  sparkProvide(PAGE_SERVICE,{...createTestPageService(),showMessage})
  sparkProvide(PAGE_HOST_COMMAND,invoke)
  return()=>h(RendererButton,{label:label.value,action:'host-command',command:command.value,successMessage:'完成'})
 }})
 const wrapper=mount(Host,{global:{plugins:[ElementPlus,Spark.createPlugin()]}})
 try {
  if(mode==='late')providePage(runtime)
  const button=wrapper.getComponent({name:'ElButton'})
  const listener:unknown=button.vm.$.vnode.props?.['onClick']
  if(typeof listener!=='function')throw Error('missing command listener')
  button.vm.$emit('click',new MouseEvent('click'))
  await flushPromises()
  expect(invoke).toHaveBeenCalledTimes(1)
  const rebound=mode==='command'||mode==='roundtrip'
  if(mode==='disposed')runtime.dispose()
  if(mode==='replace'){providePage(replacement);label.value='Replacement'}
  if(mode==='label')label.value='Running'
  if(rebound){
   command.value='ticket.close'
   await flushPromises()
   if(mode==='roundtrip')command.value='ticket.run'
  }
  await flushPromises()
  finish()
  await flushPromises()
  expect(showMessage).toHaveBeenCalledTimes(rebound||mode==='disposed'||mode==='replace'?0:1)
  if(rebound||mode==='disposed'||mode==='replace'){
   await listener(new MouseEvent('click'))
   expect(invoke).toHaveBeenCalledTimes(1)
  }
  if(rebound||mode==='replace'){
   await wrapper.get('button').trigger('click')
   await flushPromises()
   expect(invoke).toHaveBeenCalledTimes(2)
   expect(invoke).toHaveBeenLastCalledWith(command.value,undefined)
   expect(showMessage).toHaveBeenCalledOnce()
  }
 } finally {finish();wrapper.unmount();runtime.dispose();replacement.dispose()}
})

it('ignores callbacks from a deactivated button even after reactivation',async()=>{
 const f=await fixture()
 const stale:unknown=f.wrapper.getComponent({name:'ElButton'}).vm.$.vnode.props?.['onClick']
 if(typeof stale!=='function')throw Error('missing button listener')
 f.active.value=false;await flushPromises()
 await stale(new MouseEvent('click'))
 expect(f.click).not.toHaveBeenCalled()
 f.active.value=true;await flushPromises()
 await stale(new MouseEvent('click'))
 expect(f.click).not.toHaveBeenCalled()
 await f.wrapper.get('button').trigger('click')
 expect(f.click).toHaveBeenCalledTimes(1)
})

it.each(['disabled','loading'] as const)('checks %s even on direct component dispatch',async state=>{
 const f=await fixture({state})
 f.wrapper.getComponent({name:'ElButton'}).vm.$emit('click',new MouseEvent('click'))
 await flushPromises()
 expect(f.click).not.toHaveBeenCalled()
})

it.each([false,true])('retires retained custom listeners when the row handler changes, roundtrip=%s',async roundtrip=>{
 const f=await fixture(),replacement=vi.fn()
 const stale:unknown=f.wrapper.getComponent({name:'ElButton'}).vm.$.vnode.props?.['onClick']
 if(typeof stale!=='function')throw Error('missing listener')
 f.handler.value=replacement
 await flushPromises()
 if(roundtrip){f.handler.value=f.click;await flushPromises()}
 await stale(new MouseEvent('click'))
 expect(f.click).not.toHaveBeenCalled()
 expect(replacement).not.toHaveBeenCalled()
 await f.wrapper.get('button').trigger('click')
 expect(f.handler.value).toHaveBeenCalledExactlyOnceWith(f.nativeRow,expect.any(MouseEvent))
})

it.each(['switch','roundtrip','same-key'])('retires a listener when its row host is reused (%s)', async mode => {
 const f = await fixture()
 const old: unknown = f.wrapper.getComponent({name:'ElButton'}).vm.$.vnode.props?.['onClick']
 if (typeof old !== 'function') throw Error('missing listener')
 if (mode === 'same-key') f.view.replaceRows([{...f.nativeRow}])
 f.itemRow.value = f.view.rows[mode === 'same-key' ? 0 : 1]!
 await flushPromises()
 if (mode === 'roundtrip') { f.itemRow.value = f.nativeRow; await flushPromises() }
 await old(new MouseEvent('click'))
 expect(f.click).not.toHaveBeenCalled()
 await f.wrapper.get('button').trigger('click')
 expect(f.click).toHaveBeenCalledExactlyOnceWith(f.itemRow.value, expect.any(MouseEvent))
})

it.each(['switch','roundtrip','cursor','removed'])('keeps command feedback with its issuing row (%s)', async mode => {
 useRealButton()
 const ds = DataSet.fromJson({scenarioId:'SCENE', tables:{Rows:{resourceType:'static-data',
  columns:[{name:'id',type:'string',isPrimaryKey:true}], views:{default:{rows:[{id:'A'},{id:'B'}]}}}}})
 const runtime = new PageRuntime({pageId:'row-command',scenarioIds:['SCENE'],loadScenario:async()=>ds})
 await runtime.load()
 const view = ds.getView('Rows')!, item = shallowRef(view.rows[0]!)
 view.setCurrentRow(item.value)
 let finish!: () => void
 const pending = new Promise<void>(resolve => {finish = resolve})
 const invoke = vi.fn(() => pending), showMessage = vi.fn()
 const Host = defineComponent({setup(){
  const {sparkProvide} = useSparkComponent({type:'row-command-host'})
  sparkProvide(PAGE_RUNTIME,runtime)
  sparkProvide(DATA_SOURCE,view)
  sparkProvide(PAGE_SERVICE,{...createTestPageService(),showMessage})
  sparkProvide(PAGE_HOST_COMMAND,invoke)
  return () => h(RendererHostScope,{row:item.value,rowItem:true}, () =>
   h(RendererButton,{action:'host-command',command:'ticket.run',successMessage:'完成'}))
 }})
 const wrapper = mount(Host,{global:{plugins:[ElementPlus,Spark.createPlugin()]}})
 cleanups.push(()=>runtime.dispose(),()=>wrapper.unmount())
 await wrapper.get('button').trigger('click')
 await flushPromises()
 expect(invoke).toHaveBeenCalledTimes(1)
 if (mode === 'cursor') view.setCurrentRow(view.rows[1]!)
 else if (mode === 'removed') view.replaceRows([{id:'A'}, {id:'B'}])
 else item.value = view.rows[1]!
 await flushPromises()
 if (mode === 'roundtrip') {item.value = view.rows[0]!; await flushPromises()}
 finish()
 await flushPromises()
 expect(showMessage).toHaveBeenCalledTimes(mode === 'cursor' ? 1 : 0)
 if (mode === 'removed') {
  await wrapper.get('button').trigger('click')
  await flushPromises()
  expect(invoke).toHaveBeenCalledTimes(1)
  item.value = view.rows[0]!
  await flushPromises()
 }
 expect(invoke).toHaveBeenCalledTimes(1)
 await wrapper.get('button').trigger('click')
 await flushPromises()
 expect(invoke).toHaveBeenCalledTimes(2)
 expect(showMessage).toHaveBeenCalledTimes(mode === 'cursor' ? 2 : 1)
})
