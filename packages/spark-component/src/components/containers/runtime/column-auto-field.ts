/**
 * @module @spark-appworks/spark-component:components/containers/runtime/column-auto-field
 * 职责：将 DataColumn 投影为表单或表格使用的标准字段节点。
 * 边界：不创建第二份列定义，不重新计算查询权限。
 * AI用途：自动字段类型不符时核对原列类型和使用容器。
 */
import type {DataColumn, SparkNode} from '@spark-appworks/spark-data'

/** 自动字段的呈现场景。表单与表格按此选择字段属性，数据定义仍来自 DataColumn。 */
export type ColumnAutoFieldTarget = 'form' | 'table'

export function sparkColumnToAutoFieldNode(column: DataColumn, target: ColumnAutoFieldTarget): SparkNode {
  const type = column.type.toLowerCase()
  const common = target === 'form'
    ? {field: column.name, label: column.label ?? column.name, colSpan: 6}
    : {field: column.name, label: column.label ?? column.name, width: 200, sortable: true}
  if (type === 'enum' && column.enumOptions?.length) {
    return {
      type: 'r-select',
      props: {
        ...common,
        options: column.enumOptions.map(option => ({value: option.value, label: option.label})),
      },
    }
  }
  switch (type) {
    case 'string': case 'varchar': case 'char': case 'text': case 'time':
      return {type: 'r-text', props: common}
    case 'number': case 'int': case 'integer': case 'decimal': case 'float': case 'double':
      return {type: 'r-number', props: common}
    case 'boolean': case 'bool':
      return {type: 'r-switch', props: common}
    case 'date': case 'datetime':
      return {type: 'r-date', props: {...common, dateType: type}}
    case 'object': case 'array': case 'enum':
      break
  }
  return {
    type: 'r-text',
    props: {...common, readonly: true},
  }
}
