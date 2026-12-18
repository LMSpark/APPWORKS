/**
 * @module app:lowcode/resources/database/catalog/relation/metadata
 * 职责：声明表关系列表中的标准字段组件。
 * 边界：列表只展示关系视图提供的行，查询、暂存和删除由关系操作处理。
 * AI用途：布局关系列表时分别展示主表、从表、关系名称和级联删除标记。
 */
import type {SparkNode} from '@spark-appworks/spark-data'

export const DATABASE_CATALOG_RELATION_LIST_FIELDS: SparkNode[] = [
  {type: 'r-text', props: {field: 'pktable', label: '主表', width: 140, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'fktable', label: '从表', width: 140, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'rlname', label: '关系名称', width: 220, showOverflowTooltip: true}},
  {type: 'r-text', props: {field: 'IsCascadeDeletion', label: '级联删除', width: 96}},
  {type: 'r-text', props: {field: 'createuser', label: '创建人', width: 120}},
  {type: 'r-text', props: {field: 'createtime', label: '创建时间', width: 160}},
]
