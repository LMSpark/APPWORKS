import {createResourceAllocationScriptHost} from '@/views/features/application/smart-bid/authority/resource-allocation-script-host'
import {expect,it} from 'vitest'
import {checkResourceAllocationRelease} from '@/views/features/application/smart-bid/domain/content/references/resource-use/resource-allocation-release'

const allocation={enterpriseId:'E',projectId:'P',allocationRef:'A'}
const input={allocation,effectiveAt:10,obligationRefs:['OB'],assertCurrent:()=>{}}
const evidence={...allocation,obligationRef:'OB',evidenceRef:'END',endedAt:10,assertCurrent:()=>{}}

it('keeps occupancy until there is evidence the original obligation ended',()=>{
 expect(checkResourceAllocationRelease({...input,evidence:[]})).toEqual({state:'KEEP_OCCUPIED',pending:['OB']})
 expect(checkResourceAllocationRelease({...input,evidence:[{...evidence,endedAt:11}]})).toEqual({
  state:'KEEP_OCCUPIED',pending:['OB'],
 })
 expect(checkResourceAllocationRelease({...input,evidence:[evidence]})).toEqual({
  state:'READY_FOR_RELEASE_DECISION',allocationRef:'A',effectiveAt:10,evidenceRefs:['END'],
 })
})

it('rejects evidence from another project or an obsolete query',()=>{
 expect(()=>checkResourceAllocationRelease({...input,evidence:[{...evidence,projectId:'OTHER'}]}))
  .toThrow('BID_RESOURCE_RELEASE_SCOPE')
 expect(()=>checkResourceAllocationRelease({...input,evidence:[{...evidence,assertCurrent:()=>{throw Error('STALE')}}]}))
  .toThrow('STALE')
})

it('keeps the release check bound to the exact termination evidence originally read',async()=>{
 let current=true
 const items=[{...evidence,assertCurrent:()=>{if(!current)throw Error('END_STALE')}}]
 const original={...input,evidence:items,complete:false}
 const host=createResourceAllocationScriptHost({generation:1,isLoaded:true,destroyed:false},
  {...allocation,assertCurrent:()=>{}},{readSnapshot:async()=>{throw Error('NO_SNAPSHOT')},readRelease:async()=>original})
 const check=()=>host.invoke('bid.resources.checkRelease',{allocationRef:'A'},new AbortController().signal)
 await expect(check()).resolves.toMatchObject({state:'PENDING'})
 original.complete=true
 const ready=await check()
 expect(ready).toMatchObject({state:'READY_FOR_RELEASE_DECISION',evidenceRefs:['END']})
 items.splice(0)
 current=false
 expect(()=>ready.assertCurrent()).toThrow('END_STALE')
 await expect(check()).resolves.toMatchObject({state:'KEEP_OCCUPIED',pending:['OB']})
})
it('withdraws release readiness after a changed selection, obligation or termination time',async()=>{
 const selection={allocationRef:'A'}
 const proof={...evidence}
 const source={...input,obligationRefs:['OB'],evidence:[proof],complete:true}
 const host=createResourceAllocationScriptHost({generation:1,isLoaded:true,destroyed:false},
  {...allocation,assertCurrent:()=>{}},{readSnapshot:async()=>{throw Error('NO_SNAPSHOT')},readRelease:async()=>source})
 const check=()=>host.invoke('bid.resources.checkRelease',selection,new AbortController().signal)
 const pending=check()
 selection.allocationRef='B'
 await expect.soft(pending).rejects.toThrow('BID_RESOURCE_ALLOCATION_PAGE_STALE')
 selection.allocationRef='A'
 const ready=await check()
 expect(ready.state).toBe('READY_FOR_RELEASE_DECISION')
 proof.endedAt=11
 expect.soft(()=>ready.assertCurrent()).toThrow('BID_RESOURCE_ALLOCATION_PAGE_STALE')
 expect((await check()).state).toBe('KEEP_OCCUPIED')
 proof.endedAt=10
 source.obligationRefs.push('NEW')
 expect.soft(()=>ready.assertCurrent()).toThrow('BID_RESOURCE_ALLOCATION_PAGE_STALE')
 expect(await check()).toMatchObject({state:'KEEP_OCCUPIED',pending:['NEW']})
})
