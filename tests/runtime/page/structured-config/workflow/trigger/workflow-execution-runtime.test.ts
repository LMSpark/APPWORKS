import {afterEach,expect,it,vi} from 'vitest'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {DataViewFilter,DataViewFilterCodec} from '@spark-appworks/spark-data'
import {workflowExecutionFixture} from './workflow-execution.fixture'
import {readWorkflowExecutionPresentation} from '@/platform-adapters/resources/structured-config/workflow-definition/execution/runtime-bindings'
import {WorkflowExecutionContext} from '@/platform-adapters/resources/structured-config/workflow-definition/execution/execution-context'
const pages:PageRuntime[]=[]
afterEach(()=>{pages.splice(0).forEach(page=>page.dispose());vi.restoreAllMocks()})
it.each(['node','workflow'] as const)('requires a reported definition count before opening %s input',async mode=>{
 const f=await workflowExecutionFixture(pages)
 f.http.omitCountFor=mode==='node'?'Base_WorkflowNodeDefinition':'Base_DataSet'
 const source=f.ds.getView(f.http.omitCountFor)!
 await source.refresh()
 expect(source.loadingError?.message).toContain('缺少后端总数')
 expect(source.isCompleteResult()).toBe(false)
 await expect(f.stage(mode)).rejects.toThrow(mode==='node'?'正式定义尚未读取':'缺少后端总数')
 expect(f.view.rows).toEqual([])
 expect(f.http.executions).toHaveLength(0)
})
it.each(['Base_WorkflowConnectors','Base_DataModel_Field'])('refuses a same-value preflight without a reported count for %s',async table=>{
 const f=await workflowExecutionFixture(pages),{id,presentation}=await f.stage()
 expect(presentation.blockedReason).toBeUndefined()
 f.http.omitCountFor=table
 await expect(f.save(id)).rejects.toThrow(/完整读取/)
 expect(f.http.executions).toHaveLength(0)
 expect(f.view.hasUnconfirmedSave).toBe(false)
 expect(f.view.getEditingRow(id)?.['commandId']).toBe(id)
 f.http.omitCountFor=''
 expect((await f.save(id)).success).toBe(true)
 expect(f.http.executions).toHaveLength(1)
})
it('binds before workflow input injection and executes a staged native command exactly once',async()=>{
 const f=await workflowExecutionFixture(pages),{id,presentation}=await f.stage()
 expect(presentation.blockedReason).toBeUndefined();expect(f.http.executions).toHaveLength(0)
 expect((await f.save(id)).success).toBe(true)
 expect(f.http.executions).toHaveLength(1);expect(f.http.executions[0]).toMatchObject({retry:0,data:{workflowId:'W1',nodeId:'N1',inputParams:{}}})
 expect(f.view.rows[0]).toMatchObject({commandId:id,outcome:'success'})
})
it.each(['target','input','node','edge','filter'] as const)('rejects a changed first %s contract before any execution POST',async change=>{
 const f=await workflowExecutionFixture(pages,'delete',true),{id,presentation}=await f.stage()
 expect(presentation.blockedReason).toBeUndefined()
 if(change==='target')f.http.records['Base_DataModel']![0]!['MetaName']='OtherTarget'
 if(change==='input')f.http.records['Base_DataModel_Field']![1]!['ValueFun']=JSON.stringify({Type:'GetConstValue',Value:'changed'})
 if(change==='node'){f.http.records['Base_WorkflowNodeDefinition']![1]!['dataOperateModId']='OTHER';await f.ds.getView('Base_WorkflowNodeDefinition')!.refresh()}
 if(change==='edge')f.http.records['Base_WorkflowConnectors']![0]!['targetID']='END'
 if(change==='filter')f.http.records['Base_DataModel']![0]!['Filter']=DataViewFilterCodec.serializeStored(DataViewFilter.condition({field:'rowid',operator:'eq',value:'OTHER'}))
 await expect(f.save(id)).rejects.toThrow(/已变化|执行来源/)
 expect(f.http.executions).toHaveLength(0);expect(f.view.hasUnconfirmedSave).toBe(false)
 f.view.discardPendingChanges([id]);expect(f.view.rows).toEqual([])
})
it('accepts identical refreshed definition rows without resetting the captured request',async()=>{
 const f=await workflowExecutionFixture(pages),{id,presentation}=await f.stage(),original=f.ds.getView('Base_WorkflowNodeDefinition')!.rows[0]
 expect(presentation.blockedReason).toBeUndefined();await f.ds.getView('Base_WorkflowNodeDefinition')!.refresh()
 expect(f.ds.getView('Base_WorkflowNodeDefinition')!.rows[0]).not.toBe(original)
 expect((await f.save(id)).success).toBe(true);expect(f.http.executions).toHaveLength(1)
})
it('keeps the original unknown capture through abandonment and independent declaration changes',async()=>{
 const f=await workflowExecutionFixture(pages),{id,presentation}=await f.stage();expect(presentation.blockedReason).toBeUndefined();f.http.loseReceipt=true
 await expect(f.save(id)).rejects.toThrow('未知')
 expect(f.view.abandonUnconfirmedSave()).toBe(false);await expect(f.view.discardAndReload()).rejects.toThrow('DATA_VIEW_DISCARD_UNCONFIRMED')
 f.http.records['Base_WorkflowNodeDefinition']![1]!['dataOperateModId']='OTHER';await f.ds.getView('Base_WorkflowNodeDefinition')!.refresh()
 await expect(f.save(id)).rejects.toThrow('服务未提供');expect(f.http.executions).toHaveLength(1)
 expect(f.view.hasUnconfirmedSaveFor([id])).toBe(true)
})
it('keeps accepted input intact and readonly presentation fails after a declaration changes',async()=>{
 const f=await workflowExecutionFixture(pages),{id}=await f.stage()
 f.view.updateEditingValue(id,'input','{}');const original=String(f.view.getEditingRow(id)?.['input'])
 f.http.records['Base_WorkflowNodeDefinition']![0]!['output_mapping']=JSON.stringify([{rowid:'NEW',pid:null,Name:'value',FieldType:'string',isParent:false}]);await f.ds.getView('Base_WorkflowNodeDefinition')!.refresh()
 expect(()=>readWorkflowExecutionPresentation(f.view,id)).toThrow(/声明已变化|正式执行定义/)
 expect(f.view.getEditingRow(id)?.['input']).toBe(original);expect(f.http.executions).toHaveLength(0)
})
it('rejects a change during asynchronous preparation without adopting a new first contract',async()=>{
 const f=await workflowExecutionFixture(pages),{id,presentation}=await f.stage();expect(presentation.blockedReason).toBeUndefined()
 const original=WorkflowExecutionContext.prototype.validateNode
 vi.spyOn(WorkflowExecutionContext.prototype,'validateNode').mockImplementation(async function(this:WorkflowExecutionContext,...args){await original.apply(this,args);f.http.records['Base_WorkflowNodeDefinition']![1]!['dataOperateModId']='OTHER';await f.ds.getView('Base_WorkflowNodeDefinition')!.refresh()})
 await expect(f.save(id)).rejects.toThrow('正式执行定义已变化');expect(f.http.executions).toHaveLength(0)
})

it('accepts the same physical field set returned in another order',async()=>{
 const f=await workflowExecutionFixture(pages),{id,presentation}=await f.stage();expect(presentation.blockedReason).toBeUndefined()
 f.http.records['Base_TblField']!.reverse()
 expect((await f.save(id)).success).toBe(true);expect(f.http.executions).toHaveLength(1)
})
it('does not reset the first sources after an interrupted preparation and allows an unchanged retry',async()=>{
 const f=await workflowExecutionFixture(pages),{id,presentation}=await f.stage();expect(presentation.blockedReason).toBeUndefined()
 const original=WorkflowExecutionContext.prototype.validateNode,spy=vi.spyOn(WorkflowExecutionContext.prototype,'validateNode').mockImplementationOnce(async function(this:WorkflowExecutionContext,...args){await original.apply(this,args);throw Error('preflight interrupted')})
 await expect(f.save(id)).rejects.toThrow('preflight interrupted');expect(f.http.executions).toHaveLength(0);spy.mockRestore()
 f.http.records['Base_DataModel']![0]!['MetaName']='OtherTarget';await expect(f.save(id)).rejects.toThrow('执行来源')
 f.http.records['Base_DataModel']![0]!['MetaName']='Disposable';expect((await f.save(id)).success).toBe(true);expect(f.http.executions).toHaveLength(1)
})
it('rejects a preparation pass that skips its captured source reads',async()=>{
 const f=await workflowExecutionFixture(pages),{id,presentation}=await f.stage();expect(presentation.blockedReason).toBeUndefined()
 vi.spyOn(WorkflowExecutionContext.prototype,'validateNode').mockResolvedValueOnce(undefined)
 await expect(f.save(id)).rejects.toThrow('执行来源核对不完整');expect(f.http.executions).toHaveLength(0)
})
it('preserves a blocked initial definition until the original input is cancelled and explicitly opened again',async()=>{
 const f=await workflowExecutionFixture(pages),fields=f.http.records['Base_DataModel_Field']!
 f.http.records['Base_DataModel_Field']=[];const {id,presentation}=await f.stage();expect(presentation.blockedReason).toContain('值函数')
 f.http.records['Base_DataModel_Field']=fields
 await expect(f.save(id)).rejects.toThrow('值函数');expect(f.http.executions).toHaveLength(0)
 f.view.discardPendingChanges([id]);const next=await f.stage();expect(next.presentation.blockedReason).toBeUndefined();expect(next.id).not.toBe(id)
 expect((await f.save(next.id)).success).toBe(true);expect(f.http.executions).toHaveLength(1)
})
it('rejects a changed condition constant instead of only comparing its conditional flag',async()=>{
 const f=await workflowExecutionFixture(pages)
 const filter=(value:string)=>DataViewFilterCodec.serializeStored(DataViewFilter.condition({field:'name',operator:'eq',value}))
 f.http.records['Base_DataModel_Relation']=[{rowid:'COND',dataSetId:'W1',parentModId:'START',childModId:'N1',filter:filter('first')}]
 const {id,presentation}=await f.stage('workflow');expect(presentation.blockedReason).toBeUndefined()
 f.http.records['Base_DataModel_Relation']![0]!['filter']=filter('changed')
 await expect(f.save(id)).rejects.toThrow('执行来源');expect(f.http.executions).toHaveLength(0)
})
it('keeps a post-dispatch identity change unknown without replaying the original command',async()=>{
 const f=await workflowExecutionFixture(pages),{id,presentation}=await f.stage();expect(presentation.blockedReason).toBeUndefined()
 let release:()=>void=()=>undefined;f.http.hold=new Promise<void>(resolve=>{release=resolve})
 const saving=f.save(id).catch(cause=>cause)
 try{await vi.waitFor(()=>expect(f.http.executions).toHaveLength(1));f.http.records['Base_WorkflowNodeDefinition']![1]!['dataOperateModId']='OTHER';await f.ds.getView('Base_WorkflowNodeDefinition')!.refresh()}finally{release()}
 expect(await saving).toBeInstanceOf(Error);expect(f.view.hasUnconfirmedSaveFor([id])).toBe(true)
 await expect(f.save(id)).rejects.toThrow('服务未提供');expect(f.http.executions).toHaveLength(1)
})
it.each(['workflow-parameters','ancestor-output','incoming-edge'] as const)('rejects backend-only changes to the first %s contract without refreshing the host',async change=>{
 const f=await workflowExecutionFixture(pages)
 if(change!=='workflow-parameters'){
  Object.assign(f.http.records['Base_WorkflowNodeDefinition']![1]!,{node_type:'query',node_config:'M1',dataOperateModId:''})
  await f.ds.getView('Base_WorkflowNodeDefinition')!.refresh()
 }
 const {id,presentation}=await f.stage(change==='workflow-parameters'?'workflow':'node')
 expect(presentation.blockedReason).toBeUndefined()
 if(change==='workflow-parameters')f.http.records['Base_DataSet']![0]!['inputParams']=JSON.stringify([{rowid:'P',Name:'quantity',FieldType:'int',Value:0}])
 if(change==='ancestor-output')f.http.records['Base_WorkflowNodeDefinition']![0]!['output_mapping']=JSON.stringify([{rowid:'P',Name:'quantity',FieldType:'int',isParent:false,pid:null}])
 if(change==='incoming-edge')f.http.records['Base_WorkflowConnectors']![0]!['sourceID']='END'
 await expect(f.save(id)).rejects.toThrow('正式执行定义已变化')
 expect(f.http.executions).toHaveLength(0);expect(f.view.hasUnconfirmedSave).toBe(false)
})
it('does not let another addRow claim the command while opening is preparing',async()=>{
 const f=await workflowExecutionFixture(pages);await f.view.refresh()
 let release:()=>void=()=>undefined,entered:()=>void=()=>undefined
 const held=new Promise<void>(resolve=>{release=resolve}),ready=new Promise<void>(resolve=>{entered=resolve}),original=WorkflowExecutionContext.prototype.validateNode
 vi.spyOn(WorkflowExecutionContext.prototype,'validateNode').mockImplementationOnce(async function(this:WorkflowExecutionContext,...args){entered();await held;return original.apply(this,args)})
 const opening=f.stage().catch(cause=>cause)
 try{await ready;await expect(f.view.addRow({mode:'node',nodeId:'N1',input:'{}'})).rejects.toThrow('明确打开');expect(f.view.rows).toHaveLength(0)}
 finally{release()}
 const {id}=await opening
 expect(f.view.rows).toHaveLength(1);expect(f.view.getPkKey(f.view.rows[0]!)).toBe(id);expect(f.http.executions).toHaveLength(0)
})
it('rejects a node identity added to the original whole-workflow command before dispatch',async()=>{
 const f=await workflowExecutionFixture(pages),{id,presentation}=await f.stage('workflow');expect(presentation.blockedReason).toBeUndefined()
 f.view.updateEditingValue(id,'nodeId','N1')
 await expect(f.save(id)).rejects.toThrow('整流测试不能指定节点')
 expect(f.http.executions).toHaveLength(0)
})

it.each(['changed','added','removed','lost'] as const)('guards the original conditional workflow when a filter or receipt is %s',async change=>{
 const f=await workflowExecutionFixture(pages)
 const relation=(value:boolean|number)=>({rowid:'R',dataSetId:'W1',parentModId:'START',childModId:'N1',
  filter:DataViewFilterCodec.serializeStored(DataViewFilter.condition({field:'enabled',operator:'eq',value}))})
 const table='Base_DataModel_Relation'
 f.http.records[table]=change==='added'?[]:[relation(false)]
 const {id,presentation}=await f.stage('workflow')
 expect(presentation.blockedReason).toBeUndefined()
 if(change==='lost'){
  f.http.loseReceipt=true
  await expect(f.save(id)).rejects.toThrow('未知')
  f.http.records[table]=[]
  await expect(f.save(id)).rejects.toThrow('服务未提供')
  expect(f.view.hasUnconfirmedSaveFor([id])).toBe(true)
  expect(f.http.executions).toHaveLength(1)
  return
 }
 f.http.records[table]=change==='removed'?[]:[relation(0)]
 await expect(f.save(id)).rejects.toThrow('workflow:conditions')
 expect(f.view.hasUnconfirmedSave).toBe(false)
 expect(f.http.executions).toHaveLength(0)
 f.http.records[table]=change==='added'?[]:[relation(false)]
 expect((await f.save(id)).success).toBe(true)
 expect(f.view.rows[0]).toMatchObject({commandId:id,outcome:change==='added'?'success':'unverified'})
 expect(f.http.executions).toHaveLength(1)
})

it.each(['other-source','extra-column','workflow-column','no-declaration'] as const)('checks staged execution keys against the original declaration (%s)',async change=>{
 const f=await workflowExecutionFixture(pages)
 const mode=change==='workflow-column'||change==='no-declaration'?'workflow':'node'
 const columns=['amount','enabled','description','optional'].map((Name,i)=>({rowid:`P${i}`,Name,FieldType:'string',isParent:false,pid:null}))
 f.http.records['Base_WorkflowDefinition']![0]!['activeType']='time'
 await f.ds.getView('Base_WorkflowDefinition')!.refresh()
 if(change!=='no-declaration'){
  f.http.records['Base_DataSet']![0]!['inputParams']=JSON.stringify(columns)
  f.http.records['Base_WorkflowNodeDefinition']![0]!['output_mapping']=JSON.stringify(columns)
  await f.ds.getView('Base_DataSet')!.refresh()
  await f.ds.getView('Base_WorkflowNodeDefinition')!.refresh()
 }
 const {id,presentation}=await f.stage(mode)
 expect(presentation.blockedReason).toBeUndefined()
 const rows=[{amount:0,enabled:false,description:'',optional:null},{amount:1}]
 const extra=[rows[0],{amount:1,foreign:false}]
 const invalid=change==='other-source'?{START:rows,OTHER:[]}:mode==='node'?{START:extra}:extra
 f.view.updateEditingValue(id,'input',JSON.stringify(invalid))
 await expect(f.save(id)).rejects.toThrow(/未声明/)
 expect(f.http.executions).toHaveLength(0)
 expect(f.view.hasUnconfirmedSave).toBe(false)
 expect(f.view.dirtyTracking.isPendingCreate(id)).toBe(true)
 const valid=mode==='node'?{START:rows}:change==='no-declaration'?[]:rows
 f.view.updateEditingValue(id,'input',JSON.stringify(valid))
 expect((await f.save(id)).success).toBe(true)
 expect(f.http.executions).toHaveLength(1)
 expect(f.http.executions[0]?.data).toEqual(mode==='node'?{workflowId:'W1',nodeId:'N1',inputParams:valid}:{workflowId:'W1',startParams:valid})
})

it.each(['tenant-id','visit-tenant-id','x-FirstFolder','X-AppId'] as const)('rejects a changed %s with the same token before preparing or dispatching a command',async field=>{
 const f=await workflowExecutionFixture(pages),{id}=await f.stage()
 const original=f.headers[field]
 f.headers[field]='OTHER'
 expect(()=>readWorkflowExecutionPresentation(f.view,id)).toThrow('scope已失效')
 await expect(f.save(id)).rejects.toThrow()
 expect(f.http.executions).toHaveLength(0)
 expect(f.view.hasUnconfirmedSave).toBe(false)
 f.headers[field]=original
 const remove=f.http.interceptors.request.use({beforeDispatch:request=>{
  if(request.url.endsWith('runSingleNodeTest'))f.headers[field]='OTHER'
 }})
 try{
  await expect(f.save(id)).rejects.toThrow()
  expect(f.http.executions).toHaveLength(0)
  expect(f.view.hasUnconfirmedSave).toBe(false)
 }finally{remove();f.headers[field]=original}
 expect((await f.save(id)).success).toBe(true)
 expect(f.http.executions).toHaveLength(1)
 expect(f.http.executions[0]?.headers).toMatchObject(f.headers)
})

it.each(['node','workflow'] as const)('keeps a late %s receipt on the original command when the running enterprise changes',async mode=>{
 const f=await workflowExecutionFixture(pages),{id}=await f.stage(mode)
 let release:()=>void=()=>undefined
 f.http.hold=new Promise<void>(resolve=>{release=resolve})
 const saving=f.save(id).catch(cause=>cause)
 try{
  await vi.waitFor(()=>expect(f.http.executions).toHaveLength(1))
  Object.assign(f.headers,{'tenant-id':'B','visit-tenant-id':'B','x-FirstFolder':'B'})
 }finally{release()}
 expect(await saving).toBeInstanceOf(Error)
 expect(f.http.executions[0]?.headers).toMatchObject({'X-AppId':'APP','tenant-id':'A'})
 expect(f.view.hasUnconfirmedSaveFor([id])).toBe(true)
 expect(f.view.rows[0]?.['outcome']).not.toBe('success')
 Object.assign(f.headers,{'tenant-id':'A','visit-tenant-id':'A','x-FirstFolder':'A'})
 await expect(f.save(id)).rejects.toThrow('服务未提供')
 expect(f.http.executions).toHaveLength(1)
})

it('stops when the enterprise changes during asynchronous node preparation',async()=>{
 const f=await workflowExecutionFixture(pages),{id}=await f.stage()
 const original=WorkflowExecutionContext.prototype.validateNode
 vi.spyOn(WorkflowExecutionContext.prototype,'validateNode').mockImplementationOnce(async function(this:WorkflowExecutionContext,...args){
  await original.apply(this,args)
  Object.assign(f.headers,{'tenant-id':'B','visit-tenant-id':'B','x-FirstFolder':'B'})
 })
 await expect(f.save(id)).rejects.toThrow('scope已失效')
 expect(f.http.executions).toHaveLength(0)
 expect(f.view.hasUnconfirmedSave).toBe(false)
})

async function mergeExecutionFixture(fault=''){
 const f=await workflowExecutionFixture(pages)
 const source=(id:string)=>({rowid:id,workflow_id:'W1',node_type:'query',position_type:1,node_config:'M1',output_mapping:JSON.stringify([
  {rowid:'ROOT',pid:null,Name:'items',FieldType:'Array',isParent:true},
  {rowid:'COUNT',pid:null,Name:'Count',FieldType:'int',isParent:false},
  {rowid:'F',pid:'ROOT',Name:'code',FieldType:'int',isParent:false},
  {rowid:'UNMAPPED',pid:'ROOT',Name:'unmapped',FieldType:'int',isParent:false},
 ])})
 const field={rowid:'F',Name:'code',FieldType:'int',IsOutput:1}
 const mapping=[{rowid:'A',pid:null,Fields:[{...field,AsName:'left'}]},
  {rowid:'B',pid:'A',Fields:[{...field,AsName:'right',...fault?{[fault]:fault==='IsOutput'?2:'changed'}:{}}]}]
 const output=['A','B'].map(id=>({rowid:`${id}:F`,pid:null,Name:id==='A'?'left':fault==='output'?'old':'right',FieldType:'int',Description:'',isParent:false}))
 const nodes=f.http.records['Base_WorkflowNodeDefinition']!
 Object.assign(nodes[1]!,{node_type:'merge',input_mapping:JSON.stringify(mapping),output_mapping:JSON.stringify(output)})
 nodes.push(source('A'),source('B'),source('OTHER'))
 f.http.records['Base_WorkflowConnectors']=['START','OTHER','A','B','N1'].map((sourceID,index)=>({
  rowid:`E${index}`,workflow_id:'W1',sourceID,targetID:['OTHER','A','B','N1','END'][index],params:'[]',
 }))
 f.http.returnedNodes=['START','OTHER','A','B','N1','END']
 await f.ds.getView('Base_WorkflowNodeDefinition')!.refresh()
 await f.ds.getView('Base_WorkflowConnectors')!.refresh()
 return f
}

it.each(['rowid','Name','FieldType','IsOutput','output'])('rejects a stale merge declaration before node and workflow dispatch (%s)',async fault=>{
 const f=await mergeExecutionFixture(fault)
 for(const mode of ['node','workflow'] as const){
  const {id,presentation}=await f.stage(mode)
  expect(presentation.blockedReason).toMatch(/合并来源字段|合并字段输出标志|合并输出与当前输入/)
  await expect(f.save(id)).rejects.toThrow(/合并/)
  expect(f.view.hasUnconfirmedSave).toBe(false)
  f.view.discardPendingChanges([id])
 }
 expect(f.http.executions).toEqual([])
})

it('binds only selected merge sources and checks each actual row without confusing aliases or empty results',async()=>{
 const f=await mergeExecutionFixture(),{id,presentation}=await f.stage()
 expect(presentation.blockedReason).toBeUndefined()
 expect(presentation.groups.map(group=>group.id)).toEqual(['A','B'])
 expect(presentation.groups.map(group=>group.fields.map(field=>field.name))).toEqual([['code'],['code']])
 for(const invalid of [{A:[]},{A:[],B:[{code:1},{}]},{A:[],B:[],OTHER:[]},{A:[{code:1,unmapped:0}],B:[]}]){
  f.view.updateEditingValue(id,'input',JSON.stringify(invalid))
  await expect(f.save(id)).rejects.toThrow(/合并|未声明/)
  expect(f.http.executions).toEqual([])
 }
 const valid={A:[],B:[{code:0},{code:null}]}
 f.view.updateEditingValue(id,'input',JSON.stringify(valid))
 expect((await f.save(id)).success).toBe(true)
 expect(f.http.executions[0]?.data).toEqual({workflowId:'W1',nodeId:'N1',inputParams:valid})
 expect(f.http.executions).toHaveLength(1)
})

it('keeps merge rows service-produced for a complete workflow test',async()=>{
 const f=await mergeExecutionFixture(),{id,presentation}=await f.stage('workflow')
 expect(presentation.blockedReason).toBeUndefined()
 expect((await f.save(id)).success).toBe(true)
 expect(f.http.executions[0]?.data).toEqual({workflowId:'W1',startParams:[]})
})

it.each(['foreign','missing','valid'] as const)('checks merge join fields used only by the connection (%s)',async mode=>{
 const f=await mergeExecutionFixture(),node=f.http.records['Base_WorkflowNodeDefinition']![1]!
 const mapping=JSON.parse(String(node['input_mapping']))
 mapping[0].Fields.push({rowid:'UNMAPPED',Name:'unmapped',FieldType:'int',IsOutput:0})
 mapping[1].JoinType='INNER'
 mapping[1].JoinFilter={Type:'cond',Field:'B.code',Operator:'equal',ValueFun:{Type:'GetTableField',Field:mode==='foreign'?'OTHER.code':'A.unmapped'}}
 node['input_mapping']=JSON.stringify(mapping)
 await f.ds.getView('Base_WorkflowNodeDefinition')!.refresh()
 if(mode==='foreign'){
  for(const kind of ['node','workflow'] as const){
   const {id,presentation}=await f.stage(kind)
   expect(presentation.blockedReason).toContain('合并连接')
   await expect(f.save(id)).rejects.toThrow('合并连接')
   f.view.discardPendingChanges([id])
  }
  expect(f.http.executions).toEqual([])
  return
 }
 const {id,presentation}=await f.stage()
 expect(presentation.blockedReason).toBeUndefined()
 const input={A:[{code:1,unmapped:0},mode==='missing'?{code:2}:{code:2,unmapped:null}],B:[{code:0}]}
 f.view.updateEditingValue(id,'input',JSON.stringify(input))
 if(mode==='missing'){
  await expect(f.save(id)).rejects.toThrow(/合并/)
  expect(f.http.executions).toEqual([])
  expect(f.view.hasUnconfirmedSave).toBe(false)
 }else{
  expect((await f.save(id)).success).toBe(true)
  expect(f.http.executions[0]?.data).toMatchObject({inputParams:input})
 }
})

it.each(['gap','alternate','reversed','skipped'] as const)('checks conditional successor receipt paths (%s)',async kind=>{
 const f=await workflowExecutionFixture(pages)
 f.http.records['Base_DataModel_Relation']=[{rowid:'R',dataSetId:'W1',parentModId:'START',childModId:'N1',
  filter:DataViewFilterCodec.serializeStored(DataViewFilter.condition({field:'enabled',operator:'eq',value:false}))}]
 if(kind==='alternate'){
  f.http.records['Base_WorkflowConnectors']!.push({rowid:'SE',workflow_id:'W1',sourceID:'START',targetID:'END',params:'[]'})
  await f.ds.getView('Base_WorkflowConnectors')!.refresh()
 }
 f.http.returnedNodes=kind==='skipped'?['START']:kind==='reversed'?['END','N1','START']:['START','END']
 const {id,presentation}=await f.stage('workflow')
 expect(presentation.blockedReason).toBeUndefined()
 expect((await f.save(id)).success).toBe(true)
 const expected=kind==='gap'?'partial':'unverified'
 expect(f.view.rows[0]).toMatchObject({commandId:id,completeness:expected,outcome:expected})
 const detail=f.view.rows[0]?.['receiptDetail']
 if(kind==='gap')expect(detail).toContain('回执路径未接通：END')
 else expect(detail).toBe('')
 expect(JSON.parse(String(f.view.rows[0]?.['result']))).toEqual(f.http.returnedNodes.map(nodeId=>expect.objectContaining({nodeId})))
 expect(f.http.executions).toHaveLength(1)
})
