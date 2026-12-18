import {expect,it,vi} from 'vitest'
import {createBidResponseScriptHost} from '@/views/features/application/smart-bid/response/ui/entry/response-script-host'
import script from '@/views/features/application/smart-bid/response/page10/script.js?raw'
import {reviewPersonAppointment} from '@/views/features/application/smart-bid/domain/content/references/commercial/person-appointment-review'
import {checkCommitmentApprovalCoverage,personCommitmentApproval} from '@/views/features/application/smart-bid/domain/content/references/commercial/commitment-approval-coverage'

const request={personId:'PERSON',employerId:'EMPLOYER',enterpriseId:'E',projectId:'P',positionRef:'POSITION',
 scopeRef:'SCOPE',purposeRef:'USE',start:10,end:20}
const assertCurrent=()=>{}
const material={personId:'PERSON',employerId:'EMPLOYER',versionRef:'M1',assertCurrent}
const appointment={...request,decisionRef:'D1',assertCurrent}
const allocation={...request,decisionRef:'A1',intent:'ASSIGN' as const,assertCurrent}
const availability={start:10,end:20,restricted:true as const,assertCurrent}

it('keeps the exact material, appointment and allocation references for the verified person',()=>{
 expect(reviewPersonAppointment(request,{material,appointment,availability:{...availability,allocation}})).toMatchObject({
  state:'VERIFIED',personId:'PERSON',materialVersionRef:'M1',appointmentDecisionRef:'D1',allocationDecisionRef:'A1',
 })
 expect(()=>reviewPersonAppointment(request,{material:{...material,personId:'SAME-NAME'},appointment,availability}))
  .toThrow('BID_PERSON_APPOINTMENT_SCOPE')
})

it('requires full availability and allocation for the requested period',()=>{
 expect(reviewPersonAppointment(request,{material,appointment,availability}).state).toBe('ALLOCATION_PENDING')
 expect(reviewPersonAppointment(request,{material,appointment,availability:{...availability,allocation:{...allocation,intent:'RELEASE'}}}).state)
  .toBe('ALLOCATION_PENDING')
 expect(reviewPersonAppointment(request,{material,appointment,availability:{...availability,allocation:{...allocation,end:19}}}).state)
  .toBe('ALLOCATION_PENDING')
 expect(reviewPersonAppointment(request,{material,appointment,availability:{...availability,end:19}}).state)
  .toBe('AVAILABILITY_PENDING')
 expect(()=>reviewPersonAppointment(request,{material,appointment,availability:{...availability,allocation:{...allocation,projectId:'OTHER'}}}))
  .toThrow('BID_PERSON_APPOINTMENT_SCOPE')
})

it('hands only an exact verified appointment to commitment registration',()=>{
 const approved=reviewPersonAppointment(request,{material,appointment,availability:{...availability,allocation}})
 const pending=reviewPersonAppointment(request,{material,appointment,availability})
 const evidence=personCommitmentApproval('lead',approved)
 if(!evidence)throw Error('VERIFIED_APPOINTMENT_REQUIRED')
 const input={projectId:request.projectId,scopeRef:request.scopeRef,purposeRef:request.purposeRef,assertCurrent,
  fields:[{key:'lead',kind:'PERSON' as const,value:request.personId,unit:null}],approvals:[evidence]}
 expect(checkCommitmentApprovalCoverage(input)).toMatchObject({
  ready:true,fields:[{sourceVersion:'M1',decisionRefs:['A1','D1']}],
 })
 expect(personCommitmentApproval('lead',pending)).toBeUndefined()
 expect(()=>checkCommitmentApprovalCoverage({...input,projectId:'OTHER'})).toThrow('BID_COMMITMENT_APPROVAL_SCOPE')
 expect(()=>checkCommitmentApprovalCoverage({...input,purposeRef:'OTHER'})).toThrow('BID_COMMITMENT_APPROVAL_SCOPE')
})

it.each(['choice','basis','reader','person','decision','intent','period'])('withdraws the original appointment proof after a change to %s',async field=>{
 const input={appointmentRef:'ORIGINAL'}
 const assignment:{intent:'ASSIGN'|'RELEASE'}={intent:'ASSIGN'}
 const selected={...input,request:{...request},evidence:{material:{...material},appointment:{...appointment},
  availability:{...availability,allocation:{...allocation,...assignment}}}}
 const basis={projectId:'P',enterpriseId:'E',assertCurrent,read:async()=>selected}
 const sources={appointmentBasis:basis,readPriceEvidence:async()=>{throw Error('NO_PRICE')},readSecurityReceipts:async()=>[]}
 const host=createBidResponseScriptHost({generation:1,isLoaded:true,destroyed:false,resolveView:()=>undefined},
  {scenarioId:'S',scopeRef:'SCOPE',purposeRef:'USE',asOf:10,rateOnly:false,assertCurrent},sources)
 const result=await host.invoke('bid.response.reviewAppointment',input,new AbortController().signal)
 expect(result).toMatchObject({state:'VERIFIED'})
 if(field==='choice')input.appointmentRef='NEW'
 if(field==='basis')sources.appointmentBasis={...basis}
 if(field==='reader')basis.read=async()=>selected
 if(field==='person')selected.request.personId='OTHER'
 if(field==='decision')selected.evidence.appointment.decisionRef='REPLACED'
 if(field==='intent')selected.evidence.availability.allocation.intent='RELEASE'
 if(field==='period')selected.evidence.availability.end=19
 expect(result.assertCurrent).toThrow(/BID_.*APPOINTMENT_STALE/u)
})
