/**
 * @module app:views/features/workflow/flow-runtime/run-page/model/flow-run-business-tab
 * 职责：办理页业务页签路由解析与业务组件暴露注册。
 * 边界：表单路径须已登记，单值参数不能覆盖宿主提供的办理身份。
 * AI用途：排查未登记路径、重复参数和宿主身份冲突。
 */
import type {RouteLocationResolved} from 'vue-router'
import type {FlowRunPreparedPage} from '@/platform-adapters/resources/system/workflow/manage'

/** 从本次办理准备结果提取流程模型、实例、步骤和业务行身份。 */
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

/** 记录表单解析结果及宿主参数，路由不可用时保留错误供办理页展示。 */
export type FlowRunBusinessTab = Readonly<{
  /** 定位本次打开的业务表单标签。 */
  tabKey: string
  /** 区分不同流程表单缓存实例的键。 */
  cacheKey: string
  /** 面向用户展示的字段或业务对象名称。 */
  label: string
  /** 业务表单登记的原始地址。 */
  sourcePath: string
  /** 解析后进入目标表单的路由路径。 */
  routePath: string
  /** 标记当前表单地址是否匹配已登记路由。 */
  routeFound: boolean
  /** 交给业务表单的宿主输入。 */
  hostProps: Readonly<Record<string, string>>
  /** 本次表单实际解析得到的路由位置。 */
  routeLocation: RouteLocationResolved | null
  /** 无法定位或装载表单时的原因。 */
  routeError: string
}>

/** 解析前的工作表单标识、标题、来源路径和原始参数，须先核验登记与参数。 */
export type FlowRunBusinessTabSeed = Readonly<{
  /** 定位本次打开的业务表单标签。 */
  tabKey: string
  /** 面向用户展示的字段或业务对象名称。 */
  label: string
  /** 业务表单登记的原始地址。 */
  sourcePath: string
  /** 打开目标表单所需的查询参数文本。 */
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

/** 挂载表单向办理宿主提供的提交检查、前置保存核验及审批结果回调。 */
export type FlowRunBusinessPageExpose = Readonly<{
  /** 要求当前业务表单提交办理输入。 */
  flowSubmit?: () => boolean | void | string | Promise<boolean | void | string>
  /** 由挂载的表单声明。为真时，前置保存必须返回原次保存的同步核验函数。 */
  flowSaveRequired?: boolean
  /** 在本次办理结束时清理提交状态。 */
  flowSubmitEnd?: (payload: unknown) => FormPreparation | Promise<FormPreparation>
  /** 向原业务表单报告提交失败。 */
  flowSubmitFailed?: (payload: unknown) => void | Promise<void>
  /** 在办理提交确认后通知原业务表单。 */
  flowSubmitSucceeded?: (payload: unknown) => void | Promise<void>
}>

/** 每次挂载独立登记。即使复用同一个 exposed 对象，旧办理也不能接收新一轮的回调。 */
function registerBusinessPage(instance: FlowRunBusinessPageExpose) {
  const {flowSubmit, flowSubmitEnd, flowSubmitFailed, flowSubmitSucceeded, flowSaveRequired} = instance
  const invalid = [flowSubmit, flowSubmitEnd, flowSubmitFailed, flowSubmitSucceeded]
    .some(callback => callback !== undefined && typeof callback !== 'function')
  const page: FlowRunBusinessPageExpose = Object.freeze({
    ...(flowSaveRequired !== undefined && {flowSaveRequired}),
    ...(typeof flowSubmit === 'function' && {flowSubmit: flowSubmit.bind(instance)}),
    ...(typeof flowSubmitEnd === 'function' && {flowSubmitEnd: flowSubmitEnd.bind(instance)}),
    ...(typeof flowSubmitFailed === 'function' && {flowSubmitFailed: flowSubmitFailed.bind(instance)}),
    ...(typeof flowSubmitSucceeded === 'function' && {flowSubmitSucceeded: flowSubmitSucceeded.bind(instance)}),
  })
  return () => {
    if (flowSaveRequired !== instance.flowSaveRequired || (flowSaveRequired !== undefined && typeof flowSaveRequired !== 'boolean'))
      throw Error('表单保存要求无效或已变化，请重新加载后办理')
    if (invalid || flowSubmit !== instance.flowSubmit || flowSubmitEnd !== instance.flowSubmitEnd ||
      flowSubmitFailed !== instance.flowSubmitFailed || flowSubmitSucceeded !== instance.flowSubmitSucceeded) {
      throw Error('业务表单回调无效或已变化，请重新加载后办理')
    }
    return page
  }
}

/** 装载开始时占用页签。只有该次装载能登记或释放回调，关闭宿主后迟到的子页不能重新登记。 */
export function createFlowBusinessPageRegistry() {
  const instances = new Map<string, {read?: () => FlowRunBusinessPageExpose}>()
  return {
    get: (key: string) => instances.get(key)?.read?.() ?? null,
    begin(key: string) {
      const entry: {read?: () => FlowRunBusinessPageExpose} = {}
      instances.set(key, entry)
      const current = () => instances.get(key) === entry
      return {
        current,
        mount(instance: FlowRunBusinessPageExpose) {
          if (current()) entry.read = registerBusinessPage(instance)
        },
        release() {
          if (current()) instances.delete(key)
        },
      }
    },
    clear: () => instances.clear(),
  }
}

/** 只有表单能沿自己的 DataView 核原对象、已确认的变更及必要回读。核验只读且可重复，不能再次保存。 */
type FormPreparation = boolean | void | string | (() => boolean)