/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayAlert/DisplayAlert.props
 * 职责：定义 DisplayAlert（r-alert）的配置属性契约，把页面 JSON 中的字段、数据绑定、显示选项和交互开关约束成可生成的类型。
 * 边界：只描述 display/static-display 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 display alert 允许哪些 props、哪些字段属于数据绑定，避免把运行时 API 写进配置。
 */
import type { SparkNodeProps } from '../../../../shared-types'

/** 按消息级别展示标题与说明，可配置图标和关闭方式。 */
export type RAlertProps = SparkNodeProps & {
  /** 标题 */
    title?: string
    /** 描述文本 */
    description?: string
    /** 提示类型 */
    alertType?: 'success' | 'warning' | 'info' | 'error'
    /** 是否可关闭 */
    closable?: boolean
    /** 关闭按钮文本 */
    closeText?: string
    /** 是否居中 */
    center?: boolean
    /** 是否显示图标 */
    showIcon?: boolean
    /** 主题效果 */
    effect?: 'light' | 'dark'}
