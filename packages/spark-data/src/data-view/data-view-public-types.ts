/**
 * @module @spark-appworks/spark-data:data-view/data-view-public-types
 * 职责：定义视图重算、服务行集接纳及新增行输入。
 * 边界：显式新增身份仅用于定位，不代替模型或父行的新增许可。
 * AI用途：核对调用视图时应提供的分页、字段和行身份参数。
 */
import type { DataRow } from '../types'

/** 手动重算计算列时的通知选项。 */
export type DataViewRecomputeColumnsOptions = {
  /** 是否发出 rowsChanged 及聚合通知；false 表示仅更新内部派生值。 */
  emit?: boolean
}

/** 服务端行数据响应载荷。 */
export type DataViewServerRowsPayload = {
  /** 服务端返回的行数据列表。 */
  rows?: DataRow[]
  /** 服务端返回的总行数。 */
  total?: number
  /** 服务端返回或确认的当前页码。 */
  page?: number
  /** 服务端返回或确认的每页行数。 */
  pageSize?: number
}

/** 显式新增时独立提交的正式行身份，不作为普通 DataView 字段写入。 */
export type DataViewNewRowIdentity = Readonly<{
  /** 在所属行或字段配置中定位目标列。 */
  field: string;
  /** 新增时明确指定的行键值。 */
  value: string | number
}>
/** Parent-linked child creation using the current query result and a formal parent-to-child FK mapping. */
export type DataViewChildRowInput = Readonly<{
  /** Candidate parent; its key is resolved back to the canonical current DataView row before use. */
  parentRow: DataRow
  /** Formal parent field carrying the readable identity to map to the child foreign key. */
  parentField: string
  /** Formal output child field that receives the parent identity. */
  childForeignKey: string
  /** Optional formal child primary key; omitted to retain the query owner's generated identity. */
  identity?: DataViewNewRowIdentity
  /** Ordinary child inputs, excluding the primary key and mapped foreign key. */
  data: Partial<DataRow>
}>