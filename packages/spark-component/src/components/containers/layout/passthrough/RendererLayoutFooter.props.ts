/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererLayoutFooter.props
 * 职责：声明页脚的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-layout-footer 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 页脚的布局配置。 */
export type RLayoutFooterProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-layout-footer'
  /** 页脚高度，省略时为60px */
  height?: string
}
