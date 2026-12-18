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
 enterpriseId:string;projectId:string;lotId:string;roundId:string;stageId:string;obligationGroupId:string
}>
/** 清单版本对应的封装位置、文件版本和字节摘要。 */
type Member=Readonly<{manifestId:string;manifestVersion:string;position:string;fileVersionId:string;fileHash:string}>
/** 绑定预期前版、目标依据、兼容与核验引用的固定选件。 */
type Selection=Readonly<{
 requestKey:string;requestDigest:string;selectionId:string;selectionVersion:string;expectedSelectionVersion:string|null
 groupScope:GroupScope;targetBasisRefs:readonly string[];members:readonly Member[]
 compatibilityRefs:readonly string[];checkedStateRefs:readonly string[]
}>
const isDigest=(value:string)=>/^[a-f0-9]{64}$/u.test(value)

/** 逐位置核对本轮文件用途及准用依据的证明。 */
type FreezeUse=Readonly<{projectId:string;position:string;fileVersionId:string;fileHash:string;
 evidenceRef:string;usage:string|null;allowed:boolean;assertCurrent:()=>void}>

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
