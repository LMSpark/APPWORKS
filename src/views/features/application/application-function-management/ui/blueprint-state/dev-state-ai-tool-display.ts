/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-tool-display
 * 职责：展示原策划材料及工具审批参数，供工作台核对生成依据。
 * 边界：普通预览限制长度，采纳并保存蓝图差异时完整展示目标和字段。
 * AI用途：排查审批遗漏时检查工具名和原请求参数，显示摘要不能替代提交内容。
 */
import { reactive, type ShallowRef } from 'vue'
import type { AiAgentToolCallOrigin } from '@spark-appworks/spark-ai/agent'
import { groupBlueprintChanges, type BlueprintChangeDecision } from '@spark-appworks/spark-project-model'
import type { ProjectPlanningAiRunCommand, ProjectPlanningAiRunResult } from '@/services/project-planning/project-planning-ai-runner'
import type { AiRunBeforeFunctionCall, AiToolApprovalRequest } from '@spark-appworks/spark-app'
import type { ToolApprovalDisplayItem } from '@spark-appworks/spark-component'

/** 正式提交前须展示全部目标和字段。 */
export const BLUEPRINT_REVIEW = '采纳并保存蓝图差异'

export function previewApprovalArgs(args: AiToolApprovalRequest['args']): string {
  try {
    const text = JSON.stringify(args, null, 2)
    return text.length > 600 ? `${text.slice(0, 600)}...` : text
  } catch {
    return String(args)
  }
}

export function toToolApprovalDisplayItem(request: AiToolApprovalRequest): ToolApprovalDisplayItem {
  return {
    id: request.id,
    toolName: request.toolName,
    moduleId: request.moduleId,
    argsPreview: request.toolName === BLUEPRINT_REVIEW ? JSON.stringify(request.args, null, 2) : previewApprovalArgs(request.args),
  }
}

/** 只展示本次策划收到的项目与目标节点材料，未入选的节点不能借用当前描述。 */
export function describePlanningOrigin(source: string, input: ProjectPlanningAiRunResult['input'], nodeId: string) {
  const nodes = input.blueprintNodes.filter(node => node.nodeId === nodeId)
  if (nodes.length > 1) return undefined
  const [node] = nodes
  const lines = [source, `原项目需求：${input.requirement}`]
  if (input.planningAttachmentRef) lines.push(`原项目附件引用（附件正文版本未核验）${input.planningAttachmentRef}`)
  if (node) {
    lines.push(`原节点 ${node.nodeId} · ${node.title} · ${node.kind}`, `原节点需求：${node.requirement}`)
    if (node.scenarioId) lines.push(`原场景 ${node.scenarioId}`)
    if (node.planningAttachmentRef) lines.push(`原节点附件引用（附件正文版本未核验）${node.planningAttachmentRef}`)
  } else {
    lines.push('本轮策划输入未包含该节点')
  }
  return {trace: source, text: lines.join('\n')}
}

export function describeToolCall(call?: AiAgentToolCallOrigin): string {
  if (!call) return ''
  const source = call.serviceTurn
  const service = source ? ` · 服务会话 ${source.sessionId} · 受理轮次 ${source.acceptedTurnId} · 工具轮次 ${source.pendingTurnId}` : ''
  return ` · ${call.toolName} · 会话轮次 ${call.turnId} · 第 ${call.round} 轮 · 调用 ${call.callId?.trim() ? call.callId : '未提供'}${service}`
}

/** 当前审查步骤的可修改文本。原始差异在原命令中保持不变。 */
export type PlanningAdjustment = {
  /** 当前待审项的正式节点标识。 */
  nodeId: string
  /** 仅包含本次送审的名称或说明。离开本项即释放。 */
  fields: Array<{field:'name' | 'memo'; value:string}>
}

/** 运行器传入的本轮审查合同。 */
type PlanningReviewer = NonNullable<ProjectPlanningAiRunCommand['reviewBlueprintChanges']>
/** 每个工作台实例只持有本次审查的材料、决定和生命周期。 */
type PlanningApprovalSession = Readonly<{
  /** 当前项的人工修改，不写入蓝图 DataView。 */
  adjustment: ShallowRef<PlanningAdjustment | undefined>
  /** 原策划窗口所示的工作区修订。 */
  revision: number
  /** 复用当前工作台工具审查桥，每次决定均有独立请求号。 */
  beforeFunctionCall: AiRunBeforeFunctionCall
  /** 窗口关闭、材料或工作区变化时终止。 */
  valid: () => boolean
  /** 把本次决定告知原工作台，不代表保存回执。 */
  record: (text: string) => void
}>

/** 按节点或联动组逐项决定，多组时再展示重算后的最终命令。拒绝最终清单不写任何一项。 */
export async function reviewPlanningChanges(
  change: Parameters<PlanningReviewer>[0], approvals: PlanningApprovalSession,
): ReturnType<PlanningReviewer> {
  const { projectId, rootNodeId, commands, planningInput, userMessage, requestId, candidateId, definitionSource, toolCall } = change
  const hasAttachment = planningInput.planningAttachmentRef !== undefined || planningInput.blueprintNodes.some(node => node.planningAttachmentRef !== undefined)
  const groups = groupBlueprintChanges(commands)
  const decisions: BlueprintChangeDecision[] = []
  const decide = async (items: typeof commands, step: string) => {
    const decision = await approvals.beforeFunctionCall({
      moduleId: 'projectPlanning', moduleInstanceId: projectId,
      instanceId: candidateId, toolName: BLUEPRINT_REVIEW,
      args: {
        step, commands: items.map(item => ({ ...item, fields: { ...item.fields } })),
        projectId, rootNodeId, requestId, candidateId, definitionSource: {...definitionSource}, userMessage, planningInput,
        ...(toolCall ? {toolCall: {...toolCall}} : {}),
        personalFileEvidence: '个人文件登记和核对不作为项目材料或本次采纳依据',
        planningEvidence: `送审输入为以下需求、引用与指令，工作区修订 ${approvals.revision} 不代表正式需求版本`,
        ...(hasAttachment ? { attachmentEvidence: '附件正文版本未核验，请核对原材料后决定是否采纳' } : {}),
      },
    })
    if (!approvals.valid()) return 'abort'
    const action = decision.status === 'allow' ? '接受' : decision.status === 'abort' ? '中止' : '拒绝'
    const targets = items.map(item => item.nodeId).join('、')
    approvals.record(`应用 ${projectId} · 本地请求 ${requestId} · ${action}候选 ${candidateId}${describeToolCall(toolCall)} · ${step} · ${targets}，尚未确认保存`)
    return decision.status
  }
  for (const [index, group] of groups.entries()) {
    const scope = group.length === 1 ? '独立节点' : '移动与关联排序共同决定'
    const step = groups.length === 1 ? `${scope}，原样允许后提交，修订后需再次确认` : `第 ${index + 1}/${groups.length} 项 · ${scope}，本步不提交`
    const original = group[0]
    if (!original || approvals.adjustment.value) return 'cancel'
    const draft = reactive<PlanningAdjustment>({nodeId:original.nodeId,fields:[]})
    if (group.length === 1 && (original.kind === 'create' || original.kind === 'update')) {
      for (const field of ['name','memo'] as const) {
        const value = original.fields[field]
        if (typeof value === 'string') draft.fields.push({field,value})
      }
    }
    approvals.adjustment.value = draft
    try {
      const status = await decide(group, step)
      if (status !== 'allow' && status !== 'reject') return 'cancel'
      const revision = readRevision(draft, original.fields)
      if (status === 'allow' && revision) {
        decisions.push({command:original,decision:'revise',revision})
        approvals.record(`候选 ${candidateId} · 节点 ${original.nodeId} 已修订，待确认最终差异`)
      } else {
        for (const command of group) decisions.push({command, decision:status === 'allow' ? 'accept' : 'reject'})
      }
    } finally {
      if (approvals.adjustment.value === draft) approvals.adjustment.value = undefined
    }
  }
  if (groups.length === 1 && !decisions.some(item => item.decision === 'revise')) return {decisions}
  return {
    decisions,
    confirm: async selected => {
      const step = `最终确认，仅提交以下 ${selected.length} 个节点，已排除 ${commands.length - selected.length} 个节点`
      return await decide(selected, step) === 'allow' ? 'submit' : 'cancel'
    },
  }
}

/** 人工稿与原稿相同则仍属原样采纳。空说明允许明确清空，空名称由项目模型拒绝。 */
function readRevision(draft: PlanningAdjustment, original: BlueprintChangeDecision['command']['fields']): BlueprintChangeDecision['revision'] {
  const changed = draft.fields.filter(item => item.value !== original[item.field])
  const name = changed.find(item => item.field === 'name')?.value
  const memo = changed.find(item => item.field === 'memo')?.value
  if (name !== undefined) return memo === undefined ? {name} : {name,memo}
  return memo === undefined ? undefined : {memo}
}
