/**
 * @module @spark-appworks/spark-component:components/fields/data-components/picker/FieldEntityPicker/DataViewEntityPickerDialog.props
 * 职责：声明具名候选视图、标准字段与所选原行的核验能力。
 * 边界：只约定选择窗口输入输出，不执行查询或保存。
 * AI用途：配置候选来源和回填字段时核对所需字段及原行证明。
 */
import type {DataView, DataViewKey, SparkNode} from '@spark-appworks/spark-data'

/** Proof of the selected original row, reusable while its formal candidate query remains current. */
export type DataViewEntityPickerProof = {
  /** Recheck the original query, row, permissions and consumed fields before any use. */
  assertCurrent(): void
  /** Repeat exact server readback without replacing candidate browsing state. */
  verify(signal?: AbortSignal): Promise<void>
}

/** A dedicated named, server-paged DataView and the standard fields used to present it. */
export type DataViewEntityPickerSource = {
  /** Candidate DataView in the current PageRuntime, separate from the edited record. */
  dataViewKey: DataViewKey
  /** Standard table field nodes. */
  fields: SparkNode[]
  /** Standard filter field nodes. Omit to hide the filter. */
  filterFields?: SparkNode[]
}

/** The dialog emits an original DataView row after verifying the fields its caller will consume. */
export type DataViewEntityPickerDialogProps = Omit<DataViewEntityPickerSource, 'fields'> & {
  /** 显式字段沿用传入的标准子组件；省略时表格按本次 DataView 的正式列显示。 */
  fields?: SparkNode[]
  /** 选择实体时显示的对话框标题。 */
  title: string
  /** Fields the caller will consume. The formal key is always verified. */
  requiredFields: readonly string[]
  /** Optional query context that the dialog installs while it holds the candidate view. */
  queryContext?: DataView['queryContext']
  /** 由打开方复核原目标行及调用，失效时停止候选查询与确认。 */
  isTargetCurrent?: () => boolean
  /** A caller operation is in progress. */
  pending?: boolean
  /** Browse the candidates without selecting a value. */
  readonly?: boolean
  /** An issue from consuming the selected row. */
  issue?: string
  /** 正常浏览时也显示手动刷新按钮，刷新当前候选页。 */
  showRefresh?: boolean
  /** 确认所选实体的动作文本。 */
  chooseLabel?: string
  /** Show a footer button that verifies the current row. */
  confirmLabel?: string
  /** 缺少有效选择时显示的提示。 */
  missingSelectionMessage?: string
}
