/**
 * @module @spark-appworks/spark-approval:step-handover
 * 职责：将原查询中的一步与同一实例的历史图对齐，核对普通流转、汇合来源及退回目标。
 * 边界：图不提供发送人身份或审批决定。不能把归并、回退、人员相同解释成普通转交。
 * AI用途：供双方按同一正式步骤键独立查证。
 */
import {isRecord} from '@spark-appworks/spark-utils'

function key(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) throw Error('交接缺少正式键')
  return value
}

/** 只返回原交接键、汇合来源数或明确的退回目标键。恢复引用不计为新的办理步骤。 */
export function readStepHandover(graph: unknown, original: Readonly<Record<string,unknown>>) {
  const step = key(original['rowid']), previous = key(original['LastStepID']), instance = key(original['WFOBJID'])
  const target = `step:${step}`, source = `step:${previous}`
  if (step === previous || !isRecord(graph) || graph['currentNodeId'] !== target || !Array.isArray(graph['nodes'])
    || !Array.isArray(graph['edges']) || graph['relationsComplete'] !== true || !Array.isArray(graph['issues']) || graph['issues'].length) {
    throw Error('步骤历史关系不完整或未定位原步骤')
  }
  const nodes = new Map<string, Record<string,unknown>>()
  for (const item of graph['nodes']) {
    if (!isRecord(item) || item['nodeType'] !== 'STEP' || item['WFOBJID'] !== instance || item['rowid'] !== key(item['stepId'])) throw Error('历史步骤与实例不符')
    const id = `step:${item['rowid']}`
    if (item['nodeId'] !== id || nodes.has(id)) throw Error('历史步骤键重复或冲突')
    nodes.set(id, item)
  }
  const row = nodes.get(target), parent = nodes.get(source)
  if (!row || parent?.['ReceiveNodeModelId'] !== key(original['SendNodeModelId'])
    || ['LastStepID','ReceiveUserId','ReceiveNodeModelId','SendNodeModelId'].some(field => row[field] !== key(original[field]))) {
    throw Error('前后步骤、接收人或节点与原查询不符')
  }
  const sources = new Set<string>()
  let primary: 'FLOW' | 'ROLLBACK' | undefined
  let rollbackTarget: string | undefined
  for (const edge of graph['edges']) {
    if (!isRecord(edge) || !nodes.has(key(edge['from'])) || !nodes.has(key(edge['to'])) || edge['from'] === edge['to']) throw Error('历史连线缺少有效端点')
    const from = key(edge['from']), type = edge['type']
    if (type === 'ROLLBACK_TARGET') {
      if (from === target) {
        if (rollbackTarget) throw Error('退回目标不唯一')
        rollbackTarget = key(nodes.get(key(edge['to']))?.['stepId'])
      }
      continue
    }
    if (edge['to'] !== target) continue
    if (sources.has(from)) throw Error('交接来源重复')
    sources.add(from)
    if (from === source && (type === 'FLOW' || type === 'ROLLBACK')) primary = type
    else if (type !== 'MERGE' || from === source || nodes.get(from)?.['ReceiveNodeModelId'] !== original['SendNodeModelId']) {
      throw Error('汇合来源与原交接不符')
    }
  }
  if (!primary) throw Error('缺少原交接主连线')
  if (primary === 'ROLLBACK') {
    if (!rollbackTarget || sources.size !== 1) throw Error('退回缺少明确目标或混入汇合')
    return {step, previous, relation:`退回，目标步骤 ${rollbackTarget}`}
  }
  if (rollbackTarget) throw Error('普通交接不能指向退回目标')
  return {step, previous, relation:sources.size > 1 ? `汇合，共 ${sources.size} 个来源步骤` : '普通转交'}
}
