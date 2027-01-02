/**
 * @module app:views/features/governance/user-app-authorization/model/user-app-authorization-model
 * 职责：把只读权限菜单投影成标题、默认权限标签和可展示的权限树。
 * 边界：不读取会话角色，不把默认权限或菜单文案当成当前人许可。
 * AI用途：核对缺参标题、字典标签和父子菜单展开。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'

const ROOT_PARENT_ID = '000000'

/** 默认权限字典选项。 */
export type UserAppAuthLabelOption = Readonly<{
  /** 字典值。 */
  value: string
  /** 字典显示名。 */
  label: string
}>

/** 一条功能权限码。 */
export type UserAppAuthPermissionCode = Readonly<{
  /** 权限码显示名。 */
  nodetext: string
  /** 本次查询是否声明有该权限。 */
  hasPermission: boolean
}>

/** 权限树节点。 */
export type UserAppAuthTreeNode = Readonly<{
  /** 正式菜单行键。 */
  rowid: string
  /** 功能名称。 */
  funName: string
  /** 默认权限原值。 */
  defaultPermission: string
  /** 默认权限显示名。 */
  defaultPermissionLabel: string
  /** 具体权限码。 */
  permCodes: readonly UserAppAuthPermissionCode[]
  /** 子节点。 */
  children: readonly UserAppAuthTreeNode[]
  /** 展示缩进层级。 */
  depth: number
}>

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''
}

/** 生成只读页标题。 */
export function createUserAppAuthorizationTitle(input: Readonly<{userName: unknown; appName: unknown}>): string {
  const userName = text(input.userName)
  const appName = text(input.appName)
  if (userName && appName) return `${userName}在${appName}中的权限`
  if (userName) return `${userName}的应用权限`
  if (appName) return `${appName}中的权限`
  return '用户应用权限查看'
}

/** 把默认权限原值投影为字典标签；缺值或未知值记为未配置。 */
export function resolveUserAppDefaultPermissionLabel(value: unknown, options: readonly UserAppAuthLabelOption[]): string {
  const normalized = text(value)
  if (!normalized) return '未配置'
  return options.find(item => item.value === normalized)?.label ?? '未配置'
}

function parsePermissionCodes(value: unknown): UserAppAuthPermissionCode[] {
  const parsed: unknown = typeof value === 'string' ? parseJson(value) : value
  if (!Array.isArray(parsed)) return []
  return parsed.flatMap(item => {
    if (!isRecord(item)) return []
    const nodetext = text(item['Nodetext'])
    return [{nodetext: nodetext || '-', hasPermission: item['hasPermission'] === true}]
  })
}

function parseJson(value: string): unknown {
  try {
    const parsed: unknown = JSON.parse(value)
    return parsed
  } catch {
    return []
  }
}

type MutableNode = {
  rowid: string
  prowid: string
  funName: string
  defaultPermission: string
  defaultPermissionLabel: string
  permCodes: UserAppAuthPermissionCode[]
  children: MutableNode[]
}

function freeze(node: MutableNode, depth: number): UserAppAuthTreeNode {
  return {
    rowid: node.rowid, funName: node.funName, defaultPermission: node.defaultPermission,
    defaultPermissionLabel: node.defaultPermissionLabel, permCodes: node.permCodes,
    children: node.children.map(child => freeze(child, depth + 1)), depth,
  }
}

/** 按正式 rowid/prowid 组装权限树；缺父节点时保留为根。 */
export function buildUserAppAuthTree(rows: readonly DataRow[], options: readonly UserAppAuthLabelOption[]): UserAppAuthTreeNode[] {
  const nodes = new Map<string, MutableNode>()
  const ordered: MutableNode[] = []
  for (const row of rows) {
    const rowid = text(row['rowid'])
    if (!rowid || nodes.has(rowid)) throw new Error('权限菜单缺少唯一行键')
    const node: MutableNode = {
      rowid, prowid: text(row['prowid']), funName: text(row['FunName']) || rowid,
      defaultPermission: text(row['DefaultPermission']),
      defaultPermissionLabel: resolveUserAppDefaultPermissionLabel(row['DefaultPermission'], options),
      permCodes: parsePermissionCodes(row['permCodes']), children: [],
    }
    nodes.set(rowid, node)
    ordered.push(node)
  }
  const roots: MutableNode[] = []
  for (const node of ordered) {
    if (!node.prowid || node.prowid === ROOT_PARENT_ID) {
      roots.push(node)
      continue
    }
    const parent = nodes.get(node.prowid)
    if (!parent) roots.push(node)
    else parent.children.push(node)
  }
  return roots.map(node => freeze(node, 0))
}

/** 将权限树展开为带缩进的只读行。 */
export function flattenUserAppAuthTree(nodes: readonly UserAppAuthTreeNode[]): UserAppAuthTreeNode[] {
  return nodes.flatMap(node => [node, ...flattenUserAppAuthTree(node.children)])
}
