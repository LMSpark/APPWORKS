import {expect,it,vi} from 'vitest'
import {authorityScenarioViews} from '@/views/features/application/smart-bid/authority/authority-scenario-views'
import {DataSet} from '@spark-appworks/spark-data'
import {prepareAuthorityGrantDecision,readOriginalAuthorityGrantRegistration} from '@/views/features/application/smart-bid/domain/content/review/submission/authority-grant-decision'
import {checkRegisteredAuthorityGrant} from '@/views/features/application/smart-bid/domain/content/review/submission/authority-grant-coverage'
import {prepareSignatureRequest,recoverSignatureRequest} from '@/views/features/application/smart-bid/domain/content/review/submission/signature-request'
import {readOriginalSignatureRequest} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-signature-request-reader'
import {createContentSubmissionScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host'
import {createContentReviewScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-review-script-host'
import {hashContentBytes} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {contentPackageSignatureScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-scenario-views'
import {producedFileScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/production/production-scenario-views'
import {readRegisteredAuthorityGrantRegistration} from '@/views/features/application/smart-bid/authority/authority-grant-registration-reader'
import {createAuthorityGrantScriptHost} from '@/views/features/application/smart-bid/authority/authority-grant-script-host'
import script from '@/views/features/application/smart-bid/authority/page04/script.js?raw'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('binds a revocation to its authority, affected scope and original version',async()=>{
 const request={enterpriseId:'ORG',grantId:'GRANT',requestKey:'Q',expectedVersion:'V1',intent:'REVOKE' as const,decisionRef:'DECISION'}
 const current=true
 const source={...request,decisionMakerId:'ISSUER',decisionAuthorityRef:'AUTH',representativeId:'REP',
  projectId:'P',actions:['WITHDRAW','SUBMIT'],objectRefs:['LOT'],effectiveAt:'2026-11-18T10:00:00+08:00',
  knownAt:'2026-11-18T11:00:00+08:00',expiresAt:'2026-11-19T10:00:00+08:00',
  assertCurrent:()=>{if(!current)throw Error('AUTH_STALE')}}
 const prepared=await prepareAuthorityGrantDecision(request,source)
 expect(prepared.record).toMatchObject({expectedVersion:'V1',intent:'REVOKE',decisionAuthorityRef:'AUTH'})
 expect((await prepareAuthorityGrantDecision(request,{...source,actions:['SUBMIT','WITHDRAW']})).requestDigest)
  .toBe(prepared.requestDigest)
 await expect(prepareAuthorityGrantDecision({...request,expectedVersion:null},source)).rejects.toThrow('AUTHORITY_GRANT_SCOPE')
 await expect(prepareAuthorityGrantDecision(request,{...source,enterpriseId:'OTHER'})).rejects.toThrow('AUTHORITY_GRANT_SCOPE')
 const changed=prepareAuthorityGrantDecision(request,source)
 source.actions.push('SIGN')
 await expect.soft(changed).rejects.toThrow('AUTHORITY_GRANT_SCOPE')
 expect.soft(prepared.assertCurrent).toThrow('AUTHORITY_GRANT_SCOPE')
 source.actions.pop()
 source.actions.reverse()
 prepared.assertCurrent()
 const earlier='2026-11-18T09:00:00+08:00'
 const first={...request,expectedVersion:null,intent:'REGISTER' as const,decisionRef:'FIRST'}
 const registered=await prepareAuthorityGrantDecision(first,{...source,...first,effectiveAt:earlier,knownAt:earlier})
 const versions=[{...registered,versionId:'V1'},{...prepared,versionId:'V2'}]
 const scope={enterpriseId:'ORG',grantId:'GRANT',representativeId:'REP',projectId:'P',action:'SUBMIT',
  objectRef:'LOT',actionAt:earlier,knownAt:source.knownAt}
 const evidence={versions,assertCurrent:()=>{}}
 const signature={...scope,signerRef:scope.representativeId,requestKey:'SIGN-1',objectKind:'PACKAGE' as const,
  objectVersion:'PACK-V1',objectHash:'a'.repeat(64),positionRef:'SEAL'}
 const signatureBasis={...signature,requirementRef:'RULE',coverageRef:'COVERAGE',approved:true,assertCurrent:()=>{}}
 const permitted={...evidence,versions:[{...versions[0]!,record:{...registered.record,actions:['SIGN']}},versions[1]!]}
 const grant=checkRegisteredAuthorityGrant(scope,evidence)
 scope.actionAt=source.knownAt
 expect.soft(grant.assertCurrent).toThrow('AUTHORITY_GRANT_SCOPE')
 scope.actionAt=earlier
 const signing=await prepareSignatureRequest(signature,signatureBasis,permitted)
 signature.positionRef='OTHER'
 expect.soft(signing.assertCurrent).toThrow('BID_SIGNATURE_TARGET_SCOPE')
 signature.positionRef='SEAL'
 const originalSigning={...signature,requestDigest:signing.requestDigest}
 const signReceipt={request:originalSigning,state:'SIGNED' as const,operationRef:'OP',signatureRecordId:'SIG',
  signedObjectRef:'SIGNED-PACK',signedObjectHash:'c'.repeat(64),assertCurrent:evidence.assertCurrent}
 await expect(recoverSignatureRequest(originalSigning,{...evidence,lookup:async()=>undefined}))
  .resolves.toMatchObject({state:'UNKNOWN'})
 await expect(recoverSignatureRequest(originalSigning,{...evidence,lookup:async()=>signReceipt}))
  .resolves.toMatchObject({state:'SIGNED',signatureRecordId:'SIG',signedObjectRef:'SIGNED-PACK'})
 await expect(recoverSignatureRequest(originalSigning,{...evidence,lookup:async()=>({...signReceipt,
  request:{...originalSigning,objectVersion:'OTHER'},
 })})).rejects.toThrow('BID_SIGNATURE_RECOVERY_SCOPE')
 expect(signing.record).toMatchObject({authorityVersionId:'V1',objectVersion:'PACK-V1',positionRef:'SEAL'})
 const proof=await recoverSignatureRequest(originalSigning,{...evidence,lookup:async()=>signReceipt})
 signReceipt.signedObjectRef='REPLACEMENT'
 expect.soft(proof.assertCurrent).toThrow('BID_SIGNATURE_RECOVERY_RECEIPT')
 signReceipt.signedObjectRef='SIGNED-PACK'
 const signRow={...originalSigning,objectKind:'PACKAGE' as 'PACKAGE'|'FILE',id:'SIG',state:'SIGNED',operationRef:'OP',signedObjectRef:'SIGNED-PACK',
  signedObjectHash:signReceipt.signedObjectHash,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}
 const signatures=DataSet.fromJson({scenarioId:'S',tables:{SignatureRecord:{
  modelBinding:{modelId:'SIGN-M',modelName:'SignatureRecord'},columns:Object.keys(signRow).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...contentPackageSignatureScenarioViews('id')},
 },ProducedFile:{modelBinding:{modelId:'FILE-M',modelName:'ProducedFile'},
  columns:['id','projectId','documentId','revisionId','fileHash','resourceVersionId','signatureOperationRef','signedObjectRef',
   'signatureRecordId','originalFileId','originalHash','signing'].map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalSignedRegistration:producedFileScenarioViews().originalSignedRegistration},
 }}})
 try{
  const signatureView=signatures.getView('SignatureRecord','originalSignatureRequest')!
  const signatureTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'SignatureRecord'})
  let found=false
  let selectedRow=signRow
  signatureView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:signatureTable.identity,scope:'sign',readScope:()=> 'sign',
   snapshot:signatureTable.applyResult({Result:{primaryKeyField:'id',data:{Count:found?1:0,Items:found?[selectedRow]:[]}}}),
  })})
  const page=createContentSubmissionScriptHost({resolveView:key=>key==='S@SignatureRecord@originalSignatureRequest'?signatureView:undefined,
   generation:1,isLoaded:true,destroyed:false},
   {scenarioId:'S',projectId:'P',assertCurrent:()=>{}},{
    readSignatureSelection:async()=>({selectionRef:'SIGNING',request:signature,basis:signatureBasis,authority:permitted}),
    readOriginalSignatureSelection:async()=>({selectionRef:'ORIGINAL',request:originalSigning,
     assertCurrent:evidence.assertCurrent}),
   })
  const signal=new AbortController()
  await expect(page.invoke('content.submission.prepareSignature',{selectionRef:'OTHER'},signal.signal))
   .rejects.toThrow('SUBMISSION_PAGE_SIGNATURE_SCOPE')
  const pageSigning=await page.invoke('content.submission.prepareSignature',{selectionRef:'SIGNING'},signal.signal)
  expect(pageSigning).toMatchObject({requestDigest:signing.requestDigest})
  await expect(page.invoke('content.submission.recoverSignature',{selectionRef:'OTHER'},signal.signal))
   .rejects.toThrow('SUBMISSION_PAGE_SIGNATURE_SCOPE')
  await expect(page.invoke('content.submission.recoverSignature',{selectionRef:'ORIGINAL'},signal.signal))
   .resolves.toMatchObject({state:'UNKNOWN'})
  found=true
  const pageRecovered=await page.invoke('content.submission.recoverSignature',{selectionRef:'ORIGINAL'},signal.signal)
  expect(pageRecovered).toMatchObject({state:'SIGNED',operationRef:'OP',signedObjectRef:'SIGNED-PACK'})
  signal.abort()
  expect(()=>pageSigning.assertCurrent()).toThrow('SUBMISSION_PAGE_STALE')
  expect(()=>pageRecovered.assertCurrent()).toThrow('SUBMISSION_PAGE_STALE')
  const bytes=new TextEncoder().encode('signed file').buffer
  const fileHash=await hashContentBytes(bytes)
  const fileRequest={...originalSigning,objectKind:'FILE' as const,objectRef:'ORIGINAL-FILE'}
  selectedRow={...signRow,...fileRequest,signedObjectRef:'SIGNED-FILE',signedObjectHash:fileHash}
  const fileScope={projectId:'P',documentId:'DOC',revisionId:'REV'}
  const receipt={...fileScope,signatureOperationRef:'OP',signatureRecordId:'SIG',originalFileId:fileRequest.objectRef,
   originalHash:fileRequest.objectHash,signedObjectRef:'SIGNED-FILE',resourceVersionId:'RESOURCE',fileHash}
  const registrationView=signatures.getView('ProducedFile','originalSignedRegistration')!
  const fileTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
  let registered=false
  let registeredSigner=fileRequest.signerRef
  registrationView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:fileTable.identity,scope:'produced',readScope:()=> 'produced',
   snapshot:fileTable.applyResult({Result:{primaryKeyField:'id',data:{Count:registered?1:0,
    Items:registered?[{...receipt,id:'REGISTERED',resourceVersionId:'REGISTERED-RESOURCE',
     signing:{requestKey:fileRequest.requestKey,requestDigest:fileRequest.requestDigest,objectVersion:fileRequest.objectVersion,
      signerRef:registeredSigner,positionRef:fileRequest.positionRef},
     lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]:[]}}}),
  })})
  let invalidRegisteredBytes=false
  const open=vi.fn(async({resourceVersionId}:{resourceVersionId:string})=>({projectId:'P',resourceVersionId,
   bytes:invalidRegisteredBytes&&resourceVersionId==='REGISTERED-RESOURCE'?new ArrayBuffer(1):bytes,
   assertCurrent:evidence.assertCurrent}))
  const unused=async()=>{throw Error('UNEXPECTED_REVIEW_CALL')}
  const submitAction=vi.fn(async()=>({receiptRef:'SIGNED-REG'}))
  const review=createContentReviewScriptHost({resolveView:key=>key==='S@ProducedFile@originalSignedRegistration'?registrationView:signatureView,
   generation:1,isLoaded:true,destroyed:false},
   {scenarioId:'S',projectId:'P',assertCurrent:evidence.assertCurrent},{readSelection:unused,readField:unused,
    readDecision:unused,readCompleted:unused,openFile:unused,submitAction,readSignedRegistrationSelection:async()=>({
     selectionRef:'FILE',request:fileRequest,assertCurrent:evidence.assertCurrent,open,
     original:{...fileScope,producedFileId:fileRequest.objectRef,objectVersion:fileRequest.objectVersion,
      versionHash:fileRequest.objectHash,assertCurrent:evidence.assertCurrent},
     receipt:{...receipt,assertCurrent:evidence.assertCurrent},
    })})
  const reviewSignal=new AbortController().signal
  found=false
  await expect(review.invoke('content.review.prepareSignedRegistration',{selectionRef:'FILE'},reviewSignal))
   .resolves.toMatchObject({state:'UNKNOWN'})
  expect(open).not.toHaveBeenCalled()
  found=true
  await expect(review.invoke('content.review.prepareSignedRegistration',{selectionRef:'FILE'},reviewSignal))
   .resolves.toMatchObject({state:'PREPARED',record:{signedObjectRef:'SIGNED-FILE',fileHash}})
  expect(open).toHaveBeenCalledOnce()
  const register=()=>review.invoke('content.review.registerSigned',{selectionRef:'FILE'},reviewSignal)
  await expect(register()).resolves.toMatchObject({state:'SUBMITTED',receipt:{receiptRef:'SIGNED-REG'}})
  registered=true
  await expect(register()).resolves.toMatchObject({state:'SIGNED_REGISTERED',producedFileId:'REGISTERED'})
  expect(submitAction).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({operationId:'41'}),reviewSignal)
  await expect(review.invoke('content.review.prepareSignedRegistration',{selectionRef:'FILE'},reviewSignal))
   .resolves.toMatchObject({state:'SIGNED_REGISTERED',producedFileId:'REGISTERED',resourceVersionId:'REGISTERED-RESOURCE'})
  expect(open).toHaveBeenLastCalledWith({projectId:'P',resourceVersionId:'REGISTERED-RESOURCE'})
  registeredSigner='OTHER'
  await expect(register()).rejects.toThrow('BID_SIGNED_REGISTRATION_REQUEST_MISMATCH')
  await expect(review.invoke('content.review.prepareSignedRegistration',{selectionRef:'FILE'},reviewSignal))
   .rejects.toThrow('BID_SIGNED_REGISTRATION_REQUEST_MISMATCH')
  registeredSigner=fileRequest.signerRef
  invalidRegisteredBytes=true
  await expect(register()).rejects.toThrow('BID_SIGNED_OUTPUT_HASH')
  signatureView.filterExpression={field:'id',operator:'eq',value:'OTHER'}
  await expect(register()).rejects.toThrow('BID_SIGNATURE_RECOVERY_VIEW')
  signatureView.filterExpression=undefined
  expect(submitAction).toHaveBeenCalledOnce()
  await expect(review.invoke('content.review.prepareSignedRegistration',{selectionRef:'FILE'},reviewSignal))
   .rejects.toThrow('BID_SIGNED_OUTPUT_HASH')
 }finally{signatures.destroy()}
 await expect(prepareSignatureRequest({...signature,actionAt:source.knownAt},signatureBasis,permitted))
  .rejects.toThrow('BID_SIGNATURE_AUTHORITY_REQUIRED')
 await expect(prepareSignatureRequest({...signature,objectHash:'b'.repeat(64)},signatureBasis,permitted))
  .rejects.toThrow('BID_SIGNATURE_TARGET_SCOPE')
 expect(checkRegisteredAuthorityGrant(scope,evidence)).toMatchObject({state:'COVERED',versionId:'V1'})
 expect(checkRegisteredAuthorityGrant({...scope,actionAt:source.knownAt},evidence)).toMatchObject({state:'REVOKED',versionId:'V2'})
 const restoreRequest={...request,requestKey:'CHANGE',expectedVersion:'V2',intent:'CHANGE' as const,decisionRef:'RESTORE'}
 const restored=await prepareAuthorityGrantDecision(restoreRequest,{...source,...restoreRequest,effectiveAt:source.knownAt,
  knownAt:source.knownAt})
 expect(checkRegisteredAuthorityGrant({...scope,actionAt:source.knownAt},{...evidence,
  versions:[...versions,{...restored,versionId:'V3'}]})).toMatchObject({state:'REVOKED',versionId:'V3'})
 expect(checkRegisteredAuthorityGrant({...scope,action:'SIGN'},evidence)).toMatchObject({state:'OUTSIDE_SCOPE'})
 expect(()=>checkRegisteredAuthorityGrant(scope,{...evidence,versions:versions.slice(1)})).toThrow('AUTHORITY_GRANT_VERSION_CHAIN')
 const original={enterpriseId:request.enterpriseId,grantId:request.grantId,requestKey:request.requestKey,requestDigest:prepared.requestDigest}
 const result={...original,status:'REGISTERED' as const,versionId:'V2',record:prepared.record,assertCurrent:prepared.assertCurrent}
 type Response=Awaited<ReturnType<Parameters<typeof readOriginalAuthorityGrantRegistration>[1]['lookup']>>
 const lookup=(response?:Response)=>
  readOriginalAuthorityGrantRegistration(original,{lookup:async input=>{expect(input).toEqual(original);return response},assertCurrent:()=>{}})
 await expect(lookup()).resolves.toMatchObject({status:'UNKNOWN'})
 await expect(lookup({...original,status:'REJECTED',decisionRef:'REJECT',assertCurrent:()=>{}}))
  .resolves.toMatchObject({status:'REJECTED',decisionRef:'REJECT'})
 await expect(lookup({...result,record:{...result.record,representativeId:'OTHER'}})).rejects.toThrow('AUTHORITY_GRANT_REGISTRATION_SCOPE')
 const recovered=await lookup(result)
 result.versionId='V3'
 expect.soft(recovered.assertCurrent).toThrow('AUTHORITY_GRANT_REGISTRATION_SCOPE')
 result.versionId='V2'
 expect(recovered).toMatchObject({status:'REGISTERED',versionId:'V2',record:prepared.record})
 const row={id:'V2',...original,status:'REGISTERED',versionId:'V2',decisionRef:request.decisionRef,decisionRecord:prepared.record}
 const scenarioViews=authorityScenarioViews({AuthorityGrant:'id',ResourceVersion:'id',ResourceUseDecision:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{AuthorityGrant:{
  modelBinding:{modelId:'G',modelName:'AuthorityGrant'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scenarioViews.AuthorityGrant},
 }}})
 try{
  const view=ds.getView('AuthorityGrant','originalRegistration')
  if(!view)throw Error('TEST_AUTHORITY_REGISTRATION_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AuthorityGrant'})
  const hidden=false
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:'grant',readScope:()=> 'grant',snapshot:table.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:hidden?['decisionRecord']:[],m:[],d:false}}]}}}),
  })})
  const host={enterpriseId:'ORG',scenarioId:'S',runtime:{resolveView:(key:string)=>key==='S@AuthorityGrant@originalRegistration'?view:undefined},
   assertCurrent:()=>{}}
  const read=await readRegisteredAuthorityGrantRegistration(host,original)
  expect(read).toMatchObject({status:'REGISTERED',versionId:'V2',record:prepared.record})
  expect(view.queryContext).toMatchObject({requestKey:original.requestKey})
  expect(view.queryContext).not.toHaveProperty('requestDigest')
  await expect(readRegisteredAuthorityGrantRegistration(host,{...original,requestDigest:'c'.repeat(64)}))
   .rejects.toThrow('AUTHORITY_GRANT_REGISTRATION_READ')
  const page=createAuthorityGrantScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host)
  expect(page.runtime.resolveView).toBe(host.runtime.resolveView)
  const query={grantId:original.grantId,requestKey:original.requestKey,requestDigest:original.requestDigest}
  const invokeGrant=()=>page.invoke('authority.grant.readRegistration',query,new AbortController().signal)
  const pendingGrant=invokeGrant()
  query.grantId='OTHER'
  await expect.soft(pendingGrant).rejects.toThrow('AUTHORITY_GRANT_PAGE_STALE')
  query.grantId=original.grantId
  const verified=await invokeGrant()
  expect(verified.status).toBe('REGISTERED')
  query.requestKey='OTHER'
  expect.soft(verified.assertCurrent).toThrow('AUTHORITY_GRANT_PAGE_STALE')
  query.requestKey=original.requestKey
  host.scenarioId='OTHER'
  expect.soft(page.assertCurrent).toThrow('AUTHORITY_GRANT_PAGE_STALE')
  host.scenarioId='S'
  host.enterpriseId='OTHER'
  expect.soft(verified.assertCurrent).toThrow('AUTHORITY_GRANT_PAGE_STALE')
  await expect.soft(Promise.resolve().then(invokeGrant)).rejects.toThrow('AUTHORITY_GRANT_PAGE_STALE')
  expect.soft(view.queryContext['enterpriseId']).toBe('ORG')
 }finally{ds.destroy()}
})
it('checks source calendar dates before applying offsets to grant registration, revocation and signing',async()=>{
 const request={enterpriseId:'ORG',grantId:'G',requestKey:'Q',expectedVersion:null,intent:'REGISTER' as const,decisionRef:'D'}
 const effectiveAt='2028-02-29T00:00:00+08:00',expiresAt='2028-03-01T00:00:00+08:00'
 const source={...request,decisionMakerId:'A',decisionAuthorityRef:'AUTH',representativeId:'REP',projectId:'P',
  actions:['SIGN','SUBMIT'],objectRefs:['LOT'],effectiveAt,knownAt:effectiveAt,expiresAt,assertCurrent:()=>{}}
 const first=await prepareAuthorityGrantDecision(request,source)
 const version={...first,versionId:'V1'}
 const evidence={versions:[version],assertCurrent:()=>{}}
 const scope={enterpriseId:'ORG',grantId:'G',representativeId:'REP',projectId:'P',action:'SUBMIT',
  objectRef:'LOT',actionAt:'2028-02-29T15:59:59.999Z',knownAt:expiresAt}
 expect(checkRegisteredAuthorityGrant(scope,evidence).state).toBe('COVERED')
 expect(checkRegisteredAuthorityGrant({...scope,actionAt:'2028-02-29T16:00:00Z'},evidence).state).toBe('OUTSIDE_SCOPE')
 const invalid='2028-02-30T00:00:00+08:00'
 for(const field of ['effectiveAt','knownAt','expiresAt']){
  await expect.soft(prepareAuthorityGrantDecision(request,{...source,[field]:invalid})).rejects.toThrow('AUTHORITY_GRANT_TIME')
 }
 const revoke={...first.record,expectedVersion:'V1',intent:'REVOKE' as const,effectiveAt:invalid}
 expect.soft(()=>checkRegisteredAuthorityGrant(scope,{...evidence,versions:[version,{record:revoke,versionId:'V2',assertCurrent:()=>{}}]}))
  .toThrow('AUTHORITY_GRANT_TIME')
 const signature={...scope,signerRef:'REP',requestKey:'SIGN',objectKind:'PACKAGE' as const,objectVersion:'V1',
  positionRef:'SEAL',objectHash:'a'.repeat(64),actionAt:'2028-02-28T24:00:00+08:00'}
 const basis={...signature,requirementRef:'RULE',coverageRef:'CHECK',approved:true,assertCurrent:()=>{}}
 await expect.soft(prepareSignatureRequest(signature,basis,evidence)).rejects.toThrow('AUTHORITY_GRANT_TIME')
 expect.soft(()=>checkRegisteredAuthorityGrant({...scope,knownAt:'2027-02-29T10:00:00Z'},evidence)).toThrow('AUTHORITY_GRANT_TIME')
})

it.each(['revoke','replace','scope','unchanged','actionText','objectText'])('签署请求摘要期间复核代表委托原版 %s',async mode=>{
 const assertCurrent=()=>{}
 const actionAt='2026-11-19T09:00:00Z'
 const request={enterpriseId:'ORG',grantId:'G',requestKey:'Q',expectedVersion:null,intent:'REGISTER' as const,decisionRef:'D'}
 const source={...request,decisionMakerId:'ISSUER',decisionAuthorityRef:'AUTH',representativeId:'REP',projectId:'P',
  actions:['SIGN'],objectRefs:['LOT'],effectiveAt:'2026-11-18T08:00:00Z',knownAt:'2026-11-18T08:00:00Z',
  expiresAt:'2026-11-20T08:00:00Z',assertCurrent}
 const first=await prepareAuthorityGrantDecision(request,source)
 const record=structuredClone(first.record)
 const version={record,versionId:'V1',assertCurrent}
 const evidence={versions:[version],assertCurrent}
 const input={projectId:'P',enterpriseId:'ORG',grantId:'G',signerRef:'REP',actionAt,knownAt:actionAt,objectRef:'LOT',
  requestKey:'SIGN-1',objectKind:'PACKAGE' as const,objectVersion:'V1',positionRef:'SEAL',objectHash:'a'.repeat(64)}
 const basis={...input,requirementRef:'RULE',coverageRef:'CHECK',approved:true,assertCurrent}
 if(mode==='actionText')Reflect.set(record,'actions','DESIGN')
 if(mode==='objectText')Reflect.set(record,'objectRefs','OTHER-LOT')
 const pending=prepareSignatureRequest(input,basis,evidence)
 if(mode==='revoke')evidence.versions.push({versionId:'V2',assertCurrent,record:{...record,intent:'REVOKE',
  expectedVersion:'V1',requestKey:'Q2',decisionRef:'D2',effectiveAt:actionAt,knownAt:actionAt}})
 if(mode==='replace')evidence.versions=[{...version,versionId:'OTHER'}]
 if(mode==='scope')Reflect.set(record,'objectRefs',['OTHER'])
 if(mode==='unchanged'){
  const prepared=await pending
  expect(prepared.record.authorityVersionId).toBe('V1')
  const selected={selectionRef:'SIGN',request:input,basis,authority:evidence}
  const submitAction=vi.fn(async()=>({receiptRef:'SIGNED'}))
  const runtime={resolveView:()=>undefined,generation:1,isLoaded:true,destroyed:false}
  const page=createContentSubmissionScriptHost(runtime,{projectId:'P',scenarioId:'S',assertCurrent},{
   readSignatureSelection:async()=>selected,submitAction,
  })
  const invoke=(signal:AbortSignal)=>page.invoke('content.submission.submitSignature',{selectionRef:'SIGN'},signal)
  const cancelled=new AbortController()
  const stale=invoke(cancelled.signal)
  await Promise.resolve()
  cancelled.abort()
  await expect.soft(stale).rejects.toThrow('SUBMISSION_PAGE_STALE')
  const signal=new AbortController().signal
  const replaced=invoke(signal)
  await Promise.resolve()
  input.requestKey='REPLACED'
  await expect.soft(replaced).rejects.toThrow()
  expect.soft(submitAction).not.toHaveBeenCalled()
  input.requestKey='SIGN-1'
  const moved=invoke(signal)
  await Promise.resolve()
  selected.basis={...basis,approved:false}
  await expect.soft(moved).rejects.toThrow('SUBMISSION_PAGE_SIGNATURE_SCOPE')
  expect.soft(submitAction).not.toHaveBeenCalled()
  selected.basis=basis
  const signed=await invoke(signal)
  expect.soft(submitAction).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({operationId:'46',requestKey:'SIGN-1'}),signal)
  runtime.generation++
  expect.soft(signed.assertCurrent).toThrow('SUBMISSION_PAGE_STALE')
  evidence.versions.length=0
  expect(prepared.assertCurrent).toThrow('AUTHORITY_GRANT_VERSION_CHAIN')
 }else await expect(pending).rejects.toThrow('AUTHORITY_GRANT_VERSION_CHAIN')
})

it('reads a second original signature request without keeping the previous request identity',async()=>{
 const first={projectId:'P',enterpriseId:'ORG',grantId:'GRANT',signerRef:'REP',requestKey:'SIGN-1',
  objectKind:'PACKAGE' as const,objectRef:'PACK',objectVersion:'PACK-V1',objectHash:'a'.repeat(64),
  positionRef:'SEAL',actionAt:'2026-11-18T10:00:00+08:00',knownAt:'2026-11-18T11:00:00+08:00',
  requestDigest:'a'.repeat(64)}
 const second={...first,requestKey:'SIGN-2',objectVersion:'PACK-V2',objectHash:'b'.repeat(64),requestDigest:'c'.repeat(64)}
 const catalog=[{...first,id:'SIG',state:'SIGNED',operationRef:'OP',signedObjectRef:'SIGNED-PACK',signedObjectHash:'d'.repeat(64)},
  {...second,id:'SIG2',state:'SIGNED',operationRef:'OP2',signedObjectRef:'SIGNED-PACK-2',signedObjectHash:'e'.repeat(64)}]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SignatureRecord:{
  modelBinding:{modelId:'SIGN-M',modelName:'SignatureRecord'},columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...contentPackageSignatureScenarioViews('id')},
 }}})
 const view=ds.getView('SignatureRecord','originalSignatureRequest')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SignatureRecord'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.requestKey===params.context?.['requestKey']&&item.requestDigest===params.context?.['requestDigest'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'sign',readScope:()=>'sign',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@SignatureRecord@originalSignatureRequest'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readOriginalSignatureRequest(host,first)
  opened.assertCurrent()
  const next=await readOriginalSignatureRequest(host,second)
  expect(view.queryContext).toMatchObject({projectId:'P',requestKey:'SIGN-2',requestDigest:'c'.repeat(64)})
  expect(next).toMatchObject({state:'SIGNED',operationRef:'OP2',signedObjectRef:'SIGNED-PACK-2'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})

it('reads a second original grant registration without keeping the previous request identity',async()=>{
 const firstRequest={enterpriseId:'ORG',grantId:'GRANT',requestKey:'Q',expectedVersion:null,intent:'REGISTER' as const,decisionRef:'DEC'}
 const firstSource={...firstRequest,decisionMakerId:'M',decisionAuthorityRef:'AUTH',representativeId:'REP',projectId:'P',
  actions:['SIGN'],objectRefs:['PACK'],effectiveAt:'2026-11-18T10:00:00+08:00',expiresAt:'2026-11-19T10:00:00+08:00',
  knownAt:'2026-11-18T11:00:00+08:00',assertCurrent:()=>{}}
 const first=await prepareAuthorityGrantDecision(firstRequest,firstSource)
 const secondRequest={...firstRequest,grantId:'GRANT2',requestKey:'Q2',decisionRef:'DEC2'}
 const second=await prepareAuthorityGrantDecision(secondRequest,{...firstSource,...secondRequest})
 const firstOriginal={enterpriseId:'ORG',grantId:'GRANT',requestKey:'Q',requestDigest:first.requestDigest}
 const secondOriginal={enterpriseId:'ORG',grantId:'GRANT2',requestKey:'Q2',requestDigest:second.requestDigest}
 const catalog=[
  {id:'V1',...firstOriginal,status:'REGISTERED',versionId:'V1',decisionRef:'DEC',decisionRecord:first.record},
  {id:'V2',...secondOriginal,status:'REGISTERED',versionId:'V2',decisionRef:'DEC2',decisionRecord:second.record},
 ]
 const scenarioViews=authorityScenarioViews({AuthorityGrant:'id',ResourceVersion:'id',ResourceUseDecision:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{AuthorityGrant:{
  modelBinding:{modelId:'G',modelName:'AuthorityGrant'},columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scenarioViews.AuthorityGrant},
 }}})
 const view=ds.getView('AuthorityGrant','originalRegistration')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AuthorityGrant'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.requestKey===params.context?.['requestKey']&&item.grantId===params.context?.['grantId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'grant',readScope:()=>'grant',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={enterpriseId:'ORG',scenarioId:'S',runtime:{resolveView:(key:string)=>key==='S@AuthorityGrant@originalRegistration'?view:undefined},
  assertCurrent:()=>{}}
 try{
  const opened=await readRegisteredAuthorityGrantRegistration(host,firstOriginal)
  opened.assertCurrent()
  const next=await readRegisteredAuthorityGrantRegistration(host,secondOriginal)
  expect(view.queryContext).toMatchObject({enterpriseId:'ORG',grantId:'GRANT2',requestKey:'Q2'})
  expect(next).toMatchObject({status:'REGISTERED',versionId:'V2'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original signed registration and rejects a competing signed prepare',async()=>{
 const bytes=new TextEncoder().encode('signed file').buffer
 const fileHash=await hashContentBytes(bytes)
 const fileRequest={projectId:'P',enterpriseId:'ORG',grantId:'GRANT',signerRef:'REP',requestKey:'SIGN-1',
  objectKind:'FILE' as const,objectRef:'ORIGINAL-FILE',objectVersion:'V1',objectHash:'a'.repeat(64),positionRef:'FIELD',
  actionAt:'2026-11-18T10:00:00+08:00',knownAt:'2026-11-18T11:00:00+08:00',requestDigest:'a'.repeat(64)}
 const signRow={...fileRequest,id:'SIG',state:'SIGNED',operationRef:'OP',signedObjectRef:'SIGNED-FILE',
  signedObjectHash:fileHash,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}
 const receipt={projectId:'P',documentId:'DOC',revisionId:'REV',signatureOperationRef:'OP',signatureRecordId:'SIG',
  originalFileId:fileRequest.objectRef,originalHash:fileRequest.objectHash,signedObjectRef:'SIGNED-FILE',
  resourceVersionId:'RESOURCE',fileHash}
 const registration={...receipt,id:'REGISTERED',signing:{requestKey:fileRequest.requestKey,requestDigest:fileRequest.requestDigest,
  objectVersion:fileRequest.objectVersion,signerRef:fileRequest.signerRef,positionRef:fileRequest.positionRef}}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SignatureRecord:{
  modelBinding:{modelId:'SIGN-M',modelName:'SignatureRecord'},columns:Object.keys(signRow).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...contentPackageSignatureScenarioViews('id')},
 },ProducedFile:{modelBinding:{modelId:'FILE-M',modelName:'ProducedFile'},
  columns:Object.keys(registration).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalSignedRegistration:producedFileScenarioViews().originalSignedRegistration},
 }}})
 const signatureView=ds.getView('SignatureRecord','originalSignatureRequest')
 const registrationView=ds.getView('ProducedFile','originalSignedRegistration')
 if(!signatureView||!registrationView)throw Error('TEST_SIGNED_REGISTRATION_VIEWS_REQUIRED')
 const signatureTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'SignatureRecord'})
 const fileTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 signatureView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:signatureTable.identity,scope:'sign',readScope:()=> 'sign',
  snapshot:signatureTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[signRow]}}}),
 })})
 const execute=async()=>new DataSpaceQueryContext({
  identity:fileTable.identity,scope:'produced',readScope:()=> 'produced',
  snapshot:fileTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{
   ...registration,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }]}}}),
 })
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 const registrationQuery=vi.fn(async()=>{await pending;return execute()})
 registrationView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:registrationQuery})
 const unused=async()=>{throw Error('UNEXPECTED_REVIEW_CALL')}
 const open=async({resourceVersionId}:{resourceVersionId:string})=>({projectId:'P',resourceVersionId,bytes,assertCurrent:()=>{}})
 const review=createContentReviewScriptHost({
  resolveView:key=>key==='S@ProducedFile@originalSignedRegistration'?registrationView:
   key==='S@SignatureRecord@originalSignatureRequest'?signatureView:undefined,
  generation:1,isLoaded:true,destroyed:false},
  {scenarioId:'S',projectId:'P',assertCurrent:()=>{}},{
   readSelection:unused,readField:unused,readDecision:unused,readCompleted:unused,openFile:unused,
   readSignedRegistrationSelection:async()=>({
    selectionRef:'FILE',request:fileRequest,assertCurrent:()=>{},open,
    original:{projectId:'P',documentId:'DOC',revisionId:'REV',producedFileId:fileRequest.objectRef,
     objectVersion:fileRequest.objectVersion,versionHash:fileRequest.objectHash,assertCurrent:()=>{}},
    receipt:{...receipt,assertCurrent:()=>{}},
   }),
  })
 const signal=new AbortController().signal
 try{
  const opened=review.invoke('content.review.prepareSignedRegistration',{selectionRef:'FILE'},signal)
   .catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(registrationQuery).toHaveBeenCalledOnce())
  await expect(review.invoke('content.review.prepareSignedRegistration',{selectionRef:'FILE'},signal))
   .rejects.toThrow('BID_EXPORT_REGISTRATION_STALE')
  expect(signatureView.queryContext).toMatchObject({projectId:'P',requestKey:'SIGN-1'})
  expect(registrationView.queryContext).toMatchObject({projectId:'P',signatureOperationRef:'OP',signedObjectRef:'SIGNED-FILE'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_SIGNED_REGISTRATION_PROOF_REQUIRED')
  expect(result).toMatchObject({state:'SIGNED_REGISTERED',producedFileId:'REGISTERED'})
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
