/**
 * @module app:lowcode/lowcode-http
 * 职责：真实请求身份、会话与目录数据空间入口。
 * 边界：应用目录读取器由应用入口模块登记；本模块不导入目录或导航。
 * AI用途：确认认证会话、应用请求身份和无应用目录读取之间的边界。
 */
import {clearToolRecovery} from './resources/shared/ai-tool-recovery'
import * as LowcodePlatform from '@/platform-adapters/api'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import { LowcodeRealtimeApi } from '@spark-appworks/spark-ai/agent'
import * as ProjectModel from '@spark-appworks/spark-project-model'
import { createRequest } from '@spark-appworks/spark-utils'
import { assignDisplayLocation } from '@spark-appworks/spark-component'

/** 当前真实登录身份与选中应用；未选中应用时 applicationId 为 null。 */
export type LowcodePrincipal = Readonly<{
  /** 定位相关用户的正式身份，不能据此推导权限。 */
  userId: string
  /** 会话返回的登录用户名，不用于推断权限。 */
  username: string
  /** 当前登录人在应用壳的显示名。 */
  displayName: string
  /** 本次会话所属企业的展示名称。 */
  enterpriseName: string
  /** 定位本次操作所属应用的正式标识。 */
  applicationId: string | null
}>

export const lowcodeHttp = createRequest({ timeout: 30_000 })
export const lowcodeApi = new LowcodePlatform.LowcodeApi({
  http: lowcodeHttp,
  onScopeChange: clearToolRecovery,
  ...(typeof window === 'undefined' ? {} : { sessionStorage: window.sessionStorage }),
})

/** Runtime and publication reads use the registered blueprint model and existing request owner. */
export const lowcodeBlueprintRecords = ProjectModel.createProjectBlueprintRecordReader({
  owner: lowcodeApi.dataSpace.runtime,
  identity: {scenarioId: LOWCODE_APPLICATION_CATALOG_FORM_KEY, metaName: 'Base_NavigationInfo'},
})
/** Realtime transport shares the authenticated HTTP client and reads the host's current session on demand. */
export const lowcodeRealtime = new LowcodeRealtimeApi({
  http: lowcodeHttp,
  ...(typeof fetch === 'undefined' ? {} : { fetcher: fetch.bind(globalThis) }),
  readSession: () => {
    const session = lowcodeApi.session.get()
    if (session === null) return null
    return { accessToken: session.accessToken, entShortName: session.identity.enterpriseShortName, userId: session.identity.userId }
  },
})

/** 应用发现及由调用方核验目标的目录请求只依赖正式登录身份，可以在已选应用中使用。 */
export const lowcodeCatalogDataSpace = new LowcodePlatform.DataSpaceApi({
  http: lowcodeHttp,
  readScope: () => lowcodeApi.readAuthenticatedRequestScope(),
})

/** 无应用系统页的请求随应用选择代次失效，沿用原认证请求头。 */
export function readLowcodeCatalogRuntimeRequestScope(): ReturnType<typeof lowcodeApi.readAuthenticatedRequestScope> {
  let scope: ReturnType<typeof lowcodeApi.readAuthenticatedRequestScope>
  try { scope = lowcodeApi.readAuthenticatedRequestScope() }
  catch (cause) { throw new Error('SPARK_EXECUTION_SCOPE_STALE: 目录作用域登录会话已失效', {cause}) }
  if (lowcodeApi.application.get() !== null) {
    throw new Error('SPARK_EXECUTION_SCOPE_STALE: 当前已选中应用，目录场景已失效')
  }
  return { ...scope, token: JSON.stringify([scope.token, lowcodeApi.application.revision]) }
}

/** 无应用 PageRuntime 共用正式模型 owner，查询缓存与保存基线沿同一执行代次。 */
export const lowcodeCatalogRuntimeDataSpace = new LowcodePlatform.DataSpaceApi({
  http: lowcodeHttp,
  readScope: readLowcodeCatalogRuntimeRequestScope,
})

const scenarioFileUpload = new LowcodePlatform.LowcodeDesignFileUpload({
  http: lowcodeHttp,
  readScope: () => lowcodeApi.readRequestScope(),
})
export {scenarioFileUpload as lowcodeDesignFileUpload}

lowcodeHttp.interceptors.response.use({
  onResponseError: (error, dispatchedConfig) => {
    if (error.status === 401 && lowcodeApi.expireUnauthorizedRequest(dispatchedConfig)) {
      if (typeof window !== 'undefined' && window.location.pathname !== '/') {
        void assignDisplayLocation('/')
      }
    }
    throw error
  },
})

export function readLowcodePrincipal(): LowcodePrincipal | null {
  const session = lowcodeApi.session.get()
  if (session === null) return null
  return {
    userId: session.identity.userId,
    username: session.identity.account,
    displayName: session.identity.displayName,
    enterpriseName: session.enterprise.shortName,
    applicationId: lowcodeApi.application.get()?.application.id ?? null,
  }
}

export function lowcodeEnterpriseDisplayName(enterprise: LowcodePlatform.LowcodeEnterprise): string {
  return enterprise.shortCode
    ?? enterprise.code
    ?? enterprise.name
    ?? enterprise.shortName
}

export function hasLowcodeSession(): boolean {
  return lowcodeApi.session.isAuthenticated()
}

export function lowcodeRequestHeaders(): Record<string, string> {
  const session = lowcodeApi.session.get()
  return session === null ? {} : { Authorization: `Bearer ${session.accessToken}` }
}
