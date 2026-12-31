/**
 * @module @/platform-adapters/api:platform/resources/auth/platform-auth-resource
 * 职责：登录前的企业目录只读投影，以及登录、注册账号、注册租户、发送验证码四个服务命令；供公开场景同一DataSet的命令视图提交。
 * 边界：会话仍由平台门面保存；回执不含密码与令牌；注册结果未知时保留原命令待核，不重发注册，也不提供放弃重提。
 * AI用途：核对登录前可见企业目录与登录、注册及验证码命令各自的提交范围。
 */
import type {BindCommandSubmitOptions, BindReadonlyCommandQueryOptions, DataRow, DataView} from '@spark-appworks/spark-data'
import {LowcodeApiError} from '../../../core/lowcode-api-error'
import type {LowcodeEnterpriseCatalogItem} from '../../lowcode-enterprise'
import type {LowcodeEnterpriseRegistration, LowcodeEnterpriseRegistrationResult, LowcodeLoginCredentials, LowcodeRegistrationResult, LowcodeUserRegistration, LowcodeVerificationRequest} from '../../lowcode-platform-api'

/** 公开平台门面中本资源使用的方法；返回值除企业目录外不进入回执。 */
type PlatformAuthApi = Readonly<{
  /** 捕获当前登录会话身份供异步返回后核对。 */
  captureAuthenticationScope: () => () => boolean
  /** 按本次提交的登录信息建立正式会话。 */
  login: (credentials: LowcodeLoginCredentials) => Promise<unknown>
  /** 读取可用于登录选择的企业目录。 */
  listEnterprises: () => Promise<readonly LowcodeEnterpriseCatalogItem[]>
  /** 提交当前企业下的用户登记信息。 */
  registerUser: (input: LowcodeUserRegistration) => Promise<LowcodeRegistrationResult>
  /** 提交企业及初始账号的注册信息。 */
  registerEnterprise: (input: LowcodeEnterpriseRegistration) => Promise<LowcodeEnterpriseRegistrationResult>
  /** 按已选渠道和业务用途申请验证码。 */
  sendVerificationCode: (request: LowcodeVerificationRequest) => Promise<void>
}>

/** platform为公开平台门面；assertCurrent在页面实例释放后抛错，阻止迟到命令写回。 */
type PlatformAuthResourceInput = Readonly<{
  /** 提供平台级业务所需的适配能力。 */
  platform: PlatformAuthApi;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
}>

/** 一个命令视图的资源身份、可录入字段与提交/核验适配。 */
type PlatformAuthCommand = Readonly<{
  resourceId: string
  inputFields: readonly string[]
  submit: (row: DataRow, assertCurrent: () => void) => Promise<DataRow>
  verify?: (row: DataRow) => Promise<DataRow>
}>

/** 账号与企业注册各自构造提交内容和可回显的身份列，凭据只用于本次自动登录。 */
type RegistrationCommand = Readonly<{
  row: DataRow
  credentials: LowcodeLoginCredentials
  identity: DataRow
  assertCurrent: () => void
} & (
  | {label: '注册'; register: () => Promise<LowcodeRegistrationResult>}
  | {label: '注册租户'; register: (assertDispatch: () => undefined) => Promise<LowcodeEnterpriseRegistrationResult>}
)>

/** 企业只认一行，个人沿用账号注册协议。增加命令类型须在此声明对应的回执判定。 */
async function registrationConfirmed(input: RegistrationCommand, assertDispatch: () => undefined): Promise<boolean> {
  switch (input.label) {
    case '注册租户':
      return (await input.register(assertDispatch)).raw === 1
    case '注册': {
      const {raw} = await input.register()
      return raw !== false && raw !== null && raw !== undefined && (typeof raw !== 'string' || Boolean(raw.trim()))
        && (typeof raw !== 'object' || Object.keys(raw).length > 0)
    }
  }
}

/** 注册请求已发出但结果无法判定；保留原捕获，登录不能确认原注册。 */
class PlatformAuthUnknown extends Error {}

const channels = ['EMAIL', 'MOBILE'] as const
const sexes = ['F', 'M'] as const
const scenes = ['REGISTER', 'REGISTER_ENT'] as const

function text(row: DataRow, field: string): string {
  const value = row[field]
  return typeof value === 'string' ? value : ''
}

function required(row: DataRow, field: string, label: string): string {
  const value = text(row, field).trim()
  if (!value) throw new Error(`${label}不能为空`)
  return value
}

function oneOf<T extends string>(row: DataRow, field: string, allowed: readonly T[]): T {
  const value = text(row, field)
  const matched = allowed.find(candidate => candidate === value)
  if (matched === undefined) throw new Error(`${field} 取值无效`)
  return matched
}

function password(row: DataRow, field: string): string {
  const value = text(row, field)
  if (!value) throw new Error('密码不能为空')
  if (value.length < 6) throw new Error('密码至少 6 位')
  return value
}

/** 服务端已应答的业务拒绝是明确失败；无应答、超时或应答不可解析时结果未知。 */
function classifyRegistration(error: unknown, label: string): Error {
  // AjaxResult.Code 为 Java Integer。协议值损坏时不能按明确拒绝解锁重提。
  if (error instanceof LowcodeApiError && error.code !== 0 && Number.isInteger(error.code)
    && error.code >= -2147483648 && error.code <= 2147483647) return error
  const reason = error instanceof Error ? error.message : String(error)
  return new PlatformAuthUnknown(`${label}结果未知（${reason}）；不会重复提交，请联系平台核对原注册`)
}

/** 将公开企业目录与认证类命令装配到登录前的资源视图。 */
export class PlatformAuthResource {
  /** 本次服务装配所依赖的资源集合。 */
  static readonly resources = Object.freeze({
    enterpriseCatalog: 'platform:enterprise-catalog',
    login: 'platform:login',
    userRegistration: 'platform:user-registration',
    enterpriseRegistration: 'platform:enterprise-registration',
    verificationCode: 'platform:verification-code',
  } as const)

  /** 限定公开场景与认证命令所用的宿主依赖。 */
  constructor(private readonly input: PlatformAuthResourceInput) {}

  /** 公开企业目录；行只含身份、名称与英文简称。 */
  enterpriseCatalog(view: DataView): BindReadonlyCommandQueryOptions {
    const resource = {resourceType: 'logical-view', resourceId: PlatformAuthResource.resources.enterpriseCatalog}
    const guard = () => this.#guard(view, resource)
    return {resource, guard, loadRows: async () => {
      const items = await this.input.platform.listEnterprises()
      guard()
      return items.map(item => ({id: item.id, name: item.name, shortName: item.shortName}))
    }}
  }

  /** 登录命令：会话由平台门面保存，回执只含命令键、企业与账号。 */
  login(view: DataView): BindCommandSubmitOptions {
    return this.#command(view, {resourceId: PlatformAuthResource.resources.login, inputFields: ['enterpriseName', 'account', 'password'],
      submit: async row => {
        const credentials = {enterpriseName: required(row, 'enterpriseName', '企业'), account: required(row, 'account', '登录账号'), password: text(row, 'password')}
        if (!credentials.password) throw new Error('密码不能为空')
        await this.input.platform.login(credentials)
        return {commandId: row['commandId'], enterpriseName: credentials.enterpriseName, account: credentials.account, outcome: 'signed-in'}
      }})
  }

  /** 注册账号后以同账号登录；登录失败时回执为已注册并说明原因。 */
  userRegistration(view: DataView): BindCommandSubmitOptions {
    const credentials = (row: DataRow): LowcodeLoginCredentials => ({enterpriseName: required(row, 'enterpriseName', '企业英文简称'),
      account: required(row, 'account', '登录账号'), password: password(row, 'password')})
    const identity = (login: LowcodeLoginCredentials): DataRow => ({enterpriseName: login.enterpriseName, account: login.account})
    return this.#command(view, {resourceId: PlatformAuthResource.resources.userRegistration,
      inputFields: ['enterpriseName', 'account', 'displayName', 'sex', 'channel', 'contact', 'verificationCode', 'password', 'confirmPassword'],
      submit: async (row, assertCurrent) => {
        const login = credentials(row), channel = oneOf(row, 'channel', channels), contact = required(row, 'contact', '验证账号')
        if (text(row, 'confirmPassword') !== login.password) throw new Error('两次密码不一致')
        const registration = {enterpriseName: login.enterpriseName, account: login.account, password: login.password,
          displayName: required(row, 'displayName', '显示名称'), sex: oneOf(row, 'sex', sexes), channel,
          phone: channel === 'MOBILE' ? contact : '', email: channel === 'EMAIL' ? contact : '',
          verificationCode: required(row, 'verificationCode', '验证码')}
        return this.#registerAndSignIn({row, credentials: login, identity: identity(login), assertCurrent,
          label: '注册', register: () => this.input.platform.registerUser(registration)})
      },
      verify: this.#verifyRegistration})
  }

  /** 注册租户后以管理员登录；新企业待审核时登录失败，回执为已注册并说明原因。 */
  enterpriseRegistration(view: DataView): BindCommandSubmitOptions {
    const credentials = (row: DataRow): LowcodeLoginCredentials => ({enterpriseName: required(row, 'domainKey', '企业英文简称'),
      account: required(row, 'administratorAccount', '管理员账号'), password: password(row, 'administratorPassword')})
    const identity = (login: LowcodeLoginCredentials): DataRow => ({domainKey: login.enterpriseName, administratorAccount: login.account})
    return this.#command(view, {resourceId: PlatformAuthResource.resources.enterpriseRegistration,
      inputFields: ['domainKey', 'englishName', 'chineseName', 'chineseShortName', 'administratorAccount', 'administratorPassword', 'channel', 'verificationAccount', 'verificationCode'],
      submit: async (row, assertCurrent) => {
        const login = credentials(row), channel = oneOf(row, 'channel', channels), account = required(row, 'verificationAccount', '验证账号')
        const registration = {domainKey: login.enterpriseName, administratorAccount: login.account, administratorPassword: login.password,
          englishName: required(row, 'englishName', '企业英文名称'), chineseName: required(row, 'chineseName', '企业中文名称'),
          chineseShortName: required(row, 'chineseShortName', '企业中文简称'), channel, verificationAccount: account,
          verificationCode: required(row, 'verificationCode', '验证码'),
          phone: channel === 'MOBILE' ? account : '', email: channel === 'EMAIL' ? account : ''}
        return this.#registerAndSignIn({row, credentials: login, identity: identity(login), assertCurrent,
          label: '注册租户', register: assertDispatch => this.input.platform.registerEnterprise({...registration, assertCurrent: assertDispatch})})
      },
      verify: this.#verifyRegistration})
  }

  /** 发送验证码；可重复发送，失败一律视为明确失败。 */
  verificationCode(view: DataView): BindCommandSubmitOptions {
    return this.#command(view, {resourceId: PlatformAuthResource.resources.verificationCode, inputFields: ['enterpriseName', 'channel', 'account', 'scene'],
      submit: async row => {
        const scene = oneOf(row, 'scene', scenes)
        const recipient = {channel: oneOf(row, 'channel', channels), account: required(row, 'account', '验证账号')}
        await this.input.platform.sendVerificationCode(scene === 'REGISTER'
          ? {...recipient, scene, enterpriseName: required(row, 'enterpriseName', '企业英文简称')}
          : {...recipient, scene})
        return {commandId: row['commandId'], outcome: 'sent'}
      }})
  }

  #guard(view: DataView, resource: Readonly<{resourceType: string; resourceId: string}>): void {
    this.input.assertCurrent()
    const table = view.dataTable
    if (view.destroyed || table?.resourceType !== resource.resourceType || table.resourceId !== resource.resourceId || table.modelBinding) {
      throw new Error(`PLATFORM_AUTH_SCOPE: ${resource.resourceId} 资源视图已失效`)
    }
  }

  #command(view: DataView, command: PlatformAuthCommand): BindCommandSubmitOptions {
    const resource = {resourceType: 'command', resourceId: command.resourceId} as const
    const guard = () => {
      this.#guard(view, resource)
      if (view.primaryKey !== 'commandId') throw new Error(`PLATFORM_AUTH_SCOPE: ${command.resourceId} 命令键须为 commandId`)
    }
    const verify = command.verify
    guard()
    return {resource, guard, inputFields: command.inputFields, createKey: () => crypto.randomUUID(), submit: row => command.submit(row, guard),
      ...(verify === undefined
        ? {verify: () => Promise.resolve(undefined)}
        : {verify, isUnconfirmed: (error: unknown) => error instanceof PlatformAuthUnknown, allowAbandonUnconfirmed: false})}
  }

  /** 注册回执属于原命令。只有原页面、原视图及派发时的认证状态仍有效，才可接续自动登录。 */
  async #registerAndSignIn(input: RegistrationCommand): Promise<DataRow> {
    const authenticationIsCurrent = this.input.platform.captureAuthenticationScope()
    // 只在同步守卫确实拦住派发时确认未提交。不能用应答时的页面状态倒推。
    let withheld: Error | undefined
    const assertDispatch = (): undefined => {
      try {
        input.assertCurrent()
        if (!authenticationIsCurrent()) throw new Error('登录状态已变化，未提交企业申请')
      } catch (error) {
        withheld = error instanceof Error ? error : new Error('入驻页已失效，未提交企业申请')
        throw withheld
      }
    }
    let confirmed: boolean
    try {confirmed = await registrationConfirmed(input, assertDispatch)}
    catch (error) {throw withheld ?? classifyRegistration(error, input.label)}
    if (!confirmed) {
      throw new PlatformAuthUnknown(`${input.label}结果未知，未取得有效回执，请联系平台核对原注册`)
    }
    const receipt = {commandId: input.row['commandId'], ...input.identity}
    try {
      input.assertCurrent()
      if (!authenticationIsCurrent()) {
        return {...receipt, outcome: 'registered', message: '登录状态已变化，已跳过本次自动登录。'}
      }
      await this.input.platform.login(input.credentials)
      return {...receipt, outcome: 'signed-in', message: ''}
    } catch (error) {
      return {...receipt, outcome: 'registered', message: error instanceof Error ? error.message : String(error)}
    }
  }

  /** 原注册尚无权威查证入口。返回空会被命令视图解释为未生效并允许重发。 */
  #verifyRegistration(): Promise<never> {
    return Promise.reject(new PlatformAuthUnknown('注册结果仍未确认，请联系平台核对原注册，不会重复提交'))
  }
}
