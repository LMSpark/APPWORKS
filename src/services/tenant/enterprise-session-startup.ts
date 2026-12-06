import type { InjectionKey } from 'vue'
import { LowcodePersistedSessionError, type LowcodeApi, type LowcodeSession } from '@/platform-adapters/api'

/** 损坏的本标签页会话所产生的一次性登录提示。 */
export const LOGIN_STARTUP_NOTICE: InjectionKey<() => string | undefined> = Symbol('login-startup-notice')

type StartupSession = Readonly<{session: LowcodeSession | null; loginNotice?: string}>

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
