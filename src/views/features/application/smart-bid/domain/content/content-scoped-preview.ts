/**
 * @module app:views/features/application/smart-bid/domain/content/content-scoped-preview
 * 职责：组合完整三版比较与V2目标解析，核候选相对基准的实际差异是否越界。
 * 边界：纯JSON诊断，不合并/保存；响应仅核宿主提供的身份投影，载荷和当前授权仍另核。
 * AI用途：核对候选差异是否超出已选节点、文本及响应范围。
 */
import {canonicalContentNode} from '../content-node-hash'
import {compareContentTreeSnapshots} from '../content-tree-comparison'
import type {ContentTreeComparison} from '../content-tree-comparison'
import type {ContentStructureNode} from '../content-tree-structure'
import {resolveContentTargetScope} from './content-target-scope'
import type {ContentScopeResponse,ContentTargetScope} from './content-target-scope'
import {compareRevisionResponses} from './revision-response-comparison'
import {snapshotReferenceIdentity,snapshotReferenceRecord,visitSnapshotReferences} from './references/snapshot-reference-values'

/** 由宿主从实际响应变更提取，不得由AI另交一份无关的“通过清单”。 */
export type ContentResponseChangeIdentity=Readonly<{
  /** 定位本次责任分派，核对应答和任务的归属。 */
  assignmentId:string;
  /** 原比较基线中采用的应答标识。 */
  basisResponseId:string|null;
  /** 精确定位所核对的应答项，避免与同一要求下其他轮次混用。 */
  responseId:string|null
}>
/** 完整树及变更清单都须显式取得，空数组与缺失不同。 */
export type ScopedContentPreviewInput=Readonly<{
 /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
 projectId:string;
   /** 保留本次判断所依据的原版本与范围。 */
   basis:unknown;
   /** 作为差异比较基准的当前生效内容。 */
   current:unknown;
   /** 待与当前版本逐项对照的候选内容。 */
   candidate:unknown;
   /** 限定本次允许修改或核对的对象范围。 */
   targetScope:unknown
 /** 本次修订中与要求匹配的应答内容。 */
 responses:readonly ContentScopeResponse[];
   /** 本次明确申请新增的节点标识集合。 */
   declaredAddedNodeIds:unknown;
   /** 本次拟应用的应答内容差异。 */
   responseChanges:unknown
}>
/** 确定的范围错误；scopeCheckPassed只汇总这些错误，不授予采用权。 */
export type ContentScopeViolation=Readonly<{
 /** 用于区分问题或结果的业务码。 */
 code:'NODE_OUTSIDE_SCOPE'|'STRUCTURE_PARENT_OUTSIDE_SCOPE'|'ADDITION_OUTSIDE_SCOPE'|'UNDECLARED_ADDITION'
  |'UNEXPECTED_ADDITION_DECLARATION'|'RESPONSE_OUTSIDE_SCOPE'|'RESPONSE_BASIS_MISMATCH'|'RESPONSE_ID_REUSE'
 /** 标识内容归属对象的类别。 */
 ownerKind:'NODE'|'RESPONSE';
   /** 定位内容所属的原对象。 */
   ownerId:string;
   /** 指向与本项相关的另一条记录。 */
   relatedId:string|null
}>
/** 业务范围与三方冲突分别展示；不得把本结果作为服务端采用/授权凭据。 */
export type ScopedContentPreview=Readonly<{
 /** 限定本次允许修改或核对的对象范围。 */
 targetScope:ContentTargetScope;
   /** 当前版本与候选版本的差异结果。 */
   comparison:ContentTreeComparison;
   /** 明确核对变更是否全部落在许可范围内。 */
   scopeCheckPassed:boolean
 /** 列出本次未满足的业务约束。 */
 violations:readonly ContentScopeViolation[];
   /** 实际改变已有内容的节点集合。 */
   changedNodeIds:readonly string[];
   /** 与原版本比较后新出现的节点标识集合。 */
   addedNodeIds:readonly string[]
 /** 本次拟应用的应答内容差异。 */
 responseChanges:readonly ContentResponseChangeIdentity[]
 /** 要求按操作时的实际授权重新核验。 */
 requiresCurrentAuthorityChecks:true;
   /** 要求核验引用所指向的实际应答内容。 */
   requiresResponsePayloadChecks:true;
   /** 要求对合并后的整体快照再次验证。 */
   requiresMergedSnapshotValidation:true
}>
type CapturedNode=Readonly<{payload:unknown;shape:ContentStructureNode;canonical:string}>

function own(source:object,key:string):unknown {
 const descriptor=Object.getOwnPropertyDescriptor(source,key)
 if(descriptor?.enumerable!==true||!Object.hasOwn(descriptor,'value'))throw Error('CONTENT_SCOPE_INPUT')
 return descriptor.value
}
function array(value:unknown):unknown[] {
 if(!Array.isArray(value)||Reflect.ownKeys(value).length!==value.length+1)throw Error('CONTENT_SCOPE_ARRAY')
 const values:unknown[]=[]
 for(let index=0;index<value.length;index++)values.push(own(value,String(index)))
 return values
}
function object(value:unknown):Record<string,unknown> {
 if(value===null||typeof value!=='object'||Array.isArray(value)
  ||Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null)throw Error('CONTENT_SCOPE_INPUT')
 return Object.fromEntries(Reflect.ownKeys(value).map(key=>{
  if(typeof key!=='string')throw Error('CONTENT_SCOPE_INPUT')
  return [key,own(value,key)]
 }))
}
function id(value:unknown):string {
 if(typeof value!=='string'||!value.trim())throw Error('CONTENT_SCOPE_ID')
 for(const character of value){const point=character.codePointAt(0)
  if(point!==undefined&&point>=0xD800&&point<=0xDFFF)throw Error('CONTENT_SCOPE_ID')}
 return value
}
function captureNodes(value:unknown):Map<string,CapturedNode> {
 const result=new Map<string,CapturedNode>()
 for(const item of array(value)){
  canonicalContentNode(item)
  if(item===null||typeof item!=='object')throw Error('CONTENT_SCOPE_NODE')
  const payload=structuredClone(Object.fromEntries(['nodeId','parentId','index','type','class','value','data'].map(key=>[key,own(item,key)])))
  const nodeId=id(payload['nodeId']),parentId=id(payload['parentId']),type=id(payload['type']),index:unknown=payload['index']
  if(typeof index!=='number'||result.has(nodeId))throw Error('CONTENT_SCOPE_NODE')
  result.set(nodeId,{payload,shape:{nodeId,parentId,type,index},canonical:canonicalContentNode(payload)})
 }
 return result
}
function changes(value:unknown):ContentResponseChangeIdentity[] {
 const seen=new Set<string>()
 return array(value).map(item=>{
  const row=object(item)
  if(Object.keys(row).length!==3||!['assignmentId','basisResponseId','responseId'].every(key=>Object.hasOwn(row,key)))throw Error('CONTENT_SCOPE_RESPONSE_INPUT')
  const assignmentId=id(row['assignmentId']),basisResponseId=row['basisResponseId']===null?null:id(row['basisResponseId'])
  const responseId=row['responseId']===null?null:id(row['responseId'])
  if(responseId===null&&basisResponseId===null)throw Error('CONTENT_SCOPE_RESPONSE_INPUT')
  if(seen.has(assignmentId))throw Error('CONTENT_SCOPE_RESPONSE_DUPLICATE')
  seen.add(assignmentId);return {assignmentId,basisResponseId,responseId}
 })
}
function responseBasis(value:unknown):ContentScopeResponse[] {
 return array(value).map(item=>{
  const row=object(item)
  if(Object.keys(row).length!==3||!['projectId','assignmentId','responseId'].every(key=>Object.hasOwn(row,key)))throw Error('CONTENT_SCOPE_RESPONSE_INPUT')
  return {projectId:id(row['projectId']),assignmentId:id(row['assignmentId']),responseId:row['responseId']===null?null:id(row['responseId'])}
 })
}

/** 核拟变更的分工、旧响应和新响应身份，供草稿准备和候选预演共用。 */
function checkScopedResponseChanges(input:Readonly<{
 changes:unknown;responses:readonly ContentScopeResponse[]
 selected:ReturnType<typeof resolveContentTargetScope>['responseTargets']
}>){
 const responseChanges=changes(input.changes),violations:ContentScopeViolation[]=[]
 const selectedResponses=new Map(input.selected.map(row=>[row.assignmentId,row.responseId]))
 const basisResponses=new Map(input.responses.map(row=>[row.assignmentId,row.responseId]))
 const usedResponseIds=new Set(input.responses.flatMap(row=>row.responseId===null?[]:[row.responseId]))
 for(const change of responseChanges){
  const responseViolation=(code:ContentScopeViolation['code'])=>violations.push({code,ownerKind:'RESPONSE',ownerId:change.assignmentId,relatedId:change.responseId})
  if(!selectedResponses.has(change.assignmentId))responseViolation('RESPONSE_OUTSIDE_SCOPE')
  if(!basisResponses.has(change.assignmentId)||basisResponses.get(change.assignmentId)!==change.basisResponseId
   ||selectedResponses.has(change.assignmentId)&&selectedResponses.get(change.assignmentId)!==change.basisResponseId)responseViolation('RESPONSE_BASIS_MISMATCH')
  if(change.responseId!==null){
   if(usedResponseIds.has(change.responseId))responseViolation('RESPONSE_ID_REUSE')
   usedResponseIds.add(change.responseId)
  }
 }
 return {responseChanges,violations}
}
function subtreeContains(input:Readonly<{nodeId:string;tree:ReadonlyMap<string,CapturedNode>;roots:ReadonlySet<string>}>):boolean {
 let nodeId=input.nodeId
 const seen=new Set<string>()
 while(!seen.has(nodeId)){
  if(input.roots.has(nodeId))return true
  seen.add(nodeId)
  const entry=input.tree.get(nodeId)
  if(!entry)return false
  nodeId=entry.shape.parentId
 }
 return false
}

/** 使用同一捕获快照核候选意图；当前头的单方修改不冒充候选越界变更。 */
export function previewScopedContentTree(command:ScopedContentPreviewInput):ScopedContentPreview {
 const fields=object(command)
 const input={projectId:id(fields['projectId']),basis:fields['basis'],current:fields['current'],candidate:fields['candidate'],
  targetScope:fields['targetScope'],responses:responseBasis(fields['responses']),
  declaredAddedNodeIds:fields['declaredAddedNodeIds'],responseChanges:fields['responseChanges']}
 const basis=captureNodes(input.basis),current=captureNodes(input.current),candidate=captureNodes(input.candidate)
 const payloads=(tree:ReadonlyMap<string,CapturedNode>)=>[...tree.values()].map(node=>node.payload)
 const comparison=compareContentTreeSnapshots({projectId:input.projectId,basis:payloads(basis),current:payloads(current),candidate:payloads(candidate)})
 const resolution=resolveContentTargetScope({projectId:input.projectId,scope:input.targetScope,
  basisNodes:[...basis.values()].map(node=>node.shape),responses:input.responses})
 const responseScope=checkScopedResponseChanges({changes:input.responseChanges,responses:input.responses,selected:resolution.responseTargets})
 const {responseChanges}=responseScope,declared=new Set<string>()
 for(const value of array(input.declaredAddedNodeIds)){const nodeId=id(value)
  if(declared.has(nodeId))throw Error('CONTENT_SCOPE_ADDITION_DUPLICATE');declared.add(nodeId)}
 const allowed=new Set(resolution.nodeIds),roots=new Set(resolution.scope.targets.flatMap(target=>target.kind==='NODE'&&target.extent==='SUBTREE'?[target.nodeId]:[]))
 const violations:ContentScopeViolation[]=[],changedNodeIds:string[]=[],addedNodeIds=[...candidate.keys()].filter(nodeId=>!basis.has(nodeId)).sort()
 const add=(code:ContentScopeViolation['code'],ownerId:string,relatedId:string|null=null)=>violations.push({code,ownerKind:'NODE',ownerId,relatedId})
 const additionInside=(nodeId:string)=>resolution.projectWide||subtreeContains({nodeId,tree:candidate,roots})
 const parentInside=(parentId:string)=>resolution.projectWide||allowed.has(parentId)||!basis.has(parentId)&&candidate.has(parentId)&&additionInside(parentId)
 for(const nodeId of [...new Set([...basis.keys(),...candidate.keys()])].sort()){
  const b=basis.get(nodeId),t=candidate.get(nodeId)
  if(b?.canonical===t?.canonical&&b?.shape.parentId===t?.shape.parentId)continue
  changedNodeIds.push(nodeId)
  if(!b&&t){
   if(!declared.has(nodeId))add('UNDECLARED_ADDITION',nodeId)
   if(!additionInside(nodeId))add('ADDITION_OUTSIDE_SCOPE',nodeId)
   if(!parentInside(t.shape.parentId))add('STRUCTURE_PARENT_OUTSIDE_SCOPE',nodeId,t.shape.parentId)
  }else{
   if(!resolution.projectWide&&!allowed.has(nodeId))add('NODE_OUTSIDE_SCOPE',nodeId)
   if(b&&(b.shape.parentId!==t?.shape.parentId||b.shape.index!==t.shape.index)){
    if(!parentInside(b.shape.parentId))add('STRUCTURE_PARENT_OUTSIDE_SCOPE',nodeId,b.shape.parentId)
    if(t&&!parentInside(t.shape.parentId))add('STRUCTURE_PARENT_OUTSIDE_SCOPE',nodeId,t.shape.parentId)
   }
  }
 }
 for(const nodeId of declared)if(!addedNodeIds.includes(nodeId))add('UNEXPECTED_ADDITION_DECLARATION',nodeId)
 violations.push(...responseScope.violations)
 return {targetScope:resolution.scope,comparison,scopeCheckPassed:violations.length===0,violations,changedNodeIds,addedNodeIds,responseChanges,
  requiresCurrentAuthorityChecks:true,requiresResponsePayloadChecks:true,requiresMergedSnapshotValidation:true}
}

function readBasisResponseIds(basisManifest:unknown,responseComparison:ReturnType<typeof compareRevisionResponses>){
 const error='CONTENT_SCOPE_ASSIGNMENT_BASIS',assignments=new Set<string>()
 if(basisManifest!==null){
  const basis=snapshotReferenceRecord(basisManifest,error)
  visitSnapshotReferences(basis['responseAssignments'],value=>{
   const assignmentId=snapshotReferenceRecord(value,error)['id']
   if(!snapshotReferenceIdentity(assignmentId)||assignments.has(assignmentId))throw Error(error)
   assignments.add(assignmentId)
  },error)
 }
 const basisIds=new Map<string,string|null>([...assignments].map(assignmentId=>[assignmentId,null]))
 for(const row of responseComparison)if(row.basisResponseId!==null)basisIds.set(row.assignmentId,row.basisResponseId)
 return {assignments,basisIds}
}

/** 从同一固定基准清单投影目标检查使用的分工与答复身份。 */
export function readRevisionBasisResponses(projectId:string,manifest:unknown):readonly ContentScopeResponse[]{
 const error='CONTENT_SCOPE_ASSIGNMENT_BASIS'
 const source=snapshotReferenceRecord(manifest,error)
 const assignments=new Map<string,Readonly<{lineageId:string;version:string}>>()
 visitSnapshotReferences(source['responseAssignments'],value=>{
  const {id:assignmentId,lineageId,version}=snapshotReferenceRecord(value,error)
  if(!snapshotReferenceIdentity(assignmentId)||!snapshotReferenceIdentity(lineageId)||!snapshotReferenceIdentity(version)||
   assignments.has(assignmentId))throw Error(error)
  assignments.set(assignmentId,{lineageId,version})
 },error)
 visitSnapshotReferences(source['responses'],value=>{
  const {assignmentId,lineageId,version}=snapshotReferenceRecord(value,error)
  const assignment=snapshotReferenceIdentity(assignmentId)?assignments.get(assignmentId):undefined
  if(!assignment||assignment.lineageId!==lineageId||assignment.version!==version)throw Error(error)
 },error)
 const compared=compareRevisionResponses({basis:manifest,current:manifest,candidate:manifest,expectedProjectId:projectId})
 return [...readBasisResponseIds(manifest,compared).basisIds].map(([assignmentId,responseId])=>({projectId,assignmentId,responseId}))
}

/** 从三份固定清单提取响应变更，避免以调用方的空变更清单绕过范围核验。 */
export function previewScopedRevisionChanges(
 command:Omit<ScopedContentPreviewInput,'responseChanges'|'responses'>&Partial<Pick<ScopedContentPreviewInput,'responses'>>,
 manifests:Readonly<{basis:unknown;current:unknown;candidate:unknown}>,
){
 const responseComparison=compareRevisionResponses({...manifests,expectedProjectId:command.projectId})
 const {assignments,basisIds}=readBasisResponseIds(manifests.basis,responseComparison)
 const responses=command.responses===undefined
  ?[...basisIds].map(([assignmentId,responseId])=>({projectId:command.projectId,assignmentId,responseId}))
  :responseBasis(command.responses)
 const projected=new Map(responses.map(row=>[row.assignmentId,row.responseId]))
 if(responses.some(row=>row.responseId===null&&!assignments.has(row.assignmentId)))throw Error('CONTENT_SCOPE_ASSIGNMENT_BASIS')
 if(responses.some(row=>row.responseId!==null&&basisIds.get(row.assignmentId)!==row.responseId))
  throw Error('CONTENT_SCOPE_RESPONSE_BASIS')
 for(const row of responseComparison){
  if(row.basisResponseId!==null&&projected.get(row.assignmentId)!==row.basisResponseId)
   throw Error('CONTENT_SCOPE_RESPONSE_BASIS')
 }
 const responseChanges=responseComparison.filter(row=>row.basisResponseId!==row.candidateResponseId)
  .map(row=>({assignmentId:row.assignmentId,basisResponseId:row.basisResponseId,responseId:row.candidateResponseId}))
 return {...previewScopedContentTree({...command,responses,responseChanges}),responseComparison}
}
