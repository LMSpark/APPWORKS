/**
 * @module app:lowcode/resources/system/workflow/manage/flow-runtime-client
 * 职责：解析流程运行身份，组装桌面、移动办理及运行详情路由。
 * 边界：路由只传递原对象标识，入口身份和查询权限由各自宿主核验。
 * AI用途：构造移动办理地址时传入应用与原步骤，旧链接仅接受单一别名。
 */
import {SYSTEM_PAGE_NAVIGATION_ID_QUERY} from '@spark-appworks/spark-app'
import {isRecord} from '@spark-appworks/spark-utils'
import {buildApplicationPath, type ApplicationPathScope} from '@/platform-adapters/application-access/application-scope'

export const FLOW_MONITOR_SCENARIO_ID = 'E328FBBF518141973C575D612CD75151'

/** 待办/步骤/实例表单等运行台模型所在正式空间（lingmacn G0 与 E328 监控空间分离）。 */
export const FLOW_WORKBENCH_SCENARIO_ID = 'A5BADCEE11D2438CB9E75C2453A220A6'

export const FLOW_RUN_PAGE_PATH = '/features/workflow/flow-runtime/run-page/ui/flow-run-page'

export const FLOW_RUN_DETAIL_PATH = '/features/workflow/flow-runtime/detail/ui/flow-run-detail-page'

/** 流程寻址的实例键和模型键，解析时两者都必须明确。 */
export type FlowRuntimeRouteQuery = Readonly<{
  /** 从工作台入口传递的工作流标识。 */
  wfid?: string
  /** 定位当前工作台关联的流程记录。 */
  flowid?: string
}>

function queryBag(query: unknown): Readonly<Record<string, unknown>> {
  return isRecord(query) ? query : {}
}

/** 旧链接可用单个别名。重复查询值或多种拼写同时出现时，不能推断本次办理目标。 */
function routeIdentifier(bag: Readonly<Record<string, unknown>>, name: string, aliases: string[] = []): string {
  const keys = [name, ...aliases].filter(key => Object.hasOwn(bag, key))
  const key = keys[0]
  if (!key) return ''
  const value = bag[key]
  if (keys.length !== 1 || typeof value !== 'string') throw new Error(`流程标识 ${name} 必须是唯一字符串`)
  return value.trim()
}

/** 解析流程监控/待办跳转的运行详情路由查询参数。 */
export function readFlowRuntimeRouteQuery(query: unknown): Required<FlowRuntimeRouteQuery> & {stepid?: string} {
  const bag = queryBag(query)
  const wfid = routeIdentifier(bag, 'wfid', ['Wfid'])
  const flowid = routeIdentifier(bag, 'flowid', ['FlowID', 'WFMID'])
  if (!wfid) throw new Error('缺少流程实例标识 wfid')
  if (!flowid) throw new Error('缺少流程模型标识 flowid')
  const stepid = routeIdentifier(bag, 'stepid')
  return {wfid, flowid, ...(stepid ? {stepid} : {})}
}

/** 办理或详情的目标路径与查询参数，携带正式实例和模型标识。 */
export type FlowRunPageRoute = Readonly<{
  /** 执行当前流程操作的服务路径。 */
  path: string
  /** 限定本次读取范围的查询条件。 */
  query: Required<FlowRuntimeRouteQuery> & Readonly<Record<string, string>>
}>

/** 组装办理页路由（监控/详情/工作台共用 wfid+flowid 合同）。 */
export function buildFlowRunPageRoute(query: unknown, scope?: ApplicationPathScope, entry: 'desktop' | 'mobile' = 'desktop'): FlowRunPageRoute {
  const parsed = readFlowRuntimeRouteQuery(query)
  // 移动办理由当前应用的目标路径和显式参数解析导航节点，不沿用待办节点或监控空间键。
  if (entry === 'mobile') {
    if (!scope?.projectId || !parsed.stepid) throw Error('移动办理缺少应用或原待办步骤')
    return {path: buildApplicationPath(scope, '/features/workflow/flow-runtime/run-page/ui/flow-run-page-mobile'), query: parsed}
  }
  const path = scope ? buildApplicationPath(scope, FLOW_RUN_PAGE_PATH) : FLOW_RUN_PAGE_PATH
  return {
    path,
    query: {
      ...parsed,
      [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: FLOW_MONITOR_SCENARIO_ID,
    },
  }
}

/** 组装运行详情页路由。 */
export function buildFlowRunDetailRoute(query: unknown, scope?: ApplicationPathScope): FlowRunPageRoute {
  const parsed = readFlowRuntimeRouteQuery(query)
  const path = scope ? buildApplicationPath(scope, FLOW_RUN_DETAIL_PATH) : FLOW_RUN_DETAIL_PATH
  return {
    path,
    query: {
      ...parsed,
      [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: FLOW_MONITOR_SCENARIO_ID,
    },
  }
}
