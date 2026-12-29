/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-child-receipt
 * 职责：声明子节点新增的未确认回执状态与批量新增/更新原命令的冻结快照形状。
 * 边界：只有类型，不持有状态；状态本身分别由单节点与批量协作者独占。
 * AI用途：区分单项回执阶段与批量命令快照，恢复时沿用原目标与字段。
 */
import type {BlueprintReceiptCheck} from '@spark-appworks/spark-project-model'
import type {BlueprintChildNodeCreateAtParent} from './blueprint-child-node'

/** 单个子节点新增的回执阶段：待派发结果、结果未知、已被服务接纳。 */
export type BlueprintChildReceiptState='pending'|'unknown'|'accepted'|undefined

/** 批量新增/更新原命令的冻结快照：保留原 ids、期望字段与派发时的 wire 载荷，只用于核验，不用于重放新请求。 */
export type PendingChildCreateBatch=Readonly<{
  /** 本批准备新增的子节点集合。 */
  children:readonly BlueprintChildNodeCreateAtParent[]
  /** 随新增一并处理的现有行变化。 */
  updates:ReadonlyArray<Readonly<{nodeId:string;parentNodeId:string;patch:Readonly<Record<string,unknown>>}>>
  /** 用于精确回读本批操作目标的行键。 */
  ids:ReadonlyArray<string|number>
  /** 回读时应逐项符合的目标内容。 */
  expected:ReadonlyMap<string|number,Readonly<Record<string,unknown>>>
  /** 本次实际派发的子节点输入。 */
  outgoing:ReadonlyMap<string|number,Readonly<Record<string,unknown>>>
  /** 子项创建请求的派发和核验状态。 */
  state:'unknown'|'accepted'|'not-applied'|'blocked'
  /** 标记本批请求是否已经提交。 */
  submitted:boolean
  /** 仅在原人工采纳的这一次保存中使用。 */
  receipt?:BlueprintReceiptCheck|undefined
}>
