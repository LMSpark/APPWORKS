/**
 * @module @spark-appworks/spark-data:query/formal-owner/request/request-config
 * 职责：捕获表级查询与提交端点及运行策略。
 * 边界：配置解析复用 FormalTableRequestConfig；平台默认端点、批次与 scope 仍归本 owner。
 * AI用途：确认正式查询保存使用相同配置，且配置不能替代身份和数据权限。
 */
import { FormalTableRequestConfig } from '../../../core/formal-table-request-config'
import type { DataTable } from '../../../data-table'
import type { HttpEndpoint, TableMetadata } from '../../../types'

/** 按新增、修改和删除划分的变更集合，用于选择适用的请求配置。 */
type DataSpaceRequestConfigChanges = Readonly<{
  /** 本批新增的行，按新增项单独核对。 */
  added?: readonly unknown[];
  /** 本批更新的行，核对时保留原行键。 */
  changed?: readonly unknown[];
  /** 本批显式删除的行，未加载的行不计入删除。 */
  deleted?: readonly unknown[]
}>
/** 解析正式请求时从数据表读取的接口及增删改查策略。 */
type DataSpaceRequestTableConfig = Pick<TableMetadata, 'api' | 'crudConfig'>
/** 保存请求解析所需的表级配置和本次实际动作集合。 */
type DataSpaceRequestConfigInput = Readonly<{
  /** 本次查询和保存采用的表级接口配置。 */
  tableConfig?: DataSpaceRequestTableConfig;
  /** 按目标收集的变更，提交范围以捕获时为准。 */
  changes: DataSpaceRequestConfigChanges
}>

const DEFAULT_ENDPOINT: HttpEndpoint = {url: '/api/DataOperation/BatchTableOperateRequestByCRUD', method: 'POST'}

/**
 * 表级端点与策略的捕获值；查询、保存继续使用正式 owner 的协议、身份及权限。
 * @property endpoint 按操作选择正式请求地址。
 * @property timeout 请求超时时限，写入超时仍须核验原提交。
 */
export class DataSpaceRequestConfig {
  /** 封装已解析的正式端点和可选超时时间。 */
  private constructor(readonly endpoint: HttpEndpoint, readonly timeout?: number) {}

  /** 使用前检查接口配置是否完整。 */
  public static validate(table: DataTable): void { FormalTableRequestConfig.parse(table) }

  /** 解析本次查询的端点和请求参数。 */
  public static resolveQuery(table?: DataSpaceRequestTableConfig): DataSpaceRequestConfig {
    const config = FormalTableRequestConfig.parse(table)
    return new DataSpaceRequestConfig(config.endpoints.list ?? {url: '/api/DataOperation/GetData', method: 'POST'}, config.timeout)
  }

  /** 按实际变更解析保存请求配置。 */
  public static resolveSave(inputs: readonly DataSpaceRequestConfigInput[]): DataSpaceRequestConfig {
    let selected: DataSpaceRequestConfig | undefined
    let key: string | undefined
    for (const input of inputs) {
      const config = FormalTableRequestConfig.parse(input.tableConfig)
      for (const operation of ['create', 'update', 'delete'] as const) {
        const rows = operation === 'create' ? input.changes.added : operation === 'update' ? input.changes.changed : input.changes.deleted
        if (!rows?.length) continue
        const candidate = new DataSpaceRequestConfig(config.endpoints[operation] ?? {...DEFAULT_ENDPOINT}, config.timeout)
        const candidateKey = JSON.stringify([candidate.endpoint, candidate.timeout])
        if (key !== undefined && key !== candidateKey) {
          throw new Error('SPARK_SAVE_CONFIG_CONFLICT: 同次保存的活动操作端点或超时不同，尚不支持跨端点部分提交')
        }
        selected = candidate
        key = candidateKey
      }
    }
    return selected ?? new DataSpaceRequestConfig({...DEFAULT_ENDPOINT})
  }

  /** 合并请求配置与本次调用的请求头。 */
  public mergeHeaders(scope: Record<string, string>): Record<string, string> {
    const keys = new Set(Object.keys(scope).map(key => key.toLowerCase()))
    for (const key of Object.keys(this.endpoint.headers ?? {})) {
      if (keys.has(key.toLowerCase())) throw new Error('SPARK_SAVE_CONFIG_HEADERS: 表配置不能覆盖运行请求头')
    }
    return {...this.endpoint.headers, ...scope}
  }
}
