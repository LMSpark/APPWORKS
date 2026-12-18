import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {computed, defineComponent, h, ref} from 'vue'
import {flushPromises, mount} from '@vue/test-utils'
import {DataSet} from '@spark-appworks/spark-data'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {ApiBackend} from '../../api-provider/api-provider.fixture'
import {Spark} from '@spark-appworks/spark-component'
import {createStagedDesignExecutor} from '@/platform-adapters/resources/repository/staged-design-file-view'
import {useStagedDesignPage} from '@/views/features/data-platform/shared/model/use-staged-design-page'

const wrappers: Array<ReturnType<typeof mount>> = []
const host = vi.hoisted(() => ({dirty: [] as Array<{readonly isDirty: boolean}>}))
vi.mock('@spark-appworks/spark-app', async () => {
  const {NativePageRuntimeSession} = await import('../../../../../packages/spark-app/src/router/native-page-runtime-session')
  return {NativePageRuntimeSession, useSystemPageDirtySource: (source: {readonly isDirty: boolean}) => host.dirty.push(source)}
})
afterEach(() => {wrappers.splice(0).forEach(wrapper => wrapper.unmount())})
async function setup(options: {companion?: boolean;pendingIntent?:()=>boolean} = {}) {
  const scope = ref('A'), writes = vi.fn(), reads = vi.fn(async (id: string) => ({rowid: id, targetId: id, designJson: '[]'}))
  const http = new ApiBackend(); http.primaryKeys['Params'] = 'parid'
  http.records = {Params: [{parid: 'P1', pid: 'A', testvalue: 'original'}]}
  const owner = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'scope', headers: {}})})
  async function companion(target: string) {
    const ds = DataSet.fromJson({scenarioId: 'PARAMETERS', tables: {Params: {modelBinding: {modelId: 'PARAMS', modelName: 'Params'},
      columns: [{name: 'parid', type: 'string', isPrimaryKey: true}, {name: 'pid', type: 'string'}, {name: 'testvalue', type: 'string'}],
      views: {default: {autoLoad: false, commitMode: 'staged', filterExpression: {field: 'pid', operator: 'eq', value: target}}}}}})
    const view = ds.getView('Params')!; view.primaryKey = 'parid'; view.bindQueryExecutor(owner); await view.refresh()
    return ds
  }
  function createDataSet() {
  const dataSet = DataSet.fromJson({scenarioId: 'SCENE', tables: {Design: {resourceType: 'file', resourceId: 'test-design',
    columns: [{name: 'rowid', type: 'string', isPrimaryKey: true}, {name: 'targetId', type: 'string'}, {name: 'designJson', type: 'string'}],
    views: {default: {commitMode: 'staged', queryContext: {targetId: ''}}}}}})
  dataSet.getView('Design')!.bindQueryExecutor(createStagedDesignExecutor({scopeField: 'targetId', resourceId: 'test-design',
    columns: [{name: 'rowid', primary: true}, {name: 'targetId'}, {name: 'designJson'}], jsonFields: ['designJson'], loadRow: reads,
    persistRow: async row => {writes(row)}}, () => {}), {resource: {resourceType: 'file', resourceId: 'test-design'}})
  return dataSet
  }
  const dataSet = createDataSet()
  let loads = 0
  let page!: ReturnType<typeof useStagedDesignPage>
  const component = defineComponent({setup() {
    page = useStagedDesignPage({pageId: 'scope-test', scenarioId: computed(() => 'SCENE'), scopeId: computed(() => scope.value),
      scopeField: 'targetId', designViewTable: 'Design', runtimeOptions: input => {
        const ds = loads++ === 0 ? dataSet : createDataSet()
        return {scenarioIds:options.companion?['SCENE','PARAMETERS']:['SCENE'],loadScenario:async id=>{
          if(id==='SCENE')return ds
          if(id==='PARAMETERS'&&options.companion)return companion(input.scopeId)
          throw Error('Unexpected synthetic workspace')
        }}
      }, ...(options.pendingIntent?{hasPendingIntent:options.pendingIntent}:{}), missingScopeMessage: 'Missing target'})
    return () => h('div')
  }})
  wrappers.push(mount(component, {global: {plugins: [Spark.createPlugin()]}}))
  await flushPromises()
  expect(page.ready.value).toBe(true)
  return {scope, page, dataSet, writes, reads, http}
}

describe('staged design current target', () => {
  it('creates the design runtime through the shared native session', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/views/features/data-platform/shared/model/use-staged-design-page.ts'), 'utf8')
    expect(source).toContain('targetId: scope')
  })
  it('retains a clean original runtime while a domain publication is still unresolved',async()=>{
    const pending=ref(false),{scope,page,dataSet,reads}=await setup({pendingIntent:()=>pending.value}),original=page.runtime.value
    expect(original?.isDirty).toBe(false);pending.value=true
    scope.value='B';await flushPromises()
    expect(page.runtime.value).toBe(original);expect(dataSet.destroyed).toBe(false)
    expect(reads.mock.calls.map(call=>call[0])).toEqual(['A'])
    scope.value='A';await flushPromises();await page.refreshDesign({discardChanges:true})
    expect(reads.mock.calls.map(call=>call[0])).toEqual(['A'])
    pending.value=false;await page.refreshDesign()
    expect(reads.mock.calls.map(call=>call[0])).toEqual(['A','A'])
  })
  it('saves the companion view independently without including an edited design file', async () => {
    const {page, writes, http} = await setup({companion: true})
    const view = page.runtime.value!.getDataSet('PARAMETERS')!.getView('Params')!
    page.updateDesignField(page.designView.value, 'designJson', '[{"Name":"Unsaved"}]'); await flushPromises()
    view.updateEditingValue('P1', 'testvalue', 'Changed')
    await page.saveChanges({viewKey: 'PARAMETERS@Params@default'})
    expect(http.saves).toHaveLength(1)
    expect(http.saves[0]?.table).toBe('Params')
    expect(writes).not.toHaveBeenCalled()
    expect(page.designView.value?.rows[0]?.['designJson']).toContain('Unsaved')
    expect(page.designView.value?.dirtyTracking.hasPendingChanges()).toBe(true)
  })
  it('retains companion drafts under their original target when the route changes', async () => {
    const {page, scope} = await setup({companion: true})
    const ds = page.runtime.value!.getDataSet('PARAMETERS')!, view = ds.getView('Params')!
    view.updateEditingValue('P1', 'testvalue', 'Pending')
    scope.value = 'B'; await flushPromises()
    expect(page.ready.value).toBe(false)
    expect(ds.destroyed).toBe(false)
    expect(host.dirty.at(-1)?.isDirty).toBe(true)
    scope.value = 'A'; await flushPromises()
    expect(page.ready.value).toBe(true)
    expect(view.getEditingPatch('P1')).toEqual({testvalue: 'Pending'})
  })
  it('confirms a companion save by exact readback through its original owner', async () => {
    const {page, scope, http} = await setup({companion: true})
    const view = page.runtime.value!.getDataSet('PARAMETERS')!.getView('Params')!
    view.updateEditingValue('P1', 'testvalue', 'Accepted'); http.failAfterWrite = true
    await page.saveChanges({viewKey: 'PARAMETERS@Params@default'})
    expect(view.hasUnconfirmedSave).toBe(true)
    scope.value = 'B'; await flushPromises(); expect(page.ready.value).toBe(false)
    scope.value = 'A'; await flushPromises()
    await page.saveChanges({viewKey: 'PARAMETERS@Params@default'})
    expect(http.saves).toHaveLength(1)
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(view.getEditingRow('P1')?.['testvalue']).toBe('Accepted')
  })
  it('explicitly discards the current draft and rereads without writing', async () => {
    const {page, writes, reads} = await setup()
    page.updateDesignField(page.designView.value, 'designJson', '[{"Name":"Edited"}]'); await flushPromises()
    await page.refreshDesign({discardChanges: true})
    expect(page.ready.value).toBe(true)
    expect(page.designView.value?.rows[0]?.['designJson']).toBe('[]')
    expect(reads).toHaveBeenCalledTimes(2)
    expect(writes).not.toHaveBeenCalled()
    expect(host.dirty.at(-1)?.isDirty).toBe(false)
  })
  it('never discards an unconfirmed original save', async () => {
    const {page, writes, reads} = await setup()
    writes.mockImplementationOnce(() => {throw new Error('Unknown save result')})
    page.updateDesignField(page.designView.value, 'designJson', '[{"Name":"Edited"}]'); await flushPromises()
    await page.saveChanges()
    expect(page.designView.value?.hasUnconfirmedSave).toBe(true)
    await page.refreshDesign({discardChanges: true})
    expect(page.ready.value).toBe(true)
    expect(page.designView.value?.hasUnconfirmedSave).toBe(true)
    expect(page.designView.value?.rows[0]?.['designJson']).toContain('Edited')
    expect(reads).toHaveBeenCalledTimes(1)
    expect(writes).toHaveBeenCalledTimes(1)
  })
  it('never discards the original draft using a different route target', async () => {
    const {page, scope, dataSet, reads} = await setup()
    page.updateDesignField(page.designView.value, 'designJson', '[{"Name":"Edited"}]'); await flushPromises()
    scope.value = 'B'; await flushPromises()
    await page.refreshDesign({discardChanges: true})
    expect(dataSet.getView('Design')?.queryContext['targetId']).toBe('A')
    expect(reads).toHaveBeenCalledTimes(1)
    scope.value = 'A'; await flushPromises()
    expect(page.designView.value?.rows[0]?.['designJson']).toContain('Edited')
  })
  it('keeps the current draft visible when an ordinary refresh is rejected', async () => {
    const {page} = await setup()
    page.updateDesignField(page.designView.value, 'designJson', '[{"Name":"Edited"}]'); await flushPromises()
    await page.refreshDesign()
    expect(page.ready.value).toBe(true)
    expect(page.designView.value?.rows[0]?.['designJson']).toContain('Edited')
  })
  it('exposes the actual pending draft to the host close guard', async () => {
    const {page} = await setup()
    expect(host.dirty.at(-1)?.isDirty).toBe(false)
    page.updateDesignField(page.designView.value, 'designJson', '[{"Name":"Edited"}]'); await flushPromises()
    expect(host.dirty.at(-1)?.isDirty).toBe(true)
  })
  it('hides the old editor when the route target is cleared', async () => {
    const {scope, page} = await setup()
    scope.value = ''; await flushPromises()
    expect(page.ready.value).toBe(false)
    expect(page.designView.value).toBeUndefined()
    expect(page.error.value).toBe('Missing target')
  })
  it('cannot save the old draft through an empty route target', async () => {
    const {scope, page, writes} = await setup()
    page.updateDesignField(page.designView.value, 'designJson', '[{"Name":"Edited"}]'); await flushPromises()
    scope.value = ''; await flushPromises()
    await page.saveChanges()
    expect(writes).not.toHaveBeenCalled()
  })
  it('does not relabel the original pending draft as a different target', async () => {
    const {scope, page, dataSet, reads} = await setup()
    page.updateDesignField(page.designView.value, 'designJson', '[{"Name":"Edited"}]'); await flushPromises()
    scope.value = 'B'; await flushPromises()
    expect(dataSet.getView('Design')?.queryContext['targetId']).toBe('A')
    expect(reads.mock.calls.map(call => call[0])).toEqual(['A'])
    expect(page.ready.value).toBe(false)
    scope.value = 'A'; await flushPromises()
    expect(page.ready.value).toBe(true)
    expect(page.designView.value?.rows[0]?.['designJson']).toContain('Edited')
  })
  it('rejects editing the old row while the next target is still loading', async () => {
    const {scope, page, reads} = await setup(), oldView = page.designView.value
    let finish!: (row: {rowid: string; targetId: string; designJson: string}) => void
    reads.mockImplementationOnce(() => new Promise(resolve => {finish = resolve}))
    scope.value = 'B'; await flushPromises()
    page.updateDesignField(oldView, 'designJson', '[{"Name":"Stale"}]'); await flushPromises()
    finish({rowid: 'B', targetId: 'B', designJson: '[]'}); await flushPromises()
    expect(page.designView.value?.rows[0]?.['designJson']).toBe('[]')
    expect(page.error.value).not.toBe('')
  })
  it('ignores a late failure from a previous target after the current target loaded', async () => {
    const {scope, page, reads} = await setup()
    let fail!: (error: Error) => void
    reads.mockImplementationOnce(() => new Promise((_resolve, reject) => {fail = reject}))
    scope.value = 'B'; await flushPromises()
    scope.value = 'C'; await flushPromises()
    fail(new Error('late B failure')); await flushPromises()
    expect(page.ready.value).toBe(true)
    expect(page.loading.value).toBe(false)
    expect(page.error.value).toBe('')
    expect(page.designView.value?.rows[0]?.['targetId']).toBe('C')
  })
})

it.each([' A', 'A '])('rejects a padded design key without saving the original parameters (%j)', async target => {
  const {scope, page, reads, http} = await setup({companion: true})
  const view = page.runtime.value!.getDataSet('PARAMETERS')!.getView('Params')!
  view.updateEditingValue('P1', 'testvalue', 'Pending')
  scope.value = target
  await flushPromises()
  await page.saveChanges({viewKey: 'PARAMETERS@Params@default'})
  expect(http.saves).toHaveLength(0)
  expect(page.ready.value).toBe(false)
  expect(page.designView.value).toBeUndefined()
  expect(reads).toHaveBeenCalledTimes(1)
  scope.value = 'A'
  await flushPromises()
  expect(view.getEditingPatch('P1')).toEqual({testvalue: 'Pending'})
  await page.saveChanges({viewKey: 'PARAMETERS@Params@default'})
  expect(http.saves).toHaveLength(1)
})

it('cannot switch the design alone by refreshing while original parameters are dirty', async () => {
  const {scope, page, dataSet, reads, http} = await setup({companion: true})
  const params = page.runtime.value!.getDataSet('PARAMETERS')!.getView('Params')!
  params.updateEditingValue('P1', 'testvalue', 'Pending')
  scope.value = 'B'
  await flushPromises()
  await page.refreshDesign()
  expect(reads.mock.calls.map(call => call[0])).toEqual(['A'])
  expect(dataSet.getView('Design')?.queryContext['targetId']).toBe('A')
  expect(page.ready.value).toBe(false)
  await page.saveChanges({viewKey: 'PARAMETERS@Params@default'})
  expect(http.saves).toHaveLength(0)
  scope.value = 'A'
  await flushPromises()
  expect(page.designView.value?.rows[0]?.['targetId']).toBe('A')
  expect(params.getEditingPatch('P1')).toEqual({testvalue: 'Pending'})
})
