import {expect,it} from 'vitest'
import {projectSubmissionOpeningDisposition} from '@/views/features/application/smart-bid/domain/content/review/submission/submission-opening-disposition'

it('keeps opening and admissibility independent and binds each to the original object',()=>{
 const scope={projectId:'P',lotId:'L',roundId:'R',attemptRef:'SEND',objectRef:'PKG'}
 const at=(hour:string)=>`2026-11-18T${hour}:00:00+08:00`
 const assertCurrent=()=>{}
 const opening={...scope,issuerRef:'RECEIVER',eventRef:'OPEN',stage:'OPENING' as const,state:'OPENED' as const,
  eventAt:at('10'),knownAt:at('11'),assertCurrent}
 expect(()=>projectSubmissionOpeningDisposition(scope,{knownAt:'2026-11-31T12:00:00+08:00',records:[opening],assertCurrent}))
  .toThrow('SUBMISSION_DISPOSITION_TIME')
 const excluded={...opening,eventRef:'REJECT',stage:'ADMISSIBILITY' as const,state:'EXCLUDED' as const,knownAt:at('13')}
 expect(projectSubmissionOpeningDisposition(scope,{knownAt:at('11'),records:[opening,excluded],assertCurrent}))
  .toMatchObject({opening:{state:'OPENED'},admissibility:{state:'PENDING'}})
 expect(projectSubmissionOpeningDisposition(scope,{knownAt:at('14'),records:[opening,excluded],assertCurrent}))
  .toMatchObject({opening:{state:'OPENED'},admissibility:{state:'EXCLUDED'}})
 expect(()=>projectSubmissionOpeningDisposition(scope,{knownAt:at('14'),records:[{...opening,objectRef:'OTHER'}],assertCurrent}))
  .toThrow('SUBMISSION_DISPOSITION_SCOPE')
 const records:Parameters<typeof projectSubmissionOpeningDisposition>[1]['records'][number][]=[opening]
 const assess=()=>projectSubmissionOpeningDisposition(scope,{knownAt:at('14'),records,assertCurrent})
 const prior=assess()
 records.push({...opening,eventRef:'FAILED',state:'OPEN_FAILED'})
 expect.soft(prior.assertCurrent).toThrow('SUBMISSION_DISPOSITION_SCOPE')
 expect(assess().opening.state).toBe('PENDING_CONFLICT')
 const wrongStage={...opening,state:'EXCLUDED'} as unknown as typeof opening
 expect(()=>projectSubmissionOpeningDisposition(scope,{knownAt:at('14'),records:[wrongStage],assertCurrent}))
  .toThrow('SUBMISSION_DISPOSITION_STAGE')
 expect(()=>projectSubmissionOpeningDisposition(scope,{knownAt:at('14'),records:[{...opening,knownAt:at('09')}],assertCurrent}))
  .toThrow('SUBMISSION_DISPOSITION_TIME')
})
