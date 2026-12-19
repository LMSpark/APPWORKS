/**
 * @module app:views/features/application/smart-bid/domain/content/hashes/fact-display-occurrences
 * 职责：将同版事实显示摘要关联到原正文及表格中的每一次使用。
 * 边界：保留每次出现的位置，事实读取和使用许可沿原业务来源核验。
 * AI用途：逐处关联正文和表格使用的事实版本与显示摘要，保留重复出现的位置。
 */
import {readContentFactOccurrences} from '../content-node-links'
import type {IndependentResponseFactOccurrence} from '../references/revision-response-text'

/** 逐项提供已核事实与对应的显示摘要。 */
type DisplayFacts=ReadonlyArray<Readonly<{factId:string;displayHash:string}>>
function displayLookup(facts:DisplayFacts){
 const byId=new Map(facts.map(fact=>[fact.factId,fact.displayHash]))
 if(byId.size!==facts.length)throw Error('CONTENT_FACT_DISPLAY_DUPLICATE')
 return (factId:string)=>{
  const displayHash=byId.get(factId)
  if(displayHash===undefined)throw Error('CONTENT_FACT_DISPLAY_MISSING')
  return displayHash
 }
}

/** 按节点、出现次序和占位名称定位一处事实显示。 */
type Position=Readonly<{
  /** 在当前内容树的指定修订中定位节点。 */
  nodeId:string;
  /** 区分同一内容在原文中的多次出现。 */
  occurrence:number;
  /** 区分当前结构中各项的业务名称。 */
  name:string
}>
/** 固定事实身份和版本号，供显示摘要对照原版。 */
type FixedFact=Readonly<{
  /** 在指定基线内定位被引用的事实。 */
  factId:string;
  /** 与对象身份配对使用的版本值，核对时保持原版本。 */
  version:number
}>

/** 用原基线版本逐处核对模板指定的共用事实，显示摘要仍只用于显示比较。 */
export function projectFactDisplayOccurrences(nodes:readonly unknown[],facts:Readonly<{
 displayHashes:DisplayFacts;fixedVersions:readonly FixedFact[];assertCurrent:()=>void
}>){
 facts.assertCurrent()
 const displayHash=displayLookup(facts.displayHashes)
 const versions=new Map(facts.fixedVersions.map(item=>[item.factId,item.version]))
 const bindings=Object.freeze(nodes.flatMap(node=>readContentFactOccurrences(node).map(item=>{
  const version=versions.get(item.factId)
  if(version===undefined)throw Error('CONTENT_FACT_DISPLAY_MISSING')
  return Object.freeze({...item,version})
 })))
 const nodeDisplayRefs=Object.freeze(bindings.map(({nodeId,factId,occurrence})=>
  Object.freeze({nodeId,occurrence,displayHash:displayHash(factId)})))
 const key=(item:Position)=>JSON.stringify([item.nodeId,item.occurrence])
 const byPosition=new Map(bindings.map(item=>[key(item),item]))
 const verifySharedFact=(selection:FixedFact&Readonly<{positions:readonly Position[]}>)=>{
  facts.assertCurrent()
  const {positions,factId,version}=selection
  const error='CONTENT_FACT_BINDING_MISMATCH'
  if(!positions.length||new Set(positions.map(key)).size!==positions.length||byPosition.size!==bindings.length||
   Object.keys(positions).length!==positions.length)throw Error(error)
  return Object.freeze(positions.map(position=>{
   const binding=byPosition.get(key(position))
   if(binding?.name!==position.name||binding.factId!==factId||binding.version!==version)throw Error(error)
   return binding
  }))
 }
 return Object.freeze({
   /** 按节点保留正文展示依据的引用。 */
   nodeDisplayRefs,
   /** 按内容节点记录实际采用的事实来源。 */
   nodeFactBindings:bindings,
   /** 核对复用事实的版本、范围及使用依据。 */
   verifySharedFact})
}
export function projectResponseFactDisplayOccurrences(occurrences:readonly IndependentResponseFactOccurrence[],facts:DisplayFacts){
 const displayHash=displayLookup(facts)
 return Object.freeze(occurrences.map(({responseId,assignmentId,factId,occurrence})=>
  Object.freeze({responseId,assignmentId,occurrence,displayHash:displayHash(factId)})))
}
