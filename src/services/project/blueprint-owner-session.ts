/**
 * @module app:services/project/blueprint-owner-session
 * 职责：记住当前工作区持有的蓝图 owner 租约、代次和 scope 令牌。
 * 边界：不导入 Vue，不签发租约，不查询或保存业务数据。认证上下文由调用方读入。
 * AI用途：追踪工作区切换后原租约、代次和应用执行域何时失效。
 */
import type { BlueprintOwnerLease } from '@/platform-adapters/project/blueprint-workspace/blueprint-owner-lease'

const NOT_HELD = '蓝图 DataView owner 当前未被同项目工作区持有'
const AUTH_SCOPE_MOVED = '蓝图 owner 认证请求作用域已变化'

/** 检查蓝图工作区租约时读取的会话标识及应用执行域。 */
export type BlueprintOwnerRequestScope = Readonly<{
  /** 当前会话发起蓝图请求使用的认证信息。 */
  token: string
  /** 明确指定请求关联的应用身份，独立于企业身份。 */
  appId: string | undefined
}>

/** 一次页面工作区对已签发租约的当前持有。停放后续接仍走签发器。 */
export class BlueprintOwnerSession {
  #lease: BlueprintOwnerLease | undefined
  #generation = 0
  #scopeToken: string | undefined
  readonly #readRequestScope: () => BlueprintOwnerRequestScope

  /** 每次校验从调用方读取最新请求域，避免沿用旧认证上下文。 */
  constructor(readRequestScope: () => BlueprintOwnerRequestScope) {
    this.#readRequestScope = readRequestScope
  }

  /** 本次持有的蓝图工作区租约。 */
  get lease(): BlueprintOwnerLease | undefined {
    return this.#lease
  }

  /** 标记本次会话轮次，识别失效操作。 */
  get generation(): number {
    return this.#generation
  }

  /** 把已取得或已续接的租约记为当前持有。代次取租约上的当前代次。 */
  hold(lease: BlueprintOwnerLease, scopeToken: string): void {
    this.#lease = lease
    this.#generation = lease.leaseGeneration
    this.#scopeToken = scopeToken
  }

  /**
   * 放下当前持有的 scope 令牌。retain 为 true 时仍记住这条租约，供场景版本历史续接；
   * 代次不在这里清零，释放后的旧操作仍因核验失败。
   */
  release(options: Readonly<{ retain: boolean }>): void {
    this.#scopeToken = undefined
    if (!options.retain) this.#lease = undefined
  }

  /** 当前租约仍由这次持有者握住，且认证令牌与执行应用未变。 */
  assertCurrent(lease: BlueprintOwnerLease): void {
    if (this.#lease !== lease || lease.leaseGeneration !== this.#generation || lease.assertCurrent === undefined) {
      throw new Error(NOT_HELD)
    }
    const requestScope = this.#readRequestScope()
    if (this.#scopeToken === undefined || requestScope.token !== this.#scopeToken || requestScope.appId !== lease.executionProjectId) {
      throw new Error(AUTH_SCOPE_MOVED)
    }
    lease.assertCurrent()
  }
}
