/**
 * @module @spark-appworks/spark-data:strategies/dataset/dataset-link-index-delegate
 * 职责：DataSet 级联与资源关系索引的查询、重建，输入级联过滤解析，以及字段级联运行时的读取、刷新与监听。
 * 边界：不新增或修改级联与关系定义（见 DataSetLinkDefinitionDelegate）；索引与运行时状态由 DataSetLinkState 独占。
 * AI用途：查找输入过滤的级联来源，核对索引重建和监听刷新时机。
 */

import type {
  DataResourceRelation, DataViewFieldCascadeAddress, DataViewFieldCascadeState, DataViewQueryCascade,
} from '../../types'
import type { DataViewFilterTree } from '../../query/filter/data-view-filter-contract'
import { DataViewFilter } from '../../query/filter/data-view-filter'
import { toFilterScalar } from '../../dataset/dataset-save-journal-support'
import { DataViewCascadeValueBinding } from '../cascade/cascade-value-binding'
import { DataViewFieldCascadeDefinition } from '../cascade/field-cascade-definition'
import { DataViewFieldCascadeRuntime } from '../cascade/field-cascade-runtime'
import { DataViewOptionFillRuntime } from '../cascade/option-fill-runtime'
import { DataViewQueryCascadeInputs } from '../cascade/query-cascade-inputs'
import type { DataSetFieldCascadeListener, DataSetLinkState } from './dataset-link-state'
import type { DataSetLinkHost } from './dataset-link-host'

/** 级联与资源关系索引委托。 */
export class DataSetLinkIndexDelegate {
  /**
   * @param host 本 DataSet 的窄宿主。
   * @param state 本 DataSet 的索引与运行时状态。
   * @param assertCascadeShape 重建前对带 inputBindings 的输入级联做形状校验（由定义委托持有）。
   */
  constructor(
    private readonly host: DataSetLinkHost,
    private readonly state: DataSetLinkState,
    private readonly assertCascadeShape: (cascade: DataViewQueryCascade) => void,
  ) {}

  /** 查询以指定 DataView 为源的目标级联（视图级索引）。 */
  getChildCascades(parentTable: string, parentViewId: string): DataViewQueryCascade[] {
    return this.state.childCascades(parentTable, parentViewId)
  }

  /** 查询以指定 DataView 为目标的源级联（视图级索引）。 */
  getParentCascades(childTable: string, childViewId: string): DataViewQueryCascade[] {
    return this.state.parentCascades(childTable, childViewId)
  }

  /** 查询以指定资源为父的所有资源关系（聚合函数消费）。 */
  getResourceChildRelations(parentTable: string): DataResourceRelation[] {
    return this.state.resourceChildRelations(parentTable)
  }

  /** 查询以指定资源为子的所有资源关系。 */
  getResourceParentRelations(childTable: string): DataResourceRelation[] {
    return this.state.resourceParentRelations(childTable)
  }

  /** 清空 DataView 输入级联索引；整体替换定义时先于重建调用。 */
  clearCascadeIndex(): void {
    this.state.clearCascadeIndex()
  }

  /** 将 DataView 输入级联解析为目标视图过滤表达式。 */
  resolveCascadeFilter(rel: DataViewQueryCascade): DataViewFilterTree | undefined | null {
    const dataSet = this.host.getDataSet()
    if (!DataViewQueryCascadeInputs.enabled(dataSet, rel)) return null
    if (rel.filterBindings.length === 0) return undefined
    const values = DataViewCascadeValueBinding.inputs(dataSet, rel.filterBindings.map(binding => ({
      tableName: rel.parentTable, viewId: rel.parentViewId,
      ...(binding.sourceField === undefined ? {} : {field: binding.sourceField}),
    })))
    if (values === undefined) return null
    const filters: DataViewFilterTree[] = []
    for (const [index, binding] of rel.filterBindings.entries()) {
      const value = values[index]
      // 空选择限定为零行，不能按可选标量省略或改查空字段。
      if (binding.sourceField === undefined && Array.isArray(value) && value.length === 0) {
        filters.push(DataViewFilter.condition({field: binding.targetField, operator: 'in', value: []}).toJSON())
        continue
      }
      const empty = value === '' || value === null || (Array.isArray(value)
        && value.filter(item => item !== undefined && item !== null && item !== '').length === 0)
      if (binding.emptyValueMode === 'emptyResult' && empty) return null
      if (binding.emptyValueMode === 'asNull' && empty) {
        filters.push(DataViewFilter.condition({field: binding.targetField, operator: 'is-null'}).toJSON())
        continue
      }
      if ((binding.emptyValueMode === 'omit' || binding.omitEmpty) && empty) continue
      const operator = binding.operator ?? (Array.isArray(value) ? 'in' : 'eq')
      if (operator === 'contains' && typeof value !== 'string') throw new Error('QUERY_CASCADE_INPUT: contains需要文本值')
      if (operator === 'in' && !Array.isArray(value)) throw new Error('QUERY_CASCADE_INPUT: in需要数组值')
      filters.push(operator === 'in' && Array.isArray(value)
        ? DataViewFilter.condition({field: binding.targetField, operator: 'in',
          value: value.map((item: unknown) => toFilterScalar(item, binding.targetField))}).toJSON()
        : DataViewFilter.condition({field: binding.targetField, operator,
          value: toFilterScalar(value, binding.targetField)}).toJSON())
    }

    if (filters.length === 0) return undefined
    if (filters.length === 1) return filters[0]
    return DataViewFilter.group({ logic: 'and', filters }).toJSON()
  }

  /** 重建运行时关系图与索引，并通知各视图刷新级联订阅/聚合解析。 */
  rebuildDataLinks(): void {
    DataViewQueryCascadeInputs.validateAll(this.host.getViewCascades() ?? [])
    for (const cascade of this.host.getViewCascades() ?? []) if (cascade.kind !== 'field' && cascade.inputBindings) this.assertCascadeShape(cascade)
    const fields = DataViewFieldCascadeDefinition.validateAll(this.host.getViewCascades() ?? [])
    DataViewFieldCascadeDefinition.validateRuntime(fields, this.host.getDataSet())
    this.state.unsubscribeListeners()
    this.state.destroyRuntimes()
    this.state.rebuildResourceIndex(this.host.getResourceRelations() ?? [])
    this.state.rebuildCascadeIndex(this.host.getViewCascades() ?? [])

    const fieldCascade = new DataViewFieldCascadeRuntime(this.host.getDataSet(), fields)
    this.state.installFieldCascade(fieldCascade)
    this.state.installOptionFill(new DataViewOptionFillRuntime(this.host.getDataSet()))
    this.state.rebindListeners(fieldCascade)

    for (const table of Object.values(this.host.getTables())) {
      table.onDataSetStructureReady()
    }
    for (const table of Object.values(this.host.getTables())) {
      for (const view of Object.values(table.views)) view.events.emit('configChanged')
    }
  }

  /** 整体替换定义前：取消既有监听订阅（保留登记以便重建后重订阅），并销毁、清除两个运行时。 */
  releaseForReplace(): void {
    this.state.unsubscribeListeners()
    this.state.releaseRuntimes()
  }

  /** DataSet 释放：销毁运行时并清空监听登记。 */
  releaseForDestroy(): void {
    this.state.releaseRuntimes()
    this.state.forgetListeners()
  }

  /** 选项回填仍有未完成请求时返回其结算 Promise；否则返回 undefined。 */
  settleOptionFill(): Promise<void> | undefined {
    const runtime = this.state.optionFill
    return runtime?.pending === true ? runtime.settled() : undefined
  }

  /** 读取指定视图字段的联动状态及候选结果。 */
  getFieldCascadeState(address: DataViewFieldCascadeAddress): DataViewFieldCascadeState {
    const runtime = this.state.fieldCascade
    if (!runtime) throw new Error('FIELD_CASCADE_RUNTIME: 未初始化')
    return runtime.getState(address)
  }

  /** 按当前父级输入重新计算字段候选。 */
  refreshFieldCascade(address: DataViewFieldCascadeAddress): Promise<DataViewFieldCascadeState> {
    const runtime = this.state.fieldCascade
    if (!runtime) throw new Error('FIELD_CASCADE_RUNTIME: 未初始化')
    return runtime.refresh(address)
  }

  /** 订阅指定字段的级联状态变化。 */
  onFieldCascadeChange(listener: DataSetFieldCascadeListener): () => void {
    const runtime = this.state.fieldCascade
    if (!runtime) throw new Error('FIELD_CASCADE_RUNTIME: 未初始化')
    this.state.subscribeListener(runtime, listener)
    return () => { this.state.unsubscribeListener(listener) }
  }
}