import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {dirname, join} from 'node:path'
import {expect, it} from 'vitest'
import {createDtsBundleClassModelKnowledgeProvider} from '@spark-appworks/spark-ai/class-model'
import {buildDtsClassModelBundle} from '../../../packages/spark-ai/src/class-model/class-model/bundle/build-dts-class-model-bundle'
import {readClassModelOptions} from '@/views/app/workflow-designs/workflow-design-class-model'

it('shows the same public members in the workflow panel and AI for a component and its option model', async () => {
  const kind = 'RMentionProps'
  const provider = createDtsBundleClassModelKnowledgeProvider({
    dtsClassModelManifestUrl:pathToFileURL('generated/dts-class-model/manifest.json').href,
    rootClassName:kind,
    fetchJson:async url => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')),
  })
  const panel = async () => readClassModelOptions(await provider.query({includeMembers:true}))
  const first = await panel()
  const mention = first.find(item => item.kind === kind)
  const option = first.find(item => item.kind === 'RMentionOption')
  expect(mention?.attributes.map(item => item.name)).toContain('permissionDeniedMode')
  expect(mention?.methods.map(item => item.name)).toContain('onChange')
  expect(mention?.attributes.map(item => item.name)).not.toContain('options')
  expect(option?.attributes.map(item => item.name)).not.toContain('persistedValue')
  for (const model of [mention, option]) {
    if (!model) throw new Error('Missing workflow model')
    const ai = await provider.query({kind:model.kind, includeMembers:true})
    expect(readClassModelOptions(ai)).toEqual([model])
  }
  await expect(panel()).resolves.toEqual(first)
  await provider.refresh()
  await expect(provider.query({keyword:'permissionDeniedMode', includeMembers:false}))
    .resolves.toMatchObject({models:[{kind}]})
  await expect(provider.query({keyword:'persistedValue', includeMembers:true})).resolves.toMatchObject({models:[]})
})

it('withholds a mismatched component from both the workflow panel and AI until refresh', async () => {
  const root = mkdtempSync(join(tmpdir(), 'component-guide-'))
  try {
    const source = join(root, 'class-model-emit/packages/spark-component/src/components/fields/data-components/FieldText.props.d.ts')
    mkdirSync(dirname(source), {recursive:true})
    writeFileSync(source, 'export type RTextProps = { field?: string; replace(text: string): void }')
    const outputDir = join(root, 'output')
    const {manifest} = buildDtsClassModelBundle({repoRoot:root, rootFiles:[source], outputDir})
    const index = manifest.componentIndex
    const entry = index?.entries['RTextProps']
    if (!index || !entry) throw new Error('Missing component')
    const stale = {...index, byName:{Old:['RTextProps']},
      entries:{RTextProps:{...entry, component:{...entry.component, name:'Old'}}}}
    const url = 'https://example.test/v2/manifest.json?release=2'
    let current: typeof index = stale
    const provider = createDtsBundleClassModelKnowledgeProvider({
      dtsClassModelManifestUrl:url, rootClassName:'RTextProps',
      fetchJson:async request => {
        if (request === url) return {...manifest, componentIndex:current}
        expect(request).toBe(new URL(entry.file, url).href)
        return JSON.parse(readFileSync(join(outputDir, entry.file), 'utf8'))
      },
    })
    const panel = async () => readClassModelOptions(await provider.query({includeMembers:true}))
    const guide = () => provider.methodGuide({kind:'RTextProps', methodName:'replace'})
    await expect(panel()).rejects.toThrow(/component profile/i)
    await expect(guide()).rejects.toThrow(/component profile/i)
    current = index
    await provider.refresh()
    await expect(panel()).resolves.toMatchObject([{kind:'RTextProps', methods:[{name:'replace'}]}])
    await expect(guide()).resolves.toContain('replace')
  } finally {
    rmSync(root, {recursive:true, force:true})
  }
})

it.each([
  ['RTableProps', ['dataViewKey', 'showDataViewMeta', 'onRowClick']],
  ['RFormProps', ['dataViewKey', 'dataMember', 'showDataViewMeta']],
  ['RTreeSelectProps', ['field', 'optionDataViewKey', 'checkStrictly']],
  ['RNumberProps', ['field', 'label', 'readonly']],
  ['RTextareaProps', ['field', 'label', 'rows']],
  ['RColumnGroupProps', ['title']],
  ['RFilterExpressionProps', ['title', 'allowedOperators']],
  ['RGraphProps', ['dataViewKey']],
  ['RTextProps', ['filterOp']],
] as const)('offers the configured %s bindings through the workflow panel and the AI guides', async (kind, fields) => {
  const provider = createDtsBundleClassModelKnowledgeProvider({
    dtsClassModelManifestUrl:pathToFileURL('generated/dts-class-model/manifest.json').href,
    rootClassName:kind,
    fetchJson:async url => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')),
  })
  const panel = readClassModelOptions(await provider.query({includeMembers:true})).find(item => item.kind === kind)
  const names = panel?.attributes.map(item => item.name)
  expect(names).toEqual(expect.arrayContaining([...fields]))
  expect(names).not.toContain('dataSource')
  expect(names).not.toContain('onChange')
  if (kind === 'RTextareaProps') expect(panel?.methods.map(item => item.name)).toContain('onChange')
  if (kind === 'RGraphProps') expect(names).not.toContain('showDataViewMeta')
  if (kind === 'RFilterExpressionProps') expect(names).not.toContain('applyError')
  for (const attributeName of fields) {
    await expect(provider.attributeGuide({kind, attributeName})).resolves.toContain(attributeName)
  }
  expect(readClassModelOptions(await provider.query({kind, includeMembers:true}))).toEqual([panel])
})
