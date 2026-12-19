/**
 * @module @spark-appworks/spark-component:components/containers/support/interactionControl
 * 职责：向行事件处理方传递取消标志，等待其完成后决定是否调用默认动作。
 * 边界：处理方取消时跳过默认动作，取消本身不撤销已发生的操作。
 * AI用途：检查异步处理、默认行为与取消结果的先后顺序。
 */
import type { CrudResult, DataRow } from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'

// ── 可取消控制器（从 core/cancellable-control 内聚至此） ──────────────────

/** 可取消操作与处理方共享的标志，处理方通过设置 cancel 请求停止后续动作。 */
export type CancellableControl = {
    /** 处理器设为 true 时中止后续默认交互。 */
cancel: boolean}

export function createCancellableControl(): CancellableControl {
  return { cancel: false }
}

export function isCancellableControl(value: unknown): value is CancellableControl {
  return isRecord(value)
    && 'cancel' in value
    && typeof value['cancel'] === 'boolean'
}

/** 交互处理函数接收的取消状态，派发完成后由调用方检查是否继续默认行为。 */
export type InteractionControl = {
    /** 记录本轮交互是否已被取消，取消后跳过默认处理。 */
cancel: boolean
}

/** 在业务实参末尾接收交互控制对象，处理结束前可设置 cancel 跳过默认动作。 */
export type CancelableHandler<TArgs extends unknown[]> = {
  (...args: [...TArgs, InteractionControl]): void | Promise<void>}

export async function runControlledInteraction<TArgs extends unknown[]>(
  handler: CancelableHandler<TArgs> | undefined,
  args: TArgs,
  defaultAction?: () => void | Promise<void>,
): Promise<InteractionControl> {
  const control = createCancellableControl()
  if (handler) {
    await handler(...args, control)
  }
  if (!control.cancel) {
    await defaultAction?.()
  }
  return control
}

export function createCancelledCrudResult<T>(message: string): CrudResult<T> {
  return {
    success: false,
    message,
  }
}

/** 接收点击行、附加上下文和可选的原始事件，可取消默认点击行为。 */
export type RowClickHandler = CancelableHandler<[DataRow, unknown, Event | undefined]>
/** 接收本次选中的行集合，可在默认选择动作前取消处理。 */
export type RowSelectionHandler = CancelableHandler<[DataRow[]]>
/** 接收切换后的当前行及原行，可取消默认切换，清空时新行为 null。 */
export type CurrentRowChangeHandler = CancelableHandler<[DataRow | null, DataRow | null | undefined]>
/** 接收待新增行的初始字段，可在默认新增动作执行前取消。 */
export type AddRowHandler = CancelableHandler<[Partial<DataRow>]>
/** 根据行键和待修改字段处理编辑请求，可取消默认更新。 */
export type EditRowHandler = CancelableHandler<[string | number, Partial<DataRow>]>
/** 根据目标行键处理移除请求，可在执行默认删除前取消。 */
export type RemoveRowHandler = CancelableHandler<[string | number]>
