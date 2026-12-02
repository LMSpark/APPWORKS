import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import {spawnSync} from 'node:child_process'
import {afterEach, describe, expect, it} from 'vitest'

type CommandResult = Readonly<{status: number | null; stdout: string; stderr: string}>

const repoRoot = process.cwd()
const tempRoots: string[] = []
const baselinePath = 'tools/host-layering-baseline.json'

afterEach(() => {
  for (const root of tempRoots.splice(0)) fs.rmSync(root, {recursive: true, force: true})
})

describe('host layering', () => {
  it.each([
    ['src/services/read.ts', "import '@/views/page'"],
    ['src/platform-adapters/read.ts', "import '../views/page'"],
    ['src/layout/read.ts', "import '/src/views/page'"],
  ] as const)('rejects %s importing views', (importer, source) => {
    const root = createTempRoot()
    writeFile(root, 'src/views/page.ts', 'export const page = true\n')
    writeFile(root, importer, `${source}\n`)

    const result = runArchitectureCheck(root)

    expect(result.status, result.stderr).toBe(1)
    expect(result.stderr).toContain(`${importer}:1`)
    expect(result.stderr).toContain('must not import views')
  })

  it('lets the composition root and views import views', () => {
    const root = createTempRoot()
    writeFile(root, 'src/views/page.ts', 'export const page = true\n')
    writeFile(root, 'src/main.ts', "import '@/views/page'\n")
    writeFile(root, 'src/views/other.ts', "import './page'\n")

    expect(runArchitectureCheck(root).status).toBe(0)
  })

  it('rejects a new platform-adapters import of services and accepts a baselined edge', () => {
    const root = createTempRoot()
    writeFile(root, 'src/services/shared.ts', 'export const shared = true\n')
    writeFile(root, 'src/platform-adapters/read.ts', "import {shared} from '@/services/shared'\nvoid shared\n")

    const rejected = runArchitectureCheck(root)
    expect(rejected.status).toBe(1)
    expect(rejected.stderr).toContain('src/platform-adapters/read.ts:1')
    expect(rejected.stderr).toContain('platform-adapters must not import services')

    writeFile(root, baselinePath, JSON.stringify({adapterToServices: ['src/platform-adapters/read.ts -> src/services/shared']}))
    expect(runArchitectureCheck(root).status).toBe(0)
  })

  it('fails when a baselined edge no longer exists', () => {
    const root = createTempRoot()
    writeFile(root, 'src/platform-adapters/read.ts', 'export const read = true\n')
    writeFile(root, baselinePath, JSON.stringify({adapterToServices: ['src/platform-adapters/read.ts -> src/services/shared']}))

    const result = runArchitectureCheck(root)

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('baseline edge no longer exists, remove it')
  })

  it('ignores test files', () => {
    const root = createTempRoot()
    writeFile(root, 'src/services/shared.ts', 'export const shared = true\n')
    writeFile(root, 'src/platform-adapters/read.test.ts', "import '@/services/shared'\n")

    expect(runArchitectureCheck(root).status).toBe(0)
  })
})

function runArchitectureCheck(root: string): CommandResult {
  const result = spawnSync(process.execPath, ['tools/verify-architecture.mjs', '--root', root], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
  return {status: result.status, stdout: String(result.stdout), stderr: String(result.stderr)}
}

function createTempRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'spark-arch-layering-'))
  tempRoots.push(root)
  return root
}

function writeFile(root: string, relativeFile: string, content: string): void {
  const file = path.join(root, relativeFile)
  fs.mkdirSync(path.dirname(file), {recursive: true})
  fs.writeFileSync(file, content)
}
