import {expect,it,vi} from 'vitest'
import {DataSet,parseDataViewKey} from '@spark-appworks/spark-data'
import {readContentBaselineFactIndex,readContentBaselineTenderRecord} from '@/views/features/application/smart-bid/authoring/model/content-baseline-reader'
import {compareRegisteredOriginalForms,originalFormMappingScenarioView,previousFormMappingScenarioViews,readBaselineOriginalForm,readRegisteredOriginalForm} from '@/views/features/application/smart-bid/response/model/original-form-reader'
import {readContentBaselineFact,readContentBaselineFactUse,readContentBaselineRequirementPins,readContentBaselineRequirement,readContentReviewBaseline} from '@/views/features/application/smart-bid/authoring/model/content-baseline-reader'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'
import {createBidResponseScriptHost} from '@/views/features/application/smart-bid/response/ui/entry/response-script-host'
import script from '@/views/features/application/smart-bid/response/page10/script.js?raw'

const requirementSource={runId:'RUN',type:'FORMAT',ordinal:0,recordVersion:'002',recordHash:'a'.repeat(64)}
function fixture(options:{baseline?:Record<string,unknown>;fact?:Record<string,unknown>;requirementSource?:unknown;tender?:Record<string,unknown>;count?:number;hidden?:string}={}){
 const baseline={id:'B',projectId:'P',stageRef:{decisionId:'STAGE'},factVersions:[{factId:'PRICE',version:2}],requirementVersions:[{lineageId:'L',version:'R2'}],...options.baseline}
 const fact={id:'FV2',projectId:'P',key:'PRICE',version:2,kind:'PRICE',value:'0.00',unit:'元',sourceIds:[],claimId:null,
  scopeRef:null,decisionRefs:[],dependencyRefs:[],promiseTerms:null,sourceRecord:null,status:'ADOPTED',...options.fact}
 const definitions=[{name:'Baseline',view:'selectedBaseline',record:baseline,params:{projectId:'projectId',id:'baselineId'}},
  {name:'FactVersion',view:'selectedFactVersion',record:fact,params:{projectId:'projectId',key:'key',version:'version'}},
  {name:'Requirement',view:'selectedRequirement',params:{projectId:'projectId',lineageId:'lineageId',version:'version'},
   record:{id:'REQ',projectId:'P',lineageId:'L',version:'R2',kind:'FORMAT',text:'原文',score:null,sourceSpan:null,
    supportingSpans:[],sourceRecord:options.requirementSource??null,parseQuality:'TEXT_ONLY',checks:[],constraint:null,applicability:{},status:'ADOPTED'}},
  {name:'TenderRecord',view:'selectedTenderRecord',params:{projectId:'projectId',runId:'runId',type:'type',ordinal:'ordinal',recordVersion:'recordVersion',recordHash:'recordHash'},
   record:{id:'TR',projectId:'P',...requirementSource,payload:{text:'原文'},sourceSpan:{page:1},parseQuality:'LOCATED',confirmStatus:'CONFIRMED',...options.tender}},
  {name:'DocumentTemplate',view:'originalFormMapping',params:{projectId:'projectId',templateRef:'templateRef',templateVersion:'templateVersion'},
   record:{id:'TM',projectId:'P',templateRef:'T',templateVersion:'V1',baselineId:baseline.id,stageRef:baseline.stageRef,
    tenderRecordRef:requirementSource,formRef:'FORM',fillerRef:'P',mappings:[{fieldRef:'F',cellRef:'CELL',meaningRef:'PRICE'}]}}]
 const priorViews=previousFormMappingScenarioViews({DocumentTemplate:'id',Baseline:'id',TenderRecord:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:Object.fromEntries(definitions.map(d=>[d.name,{
  modelBinding:{modelId:d.name,modelName:d.name},columns:Object.keys(d.record).map(name=>({name,isPrimaryKey:name==='id',...(d.name==='FactVersion'&&name==='version'?{type:'number' as const}:{})})),
  views:{default:{},...priorViews[d.name as keyof typeof priorViews],[d.view]:d.name==='DocumentTemplate'?originalFormMappingScenarioView('id'):
   {commitMode:'staged',scopeFilter:{logic:'and',filters:Object.entries(d.params).map(([field,ParamName])=>({field,operator:'eq',value:{Type:'GetInputParam',ParamName}}))}}}}]))})
 const save=vi.fn(async()=>{throw Error('NO_WRITE')}),queries=definitions.map(d=>{
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:d.name})
  const query=vi.fn(async()=>new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{
   Count:d.name==='Baseline'?options.count??1:1,Items:[{...d.record,lingma_sys_params:{r:[],e:[],h:options.hidden?[options.hidden]:[],m:[],d:false}}]}}})}))
  ds.getView(d.name,d.view)!.bindQueryExecutor({executeQuery:query,save});return query
 })
 let active=true
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>{const k=parseDataViewKey(key);return k?ds.getView(k.tableName,k.viewId):undefined}},assertCurrent:()=>{if(!active)throw Error('HOST_STALE')}}
 return {ds,host,queries,save,expire:()=>{active=false}}
}
const input={baselineId:'B',stageRef:{decisionId:'STAGE'},factId:'PRICE',version:2}
it('reads the original template mapping and checks exact form cells against the frozen baseline',async()=>{
 const scoped=fixture({baseline:{tenderRecords:[requirementSource]},tender:{payload:{formRef:'FORM',cells:[
  {cellRef:'CELL',rowRef:'1',columnRef:'COL',meaningRef:'PRICE',fillerRef:'P',unit:'元',displayRef:'DECIMAL'},
 ]}}})
 try{
  const result=await readRegisteredOriginalForm(scoped.host,{templateRef:'T',templateVersion:'V1'})
  expect(result).toMatchObject({state:'MATCHED',formVersion:'002',baselineId:'B',
   mappings:[{fieldRef:'F',cell:{rowRef:'1',meaningRef:'PRICE',unit:'元'}}]})
  const previous=previousFormMappingScenarioViews({DocumentTemplate:'id',Baseline:'id',TenderRecord:'id'})
  const previousTenderRef={...requirementSource,recordVersion:'001'}
  const previousRows={
   DocumentTemplate:{id:'TM-OLD',projectId:'P',templateRef:'T',templateVersion:'V0',baselineId:'B-OLD',stageRef:input.stageRef,
    tenderRecordRef:previousTenderRef,formRef:'FORM',fillerRef:'P',mappings:[{fieldRef:'F',cellRef:'CELL',meaningRef:'OLD-MEANING'},
     {fieldRef:'LEGACY',cellRef:'OLD',meaningRef:'OLD-PRICE'}]},
   Baseline:{id:'B-OLD',projectId:'P',stageRef:input.stageRef,tenderRecords:[previousTenderRef]},
   TenderRecord:{id:'TR-OLD',projectId:'P',...previousTenderRef,sourceSpan:{page:1},parseQuality:'LOCATED',confirmStatus:'CONFIRMED',
    payload:{formRef:'FORM',cells:[
     {cellRef:'OLD',rowRef:'2',columnRef:'COL',meaningRef:'OLD-PRICE',fillerRef:'P',unit:'元',displayRef:'DECIMAL'},
     {cellRef:'CELL',rowRef:'1',columnRef:'COL',meaningRef:'OLD-MEANING',fillerRef:'P',unit:'元',displayRef:'DECIMAL'},
    ]}},
  }
  let missing=false
  for(const model of Object.keys(previous) as Array<keyof typeof previous>){
   const name=Object.keys(previous[model])[0]!
   const view=scoped.ds.getView(model,name)
   if(!view)throw Error('TEST_PREVIOUS_FORM_VIEW_REQUIRED')
   const table=new DataSpaceQueryTable({scenarioId:'S',metaName:model})
   view.bindQueryExecutor({save:scoped.save,executeQuery:async()=>new DataSpaceQueryContext({identity:table.identity,scope:'previous',
    readScope:()=> 'previous',snapshot:table.applyResult({Result:{primaryKeyField:'id',data:missing&&model==='DocumentTemplate'?{Count:0,Items:[]}:{Count:1,Items:[
     {...previousRows[model],lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}},
    ]}}})})})
  }
  const comparison=await compareRegisteredOriginalForms(scoped.host,{templateRef:'T',previousVersion:'V0',currentVersion:'V1'})
  expect(comparison).toMatchObject({state:'COMPARED',previousFormVersion:'001',currentFormVersion:'002',changedFields:['F','LEGACY'],addedFields:[],
   removedFields:['LEGACY'],modifiedFields:['F'],summary:'原表 001 → 002。移除映射 LEGACY。变更映射 F。新增映射 无。'})
  comparison.assertCurrent()
  await scoped.ds.getView('DocumentTemplate','originalFormMapping')?.refresh()
  expect(()=>comparison.assertCurrent()).toThrow()
  previousRows.DocumentTemplate.mappings.shift()
  const replacement=await compareRegisteredOriginalForms(scoped.host,{templateRef:'T',previousVersion:'V0',currentVersion:'V1'})
  expect(replacement).toMatchObject({removedFields:['LEGACY'],modifiedFields:[],addedFields:['F']})
  missing=true
  const unknown=await compareRegisteredOriginalForms(scoped.host,{templateRef:'T',previousVersion:'V0',currentVersion:'V1'})
  expect(unknown).toMatchObject({state:'UNKNOWN',summary:'缺少原表依据，无法比较。'})
  expect(unknown).not.toHaveProperty('changedFields')
  expect(scoped.save).not.toHaveBeenCalled()
  expect(()=>result.assertCurrent()).toThrow()
 }finally{scoped.ds.destroy()}
})
it('maps a located original form only from the reference fixed by the baseline',async()=>{
 const scoped=fixture({baseline:{tenderRecords:[requirementSource]}})
 try{
  const readCells=vi.fn(()=>({formRef:'FORM',cells:[
   {cellRef:'CELL',rowRef:'1',columnRef:'COL',meaningRef:'PRICE',fillerRef:'P',unit:'元',displayRef:'DECIMAL'},
  ]}))
  const request={basis:input,reference:requirementSource,mapping:{formRef:'FORM',fillerRef:'P',
   mappings:[{fieldRef:'F',cellRef:'CELL',meaningRef:'PRICE'}]}}
  const form=await readBaselineOriginalForm(scoped.host,request,{readCells})
  expect(form).toMatchObject({formVersion:'002',mappings:[{fieldRef:'F',cell:{unit:'元'}}]})
  expect(readCells).toHaveBeenCalledExactlyOnceWith({text:'原文'},{page:1})
  await expect(readBaselineOriginalForm(scoped.host,{...request,reference:{...requirementSource,recordVersion:'003'}},{readCells}))
   .rejects.toThrow('BASELINE_TENDER_RECORD_MISSING')
  expect(readCells).toHaveBeenCalledTimes(1)
  expect(()=>form.assertCurrent()).toThrow()
 }finally{scoped.ds.destroy()}
})
it('checks current use against the fixed fact row and its original decision references',async()=>{
 const scoped=fixture({fact:{scopeRef:{lot:'LOT',phase:'BID'},decisionRefs:[{id:'APPROVAL',version:'V1'}]}})
 try{
  const request={...input,scopeRef:{phase:'BID',lot:'LOT'},purposeRef:'SUBMIT',useAt:10}
  type ReadUse=Parameters<typeof readContentBaselineFactUse>[2]
  const readUse=vi.fn<ReadUse>(async(target,fact)=>({...target,state:'RESTRICTED',useCheckRef:'USE',
   decisionRefs:fact.decisionRefs,assertCurrent:()=>{}}))
  const result=await readContentBaselineFactUse(scoped.host,request,readUse)
  expect(result.use).toMatchObject({factId:'PRICE',version:2,state:'RESTRICTED',useCheckRef:'USE'})
  await expect(readContentBaselineFactUse(scoped.host,{...request,scopeRef:{lot:'OTHER'}},readUse)).rejects.toThrow('BID_FACT_USE_SCOPE')
  expect(readUse).toHaveBeenCalledTimes(1)
  expect(()=>result.assertCurrent()).toThrow()
  const basis={baselineId:input.baselineId,stageRef:input.stageRef,scopeRef:request.scopeRef}
  const page=createBidResponseScriptHost({...scoped.host.runtime,generation:1,isLoaded:true,destroyed:false},
   {scenarioId:'S',scopeRef:'LOT',purposeRef:'SUBMIT',asOf:10,rateOnly:false,assertCurrent:scoped.host.assertCurrent},{
    readPriceEvidence:async()=>{throw Error('NO_PRICE')},readSecurityReceipts:async()=>{throw Error('NO_SECURITY')},
    fixedFacts:{projectId:'P',basis,
     assertCurrent:scoped.host.assertCurrent,readUse},
   })
  const signal=new AbortController().signal
  const read=()=>page.invoke('bid.response.readFixedFact',{factId:'PRICE'},signal)
  const pending=read()
  basis.baselineId='OTHER'
  await expect.soft(pending).rejects.toThrow('BID_RESPONSE_FACT_STALE')
  expect.soft(readUse).toHaveBeenCalledTimes(1)
  basis.baselineId=input.baselineId
  const bound=await read()
  expect(bound).toMatchObject({use:{state:'RESTRICTED',factId:'PRICE',version:2}})
  basis.baselineId='OTHER'
  expect.soft(bound.assertCurrent).toThrow('BID_RESPONSE_FACT_STALE')
  expect(()=>page.invoke('bid.response.readFixedFact',{factId:'PRICE',version:1},signal)).toThrow('BID_RESPONSE_FACT_REQUEST')
 }finally{scoped.ds.destroy()}
})
it('requires a fixed fact source to belong to its baseline and keeps the original record proof',async()=>{
 const missing=fixture({fact:{sourceRecord:requirementSource},baseline:{tenderRecords:[]}})
 const exact=fixture({fact:{sourceRecord:requirementSource},baseline:{tenderRecords:[requirementSource]}})
 try{
  await expect(readContentBaselineFact(missing.host,input)).rejects.toThrow('BASELINE_TENDER_RECORD_MISSING')
  expect(missing.queries[3]).not.toHaveBeenCalled()
  const result=await readContentBaselineFact(exact.host,input)
  result.assertCurrent()
  expect(exact.queries[3]).toHaveBeenCalledTimes(1)
  await exact.ds.getView('TenderRecord','selectedTenderRecord')!.refresh()
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
 }finally{missing.ds.destroy();exact.ds.destroy()}
})
it('requires the requirement source to match the same original baseline and keeps its field proof',async()=>{
 const ref={runId:'RUN',type:'FORMAT',ordinal:0,recordVersion:'002',recordHash:'a'.repeat(64)}
 const selection={baselineId:'B',stageRef:input.stageRef,lineageId:'L',version:'R2'}
 const wrong=fixture({requirementSource:ref,baseline:{tenderRecords:[{...ref,recordHash:'b'.repeat(64)}]}})
 const exact=fixture({requirementSource:ref,baseline:{tenderRecords:[ref]}})
 try{
  await expect(readContentBaselineRequirement(wrong.host,selection)).rejects.toThrow('BASELINE_TENDER_RECORD_MISSING')
  const result=await readContentBaselineRequirement(exact.host,selection)
  result.assertCurrent()
  expect(wrong.queries[3]).not.toHaveBeenCalled()
  expect(exact.queries[3]).toHaveBeenCalledTimes(1)
  const view=exact.ds.getView('Baseline','selectedBaseline')!
  Object.defineProperty(view.rows[0]!,'tenderRecords',{value:[],enumerable:true})
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_ROW')
  expect(exact.queries[0]).toHaveBeenCalledTimes(1)
 }finally{wrong.ds.destroy();exact.ds.destroy()}
})
it('rejects requirement source when the original record is no longer confirmed',async()=>{
 const f=fixture({requirementSource,baseline:{tenderRecords:[requirementSource]},tender:{confirmStatus:'REJECTED'}})
 try{
  await expect(readContentBaselineRequirement(f.host,{baselineId:'B',stageRef:input.stageRef,lineageId:'L',version:'R2'}))
   .rejects.toThrow('CONTENT_TENDER_RECORD_UNAVAILABLE')
 }finally{f.ds.destroy()}
})
it('proves only the complete original tender record reference and withdraws it on baseline refresh',async()=>{
 const ref={runId:'RUN',type:'FORMAT',ordinal:0,recordVersion:'002',recordHash:'a'.repeat(64)}
 const f=fixture({baseline:{tenderRecords:[ref]}})
 try{
  await expect(readContentBaselineTenderRecord(f.host,input,{...ref,recordVersion:'2'})).rejects.toThrow('BASELINE_TENDER_RECORD_MISSING')
  const result=await readContentBaselineTenderRecord(f.host,input,ref)
  expect(result.baselineDataViewKey).toBe('S@Baseline@selectedBaseline')
  result.assertCurrent()
  await f.ds.getView('Baseline','selectedBaseline')!.refresh()
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(f.queries[1]).not.toHaveBeenCalled()
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('opens only the confirmed baseline requirement and revokes its proof when baseline changes',async()=>{
 const f=fixture()
 const selected={baselineId:'B',stageRef:input.stageRef,lineageId:'L',version:'R2'}
 try{
  await expect(readContentBaselineRequirement(f.host,{...selected,version:'R1'})).rejects.toThrow('BASELINE_REQUIREMENT_MEMBER_MISSING')
  expect(f.queries[2]).not.toHaveBeenCalled()
  const result=await readContentBaselineRequirement(f.host,selected)
  expect(result.requirementDataViewKey).toBe('S@Requirement@selectedRequirement')
  expect(result.requiresUseCheck).toBe(true)
  expect(result.baselineMembershipVerified).toBe(true)
  result.assertCurrent()
  await f.ds.getView('Baseline','selectedBaseline')!.refresh()
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
const requirementInput={baselineId:'B',stageRef:{decisionId:'STAGE'},nodes:[{nodeId:'CH',type:'chapter'}],
 pins:[{chapterId:'CH',lineageId:'L',version:'R1'},{chapterId:'CH',lineageId:'ABSENT',version:'R0'}]}
it('reads fixed requirement members from the original baseline and keeps version issues as diagnostics',async()=>{
 const f=fixture()
 try{
  const result=await readContentBaselineRequirementPins(f.host,requirementInput)
  expect(result.issues).toEqual([{chapterId:'CH',lineageId:'L',version:'R1',reason:'VERSION_CHANGED',selectedVersion:'R2'},
   {chapterId:'CH',lineageId:'ABSENT',version:'R0',reason:'NOT_IN_BASELINE'}])
  expect(result.requiresRevisionMatchCheck).toBe(true);expect(result.requiresUseCheck).toBe(true)
  expect(result.baselineDataViewKey).toBe('S@Baseline@selectedBaseline');result.assertCurrent()
  expect(f.queries[0]).toHaveBeenCalledTimes(1);expect(f.queries[1]).not.toHaveBeenCalled();expect(f.save).not.toHaveBeenCalled()
  await f.ds.getView('Baseline','selectedBaseline')!.refresh()
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
 }finally{f.ds.destroy()}
})
it.each([{hidden:'requirementVersions'},{baseline:{stageRef:{decisionId:'WRONG'}}},
 {baseline:{requirementVersions:[{lineageId:'L',version:'R2'},{lineageId:'L',version:'R3'}]}}])('refuses unreadable, wrong-stage or ambiguous original requirement selection %j',async options=>{
 const f=fixture(options)
 try{await expect(readContentBaselineRequirementPins(f.host,requirementInput)).rejects.toThrow();expect(f.save).not.toHaveBeenCalled()}finally{f.ds.destroy()}
})
it('reads the original baseline and exact fact without creating a data copy or use permission',async()=>{
 const f=fixture()
 try{const result=await readContentBaselineFact(f.host,input)
  expect(result.baselineMembershipVerified).toBe(true);expect(result.requiresUseCheck).toBe(true)
  expect(result.requiresRevisionMatchCheck).toBe(true)
  expect(result.baselineDataViewKey).toBe('S@Baseline@selectedBaseline');result.assertCurrent()
  expect(f.ds.getView('FactVersion','selectedFactVersion')!.queryContext).toMatchObject({projectId:'P',key:'PRICE',version:2})
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it.each([{baseline:{projectId:'OTHER'}},{baseline:{id:'OTHER'}},{baseline:{stageRef:{decisionId:'OTHER'}}},
 {baseline:{factVersions:[]}},{baseline:{factVersions:[{factId:'PRICE',version:3}]}},
 {baseline:{factVersions:[{factId:'PRICE',version:2},{factId:'PRICE',version:3}]}},
 {count:2},{hidden:'factVersions'}])('rejects invalid baseline before querying the fact %j',async options=>{
 const f=fixture(options)
 try{await expect(readContentBaselineFact(f.host,input)).rejects.toThrow();expect(f.queries[1]).not.toHaveBeenCalled();expect(f.save).not.toHaveBeenCalled()}finally{f.ds.destroy()}
})
it('rejects a same-valued amount in the wrong original version',async()=>{
 const f=fixture({fact:{version:3}})
 try{await expect(readContentBaselineFact(f.host,input)).rejects.toThrow()}finally{f.ds.destroy()}
})
it('invalidates original proofs on baseline refresh, including equal results',async()=>{
 const f=fixture()
 try{const result=await readContentBaselineFact(f.host,input);await f.ds.getView('Baseline','selectedBaseline')!.refresh()
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT');f.expire();expect(()=>result.assertCurrent()).toThrow('HOST_STALE')
 }finally{f.ds.destroy()}
})
it('rejects baseline replacement during the fact query',async()=>{
 const f=fixture(),query=f.queries[1]!,execute=query.getMockImplementation()!
 try{
  query.mockImplementationOnce(async()=>{const result=await execute();await f.ds.getView('Baseline','selectedBaseline')!.refresh();return result})
  await expect(readContentBaselineFact(f.host,input)).rejects.toThrow('DATA_VIEW_READ_RESULT')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('rejects weakened baseline scope without dispatch',async()=>{
 const f=fixture()
 try{
  f.ds.getView('Baseline','selectedBaseline')!.configure({scopeFilter:{field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}}})
  await expect(readContentBaselineFact(f.host,input)).rejects.toThrow('CONTENT_BASELINE_SCOPE_REQUIRED')
  expect(f.queries[0]).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it.each(['Baseline','Requirement','TenderRecord','FactVersion'])('rejects a late %s query even when another refresh reads the same version',async model=>{
 const f=fixture({requirementSource,baseline:{tenderRecords:[requirementSource]}})
 const read=()=>model==='FactVersion'?readContentBaselineFact(f.host,input):
  readContentBaselineRequirement(f.host,{baselineId:'B',stageRef:input.stageRef,lineageId:'L',version:'R2'})
 const baseline=model==='Baseline'
 const query=f.queries[baseline?0:model==='FactVersion'?1:model==='Requirement'?2:3]!
 const execute=query.getMockImplementation()!
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async()=>{
  const result=await execute()
  await pending
  return result
 })
 try{
  const first=read().catch(error=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledTimes(1))
  const view=f.ds.getView(model,`selected${model}`)!
  await view.refresh()
  expect(query).toHaveBeenCalledTimes(2)
  release()
  const stale=baseline?'CONTENT_BASELINE_STALE':model==='FactVersion'?'CONTENT_FACT_VERSION_STALE':
   model==='Requirement'?'CONTENT_REQUIREMENT_STALE':'CONTENT_TENDER_RECORD_STALE'
  expect(await first).toMatchObject({message:stale})
  if(model!=='TenderRecord')expect(f.queries[3]).not.toHaveBeenCalled()
  const retry=await read()
  retry.assertCurrent()
  expect(f.save).not.toHaveBeenCalled()
 }finally{release();f.ds.destroy()}
})
it('keeps the selected baseline, version and use fixed until the consumer finishes',async()=>{
 const f=fixture({fact:{scopeRef:'LOT',decisionRefs:['APPROVED']}})
 const readUse=vi.fn<Parameters<typeof readContentBaselineFactUse>[2]>(async(target,fact)=>({
  ...target,state:'RESTRICTED',useCheckRef:'U',decisionRefs:fact.decisionRefs,assertCurrent:()=>{},
 }))
 try{
  const request={...input,scopeRef:'LOT',purposeRef:'SUBMIT',useAt:10}
  const pending=readContentBaselineFactUse(f.host,request,readUse)
  request.baselineId='OTHER'
  await expect.soft(pending).rejects.toThrow('CONTENT_BASELINE_STALE')
  expect.soft(readUse).not.toHaveBeenCalled()
  request.baselineId=input.baselineId
  const proof=await readContentBaselineFactUse(f.host,request,readUse)
  request.purposeRef='AI'
  expect.soft(proof.assertCurrent).toThrow('BID_FACT_USE_SCOPE')
  const selection={...input}
  const original=await readContentBaselineFact(f.host,selection)
  selection.version=3
  expect.soft(original.assertCurrent).toThrow('CONTENT_BASELINE_STALE')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})

it('withdraws the requirement proof when the requested lineage or revision changes',async()=>{
 const f=fixture()
 try{
  const selection={baselineId:'B',stageRef:input.stageRef,lineageId:'L',version:'R2'}
  const pending=readContentBaselineRequirement(f.host,selection)
  selection.version='R3'
  await expect.soft(pending).rejects.toThrow('CONTENT_BASELINE_STALE')
  expect.soft(f.queries[2]).not.toHaveBeenCalled()
  selection.version='R2'
  const proof=await readContentBaselineRequirement(f.host,selection)
  selection.lineageId='OTHER'
  expect(proof.assertCurrent).toThrow('CONTENT_BASELINE_STALE')
 }finally{f.ds.destroy()}
})

it('preserves an in-flight baseline and rejects extra scope before changing its selection',async()=>{
 const f=fixture(),view=f.ds.getView('Baseline','selectedBaseline')!
 const query=f.queries[0]!,execute=query.getMockImplementation()!
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async()=>{await pending;return execute()})
 try{
  const first=readContentBaselineFact(f.host,input).catch(error=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect.soft(readContentBaselineFact(f.host,{...input,baselineId:'OTHER'})).rejects.toThrow('CONTENT_BASELINE_STALE')
  expect.soft(view.queryContext['baselineId']).toBe('B')
  release()
  expect.soft(await first).toMatchObject({baselineMembershipVerified:true})
  const original=view.scopeFilter!
  view.configure({scopeFilter:{logic:'and',filters:[original,{field:'projectId',operator:'eq',value:'P'}]}})
  await expect.soft(readContentBaselineFact(f.host,input)).rejects.toThrow('CONTENT_BASELINE_SCOPE_REQUIRED')
  expect(query).toHaveBeenCalledOnce()
 }finally{release();f.ds.destroy()}
})

it('binds a revision index to its original project, role and baseline',async()=>{
 const f=fixture()
 const request:Parameters<typeof readContentBaselineFactIndex>[1]={...input,role:'candidate'}
 const selection={...request}
 try{
  const read=()=>readContentBaselineFactIndex(f.host,selection)
  const first=read()
  selection.baselineId='OTHER'
  await expect.soft(first).rejects.toThrow('CONTENT_BASELINE_STALE')
  selection.baselineId='B'
  const proof=await read()
  selection.role='adoption'
  expect.soft(proof.assertCurrent).toThrow('CONTENT_BASELINE_STALE')
  selection.role='candidate'
  const current=await read()
  f.host.projectId='OTHER'
  expect.soft(current.assertCurrent).toThrow('CONTENT_BASELINE_STALE')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})

it('keeps the in-flight original fact version and rejects a competing baseline fact read',async()=>{
 const f=fixture()
 const baseline=f.ds.getView('Baseline','selectedBaseline')
 const factView=f.ds.getView('FactVersion','selectedFactVersion')
 if(!baseline||!factView)throw Error('TEST_BASELINE_FACT_VIEW_REQUIRED')
 const query=f.queries[1]
 if(!query)throw Error('TEST_FACT_QUERY_REQUIRED')
 const execute=query.getMockImplementation()
 if(!execute)throw Error('TEST_FACT_QUERY_IMPL_REQUIRED')
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async()=>{await pending;return execute()})
 try{
  const opened=readContentBaselineFact(f.host,input).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readContentBaselineFact(f.host,{...input,baselineId:'C',factId:'COST',version:3}))
   .rejects.toThrow('CONTENT_FACT_VERSION_STALE')
  expect(baseline.queryContext).toMatchObject({projectId:'P',baselineId:'B'})
  expect(factView.queryContext).toMatchObject({projectId:'P',key:'PRICE',version:2})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_BASELINE_FACT_PROOF_REQUIRED')
  expect(result).toMatchObject({baselineMembershipVerified:true})
  result.assertCurrent()
 }finally{release();f.ds.destroy()}
})
it('keeps the in-flight original requirement and rejects a competing baseline requirement read',async()=>{
 const f=fixture()
 const baseline=f.ds.getView('Baseline','selectedBaseline')
 const requirementView=f.ds.getView('Requirement','selectedRequirement')
 if(!baseline||!requirementView)throw Error('TEST_BASELINE_REQUIREMENT_VIEW_REQUIRED')
 const query=f.queries[2]
 if(!query)throw Error('TEST_REQUIREMENT_QUERY_REQUIRED')
 const execute=query.getMockImplementation()
 if(!execute)throw Error('TEST_REQUIREMENT_QUERY_IMPL_REQUIRED')
 const selection={baselineId:'B',stageRef:input.stageRef,lineageId:'L',version:'R2'}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async()=>{await pending;return execute()})
 try{
  const opened=readContentBaselineRequirement(f.host,selection).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readContentBaselineRequirement(f.host,{...selection,baselineId:'C',lineageId:'OTHER',version:'R3'}))
   .rejects.toThrow('CONTENT_REQUIREMENT_STALE')
  expect(baseline.queryContext).toMatchObject({projectId:'P',baselineId:'B'})
  expect(requirementView.queryContext).toMatchObject({projectId:'P',lineageId:'L',version:'R2'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_BASELINE_REQUIREMENT_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();f.ds.destroy()}
})
it('keeps the in-flight original fact source and rejects a competing baseline fact read',async()=>{
 const f=fixture({fact:{sourceRecord:requirementSource},baseline:{tenderRecords:[requirementSource]}})
 const baseline=f.ds.getView('Baseline','selectedBaseline')
 const tenderView=f.ds.getView('TenderRecord','selectedTenderRecord')
 if(!baseline||!tenderView)throw Error('TEST_BASELINE_TENDER_VIEW_REQUIRED')
 const query=f.queries[3]
 if(!query)throw Error('TEST_TENDER_QUERY_REQUIRED')
 const execute=query.getMockImplementation()
 if(!execute)throw Error('TEST_TENDER_QUERY_IMPL_REQUIRED')
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async()=>{await pending;return execute()})
 try{
  const opened=readContentBaselineFact(f.host,input).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readContentBaselineFact(f.host,{...input,baselineId:'C'}))
   .rejects.toThrow('CONTENT_TENDER_RECORD_STALE')
  expect(baseline.queryContext).toMatchObject({projectId:'P',baselineId:'B'})
  expect(tenderView.queryContext).toMatchObject({projectId:'P',runId:'RUN'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_BASELINE_FACT_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();f.ds.destroy()}
})
it('keeps the in-flight original form baseline and rejects a competing template read',async()=>{
 const scoped=fixture({baseline:{tenderRecords:[requirementSource]},tender:{payload:{formRef:'FORM',cells:[
  {cellRef:'CELL',rowRef:'1',columnRef:'COL',meaningRef:'PRICE',fillerRef:'P',unit:'元',displayRef:'DECIMAL'},
 ]}}})
 const template=scoped.ds.getView('DocumentTemplate','originalFormMapping')
 const baseline=scoped.ds.getView('Baseline','selectedBaseline')
 if(!template||!baseline)throw Error('TEST_FORM_BASELINE_VIEW_REQUIRED')
 const query=scoped.queries[0]
 if(!query)throw Error('TEST_FORM_BASELINE_QUERY_REQUIRED')
 const execute=query.getMockImplementation()
 if(!execute)throw Error('TEST_FORM_BASELINE_QUERY_IMPL_REQUIRED')
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async()=>{await pending;return execute()})
 try{
  const opened=readRegisteredOriginalForm(scoped.host,{templateRef:'T',templateVersion:'V1'}).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readRegisteredOriginalForm(scoped.host,{templateRef:'T',templateVersion:'V2'}))
   .rejects.toThrow('BID_ORIGINAL_FORM_RECORD')
  expect(template.queryContext).toMatchObject({projectId:'P',templateRef:'T',templateVersion:'V1'})
  expect(baseline.queryContext).toMatchObject({projectId:'P',baselineId:'B'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_ORIGINAL_FORM_PROOF_REQUIRED')
  expect(result).toMatchObject({state:'MATCHED',templateVersion:'V1'})
  result.assertCurrent()
 }finally{release();scoped.ds.destroy()}
})
it('reads a second original baseline without keeping the previous baseline identity',async()=>{
 const first={id:'B',projectId:'P',stageRef:{decisionId:'STAGE'},factVersions:[{factId:'PRICE',version:2}],
  requirementVersions:[{lineageId:'L',version:'R2'}]}
 const second={...first,id:'C',factVersions:[{factId:'PRICE',version:3}]}
 const catalog=[first,second]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{Baseline:{
  modelBinding:{modelId:'M',modelName:'Baseline'},columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedBaseline:{commitMode:'staged',scopeFilter:{logic:'and',filters:[
   {field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}},
   {field:'id',operator:'eq',value:{Type:'GetInputParam',ParamName:'baselineId'}},
  ]}}},
 }}})
 const view=ds.getView('Baseline','selectedBaseline')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'Baseline'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['baselineId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>key==='S@Baseline@selectedBaseline'?view:undefined},
  assertCurrent:()=>{}}
 try{
  const opened=await readContentReviewBaseline(host,{baselineId:'B',stageRef:first.stageRef})
  opened.assertCurrent()
  const next=await readContentReviewBaseline(host,{baselineId:'C',stageRef:second.stageRef})
  expect(view.queryContext).toMatchObject({projectId:'P',baselineId:'C'})
  expect(next.factVersions).toEqual([{factId:'PRICE',version:3}])
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})

it('reads a second original form mapping without keeping the previous template version',async()=>{
 const scoped=fixture({baseline:{tenderRecords:[requirementSource]},tender:{payload:{formRef:'FORM',cells:[
  {cellRef:'CELL',rowRef:'1',columnRef:'COL',meaningRef:'PRICE',fillerRef:'P',unit:'元',displayRef:'DECIMAL'},
 ]}}})
 try{
  const view=scoped.ds.getView('DocumentTemplate','originalFormMapping')
  if(!view)throw Error('TEST_FORM_VIEW_REQUIRED')
  const query=scoped.queries[4]
  if(!query)throw Error('TEST_FORM_QUERY_REQUIRED')
  const opened=await readRegisteredOriginalForm(scoped.host,{templateRef:'T',templateVersion:'V1'})
  opened.assertCurrent()
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'DocumentTemplate'})
  const second={id:'TM2',projectId:'P',templateRef:'T',templateVersion:'V2',baselineId:'B',stageRef:{decisionId:'STAGE'},
   tenderRecordRef:requirementSource,formRef:'FORM',fillerRef:'P',mappings:[{fieldRef:'F',cellRef:'CELL',meaningRef:'PRICE'}]}
  query.mockImplementation(async()=>new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{...second,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}})}))
  const next=await readRegisteredOriginalForm(scoped.host,{templateRef:'T',templateVersion:'V2'})
  expect(view.queryContext).toMatchObject({projectId:'P',templateRef:'T',templateVersion:'V2'})
  expect(next).toMatchObject({state:'MATCHED',templateVersion:'V2'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{scoped.ds.destroy()}
})
it('keeps the in-flight original form compare and rejects a competing compare',async()=>{
 const scoped=fixture({baseline:{tenderRecords:[requirementSource]},tender:{payload:{formRef:'FORM',cells:[
  {cellRef:'CELL',rowRef:'1',columnRef:'COL',meaningRef:'PRICE',fillerRef:'P',unit:'元',displayRef:'DECIMAL'},
 ]}}})
 const previous=previousFormMappingScenarioViews({DocumentTemplate:'id',Baseline:'id',TenderRecord:'id'})
 const previousTenderRef={...requirementSource,recordVersion:'001'}
 const previousRows={
  DocumentTemplate:{id:'TM-OLD',projectId:'P',templateRef:'T',templateVersion:'V0',baselineId:'B-OLD',stageRef:input.stageRef,
   tenderRecordRef:previousTenderRef,formRef:'FORM',fillerRef:'P',mappings:[{fieldRef:'F',cellRef:'CELL',meaningRef:'OLD-MEANING'}]},
  Baseline:{id:'B-OLD',projectId:'P',stageRef:input.stageRef,tenderRecords:[previousTenderRef]},
  TenderRecord:{id:'TR-OLD',projectId:'P',...previousTenderRef,sourceSpan:{page:1},parseQuality:'LOCATED',confirmStatus:'CONFIRMED',
   payload:{formRef:'FORM',cells:[
    {cellRef:'CELL',rowRef:'1',columnRef:'COL',meaningRef:'OLD-MEANING',fillerRef:'P',unit:'元',displayRef:'DECIMAL'},
   ]}},
 }
 for(const model of Object.keys(previous) as Array<keyof typeof previous>){
  const name=Object.keys(previous[model])[0]
  if(!name)throw Error('TEST_PREVIOUS_FORM_VIEW_REQUIRED')
  const view=scoped.ds.getView(model,name)
  if(!view)throw Error('TEST_PREVIOUS_FORM_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:model})
  view.bindQueryExecutor({save:scoped.save,executeQuery:async()=>new DataSpaceQueryContext({identity:table.identity,scope:'previous',
   readScope:()=> 'previous',snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[
    {...previousRows[model],lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}},
   ]}}})})})
 }
 const previousTemplate=scoped.ds.getView('DocumentTemplate','previousFormMapping')
 const currentTemplate=scoped.ds.getView('DocumentTemplate','originalFormMapping')
 const query=scoped.queries[4]
 if(!previousTemplate||!currentTemplate||!query)throw Error('TEST_FORM_COMPARE_VIEWS_REQUIRED')
 const execute=query.getMockImplementation()
 if(!execute)throw Error('TEST_FORM_COMPARE_QUERY_IMPL_REQUIRED')
 let hang=false,release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementation(async()=>{
  if(hang)await pending
  return execute()
 })
 try{
  const compared=await compareRegisteredOriginalForms(scoped.host,{templateRef:'T',previousVersion:'V0',currentVersion:'V1'})
  expect(compared).toMatchObject({state:'COMPARED',previousFormVersion:'001',currentFormVersion:'002'})
  compared.assertCurrent()
  hang=true
  const opened=compareRegisteredOriginalForms(scoped.host,{templateRef:'T',previousVersion:'V0',currentVersion:'V1'}).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(currentTemplate.requestState).toBe(2))
  await expect(compareRegisteredOriginalForms(scoped.host,{templateRef:'T',previousVersion:'V0',currentVersion:'V1'}))
   .rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(previousTemplate.queryContext).toMatchObject({projectId:'P',templateRef:'T',templateVersion:'V0'})
  expect(currentTemplate.queryContext).toMatchObject({projectId:'P',templateRef:'T',templateVersion:'V1'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_FORM_COMPARE_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();scoped.ds.destroy()}
})
