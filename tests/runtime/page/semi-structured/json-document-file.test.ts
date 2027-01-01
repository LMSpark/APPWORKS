import {afterEach,describe,expect,it,vi} from 'vitest'
import {FileMutationNotDispatchedError} from '@/platform-adapters/api/design/file-mutation-state'
import {DataSet} from '@spark-appworks/spark-data'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import type {RequestConfig,HttpResponse} from '@spark-appworks/spark-utils'
import { LowcodeDesignFileUpload, LowcodeApiError } from '@/platform-adapters/api'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {openJsonDocumentView,createJsonDocumentExecutor,JSON_DOCUMENT_COLUMNS,JSON_DOCUMENT_RESOURCE_ID} from '@/platform-adapters/resources/semi-structured/json-data/document-resource'
import {ApiBackend} from '../api-provider/api-provider.fixture'
import {buildFormalModels} from '../structured-config/catalog/structured-config-catalog.fixture'
const sets:DataSet[]=[]
afterEach(()=>sets.splice(0).forEach(ds=>ds.destroy()))
async function fixture(transport?:LowcodeDesignFileUpload){
 const http=new ApiBackend();http.records={Base_JsonData:[{rowid:'J1',name:'数据',path:'/NewApp/data.json'},{rowid:'J2',name:'另一个',path:null}]}
 const runtime=new DataSpaceRuntimeApi({http,readScope:()=>({token:'scope',headers:{'X-AppId':'APP'}})})
 const models=buildFormalModels({Base_JsonData:['rowid','name','path']})
 const config=new ScenarioViewConfig('JSON',JSON.stringify({scenarioId:'JSON',tables:{JsonDocumentFile:{resourceType:'file',resourceId:JSON_DOCUMENT_RESOURCE_ID,columns:JSON_DOCUMENT_COLUMNS,views:{default:{autoLoad:false,autoCurrentFirst:true,commitMode:'staged',queryContext:{jsonId:''}}}},Base_JsonData:{modelBinding:{modelId:'Base_JsonData-model',modelName:'Base_JsonData'},views:{default:{queryConfig:{fields:['rowid','name','path']}}}}}}))
 const files=new Map<string,string>([['data.json','{"flag":false,"nested":[[1,null],{}]}']])
 let lose=false,current=true
 const read=vi.fn(async({fileName}:{fileName:string})=>{const text=files.get(fileName);if(text===undefined)throw new LowcodeApiError(404,'文件不存在');return text})
 const upload=vi.fn(async(input:{fileName:string;text:string})=>{files.set(input.fileName,input.text);if(lose){lose=false;throw new Error('lost response')}return {}})
 const createUpload=vi.fn(upload)
 const options={api:{readTextFile:read},fileUpload:transport??{uploadWorkingText:upload,uploadTextVersion:createUpload},assertCurrent:()=>{if(!current)throw new Error('STALE')}}
 const ds=new LowcodeDataSpaceAssembler(runtime,http).assemble({config,space:{dataSpaceId:'JSON',name:'JSON'},models,relations:[],fileExecutors:{JsonDocumentFile:createJsonDocumentExecutor(options)}}).dataSet;sets.push(ds)
 const catalog=ds.getView('Base_JsonData')!;await catalog.refresh()
 return {http,ds,catalog,read,upload,createUpload,files,lose:()=>{lose=true},stale:()=>{current=false},open:(id='J1',create=false)=>openJsonDocumentView({dataSet:ds,catalog,jsonId:id,...options,...(create?{create:true}:{})})}
}
describe('raw JSON document file through SPARK data',()=>{
 it.each([[true,false],[true,true],[false,false],[false,true]] as const)(
  'JSON 正文上传前复核目录环境 create=%s fallback=%s',async (create,fallback)=>{
  const sent:string[]=[]
  class UploadTransport extends ApiBackend {
   protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>> {
    sent.push(request.url)
    return {data:{Code:404,Message:'缺少新版上传入口'},status:200,statusText:'OK',headers:{}}
   }
  }
  const http=new UploadTransport()
  const f=await fixture(new LowcodeDesignFileUpload({http,readScope:()=>({token:'scope',headers:{'X-AppId':'APP'}})}))
  if(create)await f.catalog.addRow({name:'new',path:''})
  const id=create?String(f.catalog.getPkKey(f.catalog.dirtyTracking.pendingCreateRows[0]!)):'J1'
  const view=f.open(id,create)
  await view.refresh()
  if(create)await view.addRow({content:'{"created":true}'})
  else view.updateEditingValue(id,'content','{"changed":true}')
  const intercept=vi.fn(()=>{if(!fallback||sent.length)f.stale()})
  http.interceptors.request.use({onRequest:config=>{intercept();return config}})
  await expect(f.ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId}]})).rejects.toThrow()
  expect(intercept).toHaveBeenCalledTimes(fallback?2:1)
  expect(sent).toEqual(fallback?['/api/File/v2/UploadFile']:[])
  expect(view.hasUnconfirmedSave).toBe(false)
  expect(f.http.saves).toEqual([])
 })

 it('reads the proven jsondatapath locator and preserves nested arrays, null and false on scoped file save',async()=>{
  const f=await fixture(),view=f.open();await view.refresh()
  expect(f.read).toHaveBeenCalledWith({appType:'jsondatapath',customPath:'',fileName:'data.json'})
  const next='{"flag":false,"nested":[[1,null],{}],"new":0}'
  view.updateEditingValue('J1','content',next);await f.ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId}]})
  expect(f.upload).toHaveBeenCalledExactlyOnceWith({appType:'jsondatapath',customPath:'',fileName:'data.json',text:next,assertReady:expect.any(Function)})
  expect(f.files.get('data.json')).toBe(next)
 })
 it('keeps an absent file distinct and never creates it implicitly',async()=>{
  const f=await fixture(),view=f.open('J2');await view.refresh();expect(view.rows).toEqual([]);expect(view.loadingError?.message).toContain('文件不存在');expect(f.upload).not.toHaveBeenCalled()
 })
 it('cancels native edits and refuses stale metadata locator or execution scope',async()=>{
  const f=await fixture(),view=f.open();await view.refresh();view.updateEditingValue('J1','content','{}');view.discardPendingChanges();expect(view.hasEditingChanges()).toBe(false)
  f.stale();await expect(view.loadFromServer({singleFlight:false})).rejects.toThrow('STALE');expect(f.upload).not.toHaveBeenCalled()
 })
 it('recovers a possibly applied raw file save without replaying upload',async()=>{
  const f=await fixture(),view=f.open();await view.refresh();view.updateEditingValue('J1','content','{"saved":true}');f.lose()
  const save=()=>f.ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId}]})
  await expect(save()).rejects.toThrow('lost response');expect(view.hasUnconfirmedSave).toBe(true);await save();expect(f.upload).toHaveBeenCalledTimes(1)
 })
 it('rejects an unreadable metadata target before touching files',async()=>{
  const f=await fixture();expect(()=>f.open('UNKNOWN')).toThrow('JSON_DOCUMENT_TARGET');expect(f.read).not.toHaveBeenCalled()
 })
})

it('creates a file only for the native pending catalog row and commits each source separately',async()=>{
 const f=await fixture();await f.catalog.addRow({name:'新JSON',path:''});const row=f.catalog.dirtyTracking.pendingCreateRows[0];if(!row)throw new Error('Native pending row missing');const id=f.catalog.getPkKey(row);expect(typeof id).toBe('string')
 const view=f.open(String(id),true);await view.refresh();expect(view.loadingError).toBeNull();expect(view.rows).toEqual([]);await view.addRow({content:'{"items":[[],null,false]}'})
 await f.ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId}]});expect(f.files.get(`${String(id)}.json`)).toBe('{"items":[[],null,false]}');expect(f.createUpload).toHaveBeenCalledTimes(1);expect(f.catalog.dirtyTracking.isPendingCreate(id!)).toBe(true)
 await f.ds.saveChanges({views:[{tableName:'Base_JsonData',viewId:'default',ids:[id!]}]});expect(f.catalog.dirtyTracking.isPendingCreate(id!)).toBe(false)
})
it('rejects create intent for an existing or absent catalog identity before touching a file',async()=>{
 const f=await fixture();expect(()=>f.open('J1',true)).toThrow('JSON_DOCUMENT_CREATE');expect(()=>f.open('J2',true)).toThrow('JSON_DOCUMENT_CREATE');expect(f.read).not.toHaveBeenCalled();expect(f.upload).not.toHaveBeenCalled()
})
it('refuses a pending row that points to another file instead of its own generated identity',async()=>{
 const f=await fixture();await f.catalog.addRow({name:'collision',path:'/NewApp/data.json'});const row=f.catalog.dirtyTracking.pendingCreateRows[0];if(!row)throw new Error('Pending catalog row missing');expect(()=>f.open(String(f.catalog.getPkKey(row)),true)).toThrow('JSON_DOCUMENT_CREATE');expect(f.upload).not.toHaveBeenCalled()
})
it('does not adopt or overwrite a file already occupying the new catalog identity',async()=>{
 const f=await fixture();await f.catalog.addRow({name:'collision',path:''});const row=f.catalog.dirtyTracking.pendingCreateRows[0];if(!row)throw new Error('Pending catalog row missing');const id=String(f.catalog.getPkKey(row));f.files.set(`${id}.json`,'{"existing":true}');const view=f.open(id,true);await view.refresh();expect(view.loadingError?.message).toContain('JSON_DOCUMENT_CREATE_CONFLICT');expect(view.rows).toEqual([]);expect(f.upload).not.toHaveBeenCalled()
})

it('recovers an unknown create on the same named view without replaying or committing catalog metadata',async()=>{
 const f=await fixture();await f.catalog.addRow({name:'new',path:''});const row=f.catalog.dirtyTracking.pendingCreateRows[0];if(!row)throw new Error('Pending catalog row missing');const id=String(f.catalog.getPkKey(row)),view=f.open(id,true);await view.refresh();await view.addRow({content:'{"created":true}'});f.lose();const save=()=>f.ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId}]})
 await expect(save()).rejects.toThrow('lost response');expect(view.hasUnconfirmedSave).toBe(true);expect(f.open(id,true)).toBe(view);await save();expect(f.upload).toHaveBeenCalledTimes(1);expect(f.catalog.dirtyTracking.isPendingCreate(id)).toBe(true)
})

it('keeps invalid JSON and a proven pre-dispatch failure editable without claiming a write',async()=>{
 const f=await fixture(),view=f.open()
 await view.refresh()
 const save=()=>f.ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId}]})
 view.updateEditingValue('J1','content','{')
 await expect(save()).rejects.toThrow()
 expect(f.upload).not.toHaveBeenCalled()
 expect(view.hasUnconfirmedSave).toBe(false)
 view.updateEditingValue('J1','content','{}')
 f.upload.mockRejectedValueOnce(new FileMutationNotDispatchedError(new Error('before transport')))
 await expect(save()).rejects.toThrow('before transport')
 expect(view.hasUnconfirmedSave).toBe(false)
 expect(view.dirtyTracking.hasPendingChanges('J1')).toBe(true)
 expect((await save()).success).toBe(true)
 expect(f.files.get('data.json')).toBe('{}')
})

it.each([new SyntaxError('response parse failed'),Object.assign(new LowcodeApiError(403,'readback denied'),{fileResourceMutationMayHaveApplied:true})])('keeps transmitted JSON pending after %s',async error=>{
 const f=await fixture(),view=f.open()
 await view.refresh()
 const save=()=>f.ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId}]})
 view.updateEditingValue('J1','content','{}')
 f.upload.mockImplementationOnce(async input=>{f.files.set(input.fileName,input.text);throw error})
 await expect(save()).rejects.toThrow(error.message)
 expect(view.hasUnconfirmedSave).toBe(true)
 expect((await save()).success).toBe(true)
 expect(f.upload).toHaveBeenCalledOnce()
})

it('rejects a foreign file after a refused creation at the same name',async()=>{
 const f=await fixture()
 await f.catalog.addRow({name:'new',path:''})
 const id=String(f.catalog.getPkKey(f.catalog.dirtyTracking.pendingCreateRows[0]!)),view=f.open(id,true)
 await view.refresh()
 await view.addRow({content:'{}'})
 f.createUpload.mockRejectedValueOnce(new LowcodeApiError(403,'denied'))
 await expect(f.ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId}]})).rejects.toThrow('denied')
 expect(view.hasUnconfirmedSave).toBe(false)
 view.discardPendingChanges()
 f.files.set(`${id}.json`,'{}')
 await view.refresh()
 expect(view.loadingError?.message).toContain('JSON_DOCUMENT_CREATE_CONFLICT')
 expect(f.createUpload).toHaveBeenCalledOnce()
 expect(f.catalog.dirtyTracking.isPendingCreate(id)).toBe(true)
})

it.each(['reading','saving','same-source'] as const)('keeps the original JSON catalog path for a same-name file while %s',async mode=>{
 const f=await fixture(),view=f.open()
 const reload=async()=>{
  if(mode!=='same-source')f.http.records['Base_JsonData']![0]!['path']='/OtherApp/data.json'
  await f.catalog.refresh()
  expect(f.catalog.rows[0]?.['path']).toBe(mode==='same-source'?'/NewApp/data.json':'/OtherApp/data.json')
 }
 if(mode==='reading')f.read.mockImplementationOnce(async()=>{await reload();return '{"old":true}'})
 await view.refresh()
 if(mode==='reading'){
  expect(view.loadingError?.message).toMatch(/JSON_DOCUMENT_TARGET|FILE_RESOURCE_IDENTITY/)
  expect(view.rows).toEqual([])
 }else{
  expect(view.loadingError).toBeNull()
  expect(view.rows[0]).not.toHaveProperty('catalogPath')
  view.updateEditingValue('J1','content','{"edited":true}')
  await reload()
  const save=()=>f.ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId}]})
  if(mode==='same-source'){
   expect((await save()).success).toBe(true)
   expect(f.upload).toHaveBeenCalledOnce()
   return
  }
  await expect(save()).rejects.toThrow(/JSON_DOCUMENT_TARGET|FILE_RESOURCE_IDENTITY/)
  expect(view.hasUnconfirmedSave).toBe(false)
  expect(view.hasEditingChanges('J1')).toBe(true)
  expect(view.getEditingRow('J1')?.['content']).toBe('{"edited":true}')
 }
 expect(f.read).toHaveBeenCalledOnce()
 expect(f.upload).not.toHaveBeenCalled()
 expect(f.createUpload).not.toHaveBeenCalled()
})

it('verifies a lost JSON response only after the original same-name source returns',async()=>{
 const f=await fixture(),view=f.open()
 await view.refresh()
 view.updateEditingValue('J1','content','{"edited":true}')
 const save=()=>f.ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId}]})
 f.lose()
 await expect(save()).rejects.toThrow('lost response')
 const reads=f.read.mock.calls.length,row=f.http.records['Base_JsonData']![0]!
 row['path']='/OtherApp/data.json'
 await f.catalog.refresh()
 await expect(save()).rejects.toThrow(/JSON_DOCUMENT_TARGET|FILE_RESOURCE_IDENTITY/)
 expect(view.hasUnconfirmedSave).toBe(true)
 expect(f.read).toHaveBeenCalledTimes(reads)
 row['path']='/NewApp/data.json'
 await f.catalog.refresh()
 expect((await save()).success).toBe(true)
 expect(f.upload).toHaveBeenCalledOnce()
 expect(view.hasUnconfirmedSave).toBe(false)
})

it('pins the JSON source at open before the first deferred query and permits an independent reopen',async()=>{
 const f=await fixture(),view=f.open()
 f.http.records['Base_JsonData']![0]!['path']='/OtherApp/data.json'
 await f.catalog.refresh()
 await view.refresh()
 expect(view.loadingError?.message).toContain('JSON_DOCUMENT_TARGET')
 expect(f.read).not.toHaveBeenCalled()
 expect(()=>f.open()).toThrow('JSON_DOCUMENT_TARGET')
 view.dataTable!.destroyView(view.viewId)
 f.files.set('data.json','{"version":2}')
 const next=f.open()
 await next.refresh()
 expect(next.rows).toMatchObject([{jsonId:'J1',fileName:'data.json',content:'{"version":2}'}])
 expect(f.read).toHaveBeenCalledOnce()
 expect(f.upload).not.toHaveBeenCalled()
})

it.each(['{"partial":','null','false','0','"text"'])('rejects damaged JSON before confirming an unknown upload (%s)',async raw=>{
 const f=await fixture()
 await f.catalog.addRow({name:'new',path:''})
 const id=String(f.catalog.getPkKey(f.catalog.dirtyTracking.pendingCreateRows[0]!))
 const view=f.open(id,true)
 await view.refresh()
 const original=' [null,false,0,{"extra":[]} ] '
 await view.addRow({content:original})
 f.lose()
 const save=()=>f.ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId}]})
 await expect(save()).rejects.toThrow('lost response')
 f.files.set(`${id}.json`,raw)
 await expect(view.previewSource()).rejects.toThrow('JSON 文件正文格式无效')
 await expect(save()).rejects.toThrow('JSON 文件正文格式无效')
 expect(view.hasUnconfirmedSave).toBe(true)
 f.files.set(`${id}.json`,original)
 expect((await save()).success).toBe(true)
 expect(view.hasUnconfirmedSave).toBe(false)
 expect(f.createUpload).toHaveBeenCalledOnce()
 expect(f.catalog.dirtyTracking.isPendingCreate(id)).toBe(true)
 expect(f.http.saves).toEqual([])
})
