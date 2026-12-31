/**
 * @module app:platform-adapters/resources/shared/navigation-authorization-resource
 * 职责：将目标应用和导航根的授权响应装入一次性只读 DataView。
 * 边界：请求前后核对调用方与执行域，读取后销毁实例，不授予业务数据权限。
 * AI用途：核查授权查询的执行身份、响应可读性与切域失效。
 */
import {DataSet, DataViewLocalQuery, type DataView, type QueryParams} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {BLUEPRINT_NAVIGATION_OPEN_MODES} from '@spark-appworks/spark-project-model'
import {lowcodeApi, lowcodeHttp} from '@/platform-adapters/lowcode-http'
import {createNavigationAuthorizationReader, type LowcodeNavigationAuthorizationContext,
  type LowcodeNavigationAuthorizationEvidence, type LowcodeNavigationAuthorizationItem} from './navigation-authorization-wire'

/** 宿主绑定的正式菜单读取器，供授权视图查询执行器调用。 */
type NavigationAuthorizationReader = ReturnType<typeof createNavigationAuthorizationReader>

let navigationAuthorizationReader: NavigationAuthorizationReader | undefined

function readNavigationAuthorization(
  ...args: Parameters<NavigationAuthorizationReader['readNavigationAuthorization']>
): ReturnType<NavigationAuthorizationReader['readNavigationAuthorization']> {
  navigationAuthorizationReader ??= createNavigationAuthorizationReader(lowcodeHttp)
  return navigationAuthorizationReader.readNavigationAuthorization(...args)
}

/** 正式菜单授权的唯一 wire 读取器；首次读取时才绑定当前 HTTP，避免模块加载碰到尚未就绪的测试替身。 */
export const lowcodeNavigationAuthorization = {readNavigationAuthorization}

const TABLE_NAME = 'NavigationAuthorization'
const COLUMNS = ['id', 'payload']

type ChildGrant = Readonly<{parentId: string; childId: string}>
type AuthorizationResourceIdentity = Readonly<{child?: ChildGrant; applicationId: string; navigationRootId: string; resourceId: string;
  executionToken: string; executionApplicationId: string; executionRootId: string; assertCallerCurrent: () => void}>
type QueryResult = Awaited<ReturnType<Parameters<DataView['bindQueryExecutor']>[0]['executeQuery']>>

/** Read the official menu authorization control-plane response through a read-only semantic DataView. */
export async function readNavigationAuthorizationDataView(input: Readonly<{
  applicationId: string
  navigationRootId: string
  assertCurrent: () => void
}>): Promise<LowcodeNavigationAuthorizationEvidence> {
  return parseEvidence(await readPayload(captureIdentity(input)))
}

/** 以当前执行应用和已确认的原菜单节点查询子功能，不能借目标应用头查询。 */
export async function readNavigationChildGrant(input: ChildGrant & Readonly<{
  applicationId: string
  assertCurrent: () => void
}>): Promise<boolean> {
  input.assertCurrent()
  const active = lowcodeApi.application.get()
  if (!active?.navigationRootId || active.application.id !== input.applicationId
    || lowcodeApi.readRequestScope().headers['X-AppId'] !== input.applicationId) throw Error('子功能执行应用不匹配')
  const identity = captureIdentity({...input, navigationRootId:active.navigationRootId})
  const child = {parentId:input.parentId, childId:input.childId}
  const resourceId = JSON.stringify([identity.resourceId,child.parentId,child.childId])
  const payload = await readPayload({...identity, child, resourceId})
  if (payload !== 'true' && payload !== 'false') throw Error('子功能授权响应损坏')
  return payload === 'true'
}

async function readPayload(identity: AuthorizationResourceIdentity): Promise<string> {
  const dataSet = createAuthorizationDataSet(identity)
  try {
    const view = dataSet.getView(TABLE_NAME, 'default')
    if (!view) throw new Error('NAVIGATION_AUTHORIZATION_VIEW_MISSING: 授权 DataView 未登记')
    try {
      await view.refresh()
    } finally {
      assertExecutionCurrent(identity)
    }
    assertIdentity(identity, view)
    if (view.loadingError) throw view.loadingError
    const row = view.rows.find(candidate => candidate['id'] === identity.resourceId)
    if (!row || typeof row['payload'] !== 'string') throw new Error('NAVIGATION_AUTHORIZATION_RESULT_MISSING: 授权响应不可读')
    if (view.fieldAccess(row, 'payload').read !== 'visible') throw new Error('NAVIGATION_AUTHORIZATION_RESULT_HIDDEN: 授权响应不可读')
    return row['payload']
  } finally {dataSet.destroy()}
}

function captureIdentity(input: Readonly<{applicationId: string; navigationRootId: string; assertCurrent: () => void}>): AuthorizationResourceIdentity {
  input.assertCurrent()
  const applicationId = input.applicationId.trim()
  const navigationRootId = input.navigationRootId.trim()
  if (!applicationId || !navigationRootId) throw new Error('NAVIGATION_AUTHORIZATION_IDENTITY_REQUIRED: 授权应用和导航根不能为空')
  const scope = lowcodeApi.readRequestScope()
  const active = lowcodeApi.application.get()
  const resourceId = `navigation-authorization:${applicationId}:${navigationRootId}`
  const executionApplicationId = active?.application.id
  if (!executionApplicationId || !active.navigationRootId) {
    throw new Error('NAVIGATION_AUTHORIZATION_SCOPE_REQUIRED: 缺少有效执行应用上下文')
  }
  input.assertCurrent()
  return {applicationId, navigationRootId, resourceId, executionToken: scope.token,
    executionApplicationId, executionRootId: active.navigationRootId, assertCallerCurrent: input.assertCurrent}
}

function createAuthorizationDataSet(identity: AuthorizationResourceIdentity): DataSet {
  const dataSet = DataSet.fromJson({scenarioId: identity.navigationRootId, dataSetName: '正式菜单授权响应', tables: {
    [TABLE_NAME]: {resourceType: 'navigation-authorization', resourceId: identity.resourceId,
      columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'payload', type: 'string'},
      ],
      views: {default: {autoLoad: false, queryConfig: {allPages: true, maxRows: 1}}}},
  }})
  const view = dataSet.getView(TABLE_NAME, 'default')
  if (!view) {dataSet.destroy(); throw new Error('NAVIGATION_AUTHORIZATION_VIEW_MISSING: 授权 DataView 未登记')}
  view.bindQueryExecutor({executeQuery: async (currentView, params) => query(identity, currentView, params)},
    {resource: {resourceType: 'navigation-authorization', resourceId: identity.resourceId}})
  return dataSet
}

/** 旧范围的拒绝和读取失败不能触发当前应用的入口恢复。 */
function assertExecutionCurrent(identity: AuthorizationResourceIdentity): void {
  identity.assertCallerCurrent()
  const current = lowcodeApi.readRequestScope()
  const active = lowcodeApi.application.get()
  if (current.token !== identity.executionToken || active?.application.id !== identity.executionApplicationId
    || active.navigationRootId !== identity.executionRootId) {
    throw new Error('NAVIGATION_AUTHORIZATION_SCOPE_STALE: 菜单授权读取期间应用身份已变化')
  }
}

async function query(
  identity: AuthorizationResourceIdentity,
  view: DataView,
  params: QueryParams,
): Promise<QueryResult> {
  assertIdentity(identity, view)
  assertExecutionCurrent(identity)
  const evidence = identity.child
    ? await createNavigationAuthorizationReader(lowcodeHttp).readChildGrant(identity.child.parentId, identity.child.childId)
    : await lowcodeNavigationAuthorization.readNavigationAuthorization(identity.applicationId, identity.navigationRootId)
  assertExecutionCurrent(identity)
  const payload = JSON.stringify(evidence)
  const selected = DataViewLocalQuery.select({rows: [{id: identity.resourceId, payload}],
    fields: new Set(COLUMNS), primaryKeys: ['id'], params})
  const rowKey = (row: Readonly<Record<string, unknown>>) => row['id']
  const canRead = (key: unknown, field: string): boolean => selected.rows.some(row => rowKey(row) === key) && selected.output.has(field)
  assertIdentity(identity, view)
  return {rows: selected.rows, total: selected.total, rowKey,
    assertIdentity: resource => {
      assertIdentity(identity, view)
      if (resource.scenarioId !== identity.navigationRootId || resource.metaName !== TABLE_NAME
        || resource.resource?.resourceType !== 'navigation-authorization'
        || resource.resource.resourceId !== identity.resourceId) {
        throw new Error('NAVIGATION_AUTHORIZATION_IDENTITY_MISMATCH: 授权 DataView 资源身份变化')
      }
    },
    fieldAccess: (key, field) => {
      const visible = canRead(key, field)
      return {read: visible ? 'visible' : 'invisible', write: 'denied', component: visible ? 'readonly' : 'hidden',
        required: false, writeMode: 'readonly'}
    },
    readFieldAccess: (row, field) => selected.rows.includes(row) && selected.output.has(field) ? 'visible' : 'invisible',
    addActionState: () => 'hidden', editActionState: () => 'hidden', deleteActionState: () => 'hidden',
    createChildActionState: () => 'hidden', viewActionState: key => selected.rows.some(row => rowKey(row) === key) ? 'enabled' : 'hidden'}
}

function assertIdentity(identity: AuthorizationResourceIdentity, view: DataView): void {
  if (view.destroyed || view.dataSet?.destroyed !== false || view.dataSet.scenarioId !== identity.navigationRootId
    || view.tableName !== TABLE_NAME || view.dataTable?.resourceType !== 'navigation-authorization'
    || view.dataTable.resourceId !== identity.resourceId || view.dataTable.modelBinding !== undefined) {
    throw new Error('NAVIGATION_AUTHORIZATION_IDENTITY_MISMATCH: 授权 DataView 身份已变化')
  }
}

function parseEvidence(payload: string): LowcodeNavigationAuthorizationEvidence {
  let value: unknown
  try {value = JSON.parse(payload)} catch {throw new Error('NAVIGATION_AUTHORIZATION_RESULT_INVALID: 授权响应不是有效 JSON')}
  if (!isAuthorizationEvidence(value)) {
    throw new Error('NAVIGATION_AUTHORIZATION_RESULT_INVALID: 授权响应结构无效')
  }
  return value
}

function isAuthorizationEvidence(value: unknown): value is LowcodeNavigationAuthorizationEvidence {
  return isRecord(value) && Array.isArray(value['items']) && value['items'].every(item => isAuthorizationItem(item, undefined))
    && Array.isArray(value['contexts']) && value['contexts'].every(isAuthorizationContext)
}

function isAuthorizationItem(value: unknown, enclosingId: string | undefined): value is LowcodeNavigationAuthorizationItem {
  if (!isRecord(value)) return false
  const id = value['id'], parent = value['parentNodeId']
  if (typeof id !== 'string' || !id.trim()) return false
  if (parent !== undefined) {
    if (parent !== null && (typeof parent !== 'string' || !parent.trim())) return false
    if (enclosingId !== undefined && parent !== enclosingId) return false
  }
  const kind = value['targetKind']
  return typeof value['target'] === 'string'
    && (value['openMode'] === undefined || BLUEPRINT_NAVIGATION_OPEN_MODES.some(mode => value['openMode'] === mode))
    && (value['deliveryStatus'] === undefined || typeof value['deliveryStatus'] === 'string')
    && (kind === 'cfg' || kind === 'empty' || kind === 'external' || kind === 'route' || kind === 'vue')
    && (value['formKey'] === null || typeof value['formKey'] === 'string')
    && Array.isArray(value['children']) && value['children'].every(child => isAuthorizationItem(child, id))
}

function isAuthorizationContext(value: unknown): value is LowcodeNavigationAuthorizationContext {
  if (!isRecord(value)) return false
  return typeof value['id'] === 'string' && typeof value['navigationId'] === 'string'
    && typeof value['title'] === 'string' && typeof value['childRowId'] === 'string'
    && typeof value['textParameterName'] === 'string' && typeof value['valueParameterName'] === 'string'
    && typeof value['workflowId'] === 'string'
    && (value['flowState'] === null || typeof value['flowState'] === 'number' && Number.isFinite(value['flowState']))
    && typeof value['valueField'] === 'string' && typeof value['textField'] === 'string'
    && typeof value['titlePlacement'] === 'string'
}
