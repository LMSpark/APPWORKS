/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererAside.props
 * 职责：声明侧栏的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-aside 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 侧栏的布局配置。 */
export type RAsideProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-aside'
  /** 侧栏宽度，省略时为300px */
  width?: string
}
