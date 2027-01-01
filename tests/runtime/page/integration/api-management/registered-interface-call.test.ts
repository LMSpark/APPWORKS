// @vitest-environment node
import {afterEach,expect,it,vi} from 'vitest'
import {DataSpaceRuntimeApi,DataSet,DataViewFilterCodec,DataViewFilterLocal,RequestState,bindDataSetCommandSubmit} from '@spark-appworks/spark-data'
import type {DataSpaceDesignApi} from '@/platform-adapters/api'
import {RegisteredInterfaceCallResource,currentInterfaceReceipt} from '@/platform-adapters/resources/integration/api-management/registered-interface-call-resource'
import {HttpClientBase,isRecord,type HttpResponse,type RequestConfig} from '@spark-appworks/spark-utils'

type Row=Record<string,string>
class InterfaceHttp extends HttpClientBase{
 interfaces:Row[]=[{rowid:'I1',ProviderID:'P1',Name:'weather',LinkUrl:'/weather',request:'GET',RequestType:'Body',resultPath:'$.data'},{rowid:'I2',ProviderID:'P1',Name:'upload',LinkUrl:'/upload',request:'POST',RequestType:'FormData',resultPath:''}]
 params:Row[]=[{parid:'A',pid:'I1',parname:'city',parzdtype:'string',testvalue:'wuhan'},{parid:'B',pid:'I1',parname:'opts',parzdtype:'object',testvalue:'{"unit":"c"}'},
  {parid:'C',pid:'I2',parname:'name',parzdtype:'string',testvalue:'a.txt'}]
 calls:RequestConfig[]=[];failure:'none'|'rejected'|'lost'='none'
 callRead?: () => Promise<void>
 parameterRead?: () => Promise<void>
 parameterCount?: number;interfaceCount?:number
 protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>>{
  if(request.url?.startsWith('/api/dataInterface/callApi/')){
   this.calls.push(request)
   await this.callRead?.()
   if(this.failure==='rejected')return{status:200,statusText:'OK',headers:{},data:{Code:500,Message:'结果提取失败'}}
   if(this.failure==='lost')throw Error('lost receipt')
   return{status:200,statusText:'OK',headers:{},data:{Code:200,Result:{temp:20}}}
  }
  const body=request.data;if(!isRecord(body)||!Array.isArray(body['Table'])||!isRecord(body['Table'][0]))throw Error('bad request')
  const table=body['Table'][0], isInterface=table['Name']==='Base_DataServiceInterface'
  if(!isInterface)await this.parameterRead?.()
  const all=isInterface?this.interfaces:this.params
  const filter=table['Filter']?new DataViewFilterLocal(DataViewFilterCodec.decode(table['Filter'])):undefined
  const source=filter?all.filter(row=>filter.matches(row)):all
  const rows=source.map(item=>({...item,lingma_sys_params:{r:[],e:Object.keys(item),h:[],m:[],d:false}}))
  const count=isInterface?this.interfaceCount??rows.length:this.parameterCount??rows.length
  return{status:200,statusText:'OK',headers:{},data:{Code:200,Result:{primaryKeyField:isInterface?'rowid':'parid',allowAdd:true,data:{Items:rows,Count:count}}}}
 }
}
const sets:DataSet[]=[]
afterEach(()=>sets.splice(0).forEach(ds=>ds.destroy()))
const formal=(id:string,name:string,primaryKey:string,fields:string[]):Awaited<ReturnType<DataSpaceDesignApi['readModel']>>=>({id,name,metaName:name,
 sourceName:name,sourceId:'DB',sourceType:'表',primaryKey,businessMain:false,raw:{},
 fields:fields.map(field=>({id:field,modelId:id,name:field,canonicalName:field,type:'varchar',primaryKey:field===primaryKey,
  description:field,output:true,computed:false,order:0,orderType:'',raw:{}}))})
async function fixture(configure:(http:InterfaceHttp)=>void=()=>undefined,assertCurrent=()=>undefined){
 const view={autoLoad:false,commitMode:'staged',queryConfig:{pagination:'none'}}
 const ifields=['rowid','ProviderID','Name','LinkUrl','request','RequestType','resultPath'],pfields=['parid','pid','parname','parzdtype','testvalue']
 const ds=DataSet.fromJson({scenarioId:'EC84',tables:{
  Base_DataServiceInterface:{modelBinding:{modelId:'I',modelName:'Base_DataServiceInterface'},columns:ifields.map(name=>({name,type:'string',isPrimaryKey:name==='rowid'})),views:{default:{...view,queryContext:{providerId:'P1'}}}},
  _Base_ParamList:{modelBinding:{modelId:'P',modelName:'_Base_ParamList'},columns:pfields.map(name=>({name,type:'string',isPrimaryKey:name==='parid'})),
   views:{default:{...view,queryConfig:{allPages:true}}}},
  InterfaceCallRequest:{resourceType:'command',resourceId:RegisteredInterfaceCallResource.resourceId,
   columns:[{name:'commandId',type:'string',isPrimaryKey:true},{name:'interfaceId',type:'string'},{name:'resultFilter',type:'string'},{name:'result',type:'string'}],
   views:{default:view}}},
  viewCascades:[{kind:'query',cascadeId:'selected-interface-parameters',parentTable:'Base_DataServiceInterface',parentViewId:'default',
   childTable:'_Base_ParamList',childViewId:'default',autoLoad:true,filterBindings:[{targetField:'pid',operator:'in'}]}]})
 sets.push(ds)
 const http=new InterfaceHttp();configure(http)
 const headers={'X-AppId':'app-A'},readScope=()=>({token:'scope',headers}),runtime=new DataSpaceRuntimeApi({http,readScope})
 const interfaces=ds.getView('Base_DataServiceInterface')!,parameters=ds.getView('_Base_ParamList')!,command=ds.getView('InterfaceCallRequest')!
 runtime.bindModelView(interfaces,formal('I','Base_DataServiceInterface','rowid',ifields));runtime.bindModelView(parameters,formal('P','_Base_ParamList','parid',pfields))
 const binding=new RegisteredInterfaceCallResource({interfaces,parameters,http,readScope,assertCurrent}).binding(command)
 bindDataSetCommandSubmit(command,binding)
 await interfaces.refresh();await command.refresh()
 const select=(id:string)=>{
  const row=interfaces.rows.find(candidate=>interfaces.getPkKey(candidate)===id)
  if(!row)throw Error('missing fixture interface')
  interfaces.setCurrentRow(row)
  interfaces.setSelectedRows([row])
 }
 select('I1')
 await vi.waitFor(()=>expect(parameters.requestState).toBe(RequestState.Loaded))
 return{interfaces,parameters,command,http,binding,headers,select,save:()=>ds.saveChanges({views:[{tableName:'InterfaceCallRequest',viewId:'default'}]})}
}

it('同轮恢复原值不能复活已失效的采样，迟到的旧证明不影响新调用',async()=>{
 const f=await fixture()
 const run=async()=>{
  await f.command.addRow({interfaceId:'I1',resultFilter:'$.data'})
  await f.save()
  f.command.setCurrentRow(f.command.rows.at(-1)!)
  const proof=currentInterfaceReceipt(f.command)
  if(!proof)throw Error('未取得原调用证明')
  return proof
 }
 const first=await run()
 f.parameters.updateEditingValue('A','testvalue','changed')
 f.parameters.updateEditingValue('A','testvalue','wuhan')
 expect(currentInterfaceReceipt(f.command)).toBeUndefined()
 expect(f.http.calls).toHaveLength(1)
 const second=await run()
 expect(()=>first.assertCurrent()).toThrow()
 expect(currentInterfaceReceipt(f.command)).toBe(second)
 expect(f.http.calls).toHaveLength(2)
})
it('calls a json interface once with current test values and keeps the output text as the receipt',async()=>{
 const f=await fixture()
 f.parameters.updateEditingValue('A','testvalue','beijing')
 await f.command.addRow({interfaceId:'I1',resultFilter:'$.data'});expect(f.http.calls).toEqual([])
 await f.save()
 expect(f.http.calls).toHaveLength(1)
 expect(f.http.calls[0]).toMatchObject({url:'/api/dataInterface/callApi/Body',params:{qy_provider:'P1',qy_api:'weather'},
  data:{qy_client_param:{city:'beijing',opts:{unit:'c'}},qy_is_filter:'$.data'}})
 expect(f.command.rows[0]).toMatchObject({interfaceId:'I1',result:JSON.stringify({temp:20},null,2)})
})
it('sends form fields and the result filter as FormData for a FormData interface',async()=>{
 const f=await fixture();f.select('I2')
 await vi.waitFor(()=>expect(f.parameters.rows.map(row=>row['parid'])).toEqual(['C']))
 await f.command.addRow({interfaceId:'I2'});await f.save()
 const data=f.http.calls[0]?.data
 expect(f.http.calls[0]?.url).toBe('/api/dataInterface/callApi/FormData')
 expect(data instanceof FormData?[...data.entries()]:data).toEqual([['qy_provider','P1'],['qy_api','upload'],['name','a.txt'],['qy_is_filter','$']])
})
it('refuses unsaved interface identity and invalid json test values before staging',async()=>{
 const f=await fixture(http=>{http.params[1]={...http.params[1]!,testvalue:'{bad'}})
 await expect(f.command.addRow({interfaceId:'I1'})).rejects.toThrow('不是有效JSON')
 f.select('I2')
 await vi.waitFor(()=>expect(f.parameters.rows.map(row=>row['parid'])).toEqual(['C']))
 f.interfaces.updateEditingValue('I2','Name','renamed')
 await expect(f.command.addRow({interfaceId:'I2'})).rejects.toThrow('INTERFACE_CALL_SOURCE')
 expect(f.command.rows).toEqual([]);expect(f.http.calls).toEqual([])
})
it('refuses an unqueried parameter view and an authorized parameter query that failed',async()=>{
 const f=await fixture()
 f.parameters.resetState()
 await expect(f.command.addRow({interfaceId:'I1'})).rejects.toThrow('INTERFACE_CALL_PARAMETERS')
 f.http.parameterRead=async()=>{throw Error('parameter query unavailable')}
 await f.parameters.refresh().catch(()=>undefined)
 expect(f.parameters.requestState).toBe(RequestState.Failed)
 await expect(f.command.addRow({interfaceId:'I1'})).rejects.toThrow('INTERFACE_CALL_PARAMETERS')
 expect(f.command.rows).toEqual([])
 expect(f.http.calls).toEqual([])
})
it('refuses the selected interface while its new parameter query is in flight',async()=>{
 const f=await fixture()
 let release=()=>{}
 f.http.parameterRead=()=>new Promise<void>(resolve=>{release=resolve})
 try{
  f.select('I2')
  await vi.waitFor(()=>expect(f.parameters.requestState).toBe(RequestState.Loading))
  await expect(f.command.addRow({interfaceId:'I2'})).rejects.toThrow('INTERFACE_CALL_PARAMETERS')
  expect(f.http.calls).toEqual([])
 }finally{release()}
})
it('refuses a prepared command after the parameter proof is replaced by a same-value query',async()=>{
 const f=await fixture()
 await f.command.addRow({interfaceId:'I1'})
 await f.parameters.refresh()
 await expect(f.save()).rejects.toThrow('DATA_VIEW_READ_RESULT')
 expect(f.http.calls).toEqual([])
})
it('refuses an incomplete collection and a completed collection for multiple interfaces',async()=>{
 const f=await fixture()
 f.http.parameterCount=3
 await f.parameters.refresh().catch(()=>undefined)
 expect(f.parameters.requestState).toBe(RequestState.Failed)
 await expect(f.command.addRow({interfaceId:'I1'})).rejects.toThrow('INTERFACE_CALL_PARAMETERS')
 delete f.http.parameterCount
 f.interfaces.setSelectedRows(f.interfaces.rows)
 await vi.waitFor(()=>expect(f.parameters.rows.map(row=>row['parid'])).toEqual(['A','B','C']))
 await expect(f.command.addRow({interfaceId:'I1'})).rejects.toThrow('INTERFACE_CALL_PARAMETERS')
 expect(f.http.calls).toEqual([])
})
it('accepts an independently proved empty parameter collection for the selected interface',async()=>{
 const f=await fixture(http=>{http.params=[]})
 expect(f.parameters.countReported).toBe(true)
 await f.command.addRow({interfaceId:'I1'})
 await f.save()
 expect(f.http.calls[0]?.data).toMatchObject({qy_client_param:{}})
})
it.each(['I1','I2'])('keeps a generic service error for %s unconfirmed without resending',async interfaceId=>{
 const f=await fixture(http=>{http.failure='rejected'});f.select(interfaceId)
 await vi.waitFor(()=>expect(f.parameters.rows.map(row=>row['parid'])).toEqual(interfaceId==='I1'?['A','B']:['C']))
 await f.command.addRow({interfaceId})
 await expect(f.save()).rejects.toThrow('接口调用结果未知，不重新发送：结果提取失败')
 await expect(f.save()).rejects.toThrow('结果未知')
 expect(f.http.calls).toHaveLength(1);expect(f.command.hasUnconfirmedSave).toBe(true)
})
it('does not attach a late receipt after the captured parameter query has been replaced',async()=>{
 const f=await fixture()
 let release=()=>{}
 f.http.callRead=()=>new Promise<void>(resolve=>{release=resolve})
 await f.command.addRow({interfaceId:'I1'})
 const save=f.save()
 const asserted=expect(save).rejects.toThrow('接口调用结果未知')
 try {
  await vi.waitFor(()=>expect(f.http.calls).toHaveLength(1))
  await f.parameters.refresh()
 } finally {
  release()
 }
 await asserted
 await expect(f.save()).rejects.toThrow('结果未知')
 expect(f.http.calls).toHaveLength(1);expect(f.command.hasUnconfirmedSave).toBe(true)
})
it('treats a lost receipt as unknown, never resends it and allows abandoning it',async()=>{
 const f=await fixture(http=>{http.failure='lost'});await f.command.addRow({interfaceId:'I1'})
 await expect(f.save()).rejects.toThrow('不重新发送');await expect(f.save()).rejects.toThrow('结果未知')
 expect(f.http.calls).toHaveLength(1);expect(f.command.hasUnconfirmedSave).toBe(true);expect(f.binding.allowAbandonUnconfirmed).toBe(true)
})


it('keeps a request interceptor rejection outside the registered interface dispatch',async()=>{
 const f=await fixture()
 await f.command.addRow({interfaceId:'I1'})
 const remove=f.http.interceptors.request.use({beforeDispatch:config=>{if(!config.url?.startsWith('/api/dataInterface/callApi/'))return undefined;
  throw Error('interface request blocked before transport')
 }})
 try {
  await expect(f.save()).rejects.toThrow('interface request blocked before transport')
  expect(f.http.calls).toHaveLength(0)
  expect(f.command.hasUnconfirmedSave).toBe(false)
 } finally {
  remove()
 }
 await f.save()
 expect(f.http.calls).toHaveLength(1)
})

it('rechecks the original scope at the registered interface dispatch',async()=>{
 let current=true
 const f=await fixture(undefined,()=>{
  if(!current)throw Error('interface scope changed before transport')
 })
 await f.command.addRow({interfaceId:'I1'})
 const remove=f.http.interceptors.request.use({beforeDispatch:config=>{if(!config.url?.startsWith('/api/dataInterface/callApi/'))return undefined;
  current=false
 }})
 try {
  await expect(f.save()).rejects.toThrow('interface scope changed before transport')
  expect(f.http.calls).toHaveLength(0)
  expect(f.command.hasUnconfirmedSave).toBe(false)
 } finally {
  remove()
 }
})

it.each(['应用','名称','参数定义','测试值','过滤'] as const)('派发前变更%s时不发送原调用',async change=>{
 const f=await fixture()
 await f.command.addRow({interfaceId:'I1',resultFilter:'$.data'})
 const remove=f.http.interceptors.request.use({beforeDispatch:config=>{if(!config.url?.startsWith('/api/dataInterface/callApi/'))return undefined;
  if(change==='应用')f.headers['X-AppId']='app-B'
  if(change==='名称')f.interfaces.updateEditingValue('I1','Name','other')
  if(change==='参数定义')f.parameters.updateEditingValue('A','parname','other')
  if(change==='测试值')f.parameters.updateEditingValue('A','testvalue','shanghai')
  if(change==='过滤')f.interfaces.updateEditingValue('I1','resultPath','$.other')
 }})
 try{
  await expect(f.save()).rejects.toThrow('INTERFACE_CALL_')
  expect(f.http.calls).toHaveLength(0)
  expect(f.command.hasUnconfirmedSave).toBe(false)
 }finally{remove()}
})

it('派发后编辑测试值不把原次结果附到新输入，也不重发',async()=>{
 const f=await fixture()
 f.http.callRead=async()=>{f.parameters.updateEditingValue('A','testvalue','new')}
 await f.command.addRow({interfaceId:'I1'})
 await expect(f.save()).rejects.toThrow('结果未知')
 await expect(f.save()).rejects.toThrow('结果未知')
 expect(f.http.calls).toHaveLength(1)
 expect(f.command.hasUnconfirmedSave).toBe(true)
 expect(f.command.rows[0]?.['result']).toBeFalsy()
})

it.each(['qy_api','qy_provider','qy_is_filter'])('保留字段 %s 在 Body 内属于独立业务参数',async field=>{
 const f=await fixture(http=>{http.params[0]={...http.params[0]!,parname:field}})
 await f.command.addRow({interfaceId:'I1',resultFilter:'$.data'})
 await f.save()
 expect(f.http.calls).toHaveLength(1)
 expect(f.http.calls[0]?.data).toMatchObject({qy_client_param:{[field]:'wuhan'},qy_is_filter:'$.data'})
})

it.each(['','Body/Json','Body/FormData',' Body ','Multipart'])('调用合同拒绝未知请求类型 %s',async RequestType=>{
 const f=await fixture(http=>{http.interfaces[0]={...http.interfaces[0]!,RequestType}})
 await expect(f.command.addRow({interfaceId:'I1'})).rejects.toThrow('请求类型')
 expect(f.command.rows).toEqual([])
 expect(f.http.calls).toEqual([])
})
it.each([
 ['Body','object','{"a":1,"a":2}'],['FormData','array','[{"n":1,"n":2}]'],
 ['Body','object','[]'],['Body','object','null'],['Body','object','false'],['Body','array','{}'],
 ['Body','array','0'],['FormData','array','{}'],['FormData','object','[]'],['FormData','array','null'],
])('调用合同校验 %s 的 %s 结构 %s',async(RequestType,parzdtype,testvalue)=>{
 const f=await fixture(http=>{
  http.interfaces[0]={...http.interfaces[0]!,RequestType}
  http.params[1]={...http.params[1]!,parzdtype,testvalue}
 })
 await expect(f.command.addRow({interfaceId:'I1'})).rejects.toThrow('JSON')
 expect(f.command.rows).toEqual([])
 expect(f.http.calls).toEqual([])
})
it.each(['Body','FormData'])('参数名原样交付且不得重名 %s',async RequestType=>{
 const field='__proto__'
 const make=(repeat:boolean)=>fixture(http=>{
  http.interfaces[0]={...http.interfaces[0]!,RequestType}
  http.params[0]={...http.params[0]!,parname:field}
  if(repeat)http.params[1]={...http.params[1]!,parname:field}
 })
 const f=await make(false)
 f.parameters.updateEditingValue('A','testvalue','武汉')
 await f.command.addRow({interfaceId:'I1',resultFilter:'$.data'})
 await f.save()
 expect(f.http.calls).toHaveLength(1)
 const data=f.http.calls[0]?.data
 if(RequestType==='FormData'){
  if(!(data instanceof FormData))throw Error('缺少表单')
  expect(data.getAll(field)).toEqual(['武汉'])
 }else{
  if(!isRecord(data)||!isRecord(data['qy_client_param']))throw Error('缺少参数对象')
  const params=data['qy_client_param']
  expect(Object.hasOwn(params,field)).toBe(true)
  expect(params[field]).toBe('武汉')
 }
 const duplicate=await make(true)
 await expect(duplicate.command.addRow({interfaceId:'I1',resultFilter:'$.data'})).rejects.toThrow('重复')
 expect(duplicate.http.calls).toHaveLength(0)
})

it.each(['Body','FormData'])('调用合同保留 %s 文字空格并按正文承载数组',async RequestType=>{
 const raw=' [0, false, null, " x "] ',city='  武汉  '
 const f=await fixture(http=>{
  http.interfaces[0]={...http.interfaces[0]!,RequestType}
  http.params[1]={...http.params[1]!,parzdtype:'array',testvalue:raw}
 })
 f.parameters.updateEditingValue('A','testvalue',city)
 await f.command.addRow({interfaceId:'I1',resultFilter:'$.data'})
 await f.save()
 expect(f.http.calls).toHaveLength(1)
 const data=f.http.calls[0]?.data
 if(RequestType==='Body')expect(data).toEqual({qy_client_param:{city,opts:[0,false,null,' x ']},qy_is_filter:'$.data'})
 else expect(data instanceof FormData?[...data.entries()]:data).toEqual([['qy_provider','P1'],['qy_api','weather'],['city',city],['opts',raw],['qy_is_filter','$.data']])
})
it('调用合同捕获后仅文字空格变化也不得派发',async()=>{
 const f=await fixture()
 await f.command.addRow({interfaceId:'I1'})
 f.parameters.updateEditingValue('A','testvalue',' wuhan ')
 await expect(f.save()).rejects.toThrow('输入参数已变化')
 expect(f.command.hasUnconfirmedSave).toBe(false)
 expect(f.http.calls).toEqual([])
})

it.each(['同名','换键','改名','路径','方法','正文','换提供方'])('调用寻址拒绝暂存后变化 %s',async change=>{
 const f=await fixture()
 await f.command.addRow({interfaceId:'I1'})
 const source=f.http.interfaces[0]!
 if(change==='同名')f.http.interfaces.push({...source,rowid:'I9'})
 if(change==='换键')source['rowid']='I9'
 if(change==='改名')source['Name']='other'
 if(change==='路径')source['LinkUrl']='/other'
 if(change==='方法')source['request']='POST'
 if(change==='正文')source['RequestType']='FormData'
 if(change==='换提供方')source['ProviderID']='P9'
 await expect(f.save()).rejects.toThrow('INTERFACE_CALL_ADDRESS')
 expect(f.http.calls).toEqual([])
 expect(f.command.hasUnconfirmedSave).toBe(false)
})
it('调用寻址允许不同提供方同名并仅发送原请求',async()=>{
 const f=await fixture()
 f.http.interfaces.push({...f.http.interfaces[0]!,ProviderID:'P2',rowid:'I9'})
 await f.command.addRow({interfaceId:'I1'})
 await f.save()
 expect(f.http.calls).toHaveLength(1)
 expect(f.http.calls[0]?.params).toEqual({qy_provider:'P1',qy_api:'weather'})
})

it('调用寻址查询结果不完整时不派发',async()=>{
 const f=await fixture()
 await f.command.addRow({interfaceId:'I1'})
 f.http.interfaceCount=2
 await expect(f.save()).rejects.toThrow()
 expect(f.http.calls).toEqual([])
 expect(f.command.hasUnconfirmedSave).toBe(false)
})

it.each(['新增','移走','换键','重名','改名','类型','缺页','读取失败','等待改值','本地参数键','本地接口键'])('P19 参数复查拦截%s且不占用未知命令',async change=>{
 for(const RequestType of ['Body','FormData']){
  const f=await fixture(http=>{http.interfaces[0]!['RequestType']=RequestType})
  const original=f.parameters.rows[0]!
  await f.command.addRow({interfaceId:'I1',resultFilter:'$.data'})
  const first=f.http.params[0]!
  if(change==='新增')f.http.params.push({...first,parid:'D',parname:'new'})
  if(change==='移走')first['pid']='I2'
  if(change==='换键')first['parid']='Z'
  if(change==='重名')first['parname']='opts'
  if(change==='改名')first['parname']='new'
  if(change==='类型')first['parzdtype']='array'
  if(change==='缺页')f.http.parameterCount=3
  if(change==='读取失败')f.http.parameterRead=async()=>{throw Error('读取失败')}
  if(change==='等待改值')f.http.parameterRead=async()=>{f.parameters.updateEditingValue('A','testvalue','changed')}
  if(change==='本地参数键')original['parid']='Z'
  if(change==='本地接口键')f.interfaces.currentRow!['rowid']='I2'
  await expect(f.save()).rejects.toThrow()
  expect(f.http.calls).toHaveLength(0)
  expect(f.command.hasUnconfirmedSave).toBe(false)
  expect(f.parameters.rows[0]).toBe(original)
 }
})

it('P19 参数复查按键对账，保留本次测试值，允许无关接口变化和乱序',async()=>{
 const f=await fixture()
 const first=f.parameters.rows[0]
 f.parameters.updateEditingValue('A','testvalue','本次输入')
 await f.command.addRow({interfaceId:'I1',resultFilter:'$.data'})
 f.http.params[0]!['testvalue']='其他会话测试值'
 f.http.params[2]!['parname']='city'
 f.http.params.reverse()
 const read=vi.fn(async()=>{})
 f.http.parameterRead=read
 await f.save()
 expect(read).toHaveBeenCalledOnce()
 expect(f.parameters.rows[0]).toBe(first)
 expect(f.http.calls).toHaveLength(1)
 expect(f.http.calls[0]?.data).toMatchObject({qy_client_param:{city:'本次输入'}})
})
it('P19 参数复查期间切换执行域不调用',async()=>{
 const f=await fixture()
 await f.command.addRow({interfaceId:'I1'})
 f.http.parameterRead=async()=>{f.headers['X-AppId']='app-B'}
 await expect(f.save()).rejects.toThrow()
 expect(f.command.hasUnconfirmedSave).toBe(false)
 expect(f.http.calls).toEqual([])
})
it.each(['参数','接口'])('P19 参数复查后已派发但%s键变化时不展示也不重发',async source=>{
 const f=await fixture()
 f.http.callRead=async()=>{
  if(source==='参数')f.parameters.rows[0]!['parid']='Z'
  else f.interfaces.currentRow!['rowid']='I2'
 }
 await f.command.addRow({interfaceId:'I1'})
 await expect(f.save()).rejects.toThrow('结果未知')
 await expect(f.save()).rejects.toThrow('结果未知')
 expect(f.command.rows[0]?.['result']).toBeFalsy()
 expect(f.command.hasUnconfirmedSave).toBe(true)
 expect(f.http.calls).toHaveLength(1)
})

it.each(['lost','rejected'] as const)('P19 表单派发 %s 后仍按原次待核且不重复调用',async failure=>{
 const f=await fixture(http=>{http.failure=failure})
 f.select('I2')
 await vi.waitFor(()=>expect(f.parameters.rows.map(row=>row['parid'])).toEqual(['C']))
 await f.command.addRow({interfaceId:'I2'})
 await expect(f.save()).rejects.toThrow('结果未知')
 await expect(f.save()).rejects.toThrow('结果未知')
 expect(f.command.hasUnconfirmedSave).toBe(true)
 expect(f.http.calls).toHaveLength(1)
 const request=f.http.calls[0]!
 expect(request.params?.['qy_provider']).toBeUndefined()
 expect(request.params?.['qy_api']).toBeUndefined()
 const form=request.data
 if(!(form instanceof FormData))throw Error('未按表单派发')
 expect(form.getAll('qy_provider')).toEqual(['P1'])
 expect(form.getAll('qy_api')).toEqual(['upload'])
 expect(form.getAll('qy_is_filter')).toEqual(['$'])
})

it.each(['qy_provider','qy_api'])('P19 表单寻址字段 %s 不接受同名业务输入',async field=>{
 const f=await fixture(http=>{http.params[2]!['parname']=` ${field} `})
 f.select('I2')
 await vi.waitFor(()=>expect(f.parameters.rows.map(row=>row['parid'])).toEqual(['C']))
 await expect(f.command.addRow({interfaceId:'I2'})).rejects.toThrow('寻址字段冲突')
 expect(f.command.rows).toEqual([])
 expect(f.http.calls).toEqual([])
 expect(f.command.hasUnconfirmedSave).toBe(false)
})
it.each(['参数','过滤','接口','切域'] as const)('P19 迟到异常在%s变化后不携带原次业务明细',async change=>{
 const f=await fixture()
 await f.command.addRow({interfaceId:'I1',resultFilter:'$.data'})
 const key=f.command.getPkKey(f.command.rows[0]!)
 f.http.callRead=async()=>{
  if(change==='参数')f.parameters.updateEditingValue('A','testvalue','other')
  if(change==='过滤')f.interfaces.updateEditingValue('I1','resultPath','$.changed')
  if(change==='接口')f.select('I2')
  if(change==='切域')f.headers['X-AppId']='app-B'
  throw Error('old-response-only')
 }
 await expect(f.save()).rejects.toThrow('接口调用结果未知，不重新发送，请在原执行域核对原请求')
 expect(f.command.hasUnconfirmedSave).toBe(true)
 expect(f.command.dataSet?.saveJournal.views).toMatchObject([{state:'unknown',ids:[key]}])
 expect(f.command.rows[0]?.['result']).toBeFalsy()
 expect(f.http.calls).toHaveLength(1)
})