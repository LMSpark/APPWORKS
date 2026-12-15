import {expect, it} from 'vitest'
import {describeVuePageBuild} from '../../tools/vite-plugin-vue-page-build'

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
