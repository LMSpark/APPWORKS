/**
 * @module @spark-appworks/spark-data:strategies/crud/types
 * 职责：声明数据操作名称及执行前后的事件内容，创建带可选结果的生命周期事件。
 * 边界：事件描述操作阶段，是否成功仍需检查实际回执。
 * AI用途：确认处理方接收的数据、结果和执行阶段。
 */
import type { CrudResult } from '../../types'

// ─────────────────────────────────────────────
// CRUD 生命周期事件
// ─────────────────────────────────────────────

/** CRUD 操作类型 */
export type CrudOperation =
  | 'retrieve' | 'create' | 'update' | 'delete'
  | 'batchCreate' | 'batchUpdate' | 'batchDelete'
  | 'import'

/**
 * CRUD 生命周期事件
 *
 * - `before` 阶段：业务脚本可调用 `cancel()` 取消操作（如弹窗确认、权限二次校验）
 * - `after` 阶段：业务脚本可根据 result 执行联动（如刷新关联表、弹出提示）
 */
export type CrudLifecycleEvent = {
    /** CRUD 操作类型。 */
readonly operation: CrudOperation
    /** 生命周期阶段：before=可取消，after=可读取结果执行联动。 */
readonly phase: 'before' | 'after'
  /** 提交的数据（before 阶段为原始入参，after 阶段同前） */
  readonly data: unknown
  /** 操作结果（仅 after 阶段） */
  result?: CrudResult | undefined
  /** 是否已取消（仅 before 阶段有效） */
  cancelled: boolean
  /** 取消操作（仅 before 阶段调用） */
  cancel(): void}

/** 标明数据操作及其执行阶段，携带输入内容和可选的处理结果。 */
export type CrudLifecycleEventInput = Readonly<{
  /** CRUD 操作类型：retrieve / create / update / delete / batchCreate / batchUpdate / batchDelete / import。 */
  operation: CrudOperation
  /** 生命周期阶段：before=可取消，after=可读取结果执行联动。 */
  phase: 'before' | 'after'
  /** 提交的数据载荷（before 阶段为原始入参，after 阶段同前）。 */
  data: unknown
  /** 操作结果（仅 after 阶段有效）。 */
  result?: CrudResult | undefined
}>

/** 创建 CRUD 生命周期事件实例 */
export function createCrudLifecycleEvent(input: CrudLifecycleEventInput): CrudLifecycleEvent {
  const { operation, phase, data, result } = input
  const event: CrudLifecycleEvent = {
    operation,
    phase,
    data,
    result,
    cancelled: false,
    cancel() { event.cancelled = true },
  }
  return event
}
