/**
 * @module @spark-appworks/spark-data:strategies/tree/tree-delegate
 * 职责：TreeManager 懒初始化、行同步与远端树 API 编排。
 * 边界：不替代 DataView 查询权限；结果过期时抛出 TREE_RESULT_STALE。
 * AI用途：追踪树管理器初始化、视图行同步和远端树操作。
 */

import { DataTreeField } from '../../core/tree-field'
import { TreeManager, type FetchNestedInput } from '../../node-tree/tree-manager'
import { dataViewRowFromRecord } from '../../data-view/data-view-rows'
import type { DataTable } from '../../data-table'
import type {
  DataRow, FlatTreeNode, NestedTreeNode, NestedTreeSearchResult, TreeConfig, TreeFieldSelector, TreePath,
} from '../../types'

/** 树委托宿主。 */
type TreeDelegateHost = Readonly<{
  /** 判断视图实例是否已释放。 */
  readonly isDestroyed: () => boolean
  /** 取得维护当前层级关系的实例。 */
  readonly getTreeManager: () => TreeManager | undefined
  /** 替换视图使用的树管理器。 */
  readonly setTreeManager: (manager: TreeManager | undefined) => void
  /** 读取当前父子关系与层级配置。 */
  readonly getTreeConfig: () => TreeConfig | undefined
  /** 更新视图的树配置。 */
  readonly setTreeConfig: (config: TreeConfig) => void
  /** 恢复变更前的树配置。 */
  readonly rollbackTreeConfig: (previous: TreeConfig | undefined) => void
  /** 读取当前已装载行数。 */
  readonly getRowsLength: () => number
  /** 递归访问各层记录。 */
  readonly visitRowsDeep: (visit: (row: DataRow) => void) => void
  /** 读取当前查询对指定行和字段的访问约束。 */
  readonly fieldAccess: (row: DataRow, field: string) => { readonly read: string }
  /** 检查视图是否已取得查询结果。 */
  readonly hasQueryResult: () => boolean
  /** 取得视图所属的表实例。 */
  readonly getDataTable: () => DataTable | null
  /** 用已核验的新结果替换当前行集。 */
  readonly replaceRows: (rows: DataRow[]) => void
  /** 按原行键在当前结果内定位记录。 */
  readonly getRowById: (id: string | number) => DataRow | null
  /** 在编辑前确认结果仍有效且可写。 */
  readonly assertResultWritable: () => void
}>

/** 视图树操作委托。 */
export class TreeDelegate {
  /** 接入当前视图的树配置和行集，供树管理器按需初始化。 */
  constructor(private readonly host: TreeDelegateHost) {}

  /** 收集建立树结构所需的初始记录。 */
  collectTreeSeedRowsFromRows(): FlatTreeNode[] {
    const config = this.host.getTreeConfig()
    if (!config) return []

    const parentIdField = config.parentIdField ?? 'parentId'
    const result: FlatTreeNode[] = []
    const required = [typeof parentIdField === 'object' ? parentIdField : undefined, config.orderField]
      .filter((field): field is TreeFieldSelector => field !== undefined)

    this.host.visitRowsDeep(row => {
      if (required.some(field => this.host.fieldAccess(row, DataTreeField.source(field)).read !== 'visible')) return
      const node = DataTreeField.project(row, config)
      if (node) result.push(node)
    })

    return result
  }

  /** 从当前行集同步树管理器。 */
  syncTreeManagerFromRows(): void {
    if (!this.host.getTreeConfig()) return
    if (this.host.getRowsLength() === 0) {
      this.host.getTreeManager()?.clear()
      return
    }

    const nodes = this.collectTreeSeedRowsFromRows()
    const treeManager = this.ensureTreeManager()
    treeManager.clear()
    treeManager.addNodesToCache(nodes)
  }

  /** 用新配置替换当前层级规则。 */
  replaceTreeConfig(treeConfig: TreeConfig): void {
    const previousConfig = this.host.getTreeConfig()
    const previousManager = this.host.getTreeManager()
    try {
      this.host.setTreeConfig(structuredClone(treeConfig))
      this.host.setTreeManager(undefined)
      if (previousManager || this.host.hasQueryResult()) this.syncTreeManagerFromRows()
    } catch (error) {
      this.host.rollbackTreeConfig(previousConfig)
      this.host.setTreeManager(previousManager)
      throw error
    }
  }

  /** 将树管理器中的层级记录同步回视图。 */
  syncRowsFromTreeManager(): void {
    const manager = this.host.getTreeManager()
    if (!manager) return
    this.host.replaceRows(manager.getAllNodes().map(dataViewRowFromRecord))
  }

  /** 懒初始化 TreeManager（传入 treeConfig 字段映射 + DataTable 的 api 和 HTTP 客户端） */
  ensureTreeManager(): TreeManager {
    let manager = this.host.getTreeManager()
    if (!manager) {
      const cfg = this.host.getTreeConfig() ?? {}
      const table = this.host.getDataTable()
      const api = table?.api
      const httpClient = table?.crudService?.getHttpClient()
      const endpointContextProvider = () => table?.dataSet?.getRequestTemplateParams() ?? {}
      manager = new TreeManager({
        config: cfg,
        ...(api === undefined ? {} : { api }),
        ...(httpClient === undefined ? {} : { httpClient }),
        endpointContextProvider,
      })
      this.host.setTreeManager(manager)
    }
    return manager
  }

  /** 核对当前树管理器仍对应本次操作。 */
  assertTreeManagerCurrent(manager: TreeManager): void {
    if (this.host.isDestroyed() || this.host.getTreeManager() !== manager) throw new Error('TREE_RESULT_STALE: 树视图或配置已失效')
  }

  /** 读取原 TreeManager 的嵌套树，接纳前由查询加载方复核原实例。 */
  async fetchNestedTree(input: FetchNestedInput): Promise<Readonly<{
    rows: NestedTreeNode[]
    assertCurrent: () => void
  }>> {
    const manager = this.ensureTreeManager()
    const rows = await manager.fetchNested(input)
    return {rows, assertCurrent: () => this.assertTreeManagerCurrent(manager)}
  }

  /**
   * 拉取直接子节点并写入缓存（对应 /tree/children）。
   *
   * @param parentId 父节点 ID；null 表示根级节点。
   * @param limit 最大返回子节点数。
   */
  loadTreeChildren(parentId: string | number | null, limit?: number): Promise<FlatTreeNode[]> {
    const manager = this.ensureTreeManager()
    return manager.fetchChildren(parentId, limit).then(rows => {
      this.assertTreeManagerCurrent(manager)
      this.syncRowsFromTreeManager()
      return rows
    })
  }

  /**
   * 获取节点祖先链 ID（对应 /tree/path）。
   *
   * @param id 目标节点 ID。
   */
  loadTreePath(id: string | number): Promise<TreePath> {
    const manager = this.ensureTreeManager()
    return manager.fetchPath(id).then(path => { this.assertTreeManagerCurrent(manager); return path })
  }

  /**
   * 展开到目标节点，差量补齐缓存（对应 /tree/path + /tree/subtree）。
   *
   * @param targetId 目标节点 ID。
   */
  expandTreeToNode(targetId: string | number): Promise<void> {
    const manager = this.ensureTreeManager()
    return manager.expandToNode(targetId).then(() => {
      this.assertTreeManagerCurrent(manager)
      this.syncRowsFromTreeManager()
    })
  }

  /** 在结果可写时移动树节点，完成后核对原树实例并同步视图行。 */
  async moveTreeNode(nodeId: string | number, newParentId: string | number | null, index?: number): Promise<DataRow | null> {
    this.host.assertResultWritable()
    const manager = this.ensureTreeManager()
    return manager.moveNode(nodeId, newParentId, index).then(() => {
      this.assertTreeManagerCurrent(manager)
      this.syncRowsFromTreeManager()
      return this.host.getRowById(nodeId)
    })
  }

  /**
   * 嵌套模式远端搜索（对应 /tree/nested/search）。
   *
   * @param keyword 搜索关键字。
   * @param limit 最大返回匹配节点数。
   */
  searchTreeNested(keyword: string, limit?: number): Promise<NestedTreeSearchResult[]> {
    const manager = this.ensureTreeManager()
    return manager.fetchNestedSearch(keyword, limit).then(rows => { this.assertTreeManagerCurrent(manager); return rows })
  }
}
