/**
 * @module app:views/features/application/smart-bid/followup/tender-change-call-reader
 * 职责：动作23按原试次回查明确登记的条款读取记录。
 * 边界：实际引用和变动处置分别核对，缺少处置不抹去已证引用。
 * AI用途：用条款谱系及版本定位实际读过该条款的结果。
 */
import {snapshotReferenceFields,snapshotReferenceIdentity as identity,visitSnapshotReferences}
 from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {isRecord} from '@spark-appworks/spark-utils'
import type {ContentRevisionReadHost} from '../authoring/model/content-revision-reader'

const keys=['projectId','runId','attemptRef','requestKey'] as const
const fields=['actualRequirementReads']
const dispositionField='changeDispositions'
const error='TENDER_CHANGE_CALL_EVIDENCE'
/** 绑定项目、运行、试次与请求键的调用范围。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 关联同一轮执行与结果的标识。 */
    runId:string;
    /** 按原始尝试关联请求、回执和后续核验。 */
    attemptRef:string;
  /** 用于关联本次请求、回执和独立复核的正式键。 */
  requestKey:string
}>

function captureReference(value:unknown){
 const {callRef,resultRef,fieldPath,lineageId,version}=snapshotReferenceFields(value,
  ['callRef','resultRef','fieldPath','lineageId','version'],error)
 if(!identity(callRef)||!identity(resultRef)||!identity(fieldPath)||!identity(lineageId)||!identity(version))throw Error(error)
 return Object.freeze({callRef,resultRef,fieldPath,lineageId,version})
}

function captureDisposition(value:unknown){
 const {addendumId,changeId,resultRef,decisionRef,ownerRef,reason,decision}=snapshotReferenceFields(value,
  ['addendumId','changeId','resultRef','decisionRef','ownerRef','reason','decision'],error)
 if(!identity(addendumId)||!identity(changeId)||!identity(resultRef)||!identity(decisionRef)||!identity(ownerRef)||
  typeof reason!=='string'||!reason.trim()||(decision!=='REDO'&&decision!=='RECHECK'&&decision!=='REUSE'))throw Error(error)
 return Object.freeze({addendumId,changeId,resultRef,decisionRef,ownerRef,reason,decision})
}

/** 从本次查询中核验可读的原引用及处置字段。 */
export function captureTenderChangeCallEvidence(row:Readonly<Record<string,unknown>>,captureFields:(fields:readonly string[])=>()=>void){
 const assertCurrent=captureFields(fields)
 assertCurrent()
 const raw=row['actualRequirementReads']
 if(raw===null||raw===undefined)return Object.freeze({state:'UNKNOWN' as const,assertCurrent})
 const items:Array<ReturnType<typeof captureReference>>=[],seen=new Set<string>()
 visitSnapshotReferences(raw,value=>{
  const item=captureReference(value)
  const key=JSON.stringify([item.callRef,item.resultRef,item.fieldPath,item.lineageId,item.version])
  if(seen.has(key))throw Error(error)
  seen.add(key)
  items.push(item)
 },error)
 const rawDispositions=row[dispositionField]
 let dispositions:ReadonlyArray<ReturnType<typeof captureDisposition>>=[]
 let assertDispositions=assertCurrent
 if(rawDispositions!==null&&rawDispositions!==undefined){
  try{
   const proof=captureFields([dispositionField])
   proof()
   const entries:Array<ReturnType<typeof captureDisposition>>=[]
   visitSnapshotReferences(rawDispositions,value=>{entries.push(captureDisposition(value))},error)
   dispositions=entries
   assertDispositions=proof
  }catch{
   // Missing disposition evidence must not invalidate independently authorized call references.
   assertCurrent()
  }
 }
 return Object.freeze({state:'REGISTERED' as const,items:Object.freeze(items),dispositions:Object.freeze(dispositions),
  assertCurrent:()=>{assertCurrent();assertDispositions()}})
}

/** 缺失清单表示待取得原引用，运行参数只来自调用方显式上下文。 */
export function readTenderChangeCallReferences(host:ContentRevisionReadHost,scope:Scope,input:unknown){
 host.assertCurrent()
 if(![scope.projectId,scope.runId,scope.attemptRef,scope.requestKey].every(identity)||
  scope.projectId!==host.projectId||!isRecord(input)||
  keys.some(key=>input[key]!==scope[key]))throw Error(error)
 if(input['actualRequirementReads']===undefined)return Object.freeze({state:'UNKNOWN' as const,assertCurrent:host.assertCurrent})
 return captureTenderChangeCallEvidence(input,required=>{
  void required
  return host.assertCurrent
 })
}
