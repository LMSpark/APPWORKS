/**
 * @module @spark-appworks/spark-data:query/formal-owner/query/query-tree
 * 职责：将视图树查询转换为正式协议中的节点、方向和父字段。
 * 边界：仅编码请求选项，不根据本地父子关系补造节点或行权限。
 * AI用途：核对树节点标识与协议字段及查询方向的对应关系。
 */
import type { DataSpaceQueryOptions, DataSpaceWireQueryOptions } from '../../formal-table-contract'
import { DataViewQuery } from '../../data-view-query'

export function encodeDataSpaceQueryTree(options: DataSpaceQueryOptions): Pick<DataSpaceWireQueryOptions, 'tree' | 'outputType'> {
  const {tree, outputType} = DataViewQuery.parse({tree: options.tree, outputType: options.outputType})
  if (tree === undefined) return outputType === undefined ? {} : {outputType}
  return {outputType: 'SelfRefData', tree: {
    keyField: tree.keyField.trim(), parentField: tree.parentField.trim(),
    nodeid: tree.nodeId.trim(), type: tree.mode ?? 'child',
    hasChildField: tree.hasChildrenField?.trim() ?? 'hasChild',
  }}
}
