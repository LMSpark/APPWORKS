/**
 * @module @spark-appworks/spark-data:script-types
 * 职责：提供 spark-data 数据管线中的 script types 能力，支撑 DataSet、DataTable、DataView、树或 CRUD 状态协作。
 * 边界：保持框架无关，只维护数据模型和操作协议，不导入 Vue、Element Plus 或应用路由。
 * AI用途：处理页面数据绑定、DataViewKey、行状态、树结构或 CRUD 行为时，用本模块确认数据层语义。
 */
/**
 * 页面脚本共享类型 — 依赖 spark-data 类型的数据结构
 *
 * 这些类型原是 spark-project-model 中 `script-context-types.ts` 的 InScript 类型，
 * 提取到 spark-data 以在正确层级复用。
 */

import type { DataRow, FieldVisibility } from './types'

/** 权限动作上下文（脚本可用） */
export type PermissionActionContext = {
    /** model Permission 字段。 */
    /** 当前行数据。 */
row?: DataRow | null
}

/** 字段渲染状态（脚本可用） */
export type FieldRenderState = {
    /** 当前行中要判断展示状态的字段名。 */
field: string
    /** 本次查询对字段给出的可见、隐藏或脱敏状态。 */
visibility: FieldVisibility
    /** 当前行是否允许读取字段原值。 */
readable: boolean
    /** 当前行字段是否允许进入编辑，独立于可读性。 */
editable: boolean
    /** 按字段访问状态处理后可交付给组件的展示值。 */
displayValue: string | undefined
    /** 当前字段是否需要渲染，隐藏时跳过输出。 */
shouldRender: boolean
}
