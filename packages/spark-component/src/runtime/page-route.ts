/**
 * @module @spark-appworks/spark-component:runtime/page-route
 * 职责：在交付时只捕获脚本合同中的六项路由值，隔离路由器及其他调用。
 * 边界：不解释导航元数据、查询参数权限或页面身份。捕获时点由入口决定。
 * AI用途：把原生页面、系统页和配置页的路由输入交给同一个页面调用。
 */
import type {PageRoute} from './script-context-types'

/** 路由器允许省略名称，脚本收到的无名路由统一为 null。 */
type RouteInput = Omit<PageRoute, 'name'> & {
  /** 原路由的字符串或符号名，不根据路径猜名称。 */
  name?: PageRoute['name'] | undefined
}

/** 复制重复参数和空查询值。只冻结新对象，不冻结路由记录或调用者的输入。 */
export function capturePageRoute(route: RouteInput) {
  const params = Object.fromEntries(Object.entries(route.params).map(([key, value]) =>
    [key, typeof value === 'string' ? value : value.slice()] as const))
  const query = Object.fromEntries(Object.entries(route.query).map(([key, value]) =>
    [key, typeof value === 'string' || value === null ? value : value.slice()] as const))
  for (const value of [...Object.values(params), ...Object.values(query)]) {
    if (Array.isArray(value)) Object.freeze(value)
  }
  return Object.freeze({
    path: route.path, fullPath: route.fullPath, name: route.name ?? null,
    params: Object.freeze(params), query: Object.freeze(query), hash: route.hash,
  })
}
