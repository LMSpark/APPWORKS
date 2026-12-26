import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'

import { APPWORKS_ASYNC_COMPONENT_PATHS } from '../../../tools/appworks-component-loading'
import { sparkComponentsPlugin } from '../../../tools/vite-plugin-spark-components'

const temporaryRoots: string[] = []

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

describe('SPARK component loading strategy', () => {
  it.each(['empty', 'excluded'])('keeps %s scans closed until a public component appears', async mode => {
    const root = await mkdtemp(join(tmpdir(), 'spark-components-loading-'))
    temporaryRoots.push(root)
    const directory = join(root, 'src', 'components', 'nested')
    await mkdir(directory, {recursive: true})
    const source = '<template><div /></template>'
    if (mode === 'excluded') await writeFile(join(directory, 'App.vue'), source)
    const server = await createServer({
      configFile: false, root, logLevel: 'silent',
      server: {middlewareMode: true, ws: false, watch: null},
      plugins: [sparkComponentsPlugin({})],
    })
    try {
      const load = async (suffix = '') => {
        const resolved = await server.pluginContainer.resolveId(`virtual:spark-components${suffix}`)
        if (!resolved) throw new Error('missing virtual module')
        return server.pluginContainer.load(resolved.id)
      }
      expect(await load()).toContain('total: 0')
      expect(await load('.d.ts')).toContain('type ComponentName = never\n')
      await writeFile(join(directory, 'AppCard.vue'), source)
      expect(await load()).toContain("registry.register('app-card', component_app_card)")
      expect(await load('.d.ts')).toContain("type ComponentName = 'app-card'\n")
      await rm(join(directory, 'AppCard.vue'))
      expect(await load()).toContain('total: 0')
      expect(await load('.d.ts')).toContain('type ComponentName = never\n')
    } finally {
      await server.close()
    }
  })

  it('deduplicates overlapping scans and rejects competing sources before emitting code or types', async () => {
    const root = await mkdtemp(join(tmpdir(), 'spark-components-loading-'))
    temporaryRoots.push(root)
    await mkdir(join(root, 'src', 'other'), {recursive: true})
    await mkdir(join(root, 'src', 'excluded'))
    const source = '<template><div /></template>'
    await writeFile(join(root, 'src', 'OrderCard.vue'), source)
    await writeFile(join(root, 'src', 'excluded', 'order-card.vue'), source)
    const server = await createServer({
      configFile: false, root, logLevel: 'silent',
      server: {middlewareMode: true, ws: false, watch: null},
      plugins: [sparkComponentsPlugin({
        patterns: ['./src/**/*.vue', 'src/*.vue'],
        exclude: ['**/excluded/**'],
      })],
    })
    try {
      const load = async (name: string) => {
        const resolved = await server.pluginContainer.resolveId(name)
        if (!resolved) throw new Error(name)
        return server.pluginContainer.load(resolved.id)
      }
      const id = 'virtual:spark-components'
      const code = await load(id)
      if (typeof code !== 'string') throw new Error(id)
      expect(code.match(/registry\.register\('order-card'/gu)).toHaveLength(1)
      expect(code).toContain('total: 1')
      expect(code).not.toContain('excluded')
      expect(await load(`${id}.d.ts`)).toContain("type ComponentName = 'order-card'\n")
      expect(await load(`${id}.d.ts`)).toContain('ReadonlyMap<string, ComponentDefinition>')
      await writeFile(join(root, 'src', 'other', 'order_card.vue'), source)
      for (const module of [`${id}.d.ts`, id]) {
        await expect(load(module)).rejects.toThrow(/order-card.*src\/OrderCard\.vue.*src\/other\/order_card\.vue/u)
      }
      await rm(join(root, 'src', 'other', 'order_card.vue'))
      expect(await load(id)).toContain('total: 1')
    } finally {
      await server.close()
    }
  })

  it.each([
    { label: 'configured view prefix', asyncPathPrefixes: [...APPWORKS_ASYNC_COMPONENT_PATHS] },
    { label: 'normalized view prefix', asyncPathPrefixes: ['./src\\views\\'] },
  ])('loads view pages on demand with $label', async ({ asyncPathPrefixes }) => {
    const root = await mkdtemp(join(tmpdir(), 'spark-components-loading-'))
    temporaryRoots.push(root)
    const fixtures: Array<readonly [string, string]> = [
      ['src/views/SmallPage.vue', '<template><main>small</main></template>'],
      ['src/views/nested/NestedPage.vue', '<template><main>nested</main></template>'],
      ['src/views/features/data-platform/data-set-management/design/parameters/DataSpaceParametersEditor.vue', '<template><main>parameters</main></template>'],
      ['src/views/PageRenderer.vue', '<template><main>core</main></template>'],
      ['src/views-other/Neighbor.vue', '<template><main>component_neighbor</main></template>'],
      ['src/components/DefaultWidget.vue', '<template><main>default</main></template>'],
      ['src/components/ChartDemo.vue', '<template><main>async by name</main></template>'],
      ['src/components/LargeWidget.vue', `<template>${'x'.repeat(60 * 1024)}</template>`],
      ['src/views/Excluded.test.vue', '<template><main>excluded</main></template>'],
    ]

    for (const [file, content] of fixtures) {
      const absolutePath = join(root, file)
      await mkdir(join(absolutePath, '..'), { recursive: true })
      await writeFile(absolutePath, content)
    }

    const options = {
      patterns: ['./src/**/*.vue'],
      syncComponents: ['PageRenderer'],
      asyncComponents: ['*Demo'],
      asyncPathPrefixes,
      sizeThreshold: 50,
      exclude: ['**/*.test.vue'],
    }
    const server = await createServer({
      configFile: false,
      root,
      logLevel: 'silent',
      server: { middlewareMode: true, ws: false, watch: null },
      plugins: [sparkComponentsPlugin(options)],
    })

    try {
      const resolved = await server.pluginContainer.resolveId('virtual:spark-components')
      if (resolved === null) throw new Error('SPARK component virtual module was not resolved')
      const moduleCode = await server.pluginContainer.load(resolved.id)
      if (typeof moduleCode !== 'string') throw new Error('SPARK component virtual module did not load')

      expect(moduleCode).toContain("const component_small_page = () => import('./src/views/SmallPage.vue')")
      expect(moduleCode).toContain("const component_nested_page = () => import('./src/views/nested/NestedPage.vue')")
      expect(moduleCode).toContain("const component_data_space_parameters_editor = () => import('./src/views/features/data-platform/data-set-management/design/parameters/DataSpaceParametersEditor.vue')")
      expect(moduleCode).toContain("import component_page_renderer from './src/views/PageRenderer.vue'")
      expect(moduleCode).toContain("import component_neighbor from './src/views-other/Neighbor.vue'")
      expect(moduleCode).toContain("import component_default_widget from './src/components/DefaultWidget.vue'")
      expect(moduleCode).toContain("const component_chart_demo = () => import('./src/components/ChartDemo.vue')")
      expect(moduleCode).toContain("const component_large_widget = () => import('./src/components/LargeWidget.vue')")
      expect(moduleCode).not.toContain('Excluded.test.vue')
      expect(moduleCode).toContain("registry.has('small-page')")
      expect(moduleCode).toContain("registry.register('small-page', defineAsyncComponent(component_small_page))")
      expect(moduleCode).not.toContain('data-space-design-graph')
      expect(moduleCode).toContain("registry.register('data-space-parameters-editor', defineAsyncComponent(component_data_space_parameters_editor))")
      expect(moduleCode).toContain("registry.register('page-renderer', component_page_renderer)")
    } finally {
      await server.close()
    }

    const defaultServer = await createServer({
      configFile: false,
      root,
      logLevel: 'silent',
      server: { middlewareMode: true, ws: false, watch: null },
      plugins: [sparkComponentsPlugin({
        patterns: ['./src/**/*.vue'],
        syncComponents: ['PageRenderer'],
        asyncComponents: ['*Demo'],
        sizeThreshold: 50,
        exclude: ['**/*.test.vue'],
      })],
    })

    try {
      const resolved = await defaultServer.pluginContainer.resolveId('virtual:spark-components')
      if (resolved === null) throw new Error('SPARK component virtual module was not resolved')
      const moduleCode = await defaultServer.pluginContainer.load(resolved.id)
      if (typeof moduleCode !== 'string') throw new Error('SPARK component virtual module did not load')
      expect(moduleCode).toContain("import component_small_page from './src/views/SmallPage.vue'")
    } finally {
      await defaultServer.close()
    }
  })

  it('loads distinct public names even when local bindings collide with helpers or reserved words', async () => {
    const root = await mkdtemp(join(tmpdir(), 'spark-components-loading-'))
    temporaryRoots.push(root)
    const directory = join(root, 'src')
    await mkdir(directory)
    const names = ['Order2', 'Order-2', 'Registry', 'Class', '3D', 'DefineAsyncComponent', 'RegisterComponents', "O'Brien"]
    for (const name of names) await writeFile(join(directory, `${name}.vue`), `export default ${JSON.stringify(name)}`)
    await writeFile(join(root, 'registry.js'), `
      const entries = new Map()
      const registry = {has: key => entries.has(key), register: (key, value) => entries.set(key, value), getAll: () => entries}
      export const Spark = {getRegistry: app => app ? app.registry : registry}
    `)
    await writeFile(join(root, 'vue.js'), 'export const defineAsyncComponent = load => load')
    const server = await createServer({
      configFile: false, root, logLevel: 'silent', server: {middlewareMode: true, ws: false, watch: null},
      resolve: {alias: {'@spark-appworks/spark-component': join(root, 'registry.js'), vue: join(root, 'vue.js')}},
      plugins: [sparkComponentsPlugin({patterns: ['src/**/*.vue'], asyncComponents: ['Order-2']})],
    })
    try {
      const module = await server.ssrLoadModule('virtual:spark-components')
      const stats = module['registerComponents']()
      expect(stats).toMatchObject({total: 8, sync: 7, async: 1})
      expect(stats.components.get("o'brien")).toBe("O'Brien")
      const types = await server.pluginContainer.resolveId('virtual:spark-components.d.ts')
      if (!types) throw new Error('Component types not resolved')
      expect(await server.pluginContainer.load(types.id)).toContain("'o\\'brien'")
      expect(stats.components.get('order2')).toBe('Order2')
      expect((await stats.components.get('order-2')()).default).toBe('Order-2')
      expect(stats.components.get('registry')).toBe('Registry')
      expect(stats.components.get('class')).toBe('Class')
      expect(stats.components.get('3d')).toBe('3D')
      expect(stats.components.get('define-async-component')).toBe('DefineAsyncComponent')
      expect(stats.components.get('register-components')).toBe('RegisterComponents')
      const entries = new Map([['order2','selected']])
      const registry = {has:(key:string)=>entries.has(key), register:(key:string,value:string)=>entries.set(key,value), getAll:()=>entries}
      const local = module['registerComponents']({registry})
      expect(local.components).toBe(entries)
      expect(local.components.get('order2')).toBe('selected')
      expect((await local.components.get('order-2')()).default).toBe('Order-2')
      expect(stats.components.get('order2')).toBe('Order2')
    } finally {
      await server.close()
    }
  })
})
