/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayFilePicker/DisplayFilePicker.props
 * 职责：定义 DisplayFilePicker（r-file-picker）的配置属性契约，把页面 JSON 中的文件选择约束成可生成的类型。
 * 边界：只描述 display/static-display 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 display file picker 允许哪些 props，避免把运行时 API 写进配置。
 */
import type { SparkNodeProps } from '../../../../shared-types'

/** 打开标准文件选择框。 */
export type RFilePickerProps = SparkNodeProps & {
  /** 接受的文件类型 */
  accept?: string
  /** 是否允许多选 */
  multiple?: boolean
}
