/**
 * @module app:resources/governance/user-app-authorization/permission-menus-resource
 * 职责：按正式人员与应用身份完整读取 withPermissions 菜单树。
 * 边界：只消费本次查询上下文中的 sysId 与 userId，不把菜单文案当成业务授权。
 * AI用途：核对分页完整性、行键唯一性和迟到响应隔离。
 */
import type {DataRow, DataSpaceRequestScope, DataView} from '@spark-appworks/spark-data'
import {isRecord, type HttpClientBase} from '@spark-appworks/spark-utils'
import {fingerprint} from '../../../api/request-input-shared'

const PAGE_SIZE = 200
const RESOURCE = {resourceType: 'logical-view', resourceId: 'form.permissionMenus'} as const

/** 一次权限菜单读取所需的传输与执行域。 */
type PermissionMenusReadInput = Readonly<{
  /** 本次应用身份。 */
  sysId: string
  /** 本次被查看人员的正式编号。 */
  userId: string
  /** 当前正式 HTTP 传输。 */
  http: HttpClientBase
  /** 派发前读取当前请求作用域。 */
  readScope(): DataSpaceRequestScope
  /** 原登录人或执行域变化时抛错。 */
  assertCurrent(): void
}>

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''
}

function identity(value: string, name: string): string {
  if (!value.trim() || value !== value.trim() || /[/\\?#]/u.test(value) || value === '.' || value === '..') {
    throw new Error(`${name} 缺少正式身份`)
  }
  return value
}

function permissionCodes(value: unknown): string {
  if (!Array.isArray(value)) return '[]'
  return JSON.stringify(value.flatMap(item => {
    if (!isRecord(item)) return []
    const rowid = text(item['rowid'])
    const nodetext = text(item['Nodetext'] ?? item['NodeText'] ?? item['nodetext'])
    return [{
      rowid,
      Nodetext: nodetext,
      hasPermission: item['hasPermission'] === true,
      status: typeof item['status'] === 'number' ? item['status'] : null,
    }]
  }))
}

function menuRow(item: unknown): DataRow {
  if (!isRecord(item)) throw new Error('权限菜单行无法读取')
  const rowid = identity(text(item['rowid']), '权限菜单')
  return {
    rowid,
    prowid: text(item['prowid']) || '000000',
    FunName: text(item['FunName']),
    conid: text(item['conid']),
    DefaultPermission: text(item['DefaultPermission']),
    permCodes: permissionCodes(item['permCodes']),
  }
}

/** 完整读取指定人员在指定应用内的功能菜单及权限码。 */
export async function readPermissionMenuRows(input: PermissionMenusReadInput): Promise<DataRow[]> {
  const sysId = identity(input.sysId, '应用')
  const userId = identity(input.userId, '人员')
  const scope = input.readScope()
  const mark = fingerprint(scope)
  const check = () => {
    input.assertCurrent()
    if (fingerprint(input.readScope()) !== mark) throw new Error('权限菜单的原登录人或执行域已变化')
  }
  const rows: DataRow[] = []
  const seen = new Set<string>()
  let total: number | undefined
  for (let index = 1; ; index++) {
    check()
    const body = await input.http.request<unknown>({
      method: 'POST',
      url: `/api/FormDesign/menus/withPermissions/${encodeURIComponent(sysId)}/${encodeURIComponent(userId)}`,
      headers: scope.headers, data: {index, size: PAGE_SIZE}, retry: 0, cache: false, meta: {rawEnvelope: true},
    })
    check()
    if (!isRecord(body) || body['Code'] !== 200 || (body['Type'] !== undefined && body['Type'] !== 'success')
      || !isRecord(body['Result'])) throw new Error('未取得人员应用权限菜单')
    const count = body['Result']['Count']
    const items = body['Result']['Items']
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0
      || (total !== undefined && count !== total) || !Array.isArray(items)
      || items.length !== Math.min(PAGE_SIZE, Math.max(count - (index - 1) * PAGE_SIZE, 0))) {
      throw new Error('权限菜单分页结果不完整')
    }
    total = count
    for (const item of items) {
      const row = menuRow(item)
      const key = text(row['rowid'])
      if (seen.has(key)) throw new Error('权限菜单行键重复')
      seen.add(key)
      rows.push(row)
    }
    if (rows.length === count) return rows
    if (index * PAGE_SIZE >= count) throw new Error('权限菜单未读全')
  }
}

/** 从本次只读视图查询上下文读取应用与人员身份。 */
export function readPermissionMenusQuery(view: DataView): Readonly<{sysId: string; userId: string}> {
  return {sysId: text(view.queryContext['sysId']), userId: text(view.queryContext['userId'])}
}

export const permissionMenusResource = RESOURCE
