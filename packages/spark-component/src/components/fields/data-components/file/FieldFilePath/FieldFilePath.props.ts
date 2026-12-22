/**
 * @module @spark-appworks/spark-component:components/fields/data-components/file/FieldFilePath/FieldFilePath.props
 * 职责：定义 FieldFilePath（r-file-path）的配置属性契约，把页面 JSON 中的字段、数据绑定、显示选项和交互开关约束成可生成的类型。
 * 边界：只描述 field-level/data-field 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 field file path 允许哪些 props、哪些字段属于数据绑定，避免把运行时 API 写进配置。
 */
import type { SparkFilePickerFieldProps, SparkNodeProps } from '../../../../shared-types'

/** 以路径形式展示文件字段的值，并提供相应的文件选择设置。 */
export type RFilePathProps = SparkNodeProps & SparkFilePickerFieldProps<string>
