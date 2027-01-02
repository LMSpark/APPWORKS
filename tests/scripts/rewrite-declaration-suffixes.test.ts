import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {afterEach, describe, expect, it} from 'vitest'
import {rewriteDeclarationSuffixes} from '../../scripts/rewrite-declaration-suffixes.mjs'

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, {recursive: true, force: true})
})

function createDist(): string {
  const root = mkdtempSync(join(tmpdir(), 'spark-decl-suffix-'))
  roots.push(root)
  const dist = join(root, 'dist')
  mkdirSync(join(dist, 'capability'), {recursive: true})
  writeFileSync(join(dist, 'guards.d.ts'), 'export declare const ok: true\n')
  writeFileSync(join(dist, 'guards.js'), 'export const ok = true\n')
  writeFileSync(join(dist, 'capability', 'index.d.ts'), 'export declare const cap: true\n')
  writeFileSync(join(dist, 'capability', 'index.js'), 'export const cap = true\n')
  writeFileSync(join(dist, 'index.d.ts'), [
    "export {ok} from './guards'",
    "export {cap} from './capability'",
    "export {DataSet} from '@spark-appworks/spark-data'",
    '',
  ].join('\n'))
  writeFileSync(join(dist, 'index.js'), [
    "export {ok} from './guards'",
    "export {cap} from './capability'",
    "export {DataSet} from '@spark-appworks/spark-data'",
    '',
  ].join('\n'))
  return dist
}

describe('rewrite-declaration-suffixes', () => {
  it('adds unique NodeNext suffixes and leaves package imports unchanged', () => {
    const dist = createDist()
    expect(rewriteDeclarationSuffixes(dist)).toBe(2)
    expect(readFileSync(join(dist, 'index.d.ts'), 'utf8')).toContain("from './guards.js'")
    expect(readFileSync(join(dist, 'index.d.ts'), 'utf8')).toContain("from './capability/index.js'")
    expect(readFileSync(join(dist, 'index.js'), 'utf8')).toContain("from './guards.js'")
    expect(readFileSync(join(dist, 'index.d.ts'), 'utf8')).toContain("from '@spark-appworks/spark-data'")
    expect(rewriteDeclarationSuffixes(dist)).toBe(0)
  })

  it('fails closed when a relative import is ambiguous or missing', () => {
    const dist = createDist()
    writeFileSync(join(dist, 'capability.d.ts'), 'export declare const shadow: true\n')
    writeFileSync(join(dist, 'capability.js'), 'export const shadow = true\n')
    expect(() => rewriteDeclarationSuffixes(dist)).toThrow('ambiguous relative import ./capability')

    const missing = createDist()
    writeFileSync(join(missing, 'index.d.ts'), "export {missing} from './missing'\n")
    expect(() => rewriteDeclarationSuffixes(missing)).toThrow('unresolved relative import ./missing')
  })
})
