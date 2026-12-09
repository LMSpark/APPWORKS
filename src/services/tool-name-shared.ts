/**
 * @module app:services/tool-name-shared
 * 职责：应用侧 service 比较 AI 工具名时共用的归一化规则，供页面设计门禁与项目规划工作流绑定使用。
 * 边界：只做大小写与字符集归一化，不校验工具是否已注册，也不改变工具声明。
 * AI用途：排查工具名匹配为何忽略大小写、空白或分隔符时，用本模块确认唯一归一化规则。
 */

/** 把工具名归一化为小写且仅保留 a-z、0-9、下划线。 */
export function normalizeToolName(toolName: string): string {
  return toolName.trim().toLowerCase().replace(/[^a-z0-9_]/gu, '')
}
