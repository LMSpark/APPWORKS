import {expect,it} from 'vitest'
import {reviewApprovedPrice} from '@/views/features/application/smart-bid/domain/content/references/commercial/approved-price-review'

const request={scopeRef:'LOT-ROUND',approvalRef:'APPROVAL',version:'V1',purposeRef:'SUBMISSION',rateOnly:false}
const assertCurrent=()=>{}
const approval={...request,approverRef:'OWNER',value:'0.00',unit:'CNY',detailRef:'DETAIL',assertCurrent}
const use={...request,decisionRef:'USE',state:'USABLE' as const,assertCurrent}
const detail={...request,detailRef:'DETAIL',matchesApproval:true,assertCurrent}

it('preserves the original approval while checking same-version details and current purpose',()=>{
 expect(reviewApprovedPrice(request,{assertCurrent})).toMatchObject({original:'PENDING_APPROVAL',use:'PENDING'})
 expect(reviewApprovedPrice(request,{approval,use,assertCurrent})).toMatchObject({
  original:'APPROVED',use:'PENDING',detailStatus:'PENDING',
 })
 expect(reviewApprovedPrice(request,{approval,detail:{...detail,matchesApproval:false},use,assertCurrent})).toMatchObject({
  original:'APPROVED',use:'PENDING',detailStatus:'DIFFERENCE',
 })
 expect(reviewApprovedPrice(request,{approval,detail,use,assertCurrent})).toMatchObject({original:'APPROVED',use:'USABLE',value:'0.00'})
 expect(reviewApprovedPrice(request,{approval,detail,use:{...use,state:'RESTRICTED'},assertCurrent}))
  .toMatchObject({original:'APPROVED',use:'RESTRICTED'})
 expect(()=>reviewApprovedPrice(request,{approval,detail:{...detail,version:'V2'},use,assertCurrent})).toThrow('BID_APPROVED_PRICE_SCOPE')
})

it('allows the direct rate path only where both the request and original permit it',()=>{
 const rate={...approval,rateOnly:true,unit:'%',detailRef:null}
 expect(reviewApprovedPrice({...request,rateOnly:true},{approval:rate,use,assertCurrent}).use).toBe('USABLE')
 expect(reviewApprovedPrice(request,{approval:rate,use,assertCurrent}).use).toBe('PENDING')
})

it('retains the original approval while a confirmed finding blocks this use',()=>{
 const finding={...request,findingRef:'FINDING',evidenceRef:'EVIDENCE',targetRef:'DETAIL',blocksUse:true,assertCurrent}
 const source={approval,detail,use,findings:[finding],assertCurrent}
 expect(reviewApprovedPrice(request,source)).toMatchObject({
  original:'APPROVED',use:'RESTRICTED',blockingFindingRefs:['FINDING'],
 })
 expect(reviewApprovedPrice(request,{...source,findings:[{...finding,blocksUse:false}]}).use).toBe('USABLE')
 expect(()=>reviewApprovedPrice(request,{...source,findings:[{...finding,targetRef:'OTHER'}]}))
  .toThrow('BID_APPROVED_PRICE_FINDING')
})

it('withdraws usable pricing when the original approval, calculation, use or findings change',()=>{
 const finding={...request,findingRef:'F',evidenceRef:'E',targetRef:'DETAIL',blocksUse:false,assertCurrent}
 const current={approval:{...approval},detail:{...detail},use:{...use},findings:[finding],assertCurrent}
 const selected={...request}
 const proof=reviewApprovedPrice(selected,current)
 current.approval.version='V2'
 expect.soft(proof.assertCurrent).toThrow('BID_APPROVED_PRICE_STALE')
 current.approval.version='V1'
 current.detail.matchesApproval=false
 expect.soft(proof.assertCurrent).toThrow('BID_APPROVED_PRICE_STALE')
 current.detail.matchesApproval=true
 current.use.decisionRef='REPLACED'
 expect.soft(proof.assertCurrent).toThrow('BID_APPROVED_PRICE_STALE')
 current.use.decisionRef='USE'
 finding.blocksUse=true
 expect.soft(proof.assertCurrent).toThrow('BID_APPROVED_PRICE_STALE')
 finding.blocksUse=false
 selected.scopeRef='ANOTHER-ROUND'
 expect.soft(proof.assertCurrent).toThrow('BID_APPROVED_PRICE_STALE')
 expect(proof.original).toBe('APPROVED')
})
