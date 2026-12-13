/**
 * @module @spark-appworks/spark-data:strategies/crud-tool/crud-tool-relations-delegate
 * 职责：DataSetCrudTool 表关系与视图级联 CRUD。
 * 边界：维护显式关系和级联定义，不根据表间引用自动授予数据访问权限。
 * AI用途：区分资源关系和视图级联各自的增删改入口。
 */

import { ResourceRelationDefinition } from '../../query/resource-relation-definition'
import type { DataSet } from '../../dataset/dataset'
import type {
  DataResourceRelation,
  DataResourceRelationInput,
  DataViewCascade,
  DataViewCascadeSelector,
} from '../../types'
import type {
  DataSetCrudToolCascadeFilter,
  DataSetCrudToolCreateCascadeParams,
  DataSetCrudToolUpdateCascadeParams,
  DataSetCrudToolUpdateResourceRelationParams,
  ResourceRelationSelector,
} from '../../dataset/dataset-crud-tool-types'

/** 关系与级联委托宿主。 */
type CrudToolRelationsHost = Readonly<{
  readonly getDataSet: () => DataSet
  readonly afterWrite: () => void
  readonly requireObjectArg: <T extends object>(value: T, label: string) => T
}>

/** DataSetCrudTool 关系与级联委托。 */
export class CrudToolRelationsDelegate {
  /** 接入当前数据集的关系和级联维护入口。 */
  constructor(private readonly host: CrudToolRelationsHost) {}

  listResourceRelations(filter?: Partial<Pick<DataResourceRelation, 'parentTable' | 'childTable'>>): DataResourceRelation[] {
    return (this.host.getDataSet().resourceRelations ?? []).filter((relation) => {
      if (filter?.parentTable !== undefined && relation.parentTable !== filter.parentTable) return false
      if (filter?.childTable !== undefined && relation.childTable !== filter.childTable) return false
      return true
    })
  }

  getResourceRelation(selector: ResourceRelationSelector): DataResourceRelation | undefined {
    const matches = (this.host.getDataSet().resourceRelations ?? []).filter((relation) => {
      if (relation.parentTable !== selector.parentTable || relation.childTable !== selector.childTable) return false
      if (selector.relationId !== undefined && relation.relationId !== selector.relationId) return false
      if (selector.parentField !== undefined && !ResourceRelationDefinition.referencesField({
        expression: relation.filterExpression, parentTable: relation.parentTable, childTable: relation.childTable,
        tableName: relation.parentTable, fieldName: selector.parentField,
      })) return false
      if (selector.childField !== undefined && !ResourceRelationDefinition.referencesField({
        expression: relation.filterExpression, parentTable: relation.parentTable, childTable: relation.childTable,
        tableName: relation.childTable, fieldName: selector.childField,
      })) return false
      return true
    })
    if (matches.length > 1) {
      throw new Error(`Relation ${selector.parentTable}→${selector.childTable} is ambiguous, specify relationId`)
    }
    return matches[0]
  }

  createResourceRelation(params: DataResourceRelationInput): DataResourceRelation {
    const relation = this.host.getDataSet().addResourceRelation(params)
    this.host.afterWrite()
    return relation
  }

  updateResourceRelation(params: DataSetCrudToolUpdateResourceRelationParams): DataResourceRelation {
    const updates = this.host.requireObjectArg(params.updates, 'updateResourceRelation.updates')
    const result = this.host.getDataSet().updateResourceRelation(params.selector, updates)
    this.host.afterWrite()
    return result
  }

  deleteResourceRelation(selector: ResourceRelationSelector): void {
    this.host.getDataSet().removeResourceRelation(selector)
    this.host.afterWrite()
  }

  listCascades(filter?: DataSetCrudToolCascadeFilter): DataViewCascade[] {
    return (this.host.getDataSet().viewCascades ?? []).filter(cascade => {
      if (filter?.kind !== undefined && (cascade.kind ?? 'query') !== filter.kind) return false
      if (cascade.kind === 'field') {
        return (filter?.parentTable === undefined || cascade.parents.some(parent => parent.tableName === filter.parentTable))
          && (filter?.childTable === undefined || (cascade.optionsView.scope === undefined && cascade.optionsView.tableName === filter.childTable))
      }
      if (filter?.parentTable !== undefined && cascade.parentTable !== filter.parentTable) return false
      if (filter?.childTable !== undefined && cascade.childTable !== filter.childTable) return false
      return true
    })
  }

  getCascade(params: DataViewCascadeSelector): DataViewCascade | undefined {
    return this.host.getDataSet().getCascade(params)
  }

  createCascade(params: DataSetCrudToolCreateCascadeParams): DataViewCascade {
    const cascadeInput = this.host.requireObjectArg(params.cascade, 'createCascade.cascade')
    const cascade = this.host.getDataSet().addCascade(cascadeInput)
    this.host.afterWrite()
    return cascade
  }

  updateCascade(params: DataSetCrudToolUpdateCascadeParams): DataViewCascade {
    const {updates, ...selector} = params
    const result = this.host.getDataSet().updateCascade(selector, updates)
    this.host.afterWrite()
    return result
  }

  deleteCascade(params: DataViewCascadeSelector): void {
    this.host.getDataSet().removeCascade(params)
    this.host.afterWrite()
  }
}