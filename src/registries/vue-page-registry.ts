/**
 * @module app:registries/vue-page-registry
 * 职责：登记原生 Vue 系统页及其所属层级（公共、平台、企业、应用），派生路由组件与三层菜单元数据。
 * 边界：只服务应用入口和组合层，不修改基础包协议，也不承担服务端职责。
 * AI用途：排查系统页归属、菜单分组或页面身份时，用本模块确认登记合同。
 */
/**
 * Vue system-page registry.
 *
 * JSON config only declares pages. This registry binds those declarations to
 * Vite component loaders and exposes the derived route/navigation helpers.
 */
import { parseVuePagesConfig, type PageScope, type VuePageConfigEntry } from './vue-pages-config'
import { defineAsyncComponent, defineComponent, h, type Component } from 'vue'
import { normalizeNavRuntimePath, SYSTEM_PAGE_NAVIGATION_ID_QUERY, type RuntimeNavigation } from '@spark-appworks/spark-app'
import {getSystemScenarioResource} from './system-scenario-registry'
import vuePagesDocument from '../../config/navigation/vue-pages.json'
import { parseQuery } from 'vue-router'
import PageLoadError from '../components/page-loading/PageLoadError.vue'
export { parseVuePagesConfig, type PageScope } from './vue-pages-config'

/** 将系统页配置解析成可异步加载 Vue 组件的登记项，供运行时按已登记入口打开页面。 */
type VuePageEntry = Readonly<Omit<VuePageConfigEntry, 'path'> & {
  /** 懒加载 Vue 组件；通过 Vite import.meta.glob 绑定，首次调用时按需加载。 */
  load: () => Promise<{ default: Component }>
}>

/** 页面元数据（不含组件引用），供菜单生成消费。 */
export type VuePageOption = Readonly<Omit<VuePageConfigEntry, 'source' | 'identityHost' | 'legacyProjectId'> & {
  /** 解析原生页面组件模块时使用的来源路径。 */
  source: string
}>

const vuePageModules = import.meta.glob<{ default: Component }>('../views/**/*.vue')
const vuePagesConfig = parseVuePagesConfig(vuePagesDocument)
const registeredPagesByRoute = new Map(vuePagesConfig.pages.map(page => [page.path.toLowerCase(), page]))

/**
 * 路径 -> Vue 组件页面注册表。
 *
 * key 是不含应用前缀的应用内路径；entry.load 由 source 绑定到 Vite 动态 import。
 */
const VUE_PAGE_REGISTRY: Readonly<Record<string, VuePageEntry>> = Object.fromEntries(
  vuePagesConfig.pages.map(page => [page.path, createVuePageEntry(page)]),
)

export function getVuePageEntry(path: string): VuePageEntry | undefined {
  return VUE_PAGE_REGISTRY[path]
}

/** 已保存应用蓝图可使用应用页及原机构人员目录。此处只核资源，个人入口另验。 */
export function isBlueprintVueResource(path: string): boolean {
  const page = getVuePageEntry(path)
  return page?.scope === 'app' || (page?.scope === 'enterprise'
    && page.dataSpaceId === getSystemScenarioResource('organizationStructure').scenarioId)
}

export function hasVuePage(path: string): boolean {
  return getVuePageEntry(path) !== undefined
}

/** 本地导航目标按路由路径匹配，忽略查询和片段；外链和工具目标没有 Vue 登记。 */
function findRegisteredVueTarget(target: string): VuePageConfigEntry | undefined {
  const source = target.trim()
  if (!source || (!source.startsWith('vue:') && /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(source))) return undefined
  const path = normalizeNavRuntimePath(source.replace(/^vue:/, '').replace(/^\/+/, '/').split(/[?#]/, 1)[0] ?? '')
  return registeredPagesByRoute.get(path.toLowerCase())
}

/** 已登记目标只在自身页面作用域内装配。登记范围不提供个人授权。 */
export function readVuePageTargetScope(target: string): PageScope | undefined {
  return findRegisteredVueTarget(target)?.scope
}

/** 识别路由可到达的旧地址变体，只有保留的原值与原应用身份精确一致才接纳。 */
export function matchesLegacyVueTarget(input: Readonly<{target: unknown; projectId: unknown; nodeId: unknown; scenarioId: unknown}>): boolean | undefined {
  const page = typeof input.target === 'string' ? findRegisteredVueTarget(input.target) : undefined
  if (!page?.legacyProjectId) return undefined
  return input.target === `vue:${page.path}` && input.projectId === page.legacyProjectId
    && input.nodeId === page.navigationId && input.scenarioId === page.dataSpaceId
}

/**
 * 构建 componentMap（路径 -> Vue 组件实例）。
 *
 * 在 main.ts 启动阶段调用，按页面 source 建立惰性异步组件映射。
 */
export function buildComponentMap(): Promise<Record<string, Component>> {
  return Promise.resolve().then(() => {
    const componentsBySource = new Map<string, Component>()
    const componentMap: Record<string, Component> = {}
    for (const [path, entry] of Object.entries(VUE_PAGE_REGISTRY)) {
      let component = componentsBySource.get(entry.source)
      if (component === undefined) {
        const asyncPage = defineAsyncComponent({
          loader: () => Promise.resolve().then(() => entry.load()).then(module => module.default),
          errorComponent: PageLoadError,
          delay: 0,
        })
        component = defineComponent({
          name: 'VuePageRouteHost',
          inheritAttrs: false,
          setup(_props, { attrs, slots }) {
            return () => h(asyncPage, attrs, slots)
          },
        })
        componentsBySource.set(entry.source, component)
      }
      componentMap[path] = component
    }
    return componentMap
  })
}

/**
 * 公共路径集合（用于路由守卫：未登录时只允许这些路径）。
 */
export function getPublicPaths(): Set<string> {
  return new Set(
    Object.entries(VUE_PAGE_REGISTRY)
      .filter(([, entry]) => entry.scope === 'public')
      .map(([path]) => path),
  )
}

/**
 * 从 public 页面声明自动构建登录前导航树。
 */
export function buildPreAuthNavTree(): RuntimeNavigation {
  const items = Object.entries(VUE_PAGE_REGISTRY)
    .filter(([, entry]) => entry.scope === 'public')
    .map(([path, entry]) => ({
      id: `platform-${path === '/' ? 'home' : path.slice(1)}`,
      title: entry.title,
      ...(entry.icon === undefined ? {} : { icon: entry.icon }),
      path,
      itemKind: 'system-page' as const,
      ...(entry.hidden === true ? { hidden: true } : {}),
    }))

  return { title: '', childPlacement: 'header' as const, homePath: '/', items }
}

/**
 * 组件页面选项列表（纯元数据，不含组件引用）。
 */
export function getVuePageOptions(): VuePageOption[] {
  return Object.entries(VUE_PAGE_REGISTRY).map(([path, entry]) => ({
    path,
    title: entry.title,
    scope: entry.scope,
    source: entry.source,
    ...(entry.icon === undefined ? {} : { icon: entry.icon }),
    ...(entry.description === undefined ? {} : { description: entry.description }),
    ...(entry.hidden === undefined ? {} : { hidden: entry.hidden }),
    ...(entry.group === undefined ? {} : { group: entry.group }),
    ...(entry.order === undefined ? {} : { order: entry.order }),
    ...(entry.dataSpaceId === undefined ? {} : { dataSpaceId: entry.dataSpaceId }),
    ...(entry.navigationId === undefined ? {} : { navigationId: entry.navigationId }),
  }))
}

/** 借用宿主导航身份的伴随页，交给动态路由按宿主节点登记。 */
export function getSystemPageIdentityCompanions(): Array<Readonly<{ path: string; hostPath: string; scenarioId?: string }>> {
  return Object.entries(VUE_PAGE_REGISTRY).flatMap(([path, entry]) => (
    entry.identityHost === undefined ? [] : [{ path, hostPath: entry.identityHost,
      ...(entry.dataSpaceId === undefined ? {} : {scenarioId: entry.dataSpaceId}) }]
  ))
}

function createVuePageEntry(page: VuePageConfigEntry): VuePageEntry {
  const moduleKey = toVuePageModuleKey(page.source)
  const load = vuePageModules[moduleKey]
  if (load === undefined) {
    throw new Error(`Vue page source is not importable: ${page.source}`)
  }
  const { path: _path, ...entry } = page
  return { ...entry, load }
}

function toVuePageModuleKey(source: string): string {
  const prefix = 'src/views/'
  if (!source.startsWith(prefix)) {
    throw new Error(`Vue page source must start with ${prefix}: ${source}`)
  }
  return `../views/${source.slice(prefix.length)}`
}

/** 原生入口的导航节点标识只由宿主写入。按路由解码查询键，片段及普通参数值不参与判断。 */
export function hasVueNavigationIdentity(target: string): boolean {
  const query = target.indexOf('?')
  const hash = target.indexOf('#')
  if (query < 0 || (hash >= 0 && hash < query)) return false
  const values = parseQuery(target.slice(query + 1, hash < 0 ? undefined : hash))
  return Object.hasOwn(values, SYSTEM_PAGE_NAVIGATION_ID_QUERY)
}
