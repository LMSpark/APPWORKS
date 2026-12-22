import {resolve} from 'node:path'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import {PAGE_RUNTIME, useSparkComponent} from '@spark-appworks/spark-component'
import {describe, expect, it, vi} from 'vitest'
import {flushPromises, mount, config, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import ElementPlus from 'element-plus'
import {FieldText, FieldJson, FieldNumber, FieldCheckbox, FieldValueFunction, FilterValueFunctionDialog, RendererButton, RendererDialog, RendererTable, RendererGraph, RendererFilterExpression, Spark} from '@spark-appworks/spark-component'
import {DataSet, DataViewFilter, DataViewFilterCodec} from '@spark-appworks/spark-data'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {LowcodeApiError} from '@/platform-adapters/api'
import {WorkflowConnectorCondition} from '@/platform-adapters/resources/structured-config/workflow-definition/connector-condition'
import WorkflowExecutionPanel from '@/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-execution-panel.vue'
import WorkflowSourceEdit from '@/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-query-source-edit.vue'
import {ApiBackend} from '../../api-provider/api-provider.fixture'
import {WORKFLOW_DESIGN, workflowDesignModels, workflowDesignText} from './workflow-native-design.fixture'
import {ExecutionHttp,workflowExecutionFixture} from './trigger/workflow-execution.fixture'
import {createWorkflowDesignHarness,ExecutionBackend} from './workflow-design.fixtures'

const state=vi.hoisted(()=>({http:undefined as unknown as ApiBackend,runtime:undefined as unknown as DataSpaceRuntimeApi,dirty:[] as Array<{isDirty:boolean}>,layoutText:null as string|null,uploads:[] as string[],denyLayout:false,loseLayoutReceipt:false,scopeToken:'scope'}))
vi.mock('@spark-appworks/spark-app',async()=>{
  const {NativePageRuntimeSession}=await import('../../../../../packages/spark-app/src/router/native-page-runtime-session')
  return {NativePageRuntimeSession,useSystemPageDirtySource:(source:{isDirty:boolean})=>state.dirty.push(source)}
})
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp(){return state.http},
  lowcodeDesignFileUpload:{uploadWorkingText:async(input:{text:string})=>{state.uploads.push(input.text);state.layoutText=input.text;if(state.loseLayoutReceipt){state.loseLayoutReceipt=false;throw new Error("layout response lost")}return {}}},
  lowcodeApi:{design:{readTextFile:async()=>{if(state.denyLayout)throw new LowcodeApiError(403,'布局读取被拒绝');if(state.layoutText===null)throw new LowcodeApiError(404,'missing');return state.layoutText}},readRequestScope:()=>({token:state.scopeToken,headers:{'X-AppId':'APP','tenant-id':'A'}}),dataSpace:{get runtime(){return state.runtime},design:{readSpaceDefinition:async({dataSpaceId}:{dataSpaceId:string})=>({dataSpaceId,name:'工作流设计'}),readModelBatch:async()=>workflowDesignModels(),readRelations:async()=>[]}}},
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways:()=>({scenarioViews:{readText:async(id:string)=>id===WORKFLOW_DESIGN?workflowDesignText:null}}),
}))
const {open}=createWorkflowDesignHarness(state)
describe('workflow formal design page',()=>{
 it('binds the computed field dialog to the original row, cancels an unfinished addition without writes, and saves only after confirming the dialog',async()=>{
  config.global.stubs={...config.global.stubs,JsonTreeEditor:true}
  state.http.records['Base_WorkflowNodeDefinition']=[{rowid:'N1',workflow_id:'W1',position_type:1,node_type:'query',node_config:'M1',name:'查询',output_mapping:'[]'}]
  state.http.records['Base_WorkflowConnectors']=[];state.http.records['Base_DataModel_Field']=[]
  state.http.records['Base_DataSet']=[{rowid:'W1',Type:'workflow',inputParams:'[]'}]
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}});await flushPromises()
  await f.click('新增计算字段')
  const dialog=()=>f.wrapper.findAllComponents(RendererDialog).find(item=>item.props('title')==='新增计算字段')!
  expect(dialog().props('dataViewKey')).toBe(`${WORKFLOW_DESIGN}@Base_DataModel_Field@default`)
  expect(state.http.saves).toHaveLength(0)
  await f.click('取消字段编辑');expect(state.dirty[0]?.isDirty).toBe(false)
  await f.click('新增计算字段')
  await dialog().findAllComponents(FieldText).find(field=>field.props('field')==='Name')!.get('input').setValue('computedZero')
  await f.click('确认字段编辑');expect(state.http.saves).toHaveLength(0)
  await f.click('保存查询配置')
  expect(state.http.records['Base_DataModel_Field']).toEqual([expect.objectContaining({Name:'computedZero',FieldType:'计算字段',IsOutput:0,IsPKey:0,dataSetId:'W1',dataModelId:'M1'})])
  expect(state.dirty[0]?.isDirty).toBe(false)
  const id=state.http.records['Base_DataModel_Field']![0]?.['rowid'],writes=state.http.saves.length
  await f.click('编辑计算字段')
  const editing=()=>f.wrapper.findAllComponents(RendererDialog).find(item=>item.props('title')==='编辑计算字段')!
  await editing().findAllComponents(FieldText).find(field=>field.props('field')==='description')!.get('input').setValue('取消说明')
  await f.click('取消字段编辑');expect(state.dirty[0]?.isDirty).toBe(false);expect(state.http.saves).toHaveLength(writes)
  await f.click('编辑计算字段')
  await editing().findAllComponents(FieldText).find(field=>field.props('field')==='description')!.get('input').setValue('已修改')
  await editing().getComponent(FieldValueFunction).get('[data-function-open]').trigger('click');await flushPromises()
  editing().getComponent(FilterValueFunctionDialog).vm.$emit('confirm',{Type:'GetConstValue',Value:0});await flushPromises()
  await f.click('确认字段编辑');expect(state.http.saves).toHaveLength(writes)
  await f.click('保存查询配置')
  expect(state.http.records['Base_DataModel_Field']![0]).toMatchObject({rowid:id,description:'已修改',ValueFun:JSON.stringify({Type:'GetConstValue',Value:0})})
  await f.click('编辑计算字段')
  await editing().findAllComponents(FieldText).find(field=>field.props('field')==='Name')!.get('input').setValue('computedRenamed')
  await f.click('确认字段编辑');await f.click('保存查询配置')
  expect(state.http.records['Base_DataModel_Field']![0]).toMatchObject({rowid:id,Name:'computedRenamed'})
  expect(state.dirty[0]?.isDirty).toBe(false)
  const beforeDelete=state.http.saves.length
  await f.click('删除计算字段');expect(state.http.saves).toHaveLength(beforeDelete);expect(state.dirty[0]?.isDirty).toBe(true)
  await f.click('取消查询配置修改');expect(state.dirty[0]?.isDirty).toBe(false)
  const fieldsTable=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.includes('@Base_DataModel_Field@'))!
  await fieldsTable.get('tbody tr').trigger('click');await flushPromises()
  await f.click('删除计算字段');await f.click('保存查询配置')
  expect(state.http.records['Base_DataModel_Field']).toEqual([]);expect(state.dirty[0]?.isDirty).toBe(false)
 })
 it.each(['confirmed','withdrawn','delayed','lost','count-gap'] as const)('executes the original workflow test command (%s)',async receipt=>{
  const backend=new ExecutionHttp();backend.records=state.http.records;state.http=backend
  if(receipt==='count-gap')backend.reportedCount=3
  state.http.records['Base_WorkflowNodeDefinition']!.push({rowid:'START',workflow_id:'W1',position_type:0,node_type:'API_CALL',name:'开始',output_mapping:JSON.stringify([{rowid:'P_VALUE',pid:null,Name:'value',FieldType:'int',isParent:false},{rowid:'P_ENABLED',pid:null,Name:'enabled',FieldType:'boolean',isParent:false}])})
  state.http.records['Base_WorkflowConnectors']=[{rowid:'SN',workflow_id:'W1',sourceID:'START',targetID:'N1',params:'[]'}]
  state.runtime=new DataSpaceRuntimeApi({http:backend,readScope:()=>({token:'scope',headers:{'X-AppId':'APP'}})})
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}});await flushPromises()
  const edit=async()=>{
   const input=f.wrapper.findAllComponents(FieldJson).find(field=>field.props('field')==='input')!;expect(input.props('valuePath')).toEqual(['START'])
   await input.get('tbody tr').trigger('click');await input.get('[data-json-edit]').trigger('click');await flushPromises()
   input.getComponent(FieldNumber).getComponent({name:'ElInputNumber'}).vm.$emit('update:modelValue',0)
   input.getComponent(FieldCheckbox).getComponent({name:'ElCheckbox'}).vm.$emit('update:modelValue',false)
   await flushPromises();await input.get('[data-json-save-row]').trigger('click');await flushPromises()
  }
  await f.click('测试当前节点');expect(backend.executions).toEqual([]);await edit()
  await f.click('取消测试输入');expect(backend.executions).toEqual([]);expect(state.dirty[0]?.isDirty).toBe(false)
  await f.click('测试当前节点');await edit()
  if(receipt==='withdrawn'){
   const ds=f.wrapper.getComponent(WorkflowExecutionPanel).props('dataSet'),view=ds.getView('WorkflowExecution')
   if(!view)throw Error('Missing workflow test command')
   const id=[...view.dirtyTracking.pendingCreateIds][0]
   if(id===undefined)throw Error('Missing workflow test draft')
   const save=ds.saveChanges.bind(ds)
   const drop=vi.spyOn(ds,'saveChanges').mockImplementationOnce(options=>{
    view.discardPendingChanges([id]);return save(options)
   })
   try{
    await f.click('执行测试')
    expect(drop).toHaveBeenCalledOnce()
    expect(backend.executions).toEqual([])
    expect(document.body.textContent).toContain('原记录没有已确认的保存回执')
   }finally{drop.mockRestore()}
   await f.click('关闭测试')
   await f.click('测试当前节点');await edit()
  }
  if(receipt==='delayed'||receipt==='lost'){
   const ds=f.wrapper.getComponent(WorkflowExecutionPanel).props('dataSet'),view=ds.getView('WorkflowExecution')!
   const id=[...view.dirtyTracking.pendingCreateIds][0]
   expect(id).toBeDefined()
   const checkBlocked=async()=>{
    expect(state.dirty[0]?.isDirty).toBe(true)
    await f.router.push('/design?workflowId=W2');await f.router.push('/other')
    expect(f.router.currentRoute.value.fullPath).toBe('/design?workflowId=W1')
    expect(f.wrapper.getComponent(WorkflowExecutionPanel).props('dataSet')).toBe(ds)
    expect(view.getPkKey(view.rows[0]!)).toBe(id)
    expect(backend.executions).toHaveLength(1)
   }
   let release=()=>{}
   backend.hold=new Promise<void>(resolve=>{release=resolve});backend.loseReceipt=receipt==='lost'
   try{
    await f.click('执行测试');expect(view.mutating).toBe(true)
    await checkBlocked()
   }finally{release();await flushPromises()}
   await vi.waitFor(()=>expect(view.mutating).toBe(false))
   if(receipt==='lost'){
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(document.body.textContent).toContain('未知')
    await checkBlocked()
    return
   }
   expect(view.getPkKey(view.rows[0]!)).toBe(id)
  }else await f.click('执行测试')
  expect(backend.executions).toHaveLength(1);expect(backend.executions[0]?.data).toEqual({workflowId:'W1',nodeId:'N1',inputParams:{START:[{value:0,enabled:false}]}})
  if(receipt==='count-gap'){
   expect(document.body.textContent).toContain('结果完整性尚未核实')
   await f.click('关闭测试');await f.click('测试当前节点')
   expect(document.body.textContent).toContain('结果完整性尚未核实')
   expect(backend.executions).toHaveLength(1)
  }
  const result=f.wrapper.findAllComponents(FieldJson).find(field=>field.props('field')==='result')!
  expect(result.props('readonly')).toBe(true);expect(result.props('mode')).toBe('tree');expect(result.getComponent({name:'JsonTreeEditor'}).props('modelValue')).toContain('SUCCESS');expect(state.dirty[0]?.isDirty).toBe(false)
  if(receipt==='delayed'){
   await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/other')
   expect(backend.executions).toHaveLength(1)
  }
 })
 it('connects original graph nodes through a cancellable formal edge and saves its exact endpoints',async()=>{
  state.http.records['Base_WorkflowNodeDefinition']=[{rowid:'START',workflow_id:'W1',position_type:0,node_type:'query',name:'开始',output_mapping:'[]'},
   {rowid:'A',workflow_id:'W1',position_type:1,node_type:'query',name:'查询A',output_mapping:'[]'}]
  state.http.records['Base_WorkflowConnectors']=[]
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  const graph=f.wrapper.getComponent(RendererGraph)
  expect(new Set(graph.props('connectableKeys'))).toEqual(new Set(['START','A']))
  graph.props('onConnect')?.({source:'START',target:'A'});await flushPromises()
  expect(state.http.saves).toEqual([]);expect(state.dirty[0]?.isDirty).toBe(true)
  expect(f.text()).toContain('请先保存新连线')
  await f.click('取消连线修改');expect(state.dirty[0]?.isDirty).toBe(false)
  graph.props('onConnect')?.({source:'START',target:'A'});await flushPromises()
  state.http.records['Base_WorkflowConnectors']=[{rowid:'OTHER',workflow_id:'W1',sourceID:'START',targetID:'A'}]
  await f.click('保存连线')
  expect(f.text()).toContain('相同端点连线重复')
  expect(state.http.saves).toEqual([]);expect(state.dirty[0]?.isDirty).toBe(true)
  state.http.records['Base_WorkflowConnectors']=[]
  await f.click('保存连线')
  expect(state.http.saves.map(save=>save.table)).toEqual(['Base_WorkflowConnectors'])
  expect(state.http.records['Base_WorkflowConnectors']).toEqual([expect.objectContaining({workflow_id:'W1',sourceID:'START',targetID:'A',params:'[]'})])
 })
 it('binds query conditions and source value functions to the original views with a shared input catalog',async()=>{
  config.global.stubs={...config.global.stubs,JsonTreeEditor:true}
  state.http.records['Base_WorkflowConnectors']=[]
  Object.assign(state.http.records['Base_DataModel']![0]!,{Type:'数据库',Filter:DataViewFilterCodec.serializeStored(DataViewFilter.condition({field:'code',operator:'eq',value:0}))})
  Object.assign(state.http.records['Base_DataModel_Field']![0]!,{type:'dataModel',FieldType:'int',IsOutput:0,AsName:'',ValueFun:''})
  state.http.records['Base_WorkflowNodeDefinition']![0]!['output_mapping']=JSON.stringify([
   {rowid:'ITEMS',pid:null,Name:'items',FieldType:'Array',isParent:true},
   {rowid:'COUNT',pid:null,Name:'Count',FieldType:'int',isParent:false},
  ])
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}});await flushPromises()
  await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererFilterExpression).exists()).toBe(true))
  const filter=f.wrapper.getComponent(RendererFilterExpression),value=f.wrapper.findAllComponents(FieldValueFunction)[0]!
  expect(filter.props('dataViewKey')).toBe(`${WORKFLOW_DESIGN}@Base_DataModel@default`)
  expect(filter.props('field')).toBe('Filter');expect(filter.props('format')).toBe('spark-json')
  expect(filter.props('inputParameterDataViewKey')).toMatch(new RegExp(`^${WORKFLOW_DESIGN}@optionCatalog_`))
  expect(value.props('inputParameterDataViewKey')).toBe(filter.props('inputParameterDataViewKey'))
  expect(f.wrapper.findAllComponents(RendererButton).some(button=>button.props('label')==='保存查询配置')).toBe(true)
  expect(f.wrapper.findAllComponents(RendererButton).some(button=>button.props('label')==='保存模型说明')).toBe(false)
  expect(state.http.saves).toEqual([])
  const fieldTable=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.includes('@Base_DataModel_Field@'))!
  await fieldTable.get('tbody tr').trigger('click');await flushPromises()
  await fieldTable.get('[data-function-open]').trigger('click');await flushPromises()
  expect(f.wrapper.findAllComponents(FilterValueFunctionDialog).some(dialog=>dialog.props('modelValue'))).toBe(true)
  await f.click('取消查询配置修改')
  expect(f.wrapper.findAllComponents(FilterValueFunctionDialog).some(dialog=>dialog.props('modelValue'))).toBe(false)
  expect(state.dirty[0]?.isDirty).toBe(false)
  await filter.get('input[aria-label="数字常量"]').setValue('3');await flushPromises()
  expect(state.dirty[0]?.isDirty).toBe(true)
  await f.click('取消查询配置修改')
  expect(filter.get('input[aria-label="数字常量"]').element).toHaveProperty('value','0')
  expect(state.dirty[0]?.isDirty).toBe(false);expect(state.http.saves).toEqual([])
 })
 it.each([{operation:'add',label:'新增'},{operation:'edit',label:'编辑'},{operation:'delete',label:'删除'}])('creates and cancels a $operation operation from the original source dialog',async({operation})=>{
  state.http.records['Base_DataSet']=[{rowid:'W1',Type:'workflow',inputParams:'[]'}]
  state.http.records['View_TblList']=[{rowid:'T1',tblname:'Disposable',tbldesc:'烟测目标',dbid:'DB1',DbName:'main'}]
  state.http.records['Base_TblField']=[{rowid:'SF1',tblid:'T1',enname:'code',cnname:'编码',DataType:'varchar',IsPKey:1}]
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  const choose=async()=>{
   await f.click('选择目标表')
   await vi.waitFor(()=>expect(f.wrapper.findAllComponents(RendererTable).some(table=>String(table.props('dataViewKey')).includes('@View_TblList@'))).toBe(true))
   const table=f.wrapper.findAllComponents(RendererTable).find(table=>String(table.props('dataViewKey')).includes('@View_TblList@'))!
   await vi.waitFor(()=>expect(table.find('tbody tr').exists()).toBe(true));await table.get('tbody tr').trigger('click');await flushPromises()
   await f.click('确认来源');await vi.waitFor(()=>expect(document.body.textContent).toContain('操作目标与字段预览'))
  }
  await f.createNode(operation,'Disposable');await choose();await f.click('取消模型选择');expect(state.http.saves).toEqual([])
  await choose();await f.click('确认模型绑定');await vi.waitFor(()=>expect(state.http.saves).toHaveLength(3))
  const node=state.http.records['Base_WorkflowNodeDefinition']!.find(row=>row['name']==='Disposable')!
  expect(node).toMatchObject({workflow_id:'W1',position_type:1,node_type:operation,node_config:''})
  const outputField=state.http.records['Base_DataModel_Field']!.find(row=>row['dataModelId']===node['dataOperateModId'])!
  expect(JSON.parse(String(node['output_mapping']))).toEqual([{rowid:outputField['rowid'],pid:null,Name:'code',Description:'编码',FieldType:'varchar',isParent:false}])
  expect(state.http.records['Base_DataModel']!.find(row=>row['rowid']===node['dataOperateModId'])).toMatchObject({requestType:operation,MetaName:'Disposable'})
  expect(state.http.records['Base_DataModel_Field']!.filter(row=>row['dataModelId']===node['dataOperateModId'])).toEqual([expect.objectContaining({type:'inputParams',Name:'code',ValueFun:''})])
 })
 it.each([{kind:'query',label:'查询'},{kind:'copy',label:'迁移'}])('selects, cancels and creates a $kind source through the same runtime',async({kind})=>{
  state.http.records['Base_DataSet']=[{rowid:'W1',Type:'workflow',inputParams:'[]'}]
  state.http.records['View_TblList']=[{rowid:'T1',tblname:'Orders',tbldesc:'订单',dbid:'DB1',DbName:'main'}]
  state.http.records['Base_TblField']=[{rowid:'SF1',tblid:'T1',enname:'code',cnname:'编码',DataType:'varchar',IsPKey:1}]
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  const choose=async()=>{
   await f.click('选择模型')
   await vi.waitFor(()=>expect(f.wrapper.findAllComponents(RendererTable).some(table=>String(table.props('dataViewKey')).includes('@View_TblList@'))).toBe(true))
   const table=f.wrapper.findAllComponents(RendererTable).find(table=>String(table.props('dataViewKey')).includes('@View_TblList@'))!
   await vi.waitFor(()=>expect(table.find('tbody tr').exists()).toBe(true))
   await table.get('tbody tr').trigger('click');await flushPromises()
   await f.click('确认来源')
   await vi.waitFor(()=>expect(document.body.textContent).toContain('查询模型与字段预览'))
  }
  await f.createNode(kind,'Orders');await choose();expect(state.dirty[0]?.isDirty).toBe(true)
  await f.click('取消模型选择');expect(state.http.saves).toEqual([])
  expect(state.dirty[0]?.isDirty).toBe(true)
  await choose();await f.click('确认模型绑定')
  await vi.waitFor(()=>expect(state.http.saves).toHaveLength(3))
  expect(state.http.saves.map(save=>save.table)).toEqual(['Base_DataModel','Base_DataModel_Field','Base_WorkflowNodeDefinition'])
  const node=state.http.records['Base_WorkflowNodeDefinition']!.find(row=>row['name']==='Orders')!
  const model=state.http.records['Base_DataModel']!.find(row=>row['rowid']===node['node_config'])!
  expect(node).toMatchObject({workflow_id:'W1',node_type:kind,position_type:1})
  expect(model).toMatchObject({dataSetId:'W1',requestType:kind,MetaName:'Orders',DbId:'DB1'})
  await vi.waitFor(()=>expect(state.dirty[0]?.isDirty).toBe(false))
  expect(state.http.records['Base_WorkflowNodeDefinition']!.find(row=>row['rowid']==='N2')?.['name']).toBe('其他节点')
  await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/other')
 })
 it.each([{id:'W1',name:'当前流程',code:'WF_CURRENT'},{id:'W2',name:'其他流程',code:'WF_OTHER'}])('binds only the queried $id definition as the form current row',async target=>{
  state.http.records['Base_WorkflowDefinition']=[{rowid:'W1',name:'当前流程',workflow_key:'WF_CURRENT'},{rowid:'W2',name:'其他流程',workflow_key:'WF_OTHER'}]
  const f=await open(target.id);await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  const name=f.wrapper.findAllComponents(FieldText).find(field=>field.props('field')==='name')!
  await vi.waitFor(()=>expect(name.find('input').exists()).toBe(true))
  expect(name.get('input').element.value).toBe(target.name)
  const code=f.wrapper.findAllComponents(FieldText).find(field=>field.props('field')==='workflow_key')!
  expect(code.get('input').element.value).toBe(target.code)
  expect(state.http.saves).toEqual([])
 })
 it('binds EDIT connector leaves to the standard inline editor without a page data path',async()=>{
  const original=DataViewFilterCodec.serializeStored(DataViewFilter.condition({field:'flowstate',operator:'eq',value:0}))
  Object.assign(state.http.records['Base_WorkflowNodeDefinition']![0]!,{position_type:1,node_type:'edit',output_mapping:JSON.stringify([{rowid:'OD',Name:'description',Description:'说明',FieldType:'varchar',pid:null,isParent:false},{rowid:'OZ',Name:'flowstate',Description:'流程状态',FieldType:'int',pid:null,isParent:false}])})
  state.http.records['Base_DataModel_Relation']!.push({rowid:'RC',dataSetId:'W1',parentModId:'N1',childModId:'N1',filter:original})
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'edge',id:'E1',open:true,control:{cancel:false}});await flushPromises()
  await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererFilterExpression).exists()).toBe(true))
  const editor=f.wrapper.getComponent(RendererFilterExpression)
  expect(editor.props('dataViewKey')).toBe(`${WORKFLOW_DESIGN}@Base_DataModel_Relation@connector`)
  expect(editor.props('columns')).toEqual([{name:'description',label:'说明',type:'varchar'},{name:'flowstate',label:'流程状态',type:'int'}])
  await editor.get('input[aria-label="数字常量"]').setValue('1');await flushPromises();expect(state.http.saves).toEqual([])
  await f.click('取消条件修改');expect(editor.get('input[aria-label="数字常量"]').element).toHaveProperty('value','0')
  await editor.get('input[aria-label="数字常量"]').setValue('1');await flushPromises();await f.click('保存条件')
  expect(state.http.saves.map(save=>save.table)).toEqual(['Base_DataModel_Relation'])
  expect(DataViewFilterCodec.parseStored(String(state.http.records['Base_DataModel_Relation']!.find(row=>row['rowid']==='RC')!['filter']))!.toJSON()).toEqual({field:'flowstate',operator:'eq',value:1})
 })
 it('binds inline connector edits to the original view, cancels before saving and clears only the condition record',async()=>{
  const originalFilter=DataViewFilterCodec.serializeStored(DataViewFilter.condition({field:'Count',operator:'eq',value:0}))
  state.http.records['Base_WorkflowNodeDefinition']![0]!['position_type']=0
  state.http.records['Base_WorkflowNodeDefinition']![0]!['output_mapping']=JSON.stringify([{rowid:'OUT',Name:'Count',Description:'数量',FieldType:'int'}])
  state.http.records['Base_DataModel_Relation']!.push({rowid:'RC',dataSetId:'W1',parentModId:'N1',childModId:'N1',filter:originalFilter})
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  expect(state.http.reads.some(read=>read.table==='Base_DataModel_Relation')).toBe(false)
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'edge',id:'E1',open:true,control:{cancel:false}});await flushPromises()
  await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererFilterExpression).exists()).toBe(true))
  const editor=f.wrapper.getComponent(RendererFilterExpression)
  expect(editor.props('dataViewKey')).toBe(`${WORKFLOW_DESIGN}@Base_DataModel_Relation@connector`)
  expect(editor.props('format')).toBe('spark-json');expect(editor.props('columns')).toEqual([{name:'Count',label:'数量',type:'int'}])
  expect(editor.props('allowedOperators')).toEqual(['eq','ne','gt','lt'])
  await editor.get('input[aria-label="数字常量"]').setValue('3');await flushPromises()
  expect(f.buttons().find(button=>button.text()==='保存条件')?.attributes('disabled')).toBeUndefined()
  expect(state.http.saves).toEqual([])
  await f.click('取消条件修改');expect(state.dirty[0]?.isDirty).toBe(false)
  expect(editor.get('input[aria-label="数字常量"]').element).toHaveProperty('value','0')
  await editor.get('input[aria-label="数字常量"]').setValue('3');await flushPromises()
  await f.click('保存条件')
  expect(state.http.saves.map(save=>save.table)).toEqual(['Base_DataModel_Relation'])
  expect(DataViewFilterCodec.parseStored(String(state.http.records['Base_DataModel_Relation']!.find(row=>row['rowid']==='RC')!['filter']))!.toJSON()).toEqual({field:'Count',operator:'eq',value:3})
  await editor.get('[data-action="clear"]').trigger('click');await flushPromises()
  const save=WorkflowConnectorCondition.save.bind(WorkflowConnectorCondition)
  vi.spyOn(WorkflowConnectorCondition,'save').mockImplementationOnce(async(ds,...args)=>{
   vi.spyOn(ds,'saveChanges').mockResolvedValueOnce({success:false,message:'明确拒绝删除'});return save(ds,...args)
  })
  await f.click('保存条件')
  expect(f.text()).toContain('重试条件删除');expect(f.text()).not.toContain('新增条件')
  expect(state.http.saves).toHaveLength(1)
  await f.click('重试条件删除')
  expect(state.http.records['Base_DataModel_Relation']).toEqual([{rowid:'R1',dataSetId:'W1',parentModId:'M1',childModId:'M2',description:'模型关系'}])
  expect(state.http.records['Base_WorkflowConnectors']).toHaveLength(1);expect(state.http.saves[1]?.deleted).toEqual([expect.objectContaining({rowid:'RC'})])
 })
 it.each([false,true])('lazily binds start parameters, preserves metadata and saves their derived output through original views (lost receipt %s)',async lost=>{
  const param={rowid:'P1',Name:'code',Value:'old',FieldType:'string',Description:'原说明',ValueFun:{value:false},extra:0}
  state.http.records['Base_DataSet']=[{rowid:'W1',Type:'workflow',inputParams:JSON.stringify([param])},{rowid:'W2',Type:'workflow',inputParams:'[]'}]
  Object.assign(state.http.records['Base_WorkflowNodeDefinition']![0]!,{position_type:'0',output_mapping:'[]'})
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  expect(state.http.reads.some(read=>read.table==='Base_DataSet')).toBe(false)
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}});await flushPromises()
  await vi.waitFor(()=>expect(f.text()).toContain('开始输入参数'))
  const json=f.wrapper.findAllComponents(FieldJson).find(field=>field.props('field')==='inputParams')!
  expect(json.props('dataViewKey')).toBe(`${WORKFLOW_DESIGN}@Base_DataSet@default`);expect(json.props('mode')).toBe('rows')
  await json.get('tbody tr').trigger('click');await json.get('[data-json-edit]').trigger('click');await flushPromises()
  await json.findAll('tbody input')[2]!.setValue('changed');await flushPromises()
  expect(f.buttons().find(button=>button.text()==='保存开始参数')?.attributes('disabled')).toBeDefined()
  await json.get('[data-json-save-row]').trigger('click');await flushPromises()
  state.http.failAfterWrite=lost
  await f.click('保存开始参数')
  if(lost){
   expect(state.dirty[0]?.isDirty).toBe(true)
   expect(f.buttons().find(button=>button.text()==='取消开始参数修改')?.attributes('disabled')).toBeDefined()
   const ordinary=vi.spyOn(DataSet.prototype,'saveChanges')
   try{await f.click('核验开始参数保存结果');expect(ordinary).not.toHaveBeenCalled()}
   finally{ordinary.mockRestore()}
  }
  expect(state.http.saves.map(save=>save.table)).toEqual(['Base_DataSet','Base_WorkflowNodeDefinition'])
  expect(JSON.parse(String(state.http.records['Base_DataSet']![0]!['inputParams']))).toEqual([{...param,Value:'changed'}])
  expect(JSON.parse(String(state.http.records['Base_WorkflowNodeDefinition']![0]!['output_mapping']))).toEqual([expect.objectContaining({rowid:'P1',Name:'code',Description:'原说明'})])
  expect(state.http.records['Base_DataSet']![1]!['inputParams']).toBe('[]')
  expect(state.dirty[0]?.isDirty).toBe(false)
  const editing=f.wrapper.findAllComponents(FieldJson).find(field=>field.props('field')==='inputParams')!
  await editing.get('tbody tr').trigger('click');await editing.get('[data-json-edit]').trigger('click');await flushPromises()
  await editing.findAll('tbody input')[2]!.setValue('未确认输入');await flushPromises()
  await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/design')
  await f.click('取消开始参数修改')
  expect(state.dirty[0]?.isDirty).toBe(false);expect(state.http.saves).toHaveLength(2)
  expect(editing.text()).toContain('changed');expect(editing.text()).not.toContain('未确认输入')
 })
 it('binds graph nodes and connectors to the independent formal scene and saves only node edits',async()=>{
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  const graph=f.wrapper.getComponent(RendererGraph)
  expect(graph.props('dataViewKey')).toBe(`${WORKFLOW_DESIGN}@Base_WorkflowNodeDefinition@default`)
  expect(graph.props('edgeDataViewKey')).toBe(`${WORKFLOW_DESIGN}@Base_WorkflowConnectors@default`)
  graph.props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}});await flushPromises()
  const name=f.wrapper.findAllComponents(FieldText).find(field=>field.props('dataViewKey')?.includes('@Base_WorkflowNodeDefinition@')&&field.props('field')==='name')!
  await name.get('input').setValue('查询正式订单');await flushPromises();expect(state.dirty[0]?.isDirty).toBe(true)
  await f.click('保存节点');expect(state.http.saves.map(s=>s.table)).toEqual(['Base_WorkflowNodeDefinition'])
  expect(state.http.records['Base_WorkflowNodeDefinition']?.find(r=>r['rowid']==='N1')?.['name']).toBe('查询正式订单')
  expect(state.http.records['Base_WorkflowNodeDefinition']?.find(r=>r['rowid']==='N2')?.['name']).toBe('其他节点')
 })
 it('blocks target replacement with node edits and restores the native baseline on cancel',async()=>{
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}});await flushPromises()
  const name=f.wrapper.findAllComponents(FieldText).find(field=>field.props('dataViewKey')?.includes('@Base_WorkflowNodeDefinition@')&&field.props('field')==='name')!
  await name.get('input').setValue('待取消');await flushPromises()
  await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/design')
  const event={kind:'edge' as const,id:'E1',open:true,control:{cancel:false}}
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.(event);expect(event.control.cancel).toBe(true)
  await f.click('取消节点修改');expect(name.get('input').element.value).toBe('查询订单');expect(state.http.saves).toEqual([])
  await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/other')
 })
 it('confirms a lost node receipt by exact readback without replaying the write',async()=>{
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}});await flushPromises()
  const name=f.wrapper.findAllComponents(FieldText).find(field=>field.props('dataViewKey')?.includes('@Base_WorkflowNodeDefinition@')&&field.props('field')==='name')!
  await name.get('input').setValue('已提交待回读');await flushPromises();state.http.failAfterWrite=true;await f.click('保存节点')
  expect(state.http.saves).toHaveLength(1)
  expect(f.buttons().find(b=>b.text()==='取消节点修改')?.attributes('disabled')).toBeDefined()
  const ordinarySave = vi.spyOn(DataSet.prototype, 'saveChanges')
  try {await f.click('核验节点保存结果');expect(ordinarySave).not.toHaveBeenCalled()}
  finally {ordinarySave.mockRestore()}
  expect(state.http.saves).toHaveLength(1)
  expect(state.dirty[0]?.isDirty).toBe(false)
  expect(state.http.records['Base_WorkflowNodeDefinition']!.find(row=>row['rowid']==='N1')?.['name']).toBe('已提交待回读')
  expect(f.buttons().find(b=>b.text()==='取消节点修改')).toBeDefined()
  const nodes=f.wrapper.getComponent(WorkflowSourceEdit).props('dataSet').getView('Base_WorkflowNodeDefinition')!
  await nodes.refresh()
  expect(nodes.rows.find(row=>row['rowid']==='N1')?.['name']).toBe('已提交待回读')
  expect(state.http.saves).toHaveLength(1)
 })
 it('leaves an unknown node batch with the workflow operation that actually submitted it',async()=>{
  const f=await open()
  await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}})
  await flushPromises()
  const ds=f.wrapper.getComponent(WorkflowSourceEdit).props('dataSet'),nodes=ds.getView('Base_WorkflowNodeDefinition')!
  nodes.updateEditingValue('N1','name','其他操作确认')
  state.http.failAfterWrite=true
  await expect(ds.saveChanges({views:[{tableName:nodes.tableName,viewId:nodes.viewId,ids:['N1']}]})).rejects.toThrow()
  const {batchId}=ds.saveJournal
  await f.click('核验节点保存结果')
  expect(f.text()).toContain('请通过原工作流操作核验保存结果')
  expect(ds.saveJournal.batchId).toBe(batchId)
  expect(nodes.hasUnconfirmedSave).toBe(true)
  if(!batchId)throw Error('缺少夹具原批次')
  const result=await ds.verifySaveJournalAndRead({batchId,receiptViews:[nodes],readbackViews:[]})
  expect(result.settlement).toBe('confirmed')
  expect(state.http.saves).toHaveLength(1)
 })
 it('preserves the node draft after a definite rejection and permits a manual retry',async()=>{
  const f=await open()
  await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}})
  await flushPromises()
  const name=f.wrapper.findAllComponents(FieldText).find(field=>field.props('label')==='节点名称')!
  await name.get('input').setValue('继续人工保存')
  await flushPromises()
  state.http.rejectNextSave=true
  await f.click('保存节点')
  expect(state.http.saves).toHaveLength(0)
  expect(name.get('input').element.value).toBe('继续人工保存')
  await f.click('保存节点')
  expect(state.http.saves).toHaveLength(1)
  expect(state.http.records['Base_WorkflowNodeDefinition']?.[0]?.['name']).toBe('继续人工保存')
 })
 it('shows when node or layout save had no change to submit',async()=>{
  state.layoutText='{"nodes":[{"id":"N1","x":10,"y":20}],"edges":[]}'
  const f=await open()
  await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  await f.click('保存布局')
  expect(f.text()).toContain('本次未提交布局变更')
  expect(state.uploads).toHaveLength(0)
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}})
  await flushPromises()
  await f.click('保存节点')
  expect(f.text()).toContain('本次未提交节点变更')
  expect(state.http.saves).toHaveLength(0)
 })
 it('projects layout from the bound file view and saves a drag without saving business nodes',async()=>{
  state.layoutText='{"nodes":[{"id":"N1","x":10,"y":20,"custom":false}],"edges":[],"keep":0}'
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  const graph=f.wrapper.getComponent(RendererGraph)
  expect(graph.props('nodePositions')).toEqual({N1:{x:10,y:20}})
  graph.props('onNodeMove')?.({id:'N1',x:80,y:90,edges:[]});await flushPromises()
  expect(state.dirty[0]?.isDirty).toBe(true);await f.click('保存布局')
  expect(state.uploads).toHaveLength(1);expect(JSON.parse(state.uploads[0]!)).toMatchObject({nodes:[{id:'N1',x:80,y:90,custom:false}],keep:0})
  expect(state.http.saves).toEqual([])
 })
 it('creates a missing layout explicitly and never treats denied reads as missing',async()=>{
  const f=await open();await vi.waitFor(()=>expect(f.text()).toContain('布局文件不存在'))
  expect(state.uploads).toEqual([]);await f.click('创建布局');expect(state.dirty[0]?.isDirty).toBe(true)
  await f.click('保存布局');expect(state.uploads).toHaveLength(1)
  state.denyLayout=true;const denied=await open();await vi.waitFor(()=>expect(denied.wrapper.text()).toContain('布局读取被拒绝'))
  expect(denied.wrapper.findAll('button').some(b=>b.text()==='创建布局')).toBe(false)
 })
 it('cancels a layout drag back to file baseline and blocks navigation until cancellation',async()=>{
  state.layoutText='{"nodes":[{"id":"N1","x":10,"y":20}],"edges":[]}'
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onNodeMove')?.({id:'N1',x:80,y:90,edges:[]});await flushPromises()
  await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/design')
  await f.click('取消布局修改');expect(f.wrapper.getComponent(RendererGraph).props('nodePositions')).toEqual({N1:{x:10,y:20}})
  expect(state.uploads).toEqual([]);await f.router.push('/other');expect(f.router.currentRoute.value.path).toBe('/other')
 })
 it('recovers a possibly applied layout upload without a second upload',async()=>{
  state.layoutText='{"nodes":[{"id":"N1","x":10,"y":20}],"edges":[]}'
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onNodeMove')?.({id:'N1',x:80,y:90,edges:[]});await flushPromises();state.loseLayoutReceipt=true
  await f.click('保存布局');expect(state.uploads).toHaveLength(1)
  expect(f.wrapper.getComponent(RendererGraph).props('draggableKeys')).toEqual([])
  const ordinarySave = vi.spyOn(DataSet.prototype, 'saveChanges')
  try {await f.click('核验布局保存结果');expect(ordinarySave).not.toHaveBeenCalled()}
  finally {ordinarySave.mockRestore()}
  expect(state.uploads).toHaveLength(1);expect(state.dirty[0]?.isDirty).toBe(false)
 })
 it.each([{type:'query',expected:'订单模型'},{type:'copy',expected:'订单模型'},{type:'add',expected:'目标模型'},{type:'edit',expected:'目标模型'},{type:'delete',expected:'目标模型'}])('resolves $type node model ownership before loading fields',async({type,expected})=>{
  Object.assign(state.http.records['Base_WorkflowNodeDefinition']![0]!,{node_type:type,...['add','edit','delete'].includes(type)?{node_config:'',dataOperateModId:'M2'}:{node_config:'M1',dataOperateModId:''}})
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  expect(state.http.reads.some(r=>r.table==='Base_DataModel')).toBe(false)
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}});await flushPromises()
  await vi.waitFor(()=>expect(f.inputs().map(input=>input.element.value)).toContain(expected))
  expect(f.wrapper.findAllComponents(FieldJson).some(field=>field.props('field')==='node_config')).toBe(false)
  expect(state.http.reads.some(r=>r.table==='Base_DataModel_Field')).toBe(true)
  expect(state.http.saves).toEqual([])
 })
 it.each([{type:'query',position:0},{type:'query',position:2},{type:'merge',position:1},{type:'api_call',position:1},{type:'future_type',position:1}])('does not treat $type at position $position as an owned data model',async({type,position})=>{
  Object.assign(state.http.records['Base_WorkflowNodeDefinition']![0]!,{node_type:type,position_type:position})
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}});await flushPromises()
  expect(state.http.reads.some(read=>['Base_DataModel','Base_DataModel_Field','Base_DataModel_Relation'].includes(read.table))).toBe(false)
  expect(f.text()).not.toContain('模型配置')
  expect(state.http.records['Base_WorkflowNodeDefinition']![0]).toMatchObject({node_type:type,position_type:position,node_config:'M1',dataOperateModId:''})
  expect(state.http.saves).toEqual([])
 })
 it.each([false,true])('persists non-output field descriptions independently of pending node edits and leaves other models unchanged (lost %s)',async lost=>{
  Object.assign(state.http.records['Base_DataModel_Field']![0]!,{type:'dataModel',IsOutput:0,FieldType:'varchar',AsName:''})
  state.http.records['Base_WorkflowNodeDefinition']![0]!['output_mapping']=JSON.stringify([
   {rowid:'ITEMS',pid:null,Name:'items',Description:'数据项',FieldType:'Array',isParent:true},
   {rowid:'COUNT',pid:null,Name:'Count',Description:'数据总数',FieldType:'int',isParent:false},
  ])
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}});await flushPromises()
  await vi.waitFor(()=>expect(f.wrapper.findAllComponents(RendererTable).some(t=>t.props('dataViewKey')?.includes('@Base_DataModel_Field@'))).toBe(true))
  const fields=f.wrapper.findAllComponents(RendererTable).find(t=>t.props('dataViewKey')?.includes('@Base_DataModel_Field@'))!
  await fields.get('tbody tr').trigger('click');await flushPromises()
  const nodeName=f.wrapper.findAllComponents(FieldText).find(field=>field.props('dataViewKey')?.includes('@Base_WorkflowNodeDefinition@')&&field.props('field')==='name')!
  await nodeName.get('input').setValue('未保存节点名称');await flushPromises()
  const description=fields.findAllComponents(FieldText).find(field=>field.props('field')==='description'&&field.find('input').exists())!
  await description.get('input').setValue('正式字段说明');await flushPromises()
  state.http.failAfterWrite=lost;await f.click('保存查询配置')
  if(lost){
   const ordinary=vi.spyOn(DataSet.prototype,'saveChanges')
   try{await f.click('核验查询配置保存结果');expect(ordinary).not.toHaveBeenCalled()}
   finally{ordinary.mockRestore()}
   expect(nodeName.get('input').element.value).toBe('未保存节点名称')
  }
  expect(state.http.saves.map(s=>s.table)).toEqual(['Base_DataModel_Field'])
  expect(state.http.records['Base_DataModel_Field']?.find(row=>row['rowid']==='F2')?.['Name']).toBe('target')
  expect(state.http.records['Base_WorkflowNodeDefinition']?.find(row=>row['rowid']==='N1')?.['name']).toBe('查询订单')
  expect(state.dirty[0]?.isDirty).toBe(true);await f.click('取消节点修改')
 })
 it.each(['MISSING','M3'])('reports an unavailable model reference %s without substituting another model',async modelId=>{
  state.http.records['Base_WorkflowNodeDefinition']![0]!['node_config']=modelId
  const f=await open();await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
  f.wrapper.getComponent(RendererGraph).props('onSelect')?.({kind:'node',id:'N1',open:true,control:{cancel:false}});await flushPromises()
  await vi.waitFor(()=>expect(f.text()).toContain('当前节点引用的模型不存在'))
  expect(state.http.saves).toEqual([])
 })
 it('does not load node or connector views for a missing target',async()=>{
  const f=await open('MISSING');await vi.waitFor(()=>expect(f.text()).toContain('当前工作流不存在'))
  expect(state.http.reads.map(r=>r.table)).toEqual(['Base_WorkflowDefinition']);expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(false)
 })
})

it('declares the execution command in its formal scenario before panels mount',()=>{
 const definition=JSON.parse(workflowDesignText)
 expect(definition.tables.WorkflowExecution).toMatchObject({resourceType:'command',views:{default:{autoLoad:false,commitMode:'staged',queryConfig:{pagination:'none'}}}})
})
it('reuses the same command view when another panel mounts on the same DataSet',async()=>{
 const backend=new ExecutionBackend();backend.records=state.http.records;state.http=backend;state.runtime=new DataSpaceRuntimeApi({http:backend,readScope:()=>({token:'scope',headers:{'X-AppId':'APP'}})})
 const acquire=vi.spyOn(NativePageRuntimeSession.prototype,'acquire')
 const opened=await open().then(f=>({f,pages:[...acquire.mock.results]})).finally(()=>acquire.mockRestore())
 const {f}=opened
 await vi.waitFor(()=>expect(f.wrapper.findComponent(RendererGraph).exists()).toBe(true))
 const first=f.wrapper.getComponent(WorkflowExecutionPanel),ds=first.props('dataSet'),view=ds.getView('WorkflowExecution')
 const runtime=opened.pages.find(result=>result.type==='return' && !result.value.destroyed && result.value.getDataSet(WORKFLOW_DESIGN)===ds)?.value
 if(!(runtime instanceof PageRuntime))throw Error('未取得原工作流页面调用')
 const host=defineComponent({setup(){useSparkComponent({type:'same-execution-host'}).sparkProvide(PAGE_RUNTIME,runtime);return()=>h(WorkflowExecutionPanel,{...first.props()})}})
 let second:VueWrapper|undefined
 try{expect(()=>{second=mount(host,{global:{plugins:[ElementPlus,Spark.createPlugin()]}})}).not.toThrow();expect(ds.getView('WorkflowExecution')).toBe(view);expect(backend.executions).toHaveLength(0)}
 finally{second?.unmount()}
 expect(runtime.getDataSet(WORKFLOW_DESIGN)).toBe(ds)
 expect(view?.destroyed).toBe(false)
})
it.each(['pending','receipt','unknown','changed-declaration','inflight','partial','count-gap','conditional','orphan'] as const)('preserves the original %s execution across panel remounts',async kind=>{
 const pages:PageRuntime[]=[],f=await workflowExecutionFixture(pages)
 if(kind==='conditional'||kind==='orphan')f.http.records['Base_DataModel_Relation']=[{rowid:'R',dataSetId:'W1',parentModId:'START',childModId:'N1',filter:DataViewFilterCodec.serializeStored(DataViewFilter.condition({field:'enabled',operator:'eq',value:false}))}]
 if(kind==='pending'||kind==='changed-declaration')f.http.records['Base_DataSet']![0]!['inputParams']=JSON.stringify([{rowid:'P',Name:'quantity',FieldType:'int',Value:0}])
 await f.ds.getView('Base_DataSet')!.refresh()
 const {id,presentation}=await f.stage('workflow');expect(presentation.blockedReason).toBeUndefined()
 const input=String(f.view.getEditingRow(id)?.['input'])
 let release:()=>void=()=>undefined,saving:Promise<unknown>|undefined
 if(kind==='inflight'){
  f.http.hold=new Promise<void>(resolve=>{release=resolve});saving=f.save(id).catch(cause=>cause)
  await vi.waitFor(()=>expect(f.http.executions).toHaveLength(1))
 }
 if(kind==='partial'||kind==='orphan')f.http.returnedNodes=['START',kind==='partial'?'N1':'END']
 if(kind==='count-gap'||kind==='partial')f.http.reportedCount=2
 if(kind==='receipt'||kind==='partial'||kind==='count-gap'||kind==='conditional'||kind==='orphan'){
  expect((await f.save(id)).success).toBe(true)
  expect(f.http.executions).toHaveLength(1)
  expect(f.view.rows[0]?.['completeness']).toBe(kind==='partial'||kind==='orphan'?'partial':kind==='receipt'?'complete':'unverified')
 }
 if(kind==='unknown'){f.http.loseReceipt=true;await expect(f.save(id)).rejects.toThrow('未知')}
 if(kind==='changed-declaration'){
  f.http.records['Base_DataSet']![0]!['inputParams']=JSON.stringify([{rowid:'REPLACED',Name:'quantity',FieldType:'int',Value:0}])
  await f.ds.getView('Base_DataSet')!.refresh()
 }
 const reads=f.http.reads.length,posts=f.http.executions.length
 f.view.setCurrentRow(null)
 const host=defineComponent({setup(){useSparkComponent({type:'execution-remount-host'}).sparkProvide(PAGE_RUNTIME,f.page);return()=>h(WorkflowExecutionPanel,{dataSet:f.ds,workflowId:'W1',nodeId:'N1',revision:0,disabled:false})}})
 let wrapper:VueWrapper|undefined
 try{
  for(let i=0;i<2;i++){
   wrapper=mount(host,{global:{plugins:[ElementPlus,Spark.createPlugin()]}})
   await wrapper.getComponent(WorkflowExecutionPanel).vm.open('workflow');await flushPromises()
   expect(wrapper.findAllComponents(FieldText).find(field=>field.props('field')==='mode')!.get('input').element.value).toBe('workflow')
   expect(f.view.rows).toHaveLength(1);expect(f.view.getPkKey(f.view.rows[0]!)).toBe(id)
   expect(String((f.view.getEditingRow(id)??f.view.rows[0])?.['input'])).toBe(input)
   expect(f.http.reads).toHaveLength(reads);expect(f.http.executions).toHaveLength(posts)
   if(kind==='changed-declaration'){
    expect(document.body.textContent).toContain('测试参数声明已变化')
    expect(wrapper.findAllComponents(FieldJson).filter(field=>field.props('field')==='input').every(field=>field.props('readonly'))).toBe(true)
   }
   if(kind==='unknown'){
    expect(document.body.textContent).toContain('执行结果未知')
    const controls=wrapper.findAllComponents(RendererButton)
    expect(controls.find(button=>button.props('label')==='关闭测试')?.props('disabled')).toBe(true)
    expect(controls.some(button=>button.props('label')?.startsWith('开始新的'))).toBe(false)
   }
   if(kind==='inflight'){
    expect(f.view.mutating).toBe(true)
    expect(wrapper.findAllComponents(RendererButton).filter(button=>['执行测试','取消测试输入','关闭测试'].includes(button.props('label')??'')).every(button=>button.props('disabled'))).toBe(true)
   }
   if(kind==='partial'||kind==='orphan')expect(document.body.textContent).toContain('回执不完整')
   if(kind==='partial')expect(document.body.textContent).toContain('缺少必经节点回执：END')
   if(kind==='orphan'){
    expect(document.body.textContent).not.toContain('缺少必经节点回执')
    expect(document.body.textContent).toContain('回执路径未接通：END')
   }
   if(kind==='count-gap'||kind==='partial')expect(document.body.textContent).toContain('输出数量待核：N1')
   if(kind==='receipt'||kind==='conditional')expect(document.body.textContent).not.toContain('缺少必经节点回执')
   if(kind==='count-gap'||kind==='conditional')expect(document.body.textContent).toContain('结果完整性尚未核实')
   if(kind==='receipt'||kind==='partial'||kind==='count-gap'||kind==='conditional'||kind==='orphan'){
    const result=wrapper.findAllComponents(FieldJson).find(field=>field.props('field')==='result')!
    expect(result.props('readonly')).toBe(true)
    expect(result.getComponent({name:'JsonTreeEditor'}).props('modelValue')).toContain('SUCCESS')
   }
   wrapper.unmount();wrapper=undefined
  }
 }finally{release();await saving;wrapper?.unmount();pages.forEach(page=>page.dispose())}
})
