/**
 * @module app:views/features/application/smart-bid/domain/content/review/production/disclosed-output-registration
 * 职责：动作41按原发布记录与实际包成员准备披露件只读登记。
 * 边界：仅登记原发布包的只读成员，不能获得制件或递交权限。
 * AI用途：核对披露主体、包内成员和原资源版本，拒绝字节变化。
 */
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'
import {captureOutputBytes} from './verified-output-bytes'

/** 披露主体、原发布记录和发布包所属项目。 */
type Publication=Readonly<{
 /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
 projectId:string;
   /** 指向本次采用的正式发布记录。 */
   publicationRef:string;
   /** 定位本次决定或责任所涉及的主体。 */
   subjectId:string;
   /** 关联本次交付包的原始记录。 */
   packageRef:string;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
/** 从原包读取的成员身份、版本、摘要和授权字节。 */
type Member=Readonly<Omit<Publication,'assertCurrent'>&{
 /** 在原交付清单内定位具体成员。 */
 memberRef:string;
   /** 标识所引用资源的具体版本，禁止按名称代换。 */
   resourceVersionId:string;
   /** 核对目标文件内容是否发生变化的摘要。 */
   fileHash:string;
     /** 本次文件核验所使用的字节数据。 */
     bytes:ArrayBuffer;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>

/** 附件名供查找，只有原发布包中实际取得的成员可以登记。 */
export async function prepareDisclosedOutputRegistration(
 publication:Publication,memberRef:string,readMember:(input:Readonly<Omit<Publication,'assertCurrent'>&{memberRef:string}>)=>Promise<Member>,
){
 const {projectId,publicationRef,subjectId,packageRef}=publication
 const selection=Object.freeze({projectId,publicationRef,subjectId,packageRef,memberRef})
 const assertPublication=()=>{
  publication.assertCurrent()
  if(publication.projectId!==projectId||publication.publicationRef!==publicationRef||
   publication.subjectId!==subjectId||publication.packageRef!==packageRef)throw Error('BID_DISCLOSED_OUTPUT_SCOPE')
 }
 assertPublication()
 if(!Object.values(selection).every(identity))throw Error('BID_DISCLOSED_OUTPUT_SCOPE')
 const member=await readMember(selection)
 const {resourceVersionId,fileHash}=member
 const assertResource=()=>{
  assertPublication()
  member.assertCurrent()
  if(member.projectId!==projectId||member.publicationRef!==publicationRef||member.subjectId!==subjectId||
   member.packageRef!==packageRef||member.memberRef!==memberRef||member.resourceVersionId!==resourceVersionId||
   member.fileHash!==fileHash)throw Error('BID_DISCLOSED_OUTPUT_MEMBER')
 }
 assertResource()
 if(!identity(resourceVersionId)||!/^[a-f0-9]{64}$/u.test(fileHash))throw Error('BID_DISCLOSED_OUTPUT_HASH')
 const assertCurrent=await captureOutputBytes(member,fileHash,{assertResource,error:'BID_DISCLOSED_OUTPUT_HASH'})
 return Object.freeze({record:Object.freeze({...selection,resourceVersionId,fileHash,usage:'READ_ONLY' as const}),assertCurrent})
}
