/**
 * @module @spark-appworks/spark-component:components/fields/data-components/file/FieldFileBrowser/FieldFileBrowser.props
 * 职责：定义 FieldFileBrowser（r-file-browser）的配置属性契约，把页面 JSON 中的字段、数据绑定、显示选项和交互开关约束成可生成的类型。
 * 边界：只描述 field-level/data-field 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 field file browser 允许哪些 props、哪些字段属于数据绑定，避免把运行时 API 写进配置。
 */
import type { SparkFilePickerFieldProps, SparkNodeProps } from '../../../../shared-types'

/** 将文件浏览组件关联到文件选择字段，沿用字段绑定和文件选择操作。 */
export type RFileBrowserProps = SparkNodeProps & SparkFilePickerFieldProps<string>
