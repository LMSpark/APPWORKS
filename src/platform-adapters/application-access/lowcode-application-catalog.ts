/**
 * @module app:lowcode/application-access/lowcode-application-catalog
 * 职责：沿正式应用目录查找应用及其唯一项目导航根。
 * 边界：目录发现不授予页面或行权限，根节点不唯一时不能任选一项。
 * AI用途：排查应用选择与导航根标识不一致的原因。
 */
import type {LowcodeApplication} from '@/platform-adapters/api'
import {DataViewFilter, type DataRow, type DataSet, type DataView} from '@spark-appworks/spark-data'
import {captureAuthenticatedScope, getFormalModelView, loadCatalogDataSet} from '../data-space/catalog-dataview'

const APPLICATION_CATALOG_SCENARIO = 'projectBlueprint'
const NAVIGATION_ROOT_SCENARIO = 'projectBlueprint'
const APPLICATION_MODEL = 'Base_AppSystemList'
const APPLICATION_VIEW = 'catalogApps'
const APPLICATION_BY_ID_VIEW = 'catalogAppById'
const NAVIGATION_MODEL = 'Base_NavigationInfo'
const NAVIGATION_ROOT_VIEW = 'navigationRoot'
const APPLICATION_ID_FIELD = 'rowid'
/** 正式应用系统状态字典中的停用值。 */
export const STOPPED_APPLICATION_STATUS = '6'

/** 默认项目设置与登录落点共同核对正式目录的系统状态。 */
export function getDefaultApplicationStatusIssue(application: Pick<LowcodeApplication, 'appType'>) {
  if (!application.appType) return {setting: '无法确认目标应用的系统状态', landing: '企业默认应用的系统状态不可读取'}
  if (application.appType === STOPPED_APPLICATION_STATUS) {
    return {setting: '停用的应用不能设为企业默认项目', landing: '企业默认应用已停用'}
  }
  return undefined
}

/** Read the unique visible root through the catalog scenario's formal DataView. */
export async function readLowcodeNavigationRootId(
  systemId: string,
  assertCallerCurrent: () => void,
): Promise<string> {
  const normalizedSystemId = systemId.trim()
  if (!normalizedSystemId) throw new Error('应用导航根查询缺少有效 systemId')
  const assertCurrent = captureAuthenticatedScope(assertCallerCurrent)
  const dataSet = await loadCatalogDataSet(NAVIGATION_MODEL, NAVIGATION_ROOT_SCENARIO, assertCurrent)
  try {
    assertCurrent()
    const view = getFormalModelView(dataSet, NAVIGATION_MODEL, NAVIGATION_ROOT_VIEW)
    assertNavigationRootView(view)
    view.filterExpression = DataViewFilter.group({logic: 'and', filters: [
      DataViewFilter.condition({field: 'SysId', operator: 'eq', value: normalizedSystemId}).toJSON(),
      DataViewFilter.condition({field: 'prowid', operator: 'eq', value: '000000'}).toJSON(),
    ]}).toJSON()
    const result = await view.requestRefresh()
    assertCurrent()
    if (!result.success || result.refreshStatus !== 'read') throw catalogReadError(view, result)
    if (!view.isCompleteResult() || view.total !== view.rows.length) throw new Error('应用导航根节点查询结果不完整')
    if (view.total === 0) throw new Error('当前应用未返回可用的导航根节点')
    if (view.total > 1) throw new Error('应用导航根节点不唯一')
    const row = view.rows[0]
    if (!row) throw new Error('正式导航根 DataView 缺少结果行')
    for (const field of ['rowid', 'SysId', 'prowid']) {
      if (!Object.hasOwn(row, field) || view.fieldAccess(row, field).read !== 'visible') {
        throw new Error(`正式导航根 DataView 身份字段不可读：${field}`)
      }
    }
    const id = row['rowid']
    if (typeof id !== 'string' || !id.trim() || id !== id.trim() || view.getPkKey(row) !== id
      || row['SysId'] !== normalizedSystemId || row['prowid'] !== '000000') {
      throw new Error('正式导航根 DataView 返回了身份不匹配的根节点')
    }
    return id
  } catch (error) {
    assertCurrent()
    throw error
  } finally {dataSet.destroy()}
}

/** DataSet owner used by the app directory pages; its view configuration comes from repository pagedata. */
export async function loadLowcodeApplicationCatalog(assertCallerCurrent: () => void = () => undefined): Promise<DataSet> {
  return loadCatalogDataSet(APPLICATION_MODEL, APPLICATION_CATALOG_SCENARIO, assertCallerCurrent)
}

function assertNavigationRootView(view: DataView): void {
  if (view.queryConfig.allPages !== true || view.queryConfig.maxRows !== 2
    || view.pageSize !== 1 || JSON.stringify(view.queryConfig.fields) !== JSON.stringify(['rowid', 'SysId', 'prowid'])) {
    throw new Error('正式导航根 DataView 配置或身份无效')
  }
}

function readableText(view: DataView, row: DataRow, field: string): string | undefined {
  if (!Object.hasOwn(row, field) || view.fieldAccess(row, field).read !== 'visible') return undefined
  const value = row[field]
  return typeof value === 'string' ? value.trim() : undefined
}
/** 卡片标签与目录投影只识别可读的 0/1，不能据此推断企业默认应用或当前人的权限。 */
export function readCatalogSystemFlag(view: DataView, row: DataRow): boolean | undefined {
  if (!Object.hasOwn(row, 'IsSys') || view.fieldAccess(row, 'IsSys').read !== 'visible') return undefined
  const value = row['IsSys']
  if (value === 1 || value === '1') return true
  if (value === 0 || value === '0') return false
  return undefined
}

function catalogApplicationId(view: DataView, row: DataRow): string {
  if (!Object.hasOwn(row, APPLICATION_ID_FIELD) || view.fieldAccess(row, APPLICATION_ID_FIELD).read !== 'visible') {
    throw new Error('正式应用目录 DataView 返回了不可读的应用身份')
  }
  const id = row[APPLICATION_ID_FIELD]
  if (typeof id !== 'string' || !id.trim() || id !== id.trim() || view.getPkKey(row) !== id) {
    throw new Error('正式应用目录 DataView 返回了无效应用主键')
  }
  return id
}

/** 目录卡片与应用选择共用本次可见的系统状态，字段不可读时不推断状态。 */
export function readCatalogApplicationStatus(view: DataView, row: DataRow): string | undefined {
  const rawType = Object.hasOwn(row, 'AppType') && view.fieldAccess(row, 'AppType').read === 'visible' ? row['AppType'] : undefined
  return typeof rawType === 'string' ? rawType.trim() : typeof rawType === 'number' && Number.isFinite(rawType) ? String(rawType) : undefined
}

/** Project one formal catalog row through its returned DataView field permissions. */
export function projectLowcodeApplication(view: DataView, row: DataRow): LowcodeApplication {
  const id = catalogApplicationId(view, row)
  const code = readableText(view, row, 'AppName')
  const applicationName = readableText(view, row, 'AppDesc')
  const description = readableText(view, row, 'Memo')
  const enterpriseKey = Object.hasOwn(row, 'EntId') && view.fieldAccess(row, 'EntId').read === 'visible' ? row['EntId'] : undefined
  const enterpriseId = enterpriseKey === '' || enterpriseKey === null ? undefined : enterpriseKey
  if (enterpriseId !== undefined && (typeof enterpriseId !== 'string' || enterpriseId !== enterpriseId.trim())) {
    throw new Error('正式应用目录 DataView 返回了无效企业身份')
  }
  const enterpriseShortName = readableText(view, row, 'EntShortName')
  const appType = readCatalogApplicationStatus(view, row)
  const name = applicationName && applicationName.length > 0 ? applicationName : code && code.length > 0 ? code : id
  const isDefault = readCatalogSystemFlag(view, row)
  return {id, name, ...(code === undefined ? {} : {code}), ...(description === undefined ? {} : {description}),
    ...(enterpriseId === undefined ? {} : {enterpriseId}), ...(enterpriseShortName === undefined ? {} : {enterpriseShortName}),
    ...(appType ? {appType} : {}), ...(isDefault === undefined ? {} : {isDefault})}
}

/** 可展示的原目录视图及结果当前性证明。 */
type ApplicationCatalogRead = Readonly<{
  /** 当前人的原目录视图。 */
  view: DataView
  /** 读取的执行范围或原结果失效时抛错。 */
  assertCurrent: () => void
}>

/** 应用目录卡片和蓝图引用共用完整读取，保留同一次结果与当前认证范围。 */
export async function readLowcodeApplicationCatalogView(
  dataSet: DataSet, assertCallerCurrent: () => void,
): Promise<ApplicationCatalogRead> {
  const assertScope = captureAuthenticatedScope(assertCallerCurrent)
  const view = getFormalModelView(dataSet, APPLICATION_MODEL, APPLICATION_VIEW)
  const assertDirectory = (): void => {
    assertScope()
    if (view.queryConfig.allPages !== true || view.queryConfig.distinct !== true
      || view.filterExpression !== undefined || view.scopeFilter !== undefined) {
      throw new Error('正式应用目录 DataView 必须使用 allPages、distinct 和原目录范围')
    }
  }
  assertDirectory()
  const previousError = view.loadingError
  const result = await view.requestRefresh({defer: false})
  assertDirectory()
  if (!result.success || result.refreshStatus !== 'read') throw catalogReadError(view, result, previousError)
  if (!view.isCompleteResult()) {
    throw new Error('正式应用目录查询结果不完整')
  }
  const assertRead = view.captureReadResult()
  const seenIds = new Set<string>()
  for (const row of view.rows) {
    const id = catalogApplicationId(view, row)
    if (seenIds.has(id)) throw new Error(`正式应用目录包含重复应用 ID：${id}`)
    seenIds.add(id)
  }
  const assertCurrent = () => {assertDirectory(); assertRead()}
  assertCurrent()
  return {view, assertCurrent}
}

/** Read the complete application catalog through its declared DataView. */
export async function readLowcodeApplications(assertCallerCurrent: () => void): Promise<readonly LowcodeApplication[]> {
  const assertCurrent = captureAuthenticatedScope(assertCallerCurrent)
  const dataSet = await loadLowcodeApplicationCatalog(assertCurrent)
  try {
    const read = await readLowcodeApplicationCatalogView(dataSet, assertCurrent)
    read.assertCurrent()
    return read.view.rows.map(row => projectLowcodeApplication(read.view, row))
  } catch (error) {
    assertCurrent()
    throw error
  } finally {dataSet.destroy()}
}

/** Read one project in the caller's formal catalog, returning null only for a complete empty result. */
export async function findLowcodeApplicationById(
  applicationId: string,
  assertCallerCurrent: () => void,
): Promise<LowcodeApplication | null> {
  const normalizedId = applicationId.trim()
  if (!normalizedId) throw new Error('应用 ID 不能为空')
  const assertCurrent = captureAuthenticatedScope(assertCallerCurrent)
  const dataSet = await loadLowcodeApplicationCatalog(assertCurrent)
  try {
    assertCurrent()
    const view = getFormalModelView(dataSet, APPLICATION_MODEL, APPLICATION_BY_ID_VIEW)
    if (view.queryConfig.allPages !== true || view.queryConfig.maxRows !== 2 || view.pageSize !== 2) {
      throw new Error('正式应用目录单项目 DataView 配置无效')
    }
    view.filterExpression = DataViewFilter.condition({field: APPLICATION_ID_FIELD, operator: 'eq', value: normalizedId}).toJSON()
    const result = await view.requestRefresh()
    assertCurrent()
    if (!result.success || result.refreshStatus !== 'read') throw catalogReadError(view, result)
    if (!view.isCompleteResult() || view.total > 1) {
      throw new Error('正式应用目录单项目查询返回了重复或不完整的结果')
    }
    const row = view.rows[0]
    if (!row) return null
    const application = projectLowcodeApplication(view, row)
    if (application.id !== normalizedId || view.getPkKey(row) !== normalizedId) {
      throw new Error('正式应用目录返回的应用身份不匹配')
    }
    return application
  } catch (error) {
    assertCurrent()
    throw error
  } finally {dataSet.destroy()}
}

/** Resolve an explicit project selection through the same exact catalog query as the login landing. */
export async function readLowcodeApplicationById(applicationId: string, assertCurrent: () => void): Promise<LowcodeApplication> {
  const application = await findLowcodeApplicationById(applicationId, assertCurrent)
  assertCurrent()
  if (!application) throw new Error(`当前应用目录未返回指定应用：${applicationId.trim()}`)
  return application
}

/** 刷新结果可能仅含消息。保留本次查询错误的分类，复用目录时不沿用上一次失败。 */
function catalogReadError(view: DataView, result: Awaited<ReturnType<DataView['requestRefresh']>>, previous?: Error | null) {
  if (result.error) return result.error
  if (result.refreshStatus === 'failed' && view.loadingError && view.loadingError !== previous
    && view.loadingError.message === result.message) return view.loadingError
  return new Error(result.message ?? '应用目录或导航根查询未完成')
}
