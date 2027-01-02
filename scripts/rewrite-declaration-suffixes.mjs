/**
 * 把包 dist 中无后缀的相对导入改成 NodeNext 可解析的 `.js` 声明。
 * 源码仍可保持仓内 Bundler 写法；只改构建产物，后缀必须能唯一对应到现有文件。
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import {fileURLToPath} from 'node:url'

const KNOWN_EXTENSION = /\.(?:js|mjs|cjs|json|node)$/u
const RELATIVE_SPECIFIER = /(?:from\s+|import\s*\(\s*)(['"])(\.\.?\/[^'"]+)\1/gu

/**
 * @param {string} distDir
 * @returns {number} rewritten file count
 */
export function rewriteDeclarationSuffixes(distDir) {
  if (!fs.existsSync(distDir) || !fs.statSync(distDir).isDirectory()) {
    throw new Error(`declaration dist directory is missing: ${distDir}`)
  }
  let rewritten = 0
  for (const filePath of listDistModules(distDir)) {
    const original = fs.readFileSync(filePath, 'utf8')
    const next = rewriteModuleText(filePath, original)
    if (next !== original) {
      fs.writeFileSync(filePath, next)
      rewritten += 1
    }
  }
  return rewritten
}

/**
 * @param {string} filePath
 * @param {string} source
 */
export function rewriteModuleText(filePath, source) {
  const kind = filePath.endsWith('.d.ts') ? 'declaration' : 'runtime'
  return source.replace(RELATIVE_SPECIFIER, (match, quote, specifier) => {
    const next = resolveRelativeSpecifier(filePath, specifier, kind)
    return match.replace(`${quote}${specifier}${quote}`, `${quote}${next}${quote}`)
  })
}

/**
 * @param {string} filePath
 * @param {string} specifier
 * @param {'declaration' | 'runtime'} kind
 */
export function resolveRelativeSpecifier(filePath, specifier, kind) {
  if (KNOWN_EXTENSION.test(specifier)) {
    assertResolved(filePath, specifier, kind)
    return specifier
  }
  const absolute = path.resolve(path.dirname(filePath), specifier)
  const fileTarget = kind === 'declaration' ? `${absolute}.d.ts` : `${absolute}.js`
  const indexTarget = path.join(absolute, kind === 'declaration' ? 'index.d.ts' : 'index.js')
  const fileExists = isRegularFile(fileTarget)
  const indexExists = isRegularFile(indexTarget)
  if (fileExists && indexExists) {
    throw new Error(`ambiguous relative import ${specifier} from ${filePath}`)
  }
  if (fileExists) return `${specifier}.js`
  if (indexExists) return `${specifier.replace(/\/$/u, '')}/index.js`
  throw new Error(`unresolved relative import ${specifier} from ${filePath}`)
}

function assertResolved(filePath, specifier, kind) {
  const absolute = path.resolve(path.dirname(filePath), specifier)
  const declaration = absolute.replace(/\.js$/u, '.d.ts')
  if (kind === 'declaration' && (isRegularFile(declaration) || isRegularFile(absolute))) return
  if (kind === 'runtime' && isRegularFile(absolute)) return
  throw new Error(`unresolved relative import ${specifier} from ${filePath}`)
}

function listDistModules(distDir) {
  /** @type {string[]} */
  const files = []
  const pending = [distDir]
  while (pending.length > 0) {
    const current = pending.pop()
    if (current === undefined) continue
    for (const entry of fs.readdirSync(current, {withFileTypes: true})) {
      const fullPath = path.join(current, entry.name)
      const stats = fs.lstatSync(fullPath)
      if (stats.isSymbolicLink()) continue
      if (stats.isDirectory()) {
        pending.push(fullPath)
        continue
      }
      if (stats.isFile() && (entry.name.endsWith('.d.ts') || entry.name.endsWith('.js'))) {
        files.push(fullPath)
      }
    }
  }
  return files.sort((left, right) => left.localeCompare(right))
}

function isRegularFile(filePath) {
  try {
    return fs.lstatSync(filePath).isFile()
  } catch {
    return false
  }
}

function cleanDist(packageRoot) {
  fs.rmSync(path.join(packageRoot, 'dist'), {recursive: true, force: true})
}

const entry = process.argv[1]
if (entry && path.resolve(entry) === fileURLToPath(import.meta.url)) {
  const packageRoot = process.cwd()
  if (process.argv.includes('--clean')) {
    cleanDist(packageRoot)
  } else {
    const count = rewriteDeclarationSuffixes(path.join(packageRoot, 'dist'))
    console.log(`Rewrote NodeNext suffixes in ${count} dist file(s).`)
  }
}
