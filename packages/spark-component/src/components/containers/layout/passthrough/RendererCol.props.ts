/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererCol.props
 * 职责：声明栅格列的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-col 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 栅格列的布局配置。 */
export type RColProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-col'
  /** 列根标签 */
  tag?: string
  /** 占用的栅格数 */
  span?: number
  /** 左侧留空格数 */
  offset?: number
  /** 向右移动格数 */
  push?: number
  /** 向左移动格数 */
  pull?: number
  /** xs断点的格数或偏移配置 */
  xs?: number | Partial<Pick<RColProps, 'span' | 'offset' | 'pull' | 'push'>>
  /** sm断点的格数或偏移配置 */
  sm?: number | Partial<Pick<RColProps, 'span' | 'offset' | 'pull' | 'push'>>
  /** md断点的格数或偏移配置 */
  md?: number | Partial<Pick<RColProps, 'span' | 'offset' | 'pull' | 'push'>>
  /** lg断点的格数或偏移配置 */
  lg?: number | Partial<Pick<RColProps, 'span' | 'offset' | 'pull' | 'push'>>
  /** xl断点的格数或偏移配置 */
  xl?: number | Partial<Pick<RColProps, 'span' | 'offset' | 'pull' | 'push'>>
}
