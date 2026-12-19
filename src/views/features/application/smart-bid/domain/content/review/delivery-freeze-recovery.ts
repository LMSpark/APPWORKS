/**
 * @module app:views/features/application/smart-bid/domain/content/review/delivery-freeze-recovery
 * 职责：核对第48项原冻结结果，随原读取权限和记录版本失效。
 * 边界：仅依据同一请求与当前可读回执恢复，结果未知时禁止自动重发。
 * AI用途：按企业、义务组和请求摘要区分冻结、未生效和待核。
 */
import {verifyDeliverySelectionDigests} from './delivery-selection-digest'
import {canonicalSnapshotValue} from '../revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '../references/snapshot-reference-values'

/**
 * 含成员及整组选件摘要的冻结回读记录。
 * @property memberSetHash 核对成员集合是否完整一致的摘要。
 * @property selectionHash 核对原选择集合与提交时内容是否一致的摘要。
 */
type Record=Parameters<typeof verifyDeliverySelectionDigests>[0]
/** 由义务组范围、原请求键及摘要共同标识的冻结请求。 */
type Request=Pick<Record,'groupScope'|'requestKey'|'requestDigest'>
/** 原请求的冻结记录、未生效终结依据或未知状态。 */
type AuthorityResult=Readonly<{
  /** 本次需要与回执逐项配对的原请求。 */
  request:Request;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 用于区分当前处理结果与未决情况。 */
   status:'FROZEN';record:Record}>|
 Readonly<{
   /** 用于区分当前处理结果与未决情况。 */
   status:'NOT_EFFECTIVE';terminalRef:string}>|
 Readonly<{
   /** 用于区分当前处理结果与未决情况。 */
   status:'UNKNOWN'
 }>
)

/** 空回读保持未知，只有原请求的权威终结才能确认未生效。 */
export async function readOriginalDeliveryFreeze(input:Request,
 source:Readonly<{lookup:(request:Request)=>Promise<AuthorityResult|undefined>;assertCurrent:()=>void}>){
 source.assertCurrent()
 const request=Object.freeze({...input,groupScope:Object.freeze({...input.groupScope})})
 const {enterpriseId,projectId,lotId,roundId,stageId,obligationGroupId}=request.groupScope
 if(![enterpriseId,projectId,lotId,roundId,stageId,obligationGroupId,request.requestKey].every(identity)||
  !/^[a-f0-9]{64}$/u.test(request.requestDigest))throw Error('DELIVERY_FREEZE_REQUEST_SCOPE')
 const signature=(value:Request)=>canonicalSnapshotValue({
  groupScope:value.groupScope,requestKey:value.requestKey,requestDigest:value.requestDigest,
 })
 const result=await source.lookup(request)
 const expected=signature(request),status=result?.status
 const terminal=result?.status==='NOT_EFFECTIVE'?result.terminalRef:undefined
 const frozen=result?.status==='FROZEN'?canonicalSnapshotValue(result.record):undefined
 const assertCurrent=()=>{
  source.assertCurrent()
  result?.assertCurrent()
  if(signature(input)!==expected||result?.status!==status||result&&signature(result.request)!==expected)
   throw Error('DELIVERY_FREEZE_REQUEST_SCOPE')
  if(result?.status==='NOT_EFFECTIVE'&&result.terminalRef!==terminal)throw Error('DELIVERY_FREEZE_TERMINAL_EVIDENCE')
  if(result?.status==='FROZEN'&&canonicalSnapshotValue(result.record)!==frozen)throw Error('DELIVERY_FREEZE_SELECTION_CHANGED')
 }
 assertCurrent()
 if(!result)return Object.freeze({status:'UNKNOWN' as const,assertCurrent})

 if(result.status==='UNKNOWN')return Object.freeze({status:result.status,assertCurrent})
 if(result.status==='NOT_EFFECTIVE'){
  if(!identity(result.terminalRef))throw Error('DELIVERY_FREEZE_TERMINAL_EVIDENCE')
  return Object.freeze({status:result.status,terminalRef:result.terminalRef,assertCurrent})
 }
 const record=structuredClone(result.record)
 if(signature(record)!==signature(request))throw Error('DELIVERY_FREEZE_REQUEST_SCOPE')
 await verifyDeliverySelectionDigests(record)
 assertCurrent()
 const immutable=Object.freeze({...record,groupScope:Object.freeze(record.groupScope),members:Object.freeze(record.members.map(member=>Object.freeze(member))),
  targetBasisRefs:Object.freeze(record.targetBasisRefs),compatibilityRefs:Object.freeze(record.compatibilityRefs),
  checkedStateRefs:Object.freeze(record.checkedStateRefs)})
 return Object.freeze({status:result.status,record:immutable,assertCurrent})
}
