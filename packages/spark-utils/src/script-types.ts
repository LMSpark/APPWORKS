/**
 * @module @spark-appworks/spark-utils:script-types
 * 职责：提供框架无关的 script types 基础工具能力，支撑日志、HTTP、capability、克隆或快照等通用场景。
 * 边界：必须保持纯 TypeScript 基础层，不依赖 Vue、spark-data、spark-component 或应用运行时。
 * AI用途：需要复用底层工具或判断包边界是否被破坏时，用本模块确认最底层能力语义。
 */
/**
 * 页面脚本共享类型 — 框架无关的基础数据结构
 *
 * 这些类型原是 spark-project-model 中 `script-context-types.ts` 的 InScript 类型，
 * 提取到 spark-utils 以在更底层复用。
 */

/** 字段渲染配置（脚本可见） */
export type FieldRenderConfig = {
    /** 当前渲染项对应的数据字段名。 */
field: string
    /** 是否可见。 */
visible?: boolean
    /** 渲染配置是否允许编辑，实际写入仍受当前字段权限约束。 */
editable?: boolean
    /** 展示标签。 */
label?: string
    /** 字段控件或列使用的展示宽度。 */
width?: number | string
}

/** 页面组件实例快照（脚本只读元数据） */
export type ComponentInstanceSnapshot = {
    /** 唯一标识。 */
id: string
    /** 类型标识。 */
type: string
    /** 组件属性集合。 */
props?: Record<string, unknown>
}

/** 模块上下文选项 */
export type ContextItem = {
    /** 唯一标识。 */
id: string | number
    /** 显示标题。 */
title: string
}

/** 模块级上下文快照 */
export type ContextSnapshot = {
    /** 上下文中当前选中的项标识，未选中时为空。 */
selected: string | number | null
    /** 本次上下文快照可引用的项目列表。 */
items: readonly ContextItem[]
    /** 提供此快照的节点标识，供定位交互来源。 */
nodeId: string
}
