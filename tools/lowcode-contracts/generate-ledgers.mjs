import { readFile, readdir, writeFile } from 'node:fs/promises'
import { relative, resolve } from 'node:path'
import process from 'node:process'
import { pathShape, scanConsumerPaths } from './consumer-paths.ts'
const APPWORKS_ROOT = resolve(import.meta.dirname, '..', '..')
const LOWCODE_ROOT = resolve(process.env['LOWCODE_JDK17_ROOT'] ?? 'E:\\lowcode-jdk17')
const CHECK_ONLY = process.argv.includes('--check')
const IGNORED_DIRECTORY_NAMES = new Set(['.git', 'dist', 'node_modules', 'target'])

async function walk(root, predicate) {
  const files = []
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = resolve(directory, entry.name)
      if (entry.isDirectory()) {
        if (!IGNORED_DIRECTORY_NAMES.has(entry.name)) await visit(path)
      } else if (predicate(path)) {
        files.push(path)
      }
    }
  }
  await visit(root)
  return files.sort()
}

function slash(path) {
  return path.replaceAll('\\', '/')
}

function lineNumber(source, offset) {
  return source.slice(0, offset).split('\n').length
}

function annotationIsCommented(source, offset) {
  const lineStart = source.lastIndexOf('\n', offset) + 1
  return source.slice(lineStart, offset).trimStart().startsWith('//')
}

function firstQuotedValue(argumentsText) {
  return /["']([^"']*)["']/.exec(argumentsText)?.[1] ?? ''
}

// Spring can bind one handler to several methods. Each is a separate path candidate.
function mappingMethods(annotation, argumentsText) {
  const direct = {
    GetMapping: 'GET',
    PostMapping: 'POST',
    PutMapping: 'PUT',
    DeleteMapping: 'DELETE',
    PatchMapping: 'PATCH',
  }[annotation]
  if (direct !== undefined) return [direct]
  const declaration = /\bmethod\s*=\s*(\{[^}]*\}|[^,]+)/.exec(argumentsText)?.[1] ?? ''
  const methods = new Set(Array.from(declaration.matchAll(/\bRequestMethod\.(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|TRACE)\b/g), match => match[1]))
  return methods.size ? [...methods] : ['ANY']
}

function joinPath(base, child) {
  const parts = [base, child].filter(Boolean).map(value => value.replace(/^\/+|\/+$/g, ''))
  return `/${parts.join('/')}`.replace(/\/{2,}/g, '/')
}

function readClassMapping(source, classOffset) {
  const prefix = source.slice(0, classOffset)
  const matches = [...prefix.matchAll(/@RequestMapping\s*\(([^)]*)\)/g)]
    .filter(match => !annotationIsCommented(prefix, match.index ?? 0))
  return firstQuotedValue(matches.at(-1)?.[1] ?? '')
}

// OpenAPI text blocks can span thousands of characters. Bound each search by
// the next mapping so a declaration without a handler cannot steal its neighbour.
function readHandler(source, mappingEnd, nextMapping) {
  const tail = source.slice(mappingEnd, nextMapping)
  const match = /\bpublic\s+(?:<[^>]+>\s*)?[\w<>, ?\[\].]+\s+(\w+)\s*\(/m.exec(tail)
  return match?.[1] ?? null
}

async function buildLowcodeLedger() {
  const files = await walk(LOWCODE_ROOT, path => path.endsWith('Controller.java'))
  const endpoints = []
  for (const file of files) {
    const source = await readFile(file, 'utf8')
    const classMatch = /\bclass\s+(\w*Controller)\b/.exec(source)
    if (classMatch === null || classMatch.index === undefined) continue
    const controller = classMatch[1]
    const classOffset = classMatch.index
    const basePath = readClassMapping(source, classOffset)
    const mappings = [...source.matchAll(/@(GetMapping|PostMapping|PutMapping|DeleteMapping|PatchMapping|RequestMapping)\s*(?:\(([^)]*)\))?/g)]
      .filter(match => match.index >= classOffset && !annotationIsCommented(source, match.index))
    for (const [index, match] of mappings.entries()) {
      const offset = match.index ?? 0
      const handler = readHandler(source, offset + match[0].length, mappings[index + 1]?.index)
      if (handler === null) continue
      const annotation = match[1]
      const argumentsText = match[2] ?? ''
      const mapping = {
        path: joinPath(basePath, firstQuotedValue(argumentsText)),
        controller,
        handler,
        sourceFile: slash(relative(LOWCODE_ROOT, file)),
        sourceLine: lineNumber(source, offset),
        evidence: match[0].replace(/\s+/g, ' ').trim(),
        confidence: 'source-characterized',
      }
      for (const method of mappingMethods(annotation, argumentsText)) endpoints.push({ method, ...mapping })
    }
  }
  endpoints.sort((left, right) => left.path.localeCompare(right.path) || left.method.localeCompare(right.method))
  return {
    schemaVersion: 1,
    source: 'lowcode-jdk17-controller-source',
    generationMode: 'read-only-static-characterization',
    limitations: [
      'Records Spring mapping annotations from source; runtime gateway rewrites and Nacos routing are not inferred.',
      'Explicit RequestMethod values are indexed separately. ANY means no method was resolved from the annotation.',
      'Authentication, transaction, database and response semantics require linked source or behavior fixtures.',
    ],
    endpointCount: endpoints.length,
    endpoints,
  }
}

async function buildConsumerLedger(lowcodeLedger) {
  const roots = ['src', 'packages', 'scripts', 'tools']
  const files = []
  for (const root of roots) {
    files.push(...await walk(resolve(APPWORKS_ROOT, root), path =>
      /\.(?:[cm]?[jt]s|[jt]sx|vue)$/.test(path) && !/\.d\.[cm]?ts$/.test(path)))
  }
  const consumers = []
  for (const file of files.sort()) {
    const source = await readFile(file, 'utf8')
    consumers.push(...scanConsumerPaths(slash(relative(APPWORKS_ROOT, file)), source))
  }
  consumers.sort((left, right) => left.sourceFile.localeCompare(right.sourceFile) || left.sourceLine - right.sourceLine)
  const sourcePaths = new Set(lowcodeLedger.endpoints.map(endpoint => endpoint.path.toLowerCase()))
  const directUnmatched = consumers.filter(consumer => !sourcePaths.has(consumer.expression.toLowerCase())).length
  const shapes = new Map()
  for (const endpoint of lowcodeLedger.endpoints) {
    const key = pathShape(endpoint.path)
    if (!shapes.has(key)) shapes.set(key, [])
    shapes.get(key).push(endpoint.method)
  }
  const production = consumers.filter(row => row.scope === 'package' || row.scope === 'app-composition')
  for (const row of production) {
    for (const site of [row, ...(row.dispatches ?? [])]) {
      const methods = shapes.get(pathShape(site.expression)) ?? []
      site.pathCandidateCount = methods.length
      if (row.method) site.methodCandidateCount = methods.filter(method => method === row.method).length
    }
  }
  return {
    schemaVersion: 2,
    source: 'appworks-static-http-path-scan',
    generationMode: 'read-only-static-characterization',
    limitations: [
      'Only /api/ literals and templates in scripts under src, packages, scripts and tools are indexed. Typed callers may share one adapter.',
      'directUnmatchedCount compares literal paths ignoring case across all scopes, including tests. It does not measure missing services.',
      'pathCandidateCount compares case-sensitive shapes with whole parameter segments only, methodCandidateCount further requires an explicit literal method on the same request object.',
      'dispatches are observed literal arguments to private methods, not all possible runtime values. No entry proves a request or permission.',
    ],
    consumerCount: consumers.length,
    directUnmatchedCount: directUnmatched,
    productionConsumerCount: production.length,
    consumers,
  }
}

async function emit(name, value) {
  const target = resolve(APPWORKS_ROOT, 'backend-api-contracts', name)
  const next = `${JSON.stringify(value, null, 2)}\n`
  if (CHECK_ONLY) {
    const current = await readFile(target, 'utf8').catch(() => '')
    if (current !== next) throw new Error(`${name} is stale; run pnpm run generate:lowcode-contracts`)
    return
  }
  await writeFile(target, next, 'utf8')
}

const lowcodeLedger = await buildLowcodeLedger()
const consumerLedger = await buildConsumerLedger(lowcodeLedger)
await emit('lowcode-endpoint-ledger.json', lowcodeLedger)
await emit('appworks-consumer-ledger.json', consumerLedger)
console.log(`lowcode contracts: ${lowcodeLedger.endpointCount} endpoints, ${consumerLedger.consumerCount} consumers`)
