/**
 * @module @spark-appworks/spark-approval:flow-run-handle-options
 * 职责：解析 GetOptionButtonHandleUserOptionData 返回的节点候选列表与开关字段。
 * 边界：只解析选项和标志，最终办理须复核原任务及目标。
 * AI用途：按正式返回的目标节点与退回标志准备动作选项。
 */
import {isRecord} from '@spark-appworks/spark-utils'

/** 办理选项返回的节点标识、标题、方向和退回标志。 */
export type FlowRunHandleNodeOption = Readonly<{
  /** 在所属资源内定位本次操作的原始记录。 */
  id: string;
  /** 供页面展示的业务标题。 */
  title: string;
  /** 标记所选节点的流程流转方向。 */
  direction?: string;
  /** 标明该办理选项是否为退回节点。 */
  isTurnBack?: boolean
  /** 仅正式节点 TYPEID 为 9 时允许以无人员结束分支办理。 */
  end: boolean
}>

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
    end: row['TYPEID'] === '9' || row['TYPEID'] === 9,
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

/** 普通退回由服务选历史步骤。页面和命令都只接收一份完整且身份无歧义的历史列表。 */
export function readFlowRunBackTargets(data: Record<string, unknown>): readonly FlowRunHandleNodeOption[] {
  if (!noConflictingFlag(data, ['AllowToBack', 'allowToBack'])) return []
  return uniqueTargets(data, ['allowToBackSteps', 'BackNodeList', 'backNodeList', 'historyNodes', 'BackNodes'])
}

/** 候选只能缩小已开放的强退范围，重复键不能作为唯一目标。 */
export function readFlowRunForceTargets(data: Record<string, unknown>): readonly FlowRunHandleNodeOption[] {
  if (!readFlowRunAllowForceBack(data)) return []
  return uniqueTargets(data, ['forceBackNodes', 'ForceBackNodeList', 'forceBackNodeList', 'ForceBackNodes'])
}

/** 同一个目标只能有一组原始候选和一个可辨认的正式键。 */
function uniqueTargets(data: Record<string, unknown>, aliases: readonly string[]): readonly FlowRunHandleNodeOption[] {
  const keys = aliases.filter(key => Object.hasOwn(data, key))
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

/** 保留无后继的退回入口。候选或方向冲突时不投影可提交分支。 */
export function readFlowRunNextTargets(data: Record<string, unknown>): readonly FlowRunHandleNodeOption[] {
  const aliases = ['nextNodes', 'NextNodeList', 'nextNodeList', 'nodes']
  const keys = aliases.filter(name => Object.hasOwn(data, name))
  if (!keys.length) return []
  const key = keys[0]
  if (keys.length !== 1 || !key) throw Error('办理下一节点列表冲突')
  const rows = data[key], targets = uniqueTargets(data, keys)
  if (!Array.isArray(rows) || targets.length !== rows.length) throw Error('办理下一节点身份重复或无效')
  if (rows.some((row: unknown, index) => !isRecord(row)
    || ['direction', 'Direction'].some(name => Object.hasOwn(row, name) && row[name] !== targets[index]?.direction)
    || ['isTurnBack', 'IsTurnBack'].some(name => Object.hasOwn(row, name)
      && (!['string', 'number', 'boolean'].includes(typeof row[name]) || readTruthyFlag(row[name]) !== targets[index]?.isTurnBack)))) {
    throw Error('办理下一节点方向或返回标志冲突')
  }
  return targets
}

/** 页面与命令共用原选项。返回标志只有一个，不能扩大到不允许返回的分支。 */
export function assertFlowRunBranches(data: Record<string, unknown>, nodes: unknown, returning: boolean): void {
  if (!Array.isArray(nodes) || !nodes.length) throw Error('请至少选择一个提交节点')
  const current = data['curNode']
  if (nodes.length > 1 && (!isRecord(current) || (current['TYPEID'] !== '20' && current['TYPEID'] !== 20))) throw Error('当前节点一次只能提交一个节点')
  const targets = readFlowRunNextTargets(data)
  const seen = new Set<string>(), directions = new Set<string>()
  for (const item of nodes) {
    if (!isRecord(item)) throw Error('审批下一节点身份无效')
    const target = targets.find(node => node.id === item['NodeId'])
    if (!target || seen.has(target.id)) throw Error('提交节点不在原候选内或重复')
    seen.add(target.id)
    if (target.direction !== 'forward' && target.direction !== 'backward') throw Error('办理节点方向尚未确认')
    if (target.end && (target.direction!=='forward' || returning || nodes.length!==1 ||
      (isRecord(current) && (current['TYPEID']==='20'||current['TYPEID']===20)) ||
      !Array.isArray(item['ExecUserList']) || item['ExecUserList'].length!==0)) throw Error('结束节点须单独向前提交且不能指定办理人')
    directions.add(target.direction)
    if (returning && (target.direction !== 'backward' || target.isTurnBack !== true)) throw Error('该节点不允许返回原办理人')
  }
  if (directions.size > 1) throw Error('不允许同时提交向前和向后节点')
}
