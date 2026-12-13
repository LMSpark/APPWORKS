/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererAffix.props
 * 职责：声明固钉的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-affix 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 固钉的布局配置。 */
export type RAffixProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-affix'
  /** 固定时的层叠顺序 */
  zIndex?: number
  /** 限定固定范围的元素选择器 */
  target?: string
  /** 固定边缘 */
  position?: 'top' | 'bottom'
  /** 距固定边缘的像素数 */
  offset?: number
  /** 是否移动至指定容器 */
  teleported?: boolean
  /** 挂载容器选择器 */
  appendTo?: string
}
