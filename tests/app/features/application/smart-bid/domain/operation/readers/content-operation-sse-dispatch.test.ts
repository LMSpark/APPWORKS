import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {expect,it,vi} from 'vitest'
import {createContentOperationScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-operation-script-host'
import {SmartBidOperationModule} from '@/views/features/application/smart-bid/domain/operation/agent-module/smart-bid-operation-module'

it('exposes one trusted frontend SSE dispatch command through the current PageRuntime',async()=>{
 const runtime={generation:1,destroyed:false,isLoaded:true,resolveView:()=>undefined}
 const dispatchOperation=vi.fn(async input=>({
  operationId:input.input.operationId,requestKey:input.input.requestKey,parameters:input.input,inputDigest:await hashCanonicalSnapshotText(canonicalSnapshotValue(input.input.inputs)),
  outcome:{sessionId:'SSE-SESSION',turnId:'SSE-TURN',transport:'SSE' as const,state:'SSE_UNKNOWN' as const,dispatched:false},
 }))
 const host=createContentOperationScriptHost(runtime,{
  executeTool:vi.fn(async()=>({ok:true,data:null})),
 },{
  scenarioId:'SPACE',projectId:'P',rootKind:'OperationRoute',assertCurrent:()=>{},dispatchOperation,
 })
 const input={operationId:'39',registrationId:'bid.operation',businessInstanceId:'P',
  runtimeInstanceId:'RUNTIME',requestKey:'Q',prompt:'采用候选',inputs:{revisionId:'REV'}}
 const controller=new AbortController()

 const result=await host.invoke('content.operation.dispatch',input,controller.signal)

 expect(dispatchOperation).toHaveBeenCalledOnce()
 expect(dispatchOperation.mock.calls[0]?.[0]).toMatchObject({input,signal:controller.signal})
 expect(result).toMatchObject({outcome:{sessionId:'SSE-SESSION',state:'SSE_UNKNOWN',transport:'SSE'}})
})

it('does not fall through to direct ClassModel execution when an SSE dispatcher is bound',async()=>{
 const runtime={generation:1,destroyed:false,isLoaded:true,resolveView:()=>undefined}
 const direct=vi.fn(async()=>({receiptRef:'DIRECT'}))
 const dispatchOperation=vi.fn(async input=>({operationId:input.input.operationId,requestKey:input.input.requestKey,
  parameters:input.input,inputDigest:await hashCanonicalSnapshotText(canonicalSnapshotValue(input.input.inputs)),
  outcome:{sessionId:'SSE-SESSION',turnId:'SSE-TURN',transport:'SSE' as const,state:'NO_ACTION_RECEIPT' as const,dispatched:false}}))
 const host=createContentOperationScriptHost(runtime,{executeTool:vi.fn(async()=>({ok:true,data:null}))},{
  scenarioId:'SPACE',projectId:'P',rootKind:'OperationRoute',assertCurrent:()=>{},
  operationModule:new SmartBidOperationModule(direct),dispatchOperation,
 })
 const input={operationId:'39',registrationId:'SmartBidOperationModule',businessInstanceId:'P',
  runtimeInstanceId:'RT',requestKey:'Q',prompt:'采用候选',inputs:{}}

 await host.invoke('content.operation.dispatch',input,new AbortController().signal)

 expect(dispatchOperation).toHaveBeenCalledOnce()
 expect(direct).not.toHaveBeenCalled()
})

it('dispatches through the generated SmartBid ClassModel module instance',async()=>{
 const runtime={generation:1,destroyed:false,isLoaded:true,resolveView:()=>undefined}
 const execute=vi.fn(async()=>({receiptRef:'R1'}))
 const operationModule=new SmartBidOperationModule(execute)
 const host=createContentOperationScriptHost(runtime,{
  executeTool:vi.fn(async()=>({ok:true,data:null})),
 },{
  scenarioId:'SPACE',projectId:'P',rootKind:'OperationRoute',assertCurrent:()=>{},operationModule,
 })
 const input={operationId:'39',registrationId:'SmartBidOperationModule',businessInstanceId:'P',
  runtimeInstanceId:'RT',requestKey:'Q',prompt:'采用候选',inputs:{revisionId:'REV'}}

 const result=await host.invoke('content.operation.dispatch',input,new AbortController().signal)

 expect(result).toMatchObject({operationId:'39',requestKey:'Q',outcome:{receiptRef:'R1'}})
 expect(execute).toHaveBeenCalledExactlyOnceWith(input)
 expect(result).toHaveProperty('assertCurrent')
})

it.each(['input','instance','request','digest'])('rejects a substituted %s before recording an original dispatch',async change=>{
 const input={operationId:'39',registrationId:'SmartBidOperationModule',businessInstanceId:'P',
  runtimeInstanceId:'RT',requestKey:'Q',prompt:'采用候选',inputs:{revisionId:'REV'}}
 const parameters={...input,runtimeInstanceId:change==='instance'?'OTHER':'RT',
  inputs:change==='input'?{revisionId:'OTHER'}:input.inputs}
 const result={operationId:'39',requestKey:change==='request'?'OTHER':'Q',parameters,
  inputDigest:change==='digest'?'a'.repeat(64):await hashCanonicalSnapshotText(canonicalSnapshotValue(parameters.inputs)),
  outcome:{sessionId:'S',turnId:'T',transport:'SSE' as const,state:'ACTION_APPLIED' as const,
   dispatched:true,actionReceipt:{ref:'RESULT'}}}
 const dispatchOperation=vi.fn(async()=>result)
 const host=createContentOperationScriptHost({generation:1,destroyed:false,isLoaded:true,resolveView:()=>undefined},
  {executeTool:vi.fn(async()=>({ok:true,data:null}))},
  {scenarioId:'SPACE',projectId:'P',rootKind:'OperationRoute',assertCurrent:()=>{},dispatchOperation})
 const signal=new AbortController().signal
 await expect(host.invoke('content.operation.dispatch',input,signal)).rejects.toThrow('OPERATION_PAGE_DISPATCH_MISMATCH')
 if(change==='input'||change==='instance'){
  await expect(host.invoke('content.operation.readDispatch',{dispatch:result},signal))
   .resolves.toMatchObject({state:'HANDOFF_UNVERIFIED'})
 }
 expect(dispatchOperation).toHaveBeenCalledOnce()
})
it.each(['request','turn','state','dispatched'])('派发后拒绝矛盾的回执 %s 且不补发',async mode=>{
 const parameters={operationId:'39',registrationId:'SmartBidOperationModule',businessInstanceId:'P',
  runtimeInstanceId:'RT',requestKey:'Q',prompt:'采用候选',inputs:{revisionId:'REV'}}
 const result={operationId:'39',requestKey:'Q',parameters,
  inputDigest:await hashCanonicalSnapshotText(canonicalSnapshotValue(parameters.inputs)),
  outcome:{sessionId:'S',turnId:mode==='turn'?'':'T',transport:'SSE' as const,
   state:mode==='state'?'SSE_UNKNOWN' as const:'ACTION_APPLIED' as const,dispatched:mode!=='dispatched',
   actionReceipt:{requestKey:mode==='request'?'OTHER':'Q'}}}
 const dispatchOperation=vi.fn(async()=>result)
 const host=createContentOperationScriptHost({generation:1,destroyed:false,isLoaded:true,resolveView:()=>undefined},
  {executeTool:vi.fn(async()=>({ok:true,data:null}))},
  {scenarioId:'SPACE',projectId:'P',rootKind:'OperationRoute',assertCurrent:()=>{},dispatchOperation})
 await expect(host.invoke('content.operation.dispatch',parameters,new AbortController().signal))
  .rejects.toThrow('OPERATION_PARAMETER_SCOPE')
 expect(dispatchOperation).toHaveBeenCalledOnce()
})
