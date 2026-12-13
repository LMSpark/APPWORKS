/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererCarouselItem.props
 * 职责：声明轮播项的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-carousel-item 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 轮播项的布局配置。 */
export type RCarouselItemProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-carousel-item'
  /** 切换用的项名称 */
  name?: string
  /** 指示器标签 */
  label?: string | number
}
