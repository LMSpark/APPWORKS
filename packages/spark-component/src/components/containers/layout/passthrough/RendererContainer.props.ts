/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererContainer.props
 * 职责：声明布局容器的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-container 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 布局容器的布局配置。 */
export type RContainerProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-container'
  /** 子区域排列方向 */
  direction?: 'horizontal' | 'vertical'
}
