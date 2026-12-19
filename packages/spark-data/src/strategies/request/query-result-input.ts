/**
 * @module @spark-appworks/spark-data:strategies/request/query-result-input
 * 职责：将实际查询参数及级联来源关联到原查询结果。
 * 边界：仅保存结果对应的输入证据，不能作为下一次请求的授权来源。
 * AI用途：核对一次性覆盖参数是否允许沿用命名查询的回读路径。
 */
import type {DataView} from '../../data-view/data-view'
import type {DataViewQueryResult} from '../../data-view/data-view-query-save-types'
import type {QueryParams} from '../../types'
import type {QueryCascadeIdentity} from './query-cascade-proof'

/** 将实际派发参数和可选级联来源关联到原结果的读取证明。 */
export type QueryInputProof = Readonly<{
  /** 本次捕获所对应的原查询结果。 */
  result: DataViewQueryResult;
  /** 捕获发起查询时的实际输入。 */
  input: QueryParams;
  /** 保留原请求使用的级联依据。 */
  cascade?: QueryCascadeIdentity
}>
const acceptedInputs = new WeakMap<DataViewQueryResult, WeakMap<DataView, QueryInputProof>>()

/** 记录 owner 本次实际收到的查询参数，用于区分命名查询和一次性覆盖参数。 */
export function rememberQueryInput(view: DataView, proof: QueryInputProof): void {
  const byView = acceptedInputs.get(proof.result) ?? new WeakMap<DataView, QueryInputProof>()
  byView.set(view, proof)
  acceptedInputs.set(proof.result, byView)
}

export function getQueryInputProof(view: DataView, result: DataViewQueryResult): QueryInputProof | undefined {
  return acceptedInputs.get(result)?.get(view)
}

/** 只由同一已确认查询的回执或新增行权限恢复接纳点调用。 */
export function carryQueryInput(view: DataView, previous: DataViewQueryResult | undefined, next: DataViewQueryResult): void {
  const proof = previous && getQueryInputProof(view, previous)
  if (proof) rememberQueryInput(view, {...proof, result: next})
}
