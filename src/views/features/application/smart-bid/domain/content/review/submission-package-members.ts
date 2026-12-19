/**
 * @module app:views/features/application/smart-bid/domain/content/review/submission-package-members
 * 职责：动作50逐位置核对冻结清单、装封记录和独立实包读取。
 * 边界：包身份、材料准用、审核与签署覆盖由原证据另核。
 * AI用途：逐位置识别缺件、多件、错版及实件摘要差异。
 */
import {snapshotReferenceIdentity as identity} from '../references/snapshot-reference-values'

/** 独立读取的实包位置及成员内容摘要。 */
type ObservedMember=Readonly<{
  /** 定位目标在指定结构或交付清单中的位置。 */
  position:string;
  /** 核对目标文件内容是否发生变化的摘要。 */
  fileHash:string
}>
/** 原清单或装封登记中的位置、版本及摘要。 */
type RegisteredMember=ObservedMember&Readonly<{
  /** 定位本次所依据的文件版本。 */
  fileVersionId:string
}>
function index<T extends ObservedMember>(records:readonly T[]):Map<string,T>{
 const result=new Map<string,T>()
 for(const item of records){
  if(!identity(item.position)||!/^[a-f0-9]{64}$/u.test(item.fileHash)||result.has(item.position))
   throw Error('SUBMISSION_PACKAGE_MEMBER_SCOPE')
  result.set(item.position,item)
 }
 return result
}

/** 成员即使同名或同内容，也须按规定位置核原版与实际摘要。 */
export function compareSubmissionPackageMembers(input:Readonly<{
 expected:readonly RegisteredMember[];packed:readonly RegisteredMember[];observed:readonly ObservedMember[]
}>){
 const expected=index(input.expected),packed=index(input.packed),observed=index(input.observed)
 if([...expected.values(),...packed.values()].some(item=>!identity(item.fileVersionId)))throw Error('SUBMISSION_PACKAGE_MEMBER_SCOPE')
 const positions=new Set([...expected.keys(),...packed.keys(),...observed.keys()])
 const members=[...positions].sort().map(position=>{
  const planned=expected.get(position),sealed=packed.get(position),actual=observed.get(position)
  const issues:string[]=[]
  if(!planned)issues.push('UNPLANNED')
  if(!sealed)issues.push('PACKING_RECORD_MISSING')
  if(!actual)issues.push('MEMBER_MISSING')
  if(planned&&sealed&&(planned.fileVersionId!==sealed.fileVersionId||planned.fileHash!==sealed.fileHash))issues.push('PACKED_VERSION_MISMATCH')
  if(sealed&&actual&&sealed.fileHash!==actual.fileHash)issues.push('OBSERVED_HASH_MISMATCH')
  return Object.freeze({position,expectedVersionId:planned?.fileVersionId??null,packedVersionId:sealed?.fileVersionId??null,
   expectedHash:planned?.fileHash??null,packedHash:sealed?.fileHash??null,observedHash:actual?.fileHash??null,issues:Object.freeze(issues)})
 })
 return Object.freeze({
   /** 纳入本次交付或核验的成员集合。 */
   members:Object.freeze(members),
   /** 核实实际成员是否与锁定范围一致。 */
   membershipMatches:members.length>0&&members.every(item=>!item.issues.length)})
}
