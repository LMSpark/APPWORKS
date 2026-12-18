import {expect,it} from 'vitest'
import {recoverSubmissionAttempt} from '@/views/features/application/smart-bid/domain/content/review/submission-attempt-recovery'

it('separates upload, dispatch and unknown without accepting another channel or request',()=>{
 const scope={projectId:'P',lotId:'L',subjectId:'ORG',channelId:'PORTAL',attemptRef:'SEND',requestDigest:'a'.repeat(64)}
 const assertCurrent=()=>{}
 const upload={...scope,eventRef:'UPLOAD',kind:'UPLOADED' as const,fileVersionId:'FILE',assertCurrent}
 const sent={...scope,eventRef:'SEND-EVENT',kind:'DISPATCHED' as const,actualObjectRef:'PACKAGE',
  uploadEventRef:upload.eventRef,assertCurrent}
 const terminal={...scope,eventRef:'TERM',kind:'NOT_EXECUTED' as const,assertCurrent}
 const recover=(events:Parameters<typeof recoverSubmissionAttempt>[1]['events'])=>recoverSubmissionAttempt(scope,{events,assertCurrent})
 expect(recover([upload]).status).toBe('UNKNOWN')
 const events=[upload,sent]
 const dispatch=recover(events)
 sent.actualObjectRef='OTHER'
 expect.soft(dispatch.assertCurrent).toThrow('SUBMISSION_ATTEMPT_RECOVERY_EVIDENCE')
 sent.actualObjectRef='PACKAGE'
 events.pop()
 expect.soft(dispatch.assertCurrent).toThrow('SUBMISSION_ATTEMPT_RECOVERY_EVIDENCE')
 expect(recover([sent]).status).toBe('UNKNOWN')
 expect(recover([upload,sent])).toMatchObject({status:'DISPATCHED',actualObjectRef:'PACKAGE',uploadedFileVersionId:'FILE'})
 expect(recover([terminal])).toMatchObject({status:'NOT_EXECUTED',evidenceRef:'TERM'})
 expect(recover([upload,sent,terminal]).status).toBe('UNKNOWN')
 expect(()=>recover([{...sent,channelId:'OTHER'}])).toThrow('SUBMISSION_ATTEMPT_RECOVERY_SCOPE')
 const withdrawal={...scope,eventRef:'WITHDRAW',kind:'WITHDRAWAL_SENT' as const,targetAttemptRef:'OLD',assertCurrent}
 const combined=(events:Parameters<typeof recoverSubmissionAttempt>[1]['events'])=>
  recoverSubmissionAttempt(scope,{events,assertCurrent,combinedWithdrawalTarget:'OLD'})
 expect(combined([withdrawal,sent])).toMatchObject({status:'PARTIAL',newDelivery:null,oldWithdrawal:{targetAttemptRef:'OLD'}})
 expect(combined([withdrawal,upload,sent])).toMatchObject({status:'COMBINED_SENT',
  newDelivery:{evidenceRef:'SEND-EVENT',uploadedFileVersionId:'FILE'},oldWithdrawal:{evidenceRef:'WITHDRAW',targetAttemptRef:'OLD'}})
 expect.soft(()=>combined([terminal,{...withdrawal,targetAttemptRef:'OTHER'}])).toThrow('SUBMISSION_ATTEMPT_RECOVERY_EVIDENCE')
 expect.soft(combined([withdrawal,terminal,upload,sent])).toMatchObject({status:'UNKNOWN',observations:[
  {kind:'WITHDRAWAL_SENT',eventRef:'WITHDRAW',targetAttemptRef:'OLD'},
  {kind:'NOT_EXECUTED',eventRef:'TERM'},
  {kind:'UPLOADED',eventRef:'UPLOAD',fileVersionId:'FILE'},
  {kind:'DISPATCHED',eventRef:'SEND-EVENT',actualObjectRef:'PACKAGE',uploadEventRef:'UPLOAD',uploadedFileVersionId:'FILE'},
 ]})
 expect.soft(recover([sent,upload,{...sent,eventRef:'SECOND',actualObjectRef:'OTHER'}])).toMatchObject({
  status:'UNKNOWN',observations:[{actualObjectRef:'PACKAGE',uploadedFileVersionId:'FILE'},{fileVersionId:'FILE'},{actualObjectRef:'OTHER'}],
 })
 expect.soft(recover([sent])).toMatchObject({status:'UNKNOWN',observations:[{uploadEventRef:'UPLOAD',uploadedFileVersionId:null}]})
 expect(()=>combined([{...withdrawal,targetAttemptRef:'OTHER'},upload,sent])).toThrow('SUBMISSION_ATTEMPT_RECOVERY_EVIDENCE')
})
