// @vitest-environment node
import {afterEach,describe,expect,it} from 'vitest'
import {DataSet,bindDataSetCommandSubmit} from '@spark-appworks/spark-data'
import {HttpClientBase,type HttpResponse,type RequestConfig} from '@spark-appworks/spark-utils'
import {WorkflowExecutionResource} from '@/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource'

class Http extends HttpClientBase{
 readonly requests:RequestConfig[]=[]
 response:unknown={Code:200,Result:{workflowId:'W',nodeId:'N',status:'SUCCESS',count:1,output:[{value:0}]}}
 fail=false
 constructor(){super({retry:2,retryDelay:0})}
 protected override async executeRequest(config:RequestConfig):Promise<HttpResponse<unknown>>{
  this.requests.push(config);if(this.fail)throw Error('response lost')
  return {data:this.response,status:200,statusText:'OK',headers:{}}
 }
}
const sets:DataSet[]=[]
afterEach(()=>sets.splice(0).forEach(ds=>ds.destroy()))
async function fixture(graph?:()=>Readonly<{workflowId:string;nodeIds:readonly string[];requiredNodeIds:readonly string[];conditional:boolean}>,prepare=async(_input:Readonly<{mode:'node'|'workflow';nodeId:string}>)=>{},headers:Record<string,string>={'X-AppId':'APP','tenant-id':'A'}){
 const ds=DataSet.fromJson({scenarioId:'S',tables:{WorkflowExecution:{resourceType:'command',resourceId:'workflow:execution-test',columns:['commandId','mode','nodeId','input','outcome','completeness','receiptDetail','result'].map(name=>({name,type:'string',isPrimaryKey:name==='commandId'})),views:{default:{autoLoad:false,commitMode:'staged',queryConfig:{pagination:'none'}}}}}});sets.push(ds)
 const http=new Http();let scope='current'
 const guard=()=>{if(scope!=='current')throw Error('stale')}
 const resource=new WorkflowExecutionResource({http,prepare:async input=>{await prepare(input);return{workflowId:'W',...(graph?{graph:graph()}:{}),assertCurrent:guard}},onPrepareInput:()=>undefined,readScope:()=>({token:scope,headers}),guard})
 const view=ds.getView('WorkflowExecution')!;bindDataSetCommandSubmit(view,resource.binding(view));await view.refresh()
 const save=()=>ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId}]})
 return {ds,http,resource,view,save,invalidate:()=>{scope='other'}}
}
describe('native data workflow execution resource',()=>{

 it('keeps a blocked workflow request outside the actual transport',async()=>{
  const f=await fixture()
  await f.view.addRow({mode:'node',nodeId:'N',input:'{}'})
  const remove=f.http.interceptors.request.use({beforeDispatch:()=>{throw Error('before transport')}})
  try {
   await expect(f.save()).rejects.toThrow('before transport')
   expect(f.http.requests).toHaveLength(0)
   expect(f.view.hasUnconfirmedSave).toBe(false)
  } finally {remove()}
  expect((await f.save()).success).toBe(true)
  expect(f.http.requests).toHaveLength(1)
 })
 it('rechecks the captured workflow before actual transport if request interception changes scope',async()=>{
  const f=await fixture()
  await f.view.addRow({mode:'node',nodeId:'N',input:'{}'})
  const remove=f.http.interceptors.request.use({beforeDispatch:()=>{f.invalidate()}})
  try {
   const attempt=await f.save().catch(cause=>cause)
   expect(f.http.requests).toHaveLength(0)
   expect(f.view.hasUnconfirmedSave).toBe(false)
   expect(attempt).toMatchObject({message:expect.stringContaining('scope已失效')})
  } finally {remove()}
 })

 it('binds the already declared command view without constructing a table or requiring a target during assembly',async()=>{
  const f=await fixture();expect(Object.keys(f.ds.tables)).toEqual(['WorkflowExecution'])
  expect(f.ds.getView('WorkflowExecution')).toBe(f.view);expect(f.view.dataTable?.resourceId).toBe('workflow:execution-test')
  expect(f.http.requests).toEqual([])
 })
 it('passes the captured parsed command input to the pre-dispatch validator',async()=>{
  let captured:unknown
  const {view,save}=await fixture(undefined,async input=>{captured=input})
  await view.addRow({mode:'node',nodeId:'N',input:'{"START":[{"value":0}]}'})
  await save();expect(captured).toMatchObject({mode:'node',nodeId:'N',input:{START:[{value:0}]}})
 })
 it.each(['node','workflow'] as const)('validates %s inside the DataSet command adapter before dispatch',async mode=>{
  const calls:Array<Readonly<{mode:'node'|'workflow';nodeId:string}>>=[]
  const {ds,http,view}=await fixture(undefined,async input=>{calls.push(input);throw Error('invalid saved operation')})
  await view.addRow({mode,nodeId:mode==='node'?'N':'',input:mode==='node'?'{}':'[]'})
  await expect(ds.saveChanges()).rejects.toThrow('invalid saved operation')
  expect(calls).toEqual([{commandId:expect.any(String),mode,nodeId:mode==='node'?'N':'',input:mode==='node'?{}:[]}]);expect(http.requests).toHaveLength(0);expect(view.hasUnconfirmedSave).toBe(false)
 })
 it('confirms a complete unconditional workflow only when every captured required node reports success',async()=>{
  const {http,view,save}=await fixture(()=>({workflowId:'W',nodeIds:['START','N','END'],requiredNodeIds:['START','N','END'],conditional:false}))
  http.response={Code:200,Result:['START','N','END'].map(nodeId=>({workflowId:'W',nodeId,status:'SUCCESS',count:0,output:[]}))}
  await view.addRow({mode:'workflow',nodeId:'',input:'[{"value":0,"enabled":false}]'});expect((await save()).success).toBe(true)
  expect(view.rows[0]).toMatchObject({outcome:'success',completeness:'complete'})
 })
 it.each([{conditional:false,expected:'partial'},{conditional:true,expected:'unverified'}])('does not claim workflow success from a successful subset: $expected',async({conditional,expected})=>{
  const {http,view,save}=await fixture(()=>({workflowId:'W',nodeIds:['START','N','END'],requiredNodeIds:conditional?['START']:['START','N','END'],conditional}))
  http.response={Code:200,Result:[{workflowId:'W',nodeId:'START',status:'SUCCESS',count:0,output:[]}]}
  await view.addRow({mode:'workflow',nodeId:'',input:'[]'});expect((await save()).success).toBe(true)
  expect(view.rows[0]?.['outcome']).toBe(expected);expect(view.hasUnconfirmedSave).toBe(false)
 })
 it.each(['all','failed','missing-required'])('keeps conditional branch evidence separate from returned nodes (%s)',async mode=>{
  const {http,view,save}=await fixture(()=>({workflowId:'W',nodeIds:['START','N','END'],requiredNodeIds:['START'],conditional:true}))
  const results=(mode==='missing-required'?['N','END']:['START','N','END']).map(nodeId=>({
   workflowId:'W',nodeId,status:nodeId==='N'&&mode==='failed'?'FAILED':'SUCCESS',count:0,output:[]}))
  http.response={Code:200,Result:results}
  await view.addRow({mode:'workflow',nodeId:'',input:'[]'})
  expect((await save()).success).toBe(true)
  const completeness=mode==='missing-required'?'partial':'unverified'
  expect(view.rows[0]).toMatchObject({outcome:mode==='failed'?'failed':completeness,completeness})
  expect(JSON.parse(String(view.rows[0]?.['result']))).toEqual(results)
  expect(view.hasUnconfirmedSave).toBe(false);expect(http.requests).toHaveLength(1)
 })
 it('rejects a same-workflow result for a node outside the captured graph',async()=>{
  const {http,view,save}=await fixture(()=>({workflowId:'W',nodeIds:['N'],requiredNodeIds:['N'],conditional:false}))
  http.response={Code:200,Result:[{workflowId:'W',nodeId:'FOREIGN',status:'SUCCESS',count:0,output:[]}]}
  await view.addRow({mode:'workflow',nodeId:'',input:'[]'})
  await expect(save()).rejects.toThrow('执行结果身份');expect(view.hasUnconfirmedSave).toBe(true)
 })
 it('keeps permission receipts out of the presented execution result while preserving business values',async()=>{
  const {http,view,save}=await fixture()
  http.response={Code:200,Result:{workflowId:'W',nodeId:'N',status:'SUCCESS',count:1,output:[{value:0,lingma_sys_key:'private-receipt',children:[{value:false,lingma_sys_params:{r:['hidden']}}]}]}}
  await view.addRow({mode:'node',nodeId:'N',input:'{}'});expect((await save()).success).toBe(true)
  const text=String(view.rows[0]?.['result']);expect(text).not.toContain('private-receipt');expect(text).not.toContain('lingma_sys_')
  expect(JSON.parse(text).output).toEqual([{value:0,children:[{value:false}]}])
 })

 it.each(['node','workflow'] as const)('keeps a %s receipt with an array status unknown without repeating execution',async mode=>{
  const {http,view,save}=await fixture(()=>({workflowId:'W',nodeIds:['N'],requiredNodeIds:['N'],conditional:false}))
  const result={workflowId:'W',nodeId:'N',status:['FAILED'],count:0,output:null}
  http.response={Code:200,Result:mode==='node'?result:[result]}
  await view.addRow({mode,nodeId:mode==='node'?'N':'',input:mode==='node'?'{}':'[]'})
  await expect(save()).rejects.toThrow('执行结果身份')
  expect(view.hasUnconfirmedSave).toBe(true)
  expect(view.rows[0]?.['outcome']).toBeUndefined()
  await expect(save()).rejects.toThrow('服务未提供')
  expect(http.requests).toHaveLength(1)
 })

 it.each([
  {mode:'node',count:2,output:[{value:0}],status:'SUCCESS',expected:'unverified'},
  {mode:'node',count:0,output:[{enabled:false}],status:'SUCCESS',expected:'unverified'},
  {mode:'node',count:0,output:null,status:'SUCCESS',expected:'unverified'},
  {mode:'workflow',count:3,output:[],status:'SUCCESS',expected:'unverified'},
  {mode:'workflow',count:1,output:null,status:'FAILED',expected:'failed'},
 ])('preserves a returned count without certifying unmatched output: %j',async({mode,count,output,status,expected})=>{
  const {http,view,save}=await fixture(()=>({workflowId:'W',nodeIds:['START','N'],requiredNodeIds:['START','N'],conditional:false}))
  const node={workflowId:'W',nodeId:'N',status,count,output}
  const result=mode==='node'?node:[{workflowId:'W',nodeId:'START',status:'SUCCESS',count:0,output:[]},node]
  http.response={Code:200,Result:result}
  await view.addRow({mode,nodeId:mode==='node'?'N':'',input:mode==='node'?'{}':'[]'})
  expect((await save()).success).toBe(true)
  expect(view.rows[0]).toMatchObject({outcome:expected,completeness:'unverified'})
  expect(JSON.parse(String(view.rows[0]?.['result']))).toEqual(result)
  expect(view.hasUnconfirmedSave).toBe(false)
  expect(http.requests).toHaveLength(1)
 })
 it('keeps a receipt with a fractional output count unknown',async()=>{
  const {http,view,save}=await fixture()
  http.response={Code:200,Result:{workflowId:'W',nodeId:'N',status:'SUCCESS',count:0.5,output:[]}}
  await view.addRow({mode:'node',nodeId:'N',input:'{}'})
  await expect(save()).rejects.toThrow('执行结果身份')
  expect(view.hasUnconfirmedSave).toBe(true)
  expect(http.requests).toHaveLength(1)
 })
 it('recognizes the explicit nonexistent target rejection without recording an execution unknown',async()=>{
  const {http,view,save}=await fixture();http.response={Code:1003,Message:'[1003] 节点不存在：N',Result:null}
  await view.addRow({mode:'node',nodeId:'N',input:'{}'})
  await expect(save()).rejects.toThrow('节点不存在')
  expect(view.hasUnconfirmedSave).toBe(false);expect(http.requests).toHaveLength(1)
 })
 it('submits the original node input map once through a semantic command resource, preserving zero and false',async()=>{
  const {http,view,save}=await fixture()
  await view.addRow({mode:'node',nodeId:'N',input:JSON.stringify({START:[{value:0,enabled:false,text:'',nullable:null}]})})
  expect((await save()).success).toBe(true)
  expect(http.requests).toHaveLength(1)
  expect(http.requests[0]).toMatchObject({url:'/api/Workflow/runSingleNodeTest',method:'POST',retry:0,data:{workflowId:'W',nodeId:'N',inputParams:{START:[{value:0,enabled:false,text:'',nullable:null}]}}})
  expect(view.dataTable?.resourceType).toBe('command')
  expect(view.rows[0]).toMatchObject({outcome:'success'})
  expect(JSON.parse(String(view.rows[0]?.['result']))).toMatchObject({output:[{value:0}]})
 })
 it('keeps unknown execution captured and never repeats POST or claims a readback protocol',async()=>{
  const {http,view,save}=await fixture();http.fail=true
  await view.addRow({mode:'node',nodeId:'N',input:'{}'})
  await expect(save()).rejects.toThrow('结果未知');expect(view.hasUnconfirmedSave).toBe(true)
  expect(view.abandonUnconfirmedSave()).toBe(false);await expect(view.discardAndReload()).rejects.toThrow('DATA_VIEW_DISCARD_UNCONFIRMED')
  await expect(save()).rejects.toThrow('服务未提供');await expect(save()).rejects.toThrow('服务未提供')
  expect(http.requests).toHaveLength(1);expect(view.hasUnconfirmedSave).toBe(true)
 })
 it('preserves one complete start row and exposes failed workflow results without calling them success',async()=>{
  const {http,view,save}=await fixture()
  http.response={Code:200,Result:[{workflowId:'W',nodeId:'N',status:'FAILED',count:0,output:null,errorMsg:'query failed'}]}
  await view.addRow({mode:'workflow',nodeId:'',input:'[{"first":0,"second":false}]'})
  expect((await save()).success).toBe(true)
  expect(http.requests[0]?.data).toEqual({workflowId:'W',startParams:[{first:0,second:false}]})
  expect(view.rows[0]?.['outcome']).toBe('failed')
 })
 it.each(['[]','{"START":[0]}'])('rejects invalid node input %s without a request',async input=>{
  const {http,view,save}=await fixture();await view.addRow({mode:'node',nodeId:'N',input})
  await expect(save()).rejects.toThrow('单节点输入');expect(http.requests).toEqual([]);expect(view.hasUnconfirmedSave).toBe(false)
 })
 it('does not accept a foreign response identity or discard the unknown captured request',async()=>{
  const {http,view,save}=await fixture();http.response={Code:200,Result:{workflowId:'OTHER',nodeId:'N',status:'SUCCESS',count:0,output:[]}}
  await view.addRow({mode:'node',nodeId:'N',input:'{}'})
  await expect(save()).rejects.toThrow('执行结果身份');expect(view.hasUnconfirmedSave).toBe(true)
  await expect(save()).rejects.toThrow('服务未提供');expect(http.requests).toHaveLength(1)
 })
})

it.each([
 {'X-AppId':'APP'},{'tenant-id':'A'},{'X-AppId':'APP','tenant-id':' '},
 {'X-AppId':'APP','tenant-id':'A','visit-tenant-id':'B'},
 {'X-AppId':'APP','tenant-id':'A','x-FirstFolder':'B'},
 {'X-AppId':'APP','tenant-id':'A','x-appid':'OTHER'},
])('does not dispatch a workflow test with missing or conflicting host headers %o',async headers=>{
 const f=await fixture(undefined,undefined,{...headers})
 await f.view.addRow({mode:'workflow',nodeId:'',input:'[]'})
 await expect(f.save()).rejects.toThrow('运行企业与应用身份')
 expect(f.http.requests).toHaveLength(0)
 expect(f.view.hasUnconfirmedSave).toBe(false)
})

it('separates matching workflow and node keys by the running enterprise in the same application',async()=>{
 const run=async(tenant:string)=>{
  const headers={'X-AppId':'APP','tenant-id':tenant,'visit-tenant-id':tenant,'x-FirstFolder':tenant}
  const f=await fixture(undefined,undefined,headers)
  f.http.response={Code:200,Result:{workflowId:'W',nodeId:'N',status:'SUCCESS',count:1,output:[{owner:tenant}]}}
  await f.view.addRow({mode:'node',nodeId:'N',input:'{}'})
  expect((await f.save()).success).toBe(true)
  expect(f.http.requests).toHaveLength(1)
  expect(f.http.requests[0]?.headers).toMatchObject(headers)
  return f.view
 }
 const [a,b]=await Promise.all([run('A'),run('B')])
 expect(JSON.parse(String(a.rows[0]?.['result']))).toMatchObject({output:[{owner:'A'}]})
 expect(JSON.parse(String(b.rows[0]?.['result']))).toMatchObject({output:[{owner:'B'}]})
})
