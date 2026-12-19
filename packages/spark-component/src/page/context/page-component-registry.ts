/**
 * @module @spark-appworks/spark-component:page/context/page-component-registry
 * 职责：维护页面内的渲染对象、组件实例和公开操作，并按名称解析浮层。
 * 边界：登记和释放限定在创建该注册表的页面范围。
 * AI用途：定位组件标识对应的实例、操作和浮层目标。
 */
import type {
  PageComponentApiEntry,
  PageComponentRegistry,
} from '../../core/capability-keys.js'
import type { ComponentInstanceSnapshot } from '@spark-appworks/spark-utils'

export function createPageComponentRegistry(): PageComponentRegistry {
  const renderMap = new Map<string, object>()
  const instanceMap = new Map<string, ComponentInstanceSnapshot>()
  const instanceRefCount = new Map<string, number>()
  const apiMap = new Map<string, PageComponentApiEntry>()

  function listInstances(type?: string): ComponentInstanceSnapshot[] {
    if (type === undefined || type.trim().length === 0) {
      return Array.from(instanceMap.values())
    }
    return Array.from(instanceMap.values()).filter(item => item.type === type)
  }

  function listApis(type?: string): PageComponentApiEntry[] {
    if (type === undefined || type.trim().length === 0) {
      return Array.from(apiMap.values())
    }
    return Array.from(apiMap.values()).filter(item => item.type === type)
  }

  function getApi<T = unknown>(id: string): T | null
  function getApi(id: string): unknown {
    return apiMap.get(id)?.api ?? null
  }

  function getApisByType<T = unknown>(type: string): T[]
  function getApisByType(type: string): unknown[] {
    return listApis(type).map(item => item.api)
  }

  return {
    registerRender(name, component) { renderMap.set(name, component) },
    getRender(name) { return renderMap.get(name) ?? null },
    clearRenders() { renderMap.clear() },
    registerInstance(entry) {
      const normalized = entry.props === undefined
        ? { id: entry.id, type: entry.type }
        : { id: entry.id, type: entry.type, props: entry.props }
      instanceMap.set(entry.id, normalized)
      const count = instanceRefCount.get(entry.id) ?? 0
      instanceRefCount.set(entry.id, count + 1)
    },
    unregisterInstance(id) {
      const count = instanceRefCount.get(id) ?? 0
      if (count <= 1) {
        instanceRefCount.delete(id)
        instanceMap.delete(id)
        apiMap.delete(id)
        return
      }
      instanceRefCount.set(id, count - 1)
    },
    listInstances,
    getInstance(id) {
      return instanceMap.get(id) ?? null
    },

    registerApi(entry) {
      apiMap.set(entry.id, {
        id: entry.id,
        type: entry.type,
        api: entry.api,
      })
    },
    unregisterApi(id) {
      apiMap.delete(id)
    },
    listApis,
    getApi,
    getApisByType,
  }
}

/** 从同页登记的实例和 API 双向核对，禁止按标题、首个实例或其他组件的同名方法打开。 */
export function resolvePageOverlay(registry: PageComponentRegistry, name: string) {
  if (typeof name !== 'string' || name.length === 0 || name.trim() !== name) return null
  const matches = registry.listInstances().filter(item =>
    (item.type === 'r-dialog' || item.type === 'r-drawer') && item.props?.['name'] === name)
  const [target] = matches
  if (!target || matches.length !== 1) return null
  const api = registry.listApis(target.type).find(entry => entry.id === target.id)?.api
  if (api === null || typeof api !== 'object' || !('open' in api) || typeof api.open !== 'function'
    || !('isVisible' in api) || typeof api.isVisible !== 'function') return null
  return registry.getApi<{open(): void; isVisible(): boolean}>(target.id)
}
