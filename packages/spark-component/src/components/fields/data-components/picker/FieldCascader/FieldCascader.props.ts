/**
 * @module @spark-appworks/spark-component:components/fields/data-components/picker/FieldCascader/FieldCascader.props
 * 职责：定义 FieldCascader（r-cascader）的配置属性契约，把页面 JSON 中的字段、数据绑定、显示选项和交互开关约束成可生成的类型。
 * 边界：只描述 field-level/data-field 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 field cascader 允许哪些 props、哪些字段属于数据绑定，避免把运行时 API 写进配置。
 */
import type { SparkHierarchicalOptionFieldProps, SparkNodeProps } from '../../../../shared-types'

/** 级联选择中的一条节点值路径，各级保留原值类型和从父到子的顺序。 */
export type CascaderPath = Array<string | number | boolean>
/** 级联字段的绑定值，单选为一条路径，多选为多条路径的数组。 */
export type CascaderValue = CascaderPath | CascaderPath[]

/** 为级联选择提供分层选项，并指定返回完整路径还是所选项的值。 */
export type RCascaderProps = SparkNodeProps & SparkHierarchicalOptionFieldProps<CascaderValue> & {
  /** 选中结果是否保留完整路径。 */
    emitPath?: boolean}
