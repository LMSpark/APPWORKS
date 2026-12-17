import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import type {DataView} from '@spark-appworks/spark-data'
import type {RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeLogicView} from '@/platform-adapters/resources/structured-config/logic-view/resource'
import {LogicViewPublication} from '@/platform-adapters/resources/structured-config/logic-view/output/publication'
import {DataSpaceDefinitionSave} from '@/platform-adapters/data-space/model-source/data-space-definition-save'
import {LOGIC_VIEW_DESIGN_VIEW} from '@/platform-adapters/resources/structured-config/logic-view/design-ops'
import {configureLogicFixture,LogicViewHttp} from '../logic-view.fixture'
import {buildFormalModels} from '../../catalog/structured-config-catalog.fixture'
const service=vi.hoisted(()=>({readSpaceDefinition:vi.fn(),readModel:vi.fn(),readModelBatch:vi.fn(),readRelations:vi.fn(),readRequestScope:vi.fn(),createGateways:vi.fn()}))
let http:PublicationHttp,owner:DataSpaceRuntimeApi
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp(){return http},
  lowcodeDesignFileUpload:undefined,
  lowcodeApi:{design:{},readRequestScope:service.readRequestScope,dataSpace:{design:service,get runtime(){return owner}}},
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways:(...args:unknown[])=>service.createGateways(...args),
}))
vi.mock('@/platform-adapters/page-delivery/file-transport', () => ({
  createPageToolFilesIo:()=>({}),
}))
class PublicationHttp extends LogicViewHttp{
 fileUnconfirmed=false
 onFile?:()=>void
 protected override async executeRequest(config:RequestConfig):Promise<import('@spark-appworks/spark-utils').HttpResponse<unknown>>{
  const url=config.url??''
  if(url.includes('ViewData/SaveView')&&this.fileUnconfirmed){
   this.posts.push({url,data:config.data})
   return {data:{Code:200,Result:'保存成功'},status:200,statusText:'OK',headers:{}}
  }
  const result=await super.executeRequest(config)
  if(url.includes('ViewData/SaveView'))this.onFile?.()
  return result
 }
}
const pages:PageRuntime[]=[],commands:LogicViewPublication[]=[]
const design=(description:string)=>[{Name:'Orders',MetaName:'Orders',Type:'数据库表',DbId:'DB',DbName:'Business',OutputType:'Table',PrimaryKeyFields:'id',
 Fields:[{Name:'id',Description:description,FieldType:'int',IsPKey:1,IsOutput:1}],ChildTables:[]}]
beforeEach(()=>{
 vi.clearAllMocks();http=new PublicationHttp();owner=new DataSpaceRuntimeApi({http,readScope:service.readRequestScope})
 service.readRequestScope.mockReturnValue({token:'scope',headers:{'X-AppId':'APP'}})
 http.records={Base_DataViewList:[{rowid:'V1',sysid:'APP',name:'View One',description:'视图'}],
  View_TblList:[{rowid:'T',tblname:'Orders',tbldesc:'订单',dbid:'DB',DbName:'Business'}],
  Base_TblField:[{rowid:'SF',tblid:'T',enname:'id',cnname:'编号',description:'编号',DataType:'int',IsPKey:1},
   {rowid:'F1',tblid:'V1',enname:'id',cnname:'old',description:'old',DataType:'int',IsPKey:1},
   {rowid:'OLD',tblid:'V1',enname:'obsolete',cnname:'旧字段',description:'旧字段',DataType:'varchar',IsPKey:0}],
  _Base_ParamList:[{parid:'P1',pid:'V1',parname:'arg',testvalue:'original'}]}
 http.logicDesigns['V1']=design('old');configureLogicFixture(service,http,buildFormalModels({
  Base_DataServiceInterface:['rowid','Name','Desc','ProviderID'],
  _Base_DictType:['rowid','TypeName','functiondesc','dictionaryType','txt','val','secondValue','thirdValue','fourthvalue','fiveValue'],
 }))
})
afterEach(()=>{commands.splice(0).forEach(command=>command.dispose());pages.splice(0).forEach(page=>page.dispose());vi.restoreAllMocks()})
async function workspace(next:unknown[]=design('新编号')){
 const page=new PageRuntime({...LowcodeLogicView.editorRuntimeOptions({scenarioId:LowcodeLogicView.navigationScenarioId,viewId:'V1'}),pageId:'publication-test'})
 pages.push(page);await page.load();await LowcodeLogicView.prepareEditor(page)
 const ds=page.getDataSet(LowcodeLogicView.navigationScenarioId)!
 const file=ds.getView(LOGIC_VIEW_DESIGN_VIEW)!
 await file.refresh();if(file.loadingError)throw file.loadingError
 file.updateEditingValue('V1','designJson',JSON.stringify(next))
 const command=new LogicViewPublication({page,viewId:'V1',assertCurrent:()=>{}});commands.push(command)
 return{page,file,command}
}
async function invalidOutputReceipt(afterSave?:(view:DataView)=>void){
 const state=await workspace(),metadata=await LowcodeLogicView.ensureOutputFields(state.page)
 const save=metadata.saveChanges.bind(metadata)
 vi.spyOn(metadata,'saveChanges').mockImplementationOnce(async options=>{
  const result=await save(options)
  if(!result.data)throw Error('missing actual SDK receipt')
  afterSave?.(metadata.getView('Base_TblField',LowcodeLogicView.outputFieldViewId)!)
  return{...result,data:{...result.data,viewCount:result.data.viewCount+1}}
 })
 await expect(state.command.save()).rejects.toThrow('回执')
 return{...state,metadata,outputs:metadata.getView('Base_TblField',LowcodeLogicView.outputFieldViewId)!}
}
describe('logic view two-source publication through original DataSets',()=>{
 it.each(['type','primary'])('rejects a formal interface %s change before either source writes',async change=>{
  http.records['Base_DataServiceInterface']=[{rowid:'IF',Name:'Orders',Desc:'接口',ProviderID:'PROVIDER'}]
  const formal=http.records['Base_TblField']![0]!
  formal['tblid']='IF'
  const input=design('new')[0]!;input.Type='接口';input.DbId='PROVIDER';input.DbName=''
  const {command,file}=await workspace([input]),before=structuredClone(http.records['Base_TblField'])
  if(change==='type')formal['DataType']='varchar';else formal['IsPKey']=0
  const current=structuredClone(http.records['Base_TblField'])
  await expect(command.save()).rejects.toThrow(change==='type'?'类型':'主键')
  expect(http.saves).toHaveLength(0);expect(http.posts.some(post=>post.url.includes('SaveView'))).toBe(false)
  expect(http.records['Base_TblField']).toEqual(current)
  expect(current?.filter(row=>row['tblid']==='V1')).toEqual(before?.filter(row=>row['tblid']==='V1'))
  expect(file.getEditingRow('V1')?.['designJson']).toBe(JSON.stringify([input]))
 })
 it('blocks a non-table source switch used by another model and cancels only its output intent',async()=>{
  http.records['Base_JsonData']=[{rowid:'JSON',name:'Document'}]
  http.records['Base_DataModel']=[{rowid:'USED',dataSetId:'OTHER',Type:'视图',DbId:'V1',MetaName:'View One'}]
  const input=design('new')[0]!;input.Type='JSON';input.DbId='JSON';input.MetaName='Document';input.DbName='';input.PrimaryKeyFields=''
  input.Fields[0]!.FieldType='varchar';input.Fields[0]!.IsPKey=0
  const {command,page,file}=await workspace([input]),metadata=await LowcodeLogicView.ensureParameters(page)
  const params=metadata.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!;params.updateEditingValue('P1','testvalue','keep')
  const before=structuredClone(http.records['Base_TblField']?.filter(row=>row['tblid']==='V1'))
  await expect(command.save()).rejects.toThrow('消费者')
  command.cancelBeforeDispatch()
  expect(http.records['Base_TblField']?.filter(row=>row['tblid']==='V1')).toEqual(before)
  expect(params.getEditingRow('P1')?.['testvalue']).toBe('keep')
  expect(file.getEditingRow('V1')?.['designJson']).toBe(JSON.stringify([input]))
  expect(http.saves).toHaveLength(0);expect(http.posts.some(post=>post.url.includes('SaveView'))).toBe(false)
 })
 it.each(['dict','interface','json'] as const)('publishes %s through both original sources and independently reopens the definition and stable output',async kind=>{
  const input=design('Published')[0]!,fieldName=kind==='dict'?'val':'id',fieldType=kind==='dict'?'double':kind==='json'?'varchar':'int',primary=kind==='interface'?1:0
  input.Type=kind==='dict'?'字典':kind==='json'?'JSON':'接口'
  input.DbId=kind==='interface'?'PROVIDER':'RESOURCE';input.DbName='';input.MetaName=kind==='dict'?'Statuses':kind==='json'?'Document':'Orders';input.Name=input.MetaName
  input.PrimaryKeyFields=primary?'id':'';input.Fields=[{Name:fieldName,Description:'Published',FieldType:fieldType,IsPKey:primary,IsOutput:1}]
  http.records['_Base_DictType']=[{rowid:'RESOURCE',TypeName:'Statuses',functiondesc:'状态',dictionaryType:'1',txt:'标题',val:'编码',secondValue:'扩展1',thirdValue:'扩展2',fourthvalue:'扩展3',fiveValue:'扩展4'}]
  http.records['Base_JsonData']=[{rowid:'RESOURCE',name:'Document'}]
  http.records['Base_DataServiceInterface']=[{rowid:'INTERFACE',Name:'Orders',Desc:'接口',ProviderID:'PROVIDER'},{rowid:'OTHER',Name:'Orders',Desc:'other',ProviderID:'OTHER'}]
  http.records['Base_TblField']!.push({rowid:'IF',tblid:'INTERFACE',enname:'id',cnname:'编号',description:'编号',DataType:'int',IsPKey:1})
  const existing=http.records['Base_TblField']!.find(row=>row['rowid']==='F1')!
  Object.assign(existing,{enname:fieldName,DataType:fieldType,IsPKey:primary})
  const {page,command}=await workspace([input]),metadata=await LowcodeLogicView.ensureParameters(page)
  const params=metadata.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!
  params.updateEditingValue('P1','testvalue','keep')
  await command.save()
  expect(command.published).toBe(true);expect(params.getEditingRow('P1')?.['testvalue']).toBe('keep')
  const reopened=new PageRuntime({...LowcodeLogicView.editorRuntimeOptions({scenarioId:LowcodeLogicView.navigationScenarioId,viewId:'V1'}),pageId:'source-readback'})
  pages.push(reopened);await reopened.load();await LowcodeLogicView.prepareEditor(reopened)
  const outputs=(await LowcodeLogicView.ensureOutputFields(reopened)).getView('Base_TblField',LowcodeLogicView.outputFieldViewId)!
  expect(outputs.readSnapshot().rows).toEqual([expect.objectContaining({rowid:'F1',enname:fieldName,DataType:fieldType,IsPKey:primary,cnname:'Published'})])
  const reopenedDs=reopened.getDataSet(LowcodeLogicView.navigationScenarioId)!
  const reopenedFile=reopenedDs.getView(LOGIC_VIEW_DESIGN_VIEW)!
  await reopenedFile.refresh();if(reopenedFile.loadingError)throw reopenedFile.loadingError
  const persisted=reopenedFile.readSnapshot().rows[0]?.['designJson']
  expect(typeof persisted).toBe('string');expect(JSON.parse(String(persisted))).toEqual([input])
  expect(http.records['Base_TblField']!.some(row=>row['rowid']==='OLD')).toBe(false)
  expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(1)
 })
 it.each(['undefined','missing'] as const)('preserves a nullable native member changed to %s after an invalid receipt',async change=>{
  const {command,outputs}=await invalidOutputReceipt(view=>{view.rows.find(row=>view.getPkKey(row)==='F1')!['description']=null})
  const row=outputs.rows.find(row=>outputs.getPkKey(row)==='F1')!
  if(change==='missing')delete row['description']
  else row['description']=undefined
  const reads=http.reads.length
  await expect(command.acceptCurrentAndRetire()).rejects.toThrow('变化')
  expect(row['description']).toBeUndefined();expect(Object.hasOwn(row,'description')).toBe(change!=='missing')
  expect(http.reads).toHaveLength(reads);expect(command.finished).toBe(false)
 })
 it('explicitly adopts current output results after an invalid receipt without claiming the original publication succeeded',async()=>{
  const {command,metadata}=await invalidOutputReceipt()
  const params=await LowcodeLogicView.ensureParameters(pages[0]!)
  params.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!.updateEditingValue('P1','testvalue','keep')
  const dispatched=http.saves.length
  expect(command.needsVerification).toBe(true)
  await command.acceptCurrentAndRetire()
  expect(command.finished).toBe(true);expect(command.fileConfirmed).toBe(true)
  expect(command.published).toBe(false);expect(command.needsVerification).toBe(false)
  expect(http.saves).toHaveLength(dispatched)
  expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(1)
  expect(metadata.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)?.getEditingRow('P1')?.['testvalue']).toBe('keep')
 })
 it('preserves later native output changes instead of adopting current results after an invalid receipt',async()=>{
  const {command,outputs}=await invalidOutputReceipt()
  const row=outputs.rows.find(row=>outputs.getPkKey(row)==='F1')!
  row['cnname']='later native value'
  const beforeReads=http.reads.length
  await expect(command.acceptCurrentAndRetire()).rejects.toThrow('变化')
  expect(outputs.getEditingRow('F1')?.['cnname']).toBe('later native value')
  expect(http.reads).toHaveLength(beforeReads);expect(command.finished).toBe(false)
 })
 it('preserves outside output drafts when explicitly adopting an invalid receipt',async()=>{
  const {command,outputs}=await invalidOutputReceipt()
  await outputs.addRow({tblid:'V1',enname:'outside',cnname:'outside',DataType:'varchar',IsPKey:0})
  const beforeReads=http.reads.length
  await expect(command.acceptCurrentAndRetire()).rejects.toThrow('范围外')
  expect(outputs.rows.some(row=>row['enname']==='outside')).toBe(true)
  expect(http.reads).toHaveLength(beforeReads);expect(command.finished).toBe(false)
 })
 it('preserves native output input that arrives while an explicit current-result query is pending',async()=>{
  const {command,outputs}=await invalidOutputReceipt()
  let release!:()=>void,entered!:()=>void
  const waiting=new Promise<void>(resolve=>{entered=resolve}),gate=new Promise<void>(resolve=>{release=resolve})
  http.beforeRead=async()=>{entered();await gate}
  const adopting=command.acceptCurrentAndRetire()
  await waiting
  const row=outputs.rows.find(row=>outputs.getPkKey(row)==='F1')!
  row['cnname']='native input during read'
  release()
  await expect(adopting).rejects.toThrow()
  expect(outputs.getEditingRow('F1')?.['cnname']).toBe('native input during read')
  expect(command.finished).toBe(false)
 })
 it('preserves unrelated edits and guards output retirement when the receipt is missing',async()=>{
  const {command,page}=await workspace(),metadata=await LowcodeLogicView.ensureParameters(page)
  const params=metadata.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!
  params.updateEditingValue('P1','testvalue','keep')
  http.beforeSave=()=>Promise.reject(Error('failed before storage'))
  await expect(command.save()).rejects.toThrow()
  expect(command.needsVerification).toBe(true)
  delete http.beforeSave
  await expect(command.verify()).rejects.toThrow('SPARK_SAVE_UNVERIFIABLE')
  expect(command.finished).toBe(false)
  await expect(command.save()).rejects.toThrow('原发布结果尚未确认')
  expect(http.saves).toHaveLength(0)
  await expect(command.retireNotAppliedOutputs()).rejects.toThrow()
  expect(command.finished).toBe(false);expect(command.fileConfirmed).toBe(true)
  expect(http.saves).toHaveLength(0)
  expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(1)
  const outputs=metadata.getView('Base_TblField',LowcodeLogicView.outputFieldViewId)!
  expect(outputs.dirtyTracking.hasPendingChanges()).toBe(true)
  expect(params.getEditingRow('P1')?.['testvalue']).toBe('keep')
 })
 it('keeps later output edits when the original receipt is missing',async()=>{
  const {command,page}=await workspace()
  http.beforeSave=()=>Promise.reject(Error('failed before storage'))
  await expect(command.save()).rejects.toThrow()
  delete http.beforeSave
  await expect(command.verify()).rejects.toThrow('SPARK_SAVE_UNVERIFIABLE')
  const outputs=page.getDataSet(LowcodeLogicView.parameterScenarioId)!.getView('Base_TblField',LowcodeLogicView.outputFieldViewId)!
  outputs.updateEditingValue('F1','cnname','later output')
  await expect(command.abandonOutputVerification()).rejects.toThrow('新修改')
  await expect(command.retireNotAppliedOutputs()).rejects.toThrow()
  expect(outputs.getEditingRow('F1')?.['cnname']).toBe('later output')
  expect(command.finished).toBe(false);expect(http.saves).toHaveLength(0)
 })
 it('identifies each independent save by its owning space and formal root model',async()=>{
  const {command,page}=await workspace(),seen:Array<{targetId:string;modelId:string}>=[]
  const run=DataSpaceDefinitionSave.run.bind(DataSpaceDefinitionSave)
  vi.spyOn(DataSpaceDefinitionSave,'run').mockImplementation(async parts=>{seen.push(...parts.map(({targetId,modelId})=>({targetId,modelId})));await run(parts)})
  await command.save()
  const fileDs=page.getDataSet(LowcodeLogicView.navigationScenarioId)!,metadata=page.getDataSet(LowcodeLogicView.parameterScenarioId)!
  expect(seen).toEqual([
   {targetId:fileDs.scenarioId,modelId:fileDs.getView('Base_DataViewList','editorTarget')?.dataTable?.modelBinding?.modelId},
   {targetId:metadata.scenarioId,modelId:metadata.getView('Base_TblField',LowcodeLogicView.outputFieldViewId)?.dataTable?.modelBinding?.modelId},
  ])
 })
 it('retains the original intent while asynchronous preparation has not returned an output edit',async()=>{
  const {command}=await workspace()
  const prepare=LowcodeLogicView.prepareOutputPublication.bind(LowcodeLogicView)
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  vi.spyOn(LowcodeLogicView,'prepareOutputPublication').mockImplementation(async input=>{await gate;return prepare(input)})
  const saving=command.save()
  const pending=command.pending
  release();await saving
  expect(pending).toBe(true)
 })
 it('retires only unsubmitted outputs after the file is confirmed and preserves parameter input',async()=>{
  const {command,page}=await workspace(),metadata=await LowcodeLogicView.ensureParameters(page)
  const params=metadata.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!
  params.updateEditingValue('P1','testvalue','keep')
  http.onFile=()=>{http.records['Base_DataModel']=[{rowid:'LATE',dataSetId:'OTHER',Type:'视图',DbId:'V1',MetaName:'drifted'}]}
  await expect(command.save()).rejects.toThrow('消费者')
  expect(()=>command.cancelBeforeDispatch()).not.toThrow()
  expect(command.pending).toBe(false);expect(command.finished).toBe(true)
  expect(command.fileConfirmed).toBe(true)
  expect(http.logicDesigns['V1']).toEqual(design('新编号'))
  expect(http.saves).toHaveLength(0)
  const outputs=metadata.getView('Base_TblField',LowcodeLogicView.outputFieldViewId)!
  expect(outputs.getEditingRow('F1')?.['cnname']).toBe('old')
  expect(outputs.dirtyTracking.hasPendingChanges()).toBe(false)
  expect(params.getEditingRow('P1')?.['testvalue']).toBe('keep')
 })
 it('can cancel its output delta when new design input arrives during native output application',async()=>{
  const {command,page,file}=await workspace(),metadata=await LowcodeLogicView.ensureOutputFields(page)
  const outputs=metadata.getView('Base_TblField',LowcodeLogicView.outputFieldViewId)!
  const apply=outputs.applyEditingRows.bind(outputs)
  vi.spyOn(outputs,'applyEditingRows').mockImplementation(async ids=>{
   const result=await apply(ids)
   file.updateEditingValue('V1','designJson',JSON.stringify(design('later input')))
   return result
  })
  await expect(command.save()).rejects.toThrow()
  expect(()=>command.cancelBeforeDispatch()).not.toThrow()
  expect(outputs.getEditingRow('F1')?.['cnname']).toBe('old')
  expect(file.getEditingRow('V1')?.['designJson']).toContain('later input')
  expect(http.saves).toHaveLength(0)
  expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(0)
 })
 it('confirms the design first, then saves stable output identities and preserves parameter drafts',async()=>{
  const {page,file,command}=await workspace(),metadata=await LowcodeLogicView.ensureParameters(page)
  const params=metadata.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!
  params.updateEditingValue('P1','testvalue','keep')
  await command.save()
  expect(command.pending).toBe(false);expect(command.finished).toBe(true)
  expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(1)
  expect(http.saves.map(save=>save.table)).toEqual(['Base_TblField'])
  expect(http.records['Base_TblField']?.filter(row=>row['tblid']==='V1')).toEqual([{rowid:'F1',tblid:'V1',enname:'id',cnname:'新编号',description:'新编号',DataType:'int',IsPKey:1}])
  expect(params.getEditingRow('P1')?.['testvalue']).toBe('keep');expect(file.hasEditingChanges()).toBe(false)
  const reopened=new PageRuntime({...LowcodeLogicView.editorRuntimeOptions({scenarioId:LowcodeLogicView.navigationScenarioId,viewId:'V1'}),pageId:'publication-readback'})
  pages.push(reopened);await reopened.load();await LowcodeLogicView.prepareEditor(reopened)
  const reopenedMetadata=await LowcodeLogicView.ensureOutputFields(reopened),reopenedDs=reopened.getDataSet(LowcodeLogicView.navigationScenarioId)!
  const reopenedFile=reopenedDs.getView(LOGIC_VIEW_DESIGN_VIEW)!
  await reopenedFile.refresh();if(reopenedFile.loadingError)throw reopenedFile.loadingError
  expect(reopenedDs).not.toBe(file.dataSet)
  expect(JSON.parse(String(reopenedFile.getEditingRow('V1')?.['designJson']))).toEqual(design('新编号'))
  expect(reopenedMetadata.getView('Base_TblField',LowcodeLogicView.outputFieldViewId)?.rows).toMatchObject([{rowid:'F1',tblid:'V1',cnname:'新编号'}])
 })
 it('keeps an unconfirmed design on its original capture and never submits output fields',async()=>{
  const {command,file}=await workspace();http.fileUnconfirmed=true
  await expect(command.save()).rejects.toThrow()
  expect(command.pending).toBe(true);expect(command.needsVerification).toBe(true);expect(file.hasUnconfirmedSave).toBe(true)
  expect(http.saves).toHaveLength(0)
  await expect(command.verify()).rejects.toThrow('原请求终态')
  expect(file.hasUnconfirmedSave).toBe(true);expect(command.needsVerification).toBe(true)
  expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(1);expect(http.saves).toHaveLength(0)
 })
 it('uses the original baseline for a draft already applied locally before publication',async()=>{
  const {page,file,command}=await workspace()
  command.dispose()
  expect((await file.applyEditingRows(['V1'])).success).toBe(true)
  const retry=new LogicViewPublication({page,viewId:'V1',assertCurrent:()=>{}})
  commands.push(retry)
  await retry.save()
  expect(retry.published).toBe(true)
  expect(http.logicDesigns['V1']).toEqual(design('新编号'))
  expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(1)
 })
 it('reads an unchanged design independently without writing it again',async()=>{
  const {command,file}=await workspace(design('old'))
  file.discardPendingChanges()
  const reads=()=>http.posts.filter(post=>post.url.includes('GetView')).length
  const before=reads()
  await command.save()
  expect(command.published).toBe(true)
  expect(reads()).toBeGreaterThan(before)
  expect(http.posts.some(post=>post.url.includes('SaveView'))).toBe(false)
  expect(http.saves.map(save=>save.table)).toEqual(['Base_TblField'])
 })
 it.each(['dirty','clean','no-delta'])('refuses a replaced stored design before publication (%s)',async mode=>{
  if(mode==='no-delta')http.records['Base_TblField']=http.records['Base_TblField']!.filter(row=>row['rowid']!=='OLD')
  const {command,file}=await workspace(mode==='dirty'?design('new'):design('old'))
  if(mode!=='dirty')file.discardPendingChanges()
  http.logicDesigns['V1']=design('concurrent')
  await expect(command.save()).rejects.toThrow('正式设计')
  expect(http.logicDesigns['V1']).toEqual(design('concurrent'))
  expect(http.saves).toHaveLength(0)
  expect(http.posts.some(post=>post.url.includes('SaveView'))).toBe(false)
  expect(command.published).toBe(false)
  expect(command.fileConfirmed).toBe(false)
  command.cancelBeforeDispatch()
 })
 it('rechecks the stored design after file confirmation and before output registration',async()=>{
  const {command}=await workspace()
  const request=http.request.bind(http)
  let saved=false
  http.onFile=()=>{saved=true}
  vi.spyOn(http,'request').mockImplementation(async config=>{
   const result=await request(config)
   if(saved&&String(config.url).endsWith('GetView'))http.logicDesigns['V1']=design('concurrent')
   return result
  })
  await expect(command.save()).rejects.toThrow('正式设计')
  expect(command.fileConfirmed).toBe(true)
  expect(command.published).toBe(false)
  expect(http.saves).toHaveLength(0)
  expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(1)
 })
 it('keeps an empty baseline pending when the saved design cannot be read back',async()=>{
  http.logicDesigns['V1']=[]
  const {command,file}=await workspace()
  let saved=false
  http.onFile=()=>{saved=true}
  const request=http.request.bind(http)
  vi.spyOn(http,'request').mockImplementation(async config=>{
   if(saved&&String(config.url).endsWith('GetView'))return {Code:500,Message:'[500] [404] 文件不存在',Result:null}
   return request(config)
  })
  await expect(command.save()).rejects.toThrow()
  await expect(command.verify()).rejects.toThrow()
  expect(file.hasUnconfirmedSave).toBe(true)
  expect(command.needsVerification).toBe(true)
  expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(1)
  expect(http.saves).toHaveLength(0)
 })
 it('rechecks the source after applying the local file draft and before SaveView',async()=>{
  const {file,command}=await workspace()
  const apply=file.applyEditingRows.bind(file)
  vi.spyOn(file,'applyEditingRows').mockImplementationOnce(async ids=>{
   const result=await apply(ids)
   http.records['Base_TblField']![0]!['DataType']='varchar'
   return result
  })
  await expect(command.save()).rejects.toThrow('来源')
  expect(command.fileConfirmed).toBe(false)
  expect(http.posts.some(post=>post.url.includes('SaveView'))).toBe(false)
  expect(http.saves).toHaveLength(0)
  command.cancelBeforeDispatch()
  expect(file.getEditingRow('V1')?.['designJson']).toContain('新编号')
  expect(file.dirtyTracking.hasPendingChanges('V1')).toBe(true)
 })
 it('rejects a replaced interface input even if its name and type are unchanged',async()=>{
  http.records['Base_DataServiceInterface']=[{rowid:'IF',Name:'Orders',Desc:'接口',ProviderID:'PROVIDER'}]
  http.records['Base_TblField']![0]!['tblid']='IF'
  http.records['_Base_ParamList']!.push({parid:'ARG',pid:'IF',parname:'query',pardesc:'输入',parzdtype:'varchar'})
  const input={...design('new')[0],Type:'接口',DbId:'PROVIDER',DbName:'',inputParams:[{Name:'query',FieldType:'varchar'}]}
  const {command}=await workspace([input])
  http.onFile=()=>{http.records['_Base_ParamList']![1]!['parid']='REPLACED'}
  await expect(command.save()).rejects.toThrow('来源')
  expect(command.fileConfirmed).toBe(true)
  expect(http.saves).toHaveLength(0)
 })
 it('accepts a reordered source with unchanged member identities and types',async()=>{
  http.records['Base_TblField']!.push({rowid:'OTHER',tblid:'T',enname:'title',cnname:'名称',DataType:'varchar',IsPKey:0})
  const {command}=await workspace()
  http.onFile=()=>{http.records['Base_TblField']!.reverse()}
  await command.save()
  expect(command.published).toBe(true)
  expect(http.saves.map(save=>save.table)).toEqual(['Base_TblField'])
 })
 it('rejects two primary aliases of the same source before saving either part',async()=>{
  const input=design('new')[0]!
  const {command}=await workspace([{...input,Fields:[...input.Fields,{...input.Fields[0],AsName:'otherKey'}]}])
  await expect(command.save()).rejects.toThrow('主键')
  expect(http.posts.some(post=>post.url.includes('SaveView'))).toBe(false)
  expect(http.saves).toHaveLength(0)
 })
 it.each(['type','primary','table-key','field-key','unchanged-output'])('stops publication on source drift after file confirmation: %s',async change=>{
  if(change==='unchanged-output'){
   http.records['Base_TblField']=http.records['Base_TblField']!.filter(row=>row['rowid']!=='OLD')
   Object.assign(http.records['Base_TblField'][1]!,{cnname:'新编号',description:'新编号'})
  }
  const {command}=await workspace()
  const outputs=()=>http.records['Base_TblField']!.filter(row=>row['tblid']==='V1')
  const before=structuredClone(outputs())
  http.onFile=()=>{
   const field=http.records['Base_TblField']![0]!
   if(change==='table-key'){
    http.records['View_TblList']![0]!['rowid']='OTHER'
    field['tblid']='OTHER'
   }else if(change==='field-key')field['rowid']='OTHER'
   else if(change==='primary')field['IsPKey']=0
   else field['DataType']='varchar'
  }
  await expect(command.save()).rejects.toThrow('来源')
  expect(command.fileConfirmed).toBe(true)
  expect(command.pending).toBe(true)
  expect(command.published).toBe(false)
  expect(http.saves).toHaveLength(0)
  expect(outputs()).toEqual(before)
  expect(http.logicDesigns['V1']).toEqual(design('新编号'))
  expect(()=>command.cancelBeforeDispatch()).not.toThrow()
  expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(1)
 })
 it('rechecks consumers after confirmed file save and keeps the partial publication dirty',async()=>{
  const {command}=await workspace()
  http.onFile=()=>{http.records['Base_DataModel']=[{rowid:'LATE',dataSetId:'OTHER',Type:'视图',DbId:'V1',MetaName:'drifted'}]}
  await expect(command.save()).rejects.toThrow('消费者')
  expect(command.pending).toBe(true);expect(command.fileConfirmed).toBe(true);expect(http.saves).toHaveLength(0)
 })
 it('preserves new file input after file confirmation and stops output submission',async()=>{
  const {command,file}=await workspace()
  http.onFile=()=>file.updateEditingValue('V1','designJson',JSON.stringify(design('later input')))
  await expect(command.save()).rejects.toThrow()
  expect(command.pending).toBe(true);expect(command.fileConfirmed).toBe(true);expect(http.saves).toHaveLength(0)
  expect(file.getEditingRow('V1')?.['designJson']).toContain('later input')
  expect(()=>command.cancelBeforeDispatch()).not.toThrow()
  expect(command.fileConfirmed).toBe(true);expect(command.finished).toBe(true)
  expect(file.getEditingRow('V1')?.['designJson']).toContain('later input')
 })
 it('retains the original output capture after matching readback without replaying SaveView',async()=>{
  const {command}=await workspace();http.onFile=()=>{http.failAfterWrite=true}
  await expect(command.save()).rejects.toThrow()
  expect(command.needsVerification).toBe(true);expect(command.fileConfirmed).toBe(true)
  const dispatched=http.saves.length;http.failAfterWrite=false
  await expect(command.verify()).rejects.toThrow('原请求终态')
  expect(command.finished).toBe(false);expect(http.saves).toHaveLength(dispatched)
  expect(command.needsVerification).toBe(true);expect(command.fileConfirmed).toBe(true)
  await expect(command.save()).rejects.toThrow('原发布结果尚未确认')
  expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(1)
 })
})

describe('logic view publication input contracts',()=>{
 function interfaceNode(){
  http.records['Base_DataServiceInterface']=[{rowid:'IF',Name:'Orders',Desc:'接口',ProviderID:'PROVIDER'}]
  http.records['Base_TblField']![0]!['tblid']='IF'
  http.records['_Base_ParamList']!.push({parid:'SRC',pid:'IF',parname:'query',pardesc:'来源'})
  return {...design('new')[0]!,Type:'接口',DbId:'PROVIDER',DbName:''}
 }
 it.each([{inputParams:[]},{inputParams:[{Name:'old'}]},{inputParams:[{Name:'query'},{Name:'query'}]},{inputParams:[{Name:'query',IsOutput:1}]}])(
  'rejects a stale interface input plan before either write %j',async({inputParams})=>{
   const {command}=await workspace([{...interfaceNode(),inputParams}])
   await expect(command.save()).rejects.toThrow('接口入参')
   expect(http.posts.some(post=>post.url.includes('SaveView'))).toBe(false)
   expect(http.saves).toHaveLength(0)
  })
 it.each(['query','P1','draft','missing'])('does not resolve view reference %s from node input, row key or draft',async ParamName=>{
  const inputParams=[{Name:'query',ValueFun:{Type:'GetInputParam',ParamName}}]
  const {page,command}=await workspace([{...interfaceNode(),inputParams}])
  const metadata=await LowcodeLogicView.ensureParameters(page)
  const params=metadata.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!
  params.updateEditingValue('P1','parname','draft')
  await expect(command.save()).rejects.toThrow('视图参数')
  expect(params.getEditingRow('P1')?.['parname']).toBe('draft')
  expect(http.posts.some(post=>post.url.includes('SaveView'))).toBe(false)
  expect(http.saves).toHaveLength(0)
 })
 it.each(['replace','rename','duplicate','delete'])('rechecks referenced parameters after file save: %s',async change=>{
  const Filter={Type:'and',Filters:[{Field:'id',ValueFun:{Type:'GetInputParam',ParamName:'arg'}}]}
  const {command}=await workspace([{...design('new')[0],Filter}])
  http.onFile=()=>{
   const rows=http.records['_Base_ParamList']!,row=rows[0]!
   if(change==='replace')row['parid']='P2'
   if(change==='rename')row['parname']='other'
   if(change==='duplicate')rows.push({...row,parid:'P2'})
   if(change==='delete')rows.splice(0)
  }
  await expect(command.save()).rejects.toThrow('视图参数')
  expect(command.fileConfirmed).toBe(true)
  expect(command.published).toBe(false)
  expect(http.saves).toHaveLength(0)
 })
 it.each([{Type:'GetObjectArray',arrParamName:'gone'}, {Type:'GetInputParam',ParamName:' arg '}, {Type:'GetInputParam'}])(
  'checks serialized input references %j',async reference=>{
   const inputParams=[{Name:'query',ValueFun:JSON.stringify(reference)}]
   const {command}=await workspace([{...interfaceNode(),inputParams}])
   await expect(command.save()).rejects.toThrow('视图参数')
   expect(http.posts.some(post=>post.url.includes('SaveView'))).toBe(false)
   expect(http.saves).toHaveLength(0)
  })
 it('retains formal input mapping and ignores test value changes and constant contents',async()=>{
  const inputParams=[{Name:'query',ValueFun:JSON.stringify({Type:'GetInputParam',ParamName:'arg'})}]
  const Filter={Field:'id',ValueFun:{Type:'GetConstValue',Value:{Type:'GetInputParam',ParamName:'literal'}}}
  const input={...interfaceNode(),inputParams,Filter}
  const {command}=await workspace([input])
  http.onFile=()=>{http.records['_Base_ParamList']![0]!['testvalue']='later'}
  await command.save()
  expect(command.published).toBe(true)
  expect(http.logicDesigns['V1']).toEqual([input])
  expect(http.saves.map(save=>save.table)).toEqual(['Base_TblField'])
 })
})

it.each(['renamed','replaced','added','missing','permission','readonly','add-denied','no-delta'])('preserves newer formal outputs after the file is confirmed (%s)',async mode=>{
 const rows=http.records['Base_TblField']!
 if(mode==='add-denied')rows.splice(1,1)
 if(mode==='no-delta'){
  rows.splice(2)
  Object.assign(rows[1]!,{cnname:'新编号',description:'新编号'})
 }
 const {command}=await workspace()
 http.onFile=()=>{
  if(mode==='renamed')rows[2]!['enname']='stillNeeded'
  if(mode==='replaced')rows[1]!['rowid']='NEW'
  if(mode==='added')rows.push({...rows[2]!,rowid:'NEW',enname:'late'})
  if(mode==='missing')rows.splice(2)
  if(mode==='permission')http.denyDelete.add('Base_TblField')
  if(mode==='readonly')http.readonlyFields['Base_TblField']=['cnname']
  if(mode==='add-denied')http.denyAdd.add('Base_TblField')
  if(mode==='no-delta')rows[1]!['cnname']='newer'
 }
 await expect(command.save()).rejects.toThrow('输出')
 expect(http.saves).toHaveLength(0)
 expect(command.fileConfirmed).toBe(true)
 expect(command.published).toBe(false)
 expect(command.pending).toBe(true)
 expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(1)
 command.cancelBeforeDispatch()
 expect(http.logicDesigns['V1']).toEqual(design('新编号'))
})

it('rejects stale cached output deletion before writing the design',async()=>{
 const {command,page}=await workspace()
 await LowcodeLogicView.ensureOutputFields(page)
 http.records['Base_TblField']![2]!['description']='later'
 await expect(command.save()).rejects.toThrow('输出')
 expect(http.posts.some(post=>post.url.includes('SaveView'))).toBe(false)
 expect(http.saves).toHaveLength(0)
 command.cancelBeforeDispatch()
})

it.each(['same','baseline','empty','different','syntax'])('does not infer a lost SaveView receipt from current contents (%s)',async mode=>{
 const {command,file}=await workspace()
 http.onFile=()=>{
  if(mode==='syntax')throw new SyntaxError('invalid response')
  throw Error('response lost')
 }
 await expect(command.save()).rejects.toThrow()
 expect(file.hasUnconfirmedSave).toBe(true)
 if(mode==='empty')http.logicDesigns['V1']=[]
 if(mode==='baseline'||mode==='different')http.logicDesigns['V1']=design(mode==='baseline'?'old':'other')
 for(let attempt=0;attempt<2;attempt++){
  await expect(command.verify()).rejects.toThrow('原请求终态')
  expect(command.needsVerification).toBe(true)
  expect(command.fileConfirmed).toBe(false)
  expect(command.canSave).toBe(false)
  expect(file.hasUnconfirmedSave).toBe(true)
 }
 expect(http.posts.filter(post=>post.url.includes('SaveView'))).toHaveLength(1)
 expect(http.saves).toHaveLength(0)
})

it('retains the original verification when a later design edit prevents exit',async()=>{
 const {command,file}=await workspace()
 http.onFile=()=>{throw Error('lost')}
 await expect(command.save()).rejects.toThrow()
 file.updateEditingValue('V1','designJson',JSON.stringify(design('later')))
 expect(()=>command.abandonFileVerification()).toThrow('原设计已变化')
 expect(file.getEditingRow('V1')?.['designJson']).toBe(JSON.stringify(design('later')))
 expect(file.hasUnconfirmedSave).toBe(true)
 expect(command.pending).toBe(true)
 expect(http.saves).toHaveLength(0)
})
