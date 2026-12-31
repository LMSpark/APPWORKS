/**
 * @module app:platform-adapters/api/platform/lowcode-platform-api
 * 职责：协调平台认证、应用选择与正式导航根定位。
 * 边界：会话与应用上下文分别管理，应用选择不能直接授予个人业务权限。
 * AI用途：跟踪应用激活前的目录读取和原执行域检查。
 */
/**
 * 低代码平台门面 API：登录/刷新/登出、企业目录与注册、应用选择与导航根解析。
 * 会话与应用上下文分别委托 {@link LowcodeSessionStore}、{@link LowcodeApplicationStore} 持久化；
 * 登录成功会清空应用上下文，避免跨企业/跨应用残留导航身份。
 */
import { isRecord, type HttpClientBase } from '@spark-appworks/spark-utils'

import { requireCurrentEnterpriseId } from '../../tenant/enterprise-identity.js'
import { LowcodeApiError } from '../core/lowcode-api-error.js'
import { requiredText as requiredInput } from '../request-input-shared.js'
import { LowcodeClient } from '../core/lowcode-client.js'
import type { LowcodeApplication } from './lowcode-application.js'
import type { LowcodeApplicationStore } from './lowcode-application-store.js'
import {
  enterpriseCatalogQuery,
  normalizeEnterpriseCatalog,
  type LowcodeEnterpriseCatalogItem,
} from './lowcode-enterprise.js'
import type { LowcodeSessionStore } from './lowcode-session-store.js'
import type { SendCodeType, SendCodeScene } from '../../../../backend-api-contracts/common'

/** 企业域登录凭据；请求体映射为 strUser、strPwd、entName（大小写固定）。 */
export type LowcodeLoginCredentials = Readonly<{
  /** 登录或注册表单提交的企业名称。 */
  enterpriseName: string
  /** 本次登录或验证所用的账号。 */
  account: string
  /** 用于当前认证或注册请求，禁止写入运行日志。 */
  password: string
}>

/** 验证码业务场景；本门面仅支持注册子集（全集见 contracts SendCodeScene）。 */
export type LowcodeVerificationScene = Extract<SendCodeScene, 'REGISTER' | 'REGISTER_ENT'>

/** 在激活前按应用标识及类型复核当前选择的检查入口。 */
type ApplicationActivationCheck = (application: Pick<LowcodeApplication, 'id' | 'appType'>) => void | Promise<void>

/** 账号注册指定加入企业。企业入驻的发码主体只能由服务端解析。 */
export type LowcodeVerificationRequest = Readonly<{
  /** 本次验证码使用的发送渠道。 */
  channel: SendCodeType
  /** 本次登录或验证所用的账号。 */
  account: string
}> & (
  | Readonly<{scene: Extract<LowcodeVerificationScene, 'REGISTER'>; enterpriseName: string}>
  | Readonly<{scene: Extract<LowcodeVerificationScene, 'REGISTER_ENT'>; enterpriseName?: never}>
)

/** 用户注册输入；wire 含 loginName、username、user_types、depId、jobId 等固定键名。 */
export type LowcodeUserRegistration = Readonly<{
  /** 登录或注册表单提交的企业名称。 */
  enterpriseName: string
  /** 本次登录或验证所用的账号。 */
  account: string
  /** 当前用户向界面展示的名称。 */
  displayName: string
  /** 用于当前认证或注册请求，禁止写入运行日志。 */
  password: string
  /** 用户登记时提交的性别值。 */
  sex: 'F' | 'M'
  /** 本次验证码使用的发送渠道。 */
  channel: SendCodeType
  /** 登记的联系电话。 */
  phone: string
  /** 登记的电子邮箱。 */
  email: string
  /** 与本次渠道及用途配对的验证码。 */
  verificationCode: string
  /** 服务登记的用户类别。 */
  userType?: string
  /** 注册用户关联的部门标识。 */
  departmentId?: string
  /** 注册用户关联的岗位标识。 */
  jobId?: string
}>

/** 企业注册输入；ent 子对象 wire 键为 PascalCase（Name、CName、ShortName、ShortCName 等）。 */
export type LowcodeEnterpriseRegistration = Readonly<{
  /** 请求拦截器结束后、原申请派发前，复核入驻页、命令视图与认证状态。 */
  assertCurrent: () => undefined
  /** 企业登记使用的英文名称。 */
  englishName: string
  /** 企业登记使用的中文全称。 */
  chineseName: string
  /** 申请企业的英文简称 ShortName，供后续企业登录使用。 */
  domainKey: string
  /** 企业登记使用的中文简称。 */
  chineseShortName: string
  /** 随企业注册建立的管理账号。 */
  administratorAccount: string
  /** 仅随本次企业注册提交的初始认证信息。 */
  administratorPassword: string
  /** 本次验证码使用的发送渠道。 */
  channel: SendCodeType
  /** 本次接收验证消息的账号。 */
  verificationAccount: string
  /** 与本次渠道及用途配对的验证码。 */
  verificationCode: string
  /** 登记的联系电话。 */
  phone: string
  /** 登记的电子邮箱。 */
  email: string
}>

/** 账号注册暂保留服务原值，不能按企业登记行数解释。 */
export type LowcodeRegistrationResult = Readonly<{
  /** 尚无正式受理键合同，不能用返回对象中的行键查询申请。 */
  raw: unknown
}>

/** 企业注册服务仅以数字 1 表示唯一一行受理；其他载荷不能触发后续登录。 */
export type LowcodeEnterpriseRegistrationResult = Readonly<{
  /** 影响行数仅证明新建一行，不代表申请编号、审核结果或可登录。 */
  raw: 1
}>

/** 登录后会话身份；由 userinfo 的 ROWID/ID、LoginName、EntId 等 wire 字段归一化。 */
export type LowcodeIdentity = Readonly<{
  /** 定位相关用户的正式身份，不能据此推导权限。 */
  userId: string
  /** 本次登录或验证所用的账号。 */
  account: string
  /** 当前用户向界面展示的名称。 */
  displayName: string
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId: string | null
  /** 当前会话返回的企业简称。 */
  enterpriseShortName: string
  /** 保留服务返回的身份描述，不供前端推算权限。 */
  role: string | null
  /** 原始服务记录，用于核对本次身份解析。 */
  raw: Readonly<Record<string, unknown>>
}>

/** 登录后会话企业快照；由 entinfo 的 rowid、Name、CName、ShortName 等 wire 字段归一化。 */
export type LowcodeEnterprise = Readonly<{
  /** 服务目录中用于精确定位原记录的标识。 */
  id: string | null
  /** 服务登记并用于定位对象的名称。 */
  name: string | null
  /** 区分正式对象的业务编码。 */
  code: string | null
  /** 目录返回的简称，独立于正式身份。 */
  shortName: string
  /** 企业目录中的短编码。 */
  shortCode: string | null
  /** 原始服务记录，用于核对本次身份解析。 */
  raw: Readonly<Record<string, unknown>>
}>

/**
 * 完整低代码会话：双 token、过期时间与身份/企业快照。
 * accessToken/refreshToken 已剥离 Bearer 前缀；刷新时 Authorization 与 X-Authorization 分别携带二者。
 */
export type LowcodeSession = Readonly<{
  /** 仅供当前会话发送认证请求的访问令牌。 */
  accessToken: string
  /** 用于当前会话续期的令牌。 */
  refreshToken: string
  /** 访问令牌失效的时间。 */
  accessExpiresAt: number
  /** 会话续期凭据失效的时间。 */
  refreshExpiresAt: number
  /** 此次认证确认的登录人信息。 */
  identity: LowcodeIdentity
  /** 当前会话所绑定的企业。 */
  enterprise: LowcodeEnterprise
}>

type ApplicationSelectionFence = Readonly<{
  intent: number
  sessionRevision: number
  applicationRevision: number
  signal?: AbortSignal
}>

type AuthenticationFence = Readonly<{
  intent: number
  sessionRevision: number
}>

type SessionRefreshRequest = Readonly<{
  fence: AuthenticationFence
  session: LowcodeSession
  promise: Promise<LowcodeSession>
}>

type ApplicationSelectionExpectation = Readonly<{
  applicationId: string
  navigationRootId: string
}> | null

/**
 * Dependencies owned by the host for platform APIs; application lookup is supplied by the SPARK DataView layer.
 * `readApplicationById` runs inside the platform selection fence and must call `assertCurrent` before and after
 * asynchronous metadata/query work. Omitting it makes activation fail closed; activation never falls back to HTTP.
 */
export type LowcodePlatformApiOptions = Readonly<{
  /** 供资源适配器使用的请求客户端，执行域由宿主提供。 */
  http: HttpClientBase
  /** 持有当前认证身份与执行范围的会话。 */
  session: LowcodeSessionStore
  /** 提供应用选择与入口查询能力。 */
  application: LowcodeApplicationStore
  /** Formal host-owned DataView reader. Must propagate the supplied fence assertion around async work. */
  readApplicationById?: (applicationId: string, assertCurrent: () => void) => Promise<LowcodeApplication>
  /** Formal host-owned Base_NavigationInfo DataView reader; missing configuration fails closed. */
  readNavigationRootId?: (systemId: string, assertCurrent: () => void) => Promise<string>
}>

/** 同步校验某次应用选择或目录选择是否仍是平台当前意图。 */
export type LowcodeApplicationSelectionReceipt = Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent(): void
}>

/** 正式应用条目和与之匹配的唯一导航根标识。 */
type LowcodeApplicationActivation = Readonly<{
  /** 提供应用选择与入口查询能力。 */
  application: LowcodeApplication
  /** 定位当前应用的导航根节点。 */
  navigationRootId: string
}> & LowcodeApplicationSelectionReceipt

const STALE_APPLICATION_SELECTION = 'LOWCODE_APPLICATION_SELECTION_STALE: 应用选择已失效，请重新选择。'

function readRequiredString(record: Record<string, unknown>, key: string, context: string): string {
  const value = record[key]
  if (typeof value === 'string' && value.trim() !== '') return value
  throw new LowcodeApiError(0, `${context}.${key} 缺少有效字符串`)
}

function readRequiredNumber(record: Record<string, unknown>, key: string, context: string): number {
  const value = record[key]
  if (typeof value === 'number' && Number.isFinite(value)) return value
  throw new LowcodeApiError(0, `${context}.${key} 缺少有效数字`)
}

function readRequiredRecord(
  record: Record<string, unknown>,
  key: string,
  context: string,
): Record<string, unknown> {
  const value = record[key]
  if (isRecord(value)) return value
  throw new LowcodeApiError(0, `${context}.${key} 缺少有效对象`)
}

function firstString(record: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim() !== '') return value
  }
  return null
}

function registrationResult(value: unknown): LowcodeRegistrationResult {
  // 不把账号、企业或其他对象的标识合并成通用注册编号。
  return { raw: value }
}

function enterpriseRegistrationResult(value: unknown): LowcodeEnterpriseRegistrationResult {
  if (value !== 1) throw new LowcodeApiError(0, '企业注册回执必须是数字1')
  return {raw: 1}
}

function stripBearer(token: string): string {
  return token.replace(/^Bearer\s+/i, '')
}

function bearer(token: string): string {
  return `Bearer ${stripBearer(token)}`
}

function parseIdentity(
  userInfo: Record<string, unknown>,
  credentials: LowcodeLoginCredentials,
): LowcodeIdentity {
  const userId = firstString(userInfo, ['ROWID', 'ID'])
  if (userId === null) throw new LowcodeApiError(0, '登录响应 userinfo 缺少 ROWID/ID')
  return {
    userId,
    account: firstString(userInfo, ['LoginName']) ?? credentials.account,
    displayName: firstString(userInfo, ['UserName', 'RealName', 'LoginName']) ?? credentials.account,
    enterpriseId: userInfo['EntId'] === undefined || userInfo['EntId'] === null
      ? null : readRequiredString(userInfo, 'EntId', '登录响应 userinfo'),
    enterpriseShortName: firstString(userInfo, ['EntShortName']) ?? credentials.enterpriseName,
    role: firstString(userInfo, ['role']),
    raw: userInfo,
  }
}

function parseEnterprise(
  enterpriseInfo: Record<string, unknown>,
  credentials: LowcodeLoginCredentials,
): LowcodeEnterprise {
  return {
    id: firstString(enterpriseInfo, ['rowid']),
    name: firstString(enterpriseInfo, ['Name']),
    code: firstString(enterpriseInfo, ['CName']),
    shortName: firstString(enterpriseInfo, ['ShortName']) ?? credentials.enterpriseName,
    shortCode: firstString(enterpriseInfo, ['ShortCName']),
    raw: enterpriseInfo,
  }
}

/**
 * 低代码平台 HTTP 门面。认证结果只更新发起操作时的会话，并发刷新仅在当前会话内合并。
 */
export class LowcodePlatformApi {
  private readonly client: LowcodeClient
  private readApplicationById: LowcodePlatformApiOptions['readApplicationById']
  private readNavigationRootId: LowcodePlatformApiOptions['readNavigationRootId']
  private authenticationIntent = 0
  private authenticationTransitionPending = false
  private refreshRequest: SessionRefreshRequest | null = null
  private applicationSelectionIntent = 0
  private pendingApplicationSelectionIntent: number | null = null

  /** 关联会话、应用选择和正式目录读取器，供激活前核对。 */
  public constructor(options: LowcodePlatformApiOptions) {
    this.client = new LowcodeClient(options.http)
    this.session = options.session
    this.application = options.application
    this.readApplicationById = options.readApplicationById
    this.readNavigationRootId = options.readNavigationRootId
  }

  /** 宿主在目录模块完成初始化后登记正式 DataView 读取器；重复登记即失败，避免两套目录并存。 */
  public registerCatalogReaders(readers: Readonly<{
    readApplicationById: NonNullable<LowcodePlatformApiOptions['readApplicationById']>
    readNavigationRootId: NonNullable<LowcodePlatformApiOptions['readNavigationRootId']>
  }>): void {
    if (this.readApplicationById !== undefined || this.readNavigationRootId !== undefined) {
      throw new Error('LOWCODE_CATALOG_READERS_REGISTERED: 正式目录读取器已登记')
    }
    this.readApplicationById = readers.readApplicationById
    this.readNavigationRootId = readers.readNavigationRootId
  }

  /** 持有当前认证身份与执行范围的会话。 */
  public readonly session: LowcodeSessionStore
  /** 提供应用选择与入口查询能力。 */
  public readonly application: LowcodeApplicationStore

  /** 企业域登录；响应须含 userinfo、entinfo、token、refreshToken、expire、refreshExpire，成功后清空应用上下文。 */
  public async login(credentials: LowcodeLoginCredentials): Promise<LowcodeSession> {
    const fence = this.beginAuthenticationTransition()
    const assertCurrent = (): void => {
      if (!this.isAuthenticationCurrent(fence)) throw new LowcodeApiError(409, '登录操作已失效')
    }
    try {
      const result = await this.client.requestResult({
        path: '/api/LoginAuthority/UserLoginByEnt',
        method: 'POST',
        data: {
          strUser: credentials.account,
          strPwd: credentials.password,
          entName: credentials.enterpriseName,
        },
        authenticated: false,
        onTransportAttempt: started => { if (started) assertCurrent() },
      })
      assertCurrent()
      if (!isRecord(result)) throw new LowcodeApiError(0, '登录 Result 不是对象')

      const userInfo = readRequiredRecord(result, 'userinfo', '登录响应')
      const enterpriseInfo = readRequiredRecord(result, 'entinfo', '登录响应')
      const session: LowcodeSession = {
        accessToken: stripBearer(readRequiredString(result, 'token', '登录响应')),
        refreshToken: stripBearer(readRequiredString(result, 'refreshToken', '登录响应')),
        accessExpiresAt: readRequiredNumber(result, 'expire', '登录响应'),
        refreshExpiresAt: readRequiredNumber(result, 'refreshExpire', '登录响应'),
        identity: parseIdentity(userInfo, credentials),
        enterprise: parseEnterprise(enterpriseInfo, credentials),
      }
      // 先核对原企业归属。无效回包不能替换会话或清空当前应用。
      requireCurrentEnterpriseId(session)
      this.application.clear()
      this.session.save(session)
      return session
    } finally {
      this.finishAuthenticationTransition(fence)
    }
  }

  /** 拉取公开企业目录；无需已登录会话。 */
  public async listEnterprises(): Promise<readonly LowcodeEnterpriseCatalogItem[]> {
    const result = await this.client.requestResult({
      path: '/api/DataOperation/GetBaseData',
      method: 'POST',
      data: enterpriseCatalogQuery(),
      authenticated: false,
    })
    return normalizeEnterpriseCatalog(result)
  }

  /** 公开发码。入驻服务尚未确认能独立解析发码企业，禁止以申请简称代填 ent。 */
  public async sendVerificationCode(request: LowcodeVerificationRequest): Promise<void> {
    if (request.scene === 'REGISTER_ENT') {
      throw new LowcodeApiError(0, '服务端尚未确认入驻发码企业，暂时无法发送验证码，请联系平台管理员。')
    }
    await this.client.requestResult({
      path: '/api/message/code/send/public',
      method: 'POST',
      data: {
        ent: requiredInput(request.enterpriseName, '企业英文简称'),
        type: request.channel,
        account: requiredInput(request.account, '验证码账号'),
        scene: request.scene,
      },
      authenticated: false,
    })
  }

  /** 注册用户；必填字段缺失时本地 fail-fast，不发起无效请求。 */
  public async registerUser(input: LowcodeUserRegistration): Promise<LowcodeRegistrationResult> {
    const result = await this.client.requestResult({
      path: '/api/LoginAuthority/register',
      method: 'POST',
      data: {
        ent: requiredInput(input.enterpriseName, '企业名称'),
        loginName: requiredInput(input.account, '登录账号'),
        username: requiredInput(input.displayName, '用户名称'),
        password: requiredInput(input.password, '密码'),
        sex: input.sex,
        phone: input.phone.trim(),
        email: input.email.trim(),
        code: requiredInput(input.verificationCode, '验证码'),
        user_types: input.userType?.trim() ?? '',
        depId: input.departmentId?.trim() ?? '',
        jobId: input.jobId?.trim() ?? '',
        type: input.channel,
      },
      authenticated: false,
    })
    return registrationResult(result)
  }

  /** 注册企业；ent 子对象 wire 键大小写必须与平台约定一致。 */
  public async registerEnterprise(input: LowcodeEnterpriseRegistration): Promise<LowcodeEnterpriseRegistrationResult> {
    const result = await this.client.requestResult({
      path: '/api/Ent/AddEnterprise',
      // 网关异常既不确认受理也不确认拒绝。原次待核，不让客户端默认策略重发申请。
      retry: 0,
      preserveHttpError: true,
      onTransportAttempt: started => { if (started) input.assertCurrent() },
      method: 'POST',
      data: {
        ent: {
          Name: requiredInput(input.englishName, '企业英文名称'),
          CName: requiredInput(input.chineseName, '企业中文名称'),
          ShortName: requiredInput(input.domainKey, '企业英文简称'),
          ShortCName: requiredInput(input.chineseShortName, '企业中文简称'),
          entadminAccount: requiredInput(input.administratorAccount, '管理员账号'),
          entadminPassword: requiredInput(input.administratorPassword, '管理员密码'),
          entInfoUserPhone: input.phone.trim(),
          entMailbox: input.email.trim(),
          storage_mode: 0,
        },
        account: requiredInput(input.verificationAccount, '验证账号'),
        type: input.channel,
        code: requiredInput(input.verificationCode, '验证码'),
      },
      authenticated: false,
    })
    return enterpriseRegistrationResult(result)
  }

  /** 只刷新当前会话。登录或登出等待服务应答期间暂停新的刷新请求。 */
  public refreshSession(): Promise<LowcodeSession> {
    if (this.authenticationTransitionPending) {
      return Promise.reject(new LowcodeApiError(409, '登录或登出进行中，无法刷新会话'))
    }
    const session = this.session.get()
    if (session === null) return Promise.reject(new LowcodeApiError(401, '没有可刷新的 lowcode 会话'))

    const pending = this.refreshRequest
    if (pending?.session === session && this.isAuthenticationCurrent(pending.fence)) return pending.promise

    const fence = { intent: this.authenticationIntent, sessionRevision: this.session.revision }
    const promise = this.performRefresh(fence, session).finally(() => {
      if (this.refreshRequest?.promise === promise) this.refreshRequest = null
    })
    this.refreshRequest = { fence, session, promise }
    return promise
  }

  private async performRefresh(fence: AuthenticationFence, session: LowcodeSession): Promise<LowcodeSession> {
    const assertCurrent = (): void => {
      if (!this.isAuthenticationCurrent(fence) || this.session.get() !== session) {
        throw new LowcodeApiError(409, '刷新操作已失效')
      }
    }
    const result = await this.client.requestResult({
      path: '/api/LoginAuthority/refresh',
      method: 'POST',
      data: null,
      headers: {
        Authorization: bearer(session.accessToken),
        'X-Authorization': bearer(session.refreshToken),
      },
      onTransportAttempt: started => { if (started) assertCurrent() },
    })
    assertCurrent()
    if (!isRecord(result)) throw new LowcodeApiError(0, '刷新 Result 不是对象')

    const refreshed: LowcodeSession = {
      ...session,
      accessToken: stripBearer(readRequiredString(result, 'token', '刷新响应')),
      refreshToken: stripBearer(readRequiredString(result, 'refreshToken', '刷新响应')),
      accessExpiresAt: readRequiredNumber(result, 'expire', '刷新响应'),
      refreshExpiresAt: readRequiredNumber(result, 'refreshExpire', '刷新响应'),
    }
    this.session.save(refreshed)
    return refreshed
  }

  /** 登出发送原会话的 access token。只有当前登出结算时清空本地会话与应用上下文。 */
  public async logout(): Promise<void> {
    const fence = this.beginAuthenticationTransition()
    try {
      const session = this.session.get()
      if (session !== null) {
        await this.client.requestResult({
          path: '/api/LoginAuthority/UserLogoutByEnt',
          method: 'GET',
          headers: { Authorization: bearer(session.accessToken) },
          authenticated: false,
          onTransportAttempt: started => {
            if (started && !this.isAuthenticationCurrent(fence)) throw new LowcodeApiError(409, '退出操作已失效')
          },
        })
      }
    } finally {
      this.finishAuthenticationTransition(fence)
      if (this.isAuthenticationCurrent(fence)) {
        this.application.clear()
        this.session.clear()
      }
    }
  }

  /** 判定捕获时的登录操作和执行身份是否仍有效。同身份续期保留执行身份。 */
  public captureAuthenticationScope(): () => boolean {
    const fence = { intent: this.authenticationIntent, sessionRevision: this.session.revision }
    const settled = !this.authenticationTransitionPending
    return () => settled && !this.authenticationTransitionPending && this.isAuthenticationCurrent(fence)
  }

  private beginAuthenticationTransition(): AuthenticationFence {
    this.applicationSelectionIntent += 1
    this.pendingApplicationSelectionIntent = null
    this.authenticationTransitionPending = true
    return { intent: ++this.authenticationIntent, sessionRevision: this.session.revision }
  }

  private finishAuthenticationTransition(fence: AuthenticationFence): void {
    if (fence.intent === this.authenticationIntent) this.authenticationTransitionPending = false
  }

  private isAuthenticationCurrent(fence: AuthenticationFence): boolean {
    return fence.intent === this.authenticationIntent && fence.sessionRevision === this.session.revision
  }

  /** 选中应用并持久化应用上下文（含 navigationRootId）；返回解析到的导航根 id。 */
  public async selectApplication(application: LowcodeApplication): Promise<string> {
    const fence = this.beginApplicationSelection()
    try {
      let activation: LowcodeApplicationActivation
      try {
        activation = await this.commitApplicationSelection(application, fence)
      } catch (error: unknown) {
        this.assertApplicationSelectionCurrent(fence)
        throw error
      }
      activation.assertCurrent()
      return activation.navigationRootId
    } finally {
      this.finishApplicationSelection(fence)
    }
  }

  /**
   * 拉取目录、解析唯一应用并提交应用+导航根；receipt用于await恢复后的同步复核。
   * @param beforeCommit 保存应用会话前核对本次正式目录的项目及状态，可等待宿主来源回读。完成后重核原选择；失败即停止保存。
   */
  public async activateApplication(applicationId: string, signal?: AbortSignal, beforeCommit?: ApplicationActivationCheck): Promise<LowcodeApplicationActivation> {
    const fence = this.beginApplicationSelection(signal)
    try {
      const normalizedId = applicationId.trim()
      if (!normalizedId) throw new LowcodeApiError(0, '应用 ID 不能为空')
      const readApplicationById = this.readApplicationById
      if (readApplicationById === undefined) {
        throw new LowcodeApiError(0, '应用选择未配置正式 DataView 目录读取器')
      }
      let application: LowcodeApplication
      try {
        application = await readApplicationById(normalizedId, () => this.assertApplicationSelectionCurrent(fence))
      } catch (error: unknown) {
        this.assertApplicationSelectionCurrent(fence)
        throw error
      }
      this.assertApplicationSelectionCurrent(fence)
      if (application.id !== normalizedId) {
        throw new LowcodeApiError(0, `应用目录读取器返回的应用 ID 与请求不匹配：${normalizedId}`)
      }
      if (typeof application.name !== 'string') {
        throw new LowcodeApiError(0, `应用目录读取器没有返回有效名称：${normalizedId}`)
      }
      let activation: LowcodeApplicationActivation
      try {
        activation = await this.commitApplicationSelection(application, fence, beforeCommit)
      } catch (error: unknown) {
        this.assertApplicationSelectionCurrent(fence)
        throw error
      }
      activation.assertCurrent()
      return activation
    } finally {
      this.finishApplicationSelection(fence)
    }
  }

  /** 开始目录意图、清除应用上下文，并返回可同步复核的当前性凭据。 */
  public enterApplicationCatalog(): LowcodeApplicationSelectionReceipt {
    const fence = this.beginApplicationSelection()
    try {
      this.application.clear()
      return this.createApplicationSelectionReceipt(fence, null)
    } finally {
      this.finishApplicationSelection(fence)
    }
  }

  /** 撤销仍在等待提交的应用选择；已提交选择和其 receipt 不受影响。 */
  public cancelPendingApplicationSelection(): void {
    if (this.pendingApplicationSelectionIntent === null) return
    this.applicationSelectionIntent += 1
    this.pendingApplicationSelectionIntent = null
  }

  private beginApplicationSelection(signal?: AbortSignal): ApplicationSelectionFence {
    signal?.throwIfAborted()
    const intent = ++this.applicationSelectionIntent
    this.pendingApplicationSelectionIntent = null
    const session = this.session.get()
    if (session === null || !this.session.isAuthenticated()) {
      throw new LowcodeApiError(401, '应用选择需要有效的 lowcode 会话')
    }
    this.pendingApplicationSelectionIntent = intent
    return {
      intent,
      sessionRevision: this.session.revision,
      applicationRevision: this.application.revision,
      ...(signal === undefined ? {} : { signal }),
    }
  }

  private finishApplicationSelection(fence: ApplicationSelectionFence): void {
    if (this.pendingApplicationSelectionIntent === fence.intent) {
      this.pendingApplicationSelectionIntent = null
    }
  }

  private assertApplicationSelectionCurrent(fence: ApplicationSelectionFence): void {
    fence.signal?.throwIfAborted()
    if (this.applicationSelectionIntent !== fence.intent
      || this.session.revision !== fence.sessionRevision
      || this.application.revision !== fence.applicationRevision
      || !this.session.isAuthenticated()) {
      throw new Error(STALE_APPLICATION_SELECTION)
    }
  }

  private async commitApplicationSelection(
    application: LowcodeApplication,
    fence: ApplicationSelectionFence,
    beforeCommit?: ApplicationActivationCheck,
  ): Promise<LowcodeApplicationActivation> {
    const selectedApplication: LowcodeApplication = Object.freeze({
      id: application.id,
      name: application.name,
      ...(application.code === undefined ? {} : {code: application.code}),
      ...(application.description === undefined ? {} : {description: application.description}),
      ...(application.enterpriseId === undefined ? {} : {enterpriseId: application.enterpriseId}),
      ...(application.enterpriseShortName === undefined ? {} : {enterpriseShortName: application.enterpriseShortName}),
      ...(application.isDefault === undefined ? {} : {isDefault: application.isDefault}),
    })
    const appType = application.appType
    let navigationRootId: string
    try {
      const readNavigationRootId = this.readNavigationRootId
      if (readNavigationRootId === undefined) {
        throw new LowcodeApiError(0, '应用选择未配置正式 DataView 导航根读取器')
      }
      const value = await readNavigationRootId(
        selectedApplication.id,
        () => this.assertApplicationSelectionCurrent(fence),
      )
      this.assertApplicationSelectionCurrent(fence)
      if (typeof value !== 'string' || !value.trim()) {
        throw new LowcodeApiError(0, '正式 DataView 导航根 ID 缺少有效字符串')
      }
      navigationRootId = value.trim()
    } catch (error: unknown) {
      this.assertApplicationSelectionCurrent(fence)
      throw error
    }
    this.assertApplicationSelectionCurrent(fence)
    const verified = beforeCommit?.(Object.freeze({id: selectedApplication.id, ...(appType === undefined ? {} : {appType})}))
    if (verified !== undefined) await verified
    this.assertApplicationSelectionCurrent(fence)
    this.application.save({ application: selectedApplication, navigationRootId })
    const currentReceipt = this.createApplicationSelectionReceipt(fence, {
      applicationId: selectedApplication.id,
      navigationRootId,
    })
    this.finishApplicationSelection(fence)
    const receipt: LowcodeApplicationActivation = Object.freeze({
      application: selectedApplication,
      navigationRootId,
      assertCurrent: currentReceipt.assertCurrent,
    })
    receipt.assertCurrent()
    return receipt
  }

  private createApplicationSelectionReceipt(
    fence: ApplicationSelectionFence,
    expected: ApplicationSelectionExpectation,
  ): LowcodeApplicationSelectionReceipt {
    const committedApplicationRevision = this.application.revision
    const assertCurrent = (): void => {
      fence.signal?.throwIfAborted()
      const current = this.application.get()
      if (this.applicationSelectionIntent !== fence.intent
        || this.session.revision !== fence.sessionRevision
        || this.application.revision !== committedApplicationRevision
        || !this.session.isAuthenticated()
        || (expected === null
          ? current !== null
          : current?.application.id !== expected.applicationId || current.navigationRootId !== expected.navigationRootId)) {
        throw new Error(STALE_APPLICATION_SELECTION)
      }
    }
    const receipt: LowcodeApplicationSelectionReceipt = Object.freeze({ assertCurrent })
    receipt.assertCurrent()
    return receipt
  }
}
