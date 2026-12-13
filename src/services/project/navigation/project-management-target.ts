/**
 * @module app:services/project/navigation/project-management-target
 * 职责：项目管理系统页的导航身份及蓝图来源节点路由，身份取自正式页面登记。
 * 边界：仅构造路由；应用选择、未保存保护及节点归属由现有路由守卫和目标宿主处理。
 * AI用途：核对项目管理页入口和蓝图来源节点如何按正式登记定位。
 */
import {SYSTEM_PAGE_NAVIGATION_ID_QUERY} from '@spark-appworks/spark-app'
import {buildApplicationPath} from '@/platform-adapters/application-access/application-scope'
import {getVuePageEntry} from '@/registries/vue-page-registry'

export const PROJECT_MANAGEMENT_PATH = '/features/application/application-function-management/ui/application-function-page'

/** 项目蓝图系统页登记的导航身份；登记缺失、非应用作用域或已隐藏时失败，不回退常量。 */
export function readProjectManagementNavigationId(): string {
  const page = getVuePageEntry(PROJECT_MANAGEMENT_PATH)
  const navigationId = page?.navigationId ?? page?.dataSpaceId
  if (page?.scope !== 'app' || page.hidden === true || !navigationId) throw new Error('项目蓝图缺少正式系统页登记')
  return navigationId
}

/** 定位指定应用的原蓝图节点，不回退默认应用或首节点。 */
export function buildBlueprintNodeTarget(projectId: string, nodeId: string) {
  if (!projectId.trim() || projectId !== projectId.trim() || /[/?#\\%\u0000-\u001f]/u.test(projectId)
    || !nodeId.trim() || nodeId !== nodeId.trim()) {
    throw new Error('来源应用或节点身份缺失或无效')
  }
  return {path: buildApplicationPath({projectId}, PROJECT_MANAGEMENT_PATH), query: {
    [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: readProjectManagementNavigationId(), nodeId, blueprintTab: 'dataSpace',
  }}
}
