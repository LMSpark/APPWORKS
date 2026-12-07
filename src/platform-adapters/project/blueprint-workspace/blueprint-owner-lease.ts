/**
 * @module app:lowcode/project/blueprint-owner-lease
 * 职责：按工作区与 scope key 签发蓝图 DataView owner 租约，代次只在这里递增。
 * 边界：不持有 Vue 状态，不查询或保存业务数据。调用方传入认证作用域与项目身份核验。
 * 另一认证上下文不能续接；已被其他工作区接管则失败。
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
  assertCurrent: (() => void) | undefined = undefined
  /** 当前持有该 owner 的工作区实例所做的完整租约核验；取得时设置，释放时清除。 */
  holderCheck: (() => void) | undefined = undefined
  readonly key: string
  readonly workspace: ProjectWorkspace
  readonly scopeFingerprint: string
  readonly executionProjectId: string
  leaseGeneration: number
  readonly runtime: PageRuntime
  readonly session: NativePageRuntimeSession
  readonly blueprint: BlueprintWorkspaceDataView
  readonly attachment: object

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

export type AcquireBlueprintOwnerLeaseInput = Readonly<{
  key: string
  workspace: ProjectWorkspace
  scopeFingerprint: string
  executionProjectId: string
  runtime: PageRuntime
  session: NativePageRuntimeSession
  blueprint: BlueprintWorkspaceDataView
  attachment: object
}>

export type ResumeBlueprintOwnerLeaseInput = Readonly<{
  lease: BlueprintOwnerLease
  parkedGeneration: number
  fingerprint: string
  executionProjectId: string
  /** 在指纹核验之后读取当前认证上下文，避免提前读取掩盖交叉续接失败。 */
  scopeUnchanged: () => boolean
  /** 在代次核验之后确认项目与运行时身份。 */
  confirmIdentity: () => void
  assertCurrent: () => void
  holderCheck: () => void
}>

/** 蓝图 owner 租约的唯一签发器。登记表与代次不向页面暴露。 */
export class BlueprintOwnerLeaseIssuer {
  readonly #bundles = new WeakMap<ProjectWorkspace, Map<string, BlueprintOwnerLease>>()
  #generation = 0

  find(workspace: ProjectWorkspace, key: string): BlueprintOwnerLease | undefined {
    return this.#bundles.get(workspace)?.get(key)
  }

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
    if (this.#bundles.get(lease.workspace)?.get(lease.key) !== lease || !input.scopeUnchanged()) {
      throw new Error(AUTH_SCOPE_CHANGED)
    }
    if (lease.leaseGeneration !== input.parkedGeneration) throw new Error(LEASE_TAKEN_OVER)
    input.confirmIdentity()
    lease.leaseGeneration = ++this.#generation
    lease.assertCurrent = input.assertCurrent
    lease.holderCheck = input.holderCheck
    return lease.leaseGeneration
  }

  /** 按 scope key 解除登记。停放中的待处理操作不调用本方法。 */
  release(lease: BlueprintOwnerLease): void {
    const byScope = this.#bundles.get(lease.workspace)
    byScope?.delete(lease.key)
    if (byScope?.size === 0) this.#bundles.delete(lease.workspace)
  }

  assertHeld(lease: BlueprintOwnerLease): void {
    const check = lease.holderCheck
    if (!check) throw new Error(HELD_BY_OTHER_WORKSPACE)
    check()
  }

  captureOperation(lease: BlueprintOwnerLease): () => void {
    this.assertHeld(lease)
    const generation = lease.leaseGeneration
    return () => {
      if (lease.leaseGeneration !== generation) throw new Error(STALE_OPERATION)
      this.assertHeld(lease)
    }
  }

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
