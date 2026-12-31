/**
 * @module app:lowcode/application-access/blueprint-navigation-authorization
 * 职责：按蓝图节点和当前人的正式授权结果筛选导航入口。
 * 边界：设计节点、菜单标题和目录可见性均不能单独授权。
 * AI用途：核查节点交集、隐藏入口及应用切换后的可见范围。
 */
import { isRootBlueprintParent, projectNodeDeliveryKind, type ProjectBlueprintRecord } from '@spark-appworks/spark-project-model'
import { getVuePageEntry, readVuePageTargetScope } from '@/registries/vue-page-registry'
import { lowcodeApi } from '../lowcode-http'
import type {SavedBlueprintNodeQuery} from '../project/blueprint-node-read'
import { readNavigationAuthorizationDataView } from '../resources/shared/navigation-authorization-resource'
import type { LowcodeNavigationAuthorizationItem } from '../resources/shared/navigation-authorization-wire'

function inMaintenance(status: string | undefined): boolean {
  return status?.toLowerCase() === 'maintenance'
}

/** 本次菜单的只读索引。父关系用于约束入口，不补写原授权项或推断平铺项的父键。 */
type NavigationGrantIndex = Readonly<{
  grants: ReadonlyMap<string, LowcodeNavigationAuthorizationItem>
  parents: ReadonlyMap<string, string | null>
  paused: ReadonlySet<string>
  moved: ReadonlySet<string>
}>

/**
 * 按本次菜单的真实父键关联上下栏。父键与蓝图冲突的分支不能被提升为独立入口。
 * 维护项保留展示，分组及其下级不参与直达、首页或页面装配。
 */
export function indexBlueprintNavigationGrants(
  items: readonly LowcodeNavigationAuthorizationItem[],
  records: readonly ProjectBlueprintRecord[],
): NavigationGrantIndex {
  const blueprint = new Map(records.map(record => [record.nodeId, record]))
  const grants = new Map<string, LowcodeNavigationAuthorizationItem>()
  const children = new Map<string, string[]>()
  const parents = new Map<string, string | null>()
  // 完整菜单中的未获准分组也可能是获准叶子的祖先，不能让失效分支提升为根。
  const moved = new Set(records.filter(hasInvalidSavedParent).map(record => record.nodeId))
  const paused = new Set(records.filter(isBlueprintNodeInMaintenance).map(record => record.nodeId))
  function collect(nodes: readonly LowcodeNavigationAuthorizationItem[], enclosingId?: string): void {
    for (const item of nodes) {
      if (inMaintenance(item.deliveryStatus)) paused.add(item.id)
      // 仅显式 pid 或实际 items 嵌套能证明父关系，上下栏顺序不能。
      const parent = item.parentNodeId === undefined ? enclosingId : item.parentNodeId
      if (parent !== undefined) {
        parents.set(item.id, parent)
        const record = blueprint.get(item.id)
        if (record && !matchesBlueprintParent(record, parent)) moved.add(item.id)
      }
      if (parent !== undefined && parent !== null) {
        const siblings = children.get(parent) ?? []
        siblings.push(item.id)
        children.set(parent, siblings)
      }
      grants.set(item.id, item)
      collect(item.children, item.id)
    }
  }
  collect(items)
  // Set 迭代包含追加的后代，左栏先于父项出现也能按相同规则处理。
  for (const branch of [moved, paused]) {
    for (const id of branch) for (const child of children.get(id) ?? []) branch.add(child)
  }
  for (const id of moved) grants.delete(id)
  return {grants, parents, paused, moved}
}

/** 公开到本人菜单的 Vue 页可嵌入应用壳。隐藏子页、弹窗与无菜单引用不得借此直达。 */
export function matchesDirectPageMode(record: ProjectBlueprintRecord, grant: LowcodeNavigationAuthorizationItem): boolean {
  const mode = record.navigation?.openMode
  if (mode !== grant.openMode || mode === 'modal') return false
  if (mode !== 'embedded') return true
  const target = record.navigation?.target
  if (!target?.startsWith('vue:') || !isBlueprintEntryPublished(record) || !isVuePageNode(record)
    || !matchesVuePageGrant(grant, target, record.dataSpace?.scenarioId)) return false
  const page = getVuePageEntry(target.slice(4).split(/[?#]/, 1)[0] ?? '')
  return page?.scope === 'app' && page.hidden !== true
}

/** 配置入口的个人授权必须与蓝图的工具目标及主场景同时匹配。 */
export function matchesConfigPageGrant(item: LowcodeNavigationAuthorizationItem, target: string, scenarioId: string | undefined): boolean {
  return item.targetKind === 'cfg' && item.target === target && item.formKey === (scenarioId ?? null)
}

/** 原生应用入口及工作 Plan 共用目标和主场景核对，无场景时匹配空 FormKey。 */
export function matchesVuePageGrant(
  item: LowcodeNavigationAuthorizationItem | undefined,
  target: string,
  scenarioId: string | undefined,
): boolean {
  return item?.targetKind === 'vue' && item.target === target && item.formKey === (scenarioId ?? null)
}

/** 菜单和发布入口共用正式蓝图的维护状态。 */
export function isBlueprintNodeInMaintenance(record: ProjectBlueprintRecord): boolean {
  return inMaintenance(record.capability.deliveryStatus)
}

/** 运行入口要求节点在菜单中发布且不在维护；菜单装配把维护态展示为禁用，不使用本判定。 */
export function isBlueprintEntryPublished(record: ProjectBlueprintRecord): boolean {
  return record.navigation?.publishInMenu === true && !isBlueprintNodeInMaintenance(record)
}

type EntryGrantQuery = Readonly<{
  record: ProjectBlueprintRecord | undefined
  projectId: string
  items: readonly LowcodeNavigationAuthorizationItem[]
  nodeId: string
  navigationRootId: string
  assertCurrent: () => void
  readBlueprintNode: (input: SavedBlueprintNodeQuery) => Promise<ProjectBlueprintRecord | undefined>
}>

/**
 * 打开和装配后按当前正式父键核到原导航根，授权树可能漏层或尚未反映上级调整。
 * 只查本应用的原节点及必要祖先，缺证、环路或切域均不继续。
 */
export async function findAvailableBlueprintEntryGrant(input: EntryGrantQuery): Promise<LowcodeNavigationAuthorizationItem | undefined> {
  const {record, items, nodeId, navigationRootId, assertCurrent} = input
  if (record?.nodeId !== nodeId || record.projectId !== input.projectId || !isBlueprintEntryPublished(record)) return undefined
  const {grants, parents, paused} = indexBlueprintNavigationGrants(items, [record])
  const grant = grants.get(nodeId)
  if (!grant || paused.has(nodeId) || !matchesBlueprintParent(record, parents.get(nodeId))) return undefined
  const seen = new Set([nodeId])
  let id = record.parentNodeId
  while (!isRootBlueprintParent(id) && id !== navigationRootId) {
    if (paused.has(id) || seen.has(id)) return undefined
    seen.add(id)
    assertCurrent()
    const parent = await input.readBlueprintNode({projectId:record.projectId, nodeId:id, assertCurrent})
    assertCurrent()
    if (parent?.nodeId !== id || parent.projectId !== record.projectId || isBlueprintNodeInMaintenance(parent)) return undefined
    // 菜单可漏层。按本次原节点查询核实该祖先，不能从缺失的父键推断已到根。
    if (!matchesBlueprintParent(parent, parents.get(id))) return undefined

    id = parent.parentNodeId
  }
  return paused.has(id) ? undefined : grant
}

/** 工作 Plan 必须绑定当前应用正式蓝图与同一次授权菜单中的原生节点。 */
export async function verifyLowcodeNativeApplicationPlan(command: Readonly<{
  projectId: string
  nodeId: string
  routePath: string
  scenarioId: string
  assertCurrent: () => void
  readBlueprintNode: (input: SavedBlueprintNodeQuery) => Promise<ProjectBlueprintRecord | undefined>
}>): Promise<void> {
  command.assertCurrent()
  const target = `vue:${command.routePath}`
  if (readVuePageTargetScope(target) !== 'app') {
    throw new Error('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED: 原生入口未登记为应用页面')
  }
  const active = lowcodeApi.application.get()
  if (active?.application.id !== command.projectId || !active.navigationRootId) {
    throw new Error('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED: 当前应用没有正式导航根')
  }
  const {projectId, nodeId, assertCurrent} = command
  const leaf = await command.readBlueprintNode({projectId, nodeId, assertCurrent})
  assertCurrent()
  if (leaf?.projectId !== projectId || leaf.nodeId !== nodeId || !isBlueprintEntryPublished(leaf) || leaf.dataSpace?.scenarioId !== command.scenarioId
    || leaf.navigation?.target !== target || !isVuePageNode(leaf)) {
    throw new Error('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED: 原生入口与正式应用蓝图不一致')
  }
  const authorization = await readNavigationAuthorizationDataView({
    applicationId: command.projectId, navigationRootId: active.navigationRootId, assertCurrent: command.assertCurrent,
  })
  command.assertCurrent()
  const granted = await findAvailableBlueprintEntryGrant({
    record:leaf, items:authorization.items, projectId, nodeId, navigationRootId:active.navigationRootId,
    assertCurrent, readBlueprintNode:command.readBlueprintNode,
  })
  assertCurrent()
  if (lowcodeApi.application.get()?.navigationRootId !== active.navigationRootId
    || !granted || !matchesDirectPageMode(leaf, granted) || !matchesVuePageGrant(granted, target, command.scenarioId)) {
    throw new Error('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED: 当前人缺少本入口和主场景的正式授权')
  }
}

/** 仅正式页面交付节点可承接原生页面，旧地址和登记本身不能改变节点种类。 */
export function isVuePageNode(record: ProjectBlueprintRecord): boolean {
  return record.kind !== 'unknown' && record.navigation?.target?.startsWith('vue:') === true &&
    projectNodeDeliveryKind(record) === 'system-page'
}

/** 正式原行必带 rowid。显式 null 是顶层。缺证、非法类型或冲突的父键不能由蓝图解码时的字符串转换补齐。 */
function hasInvalidSavedParent(record: ProjectBlueprintRecord): boolean {
  const row = record.source
  // 仅领域对象没有正式原行，层级按其类型化父键交给调用方核对。
  if (!Object.hasOwn(row, 'rowid') && !Object.hasOwn(row, 'prowid')) return false
  const raw = row['prowid']
  if (raw === null) return record.parentNodeId !== ''
  return typeof raw !== 'string' || raw.trim() !== raw || (raw === '000000' ? '' : raw) !== record.parentNodeId
}

/** 授权菜单可不带父键。蓝图叶节点和祖先解码为空时，都必须有明确的根标记。 */
function matchesBlueprintParent(record: ProjectBlueprintRecord, declared: string | null | undefined): boolean {
  if (hasInvalidSavedParent(record)) return false
  if (declared === null && !isRootBlueprintParent(record.parentNodeId)) return false
  if (typeof declared === 'string' && declared !== record.parentNodeId) return false
  if (record.parentNodeId) return true
  const source = record.source['prowid']
  return source === null || (typeof source === 'string' && isRootBlueprintParent(source))
}
