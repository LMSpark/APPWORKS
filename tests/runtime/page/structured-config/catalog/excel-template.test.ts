import {afterEach,describe,expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import type {HttpResponse,RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {createExcelCatalogBindings,startExcelSchemeCreation,saveExcelSchemeCreation} from '@/platform-adapters/resources/semi-structured/excel-import/catalog/creation'
import {inspectTemplateReferences,verifyTemplateDetach,pendingTemplateDetach,leaveTemplateVerification} from '@/platform-adapters/resources/semi-structured/excel-import/catalog/template-reference'
import {selectExcelTemplate,cancelExcelTemplate,saveExcelTemplate,readExcelTemplate,retainExcelTemplate} from '@/platform-adapters/resources/semi-structured/excel-import/catalog/template'
import {ApiBackend} from '../../api-provider/api-provider.fixture'
import {EXCEL,topicModels,topicTexts} from './formal-topic.fixture'

const bytes=new Uint8Array([0,255,1,128]),sets:DataSet[]=[]
class Service extends ApiBackend{
 files:RequestConfig[]=[]
 stored=bytes.slice()
 onDownload?:()=>void
 failRead=false
 loseAck=false
 normalizeAddedPath=false
 protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>>{
  if(request.url.startsWith('/api/Codeing/GetCodeString/'))return{data:{Code:200,Result:'EXCEL-NEW'},status:200,statusText:'OK',headers:{}}
  if(request.url==='/api/File/UploadFile'){this.files.push(request);if(this.loseAck)throw Error('ACK lost');return{data:{Code:200,Result:[{state:'success',filePath:'/tenant/xlsxtemp/renamed.xlsx'}]},status:200,statusText:'OK',headers:{}}}
  if(request.url==='/api/File/DownFile'){this.files.push(request);this.onDownload?.();if(this.failRead){this.failRead=false;throw Error('download lost')}return{data:this.stored.slice().buffer,status:200,statusText:'OK',headers:{}}}
  const result=await super.executeRequest(request)
  if(this.normalizeAddedPath&&request.url==='/api/DataOperation/BatchTableOperateRequestByCRUD')for(const row of this.records['Base_Import_solution']??[])if(row['templatePath']===undefined)row['templatePath']=null
  return result
 }
}
afterEach(()=>sets.splice(0).forEach(ds=>ds.destroy()))
async function fixture(source=topicTexts[EXCEL]!){
 const http=new Service(),scope={token:'scope',headers:{'X-AppId':'APP','tenant-id':'tenant'}},config=new ScenarioViewConfig(EXCEL,source)
 http.records={Base_Import_solution:[{rowid:'S1',solutionName:'原方案',coding:'EXCEL1',templatePath:'/tenant/xlsxtemp/old.xlsx'}],Base_DataSet:[],Base_UserInfo:[]}
 const runtime=new DataSpaceRuntimeApi({http,readScope:()=>scope}),bindings=createExcelCatalogBindings({config,http,readScope:()=>scope,assertCurrent:()=>undefined})
 const {dataSet:ds}=new LowcodeDataSpaceAssembler(runtime,http).assemble({config,space:{dataSpaceId:EXCEL,name:'Excel'},models:topicModels(EXCEL),relations:[],...bindings});sets.push(ds)
 const list=ds.getView('Base_Import_solution')!,target=ds.getView('Base_Import_solution','editorTarget')!
 await list.refresh()
 const choose=()=>selectExcelTemplate(ds,'S1',new File([bytes],'original.xlsx'))
 return{http,ds,list,target,scope,choose}
}
describe('Excel template through the original scheme DataView',()=>{
 it('selects, changes and cancels without a request or business draft',async()=>{const f=await fixture();f.choose();f.choose();expect(readExcelTemplate(f.ds)?.phase).toBe('selected');cancelExcelTemplate(f.ds);expect(readExcelTemplate(f.ds)).toBeUndefined();expect(f.http.files).toEqual([]);expect(f.http.saves).toEqual([]);expect(f.list.hasEditingChanges()).toBe(false)})
 it('uploads once and independently confirms only templatePath on the original scheme',async()=>{const f=await fixture();f.choose();await saveExcelTemplate(f.ds);expect(f.http.files.map(item=>item.url)).toEqual(['/api/File/UploadFile','/api/File/DownFile','/api/File/DownFile','/api/File/DownFile']);expect(f.http.saves).toHaveLength(1);expect(f.http.saves[0]).toMatchObject({added:[],changed:[{rowid:'S1',templatePath:'/tenant/xlsxtemp/renamed.xlsx'}]});expect(Object.keys(f.http.saves[0]!.changed[0]!).sort()).toEqual(['rowid','templatePath']);expect(readExcelTemplate(f.ds)?.phase).toBe('complete');expect(f.target.rows[0]?.['templatePath']).toBe('/tenant/xlsxtemp/renamed.xlsx')})
 it('recovers ACK byte verification without uploading again or silently writing the scheme',async()=>{
  const f=await fixture();f.choose();f.http.failRead=true;await expect(saveExcelTemplate(f.ds)).rejects.toThrow()
  const save=vi.spyOn(f.ds,'saveChanges'),verify=vi.spyOn(f.ds,'verifySaveJournalAndRead'),batchId=f.ds.saveJournal.batchId
  await saveExcelTemplate(f.ds)
  expect(save).not.toHaveBeenCalled()
  expect(verify).toHaveBeenCalledExactlyOnceWith({batchId,receiptViews:[f.ds.getView('TemplateUpload')],readbackViews:[]})
  expect(f.http.saves).toEqual([])
  await saveExcelTemplate(f.ds)
  expect(f.http.files.filter(r=>r.url==='/api/File/UploadFile')).toHaveLength(1);expect(f.http.saves).toHaveLength(1)
 })
 it('never repeats an upload with completely lost ACK',async()=>{const f=await fixture();f.choose();f.http.loseAck=true;await expect(saveExcelTemplate(f.ds)).rejects.toThrow();await expect(saveExcelTemplate(f.ds)).rejects.toThrow();expect(()=>cancelExcelTemplate(f.ds)).toThrow();expect(f.http.files).toHaveLength(1);expect(f.http.saves).toEqual([])})
 it('rejects pending ordinary edits before uploading',async()=>{const f=await fixture();f.choose();f.list.updateEditingValue('S1','description','待保存');await expect(saveExcelTemplate(f.ds)).rejects.toThrow();expect(f.http.files).toEqual([])})
 it('does not overwrite a different persisted template after known DB failure',async()=>{const f=await fixture();f.choose();f.http.rejectNextSave=true;await expect(saveExcelTemplate(f.ds)).rejects.toThrow();f.http.records['Base_Import_solution']![0]!['templatePath']='/tenant/xlsxtemp/other.xlsx';await expect(saveExcelTemplate(f.ds)).rejects.toThrow();expect(f.http.files.filter(r=>r.url==='/api/File/UploadFile')).toHaveLength(1);expect(f.http.records['Base_Import_solution']![0]?.['templatePath']).toBe('/tenant/xlsxtemp/other.xlsx')})
 it('confirms template publication from exact readback when the DB receipt is lost',async()=>{
  const f=await fixture();f.choose();f.http.failAfterWrite=true
  await expect(saveExcelTemplate(f.ds)).rejects.toThrow()
  const files=f.http.files.length
  const save=vi.spyOn(f.ds,'saveChanges'),verify=vi.spyOn(f.ds,'verifySaveJournalAndRead'),batchId=f.ds.saveJournal.batchId
  await expect(saveExcelTemplate(f.ds)).resolves.toBeUndefined()
  expect(save).not.toHaveBeenCalled()
  expect(verify).toHaveBeenCalledExactlyOnceWith({batchId,receiptViews:[f.target],readbackViews:[]})
  expect(readExcelTemplate(f.ds)).toMatchObject({phase:'publication',unconfirmed:false})
  expect(f.http.saves).toHaveLength(1)
  expect(f.http.files).toHaveLength(files)
 })
 it('retries only the directory read after the template path is written',async()=>{
  const f=await fixture();f.choose()
  f.http.beforeDefinitionRead=async table=>{if(table==='Base_Import_solution'&&f.http.saves.length)throw Error('Template read unavailable')}
  await expect(saveExcelTemplate(f.ds)).rejects.toThrow('模板路径已确认，但原方案回读失败')
  expect(readExcelTemplate(f.ds)).toMatchObject({phase:'publication',unconfirmed:false})
  expect(f.http.records['Base_Import_solution']?.[0]?.['templatePath']).toBe('/tenant/xlsxtemp/renamed.xlsx')
  delete f.http.beforeDefinitionRead
  const save=vi.spyOn(f.ds,'saveChanges')
  await saveExcelTemplate(f.ds)
  expect(save).not.toHaveBeenCalled()
  expect(f.http.saves).toHaveLength(1)
  expect(f.http.files.filter(request=>request.url==='/api/File/UploadFile')).toHaveLength(1)
  expect(readExcelTemplate(f.ds)?.phase).toBe('complete')
 })
 it('does not reapply a confirmed path when another save restored the original value',async()=>{
  const f=await fixture();f.choose()
  f.http.beforeDefinitionRead=async table=>{if(table==='Base_Import_solution'&&f.http.saves.length)throw Error('Template read unavailable')}
  await expect(saveExcelTemplate(f.ds)).rejects.toThrow('模板路径已确认')
  delete f.http.beforeDefinitionRead
  const saved=f.http.records['Base_Import_solution']![0]!
  saved['templatePath']='/tenant/xlsxtemp/old.xlsx'
  await expect(saveExcelTemplate(f.ds)).rejects.toThrow('当前路径与已确认的回执不一致')
  expect(f.http.saves).toHaveLength(1)
  expect(saved['templatePath']).toBe('/tenant/xlsxtemp/old.xlsx')
 })
 it('rejects a late unrelated draft without discarding it or writing it with the path',async()=>{const f=await fixture();f.choose();let injected=false;const off=f.ds.onAnyViewChange({editingFieldChanged:()=>{if(!injected&&f.target.getEditingRow('S1')?.['templatePath']==='/tenant/xlsxtemp/renamed.xlsx'){injected=true;f.target.updateEditingValue('S1','description','late')}}});await expect(saveExcelTemplate(f.ds)).rejects.toThrow('不能夹带');off();expect(f.http.saves).toEqual([]);expect(f.target.getEditingRow('S1')?.['description']).toBe('late')})
 it('rejects an application switch before file dispatch',async()=>{const f=await fixture();f.choose();f.scope.headers['X-AppId']='OTHER';await expect(saveExcelTemplate(f.ds)).rejects.toThrow();expect(f.http.files).toEqual([])})
 it('does not upload while the original Added is unknown',async()=>{const f=await fixture(),id=await startExcelSchemeCreation(f.ds);f.list.updateEditingValue(id,'solutionName','新增');selectExcelTemplate(f.ds,id,new File([bytes],'new.xlsx'));f.http.failAfterWrite=true;await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow();await expect(saveExcelTemplate(f.ds)).rejects.toThrow();expect(f.http.files).toEqual([]);expect(f.http.saves).toHaveLength(1)})
 it('freezes the selected original path and refuses a later external replacement before uploading',async()=>{const f=await fixture();f.choose();f.http.records['Base_Import_solution']![0]!['templatePath']='/tenant/xlsxtemp/external.xlsx';await expect(saveExcelTemplate(f.ds)).rejects.toThrow();expect(f.http.files).toEqual([]);expect(f.http.saves).toEqual([])})
 it('clears completed presentation state without cancelling an already published resource',async()=>{const f=await fixture();f.choose();await saveExcelTemplate(f.ds);cancelExcelTemplate(f.ds);expect(readExcelTemplate(f.ds)).toBeUndefined();f.choose();expect(readExcelTemplate(f.ds)?.phase).toBe('selected')})
 it('rejects a mutated command display path before any DB write',async()=>{const f=await fixture();f.choose();f.http.failRead=true;await expect(saveExcelTemplate(f.ds)).rejects.toThrow();await saveExcelTemplate(f.ds);f.ds.getView('TemplateUpload')!.rows[0]!['templatePath']='/tenant/xlsxtemp/fabricated.xlsx';await expect(saveExcelTemplate(f.ds)).rejects.toThrow();expect(f.http.saves).toEqual([])})
 it('can explicitly retain a confirmed but unpublished file without overwriting an external path',async()=>{const f=await fixture();f.choose();f.http.rejectNextSave=true;await expect(saveExcelTemplate(f.ds)).rejects.toThrow();f.http.records['Base_Import_solution']![0]!['templatePath']='/tenant/xlsxtemp/external.xlsx';await retainExcelTemplate(f.ds);expect(readExcelTemplate(f.ds)).toMatchObject({phase:'retained',retainedPath:'/tenant/xlsxtemp/renamed.xlsx'});cancelExcelTemplate(f.ds);expect(readExcelTemplate(f.ds)).toBeUndefined();expect(f.http.records['Base_Import_solution']![0]?.['templatePath']).toBe('/tenant/xlsxtemp/external.xlsx');expect(f.http.files.map(item=>item.url)).toEqual(['/api/File/UploadFile','/api/File/DownFile','/api/File/DownFile','/api/File/DownFile'])})
 it('can cancel a native command after a local File read failure before dispatch',async()=>{const f=await fixture(),file=new File([bytes],'bad-local.xlsx');Object.defineProperty(file,'arrayBuffer',{value:async()=>{throw Error('local File unavailable')}});selectExcelTemplate(f.ds,'S1',file);await expect(saveExcelTemplate(f.ds)).rejects.toThrow();expect(readExcelTemplate(f.ds)?.unconfirmed).toBe(false);cancelExcelTemplate(f.ds);expect(readExcelTemplate(f.ds)).toBeUndefined();expect(f.http.files).toEqual([]);f.choose()})
 it('publishes a template chosen during Added when its independently read original path is SQL null',async()=>{const f=await fixture();f.http.normalizeAddedPath=true;const id=await startExcelSchemeCreation(f.ds);f.list.updateEditingValue(id,'solutionName','新增模板方案');selectExcelTemplate(f.ds,id,new File([bytes],'new.xlsx'));await saveExcelSchemeCreation(f.ds);expect(f.target.rows[0]?.['templatePath']).toBeNull();await saveExcelTemplate(f.ds);expect(f.http.files.filter(r=>r.url==='/api/File/UploadFile')).toHaveLength(1);expect(f.http.saves.at(-1)).toMatchObject({added:[],changed:[{rowid:id,templatePath:'/tenant/xlsxtemp/renamed.xlsx'}]});expect(Object.keys(f.http.saves.at(-1)!.changed[0]!).sort()).toEqual(['rowid','templatePath']);await f.target.refresh();expect(f.target.rows[0]?.['templatePath']).toBe('/tenant/xlsxtemp/renamed.xlsx');expect(readExcelTemplate(f.ds)?.phase).toBe('complete')})
})

describe('Excel template scheme binding',()=>{
 it.each(['dataSetId','coding'])('refuses a changed %s after selection before file dispatch',async field=>{
  const f=await fixture()
  f.choose()
  f.http.records['Base_Import_solution']![0]![field]='replacement'
  await expect(saveExcelTemplate(f.ds)).rejects.toThrow('模板原方案绑定已变化')
  expect(f.http.files).toEqual([])
  expect(f.http.saves).toEqual([])
  expect(readExcelTemplate(f.ds)?.phase).toBe('selected')
 })
 it.each(['dataSetId','coding','transform_enabled'])('holds the original upload when %s changes before path publication',async field=>{
  const f=await fixture(),row=f.http.records['Base_Import_solution']![0]!
  row['transform_enabled']=0
  const original=row[field]
  f.choose()
  f.http.rejectNextSave=true
  await expect(saveExcelTemplate(f.ds)).rejects.toThrow()
  row[field]=field==='transform_enabled'?1:'replacement'
  await expect(saveExcelTemplate(f.ds)).rejects.toThrow('模板原方案绑定已变化')
  expect(readExcelTemplate(f.ds)?.phase).toBe('publication')
  expect(f.http.saves).toHaveLength(0)
  row[field]=original
  await saveExcelTemplate(f.ds)
  expect(readExcelTemplate(f.ds)?.phase).toBe('complete')
  expect(f.http.saves).toHaveLength(1)
  expect(f.http.files.filter(item=>item.url==='/api/File/UploadFile')).toHaveLength(1)
 })
 it('keeps a confirmed path pending on a changed transformation until the original scheme returns',async()=>{
  const f=await fixture()
  f.choose()
  f.http.beforeDefinitionRead=async table=>{
   if(table==='Base_Import_solution'&&f.http.saves.length)f.http.records[table]![0]!['transform_enabled']=1
  }
  await expect(saveExcelTemplate(f.ds)).rejects.toThrow('模板路径已确认，但原方案回读失败')
  expect(readExcelTemplate(f.ds)?.phase).toBe('publication')
  await expect(retainExcelTemplate(f.ds)).rejects.toThrow('模板原方案绑定已变化')
  delete f.http.beforeDefinitionRead
  delete f.http.records['Base_Import_solution']![0]!['transform_enabled']
  await saveExcelTemplate(f.ds)
  expect(readExcelTemplate(f.ds)?.phase).toBe('complete')
  expect(f.http.saves).toHaveLength(1)
  expect(f.http.files.filter(item=>item.url==='/api/File/UploadFile')).toHaveLength(1)
 })
})

it('binds the template to the edited target once that draft is independently saved',async()=>{
 const f=await fixture()
 f.http.records['Base_DataSet']=[{rowid:'chosen-space',Name:'目标空间'}]
 await f.ds.getView('Base_DataSet')!.refresh()
 f.list.updateEditingValue('S1','dataSetId','chosen-space')
 f.choose()
 expect((await f.ds.saveRecord(f.list,'S1')).savedCount).toBe(1)
 await saveExcelTemplate(f.ds)
 expect(readExcelTemplate(f.ds)?.phase).toBe('complete')
 expect(f.target.rows[0]?.['dataSetId']).toBe('chosen-space')
 expect(f.http.files.filter(item=>item.url==='/api/File/UploadFile')).toHaveLength(1)
})

it('blocks file dispatch if the original transformation changes during byte capture',async()=>{
 const f=await fixture(),file=new File([bytes],'original.xlsx')
 Object.defineProperty(file,'arrayBuffer',{value:async()=>{
  f.target.rows[0]!['transform_enabled']=1
  return bytes.slice().buffer
 }})
 selectExcelTemplate(f.ds,'S1',file)
 await expect(saveExcelTemplate(f.ds)).rejects.toThrow()
 expect(f.http.files).toEqual([])
 expect(f.http.saves).toEqual([])
 expect(readExcelTemplate(f.ds)?.unconfirmed).toBe(false)
 cancelExcelTemplate(f.ds)
})

it.each(['before','after','retry','retain'] as const)('blocks same-path byte replacement at %s without replaying writes',async phase=>{
 const f=await fixture()
 f.choose()
 const replace=()=>{f.http.stored[1]=7}
 if(phase==='before'||phase==='after'){
  f.http.beforeDefinitionRead=async table=>{
   if(table==='Base_Import_solution'&&(phase==='before'?f.http.files.length>=2:f.http.saves.length>0))replace()
  }
 }else{
  f.http.rejectNextSave=true
  await expect(saveExcelTemplate(f.ds)).rejects.toThrow('Rejected before write')
  replace()
 }
 const proceed=()=>phase==='retain'?retainExcelTemplate(f.ds):saveExcelTemplate(f.ds)
 await expect(proceed()).rejects.toThrow('原模板字节尚未核定')
 expect(readExcelTemplate(f.ds)).toMatchObject({phase:'publication',unconfirmed:false})
 expect(f.http.saves).toHaveLength(phase==='after'?1:0)
 delete f.http.beforeDefinitionRead
 f.http.stored=bytes.slice()
 await proceed()
 expect(readExcelTemplate(f.ds)?.phase).toBe(phase==='retain'?'retained':'complete')
 expect(f.http.saves).toHaveLength(phase==='retain'?0:1)
 expect(f.http.files.filter(r=>r.url==='/api/File/UploadFile')).toHaveLength(1)
})

it('rejects a byte check outside the original publication and recovers a failed final download',async()=>{
 const f=await fixture(),check=f.ds.getView('TemplateVerification')!
 check.queryContext={commandId:'other'}
 await check.refresh()
 expect(check.loadingError).toBeTruthy()
 expect(f.http.files).toHaveLength(0)
 f.choose()
 f.http.beforeDefinitionRead=async table=>{
  if(table==='Base_Import_solution'&&f.http.saves.length)f.http.failRead=true
 }
 await expect(saveExcelTemplate(f.ds)).rejects.toThrow(/模板路径已确认.*download lost/)
 expect(f.http.saves).toHaveLength(1)
 expect(readExcelTemplate(f.ds)?.phase).toBe('publication')
 delete f.http.beforeDefinitionRead
 await saveExcelTemplate(f.ds)
 expect(readExcelTemplate(f.ds)?.phase).toBe('complete')
 expect(f.http.saves).toHaveLength(1)
 expect(f.http.files.filter(item=>item.url==='/api/File/UploadFile')).toHaveLength(1)
 const count=f.http.files.length
 expect(()=>check.readSnapshot()).toThrow()
 await check.refresh()
 expect(check.loadingError).toBeTruthy()
 expect(f.http.files).toHaveLength(count)
})

it('does not upload when the historical catalog lacks the byte verification view',async()=>{
 const config:{tables:{TemplateVerification?:unknown}}=JSON.parse(topicTexts[EXCEL]!)
 delete config.tables.TemplateVerification
 const f=await fixture(JSON.stringify(config))
 f.choose()
 await expect(saveExcelTemplate(f.ds)).rejects.toThrow('模板核验入口缺失')
 expect(f.http.files).toEqual([])
 expect(f.http.saves).toEqual([])
 cancelExcelTemplate(f.ds)
})

it.each(['publish','confirm','retain'])('rechecks the business link after file download during %s',async phase=>{
 const f=await fixture()
 f.choose()
 if(phase==='retain'){
  f.http.rejectNextSave=true
  await expect(saveExcelTemplate(f.ds)).rejects.toThrow('Rejected before write')
 }
 const scheme=f.http.records['Base_Import_solution']![0]!
 f.http.onDownload=()=>{
  const downloads=f.http.files.filter(request=>request.url==='/api/File/DownFile').length
  if(phase==='retain'||(phase==='confirm'?f.http.saves.length>0:downloads===2))scheme['templatePath']='/tenant/xlsxtemp/other.xlsx'
 }
 await expect(phase==='retain'?retainExcelTemplate(f.ds):saveExcelTemplate(f.ds)).rejects.toThrow('模板关联已变化')
 expect(readExcelTemplate(f.ds)?.phase).toBe('publication')
 expect(f.http.files.filter(request=>request.url==='/api/File/UploadFile')).toHaveLength(1)
 expect(f.http.saves.length).toBe(phase==='confirm'?1:0)
 expect(scheme['templatePath']).toBe('/tenant/xlsxtemp/other.xlsx')
})

async function linked(){
 const f=await fixture()
 f.http.records['Base_Import_solution']!.push({rowid:'S2',solutionName:'另一个方案',coding:'EXCEL2',templatePath:'/tenant/xlsxtemp/old.xlsx'})
 const review=await inspectTemplateReferences(f.ds,'S1')
 if(review.status!=='linked')throw Error('不能核对原方案')
 return {...f,review}
}
it('unlinks only the selected scheme and reopens the other reference on the same file version',async()=>{
 const f=await linked()
 expect(f.review.references.original.ownerIds).toEqual(['S1','S2'])
 expect(f.http.saves).toEqual([])
 await f.review.detach()
 expect(f.http.saves).toHaveLength(1)
 expect(f.http.saves[0]?.changed).toEqual([{rowid:'S1',templatePath:null}])
 expect(f.http.files.map(file=>file.url)).toEqual(Array(3).fill('/api/File/DownFile'))
 expect(pendingTemplateDetach(f.ds)).toBeUndefined()
 const next=await fixture()
 next.http.records=f.http.records
 await next.list.refresh()
 const again=await inspectTemplateReferences(next.ds,'S2')
 expect(again.references.original).toEqual({...f.review.references.original,ownerIds:['S2']})
 await expect(inspectTemplateReferences(next.ds,'S1')).rejects.toThrow()
 await expect(f.review.detach()).rejects.toThrow()
 expect(f.http.saves).toHaveLength(1)
})
it.each(['switched','relinked','other','content','hidden','stale','during-read'])('keeps both associations on conflict before detach: %s',async mode=>{
 const f=await linked(),rows=f.http.records['Base_Import_solution']!
 if(mode==='switched')f.scope.token='changed'
 if(mode==='relinked')rows[0]!['templatePath']='/tenant/xlsxtemp/new.xlsx'
 if(mode==='other')rows[1]!['templatePath']=null
 if(mode==='content')f.http.stored[0]=1
 if(mode==='hidden')f.http.maskedFields['Base_Import_solution']=['templatePath']
 if(mode==='stale')await f.list.refresh()
 if(mode==='during-read')f.http.onDownload=()=>{rows[0]!['templatePath']=null}
 await expect(f.review.detach()).rejects.toThrow()
 expect(f.http.saves).toEqual([])
})
it('verifies an unknown detach without submitting the path again',async()=>{
 const f=await linked()
 f.http.failAfterWrite=true
 await expect(f.review.detach()).rejects.toThrow()
 expect(pendingTemplateDetach(f.ds)).toEqual({id:'S1',confirmed:false})
 expect(()=>leaveTemplateVerification(f.ds)).toThrow()
 await expect(verifyTemplateDetach(f.ds)).rejects.toThrow()
 expect(f.http.saves).toHaveLength(1)
})
it('rechecks a confirmed path after a failed original file read without a second save',async()=>{
 const f=await linked()
 f.http.onDownload=()=>{if(f.http.saves.length)f.http.failRead=true}
 await expect(f.review.detach()).rejects.toThrow(/解除保存已确认/)
 expect(pendingTemplateDetach(f.ds)).toEqual({id:'S1',confirmed:true})
 delete f.http.onDownload
 await verifyTemplateDetach(f.ds)
 expect(pendingTemplateDetach(f.ds)).toBeUndefined()
 expect(f.http.saves).toHaveLength(1)
})

it('discards only its own rejected path change and allows a fresh decision',async()=>{
 const f=await linked()
 f.http.rejectNextSave=true
 await expect(f.review.detach()).rejects.toThrow()
 expect(pendingTemplateDetach(f.ds)).toBeUndefined()
 expect(f.target.hasEditingChanges()).toBe(false)
 expect(f.target.dirtyTracking.hasPendingChanges()).toBe(false)
 expect((await inspectTemplateReferences(f.ds,'S1')).status).toBe('linked')
})

it('does not report a verified detach when the other owner disappears during the final file read',async()=>{
 const f=await linked()
 f.http.onDownload=()=>{if(f.http.saves.length)f.http.records['Base_Import_solution']![1]!['templatePath']=null}
 await expect(f.review.detach()).rejects.toThrow(/已确认/)
 expect(pendingTemplateDetach(f.ds)?.confirmed).toBe(true)
 leaveTemplateVerification(f.ds)
 expect(f.http.saves).toHaveLength(1)
})

it('does not equate an omitted transform setting with an explicit null during template review',async()=>{
 const f=await linked()
 const row=f.http.records['Base_Import_solution']![0]!
 expect(row['transform_enabled']).toBeUndefined()
 f.http.onDownload=()=>{row['transform_enabled']=null}
 await expect(f.review.detach()).rejects.toThrow(/原方案已变化/)
 expect(f.http.saves).toEqual([])
})
