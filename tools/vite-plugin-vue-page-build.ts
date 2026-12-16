import {createHash} from 'node:crypto'
import {readdirSync, readFileSync} from 'node:fs'
import {relative, resolve} from 'node:path'
import type {Plugin} from 'vite'
import {parseVuePagesConfig} from '../src/registries/vue-pages-config'

/** 记录本次打包的入口、脚本、样式及外部资源，模块路径为相对仓根的真实来源。 */
type BuildFile = Readonly<{fileName: string; content: string | Uint8Array; modules?: readonly string[]}>

function digest(content: string | Uint8Array): string {
  return createHash('sha256').update(content).digest('hex')
}

/** 同源多入口分别登记，版本覆盖共享代码和样式，不能以页面文件名推断启用范围。 */
export function describeVuePageBuild(document: unknown, files: readonly BuildFile[]) {
  const bySource = new Map<string, string>()
  const assets = files.map(({fileName, content, modules}) => {
    for (const source of modules ?? []) {
      if (!source.startsWith('src/views/') || !source.endsWith('.vue')) continue
      if (bySource.has(source)) throw Error(`Vue 页面重复打包 ${source}`)
      bySource.set(source, fileName)
    }
    return {fileName, sha256: digest(content)}
  }).sort((a, b) => a.fileName < b.fileName ? -1 : a.fileName > b.fileName ? 1 : 0)
  const pages = parseVuePagesConfig(document).pages.map(({path, scope, source}) => {
    const fileName = bySource.get(source)
    if (!fileName) throw Error(`Vue 页面未进入构建 ${source}`)
    return {path, scope, source, fileName}
  })
  const payload = {schemaVersion: 1, pages, assets}
  return {...payload, buildSha256: digest(JSON.stringify(payload))}
}

/** 只随生产构建输出，开发入口不读取旧产物。 */
export function vuePageBuildPlugin(root: string): Plugin {
  const registry = resolve(root, 'config/navigation/vue-pages.json')
  let original = ''
  let expected: ReturnType<typeof describeVuePageBuild> | undefined
  return {
    name: 'appworks-vue-page-build',
    apply: 'build',
    enforce: 'post',
    buildStart() {
      expected = undefined
      this.addWatchFile(registry)
      original = readFileSync(registry, 'utf8')
    },
    generateBundle: {order: 'post', handler(_, bundle) {
      if (readFileSync(registry, 'utf8') !== original) throw Error('构建期间 Vue 页面登记已变化')
      const files: BuildFile[] = []
      for (const output of Object.values(bundle)) {
        const {fileName} = output
        if (output.type === 'chunk') {
          const modules = Object.keys(output.modules).map(id => relative(root, id).replaceAll('\\', '/'))
          files.push({fileName, content: output.code, modules})
        } else if (isPageAsset(fileName)) files.push({fileName, content: output.source})
      }
      expected = describeVuePageBuild(JSON.parse(original), files)
      this.emitFile({type: 'asset', fileName: 'vue-page-build.json', source: JSON.stringify(expected)})
    }},
    writeBundle: {order: 'post', sequential: true, handler(options) {
      if (!options.dir || !expected) throw Error('未取得本次 Vue 构建目录和清单')
      if (readFileSync(registry, 'utf8') !== original) throw Error('落盘期间 Vue 页面登记已变化')
      verifyVuePageOutput(resolve(root, options.dir), expected)
    }},
  }
}

function isPageAsset(name: string): boolean {
  return name === 'index.html' || /^(?:fonts|images|assets)\//.test(name) || /\.(?:css|m?js)$/i.test(name)
}

/** 按本次内存清单核验磁盘内容，不从待验清单取路径，也不跟随目录联接。 */
export function verifyVuePageOutput(dir: string, expected: ReturnType<typeof describeVuePageBuild>): void {
  const remaining = new Map(expected.assets.map(asset => [asset.fileName, asset.sha256]))
  if (!remaining.has('index.html')) throw Error('本次构建缺少 index.html')
  remaining.set('vue-page-build.json', digest(JSON.stringify(expected)))
  function visit(folder: string): void {
    for (const entry of readdirSync(folder, {withFileTypes: true})) {
      const path = resolve(folder, entry.name)
      const name = relative(dir, path).replaceAll('\\', '/')
      if (entry.isSymbolicLink()) throw Error(`构建目录含链接 ${name}`)
      if (entry.isDirectory()) {
        visit(path)
        continue
      }
      if (!isPageAsset(name) && name !== 'vue-page-build.json') continue
      const hash = remaining.get(name)
      if (!hash) throw Error(`构建目录含多余文件 ${name}`)
      if (!entry.isFile() || digest(readFileSync(path)) !== hash) throw Error(`构建内容不一致 ${name}`)
      remaining.delete(name)
    }
  }
  visit(dir)
  if (remaining.size) throw Error(`缺少构建文件 ${[...remaining.keys()].join(', ')}`)
}
