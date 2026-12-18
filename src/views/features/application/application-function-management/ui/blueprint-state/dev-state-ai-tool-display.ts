/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-tool-display
 * 职责：将工具审批请求转成工作区可展示的参数预览。
 * 边界：普通预览限制长度，采纳并保存蓝图差异时完整展示目标和字段。
 * AI用途：排查审批遗漏时检查工具名和原请求参数，显示摘要不能替代提交内容。
 */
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