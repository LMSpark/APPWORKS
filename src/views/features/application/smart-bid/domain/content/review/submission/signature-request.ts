/**
 * @module app:views/features/application/smart-bid/domain/content/review/submission/signature-request
 * 职责：动作46核同版待签对象、签署位置及代表权，生成待办理请求。
 * 边界：签署请求、回执与签后实件分别确认。
 * AI用途：将待签文件或包、签署位置、批准及委托版本绑定到原请求。
 */
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../../revision-snapshot-hash'
import {checkRegisteredAuthorityGrant} from './authority-grant-coverage'

/** 指定项目、对象种类、版本、摘要和签署位置的待签对象。 */
type Target=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 区分本次核验所针对的对象类别。 */
    objectKind:'FILE'|'PACKAGE';
    /** 定位本次事件所作用的原始对象。 */
    objectRef:string;
    /** 锁定本次处理所依据的对象版本。 */
    objectVersion:string;
    /** 核对实际对象与原始记录的内容摘要。 */
    objectHash:string;
    /** 定位本次核验所关联的原始位置。 */
    positionRef:string
  }>
/** 限定签署人、企业、委托、原请求键与时点的签署输入。 */
type Request=Target&Readonly<{
  /** 用于关联本次请求、回执和独立复核的正式键。 */
  requestKey:string;
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId:string;
    /** 指向本次签署对应的签署主体。 */
    signerRef:string;
  /** 用于回读原授权关系的正式标识。 */
  grantId:string;
    /** 原业务动作实际执行的时间。 */
    actionAt:string;
    /** 记录该事实何时已知，独立于业务生效时间。 */
    knownAt:string
  }>
/** 原要求、审定覆盖及本版批准依据。 */
type Basis=Target&Readonly<{
  /** 指向交付或应答所依据的原始要求。 */
  requirementRef:string;
  /** 追溯要求与交付内容间的覆盖依据。 */
  coverageRef:string;
  /** 记录该项目标是否已获审批通过。 */
  approved:boolean;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
const targetKeys=['projectId','objectKind','objectRef','objectVersion','objectHash','positionRef'] as const

/** 实际签署由获准工具办理，此处固定同一请求及使用依据。 */
export async function prepareSignatureRequest(input:Request,basis:Basis,source:Parameters<typeof checkRegisteredAuthorityGrant>[1]){
 basis.assertCurrent()
 if(![...targetKeys.map(key=>input[key]),input.requestKey,input.enterpriseId,input.signerRef,input.grantId,
  basis.requirementRef,basis.coverageRef].every(identity)||!['FILE','PACKAGE'].includes(input.objectKind)||
  !/^[a-f0-9]{64}$/u.test(input.objectHash)||targetKeys.some(key=>basis[key]!==input[key])||basis.approved!==true)
  throw Error('BID_SIGNATURE_TARGET_SCOPE')
 const {projectId,objectKind,objectRef,objectVersion,objectHash,positionRef,requestKey,enterpriseId,signerRef,grantId,actionAt,knownAt}=input
 const grant=checkRegisteredAuthorityGrant({projectId,objectRef,enterpriseId,grantId,representativeId:signerRef,
  action:'SIGN',actionAt,knownAt},source)
 if(grant.state!=='COVERED'||!identity(grant.versionId)||!identity(grant.decisionRef))throw Error('BID_SIGNATURE_AUTHORITY_REQUIRED')
 const record=Object.freeze({projectId,objectKind,objectRef,objectVersion,objectHash,positionRef,requestKey,enterpriseId,signerRef,
  grantId,actionAt,knownAt,requirementRef:basis.requirementRef,coverageRef:basis.coverageRef,
  authorityVersionId:grant.versionId,authorityDecisionRef:grant.decisionRef})
 const assertCurrent=()=>{
  basis.assertCurrent();grant.assertCurrent()
  if(targetKeys.some(key=>basis[key]!==record[key]||input[key]!==record[key])||basis.requirementRef!==record.requirementRef||
   input.requestKey!==requestKey||input.enterpriseId!==enterpriseId||input.signerRef!==signerRef||input.grantId!==grantId||
   input.actionAt!==actionAt||input.knownAt!==knownAt||
   basis.coverageRef!==record.coverageRef||basis.approved!==true)throw Error('BID_SIGNATURE_TARGET_SCOPE')
 }
 const requestDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.signature-request/1',record]))
 assertCurrent()
 return Object.freeze({record,requestDigest,assertCurrent})
}

/** 按原对象、签署人、请求键及摘要定位的签署请求。 */
type OriginalSignature=Target&Readonly<{
  /** 指向本次签署对应的签署主体。 */
  signerRef:string;
  /** 用于关联本次请求、回执和独立复核的正式键。 */
  requestKey:string;
  /** 用于确认核验对象与原请求内容一致的摘要。 */
  requestDigest:string
}>
/** 签后对象与签署凭据、未生效终结或办理中及未知状态。 */
type SignatureResult=Readonly<{
  /** 本次需要与回执逐项配对的原请求。 */
  request:OriginalSignature;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'UNKNOWN'|'IN_PROGRESS'
 }>|
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'NOT_EFFECTIVE';terminalRef:string}>|
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'SIGNED';operationRef:string;signatureRecordId:string;signedObjectRef:string;signedObjectHash:string}>
)
const recoveryKeys=[...targetKeys,'signerRef','requestKey','requestDigest'] as const

/** 只查已发原请求，独立验证签后实件与登记仍由后续动作办理。 */
export async function recoverSignatureRequest(input:OriginalSignature,source:Readonly<{
 lookup:(request:OriginalSignature)=>Promise<SignatureResult|undefined>;assertCurrent:()=>void
}>){
 const request=Object.freeze({...input})
 if(!recoveryKeys.every(key=>identity(request[key]))||!['FILE','PACKAGE'].includes(request.objectKind)||
  ![request.objectHash,request.requestDigest].every(hash=>/^[a-f0-9]{64}$/u.test(hash)))throw Error('BID_SIGNATURE_RECOVERY_SCOPE')
 source.assertCurrent()
 const result=await source.lookup(request)
 const status=result?.state
 const terminal=result?.state==='NOT_EFFECTIVE'?result.terminalRef:undefined
 const signed=result?.state==='SIGNED'?{...result}:undefined
 const assertCurrent=()=>{
  source.assertCurrent()
  result?.assertCurrent()
  if(recoveryKeys.some(key=>input[key]!==request[key]||result&&result.request[key]!==request[key]))
   throw Error('BID_SIGNATURE_RECOVERY_SCOPE')
  if(result?.state!==status||result?.state==='NOT_EFFECTIVE'&&result.terminalRef!==terminal||
   result?.state==='SIGNED'&&(result.operationRef!==signed?.operationRef||result.signatureRecordId!==signed.signatureRecordId||
    result.signedObjectRef!==signed.signedObjectRef||result.signedObjectHash!==signed.signedObjectHash))
   throw Error('BID_SIGNATURE_RECOVERY_RECEIPT')
 }
 assertCurrent()
 if(result===undefined)return Object.freeze({state:'UNKNOWN' as const,assertCurrent})
 if(result.state==='NOT_EFFECTIVE'){
  if(!identity(result.terminalRef))throw Error('BID_SIGNATURE_RECOVERY_RECEIPT')
  return Object.freeze({state:result.state,terminalRef:result.terminalRef,assertCurrent})
 }
 if(result.state==='SIGNED'){
  const {operationRef,signatureRecordId,signedObjectRef,signedObjectHash}=result
  if(![operationRef,signatureRecordId,signedObjectRef].every(identity)||!/^[a-f0-9]{64}$/u.test(signedObjectHash))
   throw Error('BID_SIGNATURE_RECOVERY_RECEIPT')
  return Object.freeze({
    /** 本次业务处理所处的阶段。 */
    state:result.state,
    /** 本次需要与回执逐项配对的原请求。 */
    request,
    /** 指向结果所对应的原始操作。 */
    operationRef,
    /** 定位本次签署产生的正式记录。 */
    signatureRecordId,
    /** 定位签署完成的目标对象。 */
    signedObjectRef,
    /** 核验签署结果与递交对象是否一致的摘要。 */
    signedObjectHash,
    /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
    assertCurrent})
 }
 return Object.freeze({state:result.state,assertCurrent})
}
