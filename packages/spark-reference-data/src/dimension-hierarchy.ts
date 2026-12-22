/**
 * @module @spark-appworks/spark-reference-data:dimension-hierarchy
 * 职责：按调用方核实的唯一键遍历父链，标明缺项或环上的键。
 * 边界：只处理同一范围的原始标识。键的来源、归属、可见性及问题的业务含义分别由调用方判定。
 * AI用途：供字典项只读路径和来源集合保存前检查共用。
 */

/** 先核选中的路径。其他分支的首个问题不抹去已经核过的路径。 */
type HierarchyReading = Readonly<{
  /** 从无父项的节点到选中项。 */
  path?: readonly string[]
  /** 缺少的父键或再次访问的环上节点。 */
  issue?: Readonly<{kind: 'missing' | 'cycle'; key: string}>
}>

/** 顺着父指针迭代，每个已走完的后缀只查一次。父键为 null 才表示无父项。 */
export function inspectDimensionHierarchy(parents: ReadonlyMap<string, string | null>, selected?: string): HierarchyReading {
  const checked = new Set<string>()
  function visit(start: string): HierarchyReading {
    const branch = new Set<string>()
    let key: string | null = start
    while (key !== null && !checked.has(key)) {
      if (branch.has(key)) return {issue: {kind: 'cycle', key}}
      const parent = parents.get(key)
      if (parent === undefined) return {issue: {kind: 'missing', key}}
      branch.add(key)
      key = parent
    }
    for (const id of branch) checked.add(id)
    return selected === start ? {path: [...branch].reverse()} : {}
  }
  const current = selected === undefined ? {} : visit(selected)
  if (current.issue) return current
  for (const key of parents.keys()) {
    if (checked.has(key)) continue
    const {issue} = visit(key)
    if (issue) return {...current, issue}
  }
  return current
}
