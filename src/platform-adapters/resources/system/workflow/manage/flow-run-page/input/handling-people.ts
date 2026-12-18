/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/input/handling-people
 * 职责：页面确认与命令派发使用同一节点人数、默认候选和扩选查询证明。
 * 边界：选择人数和范围仅能收窄，不能借扩选放大权限。
 * AI用途：复核默认人选与显式扩选来源，人数超界时阻止派发。
 */
import type {DataSet, DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {parseFlowRunExecUsers} from '../flow-run-exec-users'
import {readFlowRunNextTargets} from '../flow-run-handle-options'

/** 只捕获原候选的读取证明，不在派发阶段重新查人或按同名改配。 */
export function captureHandlingPeople(ds: DataSet | undefined, nodes: unknown, origin: 'page' | 'command'): () => void {
  const source = ds?.getView('ApprovalOptions'), row = source?.rows[0]
  if (!ds || !source || !row || source.rows.length !== 1 || !isRecord(row['payload']) || !Array.isArray(nodes)) throw Error('办理人员缺少原选项')
  const proofs = [source.captureReadRow(row, ['payload'])]
  const targets = readFlowRunNextTargets(row['payload']), configs = parseFlowRunExecUsers(row['payload'])
  for (const item of nodes) {
    if (!isRecord(item)) throw Error('办理人员缺少节点')
    const index = targets.findIndex(node => node.id === item['NodeId']), node = targets[index]
    if (!node) throw Error('办理人员节点不在原候选内')
    const config = configs.find(entry => entry.nodeId === node.id), max = config?.maxNum ?? 0, min = config?.minNum ?? 0
    const users: unknown = item['ExecUserList'] === undefined ? [] : item['ExecUserList']
    if (!Array.isArray(users)) throw Error('办理人员选择无效')
    if (users.length > max) throw Error(`${node.title}办理人数超过${max}`)
    if (users.length < min) throw Error(`${node.title}办理人数少于${min}`)
    const viewId = `node-${index}`
    const expand = config?.allowChange === true && max > 0
    const candidates: DataView | undefined = expand ? ds.getView('ApprovalCandidates', viewId) : undefined
    if (expand) {
      if (!candidates || candidates.loadingError || candidates.dataTable?.resourceId !== 'workflow:approval-candidates'
        || candidates.dataSet !== ds || candidates.queryContext['nodeId'] !== node.id) throw Error('办理人员缺少原节点候选视图')
      proofs.push(candidates.captureReadResult(), () => {
        if (ds.getView('ApprovalCandidates', viewId) !== candidates || candidates.queryContext['nodeId'] !== node.id) throw Error('原节点候选已变化')
      })
    }
    const seen = new Set<string>()
    for (const value of users) {
      if (typeof value !== 'string') throw Error('办理人员选择无效')
      const id = value.split(':', 1)[0]
      if (!id || seen.has(id)) throw Error('办理人员选择无效或重复')
      seen.add(id)
      if (candidates) {
        const matches = candidates.rows.filter(candidate => candidate['id'] === id), match = matches[0]
        if (!match || matches.length !== 1 || match['nodeId'] !== node.id || match['value'] !== value
          || typeof match['name'] !== 'string' || value !== `${id}:${match['name'] || id}`) throw Error('办理人员不在原候选范围')
        proofs.push(candidates.captureReadRow(match, ['id', 'name', 'value', 'nodeId']))
      } else {
        const person = config?.users.find(user => user.id === id)
        // 保留原命令的单键输入。页面选择始终核完整候选值。
        if (!person || (value !== `${id}:${person.name || id}` && !(origin === 'command' && value === id))) throw Error('办理人员不在原候选范围')
      }
    }
  }
  return () => {
    if (ds.getView('ApprovalOptions') !== source) throw Error('办理人员原选项已变化')
    proofs.forEach(proof => proof())
  }
}
