import {expect,it} from 'vitest'
import {createBidResponseScriptHost} from '@/views/features/application/smart-bid/response/ui/entry/response-script-host'

import {checkCommitmentApprovalCoverage,prepareApprovedCommitmentFacts,priceCommitmentApproval} from '@/views/features/application/smart-bid/domain/content/references/commercial/commitment-approval-coverage'
import {reviewApprovedPrice} from '@/views/features/application/smart-bid/domain/content/references/commercial/approved-price-review'

const scope={projectId:'PROJECT',scopeRef:'SCOPE',purposeRef:'USE',assertCurrent:()=>{}}
const price={key:'fee',kind:'PRICE' as const,value:'0',unit:'CNY'}
const person={key:'lead',kind:'PERSON' as const,value:'P1',unit:null}
const approvedPrice={...scope,...price,usable:true,decisionRefs:['PRICE-V1']}
const approvedPerson={...scope,...person,usable:true,decisionRefs:['PERSON-DECISION']}

it('requires separate approval of both price and person, retaining zero as a value',()=>{
 const input={...scope,fields:[price,person]}
 expect(checkCommitmentApprovalCoverage({...input,approvals:[approvedPrice]})).toMatchObject({ready:false,fields:[
  {key:'fee',state:'VERIFIED'},{key:'lead',state:'PENDING'},
 ]})
 expect(checkCommitmentApprovalCoverage({...input,approvals:[approvedPrice,approvedPerson]})).toMatchObject({ready:true})
 expect(checkCommitmentApprovalCoverage({...input,approvals:[approvedPrice,{...approvedPerson,value:'P2'}]}).ready).toBe(false)
 expect(checkCommitmentApprovalCoverage({...input,approvals:[approvedPrice,{...approvedPerson,usable:false}]}).ready).toBe(false)
 expect(()=>checkCommitmentApprovalCoverage({...input,approvals:[{...approvedPrice,purposeRef:'OTHER'},approvedPerson]}))
  .toThrow('BID_COMMITMENT_APPROVAL_SCOPE')
})
it('prepares append inputs only when all original approvals are available',()=>{
 const input={...scope,fields:[price,person]}
 const source={projectId:'PROJECT',scopeRef:scope.scopeRef,sourceIds:['SOURCE'],claimId:null,assertCurrent:()=>{}}
 expect(()=>prepareApprovedCommitmentFacts(checkCommitmentApprovalCoverage({...input,approvals:[approvedPrice]}),source))
  .toThrow('BID_COMMITMENT_FACT_PENDING')
 const approved=checkCommitmentApprovalCoverage({...input,approvals:[{...approvedPrice,sourceVersion:'V1'},approvedPerson]})
 const {facts}=prepareApprovedCommitmentFacts(approved,source)
 expect(facts).toMatchObject([
  {key:'fee',kind:'PRICE',value:'0',unit:'CNY',decisionRefs:['PRICE-V1'],dependencyRefs:['V1']},
  {key:'lead',kind:'PERSON',value:'P1',unit:null,decisionRefs:['PERSON-DECISION']},
 ])
 expect(facts[0]).not.toHaveProperty('version')
 expect(()=>prepareApprovedCommitmentFacts(approved,{...source,projectId:'OTHER'})).toThrow('BID_COMMITMENT_FACT_SOURCE')
 expect(()=>prepareApprovedCommitmentFacts(approved,{...source,scopeRef:'OTHER'})).toThrow('BID_COMMITMENT_FACT_SOURCE')
})

it('carries the original price approval and use decision into commitment coverage',()=>{
 const request={...scope,approvalRef:'PRICE-V2',version:'V2',rateOnly:false}
 const approval={...request,approverRef:'APPROVER',value:price.value,unit:price.unit,detailRef:'DETAIL-V2'}
 const detail={...request,detailRef:'DETAIL-V2',matchesApproval:true}
 const use={...request,decisionRef:'USE-V2',state:'USABLE' as const}
 const ready=priceCommitmentApproval(price.key,reviewApprovedPrice(request,{...scope,approval,detail,use}))
 const restricted=priceCommitmentApproval(price.key,reviewApprovedPrice(request,{...scope,approval,detail,use:{...use,state:'RESTRICTED'}}))
 if(!ready||!restricted)throw Error('PRICE_APPROVAL_REQUIRED')
 expect(checkCommitmentApprovalCoverage({...scope,fields:[price],approvals:[ready]})).toMatchObject({
  ready:true,fields:[{decisionRefs:['PRICE-V2','USE-V2']}],
 })
 expect(checkCommitmentApprovalCoverage({...scope,fields:[price],approvals:[restricted]}).ready).toBe(false)
})

it('invalidates prepared facts when approval versions, fields or original sources change',()=>{
 const field={...price},approval={...approvedPrice,sourceVersion:'V1'}
 const coverage=checkCommitmentApprovalCoverage({...scope,fields:[field],approvals:[approval]})
 const source={...scope,sourceIds:['S1'],claimId:null}
 const prepared=prepareApprovedCommitmentFacts(coverage,source)
 prepared.assertCurrent()
 source.sourceIds[0]='S2'
 expect.soft(prepared.assertCurrent).toThrow()
 source.sourceIds[0]='S1'
 approval.sourceVersion='V2'
 expect.soft(coverage.assertCurrent).toThrow()
 approval.sourceVersion='V1'
 field.value='1'
 expect.soft(coverage.assertCurrent).toThrow()
})

it('rejects a late page 10 review after the original commitment binding changes',async()=>{
 const input={commitmentRef:'C'}
 const selected={...input,coverage:{...scope,fields:[price],approvals:[approvedPrice]},
  source:{...scope,sourceIds:['S'],claimId:null}}
 const sources={commitmentBasis:{...scope,read:async()=>selected},
  readPriceEvidence:async()=>{throw Error('NO_PRICE')},readSecurityReceipts:async()=>[]}
 const host=createBidResponseScriptHost({generation:1,isLoaded:true,destroyed:false,resolveView:()=>{throw Error('NO_VIEW')}},
  {...scope,scenarioId:'S',asOf:1,rateOnly:false},sources)
 const invoke=()=>host.invoke('bid.response.reviewCommitment',input,new AbortController().signal)
 const proof=await invoke()
 expect(proof).toMatchObject({ready:true,facts:[{key:'fee',value:'0'}]})
 selected.coverage.approvals=[]
 expect.soft(proof.assertCurrent).toThrow()
 selected.coverage.approvals=[approvedPrice]
 selected.coverage.fields=[]
 expect.soft(proof.assertCurrent).toThrow()
 selected.coverage.fields=[price]
 const pending=invoke()
 sources.commitmentBasis={...sources.commitmentBasis}
 await expect(pending).rejects.toThrow('BID_RESPONSE_COMMITMENT_STALE')
})