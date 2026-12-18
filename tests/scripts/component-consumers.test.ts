import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { captureComponentVersionCheck, Spark } from '@spark-appworks/spark-component'
import { componentSourceReferences, createComponentImportResolver } from '../../scripts/lib/component-source-references'
import { componentRuleReferences, inspectComponentConsumers } from '../../scripts/component-consumers'

it('locates both workflow picker references and checks their generated component declaration', async () => {
  const report = await inspectComponentConsumers(process.cwd(), 'r-user-picker')
  expect(report.catalogued).toBe(true)
  expect(report.definitions).toContainEqual(expect.objectContaining({ className: 'RUserPickerProps' }))
  const page = report.pages.find(item => item.file.endsWith('/flow-runtime/run-page/ui/tool/rule.json'))
  expect(page?.sha256).toMatch(/^[a-f0-9]{64}$/u)
  expect(page?.matches).toEqual(expect.arrayContaining([
    expect.objectContaining({ pointer: expect.stringContaining('/approval/nodes/'), props: expect.arrayContaining(['optionDataViewKey']) }),
    expect.objectContaining({ pointer: expect.stringContaining('/props/rules/') }),
  ]))
})

it('retains references to removed types without leaking values or masking a broken page', async () => {
  const root = mkdtempSync(join(tmpdir(), 'spark-consumers-'))
  try {
    for (const file of ['packages/spark-component/package.json', 'generated/dts-class-model/manifest.json']) {
      const target = join(root, file)
      mkdirSync(join(target, '..'), { recursive: true })
      copyFileSync(file, target)
    }
    const type = 'r-retired-example'
    for (const app of ['alpha', 'beta']) {
      const dir = join(root, 'src', app)
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'rule.json'), JSON.stringify([
        { type, props: { onClick: 'private-value' } },
        { type: 'wrapper', props: { 'a/b~': { type, on: { change: 'private-value' } } } },
        { type: 'r-retired-example-extra' },
      ]))
    }
    const vue = (file: string, imports: string, template: string) => writeFileSync(join(root, 'src', file),
      `<script setup lang="ts">${imports}</script><template>${template}</template>`)
    vue('alpha/Card.vue', "import Page from './Page.vue'", '<Page/><r-retired-example/>')
    vue('alpha/Panel.vue', "import LocalCard from './Card.vue'", '<local-card/>')
    vue('alpha/Page.vue', "import Panel from '@/alpha/Panel.vue'; const Box = Panel", '<Box/>')
    vue('beta/Page.vue', "import Panel from '../alpha/Panel.vue'", '<div/>')
    vue('beta/Card.vue', '', '<div/>')
    vue('beta/Panel.vue', "import LocalCard from './Card.vue'", '<LocalCard/>')
    const moduleFile = (file:string, content:string) => writeFileSync(join(root,'src',file),content)
    moduleFile('alpha/index.ts', "export { default as Target } from './Card.vue'; export { default as Other } from '../beta/Card.vue'")
    moduleFile('beta/bridge.ts', "export { Target as Box, Other } from '@/alpha'; export { Loop } from './loop'")
    moduleFile('beta/loop.ts', "export { Loop } from './bridge'")
    vue('beta/Lazy.vue', "import {defineAsyncComponent as lazy} from 'vue'; const Card = lazy(()=>import('@/alpha/Card.vue'))", '<Card/>')
    vue('beta/Forward.vue', "import {Box as Panel} from './bridge.js'", '<panel/>')
    vue('beta/Other.vue', "import {Other,Loop,Box} from './bridge'", '<Other/><Loop/>')
    vue('beta/Unknown.vue', "import {defineAsyncComponent} from 'vue'; const Card = defineAsyncComponent(()=>import(path))", '<Card/>')
    vue('beta/Bound.vue', "import {Box as Card} from './bridge'", '<component :is="Card"/>')
    vue('beta/Hidden.vue', "import {defineAsyncComponent} from 'vue'; const Hidden = defineAsyncComponent(()=>import('@/alpha/Card.vue'))", '<div/>')
    moduleFile('beta/render.ts', "import {Box} from './bridge'; export const render = () => h(Box)")
    mkdirSync(join(root,'config/navigation'),{recursive:true})
    mkdirSync(join(root,'src/views'),{recursive:true})
    const registration=join(root,'config/navigation/vue-pages.json')
    const page={scope:'app',title:'private-value',source:'src/views/Page.vue'}
    const pages=[{...page,path:'/main'},{...page,path:'/detail',hidden:true,identityHost:'/main'},
      {...page,path:'/unknown',source:'src/views/Pending.vue'},{...page,path:'/other',source:'src/views/Other.vue'}]
    const savePages=()=>writeFileSync(registration,JSON.stringify({protocol:'spark-appworks.vue-pages',schemaVersion:1,pages}))
    savePages()
    vue('views/Page.vue',"import Card from '@/alpha/Card.vue'",'<Card/>')
    vue('views/Pending.vue',"import Picker from '@/beta/Unknown.vue'",'<Picker/>')
    vue('views/Other.vue','','<div/>')
    const report = await inspectComponentConsumers(root, type)
    expect(report.vueRegistration).toMatchObject({scanned:4,sha256:expect.stringMatching(/^[a-f0-9]{64}$/u),
      consumers:[{path:'/main',scope:'app',hidden:false,source:page.source,kind:'indirect'},
        {path:'/detail',hidden:true,identityHost:'/main',source:page.source,kind:'indirect'}],
      pending:[{path:'/unknown',via:'src/beta/Unknown.vue'}]})
    expect(report.indirectReferences.map(item => [item.file, item.via])).toEqual([
      ['src/alpha/Panel.vue', 'src/alpha/Card.vue'],
      ['src/beta/Bound.vue', 'src/alpha/Card.vue'],
      ['src/beta/Forward.vue', 'src/alpha/Card.vue'],
      ['src/beta/Lazy.vue', 'src/alpha/Card.vue'],
      ['src/beta/render.ts', 'src/alpha/Card.vue'],
      ['src/views/Page.vue', 'src/alpha/Card.vue'],
      ['src/alpha/Page.vue', 'src/alpha/Panel.vue'],
    ])
    expect(report.unresolved.map(item=>item.file)).toContain('src/beta/Unknown.vue')
    expect(report.review).toBeUndefined()
    expect(report.catalogued).toBe(false)
    expect(report.pages.map(item => item.file)).toEqual(['src/alpha/rule.json', 'src/beta/rule.json'])
    for (const page of report.pages) expect(page.matches).toMatchObject([
      { pointer: '/0', listeners: ['onClick'] },
      { pointer: '/1/props/a~1b~0', listeners: ['change'] },
    ])
    expect(JSON.stringify(report)).not.toContain('private-value')
    const registry = Spark.createRegistry()
    registry.register(type, {}, {componentVersion: '2'})
    for (const [app, required] of [['alpha', '1'], ['beta', '2']] as const) {
      const nodes = [{type, props: {requiredComponentVersion: required}}]
      writeFileSync(join(root, 'src', app, 'rule.json'), JSON.stringify([
        ...nodes, {type}, ...(app === 'alpha' ? [{type, props: {requiredComponentVersion: {invalid:'private-value'}}}] : []),
      ]))
      const check = captureComponentVersionCheck(nodes, registry)
      if (app === 'alpha') expect(check).toThrow('组件版本不匹配')
      else expect(check).not.toThrow()
    }
    const upgrade = await inspectComponentConsumers(root, type, {version: '2'})
    expect(upgrade.pages.map(page => page.matches.map(item => item.impact))).toEqual([
      ['version-conflict', 'unpinned', 'invalid-requirement'],
      ['version-match', 'unpinned'],
    ])
    expect(upgrade.review?.affectedPages).toEqual(['src/alpha/rule.json'])
    expect(upgrade.review?.unpinnedPages).toEqual(upgrade.pages.map(page => page.file))
    expect(JSON.stringify(upgrade)).not.toContain('private-value')
    const single = await inspectComponentConsumers(root, type, {retire: true, version: '1'})
    expect(single.pages.map(item => item.matches.map(hit => hit.impact))).toEqual([
      ['retirement', 'unpinned', 'invalid-requirement'],
      ['other-version', 'unpinned'],
    ])
    expect(single.review?.affectedPages).toEqual(['src/alpha/rule.json'])
    expect(single.review?.unpinnedPages).toEqual(single.pages.map(item => item.file))
    expect(single.review?.retiringPages).toEqual(['src/alpha/rule.json'])
    expect(single.review?.otherVersionPages).toEqual(['src/beta/rule.json'])
    expect(single.vueRegistration).toEqual(report.vueRegistration)
    expect(JSON.stringify(single)).not.toContain('private-value')
    await expect(inspectComponentConsumers(root, type, {retire: true, version: ' '})).rejects.toThrow('版本')
    const removal = await inspectComponentConsumers(root, type, {retire: true})
    expect(removal.pages.flatMap(page => page.matches.map(item => item.impact))).toEqual(Array(5).fill('retirement'))
    await expect(inspectComponentConsumers(root, type, {version: ' 2'})).rejects.toThrow('版本')
    pages.push({...page,path:'/missing',source:'src/views/Missing.vue'})
    savePages()
    await expect(inspectComponentConsumers(root,type)).rejects.toThrow('Missing.vue')
    pages.pop()
    pages.push({...page,path:'/bad',hidden:true,identityHost:'/detail'})
    savePages()
    await expect(inspectComponentConsumers(root,type)).rejects.toThrow('identityHost')
    pages.pop()
    savePages()
    writeFileSync(join(root, 'src/beta/rule.json'), '{')
    await expect(inspectComponentConsumers(root, type)).rejects.toThrow(/beta.*rule.json/u)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

it('locates aliases, namespace tags, render calls and conditional targets without counting comments', () => {
  const text = [
    '<template>',
    '  <Grid :rows="rows" @change="onChange" />',
    '  <Spark.RendererTable />',
    '  <component :is="flag ? Table : other" />',
    '  <component :is="selected" />',
    '  <!-- <RendererTable /> -->',
    '  <report-grid />',
    '  <Spark.RendererTable.Unknown />',
    '</template>',
    '<script setup lang="ts">',
    "import { RendererTable as Grid } from '@spark-appworks/spark-component'",
    "import * as Spark from '@spark-appworks/spark-component'",
    'const { RendererTable: Table } = Spark',
    'const ReportGrid = Spark.RendererTable',
    'const view = h(Table)',
    "const label = 'r-table'",
    "const node = {type: flag ? 'r-table' : 'r-form', props: {onEdit: secret}}",
    'const unknown = {type: userChoice, children: []}',
    '</script>',
  ].join('\n')
  const result = componentSourceReferences('Page.vue', text, { type: 'r-table', names: ['RendererTable'] })
  expect(result.map(item => [item.line, item.kind])).toEqual([
    [2, 'template'], [3, 'template'], [4, 'conditional'], [5, 'dynamic'],
    [7, 'template'], [15, 'render'], [17, 'conditional'], [18, 'dynamic'],
  ])
  expect(result[0]?.members).toEqual(['rows', 'change'])
  expect(result[6]?.members).toEqual(['onEdit'])
  expect(JSON.stringify(result)).not.toContain('secret')
})

it('resolves only used value exports from the component package through local modules',()=>{
  const resolveImport=createComponentImportResolver(['src/ui.ts'],()=>[
    "export {RendererTable as Grid, RendererList as Other} from '@spark-appworks/spark-component'",
    "export type {RendererTable as TypesOnly} from '@spark-appworks/spark-component'",
  ].join('\n'))
  const hits=componentSourceReferences('src/Page.vue',[
    "<script setup>import {Grid as Rows, Other, TypesOnly} from './ui'</script>",
    '<template><Rows/><Other/><TypesOnly/></template>',
  ].join('\n'),{type:'r-table',names:['RendererTable'],resolveImport})
  expect(hits).toEqual([{line:2,kind:'template',members:[]}])
})

it('traces loader options and local exports while keeping ambiguous and cyclic uses unresolved',()=>{
  const sources=new Map([
    ['src/cards.ts',"import Card from './Card.vue'; export {Card as Grid}; export default Card"],
    ['src/other.ts',"export {default as Grid} from './Other.vue'"],
    ['src/index.ts',"export * from './cards'"],
    ['src/both.ts',"export * from './cards'; export * from './other'"],
    ['src/shadow.ts',"export * from './cards'; export const Grid=buildGrid()"],
    ['src/cycle.ts',"export {Grid} from './cycle'"],
  ])
  const resolveImport=createComponentImportResolver([...sources.keys(),'src/Card.vue','src/Other.vue'],file=>sources.get(file)??'')
  expect(resolveImport('src/Page.vue','./shadow','Grid')).toBeUndefined()
  expect(resolveImport('src/Page.vue','./index','default')).toBeUndefined()
  const edges:string[]=[]
  const text=[
    '<script setup lang="ts">',
    "import {defineAsyncComponent as load} from 'vue'",
    "import {Grid as Named} from './index'; import {Grid as Collision} from './both'",
    "import {Grid as Loop} from './cycle'; import {Missing} from './cards'",
    "const Box=load({loader:()=>import('./cards'),delay:0})",
    "const Direct=load({loader(){return import('./Card.vue')}})",
    "const Runtime=load({loader:()=>entry.load()})",
    "const Unused=load(()=>import('./Other.vue'))",
    "const Spread=load({loader:()=>import('./Other.vue'),...runtime})",
    '</script>',
    '<template><Named/><Box/><Direct/>',
    '<Collision/><Loop/><Missing/><Runtime/><Spread/></template>',
  ].join('\n')
  const hits=componentSourceReferences('src/Page.vue',text,{type:'r-table',names:['RendererTable'],resolveImport,
    onLocalTag:file=>edges.push(file)})
  expect(edges).toEqual(['src/Card.vue','src/Card.vue','src/Card.vue'])
  expect(hits.map(item=>[item.kind,item.line])).toEqual(Array.from({length:5},()=>['dynamic',12]))
})

it('tracks implicit toolbar upgrades and retirement by the original application slot', () => {
  const children = [{type: 'r-button', props: {label: 'private-value'}}]
  const work = [{type: 'r-table', props: {
    actions: {children, requiredComponentVersion: '1', onClick: 'private-value'},
    toolbar: {tail: {children}, requiredComponentVersion: '2'},
  }}]
  const bid = [{type: 'r-list', props: {
    toolbar: {type: 'r-toolbar', children, requiredComponentVersion: '2'},
    actions: {children},
  }}, {type: 'r-form', props: {actions: {children}, toolbar: {children: []}}},
  {type: 'r-json', props: {toolbar: {children}}}]
  const upgrade = {version: '2'}
  const first = componentRuleReferences(work, 'r-toolbar', upgrade)
  expect(first).toMatchObject([
    {pointer: '/0/props/actions', impact: 'version-conflict', listeners: ['onClick']},
    {pointer: '/0/props/toolbar', impact: 'version-match'},
  ])
  expect(JSON.stringify(first)).not.toContain('private-value')
  expect(componentRuleReferences(bid, 'r-toolbar', upgrade)).toMatchObject([
    {pointer: '/0/props/toolbar', impact: 'version-match'},
    {pointer: '/0/props/actions', impact: 'unpinned'},
  ])
  for (const rule of [work, bid]) {
    expect(componentRuleReferences(rule, 'r-toolbar', {retire: true}).map(hit => hit.impact))
      .toEqual(['retirement', 'retirement'])
  }
})

it('records bound toolbar areas for review only on their actual Vue hosts', () => {
  const text = [
    '<template>',
    '  <Grid :actions="privateValue" :toolbar="tools"/>',
    '  <S.RendererList :actions="items"/>',
    '  <RendererForm :actions="other" @toolbar="event"/>',
    '  <renderer-form :toolbar="formTools"/>',
    '  <RendererTable :actions="foreign"/>',
    '  <Grid v-bind="options"/>',
    '  <List :actions="items"/>',
    '  <RendererTree :actions="nodes"/>',
    '  <Card :toolbar="tools"/>',
    '  <S.FieldJson mode="rows" :toolbar="tools"/>',
    '</template>',
    '<script setup lang="ts">',
    "import { RendererTable as Grid, RendererForm } from '@spark-appworks/spark-component'",
    "import * as S from '@spark-appworks/spark-component'",
    "import { RendererTable } from 'another-library'",
    'const { RendererList: List, RendererTree } = S',
    'const Card = S.RendererVirtualCard',
    'const view = h(Grid, {actions: privateValue})',
    '</script>',
  ].join('\n')
  const review = componentSourceReferences('Page.vue', text, {type: 'r-toolbar', names: ['RendererToolbar']})
  expect(review).toEqual([
    {line: 2, kind: 'dynamic', members: ['actions', 'toolbar']},
    {line: 3, kind: 'dynamic', members: ['actions']},
    {line: 5, kind: 'dynamic', members: ['toolbar']},
    {line: 7, kind: 'dynamic', members: ['bind']},
    {line: 8, kind: 'dynamic', members: ['actions']},
    {line: 9, kind: 'dynamic', members: ['actions']},
    {line: 10, kind: 'dynamic', members: ['toolbar']},
    {line: 11, kind: 'dynamic', members: ['toolbar']},
    {line: 19, kind: 'dynamic', members: ['actions']},
  ])
})

it('tracks a JSON row toolbar independently of other JSON modes', () => {
  const toolbar = {requiredComponentVersion: '1', children: [{type: 'r-button'}]}
  const nodes = ['form', 'rows', 'tree'].map(mode => ({type: 'r-json', props: {mode, toolbar}}))
  expect(componentRuleReferences(nodes, 'r-toolbar', {version: '2'})).toMatchObject([
    {pointer: '/1/props/toolbar', impact: 'version-conflict'},
  ])
})

it('tracks table filter versions at the projected slot and reports bound Vue consumers',()=>{
  const filter={requiredComponentVersion:'1'}
  const rule=[{type:'r-table',props:{filter}},{type:'r-form',props:{filter}}]
  const check=captureComponentVersionCheck(rule,Spark.createRegistry())
  expect(check).toThrow('r-filter')
  expect(componentRuleReferences(rule,'r-filter',{version:'2'})).toMatchObject([
    {pointer:'/0/props/filter',impact:'version-conflict'},
  ])
  expect(componentRuleReferences(rule,'r-filter',{retire:true})).toMatchObject([
    {pointer:'/0/props/filter',impact:'retirement'},
  ])
  const text=[
    '<template>','<Grid :filter="criteria"/>','<Grid v-bind="options"/>','<Form :filter="other"/>','</template>',
    '<script setup lang="ts">',
    "import { RendererTable as Grid, RendererForm as Form } from '@spark-appworks/spark-component'",
    'const view = h(Grid, {filter: criteria})','</script>',
  ].join('\n')
  expect(componentSourceReferences('Page.vue',text,{type:'r-filter',names:['RendererFilter']})).toEqual([
    {line:2,kind:'dynamic',members:['filter']},{line:3,kind:'dynamic',members:['bind']},
    {line:8,kind:'dynamic',members:['filter']},
  ])
})

it.each(['Page.ts', 'Page.vue'])('flags projected dependencies in scripted nodes for review in %s', file => {
  const script = [
    "const table = {type:'r-table', props:{filter, actions: privateActions, toolbar}}",
    "const form = {type:'r-form', props:{filter, actions}}",
    "const spread = {type:'r-list', props:{...options}}",
    "const indirect = {type:'r-table', props}",
    "const json = {type:'r-json', props:{mode:'rows', toolbar}}",
    "const plain = {type:'div', props:{...options}}",
    "const unrelated = {type:'r-table', props:{title:'private'}}",
    "const computed = {type:('r-table' as const), props:{[slot]: options}}",
  ].join('\n')
  const text = file.endsWith('.vue') ? `<script setup lang="ts">${script}</script>` : script
  const review = (type: string) => componentSourceReferences(file, text, {type, names: []})
  expect(review('r-filter')).toEqual([
    {line: 1, kind: 'dynamic', members: ['filter']},
    {line: 4, kind: 'dynamic', members: ['bind']},
    {line: 8, kind: 'dynamic', members: ['bind']},
  ])
  expect(review('r-toolbar')).toEqual([
    {line: 1, kind: 'dynamic', members: ['actions', 'toolbar']},
    {line: 3, kind: 'dynamic', members: ['bind']},
    {line: 4, kind: 'dynamic', members: ['bind']},
    {line: 5, kind: 'dynamic', members: ['toolbar']},
    {line: 8, kind: 'dynamic', members: ['bind']},
  ])
})

it('matches retirement of a single host version against reopened toolbar and filter consumers', () => {
  for (const [type, slot] of [['r-toolbar', 'toolbar'], ['r-filter', 'filter']] as const) {
    const registry = Spark.createRegistry()
    registry.register(type, {}, {componentVersion: '1'})
    registry.register(type, {}, {componentVersion: '2'}, {pinnedOnly: true})
    const nodes = ['1', '2'].map(requiredComponentVersion => ({
      type: 'r-table', props: {[slot]: {requiredComponentVersion, children: [{type: 'r-text'}]}},
    }))
    const checks = nodes.map(node => captureComponentVersionCheck([node], registry))
    for (const check of checks) expect(check).not.toThrow()
    const hits = componentRuleReferences(nodes, type, {retire: true, version: '2'})
    expect(hits).toMatchObject([
      {pointer: `/0/props/${slot}`, impact: 'other-version'},
      {pointer: `/1/props/${slot}`, impact: 'retirement'},
    ])
    expect(registry.unregister(type, '2')).toBe(true)
    expect(checks[0]).not.toThrow()
    expect(checks[1]).toThrow(type)
  }
})
