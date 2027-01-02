import {afterEach,describe,expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import type {HttpResponse,RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {inspectExcelAllocation,createExcelCatalogBindings,startExcelSchemeCreation,saveExcelSchemeCreation,cancelExcelSchemeCreation,readExcelSchemeCreation,endExcelSchemeCreation} from '@/platform-adapters/resources/semi-structured/excel-import/catalog/creation'
import {ApiBackend} from '../../api-provider/api-provider.fixture'
import {buildFormalModels} from './structured-config-catalog.fixture'
import {EXCEL,topicModels,topicTexts} from './formal-topic.fixture'

class Service extends ApiBackend{
 allocations:RequestConfig[]=[]
 allocationBody:unknown={Code:200,Result:'EXCEL-002'}
 rejectWriteback=false
 protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>>{
  if(request.url.startsWith('/api/Codeing/GetCodeString/')){this.allocations.push(request);if(this.rejectWriteback)this.rejectNextSave=true;return{data:this.allocationBody,status:200,statusText:'OK',headers:{}}}
  return super.executeRequest(request)
 }
}
const sets:DataSet[]=[]
afterEach(()=>sets.splice(0).forEach(ds=>ds.destroy()))
async function fixture(existing?:Service, recovery=false){
 const http=existing??new Service(),scope={token:'scope',headers:{'X-AppId':'APP','tenant-id':'tenant'}},config=new ScenarioViewConfig(EXCEL,topicTexts[EXCEL]!)
 if(!existing)http.records={Base_Import_solution:[{rowid:'OLD',solutionName:'原方案',coding:''}],Base_DataSet:[{rowid:'SPACE',Name:'目标空间'}],Base_UserInfo:[]}
 const runtime=new DataSpaceRuntimeApi({http,readScope:()=>scope})
 const actor={id:'U'}
 const design={
  readSpaceDefinition:async()=>({dataSpaceId:EXCEL,name:'Excel'}),
  readTableModel:async()=>{
    const record=buildFormalModels({CodeLog:['rowid','CodeDesignId','BusRowid','Creator','UesCode']})[0]!
    return {...record,sourceTableId:'CODES',sourceName:'Base_CodeAndBusInfo',fields:record.fields.map(field=>field.primaryKey?{...field,name:'row_id'}:field)}
  },
 }
 const bindings=createExcelCatalogBindings({config,http,readScope:()=>scope,assertCurrent:()=>undefined,
  ...(recovery ? {recovery:{runtime,design,readActor:()=>actor.id}} : {})})
 const {dataSet:ds}=new LowcodeDataSpaceAssembler(runtime,http).assemble({config,space:{dataSpaceId:EXCEL,name:'Excel'},models:topicModels(EXCEL),relations:[],...bindings});sets.push(ds)
 const list=ds.getView('Base_Import_solution')!,target=ds.getView('Base_Import_solution','editorTarget')!,command=ds.getView('BusinessCodeAssignment')!
 await list.refresh();await ds.getView('Base_DataSet')!.refresh()
 const start=async()=>{const id=await startExcelSchemeCreation(ds);list.updateEditingValue(id,'solutionName','新方案');list.updateEditingValue(id,'dataSetId','SPACE');return id}
 return{ds,http,list,target,command,start,scope,actor}
}
describe('Excel scheme creation through declared native views',()=>{
 it('cancels the native Added input without any allocation or backend write',async()=>{
  const f=await fixture(),id=await f.start();expect(readExcelSchemeCreation(f.ds)?.id).toBe(id);cancelExcelSchemeCreation(f.ds)
  expect(f.list.rows.some(row=>f.list.getPkKey(row)===id)).toBe(false);expect(f.http.saves).toEqual([]);expect(f.http.allocations).toEqual([])
 })
 it('confirms the original Added, assigns once, and writes coding only to the same row',async()=>{
  const f=await fixture(),id=await f.start();await saveExcelSchemeCreation(f.ds)
  expect(f.http.saves).toHaveLength(2);expect(f.http.saves[0]).toMatchObject({added:[{rowid:id,solutionName:'新方案',dataSetId:'SPACE'}],changed:[]});expect(f.http.saves[1]).toMatchObject({added:[],changed:[{rowid:id,coding:'EXCEL-002'}]})
  expect(Object.keys(f.http.saves[1]!.changed[0]!).sort()).toEqual(['coding','rowid'])
  expect(f.http.allocations).toHaveLength(1);expect(f.http.allocations[0]?.url).toContain(`/${id}/A3A38857F7584319844A826EF9AAA881`)
  expect(f.target.rows[0]).toMatchObject({rowid:id,coding:'EXCEL-002'});expect(readExcelSchemeCreation(f.ds)?.phase).toBe('complete')
 })
 it('keeps a lost Added receipt pending despite matching readback before any code allocation',async()=>{
  const f=await fixture(),id=await f.start();f.http.failAfterWrite=true
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
  const save=vi.spyOn(f.ds,'saveChanges'),verify=vi.spyOn(f.ds,'verifySaveJournalAndRead'),batchId=f.ds.saveJournal.batchId
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow('原请求终态')
  expect(save).not.toHaveBeenCalled()
  expect(verify).toHaveBeenCalledExactlyOnceWith({batchId,receiptViews:[f.list],readbackViews:[],requireOriginalReceipt:true})
  expect(readExcelSchemeCreation(f.ds)?.id).toBe(id)
  expect(f.http.allocations).toHaveLength(0)
  expect(f.http.saves).toHaveLength(1)
 })
 it('retains the confirmed code after failed writeback and command refresh without allocating again',async()=>{
  const f=await fixture(),id=await f.start();f.http.rejectWriteback=true
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow();await f.command.refresh();expect(readExcelSchemeCreation(f.ds)?.id).toBe(id)
  await saveExcelSchemeCreation(f.ds);expect(f.http.allocations).toHaveLength(1);expect(f.http.records['Base_Import_solution']!.find(row=>row['rowid']===id)?.['coding']).toBe('EXCEL-002')
 })
 it.each(['interrupted','changed-target'] as const)('retains the Added receipt when allocation never reaches transport: %s',async mode=>{
  const f=await fixture(),id=await f.start()
  let first=true
  f.http.interceptors.request.use({onRequest:async config=>{
   if(first&&config.url.startsWith('/api/Codeing/GetCodeString/')){
    first=false
    if(mode==='interrupted')throw Error('request preparation interrupted')
    f.target.queryContext={importConfigId:'OTHER'}
   }
   return config
  }})
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
  expect(f.http.allocations).toHaveLength(0)
  expect(f.http.saves).toHaveLength(1)
  expect(readExcelSchemeCreation(f.ds)).toMatchObject({phase:'allocation',id,unconfirmed:false})
  if(mode==='interrupted'){
   await saveExcelSchemeCreation(f.ds)
   expect(f.http.allocations).toHaveLength(1)
   expect(f.http.saves).toHaveLength(2)
   expect(f.http.saves[1]?.changed).toEqual([{rowid:id,coding:'EXCEL-002'}])
  }else{
   await endExcelSchemeCreation(f.ds)
   expect(readExcelSchemeCreation(f.ds)?.phase).toBe('retained')
   expect(f.http.allocations).toHaveLength(0)
  }
 })
 it.each(['EXCEL-005','操作成功','EXCEL-OTHER'])('checks the original allocation before accepting a Message-only receipt (%s)',async message=>{
  const f=await fixture(undefined,true),id=await f.start()
  f.http.allocationBody={Code:200,Type:'success',Message:message}
  f.http.records['CodeLog']=[{rowid:'LOG',CodeDesignId:'A3A38857F7584319844A826EF9AAA881',BusRowid:id,Creator:'U',UesCode:'EXCEL-005'}]
  if(message==='EXCEL-005'){
   await saveExcelSchemeCreation(f.ds)
   expect(f.target.rows[0]?.['coding']).toBe('EXCEL-005')
   expect(readExcelSchemeCreation(f.ds)?.phase).toBe('complete')
  }else{
   await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
   expect(f.command.hasUnconfirmedSave).toBe(true)
   expect(f.http.saves).toHaveLength(1)
  }
  expect(f.http.allocations).toHaveLength(1)
  expect(f.http.reads.filter(read=>read.table==='CodeLog')).toHaveLength(message==='EXCEL-005'?3:1)
 })
 it.each(['exact','absent','masked','changed-actor','other-creator','duplicates'])('reads only the original allocation in a new query without another GetCodeString (%s)',async mode=>{
  const f=await fixture(undefined,true),id=await f.start()
  f.http.allocationBody={Code:200,Result:null}
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
  const row={rowid:'LOG',CodeDesignId:'A3A38857F7584319844A826EF9AAA881',BusRowid:id,Creator:mode==='other-creator'?'V':'U',UesCode:'EXCEL-005'}
  f.http.records['CodeLog']=[{...row,rowid:'OTHER',BusRowid:'OLD'},{...row,rowid:'MISC',CodeDesignId:'OTHER'}]
  if(mode!=='absent')f.http.records['CodeLog'].push(row)
  if(mode==='duplicates')f.http.records['CodeLog'].push({...row,rowid:'DUP'})
  if(mode==='masked')f.http.maskedFields['CodeLog']=['UesCode']
  if(mode==='changed-actor')f.http.beforeDefinitionRead=async table=>{if(table==='CodeLog')f.actor.id='V'}
  if(mode==='exact'){
   await saveExcelSchemeCreation(f.ds)
   expect(f.http.saves).toHaveLength(1)
   expect(readExcelSchemeCreation(f.ds)?.phase).toBe('writeback')
   await saveExcelSchemeCreation(f.ds)
   expect(f.target.rows[0]?.['coding']).toBe('EXCEL-005')
   expect(readExcelSchemeCreation(f.ds)?.phase).toBe('complete')
  }else{
   await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
   expect(f.command.hasUnconfirmedSave).toBe(true)
   expect(f.http.saves).toHaveLength(1)
  }
  expect(f.http.reads.find(item=>item.table==='CodeLog')?.data).toMatchObject({
    Table:[{Fields:expect.arrayContaining([expect.objectContaining({Name:'row_id',IsOutput:true})])}],
  })
  expect(f.http.reads.filter(item=>item.table==='CodeLog')).toHaveLength(mode==='exact'?3:1)
  expect(f.http.allocations).toHaveLength(1)
 })

 it('keeps malformed allocation unknown and forbids cancel or a second allocation',async()=>{
  const f=await fixture();await f.start();f.http.allocationBody={Code:500,Message:'failed'};await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
  const save=vi.spyOn(f.ds,'saveChanges'),verify=vi.spyOn(f.ds,'verifySaveJournalAndRead'),batchId=f.ds.saveJournal.batchId
  expect(()=>cancelExcelSchemeCreation(f.ds)).toThrow();await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow('原领码查询合同')
  expect(save).not.toHaveBeenCalled()
  expect(verify).toHaveBeenCalledExactlyOnceWith({batchId,receiptViews:[f.command],readbackViews:[]})
  expect(f.http.allocations).toHaveLength(1)
  expect(f.http.saves).toHaveLength(1)
  await expect(endExcelSchemeCreation(f.ds)).rejects.toThrow();expect(f.command.hasUnconfirmedSave).toBe(true)
 })
 it('does not infer allocation permission from a historical empty coding field',async()=>{
  const f=await fixture();await f.command.refresh();await expect(f.command.addRow({rowId:'OLD',ruleId:'A3A38857F7584319844A826EF9AAA881'})).rejects.toThrow();expect(f.http.allocations).toEqual([])
 })
 it('only rereads after an acknowledged Added whose independent read failed',async()=>{
  const f=await fixture();await f.start();f.http.beforeDefinitionRead=async table=>{if(table==='Base_Import_solution'&&f.http.saves.length)throw Error('read unavailable')}
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow();expect(readExcelSchemeCreation(f.ds)?.phase).toBe('created');expect(f.http.allocations).toEqual([])
  delete f.http.beforeDefinitionRead;await saveExcelSchemeCreation(f.ds);expect(f.http.saves.filter(save=>save.added.length)).toHaveLength(1);expect(f.http.allocations).toHaveLength(1)
 })
 it('rejects another dirty field before retrying a known coding writeback',async()=>{
  const f=await fixture(),id=await f.start();f.http.rejectWriteback=true;await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
  f.target.updateEditingValue(id,'transform_enabled',1);await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow('不能夹带');expect(f.http.saves).toHaveLength(1);expect(f.http.allocations).toHaveLength(1)
 })
 it('rereads a known failed writeback and refuses a different persisted coding',async()=>{
  const f=await fixture(),id=await f.start();f.http.rejectWriteback=true;await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
  f.http.records['Base_Import_solution']!.find(row=>row['rowid']===id)!['coding']='EXTERNAL'
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow('冲突');expect(f.http.records['Base_Import_solution']!.find(row=>row['rowid']===id)?.['coding']).toBe('EXTERNAL');expect(f.http.allocations).toHaveLength(1)
 })
 it('keeps unknown coding writeback pending despite matching readback without allocating again',async()=>{
  const f=await fixture();await f.start();f.http.beforeSave=async()=>{if(f.http.allocations.length){delete f.http.beforeSave;f.http.failAfterWrite=true}}
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow();expect(f.http.saves).toHaveLength(2)
  const save=vi.spyOn(f.ds,'saveChanges'),verify=vi.spyOn(f.ds,'verifySaveJournalAndRead'),batchId=f.ds.saveJournal.batchId
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow('原请求终态')
  expect(save).not.toHaveBeenCalled()
  expect(verify).toHaveBeenCalledExactlyOnceWith({batchId,receiptViews:[f.target],readbackViews:[],requireOriginalReceipt:true})
  expect(f.http.saves).toHaveLength(2)
  expect(f.http.allocations).toHaveLength(1)
  expect(readExcelSchemeCreation(f.ds)).toMatchObject({phase:'writeback',unconfirmed:true})
 })
 it.each([false,true])('retries only the read after coding is confirmed, including when the original empty value returns (%s)',async revert=>{
  const f=await fixture(),id=await f.start()
  f.http.beforeDefinitionRead=async table=>{if(table==='Base_Import_solution'&&f.http.saves.length===2)throw Error('Coding read unavailable')}
  const failed=await saveExcelSchemeCreation(f.ds).catch((cause:unknown)=>cause)
  expect(failed).toBeInstanceOf(Error)
  expect(f.http.saves).toHaveLength(2)
  expect(f.http.allocations).toHaveLength(1)
  const row=f.http.records['Base_Import_solution']!.find(item=>item['rowid']===id)!
  expect(row['coding']).toBe('EXCEL-002')
  delete f.http.beforeDefinitionRead
  const save=vi.spyOn(f.ds,'saveChanges')
  if(revert){
   row['coding']=''
   await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow('与原回执不一致')
   expect(row['coding']).toBe('')
  }else{
   await saveExcelSchemeCreation(f.ds)
   expect(readExcelSchemeCreation(f.ds)?.phase).toBe('complete')
  }
  expect(save).not.toHaveBeenCalled()
  expect(f.http.saves).toHaveLength(2)
  expect(f.http.allocations).toHaveLength(1)
  expect(failed).toMatchObject({message:expect.stringContaining('编码写回已确认')})
 })
 it('independently reopens the persisted result without minting a new creation proof',async()=>{
  const f=await fixture(),id=await f.start();await saveExcelSchemeCreation(f.ds);const reopened=await fixture(f.http)
  expect(reopened.list.rows.find(row=>reopened.list.getPkKey(row)===id)).toMatchObject({solutionName:'新方案',coding:'EXCEL-002'});expect(readExcelSchemeCreation(reopened.ds)).toBeUndefined()
  await reopened.command.refresh();await expect(reopened.command.addRow({rowId:id,ruleId:'A3A38857F7584319844A826EF9AAA881'})).rejects.toThrow();expect(f.http.allocations).toHaveLength(1)
 })
 it('rejects a changed execution scope before creating or allocating anything else',async()=>{
  const f=await fixture(),id=await f.start();f.scope.headers['X-AppId']='OTHER';expect(readExcelSchemeCreation(f.ds)?.id).toBe(id);await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow('原实例');expect(f.http.saves).toEqual([]);expect(f.http.allocations).toEqual([])
 })
 it('rejects synchronous extra editing triggered by the first coding stage without discarding it',async()=>{
  const f=await fixture(),id=await f.start();let injected=false
  const off=f.ds.onAnyViewChange({editingFieldChanged:()=>{if(!injected&&f.target.getEditingRow(id)?.['coding']==='EXCEL-002'){injected=true;f.target.updateEditingValue(id,'description','late-other-field')}}})
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow('不能夹带');off();expect(f.http.saves).toHaveLength(1);expect(f.target.getEditingRow(id)?.['description']).toBe('late-other-field');expect(f.http.allocations).toHaveLength(1)
 })
 it('can explicitly retain a known saved scheme after coding conflict without resetting its allocation',async()=>{
  const f=await fixture(),id=await f.start();f.http.rejectWriteback=true;await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow();f.http.records['Base_Import_solution']!.find(row=>row['rowid']===id)!['coding']='EXTERNAL'
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow('冲突');await endExcelSchemeCreation(f.ds);expect(readExcelSchemeCreation(f.ds)?.phase).toBe('retained');expect(f.http.saves).toHaveLength(1);expect(f.http.allocations).toHaveLength(1)
  await expect(f.command.addRow({rowId:id,ruleId:'A3A38857F7584319844A826EF9AAA881'})).rejects.toThrow()
 })
 it.each(['read-failure','later-input'] as const)('preserves an undispatched command until ending is fully checked: %s',async mode=>{
  const f=await fixture();await f.start();let changed=false
  const off=f.ds.onAnyViewChange({rowsChanged:()=>{if(!changed&&f.command.rows.length){changed=true;f.target.queryContext={importConfigId:'OTHER'}}}})
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow();off();expect(f.http.allocations).toEqual([]);const id=f.command.rows[0]?.['commandId'];expect(typeof id).toBe('string')
  f.http.beforeDefinitionRead=async table=>{if(table!=='Base_Import_solution')return;if(mode==='read-failure')throw Error('end read failed');f.command.updateEditingValue(String(id),'ruleId','LATER')}
  await expect(endExcelSchemeCreation(f.ds)).rejects.toThrow();expect(f.command.dirtyTracking.isPendingCreate(String(id))).toBe(true);delete f.http.beforeDefinitionRead
  if(mode==='read-failure'){await endExcelSchemeCreation(f.ds);expect(readExcelSchemeCreation(f.ds)?.phase).toBe('retained')}
  else expect(f.command.getEditingRow(String(id))?.['ruleId']).toBe('LATER')
  expect(f.http.allocations).toEqual([])
 })
 it('can locally retain a confirmed Added when subsequent reads and the execution scope are unavailable',async()=>{
  const f=await fixture();await f.start();f.http.beforeDefinitionRead=async table=>{if(table==='Base_Import_solution'&&f.http.saves.length)throw Error('offline')};await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow();expect(readExcelSchemeCreation(f.ds)?.phase).toBe('created')
  const reads=f.http.reads.length;f.scope.headers['X-AppId']='OTHER';await endExcelSchemeCreation(f.ds);expect(readExcelSchemeCreation(f.ds)?.phase).toBe('retained');expect(f.http.reads).toHaveLength(reads);expect(f.http.saves).toHaveLength(1);expect(f.http.allocations).toEqual([])
 })
})

it.each(['same-code', 'changed-scheme', 'changed-after-write'] as const)(
 'keeps allocation separate from original scheme writeback (%s)', async mode => {
  const f = await fixture(), id = await f.start()
  f.http.beforeDefinitionRead = async table => {
   if (table !== 'Base_Import_solution' || !f.http.allocations.length) return
   if (mode === 'changed-after-write' && f.http.saves.length < 2) return
   const row = f.http.records[table]!.find(item => item['rowid'] === id)!
   if (mode === 'same-code') row['coding'] = 'EXCEL-002'
   else row['dataSetId'] = 'OTHER'
  }
  for (let attempt = 0; attempt < 2; attempt++) {
   await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow(/原方案|原回写/)
   expect(readExcelSchemeCreation(f.ds)).toMatchObject({id, phase: 'writeback'})
   expect(f.http.allocations).toHaveLength(1)
   expect(f.http.saves).toHaveLength(mode === 'changed-after-write' ? 2 : 1)
  }
  delete f.http.beforeDefinitionRead
  const original = f.http.records['Base_Import_solution']!.find(item => item['rowid'] === id)!
  if (mode === 'same-code') {
   await endExcelSchemeCreation(f.ds)
   expect(readExcelSchemeCreation(f.ds)?.phase).toBe('retained')
   expect(f.http.saves).toHaveLength(1)
  } else {
   original['dataSetId'] = 'SPACE'
   await saveExcelSchemeCreation(f.ds)
   expect(readExcelSchemeCreation(f.ds)?.phase).toBe('complete')
   expect(f.http.saves).toHaveLength(2)
  }
  expect(f.http.allocations).toHaveLength(1)
 })

it.each(['pending','assigned','written'] as const)('checks the original scheme before retaining its allocation outcome (%s)',async mode=>{
 const f=await fixture(),id=await f.start()
 if(mode==='pending'){
  f.http.interceptors.request.use({onRequest:async request=>{
   if(request.url.startsWith('/api/Codeing/GetCodeString/'))throw Error('offline before allocation')
   return request
  }})
 }else if(mode==='assigned')f.http.rejectWriteback=true
 else f.http.beforeDefinitionRead=async table=>{if(table==='Base_Import_solution'&&f.http.saves.length===2)throw Error('after write')}
 await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
 delete f.http.beforeDefinitionRead
 const row=f.http.records['Base_Import_solution']!.find(item=>item['rowid']===id)!
 const command=f.command.rows[0]?.['commandId']
 expect(command).toBeTruthy()
 row['dataSetId']='OTHER'
 await expect(endExcelSchemeCreation(f.ds)).rejects.toThrow('原方案内容已变化')
 expect(readExcelSchemeCreation(f.ds)).toMatchObject({id,phase:mode==='pending'?'allocation':'writeback'})
 expect(f.command.rows[0]).toMatchObject({commandId:command,rowId:id})
 row['dataSetId']='SPACE'
 await endExcelSchemeCreation(f.ds)
 expect(readExcelSchemeCreation(f.ds)).toMatchObject({id,phase:'retained',retained:mode==='pending'?'not-dispatched':mode})
 if(mode==='pending')expect(f.command.rows).toHaveLength(0)
 else expect(f.command.rows[0]).toMatchObject({commandId:command,rowId:id,code:'EXCEL-002'})
 expect(f.http.allocations).toHaveLength(mode==='pending'?0:1)
 expect(f.http.saves).toHaveLength(mode==='written'?2:1)
})

const savedAllocation={rowid:'LOG',CodeDesignId:'A3A38857F7584319844A826EF9AAA881',BusRowid:'OLD',Creator:'U',UesCode:'EXCEL-005'}
it('reopens the original allocation on another instance and only writes the missing coding once',async()=>{
 const original=await fixture()
 original.http.records['CodeLog']=[savedAllocation]
 original.ds.destroy()
 const f=await fixture(original.http,true)
 const review=await inspectExcelAllocation(f.ds,'OLD')
 expect(review.allocation).toEqual({rowId:'OLD',ruleId:savedAllocation.CodeDesignId,actorId:'U',allocationId:'LOG',code:'EXCEL-005'})
 expect(f.http.saves).toEqual([])
 if(review.status!=='pending')throw Error(review.status)
 review.resume()
 expect(()=>review.resume()).toThrow()
 await saveExcelSchemeCreation(f.ds)
 expect(f.http.saves).toHaveLength(1)
 expect(f.http.saves[0]?.changed).toEqual([{rowid:'OLD',coding:'EXCEL-005'}])
 const reopened=await fixture(f.http,true)
 expect((await inspectExcelAllocation(reopened.ds,'OLD')).status).toBe('linked')
 expect(f.http.allocations).toEqual([])
})
it.each(['replaced','other','missing','conflict','switched','masked','stale'])('does not reallocate or overwrite a changed association: %s',async mode=>{
 const f=await fixture(undefined,true)
 f.http.records['CodeLog']=[{...savedAllocation}]
 const review=await inspectExcelAllocation(f.ds,'OLD')
 if(review.status!=='pending')throw Error(review.status)
 if(mode==='stale'){await f.list.refresh();expect(()=>review.resume()).toThrow()}
 else{
  review.resume()
  if(mode==='replaced')f.http.records['CodeLog']=[{...savedAllocation,rowid:'OTHER'}]
  if(mode==='other')f.http.records['CodeLog']=[{...savedAllocation,Creator:'V'}]
  if(mode==='missing')f.http.records['CodeLog']=[]
  if(mode==='conflict')f.http.records['Base_Import_solution']![0]!['coding']='OTHER'
  if(mode==='switched')f.actor.id='V'
  if(mode==='masked')f.http.maskedFields['CodeLog']=['UesCode']
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
 }
 expect(f.http.saves).toEqual([])
 expect(f.http.allocations).toEqual([])
})

it('resumes a rejected coding write from the original allocation after reopening the catalog',async()=>{
 const original=await fixture(undefined,true),id=await original.start()
 original.http.rejectWriteback=true
 original.http.records['CodeLog']=[{...savedAllocation,BusRowid:id,UesCode:'EXCEL-002'}]
 await expect(saveExcelSchemeCreation(original.ds)).rejects.toThrow()
 expect(readExcelSchemeCreation(original.ds)).toMatchObject({phase:'writeback',unconfirmed:false})
 expect(original.http.allocations).toHaveLength(1)
 original.ds.destroy()
 const next=await fixture(original.http,true)
 const review=await inspectExcelAllocation(next.ds,id)
 if(review.status!=='pending')throw Error(review.status)
 review.resume()
 await saveExcelSchemeCreation(next.ds)
 expect(next.http.allocations).toHaveLength(1)
 expect(next.http.saves.at(-1)?.changed).toEqual([{rowid:id,coding:'EXCEL-002'}])
 expect(readExcelSchemeCreation(next.ds)?.phase).toBe('complete')
})

it.each(['conflict', 'unverified', 'matching'] as const)('双字段领号回执按原分配核验 %s', async mode => {
 const f=await fixture(undefined,true),id=await f.start()
 f.http.allocationBody={Code:200,Type:'success',Message:'EXCEL-005',Result:mode==='conflict'?'OTHER':'EXCEL-005'}
 f.http.records['CodeLog']=[{rowid:'LOG',CodeDesignId:'A3A38857F7584319844A826EF9AAA881',BusRowid:id,Creator:'U',
  UesCode:mode==='unverified'?'DIFFERENT':'EXCEL-005'}]
 if(mode==='matching'){
  await saveExcelSchemeCreation(f.ds)
  expect(f.target.rows[0]?.['coding']).toBe('EXCEL-005')
  expect(f.http.reads.filter(read=>read.table==='CodeLog')).toHaveLength(3)
 }else{
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
  expect(f.command.hasUnconfirmedSave).toBe(true)
  expect(f.http.saves).toHaveLength(1)
  await saveExcelSchemeCreation(f.ds)
  expect(f.http.saves).toHaveLength(1)
  expect(readExcelSchemeCreation(f.ds)?.phase).toBe('writeback')
 }
 expect(f.http.allocations).toHaveLength(1)
})

it.each(['replaced','changed','revoked','absent','actor','stable'] as const)(
 '失联领号在同窗口核验后续办仍须原分配 %s',async mode=>{
  const f=await fixture(undefined,true),id=await f.start()
  f.http.allocationBody={Code:200,Result:null}
  await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
  const row={...savedAllocation,BusRowid:id}
  f.http.records['CodeLog']=[row]
  await saveExcelSchemeCreation(f.ds)
  expect(readExcelSchemeCreation(f.ds)?.phase).toBe('writeback')
  if(mode==='replaced')f.http.records['CodeLog']=[{...row,rowid:'DIFFERENT'}]
  if(mode==='changed')f.http.records['CodeLog']=[{...row,UesCode:'DIFFERENT'}]
  if(mode==='revoked')f.http.maskedFields['CodeLog']=['UesCode']
  if(mode==='absent')f.http.records['CodeLog']=[]
  if(mode==='actor')f.actor.id='OTHER'
  if(mode==='stable'){
   await saveExcelSchemeCreation(f.ds)
   expect(f.target.rows[0]?.['coding']).toBe(row.UesCode)
   expect(readExcelSchemeCreation(f.ds)?.phase).toBe('complete')
  }else{
   await expect(saveExcelSchemeCreation(f.ds)).rejects.toThrow()
   expect(f.http.saves).toHaveLength(1)
   expect(readExcelSchemeCreation(f.ds)?.phase).toBe('writeback')
  }
  expect(f.http.allocations).toHaveLength(1)
 })
