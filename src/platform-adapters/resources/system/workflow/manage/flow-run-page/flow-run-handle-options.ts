/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/flow-run-handle-options
 * 职责：解析 GetOptionButtonHandleUserOptionData 返回的节点候选列表与开关字段。
 */
import {isRecord} from '@spark-appworks/spark-utils'

export type FlowRunHandleNodeOption = Readonly<{id: string; title: string; direction?: string; isTurnBack?: boolean}>

function normalizeText(value: unknown): string {
  return String(value ?? '').trim()
}

function readTruthyFlag(value: unknown): boolean {
  if (value === true || value === 1) return true
  const text = normalizeText(value).toLowerCase()
  return text === '1' || text === 'true' || text === 'yes'
}

export function parseFlowRunHandleNodeOptions(
  source: Record<string, unknown>,
  listKeys: readonly string[],
): readonly FlowRunHandleNodeOption[] {
  let raw: unknown
  for (const key of listKeys) {
    if (key in source) {
      raw = source[key]
      break
    }
  }
  if (!Array.isArray(raw)) return []
  return raw.filter(isRecord).map(row => ({
    id: normalizeText(row['NodeId'] ?? row['nodeId'] ?? row['rowid'] ?? row['ROWID'] ?? row['RowID'] ?? row['id']),
    title: normalizeText(row['MEMO'] ?? row['memo']) || normalizeText(
      row['TITLE'] ?? row['Title'] ?? row['title'] ?? row['nodeName'] ?? row['NodeId'] ?? row['nodeId'],
    ),
    ...(row['direction'] !== undefined || row['Direction'] !== undefined ? {direction: normalizeText(row['direction'] ?? row['Direction'])} : {}),
    ...(row['isTurnBack'] !== undefined || row['IsTurnBack'] !== undefined ? {isTurnBack: readTruthyFlag(row['isTurnBack'] ?? row['IsTurnBack'])} : {}),
  })).filter(item => item.id)
}

function noConflictingFlag(data: Record<string, unknown>, keys: readonly string[]): boolean {
  const node = data['curNode']
  return keys.every(key => (!Object.hasOwn(data, key) || data[key] === true)
    && (!isRecord(node) || !Object.hasOwn(node, key) || node[key] === true))
}

export function readFlowRunAllowForceBack(source: Record<string, unknown>): boolean {
  const flags = ['AllowToForceBack', 'allowToForceBack']
  return flags.some(key => Object.hasOwn(source, key)) && noConflictingFlag(source, flags)
}

/** 办理选项须属于原步骤接收节点。查询当前节点和下一步候选是两种不同身份。 */
export function assertFlowRunCurrentNode(data: Record<string, unknown>, expected: unknown): void {
  const node = data['curNode']
  if (!isRecord(node) || typeof expected !== 'string' || !expected.trim()) throw Error('办理选项缺少接收节点')
  const keys = ['rowid','ROWID'].filter(key => Object.hasOwn(node, key))
  if (!keys.length || keys.some(key => node[key] !== expected)) throw Error('办理选项与原步骤接收节点不符')
}

export function readFlowRunAllowCreator(data: Record<string, unknown>): boolean {
  const node = data['curNode']
  return isRecord(node) && node['AllowToCreator'] === true
    && noConflictingFlag(data, ['AllowToCreator', 'allowToCreator'])
}

export function readFlowRunBackTargets(data: Record<string, unknown>): readonly FlowRunHandleNodeOption[] {
  if (!noConflictingFlag(data, ['AllowToBack', 'allowToBack'])) return []
  return parseFlowRunHandleNodeOptions(data, ['allowToBackSteps', 'BackNodeList', 'backNodeList', 'historyNodes', 'BackNodes'])
}

/** 候选只能缩小已开放的强退范围，重复键不能作为唯一目标。 */
export function readFlowRunForceTargets(data: Record<string, unknown>): readonly FlowRunHandleNodeOption[] {
  if (!readFlowRunAllowForceBack(data)) return []
  const keys = ['forceBackNodes', 'ForceBackNodeList', 'forceBackNodeList', 'ForceBackNodes'].filter(key => Object.hasOwn(data, key))
  if (keys.length !== 1 || !keys[0]) return []
  const raw = data[keys[0]]
  if (!Array.isArray(raw)) return []
  const targets = parseFlowRunHandleNodeOptions(data, keys)
  const idKeys = ['NodeId', 'nodeId', 'rowid', 'ROWID', 'RowID', 'id']
  if (raw.length !== targets.length || raw.some((row: unknown, index) => !isRecord(row)
    || idKeys.some(key => Object.hasOwn(row, key) && row[key] !== targets[index]?.id))) return []
  return new Set(targets.map(node => node.id)).size === targets.length ? targets : []
}

export function assertFlowRunReturn(data: Record<string, unknown>, action: unknown, nodeId: unknown): void {
  if (action === 'forceBack' && !readFlowRunForceTargets(data).some(node => node.id === nodeId)) throw Error('强制退回目标不在获准选项中')
  if (action === 'back' && !readFlowRunBackTargets(data).length) throw Error('原选项未开放普通退回')
  if (action === 'toCreator' && !readFlowRunAllowCreator(data)) throw Error('当前节点未开放退回发起人')
}
