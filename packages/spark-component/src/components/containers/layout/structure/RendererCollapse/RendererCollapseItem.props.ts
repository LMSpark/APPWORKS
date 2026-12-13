/**
 * @module @spark-appworks/spark-component:components/containers/layout/structure/RendererCollapse/RendererCollapseItem.props
 * 职责：声明折叠项的组件配置。
 * 边界：运行上下文由宿主提供。
 * AI用途：为折叠项生成页面属性，排除宿主注入值。
 */
import type { LayoutDataContextProps } from '../../../runtime/layout-data-context'

/** 折叠项配置。 */
export type RCollapseItemProps = LayoutDataContextProps & {
  /** 面板唯一标识 */
  name?: string | number
  /** 面板标题 */
  title?: string
  /** 是否禁用 */
  disabled?: boolean
  /** 面板体自定义 class */
  bodyClass?: string
  /** CSS Grid 列数 */
  gridColumns?: number | string
  /** 栅格行高 */
  gridAutoRows?: string
  /** 栅格间距 */
  gridGap?: number | string
}
