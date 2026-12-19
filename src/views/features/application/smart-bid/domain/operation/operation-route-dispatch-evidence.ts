/**
 * @module app:views/features/application/smart-bid/domain/operation/operation-route-dispatch-evidence
 * 职责：第05项按原试次回读实际发送的工艺 JSON，核对已冻结输入。
 * 边界：摘要匹配仅证明内容摘要一致。明细不可读时不推断实发目录，不重发请求。
 * AI用途：按原项目、试次、请求键及配置锁核对实发凭据与输入原文。
 */
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../content/revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '../content/references/snapshot-reference-values'
import type {verifyOperationRouteReturn} from './operation-route-return'

/** 原试次的项目、请求、目标摘要与配置锁，和返回核验共用。 */
type Scope=Parameters<typeof verifyOperationRouteReturn>[0]
/** 原派发回读结果，区分未知与已登记，实际输入明细按读权提供。 */
type Readback=Scope&Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'DISPATCH_RECORDED';dispatchRef:string;actualInputDigest:string;input?:unknown}>|
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'UNKNOWN'
 }>
)

/** 空回读保留未知；仅有摘要也只证明摘要匹配，明细仍按原读权。 */
export async function verifyOriginalOperationRouteDispatch(scope:Scope,receipt:Readback,source:Readonly<{
 expectedInputDigest:string;assertCurrent:()=>void
}>){
 const assertSource=()=>{source.assertCurrent();receipt.assertCurrent()}
 assertSource()
 const fixedScope=Object.freeze({...scope})
 const {expectedInputDigest}=source
 const fields=['runId','attemptRef','requestKey','projectId','targetDigest','configurationLockHash'] as const
 const error='OPERATION_ROUTE_DISPATCH_SCOPE'
 const digest=(value:unknown)=>typeof value==='string'&&/^[a-f0-9]{64}$/u.test(value)
 if(fields.some(key=>!identity(fixedScope[key])||fixedScope[key]!==receipt[key])||
  ![fixedScope.targetDigest,fixedScope.configurationLockHash,expectedInputDigest].every(digest))throw Error(error)
 if(!['UNKNOWN','DISPATCH_RECORDED'].includes(receipt.state))throw Error(error)
 const {state}=receipt
 const assertOriginal=()=>{
  assertSource()
  if(receipt.state!==state||fields.some(key=>fixedScope[key]!==receipt[key]))throw Error(error)
 }
 if(receipt.state==='UNKNOWN')return Object.freeze({state:'UNKNOWN' as const,assertCurrent:assertOriginal})
 const {dispatchRef,actualInputDigest}=receipt
 if(!identity(dispatchRef)||!digest(actualInputDigest))throw Error(error)
 const inputJson=receipt.input===undefined?null:canonicalSnapshotValue(receipt.input)
 const assertCurrent=()=>{
  assertOriginal()
  if(receipt.dispatchRef!==dispatchRef||receipt.actualInputDigest!==actualInputDigest||
   (receipt.input===undefined?null:canonicalSnapshotValue(receipt.input))!==inputJson)throw Error(error)
 }
 if(inputJson!==null&&await hashCanonicalSnapshotText(inputJson)!==actualInputDigest)
  throw Error('OPERATION_ROUTE_DISPATCH_DIGEST')
 assertCurrent()
 return Object.freeze({state:actualInputDigest===expectedInputDigest?'MATCHED':'MISMATCHED',
  dispatchRef,actualInputDigest,inputJson,scope:fixedScope,assertCurrent})
}
