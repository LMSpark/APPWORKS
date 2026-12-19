/**
 * @module @spark-appworks/spark-data:query/formal-owner/query/query-table
 * 职责：构造模型查询封包并解码原结果快照。
 * 边界：保留后端权限与正式主键，不从普通 id 字段猜测身份。
 * AI用途：核对请求模型 Name、输出投影与结果元数据。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import type {
  DataSpaceQueryIdentity,
  DataSpaceQueryOptions,
  DataSpaceWireQueryOptions,
  DataSpaceWireQueryRequest,
} from '../../formal-table-contract'
import {DataSpaceApiError} from '../request/request-error'
import { encodeDataSpaceQueryOptions } from './query-options'

type QueryFieldProjection = Record<string, unknown>
/** 冻结的后端原行、总数及权限凭据；countReported 区分实际总数与行数推导。 */
type DataSpaceQuerySnapshot = Readonly<{
  /** 本次操作涉及的行集，分页时只代表已取得的范围。 */
  rows: ReadonlyArray<Readonly<Record<string, unknown>>>
  /** 查询条件下的总行数，须区分服务报告值与本地计数。 */
  total: number
  /** 标记总数是否由服务明确返回。 */
  countReported: boolean
  /** 定位记录所用的主键定义。 */
  primaryKey: string
  /** 本次查询是否允许新增记录。 */
  allowAdd: boolean
  /** 服务返回的系统键，用于识别本次查询记录。 */
  systemKey: string
}>

function explicitEnvelope(value: Record<string, unknown>): boolean {
  const type = String(value['Type'] ?? value['type'] ?? '').toLowerCase()
  return ('Result' in value || 'result' in value) && (
    (('Code' in value || 'code' in value) && ('Message' in value || 'message' in value))
    || type === 'success' || type === 'error')
}

/** 查询允许 0 和 200，逐项核对所有返回的状态，不能用首个成功值遮蔽拒绝。 */
function assertQueryStatus(item: Record<string, unknown>): void {
  const message = item['message'] ?? item['Message'] ?? item['msg'] ?? item['error'] ?? item['repMsg']
  const failure = typeof message === 'string' && message.trim() ? message : 'SPARK 查询请求失败'
  for (const key of ['code', 'Code', 'status', 'Status']) {
    if (!Object.hasOwn(item, key)) continue
    const code = item[key]
    if (typeof code !== 'string' && !(typeof code === 'number' && Number.isFinite(code))) {
      throw Error('SPARK 查询响应状态码格式无效')
    }
    if (!['0', '200'].includes(String(code))) {
      const numeric = Number(code)
      throw new DataSpaceApiError(Number.isFinite(numeric) ? numeric : 0, failure)
    }
  }
  for (const key of ['Success', 'success']) {
    if (Object.hasOwn(item, key) && item[key] !== true) throw Error(failure)
  }
  for (const key of ['Type', 'type']) {
    const type = item[key]
    if (type === null || type === undefined) continue
    if (typeof type !== 'string' || !['', 'success', 'ok'].includes(type.trim().toLowerCase())) throw Error(failure)
  }
}

/** 通过查询状态核验的封包，保留原始表元数据和解包后的行来源。 */
type QueryEnvelope = Readonly<{
  /** 原始表载荷，用于读取正式主键、总数与本次授权。 */
  payload: unknown
  /** 已剥离服务外壳的分页容器、行数组或单行对象。 */
  data: unknown
}>

/** 原始请求与表快照共用同一解包路径，只检查封包和分页容器，不遍历业务行。 */
export function readQueryEnvelope(result: unknown): QueryEnvelope {
  if (isRecord(result)) assertQueryStatus(result)
  const outer = isRecord(result) && isRecord(result['data'])
    && ('Result' in result['data'] || 'result' in result['data']) ? result['data'] : result
  if (outer !== result && isRecord(outer)) assertQueryStatus(outer)
  const payload = isRecord(outer) ? outer['Result'] ?? outer['result'] ?? outer : outer
  if (payload !== outer && isRecord(payload)) assertQueryStatus(payload)
  return {payload, data: queryData(payload)}
}

function queryData(payload: unknown): unknown {
  if (!isRecord(payload)) return payload
  if ((payload['data'] === null || payload['Data'] === null)
    && ('primaryKeyField' in payload || 'allowAdd' in payload)) return null
  let current: unknown = payload['data'] ?? payload['Data'] ?? payload
  const visited = new Set<object>()
  while (isRecord(current) && !visited.has(current)) {
    visited.add(current)
    // 单行直出时，正式主键可辨识业务对象的 Type、success。含状态码或容器的响应仍须验封包。
    const primaryKey = payload['primaryKeyField']
    const singleRow = typeof primaryKey === 'string' && primaryKey.trim() !== '' && Object.hasOwn(current, primaryKey)
      && !['Code', 'code', 'Status', 'status', 'Items', 'items', 'List', 'list', 'data', 'Data',
        'Result', 'result', ...countKeys].some(Object.hasOwn.bind(Object, current))
    if (!singleRow) assertQueryStatus(current)
    const nested = current['data'] ?? current['Data']
    if ((isRecord(nested) || Array.isArray(nested)) && (Object.keys(current).length === 1
      || Object.keys(current).some(key => ['Code', 'Message', 'code', 'errCode', 'errMsg', 'errcode',
        'errmsg', 'globalTicket', 'message', 'success'].includes(key)))) {
      current = nested
      continue
    }
    const result = current['Result'] ?? current['result']
    if ((isRecord(result) || Array.isArray(result)) && explicitEnvelope(current)) {
      current = result
      continue
    }
    break
  }
  return current
}

const countKeys = ['Count', 'Total', 'TotalCount', 'count', 'total', 'totalCount']

function queryRows(data: unknown): unknown[] {
  if (Array.isArray(data)) return data
  if (!isRecord(data)) return []
  const explicit = data['Items'] ?? data['items'] ?? data['List'] ?? data['list']
  const result = data['Result'] ?? data['result']
  if (explicit === undefined && isRecord(result) && !explicitEnvelope(data)
    && Object.keys(data).some(key => !['Result', 'result', ...countKeys].includes(key))) return [data]
  const items = explicit ?? result
  if (Array.isArray(items)) return items
  if (isRecord(items)) return [items]
  return Object.keys(data).some(key => !countKeys.includes(key)) ? [data] : []
}

function freezeNested(value: unknown, visited = new Set<object>()): void {
  if (value === null || typeof value !== 'object' || visited.has(value)) return
  visited.add(value)
  Object.values(value).forEach(child => freezeNested(child, visited))
  Object.freeze(value)
}

function reportedCount(data: unknown, payload: unknown): unknown {
  for (const candidate of [data, payload]) {
    if (!isRecord(candidate)) continue
    const direct = candidate['Count'] ?? candidate['count'] ?? candidate['Total'] ?? candidate['total']
      ?? candidate['TotalCount'] ?? candidate['totalCount']
    if (direct !== undefined && direct !== null) return direct
    const page = candidate['Page'] ?? candidate['page'] ?? candidate['PageInfo'] ?? candidate['pageInfo'] ?? candidate['pagination']
    if (isRecord(page)) {
      const nested = page['Count'] ?? page['count'] ?? page['Total'] ?? page['total']
      if (nested !== undefined && nested !== null) return nested
    }
  }
  return undefined
}

function requireIdentityText(value: string, field: string): string {
  if (!value.trim()) throw new Error(`${field} 不能为空`)
  return value.trim()
}

function projectSortFields(options: DataSpaceWireQueryOptions): QueryFieldProjection[] | undefined {
  if (options.fields === undefined) return undefined
  const projected: QueryFieldProjection[] = options.fields.map(field => ({ ...field }))
  options.sortFields?.forEach((sort, index) => {
    const name = sort.Field.trim()
    if (!name) return
    let target = projected.find(field => typeof field['Name'] === 'string' && field['Name'].toLowerCase() === name.toLowerCase())
    if (target === undefined) {
      target = { Name: name, IsOutput: false }
      projected.push(target)
    }
    target['OrderType'] = sort.OrderType
    target['Order'] = Number.isFinite(sort.Order) && sort.Order > 0 ? sort.Order : (options.sortFields?.length ?? 0) - index
  })
  return projected
}

/** API 内部模型查询表；不向组件暴露另一套 DataTable，也不保存物理资源身份。 */
export class DataSpaceQueryTable {
  readonly #identity: DataSpaceQueryIdentity

  /** 规范化并冻结场景和模型 Name；缺少任一身份直接失败。 */
  public constructor(identity: DataSpaceQueryIdentity) {
    assertModelSource(identity)
    this.#identity = Object.freeze({
      scenarioId: requireIdentityText(identity.scenarioId, 'scenarioId'),
      metaName: requireIdentityText(identity.metaName, 'metaName'),
    })
  }

  /** 定位本次操作所绑定的查询或记录身份。 */
  public get identity(): DataSpaceQueryIdentity { return this.#identity }

  /** 将已核对的结果应用到查询表。 */
  public applyResult(result: unknown): DataSpaceQuerySnapshot {
    const {payload, data} = readQueryEnvelope(result)
    const rows = queryRows(data).map(row => {
      if (!isRecord(row)) throw new TypeError('SPARK 查询记录必须是对象')
      const snapshot: Record<string, unknown> = structuredClone(row)
      freezeNested(snapshot)
      return snapshot
    })
    const rawCount = reportedCount(data, payload)
    // 仅数字和十进制整数字符串能证明总数，避免空串、布尔值和数组被强制转换成删除回读的零行证明。
    const total = typeof rawCount === 'number' ? rawCount
      : typeof rawCount === 'string' && /^[0-9]+$/u.test(rawCount.trim()) ? Number(rawCount) : Number.NaN
    const countReported = Number.isSafeInteger(total) && total >= 0
    const metadata = isRecord(payload) ? payload : {}
    const nested = isRecord(metadata['data']) ? metadata['data'] : isRecord(metadata['Data']) ? metadata['Data'] : {}
    const table = metadata['Table'] ?? metadata['table'] ?? nested['Table'] ?? nested['table']
    const descriptor = Array.isArray(table) && isRecord(table[0]) ? table[0] : isRecord(table) ? table : {}
    const primaryKey = metadata['primaryKeyField'] ?? descriptor['PrimaryKeyFields'] ?? descriptor['primaryKeyFields']
      ?? metadata['PrimaryKeyFields'] ?? metadata['primaryKeyFields'] ?? nested['PrimaryKeyFields'] ?? nested['primaryKeyFields']
    return Object.freeze({ rows: Object.freeze(rows), total: countReported ? total : rows.length, countReported,
      primaryKey: primaryKey === null || primaryKey === undefined ? '' : String(primaryKey).trim(), allowAdd: metadata['allowAdd'] === true,
      systemKey: typeof metadata['lingma_sys_key'] === 'string' ? metadata['lingma_sys_key'] : '' })
  }

  /** 查询当前正式模型；Join叶节点显式发送ChildTables空集合，不从模型关系推导SQL子表。 */
  public buildRequest(input: DataSpaceQueryOptions): DataSpaceWireQueryRequest {
    const options = encodeDataSpaceQueryOptions(input)
    const fields = projectSortFields(options)
    const table: Record<string, unknown> = {
      Name: this.#identity.metaName,
      OutputType: options.outputType ?? 'Table',
      Filter: options.filter ?? null,
      inputParams: options.inputParams ?? [],
      DISTINCT: options.distinct ?? false,
      IsBusinessMain: 1,
      ...((options.outputType === 'Join' || options.children !== undefined && ['Navigation', 'HierarchyData'].includes(options.outputType ?? '')) ? { ChildTables: this.childTables(options) } : {}),
      ...(fields === undefined ? {} : { Fields: fields }),
    }
    const tree = options.tree
    return {
      Table: [table],
      ...(options.outputFieldMode === undefined ? {} : {OutputFieldMode: options.outputFieldMode}),
      ...(options.outputType === 'SelfRefData' || options.pageIndex === undefined || options.pageSize === undefined ? {}
        : { PageParam: { index: options.pageIndex, size: options.pageSize } }),
      ...(tree === undefined ? {} : { keyField: tree.keyField, parentField: tree.parentField,
        nodeid: tree.nodeid, hasChildField: tree.hasChildField, type: tree.type }),
    }
  }

  private childTables(options: DataSpaceWireQueryOptions): ReadonlyArray<Record<string, unknown>> {
    return (options.children ?? []).map(child => ({Name: child.modelName, OutputType: options.outputType ?? 'Join',
      Filter: child.options.filter ?? null, inputParams: child.options.inputParams ?? [], DISTINCT: false,
      IsBusinessMain: 0, Fields: child.options.fields ?? [], ChildTables: this.childTables(child.options)}))
  }
}

/** 正式模型和显式资源使用不同 owner，规范化及接收结果前均不得丢弃显式资源身份。 */
export function assertModelSource(identity: DataSpaceQueryIdentity): void {
  if ('resource' in identity) throw new Error('SPARK_QUERY_CONTEXT_IDENTITY: 正式模型不能接收显式资源引用')
}
