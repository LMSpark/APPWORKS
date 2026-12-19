/**
 * @module app:views/features/application/smart-bid/domain/content/review/delivery-selection-digest
 * 职责：按第48项合同计算固定跨册成员摘要与完整选件摘要。
 * 边界：由权威冻结入口核依赖及并发；此处也供第49、50项独立回读校验。
 * AI用途：核对逐位置用途及固定依据，分别校验成员和整组选件摘要。
 */
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '../references/snapshot-reference-values'

/** 企业、项目、标段、轮次和阶段内的递交义务组。 */
type GroupScope=Readonly<{
 /** 定位目标企业的正式标识，不能由企业名称推断。 */
 enterpriseId:string;
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId:string;
     /** 区分同一项目不同标段的范围。 */
     lotId:string;
     /** 限定当前招投标业务所属的轮次。 */
     roundId:string;
     /** 标识项目内当前所处的业务阶段。 */
     stageId:string;
     /** 将需要一并核验的履约要求归入同组。 */
     obligationGroupId:string
}>
/** 清单版本对应的封装位置、文件版本和字节摘要。 */
type Member=Readonly<{
  /** 定位本次交付所依据的原清单。 */
  manifestId:string;
  /** 锁定本次核对采用的清单版本。 */
  manifestVersion:string;
  /** 定位目标在指定结构或交付清单中的位置。 */
  position:string;
  /** 定位本次所依据的文件版本。 */
  fileVersionId:string;
  /** 核对目标文件内容是否发生变化的摘要。 */
  fileHash:string
}>
/** 绑定预期前版、目标依据、兼容与核验引用的固定选件。 */
type Selection=Readonly<{
 /** 用于关联本次请求、回执和独立复核的正式键。 */
 requestKey:string;
   /** 用于确认核验对象与原请求内容一致的摘要。 */
   requestDigest:string;
     /** 标识本次明确锁定的选择范围。 */
     selectionId:string;
     /** 区分同一选择集合的不同修订。 */
     selectionVersion:string;
     /** 提交前必须仍然匹配的原选择版本。 */
     expectedSelectionVersion:string|null
 /** 限定同一组对象共同适用的范围。 */
 groupScope:GroupScope;
   /** 列明每个目标对应的原始依据。 */
   targetBasisRefs:readonly string[];
   /** 纳入本次交付或核验的成员集合。 */
   members:readonly Member[]
 /** 定位不同交付项能否同时使用的核验依据。 */
 compatibilityRefs:readonly string[];
   /** 保留本次实际核过的对象状态引用。 */
   checkedStateRefs:readonly string[]
}>
const isDigest=(value:string)=>/^[a-f0-9]{64}$/u.test(value)

/** 逐位置核对本轮文件用途及准用依据的证明。 */
type FreezeUse=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 定位目标在指定结构或交付清单中的位置。 */
    position:string;
  /** 定位本次所依据的文件版本。 */
  fileVersionId:string;
  /** 核对目标文件内容是否发生变化的摘要。 */
  fileHash:string;
 /** 定位支撑本次结论的证据材料。 */
 evidenceRef:string;
   /** 限定来源材料本次被引用的业务用途。 */
   usage:string|null;
   /** 标记本次用途或动作的核验结论。 */
   allowed:boolean;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
 }>

/** 冻结前逐件核本轮用途，证明随本次固定选件一起进入摘要。 */
export async function prepareDeliveryFreezeSelection(selection:Selection,uses:readonly FreezeUse[]){
 const record=structuredClone(selection)
 const original=canonicalSnapshotValue(record)
 const byPosition=new Map(uses.map(use=>[use.position,use]))
 const evidence=uses.map(({position,evidenceRef,usage})=>({position,evidenceRef,usage}))
 const checkedEvidence=new Set(record.checkedStateRefs)
 if(byPosition.size!==uses.length||byPosition.size!==record.members.length)throw Error('DELIVERY_FREEZE_MEMBER_USE')
 const assertCurrent=()=>{
  if(uses.length!==byPosition.size||uses.some(use=>byPosition.get(use.position)!==use)||
   new Set(uses).size!==uses.length||evidence.some(({position,evidenceRef,usage})=>{
    const proof=byPosition.get(position)
    return proof?.evidenceRef!==evidenceRef||proof.usage!==usage
   }))throw Error('DELIVERY_FREEZE_MEMBER_USE')
  for(const member of record.members){
   const use=byPosition.get(member.position)
   if(use?.position!==member.position||use.projectId!==record.groupScope.projectId||
    use.fileVersionId!==member.fileVersionId||use.fileHash!==member.fileHash||use.allowed!==true||
    use.usage==='READ_ONLY'||(use.usage!==null&&!identity(use.usage))||!checkedEvidence.has(use.evidenceRef))
    throw Error('DELIVERY_FREEZE_MEMBER_USE')
   use.assertCurrent()
  }
  if(canonicalSnapshotValue(selection)!==original)throw Error('DELIVERY_FREEZE_SELECTION_CHANGED')
 }
 assertCurrent()
 const digests=await computeDeliverySelectionDigests(record)
 assertCurrent()
 const prepared=Object.freeze({...record,...digests})
 const fingerprint=canonicalSnapshotValue(prepared)
 return Object.freeze({record:prepared,assertCurrent:()=>{
  assertCurrent()
  if(canonicalSnapshotValue(prepared)!==fingerprint)throw Error('DELIVERY_FREEZE_SELECTION_CHANGED')
 }})
}

/** 成员摘要以明确位置及版本排序，整份结果包含原请求和所有固定证据引用。 */
export async function computeDeliverySelectionDigests(selection:Selection){
 const {requestKey,requestDigest,selectionId,selectionVersion,expectedSelectionVersion,groupScope,
  targetBasisRefs,members,compatibilityRefs,checkedStateRefs}=selection
 if(![requestKey,selectionId,selectionVersion,groupScope.enterpriseId,groupScope.projectId,groupScope.lotId,
  groupScope.roundId,groupScope.stageId,groupScope.obligationGroupId].every(identity)||!isDigest(requestDigest)||
  expectedSelectionVersion!==null&&(!identity(expectedSelectionVersion)||expectedSelectionVersion===selectionVersion)||
  [targetBasisRefs,compatibilityRefs,checkedStateRefs].some(refs=>!refs.length||!refs.every(identity)||new Set(refs).size!==refs.length))
  throw Error('DELIVERY_SELECTION_SCOPE')
 const positions=new Set<string>()
 const ordered=members.map(member=>{
  const {manifestId,manifestVersion,position,fileVersionId,fileHash}=member
  if(![manifestId,manifestVersion,position,fileVersionId].every(identity)||!isDigest(fileHash)||positions.has(position))
   throw Error('DELIVERY_SELECTION_MEMBER')
  positions.add(position)
  return {manifestId,manifestVersion,position,fileVersionId,fileHash}
 }).sort((left,right)=>left.position<right.position?-1:left.position>right.position?1:0)
 if(!ordered.length)throw Error('DELIVERY_SELECTION_MEMBER')
 const memberText=canonicalSnapshotValue(ordered)
 const body={requestKey,requestDigest,selectionId,selectionVersion,expectedSelectionVersion,groupScope:{...groupScope},
  targetBasisRefs:[...targetBasisRefs],members:ordered,compatibilityRefs:[...compatibilityRefs],checkedStateRefs:[...checkedStateRefs]}
 const memberSetHash=await hashCanonicalSnapshotText(memberText)
 const selectionHash=await hashCanonicalSnapshotText(canonicalSnapshotValue({...body,memberSetHash}))
 return Object.freeze({memberSetHash,selectionHash})
}

/** 对从原冻结记录读回的完整结果复算，两份摘要都必须与原登记一致。 */
export async function verifyDeliverySelectionDigests(record:Selection&Readonly<{memberSetHash:string;selectionHash:string}>){
 const {memberSetHash,selectionHash}=record
 const observed=await computeDeliverySelectionDigests(record)
 if(observed.memberSetHash!==memberSetHash||observed.selectionHash!==selectionHash)throw Error('DELIVERY_SELECTION_HASH_MISMATCH')
 return observed
}
