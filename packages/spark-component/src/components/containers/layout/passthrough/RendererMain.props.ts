/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererMain.props
 * 职责：声明主内容区的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-main 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 主内容区的布局配置。 */
export type RMainProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-main'
}
