/**
 * @module @spark-appworks/spark-app:navigation/blueprint-projection
 * 职责：按当前应用的保存节点和本次个人入口结果投影业务导航。
 * 边界：不读取平台接口，未获准的祖先只提供层级约束，不借子项补出入口。
 * AI用途：区分维护、层级冲突和仅隐藏菜单，核对提升后的首页及直达范围。
 */
import {isRootBlueprintParent, type ProjectBlueprintRecord} from '@spark-appworks/spark-project-model'

/** 服务目标与打开方式由宿主按原授权项核对，应用壳不解析平台报文。 */
type NavigationProjectionInput<Grant> = Readonly<{
  projectId: string
  navigationRootId: string
  records: readonly ProjectBlueprintRecord[]
  grants: ReadonlyMap<string, Grant>
  paused: ReadonlySet<string>
  moved: ReadonlySet<string>
  matchesEntry: (record: ProjectBlueprintRecord, grant: Grant) => boolean
}>

type NavigationBranch = Readonly<{blocked: boolean; hidden: boolean}>

/**
 * 只投影同一应用的已发布且本人获准节点。中间层未进入候选时仍沿原父键核实祖先，
 * 维护或父键冲突阻断提升，显式关闭子菜单仅影响展示和自动落点。
 */
export function projectBlueprintNavigation<Grant>(input: NavigationProjectionInput<Grant>) {
  const records = new Map(input.records.filter(node => node.projectId === input.projectId).map(node => [node.nodeId, node]))
  const childrenByParent = new Map<string, ProjectBlueprintRecord[]>()
  const candidates: ProjectBlueprintRecord[] = []
  for (const record of records.values()) {
    const granted = input.grants.get(record.nodeId)
    if (!record.navigation?.publishInMenu || granted === undefined || input.moved.has(record.nodeId)
      || !input.matchesEntry(record, granted)) continue
    candidates.push(record)
    const siblings = childrenByParent.get(record.parentNodeId) ?? []
    siblings.push(record)
    childrenByParent.set(record.parentNodeId, siblings)
  }
  const candidateIds = new Set(candidates.map(record => record.nodeId))
  const branches = new Map<string, NavigationBranch>()
  const hidden = new Set<string>()
  const roots = candidates.filter(record => {
    const ancestors = new Map<string, ProjectBlueprintRecord>()
    let id = record.parentNodeId
    while (!isRootBlueprintParent(id) && !branches.has(id)) {
      const parent = records.get(id)
      if (!parent) break
      if (ancestors.has(id)) {
        branches.set(id, {blocked: true, hidden: true})
        break
      }
      ancestors.set(id, parent)
      id = parent.parentNodeId
    }
    // 蓝图允许父记录缺席，但本次入口已明确给出的限制仍适用于这个父键。
    let state = branches.get(id) ?? {blocked: input.paused.has(id) || input.moved.has(id), hidden: false}
    for (const parent of [...ancestors.values()].reverse()) {
      // 旧查询未返回该字段时，解码的 false 不能当作用户明确关闭子项。
      const flag = parent.source['IsShowChildItem'] ?? parent.source['isShowChildItem']
      state = {
        blocked: state.blocked || input.paused.has(parent.nodeId) || input.moved.has(parent.nodeId),
        hidden: state.hidden || (parent.navigation?.showChildren === false && (flag === false || flag === 0 || flag === '0')),
      }
      branches.set(parent.nodeId, state)
    }
    if (state.hidden) hidden.add(record.nodeId)
    return !candidateIds.has(record.parentNodeId) && !state.blocked
  })
  return {roots, hidden, root: records.get(input.navigationRootId), childrenByParent, paused:input.paused}
}
