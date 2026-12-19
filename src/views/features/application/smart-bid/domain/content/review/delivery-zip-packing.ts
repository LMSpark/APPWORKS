/**
 * @module app:views/features/application/smart-bid/domain/content/review/delivery-zip-packing
 * 职责：第49项按固定选件和本包指定位置封装电子待核包。
 * 边界：原文件读取方负责授权；生成后另行登记、复核和签署。
 * AI用途：按指定位置核对原文件版本及实际字节后生成待核包。
 */
import {Uint8ArrayReader,Uint8ArrayWriter,ZipWriter} from '@zip.js/zip.js'
import {verifyDeliverySelectionDigests} from './delivery-selection-digest'
import {canonicalSnapshotValue,hashContentBytes} from '../revision-snapshot-hash'

/**
 * 通过原登记读取的完整冻结选件与两份摘要。
 * @property memberSetHash 装包前核对冻结成员集合与实际取件范围的摘要。
 * @property selectionHash 将本次装包请求与原冻结选择配对的摘要。
 */
type FrozenSelection=Parameters<typeof verifyDeliverySelectionDigests>[0]
/** 指定封装位置对应的固定清单成员。 */
type Member=FrozenSelection['members'][number]
/** 当次获准读取的项目文件版本、字节与有效性检查。 */
type OriginalFile=Readonly<{
 /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
 projectId:string;
   /** 定位本次所依据的文件版本。 */
   fileVersionId:string;
     /** 本次文件核验所使用的字节数据。 */
     bytes:ArrayBuffer;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>

/** 逐件核登记版本和实件摘要，任何不符都不给出待核包。 */
export async function packFrozenDeliveryZip(input:Readonly<{
 record:FrozenSelection;positions:readonly string[];maxMemberBytes:number;assertCurrent:()=>void
 openOriginal:(member:Member)=>Promise<OriginalFile>
}>){
 const {maxMemberBytes,openOriginal}=input
 input.assertCurrent()
 const record=structuredClone(input.record),positions=[...input.positions].sort()
 if(!Number.isSafeInteger(maxMemberBytes)||maxMemberBytes<1)throw Error('DELIVERY_PACK_LIMIT')
 const byPosition=new Map(record.members.map(member=>[member.position,member]))
 if(!positions.length||new Set(positions).size!==positions.length||positions.some(path=>
  !byPosition.has(path)||path.includes('\\')||path.includes('\0')||path.split('/').some(part=>!part||part==='.'||part==='..')))
  throw Error('DELIVERY_PACK_POSITION')
 await verifyDeliverySelectionDigests(record)
 const reads:Array<()=>void>=[]
 const fixed=canonicalSnapshotValue(record)
 const assertCurrent=()=>{
  input.assertCurrent()
  if(input.openOriginal!==openOriginal||input.maxMemberBytes!==maxMemberBytes||
   input.positions.length!==positions.length||[...input.positions].sort().some((value,i)=>value!==positions[i]))
   throw Error('DELIVERY_PACK_POSITION')
  if(canonicalSnapshotValue(input.record)!==fixed)throw Error('DELIVERY_PACK_VERSION')
  for(const assertRead of reads)assertRead()
 }
 const writer=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false})
 const packed:Member[]=[]
 let total=0
 for(const position of positions){
  assertCurrent()
  const member=byPosition.get(position)
  if(!member)throw Error('DELIVERY_PACK_POSITION')
  const expected=Object.freeze(member)
  const original=await openOriginal(expected)
  assertCurrent();original.assertCurrent()
  if(original.projectId!==record.groupScope.projectId||original.fileVersionId!==expected.fileVersionId)
   throw Error('DELIVERY_PACK_VERSION')
  total+=original.bytes.byteLength
  if(total>maxMemberBytes)throw Error('DELIVERY_PACK_LIMIT')
  const bytes=new Uint8Array(original.bytes.slice(0))
  if(await hashContentBytes(bytes)!==expected.fileHash)throw Error('DELIVERY_PACK_HASH')
  original.assertCurrent()
  reads.push(()=>{
   original.assertCurrent()
   if(original.projectId!==record.groupScope.projectId||original.fileVersionId!==expected.fileVersionId)
    throw Error('DELIVERY_PACK_VERSION')
  })
  await writer.add(position,new Uint8ArrayReader(bytes),{lastModDate:new Date(2000,0,1),extendedTimestamp:false})
  packed.push(expected)
 }
 const archive=await writer.close()
 const bytes=Uint8Array.from(archive).buffer
 const packageHash=await hashContentBytes(bytes)
 assertCurrent()
 return Object.freeze({projectId:record.groupScope.projectId,selectionId:record.selectionId,
  selectionVersion:record.selectionVersion,selectionHash:record.selectionHash,packageHash,bytes,
  packed:Object.freeze(packed),assertCurrent})
}
