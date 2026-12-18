import {expect,it} from 'vitest'
import {recoverProductionRequest} from '@/views/features/application/smart-bid/domain/content/review/production/production-recovery'

const request={projectId:'P',documentId:'DOC',revisionId:'R',requestKey:'Q',inputDigest:'a'.repeat(64),purpose:'FORMAL' as const}
const assertCurrent=()=>{}
const receipt={request,state:'COMPLETED' as const,assertCurrent,
 files:[{producedFileId:'F',productionRequestRef:'PROD',fileHash:'b'.repeat(64),completedScopeRefs:['SECTION']}]}

it('keeps current production results attached to the original request',async()=>{
 expect(await recoverProductionRequest(request,{lookup:async()=>undefined,assertCurrent})).toMatchObject({state:'UNKNOWN'})
 expect(await recoverProductionRequest(request,{lookup:async()=>({...receipt,state:'IN_PROGRESS'}),assertCurrent}))
  .toMatchObject({state:'IN_PROGRESS'})
 expect(await recoverProductionRequest(request,{lookup:async()=>receipt,assertCurrent}))
  .toMatchObject({state:'COMPLETED',files:[{producedFileId:'F'}],requiresFileVerification:true})
 await expect(recoverProductionRequest(request,{lookup:async()=>({...receipt,request:{...request,requestKey:'OTHER'}}),assertCurrent}))
  .rejects.toThrow('BID_PRODUCTION_RECOVERY_SCOPE')
})

it('invalidates recovery when the original key, partial output or terminal evidence changes',async()=>{
 const query={...request}
 const unknown=recoverProductionRequest(query,{lookup:async()=>undefined,assertCurrent})
 query.requestKey='OTHER'
 await expect.soft(unknown).rejects.toThrow('BID_PRODUCTION_RECOVERY_SCOPE')
 const partial={...receipt,state:'PARTIAL' as const,files:structuredClone(receipt.files),missingScopeRefs:['ATTACHMENT']}
 const result=await recoverProductionRequest(request,{lookup:async()=>partial,assertCurrent})
 partial.missingScopeRefs[0]='OTHER'
 expect.soft(result.assertCurrent).toThrow('BID_PRODUCTION_RECOVERY_RECEIPT')
 partial.missingScopeRefs[0]='ATTACHMENT'
 partial.files.pop()
 expect.soft(result.assertCurrent).toThrow('BID_PRODUCTION_RECOVERY_RECEIPT')
 const terminal={request,state:'NOT_EFFECTIVE' as const,terminalRef:'STOP',assertCurrent}
 const stopped=await recoverProductionRequest(request,{lookup:async()=>terminal,assertCurrent})
 terminal.terminalRef='OTHER'
 expect.soft(stopped.assertCurrent).toThrow('BID_PRODUCTION_RECOVERY_RECEIPT')
})

it('retains missing scopes for partial output and rejects overlapping scopes',async()=>{
 const recover=(missingScopeRefs:readonly string[])=>recoverProductionRequest(request,{
  lookup:async()=>({...receipt,state:'PARTIAL',missingScopeRefs}),assertCurrent,
 })
 await expect(recover(['ATTACHMENT'])).resolves.toMatchObject({state:'PARTIAL',files:[{producedFileId:'F',completedScopeRefs:['SECTION']}],
  missingScopeRefs:['ATTACHMENT'],requiresFileVerification:true})
 await expect(recover(['SECTION'])).rejects.toThrow('BID_PRODUCTION_RECOVERY_RECEIPT')
})
