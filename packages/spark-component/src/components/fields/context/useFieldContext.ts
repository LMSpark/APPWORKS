/**
 * @module @spark-appworks/spark-component:components/fields/context/useFieldContext
 * 职责：组合行权限、字段布局、编辑设置和子节点，形成字段渲染上下文。
 * 边界：使用传入的可编辑结果和行保存方法。
 * AI用途：追踪列标题、编辑行及单元格行为所用的输入。
 */
import { computed } from 'vue'
import type { ComputedRef } from 'vue'

import { type DataRow, getSparkNodeChildren } from '@spark-appworks/spark-data'
import type { FormItemRule } from '../columnFormRules'
import type { SparkFieldSemanticProps, SparkNodeProps } from '../../shared-types.js'
import type { SparkNode } from '@spark-appworks/spark-data'
import type { FieldComposableProps } from './field-composable-props'

/** 汇集字段绑定结果、当前编辑行、编辑方式和列布局信息，供字段组件渲染。 */
export type FieldContextProps = {
  /** 数据绑定的配置诊断，独立于值和权限呈现。 */
  bindingError?: string
    /** 类型标识。 */
type: string
  /** 表格单元格是否允许双击进入字段控件。 */
  editOnDblclick?: boolean
  /** 结束单元格编辑时保存原视图当前行。 */
  saveOnCellExit?: boolean
  /** 原字段绑定提供的原生按行保存，不复制草稿。 */
  saveEditingRow?: (row: DataRow) => Promise<void>
  /** 字段绑定当前原始行；用于核对单元格身份，不复制编辑覆盖。 */
  editingContextRow: DataRow | null
  /** 当前字段经权限和交互锁定后是否可编辑。 */
  isCurrentFieldEditable: boolean
    /** 字段上下文提供的显示标题。 */
displayLabel: string
    /** 绑定字段名。 */
fieldName: string
    /** 表格当前列的宽度。 */
width: number | undefined
  /** 表格字段的最小宽度，由标准字段属性显式传递；未配置时由表格分配。 */
  minWidth?: number
  /** 表格单元格溢出提示，仅消费权限处理后的显示内容。 */
  showOverflowTooltip?: boolean
  /** 标题下的标准组件区域，由所属组件提供自己的数据绑定。 */
  header?: SparkNode
    /** 是否允许拖动调整当前列宽。 */
resizable?: boolean
    /** 表头标题的水平对齐方式。 */
titleAlign?: 'left' | 'center' | 'right'
    /** 数据单元格的水平对齐方式。 */
valueAlign?: 'left' | 'center' | 'right'
    /** 当前列表头单元格的样式类。 */
headerCellClassName?: string
    /** 当前列数据单元格的样式类。 */
cellClassName?: string
    /** 字段标题区域的样式类。 */
titleClassName?: string
    /** 字段值区域的样式类。 */
valueClassName?: string
    /** 当前列的排序开关或排序方式。 */
sortable: boolean | 'custom'
    /** 合并配置后交给字段容器渲染的子节点。 */
mergedChildren: SparkNode[]
    /** 字段当前是否因可见性规则而隐藏。 */
isCurrentFieldHidden: boolean
    /** 按当前字段权限判断是否渲染字段内容。 */
shouldRenderCurrentField: boolean
    /** 当前行按访问状态及格式生成的展示文本。 */
currentDisplayValue: string
    /** 根据传入行的访问状态判断本列单元格是否隐藏。 */
isTableCellHidden: (row: DataRow) => boolean
    /** 按传入行的字段权限和格式取得单元格展示文本。 */
getTableCellDisplayValue: (row: DataRow) => string
    /** 供表单校验使用的字段规则集合。 */
validationRules: FormItemRule[]}

/** 为字段上下文提供行数据、字段名称、可见与可编辑状态以及可选的行保存方法。 */
type FieldPermissionForContext = {
  /** 请求原视图保存当前编辑行。 */
  saveEditingRow?: (row: DataRow) => Promise<void>
  /** 停算配置的只读诊断，不改变字段值可见性。 */
  bindingError?: ComputedRef<string | undefined>
  /** 原字段绑定的行上下文；不复制运行数据。 */
  contextData: ComputedRef<DataRow | null>
  /** 原查询许可与界面限制共同确定的可编辑性。 */
  isCurrentFieldEditable: ComputedRef<boolean>
    /** 绑定字段名。 */
fieldName: ComputedRef<string>
    /** 随列及字段配置更新的显示标题。 */
displayLabel: ComputedRef<string>
    /** 字段当前是否因可见性规则而隐藏。 */
isCurrentFieldHidden: ComputedRef<boolean>
    /** 按当前字段权限判断是否渲染字段内容。 */
shouldRenderCurrentField: ComputedRef<boolean>
    /** 当前行按访问状态及格式生成的展示文本。 */
currentDisplayValue: ComputedRef<string>
    /** 根据传入行的访问状态判断本列单元格是否隐藏。 */
isTableCellHidden: (row: DataRow) => boolean
    /** 按传入行的字段权限和格式取得单元格展示文本。 */
getTableCellDisplayValue: (row: DataRow) => string
    /** 供表单校验使用的字段规则集合。 */
validationRules: ComputedRef<FormItemRule[]>}

/** 从节点和字段声明提取构建字段上下文所需的布局、标题及交互设置。 */
type FieldContextInputProps = FieldComposableProps<Pick<SparkNodeProps,
  | 'type' | 'children'
>> & FieldComposableProps<Pick<SparkFieldSemanticProps,
  | 'width'
  | 'minWidth'
  | 'showOverflowTooltip'
  | 'header'
  | 'resizable'
  | 'titleAlign' | 'valueAlign'
  | 'headerCellClassName' | 'cellClassName'
  | 'titleClassName' | 'valueClassName'
  | 'sortable'
  | 'editOnDblclick'
  | 'saveOnCellExit'
>> & {
    /** 类型标识。 */
type: string}

export function useFieldContext(
  fieldProps: FieldContextInputProps,
  permission: FieldPermissionForContext,
): ComputedRef<FieldContextProps> {
  const mergedChildren = computed(() => {
    const children = fieldProps.children
    return getSparkNodeChildren(children)
  })

  return computed(() => {
    const result: FieldContextProps = {
      ...(permission.bindingError?.value ? {bindingError: permission.bindingError.value} : {}),
      type: fieldProps.type,
      ...(fieldProps.editOnDblclick !== undefined ? {editOnDblclick: fieldProps.editOnDblclick} : {}),
      ...(fieldProps.saveOnCellExit !== undefined ? {saveOnCellExit: fieldProps.saveOnCellExit} : {}),
      ...(permission.saveEditingRow ? {saveEditingRow: permission.saveEditingRow} : {}),
      editingContextRow: permission.contextData.value,
      isCurrentFieldEditable: permission.isCurrentFieldEditable.value,
      displayLabel: permission.displayLabel.value,
      fieldName: permission.fieldName.value,
      width: fieldProps.width,
      ...(fieldProps.header !== undefined ? {header: fieldProps.header} : {}),
      ...(fieldProps.minWidth !== undefined ? {minWidth: fieldProps.minWidth} : {}),
      ...(fieldProps.showOverflowTooltip !== undefined ? {showOverflowTooltip: fieldProps.showOverflowTooltip} : {}),
      ...(fieldProps.resizable !== undefined ? { resizable: fieldProps.resizable } : {}),
      ...(fieldProps.titleAlign !== undefined && { titleAlign: fieldProps.titleAlign }),
      ...(fieldProps.valueAlign !== undefined && { valueAlign: fieldProps.valueAlign }),
      ...(fieldProps.headerCellClassName !== undefined && { headerCellClassName: fieldProps.headerCellClassName }),
      ...(fieldProps.cellClassName !== undefined && { cellClassName: fieldProps.cellClassName }),
      ...(fieldProps.titleClassName !== undefined && { titleClassName: fieldProps.titleClassName }),
      ...(fieldProps.valueClassName !== undefined && { valueClassName: fieldProps.valueClassName }),
      sortable: fieldProps.sortable ?? true,
      mergedChildren: mergedChildren.value,
      isCurrentFieldHidden: permission.isCurrentFieldHidden.value,
      shouldRenderCurrentField: permission.shouldRenderCurrentField.value,
      currentDisplayValue: permission.currentDisplayValue.value,
      isTableCellHidden: permission.isTableCellHidden,
      getTableCellDisplayValue: permission.getTableCellDisplayValue,
      validationRules: permission.validationRules.value,
    }

    return result
  })
}
