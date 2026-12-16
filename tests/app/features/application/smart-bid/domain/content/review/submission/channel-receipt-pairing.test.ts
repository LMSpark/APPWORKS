import {expect,it} from 'vitest'
import {pairOriginalChannelReceipt} from '@/views/features/application/smart-bid/domain/content/review/submission/channel-receipt-pairing'
import {reconcileSubmissionReceiptEffects} from '@/views/features/application/smart-bid/domain/content/review/submission/submission-receipt-effects'

it('keeps an ambiguous receipt pending and retains sources when exact evidence pairs it',()=>{
 const scope={projectId:'P',lotId:'L',subjectId:'ORG',channelId:'PORTAL'}
 const first={...scope,kind:'RECEIVED' as const,eventRef:'EVENT',sourceRef:'PORTAL-COPY',
  eventAt:'2026-11-18T09:00:00+08:00',knownAt:'2026-11-18T09:11:00+08:00',operationRef:null,objectRef:'SAME-PKG'}
 const attempts=[{...scope,attemptRef:'A',operationRef:'OP-A',objectRef:first.objectRef},
  {...scope,attemptRef:'B',operationRef:'OP-B',objectRef:first.objectRef}]
 expect(pairOriginalChannelReceipt(scope,[first],attempts)).toMatchObject({state:'PENDING_PAIR',attemptRef:null})
 expect(pairOriginalChannelReceipt(scope,[{...first,objectRef:null}],attempts.slice(0,1))).toMatchObject({state:'PENDING_PAIR'})
 const exact={...first,operationRef:'OP-B'}
 const late={...exact,sourceRef:'OFFICIAL-COPY',knownAt:'2026-11-18T12:00:00+08:00'}
 expect(pairOriginalChannelReceipt(scope,[late,exact],attempts)).toMatchObject({state:'PAIRED',attemptRef:'B',
  sources:[{sourceRef:late.sourceRef,knownAt:late.knownAt},{sourceRef:exact.sourceRef,knownAt:exact.knownAt}]})
 expect(()=>pairOriginalChannelReceipt(scope,[exact,{...late,kind:'REJECTED'}],attempts)).toThrow('CHANNEL_RECEIPT_CONFLICT')
 const matched=pairOriginalChannelReceipt(scope,[late,exact],attempts)
 const assertCurrent=()=>{}
 const decision={kind:'RECEIVED' as const,eventRef:matched.eventRef,obligationId:'O',attemptRef:'B',
  effectiveAt:exact.eventAt,knownAt:exact.eventAt,ruleRef:'RULE',assertCurrent}
 const deadline={cutoffAt:'2026-11-18T10:00:00+08:00',knownAt:exact.eventAt,obligationIds:['O']}
 const source={scope,receipts:[matched],decisions:[decision],assertCurrent}
 expect(reconcileSubmissionReceiptEffects(deadline,source).items[0]?.state).toBe('PENDING_DELIVERY')
 const atCutoff=reconcileSubmissionReceiptEffects({...deadline,knownAt:exact.knownAt},source)
 expect(atCutoff.items[0]).toMatchObject({state:'EFFECTIVE_ATTEMPT',attemptRef:'B'})
 expect(atCutoff.evidence).toMatchObject([{ruleRef:'RULE',eventRef:exact.eventRef,receiptEventAt:exact.eventAt,
  sources:[{sourceRef:exact.sourceRef,knownAt:exact.knownAt}]}])
 expect(reconcileSubmissionReceiptEffects(deadline,source).evidence).toEqual([])
 expect(()=>reconcileSubmissionReceiptEffects(deadline,{...source,scope:{...scope,projectId:'OTHER'}}))
  .toThrow('SUBMISSION_RECEIPT_EFFECT_SCOPE')
 expect(()=>reconcileSubmissionReceiptEffects(deadline,{...source,receipts:[pairOriginalChannelReceipt(scope,[first],attempts)]}))
  .toThrow('SUBMISSION_RECEIPT_EFFECT_SCOPE')
 const beforeEvent='2026-11-18T08:59:59+08:00'
 expect(()=>pairOriginalChannelReceipt(scope,[{...exact,knownAt:beforeEvent}],attempts)).toThrow('CHANNEL_RECEIPT_TIME')
 expect(()=>reconcileSubmissionReceiptEffects(deadline,{...source,receipts:[{...matched,
  sources:[...matched.sources,{sourceRef:'INVALID',knownAt:beforeEvent}],
 }]})).toThrow('SUBMISSION_RECONCILIATION_TIME')
 const withdrawAt='2026-11-18T09:30:00+08:00'
 const withdrawalRead={...exact,eventRef:'WITHDRAW',kind:'WITHDRAWAL_CONFIRMED' as const,
  eventAt:withdrawAt,knownAt:withdrawAt,operationRef:'OP-W'}
 const withdrawalOperation={...scope,attemptRef:'W',operationRef:'OP-W',objectRef:exact.objectRef,withdrawalTargetRef:'B'}
 expect(pairOriginalChannelReceipt(scope,[{...withdrawalRead,operationRef:exact.operationRef}],attempts))
  .toMatchObject({state:'PENDING_PAIR',attemptRef:null,withdrawalTargetRef:null})
 expect(pairOriginalChannelReceipt(scope,[{...withdrawalRead,operationRef:null}],[...attempts,withdrawalOperation]))
  .toMatchObject({state:'PAIRED',attemptRef:'W',withdrawalTargetRef:'B'})
 expect(()=>pairOriginalChannelReceipt(scope,[withdrawalRead],[{...withdrawalOperation,withdrawalTargetRef:'W'}]))
  .toThrow('CHANNEL_RECEIPT_SCOPE')
 const withdrawal=pairOriginalChannelReceipt(scope,[withdrawalRead],[...attempts,withdrawalOperation])
 const withdrawalSource={...source,receipts:[matched,withdrawal],decisions:[decision,
  {...decision,kind:'WITHDRAWN' as const,eventRef:'WITHDRAW',effectiveAt:withdrawAt,knownAt:withdrawAt}]}
 const rejected=pairOriginalChannelReceipt(scope,[{...exact,eventRef:'REJECT',kind:'REJECTED',operationRef:'OP-A'}],attempts)
 const pending=pairOriginalChannelReceipt(scope,[{...first,eventRef:'PAPER'}],attempts)
 const receipts=[matched,rejected,pending,withdrawal]
 const laterDecision={...withdrawalSource.decisions[1]!,knownAt:late.knownAt}
 const before=reconcileSubmissionReceiptEffects({...deadline,knownAt:withdrawAt},{...source,receipts,decisions:[decision,laterDecision]})
 expect(before.items[0]).toMatchObject({state:'EFFECTIVE_ATTEMPT',attemptRef:'B'})
 expect(before.receiptReview).toMatchObject([
  {eventRef:'EVENT',status:'ADJUDICATED',obligationIds:['O'],sources:[{sourceRef:'PORTAL-COPY'}]},
  {eventRef:'REJECT',status:'REJECTED',attemptRef:'A',operationRef:'OP-A'},
  {eventRef:'PAPER',status:'PENDING_PAIR',attemptRef:null,objectRef:'SAME-PKG'},
  {eventRef:'WITHDRAW',status:'PENDING_EFFECT',attemptRef:'W',withdrawalTargetRef:'B'},
 ])
 expect(reconcileSubmissionReceiptEffects(deadline,{...source,receipts}).receiptReview).toEqual([])
 const revoked=reconcileSubmissionReceiptEffects({...deadline,knownAt:withdrawAt},withdrawalSource)
 expect(revoked.items[0]?.state).toBe('WITHDRAWN')
 expect(revoked.evidence[1]).toMatchObject({attemptRef:'B',receiptAttemptRef:'W'})
 const wrongTarget=pairOriginalChannelReceipt(scope,[withdrawalRead],[{...withdrawalOperation,withdrawalTargetRef:'A'}])
 expect(()=>reconcileSubmissionReceiptEffects({...deadline,knownAt:withdrawAt},{...withdrawalSource,receipts:[matched,wrongTarget]}))
  .toThrow('SUBMISSION_RECEIPT_EFFECT_SCOPE')
})

it('rejects calendar rollover and unrecognized effects before applying a receipt',()=>{
 const scope={projectId:'P',lotId:'L',subjectId:'ORG',channelId:'PORTAL'}
 const valid='2026-12-01T00:00:00+08:00',invalid='2026-11-31T00:00:00+08:00'
 const event={...scope,kind:'RECEIVED' as const,eventRef:'EVENT',sourceRef:'S',operationRef:'OP',objectRef:'PKG',
  eventAt:'2026-11-30T16:00:00Z',knownAt:valid}
 const attempts=[{...scope,attemptRef:'A',operationRef:'OP',objectRef:'PKG'}]
 const receipt=pairOriginalChannelReceipt(scope,[event],attempts)
 const assertCurrent=()=>{}
 const input={cutoffAt:valid,knownAt:valid,obligationIds:['O']}
 const decision={kind:'RECEIVED' as const,eventRef:'EVENT',attemptRef:'A',obligationId:'O',
  effectiveAt:valid,knownAt:valid,ruleRef:'RULE',assertCurrent}
 const source={scope,receipts:[receipt],decisions:[decision],assertCurrent}
 expect(reconcileSubmissionReceiptEffects(input,source).items[0]?.state).toBe('EFFECTIVE_ATTEMPT')
 for(const key of ['eventAt','knownAt']){
  expect.soft(()=>pairOriginalChannelReceipt(scope,[{...event,[key]:invalid}],attempts)).toThrow('CHANNEL_RECEIPT_TIME')
 }
 for(const key of ['effectiveAt','knownAt']){
  expect.soft(()=>reconcileSubmissionReceiptEffects(input,{...source,decisions:[{...decision,[key]:invalid}]}))
   .toThrow('SUBMISSION_RECONCILIATION_TIME')
 }
 const malformed=Object.assign({},decision,{kind:'UNRECOGNIZED'})
 expect.soft(()=>reconcileSubmissionReceiptEffects(input,{...source,decisions:[malformed]})).toThrow('SUBMISSION_RECEIPT_EFFECT_SCOPE')
})
it('withdraws a deadline finding when its time, receipt pairing or effect evidence changes',()=>{
 const scope={projectId:'P',lotId:'L',subjectId:'ORG',channelId:'PORTAL'}
 const time='2026-11-18T09:00:00+08:00',assertCurrent=()=>{}
 const event={...scope,kind:'RECEIVED' as const,eventRef:'EVENT',sourceRef:'SOURCE',eventAt:time,knownAt:time,
  operationRef:'OP',objectRef:'FILE'}
 const receipt=pairOriginalChannelReceipt(scope,[event],[{...scope,attemptRef:'A',operationRef:'OP',objectRef:'FILE'}])
 const decision={kind:'RECEIVED' as const,eventRef:'EVENT',obligationId:'O',attemptRef:'A',effectiveAt:time,knownAt:time,
  ruleRef:'RULE',assertCurrent}
 const input={cutoffAt:time,knownAt:time,obligationIds:['O']}
 const source={scope,receipts:[receipt],decisions:[decision],assertCurrent}
 const proof=reconcileSubmissionReceiptEffects(input,source)
 expect(proof.items[0]?.state).toBe('EFFECTIVE_ATTEMPT')
 decision.ruleRef='OTHER'
 expect.soft(proof.assertCurrent).toThrow('SUBMISSION_RECEIPT_EFFECT_STALE')
 decision.ruleRef='RULE'
 source.receipts[0]={...receipt,attemptRef:'B'}
 expect.soft(proof.assertCurrent).toThrow('SUBMISSION_RECEIPT_EFFECT_STALE')
 source.receipts[0]=receipt
 input.knownAt='2026-11-18T08:59:59+08:00'
 expect.soft(proof.assertCurrent).toThrow('SUBMISSION_RECEIPT_EFFECT_STALE')
 expect(reconcileSubmissionReceiptEffects(input,source).items[0]?.state).toBe('PENDING_DELIVERY')
})

it('撤回被拒后保留所指原批次，不撤销原接收效力',()=>{
 const scope={projectId:'P',lotId:'L',subjectId:'ORG',channelId:'PORTAL'}
 const time='2026-11-18T09:00:00Z',assertCurrent=()=>{}
 const read={...scope,eventRef:'EVENT',kind:'RECEIVED' as const,eventAt:time,knownAt:time,
  operationRef:'OP',objectRef:'FILE',sourceRef:'CHANNEL'}
 const original={...scope,attemptRef:'A',operationRef:'OP',objectRef:'FILE'}
 const withdrawal={...original,attemptRef:'W',operationRef:'CANCEL',withdrawalTargetRef:'A'}
 const attempts=[original,withdrawal]
 const received=pairOriginalChannelReceipt(scope,[read],attempts)
 const rejected={...read,eventRef:'REJECT',kind:'REJECTED' as const,operationRef:'CANCEL'}
 const refused=pairOriginalChannelReceipt(scope,[rejected],attempts)
 const ambiguous=pairOriginalChannelReceipt(scope,[{...rejected,operationRef:null}],attempts)
 expect(ambiguous).toMatchObject({state:'PENDING_PAIR',attemptRef:null,withdrawalTargetRef:null})
 const decision={kind:'RECEIVED' as const,eventRef:'EVENT',obligationId:'O',attemptRef:'A',effectiveAt:time,
  knownAt:time,ruleRef:'RULE',assertCurrent}
 const result=reconcileSubmissionReceiptEffects({cutoffAt:time,knownAt:time,obligationIds:['O']},
  {scope,receipts:[received,refused],decisions:[decision],assertCurrent})
 expect(result.items[0]).toMatchObject({state:'EFFECTIVE_ATTEMPT',attemptRef:'A'})
 expect(result.receiptReview[1]).toMatchObject({status:'REJECTED',attemptRef:'W',withdrawalTargetRef:'A',obligationIds:[]})
})
