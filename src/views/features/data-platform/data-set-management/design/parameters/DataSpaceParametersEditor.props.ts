import type { DataViewKey } from '@spark-appworks/spark-data'
/**
 * @module app:views/features/data-platform/data-set-management/design/parameters/DataSpaceParametersEditor.props
 * 职责：声明数据空间输入参数编辑器的视图绑定、禁用状态和编辑通知。
 * 边界：参数属于原视图当前记录，外层负责决定是否允许保存。
 * AI用途：核对输入参数来源与未确认行的保存限制。
 */
/** 将参数行编辑绑定到当前记录，并向外层报告尚未确认的编辑。 */
export type DataSpaceParametersEditorProps = Readonly<{
  /** 原inputParams记录所属视图；标准JSON字段直接编辑currentRow.inputParams。 */
  dataViewKey: DataViewKey
  /** 当前设计条件是否限制操作。 */
  disabled?: boolean
  /** 尚有未确认行草稿时阻止外层保存；外层取消可销毁该编辑器。 */
  onEditingChange?: (editing: boolean) => void
}>
