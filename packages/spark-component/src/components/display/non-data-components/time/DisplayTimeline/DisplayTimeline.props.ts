/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/time/DisplayTimeline/DisplayTimeline.props
 * 职责：声明时间线的组件配置。
 * 边界：运行上下文由宿主提供。
 * AI用途：为时间线生成页面属性，排除宿主注入值。
 */
import type { SparkNodeProps } from '../../../../shared-types'

/** 按 children 顺序渲染时间线条目。 */
export type RTimelineProps = SparkNodeProps & {
  /** 时间线容器注册类型。 */
  type?: 'r-timeline'
}
