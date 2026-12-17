import {expect, it} from 'vitest'
import {describeVuePageBuild, verifyVuePageOutput} from '../../tools/vite-plugin-vue-page-build'
import {mkdirSync, mkdtempSync, rmSync, rmdirSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const source = 'src/views/app/Example.vue'
const registry = {protocol: 'spark-appworks.vue-pages', schemaVersion: 1,
  pages: ['/first', '/second'].map(path => ({path, scope: 'app', source, title: path}))}
const page = {fileName: 'js/page.js', content: 'compiled', modules: [source]}
const shared = {fileName: 'js/common.js', content: 'dependency'}

it('keeps separate routes on a shared page and fingerprints emitted dependencies', () => {
  const build = describeVuePageBuild(registry, [page, shared])
  expect(build.pages).toEqual(registry.pages.map(({path, scope}) => ({path, scope, source, fileName: page.fileName})))
  expect(describeVuePageBuild(registry, [shared, page])).toEqual(build)
  for (const fileName of [shared.fileName, 'css/page.css', 'assets/background.worker.js']) {
    const before = describeVuePageBuild(registry, [page, {fileName, content: 'old'}])
    const after = describeVuePageBuild(registry, [page, {fileName, content: 'new'}])
    expect(after.buildSha256).not.toBe(before.buildSha256)
  }
})

it('rejects missing and ambiguous source chunks even when the same basename exists', () => {
  const wrong = {...page, modules: ['src/views/other/Example.vue']}
  expect(() => describeVuePageBuild(registry, [wrong])).toThrow('未进入构建')
  expect(() => describeVuePageBuild(registry, [page, {...page, fileName: 'js/second.js'}])).toThrow('重复打包')
})

it('refuses a build proof for two sources sharing one runtime route', () => {
  const other = 'src/views/platform/Other.vue'
  const pages = [...registry.pages, {path: '/FIRST', title: 'Other', scope: 'platform', source: other}]
  const files = [page, {...shared, modules: [other]}]
  expect(() => describeVuePageBuild({...registry, pages}, files)).toThrow('duplicated page path')
})

const media = ['fonts/page.woff', 'images/page.svg', 'assets/module.wasm']

it.each(['index.html', 'js/page.js', 'js/task.worker.js', 'style.css', ...media,
  'fonts/old.ttf', 'vue-page-build.json', 'js/old.js'])(
  'checks written bytes, missing and extra files against the original bundle (%s)', name => {
    const dir = mkdtempSync(join(tmpdir(), 'appworks-route-'))
    const files = [page, ...media.map(fileName => ({fileName, content: 'asset'})),
      {fileName: 'index.html', content: '<script src="js/page.js"></script>'},
      {fileName: 'js/task.worker.js', content: 'worker'}, {fileName: 'style.css', content: '.page{}'}]
    const expected = describeVuePageBuild(registry, files)
    const output = [...files, {fileName: 'vue-page-build.json', content: JSON.stringify(expected)}]
    const folders = ['js', 'fonts', 'images', 'assets']
    for (const folder of folders) mkdirSync(join(dir, folder))
    try {
      for (const file of output) writeFileSync(join(dir, file.fileName), file.content)
      verifyVuePageOutput(dir, expected)
      writeFileSync(join(dir, name), 'previous release')
      expect(() => verifyVuePageOutput(dir, expected)).toThrow(name)
      rmSync(join(dir, name))
      if (output.some(file => file.fileName === name)) expect(() => verifyVuePageOutput(dir, expected)).toThrow(name)
    } finally {
      for (const file of [...output, {fileName: name}]) rmSync(join(dir, file.fileName), {force: true})
      for (const folder of folders) rmdirSync(join(dir, folder))
      rmdirSync(dir)
    }
  })
