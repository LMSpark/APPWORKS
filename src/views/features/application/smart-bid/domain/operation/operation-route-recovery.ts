/**
 * @module app:views/features/application/smart-bid/domain/operation/operation-route-recovery
 * 职责：从原冻结清单只读回查路线试次的实际输入及返回。
 * 边界：依据原调用清单和回执核对结果，正式办理记录由原服务持有。
 * AI用途：判断原试次能否沿原回执继续处理。
 */
import type {freezeOperationRouteContext} from './operation-route-context'
import {verifyOriginalOperationRouteDispatch} from './operation-route-dispatch-evidence'
import {verifyDispatchedOperationRouteReturn} from './operation-route-return'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../content/revision-snapshot-hash'
import {isRecord} from '@spark-appworks/spark-utils'

/** 原调用固定的输入、工具版本和证据清单。 */
type Manifest=Pick<Awaited<ReturnType<typeof freezeOperationRouteContext>>,
 'scope'|'guideRef'|'guideVersionRef'|'guideDigest'|'usable'|'manifestJson'|'manifestDigest'|'inputDigest'|'assertCurrent'>&
 Partial<Pick<Awaited<ReturnType<typeof freezeOperationRouteContext>>,'requirementReads'>>
/** 原办理发出的请求及其回查凭据。 */
type Dispatch=Parameters<typeof verifyOriginalOperationRouteDispatch>[1]
/** 原调用返回并用于核验的结果证据。 */
type Result=Parameters<typeof verifyDispatchedOperationRouteReturn>[1]

/** 回查前核冻结原文；条款投影与原文不一致时不得证明实际取材。 */
async function readFrozenAttempt(manifest:Manifest){
 const {manifestJson,manifestDigest,inputDigest,guideRef,guideVersionRef,guideDigest}=manifest
 const scope=Object.freeze({...manifest.scope})
 const error='OPERATION_ROUTE_RECOVERY_CONTEXT_REQUIRED'
 if(!manifest.usable||inputDigest===null||await hashCanonicalSnapshotText(manifestJson)!==manifestDigest)throw Error(error)
 const record:unknown=JSON.parse(manifestJson)
 const expected={...scope,guideRef,guideVersionRef,guideDigest}
 if(!isRecord(record)||Object.entries(expected).some(([key,value])=>record[key]!==value)||
  typeof record['inputJson']!=='string'||await hashCanonicalSnapshotText(record['inputJson'])!==inputDigest)throw Error(error)
 const refs=manifest.requirementReads?.map(item=>Object.freeze({...item}))
 const requirementReads=refs?.length&&Array.isArray(record['requirementReads'])&&
  canonicalSnapshotValue(refs)===canonicalSnapshotValue(record['requirementReads'])?refs:undefined
 return {scope,inputDigest,requirementReads,guideRef,guideVersionRef,guideDigest}
}

/** 原记录尚未取得时保留未知，回查不触发任务重发。 */
export async function recoverOperationRouteAttempt(manifest:Manifest,source:Readonly<{
 readDispatch:(input:Manifest['scope'])=>Promise<Dispatch|undefined>
 readResult:(input:Manifest['scope'])=>Promise<Result|undefined>
 guide:Parameters<typeof verifyDispatchedOperationRouteReturn>[2]&Readonly<{guideVersionRef:string;guideDigest:string}>
 assertCurrent:()=>void
}>){
 manifest.assertCurrent()
 source.assertCurrent()
 const {scope,inputDigest,requirementReads,guideRef,guideVersionRef,guideDigest}=await readFrozenAttempt(manifest)
 const assertCurrent=()=>{
  manifest.assertCurrent()
  source.assertCurrent()
  source.guide.assertGuideCurrent()
  if(guideRef!==source.guide.guideRef||guideDigest!==source.guide.guideDigest||
   guideVersionRef!==source.guide.guideVersionRef||scope.configurationLockHash!==source.guide.configurationLockHash)
   throw Error('OPERATION_ROUTE_RETURN_GUIDE_SCOPE')
 }
 assertCurrent()
 // 仅用已核对的试次读取实发与原返回。
 const sent=await source.readDispatch(scope)
 assertCurrent()
 if(sent===undefined)return Object.freeze({state:'DISPATCH_UNKNOWN' as const,assertCurrent})
 const dispatch=await verifyOriginalOperationRouteDispatch(scope,sent,{expectedInputDigest:inputDigest,assertCurrent})
 if(dispatch.state==='UNKNOWN')return Object.freeze({state:'DISPATCH_UNKNOWN' as const,assertCurrent:dispatch.assertCurrent})
 if(dispatch.state!=='MATCHED'||dispatch.inputJson===null)return Object.freeze({state:'DISPATCH_EVIDENCE_REQUIRED' as const,dispatch,assertCurrent:dispatch.assertCurrent})
 const response=await source.readResult(scope)
 dispatch.assertCurrent()
 if(response===undefined)return Object.freeze({state:'RETURN_UNKNOWN' as const,dispatch,assertCurrent:dispatch.assertCurrent})
 const result=await verifyDispatchedOperationRouteReturn(dispatch,response,source.guide)
 const actualInput:unknown=JSON.parse(dispatch.inputJson)

 const actualRequirementReads=result.state==='VERIFIED_CANDIDATE'&&requirementReads?.length&&
  isRecord(actualInput)&&requirementReads.every(reference=>Object.hasOwn(actualInput,reference.fieldPath))?
  Object.freeze(requirementReads.map(reference=>Object.freeze({
   ...reference,callRef:dispatch.dispatchRef,resultRef:result.receiptRef,
  }))):null
 result.assertCurrent()
 return Object.freeze({state:result.state,dispatch,result,actualRequirementReads,assertCurrent:result.assertCurrent})
}
