/**
 * @module @spark-appworks/spark-data:strategies/request/tree-draft-readback
 * 职责：按原节点和方向核验树查询回读。
 * 边界：节点定位不能代替正式行键，筛选与投影仍须匹配原查询。
 * AI用途：检查树地址、父链接和正式主键各自的变化对草稿恢复的影响。
 */
import {DataTreeField} from '../../core/tree-field'
import type {DataView} from '../../data-view/data-view'
import {sameQueryReplacementValue} from '../../data-view/data-view-query-replacement'
import type {DataViewQueryResult, DataViewQueryRow} from '../../data-view/data-view-query-save-types'
import type {DataRow, QueryParams, TreeFieldSelector} from '../../types'

/** 树节点所在的正式查询结果及该次查询中的原行。 */
type NodeSnapshot = Readonly<{
  /** 保留本次结果的查询上下文，用于核对行身份与权限。 */
  context: DataViewQueryResult;
  /** 本项校验或处理所对应的行数据。 */
  row: DataViewQueryRow
}>

export function isTreeReadback(view: DataView, input?: QueryParams): boolean {
  return input?.tree !== undefined || input?.outputType === 'SelfRefData'
    || view.queryConfig.tree !== undefined || view.queryConfig.outputType === 'SelfRefData' || view.treeConfig !== undefined
}

/** 只重用已捕获的树节点和方向，其他筛选、投影和执行输入仍须完全一致。 */
export function matchOriginalTreeSelection(original: QueryParams, candidate: QueryParams): QueryParams | undefined {
  if (sameQueryReplacementValue(original, candidate)) return candidate
  const {tree, outputType, ...base} = original
  const {tree: _candidateTree, outputType: candidateMode, ...next} = candidate
  if (!tree || outputType !== undefined && outputType !== 'SelfRefData'
    || candidateMode !== undefined && candidateMode !== 'SelfRefData' || !sameQueryReplacementValue(base, next)) return
  return structuredClone(original)
}

function topologyError(message: string): Error {
  return new Error(`DATA_VIEW_TREE_DRAFT: ${message}，原草稿已保留`)
}

/** 树地址和父链接独立于正式行主键。恢复普通草稿时不得改变已有树地址。 */
export class TreeDraftReadback {
  private readonly keys: readonly string[]
  private readonly links: readonly TreeFieldSelector[]

  /** 从视图和本次查询参数捕获树节点的原始定位信息。 */
  constructor(view: DataView, input: QueryParams | undefined) {
    const configured = view.treeConfig
    const keys = new Set<string>(), links: TreeFieldSelector[] = []
    if (input?.tree) {
      keys.add(input.tree.keyField)
      links.push(input.tree.parentField)
    }
    if (configured) {
      keys.add(configured.idField ?? 'id')
      if (configured.parentIdField !== undefined) links.push(DataTreeField.parse(configured.parentIdField))
      else if (view.dataTable?.columns.some(column => column.name === 'parentId')) links.push('parentId')
    }
    this.keys = [...keys]
    this.links = [...this.keys, ...links]
  }

  /** 核对回读后仍是原来选定的树节点。 */
  assertSameNode(previous: NodeSnapshot, current: NodeSnapshot): void {
    const before = this.readLinks(previous), after = this.readLinks(current)
    if (!sameQueryReplacementValue(before, after)) throw topologyError('原节点键或父节点已变化')
  }

  /** 检查恢复草稿后父子结构是否保持一致。 */
  retainsTopology(row: DataViewQueryRow, patch: Partial<DataRow>): boolean {
    const edited = {...row, ...patch}
    return this.links.every(link => sameQueryReplacementValue(DataTreeField.read(row, link), DataTreeField.read(edited, link)))
  }

  /** 核对平铺记录是否符合树恢复要求。 */
  assertFlatRows(rows: ReadonlySet<DataViewQueryRow>): void {
    if ([...rows].some(row => Array.isArray(row['children']))) throw topologyError('嵌套记录需要独立的正式行归属')
    for (const field of this.keys) {
      const keys = new Set<string>()
      for (const row of rows) {
        const id = row[field]
        if (!(typeof id === 'string' && id.trim() || typeof id === 'number' && Number.isFinite(id))
          || keys.has(String(id))) throw topologyError('新结果与本地草稿的树节点键缺失或重复')
        keys.add(String(id))
      }
    }
  }

  private readLinks({context, row}: NodeSnapshot): unknown[] {
    return this.links.map(link => {
      const field = DataTreeField.source(link)
      if (!Object.hasOwn(row, field) || context.readFieldAccess(row, field) !== 'visible') throw topologyError('树结构字段不可读')
      return DataTreeField.read(row, link)
    })
  }
}
