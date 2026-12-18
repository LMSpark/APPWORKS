import {expect,it} from 'vitest'
import {prepareCommitmentFactRegistration,recoverCommitmentFactRegistration} from '@/views/features/application/smart-bid/domain/content/references/commercial/commitment-fact-registration'

it('recovers only the original append request and requires a complete receipt',async()=>{
 const assertCurrent=()=>{}
 const fact={projectId:'P',scopeRef:'LOT',key:'A',kind:'PRICE' as const,value:'0',unit:'CNY',
  claimId:null,sourceIds:['SRC'],decisionRefs:['APPROVAL'],dependencyRefs:[]}
 const prepared=await prepareCommitmentFactRegistration({facts:[fact,{...fact,key:'B'}],assertCurrent},'Q')
 const reversed=await prepareCommitmentFactRegistration({facts:[{...fact,key:'B'},fact],assertCurrent},'Q')
 expect(reversed.request).toEqual(prepared.request)
 const original=structuredClone({request:prepared.request,factKeys:prepared.factKeys})
 const receipt={request:original.request,state:'REGISTERED' as const,assertCurrent,versions:[
  {key:'A',id:'FA',version:1},{key:'B',id:'FB',version:2},
 ]}
 expect(await recoverCommitmentFactRegistration(original,{lookup:async()=>undefined,assertCurrent})).toMatchObject({state:'UNKNOWN'})
 expect(await recoverCommitmentFactRegistration(original,{lookup:async()=>receipt,assertCurrent}))
  .toMatchObject({state:'REGISTERED',versions:receipt.versions})
 await expect(recoverCommitmentFactRegistration(original,{lookup:async()=>({...receipt,versions:receipt.versions.slice(1)}),assertCurrent}))
  .rejects.toThrow('BID_FACT_REGISTRATION_RESULT')
 await expect(recoverCommitmentFactRegistration(original,{lookup:async()=>({...receipt,request:{...receipt.request,requestKey:'OTHER'}}),assertCurrent}))
  .rejects.toThrow('BID_FACT_REGISTRATION_REQUEST')
})

it('requires a unique fact key and stable content while sealing the request',async()=>{
 const fact={projectId:'P',scopeRef:'LOT',key:'A',kind:'PRICE' as const,value:'0',unit:'CNY',
  claimId:null,sourceIds:['SRC'],decisionRefs:['APPROVAL'],dependencyRefs:[]}
 const prepare=(facts:typeof fact[])=>prepareCommitmentFactRegistration({facts,assertCurrent(){}},'Q')
 await expect.soft(prepare([fact,fact])).rejects.toThrow('BID_FACT_REGISTRATION_SCOPE')
 const pending=prepare([fact])
 fact.value='1'
 await expect.soft(pending).rejects.toThrow('BID_FACT_REGISTRATION_SCOPE')
 const prepared=await prepare([fact])
 fact.sourceIds[0]='OTHER'
 expect(prepared.assertCurrent).toThrow('BID_FACT_REGISTRATION_SCOPE')
})

it('withdraws original evidence when the request or returned fact version changes',async()=>{
 const request={projectId:'P',requestKey:'Q',requestDigest:'a'.repeat(64)}
 const original={request,factKeys:['A']}
 const item={key:'A',id:'F',version:0}
 const receipt={request:{...request},state:'REGISTERED' as const,versions:[item],assertCurrent(){}}
 const read=()=>recoverCommitmentFactRegistration(original,{lookup:async()=>receipt,assertCurrent(){}})
 const pending=read()
 original.factKeys=['B']
 await expect.soft(pending).rejects.toThrow('BID_FACT_REGISTRATION_REQUEST')
 original.factKeys=['A']
 const proof=await read()
 item.version=1
 expect.soft(proof.assertCurrent).toThrow('BID_FACT_REGISTRATION_RESULT')
 item.version=0
 request.requestKey='OTHER'
 expect.soft(proof.assertCurrent).toThrow('BID_FACT_REGISTRATION_REQUEST')
 request.requestKey='Q'
 Reflect.set(receipt,'state','INVALID')
 await expect(read()).rejects.toThrow('BID_FACT_REGISTRATION_RESULT')
})

it('keeps missing and terminal results tied to the original request',async()=>{
 const request={projectId:'P',requestKey:'Q',requestDigest:'a'.repeat(64)}
 const input={request,factKeys:['A','B']}
 const missing=await recoverCommitmentFactRegistration(input,{lookup:async()=>undefined,assertCurrent(){}})
 input.factKeys.reverse()
 expect(missing.assertCurrent).not.toThrow()
 const terminal={request,state:'NOT_EFFECTIVE' as const,terminalRef:'T',assertCurrent(){}}
 const proof=await recoverCommitmentFactRegistration(input,{lookup:async()=>terminal,assertCurrent(){}})
 terminal.terminalRef='OTHER'
 expect(proof.assertCurrent).toThrow('BID_FACT_REGISTRATION_RESULT')
 input.factKeys[0]='A'
 expect(missing.assertCurrent).toThrow('BID_FACT_REGISTRATION_REQUEST')
})
