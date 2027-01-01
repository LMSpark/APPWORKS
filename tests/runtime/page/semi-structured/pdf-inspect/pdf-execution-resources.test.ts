import {expect,it,vi} from 'vitest'
import {readFileSync} from 'node:fs'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import { LowcodeDesignFileUpload } from '@/platform-adapters/api'
import { PdfInspectionRecoveryJournal } from '@spark-appworks/spark-batch'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {buildDataViewKey,resolveDataViewKey} from '@spark-appworks/spark-data'
import {HttpClientBase,isRecord,type RequestConfig,type HttpResponse} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {createPdfInspectionProjectionBindings,PDF_INSPECTION_HISTORY_TABLE,PDF_INSPECTION_SCENARIO_ID} from '@/platform-adapters/resources/semi-structured/pdf-inspect/runtime-bindings'
import {capturePdfInspectionUpload,createPdfInspectionUploadBindings,PDF_INSPECTION_UPLOAD_TABLE,stagePdfInspectionFile} from '@/platform-adapters/resources/semi-structured/pdf-inspect/upload-command'
import {createPdfInspectionInitBindings,PDF_INSPECTION_INIT_TABLE,PdfInspectionExecutionSession,recoverPdfInspectionTask,settlePdfInspectionTask,stagePdfInspectionTask} from '@/platform-adapters/resources/semi-structured/pdf-inspect/init-command'

class HistoryHttp extends HttpClientBase{
 calls:RequestConfig[]=[]
 protected override async executeRequest(config:RequestConfig):Promise<HttpResponse<unknown>>{
  this.calls.push(config)
  expect(config.url).toContain('/api/File/inspect/history')
  expect(config.data).toEqual({page:2,pageSize:1})
  return{data:{Code:200,Result:{page:2,pageSize:1,total:7,items:[{inspectJobId:'JOB',requestId:'REQ',configId:'RULE',status:'COMPLETED'}]}},status:200,statusText:'OK',headers:{}}
 }
}

function assemble(table:string|undefined,http:HttpClientBase){
 const source=readFileSync('config/pages/semi-structured/pdf-inspect-catalog/pagedata.json','utf8')
 const formal=new ScenarioViewConfig(PDF_INSPECTION_SCENARIO_ID,source),tables=formal.toJSON()['tables']
 if(!isRecord(tables))throw Error('PDF fixture has no tables')
 const config=table?formal.selectModelScope(table,[]):new ScenarioViewConfig(PDF_INSPECTION_SCENARIO_ID,JSON.stringify({
  ...formal.toJSON(),tables:Object.fromEntries(Object.entries(tables).filter(([key])=>key!=='Base_FileInspectConfig')),
 }))
 const readScope=()=>({token:'scope',headers:{'X-AppId':'APP'}})
 const runtime=new DataSpaceRuntimeApi({http,readScope})
 const projectionBindings=createPdfInspectionProjectionBindings({config,http,readScope,assertCurrent:()=>{}})
 const options={config,http,readScope,assertCurrent:()=>{}}
 const commandBindings={...createPdfInspectionUploadBindings(options),...createPdfInspectionInitBindings({...options,
  readStorage:()=>window.localStorage,readOwner:()=>({enterpriseId:'PDF-TEST',enterpriseShortName:'PDF-TEST',actorId:'USER',
   applicationId:'APP',scenarioId:PDF_INSPECTION_SCENARIO_ID}),
 })}
 return new LowcodeDataSpaceAssembler(runtime,http).assemble({config,space:{dataSpaceId:PDF_INSPECTION_SCENARIO_ID,name:'PDF核验'},models:[],relations:[],projectionBindings,commandBindings}).dataSet
}

it('keeps an incomplete recovery pending and settles the original request without replaying init',async()=>{
 const http=new class extends HttpClientBase{
  calls:RequestConfig[]=[]
  protected override async executeRequest(config:RequestConfig):Promise<HttpResponse<unknown>>{
   this.calls.push(config)
   const storage=Object.values(window.localStorage)
   expect(storage).toContain(JSON.stringify({version:1,requestId,recoveryUrl:`/pdf?pdfInspectionRequestId=${requestId}`}))
   if(config.url.endsWith('/init'))throw Error('reply lost')
   expect(config.url).toBe('/api/File/inspect/recover')
   expect(config.data).toEqual({requestId})
   const files=this.calls.length===2?[]:[{fileId:uploadId}]
   return{data:{Code:200,Result:{protocolVersion:'2.0',inspectJobId:'JOB',requestId,configId:this.calls.length===3?'OTHER':'RULE',status:'COMPLETED',progress:{total:1,finished:1},files}},status:200,statusText:'OK',headers:{}}
  }
 }()
 let requestId='',uploadId=''
 const upload=vi.spyOn(LowcodeDesignFileUpload.prototype,'uploadBinaryVersion').mockResolvedValue({
  templatePath:'/tenant/filedata/original.pdf',locator:{appType:'filedata',customPath:'',fileName:'original.pdf'},
 })
 const verify=vi.spyOn(LowcodeDesignFileUpload.prototype,'verifyBinaryVersion').mockResolvedValue(undefined)
 const dataSet=assemble(undefined,http)
 try{
  const uploadView=dataSet.getView(PDF_INSPECTION_UPLOAD_TABLE)!,initView=dataSet.getView(PDF_INSPECTION_INIT_TABLE)!
  await uploadView.refresh();await initView.refresh()
  uploadId=await stagePdfInspectionFile(dataSet,new File(['%PDF-fixture'],'original.pdf'),()=>{})
  const input={configId:'RULE',uploadIds:[uploadId],assertRule:()=>{},verifyRule:async()=>{},resolveRecoveryUrl:(id:string)=>`/pdf?pdfInspectionRequestId=${id}`}
  await expect(stagePdfInspectionTask(dataSet,input)).rejects.toThrow('尚无确认回执')
  await dataSet.saveChanges({views:[{tableName:PDF_INSPECTION_UPLOAD_TABLE,viewId:'default',ids:[uploadId]}]})
  requestId=await stagePdfInspectionTask(dataSet,input)
  expect(http.calls).toHaveLength(0)
  const save=()=>dataSet.saveChanges({views:[{tableName:PDF_INSPECTION_INIT_TABLE,viewId:'default',ids:[requestId]}]})
  await expect(save()).rejects.toThrow()
  expect(http.calls[0]?.data).toEqual({requestId,configId:'RULE',files:[{fileId:uploadId,appType:'filedata',filePath:'/tenant/filedata/original.pdf'}]})
  expect(initView.hasUnconfirmedSave).toBe(true)
  await expect(stagePdfInspectionTask(dataSet,input)).rejects.toThrow('原命令未就绪')
  await expect(save()).rejects.toThrow('原请求仍未核定')
  await expect(save()).rejects.toThrow('原请求仍未核定')
  expect(initView.hasUnconfirmedSave).toBe(true)
  expect(Object.values(window.localStorage)).toContain(JSON.stringify({version:1,requestId,recoveryUrl:`/pdf?pdfInspectionRequestId=${requestId}`}))
  await save()
  expect(initView.rows).toMatchObject([{requestId,inspectJobId:'JOB',fileCount:null}])
  expect(http.calls.map(call=>call.url.split('/').at(-1))).toEqual(['init','recover','recover','recover'])
  expect(upload).toHaveBeenCalledTimes(1)
  expect(verify).toHaveBeenCalledTimes(2)
  settlePdfInspectionTask(dataSet,requestId)
  expect(Object.values(window.localStorage).some(value=>value.includes(requestId))).toBe(false)
 }finally{upload.mockRestore();verify.mockRestore();dataSet.destroy()}
})

it('refuses distinct upload keys sharing one ACK path before recording or sending a task',async()=>{
 const http=new HistoryHttp(),dataSet=assemble(undefined,http)
 const upload=vi.spyOn(LowcodeDesignFileUpload.prototype,'uploadBinaryVersion').mockResolvedValue({
  templatePath:'/tenant/filedata/same.pdf',locator:{appType:'filedata',customPath:'',fileName:'same.pdf'},
 })
 const bytes=vi.spyOn(LowcodeDesignFileUpload.prototype,'verifyBinaryVersion').mockResolvedValue(undefined)
 const session=new PdfInspectionExecutionSession({dataSet,configId:'RULE',
  limits:{maxFiles:2,maxFileBytes:32,maxTotalFileBytes:64,maxZipBytes:32},assertReady:()=>{},verifyRule:async()=>{},resolveRecoveryUrl:id=>`/pdf?pdfInspectionRequestId=${id}`})
 const before=Object.values(window.localStorage)
 try{
  await dataSet.getView(PDF_INSPECTION_UPLOAD_TABLE)!.refresh()
  await dataSet.getView(PDF_INSPECTION_INIT_TABLE)!.refresh()
  await session.stageAll([new File(['same'],'a.pdf'),new File(['same'],'b.pdf')])
  await expect(session.submit()).rejects.toThrow('原件路径重复')
  await expect(session.submit()).rejects.toThrow('原件路径重复')
  expect(session.pending).toBe(false)
  expect(new Set(session.uploadIds).size).toBe(2)
  expect(upload).toHaveBeenCalledTimes(2)
  expect(http.calls).toEqual([])
  expect(session.requestId).toBeUndefined()
  expect(Object.values(window.localStorage)).toEqual(before)
 }finally{upload.mockRestore();bytes.mockRestore();dataSet.destroy()}
})

it.each([false,true])('owns cold recovery proof before separately settling an original request journal, damaged sibling %s',async damaged=>{
 const requestId='REQ',recoveryUrl=`/pdf?pdfInspectionRequestId=${requestId}`
 window.localStorage.clear()
 const journal=new PdfInspectionRecoveryJournal({storage:window.localStorage,
  owner:{enterpriseId:'PDF-TEST',enterpriseShortName:'PDF-TEST',actorId:'USER',applicationId:'APP',scenarioId:PDF_INSPECTION_SCENARIO_ID},
  resolveUrl:()=>recoveryUrl})
 journal.begin(requestId)
 let available=false,inspectJobId='JOB',configId='RULE'
 const http=new class extends HttpClientBase{
  calls:RequestConfig[]=[]
  protected override async executeRequest(config:RequestConfig):Promise<HttpResponse<unknown>>{
   this.calls.push(config)
   expect(config.url).toBe('/api/File/inspect/recover')
   expect(config.data).toEqual({requestId})
   if(!available)return{data:{Code:404,Message:'missing'},status:404,statusText:'Not Found',headers:{}}
   return{data:{Code:200,Result:{protocolVersion:'2.0',inspectJobId,requestId,configId,status:'COMPLETED',progress:{total:1,finished:1},files:[{fileId:'FILE'}]}},status:200,statusText:'OK',headers:{}}
  }
 }()
 const dataSet=assemble(undefined,http)
 try{
  await expect(recoverPdfInspectionTask({dataSet,requestId,resolveUrl:()=>recoveryUrl,assertCurrent:()=>{}})).rejects.toMatchObject({reason:'unavailable'})
  expect(journal.pending()).toHaveLength(1)
  available=true
  const remove=vi.spyOn(Storage.prototype,'removeItem').mockImplementationOnce(()=>{throw Error('cleanup unavailable')})
  const failedCleanup=await recoverPdfInspectionTask({dataSet,requestId,resolveUrl:()=>recoveryUrl,assertCurrent:()=>{}})
  expect(failedCleanup).toMatchObject({requestId,inspectJobId:'JOB',journal:{state:'failed'}})
  expect(dataSet.getView('PdfInspectionRecovery')?.rows).toMatchObject([{requestId,inspectJobId:'JOB'}])
  expect(journal.pending()).toHaveLength(1)
  remove.mockRestore()
  inspectJobId='UNRELATED'
  await expect(recoverPdfInspectionTask({dataSet,requestId,resolveUrl:()=>recoveryUrl,assertCurrent:()=>{}})).rejects.toMatchObject({reason:'unavailable'})
  expect(journal.pending()).toHaveLength(1)
  inspectJobId='JOB'
  configId='OTHER'
  await expect(recoverPdfInspectionTask({dataSet,requestId,resolveUrl:()=>recoveryUrl,assertCurrent:()=>{}})).rejects.toMatchObject({reason:'unavailable'})
  expect(journal.pending()).toHaveLength(1)
  configId='RULE'
  const key=window.localStorage.key(0)
  if(!key||!key.endsWith(':REQ'))throw Error('缺少原请求定位')
  const sibling=`${key}_OTHER`
  if(damaged)window.localStorage.setItem(sibling,'{')
  const recovered=await recoverPdfInspectionTask({dataSet,requestId,resolveUrl:()=>recoveryUrl,assertCurrent:()=>{}})
  expect(recovered.journal).toEqual({state:'settled'})
  expect(window.localStorage.getItem(key)).toBeNull()
  if(damaged){
   expect(window.localStorage.getItem(sibling)).toBe('{')
   expect(()=>journal.pending()).toThrow()
  }else expect(journal.pending()).toEqual([])
  expect(http.calls.map(call=>call.url)).toEqual([
   '/api/File/inspect/recover','/api/File/inspect/recover','/api/File/inspect/recover','/api/File/inspect/recover','/api/File/inspect/recover',
  ])
 }finally{window.localStorage.clear();dataSet.destroy()}
})

it.each(['while-loading','after-selection'])('rejects same-key recovery replacement %s without settling its pointer',async mode=>{
 const requestId='REQ-ORIGINAL',resolveUrl=(id:string)=>`/pdf?pdfInspectionRequestId=${id}`
 window.localStorage.clear()
 const journal=new PdfInspectionRecoveryJournal({storage:window.localStorage,
  owner:{enterpriseId:'PDF-TEST',enterpriseShortName:'PDF-TEST',actorId:'USER',applicationId:'APP',scenarioId:PDF_INSPECTION_SCENARIO_ID},resolveUrl})
 journal.begin(requestId)
 let release:(()=>void)|undefined
 const http=new class extends HttpClientBase{
  calls=0
  protected override async executeRequest():Promise<HttpResponse<unknown>>{
   this.calls++
   if(this.calls===1&&mode==='while-loading')await new Promise<void>(resolve=>{release=resolve})
   return{data:{Code:200,Result:{protocolVersion:'2.0',inspectJobId:'JOB',requestId,status:'COMPLETED',progress:{total:1,finished:1},files:[{fileId:'FILE'}]}},status:200,statusText:'OK',headers:{}}
  }
 }()
 const dataSet=assemble(undefined,http),view=dataSet.getView('PdfInspectionRecovery')!
 try{
  if(mode==='after-selection'){
   const select=view.setCurrentRowById.bind(view)
   vi.spyOn(view,'setCurrentRowById').mockImplementationOnce(id=>{const result=select(id);void view.refresh();return result})
  }
  const original=recoverPdfInspectionTask({dataSet,requestId,resolveUrl,assertCurrent:()=>{}})
  if(mode==='while-loading'){
   await vi.waitFor(()=>expect(release).toBeDefined())
   await view.refresh()
   release?.()
  }
  await expect(original).rejects.toMatchObject({reason:'unavailable'})
  expect(journal.pending()).toHaveLength(1)
 }finally{window.localStorage.clear();dataSet.destroy()}
})

it('does not settle a superseded PDF recovery response',async()=>{
 const requestId='STALE-REQ',recoveryUrl=`/pdf?pdfInspectionRequestId=${requestId}`
 window.localStorage.clear()
 const journal=new PdfInspectionRecoveryJournal({storage:window.localStorage,
  owner:{enterpriseId:'PDF-TEST',enterpriseShortName:'PDF-TEST',actorId:'USER',applicationId:'APP',scenarioId:PDF_INSPECTION_SCENARIO_ID},
  resolveUrl:()=>recoveryUrl})
 journal.begin(requestId)
 let release:((value:HttpResponse<unknown>)=>void)|undefined,current=true
 const http=new class extends HttpClientBase{
  protected override async executeRequest():Promise<HttpResponse<unknown>>{
   return new Promise(resolve=>{release=resolve})
  }
 }()
 const dataSet=assemble(undefined,http)
 try{
  const recovering=recoverPdfInspectionTask({dataSet,requestId,resolveUrl:()=>recoveryUrl,
   assertCurrent:()=>{if(!current)throw new Error('page target stale')}})
  await vi.waitFor(()=>expect(release).toBeDefined())
  current=false
  release?.({data:{Code:200,Result:{protocolVersion:'2.0',inspectJobId:'JOB',requestId,status:'COMPLETED',progress:{total:1,finished:1},files:[{fileId:'FILE'}]}},
   status:200,statusText:'OK',headers:{}})
  await expect(recovering).rejects.toThrow('page target stale')
  expect(journal.pending()).toHaveLength(1)
 }finally{window.localStorage.clear();dataSet.destroy()}
})

it('stages an original File through the configured PDF command and saves that row only',async()=>{
 const dataSet=assemble(PDF_INSPECTION_UPLOAD_TABLE,new HistoryHttp())
 const file=new File(['%PDF-fixture'],'original.pdf')
 const upload=vi.spyOn(LowcodeDesignFileUpload.prototype,'uploadBinaryVersion').mockResolvedValue({
  templatePath:'/tenant/filedata/original.pdf',locator:{appType:'filedata',customPath:'',fileName:'original.pdf'},
 })
 const verify=vi.spyOn(LowcodeDesignFileUpload.prototype,'verifyBinaryVersion').mockResolvedValue(undefined)
 try{
  const view=dataSet.getView(PDF_INSPECTION_UPLOAD_TABLE)!
  await view.refresh()
  await expect(view.addRow({originalName:file.name,size:file.size})).rejects.toThrow('缺少本次原文件许可')
  const id=await stagePdfInspectionFile(dataSet,file,()=>{})
  expect(upload).not.toHaveBeenCalled()
  expect(view.dirtyTracking.isPendingCreate(id)).toBe(true)
  expect(()=>capturePdfInspectionUpload(dataSet,id)).toThrow('尚无确认回执')
  const saved=await dataSet.saveChanges({views:[{tableName:PDF_INSPECTION_UPLOAD_TABLE,viewId:'default',ids:[id]}]})
  expect(saved.success).toBe(true)
  expect(upload).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({file}))
  expect(verify).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({file}))
  expect(view.rows).toMatchObject([{uploadId:id,filePath:'/tenant/filedata/original.pdf'}])
  const proof=capturePdfInspectionUpload(dataSet,id)
  expect(proof.input).toEqual({fileId:id,appType:'filedata',filePath:'/tenant/filedata/original.pdf'})
  verify.mockRejectedValueOnce(Error('bytes unavailable'))
  await expect(proof.verifyBytes()).rejects.toThrow('bytes unavailable')
  expect(proof.assertCurrent).toThrow()
  expect(()=>capturePdfInspectionUpload(dataSet,id)).toThrow('尚无确认回执')
  await proof.verifyBytes()
  expect(proof.assertCurrent).not.toThrow()
  expect(upload).toHaveBeenCalledTimes(1)
  await view.refresh()
  expect(proof.assertCurrent).toThrow()
 }finally{upload.mockRestore();verify.mockRestore();dataSet.destroy()}
})

it('rejects an invalid PDF execution batch before staging upload rows',async()=>{
 const dataSet=assemble(PDF_INSPECTION_UPLOAD_TABLE,new HistoryHttp())
 const session=new PdfInspectionExecutionSession({dataSet,configId:'RULE',
  limits:{maxZipBytes:5,maxFiles:1,maxFileBytes:5,maxTotalFileBytes:5},assertReady:()=>{},verifyRule:async()=>{},resolveRecoveryUrl:id=>`/pdf?${id}`})
 try{
  const view=dataSet.getView(PDF_INSPECTION_UPLOAD_TABLE)!
  await view.refresh()
  await expect(session.stageAll([new File(['123'],'one.pdf'),new File(['456'],'two.pdf')])).rejects.toThrow('服务限制')
  expect(view.rows).toEqual([])
 }finally{dataSet.destroy()}
})

it.each(['selection','zip','partial','empty'] as const)('protects the original PDF batch during staging (%s)',async mode=>{
 const dataSet=assemble(PDF_INSPECTION_UPLOAD_TABLE,new HistoryHttp())
 const view=dataSet.getView(PDF_INSPECTION_UPLOAD_TABLE)!
 const files=[new File(['1234'],'one.pdf'),new File(['12'],'two.ZIP')]
 const session=new PdfInspectionExecutionSession({dataSet,configId:'RULE',
  limits:{maxFiles:2,maxFileBytes:5,maxTotalFileBytes:6,maxZipBytes:2},assertReady:()=>{},verifyRule:async()=>{},resolveRecoveryUrl:id=>id})
 try{
  await view.refresh()
  if(mode==='selection'){
   const staging=session.stageAll(files)
   files.splice(1,1,new File(['123456'],'replaced.txt'))
   await staging
   expect(view.rows.map(row=>row['originalName'])).toEqual(['one.pdf','two.ZIP'])
   expect(session.uploadIds).toHaveLength(2)
  }else if(mode==='partial'){
   const add=view.addRow.bind(view)
   vi.spyOn(view,'addRow').mockImplementationOnce(row=>add(row)).mockRejectedValueOnce(Error('staging failed'))
   await expect(session.stageAll(files)).rejects.toThrow('staging failed')
   await expect(session.submit()).rejects.toThrow('原文件命令未就绪')
   expect(session.dispatched).toBe(false)
   const upload=vi.spyOn(LowcodeDesignFileUpload.prototype,'uploadBinaryVersion').mockRejectedValue(Error('unexpected upload'))
   try{
    await expect(dataSet.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId,ids:[...session.uploadIds]}]})).rejects.toThrow('批次未完整暂存')
    expect(upload).not.toHaveBeenCalled()
   }finally{upload.mockRestore()}
   session.cancel()
   expect(session.pending).toBe(false)
   expect(view.rows).toEqual([])
  }else{
   await expect(session.stageAll(mode==='zip'?[new File(['123'],'one.ZIP')]:[])).rejects.toThrow('服务限制')
   expect(view.rows).toEqual([])
  }
 }finally{dataSet.destroy()}
})

it('blocks dispatch of the remaining batch when cancellation fails partway',async()=>{
 const dataSet=assemble(PDF_INSPECTION_UPLOAD_TABLE,new HistoryHttp())
 const session=new PdfInspectionExecutionSession({dataSet,configId:'RULE',
  limits:{maxZipBytes:5,maxFiles:2,maxFileBytes:5,maxTotalFileBytes:10},assertReady:()=>{},verifyRule:async()=>{},resolveRecoveryUrl:id=>`/pdf?${id}`})
 try{
  const view=dataSet.getView(PDF_INSPECTION_UPLOAD_TABLE)!
  await view.refresh()
  await session.stageAll([new File(['1'],'one.pdf'),new File(['2'],'two.pdf')])
  const discard=view.discardPendingChanges.bind(view)
  vi.spyOn(view,'discardPendingChanges').mockImplementationOnce(ids=>discard(ids)).mockImplementationOnce(()=>{throw new Error('cancel failed')})
  expect(()=>session.cancel()).toThrow('cancel failed')
  expect(session.uploadIds).toHaveLength(1)
  await expect(session.submit()).rejects.toThrow('原文件命令未就绪')
  expect(session.dispatched).toBe(false)
 }finally{dataSet.destroy()}
})

it.each(['multiple','upload-recovery','withdrawn-init','replaced-file','rule-changed'] as const)('settles PDF upload and initialization separately for %s',async mode=>{
 const http=new class extends HttpClientBase{
  readonly calls:RequestConfig[]=[]
  protected override async executeRequest(config:RequestConfig):Promise<HttpResponse<unknown>>{
   this.calls.push(config)
   const data=config.data
   if(!isRecord(data)||typeof data['requestId']!=='string'||!Array.isArray(data['files']))throw Error('Missing original PDF command')
   return{data:{Code:200,Result:{protocolVersion:'2.0',inspectJobId:'JOB',requestId:data['requestId'],status:'QUEUED',fileCount:data['files'].length}},status:200,statusText:'OK',headers:{}}
  }
 }()
 const upload=vi.spyOn(LowcodeDesignFileUpload.prototype,'uploadBinaryVersion').mockImplementation(async ({file})=>({
  templatePath:`/tenant/filedata/${file.name}`,locator:{appType:'filedata',customPath:'',fileName:file.name},
 }))
 const bytes=vi.spyOn(LowcodeDesignFileUpload.prototype,'verifyBinaryVersion').mockResolvedValue(undefined)
 if(mode==='upload-recovery')bytes.mockRejectedValueOnce(Error('Uploaded bytes temporarily unavailable'))
 let ready=true
 const dataSet=assemble(undefined,http)
 const session=new PdfInspectionExecutionSession({dataSet,configId:'RULE',limits:{maxZipBytes:5,maxFiles:2,maxFileBytes:32,maxTotalFileBytes:64},
  assertReady:()=>{if(!ready)throw Error('rule changed')},verifyRule:async()=>{},resolveRecoveryUrl:id=>`/pdf?pdfInspectionRequestId=${id}`})
 const uploadView=dataSet.getView(PDF_INSPECTION_UPLOAD_TABLE)!,init=dataSet.getView(PDF_INSPECTION_INIT_TABLE)!
 try{
  await uploadView.refresh();await init.refresh()
  await session.stageAll(mode==='withdrawn-init'?[new File(['1'],'one.pdf')]:[new File(['1'],'one.pdf'),new File(['2'],'two.pdf')])
  const saveChanges=dataSet.saveChanges.bind(dataSet),save=vi.spyOn(dataSet,'saveChanges')
  if(mode==='replaced-file'||mode==='rule-changed'){
   bytes.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined)
   if(mode==='replaced-file')bytes.mockRejectedValueOnce(Error('original bytes changed'))
   else bytes.mockResolvedValueOnce(undefined).mockImplementationOnce(async()=>{ready=false})
   await expect(session.submit()).rejects.toThrow(mode==='replaced-file'?'original bytes changed':'rule changed')
   expect(http.calls).toEqual([])
   expect(init.hasUnconfirmedSave).toBe(false)
   expect(init.dirtyTracking.isPendingCreate(session.requestId!)).toBe(true)
   expect(bytes.mock.calls[2]?.[0].file).toBe(upload.mock.calls[0]?.[0].file)
   expect(bytes.mock.calls[2]?.[0].receipt).toBe(bytes.mock.calls[0]?.[0].receipt)
   ready=true
  }
  if(mode==='withdrawn-init'){
   save.mockImplementation(options=>{
    if(options?.views?.[0]?.tableName===PDF_INSPECTION_INIT_TABLE)init.discardPendingChanges([...init.dirtyTracking.pendingCreateIds])
    return saveChanges(options)
   })
   await expect(session.submit()).rejects.toThrow('没有已确认的保存回执')
   expect(session.receiptRecorded).toBe(false)
   expect(http.calls).toEqual([])
   expect(session.requestId).toBeUndefined()
   save.mockRestore()
  }
  if(mode==='upload-recovery'){
   await expect(session.submit()).rejects.toThrow()
   save.mockClear()
   const verify=vi.spyOn(dataSet,'verifySaveJournalAndRead'),batchId=dataSet.saveJournal.batchId
   expect(await session.submit()).toBeUndefined()
   expect(save).not.toHaveBeenCalled()
   expect(verify).toHaveBeenCalledExactlyOnceWith({batchId,receiptViews:[uploadView],readbackViews:[]})
   expect(http.calls).toEqual([])
   expect(upload).toHaveBeenCalledTimes(1)
   expect(session.submitLabel).toBe('继续上传文件')
  }
  expect(await session.submit()).toEqual(session.requestId)
  expect(upload).toHaveBeenCalledTimes(mode==='withdrawn-init'?1:2)
  expect(init.rows[0]?.['fileCount']).toBe(session.uploadIds.length)
  expect(http.calls).toHaveLength(1)
  expect(http.calls[0]?.data).toMatchObject({requestId:session.requestId,files:session.uploadIds.map(fileId=>({fileId}))})
 }finally{upload.mockRestore();bytes.mockRestore();dataSet.destroy()}
})

it('loads PDF history through the formal scenario assembler and the exported readonly binding',async()=>{
 const http=new HistoryHttp()
 const dataSet=assemble(PDF_INSPECTION_HISTORY_TABLE,http)
 try{
  const view=dataSet.getView(PDF_INSPECTION_HISTORY_TABLE)!
  expect(resolveDataViewKey(buildDataViewKey(PDF_INSPECTION_HISTORY_TABLE,'default',PDF_INSPECTION_SCENARIO_ID),dataSet)).toBe(view)
  view.pageSize=1;view.page=2
  await view.refresh()
  expect(view.loadingError).toBeNull();expect(view.rows).toMatchObject([{inspectJobId:'JOB',requestId:'REQ'}])
  expect(view.total).toBe(7);expect(http.calls).toHaveLength(1)
  expect(view.countReported).toBe(true)
  expect(view.captureReadRow(view.rows[0]!,['inspectJobId','requestId'])).not.toThrow()
  expect(view.fieldAccess(view.rows[0]!,'status').write).toBe('denied')
 }finally{dataSet.destroy()}
})

it.each([
 {table:'PdfInspectionResult',endpoint:'result',context:{inspectJobId:'JOB'}},
 {table:'PdfInspectionRecovery',endpoint:'recover',context:{requestId:'REQ'}},
])('binds $endpoint to an exact original identity and keeps file evidence',async({table,endpoint,context})=>{
 const files=[{fileId:'FILE',rules:[{ruleId:'RULE',matched:false}]}]
 const http=new class extends HttpClientBase{
  calls=0
  protected override async executeRequest(config:RequestConfig):Promise<HttpResponse<unknown>>{
   this.calls++
   expect(config.url).toContain(`/api/File/inspect/${endpoint}`)
   expect(config.data).toEqual(context)
   return{data:{Code:200,Result:{protocolVersion:'2.0',inspectJobId:'JOB',requestId:'REQ',status:'COMPLETED',progress:{total:1,finished:1},files}},status:200,statusText:'OK',headers:{}}
  }
 }()
 const dataSet=assemble(table,http)
 try{
  const view=dataSet.getView(table)!
  await view.refresh()
  expect(view.loadingError).toBeTruthy()
  expect(http.calls).toBe(0)
  view.queryContext=context
  await view.refresh()
  expect(view.loadingError).toBeNull()
  expect(view.rows).toMatchObject([{status:'COMPLETED',files}])
  expect(http.calls).toBe(1)
 }finally{dataSet.destroy()}
})

it('reads limits from the service without sending a task identity',async()=>{
 const limits={protocolVersion:'2.0',maxFiles:4,maxFileBytes:1024,maxTotalFileBytes:4096,maxTotalSourceBytes:8192,
  maxZipBytes:4096,maxZipEntries:16,maxPages:32,maxTextCharsPerPage:512,maxRenderedPixels:4096}
 const http=new class extends HttpClientBase{
  protected override async executeRequest(config:RequestConfig):Promise<HttpResponse<unknown>>{
   expect(config.url).toContain('/api/File/inspect/limits')
   return{data:{Code:200,Result:limits},status:200,statusText:'OK',headers:{}}
  }
 }()
 const dataSet=assemble('PdfInspectionLimits',http)
 try{
  const view=dataSet.getView('PdfInspectionLimits')!
  await view.refresh()
  expect(view.loadingError).toBeNull()
  expect(view.rows).toMatchObject([{id:'limits',...limits}])
 }finally{dataSet.destroy()}
})

it.each(['foreign','missing','partial','wrong-total','archive','archive-mapped','archive-foreign'] as const)('checks file evidence against the original request for %s',async mode=>{
 let requestId='',ids:readonly string[]=[],correct=false,job='JOB'
 const http=new class extends HttpClientBase{
  starts=0
  protected override async executeRequest(config:RequestConfig):Promise<HttpResponse<unknown>>{
   if(config.url.endsWith('/init')){this.starts++;throw Error('reply lost')}
   expect(config.url).toBe('/api/File/inspect/recover')
   expect(config.data).toEqual({requestId})
   const keys=correct?[...ids].reverse():mode==='foreign'?['OTHER',ids[1]]:mode.startsWith('archive')?['ENTRY']:[ids[0]]
   const files=mode==='archive-mapped'||mode==='archive-foreign'?[{
    fileId:'ENTRY',entryName:'order.pdf',sourceFileId:mode==='archive-foreign'&&!correct?'other':ids[0],
    executionStatus:'COMPLETED',conclusion:'REVIEW',rules:[{ruleId:'seal',status:'REVIEW',evidence:{page:7}}],
   }]:keys.map(fileId=>({fileId}))
   return{data:{Code:200,Result:{protocolVersion:'2.0',inspectJobId:job,requestId,configId:'RULE',
    status:mode==='partial'||mode==='wrong-total'&&!correct?'RUNNING':'COMPLETED',progress:{total:mode==='partial'?2:mode==='wrong-total'&&!correct?3:files.length,finished:files.length},files}},status:200,statusText:'OK',headers:{}}
  }
 }()
 const upload=vi.spyOn(LowcodeDesignFileUpload.prototype,'uploadBinaryVersion').mockImplementation(async({file})=>({
  templatePath:`/tenant/filedata/${file.name}`,locator:{appType:'filedata',customPath:'',fileName:file.name},
 }))
 const verify=vi.spyOn(LowcodeDesignFileUpload.prototype,'verifyBinaryVersion').mockResolvedValue(undefined)
 const dataSet=assemble(undefined,http),resolveUrl=(id:string)=>`/pdf?pdfInspectionRequestId=${id}`
 const session=new PdfInspectionExecutionSession({dataSet,configId:'RULE',limits:{maxFiles:2,maxFileBytes:32,maxTotalFileBytes:64,maxZipBytes:32},
  assertReady:()=>{},verifyRule:async()=>{},resolveRecoveryUrl:resolveUrl})
 try{
  await dataSet.getView(PDF_INSPECTION_UPLOAD_TABLE)!.refresh()
  await dataSet.getView(PDF_INSPECTION_INIT_TABLE)!.refresh()
  await session.stageAll(mode.startsWith('archive')?[new File(['1'],'one.ZIP')]:[new File(['1'],'one.pdf'),new File(['2'],'two.pdf')])
  ids=session.uploadIds
  await expect(session.submit()).rejects.toThrow()
  requestId=session.requestId!
  const read=()=>recoverPdfInspectionTask({dataSet,requestId,resolveUrl,assertCurrent:()=>{}})
  if(mode==='foreign'||mode==='missing'||mode==='wrong-total'||mode==='archive-foreign'){
   await expect(session.submit()).rejects.toThrow('原请求仍未核定')
   await expect(read()).rejects.toMatchObject({reason:'unavailable'})
   expect(Object.values(window.localStorage).some(value=>value.includes(requestId))).toBe(true)
   correct=true
  }
  expect(await session.submit()).toBe(requestId)
  const evidence=(await read()).fileEvidence
  if(mode==='partial')expect(evidence).toContain(`第 2 件（${ids[1]}）`)
  if(mode==='archive-mapped'||mode==='archive-foreign'){
   expect(evidence).toContain('ZIP 已对应 1 项')
   expect(evidence).toContain('结果 #1，规则 seal，第 7 页')
  }
  expect(evidence).toContain(mode.startsWith('archive')?'ZIP':mode==='partial'?'已核对 1 项':'已核对 2 项')
  job='OTHER'
  await expect(read()).rejects.toMatchObject({reason:'unavailable'})
  expect(http.starts).toBe(1)
  expect(upload).toHaveBeenCalledTimes(ids.length)
 }finally{upload.mockRestore();verify.mockRestore();dataSet.destroy()}
})
