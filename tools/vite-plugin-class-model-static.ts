import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, readFile, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'

const requireModule = createRequire(import.meta.url)
const { assertClassModelBundleComplete } = requireModule('../scripts/lib/class-model-bundle-assert.mjs')
const { buildDebugBreak } = requireModule('../scripts/lib/build-debug.mjs')

/** ClassModel 静态文件在部署站点的 HTTP 前缀，与宿主资源 URL 对齐。 */
export const CLASS_MODEL_HTTP_PREFIX = '/dts-class-model'

/** 本地生成的模型元数据目录，仅由静态发布模式使用。 */
export const CLASS_MODEL_GENERATED_DIR = 'generated/dts-class-model'

export type ClassModelStaticPluginOptions = Readonly<{
  generatedDir?: string
  httpPrefix?: string
}>

type ClassModelStaticRequest = Readonly<{
  url?: string | undefined
}>

type ClassModelStaticResponse = {
  destroyed: boolean
  statusCode: number
  writableEnded: boolean
  setHeader(name: string, value: number | string | readonly string[]): unknown
  end(chunk?: string | Uint8Array): unknown
}

/** Dev 静态映射 + 生产 build 拷贝 generated → dist/dts-class-model。 */
export function classModelStaticPlugin(options: ClassModelStaticPluginOptions = {}): Plugin {
  const httpPrefix = options.httpPrefix ?? CLASS_MODEL_HTTP_PREFIX
  let repoRoot = process.cwd()
  let distDir = resolve(repoRoot, 'dist')
  let publish = false

  return {
    name: 'vite-plugin-class-model-static',
    configResolved(config) {
      repoRoot = config.root
      distDir = resolve(config.root, config.build.outDir)
      publish = config.command === 'build'
      if (options.generatedDir === undefined) {
        execFileSync(process.execPath, ['scripts/ensure-class-model-bundle.mjs'], { cwd: repoRoot, stdio: 'inherit' })
      }
    },
    configureServer(server) {
      const sourceDir = resolve(repoRoot, options.generatedDir ?? CLASS_MODEL_GENERATED_DIR)
      server.middlewares.use(createClassModelStaticMiddleware(sourceDir, httpPrefix))
    },
    closeBundle() {
      if (!publish) return
      const sourceDir = resolve(repoRoot, options.generatedDir ?? CLASS_MODEL_GENERATED_DIR)
      buildDebugBreak('vite-plugin-class-model:closeBundle-before-assert', { sourceDir, distDir })
      assertClassModelBundleComplete(sourceDir)
      const targetDir = join(distDir, httpPrefix.slice(1))
      buildDebugBreak('vite-plugin-class-model:closeBundle-before-cpSync', { sourceDir, targetDir })
      cpSync(join(sourceDir, 'files'), join(targetDir, 'files'), { recursive: true })
      cpSync(join(sourceDir, 'manifest.json'), join(targetDir, 'manifest.json'))
      buildDebugBreak('vite-plugin-class-model:closeBundle-complete', { targetDir })
    },
  }
}

export function createClassModelStaticMiddleware(sourceDir: string, httpPrefix: string) {
  const normalizedPrefix = httpPrefix.endsWith('/') ? httpPrefix.slice(0, -1) : httpPrefix
  const resolvedSourceDir = resolve(sourceDir)

  return (req: ClassModelStaticRequest, res: ClassModelStaticResponse, next: (err?: unknown) => void) => {
    const requestUrl = req.url?.split('?')[0] ?? ''
    if (requestUrl !== normalizedPrefix && !requestUrl.startsWith(`${normalizedPrefix}/`)) {
      next()
      return
    }

    const relativePath = requestUrl.slice(normalizedPrefix.length).replace(/^\//, '') || 'manifest.json'
    if (!isPublishedClassModelFile(relativePath)) {
      res.statusCode = 404
      res.end('Not Found')
      return
    }
    const filePath = join(resolvedSourceDir, relativePath)
    if (!existsSync(filePath)) {
      next()
      return
    }
    const fileStat = statSync(filePath)
    if (fileStat.isDirectory()) {
      next()
      return
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    if (!canWriteResponse(res)) {
      next(new Error('ClassModel static middleware response is not writable or already ended.'))
      return
    }
    readFile(filePath, (error, content) => {
      if (error !== null) {
        next(error)
        return
      }
      res.end(content)
    })
  }
}

function canWriteResponse(res: ClassModelStaticResponse): boolean {
  return !res.writableEnded && !res.destroyed && typeof res.end === 'function'
}

/** 生成缓存与语义诊断仅供构建使用，浏览器只读取清单和 JSON 分片。 */
function isPublishedClassModelFile(relativePath: string): boolean {
  if (relativePath === 'manifest.json') return true
  return relativePath.startsWith('files/') && relativePath.endsWith('.json')
    && relativePath.split('/').every(part => part !== '' && part !== '.' && part !== '..' && !/[\\:]/u.test(part))
}
