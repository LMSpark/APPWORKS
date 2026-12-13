/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-data-space-impact
 * 职责：从已装载的蓝图行准备数据空间影响范围。
 * 边界：不持有 DataView，不查询。祖先补读和字段可见性由调用方传入。
 * AI用途：变更数据空间前定位已加载行中的引用，避免将局部结果当作完整清单。
 */
import type { DataRow } from '@spark-appworks/spark-data'

/** One blueprint node bound to a data space, with its full title path from the root. */
export type BlueprintDataSpaceImpact = Readonly<{
  /** Stable blueprint node identity (Base_NavigationInfo.rowid). */
  nodeId: string
  /** Root-to-node titles (navigation title, else capability name, else node id) joined by " / ". */
  path: string
  /** Visible NavigationUrl of the node; empty when unset or unreadable. */
  navigationTarget: string
}>

/** 当前项目中 conid 等于目标的节点。conid 不可读即失败，不以缺失字段推断未绑定。 */
export function boundImpactNodeIds(input: Readonly<{
  rows: readonly DataRow[]
  projectId: string
  targetId: string
  conidReadable: (row: DataRow) => boolean
}>): string[] {
  const bound: string[] = []
  for (const row of input.rows) {
    if (row['SysId'] !== input.projectId) continue
    if (!input.conidReadable(row)) throw new Error('数据空间影响范围不完整：存在 conid 不可读或已脱敏的蓝图节点')
    if (String(row['conid'] ?? '').trim() === input.targetId) bound.push(String(row['rowid']))
  }
  return bound
}

/** 自根到目标的节点身份链。懒加载由 loadMissingRow 补读，完整树模式缺失即失败。 */
export async function ancestorNodePath(input: Readonly<{
  targetId: string
  maxDepth: number
  isRootParent: (id: string) => boolean
  findRow: (nodeId: string) => DataRow | undefined
  loadMissingRow?: (nodeId: string) => Promise<void>
}>): Promise<string[]> {
  const path: string[] = []
  const seen = new Set<string>()
  let cursor = input.targetId
  while (!input.isRootParent(cursor)) {
    if (seen.has(cursor)) throw new Error(`蓝图节点父级链存在循环：${cursor}`)
    if (seen.size >= input.maxDepth) throw new Error('蓝图节点父级链超过允许深度')
    seen.add(cursor)
    let row = input.findRow(cursor)
    if (!row && input.loadMissingRow) {
      await input.loadMissingRow(cursor)
      row = input.findRow(cursor)
    }
    if (!row) throw new Error(cursor === input.targetId ? `当前应用蓝图中未找到 nodeId=${input.targetId}` : `未读取到蓝图父节点：${cursor}`)
    path.unshift(cursor)
    cursor = String(row['prowid'] ?? '').trim()
  }
  return path
}

/** 按功能路径排序的冻结影响范围。 */
export function freezeImpactRecords(input: Readonly<{
  paths: ReadonlyMap<string, readonly string[]>
  title: (nodeId: string) => string
  navigationTarget: (nodeId: string) => string
}>): readonly BlueprintDataSpaceImpact[] {
  return [...input.paths].map(([nodeId, path]) => Object.freeze({
    nodeId,
    path: path.map(id => input.title(id)).join(' / '),
    navigationTarget: input.navigationTarget(nodeId),
  })).sort((left, right) => left.path.localeCompare(right.path, 'zh-CN') || left.nodeId.localeCompare(right.nodeId))
}
