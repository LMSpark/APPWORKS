/**
 * @module @spark-appworks/spark-component:components/containers/support/scope/scopeFactories
 * 职责：创建工具栏、指定行和当前行使用的上下文对象。
 * 边界：继承数据源与模块上下文，按各自的使用范围补充行信息。
 * AI用途：选择向子组件传递行数据和行索引的方式。
 */
import type { DataRow } from '@spark-appworks/spark-data'
import type { ContextSnapshot } from '@spark-appworks/spark-utils'
import type { ValueRef } from '../../../shared-types'

// ── 通用作用域结构 ───────────────────────────────────────────────────────────

/** 向子组件作用域传递当前数据源和可选的模块上下文快照。 */
export type BaseScopeContext<TSource> = {
    /** 当前交互绑定的数据源，未绑定时允许为空。 */
dataSource: TSource | null | undefined
    /** 发起交互时的模块上下文快照，随本次作用域传递。 */
moduleContext?: ContextSnapshot | null | undefined}

// ── 作用域构建辅助函数 ───────────────────────────────────────────────────────

function withBaseScopeContext<TSource, TExtra extends Record<string, unknown>>(
  base: BaseScopeContext<TSource>,
  extra: TExtra,
): BaseScopeContext<TSource> & TExtra {
  return {
    dataSource: base.dataSource,
    moduleContext: base.moduleContext,
    ...extra,
  }
}

// ── 作用域工厂 ───────────────────────────────────────────────────────────────

export function createToolbarScope<TSource>(
  base: BaseScopeContext<TSource>,
  extra: Record<string, unknown>,
) {
  return withBaseScopeContext(base, extra)
}

export function createRowScope<TSource>(params: {
  dataSource: TSource | null | undefined
  moduleContext?: ContextSnapshot | null | undefined
  row: DataRow
  index: number
  extra?: Record<string, unknown>
}) {
  return withBaseScopeContext(params, {
    row: params.row,
    rowIndex: params.index,
    ...(params.extra ?? {}),
  })
}

export function createCurrentRowScope<TSource>(params: {
  dataSource: TSource | null | undefined
  moduleContext?: ContextSnapshot | null | undefined
  row: DataRow
  model?: DataRow
}) {
  return withBaseScopeContext(params, {
    row: params.row,
    model: params.model ?? params.row,
  })
}

/** 列表与虚拟卡片在每次渲染时使用当前视图、模块与该行的实际索引。 */
export function createListScopes<TSource>(view: ValueRef<TSource | null>, context: ValueRef<ContextSnapshot | null | undefined>) {
  const scopeBase = () => ({dataSource: view.value, moduleContext: context.value})
  const getRowScope = (row: DataRow, index: number) => createRowScope({...scopeBase(), row, index})
  return {scopeBase, getRowScope}
}
