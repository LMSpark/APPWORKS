/**
 * @module app:platform-adapters/api/platform/permission/design/permission-design-api
 * 职责：读取功能标签、对象策略和授权配置，并准备设计变更。
 * 边界：设计操作不能替代原行权限，准备命令不表示服务已写入。
 * AI用途：定位授权规则维护所需的查询和变更前提。
 */
/**
 * 权限设计态只读 API：按 formKey 拉取功能标签、数据对象策略与对象授权快照。
 * 变更须走 {@link prepareMutation}，与 runtime 入口分离；无法解析的 granttype 记入 diagnostics。
 */
import type { HttpClientBase } from '@spark-appworks/spark-utils'

import {
  PermissionDesignReader,
  permissionList,
  permissionText,
  requiredPermissionText,
} from '../permission-wire.js'
import {
  preparePermissionDesignMutation,
  type PermissionDesignMutationCommand,
  type PermissionDesignMutationInput,
} from './permission-design-mutation.js'

/** 功能标签节点；对应 _Base_FunctionNode。 */
export type PermissionFeatureTag = Readonly<{
  /** 唯一定位当前功能标签。 */
  tagId: string
  /** 定位上级功能标签。 */
  parentId: string
  /** 功能标签在配置中的可读名称。 */
  title: string
  /** 目录或标签所附的用途说明。 */
  description: string
  /** 区分正式对象的业务编码。 */
  code: string
  /** 同一父级下的排列顺序。 */
  order: number
}>

/** 数据对象字段级策略；对应 Base_FunctionDetail。 */
export type PermissionDataObjectPolicy = Readonly<{
  /** 定位原数据对象策略的标识。 */
  policyId: string
  /** 当前策略所属功能标签的标识。 */
  featureTagId: string
  /** 关联策略或目录项所指向的资源名。 */
  resourceName: string
  /** 限定对象策略所作用的数据库。 */
  databaseName: string
  /** 配置为可读的字段范围。 */
  readableFields: readonly string[]
  /** 配置为可编辑的字段范围。 */
  editableFields: readonly string[]
  /** 按策略需要脱敏展示的字段。 */
  maskedFields: readonly string[]
  /** 限定可查看记录的过滤条件。 */
  showFilter: string
  /** 约束新增记录的配置条件。 */
  addFilter: string
  /** 限定允许编辑记录的策略条件。 */
  editFilter: string
  /** 限定允许删除记录的策略条件。 */
  deleteFilter: string
  /** 保存时须核对的策略条件。 */
  saveFilter: string
}>

/** 组织范围；fixed-organization 或 business-field-organization 二选一，否则 unscoped。 */
export type PermissionGrantOrganizationScope =
  | Readonly<{
    /** 区分授权主体范围或配置操作的类型。 */
    kind: 'unscoped'
  }>
  | Readonly<{
    /** 区分授权主体范围或配置操作的类型。 */
    kind: 'fixed-organization'; organizationId: string }>
  | Readonly<{
    /** 区分授权主体范围或配置操作的类型。 */
    kind: 'business-field-organization'; field: string }>

/** 服务端对象授权配置；对应 FunctionNodeAuth，不派生前端角色或运行权限。 */
export type PermissionObjectGrant = Readonly<{
  /** 用于回读原授权关系的正式标识。 */
  grantId: string
  /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */
  pageId: string
  /** 本条授权涉及的功能标签标识集合。 */
  featureTagIds: readonly string[]
  /** 正式授权记录指向的主体集合。 */
  subjectIds: readonly string[]
  /** 限定本条配置的组织范围。 */
  organizationScope: PermissionGrantOrganizationScope
  /** 关联授权适用的业务对象。 */
  businessId: string
  /** 标记该项授权配置是否启用。 */
  enabled: boolean
  /** 服务端 granttype 的数值；无效输入为 null，未识别码保留并记入 diagnostics。 */
  rawGrantType: number | null
}>

/** 权限设计态完整快照；作为 mutation 写前镜像与读回验收基准。 */
export type PermissionDesignSnapshot = Readonly<{
  /** 定位当前授权或运行快照所属的表单。 */
  formKey: string
  /** 表单登记的功能标签集合。 */
  featureTags: readonly PermissionFeatureTag[]
  /** 按功能标签关联的数据对象策略。 */
  dataObjectPolicies: readonly PermissionDataObjectPolicy[]
  /** 需要逐项维护和核对的授权关系。 */
  grants: readonly PermissionObjectGrant[]
  /** 记录配置解析或完整性检查中的问题。 */
  diagnostics: readonly string[]
}>

const FEATURE_TAG_TABLE = '_Base_FunctionNode'
const POLICY_TABLE = 'Base_FunctionDetail'
const GRANT_TABLE = 'FunctionNodeAuth'

function finiteNumber(value: unknown): number {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

function parseGrantType(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function organizationScope(row: Record<string, unknown>): PermissionGrantOrganizationScope {
  const organizationId = permissionText(row['masterId'])
  if (organizationId) return { kind: 'fixed-organization', organizationId }
  const field = permissionText(row['mastervaluefield'])
  if (field) return { kind: 'business-field-organization', field }
  return { kind: 'unscoped' }
}

function featureTag(row: Record<string, unknown>): PermissionFeatureTag {
  return {
    tagId: requiredPermissionText(row['rowid'], '功能标签 rowid'),
    parentId: permissionText(row['prowid']),
    title: requiredPermissionText(row['Nodetext'], '功能标签 Nodetext'),
    description: permissionText(row['desc']),
    code: permissionText(row['FunCode']),
    order: finiteNumber(row['ordidx']),
  }
}

function dataObjectPolicy(row: Record<string, unknown>): PermissionDataObjectPolicy {
  return {
    policyId: requiredPermissionText(row['rowid'], '数据对象权限 rowid'),
    featureTagId: requiredPermissionText(row['FunId'], '数据对象权限 FunId'),
    resourceName: requiredPermissionText(row['ConName'], '数据对象权限 ConName'),
    databaseName: permissionText(row['DbName']),
    readableFields: permissionList(row['AllowShowFields']),
    editableFields: permissionList(row['AllowEditFields']),
    maskedFields: permissionList(row['DesensitizationFields']),
    showFilter: permissionText(row['ShowFilter']),
    addFilter: permissionText(row['AllowAddFilter']),
    editFilter: permissionText(row['AllowEditFilter']),
    deleteFilter: permissionText(row['AllowDeleteFilter']),
    saveFilter: permissionText(row['EditDataSaveFilter']),
  }
}

function objectGrant(row: Record<string, unknown>): PermissionObjectGrant {
  return {
    grantId: requiredPermissionText(row['rowid'], '权限授权 rowid'),
    pageId: requiredPermissionText(row['pageID'], '权限授权 pageID'),
    featureTagIds: permissionList(row['functionoption']),
    subjectIds: permissionList(row['QID']),
    organizationScope: organizationScope(row),
    businessId: permissionText(row['businessId']),
    enabled: row['status'] === undefined || finiteNumber(row['status']) === 1,
    rawGrantType: parseGrantType(row['granttype']),
  }
}

/** 权限设计态门面；只读拉取与 mutation 命令 prepare，不执行线上写入。 */
export class PermissionDesignApi {
  private readonly reader: PermissionDesignReader

  /** 接入设计配置读取与变更准备所需的服务客户端。 */
  public constructor(http: HttpClientBase) {
    this.reader = new PermissionDesignReader(http)
  }

  /** 按参数字段从原行取得输入值。 */
  public async read(formKey: string): Promise<PermissionDesignSnapshot> {
    const normalizedFormKey = requiredPermissionText(formKey, 'formKey')
    const [featureTagRows, grantRows] = await Promise.all([
      this.reader.readTable(FEATURE_TAG_TABLE, 'prowid', normalizedFormKey),
      this.reader.readTable(GRANT_TABLE, 'pageID', normalizedFormKey),
    ])
    const featureTags = featureTagRows.map(featureTag)
    const policyRows = await Promise.all(
      featureTags.map((tag) => this.reader.readTable(POLICY_TABLE, 'FunId', tag.tagId)),
    )
    const grants = grantRows.map(objectGrant)
    const diagnostics = grants
      .filter((grant) => grant.rawGrantType !== 0 && grant.rawGrantType !== 1 && grant.rawGrantType !== 2)
      .map((grant) => `授权 ${grant.grantId} 的 granttype 无法解析`)
    return {
      formKey: normalizedFormKey,
      featureTags,
      dataObjectPolicies: policyRows.flat().map(dataObjectPolicy),
      grants,
      diagnostics,
    }
  }

  /** 按当前配置和维护许可准备待提交变更。 */
  public prepareMutation(input: PermissionDesignMutationInput): PermissionDesignMutationCommand {
    return preparePermissionDesignMutation(input)
  }
}
