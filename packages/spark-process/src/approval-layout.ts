/**
 * @module @spark-appworks/spark-process:approval-layout
 * 职责：按当前审批定义投影可用坐标和折线，兼容旧版布局文件。
 * 边界：缺失或损坏的布局可降级显示，写入时仍须核原文和正式端点。
 * AI用途：审批设计和流程详情共用投影，保存前用原图项核对，不能反推审批状态。
 */
import {graphId, parseDiagram, pathPoints, point, type ProcessLayoutItem, type ProcessLayoutPoint} from './diagram'

/** 原定义的连线与正式端点，历史图不能补造端点。 */
type Link = Readonly<{
  /** 正式连线键。 */
  id: unknown
  /** 正式起点。 */
  source: unknown
  /** 正式终点。 */
  target: unknown
}>

/** 编辑会话仅能覆盖当前图项的坐标和折线。 */
export type FlowDesignLayoutOverride = Readonly<{
  /** 以正式节点键索引本次覆盖位置。 */
  nodePositions?: Readonly<Record<string, ProcessLayoutPoint>>
  /** 以正式连线键索引本次覆盖的折线。 */
  edgePaths?: Readonly<Record<string, readonly ProcessLayoutPoint[]>>
}>

/** 已校验的审批文件结构，与正式模型分开保存。 */
type ApprovalGraph = Readonly<{
  /** 保留未知成员的原始图对象。 */
  root: ProcessLayoutItem
  /** 文件中具有唯一键的节点集合。 */
  nodes: ProcessLayoutItem[]
  /** 文件中具有唯一键的连线集合。 */
  edges: ProcessLayoutItem[]
}>

/** 当前审批图可交给渲染器的布局。 */
export type FlowDesignGraphLayout = Readonly<{
  /** 由正式节点键索引的画布位置。 */
  nodePositions: Readonly<Record<string, ProcessLayoutPoint>>
  /** 端点与当前方向相符的有效折线。 */
  edgePaths: Readonly<Record<string, readonly ProcessLayoutPoint[]>>
}>
/** 本次审批画布投影所能使用的文件、可见定义和编辑范围。 */
type Projection = Readonly<{
  /** 历史布局缺失或无法解析时只做显示降级。 */
  graph: ApprovalGraph | null
  /** 当前定义中实际存在的节点，保留显示顺序。 */
  nodeIds: readonly unknown[]
  /** 当前定义的连线及其正式方向。 */
  links: readonly Link[]
  /** 当前编辑会话显式提供的布局。 */
  override: FlowDesignLayoutOverride | undefined
}>

/** 审批图的历史文件、正式定义和本次编辑始终分别核对。 */
export class ApprovalLayout {
  /** 原图结构损坏时返回空标志，由调用方区分只读降级和禁止保存。 */
  static read(content: string): ApprovalGraph | null {
    try {
      return parseDiagram(content.trim(), 'approval')
    } catch {
      return null
    }
  }

  /** 旧版可以只存折点。任意端点已声明时必须双端同向。 */
  static matchesEndpoints(edge: ProcessLayoutItem, source: unknown, target: unknown): boolean {
    if (!Object.hasOwn(edge,'sourceNodeId') && !Object.hasOwn(edge,'targetNodeId')) return true
    return !!graphId(source) && !!graphId(target) && edge['sourceNodeId'] === source && edge['targetNodeId'] === target
  }

  /** 不显示历史孤立图项，拒绝无效的新编辑，不用旧文件创建正式定义。 */
  static project({graph, nodeIds, links, override}: Projection): FlowDesignGraphLayout {
    const positions = new Map<string, ProcessLayoutPoint>(), paths = new Map<string, ProcessLayoutPoint[]>()
    const nodes = new Set(nodeIds)
    const edges = new Map(links.filter(link => nodes.has(link.source) && nodes.has(link.target))
      .map(link => [link.id, link]))
    for (const node of graph?.nodes ?? []) {
      const id = graphId(node['id'])
      if (!nodes.has(id)) continue
      try { positions.set(id, point(node, true)) } catch { continue }
    }
    for (const edge of graph?.edges ?? []) {
      const id = graphId(edge['id']), link = edges.get(id)
      if (!link || !this.matchesEndpoints(edge, link.source, link.target) || edge['pointsList'] === undefined) continue
      try {
        const points = pathPoints(edge['pointsList'], true)
        if (points.length) paths.set(id, points)
      } catch { continue }
    }
    nodeIds.forEach((key, index) => {
      const id = graphId(key)
      if (id && !positions.has(id)) positions.set(id, {x:120 + (index % 4) * 220, y:80 + Math.floor(index / 4) * 140})
    })
    for (const [id, coordinate] of Object.entries(override?.nodePositions ?? {})) {
      if (nodes.has(id)) positions.set(id, point(coordinate))
    }
    for (const [id, points] of Object.entries(override?.edgePaths ?? {})) {
      if (edges.has(id) && points.length) paths.set(id, pathPoints(points))
    }
    return {nodePositions:Object.fromEntries(positions), edgePaths:Object.fromEntries(paths)}
  }
}
