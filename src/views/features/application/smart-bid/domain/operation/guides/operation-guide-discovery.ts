/**
 * @module app:views/features/application/smart-bid/domain/operation/guides/operation-guide-discovery
 * 职责：第01项在当前根的可达目录内核正式指南与动作引用。
 * 边界：发现可达动作并保留定义身份，调用许可由原执行上下文确认。
 * AI用途：定位目录为什么显示或过滤某个工艺动作。
 */
import {CLASS_MODEL_TOOL_NAMES,type ClassModelRuntime} from '@spark-appworks/spark-ai/class-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '../../content/references/snapshot-reference-values'
import {hashCanonicalSnapshotText} from '../../content/revision-snapshot-hash'
import {readOperationActionGuide} from './operation-action-guide'

/** 技术动作由 ClassModel 定义，材料引用只取已核目录条目。 */
type Entry=Readonly<{
  /** 指向本次任务使用的操作指南。 */
  guideRef:string;
  /** 指向本次采用的具体版本。 */
  versionRef:string;
  /** 核对读取到的指南与指定版本是否一致。 */
  guideDigest:string;
  /** 区分本次判断所依据的业务对象类型。 */
  kind:string;
  /** 在登记模块中定位本次需要执行的动作。 */
  actionName:string;
  /** 列出本次操作明确引用的内容路径。 */
  pathRefs:readonly string[];
 /** 生成或核验时实际采用的材料引用。 */
 materialRefs:readonly string[];
   /** 本次业务处理所处的阶段。 */
   state:'REACHABLE';
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
 }>
/** 目录提供的指南版本、动作与材料引用，可达性由当前根模型查询确认。 */
type EntryInput=Readonly<Omit<Entry,'state'>>

/** 直接从当前根 ClassModel 发现可达动作，并以 actionGuide 文本生成固定版本。 */
export async function discoverOperationGuides(runtime:Pick<ClassModelRuntime,'executeTool'>,source:Readonly<{
 rootKind:string;directoryRef?:string;entries?:readonly EntryInput[];assertCurrent:()=>void
}>){
 const {rootKind,directoryRef}=source
 const entries=source.entries?.map(entry=>({entry,guideRef:entry.guideRef,versionRef:entry.versionRef,
  guideDigest:entry.guideDigest,kind:entry.kind,actionName:entry.actionName}))
 const assertCurrent=()=>{
  source.assertCurrent()
  if(source.rootKind!==rootKind||source.directoryRef!==directoryRef||source.entries?.length!==entries?.length)
   throw Error(error)
  entries?.forEach(({entry,guideRef,versionRef,guideDigest,kind,actionName},index)=>{
   entry.assertCurrent()
   if(source.entries?.[index]!==entry||entry.guideRef!==guideRef||entry.versionRef!==versionRef||
    entry.guideDigest!==guideDigest||entry.kind!==kind||entry.actionName!==actionName)throw Error(error)
  })
 }
 const error='OPERATION_GUIDE_DISCOVERY_SCOPE'
 assertCurrent()
 if(!identity(rootKind)||directoryRef!==undefined&&!identity(directoryRef))throw Error(error)
 const seen=new Set<string>()
 const declared=source.entries?.map(entry=>{
  entry.assertCurrent()
  const {guideRef,versionRef,guideDigest,kind,actionName}=entry
  const key=JSON.stringify([guideRef,versionRef,kind,actionName])
  const pathRefs=Object.freeze([...entry.pathRefs]),materialRefs=Object.freeze([...entry.materialRefs])
  if(![guideRef,versionRef,kind,actionName,...pathRefs,...materialRefs].every(identity)||
   !/^[a-f0-9]{64}$/u.test(guideDigest)||seen.has(key)||directoryRef!==undefined&&!pathRefs.includes(directoryRef))
   throw Error(error)
  seen.add(key)
  return Object.freeze({guideRef,versionRef,guideDigest,kind,actionName,pathRefs,materialRefs,
   assertCurrent})
 })
 const query=await runtime.executeTool(CLASS_MODEL_TOOL_NAMES.query,{includeMembers:true})
 assertCurrent()
 const models=isRecord(query.data)?query.data['models']:undefined
 if(!query.ok||!isRecord(query.data)||query.data['rootKind']!==rootKind||!Array.isArray(models))throw Error(error)
 const methods=new Map<string,Set<string>>()
 const modelEntries:readonly unknown[]=models
 for(const model of modelEntries){
  if(!isRecord(model)||!identity(model['kind'])||!Array.isArray(model['methods'])||methods.has(model['kind']))throw Error(error)
  const names=new Set<string>()
  const methodEntries:readonly unknown[]=model['methods']
  for(const method of methodEntries){
   if(!isRecord(method)||!identity(method['name']))throw Error(error)
   names.add(method['name'])
  }
  methods.set(model['kind'],names)
 }
 assertCurrent()
 if(declared){
  const items=declared.map(entry=>Object.freeze({
   ...entry,state:methods.get(entry.kind)?.has(entry.actionName)===true?'REACHABLE' as const:'DEFINITION_REQUIRED' as const,
  }))
  return Object.freeze({rootKind,items:Object.freeze(items),assertCurrent})
 }
 const items:Entry[]=[]
 for(const [kind,names] of methods){
  for(const actionName of names){
   assertCurrent()
   const guide=await runtime.executeTool(CLASS_MODEL_TOOL_NAMES.actionGuide,{kind,actionName})
   assertCurrent()
   if(!guide.ok||typeof guide.data!=='string'||!guide.data.trim())throw Error(error)
   const guideDigest=await hashCanonicalSnapshotText(guide.data)
   assertCurrent()
   const guideRef=`${kind}.${actionName}`
   items.push(Object.freeze({
    guideRef,versionRef:guideDigest,guideDigest,kind,actionName,
    pathRefs:Object.freeze(directoryRef?[directoryRef]:[]),
    materialRefs:Object.freeze([]),state:'REACHABLE',assertCurrent,
   }))
  }
 }
 return Object.freeze({rootKind,items:Object.freeze(items),assertCurrent})
}

/** 第02项只重开明确选中的可达候选，按目录原版摘要核读。 */
export async function readDiscoveredOperationGuide(runtime:Pick<ClassModelRuntime,'executeTool'>,
 discovery:Awaited<ReturnType<typeof discoverOperationGuides>>,selection:Pick<Entry,'guideRef'|'versionRef'|'kind'|'actionName'>){
 discovery.assertCurrent()
 const item=discovery.items.find(candidate=>candidate.guideRef===selection.guideRef&&candidate.versionRef===selection.versionRef&&
  candidate.kind===selection.kind&&candidate.actionName===selection.actionName)
 if(item?.state!=='REACHABLE')throw Error('OPERATION_GUIDE_SELECTION_UNAVAILABLE')
 const {guideRef,guideDigest,kind,actionName}=item
 const action=await readOperationActionGuide(runtime,{
  rootKind:discovery.rootKind,guideRef,guideDigest,kind,actionName,assertCurrent:item.assertCurrent,
 })
 return Object.freeze({...action,versionRef:item.versionRef,pathRefs:item.pathRefs,materialRefs:item.materialRefs})
}
