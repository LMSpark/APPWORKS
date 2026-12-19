/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/flow-run-exec-users
 * 职责：保留服务端办理人候选范围和明确声明的选择约束，不扩大空候选。
 * 边界：候选选择受服务声明约束，不以本地人员表替代。
 * AI用途：校验人员选择时使用节点本次人数限制和扩选标志。
 */
import {isRecord} from '@spark-appworks/spark-utils'
/** 节点的默认人员集合、人数上下限及是否允许更改候选范围。 */
export type FlowRunExecUsers = Readonly<{
  /** 标识当前编码或流程图中的目标节点。 */
  nodeId: string;
  /** 本步骤至少要选择的执行人数。 */
  minNum?: number;
  /** 本步骤允许选择的最大人数。 */
  maxNum?: number;
  /** 是否允许调整执行人选择。 */
  allowChange?: boolean;
  /** 当前节点可用的执行人候选。 */
  users: ReadonlyArray<Readonly<{id: string; name: string}>>
}>
function limit(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'number' && typeof value !== 'string' || typeof value === 'string' && !value.trim()) throw Error('审批办理人数限制无效')
  const number = Number(value)
  if (!Number.isInteger(number) || number < 0) throw Error('审批办理人数限制无效')
  return number
}
export function parseFlowRunExecUsers(source: Readonly<Record<string, unknown>>): readonly FlowRunExecUsers[] {
  const raw = source['execUser']
  if (raw === undefined) return []
  if (!Array.isArray(raw)) throw Error('审批办理人配置须为数组')
  const ids = new Set<string>()
  return raw.map((item: unknown) => {
    if (!isRecord(item)) throw Error('审批办理人配置无效')
    const nodeId = item['nodeId'] ?? item['NodeId']
    if (typeof nodeId !== 'string' || nodeId.trim() !== nodeId || ['nodeId', 'NodeId'].some(key => Object.hasOwn(item, key) && item[key] !== nodeId)) throw Error('审批办理节点身份冲突')
    if (!nodeId || ids.has(nodeId)) throw Error('审批办理节点身份缺失或重复')
    ids.add(nodeId)
    const minNum = limit(item['minNum']), maxNum = limit(item['maxNum'])
    if (minNum !== undefined && maxNum !== undefined && minNum > maxNum) throw Error('审批办理人数范围冲突')
    const list = item['userList']
    if (!Array.isArray(list)) throw Error('审批办理人候选范围缺失')
    const users = list.map((user: unknown) => {
      if (!isRecord(user) || typeof user['UserId'] !== 'string' || !user['UserId'].trim()
        || user['UserId'].trim() !== user['UserId'] || user['UserId'].includes(':')
        || (user['UserName'] !== undefined && user['UserName'] !== null && typeof user['UserName'] !== 'string')) throw Error('审批办理人身份无效')
      return {id: user['UserId'], name: String(user['UserName'] ?? '')}
    })
    if (new Set(users.map(user => user.id)).size !== users.length) throw Error('审批办理人身份重复')
    const flags = ['allowChange', 'AllowChange'].filter(key => Object.hasOwn(item, key)).map(key => {
      const flag = item[key]
      if (flag === true || flag === '1' || flag === 1) return true
      if (flag === false || flag === '0' || flag === 0) return false
      throw Error('审批办理人变更标志无效')
    })
    if (new Set(flags).size > 1) throw Error('审批办理人变更标志冲突')
    const change = flags[0]
    return {nodeId, ...(minNum === undefined ? {} : {minNum}), ...(maxNum === undefined ? {} : {maxNum}),
      ...(change === undefined ? {} : {allowChange: change}), users}
  })
}
