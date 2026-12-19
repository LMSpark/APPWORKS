/**
 * @module app:views/features/application/smart-bid/domain/content/references/revision-response-text
 * 职责：核独立答复原文、占位绑定及内部节点链接，禁止章内响应复制第二份正文。
 * 边界：不展开显示、不读最新事实、不核外部资源版本/权限，不代完整响应及作答分工。
 * AI用途：原响应定位通过后复用正文的占位和引用规则；数据与呈现格式分别处理。
 */
import {inspectContentPlaceholders,validateContentPlaceholders} from '../../content-placeholders'
import {validateContentReference} from '../../content-reference'
import {snapshotReferenceIdentity,snapshotReferenceRecord,visitSnapshotReferences} from './snapshot-reference-values'

/** 按分工和原响应身份定位独立答复。 */
export type IndependentResponseFactTarget=Readonly<{
  /** 定位本次责任分派，核对应答和任务的归属。 */
  assignmentId:string;
  /** 精确定位所核对的应答项，避免与同一要求下其他轮次混用。 */
  responseId:string
}>
/** 在指定答复中按事实键和出现次序定位一次使用。 */
export type IndependentResponseFactOccurrence=IndependentResponseFactTarget&Readonly<{
  /** 在指定基线内定位被引用的事实。 */
  factId:string;
  /** 区分同一内容在原文中的多次出现。 */
  occurrence:number
}>

/** 从已核原快照的独立答复，读取实际事实占位及原分工身份。 */
export function readIndependentResponseFactOccurrences(value:unknown,targets:readonly IndependentResponseFactTarget[]):readonly IndependentResponseFactOccurrence[]{
 const requested=new Map<string,string>()
 for(const {responseId,assignmentId} of targets){
  if(!snapshotReferenceIdentity(responseId)||!snapshotReferenceIdentity(assignmentId)||requested.has(responseId))
   throw Error('SNAPSHOT_RESPONSE_FACT_SCOPE')
  requested.set(responseId,assignmentId)
 }
 if(!requested.size)return []
 const byId=new Map<string,readonly IndependentResponseFactOccurrence[]>()
 visitSnapshotReferences(value,item=>{
  const row=snapshotReferenceRecord(item,'SNAPSHOT_RESPONSE_TEXT'),id=row['id']
  if(typeof id!=='string'||!requested.has(id))return
  const statement=row['statement'],assignmentId=requested.get(id)
  if(Object.hasOwn(row,'chapterId')||assignmentId===undefined||assignmentId!==row['assignmentId']||typeof statement!=='string'||byId.has(id))
   throw Error('SNAPSHOT_RESPONSE_FACT_SCOPE')
  const data=snapshotReferenceRecord(row['data'],'SNAPSHOT_RESPONSE_TEXT')
  const occurrences=inspectContentPlaceholders(statement).occurrences.flatMap(({name},occurrence)=>{
   const ref=snapshotReferenceRecord(data[name],'SNAPSHOT_RESPONSE_REFERENCE'),factId=ref['factId']
   return ref['type']==='fact'&&typeof factId==='string'?[Object.freeze({responseId:id,assignmentId,factId,occurrence})]:[]
  })
  byId.set(id,occurrences)
 },'SNAPSHOT_RESPONSE_TEXT')
 if(byId.size!==requested.size)throw Error('SNAPSHOT_RESPONSE_FACT_SCOPE')
 return Object.freeze([...byId.keys()].sort().flatMap(id=>byId.get(id)??[]))
}

/** 不改原串或规范值；章内内容只能沿已核anchor读取，独立答复保留自己的statement/data。 */
export function assertRevisionResponseText(value:unknown,nodeIds:readonly string[]):void {
 const nodes=new Set(nodeIds)
 visitSnapshotReferences(value,item=>{
  const row=snapshotReferenceRecord(item,'SNAPSHOT_RESPONSE_TEXT')
  if(Object.hasOwn(row,'chapterId')){
   if(Object.hasOwn(row,'statement')&&row['statement']!=='')throw Error('SNAPSHOT_RESPONSE_BODY_COPY')
   if(Object.hasOwn(row,'data')&&Object.keys(snapshotReferenceRecord(row['data'],'SNAPSHOT_RESPONSE_BODY_COPY')).length!==0)
    throw Error('SNAPSHOT_RESPONSE_BODY_COPY')
   return
  }
  const statement=row['statement']
  if(!Object.hasOwn(row,'statement')||!Object.hasOwn(row,'data')||typeof statement!=='string')throw Error('SNAPSHOT_RESPONSE_TEXT')
  for(const character of statement){const code=character.codePointAt(0)??0
   if(code>=0xD800&&code<=0xDFFF)throw Error('SNAPSHOT_RESPONSE_TEXT')}
  const data=snapshotReferenceRecord(row['data'],'SNAPSHOT_RESPONSE_TEXT')
  const errors=validateContentPlaceholders({value:statement,data})
  if(errors.length)throw Error(`SNAPSHOT_RESPONSE_PLACEHOLDER:${errors.join(';')}`)
  for(const key of Object.keys(data)){
   const ref=snapshotReferenceRecord(data[key],'SNAPSHOT_RESPONSE_REFERENCE'),referenceErrors=validateContentReference(ref)
   if(referenceErrors.length)throw Error(`SNAPSHOT_RESPONSE_REFERENCE:${referenceErrors.join(';')}`)
   const kind=ref['type'],target=ref['nodeId']
   if((kind==='page'||kind==='xref')&&(typeof target!=='string'||!nodes.has(target)))throw Error('SNAPSHOT_RESPONSE_LINK')
  }
 },'SNAPSHOT_RESPONSE_TEXT')
}
