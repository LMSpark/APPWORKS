/**
 * @module app:services/class-model-artifacts/manifest-reference
 * 职责：在站点构建与浏览器运行时校验同一份模型元数据发布地址。
 * 边界：只解析部署配置，读取清单和相对分片由宿主的知识加载器负责。
 * AI用途：判断当前环境使用独立模型发布还是同源静态数据，避免把本机文件路径传给 Worker。
 */

/**
 * 部署方提供的公共清单地址。空配置使用应用自带的静态数据。
 * 版本目录应写在路径内，清单 URL 的查询参数不会传给相对分片。
 */
export function readClassModelManifestReference(value: string | undefined): string | undefined {
  const reference = value?.trim()
  if (!reference) return undefined
  if (!/[\\#\s]/u.test(reference)) {
    if (reference.startsWith('/') && !reference.startsWith('//')) return reference
    if (/^https?:\/\//iu.test(reference)) {
      const url = new URL(reference)
      if (!url.username && !url.password) return url.href
    }
  }
  throw new Error('VITE_CLASS_MODEL_MANIFEST_URL 必须为同源根路径或不含凭据与片段的 HTTP(S) URL')
}
