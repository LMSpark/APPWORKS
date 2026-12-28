/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-tool-display
 * 职责：展示原策划材料及工具审批参数，供工作台核对生成依据。
 * 边界：普通预览限制长度，采纳并保存蓝图差异时完整展示目标和字段。
 * AI用途：排查审批遗漏时检查工具名和原请求参数，显示摘要不能替代提交内容。
 */
import type { ProjectPlanningAiRunResult } from '@/services/project-planning/project-planning-ai-runner'
import type { AiToolApprovalRequest } from '@spark-appworks/spark-app'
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
