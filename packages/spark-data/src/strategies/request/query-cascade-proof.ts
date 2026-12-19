/**
 * @module @spark-appworks/spark-data:strategies/request/query-cascade-proof
 * 职责：记录父视图及级联输入，复核本次父查询是否仍有效。
 * 边界：不复制父行凭据，父值与可见字段仍从正式查询读取。
 * AI用途：区分跨次恢复时的同键重读和本次执行期间的父查询变更。
 */
import type {DataView} from '../../data-view/data-view'
import {sameQueryReplacementValue} from '../../data-view/data-view-query-replacement'
import type {DataViewQueryCascade} from '../../types'
import {DataViewQueryCascadeInputs} from '../cascade/query-cascade-inputs'

/** 一次级联读取的父视图和已解析输入。 */
type CascadeSource = Readonly<{
  /** 当前节点的直接父节点。 */
  parent: DataView;
  /** 捕获上游视图提供的级联输入。 */
  inputs: unknown
}>
/** 目标视图与此次查询所依赖的全部父输入。 */
export type QueryCascadeIdentity = Readonly<{
  /** 持有本次查询与编辑状态的目标视图。 */
  view: DataView;
  /** 提供输入值的来源声明。 */
  sources: readonly CascadeSource[]
}>

/**
 * 回读证明只保留父视图身份与已解析输入。正式可见字段和选中键仍从原视图读取。
 * @property identity 捕获本次级联的视图与输入，用于识别过期结果。
 */
export class QueryCascadeProof {
  /** 配对已解析的级联身份与本次读取检查函数。 */
  private constructor(readonly identity: QueryCascadeIdentity, private readonly assertReads: ReadonlyArray<() => void>) {}

  /** 负责收集保存所需的目标与变更内容。 */
  static capture(view: DataView): QueryCascadeProof | undefined {
    const dataSet = view.dataSet
    const cascades = dataSet?.getParentCascades(view.tableName, view.viewId)
    if (!dataSet || !cascades?.length) return
    const captures = cascades.map(cascade => {
      const parent = dataSet.getView(cascade.parentTable, cascade.parentViewId)
      if (!parent) throw sourceError()
      const assertResult = parent.captureReadResult()
      const filter = dataSet.resolveCascadeFilter(cascade)
      const bindings = DataViewQueryCascadeInputs.read(dataSet, cascade)
      if (filter === null || bindings === null) throw sourceError()
      const {selected, current} = sourceRows(parent, cascade)
      const captureRow = (row: NonNullable<DataView['currentRow']>) => {
        const key = parent.getPkKey(row)
        if (key === undefined) throw sourceError()
        return {key, assert: parent.captureReadRow(row, parent.effectivePkFields)}
      }
      const selection = selected.map(captureRow), pointer = current && captureRow(current)
      return {
        source: {parent, inputs: structuredClone([cascade, filter, bindings, selection.map(row => row.key), pointer?.key])},
        assertRead: () => {assertResult(); pointer?.assert(); for (const row of selection) row.assert()},
      }
    })
    return new QueryCascadeProof({view, sources: captures.map(capture => capture.source)}, captures.map(capture => capture.assertRead))
  }

  /** 对照先前捕获的身份检查级联范围是否仍一致。 */
  matches(previous: QueryCascadeIdentity | undefined): boolean {
    const {view, sources} = this.identity
    return previous?.view === view && sources.length === previous.sources.length && sources.every((source, index) => {
      const current = previous.sources[index]
      return source.parent === current?.parent && sameQueryReplacementValue(source.inputs, current.inputs)
    })
  }

  /** 恢复允许父视图已重新获得同键许可，单次回读期间则固定此次具体父查询。 */
  isCurrent(): boolean {
    try {
      for (const assert of this.assertReads) assert()
      return this.matches(QueryCascadeProof.capture(this.identity.view)?.identity)
    } catch {return false}
  }

  /** 监听本次在途恢复，任何观察到的源变化均使旧请求失效。 */
  watch(invalidate: () => void): () => void {
    const events = ['currentRowChanged', 'selectedRowsChanged', 'editingFieldChanged', 'editingChanged', 'editingDiscarded',
      'rowsChanged', 'requestStateChanged', 'configChanged', 'disposing'] as const
    const views = new Set(this.identity.sources.map(source => source.parent))
    const changed = () => {if (!this.isCurrent()) invalidate()}
    for (const view of views) for (const event of events) view.events.on(event, changed)
    return () => {for (const view of views) for (const event of events) view.events.off(event, changed)}
  }
}

function sourceRows(parent: DataView, cascade: DataViewQueryCascade) {
  const bindings = [...cascade.filterBindings, ...(cascade.inputBindings ?? [])]
  const selected = bindings.some(binding => binding.sourceField === undefined) ? parent.selectedRows : []
  const hasCurrent = (cascade.when?.length ?? 0) > 0 || bindings.some(binding => binding.sourceField !== undefined || 'when' in binding)
  const current = hasCurrent ? parent.currentRow : null
  if (hasCurrent && !current) throw sourceError()
  return {selected, current}
}

function sourceError(): Error {
  return new Error('DATA_VIEW_CASCADE_DRAFT: 父视图原查询、可读字段或正式行身份不可用')
}
