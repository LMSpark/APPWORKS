/**
 * @module @spark-appworks/spark-component:components/containers/layout/passthrough/RendererButtonGroup.props
 * 职责：声明按钮组的页面配置。
 * 边界：子节点由透传工厂递归渲染。
 * AI用途：为 r-button-group 选择可序列化属性。
 */
import type { SparkNodeProps } from '../../../shared-types'

/** 按钮组的布局配置。 */
export type RButtonGroupProps = SparkNodeProps & {
  /** SPARK 注册类型，由工厂消费，不传给底层控件。 */
  type?: 'r-button-group'
  /** 按钮尺寸 */
  size?: 'large' | 'default' | 'small'
}
