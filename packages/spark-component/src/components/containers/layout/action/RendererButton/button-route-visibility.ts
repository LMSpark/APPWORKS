/**
 * @module @spark-appworks/spark-component:components/containers/layout/action/RendererButton/button-route-visibility
 * 职责：按当前页面的路由查询参数判断按钮是否满足展示条件。
 * 边界：只控制显示，不授予动作权限，不替代宿主对命令参数和原目标的校验。
 * AI用途：配置入口时区分参数缺失、显式空值、有效值及严格相等匹配。
 */
import type { RButtonProps } from './RendererButton.props'

function hasRouteValue(query: Readonly<Record<string, unknown>>, key: string): boolean {
  const value = query[key]
  return typeof value === 'string' ? value.trim().length > 0 && value.trim() === value
    : value !== undefined && value !== null && !Array.isArray(value)
}

/** 按钮支持的四类查询条件，分别要求全部有效、任一有效、键不存在或值精确匹配。 */
type RouteKey = 'routeQueryRequired' | 'routeQueryAny' | 'routeQueryAbsent' | 'routeQueryMatches'
/**
 * 从按钮属性选取的只读条件。已声明的各类条件必须同时满足，缺少查询上下文时只显示无条件入口。
 * @property routeQueryAbsent 要求指定的查询参数均不存在。
 * @property routeQueryAny 要求候选查询参数中至少一项满足条件。
 * @property routeQueryMatches 按配置核对具名查询参数的值。
 * @property routeQueryRequired 要求逐一提供指定查询参数。
 */
type RouteConditions = { readonly [K in RouteKey]?: RButtonProps[K] | undefined }

/** 仅控制入口展示。显式空值仍表示参数存在，命令执行前由宿主独立核验。 */
export function matchesButtonRoute(props: RouteConditions, query: Readonly<Record<string, unknown>> | undefined): boolean {
  if (!query) return props.routeQueryRequired === undefined && props.routeQueryAny === undefined
    && props.routeQueryMatches === undefined && props.routeQueryAbsent === undefined
  if (props.routeQueryAbsent?.some(key => Object.hasOwn(query, key))) return false
  if (props.routeQueryRequired?.some(key => !hasRouteValue(query, key))) return false
  if (props.routeQueryAny !== undefined && !props.routeQueryAny.some(key => hasRouteValue(query, key))) return false
  return Object.entries(props.routeQueryMatches ?? {}).every(([key, expected]) => query[key] === expected)
}
