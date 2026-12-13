/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererRow.props
 * 职责：声明栅格行的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-row 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 栅格行的布局配置。 */
export type RRowProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-row'
  /** 行根标签 */
  tag?: string
  /** 列间距，单位为像素 */
  gutter?: number
  /** 水平分布 */
  justify?: 'start' | 'end' | 'center' | 'space-around' | 'space-between' | 'space-evenly'
  /** 垂直对齐 */
  align?: 'top' | 'middle' | 'bottom'
}
