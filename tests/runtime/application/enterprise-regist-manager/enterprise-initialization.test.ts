// @vitest-environment node
import {afterEach, expect, expectTypeOf, it, vi} from 'vitest'
import type {EnterpriseInitializationApi} from '@/platform-adapters/api/platform/resources/system/enterprise-initialization-api'
import {DataSpaceRuntimeApi,DataSet,bindDataSetCommandSubmit} from '@spark-appworks/spark-data'
import type {DataSpaceDesignApi} from '@/platform-adapters/api'
import {EnterpriseInitializationResource} from '@/platform-adapters/resources/system/enterprise-registration/enterprise-initialization-resource'
import {HttpClientBase,isRecord,type HttpResponse,type RequestConfig} from '@spark-appworks/spark-utils'

type Enterprise={rowid:string;ShortName:string;CheckState:string}
const initializationPath = '/api/Enterprise/initEnt'
class EnterpriseHttp extends HttpClientBase{
 enterprises:Enterprise[]=[{rowid:'E1',ShortName:'acme',CheckState:'0'},{rowid:'E2',ShortName:'beta',CheckState:'1'}]
 fault: 'HTTP 失败' | '异常传输' | null = null
 responseBody?: unknown
 editable=['CheckState'];posts:unknown[]=[];completeOnPost=true;failure:'none'|'forbidden'|'lost'='none'
 acceptance: string | null = '初始化任务提交成功，请耐心等待'
 readbackCount: number | null | undefined
 invalidateAfterAcceptance = false
 invalidateBeforeTransport = false
 protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>>{
  if(request.url===initializationPath){
   this.posts.push(request.params)
   if(this.failure==='forbidden')return{status:200,statusText:'OK',headers:{},data:{Code:403,Message:'只有主租户可以初始化企业'}}
   if(this.completeOnPost)this.enterprises=this.enterprises.map(item=>isRecord(request.params)&&item.ShortName===request.params['entShortName']?{...item,CheckState:'1'}:item)
   if (this.fault) {
    const body = {Code: 200, Type: 'success', Message: 'OK', Result: this.acceptance}
    if (this.fault === '异常传输') throw Object.assign(new Error('HTTP 503'), {name: 'RequestError', config: request, status: 503, response: body})
    return {data: body, status: 503, statusText: 'Unavailable', headers: {}}
   }
   if (this.responseBody !== undefined) return {status: 200, statusText: 'OK', headers: {}, data: this.responseBody}
   if (this.failure === 'lost') throw Error('lost receipt')
   return{status:200,statusText:'OK',headers:{},data:{Code:200,Type:'success',Result:this.acceptance}}
  }
  const body=request.data;if(!isRecord(body)||!Array.isArray(body['Table'])||!isRecord(body['Table'][0]))throw Error('bad request')
  const text=JSON.stringify(body['Table'][0]),targeted=this.enterprises.filter(item=>text.includes(`"${item.rowid}"`))
  const rows=(targeted.length?targeted:this.enterprises).map(item=>({...item,lingma_sys_params:{r:[],e:this.editable,h:[],m:[],d:false}}))
  const count = targeted.length ? this.readbackCount : undefined
  const data = {Items: rows, ...(count === null ? {} : {Count: count ?? rows.length})}
  return{status:200,statusText:'OK',headers:{},data:{Code:200,Result:{primaryKeyField:'rowid',allowAdd:false,data}}}
 }
}
const sets:DataSet[]=[]
afterEach(()=>sets.splice(0).forEach(ds=>ds.destroy()))
async function fixture(configure:(http:EnterpriseHttp)=>void=()=>undefined){
 const filter={field:'rowid',operator:'eq',value:{Type:'GetInputParam',ParamName:'enterpriseId'}}
 const ds=DataSet.fromJson({scenarioId:'5914',tables:{
  enterpriseRows:{modelBinding:{modelId:'ENT',modelName:'Base_Enterprise_Info'},
   columns:[{name:'rowid',type:'string',isPrimaryKey:true},{name:'ShortName',type:'string'},{name:'CheckState',type:'string'}],
   views:{default:{autoLoad:false,commitMode:'staged',queryConfig:{pagination:'none'}},
    initializationReadback:{autoLoad:false,filterExpression:filter,queryConfig:{pagination:'none'}}}},
  EnterpriseInitializationRequest:{resourceType:'command',resourceId:EnterpriseInitializationResource.resourceId,
   columns:[{name:'commandId',type:'string',isPrimaryKey:true},{name:'enterpriseId',type:'string'},{name:'outcome',type:'string'}],
   views:{default:{autoLoad:false,commitMode:'staged',queryConfig:{pagination:'none'}}}}}})
 sets.push(ds)
 const http=new EnterpriseHttp({retry: 2, retryDelay: 1});configure(http)
 const readScope=()=>({token:'scope',headers:{}}),runtime=new DataSpaceRuntimeApi({http,readScope})
 const formal:Awaited<ReturnType<DataSpaceDesignApi['readModel']>>={id:'ENT',name:'Base_Enterprise_Info',metaName:'Base_Enterprise_Info',
  sourceName:'Base_Enterprise_Info',sourceId:'DB',sourceType:'表',primaryKey:'rowid',businessMain:false,raw:{},
  fields:['rowid','ShortName','CheckState'].map(name=>({id:name,modelId:'ENT',name,canonicalName:name,type:'varchar',primaryKey:name==='rowid',
   description:name,output:true,computed:false,order:0,orderType:'',raw:{}}))}
 const list=ds.getView('enterpriseRows')!,readback=ds.getView('enterpriseRows','initializationReadback')!,command=ds.getView('EnterpriseInitializationRequest')!
 runtime.bindModelView(list,formal);runtime.bindModelView(readback,formal)
 const binding=new EnterpriseInitializationResource({list,readback,http,readScope,assertCurrent:()=>{
  if (http.invalidateBeforeTransport) throw Error('fixture scope changed before transport')
  if (http.invalidateAfterAcceptance && http.posts.length > 0) throw Error('fixture scope changed after transport')
 }}).binding(command)
 bindDataSetCommandSubmit(command,binding)
 await list.refresh();await command.refresh()
 return{list,readback,command,http,binding,save:()=>ds.saveChanges({views:[{tableName:'EnterpriseInitializationRequest',viewId:'default'}]})}
}

const acceptedTask = '初始化任务提交成功，请耐心等待'

it('受理回执没有企业键，派发前必须同步复核', () => {
  type Options = Parameters<EnterpriseInitializationApi['submit']>[0]
  type Receipt = Awaited<ReturnType<EnterpriseInitializationApi['submit']>>
  expectTypeOf<Options['beforeDispatch']>().toEqualTypeOf<() => undefined>()
  expectTypeOf<Omit<Options, 'beforeDispatch'>>().not.toExtend<Options>()
  expectTypeOf<Receipt>().toEqualTypeOf<Readonly<{status: 'accepted'; source: 'message' | 'result'}>>()
})

it.each([
  ['服务正文', {Type: 'success', Message: acceptedTask, Result: null}],
  ['序列化省略空结果', {Type: 'success', Message: acceptedTask}],
  ['接口示例', {Type: 'success', Message: 'OK', Result: acceptedTask}],
  ['合同允许缺省类型', {Message: acceptedTask, Result: null}],
  ['合同允许空类型', {Message: acceptedTask, Result: null, Type: null}],
] as const)('企业初始化只接收明确的任务受理回执 %s', async (_, fields) => {
  const f = await fixture(http => {http.responseBody = {Code: 200, ...fields}})
  await f.command.addRow({enterpriseId: 'E1'})
  await f.save()
  expect(f.command.rows[0]).toMatchObject({enterpriseId: 'E1', outcome: 'accepted-admission-observed'})
  expect(f.http.posts).toEqual([{entShortName: 'acme'}])
})

it.each([
  {Code: 200, Type: 'warn', Message: acceptedTask},
  {Code: 200, Type: 'error', Message: acceptedTask},
  {Code: 200, Type: 'success', Message: '操作成功', Result: null},
  {Code: 200, Type: 'success', Result: '操作成功'},
  {Code: 200, Type: 'success', Message: acceptedTask, Result: '冲突'},
  {Code: 200, Type: 'success', Message: ' ', Result: null},
  {Code: 200, Type: 'success', Message: acceptedTask, code: 403},
  {Code: 200, Type: 'success', Message: acceptedTask, Success: false},
  {Code: 200, Type: 'success', Message: acceptedTask, ok: false, error: '未受理'},
  {Code: 200, Type: 'success', Message: acceptedTask, result: '冲突'},
  {Code: 403, Type: 'error', Message: ` ${acceptedTask} `},
  {Code: 403, Type: 'error', Message: '未获准', code: 200},
  {Code: 403, Type: 'success', Message: acceptedTask},
  {Code: 401, Type: 'error', Message: '未认证', Result: acceptedTask},
  {Code: 404, Type: 'error', Message: acceptedTask},
])('普通文案或矛盾回执只查原次，不重复初始化 %#', async responseBody => {
  const f = await fixture(http => {http.responseBody = responseBody})
  await f.command.addRow({enterpriseId: 'E1'})
  await expect(f.save()).rejects.toThrow('禁止重发')
  expect(f.command.hasUnconfirmedSave).toBe(true)
  await expect(f.save()).rejects.toThrow('本次任务受理结果仍未知')
  expect(f.http.posts).toHaveLength(1)
})

it.each(['HTTP 失败', '异常传输'] as const)('即使企业已入驻也不采用 %s 中的受理文案', async kind => {
  const f = await fixture(http => {http.fault = kind})
  await f.command.addRow({enterpriseId: 'E1'})
  await expect(f.save()).rejects.toThrow('禁止重发')
  expect(f.http.enterprises[0]?.CheckState).toBe('1')
  expect(f.command.hasUnconfirmedSave).toBe(true)
  await expect(f.save()).rejects.toThrow('本次任务受理结果仍未知')
  expect(f.http.posts).toHaveLength(1)
})

it.each(['撤销编辑', '简称变更'])('派发前%s仍守住原始企业行', async kind => {
  const f = await fixture()
  await f.command.addRow({enterpriseId: 'E1'})
  f.http.interceptors.request.use({onRequest: async request => {
    if (request.url === initializationPath) {
      if (kind === '撤销编辑') f.http.editable = []
      else f.http.enterprises = f.http.enterprises.map(row => row.rowid === 'E1' ? {...row, ShortName: 'another'} : row)
      await f.list.refresh()
    }
    return request
  }})
  await expect(f.save()).rejects.toThrow()
  expect(f.http.posts).toEqual([])
  expect(f.command.hasUnconfirmedSave).toBe(false)
  expect(f.command.dataSet?.saveJournal.views).toMatchObject([{state: 'not-applied'}])
})

it('records acceptance and the observed admission of the original enterprise without a readiness claim',async()=>{
 const f=await fixture();await f.command.addRow({enterpriseId:'E1'});expect(f.http.posts).toEqual([])
 await f.save()
 expect(f.http.posts).toEqual([{entShortName:'acme'}])
 expect(f.command.rows[0]).toMatchObject({enterpriseId:'E1',outcome:'accepted-admission-observed'})
})
it('keeps an accepted but unfinished initialization unknown and confirms it later without resending',async()=>{
 const f=await fixture(http=>{http.completeOnPost=false});await f.command.addRow({enterpriseId:'E1'})
 await expect(f.save()).rejects.toThrow('原企业审核状态尚未变为已入驻');expect(f.command.hasUnconfirmedSave).toBe(true)
 await expect(f.save()).rejects.toThrow('原企业审核状态尚未变为已入驻');expect(f.http.posts).toHaveLength(1)
 f.http.enterprises=f.http.enterprises.map(item=>item.rowid==='E1'?{...item,CheckState:'1'}:item)
 await f.save();expect(f.http.posts).toHaveLength(1);expect(f.command.hasUnconfirmedSave).toBe(false)
 expect(f.binding.allowAbandonUnconfirmed).toBe(false)
})
it('keeps the original acceptance unknown after a lost acknowledgement even when the same enterprise is admitted',async()=>{
 const f=await fixture(http=>{http.failure='lost'});await f.command.addRow({enterpriseId:'E1'})
 await expect(f.save()).rejects.toThrow('禁止重发')
 expect(f.http.enterprises[0]?.CheckState).toBe('1')
 await expect(f.save()).rejects.toThrow('本次任务受理结果仍未知')
 expect(f.http.posts).toHaveLength(1);expect(f.command.hasUnconfirmedSave).toBe(true)
})

it('does not treat a successful envelope without an acknowledgement as acceptance', async () => {
 const f = await fixture(http => {http.acceptance = null})
 await f.command.addRow({enterpriseId: 'E1'})
 await expect(f.save()).rejects.toThrow('未收到本次初始化任务受理回执')
 await expect(f.save()).rejects.toThrow('本次任务受理结果仍未知')
 expect(f.http.posts).toHaveLength(1)
 expect(f.command.hasUnconfirmedSave).toBe(true)
})

it.each([null, 2])('keeps a command pending when the one admitted row has incomplete reported count %s', async count => {
 const f = await fixture(http => {http.readbackCount = count})
 await f.command.addRow({enterpriseId: 'E1'})
 await expect(f.save()).rejects.toThrow('原结果待核')
 expect(f.command.hasUnconfirmedSave).toBe(true)
 f.http.readbackCount = undefined
 await f.save()
 expect(f.command.hasUnconfirmedSave).toBe(false)
 expect(f.http.posts).toHaveLength(1)
})
it('returns a rejected dispatch to a cancellable state',async()=>{
 const f=await fixture(http=>{http.failure='forbidden'});await f.command.addRow({enterpriseId:'E1'})
 await expect(f.save()).rejects.toThrow('主租户');expect(f.command.hasUnconfirmedSave).toBe(false)
 f.command.discardPendingChanges();expect(f.command.rows).toEqual([])
})
it.each([
 ['an already admitted enterprise','E2',(_http:EnterpriseHttp)=>undefined,'ENTERPRISE_INIT_STATE'],
 ['a non-writable audit state','E1',(http:EnterpriseHttp)=>{http.editable=[]},'ENTERPRISE_INIT_PERMISSION'],
 ['an enterprise outside the list','E9',(_http:EnterpriseHttp)=>undefined,'ENTERPRISE_INIT_SOURCE'],
])('refuses %s before staging',async(_label,enterpriseId,configure,code)=>{
 const f=await fixture(configure)
 await expect(f.command.addRow({enterpriseId})).rejects.toThrow(code);expect(f.command.rows).toEqual([]);expect(f.http.posts).toEqual([])
})
it('blocks another visible enterprise with the same submission name before staging', async () => {
 const f = await fixture(http => {http.enterprises[1]!.ShortName = ' acme '})
 await expect(f.command.addRow({enterpriseId:'E1'})).rejects.toThrow('简称冲突')
 expect(f.http.posts).toEqual([])
})
it('checks for new name conflicts again before dispatch', async () => {
 const f = await fixture()
 await f.command.addRow({enterpriseId:'E1'})
 f.list.rows[1]!['ShortName']='acme'
 await expect(f.save()).rejects.toThrow('简称冲突')
 expect(f.http.posts).toEqual([])
})
it('keeps a renamed admission pending until the original target matches again', async () => {
 const f = await fixture(http => {http.completeOnPost=false})
 await f.command.addRow({enterpriseId:'E1'})
 await expect(f.save()).rejects.toThrow('尚未变为已入驻')
 f.http.enterprises[0]={rowid:'E1',ShortName:'other',CheckState:'1'}
 await expect(f.save()).rejects.toThrow('原企业英文简称')
 expect(f.command.hasUnconfirmedSave).toBe(true)
 f.http.enterprises[0].ShortName='acme'
 await f.save()
 expect(f.http.posts).toHaveLength(1)
})

it('rejects a source changed after capture before dispatch',async()=>{
 const f=await fixture();await f.command.addRow({enterpriseId:'E1'});f.list.rows[0]!['ShortName']='other'
 await expect(f.save()).rejects.toThrow(/DATA_VIEW_READ_ROW|ENTERPRISE_INIT/);expect(f.http.posts).toEqual([])
})

it('classifies a request interceptor rejection as unsent', async () => {
  const f = await fixture()
  f.http.interceptors.request.use({onRequest: request => {
    if (request.url === initializationPath) throw Error('fixture rejected before transport')
    return request
  }})
  await f.command.addRow({enterpriseId: 'E1'})
  await expect(f.save()).rejects.toThrow('fixture rejected before transport')
  expect(f.http.posts).toHaveLength(0)
  expect(f.command.hasUnconfirmedSave).toBe(false)
  expect(f.command.dataSet?.saveJournal.views).toMatchObject([{state: 'not-applied'}])
})

it('retains the original batch when the guard changes after acceptance', async () => {
  const f = await fixture(http => { http.invalidateAfterAcceptance = true })
  await f.command.addRow({enterpriseId: 'E1'})
  await expect(f.save()).rejects.toThrow('fixture scope changed after transport')
  expect(f.http.posts).toHaveLength(1)
  expect(f.command.hasUnconfirmedSave).toBe(true)
  expect(f.command.dataSet?.saveJournal.views).toMatchObject([{state: 'unknown'}])
  f.http.invalidateAfterAcceptance = false
  await f.save()
  expect(f.http.posts).toHaveLength(1)
  expect(f.command.hasUnconfirmedSave).toBe(false)
})

it('rechecks the original scope immediately before transport', async () => {
  const f = await fixture()
  f.http.interceptors.request.use({onRequest: request => {
    if (request.url === initializationPath) f.http.invalidateBeforeTransport = true
    return request
  }})
  await f.command.addRow({enterpriseId: 'E1'})
  await expect(f.save()).rejects.toThrow('fixture scope changed before transport')
  expect(f.http.posts).toHaveLength(0)
  expect(f.command.hasUnconfirmedSave).toBe(false)
})

it.each(['E1', 'E2'])('keeps the command unsent when a draft for %s is edited during request preparation', async draftId => {
  const f = await fixture()
  await f.command.addRow({enterpriseId: 'E1'})
  const removeInterceptor = f.http.interceptors.request.use({beforeDispatch: () => {
    f.list.updateEditingValue(draftId, 'CheckState', '2')
  }})
  try {
    await expect(f.save()).rejects.toThrow('列表有待提交修改')
    expect(f.http.posts).toEqual([])
    expect(f.command.hasUnconfirmedSave).toBe(false)
    expect(f.command.dataSet?.saveJournal.views).toMatchObject([{state: 'not-applied'}])
    expect(f.list.getEditingRow(draftId)).toMatchObject({CheckState: '2'})
  } finally {
    removeInterceptor()
  }
})

it('does not normalize an ambiguous enterprise name into another dispatch target', async () => {
 const f = await fixture(http => {http.enterprises[0]!.ShortName = ' acme '})
 await expect(f.command.addRow({enterpriseId:'E1'})).rejects.toThrow('英文简称')
 expect(f.http.posts).toEqual([])
})

it('requires the exact original short name on admission readback without resending', async () => {
 const f = await fixture(http => {http.completeOnPost=false})
 await f.command.addRow({enterpriseId:'E1'})
 await expect(f.save()).rejects.toThrow('尚未变为已入驻')
 f.http.enterprises[0]={rowid:'E1',ShortName:'acme ',CheckState:'1'}
 await expect(f.save()).rejects.toThrow('原企业英文简称')
 expect(f.command.hasUnconfirmedSave).toBe(true)
 f.http.enterprises[0].ShortName='acme'
 await f.save()
 expect(f.http.posts).toHaveLength(1)
})

it('prevents a second initialization from the stale list while allowing another enterprise', async () => {
 const f = await fixture(http => {http.enterprises[1]!.CheckState='0'})
 await f.command.addRow({enterpriseId:'E1'})
 await f.save()
 await f.command.refresh()
 expect(f.list.rows[0]?.['CheckState']).toBe('0')
 await expect(f.command.addRow({enterpriseId:'E1'})).rejects.toThrow('已入驻')
 await f.command.addRow({enterpriseId:'E2'})
 await f.save()
 expect(f.http.posts).toEqual([{entShortName:'acme'},{entShortName:'beta'}])
})

it.each(['prepare', 'dispatch'])('refuses ambiguous enterprise keys at %s even with distinct names', async phase => {
 const f = await fixture()
 if (phase === 'dispatch') await f.command.addRow({enterpriseId:'E1'})
 f.list.rows.push({rowid:'E1',ShortName:'other',CheckState:'0'})
 const action = phase === 'dispatch' ? f.save() : f.command.addRow({enterpriseId:'E1'})
 await expect(action).rejects.toThrow('企业记录身份不唯一')
 expect(f.http.posts).toEqual([])
})

it.each(['duplicate','context'])('rechecks admission at handoff after %s drift without reposting',async mode=>{
 const f=await fixture()
 await f.command.addRow({enterpriseId:'E1'})
 const read=f.readback.captureReadRow.bind(f.readback)
 vi.spyOn(f.readback,'captureReadRow').mockImplementationOnce((row,fields)=>{
  const proof=read(row,fields)
  queueMicrotask(()=>{
   if(mode==='duplicate')f.readback.rows.push({...row})
   else f.readback.queryContext={...f.readback.queryContext,enterpriseId:'E2'}
  })
  return proof
 })
 await expect(f.save()).rejects.toThrow('原结果待核')
 expect(f.command.hasUnconfirmedSave).toBe(true)
 expect(f.http.posts).toHaveLength(1)
 await f.save()
 expect(f.command.hasUnconfirmedSave).toBe(false)
 expect(f.http.posts).toHaveLength(1)
})
