/**
 * @module @spark-appworks/spark-component:components/containers/support/scope/RendererFieldScope.props
 * 职责：声明字段作用域的组件配置。
 * 边界：运行上下文由宿主提供。
 * AI用途：为字段作用域生成页面属性，排除宿主注入值。
 */
import type { DataRow, SparkNode } from '@spark-appworks/spark-data'

/** 字段作用域配置。 */
export type RendererFieldScopeProps = {
  /** 固定组件类型，用于注册表识别字段宿主容器。 */
  type?: 'r-field-scope'
  /** 字段宿主容器节点 ID。 */
  id?: string
  /** 表单数据模型 */
  model?: DataRow
  /** 字段组件配置列表 */
  children?: SparkNode[]
  /** CSS Grid 列数 */
  gridColumns?: number
  /** 栅格间距 */
  gridGap?: number | string
  /** 栅格行高 */
  gridAutoRows?: string
  /** 自适应最小宽度 */
  autoFitMinWidth?: string
  /** 默认跨列数 */
  defaultColSpan?: number
  /** 最后一行不满时自动拉宽 */
  autoFillLastRow?: boolean
  /** 标签位置 */
  labelPosition?: 'top' | 'left' | 'right'
  /** 标签宽度 */
  labelWidth?: string
  /** 内联模式 */
  inline?: boolean
  /** 紧凑模式 */
  compact?: boolean}
