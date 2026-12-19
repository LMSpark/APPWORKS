/**
 * @module @spark-appworks/spark-component:components/fields/context/useResolvedFieldContext
 * 职责：沿父组件能力上下文定位字段所在的展示或编辑模式。
 * 边界：只解析宿主类型和上下文，不改变行权限。
 * AI用途：排查同一字段在表格、表单和详情中的模式差异。
 */
import { computed, getCurrentInstance } from 'vue'
import type { CapabilityContext } from '@spark-appworks/spark-utils'
import { type SparkRuntimeOwner, sparkResolveParentContext } from '../../../core/capability-context.js'

// 这里不再为 JS 基础类型保留导出别名，字段渲染模式直接使用 string。

/**
 * 字段渲染模式 — 与容器 type 名解耦的语义标签。
 *
 * 约定值：'table' | 'form' | 'tree' | 'detail'；内部'cell'宿主复用字段输入控件，不重复生成表格列或表单标题。
 * 字段根据最近宿主 type 推导渲染模式，不再依赖独立 fieldMode 能力键。
 */
function inferModeFromHostType(hostType: string | null): string | null {
  if (hostType === null) return null
  if (hostType === 'r-field-cell-control') return 'cell'
  if (hostType === 'r-field-scope' || hostType.endsWith('-field-scope')) return null
  if (hostType === 'r-filter' || hostType.includes('filter-panel')) return 'form'
  if (hostType.includes('table')) return 'table'
  if (hostType.includes('tree')) return 'tree'
  if (hostType.includes('form')) return 'form'
  if (hostType.includes('detail')) return 'detail'
  return null
}

function resolveModeFromContextChain(start: CapabilityContext | null): string {
  let current = start
  while (current !== null) {
    const mode = inferModeFromHostType(typeof current.type === 'string' ? current.type : null)
    if (mode !== null) return mode
    current = current.parent ?? null
  }
  return 'detail'
}

function isSparkRuntimeOwner(value: unknown): value is SparkRuntimeOwner {
  return (typeof value === 'object' && value !== null) || typeof value === 'function'
}

export function useResolvedFieldContext() {
  const instance = getCurrentInstance()
  const currentOwner = isSparkRuntimeOwner(instance) ? instance : null
  return computed<string>(() => {
    const parentContext = sparkResolveParentContext(currentOwner)
    return resolveModeFromContextChain(parentContext)
  })
}
