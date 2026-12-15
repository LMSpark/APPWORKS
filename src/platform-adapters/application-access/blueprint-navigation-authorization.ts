/**
 * @module app:lowcode/application-access/blueprint-navigation-authorization
 * 职责：按蓝图节点和当前人的正式授权结果筛选导航入口。
 * 边界：设计节点、菜单标题和目录可见性均不能单独授权。
 * AI用途：核查节点交集、隐藏入口及应用切换后的可见范围。
 */
import { projectNodeDeliveryKind, type ProjectBlueprintRecord } from '@spark-appworks/spark-project-model'
import { readVuePageTargetScope } from '@/registries/vue-page-registry'
import { lowcodeApi } from '../lowcode-http'
import type {SavedBlueprintNodeQuery} from '../project/blueprint-node-read'
import { readNavigationAuthorizationDataView } from '../resources/shared/navigation-authorization-resource'
import type { LowcodeNavigationAuthorizationItem } from '../resources/shared/navigation-authorization-wire'

/** 在本次正式授权菜单中定位指定节点。 */
export function findBlueprintNavigationGrant(
  items: readonly LowcodeNavigationAuthorizationItem[],
  nodeId: string,
): LowcodeNavigationAuthorizationItem | undefined {
  for (const item of items) {
    if (item.id === nodeId) return item
    const child = findBlueprintNavigationGrant(item.children, nodeId)
    if (child) return child
  }
  return undefined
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
  return record.capability.deliveryStatus?.toLowerCase() === 'maintenance'
}

/** 运行入口要求节点在菜单中发布且不在维护；菜单装配把维护态展示为禁用，不使用本判定。 */
export function isBlueprintEntryPublished(record: ProjectBlueprintRecord): boolean {
  return record.navigation?.publishInMenu === true && !isBlueprintNodeInMaintenance(record)
}

/** 运行入口可用时返回本次授权菜单中该节点的授权项：节点已发布、不在维护且授权菜单含此节点。 */
export function findAvailableBlueprintEntryGrant(
  record: ProjectBlueprintRecord | undefined,
  items: readonly LowcodeNavigationAuthorizationItem[],
  nodeId: string,
): LowcodeNavigationAuthorizationItem | undefined {
  return record && isBlueprintEntryPublished(record) ? findBlueprintNavigationGrant(items, nodeId) : undefined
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
  const granted = findBlueprintNavigationGrant(authorization.items, command.nodeId)
  if (lowcodeApi.application.get()?.navigationRootId !== active.navigationRootId
    || !matchesVuePageGrant(granted, target, command.scenarioId)) {
    throw new Error('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED: 当前人缺少本入口和主场景的正式授权')
  }
}

/** 仅正式页面交付节点可承接原生页面，旧地址和登记本身不能改变节点种类。 */
export function isVuePageNode(record: ProjectBlueprintRecord): boolean {
  return record.kind !== 'unknown' && record.navigation?.target?.startsWith('vue:') === true &&
    projectNodeDeliveryKind(record) === 'system-page'
}
