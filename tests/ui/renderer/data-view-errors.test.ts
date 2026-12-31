import {afterEach,describe,expect,it,vi} from 'vitest'
import {flushPromises,mount,type VueWrapper} from '@vue/test-utils'
import {defineComponent,effectScope,h,onBeforeUnmount,shallowRef} from 'vue'
import ElementPlus,{ElTable,ElTableColumn} from 'element-plus'
import {DataSet,DataSpaceQueryContext,DataSpaceQueryTable,RequestState, type DataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {PAGE_RUNTIME,RendererList,RendererTable,RendererTree,RendererVirtualCard,Spark,useSparkComponent} from '@spark-appworks/spark-component'
import {useDataViewState} from '../../../packages/spark-component/src/components/containers/data-views/view-runtime-state'
import DataViewMetaBar from '../../../packages/spark-component/src/components/containers/data-views/DataViewMetaBar.vue'

const wrappers:VueWrapper[]=[]
afterEach(()=>wrappers.splice(0).forEach(wrapper=>wrapper.unmount()))

it('shows an expired query once without presenting fallback counts or loaded state',async()=>{
 const wrapper=mount(DataViewMetaBar,{props:{queryUnavailable:true,loadingError:Error('Original query expired'),requestState:RequestState.Loaded,total:0}});wrappers.push(wrapper)
 expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
 expect(wrapper.text()).toBe('Original query expired')
 expect(wrapper.find('[data-testid="data-view-meta"]').exists()).toBe(false)
 await wrapper.setProps({queryUnavailable:false,loadingError:null,countReported:false})
 expect(wrapper.find('[role="alert"]').exists()).toBe(false)
 expect(wrapper.text()).toContain('未报告总数')
})

it('does not clear the original selection or draft when an unavailable table emits empty selection',async()=>{
 const ds=DataSet.fromJson({scenarioId:'EXPIRED',tables:{Records:{resourceType:'static-data',columns:[{name:'id',type:'string',isPrimaryKey:true},{name:'name',type:'string'}],views:{default:{rows:[{id:'a',name:'original'}]}}}}})
 const view=ds.getView('Records')!,row=view.rows[0]!
 view.setCurrentRow(row);view.setSelectedRows([row]);view.updateEditingValue('a','name','draft')
 const reported=vi.spyOn(view,'countReported','get').mockReturnValue(true)
 const runtime=new PageRuntime({pageId:'expired-table',scenarioIds:['EXPIRED'],loadScenario:async()=>ds});await runtime.load()
 const Host=defineComponent({setup(){useSparkComponent({type:'expired-table-host'}).sparkProvide(PAGE_RUNTIME,runtime);onBeforeUnmount(()=>runtime.dispose());return()=>h(RendererTable,{dataViewKey:'EXPIRED@Records@default' as DataViewKey,autoColumns:false,showPagination:false})}})
 const components={'el-table':ElTable,'el-table-column':ElTableColumn}
 const wrapper=mount(Host,{global:{plugins:[ElementPlus,Spark.createPlugin()],components,stubs:components}});wrappers.push(wrapper);await flushPromises()
 reported.mockImplementation(()=>{throw Error('Original query expired')});view.events.emit('requestStateChanged',RequestState.Loaded);await flushPromises()
 const table=wrapper.getComponent({name:'ElTable'})
 table.vm.$emit('selection-change',[]);table.vm.$emit('current-change',null);await flushPromises()
 expect(view.selectedRows.map(item=>item['id'])).toEqual(['a'])
 expect(view.currentRow?.['id']).toBe('a');expect(view.getEditingRow('a')?.['name']).toBe('draft')
 expect(wrapper.findAll('[data-view-error]')).toHaveLength(1)
 reported.mockRestore()
})

it.each(['list', 'table', 'card'])('withdraws previously loaded %s rows and actions until a successful retry', async kind => {
 const ds = DataSet.fromJson({scenarioId:'ORDERS',tables:{Orders:{modelBinding:{modelId:'M',modelName:'Orders'},
  columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{autoLoad:false}}}}})
 const view = ds.getView('Orders')
 if (!view) throw Error('缺少工单视图')
 let result = 'first'
 let release: () => void = () => {throw Error('尚未重试')}
 const pending = new Promise<void>(resolve => {release = resolve})
 const query = vi.fn(async () => {
  if (result === 'retry') await pending
  if (result === 'failed') throw Error('工单无法读取')
  const table = new DataSpaceQueryTable({scenarioId:'ORDERS',metaName:'Orders'})
  return new DataSpaceQueryContext({identity:table.identity,scope:'orders',readScope:()=> 'orders',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Items:[{id:result}],Count:1}}})})
 })
 view.bindQueryExecutor({executeQuery:query})
 const runtime = new PageRuntime({pageId:'orders',scenarioIds:['ORDERS'],loadScenario:async()=>ds})
 await runtime.load()
 await view.refresh()
 const Host = defineComponent({setup() {
  useSparkComponent({type:'orders-host'}).sparkProvide(PAGE_RUNTIME,runtime)
  onBeforeUnmount(()=>runtime.dispose())
  return () => kind === 'list'
   ? h(RendererList,{dataViewKey:'ORDERS@Orders@default',emptyText:'没有工单'}, {default:()=>h('button','办理')})
   : kind === 'card' ? h(RendererVirtualCard,{dataViewKey:'ORDERS@Orders@default'}, {default:()=>h('button','办理')})
    : h(RendererTable,{dataViewKey:'ORDERS@Orders@default',autoColumns:false,showRowIndex:true})
 }})
 const components = {'el-table':ElTable,'el-table-column':ElTableColumn}
 const wrapper = mount(Host,{global:{plugins:[ElementPlus,Spark.createPlugin()],components,stubs:components}})
 wrappers.push(wrapper)
 const rows = () => wrapper.findAll(kind === 'list' ? '.renderer-list-item-body button' : kind === 'card' ? '.renderer-virtual-card-item button' : '.el-table__row')
 await vi.waitFor(()=>expect(rows()).toHaveLength(1))
 result = 'failed'
 await view.refresh()
 await flushPromises()
 expect(wrapper.get('[role="alert"]').text()).toContain('工单无法读取')
 expect(wrapper.text()).not.toMatch(/没有工单|暂无数据|No Data/i)
 expect(rows()).toHaveLength(0)
 result = 'retry'
 const retry = view.refresh()
 try {
  await vi.waitFor(()=>expect(query).toHaveBeenCalledTimes(3))
  await flushPromises()
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="data-view-meta"]').exists()).toBe(false)
  expect(wrapper.text()).not.toMatch(/没有工单|暂无数据|No Data/i)
  expect(rows()).toHaveLength(0)
 } finally {release(); await retry}
 await flushPromises()
 await vi.waitFor(()=>expect(rows()).toHaveLength(1))
 expect(wrapper.find('[role="alert"]').exists()).toBe(false)
 expect(view.rows[0]?.['id']).toBe('retry')
 expect(query).toHaveBeenCalledTimes(3)
})

describe('data errors without diagnostic metadata',()=>{
 it('shows a failed native DataView query in the bound standard table without enabling operations or showing metadata',async()=>{
  const dataSet=DataSet.fromJson({scenarioId:'ERRORS',tables:{Records:{modelBinding:{modelId:'records-model',modelName:'Records'},columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{}}}}})
  const view=dataSet.getView('Records')!,message='权限不足，当前用户未获得资源 Base_JsonData 的查询权限'
  view.bindQueryExecutor({executeQuery:async()=>{throw new Error(message)}})
  await view.refresh();expect(view.requestState).toBe(RequestState.Failed)
  const runtime=new PageRuntime({pageId:'error-table',scenarioIds:['ERRORS'],loadScenario:async()=>dataSet});await runtime.load()
  const Host=defineComponent({setup(){useSparkComponent({type:'error-table-host'}).sparkProvide(PAGE_RUNTIME,runtime);onBeforeUnmount(()=>runtime.dispose());return()=>h(RendererTable,{dataViewKey:'ERRORS@Records@default' as DataViewKey,autoColumns:false,showPagination:false,showDataViewMeta:false})}})
  const components={'el-table':ElTable,'el-table-column':ElTableColumn}
 const wrapper=mount(Host,{global:{plugins:[ElementPlus,Spark.createPlugin()],components,stubs:components}});wrappers.push(wrapper);await flushPromises()
  expect(wrapper.get('[role="alert"]').text()).toBe(message)
  expect(wrapper.find('[data-testid="data-view-meta"]').exists()).toBe(false)
  expect(view.rows).toEqual([]);expect(view.addActionState()).not.toBe('enabled')
 })

 it.each(['loadingError','mutatingError'] as const)('keeps %s visible once across metadata toggles and removes it on recovery',async field=>{
  const wrapper=mount(DataViewMetaBar,{props:{queryUnavailable:false,showDataViewMeta:false,[field]:new Error('正式数据操作失败')}});wrappers.push(wrapper)
  expect(wrapper.get('[role="alert"]').text()).toBe('正式数据操作失败')
  expect(wrapper.find('[data-testid="data-view-meta"]').exists()).toBe(false)
  await wrapper.setProps({showDataViewMeta:true})
  expect(wrapper.text().match(/正式数据操作失败/g)).toHaveLength(1)
  await wrapper.setProps({showDataViewMeta:false,[field]:null})
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
 })
})


it.each([0, 3])('does not present fallback total %s as a reported count in the shared metadata bar', async total => {
 const wrapper=mount(DataViewMetaBar,{props:{queryUnavailable:false,total,countReported:false,requestState:RequestState.Loaded}});wrappers.push(wrapper)
 expect(wrapper.text()).toContain('未报告总数')
 expect(wrapper.text()).not.toContain(`总数 ${total}`)
 await wrapper.setProps({countReported:true})
 expect(wrapper.text()).toContain(`总数 ${total}`)
 expect(wrapper.text()).not.toContain('未报告总数')
 await wrapper.setProps({countReported:false})
 expect(wrapper.text()).toContain('未报告总数')
})


it('keeps undeclared count capability distinct from an explicitly unknown count', async () => {
 const wrapper=mount(DataViewMetaBar,{props:{queryUnavailable:false,total:7}});wrappers.push(wrapper)
 expect(wrapper.text()).toContain('总数 7')
 expect(wrapper.text()).not.toContain('未报告总数')
 await wrapper.setProps({countReported:false})
 expect(wrapper.text()).toContain('未报告总数')
 await wrapper.setProps({countReported:undefined})
 expect(wrapper.text()).toContain('总数 7')
})

it('bridges the original count capability across request updates and view rebinding without coercion', () => {
 const ds=DataSet.fromJson({scenarioId:'COUNTS',tables:{Records:{resourceType:'static-data',columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{rows:[{id:'a'}]},other:{rows:[]}}}}})
 const view=ds.getView('Records')!,other=ds.getView('Records','other')!,binding=shallowRef(view),scope=effectScope()
 const reported=vi.spyOn(view,'countReported','get').mockReturnValue(false)
 const state=scope.run(()=>useDataViewState(binding))!
 try {
  expect(state.countReported.value).toBe(false)
  reported.mockReturnValue(true);view.events.emit('requestStateChanged',RequestState.Loaded)
  expect(state.countReported.value).toBe(true)
  reported.mockReturnValue(false);view.events.emit('rowsChanged')
  expect(state.countReported.value).toBe(false)
  binding.value=other
  expect(state.countReported.value).toBeUndefined()
  binding.value=view
  expect(state.countReported.value).toBe(false)
 } finally {scope.stop();ds.destroy()}
})

it('withdraws stale summaries on read failure and restores the actual page independently of save errors', async () => {
 const wrapper=mount(DataViewMetaBar,{props:{queryUnavailable:false,requestState:RequestState.Failed,
  total:0,aggregateResult:{amount:42},selectedRows:[{id:'K'}],page:3,pageSize:10}})
 wrappers.push(wrapper)
 expect(wrapper.text()).toBe('读取失败')
 await wrapper.setProps({requestState:RequestState.Loaded,loadingError:Error('无权读取'),mutatingError:Error('保存失败')})
 expect(wrapper.text()).toContain('无权读取')
 expect(wrapper.text()).toContain('保存失败')
 expect(wrapper.find('[data-testid="data-view-meta"]').exists()).toBe(false)
 await wrapper.setProps({loadingError:null,countReported:false,selectedRows:[],aggregateResult:{}})
 expect(wrapper.text()).toContain('保存失败')
 expect(wrapper.text()).toContain('未报告总数')
 expect(wrapper.text()).toContain('第 3 页 / 10 条')
 await wrapper.setProps({paginated:false,mutatingError:null,countReported:true})
 expect(wrapper.text()).not.toContain('第 3 页')
 expect(wrapper.text()).toContain('总数 0')
 expect(wrapper.find('[role="alert"]').exists()).toBe(false)
})

it.each(['list','table','card','tree','tree-with-data'])('distinguishes denied, partial and confirmed empty reads in the %s',async kind=>{
 const ds=DataSet.fromJson({scenarioId:'ORDERS',tables:{Orders:{modelBinding:{modelId:'M',modelName:'Orders'},
  columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{autoLoad:false}}}}})
 const view=ds.getView('Orders')!
 let result='denied'
 view.bindQueryExecutor({executeQuery:async()=>{
  if(result==='denied')throw Error('无权读取工单')
  const table=new DataSpaceQueryTable({scenarioId:'ORDERS',metaName:'Orders'})
  return new DataSpaceQueryContext({identity:table.identity,scope:'orders',readScope:()=> 'orders',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Items:[],Count:result==='partial'?3:0}}})})
 }})
 const runtime=new PageRuntime({pageId:'orders',scenarioIds:['ORDERS'],loadScenario:async()=>ds})
 await runtime.load()
 const props={dataViewKey:'ORDERS@Orders@default' as DataViewKey,showDataViewMeta:false}
 const Host=defineComponent({setup(){
  useSparkComponent({type:'orders-host'}).sparkProvide(PAGE_RUNTIME,runtime)
  onBeforeUnmount(()=>runtime.dispose())
  return()=>kind==='list'?h(RendererList,{...props,emptyText:'没有工单'})
   :kind==='card'?h(RendererVirtualCard,{...props,emptyText:'没有工单'})
   :kind==='tree'||kind==='tree-with-data'?h(RendererTree,{...props,treeProps:{emptyText:'没有工单',
     ...(kind==='tree-with-data'?{data:[{id:'K',label:'旁路工单'}]}:{})}})
    :h(RendererTable,{...props,autoColumns:false,showRowIndex:true})
 }})
 await view.refresh()
 const components={'el-table':ElTable,'el-table-column':ElTableColumn}
 const wrapper=mount(Host,{global:{plugins:[ElementPlus,Spark.createPlugin()],components,stubs:components}})
 wrappers.push(wrapper)
 await flushPromises()
 if(kind==='table')await vi.waitFor(()=>expect(wrapper.find('.el-table').exists()).toBe(true))
 expect(wrapper.get('[role="alert"]').text()).toContain('无权读取工单')
 expect(wrapper.text()).not.toContain('旁路工单')
 expect(wrapper.text()).not.toContain('停稳后填充')
 expect(wrapper.text()).not.toMatch(/没有工单|暂无数据|No Data/i)
 result='partial'
 await view.refresh()
 await flushPromises()
 expect(wrapper.find('[role="alert"]').exists()).toBe(false)
 await vi.waitFor(()=>expect(wrapper.text()).toContain('当前页没有记录'))
 expect(wrapper.text()).not.toMatch(/没有工单|暂无数据|No Data/i)
 result='empty'
 await view.refresh()
 await flushPromises()
 if(kind==='table')expect(wrapper.get('.el-table__empty-text').text()).toMatch(/暂无数据|No Data/i)
 else expect(wrapper.text()).toContain('没有工单')
 expect(wrapper.text()).not.toContain('当前页没有记录')
})
