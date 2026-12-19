/**
 * @module app:lowcode/resources/repository/agent-workflow/agent-workflow-shared
 * 职责：Agent 工作流文件提交与发布共用的定义来源校验及字节回读比较。
 * 边界：校验传入的设计与定义，比较内存字节，不读写文件、不计算摘要。
 * AI用途：排查工作流文件回读核验为何判定内容不一致时，用本模块确认唯一比较规则。
 */

import { parseJsonValue } from '@spark-appworks/spark-json-document'
import {assertAgentWorkflowDefinition} from '@spark-appworks/spark-ai/agent'
import {isRecord} from '@spark-appworks/spark-utils'

/** 首发和更新均须通过宿主结构校验，并匹配同目录已保存的设计来源。 */
export function assertDefinitionIdentity(designText: string, definitionText: string): void {
  let design: unknown, definition: unknown
  try {design = parseJsonValue(designText)} catch (error) {throw new Error('AGENT_WORKFLOW_PUBLICATION_INPUT: 已保存设计不是有效 JSON', {cause: error})}
  try {definition = parseJsonValue(definitionText)} catch (error) {throw new Error('AGENT_WORKFLOW_PUBLICATION_INPUT: Definition 不是有效 JSON', {cause: error})}
  assertAgentWorkflowDefinition(definition)
  if (!isRecord(design) || !isRecord(design['workflow'])
    || definition.workflowId !== design['workflow']['id'] || definition.source.designId !== design['id']
    || definition.source.designVersion !== design['version'] || definition.source.designKind !== design['kind']) {
    throw new Error('AGENT_WORKFLOW_PUBLICATION_INPUT: 设计和 Definition 的工作流身份不一致')
  }
}

/** 判定两段字节长度与逐字节内容完全一致。 */
export function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index])
}
