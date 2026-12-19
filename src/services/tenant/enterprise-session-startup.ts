/**
 * @module app:services/tenant/enterprise-session-startup
 * 职责：在首次导航前读取本标签页会话并处理本地格式损坏。
 * 边界：只处理已知格式异常，续期与服务权限仍由正式入口判定。
 * AI用途：核对需要重新登录时一次性提示的来源。
 */
import type { InjectionKey } from 'vue'
import { LowcodePersistedSessionError, type LowcodeApi, type LowcodeSession } from '@/platform-adapters/api'

/** 损坏的本标签页会话所产生的一次性登录提示。 */
export const LOGIN_STARTUP_NOTICE: InjectionKey<() => string | undefined> = Symbol('login-startup-notice')

/** 启动阶段恢复的会话或空值，以及本地会话损坏时的一次性登录提示。 */
type StartupSession = Readonly<{
  /** 启动时解析的当前认证会话。 */
  session: LowcodeSession | null;
  /** 启动时需要向登录人提示的信息。 */
  loginNotice?: string
}>

/** 在导航读取会话前恢复已证实的本地格式错误。续期、权限和服务故障由各自入口处理。 */
export function restoreEnterpriseSessionAtStartup(api: Pick<LowcodeApi, 'session' | 'application'>): StartupSession {
  let session: LowcodeSession | null
  try {
    session = api.session.get()
  } catch (cause) {
    if (!(cause instanceof LowcodePersistedSessionError)) throw cause
    api.application.clear()
    api.session.clear()
    return {session:null, loginNotice:'此标签页的登录记录已损坏，请重新登录。'}
  }
  return {session:session !== null && api.session.isAuthenticated() ? session : null}
}
