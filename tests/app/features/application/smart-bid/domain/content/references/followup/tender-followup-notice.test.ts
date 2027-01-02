import {expect,it,vi} from 'vitest'
import {readFile} from 'node:fs/promises'
import {DataSet} from '@spark-appworks/spark-data'
import {readRegisteredTenderFollowupNotices,tenderFollowupNoticeView} from '@/views/features/application/smart-bid/followup/tender-followup-notice-reader'
import {createTenderFollowupScriptHost} from '@/views/features/application/smart-bid/followup/tender-followup-script-host'
import {readTenderAddendum,tenderAddendumScenarioView} from '@/views/features/application/smart-bid/followup/tender-addendum-reader'
import {readTenderChangeChapterPins,tenderChangeChapterScenarioViews} from '@/views/features/application/smart-bid/followup/tender-change-chapter-reader'
import {prepareOperationStepRework} from '@/views/features/application/smart-bid/domain/operation/rework/operation-step-rework'
import {submissionObligationScenarioView} from '@/views/features/application/smart-bid/followup/submission-obligation-reader'
import {bidProjectScopeScenarioViews} from '@/views/features/application/smart-bid/collaboration/handoff/bid-project-scope-reader'
import {hashRevisionSnapshot} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {SNAPSHOT_HASH_CONTRACT} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-index'

import {reconcileDeadlineDelivery} from '@/views/features/application/smart-bid/authoring/model/review/deadline/content-deadline-reconciliation'
import {pairOriginalChannelReceipt} from '@/views/features/application/smart-bid/domain/content/review/submission/channel-receipt-pairing'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'
import {mergeTenderFollowupNoticeReads,prepareTenderFollowupNotice,projectTenderFollowupNotices} from '@/views/features/application/smart-bid/domain/content/references/followup/tender-followup-notice'
import {checkTenderFollowupResponseScope} from '@/views/features/application/smart-bid/domain/content/references/followup/tender-followup-response-scope'
import {linkTenderOutcomeFollowup,projectTenderOutcome} from '@/views/features/application/smart-bid/domain/content/review/submission/tender-outcome-evidence'



it('reads the original addendum locations for the current project, lot and round',async()=>{
 const scope={projectId:'P',lotId:'L',roundId:'R',subjectId:'ORG',stageId:'FOLLOW-UP'}
 const row={projectId:'P',lotId:'L',roundId:'R',id:'A',issuerRef:'ISSUER',publicationRef:'PUBLICATION',
  applicableScopeRef:'LOT-L',effectiveAt:'2026-11-18T08:00:00+08:00',changes:[
   {id:'ITEM',kind:'REPLACED',subjectRef:'REQUIREMENT',requirementLineageId:'CLAUSE',
    previousRequirementVersion:'V1',currentRequirementVersion:'V2',deliveryObligationId:'OBLIGATION',
    previousSource:{documentVersionId:'V1',locator:'5.2'},currentSource:{documentVersionId:'V2',locator:'1.3'}},
  ]}
 const manifest={hashContract:SNAPSHOT_HASH_CONTRACT,projectId:'P',stageRef:'STAGE',baselineId:'OLD',
  nodes:[{nodeId:'CHAPTER',nodeHash:'a'.repeat(64)}],requirementPins:[{chapterId:'CHAPTER',lineageId:'CLAUSE',version:'V1'}],
  templateRefs:[],responseAssignments:[],responses:[],qualificationReviews:[],sensitiveRefs:[]}
 const snapshotHash=await hashRevisionSnapshot(manifest)
 const rows={
  ContentRevision:{projectId:'P',id:'ORIGINAL',status:'ADOPTED',stageRef:'STAGE',baselineId:'OLD',templateRefs:[],snapshotHash},
  RevisionSnapshot:{projectId:'P',id:'S1',snapshotHash,manifest},
  Baseline:{projectId:'P',id:'OLD',stageRef:'STAGE',factVersions:[],requirementVersions:[{lineageId:'CLAUSE',version:'V1'}],tenderRecords:[]},
  SubmissionObligation:{projectId:'P',id:'O',baselineId:'OLD',obligationRef:'O',sourceRef:'FORM-V1',
   kind:'INDEPENDENT',required:true,allowedDisclosureRefs:['PUBLIC']},
  GenerationRun:{projectId:'P',id:'CALLS',basisRevisionId:'ORIGINAL',runId:'RUN',attemptRef:'ATTEMPT',requestKey:'REQUEST',
   targetDigest:'a'.repeat(64),configurationLockHash:'b'.repeat(64),inputRef:'INPUT',returnRef:'RESULT',
   calls:[{callRef:'USED',ownerRef:'OWNER',effect:'COMPUTE' as const,state:'COMPLETE' as const,inputRef:'INPUT',returnRef:'RESULT'}],
   findings:[{cause:'INPUT' as const,callRef:'USED',evidenceRef:'ITEM',affectedRefs:['RESULT']}],priorResults:[],actualRequirementReads:[
   {lineageId:'CLAUSE',version:'V1',callRef:'USED',resultRef:'RESULT',fieldPath:'requirements.qualification'},
   {lineageId:'CLAUSE',version:'V2',callRef:'OTHER',resultRef:'RESULT',fieldPath:'requirements.qualification'},
  ],changeDispositions:[
   {addendumId:'A',changeId:'ITEM',resultRef:'RESULT',decisionRef:'DECISION',ownerRef:'OWNER',reason:'替换资格条件',decision:'REDO'},
   {addendumId:'OTHER',changeId:'ITEM',resultRef:'RESULT',decisionRef:'OTHER-DECISION',ownerRef:'OWNER',reason:'原轮次已核',decision:'REUSE'},
  ]},
 }
 const chapterViews=tenderChangeChapterScenarioViews({ContentRevision:'id',RevisionSnapshot:'id'})
 const baselineViews=bidProjectScopeScenarioViews({ContentProject:'id',ContentRevision:'id',Baseline:'id'}).Baseline
 const views={...chapterViews,Baseline:baselineViews,SubmissionObligation:{originalBaselineObligations:submissionObligationScenarioView('id')}}
 const contextTables=Object.fromEntries(Object.entries(rows).filter(([model])=>model!=='GenerationRun').map(([model,record])=>[model,{
  modelBinding:{modelName:model,modelId:model},columns:Object.keys(record).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...views[model as keyof typeof views]},
 }]))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{...contextTables,TenderAddendum:{
  modelBinding:{modelName:'TenderAddendum',modelId:'M'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalTenderAddendum:tenderAddendumScenarioView('id')},
 }}})
 try{
  const view=ds.getView('TenderAddendum','originalTenderAddendum')
  if(!view)throw Error('TEST_ADDENDUM_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'TenderAddendum'})
  const roundId='R'
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:'addendum',readScope:()=> 'addendum',snapshot:table.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...row,roundId,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
  })})
  const revisionViews={ContentRevision:'originalImpactRevision',RevisionSnapshot:'originalImpactSnapshot',Baseline:'previousFrozenBaseline',
   SubmissionObligation:'originalBaselineObligations'}
 let pauseObligations:Promise<void>|undefined
  for(const model of Object.keys(revisionViews) as Array<keyof typeof revisionViews>){
   const source=ds.getView(model,revisionViews[model])
   if(!source)throw Error('TEST_REFERENCE_VIEW_REQUIRED')
   const queryTable=new DataSpaceQueryTable({scenarioId:'S',metaName:model})
   source.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>{
    if(model==='SubmissionObligation'&&pauseObligations){
     const pending=pauseObligations
     pauseObligations=undefined
     await pending
    }
    return new DataSpaceQueryContext({
     identity:queryTable.identity,scope:model,readScope:()=>model,snapshot:queryTable.applyResult({Result:{primaryKeyField:'id',
      data:{Count:1,Items:[{...rows[model],lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
    })
   }})
  }
  const runtime={generation:1,isLoaded:true,destroyed:false,resolveView:(key:string)=>{
   const [scenario,model,name]=key.split('@')
   return scenario==='S'&&model&&name?ds.getView(model,name):undefined
  }}
  const receiptScope={projectId:'P',lotId:'L',subjectId:'ORG',channelId:'PORTAL'}
  const receiptIdentity={...receiptScope,operationRef:'SEND',objectRef:'PKG'}
  const knownAt=row.effectiveAt
  const received=pairOriginalChannelReceipt(receiptScope,[{...receiptIdentity,eventRef:'REC',sourceRef:'PORTAL',
   kind:'RECEIVED',eventAt:knownAt,knownAt}],[{...receiptIdentity,attemptRef:'OUTBOUND'}])
  const assertCurrent=()=>{}
  const deadline={...reconcileDeadlineDelivery({roundId:'R',cutoffAt:knownAt,knownAt,obligationIds:['OBLIGATION']},
   {scope:receiptScope,receipts:[received],decisions:[{eventRef:'REC',obligationId:'OBLIGATION',attemptRef:'OUTBOUND',
    kind:'RECEIVED',knownAt,effectiveAt:knownAt,ruleRef:'RULE',assertCurrent}],assertCurrent},
   {contents:{projectId:'P',requiredMembers:[{obligationId:'OBLIGATION',position:'技术册'}],links:[],
    requiredFields:[{obligationId:'OBLIGATION',assignmentId:'FORM',fieldId:'PRICE'}],assertCurrent},proofs:{packages:[],batches:[]}}),
   stageId:scope.stageId}
  const readDeadline=vi.fn(async()=>deadline)
  const page=createTenderFollowupScriptHost(runtime,{scenarioId:'S',projectId:'P',assertCurrent},{selection:scope,readDeadline})
  const signal=new AbortController().signal
  let release=()=>{}
  pauseObligations=new Promise<void>(resolve=>{release=resolve})
  const original=page.invoke('tender.followup.readBaselineObligations',{baselineId:'OLD'},signal).catch((error:unknown)=>error)
  const obligationsView=ds.getView('SubmissionObligation','originalBaselineObligations')!
  try{
   await vi.waitFor(()=>expect(pauseObligations).toBeUndefined())
   await expect(page.invoke('tender.followup.readBaselineObligations',{baselineId:'OTHER'},signal))
    .rejects.toThrow('BID_SUBMISSION_OBLIGATION_SCOPE')
   expect(obligationsView.queryContext['baselineId']).toBe('OLD')
   await obligationsView.refresh()
   release()
   expect(await original).toEqual(expect.objectContaining({message:'BID_SUBMISSION_OBLIGATION_SCOPE'}))
  }finally{release()}
  const obligations=await page.invoke('tender.followup.readBaselineObligations',{baselineId:'OLD'},signal)
  expect(obligations).toMatchObject({baselineId:'OLD',obligations:[{obligationRef:'O',sourceRef:'FORM-V1',kind:'INDEPENDENT'}]})
  obligationsView.filterExpression={field:'id',operator:'eq',value:'1'}
  expect(obligations.assertCurrent).toThrow('BID_SUBMISSION_OBLIGATION_SCOPE')
  await expect(page.invoke('tender.followup.readBaselineObligations',{baselineId:'OLD'},signal))
   .rejects.toThrow('BID_SUBMISSION_OBLIGATION_SCOPE')
  obligationsView.filterExpression=undefined
  await expect(page.invoke('tender.followup.readBaselineObligations',{baselineId:'OTHER'},signal))
   .rejects.toThrow('BID_SUBMISSION_OBLIGATION_SCOPE')
  const attempts=[{...rows.GenerationRun}]
  const listed=await page.invoke('tender.followup.readOriginalAttempts',{revisionId:'ORIGINAL',attempts},signal)
  expect(listed).toMatchObject({basisRevisionId:'ORIGINAL',items:[{runId:'RUN',attemptRef:'ATTEMPT',requestKey:'REQUEST'}]})
  await expect(page.invoke('tender.followup.readOriginalAttempts',{revisionId:'ORIGINAL',attempts:[...attempts,...attempts]},signal))
   .rejects.toThrow('TENDER_CHANGE_ATTEMPT_SCOPE')
  const history=await page.invoke('tender.followup.traceOriginalAttempts',{revisionId:'ORIGINAL',addendumId:'A',attempts},signal)
  expect(history).toMatchObject({state:'HISTORY_TRACED',items:[{attemptRef:'ATTEMPT',requestKey:'REQUEST',impacts:[{
   references:[{callRef:'USED'}],results:[{resultRef:'RESULT',disposition:{decision:'REDO'}}],
  }]}]})
  history.assertCurrent()
  expect(history).toMatchObject({items:[{operationAttempt:{projectId:'P',runId:'RUN',attemptRef:'ATTEMPT',
   requestKey:'REQUEST',targetDigest:'a'.repeat(64),configurationLockHash:'b'.repeat(64)}}]})
  if(!('state' in history)||history.state!=='HISTORY_TRACED')throw Error('TEST_ATTEMPT_TRACE_REQUIRED')
  const operationAttempt=history.items[0]?.operationAttempt
  if(!operationAttempt)throw Error('TEST_FROZEN_IDENTITY_REQUIRED')
  const rework=prepareOperationStepRework({...operationAttempt,reason:'按正式修改退回取材',
   inputRef:rows.GenerationRun.inputRef,returnRef:rows.GenerationRun.returnRef,
   calls:rows.GenerationRun.calls.map(call=>({...call,assertCurrent:history.assertCurrent})),
   findings:rows.GenerationRun.findings.map(finding=>({...finding,assertCurrent:history.assertCurrent})),
   priorResults:[],assertCurrent:history.assertCurrent})
  expect(rework).toMatchObject({projectId:'P',runId:'RUN',attemptRef:'ATTEMPT',
   firstCallRef:'USED',handoffs:[{destination:'03',affectedRefs:['RESULT']}]})
  const missingFrozen={...rows.GenerationRun,configurationLockHash:undefined}
  expect(await page.invoke('tender.followup.traceOriginalAttempts',{revisionId:'ORIGINAL',addendumId:'A',attempts:[missingFrozen]},signal))
   .toMatchObject({items:[{operationAttempt:null,impacts:[{references:[{callRef:'USED'}]}]}]})
  const dispositions=rows.GenerationRun.changeDispositions
  dispositions.push({...dispositions[0]!,decisionRef:'CONFLICT',decision:'REUSE'})
  expect(await page.invoke('tender.followup.traceOriginalAttempts',{revisionId:'ORIGINAL',addendumId:'A',attempts:[rows.GenerationRun]},signal))
   .toMatchObject({state:'HISTORY_TRACED',items:[{impacts:[{results:[{resultRef:'RESULT',disposition:null,conflictingDecisionRefs:['DECISION','CONFLICT']}]}]}]})
  dispositions.pop()
  const withoutDispositions={...rows.GenerationRun,changeDispositions:undefined}
  expect(await page.invoke('tender.followup.traceOriginalAttempts',{revisionId:'ORIGINAL',addendumId:'A',attempts:[withoutDispositions]},signal))
   .toMatchObject({state:'HISTORY_TRACED',items:[{attemptRef:'ATTEMPT',requestKey:'REQUEST',impacts:[{
    references:[{callRef:'USED'}],results:[{resultRef:'RESULT',disposition:null,conflictingDecisionRefs:[]}],
   }]}]})
  const withoutReads={...rows.GenerationRun,actualRequirementReads:undefined}
  expect(await page.invoke('tender.followup.traceOriginalAttempts',{revisionId:'ORIGINAL',addendumId:'A',attempts:[withoutReads]},signal))
   .toMatchObject({state:'HISTORY_TRACED',items:[{attemptRef:'ATTEMPT',requestKey:'REQUEST',impacts:null}]})
  await expect(page.invoke('tender.followup.readOriginalAttempts',{revisionId:'ORIGINAL',attempts:[{},rows.GenerationRun]},signal))
   .rejects.toThrow('TENDER_CHANGE_ATTEMPT_SCOPE')
  const result=await page.invoke('tender.followup.readAddendum',{addendumId:'A'},signal)
  expect(view.queryContext).toMatchObject({projectId:'P',lotId:'L',roundId:'R',id:'A'})
  expect(result).toMatchObject({state:'REGISTERED',items:[{
   requirementLineageId:'CLAUSE',previous:{documentVersionId:'V1',locator:'5.2'},current:{documentVersionId:'V2',locator:'1.3'},
  }]})
  const impactQuery={revisionId:'ORIGINAL',previousFrozenBaselineId:'OLD',addendumId:'A',
   runId:'RUN',attemptRef:'ATTEMPT',requestKey:'REQUEST'}
  expect(impactQuery.addendumId).toBe('A')
  readDeadline.mockClear()
  const refresh=vi.spyOn(view,'requestRefresh')
  for(const invalid of ['2026-02-30T08:00:00+08:00','2026-11-18T08:00:00']){
   refresh.mockClear()
   await expect.soft(page.invoke('tender.followup.traceOutboundBatches',{knownAt:invalid,addendumId:'A'},signal))
    .rejects.toThrow('TENDER_FOLLOWUP_PAGE_REQUEST')
   expect.soft(refresh).not.toHaveBeenCalled()
   row.effectiveAt=invalid
   await expect.soft(page.invoke('tender.followup.readAddendum',{addendumId:'A'},signal)).rejects.toThrow('TENDER_ADDENDUM_EVIDENCE')
  }
  expect.soft(readDeadline).not.toHaveBeenCalled()
  row.effectiveAt=knownAt
  for(const field of ['knownAt','cutoffAt'] as const){
   readDeadline.mockResolvedValueOnce({...deadline,[field]:'2026-02-30T00:00:00Z'})
   await expect(page.invoke('tender.followup.traceOutboundBatches',{knownAt,addendumId:'A'},signal))
    .rejects.toThrow('TENDER_FOLLOWUP_DEADLINE_SCOPE')
  }
  readDeadline.mockResolvedValueOnce({...deadline,stageId:'OTHER-STAGE'})
  await expect(page.invoke('tender.followup.traceOutboundBatches',{knownAt,addendumId:'A'},signal))
   .rejects.toThrow('TENDER_FOLLOWUP_DEADLINE_SCOPE')
  row.effectiveAt='2024-02-29T00:01:00+08:00'
  await expect(page.invoke('tender.followup.readAddendum',{addendumId:'A'},signal)).resolves.toMatchObject({effectiveAt:row.effectiveAt})
}finally{ds.destroy()}
})

it('retains a formal notice and deadline while the historical package and scope are still pending',async()=>{
 const scope={projectId:'P',lotId:'L',roundId:'R',subjectId:'ORG',stageId:'FOLLOW-UP'}
 const line={...scope,noticeId:'NOTICE',documentVersionId:'DOC-V1',sourceRef:'INBOX',issuerRef:'ISSUER',channelId:'PORTAL',
  kind:'REPRICE_INVITATION' as const,change:'INITIAL' as const,previousNoticeRef:null,originalObjectRef:null,permittedScopeRef:null,
  issuedAt:'2026-11-18T10:00:00+08:00',knownAt:'2026-11-18T11:00:00+08:00',replyDueAt:'2026-11-18T12:00:00+08:00',
  assertCurrent:()=>{}}
 await expect.soft(prepareTenderFollowupNotice(scope,{...line,replyDueAt:'2027-02-30T11:00:00Z'}))
  .rejects.toThrow('TENDER_FOLLOWUP_TIME')
 const changed={...line}
 const preparing=prepareTenderFollowupNotice(scope,changed)
 changed.documentVersionId='DOC-V2'
 await expect.soft(preparing).rejects.toThrow('TENDER_FOLLOWUP_SCOPE')
 const original=await prepareTenderFollowupNotice(scope,line)
 expect(original).toMatchObject({objectState:'PENDING_PAIR',scopeState:'PENDING_SCOPE',record:{replyDueAt:line.replyDueAt}})
 expect((await prepareTenderFollowupNotice(scope,line)).digest).toBe(original.digest)
 await expect(prepareTenderFollowupNotice(scope,{...line,roundId:'OTHER'})).rejects.toThrow('TENDER_FOLLOWUP_SCOPE')
 await expect(prepareTenderFollowupNotice(scope,{...line,change:'CORRECTION'})).rejects.toThrow('TENDER_FOLLOWUP_SCOPE')
 const correction=await prepareTenderFollowupNotice(scope,{...line,noticeId:'NEW',documentVersionId:'DOC-V2',
  change:'CORRECTION',previousNoticeRef:'NOTICE'})
 expect(correction.record.previousNoticeRef).toBe('NOTICE')
 expect(correction.digest).not.toBe(original.digest)
 const later={...line,sourceRef:'PORTAL-RECORD',knownAt:'2026-11-18T11:30:00+08:00'}
 const same=await mergeTenderFollowupNoticeReads(scope,[line,later])
 expect(same.eventDigest).toBe((await mergeTenderFollowupNoticeReads(scope,[later])).eventDigest)
 expect(same.origins).toEqual([{sourceRef:line.sourceRef,knownAt:line.knownAt},{sourceRef:later.sourceRef,knownAt:later.knownAt}])
 await expect(mergeTenderFollowupNoticeReads(scope,[line,{...later,replyDueAt:null}])).rejects.toThrow('TENDER_FOLLOWUP_SOURCE_CONFLICT')
 const corrected=await mergeTenderFollowupNoticeReads(scope,[{...later,noticeId:'NEW',documentVersionId:'DOC-V2',
  change:'CORRECTION',previousNoticeRef:'NOTICE',permittedScopeRef:'SCOPE-2',replyDueAt:'2026-11-18T14:00:00+08:00'}])
 const timeline={notices:[same,corrected],assertCurrent:line.assertCurrent}
 expect(projectTenderFollowupNotices(scope,{...timeline,knownAt:line.knownAt}).items).toMatchObject([{state:'ACTIVE'}])
 expect(projectTenderFollowupNotices(scope,{...timeline,knownAt:later.knownAt}).items).toMatchObject([
  {state:'SUPERSEDED',event:{noticeId:'NOTICE'}},{state:'ACTIVE',event:{noticeId:'NEW',replyDueAt:'2026-11-18T14:00:00+08:00'}},
 ])
 const actual=projectTenderFollowupNotices(scope,{...timeline,knownAt:later.knownAt})
 const request={noticeId:'NEW',action:'EXPLAIN' as const,targetRefs:['CLAUSE']}
 const proof={noticeId:'NEW',eventDigest:corrected.eventDigest,permittedScopeRef:'SCOPE-2',ruleRef:'RULE',
  allowed:[{action:'EXPLAIN' as const,targetRefs:['CLAUSE']}],assertCurrent:line.assertCurrent}
 const permitted=checkTenderFollowupResponseScope(actual,request,proof)
 expect(permitted.state).toBe('ALLOWED')
 proof.allowed.splice(0)
 expect.soft(permitted.assertCurrent).toThrow('TENDER_FOLLOWUP_RESPONSE_SCOPE')
 proof.allowed.push({action:'EXPLAIN',targetRefs:['CLAUSE']})
 request.targetRefs[0]='PRICE'
 expect.soft(permitted.assertCurrent).toThrow('TENDER_FOLLOWUP_RESPONSE_SCOPE')
 request.targetRefs[0]='CLAUSE'
 const modified={...timeline,knownAt:later.knownAt,notices:[same,corrected]}
 const projected=projectTenderFollowupNotices(scope,modified)
 modified.notices.pop()
 expect.soft(projected.assertCurrent).toThrow('TENDER_FOLLOWUP_SCOPE')
 expect(checkTenderFollowupResponseScope(actual,{...request,action:'REPRICE'},proof).state).toBe('OUTSIDE_SCOPE')
 expect(checkTenderFollowupResponseScope(actual,{...request,noticeId:'NOTICE'},proof).state).toBe('NOTICE_REQUIRED')
 expect(()=>checkTenderFollowupResponseScope(actual,request,{...proof,eventDigest:same.eventDigest}))
  .toThrow('TENDER_FOLLOWUP_RESPONSE_SCOPE')
 const outcome=projectTenderOutcome(scope,{knownAt:later.knownAt,officialEvents:[{...scope,eventRef:'RESULT',
  issuerRef:'ISSUER',documentVersionId:'OUTCOME-V1',eventAt:later.knownAt,knownAt:later.knownAt,
  supersedesRef:null,kind:'AWARDED',assertCurrent:line.assertCurrent}],assertCurrent:line.assertCurrent})
 const link={outcomeEventRef:'RESULT',noticeId:'NOTICE',noticeDigest:same.eventDigest,linkRef:'FORMAL-LINK',assertCurrent:line.assertCurrent}
 expect(linkTenderOutcomeFollowup(outcome,actual,link)).toMatchObject({state:'LINKED',noticeVersionId:'DOC-V1'})
 expect(linkTenderOutcomeFollowup(outcome,actual,{...link,noticeId:'UNSEEN'}).state).toBe('PENDING_LINK')
 expect(()=>linkTenderOutcomeFollowup(outcome,actual,{...link,noticeDigest:corrected.eventDigest})).toThrow('TENDER_OUTCOME_FOLLOWUP_SCOPE')
 const {assertCurrent,...record}=line
 const row={...record,id:'1',originalObjectRef:'PKG'}
 const future={...row,id:'2',knownAt:later.knownAt,sourceRef:later.sourceRef,documentVersionId:'OTHER'}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{TenderFollowup:{
  modelBinding:{modelName:'TenderFollowup',modelId:'M'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},officialNotices:tenderFollowupNoticeView('id')},
 }}})
 try{
  const view=ds.getView('TenderFollowup','officialNotices')
  if(!view)throw Error('TEST_FOLLOWUP_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'TenderFollowup'})
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:'notices',readScope:()=> 'notices',snapshot:table.applyResult({Result:{primaryKeyField:'id',
    data:{Count:2,Items:[row,future].map(item=>({...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}))}}}),
  })})
  const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>key==='S@TenderFollowup@officialNotices'?view:undefined},assertCurrent}
  const refresh=vi.spyOn(view,'requestRefresh')
  await expect.soft(readRegisteredTenderFollowupNotices(host,scope,'2026-02-30T11:00:00Z')).rejects.toThrow('TENDER_FOLLOWUP_READ_TIME')
  expect.soft(refresh).not.toHaveBeenCalled()
  const earlier=await readRegisteredTenderFollowupNotices(host,scope,line.knownAt)
  expect(earlier.items).toMatchObject([{event:{noticeId:'NOTICE',replyDueAt:line.replyDueAt},origins:[{sourceRef:line.sourceRef}]}])
  expect(view.queryContext).toMatchObject(scope)
  const excluded=view.rows.find(entry=>entry['id']==='2')
  if(!excluded)throw Error('TEST_FUTURE_NOTICE_REQUIRED')
  excluded['knownAt']=line.knownAt
  expect.soft(earlier.assertCurrent).toThrow()
  excluded['knownAt']=later.knownAt
  const receiptScope={projectId:'P',lotId:'L',subjectId:'ORG',channelId:'PORTAL'}
  const receiptIdentity={...receiptScope,operationRef:'OP',objectRef:'PKG'}
  const receipt=pairOriginalChannelReceipt(receiptScope,[{...receiptIdentity,eventRef:'REC',sourceRef:'PORTAL',kind:'RECEIVED',
   eventAt:line.knownAt,knownAt:line.knownAt}],[{...receiptIdentity,attemptRef:'SEND'}])
  const packageHash='a'.repeat(64)
  const delivery={...reconcileDeadlineDelivery({roundId:'R',cutoffAt:line.knownAt,knownAt:line.knownAt,obligationIds:['O']},
   {scope:receiptScope,receipts:[receipt],decisions:[{eventRef:'REC',obligationId:'O',attemptRef:'SEND',kind:'RECEIVED',
    knownAt:line.knownAt,effectiveAt:line.knownAt,ruleRef:'RULE',assertCurrent}],assertCurrent},
   {contents:{projectId:'P',requiredMembers:[{obligationId:'O',position:'册'}],links:[
    {obligationId:'O',position:'册',attemptRef:'SEND',packageId:'PKG',packageHash,assertCurrent}],requiredFields:[],assertCurrent},
   proofs:{packages:[{projectId:'P',packageId:'PKG',packageHash,membershipMatches:false,members:[],assertCurrent}],batches:[]}}),
   stageId:scope.stageId}
  const readDeadline=vi.fn(async()=>delivery)
  const page=createTenderFollowupScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{selection:scope,readDeadline})
  const signal=new AbortController().signal
  const params={knownAt:line.knownAt}
  const read=()=>page.invoke('tender.followup.readNotices',params,signal)
  const pending=read()
  params.knownAt=later.knownAt
  await expect.soft(pending).rejects.toThrow('TENDER_FOLLOWUP_PAGE_STALE')
  expect.soft(readDeadline).not.toHaveBeenCalled()
  params.knownAt=line.knownAt
  const result=await read()
  expect(result).toMatchObject({items:[{event:{noticeId:'NOTICE'}}]})
  expect(readDeadline).toHaveBeenCalledWith({...scope,knownAt:line.knownAt},signal)
  readDeadline.mockResolvedValueOnce({...delivery,stageId:'OTHER-STAGE'})
  await expect(read()).resolves.toMatchObject({packageEvidence:'UNVERIFIED'})
  view.filterExpression={field:'id',operator:'eq',value:'1'}
  expect.soft(result.assertCurrent).toThrow()
  await expect.soft(read()).rejects.toThrow('TENDER_FOLLOWUP_VIEW_REQUIRED')
  view.filterExpression=undefined

}finally{ds.destroy()}
})

it('sends the original revision and baseline pins when tracing chapter references',async()=>{
 const parsed:unknown=JSON.parse(await readFile('src/views/features/application/smart-bid/followup/page09/rule.json','utf8'))
 if(!Array.isArray(parsed))throw Error('PAGE09_RULE_REQUIRED')
 const commands=parsed.flatMap(section=>{
  if(!section||typeof section!=='object'||!('children' in section)||!Array.isArray(section.children))return []
  return section.children
 })
 const button=commands.find(child=>child&&typeof child==='object'&&'props' in child
  &&child.props&&typeof child.props==='object'&&'command' in child.props
  &&child.props.command==='tender.followup.traceChapterPins')
 const input=button&&typeof button==='object'&&'props' in button&&button.props&&typeof button.props==='object'
  &&'input' in button.props?button.props.input:undefined
 expect(input).toEqual({
  revisionId:{$route:'revisionId'},previousId:{$route:'previousId'},
  currentId:{$route:'currentId'},addendumId:{$route:'addendumId'},
 })
 const runtime={resolveView:()=>undefined,generation:1,isLoaded:true,destroyed:false}
 const page=createTenderFollowupScriptHost(runtime,{scenarioId:'S',projectId:'P',assertCurrent:()=>{}},{
  selection:{lotId:'L',roundId:'R',stageId:'FOLLOW-UP',subjectId:'ORG'},
 })
 const signal=new AbortController().signal
 await expect(page.invoke('tender.followup.traceChapterPins',{addendumId:'A',chapterRefs:[]},signal))
  .rejects.toThrow('TENDER_FOLLOWUP_PAGE_REQUEST')
 await expect(page.invoke('tender.followup.traceChapterPins',{
  revisionId:'REV',previousId:'OLD',currentId:'NEW',addendumId:'A',
 },signal)).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
})

it('reads a second original addendum without keeping the previous addendum identity',async()=>{
 const first={projectId:'P',lotId:'L',roundId:'R',id:'A',issuerRef:'ISSUER',publicationRef:'PUBLICATION',
  applicableScopeRef:'LOT-L',effectiveAt:'2026-11-18T08:00:00+08:00',changes:[
   {id:'ITEM',kind:'REPLACED',subjectRef:'REQUIREMENT',requirementLineageId:'CLAUSE',
    previousRequirementVersion:'V1',currentRequirementVersion:'V2',
    previousSource:{documentVersionId:'V1',locator:'5.2'},currentSource:{documentVersionId:'V2',locator:'1.3'}},
  ]}
 const second={...first,id:'B',publicationRef:'PUBLICATION-2'}
 const catalog=[first,second]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{TenderAddendum:{
  modelBinding:{modelName:'TenderAddendum',modelId:'M'},columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalTenderAddendum:tenderAddendumScenarioView('id')},
 }}})
 const view=ds.getView('TenderAddendum','originalTenderAddendum')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'TenderAddendum'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['id'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'addendum',readScope:()=>'addendum',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={scenarioId:'S',runtime:{resolveView:(key:string)=>key==='S@TenderAddendum@originalTenderAddendum'?view:undefined},
  assertCurrent:()=>{}}
 try{
  const opened=await readTenderAddendum(host,{projectId:'P',lotId:'L',roundId:'R',id:'A'})
  opened.assertCurrent()
  const next=await readTenderAddendum(host,{projectId:'P',lotId:'L',roundId:'R',id:'B'})
  expect(view.queryContext).toMatchObject({projectId:'P',lotId:'L',roundId:'R',id:'B'})
  expect(next).toMatchObject({state:'REGISTERED',id:'B',publicationRef:'PUBLICATION-2'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})

it('reads a second follow-up notice scope without keeping the previous stage identity',async()=>{
 const firstScope={projectId:'P',lotId:'L',roundId:'R',subjectId:'ORG',stageId:'FOLLOW-UP'}
 const secondScope={...firstScope,stageId:'RESULT'}
 const first={...firstScope,id:'1',noticeId:'NOTICE',documentVersionId:'DOC-V1',sourceRef:'INBOX',issuerRef:'ISSUER',
  channelId:'PORTAL',kind:'REPRICE_INVITATION',change:'INITIAL',previousNoticeRef:null,originalObjectRef:null,permittedScopeRef:null,
  issuedAt:'2026-11-18T10:00:00+08:00',knownAt:'2026-11-18T11:00:00+08:00',replyDueAt:'2026-11-18T12:00:00+08:00'}
 const second={...first,id:'2',stageId:'RESULT',noticeId:'NOTICE-2'}
 const catalog=[first,second]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{TenderFollowup:{
  modelBinding:{modelName:'TenderFollowup',modelId:'M'},columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},officialNotices:tenderFollowupNoticeView('id')},
 }}})
 const view=ds.getView('TenderFollowup','officialNotices')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'TenderFollowup'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const rows=catalog.filter(item=>item.stageId===params.context?.['stageId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'notices',readScope:()=>'notices',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 }})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>key==='S@TenderFollowup@officialNotices'?view:undefined},
  assertCurrent:()=>{}}
 try{
  const opened=await readRegisteredTenderFollowupNotices(host,firstScope,first.knownAt)
  opened.assertCurrent()
  const next=await readRegisteredTenderFollowupNotices(host,secondScope,second.knownAt)
  expect(view.queryContext).toMatchObject(secondScope)
  expect(next.items).toMatchObject([{event:{noticeId:'NOTICE-2'}}])
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})

it('reads a second original chapter impact revision without keeping the previous revision identity',async()=>{
 const firstManifest={hashContract:SNAPSHOT_HASH_CONTRACT,projectId:'P',stageRef:'STAGE',baselineId:'OLD',
  nodes:[{nodeId:'CHAPTER',nodeHash:'a'.repeat(64)}],requirementPins:[{chapterId:'CHAPTER',lineageId:'CLAUSE',version:'V1'}],
  templateRefs:[],responseAssignments:[],responses:[],qualificationReviews:[],sensitiveRefs:[]}
 const secondManifest={...firstManifest,nodes:[{nodeId:'CHAPTER',nodeHash:'b'.repeat(64)}]}
 const firstHash=await hashRevisionSnapshot(firstManifest),secondHash=await hashRevisionSnapshot(secondManifest)
 const firstRevision={projectId:'P',id:'ORIGINAL',status:'ADOPTED',stageRef:'STAGE',baselineId:'OLD',templateRefs:[],snapshotHash:firstHash}
 const secondRevision={...firstRevision,id:'ORIGINAL2',snapshotHash:secondHash}
 const firstSnapshot={projectId:'P',id:'S1',snapshotHash:firstHash,manifest:firstManifest}
 const secondSnapshot={projectId:'P',id:'S2',snapshotHash:secondHash,manifest:secondManifest}
 const baseline={projectId:'P',id:'OLD',stageRef:'STAGE',factVersions:[],requirementVersions:[{lineageId:'CLAUSE',version:'V1'}],tenderRecords:[]}
 const chapterViews=tenderChangeChapterScenarioViews({ContentRevision:'id',RevisionSnapshot:'id'})
 const baselineViews=bidProjectScopeScenarioViews({ContentProject:'id',ContentRevision:'id',Baseline:'id'}).Baseline
 const ds=DataSet.fromJson({scenarioId:'S',tables:{
  ContentRevision:{modelBinding:{modelName:'ContentRevision',modelId:'R'},
   columns:Object.keys(firstRevision).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...chapterViews.ContentRevision}},
  RevisionSnapshot:{modelBinding:{modelName:'RevisionSnapshot',modelId:'S'},
   columns:Object.keys(firstSnapshot).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...chapterViews.RevisionSnapshot}},
  Baseline:{modelBinding:{modelName:'Baseline',modelId:'B'},
   columns:Object.keys(baseline).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...baselineViews}},
 }})
 const bind=(model:string,viewName:string,pick:(context:Readonly<Record<string,unknown>>|undefined)=>Record<string,unknown>|undefined)=>{
  const view=ds.getView(model,viewName)
  if(!view)throw Error('TEST_CHAPTER_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:model})
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
   const row=pick(params.context)
   return new DataSpaceQueryContext({identity:table.identity,scope:viewName,readScope:()=>viewName,
    snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
     ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
    }]:[]}}})})
  }})
  return view
 }
 const revision=bind('ContentRevision','originalImpactRevision',context=>
  [firstRevision,secondRevision].find(item=>item.id===context?.['id']))
 bind('RevisionSnapshot','originalImpactSnapshot',context=>
  [firstSnapshot,secondSnapshot].find(item=>item.snapshotHash===context?.['snapshotHash']))
 bind('Baseline','previousFrozenBaseline',context=>context?.['id']===baseline.id?baseline:undefined)
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>{
  const [scenario,model,name]=key.split('@')
  return scenario==='S'&&model&&name?ds.getView(model,name):undefined
 }},assertCurrent:()=>{}}
 try{
  const opened=await readTenderChangeChapterPins(host,{revisionId:'ORIGINAL',previousId:'OLD',currentId:null})
  opened.assertCurrent()
  const next=await readTenderChangeChapterPins(host,{revisionId:'ORIGINAL2',previousId:'OLD',currentId:null})
  expect(revision.queryContext).toMatchObject({projectId:'P',id:'ORIGINAL2'})
  expect(next).toMatchObject({state:'PREVIOUS_ONLY',pins:[{chapterId:'CHAPTER',lineageId:'CLAUSE',version:'V1'}]})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original chapter snapshot and rejects a competing revision read',async()=>{
 const firstManifest={hashContract:SNAPSHOT_HASH_CONTRACT,projectId:'P',stageRef:'STAGE',baselineId:'OLD',
  nodes:[{nodeId:'CHAPTER',nodeHash:'a'.repeat(64)}],requirementPins:[{chapterId:'CHAPTER',lineageId:'CLAUSE',version:'V1'}],
  templateRefs:[],responseAssignments:[],responses:[],qualificationReviews:[],sensitiveRefs:[]}
 const secondManifest={...firstManifest,nodes:[{nodeId:'CHAPTER',nodeHash:'b'.repeat(64)}]}
 const firstHash=await hashRevisionSnapshot(firstManifest),secondHash=await hashRevisionSnapshot(secondManifest)
 const firstRevision={projectId:'P',id:'ORIGINAL',status:'ADOPTED',stageRef:'STAGE',baselineId:'OLD',templateRefs:[],snapshotHash:firstHash}
 const secondRevision={...firstRevision,id:'ORIGINAL2',snapshotHash:secondHash}
 const firstSnapshot={projectId:'P',id:'S1',snapshotHash:firstHash,manifest:firstManifest}
 const secondSnapshot={projectId:'P',id:'S2',snapshotHash:secondHash,manifest:secondManifest}
 const baseline={projectId:'P',id:'OLD',stageRef:'STAGE',factVersions:[],requirementVersions:[{lineageId:'CLAUSE',version:'V1'}],tenderRecords:[]}
 const chapterViews=tenderChangeChapterScenarioViews({ContentRevision:'id',RevisionSnapshot:'id'})
 const baselineViews=bidProjectScopeScenarioViews({ContentProject:'id',ContentRevision:'id',Baseline:'id'}).Baseline
 const ds=DataSet.fromJson({scenarioId:'S',tables:{
  ContentRevision:{modelBinding:{modelName:'ContentRevision',modelId:'R'},
   columns:Object.keys(firstRevision).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...chapterViews.ContentRevision}},
  RevisionSnapshot:{modelBinding:{modelName:'RevisionSnapshot',modelId:'S'},
   columns:Object.keys(firstSnapshot).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...chapterViews.RevisionSnapshot}},
  Baseline:{modelBinding:{modelName:'Baseline',modelId:'B'},
   columns:Object.keys(baseline).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...baselineViews}},
 }})
 const bind=(model:string,viewName:string,pick:(context:Readonly<Record<string,unknown>>|undefined)=>Record<string,unknown>|undefined)=>{
  const view=ds.getView(model,viewName)
  if(!view)throw Error('TEST_CHAPTER_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:model})
  const query=vi.fn(async(_view,params)=>{
   const row=pick(params.context)
   return new DataSpaceQueryContext({identity:table.identity,scope:viewName,readScope:()=>viewName,
    snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
     ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
    }]:[]}}})})
  })
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:query})
  return {view,query,table}
 }
 const revision=bind('ContentRevision','originalImpactRevision',context=>
  [firstRevision,secondRevision].find(item=>item.id===context?.['id']))
 const snapshot=bind('RevisionSnapshot','originalImpactSnapshot',context=>
  [firstSnapshot,secondSnapshot].find(item=>item.snapshotHash===context?.['snapshotHash']))
 bind('Baseline','previousFrozenBaseline',context=>context?.['id']===baseline.id?baseline:undefined)
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>{
  const [scenario,model,name]=key.split('@')
  return scenario==='S'&&model&&name?ds.getView(model,name):undefined
 }},assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 snapshot.query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=[firstSnapshot,secondSnapshot].find(item=>item.snapshotHash===params.context?.['snapshotHash'])
  return new DataSpaceQueryContext({identity:snapshot.table.identity,scope:'originalImpactSnapshot',readScope:()=>'originalImpactSnapshot',
   snapshot:snapshot.table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readTenderChangeChapterPins(host,{revisionId:'ORIGINAL',previousId:'OLD',currentId:null}).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(snapshot.query).toHaveBeenCalledOnce())
  await expect(readTenderChangeChapterPins(host,{revisionId:'ORIGINAL2',previousId:'OLD',currentId:null}))
   .rejects.toThrow('TENDER_CHANGE_CHAPTER_SNAPSHOT')
  expect(revision.view.queryContext).toMatchObject({projectId:'P',id:'ORIGINAL'})
  expect(snapshot.view.queryContext).toMatchObject({projectId:'P',snapshotHash:firstHash})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_CHAPTER_PROOF_REQUIRED')
  expect(result).toMatchObject({state:'PREVIOUS_ONLY',pins:[{chapterId:'CHAPTER',lineageId:'CLAUSE',version:'V1'}]})
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
it('keeps the in-flight original chapter snapshot and rejects a competing chapter trace',async()=>{
 const addendum={projectId:'P',lotId:'L',roundId:'R',id:'A',issuerRef:'ISSUER',publicationRef:'PUBLICATION',
  applicableScopeRef:'LOT-L',effectiveAt:'2026-11-18T08:00:00+08:00',changes:[
   {id:'ITEM',kind:'REPLACED',subjectRef:'REQUIREMENT',requirementLineageId:'CLAUSE',
    previousRequirementVersion:'V1',currentRequirementVersion:'V2',
    previousSource:{documentVersionId:'V1',locator:'5.2'},currentSource:{documentVersionId:'V2',locator:'1.3'}},
  ]}
 const firstManifest={hashContract:SNAPSHOT_HASH_CONTRACT,projectId:'P',stageRef:'STAGE',baselineId:'OLD',
  nodes:[{nodeId:'CHAPTER',nodeHash:'a'.repeat(64)}],requirementPins:[{chapterId:'CHAPTER',lineageId:'CLAUSE',version:'V1'}],
  templateRefs:[],responseAssignments:[],responses:[],qualificationReviews:[],sensitiveRefs:[]}
 const firstHash=await hashRevisionSnapshot(firstManifest)
 const firstRevision={projectId:'P',id:'ORIGINAL',status:'ADOPTED',stageRef:'STAGE',baselineId:'OLD',templateRefs:[],snapshotHash:firstHash}
 const firstSnapshot={projectId:'P',id:'S1',snapshotHash:firstHash,manifest:firstManifest}
 const baseline={projectId:'P',id:'OLD',stageRef:'STAGE',factVersions:[],requirementVersions:[{lineageId:'CLAUSE',version:'V1'}],tenderRecords:[]}
 const chapterViews=tenderChangeChapterScenarioViews({ContentRevision:'id',RevisionSnapshot:'id'})
 const baselineViews=bidProjectScopeScenarioViews({ContentProject:'id',ContentRevision:'id',Baseline:'id'}).Baseline
 const ds=DataSet.fromJson({scenarioId:'S',tables:{
  TenderAddendum:{modelBinding:{modelName:'TenderAddendum',modelId:'M'},
   columns:Object.keys(addendum).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},originalTenderAddendum:tenderAddendumScenarioView('id')}},
  ContentRevision:{modelBinding:{modelName:'ContentRevision',modelId:'R'},
   columns:Object.keys(firstRevision).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...chapterViews.ContentRevision}},
  RevisionSnapshot:{modelBinding:{modelName:'RevisionSnapshot',modelId:'S'},
   columns:Object.keys(firstSnapshot).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...chapterViews.RevisionSnapshot}},
  Baseline:{modelBinding:{modelName:'Baseline',modelId:'B'},
   columns:Object.keys(baseline).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...baselineViews}},
 }})
 const addendumView=ds.getView('TenderAddendum','originalTenderAddendum')
 const revision=ds.getView('ContentRevision','originalImpactRevision')
 const snapshot=ds.getView('RevisionSnapshot','originalImpactSnapshot')
 const baselineView=ds.getView('Baseline','previousFrozenBaseline')
 if(!addendumView||!revision||!snapshot||!baselineView)throw Error('TEST_CHAPTER_TRACE_VIEWS_REQUIRED')
 const addendumTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'TenderAddendum'})
 const revisionTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ContentRevision'})
 const snapshotTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'RevisionSnapshot'})
 const baselineTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'Baseline'})
 addendumView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:addendumTable.identity,scope:'addendum',readScope:()=> 'addendum',snapshot:addendumTable.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...addendum,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 revision.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:revisionTable.identity,scope:'revision',readScope:()=> 'revision',snapshot:revisionTable.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...firstRevision,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 const executeSnapshot=async()=>new DataSpaceQueryContext({identity:snapshotTable.identity,scope:'originalImpactSnapshot',
  readScope:()=>'originalImpactSnapshot',snapshot:snapshotTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{
   ...firstSnapshot,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }]}}})})
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 const snapshotQuery=vi.fn(async()=>{await pending;return executeSnapshot()})
 snapshot.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:snapshotQuery})
 baselineView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:baselineTable.identity,scope:'baseline',readScope:()=> 'baseline',snapshot:baselineTable.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...baseline,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>{
  const [scenario,model,name]=key.split('@')
  return scenario==='S'&&model&&name?ds.getView(model,name):undefined
 }},assertCurrent:()=>{}}
 const page=createTenderFollowupScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
  selection:{lotId:'L',roundId:'R',stageId:'FOLLOW-UP',subjectId:'ORG'},
 })
 const input={revisionId:'ORIGINAL',previousId:'OLD',currentId:null,addendumId:'A'}
 const signal=new AbortController().signal
 try{
  const opened=page.invoke('tender.followup.traceChapterPins',input,signal).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(snapshotQuery).toHaveBeenCalledOnce())
  await expect(page.invoke('tender.followup.traceChapterPins',input,signal))
   .rejects.toThrow('TENDER_CHANGE_CHAPTER_SNAPSHOT')
  expect(addendumView.queryContext).toMatchObject({projectId:'P',lotId:'L',roundId:'R',id:'A'})
  expect(revision.queryContext).toMatchObject({projectId:'P',id:'ORIGINAL'})
  expect(snapshot.queryContext).toMatchObject({projectId:'P',snapshotHash:firstHash})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_CHAPTER_TRACE_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
