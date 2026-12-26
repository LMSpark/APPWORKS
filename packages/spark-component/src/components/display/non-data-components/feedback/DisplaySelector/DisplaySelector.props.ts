/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplaySelector/DisplaySelector.props
 * 职责：定义 DisplaySelector（r-selector）的配置属性契约，把页面 JSON 中的实体选择约束成可生成的类型。
 * 边界：只描述 display/static-display 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 display selector 允许哪些 props，避免把运行时 API 写进配置。
 */
import type { SparkNodeProps } from '../../../../shared-types'
import type { PageSelectorOption, PageSelectEntitiesOptions } from '../../../../../runtime/app-services.js'

/** 打开标准实体选择框。 */
export type RSelectorProps = SparkNodeProps & {
  /** 选择器标题 */
  title?: string
  /** 实体名称 */
  entityName?: string
  /** 搜索框占位 */
  placeholder?: string
  /** 是否允许多选 */
  multiple?: boolean
  /** 是否可搜索 */
  searchable?: boolean
  /** 确认按钮文案 */
  confirmText?: string
  /** 取消按钮文案 */
  cancelText?: string
  /** 空状态文案 */
  emptyText?: string
  /** 当前已选值 */
  currentValue?: PageSelectEntitiesOptions['currentValue']
  /** 静态选项列表 */
  options?: PageSelectorOption[]
}
