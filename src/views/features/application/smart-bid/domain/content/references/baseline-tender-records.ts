/**
 * @module app:views/features/application/smart-bid/domain/content/references/baseline-tender-records
 * 职责：校验基线固定的核定记录引用。
 * 边界：仅校验核定记录的定位和摘要，不授予使用权。
 * AI用途：按来源批次、种类和序号定位核定记录，再比对版本及摘要。
 */
import {snapshotReferenceFields,snapshotReferenceIdentity,visitSnapshotReferences} from './snapshot-reference-values'

/** 核验原来源引用，实际存在性与核定权由业务宿主确认。 */
export function readTenderRecordReference(item:unknown){
 const error='BASELINE_TENDER_RECORD_MODEL'
  const fields=snapshotReferenceFields(item,['runId','type','ordinal','recordVersion','recordHash'],error)
  const {runId,type,ordinal,recordVersion,recordHash}=fields
  if(!snapshotReferenceIdentity(runId)||!snapshotReferenceIdentity(type)||!snapshotReferenceIdentity(recordVersion)
   ||typeof ordinal!=='number'||!Number.isSafeInteger(ordinal)||ordinal<0
   ||typeof recordHash!=='string'||!/^[0-9a-f]{64}$/u.test(recordHash))throw Error(error)
 return Object.freeze({
   /** 关联同一轮执行与结果的标识。 */
   runId,
   /** 决定本次业务记录适用的处理规则。 */
   type,
   /** 同组明细中用于还原先后次序的序号。 */
   ordinal,
   /** 配对原始记录和独立回读的版本。 */
   recordVersion,
   /** 用于比较原记录与回读内容的摘要。 */
   recordHash})
}
/** 基线固定的来源批次、记录类型、序号、版本及内容摘要。 */
type TenderRecord=ReturnType<typeof readTenderRecordReference>
const referenceKey=({runId,type,ordinal}:TenderRecord)=>JSON.stringify([runId,type,ordinal])

/** 核验整份固定引用目录并返回原记录版。 */
export function readBaselineTenderRecords(value:unknown):ReadonlyMap<string,TenderRecord>{
 const versions=new Map<string,TenderRecord>()
 visitSnapshotReferences(value,item=>{
  const record=readTenderRecordReference(item),key=referenceKey(record)
  if(versions.has(key))throw Error('BASELINE_TENDER_RECORD_DUPLICATE')
  versions.set(key,record)
 },'BASELINE_TENDER_RECORD_MODEL')
 return versions
}

/** 核验整份固定引用目录。 */
export function assertBaselineTenderRecords(value:unknown):void {
 readBaselineTenderRecords(value)
}
/** 精确核对核定版和摘要，不回退到同序号的其它版本。 */
export function assertBaselineTenderRecordMember(value:unknown,selected:unknown):void {
 const expected=readTenderRecordReference(selected),record=readBaselineTenderRecords(value).get(referenceKey(expected))
 if(record?.recordVersion!==expected.recordVersion||record.recordHash!==expected.recordHash)throw Error('BASELINE_TENDER_RECORD_MISSING')
}
