import {expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {createContentSubmissionScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host'

import {checkRepresentedSubmission,checkSubmissionContents,checkSubmissionStart,prepareSubmissionRequest} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-preflight'
import {prepareAuthorityGrantDecision} from '@/views/features/application/smart-bid/domain/content/review/submission/authority-grant-decision'
import {recoverSubmissionAttempt} from '@/views/features/application/smart-bid/domain/content/review/submission-attempt-recovery'
import {readPlatformFieldReviewVersion} from '@/views/features/application/smart-bid/authoring/model/review/content-platform-field-review'
import {readRegisteredSubmissionRequest} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-request-reader'
import {contentSubmissionScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-scenario-views'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

async function verifyPreparedRequestReadback(prepared:Awaited<ReturnType<typeof prepareSubmissionRequest>>){
 const {projectId,attemptRef,requestKey}=prepared.record
 const {requestDigest}=prepared
 const requestPayload:unknown=JSON.parse(JSON.stringify(prepared.record))
 const row={id:attemptRef,projectId,requestKey,requestDigest,requestPayload}
 const scenarioId='S'
 const {SubmissionAttempt}=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',
  SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId,tables:{SubmissionAttempt:{
  modelBinding:{modelId:'M',modelName:'SubmissionAttempt'},
  columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalRequest:SubmissionAttempt.originalRequest},
 }}})
 try{
  const view=ds.getView('SubmissionAttempt','originalRequest')
  if(!view)throw Error('TEST_SUBMISSION_REQUEST_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId,metaName:'SubmissionAttempt'})
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:'request',readScope:()=> 'request',snapshot:table.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
  })})
  const host={runtime:{resolveView:(key:string)=>key==='S@SubmissionAttempt@originalRequest'?view:undefined},
   scenarioId,projectId,assertCurrent:()=>{}}
  const original={projectId,attemptRef,requestKey,requestDigest}
  const recovered=await readRegisteredSubmissionRequest(host,original)
  expect(recovered).toMatchObject({...original,state:'REGISTERED',lotId:prepared.record.objectRef,
   subjectId:prepared.record.enterpriseId,channelId:prepared.record.channelId,priorAttemptRef:prepared.record.priorAttemptRef})
  row.requestPayload={...prepared.record,fields:prepared.record.fields.map(field=>({...field,savedReadbackRequired:false}))}
  await expect(readRegisteredSubmissionRequest(host,original)).rejects.toThrow('SUBMISSION_REQUEST_READ_CONFLICT')
  expect(()=>recovered.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
 }finally{ds.destroy()}
}

it('holds a mixed submission until the original package and same-attempt saved field both pass',async()=>{
 const assertCurrent=()=>{},projectId='P',revisionId='R',attemptRef='SEND'
 const scope={projectId,revisionId,assignmentId:'A',fieldId:'F'}
 const version=await readPlatformFieldReviewVersion(scope,async input=>({...input,responseId:'ADOPTED',fieldRuleRef:'RULE',
  approvalRef:'APPROVED',value:16,unit:null,assertCurrent}))
 const second=await readPlatformFieldReviewVersion({...scope,fieldId:'F2'},async input=>({...input,responseId:'ADOPTED2',
  fieldRuleRef:'RULE2',approvalRef:'APPROVED',value:26,unit:null,assertCurrent}))
 const pack={projectId,packageId:'PKG',packageHash:'a'.repeat(64),selectionHash:'b'.repeat(64),deliverable:true,decisions:[],assertCurrent}
 const request={projectId,revisionId,attemptRef,package:pack,assertCurrent,fields:[
  {assignmentId:'A',fieldId:'F',versionHash:version.versionHash,savedReadbackRequired:true},
  {assignmentId:'A',fieldId:'F2',versionHash:second.versionHash,savedReadbackRequired:false},
 ]}
 const observed={...scope,attemptRef,stage:'SAVED' as const,observationRef:'REC',value:16,unit:null,assertCurrent}
 const sources={release:pack,fields:[version,second],observations:[observed]}
 expect(await checkSubmissionContents(request,{...sources,release:null})).toMatchObject({contentsReady:false,packageReady:false})
 expect(await checkSubmissionContents(request,{...sources,observations:[{...observed,value:35}]}))
  .toMatchObject({contentsReady:false,fields:[{state:'MISMATCHED'},{state:'POST_SUBMISSION_REQUIRED'}]})
 await expect(checkSubmissionContents(request,{...sources,observations:[{...observed,attemptRef:'OLD'}]}))
  .rejects.toThrow('SUBMISSION_PREFLIGHT_SCOPE')
 await expect(checkSubmissionContents({...request,fields:request.fields.map(field=>
  ({...field,savedReadbackRequired:undefined as unknown as boolean}))},{...sources,observations:[]}))
  .rejects.toThrow('SUBMISSION_PREFLIGHT_SCOPE')
 expect(await checkSubmissionContents(request,sources)).toMatchObject({contentsReady:true,packageReady:true,
  fields:[{state:'MATCHED'},{state:'POST_SUBMISSION_REQUIRED'}]})
 const at='2026-11-18T10:00:00+08:00'
 const operation={enterpriseId:'ORG',grantId:'G',representativeId:'REP',objectRef:'LOT',actionAt:at,knownAt:at,assertCurrent}
 const grant={enterpriseId:'ORG',grantId:'G',requestKey:'GRANT-Q',expectedVersion:null,intent:'REGISTER' as const,decisionRef:'DEC'}
 const original={...grant,representativeId:'REP',projectId,decisionMakerId:'ISSUER',decisionAuthorityRef:'AUTH',
  objectRefs:['LOT'],effectiveAt:at,knownAt:at,expiresAt:'2026-11-18T11:00:00+08:00',assertCurrent}
 const represented=async(actions:string[])=>{
  const record=await prepareAuthorityGrantDecision(grant,{...original,actions})
  return checkRepresentedSubmission(request,{contents:sources,operation,authority:{versions:[{...record,versionId:'V1'}],assertCurrent}})
 }
 expect(await represented(['WITHDRAW'])).toMatchObject({contents:{contentsReady:true},authorizedContentsReady:false})
 const checked=await represented(['SUBMIT'])
 expect(checked).toMatchObject({authority:{state:'COVERED'},authorizedContentsReady:true})
 const channel={projectId,objectRef:'LOT',channelId:'PORTAL',attemptRef,openedAt:'2026-11-18T09:00:00+08:00',
  closesAt:at,includesClose:false,windowEvidenceRef:'WINDOW',prior:null,assertCurrent}
 expect(checkSubmissionStart(checked,channel).state).toBe('OUTSIDE_WINDOW')
 expect(()=>checkSubmissionStart(checked,{...channel,includesClose:'false' as unknown as boolean}))
  .toThrow('SUBMISSION_START_WINDOW')
 expect(checkSubmissionStart(checked,{...channel,includesClose:true}).state).toBe('READY')
 const originalScope={projectId,lotId:'LOT',subjectId:'ORG',channelId:'PORTAL',attemptRef:'OLD',requestDigest:'a'.repeat(64)}
 const unknown=recoverSubmissionAttempt(originalScope,{events:[],assertCurrent})
 expect(checkSubmissionStart(checked,{...channel,includesClose:true,prior:unknown}).state)
  .toBe('ORIGINAL_PENDING')
 const conflict=recoverSubmissionAttempt(originalScope,{combinedWithdrawalTarget:'EARLIER',assertCurrent,events:[
  {...originalScope,eventRef:'TERM',kind:'NOT_EXECUTED',assertCurrent},
  {...originalScope,eventRef:'SENT',kind:'DISPATCHED',actualObjectRef:'PACK',assertCurrent},
 ]})
 const pendingStart=checkSubmissionStart(checked,{...channel,includesClose:true,prior:conflict})
 expect(pendingStart.state).toBe('ORIGINAL_PENDING')
 await expect(prepareSubmissionRequest(pendingStart,'RETRY')).rejects.toThrow('SUBMISSION_REQUEST_NOT_READY')
 const terminated=recoverSubmissionAttempt(originalScope,{events:[{...originalScope,
  eventRef:'TERM',kind:'NOT_EXECUTED',assertCurrent}],assertCurrent})
 expect(checkSubmissionStart(checked,{...channel,includesClose:true,prior:terminated}).state).toBe('READY')
 expect(()=>checkSubmissionStart(checked,{...channel,channelId:'OTHER',prior:terminated})).toThrow('SUBMISSION_START_SCOPE')
 const start=checkSubmissionStart(checked,{...channel,includesClose:true,prior:terminated})
 const prepared=await prepareSubmissionRequest(start,'REQUEST')
 expect(prepared.record).toMatchObject({attemptRef,priorAttemptRef:'OLD',authorityVersionId:'V1',
  package:{packageId:'PKG',packageHash:pack.packageHash},fields:[{versionHash:version.versionHash},{versionHash:second.versionHash}]})
 expect((await prepareSubmissionRequest(start,'REQUEST')).requestDigest).toBe(prepared.requestDigest)
 expect((await prepareSubmissionRequest(start,'OTHER')).requestDigest).not.toBe(prepared.requestDigest)
 await expect(prepareSubmissionRequest(checkSubmissionStart(checked,{...channel,prior:unknown}),'REQUEST'))
  .rejects.toThrow('SUBMISSION_REQUEST_NOT_READY')
 const decision=await prepareAuthorityGrantDecision(grant,{...original,actions:['SUBMIT']})
 const representation={contents:sources,operation,authority:{versions:[{...decision,versionId:'V1'}],assertCurrent}}
 expect.soft(()=>checkSubmissionStart(checked,{...channel,closesAt:'2026-11-31T10:00:00+08:00'})).toThrow('SUBMISSION_START_WINDOW')
 for(const field of ['representativeId','objectRef','grantId','enterpriseId','actionAt','knownAt'] as const){
  const changed={...operation}
  const pending=checkRepresentedSubmission(request,{...representation,operation:changed})
  changed[field]='OTHER'
  await expect.soft(pending).rejects.toThrow('SUBMISSION_OPERATION_CHANGED')
 }
 const changed={...operation}
 const ready=await checkRepresentedSubmission(request,{...representation,operation:changed})
 const readyStart=checkSubmissionStart(ready,{...channel,includesClose:true})
 changed.representativeId='OTHER'
 await expect.soft(prepareSubmissionRequest(readyStart,'REQUEST')).rejects.toThrow('SUBMISSION_OPERATION_CHANGED')
 const targetScope={...originalScope,attemptRef:'WITHDRAW_TARGET'}
 const target=recoverSubmissionAttempt(targetScope,{events:[{...targetScope,kind:'DISPATCHED',actualObjectRef:'OLD_PACKAGE',
  eventRef:'OLD_DISPATCH',assertCurrent}],assertCurrent})
 const withdrawalGrant=await prepareAuthorityGrantDecision(grant,{...original,actions:['WITHDRAW']})
 const combinedWithdrawal={target,ruleRef:'COMBINED_RULE',allowed:true,grantId:'G',knownAt:at,
  authority:{versions:[{...withdrawalGrant,versionId:'W1'}],assertCurrent},assertCurrent}
 const combinedChannel={...channel,includesClose:true,prior:terminated,combinedWithdrawal}
 const combined=await prepareSubmissionRequest(checkSubmissionStart(checked,combinedChannel),'REQUEST')
 expect(combined.record).toMatchObject({combinedWithdrawalTarget:'WITHDRAW_TARGET',priorAttemptRef:'OLD',
  withdrawalEvidenceRef:'OLD_DISPATCH',withdrawalAuthorityVersionId:'W1',withdrawalRuleRef:'COMBINED_RULE'})
 expect(combined.requestDigest).not.toBe(prepared.requestDigest)
 await verifyPreparedRequestReadback(combined)
 const changedWindow={...combinedChannel}
 const preflight=checkSubmissionStart(checked,changedWindow)
 const sealing=prepareSubmissionRequest(preflight,'WINDOW-CHANGE')
 changedWindow.includesClose=false
 await expect.soft(sealing).rejects.toThrow('SUBMISSION_START_CHANGED')
 combinedWithdrawal.allowed=false
 expect.soft(combined.assertCurrent).toThrow('SUBMISSION_START_CHANGED')
 combinedWithdrawal.allowed=true
 combinedWithdrawal.ruleRef='OTHER'
 expect.soft(combined.assertCurrent).toThrow('SUBMISSION_START_CHANGED')
 combinedWithdrawal.ruleRef='COMBINED_RULE'
 pack.deliverable=false
 expect.soft(combined.assertCurrent).toThrow('SUBMISSION_CONTENTS_CHANGED')
 pack.deliverable=true
 observed.value=17
 expect.soft(combined.assertCurrent).toThrow('SUBMISSION_CONTENTS_CHANGED')
 observed.value=16
 combined.assertCurrent()
 expect(checkSubmissionStart(checked,{...combinedChannel,combinedWithdrawal:{...combinedWithdrawal,authority:representation.authority}})
  .state).toBe('NOT_READY')
 expect(()=>checkSubmissionStart(checked,{...combinedChannel,combinedWithdrawal:{...combinedWithdrawal,target:terminated}}))
  .toThrow('SUBMISSION_COMBINED_WITHDRAWAL_SCOPE')
 const prior=terminated, selectedProject=projectId
 const hasWithdrawalEvidence=false
 const readSubmissionPreparation=vi.fn(async()=>({contents:{...request,projectId:selectedProject},representation,
  channel:{...channel,includesClose:true,prior,...(hasWithdrawalEvidence?{combinedWithdrawal}:{})}}))
 const submitAction=vi.fn(async()=>({receiptRef:'SUBMITTED'}))
 const runtime={resolveView:()=>undefined,generation:1,isLoaded:true,destroyed:false}
 const page=createContentSubmissionScriptHost(runtime,{projectId,scenarioId:'S',assertCurrent},{readSubmissionPreparation,submitAction})
 const change=vi.spyOn(operation,'assertCurrent').mockImplementationOnce(()=>{
  queueMicrotask(()=>{operation.representativeId='OTHER'})
 })
 await expect(page.invoke('content.submission.submitRequest',
  {attemptRef,requestKey:'STALE',combinedWithdrawalTarget:null},new AbortController().signal))
  .rejects.toThrow('SUBMISSION_OPERATION_CHANGED')
 expect(submitAction).not.toHaveBeenCalled()
 change.mockRestore()
 operation.representativeId='REP'
 const signal=new AbortController().signal
 const switched={attemptRef,requestKey:'OLD',combinedWithdrawalTarget:null}
 const stale=page.invoke('content.submission.submitRequest',switched,signal)
 switched.requestKey='OTHER'
 await expect.soft(stale).rejects.toThrow('SUBMISSION_PAGE_STALE')
 expect.soft(submitAction).not.toHaveBeenCalled()
 await expect(page.invoke('content.submission.submitRequest',
  {attemptRef,requestKey:'REQUEST',combinedWithdrawalTarget:null},signal))
  .resolves.toMatchObject({state:'SUBMITTED',receipt:{receiptRef:'SUBMITTED'}})
 expect.soft(submitAction).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({operationId:'51',requestKey:'REQUEST'}),signal)
 submitAction.mockClear()
 submitAction.mockImplementationOnce(async()=>{runtime.generation++;return {receiptRef:'LATE'}})
 await expect(page.invoke('content.submission.submitRequest',{attemptRef,requestKey:'LATE'},signal))
  .rejects.toThrow('SUBMISSION_PAGE_STALE')
 expect(submitAction).toHaveBeenCalledOnce()
 readSubmissionPreparation.mockClear()
 const query={plannedAttemptRef:attemptRef,plannedRequestKey:'REQUEST',plannedWithdrawalTarget:undefined as string|undefined}
 expect(query.plannedAttemptRef).toBe(attemptRef)
})
