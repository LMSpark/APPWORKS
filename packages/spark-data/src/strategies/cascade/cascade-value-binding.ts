/**
 * @module @spark-appworks/spark-data:strategies/cascade/cascade-value-binding
 * 职责：读取字段原生值或选中主键数组。
 * 边界：行定位留给绑定层，取值时不将当前行对象当作选中主键。
 * AI用途：定位父字段和选中键的取值方式，避免转成展示字符串。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import { DataMember, buildDataViewKey, resolveDataViewMember } from '../../core/data-view-key'
import type { DataSet } from '../../dataset/dataset'
import { RequestState, type DataViewFieldCascade } from '../../types'

/** 父表、命名视图与取值字段的定位信息。 */
type ValueSource = Pick<DataViewFieldCascade['parents'][number], 'tableName' | 'viewId' | 'field'>

/** 级联共享值边界：字段值或选中主键数组，行定位由原生绑定处理。 */
export class DataViewCascadeValueBinding {
  /** 比较两次级联输入是否等价。 */
  static equal(left: unknown, right: unknown): boolean {
    if (Object.is(left, right)) return true
    if (Array.isArray(left) && Array.isArray(right)) {
      return left.length === right.length && left.every((value, index) => this.equal(value, right[index]))
    }
    if (isRecord(left) && isRecord(right)) {
      const keys = Object.keys(left)
      return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right, key) && this.equal(left[key], right[key]))
    }
    return false
  }

  /** 按级联源提取原生字段值或选中行键。 */
  static read(dataSet: DataSet, source: ValueSource): unknown {
    return resolveDataViewMember({dataViewKey: buildDataViewKey(source.tableName, source.viewId),
      dataMember: DataMember.Value, dataField: source.field}, dataSet)
  }

  /** 按声明顺序取出各级联源的当前值。 */
  static inputs(dataSet: DataSet, sources: readonly ValueSource[]): readonly unknown[] | undefined {
    const values: unknown[] = []
    for (const source of sources) {
      const view = dataSet.getView(source.tableName, source.viewId)
      if (!view || view.destroyed || dataSet.destroyed) throw new Error('CASCADE_VALUE_VIEW: 输入视图已失效')
      if (view.requestState === RequestState.Loading || view.requestState === RequestState.Preparing
        || (view.requestState === RequestState.Idle && view.rows.length === 0)) return undefined
      if (view.requestState === RequestState.Failed) throw new Error('CASCADE_VALUE_PARENT: 输入查询失败')
      if (source.field === undefined && !view.selectionExplicit && !view.autoSelectFirstConfigured) {
        values.push([])
        continue
      }
      const value = this.read(dataSet, source)
      if (value === undefined) return undefined
      values.push(value)
    }
    return values
  }
}
