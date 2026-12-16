import {expect,it} from 'vitest'
import {readReviewedResponseForCandidate,reviewResponseDraft} from '@/views/features/application/smart-bid/domain/content/references/response/response-review'
import {prepareResponseDraft} from '@/views/features/application/smart-bid/domain/content/references/response/response-draft'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'

it('requires verification of the exact AI-assisted position separately from the original response',async()=>{
 const scope={projectId:'P',baselineId:'B',assignmentId:'A',lineageId:'L',version:'V1',targetRef:'FIELD'}
 const assertCurrent=()=>{}
 const draft=prepareResponseDraft({...scope,authorRef:'AUTHOR',at:10,body:{statement:'按条款答复',data:{}}},{
  ...scope,task:{...scope,taskRef:'TASK',assignmentVersion:'A1',assigneeRef:'AUTHOR',dueAt:20,state:'ACCEPTED' as const,acceptance:{receiptRef:'ACCEPT',assignmentVersion:'A1',assigneeRef:'AUTHOR',acceptedAt:1},assertCurrent:()=>{}},allowedNodeIds:[],requiredEvidence:[],evidence:[],assertCurrent,
 })
 const {assertCurrent:_proof,...body}=draft
 const draftHash=await hashCanonicalSnapshotText(canonicalSnapshotValue(body))
 const contentHash=await hashCanonicalSnapshotText(canonicalSnapshotValue(draft.body))
 const position={positionRef:'FIELD',contentHash,requiresAiVerification:true}
 const check={...position,accepted:true,reviewRef:'R',aiVerificationRef:null,assertCurrent}
 const source={draftHash,reviewerRef:'REVIEWER',ruleVersionRef:'RULE',deviation:null,deviationAllowed:false,
  positions:[position],deferredPositionRefs:['FILE-FIELD'],assertCurrent}
 const pending=await reviewResponseDraft(draft,{...source,checks:[check]})
 expect(pending).toMatchObject({verified:false})
 const delayedCheck={...check,accepted:false,aiVerificationRef:'AI'}
 const delayed=reviewResponseDraft(draft,{...source,checks:[delayedCheck]})
 delayedCheck.accepted=true
 expect(await delayed).toMatchObject({verified:false})
 const verified=await reviewResponseDraft(draft,{...source,checks:[{...check,aiVerificationRef:'AI'}]})
 expect(verified).toMatchObject({
  verified:true,deferredPositionRefs:['FILE-FIELD'],
 })
 const reviewed=await readReviewedResponseForCandidate(scope,draft,verified)
 expect(reviewed).toMatchObject({
  response:{assignmentId:'A',body:{statement:'按条款答复'}},deferredPositionRefs:['FILE-FIELD'],
 })
 const anotherReview=await reviewResponseDraft(draft,{...source,checks:[{...check,reviewRef:'OTHER',aiVerificationRef:'AI'}]})
 const another=await readReviewedResponseForCandidate(scope,draft,anotherReview)
 expect(another.draftHash).toBe(reviewed.draftHash)
 expect(another.reviewHash).not.toBe(reviewed.reviewHash)
 const approval={...check,aiVerificationRef:'AI'}
 const current={...source,checks:[approval]}
 const original=await reviewResponseDraft(draft,current)
 const candidate=await readReviewedResponseForCandidate(scope,draft,original)
 approval.accepted=false
 expect.soft(candidate.assertCurrent).toThrow('BID_RESPONSE_REVIEW_STALE')
 await expect.soft(readReviewedResponseForCandidate(scope,draft,original)).rejects.toThrow('BID_RESPONSE_REVIEW_STALE')
 approval.accepted=true
 current.checks[0]={...approval,aiVerificationRef:'REPLACED'}
 expect.soft(original.assertCurrent).toThrow('BID_RESPONSE_REVIEW_STALE')
 const changed=reviewResponseDraft(draft,current)
 current.deferredPositionRefs=['OTHER']
 await expect.soft(changed).rejects.toThrow('BID_RESPONSE_REVIEW_STALE')
 const destination={...scope}
 const reading=readReviewedResponseForCandidate(destination,draft,verified)
 destination.targetRef='OTHER'
 await expect.soft(reading).rejects.toThrow('BID_RESPONSE_CANDIDATE_SCOPE')
 await expect.soft(reviewResponseDraft(draft,{...source,checks:[approval],deferredPositionRefs:['FIELD']}))
  .rejects.toThrow('BID_RESPONSE_REVIEW_POSITIONS')
 const additional={...position,positionRef:'ADDITIONAL',requiresAiVerification:false}
 const checks=[{...check,aiVerificationRef:'AI'},{...check,...additional}]
 const ordered=await reviewResponseDraft(draft,{...source,checks,positions:[additional,position],deferredPositionRefs:['A','B']})
 const reversed=await reviewResponseDraft(draft,{...source,checks,positions:[position,additional],deferredPositionRefs:['B','A']})
 expect((await readReviewedResponseForCandidate(scope,draft,reversed)).reviewHash)
  .toBe((await readReviewedResponseForCandidate(scope,draft,ordered)).reviewHash)
 await expect(readReviewedResponseForCandidate(scope,draft,pending)).rejects.toThrow('BID_RESPONSE_CANDIDATE_SCOPE')
 await expect(readReviewedResponseForCandidate(scope,{...draft,body:{statement:'换文',data:{}}},verified))
  .rejects.toThrow('BID_RESPONSE_CANDIDATE_VERSION')
 await expect(reviewResponseDraft(draft,{...source,checks:[{...check,contentHash:'b'.repeat(64)}]}))
  .rejects.toThrow('BID_RESPONSE_REVIEW_EVIDENCE')
 const otherPosition={...position,contentHash:'b'.repeat(64)}
 await expect(reviewResponseDraft(draft,{...source,positions:[otherPosition],checks:[{...check,...otherPosition}]}))
  .rejects.toThrow('BID_RESPONSE_REVIEW_VERSION')
 await expect(reviewResponseDraft(draft,{...source,deviation:'NONE',checks:[check]})).rejects.toThrow('BID_RESPONSE_REVIEW_SCOPE')
})
