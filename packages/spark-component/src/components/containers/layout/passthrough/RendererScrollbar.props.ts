/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererScrollbar.props
 * 职责：声明滚动区域的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-scrollbar 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 滚动区域的布局配置。 */
export type RScrollbarProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-scrollbar'
  /** 容器高度 */
  height?: string | number
  /** 容器最大高度 */
  maxHeight?: string | number
  /** 是否使用原生滚动条 */
  native?: boolean
  /** 外层样式类 */
  wrapClass?: string | string[]
  /** 内容区样式类 */
  viewClass?: string | string[]
  /** 内容区标签 */
  tag?: string
  /** 是否始终显示滚动条 */
  always?: boolean
  /** 滑块最小尺寸 */
  minSize?: number
  /** 是否关闭尺寸监听 */
  noresize?: boolean
  /** 到达边缘的距离阈值 */
  distance?: number
  /** 键盘焦点顺序 */
  tabindex?: number | string
  /** 无障碍角色 */
  role?: string
  /** 无障碍名称 */
  ariaLabel?: string
  /** 无障碍滚动方向 */
  ariaOrientation?: 'horizontal' | 'vertical' | 'undefined'
}
