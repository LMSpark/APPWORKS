/**
 * @module app:views/features/application/application-function-management/ui/use-application-function-node-data
 * 职责：项目蓝图页的节点行读取辅助与节点候选选项：阶段字典/负责人候选的标准视图键、节点类型选项，以及在蓝图 PageRuntime 中按需装配并读全这些选项视图。
 * 边界：只读取已装配的正式 DataView 行与选项视图；不持有页面状态、不保存、不另造候选数组。选项由 FieldSelect.optionDataViewKey 消费。
 * AI用途：排查蓝图节点阶段/负责人候选缺失、节点行 rowid/prowid 读取或同级排序问题时，用本模块定位。
 */
import { buildDataViewKey, DataViewFilter, isDataRow, type DataRow, type DataView } from '@spark-appworks/spark-data'
import type { PageRuntime } from '@spark-appworks/spark-project-model'
import { BLUEPRINT_APPLICATION_MEMBER_SCENARIO_ID, BLUEPRINT_NODE_STATUS_SCENARIO_ID } from './blueprint-state/useDevState'

/** 蓝图节点类型选项的显示名称与保存值。 */
type NodeOption = Readonly<{
  /** 用于展示选项的可读名称。 */
  label: string;
  /** 选择后传给业务操作的实际值。 */
  value: string
}>

export function readNodeId(row: unknown): string {
  if (!isDataRow(row)) return ''
  const nodeId = row['rowid']
  return typeof nodeId === 'string' || typeof nodeId === 'number' ? String(nodeId) : ''
}

/** 节点阶段候选视图：功能导航状态字典（val/txt），经蓝图 PageRuntime 按需空间解析，由 FieldSelect.optionDataViewKey 消费。 */
export const BLUEPRINT_STATUS_OPTION_VIEW_KEY = buildDataViewKey('功能导航状态字典', 'default', BLUEPRINT_NODE_STATUS_SCENARIO_ID)
/** 节点负责人候选视图：按当前应用成员过滤后的用户目录（rowid/UserName）。 */
export const BLUEPRINT_PERSON_OPTION_VIEW_KEY = buildDataViewKey('Base_UserInfo', 'default', BLUEPRINT_NODE_STATUS_SCENARIO_ID)
/** 节点类型与 Base_NavigationInfo.conType 正式取值一致。 */
export const BLUEPRINT_NODE_TYPE_OPTIONS: readonly NodeOption[] = Object.freeze([
  {value: 'Model', label: '模块'},
  {value: 'Navitem', label: '页面'},
  {value: 'embedded', label: '嵌入内容'},
  {value: 'service', label: '服务'},
  {value: 'content', label: '内容'},
])

export function isRootParent(value: unknown): boolean {
  const parent = String(value ?? '').trim()
  return parent === '' || parent === '000000' || parent === '0'
}

export function readText(row: DataRow, field: string): string {
  const value = row[field]
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

export function sortedSiblings(view: DataView, parentId: string): DataRow[] {
  return view.rows.filter(row => isRootParent(parentId) ? isRootParent(row['prowid']) : readText(row, 'prowid') === parentId)
    .sort((a, b) => Number(a['FunOrderValue'] ?? 0) - Number(b['FunOrderValue'] ?? 0)
      || readText(a, 'rowid').localeCompare(readText(b, 'rowid')))
}

async function refreshComplete(view: DataView, label: string, assertCurrent: () => void): Promise<void> {
  await view.refresh()
  assertCurrent()
  if (view.loadingError) throw view.loadingError
  if (view.total !== view.rows.length) throw new Error(`${label}读取不完整`)
}

/** 用本次蓝图调用和获准应用装配选项，每次跨异步边界都须核对该调用仍有效。 */
type NodeOptionInput = Readonly<{
  /** 当前蓝图的页面实例。 */
  runtime: PageRuntime
  /** 已由入口核准的应用标识。 */
  projectId: string
  /** 原入口、实例或身份失效时抛错。 */
  assertCurrent: () => void
}>

/** 阶段字典已可用时的负责人候选状态。成员标识拒读与正常空结果分别交给页面。 */
export type PersonOptionResult =
  | Readonly<{status: 'available'}>
  | Readonly<{status: 'empty'}>
  | Readonly<{status: 'unreadable'}>

/** 成员标识仅用于本次用户目录过滤。原成员查询失效时拒收在途结果。 */
export async function prepareNodeOptionViews(input: NodeOptionInput): Promise<PersonOptionResult> {
  const {runtime, assertCurrent} = input
  await runtime.ensureScenarioLoaded(BLUEPRINT_NODE_STATUS_SCENARIO_ID)
  assertCurrent()
  await runtime.ensureScenarioLoaded(BLUEPRINT_APPLICATION_MEMBER_SCENARIO_ID)
  assertCurrent()
  const statusView = requireView(runtime, BLUEPRINT_NODE_STATUS_SCENARIO_ID, '功能导航状态字典')
  statusView.queryConfig = {...statusView.queryConfig, allPages: true}
  await refreshComplete(statusView, '功能导航状态字典', assertCurrent)
  const members = requireView(runtime, BLUEPRINT_APPLICATION_MEMBER_SCENARIO_ID, 'Base_MainBody_RoleUser')
  members.queryConfig = {...members.queryConfig, allPages: true}
  members.queryContext = {...members.queryContext, appId: input.projectId}
  await refreshComplete(members, '应用成员关系', assertCurrent)
  const memberReadProofs: Array<() => void> = []
  for (const row of members.rows) {
    if (members.fieldAccess(row, 'UserIdField').read !== 'visible') return {status: 'unreadable'}
    memberReadProofs.push(members.captureReadRow(row, ['UserIdField']))
  }
  const userIds = [...new Set(members.rows.flatMap(row => readText(row, 'UserIdField').split(','))
    .map(id => id.trim()).filter(id => id.length > 0))]
  if (userIds.length === 0) return {status: 'empty'}
  const users = requireView(runtime, BLUEPRINT_NODE_STATUS_SCENARIO_ID, 'Base_UserInfo')
  users.queryConfig = {...users.queryConfig, allPages: true}
  users.filterExpression = DataViewFilter.condition({field: 'rowid', operator: 'in', value: userIds}).toJSON()
  await refreshComplete(users, '应用成员用户目录', assertCurrent)
  memberReadProofs.forEach(assertRead => assertRead())
  return {status: 'available'}
}

export function requireView(runtime: PageRuntime, scenarioId: string, modelName: string): DataView {
  const view = runtime.resolveView(buildDataViewKey(modelName, 'default', scenarioId))
  if (!view || view.dataSet?.scenarioId !== scenarioId
    || view.dataTable?.modelBinding?.modelName !== modelName || view.viewId !== 'default') {
    throw new Error(`蓝图入口缺少正式视图：${scenarioId}@${modelName}@default`)
  }
  return view
}
