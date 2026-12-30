/**
 * @module app:services/project-planning/project-planning-agent-workflow-binding
 * 职责：承载 projectPlanning Agent Workflow 的应用侧领域 binding，连接 ProjectBlueprint、输入构造、prompt 和 gate。
 * 边界：不手写 workflow definition，不直接注册 AiAgentHost；只提供解释器所需 app 能力与领域纯函数。
 * AI用途：排查 projectPlanning AI 输入、prompt、gate 或 editorSource 接线时，用本模块确认迁移后的业务逻辑。
 */

import type {
  AiAgentBeforeFunctionCallDirective,
  AiAgentBeforeFunctionCallOptions,
  AiAgentRuntimeContext,
} from '@spark-appworks/spark-ai/agent'
import type { ClassModelKnowledgeProvider } from '@spark-appworks/spark-ai/class-model'
import { deepClone, freezeOwnData, PROJECT_BLUEPRINT_NODE_KINDS } from '@spark-appworks/spark-utils'
import type {
  ProjectBlueprint,
  ProjectPlanningCompletionResult,
  ProjectWorkspace,
  ProjectBlueprintTreeNodeData,
} from '@spark-appworks/spark-project-model'
import * as ProjectModel from '@spark-appworks/spark-project-model'
import type { BlueprintLeafMoveBatchCommand, BlueprintNodeFormData, BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import type { BlueprintChangeDecision, BlueprintSaveReceipt, ProjectBlueprintReplacementCommand, ProjectBlueprintReplacementPlan } from '@spark-appworks/spark-project-model'
import { readBlueprintNodeForm } from '@/platform-adapters/project/blueprint-workspace/blueprint-node-form'
import { normalizeToolName } from '../tool-name-shared'

/** 审查到一半中止时作废本轮所有决定。多组确认在按原树重算之后，只展示最终提交范围。 */
export type BlueprintReviewResult = 'cancel' | Readonly<{
  /** 每条原命令都要有且只有一项决定。 */
  decisions: readonly BlueprintChangeDecision[]
  /** 仅可确认或中止，不得回传替代命令。 */
  confirm?: (selected: ProjectBlueprintReplacementPlan['commands']) => Promise<'submit' | 'cancel'>
}>

/** 仅展示本次不可变的节点差异，不把整棵树交给审批端。 */
export type ReviewBlueprintChanges = (change: Pick<ProjectBlueprintReplacementPlan, 'projectId' | 'rootNodeId' | 'commands'>
  & Pick<AiAgentRuntimeContext, 'toolCall'>) => Promise<BlueprintReviewResult>

export const PROJECT_PLANNING_MODULE_ID = 'projectPlanning'

/** 回读的树投影和原始记录必须同时指向本批命令的应用、节点及目标父项。 */
function readConfirmedBlueprintFields(
  actual: ProjectBlueprintTreeNodeData,
  target: Pick<ProjectBlueprintReplacementCommand, 'nodeId' | 'parentNodeId'>,
  projectId: string,
) {
  const record = ProjectModel.decodeProjectBlueprintRows([actual.source])[0]
  if (record?.projectId !== projectId || actual.projectId !== projectId ||
    record.nodeId !== target.nodeId || actual.nodeId !== target.nodeId ||
    record.parentNodeId !== target.parentNodeId || actual.parentNodeId !== target.parentNodeId ||
    record.kind !== actual.kind) {
    throw new Error(`项目策划正式回读来源身份不一致 ${target.nodeId}，请核对原提交，勿重复提交`)
  }
  return ProjectModel.encodeProjectBlueprintFields(record)
}

/** 以原树及已批准字段约束重载后的差异计算。 */
function plannedNodeUpdate(previous: ProjectBlueprintTreeNodeData, requested: ProjectBlueprintTreeNodeData,
  command: ProjectBlueprintReplacementCommand): BlueprintNodeFormData {
  // 树可能省略未展示的菜单和排序。按原行生成表单，只覆盖本次批准的名称与说明。
  const form = readBlueprintNodeForm(previous.source)
  const capability = { ...form.capability }
  if (Object.hasOwn(command.fields,'name')) capability.name = requested.capability.name
  if (Object.hasOwn(command.fields,'memo')) capability.description = requested.capability.description ?? ''
  return { ...form, capability, expectedUpdate: {
    name: previous.capability.name, memo: previous.capability.description ?? '', fields: command.fields,
  } }
}

function isPureLeafMoveBatch(commands:readonly ProjectBlueprintReplacementCommand[]):commands is readonly BlueprintLeafMoveBatchCommand[]{
  return commands.length>0&&commands.some(command=>command.kind==='move')&&commands.every(command=>command.kind==='move'||command.kind==='reorder')
}

/** 提交项目策划需求及参与本轮策划的蓝图节点，可附带策划附件引用。 */
export type ProjectPlanningRunInput = Readonly<{
  /** 项目唯一标识。 */
  projectId: string
  /** 项目级短需求；来自 readProjectPlanningInput().requirement。 */
  requirement: string
  /** 项目级策划详细说明附件引用。 */
  planningAttachmentRef?: string
  /** 当前项目蓝图节点的策划输入。 */
  blueprintNodes: readonly BlueprintPlanningAgentInput[]
}>

/** Host inputContract 用可变数组，满足 JsonParams。 */
export type ProjectPlanningAgentInput = Readonly<{
  /** Agent 输入的身份键（通常等于 projectId）。 */
  projectScopeKey: string
  /** 项目唯一标识。 */
  projectId: string
  /** 项目级策划短需求文本。 */
  requirement: string
  /** 项目级策划详细说明附件引用。 */
  planningAttachmentRef?: string
  /** 各项目蓝图节点的策划输入列表。 */
  blueprintNodes: BlueprintPlanningAgentInput[]
}>

/** 已逐目标核验的同次正式回读，供策划宿主检查其余输入。 */
export type PlanningReadback = Readonly<{
  /** 回读后得到的项目节点树。 */ tree: ProjectBlueprint['blueprintTree']
  /** 本次蓝图替换涉及的有序操作明细。 */ commands: readonly ProjectBlueprintReplacementCommand[]
  /** 未审的树结构差异阻止接管，但不能抹掉已逐项回读的保存回执。 */ conflictNodeId: string | null
}>

/** 只有已确认阶段接收回读，且必须携带本次完整业务证据。 */
type PlanningInputArgs = [phase: 'start' | 'stage' | 'tool'] | [phase: 'confirmed', readback: PlanningReadback]

/** 传入单个蓝图节点的标识、类型、标题和策划要求，可关联场景或附件。 */
export type BlueprintPlanningAgentInput = Readonly<{
  /** 蓝图节点 id。 */
  nodeId: string
  /** 节点显示标题。 */
  title: string
  /** 蓝图业务类型。 */
  kind: string
  /** 节点短需求。 */
  requirement: string
  /** 节点已有的逻辑场景引用，不包含模型或企业资源。 */
  scenarioId?: string
  /** 节点策划详细说明附件引用。 */
  planningAttachmentRef?: string
}>

/** 生成项目策划输入时可覆盖原需求或指定策划附件引用。 */
export type ResolveProjectPlanningRunInputOptions = Readonly<{
  /** Agent Run 可注入一次性需求，不写回 ProjectBlueprint。 */
  requirementOverride?: string
  /** Agent Run 或导入入口可注入一次性附件引用，不写回 ProjectBlueprint。 */
  planningAttachmentRef?: string
}>

/** 按节点标识限定蓝图策划范围，并决定是否保留未填写需求的节点。 */
export type FilterBlueprintPlanningNodesOptions = Readonly<{
  /** 仅包含这些 nodeId；未传则按 includeEmptyRequirement 规则过滤。 */
  scopeNodeIds?: readonly string[]
  /** 默认 false：跳过 requirement 与 planningAttachmentRef 均为空的节点。 */
  includeEmptyRequirement?: boolean
}>

/** 组合节点选择范围和需求覆盖设置，生成本轮局部策划的输入。 */
export type ResolveScopedProjectPlanningRunInputOptions =
  ResolveProjectPlanningRunInputOptions & FilterBlueprintPlanningNodesOptions

/** 将项目策划工作流绑定到工作区，可接入蓝图视图、变更审阅与模型知识查询。 */
export type ProjectPlanningAgentWorkflowBindingOptions = Readonly<{
  /** 显式范围只开放本轮入选的材料快照。 */
  scopedPlanning?: ProjectPlanningBlueprintFacade
  /** 按 moduleInstanceId 获取 ProjectWorkspace 编辑器。 */
  getProjectPlanningEditor: (context: { moduleInstanceId: string }) => ProjectWorkspace
  /** 当前 inline 蓝图 PageRuntime owner。 */
  blueprintDataView?: BlueprintWorkspaceDataView
  /** 本次 AI run 内，按项目身份读取已确认的 DataView completion result；作用域不跨 run。 */
  getDataViewCompletionResult?: (projectId: string) => ProjectPlanningCompletionResult | undefined
  /** 原提交收到完整回执即通知本次请求。树回读和策划完成另核。 */
  onBlueprintReceipt?:(receipt:BlueprintSaveReceipt)=>void
  /** 仅在 DataView receipt 与正式树回读确认后记录本次 completion result。 */
  onDataViewCompletionConfirmed?: (projectId: string, result: ProjectPlanningCompletionResult) => void
  /** 命令开始前核对原查询，命令内部重查后只核对项目，查询代次由命令自身守卫。 */
  assertPlanningInput?: (...args: PlanningInputArgs) => void
  /** 没有逐项审查入口时仅可读取蓝图。 */
  reviewBlueprintChanges?: ReviewBlueprintChanges
  /** 在本次 run 发出唯一 DataView 写命令前原子占用写入位。 */
  tryBeginDataViewBlueprintWrite?: (projectId: string, commands: ProjectBlueprintReplacementPlan['commands']) => boolean
  /** 后续写入尝试被拒绝时通知当前 run，使 delivery 返回失败/部分完成。 */
  onRepeatedDataViewBlueprintWrite?: (projectId: string) => void
  /** Node/E2E 可注入非 Worker knowledge provider；浏览器生产默认使用 Worker provider。 */
  knowledge?: ClassModelKnowledgeProvider
}>

/** 采纳需等待原 DataView 保存和独立回读。保留正式动作输入，调用方不能同步取树。 */
type ApplyPlanningChildren = (input: Parameters<ProjectBlueprint['replaceBlueprintChildren']>[0]) => Promise<ProjectBlueprint['blueprintTree']>

/** 暴露给策划脚本的受限蓝图，采纳走异步数据视图。 */
export type ProjectPlanningBlueprintFacade = Readonly<{
  /** 定位本次业务所属的应用，不能替代认证租户。 */ projectId: string
  /** 按父子关系组织的当前蓝图。 */ blueprintTree: ProjectBlueprint['blueprintTree']
  /** 将蓝图展开为便于逐项核对的节点记录。 */ flatRows: readonly unknown[]
  /** 读取本次项目策划的输入与边界。 */ readProjectPlanningInput: ProjectBlueprint['readProjectPlanningInput']
  /** 取得参与策划的节点输入集合。 */ readBlueprintPlanningInputs: ProjectBlueprint['readBlueprintPlanningInputs']
  /** 按节点标识读取单项策划上下文。 */ readBlueprintNodePlanningInput: ProjectBlueprint['readBlueprintNodePlanningInput']
  /** 提取策划检查需要的蓝图摘要。 */ readPlanningProjection: ProjectBlueprint['readPlanningProjection']
  /** 取得目标节点下的直接子项。 */ getChildNodes: (nodeId?: string) => readonly unknown[]
  /** 按正式标识查找项目节点。 */ findNodeById: (nodeId: string) => unknown
  /** 汇总本轮策划完成情况与待处理项。 */ completeProjectPlanning: ProjectBlueprint['completeProjectPlanning']
  /** 采纳子树后异步返回回读结果。 */ replaceBlueprintChildren: ApplyPlanningChildren
}> & Readonly<Record<string, unknown>>

type ProjectPlanningBlueprintGuardOptions = Pick<ProjectPlanningAgentWorkflowBindingOptions,
  'blueprintDataView' | 'getDataViewCompletionResult' | 'onDataViewCompletionConfirmed' | 'onBlueprintReceipt'
  | 'assertPlanningInput' | 'reviewBlueprintChanges' | 'tryBeginDataViewBlueprintWrite' | 'onRepeatedDataViewBlueprintWrite'>
  & Pick<AiAgentRuntimeContext, 'toolCall'>

export function resolveProjectPlanningRunInput(
  project: ProjectBlueprint,
  options: ResolveProjectPlanningRunInputOptions = {},
): ProjectPlanningRunInput {
  const planning = project.readProjectPlanningInput()
  const overrideRequirement = options.requirementOverride?.trim()
  const attachmentRefOverride = options.planningAttachmentRef?.trim()
  const planningAttachmentRef = attachmentRefOverride !== undefined && attachmentRefOverride.length > 0
    ? attachmentRefOverride
    : planning.planningAttachmentRef
  const requirement = overrideRequirement !== undefined && overrideRequirement.length > 0
    ? overrideRequirement
    : (planning.requirement.trim().length > 0
      ? planning.requirement.trim()
      : (planningAttachmentRef === undefined
        ? ''
        : '请读取项目策划附件，基于附件内容生成项目模块与页面策划概要。'))
  if (requirement.length === 0 && planningAttachmentRef === undefined) {
    throw new Error('projectPlanning: requirement is empty; set blueprint root description, project.description, or planningAttachmentRef.')
  }
  const blueprintNodes = project.readBlueprintPlanningInputs().map((node) => {
    return {
      nodeId: node.nodeId,
      title: node.title,
      kind: node.kind,
      requirement: node.requirement,
      ...(node.scenarioId === undefined ? {} : {scenarioId: node.scenarioId}),
      ...(node.planningAttachmentRef === undefined ? {} : { planningAttachmentRef: node.planningAttachmentRef }),
    }
  })

  return {
    projectId: project.projectId,
    requirement,
    ...(planningAttachmentRef === undefined ? {} : { planningAttachmentRef }),
    blueprintNodes,
  }
}

export function formatProjectPlanningPromptContext(input: ProjectPlanningRunInput, scoped = false): string {
  const lines = [
    '项目策划输入（短需求与附件引用）：',
    '项目与节点附件的引用不能证明正文已读取。仅依据本轮实际提供且能对应原引用的正文策划，缺失正文或版本时列为未决，不得推断文件内容。',
    scoped ? '本次仅分析入选节点材料，输出建议和未决项。' : '策划阶段不涉及页面四文件，只产出完整项目蓝图。',
    `projectId: ${input.projectId}`,
    'projectRequirement:',
    input.requirement,
  ]
  if (input.planningAttachmentRef !== undefined) {
    lines.push(`projectPlanningAttachmentRef: ${input.planningAttachmentRef}`)
  }
  if (input.blueprintNodes.length > 0) {
    lines.push('', 'blueprintNodes:')
    for (const node of input.blueprintNodes) {
      lines.push(`- ${node.nodeId} (${node.kind}) ${node.title}`)
      if (node.scenarioId !== undefined) {
        lines.push(`  dataSpace.scenarioId: ${node.scenarioId}（仅为逻辑引用，不得据此推断数据宿主、物理模型或访问权限）`)
      }
      if (node.requirement.length > 0) lines.push(`  requirement: ${node.requirement}`)
      if (node.planningAttachmentRef !== undefined) {
        lines.push(`  planningAttachmentRef: ${node.planningAttachmentRef}`)
      }
    }
  }
  lines.push('', '输出目标见 DTS ClassModel 知识索引与本轮 requirement。')
  return lines.join('\n')
}

export function filterBlueprintPlanningRunNodes(
  nodes: readonly BlueprintPlanningAgentInput[],
  options: FilterBlueprintPlanningNodesOptions = {},
): readonly BlueprintPlanningAgentInput[] {
  const scopeNodeIds = options.scopeNodeIds
  if (scopeNodeIds !== undefined) {
    if (!Array.isArray(scopeNodeIds)) throw new Error('策划范围必须为节点列表')
    const allowed = new Set<string>()
    for (const id of scopeNodeIds) {
      if (typeof id !== 'string' || id.length === 0 || id.trim() !== id || allowed.has(id)) {
        throw new Error('策划范围包含无效或重复节点，请重新选择')
      }
      allowed.add(id)
    }
    const selected = nodes.filter(node => allowed.has(node.nodeId))
    if (selected.length !== allowed.size || new Set(selected.map(node => node.nodeId)).size !== allowed.size) {
      throw new Error('策划范围与当前蓝图不一致，请重新核对所选节点')
    }
    return selected
  }
  if (options.includeEmptyRequirement === true) {
    return nodes
  }
  return nodes.filter((node) => {
    if (node.requirement.trim().length > 0) return true
    if (node.planningAttachmentRef !== undefined) return true
    return false
  })
}

export function resolveScopedProjectPlanningRunInput(
  project: ProjectBlueprint,
  options: ResolveScopedProjectPlanningRunInputOptions = {},
): ProjectPlanningRunInput {
  const base = resolveProjectPlanningRunInput(project, options)
  return {
    ...base,
    blueprintNodes: filterBlueprintPlanningRunNodes(base.blueprintNodes, options),
  }
}

/** 选定节点和工作流输入必须保留同一原始场景键。 */
export function readPlanningScenarioId(value: unknown): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) throw new Error('策划节点的场景引用无效')
  return value
}

export function buildProjectPlanningAgentInput(
  project: ProjectBlueprint,
  options: ResolveScopedProjectPlanningRunInputOptions = {},
): ProjectPlanningAgentInput {
  const scoped = resolveScopedProjectPlanningRunInput(project, options)
  return {
    projectScopeKey: scoped.projectId,
    projectId: scoped.projectId,
    requirement: scoped.requirement,
    ...(scoped.planningAttachmentRef === undefined ? {} : { planningAttachmentRef: scoped.planningAttachmentRef }),
    blueprintNodes: scoped.blueprintNodes.map(node => {
      readPlanningScenarioId(node.scenarioId)
      return node
    }),
  }
}

export function resolveProjectPlanningDomainRoot(
  options: ProjectPlanningAgentWorkflowBindingOptions,
  ctx: Pick<AiAgentRuntimeContext, 'moduleInstanceId' | 'toolCall'>,
): ProjectPlanningBlueprintFacade {
  const moduleInstanceId = ctx.moduleInstanceId.trim()
  if (moduleInstanceId.length === 0) {
    throw new Error('projectPlanning ProjectBlueprint requires host.moduleInstanceId.')
  }
  const editor = options.getProjectPlanningEditor({ moduleInstanceId })
  if (editor.project.projectId !== moduleInstanceId) {
    throw new Error(
      `projectPlanning editor mismatch: expected "${moduleInstanceId}", got "${editor.project.projectId}".`,
    )
  }
  if (options.scopedPlanning !== undefined) {
    if (options.scopedPlanning.projectId !== moduleInstanceId) throw new Error('策划范围与当前项目不一致')
    return options.scopedPlanning
  }
  return guardProjectPlanningBlueprint(editor.project, {
    ...(ctx.toolCall ? { toolCall: ctx.toolCall } : {}),
    ...(options.assertPlanningInput === undefined ? {} : { assertPlanningInput: options.assertPlanningInput }),
    ...(options.reviewBlueprintChanges === undefined ? {} : { reviewBlueprintChanges: options.reviewBlueprintChanges }),
    ...(options.blueprintDataView === undefined ? {} : { blueprintDataView: options.blueprintDataView }),
    ...(options.getDataViewCompletionResult === undefined ? {} : { getDataViewCompletionResult: options.getDataViewCompletionResult }),
    ...(options.onBlueprintReceipt ? {onBlueprintReceipt:options.onBlueprintReceipt} : {}),
    ...(options.onDataViewCompletionConfirmed === undefined ? {} : { onDataViewCompletionConfirmed: options.onDataViewCompletionConfirmed }),
    ...(options.tryBeginDataViewBlueprintWrite === undefined ? {} : { tryBeginDataViewBlueprintWrite: options.tryBeginDataViewBlueprintWrite }),
    ...(options.onRepeatedDataViewBlueprintWrite === undefined ? {} : { onRepeatedDataViewBlueprintWrite: options.onRepeatedDataViewBlueprintWrite }),
  })
}

/** Make the already-authorized DataView row set the planning input source for this run. */
export function synchronizeProjectPlanningTreeFromDataView(project: ProjectBlueprint, owner: BlueprintWorkspaceDataView): void {
  const authoritativeTree = requirePlanningAttachments(readPlanningTree(project, owner))
  project.replaceBlueprintTree(authoritativeTree)
  project.markBlueprintClean('root')
}

function readPlanningTree(project: ProjectBlueprint, owner: BlueprintWorkspaceDataView): ProjectBlueprint['blueprintTree'] {
  if (owner.projectId !== project.projectId || !owner.hasTreeProjection || owner.dirty || owner.hasPendingChildCreate
    || owner.hasUnconfirmedSave || project.blueprintDirty) {
    throw new Error('项目策划 DataView 绑定要求同项目、完整已加载且无待保存修改的当前蓝图')
  }
  const authoritativeTree = owner.treeProjection()
  if (authoritativeTree.nodeId.startsWith('project-blueprint:')) throw new Error('项目策划 DataView 当前项目存在多个根节点，拒绝推断单一蓝图根')
  return authoritativeTree
}

const PROJECT_PLANNING_BLUEPRINT_WRITE_BLOCKER =
  '项目蓝图策划暂不能提交：稳定 nodeId 尚不能由获准的 Base_NavigationInfo DataView rowid 表达。请保留策划结果，待正式身份合同支持后再提交。'

/**
 * Keep planning inputs readable through a detached, frozen facade. The live
 * ProjectBlueprint instance is never exposed to dynamic model_script code.
 */
function guardProjectPlanningBlueprint(
  project: ProjectBlueprint,
  options: ProjectPlanningBlueprintGuardOptions,
): ProjectPlanningBlueprintFacade {
  const owner = options.blueprintDataView
  // 会话已在生成输入前装载原树，重新装载会覆盖会话期间的人工修改。
  if (owner && !options.assertPlanningInput) synchronizeProjectPlanningTreeFromDataView(project, owner)
  else if (owner) readPlanningTree(project, owner)
  if (owner && options.getDataViewCompletionResult?.(project.projectId) === undefined) {
    options.assertPlanningInput?.('start')
  }
  const snapshot = <T>(value: T): T => cloneFrozenPlanningValue(value)
  // 在通知已确认前一次建索引。重复的正式键不能按树序命中首个节点。
  function confirmedIndex(root: ProjectBlueprintTreeNodeData) {
    const index = new Map<string,ProjectBlueprintTreeNodeData>()
    const pending = [root]
    while (pending.length) {
      const node = pending.pop()
      if (!node?.nodeId.trim() || index.has(node.nodeId)) throw Error('项目策划回读节点身份缺失或重复，请核对原提交，勿重复提交')
      index.set(node.nodeId,node)
      if (node.children) for (const child of node.children) pending.push(child)
    }
    return index
  }
  // 先逐目标核实服务回执与提交字段，再向本次运行交付结构冲突。禁止替换工作区或重发。
  function confirmReadback(tree: PlanningReadback['tree'], index: ReturnType<typeof confirmedIndex>, plan: ProjectBlueprintReplacementPlan) {
    let conflictNodeId: string | null = null
    const planned: ProjectBlueprintTreeNodeData[] = [plan.expectedTree]
    for (const node of planned) {
      const actual = index.get(node.nodeId)
      const children = node.children ?? []
      if (actual?.projectId !== node.projectId || actual.parentNodeId !== node.parentNodeId ||
        actual.kind !== node.kind || (actual.children?.length ?? 0) !== children.length ||
        children.some((child, i) => child.nodeId !== actual.children?.[i]?.nodeId)) {
        conflictNodeId = node.nodeId
        break
      }
      for (const child of children) planned.push(child)
    }
    options.assertPlanningInput?.('confirmed', {tree, commands:plan.commands, conflictNodeId})
    if (conflictNodeId !== null) throw Error(`原蓝图命令已确认保存，项目策划回读树结构与审定计划不一致 ${conflictNodeId}，请核对原提交，勿重复提交`)
  }
  let confirmedDataViewCompletion: ReturnType<ProjectBlueprint['completeProjectPlanning']> | undefined
  let dataViewCommandStarted = false
  const tree = (): ProjectBlueprint['blueprintTree'] => owner?.treeProjection() ?? project.blueprintTree
  const flatten = (root: ProjectBlueprintTreeNodeData): ProjectBlueprintTreeNodeData[] => [root, ...(root.children ?? []).flatMap(flatten)]
  const addPlannedChildren: ApplyPlanningChildren = async input => {
    if (!owner) throw new Error(PROJECT_PLANNING_BLUEPRINT_WRITE_BLOCKER)
    const alreadyCompleted = options.getDataViewCompletionResult?.(project.projectId)?.ok === true
    if (dataViewCommandStarted || alreadyCompleted) {
      options.onRepeatedDataViewBlueprintWrite?.(project.projectId)
      throw new Error('one DataView command per AI run is allowed; the additional blueprint plan change was rejected after the first DataView command started')
    }
    const unavailable = () => project.blueprintDirty || owner.dirty || owner.hasPendingChildCreate || owner.hasUnconfirmedSave || owner.hasPendingBlueprintCommand || !owner.hasTreeProjection
    if (unavailable()) {
      throw new Error('项目策划 DataView 命令要求干净且已完整加载的当前蓝图行集')
    }
    options.assertPlanningInput?.('start')
    const requestedChildren = Array.isArray(input) ? input : input.children
    const before = snapshot(owner.treeProjection())
    const proposal = ProjectModel.planProjectBlueprintReplacement(before, requestedChildren, { projectId: owner.projectId })
    const assertUnchangedTree = () => {
      if (unavailable() || !ProjectModel.matchesReviewedBlueprint(before, owner.treeProjection())) {
        throw new Error('审批期间蓝图状态已变化或预检目标已改变，请重新策划')
      }
    }
    if (!proposal.commands.length) throw Error('本次策划没有可提交的蓝图差异')
    if (!options.reviewBlueprintChanges) throw Error('缺少逐项审查入口，未采纳本次蓝图差异，未提交保存')
    const { projectId, rootNodeId, commands } = proposal
    const review = await options.reviewBlueprintChanges({
      projectId, rootNodeId, commands, ...(options.toolCall ? {toolCall: options.toolCall} : {}),
    })
    if (review === 'cancel') throw Error('未采纳本次蓝图差异，未提交保存')
    assertUnchangedTree()
    options.assertPlanningInput?.('start')
    if (!review.confirm && review.decisions.some(item => item.decision === 'revise')) throw Error('人工修订必须确认最终差异')
    const plan = ProjectModel.selectBlueprintChanges(before, proposal, review.decisions)
    for (const planned of plan.commands) {
      const missingFields = Object.entries(planned.fields).filter(([field, value]) => !owner.hasOutput(field)
        && !(planned.kind === 'create' && (value === '' || value === 0)))
      if (missingFields.length > 0) {
        throw new Error(`项目策划完整 DataView 计划字段未正式输出：${missingFields.map(([field]) => field).join(', ')}`)
      }
    }
    const hasChanges = plan.commands.every(item => item.kind === 'create' || item.kind === 'update')
    if (!hasChanges && !isPureLeafMoveBatch(plan.commands)) {
      throw Error('当前 DataView 仅支持独立叶子新增、原树叶节点 name/memo 更新，或纯 move/reorder 批次；删除、混合命令、父子同批及其他更新字段保持拒绝')
    }
    if (review.confirm) {
      if (await review.confirm(plan.commands) !== 'submit') throw Error('未采纳本次蓝图差异，未提交保存')
      assertUnchangedTree()
      options.assertPlanningInput?.('start')
    }
    // 混合预检会选行，移动预检会重查。两者都要在实际暂存前复核原树，再占用本轮写入机会。
    const receipt=options.onBlueprintReceipt?ProjectModel.captureBlueprintReceipt({
      projectId:owner.projectId,view:owner.view,commands:plan.commands,receive:options.onBlueprintReceipt,
    }):undefined
    const afterCreate = () => options.assertPlanningInput?.('stage')
    const beginReviewedBatch = (): boolean => {
      assertUnchangedTree()
      if (options.tryBeginDataViewBlueprintWrite?.(project.projectId, plan.commands) === false) {
        options.onRepeatedDataViewBlueprintWrite?.(project.projectId)
        return false
      }
      dataViewCommandStarted = true
      return true
    }
    if(isPureLeafMoveBatch(plan.commands)){
      const previousNodes=flatten(before),requestedNodes=flatten(plan.expectedTree)
      const moves=plan.commands
      const movingIds=new Set(moves.filter(command=>command.kind==='move').map(command=>command.nodeId))
      for(const command of moves){
        const previous=previousNodes.find(node=>node.nodeId===command.nodeId),requested=requestedNodes.find(node=>node.nodeId===command.nodeId)
        if(!previous||!requested||previous.projectId!==owner.projectId||requested.projectId!==owner.projectId
          ||(previous.children?.length??0)>0||command.kind==='move'&&(!command.previousParentNodeId||command.previousParentNodeId!==previous.parentNodeId)
          ||command.kind==='move'&&movingIds.has(command.parentNodeId)
          ||Object.keys(command.fields).length===0||Object.keys(command.fields).some(field=>command.kind==='move'?field!=='prowid'&&field!=='FunOrderValue':field!=='FunOrderValue')){
          throw new Error(`当前 DataView 仅允许移动原树现存同项目叶节点及其必要的显式 sibling reorder：${command.nodeId}`)
        }
      }
      await owner.applyLeafMoveBatch({beforeTree:before,commands:moves,expectedTree:plan.expectedTree,beforeStage:beginReviewedBatch,receipt})
      const confirmed=owner.treeProjection(),confirmedNodes=confirmedIndex(confirmed)
      for(const command of moves){
        const actual=confirmedNodes.get(command.nodeId),planned=requestedNodes.find(node=>node.nodeId===command.nodeId)
        if(!actual||!planned||actual.projectId!==owner.projectId||actual.parentNodeId!==planned.parentNodeId)throw new Error(`项目策划移动批次正式回读身份不一致：${command.nodeId}`)
        const wire = readConfirmedBlueprintFields(actual, command, project.projectId)
        const mismatches=Object.entries(command.fields).filter(([field,value])=>field!=='prowid'&&String(wire[field])!==String(value))
        if(Object.hasOwn(command.fields,'prowid')&&actual.parentNodeId!==String(command.fields['prowid']))throw new Error(`项目策划移动批次正式回读父身份不一致 ${command.nodeId}`)
        if(mismatches.length)throw new Error(`项目策划移动批次正式回读与命令字段不一致 ${command.nodeId}：${mismatches.map(([field])=>field).join(', ')}`)
      }
      confirmReadback(confirmed, confirmedNodes, plan)
      project.replaceBlueprintChildren(confirmed.children)
      confirmedDataViewCompletion=project.completeProjectPlanning()
      options.onDataViewCompletionConfirmed?.(project.projectId,confirmedDataViewCompletion)
      project.markBlueprintClean('root')
      return snapshot(project.blueprintTree)
    }
    const mixedCreates=plan.commands.filter(command=>command.kind==='create')
    const mixedUpdates=plan.commands.filter(command=>command.kind==='update')
    if(mixedCreates.length>0&&mixedUpdates.length>0){
      const previousNodes=flatten(before),requestedNodes=flatten(plan.expectedTree)
      const updates=mixedUpdates.map(command=>{
        const previous=previousNodes.find(node=>node.nodeId===command.nodeId),requested=requestedNodes.find(node=>node.nodeId===command.nodeId)
        if(!previous||!requested||(previous.children?.length??0)!==0||previous.parentNodeId!==command.parentNodeId||requested.parentNodeId!==previous.parentNodeId
          ||Object.keys(command.fields).length===0||Object.keys(command.fields).some(field=>field!=='name'&&field!=='memo'))throw new Error('当前 DataView 混合命令仅允许原树现存同父叶节点的非空 name/memo 更新')
        return plannedNodeUpdate(previous, requested, command)
      })
      const existingNodes=flatten(before),existingById=new Map(existingNodes.map(node=>[node.nodeId,node]))
      const parentDepth=(nodeId:string,current:ProjectBlueprintTreeNodeData,depth=0):number|undefined=>{
        if(current.nodeId===nodeId)return depth
        for(const child of current.children??[]){const found=parentDepth(nodeId,child,depth+1);if(found!==undefined)return found}
        return undefined
      }
      const priorSiblingCounts=new Map<string,number>()
      for(const node of existingNodes)priorSiblingCounts.set(node.parentNodeId,(priorSiblingCounts.get(node.parentNodeId)??0)+1)
      const plannedSiblingCounts=new Map<string,number>()
      const creates=mixedCreates.map(command=>{
        const parent=existingById.get(command.parentNodeId),depth=parentDepth(command.parentNodeId,before)
        const added=requestedNodes.find(node=>node.nodeId===command.nodeId)
        const siblingIndex=(priorSiblingCounts.get(command.parentNodeId)??0)+(plannedSiblingCounts.get(command.parentNodeId)??0)
        plannedSiblingCounts.set(command.parentNodeId,(plannedSiblingCounts.get(command.parentNodeId)??0)+1)
        if(parent?.projectId!==owner.projectId||depth===undefined||!added||(added.children?.length??0)>0||added.parentNodeId!==command.parentNodeId
          ||command.depth!==depth+1||command.siblingIndex!==siblingIndex||added.projectId!==owner.projectId||added.nodeId.trim()!==added.nodeId)throw new Error(`当前 DataView 混合新增仅允许原父节点下新增独立叶子：${command.nodeId}`)
        const fields=Object.fromEntries(Object.entries(command.fields).filter(([field])=>field!=='prowid'&&owner.hasOutput(field)))
        return {nodeId:command.nodeId,parentNodeId:command.parentNodeId,fields}
      })
      await owner.addAndUpdateChildNodes(creates, updates, {
        beforeStage: () => {
          if (!beginReviewedBatch()) throw new Error('one DataView command per AI run is allowed; the additional blueprint plan change was rejected before staging')
        },
        afterCreate,receipt,
      })
      const confirmed=owner.treeProjection(),confirmedNodes=confirmedIndex(confirmed)
      for(const command of plan.commands){
        const actual=confirmedNodes.get(command.nodeId)
        if(actual?.projectId!==owner.projectId)throw new Error(`项目策划混合命令正式回读缺少目标 ${command.nodeId}`)
        const wire = readConfirmedBlueprintFields(actual, command, project.projectId)
        if(command.kind==='create'&&actual.parentNodeId!==command.parentNodeId)throw new Error(`项目策划混合新增回读父身份不一致 ${command.nodeId}`)
        const expectedFields=command.kind==='create'?(creates.find(item=>item.nodeId===command.nodeId)?.fields??{}):command.fields
        const mismatches=Object.entries(expectedFields).filter(([field,value])=>String(wire[field])!==String(value))
        if(mismatches.length)throw new Error(`项目策划混合命令正式回读字段不一致 ${command.nodeId}：${mismatches.map(([field])=>field).join(', ')}`)
      }
      confirmReadback(confirmed, confirmedNodes, plan)
      project.replaceBlueprintChildren(confirmed.children)
      confirmedDataViewCompletion=project.completeProjectPlanning()
      options.onDataViewCompletionConfirmed?.(project.projectId,confirmedDataViewCompletion)
      project.markBlueprintClean('root')
      return snapshot(project.blueprintTree)
    }
    if (plan.commands.every(command => command.kind === 'update')) {
      const allowedFields = new Set(['name', 'memo'])
      const previousNodes=flatten(before),requestedNodes=flatten(plan.expectedTree)
      const updates=plan.commands.map(update=>{
        const previous=previousNodes.find(node=>node.nodeId===update.nodeId)
        const requested=requestedNodes.find(node=>node.nodeId===update.nodeId)
        if(!previous||!requested||(previous.children?.length??0)!==0||previous.parentNodeId!==update.parentNodeId||requested.parentNodeId!==previous.parentNodeId
          ||Object.keys(update.fields).length===0||Object.keys(update.fields).some(field=>!allowedFields.has(field)))throw new Error('当前 DataView 仅允许同批对原树既有叶节点同父更新正式 name/memo 字段')
        return plannedNodeUpdate(previous, requested, update)
      })
      const prepared=updates.length>1?await owner.preflightNodeDataBatch(updates):undefined
      if (options.tryBeginDataViewBlueprintWrite !== undefined && !options.tryBeginDataViewBlueprintWrite(project.projectId, plan.commands)) {
        options.onRepeatedDataViewBlueprintWrite?.(project.projectId)
        throw new Error('one DataView command per AI run is allowed; the additional blueprint plan change was rejected after the first DataView command started')
      }
      dataViewCommandStarted = true
      if (updates.length === 1) {
        const update = updates[0]
        if (!update) throw new Error('项目策划更新计划缺少目标')
        // 正常选行也会递增工作区代次，按 DataView 的原查询证明区分选行与同键重查。
        const verifyRead = owner.view.captureReadResult()
        await owner.load(update.nodeId)
        verifyRead()
        options.assertPlanningInput?.('stage')
        assertUnchangedTree()
        owner.updateNodeData(update)
      } else if (prepared) {
        assertUnchangedTree()
        owner.updateNodeDataBatch(prepared)
      }
      else throw new Error('项目策划多节点更新缺少完整 DataView 预检结果')
      try {
        await owner.saveNodes(updates.map(node=>node.nodeId),{
          commands:plan.commands,receipt,
        })
      } catch (error: unknown) {
        const pendingError = error instanceof Error ? error.message : String(error)
        const ownerState = owner
        if (Boolean(ownerState.hasUnconfirmedSave) || Boolean(ownerState.hasPendingBlueprintCommand) || Boolean(ownerState.dirty)) {
          throw new Error(`项目策划 DataView 更新未确认；保留原 DataView command 并沿当前 owner 核验：${pendingError}`)
        }
        throw error
      }
      const confirmed = owner.treeProjection(), confirmedNodes = confirmedIndex(confirmed)
      for(const update of plan.commands){
        const previous=previousNodes.find(node=>node.nodeId===update.nodeId)
        const confirmedNode=confirmedNodes.get(update.nodeId)
        if(!previous)throw new Error(`项目策划 DataView 更新缺少原树身份 ${update.nodeId}`)
        if(confirmedNode?.parentNodeId!==previous.parentNodeId||(confirmedNode.children?.length??0)!==0)throw new Error(`项目策划 DataView 更新后正式树回读身份不一致 ${update.nodeId}`)
        const confirmedWire = readConfirmedBlueprintFields(confirmedNode, update, project.projectId)
        const mismatches=Object.entries(update.fields).filter(([field,value])=>String(confirmedWire[field])!==String(value))
        if(mismatches.length>0)throw new Error(`项目策划 DataView 正式回读与更新字段不一致 ${update.nodeId}：${mismatches.map(([field])=>field).join(', ')}`)
      }
      confirmReadback(confirmed, confirmedNodes, plan)
      project.replaceBlueprintChildren(confirmed.children)
      confirmedDataViewCompletion = project.completeProjectPlanning()
      options.onDataViewCompletionConfirmed?.(project.projectId, confirmedDataViewCompletion)
      project.markBlueprintClean('root')
      return snapshot(project.blueprintTree)
    }
    const creates = plan.commands
    const existingNodes = flatten(before)
    const existingById = new Map(existingNodes.map(node => [node.nodeId, node]))
    const parentDepth = (nodeId: string, current: ProjectBlueprintTreeNodeData, depth = 0): number | undefined => {
      if (current.nodeId === nodeId) return depth
      for (const child of current.children ?? []) {
        const found = parentDepth(nodeId, child, depth + 1)
        if (found !== undefined) return found
      }
      return undefined
    }
    const priorSiblingCounts = new Map<string, number>()
    for (const node of existingNodes) priorSiblingCounts.set(node.parentNodeId, (priorSiblingCounts.get(node.parentNodeId) ?? 0) + 1)
    const plannedSiblingCounts = new Map<string, number>()
    const plannedChildren = creates.map(command => {
      const parentNodeId = command.parentNodeId
      const parent = existingById.get(parentNodeId)
      if (parent?.projectId !== owner.projectId) throw new Error(`当前 DataView 批量新增父节点必须是原查询返回的现存节点：${parentNodeId}`)
      const depth = parentDepth(parentNodeId, before)
      if (depth === undefined) throw new Error(`当前 DataView 批量新增父节点深度无法从原树确认：${parentNodeId}`)
      const siblingIndex = (priorSiblingCounts.get(parentNodeId) ?? 0) + (plannedSiblingCounts.get(parentNodeId) ?? 0)
      plannedSiblingCounts.set(parentNodeId, (plannedSiblingCounts.get(parentNodeId) ?? 0) + 1)
      const added = flatten(plan.expectedTree).find(node => node.nodeId === command.nodeId)
      if (!added || (added.children?.length ?? 0) > 0 || added.parentNodeId !== parentNodeId
        || command.depth !== depth + 1 || command.siblingIndex !== siblingIndex
        || added.projectId !== owner.projectId || added.nodeId.trim() !== added.nodeId) {
        throw new Error(`当前 DataView 批量新增仅允许在各自原父节点末尾追加同项目叶子：${command.nodeId}`)
      }
      const fields = Object.fromEntries(Object.entries(command.fields)
        .filter(([field]) => field !== 'prowid' && owner.hasOutput(field)))
      return {nodeId: command.nodeId, parentNodeId, fields}
    })
    if (options.tryBeginDataViewBlueprintWrite !== undefined && !options.tryBeginDataViewBlueprintWrite(project.projectId, plan.commands)) {
      options.onRepeatedDataViewBlueprintWrite?.(project.projectId)
      throw new Error('one DataView command per AI run is allowed; the additional blueprint plan change was rejected after the first DataView command started')
    }
    dataViewCommandStarted = true
    let ids: ReadonlyArray<string|number>
    try {
      const firstChild=plannedChildren.at(0)
      if(firstChild===undefined)throw new Error('project planning children preflight returned no creatable rows')
      const parentIds=new Set(plannedChildren.map(child=>child.parentNodeId))
      const beforeStage = () => {
        options.assertPlanningInput?.('stage')
        assertUnchangedTree()
      }
      ids = plannedChildren.length === 1
        ? [await owner.addChildNode(firstChild.parentNodeId, firstChild.fields, {nodeId:firstChild.nodeId, beforeStage, afterCreate,receipt})]
        : parentIds.size === 1
          ? await owner.addChildNodes(firstChild.parentNodeId,plannedChildren,{beforeStage, afterCreate,receipt})
          : await owner.addChildNodesAcrossParents(plannedChildren,{beforeStage, afterCreate,receipt})
    } catch (error: unknown) {
      const pendingError = error instanceof Error ? error.message : String(error)
      const ownerState = owner
      if (Boolean(ownerState.hasUnconfirmedSave)) throw new Error(`项目策划 DataView 新增回执未知；保留原 DataView command，请沿蓝图核验待定提交 核验：${pendingError}`)
      if (Boolean(ownerState.hasPendingChildCreate)) throw new Error(`项目策划 DataView 新增命令仍待回读；保留原 DataView command，请沿蓝图核验待定提交 核验：${pendingError}`)
      throw error
    }
    if (ids.length !== plannedChildren.length || ids.some((id,index) => String(id) !== plannedChildren[index]?.nodeId)) {
      throw new Error('项目策划批量新增回执身份与稳定 nodeId 集合不一致')
    }
    const confirmed = owner.treeProjection(), confirmedNodes = confirmedIndex(confirmed)
    for (const submitted of plannedChildren) {
      const confirmedNode = confirmedNodes.get(submitted.nodeId)
      if (!confirmedNode) throw new Error(`项目策划新增命令完成后，当前 DataView 树回读缺少目标节点 ${submitted.nodeId}`)
      const confirmedWire = readConfirmedBlueprintFields(confirmedNode, submitted, project.projectId)
      const wireMismatches = Object.entries(submitted.fields).filter(([field, value]) => String(confirmedWire[field]) !== String(value))
      if (wireMismatches.length > 0) {
        throw new Error(`项目策划 DataView 正式回读与提交字段不一致 ${submitted.nodeId}：${wireMismatches.map(([field]) => field).join(', ')}`)
      }
    }
    confirmReadback(confirmed, confirmedNodes, plan)
    project.replaceBlueprintChildren(confirmed.children)
    confirmedDataViewCompletion = project.completeProjectPlanning()
    options.onDataViewCompletionConfirmed?.(project.projectId, confirmedDataViewCompletion)
    project.markBlueprintClean('root')
    return snapshot(project.blueprintTree)
  }
  const facade: ProjectPlanningBlueprintFacade = {
    __proto__: null,
    projectId: project.projectId,
    blueprintTree: snapshot(tree()),
    flatRows: snapshot(flatten(tree())),
    readProjectPlanningInput: () => snapshot(project.readProjectPlanningInput()),
    readBlueprintPlanningInputs: () => snapshot(project.readBlueprintPlanningInputs()),
    readBlueprintNodePlanningInput: (nodeId: string) => snapshot(project.readBlueprintNodePlanningInput(nodeId)),
    readPlanningProjection: () => snapshot(project.readPlanningProjection()),
    getChildNodes: (nodeId?: string) => {
      const root = tree()
      if (nodeId === undefined || nodeId === '') return snapshot([root])
      return snapshot(flatten(root).find(node => node.nodeId === nodeId)?.children ?? [])
    },
    findNodeById: (nodeId: string) => snapshot(flatten(tree()).find(node => node.nodeId === nodeId) ?? null),
    completeProjectPlanning: (input?: Parameters<ProjectBlueprint['completeProjectPlanning']>[0]) => {
      const completion = options.getDataViewCompletionResult?.(project.projectId) ?? confirmedDataViewCompletion
      if (completion?.ok !== true) {
        return snapshot(completion ?? project.completeProjectPlanning(input))
      }
      const summary = input?.summary?.trim()
      return snapshot({
        ...completion,
        ...(summary ? { summary } : {}),
      })
    },
    replaceBlueprintChildren: addPlannedChildren,
  }
  Object.freeze(facade)
  return new Proxy(facade, {
    get(target, property) {
      if (typeof property === 'string' && Object.prototype.hasOwnProperty.call(target, property)) return target[property]
      if (typeof property === 'string') throw new Error(PROJECT_PLANNING_BLUEPRINT_WRITE_BLOCKER)
      return undefined
    },
    set() { throw new Error(PROJECT_PLANNING_BLUEPRINT_WRITE_BLOCKER) },
    deleteProperty() { throw new Error(PROJECT_PLANNING_BLUEPRINT_WRITE_BLOCKER) },
    defineProperty() { throw new Error(PROJECT_PLANNING_BLUEPRINT_WRITE_BLOCKER) },
  })
}

export function cloneFrozenPlanningValue<T>(value: T): T {
  return freezeOwnData(deepClone(value))
}


export function createProjectPlanningSystemPrompt(input: ProjectPlanningAgentInput, scoped = false): string {
  const context = formatProjectPlanningPromptContext({
    ...input,
    blueprintNodes: input.blueprintNodes,
  }, scoped)
  if (scoped) return [context, '仅可读取项目需求与所列节点材料，禁止读取或替换整树、提交变更或确认整项完成。'].join('\n')
  return [
    `当前 projectPlanning 项目: ${input.projectId}`,
    context,
    '知识索引: DTS ClassModel（ProjectBlueprint 根模型）；只把 ClassModel 当作模型知识索引，项目策划语义只在 App 层本业务内编排。',
    '职责边界: LLM 只负责发出 model_script({ script }) tool_call；script 必须是 JavaScript async function body；禁止 TS/TSX/JSX、类型注解、import/export、函数包裹；运行时负责把 this 绑定到 ProjectBlueprint 并执行脚本。',
    '执行规则: 不要把脚本写成普通文本回答；最终必须通过 model_script 的 script 字符串调用 this.xxx。',
    '知识查询规则: action 只用 model_action_guide({ kind: "ProjectBlueprint", actionName }) 查询；attribute 才用 model_attribute_guide；replaceBlueprintChildren/readProjectPlanningInput/readBlueprintPlanningInputs 都是 action。',
    '参数契约规则: 不要查询 ProjectBlueprintTreeNodeData 当作 attribute；children 的结构来自 model_action_guide({ kind: "ProjectBlueprint", actionName: "replaceBlueprintChildren" }) 的 paramsSchema.children。',
    '执行前查询: model_action_guide({ kind: "ProjectBlueprint", actionName: "readProjectPlanningInput" }) + model_action_guide({ kind: "ProjectBlueprint", actionName: "readBlueprintPlanningInputs" }) + model_action_guide({ kind: "ProjectBlueprint", actionName: "replaceBlueprintChildren" })，然后 model_script 读取输入并写入 blueprint children。当前正式 DataView 命令允许一轮 AI 混合新增多个彼此独立的叶子并更新多个原树现存叶节点的正式 name/memo，作为单个 Base_NavigationInfo DataView/DataSet 保存批次；也允许单独新增、单独更新，或仅对原树现存叶节点执行纯 move/reorder 批次。move/reorder 的每项变化须显式出现在 plan 与正式 prowid/FunOrderValue；目标父节点来自当前完整原树且同项目，必要 sibling reorder 与 move 在同一 DataView 批次预检、保存和回读。严禁混入 create/update/delete，移动非叶或父子同批；删除和其他字段修改须保留结果并停止，不能拆批。',
    `蓝图结构规则: 正式节点种类仅为 ${PROJECT_BLUEPRINT_NODE_KINDS.join('/')}；unknown 仅用于读入草稿诊断，不得作为策划完成结果。module 可任意分级，不强制每个 module 直接包含 page。`,
    '完成自检: agent_complete 会调用 ProjectBlueprint.completeProjectPlanning({ summary })；如果返回失败，按 tool result 的 missingFacts/requiredCapabilities/知识恢复提示补查或补执行后再次 agent_complete。',
    '不要在 model_script 中直接调用 completeProjectPlanning；完成只通过 agent_complete FC 触发。',
    ...projectPlanningScriptSopLines(input.projectId),
    '输出要求: children 节点使用稳定英文 nodeId；parentNodeId/projectId 明确归属，kind 表达业务种类，capability.name/description 承载需求；navigation/dataSpace/prototype 按真实事实填写，source 保留后端源字段。场景 ID 仅放 dataSpace.scenarioId，不推导工具或物理模型身份。',
    '模型依据为本次宿主提供的 ClassModel 清单及其同版本分片。',
  ].join('\n')
}

export function evaluateProjectPlanningBeforeFunctionCall(
  options: AiAgentBeforeFunctionCallOptions,
): AiAgentBeforeFunctionCallDirective {
  const gate = evaluateProjectPlanningToolGate(options)
  if (gate.ok) {
    return { status: 'allow' }
  }
  return {
    status: 'reject',
    reason: gate.reason ?? 'projectPlanning gate rejected tool call.',
    ...(gate.fix === undefined ? {} : { fix: gate.fix }),
  }
}

/** 标明项目策划检查是否通过，失败时可给出原因和修正建议。 */
export type ProjectPlanningGateValidationResult = Readonly<{
  /** 是否通过 tool gate 校验。 */
  ok: boolean
  /** 拒绝原因（ok 为 false 时）。 */
  reason?: string
  /** 给 LLM 的修正建议（ok 为 false 时）。 */
  fix?: string
}>

const FORBIDDEN_SCRIPT_MARKERS = [
  'openPageDesign',
  'writePageFile',
  'setFileText',
  'getFileText',
  'editNodeTree',
  'editDataSet',
  'getNodeTree',
  'getDataSetTool',
] as const

const PROJECT_ACTION_NAMES = [
  'readProjectPlanningInput',
  'readBlueprintPlanningInputs',
  'replaceBlueprintChildren',
] as const

const PROJECT_PARAM_TYPE_NAMES = [
  'ProjectBlueprintTreeNodeData',
] as const

export function evaluateProjectPlanningToolGate(
  options: Pick<AiAgentBeforeFunctionCallOptions, 'toolName' | 'args'>,
): ProjectPlanningGateValidationResult {
  const toolName = normalizeToolName(options.toolName)
  const actionLookupGate = evaluateProjectActionLookupGate(toolName, options.args)
  if (!actionLookupGate.ok) return actionLookupGate
  if (toolName !== 'model_script') {
    return { ok: true }
  }
  const script = readProjectPlanningModelScriptBody(options.args)
  if (script === undefined) {
    return { ok: true }
  }
  const marker = findForbiddenProjectPlanningScriptMarker(script)
  if (marker === undefined) {
    return { ok: true }
  }
  return {
    ok: false,
    reason: `projectPlanning: model_script 禁止调用 ${marker}；本阶段只处理项目蓝图策划，不涉及四文件或 openPageDesign。`,
    fix: '改用 readProjectPlanningInput / readBlueprintPlanningInputs / replaceBlueprintChildren 等 ProjectBlueprint action；完成概要后 agent_complete。',
  }
}

function projectPlanningScriptSopLines(projectId: string): readonly string[] {
  return [
    'model_script 标准写法：以下内容必须作为 tool_call 参数 script 的 JavaScript 函数体交给运行时执行；不要作为自然语言回答。',
    '根对象就是 this（ProjectBlueprint）；通过 this.replaceBlueprintChildren({ children }) 写入项目蓝图。',
    '每个节点必须写 nodeId/parentNodeId/projectId/kind/capability/source；navigation/dataSpace/prototype 是可选正式分组，不把旧平铺字段写入蓝图。',
    '当前运行时每次 AI run 最多发起一个 Base_NavigationInfo DataView/DataSet 保存批次；支持多个彼此独立的叶子新增与多个原树现存叶节点的正式 name/memo 更新混合，或单独新增、单独更新，或纯 move/reorder。移动批次只移动当前完整原树现存叶节点到同项目原树父节点；所有 move 与必要 sibling reorder 必须显式出现在计划的正式 prowid/FunOrderValue 变更中，统一预检及一次保存回读。不得混入 create/update/delete，不移动非叶节点或同批父子节点；删除及其他字段更新仍不支持。',
    'const projectInput = await this.readProjectPlanningInput()',
    'const existingNodes = await this.readBlueprintPlanningInputs()',
    'const parentNodeId = this.blueprintTree.nodeId',
    'const children = [...this.blueprintTree.children, {',
    '  nodeId: "core-overview",',
    '  parentNodeId,',
    `  projectId: "${projectId}",`,
    '  kind: "page",',
    '  capability: { name: "核心总览", description: projectInput.requirement },',
    '  source: {},',
    '}]',
    'const blueprintTree = await this.replaceBlueprintChildren({ children })',
    'if (!blueprintTree.children.some(node => node.kind && node.kind !== "unknown")) throw new Error("projectPlanning requires typed blueprint nodes")',
    `return { kind: "projectPlanningResult", projectId: "${projectId}", blueprintTree, previousNodeCount: existingNodes.length }`,
  ]
}

function evaluateProjectActionLookupGate(
  toolName: string,
  args: AiAgentBeforeFunctionCallOptions['args'],
): ProjectPlanningGateValidationResult {
  if (toolName !== 'model_attribute_guide') return { ok: true }
  const kind = readProjectPlanningTextArg(args, 'kind')
  if (kind !== 'ProjectBlueprint') return { ok: true }
  const attributeName = readProjectPlanningTextArg(args, 'attributeName')
  if (attributeName === undefined || !isProjectActionName(attributeName)) {
    if (attributeName !== undefined && isProjectParamTypeName(attributeName)) {
      return {
        ok: false,
        reason: `projectPlanning: ${attributeName} 是参数结构名，不是 project attribute。`,
        fix: '改用 model_action_guide({ kind: "ProjectBlueprint", actionName: "replaceBlueprintChildren" }) 查看 paramsSchema.children，然后在 model_script 中构造 children 数组。',
      }
    }
    return { ok: true }
  }
  return {
    ok: false,
    reason: `projectPlanning: ${attributeName} 是 ProjectBlueprint action，不是 attribute。`,
    fix: `改用 model_action_guide({ kind: "ProjectBlueprint", actionName: "${attributeName}" })，然后在 model_script 中通过 this.${attributeName}(...) 调用。`,
  }
}

function readProjectPlanningModelScriptBody(args: AiAgentBeforeFunctionCallOptions['args']): string | undefined {
  const script = args['script']
  if (typeof script !== 'string') return undefined
  const trimmed = script.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function findForbiddenProjectPlanningScriptMarker(script: string): string | undefined {
  for (const marker of FORBIDDEN_SCRIPT_MARKERS) {
    if (script.includes(marker)) return marker
  }
  return undefined
}

function readProjectPlanningTextArg(args: AiAgentBeforeFunctionCallOptions['args'], key: string): string | undefined {
  const value = args[key]
  if (typeof value !== 'string') return undefined
  const normalized = value.trim()
  return normalized.length > 0 ? normalized : undefined
}

function isProjectActionName(value: string): value is typeof PROJECT_ACTION_NAMES[number] {
  return PROJECT_ACTION_NAMES.some(actionName => actionName === value)
}

function isProjectParamTypeName(value: string): value is typeof PROJECT_PARAM_TYPE_NAMES[number] {
  return PROJECT_PARAM_TYPE_NAMES.some(typeName => typeName === value)
}

/** 局部策划仅提供冻结的材料，避免借父节点、子树或整树操作越过选区。 */
export function createScopedPlanningFacade(project: ProjectBlueprint, input: ProjectPlanningAgentInput): ProjectPlanningBlueprintFacade {
  const ids = new Set(input.blueprintNodes.map(node => node.nodeId))
  const nodes = cloneFrozenPlanningValue(project.readBlueprintPlanningInputs().filter(node => ids.has(node.nodeId)))
  const projectInput = cloneFrozenPlanningValue({
    requirement: input.requirement,
    ...(input.planningAttachmentRef === undefined ? {} : { planningAttachmentRef: input.planningAttachmentRef }),
  })
  const unavailable = (): never => { throw new Error('操作超出本次策划材料范围') }
  const facade: ProjectPlanningBlueprintFacade = {
    __proto__: null,
    projectId: input.projectId,
    get blueprintTree(): never { return unavailable() },
    flatRows: nodes,
    readProjectPlanningInput: () => projectInput,
    readBlueprintPlanningInputs: () => nodes,
    readBlueprintNodePlanningInput: (nodeId: string) => nodes.find(node => node.nodeId === nodeId) ?? unavailable(),
    findNodeById: (nodeId: string) => nodes.find(node => node.nodeId === nodeId) ?? null,
    getChildNodes: unavailable,
    readPlanningProjection: unavailable,
    completeProjectPlanning: unavailable,
    replaceBlueprintChildren: unavailable,
  }
  return Object.freeze(facade)
}

/** 新增命令不承接附件绑定。已有节点只接受可识别的引用或空值。 */
export function validPlanningAttachment(node: ProjectBlueprintTreeNodeData, created = false): boolean {
  const ref = node.source['planningAttachmentRef']
  return ref === undefined || ref === null || (typeof ref === 'string' && (!created || !ref.trim()))
}

export function requirePlanningAttachments(tree: ProjectBlueprint['blueprintTree']): ProjectBlueprint['blueprintTree'] {
  const nodes: ProjectBlueprintTreeNodeData[] = [tree]
  for (const node of nodes) {
    if (!validPlanningAttachment(node)) throw new Error('策划附件引用无效，请核对原节点材料')
    for (const child of node.children ?? []) nodes.push(child)
  }
  return tree
}
