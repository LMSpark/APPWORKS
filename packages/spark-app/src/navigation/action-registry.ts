/**
 * @module @spark-appworks/spark-app:navigation/action-registry
 * 职责：提供应用壳层 action-registry 能力，围绕 NavigationActionContext、NavigationActionHandler、NavigationActionRegistry 连接导航、认证、插件、主题或 AI 宿主接线。
 * 边界：只负责 spark-app 基础设施和运行时接线，不定义底层 DataSet，也不实现组件渲染细节。
 * AI用途：需要理解应用层如何把路由、服务和组件系统组装起来时，用本模块定位 navigation/action-registry。
 */
import type { InjectionKey } from 'vue'
import type { RuntimeNavigationItem } from './runtime-navigation'

/** 标明要执行的导航命令、触发入口及可选的导航节点。 */
export type NavigationActionContext = {
    /** 本次导航动作要查找的已登记命令名。 */
command: string
    /** 触发命令的运行时导航项，未关联节点时可省略。 */
node?: RuntimeNavigationItem
    /** 来源对象。 */
source?: 'navigation' | 'toolbar' | 'user-menu' | 'app-shell'}

/** 处理一次导航命令及其来源，可同步完成或返回异步结果。 */
export type NavigationActionHandler = {
  (context: NavigationActionContext): void | Promise<void>}

/** 按命令名登记和执行导航动作，允许查询可用命令及解除已有登记。 */
export type NavigationActionRegistry = {
  /** 注册 command 到 handler 的映射；返回卸载函数，调用即反注册；重复注册会覆盖 */
  register(command: string, handler: NavigationActionHandler): () => void
  /** 按 command 取消注册；返回是否实际移除（command 不存在时返回 false） */
  unregister(command: string): boolean
  /** 检查 command 是否已注册 */
  has(command: string): boolean
  /** 按 command 查找并执行 handler；context 会与 command 合并为完整 NavigationActionContext；未注册时返回 false */
  execute(command: string, context?: Omit<NavigationActionContext, 'command'>): Promise<boolean>
  /** 返回当前所有已注册的 command 标识列表 */
  getCommands(): string[]}

function normalizeCommand(command: string): string {
  return command.trim()
}

export function createNavigationActionRegistry(): NavigationActionRegistry {
  const handlers = new Map<string, NavigationActionHandler>()

  return {
    register(command, handler) {
      const normalized = normalizeCommand(command)
      if (normalized === '') {
        throw new Error('[NavigationActionRegistry] command is required')
      }
      handlers.set(normalized, handler)
      return () => {
        if (handlers.get(normalized) === handler) {
          handlers.delete(normalized)
        }
      }
    },
    unregister(command) {
      return handlers.delete(normalizeCommand(command))
    },
    has(command) {
      return handlers.has(normalizeCommand(command))
    },
    async execute(command, context = {}) {
      const normalized = normalizeCommand(command)
      const handler = handlers.get(normalized)
      if (handler === undefined) return false
      await handler({ ...context, command: normalized })
      return true
    },
    getCommands() {
      return Array.from(handlers.keys())
    },
  }
}

export const NAVIGATION_ACTION_REGISTRY_KEY: InjectionKey<NavigationActionRegistry> = Symbol('spark-navigation-actions')
