/**
 * @module @spark-appworks/spark-data:strategies/dataset/dataset-link-definition-delegate
 * 职责：DataSet 资源关系与 DataView 输入/字段级联定义的校验、查找、新增、更新与删除。
 * 边界：每次变更后经注入的 rebuild 回调重建索引与运行时；不持有索引状态，只经 DataSetLinkHost 读写 `resourceRelations`/`viewCascades`。
 * AI用途：检查资源关系与查询、字段级联的定义分别在哪一步校验和更新。
 */

import { deepClone, isRecord } from '@spark-appworks/spark-utils'
import type {
  DataResourceRelation, DataResourceRelationInput, DataViewCascade, DataViewCascadeSelector, DataViewQueryCascade,
} from '../../types'
import { ResourceRelationDefinition } from '../../query/resource-relation-definition'
import { DataViewFieldCascadeDefinition } from '../cascade/field-cascade-definition'
import { DataViewQueryCascadeInputs } from '../cascade/query-cascade-inputs'
import type { DataSetLinkHost } from './dataset-link-host'

/** 资源关系选择器；多个同端点关系时须以 relationId 或字段消歧。 */
export type DataSetResourceRelationSelector = {
  /** 关系或级联中提供输入的父表。 */
  parentTable: string
  /** 关系或级联中接收输入的子表。 */
  childTable: string
  /** 在关系集合中定位待处理的声明。 */
  relationId?: string
  /** 从父行提取关联值的字段。 */
  parentField?: string
  /** 接收上游关联值的子表字段。 */
  childField?: string
}

/** 资源关系与级联定义委托。 */
export class DataSetLinkDefinitionDelegate {
  /**
   * @param host 本 DataSet 的窄宿主。
   * @param rebuildDataLinks 定义变更后重建索引与运行时（由索引委托持有）。
   */
  constructor(
    private readonly host: DataSetLinkHost,
    private readonly rebuildDataLinks: () => void,
  ) {}

  private resolveResourceRelationIndex(selector: DataSetResourceRelationSelector): number {
    const matches = (this.host.getResourceRelations() ?? [])
      .map((relation, index) => ({ relation, index }))
      .filter(({ relation }) => {
        if (relation.parentTable !== selector.parentTable || relation.childTable !== selector.childTable) return false
        if (selector.relationId !== undefined && relation.relationId !== selector.relationId) return false
        if (selector.parentField !== undefined && !this.relationHasField(relation, selector.parentField, 'parent')) return false
        if (selector.childField !== undefined && !this.relationHasField(relation, selector.childField, 'child')) return false
        return true
      })

    if (matches.length === 0) {
      throw new Error(`Relation ${selector.parentTable}→${selector.childTable} not found`)
    }
    if (matches.length > 1) {
      throw new Error(`Relation ${selector.parentTable}→${selector.childTable} is ambiguous, specify relationId`)
    }
    const match = matches[0]
    if (!match) {
      throw new Error(`Relation ${selector.parentTable}→${selector.childTable} not found`)
    }
    return match.index
  }

  private relationHasField(relation: DataResourceRelation, fieldName: string, side: 'parent' | 'child'): boolean {
    return ResourceRelationDefinition.referencesField({expression: relation.filterExpression,
      parentTable: relation.parentTable, childTable: relation.childTable,
      tableName: side === 'parent' ? relation.parentTable : relation.childTable, fieldName})
  }

  private resolveCascadeIndex(selector: DataViewCascadeSelector, required = true): number {
    if (!isRecord(selector)) throw new Error('Cascade selector must be an object')
    const endpoints = [selector.parentTable, selector.parentViewId, selector.childTable, selector.childViewId]
    const hasEndpoints = endpoints.some(value => value !== undefined)
    if ((selector.cascadeId !== undefined && (typeof selector.cascadeId !== 'string' || !selector.cascadeId.trim()))
      || (hasEndpoints && endpoints.some(value => typeof value !== 'string' || !value.trim()))
      || (!hasEndpoints && selector.cascadeId === undefined)) throw new Error('Cascade selector requires an identity or complete endpoints')
    const matches = (this.host.getViewCascades() ?? []).flatMap((cascade, index) => {
      if (selector.cascadeId !== undefined && cascade.cascadeId !== selector.cascadeId) return []
      if (hasEndpoints && (cascade.kind === 'field'
        || cascade.parentTable !== selector.parentTable || cascade.parentViewId !== selector.parentViewId
        || cascade.childTable !== selector.childTable || cascade.childViewId !== selector.childViewId)) return []
      return [index]
    })
    if (matches.length > 1) throw new Error('Cascade selector is ambiguous; provide cascadeId')
    const index = matches[0] ?? -1
    if (required && index < 0) throw new Error('Cascade not found')
    return index
  }

  /** 按唯一身份读取级联；旧 query 也可使用完整端点，歧义会报错。 */
  getCascade(selector: DataViewCascadeSelector): DataViewCascade | undefined {
    const index = this.resolveCascadeIndex(selector, false)
    return this.host.getViewCascades()?.[index]
  }

  /**
   * 添加 DataResourceRelation（数据资源字段关系）。
   * @throws 引用的表/字段不存在或关系已重复时抛 Error
   */
  addResourceRelation(params: DataResourceRelationInput): DataResourceRelation {
    this.host.assertNotDestroyed()
    const relation = ResourceRelationDefinition.normalize(params, this.host.getTables())
    const parentTable = this.host.getTable(relation.parentTable)
    const childTable = this.host.getTable(relation.childTable)
    if (!parentTable) throw new Error(`Parent table "${relation.parentTable}" not found`)
    if (!childTable) throw new Error(`Child table "${relation.childTable}" not found`)
    const duplicate = (this.host.getResourceRelations() ?? []).some(existing => relation.relationId !== undefined
      ? existing.relationId === relation.relationId
      : JSON.stringify(existing.filterExpression) === JSON.stringify(relation.filterExpression)
        && existing.parentTable === relation.parentTable && existing.childTable === relation.childTable)
    if (duplicate) throw new Error(`Relation ${relation.parentTable}→${relation.childTable} already exists`)
    this.host.setResourceRelations([...(this.host.getResourceRelations() ?? []), relation])
    this.rebuildDataLinks()
    return relation
  }

  /**
   * 更新 DataResourceRelation。
   * 若存在多个同 parentTable→childTable 的关系，必须显式指定 parentField/childField 消歧。
   */
  updateResourceRelation(
    selector: DataSetResourceRelationSelector,
    updates: Partial<DataResourceRelation>,
  ): DataResourceRelation {
    this.host.assertNotDestroyed()
    const idx = this.resolveResourceRelationIndex(selector)
    const current = this.host.getResourceRelations()?.[idx]
    if (!current) {
      throw new Error(`Relation ${selector.parentTable}→${selector.childTable} not found`)
    }
    const next = ResourceRelationDefinition.normalize({...current, ...updates}, this.host.getTables())
    if (!this.host.getTable(next.parentTable) || !this.host.getTable(next.childTable)) throw new Error('Relation endpoints must reference existing tables')

    const duplicate = (this.host.getResourceRelations() ?? []).some((relation, relationIndex) => {
      if (relationIndex === idx) return false
      if (next.relationId !== undefined && relation.relationId === next.relationId) return true
      return next.relationId === undefined && relation.parentTable === next.parentTable && relation.childTable === next.childTable
        && JSON.stringify(relation.filterExpression) === JSON.stringify(next.filterExpression)
    })
    if (duplicate) {
      throw new Error(`Relation ${next.parentTable}→${next.childTable} already exists`)
    }

    this.host.setResourceRelations((this.host.getResourceRelations() ?? []).map((relation, relationIndex) => relationIndex === idx ? next : relation))
    this.rebuildDataLinks()
    return next
  }

  /**
   * 删除 DataResourceRelation。
   * @throws 关系不存在时抛 Error
   */
  removeResourceRelation(selector: DataSetResourceRelationSelector): void {
    this.host.assertNotDestroyed()
    const idx = this.resolveResourceRelationIndex(selector)
    const relation = this.host.getResourceRelations()?.[idx]
    if (!relation) {
      throw new Error(`Relation ${selector.parentTable}→${selector.childTable} not found`)
    }

    this.host.setResourceRelations((this.host.getResourceRelations() ?? []).filter((_item, index) => index !== idx))
    this.rebuildDataLinks()
  }

  /** 校验输入级联的端点、视图与字段绑定；只读，不改定义。 */
  assertCascadeShape(cascade: DataViewQueryCascade): void {
    const input: unknown = cascade
    const allowed = ['kind', 'cascadeId', 'sourceRelationId', 'parentTable', 'parentViewId',
      'childTable', 'childViewId', 'filterBindings', 'inputBindings', 'when', 'autoLoad']
    if (!isRecord(input) || Object.keys(input).some(key => !allowed.includes(key))
      || (input['kind'] !== undefined && input['kind'] !== 'query')
      || [input['parentTable'], input['parentViewId'], input['childTable'], input['childViewId']]
        .some(value => typeof value !== 'string' || !value.trim())
      || !Array.isArray(input['filterBindings'])) throw new Error('QUERY_CASCADE_CONFIG: invalid query definition')
    const parentTable = this.host.getTable(cascade.parentTable)
    if (!parentTable) throw new Error(`Parent table "${cascade.parentTable}" not found`)
    const childTable = this.host.getTable(cascade.childTable)
    if (!childTable) throw new Error(`Child table "${cascade.childTable}" not found`)
    const parentView = parentTable.getView(cascade.parentViewId)
    if (!parentView) throw new Error(`Parent view "${cascade.parentTable}:${cascade.parentViewId}" not found`)
    const childView = childTable.getView(cascade.childViewId)
    if (!childView) throw new Error(`Child view "${cascade.childTable}:${cascade.childViewId}" not found`)
    const inputBindings = DataViewQueryCascadeInputs.parse(cascade.inputBindings)
    DataViewQueryCascadeInputs.parseFilters(cascade.filterBindings)
    for (const condition of DataViewQueryCascadeInputs.parseWhen(cascade.when)) {
      if (!parentView.columns.some(column => column.name === condition.field)) throw new Error(`QUERY_CASCADE_INPUT: Source field ${condition.field} not found`)
    }
    if (cascade.filterBindings.length === 0 && inputBindings.length === 0) {
      throw new Error(`Cascade ${cascade.parentTable}:${cascade.parentViewId}→${cascade.childTable}:${cascade.childViewId} requires filterBindings`)
    }
    for (const binding of inputBindings) {
      for (const field of [binding.sourceField, binding.when?.field]) {
        if (field !== undefined && !parentView.columns.some(column => column.name === field)) {
          throw new Error(`QUERY_CASCADE_INPUT: Source field "${field}" not found in view "${cascade.parentTable}:${cascade.parentViewId}"`)
        }
      }
    }
    for (const binding of cascade.filterBindings) {
      if (binding.sourceField !== undefined && !parentView.columns.some(column => column.name === binding.sourceField)) {
        throw new Error(`Source field "${binding.sourceField}" not found in view "${cascade.parentTable}:${cascade.parentViewId}"`)
      }
      if (!childView.columns.some(column => column.name === binding.targetField)) {
        throw new Error(`Target field "${binding.targetField}" not found in view "${cascade.childTable}:${cascade.childViewId}"`)
      }
    }
  }

  /**
   * 添加 DataViewCascade（DataView 输入级联）。
   * @throws 级联引用非法或重复时抛 Error
   */
  addCascade(cascade: DataViewCascade): DataViewCascade {
    this.host.assertNotDestroyed()
    if (cascade.kind === 'field') {
      const next = DataViewFieldCascadeDefinition.parse(cascade)
      DataViewFieldCascadeDefinition.validateAll([...(this.host.getViewCascades() ?? []), next])
      DataViewFieldCascadeDefinition.validateRuntime([next], this.host.getDataSet())
      this.host.setViewCascades([...(this.host.getViewCascades() ?? []), next])
      this.rebuildDataLinks()
      return next
    }
    this.assertCascadeShape(cascade)
    const dup = (this.host.getViewCascades() ?? []).some(dep => {
      if (dep.kind === 'field') return dep.cascadeId === cascade.cascadeId
      if (cascade.cascadeId !== undefined && dep.cascadeId === cascade.cascadeId) return true
      return dep.parentTable === cascade.parentTable
        && dep.parentViewId === cascade.parentViewId
        && dep.childTable === cascade.childTable
        && dep.childViewId === cascade.childViewId
        && JSON.stringify(dep.filterBindings) === JSON.stringify(cascade.filterBindings)
        && JSON.stringify(dep.inputBindings) === JSON.stringify(cascade.inputBindings)
    })
    if (dup) {
      throw new Error(`Cascade ${cascade.parentTable}:${cascade.parentViewId}→${cascade.childTable}:${cascade.childViewId} already exists`)
    }

    const next = deepClone(cascade)
    const candidates = [...(this.host.getViewCascades() ?? []), next]
    DataViewQueryCascadeInputs.validateAll(candidates)
    const fields = DataViewFieldCascadeDefinition.validateAll(candidates)
    DataViewFieldCascadeDefinition.validateRuntime(fields, this.host.getDataSet())
    this.host.setViewCascades(candidates)
    this.rebuildDataLinks()
    return next
  }

  /**
   * 更新 DataViewCascade。
   * 资源关系与输入级联独立；这里只校验 DataView 端点和字段绑定。
   */
  updateCascade(
    selector: DataViewCascadeSelector,
    updates: Partial<DataViewCascade>,
  ): DataViewCascade {
    this.host.assertNotDestroyed()
    const idx = this.resolveCascadeIndex(selector)
    const current = this.host.getViewCascades()?.[idx]
    if (!current) throw new Error('Cascade not found')
    if (!isRecord(updates)) throw new Error('Cascade updates must be an object')
    if (Object.hasOwn(updates, 'kind') && (updates.kind ?? 'query') !== (current.kind ?? 'query')) {
      throw new Error('Cascade kind cannot be changed')
    }
    let next: DataViewCascade
    if (current.kind === 'field') {
      next = DataViewFieldCascadeDefinition.parse({...current, ...updates})
    } else {
      const {kind, ...queryUpdates} = updates
      if (kind === 'field') throw new Error('Cascade kind cannot be changed')
      const candidate = deepClone({...current, ...queryUpdates, ...(kind === undefined ? {} : {kind})})
      this.assertCascadeShape(candidate)
      if ((this.host.getViewCascades() ?? []).some((dep, index) => index !== idx && dep.kind !== 'field'
        && dep.parentTable === candidate.parentTable && dep.parentViewId === candidate.parentViewId
        && dep.childTable === candidate.childTable && dep.childViewId === candidate.childViewId
        && JSON.stringify(dep.filterBindings) === JSON.stringify(candidate.filterBindings)
        && JSON.stringify(dep.inputBindings) === JSON.stringify(candidate.inputBindings))) {
        throw new Error('Cascade already exists')
      }
      next = candidate
    }
    const candidates = (this.host.getViewCascades() ?? []).map((item, index) => index === idx ? next : item)
    DataViewQueryCascadeInputs.validateAll(candidates)
    const fields = DataViewFieldCascadeDefinition.validateAll(candidates)
    DataViewFieldCascadeDefinition.validateRuntime(fields, this.host.getDataSet())
    this.host.setViewCascades(candidates)
    this.rebuildDataLinks()
    return next
  }

  /**
   * 删除 DataViewCascade。
   * @throws 级联不存在时抛 Error
   */
  removeCascade(selector: DataViewCascadeSelector): void {
    this.host.assertNotDestroyed()
    const idx = this.resolveCascadeIndex(selector)
    this.host.setViewCascades((this.host.getViewCascades() ?? []).filter((_item, index) => index !== idx))
    this.rebuildDataLinks()
  }
}
