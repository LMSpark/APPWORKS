/**
 * @module app:views/features/application/smart-bid/domain/content/review/production/paper-output-registration
 * 职责：动作41核原印制请求及独立清点所得的纸件页份。
 * 边界：区分原印制记录与独立清点，登记不授予装封资格。
 * AI用途：逐份核对份号、页序和见证凭据。
 */
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'
import {canonicalSnapshotValue} from '../../revision-snapshot-hash'
import type {prepareProductionRequest} from './production-request'

/** 经制件依据核定的原纸件制作请求。 */
type Prepared=Awaited<ReturnType<typeof prepareProductionRequest>>
/** 纸件清点对应的项目、文档、修订和请求摘要。 */
type Scope=Pick<Prepared['request'],'projectId'|'documentId'|'revisionId'|'requestKey'|'inputDigest'>
/** 一个编号副本及其按顺序登记的页面。 */
type Copy=Readonly<{
  /** 区分纸质交付物的不同份本。 */
  copyRef:string;
  /** 按原页定位本次核验所依据的材料。 */
  pageRefs:readonly string[]
}>
/** 原印制请求下的纸件身份和逐份清单。 */
type Paper=Scope&Readonly<{
  /** 追溯该文件对应的原始制作请求。 */
  productionRequestRef:string;
  /** 关联本次纸质交付的原始记录。 */
  paperRef:string;
  /** 指明需要核对的纸质交付份本。 */
  copies:readonly Copy[];
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
const keys=['projectId','documentId','revisionId','requestKey','inputDigest'] as const
const paperIdentity=(source:Paper)=>[...keys.map(key=>source[key]),source.productionRequestRef,source.paperRef,
 source.copies.map(({copyRef,pageRefs})=>[copyRef,pageRefs])]

/** 原印制登记须有逐份页标识和同件独立清点凭据。 */
export function preparePaperOutputRegistration(prepared:Prepared,paper:Paper,
 observed:Paper&Readonly<{witnessRef:string;complete:boolean}>){
 const {request}=prepared
 const {projectId,documentId,revisionId,requestKey,inputDigest,productionRequestRef,paperRef}=paper
 const {witnessRef}=observed
 const assertCurrent=()=>{prepared.assertCurrent();paper.assertCurrent();observed.assertCurrent()}
 assertCurrent()
 if(![productionRequestRef,paperRef,witnessRef].every(identity)||observed.complete!==true||
  keys.some(key=>paper[key]!==request[key]||observed[key]!==request[key])||
  observed.productionRequestRef!==productionRequestRef||observed.paperRef!==paperRef)
  throw Error('BID_PAPER_OUTPUT_SCOPE')
 const actual=new Map(observed.copies.map(copy=>[copy.copyRef,copy.pageRefs]))
 const copyIds=new Set(paper.copies.map(copy=>copy.copyRef))
 if(!copyIds.size||copyIds.size!==paper.copies.length||actual.size!==observed.copies.length||copyIds.size!==actual.size)
  throw Error('BID_PAPER_OUTPUT_COPIES')
 const copies=paper.copies.map(({copyRef,pageRefs})=>{
  const pages=actual.get(copyRef)
  if(!identity(copyRef)||!pageRefs.length||!pageRefs.every(identity)||new Set(pageRefs).size!==pageRefs.length||
   pages?.length!==pageRefs.length||pageRefs.some((page,index)=>page!==pages[index]))
   throw Error('BID_PAPER_OUTPUT_PAGES')
  return Object.freeze({copyRef,pageRefs:Object.freeze([...pageRefs])})
 })
 assertCurrent()
 const fingerprint=canonicalSnapshotValue([paperIdentity(paper),paperIdentity(observed),witnessRef,true])
 const assertRegistrationCurrent=()=>{
  assertCurrent()
  if(canonicalSnapshotValue([paperIdentity(paper),paperIdentity(observed),observed.witnessRef,observed.complete])!==fingerprint)
   throw Error('BID_PAPER_OUTPUT_STALE')
 }
 return Object.freeze({record:Object.freeze({projectId,documentId,revisionId,requestKey,inputDigest,productionRequestRef,
  paperRef,witnessRef,copies:Object.freeze(copies)}),assertCurrent:assertRegistrationCurrent})
}
