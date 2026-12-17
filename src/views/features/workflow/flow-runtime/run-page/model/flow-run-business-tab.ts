/**
 * @module app:views/features/workflow/flow-runtime/run-page/model/flow-run-business-tab
 * 职责：办理页业务页签路由解析与业务组件暴露注册。
 */
import type {RouteLocationResolved} from 'vue-router'
import type {FlowRunPreparedPage} from '@/platform-adapters/resources/system/workflow/manage'

type FlowFormHost = Pick<FlowRunPreparedPage, 'flowModelId' | 'flowObjectId' | 'stepId' | 'busRowId'>

/** 业务 rowid 可单独寻址。宿主身份在解码后比对，包含 Vue 属性短横线拼法和设计表单的 formkey。 */
export function conflictsWithFlowHost(query: Readonly<Record<string, unknown>>, host: Readonly<Record<string, unknown>>): boolean {
  const reserved = new Map(Object.entries(host).map(([key, value]) => [key.toLowerCase(), value]))
  reserved.set('formkey', host['workFormId'])
  reserved.set('formid', host['workFormId'])
  reserved.set('wfid', host['flowobjid'])
  return Object.entries(query).some(([key, value]) => {
    const name = key.replaceAll('-', '').toLowerCase()
    return reserved.has(name) && reserved.get(name) !== value
  })
}

export type FlowRunBusinessTab = Readonly<{
  tabKey: string
  cacheKey: string
  label: string
  sourcePath: string
  routePath: string
  routeFound: boolean
  hostProps: Readonly<Record<string, string>>
  routeLocation: RouteLocationResolved | null
  routeError: string
}>

export type FlowRunBusinessTabSeed = Readonly<{
  tabKey: string
  label: string
  sourcePath: string
  queryString: string
}>

function normalizeText(value: unknown): string {
  return String(value ?? '').trim()
}

function normalizeRoutePath(sourcePath: string): string {
  const text = normalizeText(sourcePath)
  if (!text) return ''
  if (text.startsWith('/')) return text.replace(/\/+$/, '') || '/'
  const stripped = text.replace(/^\.\//, '').replace(/^src\/views/, '')
  const withSlash = stripped.startsWith('/') ? stripped : `/${stripped.replace(/^views\//, '')}`
  return withSlash.replace(/\.vue$/i, '').replace(/\\/g, '/')
}

// 业务表单按单值接收参数。重复键在解码后判定，不能用排列顺序决定办理对象。
function parseQueryString(queryString: string): Record<string, string> | null {
  const values = new Map<string, string>()
  for (const [key, value] of new URLSearchParams(normalizeText(queryString))) {
    if (values.has(key)) return null
    values.set(key, value)
  }
  return Object.fromEntries(values)
}

export function createFlowBusinessTabBuilder(getRegisteredRoutePaths: () => ReadonlySet<string>) {
  return (seed: FlowRunBusinessTabSeed, router: {resolve: (to: {path: string; query?: Record<string, string>}) => RouteLocationResolved}, source: FlowFormHost): FlowRunBusinessTab => {
    const sourcePath = normalizeText(seed.sourcePath)
    const routePath = normalizeRoutePath(sourcePath)
    const registered = Boolean(routePath && getRegisteredRoutePaths().has(routePath))
    const query = parseQueryString(seed.queryString)
    const hostProps = {flowid: source.flowModelId, flowobjid: source.flowObjectId, stepid: source.stepId,
      workFormId: seed.tabKey, pageParam: seed.queryString, busRowid: source.busRowId}
    const routeError = !registered ? `${sourcePath || '（空）'} 未在当前应用注册`
      : query === null ? '业务表单参数重复，请核对表单配置'
        : conflictsWithFlowHost(query, hostProps) ? '业务表单参数与流程宿主不符' : ''
    const routeFound = !routeError
    const routeLocation = routeFound && query ? router.resolve({path: routePath, query}) : null
    return {
      tabKey: seed.tabKey,
      cacheKey: `${seed.tabKey}:${routePath || sourcePath}?${seed.queryString}`,
      label: seed.label,
      sourcePath,
      routePath,
      routeFound,
      hostProps,
      routeLocation,
      routeError,
    }
  }
}

export type FlowRunBusinessPageExpose = Readonly<{
  flowSubmit?: () => boolean | void | string | Promise<boolean | void | string>
  flowSubmitEnd?: (payload: unknown) => boolean | void | string | Promise<boolean | void | string>
  flowSubmitFailed?: (payload: unknown) => void
  flowSubmitSucceeded?: (payload: unknown) => void | Promise<void>
}>

export function createFlowBusinessPageRegistry<T extends FlowRunBusinessPageExpose = FlowRunBusinessPageExpose>() {
  const instances = new Map<string, T | null>()
  return {
    get: (key: string) => instances.get(key) ?? null,
    set: (key: string, instance: T | null) => (instance ? instances.set(key, instance) : instances.delete(key)),
    clear: () => instances.clear(),
  }
}
