/**
 * @module app:lowcode/resources/system/workflow/manage/flow-design-graph-projection
 * 职责：从正式设计文件解析节点坐标与连线路径，投影为 RendererGraph 布局。
 * 边界：不读写平台文件、不修改节点/连线表；解析失败时按节点行顺序兜底排布。
 * AI用途：展示流程图时合并原文件坐标与当前覆盖，保留正式节点行。
 */
import {ApprovalLayout, type FlowDesignGraphLayout, type FlowDesignLayoutOverride} from '@spark-appworks/spark-process'
import type {DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'

export type {FlowDesignGraphLayout, FlowDesignLayoutOverride}

function normalizeText(value: unknown): string {
  return String(value ?? '').trim()
}

function graphId(value: unknown): string {
  return typeof value === 'string' && value === value.trim() ? value : ''
}

export function parseFlowDesignGraphJson(content: string) {
  const graph = ApprovalLayout.read(content)
  return graph && {nodes:graph.nodes, edges:graph.edges}
}

/** 从正式节点与连线视图、原文件文本及可选布局覆盖生成画布。 */
export type FlowDesignGraphLayoutInput = Readonly<{
  /** 持有流程节点记录的视图。 */
  nodeView: DataView
  /** 持有流程连线记录的视图。 */
  edgeView: DataView
  /** 用于解析流程布局的文档正文。 */
  documentText: string
  /** 本次操作显式提供的画布布局。 */
  layoutOverride?: FlowDesignLayoutOverride
}>

export function buildFlowDesignGraphLayout(input: FlowDesignGraphLayoutInput): FlowDesignGraphLayout {
  return projectLayout(input, ApprovalLayout.read(input.documentText))
}

function projectLayout(input: FlowDesignGraphLayoutInput, graph: ReturnType<typeof ApprovalLayout.read>) {
  return ApprovalLayout.project({
    graph, override:input.layoutOverride,
    nodeIds:input.nodeView.rows.map(row => row['rowid']),
    links:input.edgeView.rows.map(row => ({id:row['rowid'], source:row['UpNodeID'], target:row['NextNodeID']})),
  })
}

/** 将当前布局与节点/边行序列化为原设计文件文本。 */
export function serializeFlowDesignGraphJson(input: FlowDesignGraphLayoutInput): string {
  const text=normalizeText(input.documentText)
  const graph = ApprovalLayout.read(text)
  if (text && !graph) throw Error('流程设计原文件结构或图项身份无效，不能覆盖')
  const layout = projectLayout(input, graph)
  const previous = graph?.root ?? {}
  const oldNodes = graph?.nodes ?? [], oldEdges = graph?.edges ?? []
  const effective=(view:DataView)=>view.rows.map(row=>{const key=view.getPkKey(row);return key===undefined?row:view.getEditingRow(key)??row})
  const read=(view:DataView,row:DataView['rows'][number],field:string)=>{if(view.fieldAccess(row,field).read!=='visible')throw Error(`流程图字段不可读: ${field}`);return row[field]}
  const nodeRows=effective(input.nodeView),edgeRows=effective(input.edgeView)
  for(const [stored,rows,view] of [[oldNodes,nodeRows,input.nodeView],[oldEdges,edgeRows,input.edgeView]] as const){
    const ids = new Set(rows.map(row => graphId(row['rowid'])))
    if (ids.has('') || ids.size !== rows.length) throw Error('流程图正式身份无效或重复')
    for(const item of stored){const id=graphId(item['id']);if(!ids.has(id)&&!view.dirtyTracking.isPendingDelete(id))throw Error('原文件图项未返回正式定义，不能覆盖未知图项')}
  }
  const nodeIndex = new Map(oldNodes.map(node => [node['id'],node]))
  const edgeIndex = new Map(oldEdges.map(edge => [edge['id'],edge]))
  const nodes=nodeRows.map(row=>{
    const id=graphId(read(input.nodeView,row,'rowid'));if(!id)throw Error('流程节点缺少正式身份')
    const old=nodeIndex.get(id),position=layout.nodePositions[id]??{x:0,y:0}
    return {...old,id,type:old?.['type']??'rect',...position,properties:{...(isRecord(old?.['properties'])?old['properties']:{}),...(input.nodeView.fieldAccess(row,'TITLE').read==='visible'?{title:normalizeText(row['TITLE'])}:{})}}
  })
  const currentIds = new Set(nodes.map(node => node.id))
  const edges=edgeRows.map(row=>{
    const id=graphId(read(input.edgeView,row,'rowid')),sourceNodeId=graphId(read(input.edgeView,row,'UpNodeID')),targetNodeId=graphId(read(input.edgeView,row,'NextNodeID'))
    if(!id||!sourceNodeId||!targetNodeId)throw Error('流程连线缺少正式身份或端点')
    if(!currentIds.has(sourceNodeId)||!currentIds.has(targetNodeId))throw Error('流程连线端点不属于当前流程')
    const old=edgeIndex.get(id),points=layout.edgePaths[id]
    if (old && !ApprovalLayout.matchesEndpoints(old,sourceNodeId,targetNodeId)) throw Error('原文件连线端点与正式定义不一致，不能覆盖')
    return {...old,id,type:old?.['type']??'polyline',sourceNodeId,targetNodeId,...(points&&points.length>=2?{pointsList:points.map(point=>({...point}))}:{})}
  })
  return JSON.stringify({...previous,nodes,edges})
}
