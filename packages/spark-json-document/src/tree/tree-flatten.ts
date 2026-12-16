/**
 * @module @spark-appworks/spark-json-document:tree/tree-flatten
 * 职责：提供 JSON Document/schema 处理中的 tree flatten 能力，支撑 schema 标准化、审计和元数据保留。
 * 边界：只处理 JSON schema/document 结构，不耦合应用页面、Vue 组件或 AI 会话状态。
 * AI用途：校验或标准化配置 schema 时，用本模块确认 JSON 文档层的规则来源。
 */
/**
 * ═══════════════════════════════════════════════════════════════
 * tree/tree-flatten.ts — 平铺 ↔ 树往返管线
 * ═══════════════════════════════════════════════════════════════
 */

import { defineJsonField, type JsonValue, type JsonObject, type JsonDocument } from '../core/json-types'
import type { JsonTreeNode, FlatJsonTreeDocument } from './tree-types'
import { readTreeScalar } from './tree-utils'

/**
 * 从平铺行还原 JsonDocument。按 `order` 字段排序同级子节点。
 *
 * 失败快速：parentId 指向不存在的节点时抛异常。
 */
export function restoreJsonDocumentFromFlat(flat: FlatJsonTreeDocument): JsonDocument {
  const { rows, rootType } = flat
  const idMap = new Map<string, JsonTreeNode>()
  const childrenMap = new Map<string | null, JsonTreeNode[]>()

  for (const row of rows) {
    if (idMap.has(row.id)) throw new Error(`restoreJsonDocumentFromFlat: duplicate id "${row.id}"`)
    idMap.set(row.id, row)
    const siblings = childrenMap.get(row.parentId)
    if (siblings) siblings.push(row)
    else childrenMap.set(row.parentId, [row])
  }

  for (const row of rows) {
    if (row.parentId !== null && !idMap.has(row.parentId)) {
      throw new Error(`restoreJsonDocumentFromFlat: missing parent "${row.parentId}"`)
    }
  }

  for (const siblings of childrenMap.values()) {
    siblings.sort((a, b) => a.order - b.order)
  }

  function buildObject(children: JsonTreeNode[]): JsonObject {
    const obj: JsonObject = {}
    for (const child of children) {
      const key = String(child.segment)
      if (Object.hasOwn(obj, key)) throw new Error(`restoreJsonDocumentFromFlat: duplicate field "${key}" at row "${child.id}"`)
      defineJsonField(obj, key, buildValue(child))
    }
    return obj
  }

  function buildValue(row: JsonTreeNode): JsonValue {
    idMap.delete(row.id)
    const children = childrenMap.get(row.id) ?? []
    if (row.type === 'array') return children.map(buildValue)
    if (row.type === 'object') return buildObject(children)
    if (children.length) throw new Error(`restoreJsonDocumentFromFlat: scalar parent "${row.id}"`)
    return readTreeScalar(row)
  }

  const roots = childrenMap.get(null) ?? []
  const document = rootType === 'array' ? roots.map(buildValue) : buildObject(roots)
  if (idMap.size) throw new Error(`restoreJsonDocumentFromFlat: unreachable rows ${Array.from(idMap.keys()).join(', ')}`)
  return document
}
