/**
 * @module app:platform-adapters/api/catalog/lowcode-catalog-api
 * 职责：按设计场景读取服务器、库、表、视图及字段目录。
 * 边界：多来源允许部分返回，使用目标资源前必须核对对应来源的读取错误。
 * AI用途：追踪正式模型使用的数据库对象及字段来源。
 */
/**
 * 数据库元数据目录只读门面：从设计态 dataSpace（FormKey）拉取服务器/库/表/视图/字段快照。
 * 多 FormKey 时逐源容错合并；单表读取失败记入 `sourceErrors` 而非整包失败，解析资源前须检查对应 source。
 */
import type { HttpClientBase } from '@spark-appworks/spark-utils'

import { LowcodeApiError } from '../core/lowcode-api-error.js'
import {readLowcodeQueryItems} from '../core/lowcode-query-items.js'
import { LowcodeClient } from '../core/lowcode-client.js'
import type { DataSpaceDatabaseResourceType } from '../platform/data-space/data-space.js'

/** 目录返回的数据库服务器标识、类型、连接位置和说明。 */
export type LowcodeCatalogServerRecord = Readonly<{
  /** 服务目录中用于精确定位原记录的标识。 */
  id: string
  /** 区分服务目录中的服务器或数据库种类。 */
  type: string
  /** 服务登记并用于定位对象的名称。 */
  name: string
  /** 数据库服务器在目录登记的主机地址。 */
  host: string
  /** 服务登记使用的连接端口。 */
  port: string
  /** 目录或标签所附的用途说明。 */
  description: string
}>

/** 通过服务器标识定位的数据库目录记录及其模式和状态。 */
export type LowcodeDatabase = Readonly<{
  /** 服务目录中用于精确定位原记录的标识。 */
  id: string
  /** 在连接目录中引用所属服务器的标识。 */
  serverId: string
  /** 服务登记并用于定位对象的名称。 */
  name: string
  /** 区分服务目录中的服务器或数据库种类。 */
  type: string
  /** 关联服务器的显示名称。 */
  serverName: string
  /** 数据库对象所属的模式名称。 */
  schemaName: string
  /** 服务报告的数据库状态值。 */
  state: number | null
  /** 数据库登记的补充说明。 */
  remark: string
}>

/** 归属于指定数据库的表对象、名称和状态信息。 */
export type LowcodeDatabaseTable = Readonly<{
  /** 服务目录中用于精确定位原记录的标识。 */
  id: string
  /** 定位目录中的目标数据库。 */
  databaseId: string
  /** 服务登记并用于定位对象的名称。 */
  name: string
  /** 目录或标签所附的用途说明。 */
  description: string
  /** 数据库对象所属的模式名称。 */
  schemaName: string
  /** 保留服务报告的对象或任务状态。 */
  status: number | null
  /** 数据库内部用于定位对象的标识。 */
  objectId: number | null
  /** 标记数据表的多租户配置。 */
  multiTenancy: boolean | null
}>

/** 数据库中的视图对象及所属模式与来源标识。 */
export type LowcodeDatabaseView = Readonly<{
  /** 服务目录中用于精确定位原记录的标识。 */
  id: string
  /** 定位目录中的目标数据库。 */
  databaseId: string
  /** 服务登记并用于定位对象的名称。 */
  name: string
  /** 目录或标签所附的用途说明。 */
  description: string
  /** 数据库对象所属的模式名称。 */
  schemaName: string
  /** 保留服务报告的对象或任务状态。 */
  status: number | null
  /** 数据库内部用于定位对象的标识。 */
  objectId: string
}>

/** 所属表、字段名称、显示标签和正式数据类型描述。 */
export type LowcodeDatabaseField = Readonly<{
  /** 服务目录中用于精确定位原记录的标识。 */
  id: string
  /** 定位正式数据表记录的标识。 */
  tableId: string
  /** 按所属空间定位数据表的名称。 */
  tableName: string
  /** 服务登记并用于定位对象的名称。 */
  name: string
  /** 向调用方显示的可读名称。 */
  label: string
  /** 服务返回的字段类型名称。 */
  dataTypeName: string
  /** 字段对应的底层类型编码。 */
  dataType: string
  /** 字段声明允许的长度。 */
  length: string
  /** 字段是否允许空值。 */
  nullable: boolean | null
  /** 字段是否参与表主键。 */
  primaryKey: boolean | null
  /** 字段是否声明唯一性约束。 */
  unique: boolean | null
  /** 用于区分系统字段的元数据标记。 */
  system: boolean | null
  /** 未显式提供时的字段默认值。 */
  defaultValue: string
  /** 原字段记录附带的业务说明。 */
  memo: string
  /** 同一父级下的排列顺序。 */
  order: number | null
}>

/** 一次目录聚合结果；`sourceErrors` 非空表示部分底层表未成功读取，下游解析可能缺项或应 fail-fast。 */
export type LowcodeDatabaseCatalog = Readonly<{
  /** 本次目录读取返回的服务器集合。 */
  servers: readonly LowcodeCatalogServerRecord[]
  /** 按服务器归属组织的数据库集合。 */
  databases: readonly LowcodeDatabase[]
  /** 数据库目录中的表记录。 */
  tables: readonly LowcodeDatabaseTable[]
  /** 数据库目录中的视图记录。 */
  views: readonly LowcodeDatabaseView[]
  /** 当前资源对应的正式字段声明。 */
  fields: readonly LowcodeDatabaseField[]
  /** 按目录来源保留的装载错误。 */
  sourceErrors: readonly LowcodeCatalogSourceError[]
  /** 提供该目录的原始数据空间。 */
  sourceDataSpaces: Readonly<Record<string, string>>
}>

/** 单张目录源表读取失败记录；`source` 为内部 CatalogTable 标识，便于与 resolve 报错对齐。 */
export type LowcodeCatalogSourceError = Readonly<{
  /** 标识产生当前记录或错误的来源。 */
  source: string
  /** 向调用方解释操作失败的原因。 */
  message: string
}>

/** 按数据库标识、资源名和资源类别定位目录对象的输入。 */
export type LowcodeDatabaseResourceSelector = Readonly<{
  /** 定位目录中的目标数据库。 */
  databaseId: string
  /** 关联策略或目录项所指向的资源名。 */
  resourceName: string
  /** 标识来源对象的资源种类。 */
  resourceType: DataSpaceDatabaseResourceType
}>

/** 解析后的表/视图资源快照，含去歧义后的字段列表。 */
export type LowcodeDatabaseResource = Readonly<{
  /** 服务目录中用于精确定位原记录的标识。 */
  id: string
  /** 定位目录中的目标数据库。 */
  databaseId: string
  /** 服务登记并用于定位对象的名称。 */
  name: string
  /** 目录或标签所附的用途说明。 */
  description: string
  /** 数据库对象所属的模式名称。 */
  schemaName: string
  /** 标识来源对象的资源种类。 */
  resourceType: DataSpaceDatabaseResourceType
  /** 当前资源对应的正式字段声明。 */
  fields: readonly LowcodeDatabaseField[]
}>

type CatalogTable = 'Base_serverInfo' | '_base_dbInfo' | '_Base_TblList' | '_Base_ViewList' | 'Base_TblField'

function queryItems(value: unknown, table: CatalogTable): ReadonlyArray<Record<string, unknown>> {
  return readLowcodeQueryItems(value,{
   label:table,itemKeys:['Items','items','Result','result'],requireRecords:true,
  })
}

function textValue(row: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const value = row[key]
    if (value !== undefined && value !== null && String(value).trim() !== '') return String(value).trim()
  }
  return ''
}

function requiredId(row: Record<string, unknown>, table: CatalogTable): string {
  const id = textValue(row, ['rowid', 'ROWID', 'rowId', 'Id', 'ID'])
  if (!id) throw new LowcodeApiError(0, `${table} 行缺少主键`)
  return id
}

function nullableNumber(row: Record<string, unknown>, keys: readonly string[]): number | null {
  for (const key of keys) {
    const value = row[key]
    if (value === undefined || value === null || value === '') continue
    const number = typeof value === 'number' ? value : Number(value)
    if (!Number.isFinite(number)) throw new LowcodeApiError(0, `字段 ${key} 不是数字`)
    return number
  }
  return null
}

function nullableBoolean(row: Record<string, unknown>, keys: readonly string[]): boolean | null {
  const value = nullableNumber(row, keys)
  if (value === null) return null
  if (value === 0) return false
  if (value === 1) return true
  throw new LowcodeApiError(0, `字段 ${keys[0] ?? ''} 不是 0/1 布尔值`)
}

function field(name: string): Readonly<Record<string, unknown>> {
  return { Name: name, AsName: name, IsOutput: true }
}

function catalogQuery(table: CatalogTable, fields: readonly string[]): Readonly<Record<string, unknown>> {
  return {
    Table: [{
      Name: table,
      Type: '数据库表',
      Fields: fields.map(field),
    }],
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message.trim() !== '' ? error.message : String(error)
}

/** 数据库设计目录 API；所有读操作经 GetBaseData，依赖 x-FormKey 绑定 dataSpace。 */
export class LowcodeCatalogApi {
  private readonly client: LowcodeClient

  /** 使用宿主传输读取设计场景中的数据库对象目录。 */
  public constructor(http: HttpClientBase) {
    this.client = new LowcodeClient(http)
  }

  /** 并行拉取五张目录表并归一化；FormKey 去重后逐个尝试，直至某源成功或全部失败。 */
  public async getDatabaseCatalog(dataSpaceIds: string | readonly string[]): Promise<LowcodeDatabaseCatalog> {
    const formKeys = [...new Set((typeof dataSpaceIds === 'string' ? [dataSpaceIds] : dataSpaceIds)
      .map((item) => item.trim())
      .filter(Boolean))]
    if (formKeys.length === 0) throw new LowcodeApiError(0, '数据库目录 dataSpaceId/FormKey 不能为空')
    const sources = await Promise.all([
      this.readSafe(formKeys, 'Base_serverInfo', ['rowid', 'Type', 'ServerName', 'ip_address', 'Port', 'description']),
      this.readSafe(formKeys, '_base_dbInfo', ['Id', 'serverId', 'Name', 'Type', 'ServerName', 'SchemaName', 'State', 'Remark']),
      this.readSafe(formKeys, '_Base_TblList', ['rowid', 'dbid', 'tblname', 'tbldesc', 'schemaName', 'status', 'object_id', 'multiTenancy']),
      this.readSafe(formKeys, '_Base_ViewList', ['rowid', 'dbid', 'vewname', 'vewdesc', 'SchemaName', 'status', 'object_id']),
      this.readSafe(formKeys, 'Base_TblField', [
        'rowid', 'tblid', 'tblname', 'enname', 'cnname', 'DataTypeName', 'DataType', 'DataLen',
        'IsNill', 'IsPKey', 'IsUQ', 'IsSys', 'DefaultValue', 'Memo', 'ordIdx',
      ]),
    ])
    const servers = sources[0].rows
    const databases = sources[1].rows
    const tables = sources[2].rows
    const views = sources[3].rows
    const fields = sources[4].rows
    return {
      servers: servers.map((row) => ({
        id: requiredId(row, 'Base_serverInfo'),
        type: textValue(row, ['Type']),
        name: textValue(row, ['ServerName']),
        host: textValue(row, ['ip_address']),
        port: textValue(row, ['Port']),
        description: textValue(row, ['description']),
      })),
      databases: databases.map((row) => ({
        id: requiredId(row, '_base_dbInfo'),
        serverId: textValue(row, ['serverId']),
        name: textValue(row, ['Name']),
        type: textValue(row, ['Type']),
        serverName: textValue(row, ['ServerName']),
        schemaName: textValue(row, ['SchemaName']),
        state: nullableNumber(row, ['State']),
        remark: textValue(row, ['Remark']),
      })),
      tables: tables.map((row) => ({
        id: requiredId(row, '_Base_TblList'),
        databaseId: textValue(row, ['dbid']),
        name: textValue(row, ['tblname']),
        description: textValue(row, ['tbldesc']),
        schemaName: textValue(row, ['schemaName']),
        status: nullableNumber(row, ['status']),
        objectId: nullableNumber(row, ['object_id']),
        multiTenancy: nullableBoolean(row, ['multiTenancy']),
      })),
      views: views.map((row) => ({
        id: requiredId(row, '_Base_ViewList'),
        databaseId: textValue(row, ['dbid']),
        name: textValue(row, ['vewname']),
        description: textValue(row, ['vewdesc']),
        schemaName: textValue(row, ['SchemaName', 'schemaName']),
        status: nullableNumber(row, ['status']),
        objectId: textValue(row, ['object_id']),
      })),
      fields: fields.map((row) => ({
        id: requiredId(row, 'Base_TblField'),
        tableId: textValue(row, ['tblid']),
        tableName: textValue(row, ['tblname']),
        name: textValue(row, ['enname']),
        label: textValue(row, ['cnname']),
        dataTypeName: textValue(row, ['DataTypeName']),
        dataType: textValue(row, ['DataType']),
        length: textValue(row, ['DataLen']),
        nullable: nullableBoolean(row, ['IsNill']),
        primaryKey: nullableBoolean(row, ['IsPKey']),
        unique: nullableBoolean(row, ['IsUQ']),
        system: nullableBoolean(row, ['IsSys']),
        defaultValue: textValue(row, ['DefaultValue']),
        memo: textValue(row, ['Memo']),
        order: nullableNumber(row, ['ordIdx']),
      })),
      sourceErrors: sources.flatMap((source) => source.error === null
        ? []
        : [{ source: source.table, message: source.error }]),
      sourceDataSpaces: Object.fromEntries(sources.flatMap((source) => source.formKey === null
        ? []
        : [[source.table, source.formKey]])),
    }
  }

  /**
   * 在内存 catalog 中解析单张表/视图及其字段；要求候选唯一且字段 id/name 无歧义。
   * 相关 source 曾失败或匹配不唯一时抛 `LowcodeApiError`，避免静默返回不完整资源。
   */
  public resolveDatabaseResource(
    catalog: LowcodeDatabaseCatalog,
    selector: LowcodeDatabaseResourceSelector,
  ): LowcodeDatabaseResource {
    const databaseId = selector.databaseId.trim()
    const resourceName = selector.resourceName.trim()
    if (!databaseId) throw new LowcodeApiError(0, '数据库资源 databaseId 不能为空')
    if (!resourceName) throw new LowcodeApiError(0, '数据库资源 resourceName 不能为空')
    const source = selector.resourceType === 'table' ? '_Base_TblList' : '_Base_ViewList'
    const sourceError = catalog.sourceErrors.find((item) => item.source === source)
    if (sourceError !== undefined) {
      throw new LowcodeApiError(0, `数据资源目录 ${source} 读取失败: ${sourceError.message}`)
    }
    const candidates = (selector.resourceType === 'table' ? catalog.tables : catalog.views)
      .filter((item) => item.databaseId === databaseId && item.name === resourceName)
    if (candidates.length === 0) {
      throw new LowcodeApiError(0, `数据资源未解析: ${databaseId}/${resourceName}`)
    }
    if (candidates.length > 1) {
      throw new LowcodeApiError(0, `数据资源目录存在歧义: ${databaseId}/${resourceName}`)
    }
    const resource = candidates[0]
    if (resource === undefined) throw new LowcodeApiError(0, '数据资源解析失败')
    const fieldsError = catalog.sourceErrors.find((item) => item.source === 'Base_TblField')
    if (fieldsError !== undefined) {
      throw new LowcodeApiError(0, `数据资源字段目录 Base_TblField 读取失败: ${fieldsError.message}`)
    }
    const fields = catalog.fields.filter((item) => item.tableId === resource.id)
    const fieldIds = fields.map((item) => item.id)
    const fieldNames = fields.map((item) => item.name)
    if (new Set(fieldIds).size !== fieldIds.length || new Set(fieldNames).size !== fieldNames.length) {
      throw new LowcodeApiError(0, `数据资源字段目录存在歧义: ${resource.id}`)
    }
    return {
      id: resource.id,
      databaseId: resource.databaseId,
      name: resource.name,
      description: resource.description,
      schemaName: resource.schemaName,
      resourceType: selector.resourceType,
      fields,
    }
  }

  private async readSafe(
    formKeys: readonly string[],
    table: CatalogTable,
    fields: readonly string[],
  ): Promise<Readonly<{
    table: CatalogTable
    rows: ReadonlyArray<Record<string, unknown>>
    error: string | null
    formKey: string | null
  }>> {
    const errors: string[] = []
    for (const formKey of formKeys) {
      try {
        return { table, rows: await this.read(formKey, table, fields), error: null, formKey }
      } catch (error) {
        errors.push(`${formKey}: ${errorMessage(error)}`)
      }
    }
    return { table, rows: [], error: errors.join('；'), formKey: null }
  }

  private async read(
    formKey: string,
    table: CatalogTable,
    fields: readonly string[],
  ): Promise<ReadonlyArray<Record<string, unknown>>> {
    const result = await this.client.requestResult({
      path: '/api/DataOperation/GetBaseData',
      method: 'POST',
      data: catalogQuery(table, fields),
      headers: { 'x-FormKey': formKey },
    })
    return queryItems(result, table)
  }
}
