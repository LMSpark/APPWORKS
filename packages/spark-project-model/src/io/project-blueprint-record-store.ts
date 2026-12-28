/**
 * @module @spark-appworks/spark-project-model:io/project-blueprint-record-store
 * 职责：通过注入的 SPARK Data owner 读取蓝图记录并确认节点命令回读。
 * 边界：宿主提供已注册模型身份；凭据仍由原查询 owner 持有，不由 source 重建。
 * AI用途：使用正式四组记录编辑蓝图，区分业务保存、授权读取和文档任务提交。
 */
import { DataViewFilter } from '@spark-appworks/spark-data'
import type { DataSpaceQueryIdentity, DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {
  validateProjectBlueprintRecords,
  type ProjectBlueprintRecord,
} from '../blueprint/project-blueprint-record'
import { decodeProjectBlueprintRows, encodeProjectBlueprintFields } from './project-blueprint-record-codec'

export const PROJECT_BLUEPRINT_MUTABLE_FIELDS = [
  'name', 'funCode', 'FunName', 'FunOrderValue', 'prowid', 'NavigationImageWxz', 'MobileUrl',
  'IsShowChildItem', 'BeginGroup', 'NavigationShowType', 'ChildItemLocation', 'HorizontalAlignment',
  'memo',
  'htmlDesc',
  'conid',
  'conType',
  'DifficultyFactor',
  'Manhour',
  'Number',
  'Sum',
  'Total',
  'personCharge',
  'status',
  'NavigationUrl',
  'VersionId',
  'IsShowAtNav',
  'NavigationType',
] as const

/** 蓝图可提交的既有 wire 字段；实际写权限仍由原查询上下文 E 白名单决定。 */
type ProjectBlueprintMutableField = typeof PROJECT_BLUEPRINT_MUTABLE_FIELDS[number]
/**
 * 单节点字段变更；不接受权限、签名或请求应用身份作为业务 patch。
 * @property BeginGroup 记录当前导航项是否开启新分组。
 * @property ChildItemLocation 服务记录中子导航的位置。
 * @property conid 关联节点所引用的数据场景。
 * @property conType 节点在正式记录中的类型编码。
 * @property DifficultyFactor 保留策划估算使用的难度系数。
 * @property funCode 正式记录中标识能力的功能编码。
 * @property FunName 节点导航项的显示标题。
 * @property FunOrderValue 同级功能在导航中的排序值。
 * @property HorizontalAlignment 导航内容的水平对齐设置。
 * @property htmlDesc 原型说明的富文本内容。
 * @property IsShowAtNav 是否把该节点投影到导航。
 * @property IsShowChildItem 是否显示下级导航项。
 * @property Manhour 策划记录中保存的工时值。
 * @property memo 存放能力的文字说明。
 * @property MobileUrl 记录移动终端的导航地址。
 * @property name 节点声明的业务能力名称。
 * @property NavigationImageWxz 未选中时使用的导航图标。
 * @property NavigationShowType 服务记录中定义的导航呈现形式。
 * @property NavigationType 服务记录中的导航打开方式。
 * @property NavigationUrl 记录功能入口指向的目标。
 * @property Number 沿用原记录中的数量值。
 * @property personCharge 关联功能交付负责人的标识。
 * @property prowid 关联上级节点的原始行键。
 * @property status 记录功能交付状态。
 * @property Sum 按原记录保留的汇总值，前端不重算。
 * @property Total 随策划变更提交的总量值，以服务回读为准。
 * @property VersionId 用于定位本次蓝图记录的版本。
 */
type BlueprintPatchFields = {
  [Field in ProjectBlueprintMutableField]?: Field extends 'NavigationType' ? string | number | null : string | number
}
/**
 * 一次节点修改提交的只读字段集合，仅包含调用方实际提供的可变字段。
 * @property BeginGroup 记录当前导航项是否开启新分组。
 * @property ChildItemLocation 服务记录中子导航的位置。
 * @property conid 关联节点所引用的数据场景。
 * @property conType 节点在正式记录中的类型编码。
 * @property DifficultyFactor 保留策划估算使用的难度系数。
 * @property funCode 正式记录中标识能力的功能编码。
 * @property FunName 节点导航项的显示标题。
 * @property FunOrderValue 同级功能在导航中的排序值。
 * @property HorizontalAlignment 导航内容的水平对齐设置。
 * @property htmlDesc 原型说明的富文本内容。
 * @property IsShowAtNav 是否把该节点投影到导航。
 * @property IsShowChildItem 是否显示下级导航项。
 * @property Manhour 策划记录中保存的工时值。
 * @property memo 存放能力的文字说明。
 * @property MobileUrl 记录移动终端的导航地址。
 * @property name 节点声明的业务能力名称。
 * @property NavigationImageWxz 未选中时使用的导航图标。
 * @property NavigationShowType 服务记录中定义的导航呈现形式。
 * @property NavigationType 服务记录中的导航打开方式。
 * @property NavigationUrl 记录功能入口指向的目标。
 * @property Number 沿用原记录中的数量值。
 * @property personCharge 关联功能交付负责人的标识。
 * @property prowid 关联上级节点的原始行键。
 * @property status 记录功能交付状态。
 * @property Sum 按原记录保留的汇总值，前端不重算。
 * @property Total 随策划变更提交的总量值，以服务回读为准。
 * @property VersionId 用于定位本次蓝图记录的版本。
 */
export type ProjectBlueprintRecordPatch = Readonly<BlueprintPatchFields>

function isMutableField(field: string): field is ProjectBlueprintMutableField {
  return PROJECT_BLUEPRINT_MUTABLE_FIELDS.some(candidate => candidate === field)
}

/** 蓝图记录使用的查询和保存执行能力，提交仍须沿用原查询授予的字段范围。 */
type BlueprintRecordOwner = Pick<DataSpaceRuntimeApi, 'query' | 'save'>
/** 将记录存储绑定到一组查询身份与执行能力，节点补丁不能重定向请求。 */
type BlueprintRecordStoreOptions = Readonly<{
  /** 承接蓝图记录读写的资源执行方。 */
  owner: BlueprintRecordOwner;
  /** 限定本次访问的正式记录身份。 */
  identity: DataSpaceQueryIdentity
}>

function readbackValue(record: ProjectBlueprintRecord, field: ProjectBlueprintMutableField): unknown {
  if (field === 'VersionId') return record.source['VersionId'] ?? record.source['versionId']
  return record.source[field]
}

/** 正式记录 IO 共用原 SPARK Data owner；应用编辑工作区直接使用其 DataView。 */
export class ProjectBlueprintRecordStore {
  readonly #owner: BlueprintRecordOwner
  readonly #identity: DataSpaceQueryIdentity

  /** 注入现有请求与原查询保存 owner；不从公开 source 重建授权凭据。 */
  public constructor(options: BlueprintRecordStoreOptions) {
    this.#owner = options.owner
    this.#identity = Object.freeze({ ...options.identity })
  }

  private async readQuery(projectId: string) {
    const normalizedProjectId = projectId.trim()
    if (!normalizedProjectId) throw new Error('projectId 不能为空')
    const context = await this.#owner.query(this.#identity, {
      filter: DataViewFilter.condition({field:'sysid',operator:'eq',value:normalizedProjectId}),
      page:{index:1,size:50},sort:[{field:'rowid',direction:'asc'}],allPages:true,maxRows:50_000,
    })
    const records = validateProjectBlueprintRecords(normalizedProjectId, decodeProjectBlueprintRows(context.rows))
    return {context, records}
  }

  /** 原模型查询 owner 持权限与保存凭据；正式记录仅包含消费行。 */
  public async readRecords(projectId: string): Promise<readonly ProjectBlueprintRecord[]> {
    return (await this.readQuery(projectId)).records
  }

  /** 读取指定项目内唯一的原节点，供发布调用核对工具、场景、可见性和指针。 */
  public async readRecord(projectId: string, nodeId: string): Promise<ProjectBlueprintRecord | undefined> {
    const normalizedProjectId = projectId.trim(), normalizedNodeId = nodeId.trim()
    if (!normalizedProjectId || normalizedProjectId !== projectId || !normalizedNodeId || normalizedNodeId !== nodeId) {
      throw Error('正式蓝图查询缺少有效的项目或节点原键')
    }
    const identityFields = ['rowid', 'SysId', 'conid', 'NavigationUrl', 'NavigationType', 'IsShowAtNav', 'VersionId', 'status']
    const context = await this.#owner.query(this.#identity, {
      filter: DataViewFilter.group({logic: 'and', filters: [
        {field: 'sysid', operator: 'eq', value: projectId}, {field: 'rowid', operator: 'eq', value: nodeId},
      ]}),
      fields: [...identityFields, 'prowid', 'conType', 'FunName', 'name'],
      page: {index: 1, size: 2},
    })
    const rows = context.rows
    if (!context.countReported || rows.length !== context.total || rows.length > 1 || context.nextPageAvailable === true) {
      throw Error('无法证明正式蓝图节点查询完整且唯一')
    }
    const row = rows[0]
    if (!row) return undefined
    if (String(context.rowKey(row)) !== nodeId || identityFields.some(field => context.readFieldAccess(row, field) !== 'visible')) {
      throw Error('正式蓝图节点身份或发布字段不可读')
    }
    const [record] = validateProjectBlueprintRecords(projectId, decodeProjectBlueprintRows([row]))
    if (record?.nodeId !== nodeId) throw Error('正式蓝图节点与原查询不一致')
    return record
  }

  /** 只更新一个导航节点的六阶段所属字段，并以正式 GetData 读回确认。 */
  public async updateNodeFields(
    projectId: string,
    nodeId: string,
    patch: ProjectBlueprintRecordPatch,
  ): Promise<ProjectBlueprintRecord> {
    const normalizedNodeId = nodeId.trim()
    if (!normalizedNodeId) throw new Error('nodeId 不能为空')
    const entries = Object.entries(patch)
    if (entries.length === 0) throw new Error('导航节点更新字段不能为空')
    const {context, records} = await this.readQuery(projectId)
    const preimage = records.find(record => record.nodeId === normalizedNodeId)
    if (preimage === undefined) throw new Error(`项目中不存在导航节点 ${normalizedNodeId}`)
    const writes: Array<[ProjectBlueprintMutableField, string | number | null]> = []
    for (const [field, value] of entries) {
      if (!isMutableField(field) || (value === null && field !== 'NavigationType')) {
        throw new Error(`导航字段不属于蓝图写入合同：${field}`)
      }
      if (context.fieldAccess(normalizedNodeId, field).write !== 'allowed') throw new Error(`后端权限不允许修改导航字段 ${field}`)
      writes.push([field, value])
    }
    await this.#owner.save({changes:[{identity:this.#identity,context,changes:{changed:[{rowid:normalizedNodeId,...Object.fromEntries(writes)}]}}]})
    const readback = (await this.readRecords(projectId)).find(record => record.nodeId === normalizedNodeId)
    if (readback === undefined) throw new Error(`导航节点 ${normalizedNodeId} 更新后无法读回`)
    for (const [field, expected] of writes) {
      const actual = readbackValue(readback, field)
      const matches = expected === null ? actual === null : typeof expected === 'number'
        ? Number(actual ?? 0) === expected
        : String(actual ?? '') === expected
      if (!matches) {
        throw new Error(`导航字段 ${field} 写入后读回不一致`)
      }
    }
    return readback
  }

  /** 正式分组仅提交发生变化的字段；权限与凭据仍由私有原查询上下文持有。 */
  public async updateNode(projectId: string, node: ProjectBlueprintRecord): Promise<ProjectBlueprintRecord> {
    const before = (await this.readRecords(projectId)).find(record => record.nodeId === node.nodeId)
    if (!before) throw new Error(`项目中不存在导航节点 ${node.nodeId}`)
    const fields = encodeProjectBlueprintFields(node)
    const previous = encodeProjectBlueprintFields(before)
    const patch: Record<string, string | number | null> = {}
    for (const [field, value] of Object.entries(fields)) if (previous[field] !== value) patch[field] = value
    const version = node.source['VersionId']
    if (typeof version === 'string' && readbackValue(before, 'VersionId') !== version) patch['VersionId'] = version
    return Object.keys(patch).length ? this.updateNodeFields(projectId, node.nodeId, patch) : before
  }

  /** 按所属应用与父级信息创建蓝图节点。 */
  public async createNode(projectId: string, node: ProjectBlueprintRecord): Promise<ProjectBlueprintRecord> {
    if (node.projectId !== projectId || !node.nodeId.trim()) throw new Error('新增蓝图节点身份不属于当前项目')
    const {context, records} = await this.readQuery(projectId)
    if (records.some(record => record.nodeId === node.nodeId)) throw new Error('新增节点 ID 已存在，禁止重复提交')
    if (node.parentNodeId && !records.some(record => record.nodeId === node.parentNodeId)) throw new Error('新增节点的父节点不存在')
    if (!context.allowAdd || node.parentNodeId && !records.some(record => record.nodeId === node.parentNodeId)) {
      throw new Error('后端权限不允许新增蓝图节点')
    }
    const fields = encodeProjectBlueprintFields(node)
    await this.#owner.save({changes:[{identity:this.#identity,context,changes:{added:[context.prepareNewRow({rowid:node.nodeId,
      SysId:projectId,prowid:node.parentNodeId || '000000',...fields})]}}]})
    const readback = (await this.readRecords(projectId)).find(record => record.nodeId === node.nodeId)
    if (readback?.parentNodeId !== node.parentNodeId) throw new Error('新增已提交，但节点未确认；禁止自动重试')
    for (const [field, value] of Object.entries(fields)) {
      if (String(encodeProjectBlueprintFields(readback)[field]) !== String(value)) throw new Error(`新增节点回读不一致：${field}`)
    }
    return readback
  }

  /** 按原记录键删除指定蓝图节点。 */
  public async deleteNode(projectId: string, nodeId: string): Promise<ProjectBlueprintRecord> {
    const {context, records} = await this.readQuery(projectId)
    const before = records.find(record => record.nodeId === nodeId)
    if (!before) throw new Error('删除节点不存在')
    if (records.some(record => record.parentNodeId === nodeId)) throw new Error('存在子节点，不能直接删除')
    if (context.deleteActionState(nodeId) !== 'enabled') throw new Error('后端权限不允许删除蓝图节点')
    await this.#owner.save({changes:[{identity:this.#identity,context,changes:{deleted:[{rowid:nodeId}]}}]})
    if ((await this.readRecords(projectId)).some(record => record.nodeId === nodeId)) throw new Error('删除后仍能读取节点')
    return before
  }
}

/** Runtime/publication consumers receive a read-only projection, not a second editing API. */
export function createProjectBlueprintRecordReader(options: BlueprintRecordStoreOptions) {
  const store = new ProjectBlueprintRecordStore(options)
  return {
    readRecords: (projectId: string) => store.readRecords(projectId),
    readRecord: (projectId: string, nodeId: string) => store.readRecord(projectId, nodeId),
  }
}
