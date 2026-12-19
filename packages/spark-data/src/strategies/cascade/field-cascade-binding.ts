/**
 * @module @spark-appworks/spark-data:strategies/cascade/field-cascade-binding
 * 职责：解析字段级联两端的视图与行位置。
 * 边界：只负责在所属实例定位来源与目标，查询代次由运行时维护。
 * AI用途：追踪输入值快照对应的原行及写回前的失效检查。
 */
import { DataViewCascadeValueBinding } from './cascade-value-binding'
import type { DataSet } from '../../dataset/dataset'
import type { DataView } from '../../data-view/data-view'
import { RequestState } from '../../types'
import type { DataRow, DataViewEditingFieldChangeEvent, DataViewFieldCascade } from '../../types'
import { DataViewSelectionValue } from '../selection/data-view-selection-value'
import {DataTreeField} from '../../core/tree-field'

type ValueSource = DataViewFieldCascade['parents'][number]
type Scalar = string | number | boolean | null

function scalar(value: unknown): value is Scalar {
  return value === null || typeof value === 'string' || typeof value === 'boolean'
    || (typeof value === 'number' && Number.isFinite(value))
}

/**
 * 行定位只在绑定边界存在；运行级联持有值快照和失效检查。
 * @property definition 决定联动来源与目标的字段级联配置。
 */
export class DataViewFieldCascadeBinding {
  /** 将一条字段级联定义绑定到负责解析两端视图的数据集。 */
  constructor(private readonly dataSet: DataSet, readonly definition: DataViewFieldCascade) {}

  private view(tableName: string, viewId: string): DataView {
    const view = this.dataSet.getView(tableName, viewId)
    if (!view || view.destroyed || this.dataSet.destroyed) throw new Error('FIELD_CASCADE_VIEW: 视图已失效')
    return view
  }

  private read(source: Pick<ValueSource, 'tableName' | 'viewId' | 'field'>): unknown {
    return DataViewCascadeValueBinding.read(this.dataSet, source)
  }

  /** 检查该联动是否引用指定表和视图。 */
  references(tableName: string, viewId: string): boolean {
    const definition = this.definition
    return (definition.tableName === tableName && definition.viewId === viewId)
      || definition.parents.some(parent => parent.tableName === tableName && parent.viewId === viewId)
  }

  /** 判断字段编辑是否发生在当前级联目标。 */
  isTargetEdit(tableName: string, viewId: string, event: DataViewEditingFieldChangeEvent): boolean {
    const definition = this.definition
    if (tableName !== definition.tableName || viewId !== definition.viewId || event.field !== definition.targetField) return false
    const view = this.view(tableName, viewId)
    return view.currentRow !== null && view.getPkKey(view.currentRow) === event.rowId
  }

  /** 检查本次联动是否会丢弃目标值。 */
  discardsTarget(tableName: string, viewId: string, ids: ReadonlyArray<string | number> | undefined): boolean {
    const definition = this.definition
    const affectsField = (definition.tableName === tableName && definition.viewId === viewId)
      || definition.parents.some(parent => parent.tableName === tableName && parent.viewId === viewId && parent.field !== undefined)
    if (!affectsField || ids?.length === 0) return false
    const view = this.view(tableName, viewId)
    const row = view.currentRow
    return ids === undefined || (row !== null && ids.includes(view.getPkKey(row) ?? ''))
  }

  /** 提供级联输入的上游视图。 */
  parents(): readonly unknown[] | undefined {
    return DataViewCascadeValueBinding.inputs(this.dataSet, this.definition.parents)
  }

  /** 判断目标是否已具备接收候选的条件。 */
  targetReady(): boolean {
    const view = this.view(this.definition.tableName, this.definition.viewId)
    return view.requestState !== RequestState.Loading && view.requestState !== RequestState.Preparing
      && view.currentRow !== null && view.getPkKey(view.currentRow) !== undefined
  }

  /** 保留当前目标信息，供异步加载后核对。 */
  captureTarget() {
    const definition = this.definition
    const view = this.view(definition.tableName, definition.viewId)
    const pointer = view.currentRow
    const key = pointer === null ? undefined : view.getPkKey(pointer)
    if (key === undefined) throw new Error('FIELD_CASCADE_TARGET: 目标值未绑定')
    const rows = view.rows
    const value = this.read({ ...definition, field: definition.targetField })
    const isCurrent = () => !view.destroyed && !this.dataSet.destroyed
      && this.dataSet.getView(definition.tableName, definition.viewId) === view
      && view.rows === rows && view.currentRow !== null && view.getPkKey(view.currentRow) === key
    return { value, isCurrent, write: (next: unknown): void => {
      if (!isCurrent()) throw new Error('FIELD_CASCADE_TARGET: 目标值绑定已失效')
      const row = view.getEditingRow(key)
      if (!row || view.fieldAccess(row, definition.targetField).write !== 'allowed') {
        throw new Error(`FIELD_CASCADE_WRITE: 目标字段不可写 ${definition.targetField}`)
      }
      view.updateEditingValue(key, definition.targetField, structuredClone(next))
    } }
  }

  /** 读取本次联动生成的候选项。 */
  options() {
    const reference = this.definition.optionsView
    const view = this.dataSet.resolveOptionView(reference)
    if (!view || view.destroyed || this.dataSet.destroyed) throw new Error('FIELD_CASCADE_VIEW: 选项视图已失效')
    const configuredFields = view.valueField ?? (view.effectivePkFields.length === 1 ? view.effectivePkFields[0] : undefined)
    const valueFields = Array.isArray(configuredFields) ? [...configuredFields] : configuredFields
    if (valueFields === undefined || (Array.isArray(valueFields) && valueFields.length === 0)) {
      throw new Error('FIELD_CASCADE_OPTIONS: 选项视图必须明确 valueField 或唯一主键')
    }
    const fields = typeof valueFields === 'string' ? [valueFields] : [...valueFields]
    if (view.labelField !== undefined) fields.push(view.labelField)
    if (fields.some(field => !view.columns.some(column => column.name === field))) {
      throw new Error(`FIELD_CASCADE_FIELD: 输出字段不存在 ${this.definition.cascadeId}`)
    }
    const resolvesSame = (): boolean => {
      try { return this.dataSet.resolveOptionView(reference) === view } catch { return false }
    }
    if (view.treeConfig) {
      fields.push(view.treeConfig.idField ?? view.primaryKey, DataTreeField.source(view.treeConfig.parentIdField ?? 'parentId'))
      if (view.treeConfig.orderField !== undefined) fields.push(DataTreeField.source(view.treeConfig.orderField))
      if (view.treeConfig.textField !== undefined) fields.push(view.treeConfig.textField)
    }
    const delimiter = view.selectionDelimiter
    return { view, fields: [...new Set(fields)],
      isCurrent: () => !view.destroyed && resolvesSame()
        && DataViewCascadeValueBinding.equal(valueFields, view.valueField ?? view.effectivePkFields[0])
        && view.selectionDelimiter === delimiter,
      evaluate: (current: unknown, rows: readonly DataRow[]) => {
        if (current === undefined) return {status: 'empty' as const, retained: undefined, hasRetained: false}
        const nativeOptions = rows.map(row => typeof valueFields === 'string' ? row[valueFields] : DataViewSelectionValue.token(row, valueFields))
        let values: readonly unknown[]
        let retained: unknown
        if (this.definition.valueFormat === 'selection-string') {
          if (current !== null && typeof current !== 'string') throw new Error('FIELD_CASCADE_VALUE: 选中值字符串格式不匹配')
          values = DataViewSelectionValue.split(current, delimiter)
          const validTokens = new Set(rows.map(row => DataViewSelectionValue.token(row, valueFields)))
          const remaining = values.filter((value): value is string => typeof value === 'string' && validTokens.has(value))
          retained = remaining.length === values.length ? current : DataViewSelectionValue.join(remaining, delimiter)
        } else {
          if (!scalar(current) && !(Array.isArray(current) && current.every(scalar))) throw new Error('FIELD_CASCADE_VALUE: 子值必须为标量或标量数组')
          values = current === null ? [] : Array.isArray(current) ? current : [current]
          const remaining = values.filter(value => nativeOptions.some(option => Object.is(option, value)))
          retained = Array.isArray(current) ? remaining : (remaining[0] ?? null)
        }
        const kept = this.definition.valueFormat === 'selection-string'
          ? DataViewSelectionValue.split(typeof retained === 'string' ? retained : null, delimiter).length
          : Array.isArray(retained) ? retained.length : retained === null ? 0 : 1
        return { status: values.length === 0 ? 'empty' as const : kept === values.length ? 'valid' as const : 'invalid' as const,
          retained, hasRetained: kept > 0 }
      } }
  }
}
