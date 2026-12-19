/**
 * @module @spark-appworks/spark-component:components/containers/layout/structure/RendererPageHeader/RendererPageHeader.props
 * 职责：定义 RendererPageHeader（r-page-header）的配置属性契约，把页面 JSON 中的字段、数据绑定、显示选项和交互开关约束成可生成的类型。
 * 边界：只描述 container/layout-container 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 renderer page header 允许哪些 props、哪些字段属于数据绑定，避免把运行时 API 写进配置。
 */
import type { SparkTitleContentProps } from '../../../../shared-types'
import type { LayoutDataContextProps } from '../../../runtime/layout-data-context'

/** 为页面标题栏提供标题内容、图标和所在布局的数据上下文。 */
export type RPageHeaderProps = LayoutDataContextProps & SparkTitleContentProps & {
  /** 图标名称 */
    icon?: string}
