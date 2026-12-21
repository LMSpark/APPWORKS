/**
 * @module @spark-appworks/spark-component:components/fields/non-data-components/FieldContextRenderer.props
 * 职责：声明列分组的组件配置。
 * 边界：运行上下文由宿主提供。
 * AI用途：为列分组生成页面属性，排除宿主注入值。
 */
import type { SparkNodeProps } from '../../shared-types.js'
import type { SparkNode } from '@spark-appworks/spark-data'

/** 列分组配置。 */
export type RColumnGroupProps = SparkNodeProps & {
  /** 表格将分组的子组件放入同一列，表头读取本标题，省略时为空。 */
  title?: string
  /** 显示标签 */
  displayLabel?: string | undefined
  /** 字段绑定名 */
  fieldName?: string | undefined
  /** 列宽 */
  width?: string | number | undefined
  /** 表格列是否允许拖动列宽 */
  resizable?: boolean | undefined
  /** 表格列排序能力 */
  sortable?: boolean | 'custom' | undefined
  /** 表格字段是否可参与过滤区生成；由上层容器消费，此处仅声明避免 fallthrough warning */
  filterable?: boolean | undefined
  /** 最小列宽 */
  minWidth?: string | number | undefined
  /** 省略溢出文本并提示已渲染的权限过滤内容。 */
  showOverflowTooltip?: boolean | undefined
  /** 表头标准组件区域，复用组件绑定与权限。 */
  header?: SparkNode | undefined
  /** 固定列方向 */
  fixed?: boolean | 'left' | 'right' | undefined
  /** 列对齐 */
  align?: 'left' | 'center' | 'right' | undefined
  /** 表头对齐 */
  headerAlign?: 'left' | 'center' | 'right' | undefined
}
