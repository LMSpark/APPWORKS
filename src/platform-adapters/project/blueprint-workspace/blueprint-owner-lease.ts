/**
 * @module app:lowcode/project/blueprint-owner-lease
 * 职责：按工作区与 scope key 签发蓝图 DataView owner 租约，代次只在这里递增。
 * 边界：不持有 Vue 状态，不查询或保存业务数据。调用方传入认证作用域与项目身份核验。
 * 另一认证上下文不能续接；已被其他工作区接管则失败。
 * AI用途：续接停放工作区时核对指纹、项目与原代次，文件操作须捕获本次租约。
 */
import type { NativePageRuntimeSession } from '@spark-appworks/spark-app'
import type { PageRuntime, ProjectWorkspace } from '@spark-appworks/spark-project-model'
import type { PageToolFileBindingScope } from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'

const HELD_BY_OTHER_WORKSPACE = '蓝图 DataView owner 当前未被同项目工作区持有'
const STALE_OPERATION = 'PAGE_TOOL_FILE_VIEW_STALE: 原工作区租约已失效'
const AUTH_SCOPE_REJECTED = 'DEV_SYSTEM_OWNER_AUTH_SCOPE: 同项目存在另一认证上下文的待处理 owner；拒绝交叉续接'
const AUTH_SCOPE_CHANGED = 'DEV_SYSTEM_OWNER_AUTH_SCOPE: owner 核验期间认证上下文或租约已变化'
const LEASE_TAKEN_OVER = 'DEV_SYSTEM_OWNER_LEASE_ACTIVE: 同项目 DataView owner 已被其他工作区接管'

/** 一次已签发的蓝图 owner 租约。attachment 由取得租约的调用方持有，停放后随租约续接。 */
export class BlueprintOwnerLease {
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: (() => void) | undefined = undefined
  /** 当前持有该 owner 的工作区实例所做的完整租约核验；取得时设置，释放时清除。 */
  holderCheck: (() => void) | undefined = undefined
  /** 在当前执行范围定位原始操作对象的键。 */
  readonly key: string
  /** 当前租用方使用的项目工作区。 */
  readonly workspace: ProjectWorkspace
  /** 核对租用前后执行范围是否一致。 */
  readonly scopeFingerprint: string
  /** 实际承载本次操作的应用标识。 */
  readonly executionProjectId: string
  /** 识别同一工作区不同租用轮次的编号。 */
  leaseGeneration: number
  /** 租用期间绑定的页面运行实例。 */
  readonly runtime: PageRuntime
  /** 当前租用的项目编辑会话。 */
  readonly session: NativePageRuntimeSession
  /** 本次登记所持有的项目蓝图实例。 */
  readonly blueprint: BlueprintWorkspaceDataView
  /** 与当前蓝图持有者配套的附加绑定。 */
  readonly attachment: object

  /** 由签发器传入工作区、执行域和代次，关联原运行会话及附件。 */
  constructor(input: Readonly<{
    key: string
    workspace: ProjectWorkspace
    scopeFingerprint: string
    executionProjectId: string
    leaseGeneration: number
    runtime: PageRuntime
    session: NativePageRuntimeSession
    blueprint: BlueprintWorkspaceDataView
    attachment: object
  }>) {
    this.key = input.key
    this.workspace = input.workspace
    this.scopeFingerprint = input.scopeFingerprint
    this.executionProjectId = input.executionProjectId
    this.leaseGeneration = input.leaseGeneration
    this.runtime = input.runtime
    this.session = input.session
    this.blueprint = input.blueprint
    this.attachment = input.attachment
  }
}

/** 首次登记工作区所需的执行域、运行实例、视图及附属状态。 */
export type AcquireBlueprintOwnerLeaseInput = Readonly<{
  /** 在当前执行范围定位原始操作对象的键。 */
  key: string
  /** 当前租用方使用的项目工作区。 */
  workspace: ProjectWorkspace
  /** 核对租用前后执行范围是否一致。 */
  scopeFingerprint: string
  /** 实际承载本次操作的应用标识。 */
  executionProjectId: string
  /** 租用期间绑定的页面运行实例。 */
  runtime: PageRuntime
  /** 当前租用的项目编辑会话。 */
  session: NativePageRuntimeSession
  /** 本次登记所持有的项目蓝图实例。 */
  blueprint: BlueprintWorkspaceDataView
  /** 与当前蓝图持有者配套的附加绑定。 */
  attachment: object
}>

/** 续接时提供原停放代次、身份复核和新持有者的检查回调。 */
export type ResumeBlueprintOwnerLeaseInput = Readonly<{
  /** 准备恢复的原始工作区租约。 */
  lease: BlueprintOwnerLease
  /** 暂时退出时保留的租约轮次。 */
  parkedGeneration: number
  /** 恢复时与原执行域核对的标记。 */
  fingerprint: string
  /** 实际承载本次操作的应用标识。 */
  executionProjectId: string
  /** 在指纹核验之后读取当前认证上下文，避免提前读取掩盖交叉续接失败。 */
  scopeUnchanged: () => boolean
  /** 在代次核验之后确认项目与运行时身份。 */
  confirmIdentity: () => void
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
  /** 恢复前检查原持有者仍可接管实例。 */
  holderCheck: () => void
}>

/** 蓝图 owner 租约的唯一签发器。登记表与代次不向页面暴露。 */
export class BlueprintOwnerLeaseIssuer {
  readonly #bundles = new WeakMap<ProjectWorkspace, Map<string, BlueprintOwnerLease>>()
  #generation = 0

  /** 按目标身份查找已有租约。 */
  find(workspace: ProjectWorkspace, key: string): BlueprintOwnerLease | undefined {
    return this.#bundles.get(workspace)?.get(key)
  }

  /** 按当前项目与执行域取得蓝图操作权。 */
  acquire(input: AcquireBlueprintOwnerLeaseInput): BlueprintOwnerLease {
    if (this.find(input.workspace, input.key)) throw new Error(LEASE_TAKEN_OVER)
    const byScope = this.#bucket(input.workspace)
    const lease = new BlueprintOwnerLease({...input, leaseGeneration: ++this.#generation})
    byScope.set(input.key, lease)
    return lease
  }

  /**
   * 续接已停放的租约。顺序固定：认证指纹、登记身份与当前作用域、代次、项目身份，然后才递增代次。
   * 另一认证上下文拒绝交叉续接；代次已变表示已被其他工作区接管。
   */
  resume(input: ResumeBlueprintOwnerLeaseInput): number {
    const lease = input.lease
    if (lease.scopeFingerprint !== input.fingerprint || lease.executionProjectId !== input.executionProjectId) {
      throw new Error(AUTH_SCOPE_REJECTED)
    }
    const assertParked = () => {
      if (!input.scopeUnchanged() || this.find(lease.workspace, lease.key) !== lease) throw new Error(AUTH_SCOPE_CHANGED)
      if (lease.leaseGeneration !== input.parkedGeneration || lease.holderCheck || lease.assertCurrent) {
        throw new Error(LEASE_TAKEN_OVER)
      }
    }
    assertParked()
    input.confirmIdentity()
    assertParked()
    lease.leaseGeneration = ++this.#generation
    lease.assertCurrent = input.assertCurrent
    lease.holderCheck = input.holderCheck
    return lease.leaseGeneration
  }

  /** 只解除仍指向原租约的登记，迟到释放不得移除同键新持有者。 */
  release(lease: BlueprintOwnerLease): void {
    const byScope = this.#bundles.get(lease.workspace)
    if (byScope?.get(lease.key) !== lease) return
    byScope.delete(lease.key)
    lease.assertCurrent = undefined
    lease.holderCheck = undefined
    if (byScope.size === 0) this.#bundles.delete(lease.workspace)
  }

  /** 使用前核对本次租约仍由调用者持有。 */
  assertHeld(lease: BlueprintOwnerLease): void {
    const check = lease.holderCheck
    if (!check || this.find(lease.workspace, lease.key) !== lease) throw new Error(HELD_BY_OTHER_WORKSPACE)
    const generation = lease.leaseGeneration
    check()
    if (lease.leaseGeneration !== generation || lease.holderCheck !== check
      || this.find(lease.workspace, lease.key) !== lease) throw new Error(STALE_OPERATION)
  }

  /** 为异步操作保留执行域与租约轮次。 */
  captureOperation(lease: BlueprintOwnerLease): () => void {
    this.assertHeld(lease)
    const generation = lease.leaseGeneration
    return () => {
      if (lease.leaseGeneration !== generation) throw new Error(STALE_OPERATION)
      this.assertHeld(lease)
    }
  }

  /** 限定当前持有者可操作的页面文件范围。 */
  pageFileScope(lease: BlueprintOwnerLease): PageToolFileBindingScope {
    return {
      assertCurrent: () => this.assertHeld(lease),
      captureOperationScope: () => this.captureOperation(lease),
    }
  }

  #bucket(workspace: ProjectWorkspace): Map<string, BlueprintOwnerLease> {
    const existing = this.#bundles.get(workspace)
    if (existing) return existing
    const created = new Map<string, BlueprintOwnerLease>()
    this.#bundles.set(workspace, created)
    return created
  }
}

/** 认证令牌的 scope 指纹。算法与十六进制输出保持不变，调用时机仍由取得或续接租约的一方决定。 */
export async function fingerprintBlueprintOwnerScope(token: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('')
}
