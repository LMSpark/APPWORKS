/**
 * @module @/platform-adapters/api:platform/resources/upload-outcome-shared
 * 职责：文件上传类运行时命令资源共用的结果判定：识别文件资源写入“可能已生效”的错误，用于转入结果未知而非明确失败。
 * 边界：只读取错误对象上的 fileResourceMutationMayHaveApplied 标记，不重传、不回读，也不改写错误。
 * AI用途：排查上传命令为何显示“结果未知、请核验原提交”时，用本模块确认唯一判定规则。
 */

/** 判定错误对象带有 fileResourceMutationMayHaveApplied === true 标记。 */
export function mayHaveApplied(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'fileResourceMutationMayHaveApplied' in error && error.fileResourceMutationMayHaveApplied === true
}
