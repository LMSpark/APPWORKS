/**
 * @module app:registries/vue-pages-config
 * 职责：为运行入口和组件消费者检查解析同一原生页面登记。
 * 边界：只校验登记文档，不加载组件或判定当前人权限。
 * AI用途：核对多入口、隐藏页面、宿主及导航身份约束。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import registrySchema from '../../config/schemas/vue-pages.schema.json'

/** 导航、组件映射和构建清单共享静态路径，调用参数不参与登记。 */
const staticRoute = new RegExp(registrySchema.properties.pages.items.properties.path.pattern)

const VUE_PAGES_PROTOCOL = 'spark-appworks.vue-pages'
const VUE_PAGES_SCHEMA_VERSION = 1

/** 页面层级：public 登录前；platform 平台管理；enterprise 未进入应用时的企业菜单；app 当前应用的“应用设计”。 */
export type PageScope = 'public' | 'platform' | 'enterprise' | 'app'

/** 系统 Vue 页的静态登记，声明路由、适用范围和组件来源，可关联导航节点、数据空间及身份宿主。 */
export type VuePageConfigEntry = Readonly<{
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
  /** 校验页面登记文件结构的模式引用。 */
  $schema?: string
  /** 解析系统页面登记所遵循的协议。 */
  protocol: typeof VUE_PAGES_PROTOCOL
  /** 选择登记文件结构的版本。 */
  schemaVersion: typeof VUE_PAGES_SCHEMA_VERSION
  /** 由宿主投影为系统入口的页面声明集合。 */
  pages: readonly VuePageConfigEntry[]
}>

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
  if (!staticRoute.test(routePath)) {
    throw new Error(`${path}.path must be a static route without parameters, empty or relative segments: ${routePath}`)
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
    // 与运行时作用域索引同键，仅比较时折叠大小写，保留正式路径。
    const key = page.path.toLowerCase()
    if (seen.has(key)) {
      throw new Error(`config/navigation/vue-pages.json: duplicated page path "${page.path}".`)
    }
    seen.add(key)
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
