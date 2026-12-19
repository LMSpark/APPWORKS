/**
 * @module app:lowcode/resources/system/workflow/manage/flow-design-graph-projection
 * 职责：从正式设计文件解析节点坐标与连线路径，投影为 RendererGraph 布局。
 * 边界：不读写平台文件、不修改节点/连线表；解析失败时按节点行顺序兜底排布。
 * AI用途：展示流程图时合并原文件坐标与当前覆盖，保留正式节点行。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import type {DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'

/** 按节点和连线标识组织的画布坐标与折点序列。 */
export type FlowDesignGraphLayout = Readonly<{
  /** 按节点标识索引画布坐标。 */
  nodePositions: Readonly<Record<string, {x: number; y: number}>>
  /** 各条连线在画布中的路径。 */
  edgePaths: Readonly<Record<string, ReadonlyArray<{x: number; y: number}>>>
}>

function normalizeText(value: unknown): string {
  return String(value ?? '').trim()
}

function graphId(value: unknown): string {
  return typeof value === 'string' && value === value.trim() ? value : ''
}

function isGraphList(value: unknown): value is Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return false
  const seen = new Set<string>()
  for (const item of value) {
    const id = isRecord(item) ? graphId(item['id']) : ''
    if (!id || seen.has(id)) return false
    seen.add(id)
  }
  return true
}

function readGraph(content: string) {
  const text = normalizeText(content)
  if (!text) return null
  try {
    let parsed: unknown = parseJsonValue(text)
    if (typeof parsed === 'string') parsed = parseJsonValue(parsed)
    if (!isRecord(parsed) || !isGraphList(parsed['nodes']) || !isGraphList(parsed['edges'])) return null
    return {original:parsed, nodes:parsed['nodes'], edges:parsed['edges']}
  } catch {
    return null
  }
}

export function parseFlowDesignGraphJson(content: string): Readonly<{
  nodes: ReadonlyArray<Record<string, unknown>>
  edges: ReadonlyArray<Record<string, unknown>>
}> | null {
  const graph = readGraph(content)
  return graph && {nodes:graph.nodes,edges:graph.edges}
}

/** 旧文件可只记录路径，已声明端点时必须与正式连线同时匹配。 */
function matchesEndpoints(edge: Record<string,unknown>, source: unknown, target: unknown): boolean {
  if (!Object.hasOwn(edge,'sourceNodeId') && !Object.hasOwn(edge,'targetNodeId')) return true
  return !!graphId(source) && !!graphId(target) && edge['sourceNodeId'] === source && edge['targetNodeId'] === target
}

function readPoint(value: unknown): {x: number; y: number} | undefined {
  if (!isRecord(value)) return undefined
  const x = Number(value['x']), y = Number(value['y'])
  return Number.isFinite(x) && Number.isFinite(y) ? {x, y} : undefined
}

function readPointsList(edge: Readonly<Record<string, unknown>>): ReadonlyArray<{x: number; y: number}> | undefined {
  const raw = edge['pointsList']
  if (!Array.isArray(raw) || raw.length < 2) return undefined
  const points = raw.map(item => readPoint(item)).filter((item): item is {x: number; y: number} => Boolean(item))
  return points.length >= 2 ? points : undefined
}

/** 本次设计编辑对节点位置或连线路径的局部覆盖。 */
export type FlowDesignLayoutOverride = Readonly<{
  /** 按节点标识索引画布坐标。 */
  nodePositions?: Readonly<Record<string, {x: number; y: number}>>
  /** 各条连线在画布中的路径。 */
  edgePaths?: Readonly<Record<string, ReadonlyArray<{x: number; y: number}>>>
}>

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

/** 将原设计文件与当前节点/连线行投影为 RendererGraph 布局参数。 */
export function buildFlowDesignGraphLayout(input: FlowDesignGraphLayoutInput): FlowDesignGraphLayout {
  const parsed = parseFlowDesignGraphJson(input.documentText)
  const nodePositions = new Map<string, {x: number; y: number}>()
  const edgePaths = new Map<string, ReadonlyArray<{x: number; y: number}>>()
  const nodeIds = new Set(input.nodeView.rows.map(row => row['rowid']))
  const edgeRows = new Map(input.edgeView.rows.map(row => [row['rowid'],row]))

  for (const node of parsed?.nodes ?? []) {
    const id = graphId(node['id'])
    if (!nodeIds.has(id)) continue
    const point = readPoint(node)
    if (id && point) nodePositions.set(id,point)
  }
  for (const edge of parsed?.edges ?? []) {
    const id = graphId(edge['id'])
    const row = edgeRows.get(id)
    if (!row || !nodeIds.has(row['UpNodeID']) || !nodeIds.has(row['NextNodeID']) ||
      !matchesEndpoints(edge,row['UpNodeID'],row['NextNodeID'])) continue
    const points = readPointsList(edge)
    if (id && points) edgePaths.set(id,points)
  }

  input.nodeView.rows.forEach((row, index) => {
    if (!isRecord(row)) return
    const id = graphId(row['rowid'])
    if (!id || nodePositions.has(id)) return
    nodePositions.set(id,{x: 120 + (index % 4) * 220, y: 80 + Math.floor(index / 4) * 140})
  })

  const sessionPositions = input.layoutOverride?.nodePositions
  if (sessionPositions) {
    for (const [id, point] of Object.entries(sessionPositions)) {
      if (nodeIds.has(id) && isRecord(point) && Number.isFinite(point.x) && Number.isFinite(point.y)) nodePositions.set(id,{x: point.x, y: point.y})
    }
  }
  const sessionPaths = input.layoutOverride?.edgePaths
  if (sessionPaths) {
    for (const [id, points] of Object.entries(sessionPaths)) {
      if (edgeRows.has(id) && Array.isArray(points) && points.length > 0) edgePaths.set(id,points)
    }
  }

  return {nodePositions:Object.fromEntries(nodePositions), edgePaths:Object.fromEntries(edgePaths)}
}

/** 将当前布局与节点/边行序列化为原设计文件文本。 */
export function serializeFlowDesignGraphJson(input: FlowDesignGraphLayoutInput): string {
  const layout = buildFlowDesignGraphLayout(input)
  const text=normalizeText(input.documentText)
  const graph = readGraph(text)
  if (text && !graph) throw Error('流程设计原文件结构或图项身份无效，不能覆盖')
  const previous = graph?.original ?? {}
  const oldNodes = graph?.nodes ?? [], oldEdges = graph?.edges ?? []
  const effective=(view:DataView)=>view.rows.map(row=>{const key=view.getPkKey(row);return key===undefined?row:view.getEditingRow(key)??row})
  const read=(view:DataView,row:DataView['rows'][number],field:string)=>{if(view.fieldAccess(row,field).read!=='visible')throw Error(`流程图字段不可读: ${field}`);return row[field]}
  const nodeRows=effective(input.nodeView),edgeRows=effective(input.edgeView)
  for(const [stored,rows,view] of [[oldNodes,nodeRows,input.nodeView],[oldEdges,edgeRows,input.edgeView]] as const){
    const ids = new Set(rows.map(row => graphId(row['rowid'])))
    if (ids.has('') || ids.size !== rows.length) throw Error('流程图正式身份无效或重复')
    for(const item of stored){const id=graphId(item['id']);if(!ids.has(id)&&!view.dirtyTracking.isPendingDelete(id))throw Error('原文件图项未返回正式定义，不能覆盖未知图项')}
  }
  const nodes=nodeRows.map(row=>{
    const id=graphId(read(input.nodeView,row,'rowid'));if(!id)throw Error('流程节点缺少正式身份')
    const old=oldNodes.find(node=>node['id']===id),position=layout.nodePositions[id]??{x:0,y:0}
    return {...old,id,type:old?.['type']??'rect',...position,properties:{...(isRecord(old?.['properties'])?old['properties']:{}),...(input.nodeView.fieldAccess(row,'TITLE').read==='visible'?{title:normalizeText(row['TITLE'])}:{})}}
  })
  const edges=edgeRows.map(row=>{
    const id=graphId(read(input.edgeView,row,'rowid')),sourceNodeId=graphId(read(input.edgeView,row,'UpNodeID')),targetNodeId=graphId(read(input.edgeView,row,'NextNodeID'))
    if(!id||!sourceNodeId||!targetNodeId)throw Error('流程连线缺少正式身份或端点')
    if(!nodes.some(node=>node.id===sourceNodeId)||!nodes.some(node=>node.id===targetNodeId))throw Error('流程连线端点不属于当前流程')
    const old=oldEdges.find(edge=>edge['id']===id),points=layout.edgePaths[id]
    if (old && !matchesEndpoints(old,sourceNodeId,targetNodeId)) throw Error('原文件连线端点与正式定义不一致，不能覆盖')
    return {...old,id,type:old?.['type']??'polyline',sourceNodeId,targetNodeId,...(points&&points.length>=2?{pointsList:points.map(point=>({...point}))}:{})}
  })
  return JSON.stringify({...previous,nodes,edges})
}
