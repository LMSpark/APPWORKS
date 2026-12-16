/** @module spark-component/button-route-visibility */
import type { RButtonProps } from './RendererButton.props'

function hasRouteValue(query: Readonly<Record<string, unknown>>, key: string): boolean {
  const value = query[key]
  return typeof value === 'string' ? value.trim().length > 0 && value.trim() === value
    : value !== undefined && value !== null
}

type RouteKey = 'routeQueryRequired' | 'routeQueryAny' | 'routeQueryAbsent' | 'routeQueryMatches'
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
