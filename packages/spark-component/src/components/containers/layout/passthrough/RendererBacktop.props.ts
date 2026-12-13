/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererBacktop.props
 * 职责：声明回到顶部的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-backtop 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 回到顶部的布局配置。 */
export type RBacktopProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-backtop'
  /** 显示按钮的滚动距离阈值 */
  visibilityHeight?: number
  /** 滚动容器选择器 */
  target?: string
  /** 到右边缘的像素数 */
  right?: number
  /** 到下边缘的像素数 */
  bottom?: number
}
