import type {DataView, SparkNode} from '@spark-appworks/spark-data'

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
  dataViewKey: string
  /** Standard table field nodes. */
  fields: SparkNode[]
  /** Standard filter field nodes. Omit to hide the filter. */
  filterFields?: SparkNode[]
}

/** The dialog emits an original DataView row after verifying the fields its caller will consume. */
export type DataViewEntityPickerDialogProps = DataViewEntityPickerSource & {
  title: string
  /** Fields the caller will consume. The formal key is always verified. */
  requiredFields: readonly string[]
  /** Optional query context that the dialog installs while it holds the candidate view. */
  queryContext?: DataView['queryContext']
  /** A caller operation is in progress. */
  pending?: boolean
  /** Browse the candidates without selecting a value. */
  readonly?: boolean
  /** An issue from consuming the selected row. */
  issue?: string
  chooseLabel?: string
  /** Show a footer button that verifies the current row. */
  confirmLabel?: string
  missingSelectionMessage?: string
}
