/**
 * @module @spark-appworks/spark-project-model:io/blueprint-adoption
 * 职责：按本次送审命令核对逐项决定，从原树生成唯一获准计划。
 * 边界：不推导权限，不执行保存。移动和两侧的排序共同决定，拒绝项不进入回读范围。
 * AI用途：确认部分采纳后的正式字段、层级、同级位置和回执目标。
 */
import { freezeOwnData } from '@spark-appworks/spark-utils'
import type { ProjectBlueprintTreeData, ProjectBlueprintTreeNodeData } from '../blueprint/project-blueprint-node'
import {
  compareBlueprintPosition, planProjectBlueprintReplacement,
  type ProjectBlueprintReplacementCommand, type ProjectBlueprintReplacementPlan,
} from './blueprint-replacement'

/** 只在当前审查窗口有效。同键的上一次提案、拷贝或替换字段都不能代签。 */
export type BlueprintChangeDecision = Readonly<{
  /** 本次差异计划的原始不可变命令。 */
  command: ProjectBlueprintReplacementCommand
} & (
  | {
    /** 本次按原稿采纳或拒绝。 */
    decision: 'accept' | 'reject'
    /** 原样决定不能夹带修订内容。 */
    revision?: never
  }
  | {
    /** 只修订本次送审的文本，须再次确认最终差异。 */
    decision: 'revise'
    /** 至少明确给出名称或说明之一。 */
    revision: Readonly<{name: string; memo?: string} | {name?: string; memo: string}>
  }
)>

/**
 * 一个审批步骤展示的原始命令集合。
 * 只用于组织审查，不能代替提交时按原树重算的正式差异。
 */
type Group = readonly ProjectBlueprintReplacementCommand[]

/** 父级相交的移动及排序传递关联。普通字段更新和独立追加仍按单个节点决定。 */
export function groupBlueprintChanges(commands: Group): readonly Group[] {
  const parents = new Map<string, string>()
  function representative(id: string): string {
    let current = id
    while (parents.has(current)) current = parents.get(current) ?? current
    if (id !== current) parents.set(id, current)
    return current
  }
  for (const command of commands) {
    if (command.kind !== 'move') continue
    if (!command.previousParentNodeId) throw Error('移动缺少原父节点，不能确定联动范围')
    const from = representative(command.previousParentNodeId)
    const to = representative(command.parentNodeId)
    if (from !== to) parents.set(from, to)
  }
  const groups: ProjectBlueprintReplacementCommand[][] = []
  const linked = new Map<string, ProjectBlueprintReplacementCommand[]>()
  for (const command of commands) {
    if (command.kind !== 'move' && command.kind !== 'reorder') {
      groups.push([command])
      continue
    }
    const id = representative(command.parentNodeId)
    let group = linked.get(id)
    if (!group) {
      group = []
      linked.set(id, group)
      groups.push(group)
    }
    group.push(command)
  }
  return freezeOwnData(groups)
}

/** 人工修订只替换送审文本。父级、排序、类型和未送审字段不能借此新增。 */
function revisedCommand(item: BlueprintChangeDecision): ProjectBlueprintReplacementCommand {
  const {command} = item
  if (item.decision !== 'revise') {
    if (Object.hasOwn(item, 'revision')) throw Error('原样决定不能夹带修订')
    return command
  }
  const {revision} = item
  if ((command.kind !== 'create' && command.kind !== 'update') || !Object.keys(revision).length) {
    throw Error('仅可修订新增或更新节点的送审文本')
  }
  const fields = {...command.fields}
  for (const [key,value] of Object.entries(revision)) {
    if ((key !== 'name' && key !== 'memo') || typeof value !== 'string' || typeof fields[key] !== 'string' ||
      (key === 'name' && !value.trim())) throw Error('修订字段超出送审范围或值无效')
    fields[key] = value
  }
  return {...command,fields}
}

/** 仅采纳原命令，不能借同名节点或相同字段把旧决定套在新提案上。 */
function approvedChanges(commands: Group, decisions: readonly BlueprintChangeDecision[]): Group {
  const remaining = new Set(commands)
  const accepted = new Map<ProjectBlueprintReplacementCommand,ProjectBlueprintReplacementCommand>()
  const received = Array.isArray(decisions) ? decisions.length : -1
  if (received !== commands.length) throw Error('蓝图逐项决定不完整')
  for (const item of decisions) {
    const {command,decision} = item
    if (!remaining.delete(command) || !['accept','reject','revise'].includes(decision)) {
      throw Error('蓝图决定重复、过期或无效，请重新审查')
    }
    const reviewed = revisedCommand(item)
    if (decision !== 'reject') accepted.set(command,reviewed)
  }
  if (remaining.size || !accepted.size) throw Error('未采纳本次蓝图差异，未提交保存')
  for (const group of groupBlueprintChanges(commands)) {
    if (group.some(item => accepted.has(item)) && !group.every(item => accepted.has(item))) {
      throw Error('移动和相关排序必须共同决定，请重新审查')
    }
  }
  return commands.flatMap(item => accepted.get(item) ?? [])
}

function nodeIndex(tree: ProjectBlueprintTreeData) {
  const nodes = new Map<string, ProjectBlueprintTreeNodeData>()
  const queue: ProjectBlueprintTreeNodeData[] = [tree]
  for (const item of queue) {
    if (nodes.has(item.nodeId)) throw Error('采纳依据中的节点重复')
    nodes.set(item.nodeId, item)
    for (const child of item.children ?? []) queue.push(child)
  }
  return nodes
}

/** 从原树保留所有未获准内容。只在变动的父级按正式排序键重排，绝不从候选复制子树。 */
function reviewedChildren(before: ProjectBlueprintTreeData, proposed: ProjectBlueprintTreeData, accepted: Group) {
  const nodes = nodeIndex(before)
  const targets = nodeIndex(proposed)
  const changed = new Set<string>()
  for (const item of accepted) {
    const node = targets.get(item.nodeId)
    if (!node || item.kind === 'delete') throw Error('蓝图采纳不支持删除节点')
    const name = item.fields['name'], memo = item.fields['memo']
    nodes.set(item.nodeId, {...node, capability:{
      ...node.capability,
      ...(typeof name === 'string' ? {name} : {}),
      ...(typeof memo === 'string' ? {description:memo} : {}),
    }})
    if (item.kind !== 'update') changed.add(item.parentNodeId)
    if (item.kind === 'move' && item.previousParentNodeId) changed.add(item.previousParentNodeId)
  }
  const children = new Map<string, ProjectBlueprintTreeNodeData[]>()
  for (const node of nodes.values()) {
    if (node === before) continue
    const siblings = children.get(node.parentNodeId) ?? []
    siblings.push(node)
    children.set(node.parentNodeId, siblings)
  }
  const visited = new Set([before.nodeId])
  function attach(parent: string): ProjectBlueprintTreeNodeData[] {
    const siblings = children.get(parent) ?? []
    if (changed.has(parent)) siblings.sort(compareBlueprintPosition)
    return siblings.map(node => {
      if (visited.has(node.nodeId)) throw Error('采纳后蓝图出现循环引用')
      visited.add(node.nodeId)
      return { ...node, children: attach(node.nodeId) }
    })
  }
  const result = attach(before.nodeId)
  if (visited.size !== nodes.size) throw Error('采纳后缺少父节点或出现循环引用')
  return result
}

/** 重新计算同级下标及预期树，正式字段、目标、父级与深度不得超出逐项批准的命令。 */
export function selectBlueprintChanges(
  before: ProjectBlueprintTreeData,
  proposal: ProjectBlueprintReplacementPlan,
  decisions: readonly BlueprintChangeDecision[],
): ProjectBlueprintReplacementPlan {
  if (before.projectId !== proposal.projectId || before.nodeId !== proposal.rootNodeId) {
    throw Error('蓝图审查的应用或根节点已变化')
  }
  const accepted = approvedChanges(proposal.commands, decisions)
  const children = reviewedChildren(before, proposal.expectedTree, accepted)
  const selected = planProjectBlueprintReplacement(before, children, {projectId: proposal.projectId})
  const approved = new Map(accepted.map(item => [item.nodeId, item]))
  for (const item of selected.commands) {
    const original = approved.get(item.nodeId)
    if (original?.kind !== item.kind || item.parentNodeId !== original.parentNodeId ||
      item.previousParentNodeId !== original.previousParentNodeId || item.depth !== original.depth ||
      Object.keys(item.fields).length !== Object.keys(original.fields).length ||
      Object.entries(item.fields).some(([field,value]) => original.fields[field] !== value)) {
      throw Error('采纳后产生未经确认的蓝图差异，请重新审查')
    }
    approved.delete(item.nodeId)
  }
  if (approved.size) throw Error('采纳后缺少已确认的蓝图差异')
  return selected
}
