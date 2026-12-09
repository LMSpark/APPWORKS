/**
 * @module app:lowcode/resources/repository/agent-workflow/agent-workflow-shared
 * 职责：Agent 工作流文件提交与发布共用的字节回读比较原语。
 * 边界：只逐字节比较两段内存字节，不读写文件、不计算摘要。
 * AI用途：排查工作流文件回读核验为何判定内容不一致时，用本模块确认唯一比较规则。
 */

/** 判定两段字节长度与逐字节内容完全一致。 */
export function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index])
}
