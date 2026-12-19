/**
 * @module app:lowcode/resources/structured-config/workflow-definition/connectors
 * 职责：正式工作流连线的端点/环校验与原DataView新增、精确保存。
 * 边界：连线不是布局；不复制节点或草稿，未知提交仅沿原DataSet核验，不重复新增。
 * AI用途：添加连线时检查端点与环路，结果未知时保留原批次。
 */
import {settleWorkflowSave} from '@/platform-adapters/resources/structured-config/workflow-definition/save-receipt'
import {RequestState,type DataSet,type DataView,type DataRow} from '@spark-appworks/spark-data'
import {WorkflowDefinitionReferenceReader} from './definition-reference-reader'
import {definitionTargetDraftSignature} from '@/platform-adapters/data-space/model-source/data-space-definition-save'
import {workflowFieldChanges} from './fields/query-field-context'
import {isRecord} from '@spark-appworks/spark-utils'
function read(view:DataView,row:DataRow,field:string):unknown{
 if(view.fieldAccess(row,field).read!=='visible')throw Error(`连线定义字段不可读: ${field}`)
 return row[field]
}
function scope(ds:DataSet,workflowId:string){
 const definition=ds.getView('Base_WorkflowDefinition'),nodes=ds.getView('Base_WorkflowNodeDefinition'),edges=ds.getView('Base_WorkflowConnectors')
 if(ds.destroyed||!workflowId.trim()||!definition||!nodes||!edges)throw Error('连线工作区已失效')
 for(const view of [definition,nodes,edges])if(view.destroyed||view.mutating||view.loadingError||view.requestState!==RequestState.Loaded
  ||view.queryContext['workflowId']!==workflowId||view.rows.length+view.dirtyTracking.pendingDeleteIds.size-view.dirtyTracking.pendingCreateIds.size!==view.total)throw Error('连线工作区未完整读取或归属已变化')
 const root=definition.rows[0]
 if(definition.rows.length!==1||!root||read(definition,root,'rowid')!==workflowId||definition.getPkKey(root)!==workflowId)throw Error('连线流程身份不唯一')
 return {nodes,edges}
}
function validate(parameters:Readonly<{ds:DataSet;workflowId:string;edge:Readonly<{source:string|number;target:string|number}>;existingId?:string|undefined}>){
 const {ds,workflowId,edge,existingId}=parameters

 const views=scope(ds,workflowId)
 validateGraph({...views,workflowId,edge,existingId})
 return views
}

type ConnectorGraph=Readonly<{
 nodes:DataView
 edges:DataView
 workflowId:string
 edge:Readonly<{source:string|number;target:string|number}>
 existingId?:string|undefined
}>
function validateGraph({nodes,edges,workflowId,edge,existingId}:ConnectorGraph):void{
 const byId=new Map<string|number,DataRow>()
 for(const row of nodes.rows){
  const id=nodes.getPkKey(row)
  if(id===undefined||read(nodes,row,'rowid')!==id||byId.has(id)||read(nodes,row,'workflow_id')!==workflowId)throw Error('节点身份或归属不唯一')
  byId.set(id,row)
 }
 const source=byId.get(edge.source),target=byId.get(edge.target)
 if(!source||!target)throw Error('连线端点归属不符')
 if(edge.source===edge.target)throw Error('不能连接节点自身')
 if(String(read(nodes,target,'position_type'))==='0')throw Error('不能连接到开始节点')
 if(String(read(nodes,source,'position_type'))==='2')throw Error('结束节点不能添加下游连线')
 if(nodes.hasEditingChanges(edge.source)||nodes.dirtyTracking.hasPendingChanges(edge.source)||nodes.hasEditingChanges(edge.target)||nodes.dirtyTracking.hasPendingChanges(edge.target))throw Error('请先保存或取消端点节点的修改')
 const links=new Map<string|number,Set<string|number>>(),ids=new Set<string|number>()
 for(const row of edges.rows){
  const id=edges.getPkKey(row),from=read(edges,row,'sourceID'),to=read(edges,row,'targetID')
  if(id===undefined||read(edges,row,'rowid')!==id||ids.has(id)||read(edges,row,'workflow_id')!==workflowId
   ||typeof from!=='string'&&typeof from!=='number'||typeof to!=='string'&&typeof to!=='number'||!byId.has(from)||!byId.has(to))throw Error('原连线身份、端点或归属不符')
  ids.add(id);if(id===existingId)continue
  if(from===edge.source&&to===edge.target)throw Error('相同端点连线重复')
  const children=links.get(from)??new Set<string|number>();children.add(to);links.set(from,children)
 }
 const seen=new Set<string|number>()
 function reaches(id:string|number):boolean{
  if(id===edge.source)return true
  if(seen.has(id))return false
  seen.add(id);return [...links.get(id)??[]].some(reaches)
 }
 if(reaches(edge.target))throw Error('连线将形成环')
}

/** 保存前重查正式图。只比较本次要写的字段，其他连线变化按实际端点与可达性判定。 */
type ConnectorCheck=ConnectorGraph & Readonly<{ds:DataSet;edgeId:string;row:DataRow}>
async function checkConnector(input:ConnectorCheck){
 const {ds,nodes,edges,edge,edgeId,row,workflowId}=input
 const creating=edges.dirtyTracking.isPendingCreate(edgeId)
 const fields=creating?[]:Object.keys(workflowFieldChanges(edges,row,edgeId))
 const assertNodes=nodes.captureReadResult(),assertEdges=edges.captureReadResult()
 const signature=definitionTargetDraftSignature(edges,[edgeId])
 const assertCurrent=()=>{
  assertNodes();assertEdges()
  const current=scope(ds,workflowId)
  if(current.nodes!==nodes||current.edges!==edges||signature!==definitionTargetDraftSignature(edges,[edgeId]))throw Error('连线草稿已变化，请重新确认')
  if(!edges.rows.includes(row))throw Error('原连线已变化')
 }
 const reader=new WorkflowDefinitionReferenceReader({dataSet:ds,workflowId,assertCurrent})
 try{
  const latestNodes=await reader.query(nodes.tableName,['rowid','workflow_id','position_type'])
  const latestEdges=await reader.query(edges.tableName,[...new Set(['rowid','workflow_id','sourceID','targetID',...fields])])
  const latest=latestEdges.rows.find(item=>latestEdges.getPkKey(item)===edgeId)
  if(creating){
   if(latest)throw Error('新增连线身份已被占用')
   if(latestEdges.addActionState()!=='enabled')throw Error('当前查询不允许新增连线')
  }else{
   if(!latest||read(latestEdges,latest,'sourceID')!==edge.source||read(latestEdges,latest,'targetID')!==edge.target)throw Error('正式连线端点已变化')
   if(latestEdges.editActionState(latest)!=='enabled')throw Error('当前查询不允许修改连线')
   for(const field of fields){
    if(latestEdges.fieldAccess(latest,field).write!=='allowed')throw Error('连线字段写权限已变化')
    if(read(latestEdges,latest,field)!==read(edges,row,field))throw Error('正式连线字段已变化')
   }
  }
  validateGraph({nodes:latestNodes,edges:latestEdges,workflowId,edge,existingId:edgeId})
  return assertCurrent
 }finally{reader.dispose()}
}
/** 只编排当前正式连接器视图；新增先形成可取消草稿，保存由显式命令触发。 */
export class WorkflowConnectors{
 /** 在当前条件组中新增条件。 */
 static async add(ds:DataSet,workflowId:string,edge:Readonly<{source:string|number;target:string|number}>):Promise<string>{
  const {edges}=validate({ds,workflowId,edge})
  if(edges.hasUnconfirmedSave||edges.hasEditingChanges()||edges.dirtyTracking.hasPendingChanges())throw Error('请先处理原连线修改或未知提交')
  if(edges.addActionState()!=='enabled')throw Error('当前查询不允许新增连线')
  const result=await edges.addRow({sourceID:edge.source,targetID:edge.target,name:'',description:'',params:'[]'})
  if(!isRecord(result))throw Error('连线新增未返回有效记录')
  const row=edges.rows.find(candidate=>edges.getPkKey(candidate)===edges.getPkKey(result)),id=row&&edges.getPkKey(row)
  if(!row||typeof id!=='string'||read(edges,row,'workflow_id')!==workflowId)throw Error('新增连线未获得当前流程正式身份')
  scope(ds,workflowId);edges.setCurrentRow(row);return id
 }
 /** 向本次资源执行方提交已捕获的修改。 */
 static async save(ds:DataSet,workflowId:string,edgeId:string):ReturnType<DataSet['saveChanges']>{
  const {edges,nodes}=scope(ds,workflowId)
  if(edges.hasUnconfirmedSave){await settleWorkflowSave(edges,edgeId);return {success:true}}
  const row=edges.rows.find(candidate=>edges.getPkKey(candidate)===edgeId)
  if(!row)throw Error('当前连线不存在')
  const effective=edges.getEditingRow(edgeId)??row,source=read(edges,row,'sourceID'),target=read(edges,row,'targetID')
  if(effective['sourceID']!==source||effective['targetID']!==target||effective['workflow_id']!==workflowId)throw Error('请取消不支持的连线端点修改')
  if(typeof source!=='string'&&typeof source!=='number'||typeof target!=='string'&&typeof target!=='number')throw Error('连线端点无效')
  if(edges.dirtyTracking.isPendingCreate(edgeId))validate({ds,workflowId,edge:{source,target},existingId:edgeId})
  if(!edges.hasEditingChanges(edgeId)&&!edges.dirtyTracking.hasPendingChanges(edgeId))throw Error('本次未提交连线变更')
  const assertCurrent=await checkConnector({ds,nodes,edges,workflowId,edgeId,row,edge:{source,target}})
  assertCurrent()
  if(edges.dirtyTracking.isPendingCreate(edgeId))validateGraph({nodes,edges,workflowId,edge:{source,target},existingId:edgeId})
  const result=await settleWorkflowSave(edges,edgeId)
  if(typeof result==='string')throw Error('连线没有本次保存回执')
  return {success:true,data:result}
 }
}
