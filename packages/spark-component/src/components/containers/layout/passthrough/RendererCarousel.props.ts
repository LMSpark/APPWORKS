/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererCarousel.props
 * 职责：声明轮播容器的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-carousel 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 轮播容器的布局配置。 */
export type RCarouselProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-carousel'
  /** 初始项下标，从零开始 */
  initialIndex?: number
  /** 轮播高度 */
  height?: string
  /** 指示器触发方式 */
  trigger?: 'hover' | 'click'
  /** 是否自动播放 */
  autoplay?: boolean
  /** 自动播放间隔毫秒数 */
  interval?: number
  /** 指示器位置 */
  indicatorPosition?: '' | 'none' | 'outside'
  /** 箭头显示条件 */
  arrow?: 'always' | 'hover' | 'never'
  /** 是否循环 */
  loop?: boolean
  /** 轮播方向 */
  direction?: 'horizontal' | 'vertical'
  /** 悬停时是否暂停 */
  pauseOnHover?: boolean
  /** 是否启用动态模糊 */
  motionBlur?: boolean
}
