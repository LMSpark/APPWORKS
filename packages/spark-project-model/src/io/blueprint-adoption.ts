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

/** 单个已选节点的文字提案。必须使用原节点键，省略字段保留原值。 */
type BlueprintRevision = Readonly<{
  /** 本次选中的非根节点正式标识。 */
  nodeId: string
} & (
  | {
    /** 新名称，不能是空白。 */
    name: string
    /** 新说明，空串表示清除。 */
    memo?: string
  }
  | {
    /** 可选的新名称，不能是空白。 */
    name?: string
    /** 本次要求更新的说明。 */
    memo: string
  }
)>

/** 一次提交所有提案。工作台选区独立传入，不能由脚本扩展。 */
export type BlueprintRevisions = Readonly<{
  /** 按原键去重，每项至少提供一个文本字段。 */
  revisions: readonly BlueprintRevision[]
}>

/** 局部修改只返回实际生效的节点键，不向脚本暴露完整蓝图。 */
export type BlueprintRevisionResult = Readonly<{
  /** 本次实际变更的节点键，按蓝图顺序排列。 */
  nodeIds: readonly string[]
}>

/** 只从原树派生候选。选中父级不会扩大到子树，脚本无权传入层级、顺序或完整节点。 */
export function planBlueprintRevisions(
  before: ProjectBlueprintTreeData,
  scope: readonly string[],
  input: BlueprintRevisions,
): ProjectBlueprintReplacementPlan {
  const nodes = nodeIndex(before)
  if (!Array.isArray(scope) || !scope.length || new Set(scope).size !== scope.length ||
    scope.some((id:string) => !nodes.has(id) || id === before.nodeId || id.trim() === '' || id !== id.trim())) {
    throw Error('局部策划选区无效，请重新选择非根节点')
  }
  if (Object.keys(input).length !== 1 || !Object.hasOwn(input,'revisions') || !Array.isArray(input.revisions)) {
    throw Error('局部策划只接收节点修订列表')
  }
  const selected = new Set(scope)
  const revisions = new Map<string, BlueprintRevision>()
  const items: readonly BlueprintRevision[] = input.revisions
  for (const item of items) {
    const fields = {...item}
    const {nodeId, name, memo} = fields
    if (!selected.has(nodeId) || nodes.get(nodeId)?.kind === 'unknown' || revisions.has(nodeId) || Object.keys(fields).length < 2 ||
      Object.keys(fields).some(key => !['nodeId','name','memo'].includes(key)) ||
      ('name' in fields && (typeof name !== 'string' || !name.trim())) ||
      ('memo' in fields && typeof memo !== 'string')) {
      throw Error('局部策划仅允许选区内不重复的原节点名称和说明')
    }
    revisions.set(nodeId, fields)
  }
  function revise(node: ProjectBlueprintTreeNodeData): ProjectBlueprintTreeNodeData {
    const edit = revisions.get(node.nodeId)
    return {
      ...node,
      capability: {
        ...node.capability,
        ...(edit?.name === undefined ? {} : {name: edit.name}),
        ...(edit?.memo === undefined ? {} : {description: edit.memo}),
      },
      ...(node.children ? {children: node.children.map(revise)} : {}),
    }
  }
  const plan = planProjectBlueprintReplacement(before, before.children.map(revise), {projectId:before.projectId})
  if (!plan.commands.length || plan.commands.some(command => command.kind !== 'update' ||
    !revisions.has(command.nodeId) || Object.keys(command.fields).some(key => key !== 'name' && key !== 'memo'))) {
    throw Error('局部策划没有有效差异或包含选区以外的变更')
  }
  return plan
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

/** 采纳后必须提供的节点位置。原父键仅适用于已经存在的节点。 */
type Target = Pick<ProjectBlueprintReplacementCommand,'nodeId'|'parentNodeId'|'depth'|'siblingIndex'>

/** 单批位置命令。重排不能夹带重挂，重挂必须明确给出目标父键。 */
export type BlueprintPositionCommand = Target & Readonly<{
  /** 原始父级，重排时必须仍是该父级。 */
  previousParentNodeId: string
} & (
  | {
    /** 同一父级内改变正式顺序，不修改父级。 */
    kind: 'reorder'
    /** 明确指定正式排序值，不能按界面下标重写整组。 */
    fields: Readonly<{FunOrderValue: number; prowid?: never}>
  }
  | {
    /** 把无下级的原节点重挂到同项目已有节点。 */
    kind: 'move'
    /** 目标父键必传，只有排序也发生变化时才含排序值。 */
    fields: Readonly<{prowid: string; FunOrderValue?: number}>
  }
)>

/** 现有节点只提交审查过的文本。至少指定一个字段，不动导航、授权、排序和子树。 */
type TextUpdate = Target & Readonly<{
  /** 只更新现有节点，不能连带新建子项。 */
  kind: 'update'
  /** 送审时的父节点，独立查询时必须一致。 */
  previousParentNodeId: string
  /** 正式字段与此次采纳一致，允许清空说明。 */
  fields: Readonly<{name: string; memo?: string} | {name?: string; memo: string}>
}>

/** 新增项只能指向原树已存在的父行，正式新增权由原视图逐项复核。 */
type NewChild = Target & Readonly<{
  /** 以候选的稳定节点键在原父级下新增。 */
  kind: 'create'
  /** 提交前须逐项核实原父键、名称、节点类型和实际排序值。 */
  fields: ProjectBlueprintReplacementCommand['fields'] & Readonly<{prowid:string; name:string; conType:string; FunOrderValue:number}>
}>

/** 单次采纳只能产生一个位置批次或一个内容批次，禁止宿主拆单或忽略不支持的操作。 */
export type ApprovedBlueprintPlan = Omit<ProjectBlueprintReplacementPlan,'commands'> & (
  | Readonly<{
    /** 独立位置调整，不得混入内容编辑。 */
    mode:'position'
    /** 仅含实际重挂或修改排序值的节点。 */
    commands: readonly BlueprintPositionCommand[]
  }>
  | Readonly<{
    /** 新增或修改既有节点的名称、说明。 */
    mode:'content'
    /** 同表一次提交，每个原父行新增权与更新字段权独立检查。 */
    commands: ReadonlyArray<NewChild | TextUpdate>
  }>
)

function positionOnly(command: ProjectBlueprintReplacementCommand): command is BlueprintPositionCommand {
  const {kind,fields,parentNodeId,previousParentNodeId}=command
  if (!previousParentNodeId) return false
  const keys=Object.keys(fields)
  if (kind==='reorder') return previousParentNodeId===parentNodeId && keys.length===1 && Number.isFinite(fields['FunOrderValue'])
  return kind==='move' && previousParentNodeId!==parentNodeId && fields['prowid']===parentNodeId &&
    keys.every(key=>key==='prowid'||(key==='FunOrderValue' && Number.isFinite(fields[key])))
}

function contentOnly(command: ProjectBlueprintReplacementCommand): command is NewChild | TextUpdate {
  if (command.kind==='create') {
    const {fields,parentNodeId}=command
    return fields['prowid']===parentNodeId && typeof fields['name']==='string' && typeof fields['conType']==='string' &&
      Number.isFinite(fields['FunOrderValue'])
  }
  const entries=Object.entries(command.fields)
  return command.kind==='update' && command.previousParentNodeId===command.parentNodeId && entries.length>0 &&
    entries.every(([key,value])=>(key==='name'||key==='memo') && typeof value==='string')
}

/** 按原行身份判定可提交的组合。排序键从候选带入，未改排序的同级和未改内容的后代不补写。 */
function approvedBatch(before: ProjectBlueprintTreeData, plan: ProjectBlueprintReplacementPlan): ApprovedBlueprintPlan {
  const {commands}=plan
  const original=nodeIndex(before)
  if (!commands.length) throw Error('没有可提交的蓝图差异')
  if (commands.every(positionOnly)) {
    for (const command of commands) {
      const node=original.get(command.nodeId)
      if (node?.parentNodeId!==command.previousParentNodeId || !original.has(command.parentNodeId) ||
        (command.kind==='move' && node.children?.length)) throw Error('仅允许移动原树叶节点，同父排序不得改变父级')
    }
    return Object.freeze({...plan,mode:'position' as const,commands})
  }
  if (commands.every(contentOnly)) {
    for (const command of commands) {
      if (!original.has(command.parentNodeId)) throw Error('新增子项须有原父节点，不能在尚未回读的新节点下继续新增')
    }
    return Object.freeze({...plan,mode:'content' as const,commands})
  }
  throw Error('不支持该蓝图混合命令。新增可与既有节点的 name/memo 更新合批，移动与排序须独立提交')
}

/** 重新计算同级下标及预期树，正式字段、目标、父级与深度不得超出逐项批准的命令。 */
export function selectBlueprintChanges(
  before: ProjectBlueprintTreeData,
  proposal: ProjectBlueprintReplacementPlan,
  decisions: readonly BlueprintChangeDecision[],
): ApprovedBlueprintPlan {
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
  return approvedBatch(before, selected)
}
