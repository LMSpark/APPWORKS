/**
 * @module @spark-appworks/spark-process:workflow-graph
 * 职责：按有向端点核对新增连接、输入来源与整流试跑的检查顺序。
 * 边界：宿主先查正式节点、连线身份和执行域。这里只用本次可见的端点，不求值分支条件。
 * AI用途：连线编辑传入排除原边后的集合，删除预览传入投影后的集合。
 */

/** 已由原视图核对的有向连接。不同连线键不能重复声明同一对端点。 */
export type WorkflowLink<Key extends string | number = string> = Readonly<{
  /** 上游节点的正式键，保持原类型。 */
  source: Key
  /** 接收该输出的下游节点键。 */
  target: Key
}>

/** 保留平行边，按请求方向索引。不同路径汇合与同一条边重复需要分开判断。 */
function neighbors<Key extends string | number>(links: ReadonlyArray<WorkflowLink<Key>>, reverse: boolean): Map<Key, Key[]> {
  const index = new Map<Key, Key[]>()
  for (const {source, target} of links) {
    const from = reverse ? target : source
    const to = reverse ? source : target
    const rows = index.get(from)
    if (rows) rows.push(to)
    else index.set(from, [to])
  }
  return index
}

/** 只检查拟增加的边是否重复或形成反向路径。编辑既有边时，调用方先按原连线键排除自身。 */
export function assertWorkflowConnection(links: ReadonlyArray<WorkflowLink<string | number>>, edge: WorkflowLink<string | number>): void {
  if (edge.source === edge.target) throw Error('不能连接节点自身')
  const children = neighbors(links, false)
  if (children.get(edge.source)?.includes(edge.target)) throw Error('相同端点连线重复')
  const pending = [edge.target], seen = new Set<string | number>()
  for (const node of pending) {
    if (node === edge.source) throw Error('连线将形成环')
    if (seen.has(node)) continue
    seen.add(node)
    for (const child of children.get(node) ?? []) pending.push(child)
  }
}

/** 进入顺序用于试跑前检查，退出顺序让祖先先于引用者出现。仅核本次可达范围。 */
function traverse(links: readonly WorkflowLink[], root: string, direction: 'inputs' | 'execution'): string[] {
  const inputs = direction === 'inputs'
  const index = neighbors(links, inputs)
  const active = new Set<string>(), complete = new Set<string>(), order: string[] = []
  const stack = [{node: root, leaving: false}]
  while (stack.length) {
    const step = stack.pop()
    if (!step) break
    const {node, leaving} = step
    if (leaving) {
      active.delete(node)
      complete.add(node)
      if (inputs && node !== root) order.push(node)
      continue
    }
    if (active.has(node)) throw Error(inputs ? '查询输入祖先路径存在环' : '执行图存在环')
    if (complete.has(node)) continue
    const next = index.get(node) ?? []
    if (new Set(next).size !== next.length) throw Error(inputs ? '查询输入相同端点连线重复' : '执行图连线重复或边界无效')
    active.add(node)
    if (!inputs) order.push(node)
    stack.push({node, leaving: true})
    for (let i = next.length - 1; i >= 0; i--) {
      const child = next[i]
      if (child !== undefined) stack.push({node: child, leaving: false})
    }
  }
  return order
}

/** 从指定节点逆向查正式输入来源。排除自身，共同上游仅出现一次。 */
export function workflowInputAncestors(links: readonly WorkflowLink[], nodeId: string): ReadonlySet<string> {
  return new Set(traverse(links, nodeId, 'inputs'))
}

/** 按原连线顺序列出起点可达节点。宿主核对节点全集和条件，不能以可达推断实际执行。 */
export function workflowExecutionOrder(links: readonly WorkflowLink[], start: string): string[] {
  return traverse(links, start, 'execution')
}
