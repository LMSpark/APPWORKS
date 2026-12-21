/**
 * @module @spark-appworks/spark-ai:tests/class-model/component-member-sources
 * 职责：以同一份声明验证组件指南如何区分重复路径和独立来源。
 * 边界：只读生成的临时分片，不通过运行实例补写成员。
 * AI用途：排查多层组合、显式选取和回调重复时核对实际指南。
 */
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {expect, it} from 'vitest'
import {buildDtsClassModelBundle} from '../../class-model/class-model/bundle/build-dts-class-model-bundle'
import {createDtsBundleClassModelKnowledgeProvider} from '../../class-model/knowledge'

it('distinguishes repeated projections from independent declarations and preserves selected members', async () => {
  const root = mkdtempSync(join(tmpdir(), 'component-sources-'))
  try {
    const base = join(root, 'class-model-emit/packages/spark-component/src/components')
    const dir = join(base, 'fields/data-components')
    mkdirSync(dir, {recursive:true})
    const shared = join(base, 'shared.d.ts')
    const file = join(dir, 'FieldText.props.d.ts')
    writeFileSync(shared, `
      export type Binding = {
        /** 本次调用的唯一视图 */
        dataViewKey: string
        onChange?: (value: string) => void
        /** @internal 运行注入 */
        dataSource?: string
      }
      export type Options = { title?: string; privateSetting?: string }
      export type A = { same: string; override: string }
      export type B = { same: string; override: string }
      export type Middle = Binding & A
      export type Derived = Middle & B
    `)
    writeFileSync(file, `
      import type {Binding, Derived, Options} from '../../shared'
      export type RTextProps = Derived & Binding & Pick<Options, 'title'> & {
        /** 显式决定 */
        override: string
      }
    `)
    const {manifestPath} = buildDtsClassModelBundle({repoRoot:root, rootFiles:[shared, file], outputDir:join(root, 'bundle')})
    const kind = 'RTextProps'
    const provider = createDtsBundleClassModelKnowledgeProvider({
      rootClassName:kind, dtsClassModelManifestUrl:pathToFileURL(manifestPath).href,
      fetchJson:async url => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')),
    })
    const field = (attributeName: string) => provider.attributeGuide({kind, attributeName})
    await expect(field('dataViewKey')).resolves.toContain('本次调用的唯一视图')
    await expect(field('title')).resolves.toContain('title')
    await expect(field('override')).resolves.toContain('显式决定')
    for (const name of ['same', 'privateSetting', 'dataSource', 'onChange']) {
      await expect(field(name)).rejects.toThrow('attribute not found')
    }
    await expect(provider.methodGuide({kind, methodName:'onChange'})).resolves.toContain('onChange')
    await expect(provider.query({componentType:'r-text', keyword:'dataViewKey', includeMembers:true}))
      .resolves.toMatchObject({models:[{kind, attributes:expect.arrayContaining([expect.objectContaining({name:'dataViewKey'})])}]})
  } finally {
    rmSync(root, {recursive:true, force:true})
  }
})
