/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-leaf-move
 * 职责：从正式树行和显式命令准备叶子移动、相对落点和纯 move/reorder 批次的写入字段。
 * 边界：不写 DataView。权限、暂存和回执由调用方执行。
 * AI用途：根据落点选择追加或重排，按原行键生成变更并核对涉及行的编辑许可。
 */
import type { DataRow } from '@spark-appworks/spark-data'
import type { BlueprintReceiptCheck, ProjectBlueprintTreeData, ProjectBlueprintTreeNodeData } from '@spark-appworks/spark-project-model'
import { decodeProjectBlueprintRows, encodeProjectBlueprintFields } from '@spark-appworks/spark-project-model'

/** Explicit pure move/reorder command emitted by the project-planning diff. */
export type BlueprintLeafMoveBatchCommand = Readonly<{
  /** `move` reparents an existing leaf; `reorder` changes only an existing sibling's formal order. */
  kind: 'move' | 'reorder'
  /** Existing rowid from the complete original project tree. */
  nodeId: string
  /** Parent identity in the target tree; must also exist in the original same-project tree. */
  parentNodeId: string
  /** Original parent identity captured by the replacement plan. */
  previousParentNodeId?: string
  /** Target depth and sibling position from the explicit replacement plan. */
  depth: number
  /** 移动后目标节点在同级中的位置。 */
  siblingIndex: number
  /** Exact formal wire fields for this command; only `prowid` and `FunOrderValue` are accepted. */
  fields: Readonly<Record<string, string | number>>
}>

/** Named inputs for one preflighted AI move/reorder batch. */
export type BlueprintLeafMoveBatchOptions = Readonly<{
  /** Complete original tree used by the planner. */
  beforeTree: ProjectBlueprintTreeData
  /** Explicit wire move/reorder commands from the plan. */
  commands: readonly BlueprintLeafMoveBatchCommand[]
  /** Complete target tree represented by those commands. */
  expectedTree: ProjectBlueprintTreeData
  /** Called after owner preflight and immediately before staging. */
  beforeStage?: () => boolean
  /** 仅策划原请求有权接收本次移动回执。 */
  receipt?: BlueprintReceiptCheck | undefined
}>

/** 一条重排写入所指向的正式行及其变更字段。 */
export type PlannedMoveWrite = Readonly<{
  /** 定位要改写的原始蓝图记录。 */
  rowid: string;
  /** 本次记录读写涉及的正式字段。 */
  fields: Readonly<Record<string, unknown>>
}>

/** 追加时指定父节点和顺序，重排时列出各受影响行。 */
export type PlannedMove =
  | Readonly<{
    /** 区分本次移动采用的处理方式。 */
    mode: 'append'; rowid: string; parent: string; order: number }>
  | Readonly<{
    /** 区分本次移动采用的处理方式。 */
    mode: 'reorder'; writes: readonly PlannedMoveWrite[] }>

function normalizedParent(row: DataRow): string {
  return String(row['prowid'] ?? '000000').trim() || '000000'
}

/** 相对落点换成目标父节点和同级下标。 */
export function resolveRelativeMove(input: Readonly<{
  rows: readonly DataRow[]
  nodeId: string
  targetNodeId: string
  position: 'before' | 'after' | 'inner'
}>): Readonly<{ parentId: string; index: number }> {
  const byId = new Map(input.rows.map(row => [String(row['rowid']), row]))
  const moving = byId.get(input.nodeId)
  const target = byId.get(input.targetNodeId)
  if (!moving || !target) throw new Error('蓝图 DataView 未返回相对移动目标的正式行')
  const targetParent = input.position === 'inner' ? input.targetNodeId : normalizedParent(target)
  const siblings = (parent: string) => input.rows.filter(row => normalizedParent(row) === parent && row !== moving)
    .sort((left, right) => Number(left['FunOrderValue'] ?? 0) - Number(right['FunOrderValue'] ?? 0) || String(left['rowid']).localeCompare(String(right['rowid'])))
  const destination = siblings(targetParent)
  let index = destination.length
  if (input.position !== 'inner') {
    const targetIndex = destination.findIndex(row => String(row['rowid']) === input.targetNodeId)
    if (targetIndex < 0) throw new Error('蓝图 DataView 相对排序目标不是当前目标父级的正式子节点')
    index = targetIndex + (input.position === 'after' ? 1 : 0)
  }
  return { parentId: targetParent, index }
}

/** 由正式行算出要写入的父级和排序。追加到另一父节点时只返回目标行。 */
export function planMoveWrites(input: Readonly<{
  nodeKey: string
  parentId: string | null
  index: number
  rows: readonly DataRow[]
  projectId: string
}>): PlannedMove {
  const { nodeKey, parentId, index, rows, projectId } = input
  const byId = new Map(rows.map(row => [String(row['rowid']), row]))
  const moving = byId.get(nodeKey)
  if (!moving) throw new Error(`蓝图 DataView 未返回待移动节点 ${nodeKey}`)
  const targetParentInput = parentId?.trim() ?? '000000'
  const targetParent = targetParentInput === `project-blueprint:${projectId}` ? '000000' : targetParentInput
  if (targetParent !== '000000' && !byId.has(targetParent)) throw new Error('蓝图 DataView 未返回目标父节点')
  if (targetParent === nodeKey) throw new Error('蓝图节点不能移动到自身下')
  let ancestor = targetParent
  const visited = new Set<string>()
  while (ancestor !== '000000') {
    if (ancestor === nodeKey) throw new Error('蓝图节点不能移动到自身后代下')
    if (visited.has(ancestor)) throw new Error('蓝图 DataView 父子关系存在循环')
    visited.add(ancestor)
    const parentRow = byId.get(ancestor)
    if (!parentRow) throw new Error('蓝图 DataView 父子关系不完整')
    ancestor = normalizedParent(parentRow)
  }
  const siblings = (siblingParent: string) => rows.filter(row => normalizedParent(row) === siblingParent)
    .sort((left, right) => Number(left['FunOrderValue'] ?? 0) - Number(right['FunOrderValue'] ?? 0) || String(left['rowid']).localeCompare(String(right['rowid'])))
  const sourceParent = normalizedParent(moving)
  const source = siblings(sourceParent).filter(row => row !== moving)
  const destination = sourceParent === targetParent ? source : siblings(targetParent).filter(row => row !== moving)
  if (index > destination.length) throw new Error('蓝图节点位置超出目标范围')
  if (sourceParent !== targetParent && index === destination.length) {
    const last = destination.at(-1)
    const order = last ? Number(last['FunOrderValue'] ?? 0) + 1 : 0
    return { mode: 'append', rowid: nodeKey, parent: targetParent, order }
  }
  destination.splice(index, 0, moving)
  const patches = new Map<DataRow, Record<string, unknown>>()
  const groups = sourceParent === targetParent ? [[targetParent, destination] as const] : [[sourceParent, source] as const, [targetParent, destination] as const]
  for (const [groupParent, items] of groups) items.forEach((row, order) => {
    const patch: Record<string, unknown> = {}
    if (normalizedParent(row) !== groupParent) patch['prowid'] = groupParent
    if (Number(row['FunOrderValue'] ?? 0) !== order) patch['FunOrderValue'] = order
    if (Object.keys(patch).length) patches.set(row, { ...patches.get(row), ...patch })
  })
  return {
    mode: 'reorder',
    writes: [...patches].map(([row, fields]) => ({ rowid: String(row['rowid']), fields })),
  }
}

function flatten(root: ProjectBlueprintTreeNodeData): ProjectBlueprintTreeNodeData[] {
  return [root, ...(root.children ?? []).flatMap(flatten)]
}

function wireFields(node: ProjectBlueprintTreeNodeData): Record<string, string | number | null> {
  const record = decodeProjectBlueprintRows([node.source])[0]
  if (!record) throw new Error(`蓝图 DataView 移动节点缺少正式 wire 投影：${node.nodeId}`)
  return encodeProjectBlueprintFields({ ...record, parentNodeId: node.parentNodeId, ...(node.navigation === undefined ? {} : { navigation: node.navigation }) })
}

function stableValue(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableValue).join(',')}]`
  if (value !== null && typeof value === 'object') {
    return `{${Object.entries(value).filter(([, entry]) => entry !== undefined).sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableValue(entry)}`).join(',')}}`
  }
  return String(JSON.stringify(value))
}

function nodeFields(node: ProjectBlueprintTreeNodeData): Record<string, unknown> {
  return {
    nodeId: node.nodeId, projectId: node.projectId, kind: node.kind, capability: node.capability,
    navigation: node.navigation ? { ...node.navigation, order: 0 } : undefined, dataSpace: node.dataSpace, prototype: node.prototype,
    source: { ...node.source, prowid: '', FunOrderValue: '' },
  }
}

/** 已核对的叶子移动补丁，同时携带节点身份和视图行键。 */
export type PreparedLeafMove = Readonly<{
  /** 标识准备移动的目标节点。 */
  id: string;
  /** 在当前执行范围定位原始操作对象的键。 */
  key: string | number;
  /** 仅包含本次需要写回的蓝图字段。 */
  patch: Record<string, unknown>
}>

/** 核对原树、目标树和命令，返回可暂存的正式补丁。权限由 canEdit 拒绝。 */
export function prepareLeafMoveBatch(input: Readonly<{
  projectId: string
  beforeTree: ProjectBlueprintTreeData
  current: ProjectBlueprintTreeData
  expectedTree: ProjectBlueprintTreeData
  commands: readonly BlueprintLeafMoveBatchCommand[]
  rows: readonly DataRow[]
  identifyRow: (row: DataRow, id: string) => void
  acceptRow: (row: DataRow, id: string, patch: Readonly<Record<string, unknown>>) => string | number
}>): PreparedLeafMove[] {
  const { beforeTree, current, expectedTree, commands, projectId } = input
  const beforeNodes = flatten(beforeTree)
  const currentNodes = flatten(current)
  const targetNodes = flatten(expectedTree)
  const index = (nodes: readonly ProjectBlueprintTreeNodeData[]) => new Map(nodes.map(node => [node.nodeId, node]))
  const beforeById = index(beforeNodes)
  const currentById = index(currentNodes)
  const targetById = index(targetNodes)
  if (beforeTree.projectId !== projectId || expectedTree.projectId !== projectId || beforeTree.nodeId !== current.nodeId || expectedTree.nodeId !== current.nodeId
    || beforeById.size !== currentById.size || currentById.size !== targetById.size
    || [...currentById.keys()].some(id => !beforeById.has(id) || !targetById.has(id))) throw new Error('蓝图 DataView 移动批次项目或原树身份不匹配')
  for (const [id, currentNode] of currentById) {
    const before = beforeById.get(id)
    if (before?.projectId !== projectId || before.parentNodeId !== currentNode.parentNodeId
      || String(wireFields(before)['FunOrderValue']) !== String(wireFields(currentNode)['FunOrderValue']) || stableValue(nodeFields(before)) !== stableValue(nodeFields(currentNode))
      || String(before.source['rowid']) !== id || String(before.source['SysId']) !== projectId) throw new Error(`蓝图 DataView 移动批次原树已变化或身份无效：${id}`)
  }
  const commandById = new Map<string, BlueprintLeafMoveBatchCommand>()
  for (const command of commands) {
    if (!command.nodeId || commandById.has(command.nodeId)) throw new Error(`蓝图 DataView 移动批次目标重复或无效：${command.nodeId}`)
    commandById.set(command.nodeId, command)
  }
  const movingIds = new Set(commands.filter(command => command.kind === 'move').map(command => command.nodeId))
  if (commands.some(command => command.kind === 'move' && movingIds.has(command.parentNodeId))) throw new Error('蓝图 DataView 移动批次禁止目标父节点与移动叶节点同批')
  const changedIds = new Set<string>()
  for (const [id, before] of beforeById) {
    const target = targetById.get(id)
    if (!target) throw new Error(`蓝图 DataView 移动批次目标树缺少原节点 ${id}`)
    if (before.parentNodeId !== target.parentNodeId || String(wireFields(before)['FunOrderValue']) !== String(wireFields(target)['FunOrderValue'])) changedIds.add(id)
    if (stableValue(nodeFields(before)) !== stableValue(nodeFields(target))) throw new Error(`蓝图 DataView 纯移动批次包含非位置字段修改：${id}`)
  }
  if (changedIds.size !== commandById.size || [...changedIds].some(id => !commandById.has(id))) throw new Error('蓝图 DataView move/reorder 命令未精确覆盖目标父关系与排序变化')
  const patches: PreparedLeafMove[] = []
  for (const [id, command] of commandById) {
    const original = beforeById.get(id)
    const target = targetById.get(id)
    const row = input.rows.find(candidate => candidate['rowid'] === id && candidate['SysId'] === projectId)
    if (!original || !target || !row) throw new Error(`蓝图 DataView 移动目标身份无效：${id}`)
    input.identifyRow(row, id)
    const patch = { ...command.fields }
    const keys = Object.keys(patch)
    if (command.kind === 'move') {
      if ((original.children?.length ?? 0) > 0 || command.previousParentNodeId !== original.parentNodeId || command.parentNodeId !== target.parentNodeId || command.parentNodeId === id
        || !beforeById.has(command.parentNodeId) || !Object.hasOwn(patch, 'prowid') || String(patch['prowid']) !== target.parentNodeId || keys.some(field => field !== 'prowid' && field !== 'FunOrderValue')) throw new Error(`蓝图 DataView 仅允许重挂原树叶节点到原树父节点：${id}`)
    } else if (command.previousParentNodeId !== original.parentNodeId || command.parentNodeId !== original.parentNodeId || target.parentNodeId !== original.parentNodeId
      || keys.length !== 1 || keys[0] !== 'FunOrderValue') throw new Error(`蓝图 DataView reorder 仅允许同父显式排序字段：${id}`)
    const depth = (nodeId: string): number | undefined => {
      let cursor = targetById.get(nodeId)
      let value = 0
      const visited = new Set<string>()
      while (cursor) {
        if (visited.has(cursor.nodeId)) return undefined
        visited.add(cursor.nodeId)
        if (cursor.nodeId === expectedTree.nodeId) return value
        value += 1
        cursor = targetById.get(cursor.parentNodeId)
      }
      return undefined
    }
    const targetDepth = depth(id)
    const targetSiblings = targetNodes.filter(node => node.parentNodeId === target.parentNodeId)
      .sort((left, right) => Number(wireFields(left)['FunOrderValue'] ?? 0) - Number(wireFields(right)['FunOrderValue'] ?? 0) || left.nodeId.localeCompare(right.nodeId))
    if (command.depth !== targetDepth || command.siblingIndex !== targetSiblings.findIndex(node => node.nodeId === id) || command.parentNodeId !== target.parentNodeId) throw new Error(`蓝图 DataView move/reorder 计划位置与正式目标树不一致：${id}`)
    const expectedFields: Record<string, unknown> = {}
    if (original.parentNodeId !== target.parentNodeId) expectedFields['prowid'] = target.parentNodeId
    if (String(wireFields(original)['FunOrderValue']) !== String(wireFields(target)['FunOrderValue'])) expectedFields['FunOrderValue'] = wireFields(target)['FunOrderValue']
    if (keys.length !== Object.keys(expectedFields).length || keys.some(field => !Object.hasOwn(expectedFields, field) || !Object.is(patch[field], expectedFields[field]))) throw new Error(`蓝图 DataView 命令字段与正式目标位置不一致：${id}`)
    const key = input.acceptRow(row, id, patch)
    patches.push({ id, key, patch })
  }
  for (const [id, node] of targetById) {
    if (id === expectedTree.nodeId) continue
    let cursor = node.parentNodeId
    const visited = new Set([id])
    while (cursor !== expectedTree.nodeId) {
      if (visited.has(cursor)) throw new Error(`蓝图 DataView 移动目标存在循环：${id}`)
      visited.add(cursor)
      const parent = targetById.get(cursor)
      if (parent?.projectId !== projectId) throw new Error(`蓝图 DataView 移动目标父闭包无效：${id}`)
      cursor = parent.parentNodeId
    }
  }
  return patches
}

/** 正式回读树必须与计划目标的父级和排序一致。 */
export function assertLeafMoveReadback(confirmed: ProjectBlueprintTreeData, expectedTree: ProjectBlueprintTreeData): void {
  const confirmedById = new Map(flatten(confirmed).map(node => [node.nodeId, node]))
  for (const [id, node] of new Map(flatten(expectedTree).map(item => [item.nodeId, item]))) {
    const actual = confirmedById.get(id)
    const message = `蓝图 DataView 移动批次正式树回读不一致：${id}`
    if (actual === undefined) {
      throw new Error(message)
    }
    if (actual.parentNodeId !== node.parentNodeId || String(wireFields(actual)['FunOrderValue']) !== String(wireFields(node)['FunOrderValue'])) {
      throw new Error(message)
    }
  }
}
