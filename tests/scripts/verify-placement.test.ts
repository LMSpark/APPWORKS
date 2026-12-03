import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import {spawnSync} from 'node:child_process'
import {afterEach, describe, expect, it} from 'vitest'

type CommandResult = Readonly<{status: number | null; output: string}>
type RatchetBaseline = Partial<Record<'directoryDepth' | 'directoryFiles' | 'viewsApiImports' | 'packageTestLocation', Readonly<Record<string, number>>>>

const repoRoot = process.cwd()
const baselinePath = 'tools/placement-baseline.json'
const tempRoots: string[] = []

afterEach(() => {
  for (const root of tempRoots.splice(0)) fs.rmSync(root, {recursive: true, force: true})
})

function createRoot(files: Readonly<Record<string, string>>, baseline: RatchetBaseline = {}): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'placement-'))
  tempRoots.push(root)
  for (const [relative, content] of Object.entries(files)) {
    const target = path.join(root, relative)
    fs.mkdirSync(path.dirname(target), {recursive: true})
    fs.writeFileSync(target, content)
  }
  fs.mkdirSync(path.join(root, 'tools'), {recursive: true})
  fs.writeFileSync(path.join(root, baselinePath), `${JSON.stringify({rules: baseline})}\n`)
  return root
}

function run(root: string, extra: readonly string[] = []): CommandResult {
  const result = spawnSync(process.execPath, ['tools/verify-placement.mjs', '--root', root, ...extra], {cwd: repoRoot, encoding: 'utf8'})
  return {status: result.status, output: `${result.stdout}${result.stderr}`}
}

function manyFiles(directory: string, count: number): Record<string, string> {
  return Object.fromEntries(Array.from({length: count}, (_, index) => [`${directory}/file-${index}.ts`, 'export const a = 1\n']))
}

describe('verify-placement', () => {
  it('rejects a non kebab-case views root but accepts registered legacy roots', () => {
    const accepted = createRoot({
      'src/views/DataBaseManage/index.vue': '<template><div /></template>\n',
      'src/views/FileDataManager/index.vue': '<template><div /></template>\n',
      'src/views/features/a.ts': 'export const a = 1\n',
    })
    expect(run(accepted).status).toBe(0)

    const rejected = createRoot({'src/views/NewDomain/index.vue': '<template><div /></template>\n'})
    const result = run(rejected)
    expect(result.status).toBe(1)
    expect(result.output).toContain('src/views/NewDomain')
  })

  it('rejects src/services importing src/views through alias and relative paths', () => {
    const root = createRoot({
      'src/services/a.ts': "import {x} from '@/views/features/x'\nexport const a = x\n",
      'src/services/nested/b.ts': "import {y} from '../../views/features/y'\nexport const b = y\n",
      'src/views/features/x.ts': 'export const x = 1\n',
      'src/views/features/y.ts': 'export const y = 1\n',
    })
    const result = run(root)

    expect(result.status).toBe(1)
    expect(result.output).toContain('src/services/a.ts:1')
    expect(result.output).toContain('src/services/nested/b.ts:1')
  })

  it('allows src/services importing platform-adapters', () => {
    const root = createRoot({
      'src/services/a.ts': "import {x} from '@/platform-adapters/api/x'\nexport const a = x\n",
      'src/platform-adapters/api/x.ts': 'export const x = 1\n',
    })

    expect(run(root).status).toBe(0)
  })

  it('keeps the smart-bid domain layer free of platform-adapters and foreign views', () => {
    const domain = 'src/views/features/application/smart-bid/domain'
    const clean = createRoot({
      [`${domain}/a.ts`]: "import {b} from './b'\nimport {s} from '@/services/ai/s'\nexport const a = b + s\n",
      [`${domain}/b.ts`]: 'export const b = 1\n',
      'src/services/ai/s.ts': 'export const s = 1\n',
    })
    expect(run(clean).status).toBe(0)

    const dirty = createRoot({
      [`${domain}/a.ts`]: "import {x} from '@/platform-adapters/resources/x'\nimport {p} from '../page/p'\nexport const a = x + p\n",
      'src/platform-adapters/resources/x.ts': 'export const x = 1\n',
      'src/views/features/application/smart-bid/page/p.ts': 'export const p = 1\n',
    })
    const result = run(dirty)
    expect(result.status).toBe(1)
    expect(result.output).toContain(`${domain}/a.ts:1 ${domain} must not import src/platform-adapters`)
    expect(result.output).toContain(`${domain}/a.ts:2 ${domain} must not import views outside the domain layer`)
  })

  it('rejects recreating the retired src/services/smart-bid directory', () => {
    const result = run(createRoot({'src/services/smart-bid/a.ts': 'export const a = 1\n'}))

    expect(result.status).toBe(1)
    expect(result.output).toContain('src/services/smart-bid')
    expect(result.output).toContain('do not recreate')
  })

  it('rejects new views imports of platform-adapters/api and accepts baselined ones', () => {
    const files = {
      'src/views/features/page.vue': "<script setup lang=\"ts\">\nimport {x} from '@/platform-adapters/api/x'\nconsole.info(x)\n</script>\n",
      'src/platform-adapters/api/x.ts': 'export const x = 1\n',
    }
    const rejected = run(createRoot(files))
    expect(rejected.status).toBe(1)
    expect(rejected.output).toContain('src/views/features/page.vue')

    expect(run(createRoot(files, {viewsApiImports: {'src/views/features/page.vue': 1}})).status).toBe(0)
  })

  it('rejects too deep directories and oversized flat directories unless baselined', () => {
    const files = {
      'src/a/b/c/d/e/f/g/h/i/deep.ts': 'export const a = 1\n',
      ...manyFiles('packages/demo/src/flat', 21),
    }
    const rejected = run(createRoot(files))
    expect(rejected.status).toBe(1)
    expect(rejected.output).toContain('src/a/b/c/d/e/f/g/h/i')
    expect(rejected.output).toContain('packages/demo/src/flat')

    const accepted = createRoot(files, {
      directoryDepth: {'src/a/b/c/d/e/f/g/h/i': 9},
      directoryFiles: {'packages/demo/src/flat': 21},
    })
    expect(run(accepted).status).toBe(0)
  })

  it('rejects package tests outside src/tests', () => {
    const files = {
      'packages/demo/src/tests/ok.test.ts': 'export {}\n',
      'packages/demo/tests/old.test.ts': 'export {}\n',
      'packages/demo/src/feature/near.test.ts': 'export {}\n',
    }
    const result = run(createRoot(files))

    expect(result.status).toBe(1)
    expect(result.output).toContain('packages/demo/tests/old.test.ts')
    expect(result.output).toContain('packages/demo/src/feature/near.test.ts')
    expect(result.output).not.toContain('packages/demo/src/tests/ok.test.ts')
  })

  it('requires the baseline to be tightened when debt shrinks or disappears', () => {
    const root = createRoot(manyFiles('packages/demo/src/flat', 22), {
      directoryFiles: {'packages/demo/src/flat': 25, 'packages/demo/src/gone': 30},
    })
    const result = run(root)

    expect(result.status).toBe(1)
    expect(result.output).toContain('packages/demo/src/flat shrank to 22')
    expect(result.output).toContain('packages/demo/src/gone is resolved or gone')
  })

  it('refuses to grow the baseline with --update', () => {
    const root = createRoot(manyFiles('packages/demo/src/flat', 22))
    const result = run(root, ['--update'])

    expect(result.status).not.toBe(0)
    expect(result.output).toContain('--update can only tighten the baseline')
  })
})
