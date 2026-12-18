/**
 * @module app:views/features/application/smart-bid/domain/content/review/production/verified-output-bytes
 * 职责：在登记凭据有效期内比对原文件字节，避免异步摘要完成后沿用变更的文件。
 * 边界：仅验证授权读取的字节，文件身份和权限由来源复核。
 * AI用途：在登记前和后续复核时检验当前字节与已验副本是否一致。
 */
import {hashContentBytes} from '../../revision-snapshot-hash'

/** 保留已验摘要的私有副本，资源身份与可读性由原读取方复核。 */
export async function captureOutputBytes(resource:Readonly<{bytes:ArrayBuffer}>,fileHash:string,
 proof:Readonly<{assertResource:()=>void;error:string}>){
 proof.assertResource()
 const verified=new Uint8Array(resource.bytes.slice(0))
 if(!verified.length||await hashContentBytes(verified)!==fileHash)throw Error(proof.error)
 const assertCurrent=()=>{
  proof.assertResource()
  const current=new Uint8Array(resource.bytes)
  if(current.length!==verified.length)throw Error(proof.error)
  for(let index=0;index<verified.length;index++){
   if(current[index]!==verified[index])throw Error(proof.error)
  }
 }
 assertCurrent()
 return assertCurrent
}
