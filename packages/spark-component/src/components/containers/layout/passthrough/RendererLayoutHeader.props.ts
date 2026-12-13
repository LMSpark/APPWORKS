/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererLayoutHeader.props
 * 职责：声明页头的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-layout-header 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 页头的布局配置。 */
export type RLayoutHeaderProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-layout-header'
  /** 页头高度，省略时为60px */
  height?: string
}
