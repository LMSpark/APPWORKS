/**
 * @module @spark-appworks/spark-process:workflow-layout-document
 * 职责：按一次排版或明确删除集合修改技术工作流布局，保留无关原文成员。
 * 边界：只编辑传入文本。可编辑身份由当前视图核定，历史连线端点不扩张删除范围。
 * AI用途：一次批量排版只解析和序列化各一次，任何补丁无效时整批拒绝。
 */
import {parseDiagram, pathPoints, point, type ProcessLayoutItem, type ProcessLayoutPoint} from './diagram'

/** 节点或连线的原生键，修改时保留原类型。 */
type Key = string | number
/** 单个节点本次的位置变更。 */
type NodeMove = ProcessLayoutPoint & Readonly<{
  /** 由视图确认的原生节点键。 */
  id: Key
}>
/** 单条连线的显式折点变更。 */
type EdgeMove = Readonly<{
  /** 由视图确认的原生连线键。 */
  id: Key
  /** 显式折点，空数组清除折线。 */
  pointsList: readonly ProcessLayoutPoint[]
}>
/** 一次排版的完整变更集合，不允许重复目标。 */
type Arrangement = Readonly<{
  /** 一次排版实际移动的节点。 */
  nodes: readonly NodeMove[]
  /** 一次排版实际修改的连线。 */
  edges: readonly EdgeMove[]
}>
/** 由原命令固定的布局删除范围。 */
type Removal = Readonly<{
  /** 待移除的正式节点键。 */
  nodes: readonly Key[]
  /** 待移除的正式连线键。 */
  edges: readonly Key[]
}>

function readDocument(text: string) {
  const graph = parseDiagram(text, 'workflow')
  const nodes = new Map<string, ProcessLayoutPoint>(), edges = new Map<string, ProcessLayoutPoint[]>()
  for (const node of graph.nodes) {
    if (node['x'] !== undefined || node['y'] !== undefined) nodes.set(String(node['id']), point(node))
  }
  for (const edge of graph.edges) {
    if (edge['pointsList'] === undefined) continue
    const points = pathPoints(edge['pointsList'])
    if (points.length) edges.set(String(edge['id']), points)
  }
  return {graph, nodes, edges}
}

function indexItems(items: ProcessLayoutItem[]) {
  const index = new Map(items.map(item => [String(item['id']), item]))
  const assigned = new Map<string, Key>()
  return (id: Key): ProcessLayoutItem => {
    const name = claimKey(assigned, id)
    const item = index.get(name)
    if (item) {
      if (item['id'] !== id) throw new Error('工作流布局原生键类型不符')
      return item
    }
    const added = {id}
    items.push(added)
    return added
  }
}

/** 技术工作流布局只保留坐标和显式折线，不持有独立草稿。 */
export class WorkflowLayoutDocument {
  /** 从原文投影画布坐标，不返回原文件中的业务属性。 */
  static read(text: string) {
    const {nodes, edges} = readDocument(text)
    return {nodePositions:Object.fromEntries(nodes), edgePaths:Object.fromEntries(edges)}
  }

  /** 对本次排版统一检查重复、非法坐标及原生键，不改调用者的输入。 */
  static arrange(text: string, change: Arrangement): string {
    const {graph} = readDocument(text)
    if (!change.nodes.length && !change.edges.length) return text
    const node = indexItems(graph.nodes), edge = indexItems(graph.edges)
    for (const move of change.nodes) Object.assign(node(move.id), point(move))
    for (const move of change.edges) edge(move.id)['pointsList'] = pathPoints(move.pointsList)
    return JSON.stringify({...graph.root, nodes:graph.nodes, edges:graph.edges})
  }

  /** 按原生键移除命令指定的图项。键类型冲突时整批拒绝，未命中时保留原文格式。 */
  static remove(text: string, ids: Removal): string {
    const {graph} = readDocument(text)
    const nodes = retainOthers(graph.nodes, ids.nodes)
    const edges = retainOthers(graph.edges, ids.edges)
    if (graph.nodes.length === nodes.length && graph.edges.length === edges.length) return text
    return JSON.stringify({...graph.root, nodes, edges})
  }
}

function claimKey(assigned: Map<string, Key>, id: Key): string {
  if (typeof id === 'string' ? !id.trim() : !Number.isFinite(id)) throw new Error('工作流布局身份无效')
  const name = String(id)
  if (assigned.has(name)) throw new Error('工作流布局补丁身份重复')
  assigned.set(name, id)
  return name
}

function retainOthers(items: ProcessLayoutItem[], keys: readonly Key[]): ProcessLayoutItem[] {
  const names = new Map<string, Key>()
  for (const id of keys) claimKey(names, id)
  return items.filter(item => {
    const id = item['id']
    const target = names.get(String(id))
    if (target === undefined) return true
    if (target !== id) throw new Error('工作流布局原生键类型不符')
    return false
  })
}
