/**
 * @module @spark-appworks/spark-component:core/system/spark
 * 职责：提供 spark 在 spark-component 渲染体系中的辅助能力，连接配置、上下文和组件运行时。
 * 边界：只服务 component-runtime，不绕过 DataViewKey/DataSet 管线，也不承担应用路由职责。
 * AI用途：排查组件配置、运行态上下文或渲染注册关系时，用本模块确认局部语义。
 */
/**
 * SPARK 命名空间 — 统一 API 入口
 *
 * - `Spark.register(type, component)` — 注册单个已解析组件
 * - `Spark.registerAll(components)` — 批量注册已解析组件
 * - `Spark.createPlugin()` — 创建 Vue 插件
 * - `Spark.createRegistry()` — 创建隔离注册表
 * - `Spark.createSystem()` — 创建测试用隔离系统
 *
 */

import { createSparkCapabilityContext } from '@spark-appworks/spark-utils'
import { createComponentRegistry, getGlobalRegistry } from './registry.js'
import { createSparkPlugin } from './plugin.js'
import { SPARK_REGISTRY_KEY } from './keys.js'
import { inject, type App } from 'vue'
import type { CapabilityContext } from '@spark-appworks/spark-utils'
import type { ComponentRegistry } from '../types.js'

import { type SparkNode, normalizeSparkNode, SPARK_NODE_STRUCT_KEYS, nodeId } from '@spark-appworks/spark-data'

/* -------------------------------------------------------------------------- */

/** Spark.createSystem() 返回的隔离测试系统 */
export type SparkSystem = {
    /** 按组件类型登记和查找实现的注册表。 */
registry: ComponentRegistry
    /** 在没有显式上级时提供公共能力的根上下文。 */
rootContext: CapabilityContext
  /** 在测试系统中创建新的能力上下文；可指定 type 与 id（不指定则自动生成），可选挂载到 parent 上下文（默认 rootContext） */
  createContext(config: Partial<CapabilityContext> & { type: string }, parent?: CapabilityContext): CapabilityContext}

/* -------------------------------------------------------------------------- */

export const Spark = {
  /**
   * 注册单个组件到全局注册表
   *
   * 仅接收已经解析好的 Vue 组件。异步组件由调用方显式使用
   * `defineAsyncComponent(loader)` 后再注册，避免把普通零参数函数组件误判为 loader。
   *
   * @example
   * Spark.register('user-grid', UserGrid)
   */
  register(type: string, component: unknown, meta?: Record<string, unknown>): void {
    getGlobalRegistry().register({ type, component, meta })
  },

  /**
   * 批量注册已解析组件。
   *
   * @example
   * Spark.registerAll({
   *   'user-grid': UserGrid,
   *   'user-row': UserRow
   * })
   */
  registerAll(components: Record<string, unknown>): void {
    const reg = getGlobalRegistry()
    for (const [type, component] of Object.entries(components)) {
      reg.register({ type, component })
    }
  },

  /** 创建 SPARK Vue 插件 */
  createPlugin(options?: { registry?: ComponentRegistry }) {
    return createSparkPlugin(options)
  },

  /** 传入宿主时读取该 Vue 实例安装的登记表；省略宿主沿用默认全局登记。 */
  getRegistry(app?: App): ComponentRegistry {
    if (!app) return getGlobalRegistry()
    const registry = app.runWithContext(() => inject(SPARK_REGISTRY_KEY, undefined))
    if (!registry) throw new Error('SPARK_REGISTRY: 宿主尚未安装 SPARK 组件插件')
    return registry
  },

  /** 创建隔离注册表（用于测试或多实例） */
  createRegistry(): ComponentRegistry {
    return createComponentRegistry()
  },

  /**
   * 创建隔离的测试系统（用于单元测试，不影响全局注册表）
   *
   * @returns SparkSystem — { registry, rootContext, createContext }
   */
  createSystem(): SparkSystem {
    const registry = createComponentRegistry()
    let _testCounter = 0

    const rootContext = createSparkCapabilityContext({ id: 'test-root', type: 'spark-test-root' })

    return {
      registry,
      rootContext,
      createContext(config: Partial<CapabilityContext> & { type: string }, parent?: CapabilityContext): CapabilityContext {
        const parentCtx = parent ?? rootContext
        return createSparkCapabilityContext({
          id: config.id ?? `test-${++_testCounter}`,
          type: config.type,
        }, parentCtx)
      }
    }
  },

  // ── SparkNode 工具方法 ────────────────────────────────────────────────────

  /** SparkNode 结构键集合（type/props/children） */
  STRUCT_KEYS: SPARK_NODE_STRUCT_KEYS,

  /** 归一化节点结构语义（type/children） */
  normalizeNode(node: SparkNode): SparkNode {
    return normalizeSparkNode(node)
  },

  /**
    * 读取节点 id（只读取顶层 `node.id`）。
   *
   * @example Spark.nodeId(child) ?? `fallback-${i}`
   */
  nodeId(node: SparkNode): string | undefined {
    return nodeId(node)
  },
}

