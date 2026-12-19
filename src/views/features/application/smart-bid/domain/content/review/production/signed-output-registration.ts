/**
 * @module app:views/features/application/smart-bid/domain/content/review/production/signed-output-registration
 * 职责：动作41按原签署回执关联签前件与实际签后文件。
 * 边界：签前件与签后件按原签署操作关联，验签结论独立取得。
 * AI用途：按签署位置、签署人和签前摘要匹配签后实件。
 */
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'
import {captureOutputBytes} from './verified-output-bytes'
import type {recoverSignatureRequest} from '../submission/signature-request'

/** 签前件与签后件共用的项目、文档和修订范围。 */
type FileScope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 标识要检查或交付的文档，版本另行核对。 */
    documentId:string;
    /** 定位本次明确采用的修订，不能按最近更新时间替换。 */
    revisionId:string
  }>
/** 签署操作关联的原件摘要与签后资源版本及摘要。 */
type SignedReceipt=FileScope&Readonly<{
 /** 追溯本次签署所对应的原操作。 */
 signatureOperationRef:string;
   /** 定位本次签署产生的正式记录。 */
   signatureRecordId:string;
   /** 签署前用于核对来源的原文件标识。 */
   originalFileId:string;
   /** 核对签署前原对象内容的摘要。 */
   originalHash:string
 /** 定位签署完成的目标对象。 */
 signedObjectRef:string;
   /** 标识所引用资源的具体版本，禁止按名称代换。 */
   resourceVersionId:string;
   /** 核对目标文件内容是否发生变化的摘要。 */
   fileHash:string;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
/** 按原签署请求回读且已确认签署的办理结果。 */
type Recovered=Extract<Awaited<ReturnType<typeof recoverSignatureRequest>>,{state:'SIGNED'}>

/** 只准备签后登记，签署和验签分别消费各自的原办理凭据。 */
export async function prepareSignedOutputRegistration(
 original:FileScope&Readonly<{producedFileId:string;objectVersion:string;versionHash:string;assertCurrent:()=>void}>,
 receipt:SignedReceipt,{recovered,open}:Readonly<{recovered:Recovered;
 open:(input:Readonly<{projectId:string;resourceVersionId:string}>)=>Promise<Readonly<{
  projectId:string;resourceVersionId:string;bytes:ArrayBuffer;assertCurrent:()=>void
 }>>}>,
){
 const {projectId,documentId,revisionId,signatureOperationRef,signatureRecordId,originalFileId,originalHash,
  signedObjectRef,resourceVersionId,fileHash}=receipt
 const record=Object.freeze({projectId,documentId,revisionId,signatureOperationRef,signatureRecordId,originalFileId,
  originalHash,signedObjectRef,resourceVersionId,fileHash})
 const {requestKey,requestDigest,objectVersion,signerRef,positionRef}=recovered.request
 const signing=Object.freeze({requestKey,requestDigest,objectVersion,signerRef,positionRef})
 const assertOrigin=()=>{
  original.assertCurrent()
  receipt.assertCurrent()
  recovered.assertCurrent()
  if(original.projectId!==projectId||original.documentId!==documentId||original.revisionId!==revisionId||
   original.producedFileId!==originalFileId||original.versionHash!==originalHash||
   recovered.request.projectId!==projectId||recovered.request.objectKind!=='FILE'||
   recovered.request.objectRef!==originalFileId||recovered.request.objectVersion!==original.objectVersion||
   recovered.request.objectHash!==originalHash||
   recovered.operationRef!==signatureOperationRef||recovered.signatureRecordId!==signatureRecordId||
   recovered.signedObjectRef!==signedObjectRef||recovered.signedObjectHash!==fileHash||
   recovered.request.requestKey!==requestKey||recovered.request.requestDigest!==requestDigest||
   recovered.request.objectVersion!==objectVersion||recovered.request.signerRef!==signerRef||recovered.request.positionRef!==positionRef||
   receipt.projectId!==projectId||receipt.documentId!==documentId||receipt.revisionId!==revisionId||
   receipt.signatureOperationRef!==signatureOperationRef||receipt.signatureRecordId!==signatureRecordId||
   receipt.originalFileId!==originalFileId||receipt.originalHash!==originalHash||receipt.signedObjectRef!==signedObjectRef||
   receipt.resourceVersionId!==resourceVersionId||receipt.fileHash!==fileHash)
   throw Error('BID_SIGNED_OUTPUT_SCOPE')
 }
 assertOrigin()
 if(![projectId,documentId,revisionId,signatureOperationRef,signatureRecordId,originalFileId,resourceVersionId].every(identity)||
  ![originalHash,fileHash].every(hash=>/^[a-f0-9]{64}$/u.test(hash))||fileHash===originalHash)
  throw Error('BID_SIGNED_OUTPUT_SCOPE')
 const resource=await open(Object.freeze({projectId,resourceVersionId}))
 const assertResource=()=>{
  assertOrigin()
  resource.assertCurrent()
  if(resource.projectId!==projectId||resource.resourceVersionId!==resourceVersionId)throw Error('BID_SIGNED_OUTPUT_RESOURCE')
 }
 const assertCurrent=await captureOutputBytes(resource,fileHash,{assertResource,error:'BID_SIGNED_OUTPUT_HASH'})
 return Object.freeze({record:Object.freeze({...record,signing}),assertCurrent})
}
