/**
 * @module app:platform-adapters/resources/shared/navigation-authorization-wire
 * 职责：读取正式导航授权，保持 wire 与运行菜单投影分离。
 * 边界：校验菜单集合和节点身份，保留关系上下文，不推导个人业务权限。
 * AI用途：区分入口拒绝、响应损坏、空菜单与可供蓝图匹配的正式节点。
 * wire 键大小写敏感：NavigationUrl、conId/conid、prowid、childrowid；cfg:/vue: 协议须小写。
 */
import { BLUEPRINT_NAVIGATION_OPEN_MODES } from '@spark-appworks/spark-project-model'
import { LowcodeApiError } from '@/platform-adapters/api'
import { isRecord, requestAjaxResult, type HttpClientBase } from '@spark-appworks/spark-utils'
import { text } from '@/platform-adapters/wire-text-shared'

/** 导航目标类型；由 NavigationUrl/url 解析得出。 */
export type LowcodeNavigationTargetKind = 'cfg' | 'empty' | 'external' | 'route' | 'vue'

/** Relations 上下文；wire 字段 TextParamName、ValParamName、selectValParam 等 PascalCase。 */
export type LowcodeNavigationAuthorizationContext = Readonly<{
  /** 关系记录标识。 */
  id: string
  /** 所属导航节点标识。 */
  navigationId: string
  /** 关系标题。 */
  title: string
  /** 关联子记录标识。 */
  childRowId: string
  /** 显示文本参数名。 */
  textParameterName: string
  /** 选中值参数名。 */
  valueParameterName: string
  /** 关联工作流标识。 */
  workflowId: string
  /** 流程状态，无有效数值时为空。 */
  flowState: number | null
  /** 选中值来源字段。 */
  valueField: string
  /** 显示文本来源字段。 */
  textField: string
  /** 标题位置，归一为小写。 */
  titlePlacement: string
}>

/** 导航授权树节点；cfg/route/vue 目标携带 formKey（conId/conid）。 */
export type LowcodeNavigationAuthorizationItem = Readonly<{
  /** 授权树内全局唯一的节点标识。 */
  id: string
  /** 正式 pid。null 表示顶层，缺省时只采信实际嵌套，不按上下栏顺序推断。 */
  parentNodeId?: string | null
  /** 本次查询返回的节点交付状态，缺省时仍须核已保存蓝图。 */
  deliveryStatus?: string
  /** 树形菜单 NavigationType 对应的正式打开方式。数据库空值表示未配置。 */
  openMode?: typeof BLUEPRINT_NAVIGATION_OPEN_MODES[number]
  /** 服务返回的导航目标。 */
  target: string
  /** 按目标协议判定的资源种类。 */
  targetKind: LowcodeNavigationTargetKind
  /** 内部目标关联的表单键。 */
  formKey: string | null
  /** 当前节点下的授权子项。 */
  children: readonly LowcodeNavigationAuthorizationItem[]
}>

/** 导航授权完整证据：菜单树 + Relations 上下文列表。 */
export type LowcodeNavigationAuthorizationEvidence = Readonly<{
  /** 顶部和左侧菜单合并后的授权树。 */
  items: readonly LowcodeNavigationAuthorizationItem[]
  /** 带有导航节点和子记录标识的关联上下文。 */
  contexts: readonly LowcodeNavigationAuthorizationContext[]
}>

function record(value: unknown, context: string): Record<string, unknown> {
  if (isRecord(value)) return value
  throw new LowcodeApiError(0, `${context} 不是对象`)
}

function rows(value: unknown, context: string): readonly unknown[] {
  if (value === undefined || value === null) return []
  if (Array.isArray(value)) return value
  throw new LowcodeApiError(0, `${context} 不是数组`)
}

function targetKind(value: string): LowcodeNavigationTargetKind {
  if (!value) return 'empty'
  if (value.startsWith('cfg:')) return 'cfg'
  if (value.startsWith('vue:')) return 'vue'
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(value)) return 'external'
  return 'route'
}

function target(value: unknown): string {
  const normalized = text(value)
  if (!normalized) return ''
  if (/^cfg:/i.test(normalized) && !normalized.startsWith('cfg:')) {
    throw new LowcodeApiError(0, '配置页资源协议必须精确使用小写 cfg:')
  }
  if (/^vue:/i.test(normalized) && !normalized.startsWith('vue:')) {
    throw new LowcodeApiError(0, 'Vue 导航资源协议必须精确使用小写 vue:')
  }
  if (normalized.startsWith('cfg:') || normalized.startsWith('vue:')) {
    const resource = normalized.slice(4).replace(/[?#].*$/, '')
    if (!resource || resource.includes('\\') || resource.includes('//')) {
      throw new LowcodeApiError(0, `导航资源目标无效：${normalized}`)
    }
    if (normalized.startsWith('vue:') && resource.endsWith('.vue')) {
      throw new LowcodeApiError(0, `Vue 导航资源目标无效：${normalized}`)
    }
  }
  return normalized
}

function identity(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new LowcodeApiError(0, `运行导航授权项 ${field} 必须为非空文本`)
  return value.trim()
}

/** 同一授权响应的两种字段拼写只能表达一个目标，不能按非空顺序覆盖冲突。 */
function menuValue(raw: Record<string, unknown>, first: string, second: string): string {
  const values = [raw[first], raw[second]].filter(value => value !== null && value !== undefined)
  if (values.some(value => typeof value !== 'string')) throw new LowcodeApiError(0, `导航授权项 ${first} 类型错误`)
  const normalized = values.map(value => text(value))
  if (new Set(normalized).size > 1) throw new LowcodeApiError(0, `导航授权项 ${first} 与 ${second} 冲突`)
  return normalized[0] ?? ''
}

/** 顶栏允许显式顶层或指定导航根。平铺左栏不提供父键，嵌套项必须与所在节点一致。 */
type MenuPosition = Readonly<{kind:'top'; rootId:string} | {kind:'flat'} | {kind:'child'; parentId:string}>

function authorizationItem(value: unknown, projectId: string, position: MenuPosition): LowcodeNavigationAuthorizationItem {
  const raw = record(value, '运行导航授权项')
  const id = identity(raw['id'], 'id')
  if (Object.hasOwn(raw, 'SysId') && identity(raw['SysId'], 'SysId') !== projectId) {
    throw new LowcodeApiError(0, '运行导航授权项所属应用与请求目标不一致')
  }
  const parentNodeId = !Object.hasOwn(raw, 'pid') ? undefined : raw['pid'] === null ? null : identity(raw['pid'], 'pid')
  if (parentNodeId !== undefined && (
    (position.kind === 'child' && parentNodeId !== position.parentId)
    || (position.kind === 'top' && parentNodeId !== null && parentNodeId !== position.rootId))) {
    throw new LowcodeApiError(0, '运行导航授权项父键与所在菜单不一致')
  }
  const status = raw['status']
  if (status !== undefined && status !== null && typeof status !== 'string') throw new LowcodeApiError(0, '运行导航授权项状态必须为文本')
  const deliveryStatus = status?.trim()
  const modeCode = raw['NavigationType']
  const openMode = typeof modeCode === 'number' ? BLUEPRINT_NAVIGATION_OPEN_MODES[modeCode] : undefined
  if (modeCode !== null && modeCode !== undefined && openMode === undefined) throw new LowcodeApiError(0, '运行导航授权项 NavigationType 不是登记的整数')
  const normalizedTarget = target(menuValue(raw, 'NavigationUrl', 'url'))
  const kind = targetKind(normalizedTarget)
  return {
    id,
    ...(parentNodeId === undefined ? {} : {parentNodeId}),
    ...(deliveryStatus ? {deliveryStatus} : {}),
    ...(openMode === undefined ? {} : {openMode}),
    target: normalizedTarget,
    targetKind: kind,
    formKey: kind === 'cfg' || kind === 'route' || kind === 'vue'
      ? menuValue(raw, 'conId', 'conid') || null
      : null,
    children: rows(raw['items'], '运行导航授权项 items').map(child => authorizationItem(child, projectId, {kind:'child', parentId:id})),
  }
}

function authorizationContext(value: unknown): LowcodeNavigationAuthorizationContext | null {
  const raw = record(value, '运行导航授权 Relations 项')
  const navigationId = text(raw['prowid'])
  const childRowId = text(raw['childrowid'])
  if (!navigationId || !childRowId) return null
  const rawFlowState = raw['flowstate']
  const flowState = typeof rawFlowState === 'number' || (typeof rawFlowState === 'string' && rawFlowState.trim() !== '')
    ? Number(rawFlowState) : null
  return {
    id: text(raw['rowid']),
    navigationId,
    title: text(raw['title']),
    childRowId,
    textParameterName: text(raw['TextParamName']),
    valueParameterName: text(raw['ValParamName']),
    workflowId: text(raw['wfid']),
    flowState: flowState !== null && Number.isFinite(flowState) ? flowState : null,
    valueField: text(raw['selectValParam']),
    textField: text(raw['selectTextParam']),
    titlePlacement: text(raw['titleLocation']).toLowerCase(),
  }
}

function assertMenuTree(items: readonly LowcodeNavigationAuthorizationItem[]): void {
  const parents = new Map<string, string | undefined>()
  function collect(nodes: readonly LowcodeNavigationAuthorizationItem[], enclosingId?: string): void {
    for (const item of nodes) {
      if (parents.has(item.id)) throw new LowcodeApiError(0, `运行导航授权项 id 重复：${item.id}`)
      parents.set(item.id, item.parentNodeId === null ? undefined : item.parentNodeId ?? enclosingId)
      collect(item.children, item.id)
    }
  }
  collect(items)
  const checked = new Set<string>()
  for (const start of parents.keys()) {
    if (checked.has(start)) continue
    const branch = new Set<string>()
    let id: string | undefined = start
    while (id !== undefined && parents.has(id) && !checked.has(id)) {
      if (branch.has(id)) throw new LowcodeApiError(0, '运行导航授权项父键形成循环')
      branch.add(id)
      id = parents.get(id)
    }
    for (const key of branch) checked.add(key)
  }
}

/**
 * 归一化运行导航授权响应；合并 TopMenus 与 LeftMenus，校验 id 全局唯一。
 * 配置页与 Vue 资源须分别精确使用小写 cfg:/vue: 前缀，否则抛错。
 */
function normalizeLowcodeNavigationAuthorization(value: unknown, projectId: string, rootId: string): LowcodeNavigationAuthorizationEvidence {
  const payload = record(value, '运行导航授权 Result')
  if (!Array.isArray(payload['TopMenus']) && !Array.isArray(payload['LeftMenus'])) {
    throw new LowcodeApiError(0, '运行导航授权缺少 TopMenus 或 LeftMenus 菜单集合')
  }
  const items = [
    ...rows(payload['TopMenus'], '运行导航授权 TopMenus').map(item => authorizationItem(item, projectId, {kind:'top', rootId})),
    ...rows(payload['LeftMenus'], '运行导航授权 LeftMenus').map(item => authorizationItem(item, projectId, {kind:'flat'})),
  ]
  assertMenuTree(items)
  const contexts = rows(payload['Relations'], '运行导航授权 Relations')
    .map(authorizationContext)
    .filter((item): item is LowcodeNavigationAuthorizationContext => item !== null)
  return { items, contexts }
}

/** Bind the existing host HTTP client; the owning DataView fences both sides of the request. */
export function createNavigationAuthorizationReader(http: HttpClientBase) {
  return {
    /** 服务按发起节点返回当前人可用的子功能。逐键核对，缺项不授权。 */
    async readChildGrant(parentId: string, childId: string): Promise<boolean> {
      if (![parentId, childId].every(id => id.trim().length > 0 && id.trim() === id && id !== '.' && id !== '..' && !/[\\/?#]/u.test(id))
        || parentId === childId) throw Error('子功能授权缺少独立的父子节点')
      const result = await requestAjaxResult(http, {
        url: `/api/Function/GetNavChildPermissions/${encodeURIComponent(parentId)}`, method: 'GET', cache: false,
      }, {errorType: LowcodeApiError, preserveHttpError: true})
      const items = record(result, '子功能授权')['childFun']
      if (!Array.isArray(items)) throw Error('子功能授权缺少 childFun')
      const grants = new Map<string, boolean>()
      for (const item of items) {
        const row = record(item, '子功能授权项')
        const id = row['id'], granted = row['granted']
        if (typeof id !== 'string' || id.length === 0 || id !== id.trim() || id === parentId || grants.has(id)
          || typeof granted !== 'boolean') throw Error('子功能授权项缺键、重复或缺少明确裁决')
        grants.set(id, granted)
      }
      return grants.get(childId) === true
    },

    /** 按当前用户与执行域读取正式入口授权。 */
    async readNavigationAuthorization(projectId: string, beginNodeId: string): Promise<LowcodeNavigationAuthorizationEvidence> {
      const normalizedProjectId = projectId.trim()
      const normalizedBeginNodeId = beginNodeId.trim()
      if (!normalizedProjectId || !normalizedBeginNodeId) {
        throw new Error('projectId 和 beginNodeId 不能为空')
      }
      const projectPath = encodeURIComponent(normalizedProjectId)
      const rootPath = encodeURIComponent(normalizedBeginNodeId)
      let authorization: unknown
      try {
        authorization = await requestAjaxResult(http, {
          url: `/api/FormDesign/GetNavigationMenus/${projectPath}/${rootPath}`,
          method: 'GET', cache: false,
        }, {errorType: LowcodeApiError, preserveHttpError: true})
      } catch (cause) {
        if ((cause instanceof LowcodeApiError && cause.code === 403) || (isRecord(cause) && cause['status'] === 403)) {
          throw Object.assign(new Error('当前应用的正式导航入口不可用', {cause}), {deniedNavigationProjectId: normalizedProjectId})
        }
        throw cause
      }
      return normalizeLowcodeNavigationAuthorization(authorization, normalizedProjectId, normalizedBeginNodeId)
    },
  }
}
