import {afterEach,expect,it,vi} from 'vitest'
import {defineComponent,h,ref} from 'vue'
import {mount,type VueWrapper} from '@vue/test-utils'
import * as Components from '@spark-appworks/spark-component'
import {PageRuntime,ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {DataSpaceRuntimeApi, type DataViewKey} from '@spark-appworks/spark-data'
import type {HttpResponse,RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {ApiBackend} from '../page/api-provider/api-provider.fixture'
import {buildFormalModels} from '../page/structured-config/catalog/structured-config-catalog.fixture'
class Backend extends ApiBackend{
 rejectNext=false
 protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>>{
  if(this.rejectNext&&request.url==='/api/DataOperation/BatchTableOperateRequestByCRUD'){
   this.rejectNext=false;return{data:{Code:500,Message:'Rejected before write',Result:null},status:200,statusText:'OK',headers:{}}
  }
  return super.executeRequest(request)
 }
}
const dispose:Array<()=>void>=[]
afterEach(()=>dispose.splice(0).reverse().forEach(fn=>fn()))
function recordsBackend(){
 const http=new Backend();http.records={Records:[{rowid:'A',caption:'base',extra:'original'},{rowid:'B',caption:'other',extra:'other'}]}
 return http
}
async function fixture(http = recordsBackend(), captionType = 'string'){
 const models=buildFormalModels({Records:['rowid','caption','extra']})
 models[0]!.fields[1]!.type = captionType
 const config=new ScenarioViewConfig('EDIT',JSON.stringify({scenarioId:'EDIT',tables:{Records:{modelBinding:{modelId:'Records-model',modelName:'Records'},views:{default:{commitMode:'staged',queryConfig:{fields:['rowid','caption','extra'],allPages:true}}}}}}))
 const api=new DataSpaceRuntimeApi({http,readScope:()=>({token:'scope',headers:{'X-AppId':'APP'}})})
 const ds=new LowcodeDataSpaceAssembler(api,http).assemble({config,space:{dataSpaceId:'EDIT',name:'Edit'},models,relations:[]}).dataSet
 const runtime=new PageRuntime({pageId:'record-edit-test',scenarioIds:['EDIT'],loadScenario:async()=>ds});await runtime.load()
 const view=ds.getView('Records')!;await view.refresh();dispose.push(()=>runtime.dispose())
 return{http,ds,runtime,view}
}
function editor(f:Awaited<ReturnType<typeof fixture>>,created=false,initialId='A'){
 const id=ref<string|number>(initialId),key=ref<DataViewKey>('EDIT@Records@default'),pending=ref(false),finished:string[]=[]
 let state!:ReturnType<typeof Components.useDataViewRecordEditing>
 const Host=defineComponent({setup(){state=Components.useDataViewRecordEditing({mode:'edit',runtime:()=>f.runtime,dataViewKey:()=>key.value,recordId:()=>id.value,editableFields:['caption'],created:()=>created,pendingInputs:()=>pending.value,onFinish:result=>finished.push(result)});return()=>h('div')}})
 const wrapper:VueWrapper=mount(Host);dispose.push(()=>wrapper.unmount())
 return{state,wrapper,id,key,pending,finished}
}
function operation(f:Awaited<ReturnType<typeof fixture>>,mode:'pending'|'delete'){
 let state!:ReturnType<typeof Components.useDataViewRecordEditing>;const finished:string[]=[]
 const Host=defineComponent({setup(){state=Components.useDataViewRecordEditing({mode,runtime:()=>f.runtime,dataViewKey:()=> 'EDIT@Records@default',recordId:()=> 'A',onFinish:result=>finished.push(result)});return()=>h('div')}})
 const wrapper=mount(Host);dispose.push(()=>wrapper.unmount());return{state,finished}
}
it('cancels a delete confirmation with zero writes and no staged deletion',async()=>{
 const f=await fixture(),e=operation(f,'delete');e.state.cancel()
 expect(e.finished).toEqual(['cancelled']);expect(f.http.saves).toHaveLength(0);expect(f.view.rows).toHaveLength(2)
})
it('retries the same known failed delete without staging a second removal',async()=>{
 const f=await fixture(),remove=vi.spyOn(f.view,'removeRow'),e=operation(f,'delete');f.http.rejectNext=true
 await e.state.save();expect(remove).toHaveBeenCalledTimes(1);expect(f.view.dirtyTracking.isPendingDelete('A')).toBe(true)
 await e.state.save();expect(remove).toHaveBeenCalledTimes(1);expect(f.http.saves[0]?.deleted).toMatchObject([{rowid:'A'}]);expect(e.finished).toEqual(['saved'])
})
it('explicitly discards only the chosen original pending row',async()=>{
 const f=await fixture();await f.view.editRowById('A',{caption:'pending A'});await f.view.editRowById('B',{caption:'pending B'})
 const e=operation(f,'pending');e.state.discard()
 expect(f.view.dirtyTracking.hasPendingChanges('A')).toBe(false);expect(f.view.dirtyTracking.hasPendingChanges('B')).toBe(true);expect(f.http.saves).toHaveLength(0)
})
it('refuses pending submission after a new editing patch appears',async()=>{
 const f=await fixture();await f.view.editRowById('A',{caption:'pending'});const e=operation(f,'pending')
 f.view.updateEditingValue('A','extra','new patch');await e.state.save();e.state.discard()
 expect(f.http.saves).toHaveLength(0);expect(f.view.dirtyTracking.hasPendingChanges('A')).toBe(true);expect(f.view.hasEditingChanges('A')).toBe(true)
})
it('saves only the expressly chosen pending row without applying another editing patch',async()=>{
 const f=await fixture();await f.view.editRowById('A',{caption:'pending A'});f.view.updateEditingValue('B','caption','keep B')
 const e=operation(f,'pending');await e.state.save()
 expect(e.finished).toEqual(['saved']);expect(f.http.saves).toHaveLength(1)
 expect(f.http.saves[0]?.changed).toMatchObject([{rowid:'A',caption:'pending A'}]);expect(f.view.hasEditingChanges('B')).toBe(true)
})
it('refuses a replacement deletion snapshot with the same primary key',async()=>{
 const f=await fixture(),e=operation(f,'delete');f.http.rejectNext=true;await e.state.save()
 f.view.discardPendingChanges(['A']);await f.view.removeRow('A');await e.state.save();e.state.cancel()
 expect(f.http.saves).toHaveLength(0);expect(f.view.dirtyTracking.isPendingDelete('A')).toBe(true);expect(e.finished).toEqual(['preserved'])
})
it('does not adopt a restaged update even when its visible values are identical',async()=>{
 const f=await fixture();await f.view.editRowById('A',{caption:'same'});const e=operation(f,'pending')
 f.view.discardPendingChanges(['A']);await f.view.editRowById('A',{caption:'same'});await e.state.save();e.state.discard()
 expect(f.http.saves).toHaveLength(0);expect(f.view.dirtyTracking.hasPendingChanges('A')).toBe(true);expect(e.finished).toEqual([])
})
it('distinguishes a missing property from an explicitly undefined native value',async()=>{
 const f=await fixture();await f.view.editRowById('A',{caption:'pending'});const raw=f.view.rows.find(row=>row['rowid']==='A')!
 delete raw['extra'];const e=operation(f,'pending');raw['extra']=undefined
 await e.state.save();e.state.discard()
 expect(f.http.saves).toHaveLength(0);expect(f.view.dirtyTracking.hasPendingChanges('A')).toBe(true);expect(e.finished).toEqual([])
})
it('distinguishes NaN from null when checking original pending values',async()=>{
 const f=await fixture();await f.view.editRowById('A',{caption:'pending'});const raw=f.view.rows.find(row=>row['rowid']==='A')!
 raw['extra']=NaN;const e=operation(f,'pending');raw['extra']=null
 await e.state.save();e.state.discard()
 expect(f.http.saves).toHaveLength(0);expect(f.view.dirtyTracking.hasPendingChanges('A')).toBe(true)
})
it('refuses a field that becomes persistent after the pending operation opened',async()=>{
 const f=await fixture(),columns=f.view.columns;let computed=true
 vi.spyOn(f.view,'columns','get').mockImplementation(()=>columns.map(column=>column.name==='extra'?{...column,isComputed:computed}:column))
 await f.view.editRowById('A',{caption:'pending'});const e=operation(f,'pending');computed=false
 await e.state.save();e.state.discard()
 expect(f.http.saves).toHaveLength(0);expect(f.view.dirtyTracking.hasPendingChanges('A')).toBe(true);expect(e.finished).toEqual([])
})
it('finishes a lost delete receipt only after exact absence is read back',async()=>{
 const f=await fixture(),e=operation(f,'delete');f.http.failAfterWrite=true;await e.state.save()
 expect(e.state.ownUnconfirmed.value).toBe(true);e.state.cancel();expect(e.finished).toEqual([])
 await e.state.save()
 expect(e.state.error.value).toBe('')
 expect(e.finished).toEqual(['saved']);expect(e.state.saveJournal.value.completed).toBe(true)
 const reopened=await fixture(f.http)
 expect(reopened.view.rows.map(row=>row['rowid'])).toEqual(['B'])
 expect(e.state.ownUnconfirmed.value).toBe(false)
 expect(f.view.dirtyTracking.isPendingDelete('A')).toBe(false)
 expect(f.http.saves).toHaveLength(1)
})
it('restores the original staged deletion when a known failed delete is explicitly cancelled',async()=>{
 const f=await fixture(),e=operation(f,'delete');f.http.rejectNext=true;await e.state.save();e.state.cancel()
 expect(e.finished).toEqual(['cancelled']);expect(f.view.rows.map(row=>row['rowid'])).toContain('A');expect(f.view.dirtyTracking.hasPendingChanges('A')).toBe(false)
})
it('restores only checkpoint fields and keeps edits outside its scope without writing',async()=>{
 const f=await fixture();f.view.updateEditingValue('A','caption','opening draft');const e=editor(f)
 f.view.updateEditingValue('A','caption','changed');f.view.updateEditingValue('A','extra','keep')
 e.state.cancel();expect(e.finished).toEqual(['cancelled'])
 expect(f.view.getEditingRow('A')).toMatchObject({caption:'opening draft',extra:'keep'});expect(f.http.saves).toHaveLength(0)
})
it('retains the rejected edit for correction before dispatch, then submits only the corrected row',async()=>{
 const f=await fixture(),e=editor(f)
 const check=vi.fn(async()=>{})
 check.mockRejectedValueOnce(Error('同码占用'))
 f.view.dataTable!.setQuerySaveRule({groups:[{fields:['caption'],validate:()=>undefined,
  references:{operations:['update'],fields:['caption'],triggerFields:['caption'],validate:check}}]})
 f.view.updateEditingValue('A','caption','occupied')
 f.view.updateEditingValue('B','caption','other edit')
 await e.state.save()
 expect(e.state.error.value).toContain('同码占用')
 expect(e.state.recoverableAction.value).toBe('none')
 expect(f.view.getEditingRow('A')?.['caption']).toBe('occupied')
 expect(f.http.saves).toHaveLength(0)
 f.view.updateEditingValue('A','caption','corrected')
 await e.state.save()
 expect(check).toHaveBeenCalledTimes(2)
 expect(f.http.saves).toHaveLength(1)
 expect(f.http.saves[0]?.changed).toMatchObject([{rowid:'A',caption:'corrected'}])
 expect(f.view.hasEditingChanges('B')).toBe(true)
 expect(e.finished).toEqual(['saved'])
})
it('keeps the explicit discard path for a dispatched rejection',async()=>{
 const f=await fixture(),e=editor(f)
 f.view.updateEditingValue('A','caption','submitted')
 f.http.rejectNext=true
 await e.state.save()
 expect(f.ds.saveJournal.phases[0]?.dispatched).toBe(true)
 expect(e.state.recoverableAction.value).toBe('discard-not-applied')
 expect(e.finished).toEqual([])
})
it('submits only its original ID and leaves another row editing untouched',async()=>{
 const f=await fixture(),e=editor(f);f.view.updateEditingValue('A','caption','saved');f.view.updateEditingValue('B','caption','not submitted')
 await e.state.save();expect(e.finished).toEqual(['saved']);expect(f.http.saves).toHaveLength(1)
 expect(f.http.saves[0]?.changed).toMatchObject([{rowid:'A',caption:'saved'}]);expect(f.view.hasEditingChanges('B')).toBe(true)
})
it('closes an unchanged record without emitting a saved result',async()=>{
 const f=await fixture(),e=editor(f),save=vi.spyOn(f.ds,'saveChanges')
 await e.state.save()
 expect(save).not.toHaveBeenCalled();expect(e.finished).toEqual(['cancelled']);expect(f.http.saves).toHaveLength(0)
})
it('keeps the record editor open when the original edit is withdrawn before dispatch',async()=>{
 const f=await fixture(),e=editor(f)
 f.view.updateEditingValue('A','caption','original edit')
 const save=f.ds.saveChanges.bind(f.ds)
 vi.spyOn(f.ds,'saveChanges').mockImplementationOnce(options=>{
  f.view.discardPendingChanges(['A'])
  return save(options)
 })
 await e.state.save()
 expect(f.http.saves).toHaveLength(0)
 expect(f.http.records['Records']?.[0]?.['caption']).toBe('base')
 expect(e.finished).toEqual([])
 expect(e.state.error.value).toBe('原记录没有已确认的保存回执')
})
it('saves all original row changes rather than treating checkpoint fields as a write whitelist',async()=>{
 const f=await fixture(),e=editor(f)
 f.view.updateEditingValue('A','caption','saved');f.view.updateEditingValue('A','extra','also saved')
 await e.state.save()
 expect(e.finished).toEqual(['saved']);expect(f.http.saves).toHaveLength(1)
 expect(f.http.saves[0]?.changed).toMatchObject([{rowid:'A',caption:'saved',extra:'also saved'}])
})
it('confirms the original capture and retains a later edit when the persisted value is read independently',async()=>{
 const f=await fixture(),e=editor(f);f.view.updateEditingValue('A','caption','once');f.http.failAfterWrite=true
 await e.state.save();expect(e.state.ownUnconfirmed.value).toBe(true);e.state.cancel();expect(e.finished).toEqual([])
 f.view.updateEditingValue('A','extra','later draft')
 const batchId=f.ds.saveJournal.batchId
 const ordinarySave=vi.spyOn(f.ds,'saveChanges'),verify=vi.spyOn(f.ds,'verifySaveJournalAndRead')
 await e.state.save()
 expect(ordinarySave).not.toHaveBeenCalled()
 expect(verify).toHaveBeenCalledExactlyOnceWith({batchId,receiptViews:[f.view],readbackViews:[]})
 expect(e.state.error.value).toBe('')
 const reopened=await fixture(f.http)
 expect(reopened.view.rows.find(row=>row['rowid']==='A')).toMatchObject({caption:'once',extra:'original'})
 expect(f.view.getEditingRow('A')?.['extra']).toBe('later draft')
 expect(e.state.ownUnconfirmed.value).toBe(false)
 expect(e.finished).toEqual(['saved'])
 expect(f.http.saves).toHaveLength(1)
})
it('exposes and verifies the original DataSet journal through the shared record UX',async()=>{
 const f=await fixture(),e=editor(f);f.view.updateEditingValue('A','caption','once');f.http.failAfterWrite=true
 await e.state.save()
 expect(e.state.saveJournal.value).toMatchObject({currentRecoverableAction:'verify-original-receipt',views:[{tableName:'Records',ids:['A'],state:'unknown'}]})
 expect(e.state.recoverableAction.value).toBe('verify-original-receipt')
 await e.state.verifyOriginalReceipt()
 expect(e.state.saveJournal.value).toMatchObject({completed:true,currentRecoverableAction:'none',views:[{state:'applied'}]})
 expect(e.finished).toEqual(['saved'])
})
it.each([true,false])('requires an applied record after phase continuation (withdrawn: %s)',async withdrawn=>{
 const f=await fixture(),e=editor(f)
 f.view.updateEditingValue('A','caption','next stage')
 const journal=f.ds.prepareSaveJournalPhases([{views:[{tableName:'Records',viewId:'default',ids:['A']}]}])
 if(withdrawn){
  const prepare=f.view.prepareQuerySave.bind(f.view)
  vi.spyOn(f.view,'prepareQuerySave').mockImplementationOnce(input=>{f.view.discardEditingRows(['A']);return prepare(input)})
 }
 await e.state.continuePhase()
 expect(f.ds.saveJournal).toMatchObject({batchId:journal.batchId,completed:true,views:[{ids:['A'],state:withdrawn?'not-applied':'applied'}]})
 expect(f.http.saves).toHaveLength(withdrawn?0:1)
 expect(f.http.records['Records']?.[0]?.['caption']).toBe(withdrawn?'base':'next stage')
 expect(e.finished).toEqual(withdrawn?[]:['saved'])
 expect(e.state.error.value).toBe(withdrawn?'原记录没有已确认的保存回执':'')
})
it('retains an unknown draft without allowing an old runtime interaction to affect a new page',async()=>{
 const f=await fixture(),e=editor(f);f.view.updateEditingValue('A','caption','once');f.http.failAfterWrite=true
 await e.state.save();e.state.retainDraft()
 expect(e.finished).toEqual(['preserved']);expect(f.view.hasUnconfirmedSave).toBe(true)
 const reopened=await fixture(f.http),next=editor(reopened)
 expect(()=>next.state.retainDraft()).not.toThrow()
 expect(reopened.view.hasUnconfirmedSave).toBe(false);expect(f.view.hasUnconfirmedSave).toBe(true)
})
it('does not take over another ID unknown and closes preserving its own draft',async()=>{
 const f=await fixture(),e=editor(f);f.view.updateEditingValue('A','caption','keep');f.view.updateEditingValue('B','caption','other once');f.http.failAfterWrite=true
 await expect(f.ds.saveChanges({views:[{tableName:'Records',viewId:'default',ids:['B']}]})).rejects.toThrow()
 expect(e.state.foreignRecovery.value).toBe(true);await e.state.save();e.state.cancel()
 expect(e.finished).toEqual(['preserved']);expect(f.view.hasUnconfirmedSaveFor(['B'])).toBe(true);expect(f.http.saves).toHaveLength(1)
 expect(f.view.getEditingRow('A')?.['caption']).toBe('keep')
})
it('does not verify its original unknown after the caller changes record identity',async()=>{
 const f=await fixture(),e=editor(f);f.view.updateEditingValue('A','caption','once');f.http.failAfterWrite=true
 await e.state.save();expect(e.state.ownUnconfirmed.value).toBe(true)
 const reads=f.http.reads.length;e.id.value='B';await e.state.save()
 expect(f.http.reads).toHaveLength(reads);expect(f.http.saves).toHaveLength(1)
 expect(f.view.hasUnconfirmedSaveFor(['A'])).toBe(true);expect(e.finished).toEqual([])
})

it.each(['record', 'view', 'query'] as const)('refuses the explicit receipt read after the original %s changes', async kind => {
 const f = await fixture(), e = editor(f)
 f.view.updateEditingValue('A', 'caption', 'written once')
 f.http.failAfterWrite = true
 await e.state.save()
 expect(e.state.ownUnconfirmed.value).toBe(true)
 const batchId = f.ds.saveJournal.batchId
 const reads = f.http.reads.length
 if (kind === 'record') e.id.value = 'B'
 if (kind === 'view') e.key.value = 'EDIT@Records@replacement'
 if (kind === 'query') f.view.queryContext = {target: 'replacement'}
 await e.state.verifyOriginalReceipt()
 expect(f.http.reads).toHaveLength(reads)
 expect(f.http.saves).toHaveLength(1)
 expect(f.ds.saveJournal).toMatchObject({batchId, views: [{ids: ['A'], state: 'unknown'}]})
 expect(f.view.hasUnconfirmedSaveFor(['A'])).toBe(true)
 expect(e.finished).toEqual([])
})

it('does not read saved creation permissions after its original query context changes',async()=>{
 const f=await fixture();await f.view.addRowWithIdentity({field:'rowid',value:'C'},{caption:'new',extra:'original'})
 const e=editor(f,true,'C')
 f.http.interceptors.request.use({onRequest:request=>{
  if(request.url==='/api/DataOperation/GetData'&&JSON.stringify(request.data).includes('"C"'))request.data=JSON.parse(JSON.stringify(request.data).replaceAll('"C"','"ABSENT"'))
  return request
 }})
 await e.state.save();expect(e.state.permissionsPending.value).toBe(true);expect(f.http.saves).toHaveLength(1)
 const reads=f.http.reads.length;f.view.queryContext={target:'changed'};await e.state.save()
 expect(f.http.reads).toHaveLength(reads);expect(f.http.saves).toHaveLength(1)
 expect(f.view.hasPendingSavedRowPermissions).toBe(true);expect(e.finished).toEqual([])
})
it('invalidates a same-ID replacement and does not restore its old checkpoint onto it',async()=>{
 const f=await fixture(),e=editor(f);f.view.discardEditingRows(['A']);await f.view.refresh();f.view.updateEditingValue('A','caption','new row draft')
 expect(e.state.current.value).toBe(false);await e.state.save();e.state.cancel()
 expect(f.http.saves).toHaveLength(0);expect(e.finished).toEqual(['preserved']);expect(f.view.getEditingRow('A')?.['caption']).toBe('new row draft')
})
it('invalidates changed input identity without following the new record',async()=>{
 const f=await fixture(),e=editor(f);e.id.value='B';await e.state.save()
 expect(e.state.current.value).toBe(false);expect(f.http.saves).toHaveLength(0)
})
it('keeps known applied failure pending until the original host explicitly handles it',async()=>{
 const f=await fixture(),e=editor(f);f.view.updateEditingValue('A','caption','pending');f.http.rejectNext=true
 await e.state.save();expect(f.view.hasUnconfirmedSave).toBe(false);expect(f.view.dirtyTracking.hasPendingChanges('A')).toBe(true)
 e.state.cancel();expect(e.finished).toEqual(['preserved']);e.wrapper.unmount()
 expect(()=>editor(f)).toThrow('RECORD_EDIT_PENDING')
 f.view.discardPendingChanges(['A']);const reopened=editor(f);expect(reopened.state.current.value).toBe(true)
})
it('does not save an unfinished control input',async()=>{
 const f=await fixture(),e=editor(f);e.pending.value=true;f.view.updateEditingValue('A','caption','held')
 await e.state.save();expect(f.http.saves).toHaveLength(0);expect(e.finished).toEqual([])
})
it('releases UI listeners without cancelling an already dispatched original save',async()=>{
 const f=await fixture(),e=editor(f);let entered=false,release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve})
 f.http.beforeSave=async()=>{entered=true;await gate};f.view.updateEditingValue('A','caption','late confirmed')
 const saving=e.state.save();await vi.waitFor(()=>expect(entered).toBe(true));e.wrapper.unmount();release();await saving
 expect(f.http.saves).toHaveLength(1);expect(e.finished).toEqual([]);expect(f.http.records['Records']![0]?.['caption']).toBe('late confirmed')
})

it.each([
 ['edit','unchanged'],
 ['edit','switched'],
 ['edit','restored'],
 ['delete','unchanged'],
 ['delete','switched'],
 ['delete','restored'],
] as const)('keeps receipt read and record UX scoped for %s when query is %s', async (mode, transition) => {
 const f = await fixture(), e = mode === 'edit' ? editor(f) : operation(f,'delete')
 if (mode === 'edit') f.view.updateEditingValue('A','caption','written once')
 f.http.failAfterWrite = true
 await e.state.save()
 expect(e.state.ownUnconfirmed.value).toBe(true)
 const original = f.view.queryContext
 const reads = f.http.reads.length
 let started = false
 let releaseRead = () => {}
 const blocked = new Promise<void>(resolve => { releaseRead = resolve })
 f.http.interceptors.request.use({onRequest:async request => {
  if (request.url === '/api/DataOperation/GetData') {
   started = true
   await blocked
  }
  return request
 }})
 const verify = e.state.verifyOriginalReceipt()
 try {
  await vi.waitFor(() => expect(started).toBe(true))
  if (transition !== 'unchanged') f.view.queryContext = {target: 'successor'}
  if (transition === 'restored') f.view.queryContext = original
 } finally {
  releaseRead()
  await verify
 }
 expect(f.http.saves).toHaveLength(1)
 expect(f.http.reads).toHaveLength(reads + 1)
 expect(e.state.error.value).toBe('')
 expect(e.finished).toEqual(transition === 'unchanged' ? ['saved'] : [])
 if (mode === 'edit') expect(f.http.records['Records']?.find(row => row['rowid'] === 'A')?.['caption']).toBe('written once')
 else expect(f.http.records['Records']?.find(row => row['rowid'] === 'A')).toBeUndefined()
})

it.each([Infinity, -Infinity, NaN])('keeps invalid input %s at its field until corrected to zero', async invalid => {
 const http = recordsBackend()
 http.records = {Records: [{rowid:'A', caption:4, extra:'original'}, {rowid:'B', caption:2, extra:'other'}]}
 const f = await fixture(http, 'number'), e = editor(f)
 f.view.updateEditingValue('A', 'caption', invalid)
 f.view.updateEditingValue('B', 'caption', 5)
 await e.state.save()
 expect(http.saves).toHaveLength(0)
 expect(e.finished).toEqual([])
 expect(e.state.error.value).toContain('Records@default.caption')
 expect(f.view.getEditingRow('A')?.['caption']).toBe(invalid)
 f.view.updateEditingValue('A', 'caption', 0)
 await e.state.save()
 expect(e.state.error.value).toBe('')
 expect(e.finished).toEqual(['saved'])
 expect(http.saves).toHaveLength(1)
 expect(http.saves[0]?.changed).toMatchObject([{rowid:'A', caption:0}])
 expect(f.view.hasEditingChanges('B')).toBe(true)
})

it.each(['error','summary','success'])('记录编辑遇到冲突分项时不关闭或重发 %s',async mode=>{
 const f=await fixture(),e=editor(f)
 f.view.updateEditingValue('A','caption','original edit')
 const save=f.ds.saveChanges.bind(f.ds)
 vi.spyOn(f.ds,'saveChanges').mockImplementationOnce(async options=>{
  const result=await save(options)
  if(mode==='summary')result.data!.savedCount++
  if(mode==='error')result.data!.viewResults[0]!.failedErrors['A']='未确认'
  if(mode==='success')Reflect.set(result,'success','false')
  return result
 })
 await e.state.save()
 expect(f.http.saves).toHaveLength(1)
 expect(e.finished).toEqual([])
 expect(e.state.error.value).toBe('原记录没有已确认的保存回执')
})
