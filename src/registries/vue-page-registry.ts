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
import { isRecord } from '@spark-appworks/spark-utils'
import { defineAsyncComponent, defineComponent, h, type Component } from 'vue'
import { normalizeNavRuntimePath, type RuntimeNavigation } from '@spark-appworks/spark-app'
import {getSystemScenarioResource} from './system-scenario-registry'
import vuePagesDocument from '../../config/navigation/vue-pages.json'
import PageLoadError from '../components/page-loading/PageLoadError.vue'

const VUE_PAGES_PROTOCOL = 'spark-appworks.vue-pages'
const VUE_PAGES_SCHEMA_VERSION = 1

/** 页面层级：public 登录前；platform 平台管理；enterprise 未进入应用时的企业菜单；app 当前应用的“应用设计”。 */
export type PageScope = 'public' | 'platform' | 'enterprise' | 'app'

/** Vue Page Config Entry 的语义模型。 */
type VuePageConfigEntry = Readonly<{
  /** 页面路由路径；必须以 / 开头，作为 URL 路由和注册表键。 */
  path: string
  /** 页面标题；显示在导航树和浏览器标签页。 */
  title: string
  /** 页面图标名；对应图标组件的标识，省略时导航树不显示图标。 */
  icon?: string
  /** 页面描述；用于导航提示和 AI 理解页面功能。 */
  description?: string
  /** 页面所属层级，决定它出现在哪一层菜单及以何种请求作用域执行。 */
  scope: PageScope
  /** Vue 组件文件路径；必须位于 src/views/ 下且以 .vue 结尾，用于 Vite 动态 import。 */
  source: string
  /** 不生成菜单项；仅作内嵌组件或借用宿主身份的伴随页。 */
  hidden?: boolean
  /** 同层菜单中的分组标题；省略时直接位于该层顶级。 */
  group?: string
  /** 同层菜单排序值，越小越靠前；分组按其成员最小值排序。 */
  order?: number
  /** 页面消费的正式数据空间 ID，同时作为菜单项的蓝图场景身份。 */
  dataSpaceId?: string
  /** 菜单项导航身份；省略时与 dataSpaceId 相同。 */
  navigationId?: string
  /** 只兼容原应用、节点和场景的旧地址。须隐藏登记，仍由个人正式导航授予入口。 */
  legacyProjectId?: string
  /** 伴随页借用身份的宿主页面路径；伴随页本身必须 hidden。 */
  identityHost?: string
}>

/** 原生页面登记的协议、格式版本和页面集合，不含个人授权结果。 */
type VuePagesConfig = Readonly<{
  $schema?: string
  protocol: typeof VUE_PAGES_PROTOCOL
  schemaVersion: typeof VUE_PAGES_SCHEMA_VERSION
  pages: readonly VuePageConfigEntry[]
}>

/** Vue Page Entry 的语义模型。 */
type VuePageEntry = Readonly<Omit<VuePageConfigEntry, 'path'> & {
  /** 懒加载 Vue 组件；通过 Vite import.meta.glob 绑定，首次调用时按需加载。 */
  load: () => Promise<{ default: Component }>
}>

/** 页面元数据（不含组件引用），供菜单生成消费。 */
export type VuePageOption = Readonly<Omit<VuePageConfigEntry, 'source' | 'identityHost' | 'legacyProjectId'> & { source: string }>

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

export function parseVuePagesConfig(document: unknown): VuePagesConfig {
  const root = requireRecord(document, 'config/navigation/vue-pages.json')
  const schema = optionalString(root, '$schema', 'config/navigation/vue-pages.json')
  if (root['protocol'] !== VUE_PAGES_PROTOCOL) {
    throw new Error(`config/navigation/vue-pages.json: protocol must be "${VUE_PAGES_PROTOCOL}".`)
  }
  if (root['schemaVersion'] !== VUE_PAGES_SCHEMA_VERSION) {
    throw new Error(`config/navigation/vue-pages.json: schemaVersion must be ${String(VUE_PAGES_SCHEMA_VERSION)}.`)
  }
  const pagesValue = root['pages']
  if (!Array.isArray(pagesValue) || pagesValue.length === 0) {
    throw new Error('config/navigation/vue-pages.json: pages must be a non-empty array.')
  }
  const pages = pagesValue.map((page, index) => parseVuePage(page, `config/navigation/vue-pages.json:pages[${String(index)}]`))
  assertUniquePaths(pages)
  assertNavigationIdentities(pages)
  return {
    ...(schema === undefined ? {} : { $schema: schema }),
    protocol: VUE_PAGES_PROTOCOL,
    schemaVersion: VUE_PAGES_SCHEMA_VERSION,
    pages,
  }
}

function parseVuePage(value: unknown, path: string): VuePageConfigEntry {
  const page = requireRecord(value, path)
  const routePath = requiredString(page, 'path', path)
  if (!routePath.startsWith('/')) {
    throw new Error(`${path}.path must start with "/".`)
  }
  const source = requiredString(page, 'source', path)
  if (!source.startsWith('src/views/') || !source.endsWith('.vue')) {
    throw new Error(`${path}.source must point to a Vue file under src/views/.`)
  }
  const scope = readPageScope(requiredString(page, 'scope', path), path)
  const hidden = optionalBoolean(page, 'hidden', path)
  const group = optionalTrimmedString(page, 'group', path)
  const order = optionalInteger(page, 'order', path)
  const dataSpaceId = optionalTrimmedString(page, 'dataSpaceId', path)
  const navigationId = optionalTrimmedString(page, 'navigationId', path)
  const legacyProjectId = optionalTrimmedString(page, 'legacyProjectId', path)
  const identityHost = optionalTrimmedString(page, 'identityHost', path)
  const icon = optionalString(page, 'icon', path)
  const description = optionalString(page, 'description', path)
  if (identityHost !== undefined && hidden !== true) throw new Error(`${path}.identityHost requires hidden: true.`)
  if (navigationId !== undefined && dataSpaceId === undefined) throw new Error(`${path}.navigationId requires dataSpaceId.`)
  if (legacyProjectId !== undefined && (!/^[A-F0-9]{32}$/.test(legacyProjectId) || scope !== 'app' || hidden !== true
    || !navigationId || !dataSpaceId || identityHost !== undefined)) {
    throw new Error(`${path}.legacyProjectId requires a hidden app page with its original navigation and data space.`)
  }
  return {
    path: routePath,
    title: requiredString(page, 'title', path),
    scope,
    source,
    ...(icon === undefined ? {} : { icon }),
    ...(description === undefined ? {} : { description }),
    ...(hidden === undefined ? {} : { hidden }),
    ...(group === undefined ? {} : { group }),
    ...(order === undefined ? {} : { order }),
    ...(dataSpaceId === undefined ? {} : { dataSpaceId }),
    ...(navigationId === undefined ? {} : { navigationId }),
    ...(legacyProjectId === undefined ? {} : { legacyProjectId }),
    ...(identityHost === undefined ? {} : { identityHost }),
  }
}

function assertUniquePaths(pages: readonly VuePageConfigEntry[]): void {
  const seen = new Set<string>()
  for (const page of pages) {
    if (seen.has(page.path)) {
      throw new Error(`config/navigation/vue-pages.json: duplicated page path "${page.path}".`)
    }
    seen.add(page.path)
  }
}

function assertNavigationIdentities(pages: readonly VuePageConfigEntry[]): void {
  const menuIds = new Set<string>()
  const byPath = new Map(pages.map(page => [page.path, page]))
  for (const page of pages) {
    if (page.identityHost !== undefined) {
      const host = byPath.get(page.identityHost)
      if (!host || host.hidden === true || host.scope !== page.scope) {
        throw new Error(`config/navigation/vue-pages.json: "${page.path}" identityHost must be a visible page of the same scope.`)
      }
    }
    if (page.hidden === true || page.scope === 'public') continue
    const id = page.navigationId ?? page.dataSpaceId
    if (id === undefined) continue
    if (menuIds.has(id)) throw new Error(`config/navigation/vue-pages.json: duplicated navigation identity "${id}".`)
    menuIds.add(id)
  }
}

function requireRecord(value: unknown, path: string): Readonly<Record<string, unknown>> {
  if (isRecord(value)) return value
  throw new Error(`${path}: expected an object.`)
}


function readPageScope(value: string, path: string): PageScope {
  if (value === 'public' || value === 'platform' || value === 'enterprise' || value === 'app') return value
  throw new Error(`${path}.scope must be one of public, platform, enterprise, app.`)
}

function requiredString(
  record: Readonly<Record<string, unknown>>,
  key: string,
  path: string,
): string {
  const value = record[key]
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${path}.${key} must be a non-empty string.`)
  }
  return value.trim()
}

function optionalString(
  record: Readonly<Record<string, unknown>>,
  key: string,
  path: string,
): string | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string') {
    throw new Error(`${path}.${key} must be a string when provided.`)
  }
  const trimmed = value.trim()
  return trimmed.length === 0 ? undefined : trimmed
}

function optionalTrimmedString(
  record: Readonly<Record<string, unknown>>,
  key: string,
  path: string,
): string | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${path}.${key} must be a non-empty string when provided.`)
  }
  return value.trim()
}

function optionalInteger(
  record: Readonly<Record<string, unknown>>,
  key: string,
  path: string,
): number | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(`${path}.${key} must be an integer when provided.`)
  }
  return value
}

function optionalBoolean(
  record: Readonly<Record<string, unknown>>,
  key: string,
  path: string,
): boolean | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') {
    throw new Error(`${path}.${key} must be a boolean when provided.`)
  }
  return value
}
