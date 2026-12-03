import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import {spawnSync} from 'node:child_process'
import {afterEach, describe, expect, it} from 'vitest'

type CommandResult = Readonly<{status: number | null; output: string}>

const repoRoot = process.cwd()
const baselinePath = 'tools/file-size-baseline.json'
const tempRoots: string[] = []

afterEach(() => {
  for (const root of tempRoots.splice(0)) fs.rmSync(root, {recursive: true, force: true})
})

function createRoot(
  files: Readonly<Record<string, number>>,
  baseline: Readonly<Record<string, number>>,
  testBaseline: Readonly<Record<string, number>> = {},
): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'file-size-'))
  tempRoots.push(root)
  for (const [relative, lines] of Object.entries(files)) {
    const target = path.join(root, relative)
    fs.mkdirSync(path.dirname(target), {recursive: true})
    fs.writeFileSync(target, 'const a = 1\n'.repeat(lines))
  }
  fs.mkdirSync(path.join(root, 'tools'), {recursive: true})
  fs.writeFileSync(path.join(root, baselinePath), `${JSON.stringify({files: baseline, testFiles: testBaseline})}\n`)
  return root
}

function run(root: string): CommandResult {
  const result = spawnSync(process.execPath, ['tools/verify-file-size.mjs', '--root', root], {cwd: repoRoot, encoding: 'utf8'})
  return {status: result.status, output: `${result.stdout}${result.stderr}`}
}

describe('verify-file-size', () => {
  it('ignores declarations, dependencies and files outside source roots, and holds tests to the test limit', () => {
    const root = createRoot({
      'src/ok.ts': 1000,
      'src/big.test.ts': 1500,
      'tests/big.test.ts': 1500,
      'src/types.d.ts': 2000,
      'packages/demo/src/within.vue': 900,
      'packages/demo/node_modules/dep/index.ts': 5000,
      'tools/outside.mjs': 5000,
    }, {})

    expect(run(root).status).toBe(0)
  })

  it('rejects a new oversized source file under src or package src', () => {
    const root = createRoot({'src/new.ts': 1300, 'packages/demo/src/large.vue': 1250}, {})
    const result = run(root)

    expect(result.status).toBe(1)
    expect(result.output).toContain('src/new.ts')
    expect(result.output).toContain('packages/demo/src/large.vue')
  })

  it('rejects growth of a baselined file but accepts an equal size', () => {
    expect(run(createRoot({'src/old.ts': 1400}, {'src/old.ts': 1400})).status).toBe(0)

    const grown = run(createRoot({'src/old.ts': 1500}, {'src/old.ts': 1400}))
    expect(grown.status).toBe(1)
    expect(grown.output).toContain('grew from baseline 1400 to 1500')
  })

  it('requires the baseline to be tightened when a file shrinks or disappears', () => {
    const result = run(createRoot({'src/old.ts': 1300}, {'src/old.ts': 1400, 'src/gone.ts': 1300}))

    expect(result.status).toBe(1)
    expect(result.output).toContain('src/old.ts shrank to 1300')
    expect(result.output).toContain('src/gone.ts is no longer oversized')
  })

  it('rejects a new oversized test file under tests or src, but accepts a baselined equal size', () => {
    const rejected = run(createRoot({'tests/new.test.ts': 1501, 'packages/demo/src/tests/big.test.ts': 1600}, {}))

    expect(rejected.status).toBe(1)
    expect(rejected.output).toContain('tests/new.test.ts')
    expect(rejected.output).toContain('packages/demo/src/tests/big.test.ts')
    expect(run(createRoot({'tests/old.test.ts': 1700}, {}, {'tests/old.test.ts': 1700})).status).toBe(0)
  })

  it('rejects growth of a baselined test file and requires tightening when it shrinks', () => {
    const grown = run(createRoot({'tests/old.test.ts': 1800}, {}, {'tests/old.test.ts': 1700}))
    expect(grown.status).toBe(1)
    expect(grown.output).toContain('grew from baseline 1700 to 1800')

    const shrunk = run(createRoot({'tests/old.test.ts': 1600}, {}, {'tests/old.test.ts': 1700, 'tests/gone.test.ts': 1600}))
    expect(shrunk.status).toBe(1)
    expect(shrunk.output).toContain('tests/old.test.ts shrank to 1600')
    expect(shrunk.output).toContain('tests/gone.test.ts is no longer oversized')
  })
})
