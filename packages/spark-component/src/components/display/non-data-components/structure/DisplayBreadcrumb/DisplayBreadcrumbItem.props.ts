/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/structure/DisplayBreadcrumb/DisplayBreadcrumbItem.props
 * 职责：定义 DisplayBreadcrumbItem（r-breadcrumb-item）的配置属性契约，把页面 JSON 中的字段、数据绑定、显示选项和交互开关约束成可生成的类型。
 * 边界：只描述 display/static-display 组件的声明式配置，不读取 DataSet、不触发运行时事件，也不直接渲染 DOM。
 * AI用途：生成或修订页面配置时，用本模块判断 display breadcrumb item 允许哪些 props、哪些字段属于数据绑定，避免把运行时 API 写进配置。
 */
import type { SparkNodeProps } from '../../../../shared-types'

/** 设置一级路径的名称与路由目标，并控制跳转是否替换当前历史记录。 */
export type RBreadcrumbItemProps = SparkNodeProps & {
  /** 面包屑文本 */
    label?: string
    /** 跳转目标（路径或路由对象） */
    to?: string | object
    /** 是否替换当前历史记录 */
    replace?: boolean}
