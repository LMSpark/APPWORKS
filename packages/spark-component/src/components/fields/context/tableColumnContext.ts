/**
 * @module @spark-appworks/spark-component:components/fields/context/tableColumnContext
 * 职责：定义表格向子列传递宽度调整和排序状态的注入键。
 * 边界：注入值随表格变化，不负责执行排序查询。
 * AI用途：为字段列取得所在表格的交互设置。
 */
import type { ComputedRef, InjectionKey } from 'vue'

export const TABLE_COLUMN_RESIZABLE_KEY: InjectionKey<ComputedRef<boolean>> = Symbol('spark-table-column-resizable')

/** 表格查询排序能力；标准字段在最终列渲染时收窄显式 sortable。 */
export const TABLE_COLUMN_SORTING_KEY: InjectionKey<ComputedRef<boolean>> = Symbol('spark-table-column-sorting')
