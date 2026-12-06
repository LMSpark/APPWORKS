/**
 * @module app:services/application-entry/application-blueprint-target
 * 职责：按项目蓝图的系统页登记构造应用入口，保留来源节点的定位参数。
 */
import {SYSTEM_PAGE_NAVIGATION_ID_QUERY} from '@spark-appworks/spark-app'
import {buildApplicationPath} from '@/platform-adapters/application-access/application-scope'
import {getVuePageEntry} from '@/registries/vue-page-registry'

const BLUEPRINT_PATH = '/features/application/application-function-management/ui/application-function-page'

/** 项目管理和原节点定位共用正式页面身份，由路由守卫处理当前应用与权限。 */
export function buildApplicationBlueprintTarget(projectId: string, nodeId?: string) {
  if (!projectId.trim() || projectId !== projectId.trim() || /[/?#\\%\u0000-\u001f]/u.test(projectId)
    || (nodeId !== undefined && (!nodeId.trim() || nodeId !== nodeId.trim()))) {
    throw Error('来源应用或节点身份缺失或无效')
  }
  const page = getVuePageEntry(BLUEPRINT_PATH)
  const navigationId = page?.navigationId ?? page?.dataSpaceId
  if (page?.scope !== 'app' || page.hidden === true || !navigationId) {
    throw Error('项目蓝图缺少正式系统页登记')
  }
  return {
    path: buildApplicationPath({projectId}, BLUEPRINT_PATH),
    query: {
      [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: navigationId,
      ...(nodeId === undefined ? {} : {nodeId, blueprintTab: 'dataSpace'}),
    },
  }
}
