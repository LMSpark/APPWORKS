/**
 * @module app:services/class-model-artifacts/artifact-urls
 * 职责：提供主应用 ClassModel 运行所需的 Worker 与元数据清单 URL。
 * 边界：只解析部署地址，浏览器通过清单定位同一版本的分片。
 * AI用途：Worker 按需 fetch shard 时，用本模块定位 manifest 入口 URL。
 */

import { readClassModelManifestReference } from './manifest-reference'

/** 由 Vite 编译的 Worker 脚本地址，交给 ClassModel 客户端创建模块 Worker。 */
export { default as classModelKnowledgeWorkerUrl } from './class-model-knowledge.worker.ts?worker&url'

/** 未配置独立发布地址时，使用前端站点提供的清单。 */
export const DTS_CLASS_MODEL_MANIFEST_PATH = '/dts-class-model/manifest.json' as const

/** 运行时解析 manifest 绝对 URL；必须在调用时执行，勿在模块顶层缓存。 */
export function getDtsClassModelManifestUrl(origin?: string | URL): string {
  const reference = readClassModelManifestReference(readOptionalText(import.meta.env['VITE_CLASS_MODEL_MANIFEST_URL']))
    ?? DTS_CLASS_MODEL_MANIFEST_PATH
  if (!reference.startsWith('/')) return reference
  const url = new URL(reference, resolveManifestBaseOrigin(origin))
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('ClassModel 清单需要 HTTP(S) 站点地址')
  }
  return url.href
}

function resolveManifestBaseOrigin(explicit?: string | URL): string | URL {
  if (explicit !== undefined) return explicit

  const browserOrigin = readBrowserOrigin()
  if (browserOrigin !== undefined) return browserOrigin

  const envOrigin = readConfiguredOrigin()
  if (envOrigin !== undefined) return envOrigin

  throw new Error(
    'Cannot resolve ClassModel manifest origin. Open the app in a browser, pass origin to getDtsClassModelManifestUrl(), or set VITE_DEV_SERVER_ORIGIN / SPARK_FE_ORIGIN.',
  )
}

function readBrowserOrigin(): string | undefined {
  if (typeof globalThis === 'undefined' || !('location' in globalThis)) return undefined
  const origin = globalThis.location.origin
  if (typeof origin !== 'string' || origin.length === 0 || origin === 'null') return undefined
  return origin
}

function readConfiguredOrigin(): string | undefined {
  const viteOrigin = readOptionalText(import.meta.env['VITE_DEV_SERVER_ORIGIN'])
  if (viteOrigin !== undefined) return viteOrigin

  const nodeEnv = readProcessEnv('SPARK_FE_ORIGIN') ?? readProcessEnv('VITE_DEV_SERVER_ORIGIN')
  if (nodeEnv !== undefined) return nodeEnv

  return undefined
}

function readOptionalText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function readProcessEnv(key: string): string | undefined {
  if (typeof process === 'undefined') return undefined
  const value = process.env[key]
  return readOptionalText(value)
}
