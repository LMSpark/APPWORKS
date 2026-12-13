/**
 * @module @spark-appworks/spark-component:components/containers/layout/navigation/RendererSteps/RendererStepItem.props
 * 职责：声明步骤项的组件配置。
 * 边界：运行上下文由宿主提供。
 * AI用途：为步骤项生成页面属性，排除宿主注入值。
 */
import type { LayoutDataContextProps } from '../../../runtime/layout-data-context'

/** 步骤项配置。 */
export type RStepProps = LayoutDataContextProps & {
  /** 步骤标题 */
  title?: string
  /** 步骤描述文本 */
  description?: string
  /** 步骤状态 */
  status?: string
  /** 是否禁用 */
  disabled?: boolean
  /** 步骤体自定义 class */
  bodyClass?: string
  /** CSS Grid 列数 */
  gridColumns?: number | string
  /** 栅格行高 */
  gridAutoRows?: string
  /** 栅格间距 */
  gridGap?: number | string
}
