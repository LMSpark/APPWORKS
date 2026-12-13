/**
 * @module @spark-appworks/spark-component:components/fields/data-components/picker/FieldDeptPicker/FieldDeptPicker.props
 * 职责：声明部门选择的组件配置。
 * 边界：运行上下文由宿主提供。
 * AI用途：为部门选择生成页面属性，排除宿主注入值。
 */
import type { REntityPickerProps } from '../FieldEntityPicker/FieldEntityPicker.props'

/** 部门选择复用实体选择器的值和候选视图绑定，显式文案优先于预设。 */
export type RDeptPickerProps = REntityPickerProps & {
  /** 未指定 field 时使用的字段名。 */
  name?: string
}
