/**
 * @module @spark-appworks/spark-data:types/tree
 * 职责：定义树字段选择、节点层级、路径和展示形状。
 * 边界：展示路径不能代替正式行键或父行新增许可。
 * AI用途：选择平铺和嵌套节点输入并核对父子定位。
 */
import type {DataFieldMemberRef} from '../core/data-field-member'

// ═══════════════════════════════════════════════════════
// 9. 树结构配置 & 树节点类型
//
// 树形态由视图层组织，模型层始终存储平铺数据。
// ═══════════════════════════════════════════════════════

/** 平面字段名保持字面含义；JSON成员须显式声明源字段和路径。 */
export type TreeFieldSelector = string | DataFieldMemberRef

/**
 * 树结构字段配置（属于视图层，固化在 DataView）。
 *
 * 树操作 HTTP 接口族配置在 `CrudApi`；模型层始终存储平铺数据，树形态由视图层组织。
 */
export type TreeConfig = {
  /** 节点 ID 字段名 */
  idField?: string
  /** 父节点 ID 字段名 */
  parentIdField?: TreeFieldSelector
  /** 本地同父节点数值升序；必须为有限number，相等保持来源顺序，不发送服务端。 */
  orderField?: TreeFieldSelector
  /** 根节点的父字段值；省略按null/undefined根处理。保留0和空字符串，不把其他孤立节点当根。只影响本地树组织，不改写记录或服务端查询参数。 */
  rootParentValue?: string | number
  /** 精确匹配的多个本地根父字段值；null 同时包含 null 与 undefined。不可与 rootParentValue 同时声明，也不发送到服务端。 */
  rootParentValues?: ReadonlyArray<string | number | null>
  /** 节点文本显示字段名 */
  textField?: string
  /** 最大展开深度 */
  depthLimit?: number
  /** 是否懒加载子节点 */
  lazy?: boolean
  /**
   * 树视图模式（默认 'flat'）：模型层始终存储平铺数据，视图层选择返回 flat 还是 nested 组织方式
   */
  treeMode?: 'flat' | 'nested'
  /**
   * 服务端分页策略：root 按根节点分页并返回 descendants；flat 按扁平行集合分页。
   */
  serverPaginationMode?: 'root' | 'flat'
  /** 服务端过滤树时是否保留祖先链，默认 include-ancestors */
  filterMode?: 'include-ancestors' | 'node-only'}

/** 平面树节点——服务端 flat 模式返回的基本行形状 */
export type FlatTreeNode = {
  /** 节点 ID */
  id: string | number
  /** 父节点 ID */
  parentId?: string | number | null
  /** 节点名称 */
  name: string
  /** 节点深度（根节点为 0） */
  level?: number
  /** 是否有子节点 */
  hasChildren?: boolean
  /** 子节点是否已加载 */
  isLoaded?: boolean
  /** 扩展字段 */
  [key: string]: unknown}

/** 嵌套树节点——在 FlatTreeNode 基础上增加 children 数组 */
export type NestedTreeNode = FlatTreeNode & {
  /** 子节点列表 */
  children: NestedTreeNode[]}

/** 树路径——祖先链 ID 列表和可选的节点详情 */
export type TreePath = {
  /** 从根到当前节点的 ID 路径 */
  pathIds: Array<string | number>
  /** 从根到当前节点的节点详情（可选） */
  pathNodes?: FlatTreeNode[]}

/**
 * 嵌套树搜索结果——对应 /tree/nested/search 接口返回格式。
 * 匹配节点 + 从根到该节点的祖先链（含自身），前端可直接展开定位。
 */
export type NestedTreeSearchResult = {
  /** 匹配的节点 */
  node: FlatTreeNode
  /** 从根到该节点的祖先链（含自身，顺序为根→叶） */
  path: FlatTreeNode[]}
