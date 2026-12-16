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
      server: {middlewareMode: true, watch: null},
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
      expect(await load()).toContain("registry.register('app-card', appCard)")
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
      server: {middlewareMode: true, watch: null},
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
      ['src/views-other/Neighbor.vue', '<template><main>neighbor</main></template>'],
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
      server: { middlewareMode: true, watch: null },
      plugins: [sparkComponentsPlugin(options)],
    })

    try {
      const resolved = await server.pluginContainer.resolveId('virtual:spark-components')
      if (resolved === null) throw new Error('SPARK component virtual module was not resolved')
      const moduleCode = await server.pluginContainer.load(resolved.id)
      if (typeof moduleCode !== 'string') throw new Error('SPARK component virtual module did not load')

      expect(moduleCode).toContain("const smallPage = () => import('./src/views/SmallPage.vue')")
      expect(moduleCode).toContain("const nestedPage = () => import('./src/views/nested/NestedPage.vue')")
      expect(moduleCode).toContain("const dataSpaceParametersEditor = () => import('./src/views/features/data-platform/data-set-management/design/parameters/DataSpaceParametersEditor.vue')")
      expect(moduleCode).toContain("import pageRenderer from './src/views/PageRenderer.vue'")
      expect(moduleCode).toContain("import neighbor from './src/views-other/Neighbor.vue'")
      expect(moduleCode).toContain("import defaultWidget from './src/components/DefaultWidget.vue'")
      expect(moduleCode).toContain("const chartDemo = () => import('./src/components/ChartDemo.vue')")
      expect(moduleCode).toContain("const largeWidget = () => import('./src/components/LargeWidget.vue')")
      expect(moduleCode).not.toContain('Excluded.test.vue')
      expect(moduleCode).toContain("registry.has('small-page')")
      expect(moduleCode).toContain("registry.register('small-page', defineAsyncComponent(smallPage))")
      expect(moduleCode).not.toContain('data-space-design-graph')
      expect(moduleCode).toContain("registry.register('data-space-parameters-editor', defineAsyncComponent(dataSpaceParametersEditor))")
      expect(moduleCode).toContain("registry.register('page-renderer', pageRenderer)")
    } finally {
      await server.close()
    }

    const defaultServer = await createServer({
      configFile: false,
      root,
      logLevel: 'silent',
      server: { middlewareMode: true, watch: null },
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
      expect(moduleCode).toContain("import smallPage from './src/views/SmallPage.vue'")
    } finally {
      await defaultServer.close()
    }
  })
})
