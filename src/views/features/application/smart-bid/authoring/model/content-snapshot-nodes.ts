import type { DataViewKey } from '@spark-appworks/spark-data'
/**
 * @module app:views/features/application/smart-bid/authoring/model/content-snapshot-nodes
 * 职责：在原完整成员视图中装配固定清单节点，核精确集合、结构和逐项摘要。
 * 边界：不复制节点真源或逐节点重查，不保存/采用；其它业务分组、外部引用和rootHash仍另核。
 * AI用途：已核快照索引交完整成员绑定，标准组件继续消费同一DataView。
 */
import {buildDataViewKey,type DataView,type DataViewFilterTree,type TreeConfig} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {hashContentNode} from '@/views/features/application/smart-bid/domain/content-node-hash'
import {validateContentTreeStructure} from '@/views/features/application/smart-bid/domain/content-tree-structure'
import {readContentNodeFactIds,readContentNodeLinks,readContentNodeResourceVersions} from '@/views/features/application/smart-bid/domain/content/content-node-links'
import {hashContentSubtrees,SUBTREE_HASH_CONTRACT,type ContentSubtreeHash} from '@/views/features/application/smart-bid/domain/content/hashes/content-subtree-hash'
import {assertContentNodeVersionPayload} from './content-node-version-reader'
import {assertRegistrationViewRefreshable} from '../../authority/original-registration-view'
import {hasContentScopeCondition,type ContentRevisionReadHost} from './content-revision-reader'
import type {ContentSnapshotIndexBinding,ContentSnapshotRole} from './hashes/content-snapshot-reader'

const memberViews:Record<ContentSnapshotRole,string>={basis:'basisSnapshotMembers',head:'headSnapshotMembers',
 candidate:'snapshotMembers',adoption:'adoptionSnapshotMembers'}

/** 整批原成员绑定；空节点清单不绑定旧视图，也不发空IN查询。 */
export type ContentSnapshotNodesBinding=Readonly<{
 /** 在本次页面调用内定位已声明视图的绑定地址。 */
 dataViewKey:DataViewKey|null;
   /** 标记目标节点是否属于指定版本。 */
   nodeMembershipVerified:true;
   /** 要求按业务章节范围核对内容归属。 */
   requiresBusinessSectionChecks:true;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
 /** 规定子树摘要涵盖的内容及比较方式。 */
 subtreeHashContract:typeof SUBTREE_HASH_CONTRACT;
   /** 按子树身份存储待核对的内容摘要。 */
   subtreeHashes:readonly ContentSubtreeHash[]
 /** 提取目标内容明确引用的事实标识。 */
 readFactIds:(nodeIds:readonly string[])=>readonly string[]
 /** 列出内容所依赖的计算表标识。 */
 readCalculationTableIds:(nodeIds:readonly string[])=>readonly string[]
 /** 读取本次内容涉及的资源引用。 */
 readResourceReferences:(nodeIds:readonly string[])=>ReadonlyArray<Readonly<{nodeId:string;resourceVersionId:string}>>
}>
function validScope(view:DataView):boolean {
 const hashScope=(node:DataViewFilterTree):boolean=>{
  if('logic' in node)return node.logic==='and'&&node.filters.some(hashScope)
  return node.field==='nodeHash'&&node.operator==='in'&&isRecord(node.value)
   &&node.value['Type']==='GetInputParam'&&node.value['ParamName']==='nodeHashes'
 }
 return view.dataTable?.modelBinding?.modelName==='ContentNodeVersion'&&view.commitMode==='staged'
  &&view.queryConfig.allPages===true&&view.queryConfig.pagination==='paged'&&view.filterExpression===undefined
  &&hasContentScopeCondition(view,'projectId',{Type:'GetInputParam',ParamName:'projectId'})
  &&view.scopeFilter!==undefined&&hashScope(view.scopeFilter)
}

/** 一次完整成员查询保留所有原证明；结构、集合或任一摘要不符均不交出有效绑定。 */
export async function readContentSnapshotNodes(host:ContentRevisionReadHost,snapshot:ContentSnapshotIndexBinding):Promise<ContentSnapshotNodesBinding> {
 const {runtime,scenarioId,projectId,assertCurrent:assertHost}=host
 const assertOwners=()=>{assertHost();snapshot.assertCurrent()}
 assertOwners()
 if(snapshot.index.projectId!==projectId)throw Error('CONTENT_SNAPSHOT_NODES_PROJECT')
 const members=snapshot.index.nodes
 if(!members.length){
  const emptySelection=(nodeIds:readonly string[],error:string)=>{
   assertOwners()
   if(nodeIds.length)throw Error(error)
   return Object.freeze([])
  }
  return Object.freeze({dataViewKey:null,nodeMembershipVerified:true,requiresBusinessSectionChecks:true,assertCurrent:assertOwners,
   subtreeHashContract:SUBTREE_HASH_CONTRACT,subtreeHashes:Object.freeze([]),
   readFactIds:(nodeIds:readonly string[])=>emptySelection(nodeIds,'CONTENT_SNAPSHOT_FACT_SCOPE'),
   readCalculationTableIds:(nodeIds:readonly string[])=>emptySelection(nodeIds,'CONTENT_SNAPSHOT_NODE_SCOPE'),
   readResourceReferences:(nodeIds:readonly string[])=>emptySelection(nodeIds,'CONTENT_SNAPSHOT_NODE_SCOPE')})
 }
 const dataViewKey=buildDataViewKey('ContentNodeVersion',memberViews[snapshot.role],scenarioId),view=runtime.resolveView(dataViewKey)
 if(!view||!validScope(view))throw Error('CONTENT_SNAPSHOT_NODES_SCOPE_REQUIRED')
 if(view.hasEditingChanges())throw Error('CONTENT_SNAPSHOT_NODES_EDITING')
 assertRegistrationViewRefreshable(view,'CONTENT_SNAPSHOT_NODES_STALE')
 const treeConfig:TreeConfig={idField:'nodeId',parentIdField:{field:'payload',path:['parentId'],format:'native'},
  orderField:{field:'payload',path:['index'],format:'native'},textField:'nodeId',rootParentValue:projectId,lazy:false,treeMode:'flat'}
 view.setTreeConfig(treeConfig)
 const treeSignature=JSON.stringify(view.treeConfig)
 const expected=new Map(members.map(node=>[node.nodeId,node.nodeHash])),hashes=Object.freeze(members.map(node=>node.nodeHash))
 if(expected.size!==members.length)throw Error('CONTENT_SNAPSHOT_NODES_MEMBERS')
 view.queryConfig={...view.queryConfig,maxRows:members.length+1}
 view.queryContext={...view.queryContext,projectId,nodeHashes:hashes}
 const assertScope=()=>{
  assertOwners()
  if(runtime.resolveView(dataViewKey)!==view||!validScope(view)||view.hasEditingChanges()||view.queryConfig.maxRows!==members.length+1||JSON.stringify(view.treeConfig)!==treeSignature
   ||view.queryContext['projectId']!==projectId||JSON.stringify(view.queryContext['nodeHashes'])!==JSON.stringify(hashes))throw Error('CONTENT_SNAPSHOT_NODES_STALE')
 }
 await view.refresh();assertScope()
 const assertResult=view.captureReadResult()
 if(!view.isCompleteResult(members.length))throw Error('CONTENT_SNAPSHOT_NODES_INCOMPLETE')
 const seen=new Set<string>()
 const prepared=view.rows.map(row=>{
  const nodeId=row['nodeId'],hash=row['nodeHash']
  if(row['projectId']!==projectId||typeof nodeId!=='string'||typeof hash!=='string'||seen.has(nodeId)||expected.get(nodeId)!==hash)throw Error('CONTENT_SNAPSHOT_NODES_MEMBERS')
  seen.add(nodeId)
  const proof=view.captureReadRow(row,['projectId','nodeId','nodeHash','payload']),payload=row['payload']
  assertContentNodeVersionPayload(payload,nodeId)
  const {links,requiresTableGeneratorCheck}=readContentNodeLinks(payload)
  if(links.some(link=>!expected.has(link.targetNodeId)))throw Error('CONTENT_SNAPSHOT_NODES_REFERENCE')
  return {payload,hash,proof,requiresTableGeneratorCheck}
 })
 const errors=validateContentTreeStructure({projectId,nodes:prepared.map(item=>item.payload)})
 if(errors.length)throw Error(`CONTENT_SNAPSHOT_NODES_TREE:${errors.join(';')}`)
 const digests=await Promise.all(prepared.map(item=>hashContentNode(item.payload)))
 assertScope();assertResult();prepared.forEach(item=>item.proof())
 if(prepared.some((item,index)=>item.hash!==digests[index]))throw Error('CONTENT_SNAPSHOT_NODES_HASH')
 const assertCurrent=()=>{
  assertScope();assertResult();prepared.forEach(item=>item.proof())
  if(!view.isCompleteResult(members.length))throw Error('CONTENT_SNAPSHOT_NODES_INCOMPLETE')
 }
 const subtreeHashes=await hashContentSubtrees({projectId,nodes:prepared.map(({payload,hash})=>({
  nodeId:payload.nodeId,parentId:payload.parentId,index:payload.index,type:payload.type,nodeHash:hash}))})
 assertCurrent()
 const selectNodes=(nodeIds:readonly string[],error:string)=>{
  assertCurrent()
  const selected=new Set(nodeIds)
  if(selected.size!==nodeIds.length||nodeIds.some(id=>!expected.has(id)))throw Error(error)
  return prepared.filter(({payload})=>selected.has(payload.nodeId)).sort((a,b)=>
   a.payload.nodeId<b.payload.nodeId?-1:a.payload.nodeId>b.payload.nodeId?1:0)
 }
 const readFactIds=(nodeIds:readonly string[])=>Object.freeze([...new Set(
  selectNodes(nodeIds,'CONTENT_SNAPSHOT_FACT_SCOPE').flatMap(({payload})=>readContentNodeFactIds(payload)))])
 const readCalculationTableIds=(nodeIds:readonly string[])=>Object.freeze(
  selectNodes(nodeIds,'CONTENT_SNAPSHOT_NODE_SCOPE').filter(item=>item.requiresTableGeneratorCheck).map(({payload})=>payload.nodeId))
 const readResourceReferences=(nodeIds:readonly string[])=>Object.freeze(
  selectNodes(nodeIds,'CONTENT_SNAPSHOT_NODE_SCOPE').flatMap(({payload})=>readContentNodeResourceVersions(payload)
   .map(resourceVersionId=>Object.freeze({nodeId:payload.nodeId,resourceVersionId}))))
 return Object.freeze({dataViewKey,nodeMembershipVerified:true,requiresBusinessSectionChecks:true,assertCurrent,
  subtreeHashContract:SUBTREE_HASH_CONTRACT,subtreeHashes,readFactIds,readCalculationTableIds,readResourceReferences})
}
