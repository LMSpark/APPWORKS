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

function createRoot(files: Readonly<Record<string, number>>, baseline: Readonly<Record<string, number>>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'file-size-'))
  tempRoots.push(root)
  for (const [relative, lines] of Object.entries(files)) {
    const target = path.join(root, relative)
    fs.mkdirSync(path.dirname(target), {recursive: true})
    fs.writeFileSync(target, 'const a = 1\n'.repeat(lines))
  }
  fs.mkdirSync(path.join(root, 'tools'), {recursive: true})
  fs.writeFileSync(path.join(root, baselinePath), `${JSON.stringify({files: baseline})}\n`)
  return root
}

function run(root: string): CommandResult {
  const result = spawnSync(process.execPath, ['tools/verify-file-size.mjs', '--root', root], {cwd: repoRoot, encoding: 'utf8'})
  return {status: result.status, output: `${result.stdout}${result.stderr}`}
}

describe('verify-file-size', () => {
  it('ignores tests, declarations, dependencies and files outside source roots', () => {
    const root = createRoot({
      'src/ok.ts': 1200,
      'src/big.test.ts': 2000,
      'src/types.d.ts': 2000,
      'packages/demo/src/within.vue': 1100,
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
})
