/**
 * @module app:platform-adapters/api/platform/permission/design/permission-design-mutation
 * 职责：构建权限设计变更所需的原始快照和幂等标识。
 * 边界：派发及回读由调用方沿原命令办理，不凭本地修改确认成功。
 * AI用途：核对授权配置保存时的写前状态与操作归属。
 */
/**
 * 权限设计态 mutation 命令 prepare：只 prepare 命令，不自动执行线上写入。
 * 调用方须持 preimage、journal 与 readback 后再由 provision 层执行；remove 能力须 preimage 存在目标。
 */
import { LowcodeApiError } from '../../../core/lowcode-api-error.js'
import { requiredText } from '../../../request-input-shared.js'
import type {
  PermissionDataObjectPolicy,
  PermissionDesignSnapshot,
  PermissionFeatureTag,
  PermissionObjectGrant,
} from './permission-design-api.js'

/** 保存规则变更所依赖的场景键、幂等键与写前状态。 */
type PermissionDesignMutationBase = Readonly<{
  /** 定位当前授权或运行快照所属的表单。 */
  formKey: string
  /** 用于识别同一次配置提交的请求键。 */
  idempotencyKey: string
  /** 记录本次修改前需要核对的原始值。 */
  preimage: PermissionDesignSnapshot
}>

/** 权限设计态 mutation 输入；capability 决定 change 形状与 targetId 解析规则。 */
export type PermissionDesignMutationInput =
  | (PermissionDesignMutationBase & Readonly<{
      /** 执行该配置变更需确认的维护能力。 */
      capability: 'upsert-feature-tag'
      /** 本次明确要求写入的策略差异。 */
      change: PermissionFeatureTag
    }>)
  | (PermissionDesignMutationBase & Readonly<{
      /** 执行该配置变更需确认的维护能力。 */
      capability: 'upsert-data-object-policy'
      /** 本次明确要求写入的策略差异。 */
      change: PermissionDataObjectPolicy
    }>)
  | (PermissionDesignMutationBase & Readonly<{
      /** 执行该配置变更需确认的维护能力。 */
      capability: 'upsert-object-grant'
      /** 本次明确要求写入的策略差异。 */
      change: PermissionObjectGrant
    }>)
  | (PermissionDesignMutationBase & Readonly<{
      /** 执行该配置变更需确认的维护能力。 */
      capability: 'remove-feature-tag' | 'remove-data-object-policy' | 'remove-object-grant'
      targetId: string
      /** 本次明确要求写入的策略差异。 */
      change: Readonly<{ reason: string }>
    }>)

/** 权限设计态 mutation 命令；risk 固定 high，journal/readback/compensation 均为强制约束。 */
export type PermissionDesignMutationCommand = Readonly<{
  /** 区分授权主体范围或配置操作的类型。 */
  kind: 'permission-design-mutation'
  /** 定位当前授权或运行快照所属的表单。 */
  formKey: string
  /** 执行该配置变更需确认的维护能力。 */
  capability: PermissionDesignMutationInput['capability']
  /** 在当前授权设计范围内定位变更目标。 */
  targetId: string
  /** 用于识别同一次配置提交的请求键。 */
  idempotencyKey: string
  /** 记录本次修改前需要核对的原始值。 */
  preimage: PermissionDesignSnapshot
  /** 本次明确要求写入的策略差异。 */
  change: PermissionDesignMutationInput['change']
  /** 提交前需要识别的影响范围。 */
  risk: 'high'
  /** 跟踪本次配置提交及核验进度的记录。 */
  journal: Readonly<{ required: true }>
  /** 按原对象标识核对变更后的正式记录。 */
  readback: Readonly<{ required: true; formKey: string }>
  /** 原提交需要补偿时使用的处理依据。 */
  compensation: Readonly<{
    kind: 'restore-permission-design-snapshot'
    preimage: PermissionDesignSnapshot
  }>
}>

function mutationTargetId(input: PermissionDesignMutationInput): string {
  if (input.capability === 'upsert-feature-tag') return requiredText(input.change.tagId, 'tagId')
  if (input.capability === 'upsert-data-object-policy') return requiredText(input.change.policyId, 'policyId')
  if (input.capability === 'upsert-object-grant') return requiredText(input.change.grantId, 'grantId')
  return requiredText(input.targetId, 'targetId')
}

function assertRemoveTarget(input: PermissionDesignMutationInput, targetId: string): void {
  if (input.capability === 'remove-feature-tag') {
    if (!input.preimage.featureTags.some(item => item.tagId === targetId)) {
      throw new LowcodeApiError(0, `功能标签不存在：${targetId}`)
    }
  } else if (input.capability === 'remove-data-object-policy') {
    if (!input.preimage.dataObjectPolicies.some(item => item.policyId === targetId)) {
      throw new LowcodeApiError(0, `数据对象权限不存在：${targetId}`)
    }
  } else if (input.capability === 'remove-object-grant') {
    if (!input.preimage.grants.some(item => item.grantId === targetId)) {
      throw new LowcodeApiError(0, `对象授权不存在：${targetId}`)
    }
  }
}

/** 校验 preimage FormKey 与 remove 目标存在性后组装 mutation 命令；不发起 HTTP 写入。 */
export function preparePermissionDesignMutation(
  input: PermissionDesignMutationInput,
): PermissionDesignMutationCommand {
  const formKey = requiredText(input.formKey, 'formKey')
  const idempotencyKey = requiredText(input.idempotencyKey, 'idempotencyKey')
  if (input.preimage.formKey !== formKey) {
    throw new LowcodeApiError(0, '权限设计 mutation 与写前镜像 FormKey 不一致')
  }
  const targetId = mutationTargetId(input)
  assertRemoveTarget(input, targetId)
  return {
    kind: 'permission-design-mutation',
    formKey,
    capability: input.capability,
    targetId,
    idempotencyKey,
    preimage: input.preimage,
    change: input.change,
    risk: 'high',
    journal: { required: true },
    readback: { required: true, formKey },
    compensation: { kind: 'restore-permission-design-snapshot', preimage: input.preimage },
  }
}
