import type { AiToolApprovalRequest } from '@spark-appworks/spark-app'
import type { ToolApprovalDisplayItem } from '@spark-appworks/spark-component'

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
    argsPreview: previewApprovalArgs(request.args),
  }
}