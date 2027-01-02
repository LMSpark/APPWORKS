import {expect,it,vi} from 'vitest'
import {authorityScenarioViews} from '@/views/features/application/smart-bid/authority/authority-scenario-views'
import {DataSet} from '@spark-appworks/spark-data'
import {prepareResourceUseDecision,readOriginalResourceUseRegistration} from '@/views/features/application/smart-bid/domain/content/references/resource-use/resource-use-decision'
import {checkApplicableResourceUse,checkRegisteredResourceUse} from '@/views/features/application/smart-bid/domain/content/references/resource-use/resource-use-coverage'
import {readRegisteredResourceUseRegistration} from '@/views/features/application/smart-bid/authority/resource-use-registration-reader'
import {createResourceUseScriptHost} from '@/views/features/application/smart-bid/authority/resource-use-script-host'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('requires an original decision from the source enterprise for exact recipient uses and resource version',async()=>{
 const input={sourceEnterpriseId:'SOURCE',recipientEnterpriseId:'RECIPIENT',projectId:'P',applicationRef:'APPLICATION',
  resourceVersionId:'FILE-V1',decisionChainId:'CHAIN',requestKey:'Q',decisionRef:'DEC',expectedVersion:null,intent:'ALLOW' as const}
 const use={purposeId:'TENDER',recipientId:'USER',fieldIds:['TITLE','ID'],expiresAt:'2026-11-19T10:00:00+08:00'}
 const source={...input,decisionEnterpriseId:'SOURCE',decisionMakerId:'ISSUER',authorityRef:'AUTH',
  effectiveAt:'2026-11-18T10:00:00+08:00',knownAt:'2026-11-18T11:00:00+08:00',uses:[use],assertCurrent:()=>{}}
 const prepared=await prepareResourceUseDecision(input,source)
 expect(prepared.record.uses).toEqual([{...use,fieldIds:['ID','TITLE']}])
 const additional={...use,purposeId:'ARCHIVE',recipientId:'AUDITOR',fieldIds:['TITLE']}
 const multiUse=await prepareResourceUseDecision(input,{...source,uses:[use,additional]})
 const reordered=await prepareResourceUseDecision(input,{...source,uses:[additional,{...use,fieldIds:['ID','TITLE']}]})
 expect(multiUse.requestDigest).toBe(reordered.requestDigest)
 expect(multiUse.record.uses.map(item=>item.purposeId)).toEqual(['ARCHIVE','TENDER'])
 expect((await prepareResourceUseDecision(input,{...source,uses:[use,{...additional,recipientId:'OTHER'}]})).requestDigest)
  .not.toBe(multiUse.requestDigest)
 await expect(prepareResourceUseDecision(input,{...source,decisionEnterpriseId:'RECIPIENT'}))
  .rejects.toThrow('RESOURCE_USE_DECISION_SCOPE')
 await expect(prepareResourceUseDecision(input,{...source,resourceVersionId:'FILE-V2'})).rejects.toThrow('RESOURCE_USE_DECISION_SCOPE')
 await expect(prepareResourceUseDecision(input,{...source,uses:[use,use]})).rejects.toThrow('RESOURCE_USE_DECISION_USES')
 const revoked={...input,intent:'REVOKE' as const}
 await expect(prepareResourceUseDecision(revoked,{...source,intent:'REVOKE'})).rejects.toThrow('RESOURCE_USE_DECISION_SCOPE')
 const later='2026-11-18T13:00:00+08:00'
 const revokeRequest={...revoked,requestKey:'REVOKE',decisionRef:'DEC-2',expectedVersion:'V1'}
 const revocation=await prepareResourceUseDecision(revokeRequest,{...source,...revokeRequest,effectiveAt:later,knownAt:later,
  uses:[{...use,fieldIds:['ID']}]})
 const versions=[{...prepared,versionId:'V1'},{...revocation,versionId:'V2'}]
 const coverage={...input,purposeId:use.purposeId,recipientId:use.recipientId,fieldIds:['ID','TITLE'],
  useAt:later,knownAt:later}
 const evidence={versions,assertCurrent:()=>{}}
 expect(checkRegisteredResourceUse(coverage,evidence)).toMatchObject({allowed:false,
  fields:[{state:'REVOKED',versionId:'V2'},{state:'ALLOWED',versionId:'V1'}]})
 expect(checkRegisteredResourceUse({...coverage,useAt:source.knownAt},evidence).allowed).toBe(true)
 expect(checkRegisteredResourceUse({...coverage,fieldIds:['TITLE']},evidence).allowed).toBe(true)
 const validUse={...coverage,useAt:source.knownAt,knownAt:source.knownAt}
 const requirement={start:source.knownAt,end:later,units:1,assertCurrent:()=>{}}
 const firstOnly={...evidence,versions:[versions[0]!]}
 const inconsistent=(record:typeof prepared.record)=>({...evidence,versions:[{...prepared,versionId:'V1',record}]})
 expect.soft(()=>checkRegisteredResourceUse(validUse,inconsistent({...prepared.record,decisionEnterpriseId:'RECIPIENT'})))
  .toThrow('RESOURCE_USE_DECISION_SCOPE')
 expect.soft(()=>checkRegisteredResourceUse(validUse,inconsistent({...prepared.record,uses:[use,use]})))
  .toThrow('RESOURCE_USE_DECISION_USES')
 expect.soft(()=>checkRegisteredResourceUse(validUse,inconsistent({...prepared.record,intent:'CHANGE'})))
  .toThrow('RESOURCE_USE_DECISION_SCOPE')
 const restricted={...requirement,unrestricted:false as const}
 expect.soft(checkApplicableResourceUse(validUse,firstOnly,restricted).allowed).toBe(false)
 expect(checkApplicableResourceUse(validUse,firstOnly,{unrestricted:true,assertCurrent:()=>{}}).allowed).toBe(true)
 const allocation={...requirement,enterpriseId:'RECIPIENT',projectId:'P',resourceVersionId:'FILE-V1',
  allocationRef:'ALLOC',intent:'ASSIGN' as const,effectiveAt:source.effectiveAt,knownAt:source.knownAt}
 expect(checkApplicableResourceUse(validUse,evidence,requirement).allowed).toBe(false)
 expect(checkApplicableResourceUse(validUse,evidence,{...requirement,decision:allocation}))
  .toMatchObject({allowed:true,allocationRef:'ALLOC'})
 expect(checkApplicableResourceUse(validUse,evidence,{...requirement,decision:{...allocation,intent:'RELEASE'}}).allowed).toBe(false)
 expect(checkApplicableResourceUse(validUse,evidence,{...requirement,decision:{...allocation,knownAt:later}}).allowed).toBe(false)
 expect(checkApplicableResourceUse(coverage,evidence,{...requirement,decision:allocation}).allowed).toBe(false)
 expect(()=>checkApplicableResourceUse(validUse,evidence,{...requirement,decision:{...allocation,projectId:'OTHER'}}))
  .toThrow('RESOURCE_USE_ALLOCATION_SCOPE')
 expect(()=>checkRegisteredResourceUse(coverage,{...evidence,versions:versions.slice(1)})).toThrow('RESOURCE_USE_VERSION_CHAIN')
 const changeRequest={...revokeRequest,intent:'CHANGE' as const,decisionRef:'CHANGE'}
 const change=await prepareResourceUseDecision(changeRequest,{...source,...changeRequest,effectiveAt:later,knownAt:later,
  uses:[{...use,fieldIds:['TITLE']}]})
 const changed={...evidence,versions:[{...prepared,versionId:'V1'},{...change,versionId:'V2'}]}
 expect(checkRegisteredResourceUse(coverage,changed)).toMatchObject({allowed:false,fields:[
  {fieldId:'ID',state:'REVOKED',decisionRef:'CHANGE'},{fieldId:'TITLE',state:'ALLOWED',decisionRef:'CHANGE'},
 ]})
 expect(checkRegisteredResourceUse({...coverage,useAt:source.knownAt},changed).allowed).toBe(true)
 const omittedUse={...use,purposeId:'ARCHIVE',recipientId:'AUDITOR',fieldIds:['TITLE']}
 const omitted=await prepareResourceUseDecision(changeRequest,{...source,...changeRequest,effectiveAt:later,knownAt:later,
  uses:[omittedUse]})
 const replaced={...evidence,versions:[{...prepared,versionId:'V1'},{...omitted,versionId:'V2'}]}
 expect(checkRegisteredResourceUse(coverage,replaced)).toMatchObject({allowed:false,fields:[
  {fieldId:'ID',state:'REVOKED',decisionRef:'CHANGE'},{fieldId:'TITLE',state:'REVOKED',decisionRef:'CHANGE'},
 ]})
 expect(checkRegisteredResourceUse({...coverage,useAt:source.knownAt},replaced).allowed).toBe(true)
 const restoreRequest={...revokeRequest,requestKey:'CHANGE',expectedVersion:'V2',intent:'CHANGE' as const,decisionRef:'RESTORE'}
 const restored=await prepareResourceUseDecision(restoreRequest,{...source,...restoreRequest,effectiveAt:later,knownAt:later,uses:[use]})
 expect(checkRegisteredResourceUse(coverage,{...evidence,versions:[...versions,{...restored,versionId:'V3'}]})).toMatchObject({
  allowed:false,fields:[{fieldId:'ID',state:'REVOKED',versionId:'V3'},{fieldId:'TITLE',state:'ALLOWED',versionId:'V3'}],
 })
 const deny={...input,intent:'DENY' as const}
 const denied=await prepareResourceUseDecision(deny,{...source,...deny})
 const {sourceEnterpriseId,recipientEnterpriseId,projectId,applicationRef,resourceVersionId,decisionChainId,requestKey}=deny
 const original={sourceEnterpriseId,recipientEnterpriseId,projectId,applicationRef,resourceVersionId,decisionChainId,requestKey,
  requestDigest:denied.requestDigest}
 const current=true
 const assertCurrent=()=>{if(!current)throw Error('RESULT_STALE')}
 const registered={...original,status:'REGISTERED' as const,versionId:'DENIED-V1',record:denied.record,assertCurrent}
 type Outcome=Awaited<ReturnType<Parameters<typeof readOriginalResourceUseRegistration>[1]['lookup']>>
 const lookup=(outcome?:Outcome)=>readOriginalResourceUseRegistration(original,{
  lookup:async request=>{expect(request).toEqual(original);return outcome},assertCurrent:()=>{},
 })
 await expect(lookup()).resolves.toMatchObject({status:'UNKNOWN'})
 await expect(lookup({...original,status:'REJECTED',receiptRef:'ERR',assertCurrent}))
  .resolves.toMatchObject({status:'REJECTED',receiptRef:'ERR'})
 await expect(lookup({...registered,resourceVersionId:'OTHER'})).rejects.toThrow('RESOURCE_USE_REGISTRATION_SCOPE')
 await expect(lookup({...registered,record:{...registered.record,authorityRef:'OTHER'}}))
  .rejects.toThrow('RESOURCE_USE_REGISTRATION_SCOPE')
 const recovered=await lookup(registered)
 expect(recovered).toMatchObject({status:'REGISTERED',versionId:'DENIED-V1',record:{intent:'DENY'}})
 const row={id:'DENIED-V1',...original,status:'REGISTERED',versionId:'DENIED-V1',receiptRef:'RECEIPT',decisionRecord:denied.record}
 const scenarioId='S',model='ResourceUseDecision'
 const scenarioViews=authorityScenarioViews({AuthorityGrant:'id',ResourceVersion:'id',ResourceUseDecision:'id'})
 const ds=DataSet.fromJson({scenarioId,tables:{ResourceUseDecision:{
  modelBinding:{modelName:model,modelId:'M'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scenarioViews.ResourceUseDecision},
 }}})
 try{
  const view=ds.getView(model,'originalRegistration')
  if(!view)throw Error('TEST_RESOURCE_USE_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId,metaName:model})
  const hidden=false
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:'use',readScope:()=> 'use',snapshot:table.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:hidden?['decisionRecord']:[],m:[],d:false}}]}}}),
  })})
  const host={scenarioId,projectId,enterpriseId:recipientEnterpriseId,
   runtime:{resolveView:(key:string)=>key==='S@ResourceUseDecision@originalRegistration'?view:undefined},assertCurrent:()=>{}}
  expect(()=>readRegisteredResourceUseRegistration({...host,enterpriseId:'OTHER'},original)).toThrow('RESOURCE_USE_REGISTRATION_READ')
  const registeredUse=await readRegisteredResourceUseRegistration(host,original)
  expect(registeredUse).toMatchObject({status:'REGISTERED',versionId:'DENIED-V1',record:{intent:'DENY'}})
  expect(view.queryContext).toMatchObject({requestKey:original.requestKey})
  expect(view.queryContext).not.toHaveProperty('requestDigest')
  await expect(readRegisteredResourceUseRegistration(host,{...original,requestDigest:'c'.repeat(64)}))
   .rejects.toThrow('RESOURCE_USE_REGISTRATION_READ')
  const runtime={...host.runtime,generation:1,isLoaded:true,destroyed:false}
  const page=createResourceUseScriptHost(runtime,host)
  const signal=new AbortController().signal
  const query={sourceEnterpriseId,recipientEnterpriseId,applicationRef,resourceVersionId,decisionChainId,requestKey,
   requestDigest:original.requestDigest}
  const read=()=>page.invoke('authority.resourceUse.readRegistration',query,signal)
  const result=await read()
  if(result.status!=='REGISTERED')throw Error('TEST_REGISTERED_DECISION_REQUIRED')
  const applied=checkRegisteredResourceUse(validUse,{versions:[result],assertCurrent:result.assertCurrent})
  expect(applied).toMatchObject({allowed:false,fields:[{state:'DENIED'},{state:'DENIED'}]})
  query.resourceVersionId='OTHER'
  expect.soft(applied.assertCurrent).toThrow('RESOURCE_USE_PAGE_STALE')
  query.resourceVersionId=resourceVersionId
  host.enterpriseId=sourceEnterpriseId
  expect.soft(applied.assertCurrent).toThrow('RESOURCE_USE_PAGE_STALE')
  await expect.soft(Promise.resolve().then(read)).rejects.toThrow('RESOURCE_USE_PAGE_STALE')
  const reopened=createResourceUseScriptHost(runtime,host)
  await expect(reopened.invoke('authority.resourceUse.readRegistration',query,signal))
   .resolves.toMatchObject({status:'REGISTERED',record:{intent:'DENY'}})
 }finally{ds.destroy()}
})

it('checks expiry against the source calendar and the same instant across time zones',async()=>{
 const request={sourceEnterpriseId:'S',recipientEnterpriseId:'R',projectId:'P',applicationRef:'A',
  resourceVersionId:'V',decisionChainId:'C',requestKey:'Q',decisionRef:'D',expectedVersion:null,intent:'ALLOW' as const}
 const use={purposeId:'BID',recipientId:'U',fieldIds:['TITLE'],expiresAt:'2028-02-29T00:30:00+08:00'}
 const source={...request,decisionEnterpriseId:'S',decisionMakerId:'M',authorityRef:'AUTH',
  effectiveAt:'2026-11-01T00:00:00Z',knownAt:'2026-11-02T00:00:00Z',uses:[use],assertCurrent:()=>{}}
 const version={...await prepareResourceUseDecision(request,source),versionId:'V1'}
 const evidence={versions:[version],assertCurrent:()=>{}}
 const input={...request,...use,useAt:'2028-02-28T16:29:59.999Z',knownAt:source.knownAt}
 expect(checkRegisteredResourceUse(input,evidence).allowed).toBe(true)
 expect(checkRegisteredResourceUse({...input,useAt:'2028-02-28T16:30:00Z'},evidence))
  .toMatchObject({allowed:false,fields:[{state:'EXPIRED'}]})
 for(const invalid of ['2026-11-31T00:30:00+08:00','2027-02-29T12:00:00Z','2027-01-01T24:00:00Z','2027-01-01T10:00:00']){
  await expect.soft(prepareResourceUseDecision(request,{...source,uses:[{...use,expiresAt:invalid}]}))
   .rejects.toThrow('RESOURCE_USE_DECISION_TIME')
  expect.soft(()=>checkRegisteredResourceUse({...input,useAt:invalid},evidence)).toThrow('RESOURCE_USE_DECISION_TIME')
  expect.soft(()=>checkApplicableResourceUse(input,evidence,{start:invalid,end:use.expiresAt,units:1,assertCurrent(){}}))
   .toThrow('RESOURCE_USE_DECISION_TIME')
 }
})

it.each(['revoke','purpose','fields','expiry','release','units','unchanged'])('资料使用前复核原决定与调配 %s',async mode=>{
 const request={sourceEnterpriseId:'S',recipientEnterpriseId:'R',projectId:'P',applicationRef:'A',
  resourceVersionId:'V',decisionChainId:'C',requestKey:'Q',decisionRef:'D',expectedVersion:null,intent:'ALLOW' as const}
 const use={purposeId:'BID',recipientId:'U',fieldIds:['TITLE'],expiresAt:'2027-01-01T00:00:00Z'}
 const assertCurrent=()=>{}
 const source={...request,decisionEnterpriseId:'S',decisionMakerId:'M',authorityRef:'AUTH',
  effectiveAt:'2026-11-01T00:00:00Z',knownAt:'2026-11-02T00:00:00Z',uses:[use],assertCurrent}
 const version={...await prepareResourceUseDecision(request,source),versionId:'V1'}
 const evidence={versions:[version],assertCurrent}
 const input={...request,...use,fieldIds:[...use.fieldIds],useAt:source.knownAt,knownAt:source.knownAt}
 const decision={enterpriseId:'R',projectId:'P',resourceVersionId:'V',allocationRef:'ALLOC',intent:'ASSIGN' as const,
  start:source.effectiveAt,end:use.expiresAt,effectiveAt:source.effectiveAt,knownAt:source.knownAt,units:1,assertCurrent}
 const allocation={start:source.knownAt,end:use.expiresAt,units:1,decision,assertCurrent}
 const result=checkApplicableResourceUse(input,evidence,allocation)
 expect(result.allowed).toBe(true)
 if(mode==='revoke'){
  const revoke={...request,expectedVersion:'V1',intent:'REVOKE' as const,requestKey:'Q2',decisionRef:'D2'}
  evidence.versions.push({...await prepareResourceUseDecision(revoke,{...source,...revoke}),versionId:'V2'})
 }
 if(mode==='purpose')input.purposeId='AI'
 if(mode==='fields')input.fieldIds.push('PRIVATE')
 if(mode==='expiry')input.useAt=use.expiresAt
 if(mode==='release')Reflect.set(decision,'intent','RELEASE')
 if(mode==='units')allocation.units=2
 if(mode==='unchanged'){
  expect(result.assertCurrent).not.toThrow()
  const free={unrestricted:true as const,assertCurrent}
  const prior=checkApplicableResourceUse(input,evidence,free)
  expect(prior.allowed).toBe(true)
  Reflect.set(free,'unrestricted',false)
  expect(prior.assertCurrent).toThrow('RESOURCE_USE_ALLOCATION_SCOPE')
 }
 else{
  expect.soft(result.assertCurrent).toThrow(/RESOURCE_USE_/)
  expect(checkApplicableResourceUse(input,evidence,allocation).allowed).toBe(false)
 }
})

it.each(['key','fields','recipient','reorder','pending'])('登记摘要只适用于原请求与原用途 %s',async mode=>{
 const request={sourceEnterpriseId:'S',recipientEnterpriseId:'R',projectId:'P',applicationRef:'A',
  resourceVersionId:'V',decisionChainId:'C',requestKey:'Q',decisionRef:'D',expectedVersion:null,intent:'ALLOW' as const}
 const use={purposeId:'BID',recipientId:'U',fieldIds:['TITLE','ID'],expiresAt:'2027-01-01T00:00:00Z'}
 const source={...request,decisionEnterpriseId:'S',decisionMakerId:'M',authorityRef:'AUTH',
  effectiveAt:'2026-11-01T00:00:00Z',knownAt:'2026-11-02T00:00:00Z',uses:[use],assertCurrent(){}}
 const pending=prepareResourceUseDecision(request,source)
 if(mode==='pending'){
  use.fieldIds.push('COST')
  await expect(pending).rejects.toThrow('RESOURCE_USE_DECISION_SCOPE')
  return
 }
 const prepared=await pending
 if(mode==='key')request.requestKey='Q2'
 if(mode==='fields')use.fieldIds.push('COST')
 if(mode==='recipient')use.recipientId='OTHER'
 if(mode==='reorder'){
  use.fieldIds.reverse()
  expect(prepared.assertCurrent).not.toThrow()
 }else expect(prepared.assertCurrent).toThrow('RESOURCE_USE_DECISION_SCOPE')
})

it('reads a second original resource-use registration without keeping the previous request identity',async()=>{
 const firstRequest={sourceEnterpriseId:'S',recipientEnterpriseId:'R',projectId:'P',applicationRef:'A',
  resourceVersionId:'V',decisionChainId:'C',requestKey:'Q',decisionRef:'D',expectedVersion:null,intent:'ALLOW' as const}
 const use={purposeId:'BID',recipientId:'U',fieldIds:['TITLE'],expiresAt:'2027-01-01T00:00:00Z'}
 const firstSource={...firstRequest,decisionEnterpriseId:'S',decisionMakerId:'M',authorityRef:'AUTH',
  effectiveAt:'2026-11-01T00:00:00Z',knownAt:'2026-11-02T00:00:00Z',uses:[use],assertCurrent(){}}
 const first=await prepareResourceUseDecision(firstRequest,firstSource)
 const secondRequest={...firstRequest,requestKey:'Q2',decisionRef:'D2',resourceVersionId:'V2'}
 const second=await prepareResourceUseDecision(secondRequest,{...firstSource,...secondRequest})
 const firstOriginal={sourceEnterpriseId:'S',recipientEnterpriseId:'R',projectId:'P',applicationRef:'A',
  resourceVersionId:'V',decisionChainId:'C',requestKey:'Q',requestDigest:first.requestDigest}
 const secondOriginal={...firstOriginal,resourceVersionId:'V2',requestKey:'Q2',requestDigest:second.requestDigest}
 const catalog=[
  {id:'V1',...firstOriginal,status:'REGISTERED',versionId:'V1',receiptRef:'RECEIPT',decisionRecord:first.record},
  {id:'V2',...secondOriginal,status:'REGISTERED',versionId:'V2',receiptRef:'RECEIPT2',decisionRecord:second.record},
 ]
 const scenarioViews=authorityScenarioViews({AuthorityGrant:'id',ResourceVersion:'id',ResourceUseDecision:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ResourceUseDecision:{
  modelBinding:{modelName:'ResourceUseDecision',modelId:'M'},columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scenarioViews.ResourceUseDecision},
 }}})
 const view=ds.getView('ResourceUseDecision','originalRegistration')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ResourceUseDecision'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.requestKey===params.context?.['requestKey']&&item.resourceVersionId===params.context?.['resourceVersionId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'use',readScope:()=>'use',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={scenarioId:'S',projectId:'P',enterpriseId:'R',
  runtime:{resolveView:(key:string)=>key==='S@ResourceUseDecision@originalRegistration'?view:undefined},assertCurrent:()=>{}}
 try{
  const opened=await readRegisteredResourceUseRegistration(host,firstOriginal)
  opened.assertCurrent()
  const next=await readRegisteredResourceUseRegistration(host,secondOriginal)
  expect(view.queryContext).toMatchObject({requestKey:'Q2',resourceVersionId:'V2'})
  expect(next).toMatchObject({status:'REGISTERED',versionId:'V2'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
