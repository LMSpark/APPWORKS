import { realpath, stat } from 'node:fs/promises'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startVitest } from 'vitest/node'

const root = resolve(fileURLToPath(new URL('../', import.meta.url)))
const journalRegression = [
  'packages/spark-data/src/tests/dataset/dataset-save-journal-projection.test.ts',
  'tests/runtime/application/report/report-management-page.create-and-recovery.test.ts',
]

/** Resolve an exact test file and the config that owns it; a filename filter alone can match siblings. */
async function target(path) {
  const file = await realpath(resolve(root, path))
  const local = relative(root, file)
  const segments = local.split(sep)
  if (isAbsolute(local) || segments[0] === '..' || !/\.(test|spec)\.ts$/u.test(file) || !(await stat(file)).isFile()) {
    throw new Error(`Expected a repository test file: ${path}`)
  }
  const project = segments[0] === 'packages' ? resolve(root, segments[0], segments[1]) : root
  return { file, project }
}

/** Require actual passing cases from the requested module, including successful suite hooks. */
async function verifyTarget({ file, project }) {
  const context = await startVitest('test', [file], {
    root: project, config: resolve(project, 'vitest.config.ts'),
    watch: false, allowOnly: false, passWithNoTests: false,
  })
  try {
    const modules = context.state.getTestModules()
    const suite = modules.find(item => relative(item.moduleId, file) === '')
    const cases = suite ? [...suite.children.allTests()] : []
    const passed = cases.filter(test => test.result().state === 'passed').length
    console.log(`[cross-layer] ${relative(root, file)}: ${passed}/${cases.length} passed`)
    return modules.length === 1 && suite?.state() === 'passed' && passed > 0
      && passed === cases.length && context.state.getUnhandledErrors().length === 0
  } finally {
    await context.close()
  }
}

const paths = process.argv.slice(2)
if (paths.length !== 0 && paths.length !== 2) {
  throw new Error('Usage: pnpm run verify:cross-layer [<package-test> <consumer-test>]')
}
const [owner, consumer] = await Promise.all((paths.length ? paths : journalRegression).map(target))
if (owner.project === root || owner.project === consumer.project) {
  throw new Error('Choose an owning package test and a consumer test outside that package')
}
let passed = true
for (const item of [owner, consumer]) {
  if (!await verifyTarget(item)) passed = false
}
if (!passed) process.exitCode = 1
