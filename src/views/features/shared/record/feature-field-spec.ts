/**
 * @module app:views/features/shared/record/feature-field-spec
 * 职责：声明统一记录对话框的一个编辑字段（组件类型、候选来源、必填、只读与显示条件）。
 * 边界：只描述字段；跨记录约束由页面基于正式DataView结果判断并经对话框validate返回。
 * AI用途：按当前行选择显示和必填条件，核对空值与有效的零或否。
 */
import type {DataRow, DataViewKey} from '@spark-appworks/spark-data'

/** 静态选项的原生字段值及其显示标签。 */
export type FeatureFieldOption = Readonly<{
  /** 选中候选后采用的原生值。 */
  value: string | number | boolean;
  /** 面向用户展示的字段或业务对象名称。 */
  label: string
}>

/** when 返回 false 时隐藏；requiredWhen 和 readonlyWhen 按当前行判断，optionKey 指向同一PageRuntime的选项DataView。 */
export type FeatureFieldSpec = Readonly<{
  /** 在目标记录中定位输入值的字段名。 */
  field: string
  /** 面向用户展示的字段或业务对象名称。 */
  label: string
  /** 决定字段的输入与展示方式。 */
  kind?: 'text' | 'textarea' | 'number' | 'select' | 'radio' | 'switch'
  /** 该字段可以选取的候选项。 */
  options?: readonly FeatureFieldOption[]
  /** 用于提取候选实际值的字段。 */
  optionKey?: DataViewKey
  /** 组成候选展示文字的来源字段。 */
  labelFields?: string[]
  /** 组合多个显示字段所用的分隔符。 */
  labelJoiner?: string
  /** 尚未输入内容时显示的提示。 */
  placeholder?: string
  /** 声明提交前是否必须提供该值。 */
  required?: boolean
  /** 决定何时需要填写该值的业务条件。 */
  requiredWhen?: (row: Readonly<DataRow>) => boolean
  /** 在查询权限内进一步限制本字段的编辑。 */
  readonly?: boolean
  /** 按当前输入进一步限制写入的条件。 */
  readonlyWhen?: (row: Readonly<DataRow>) => boolean
  /** 决定该项配置何时适用的条件。 */
  when?: (row: Readonly<DataRow>) => boolean
}>

export function visibleFeatureFields(specs: readonly FeatureFieldSpec[], row: Readonly<DataRow> | undefined): readonly FeatureFieldSpec[] {
  return specs.filter(spec => !spec.when || (row !== undefined && spec.when(row)))
}

export function missingFeatureField(specs: readonly FeatureFieldSpec[], row: Readonly<DataRow>): FeatureFieldSpec | undefined {
  return visibleFeatureFields(specs, row).find(spec => {
    const value = row[spec.field]
    return spec.required && (!spec.requiredWhen || spec.requiredWhen(row))
      && (value === undefined || value === null || (typeof value === 'string' && value.trim() === ''))
  })
}
