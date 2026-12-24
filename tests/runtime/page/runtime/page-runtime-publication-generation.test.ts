import {mount} from '@vue/test-utils'
import {expect, it, vi} from 'vitest'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {SparkData, DataSet, buildRuntimeDataSetPlan, type DataViewKey} from '@spark-appworks/spark-data'
import {
  PageRuntimePool,
  type RuntimePageNavigationReceipt,
  type RuntimePagePublicationResolution,
  type PageRuntimePoolOptions,
} from '../../../../packages/spark-app/src/router/page-runtime-pool'

const files = [{fileName: 'rule.json', version: 1, text: '[]'},
  {fileName: 'script.js', version: 1, text: ''}, {fileName: 'style.css', version: 1, text: ''}] as const

async function proof(sourceRevision: string, assertCurrent: () => void, scenarioIds: readonly string[] = ['SCENE']): Promise<RuntimePagePublicationResolution> {
  const fileProofs = await Promise.all(files.map(async ({fileName, version, text}) => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
    return {fileName, version, sha256}
  }))
  return {publicationRef: sourceRevision, assertCurrent,
    manifest: {schemaVersion: 2, pageId: 'TOOL', sourceRevision, scenarioIds, files: fileProofs,
      dataset: scenarioIds.map(scenarioId => ({scenarioId, fileName: `${scenarioId}.dataset.json`, sha256: 'formal-proof', sourceRevision: 'plan'}))}}
}

async function openTool(options: Pick<PageRuntimePoolOptions, 'resolvePagePublication' | 'resolvePageNavigationReceipt' | 'loadScenario'>
  & Partial<Pick<PageRuntimePoolOptions, 'readNavTree' | 'readApplicationNavTree' | 'preparePageCall' | 'readPageFiles' | 'refreshRoutes' | 'pageComponent'>>, query = '') {
  const page = defineComponent({render: () => h('div')})
  const routeTool = {projectId: 'APP', pageId: 'TOOL'}
  const path = '/tool'
  const router = createRouter({history: createMemoryHistory(), routes: [{
    path, component: page, meta: {type: 'config-page', nodeId: 'NODE', tool: routeTool, blueprintScenarioId: 'SCENE'},
  }]})
  await router.push(path + query)
  const pool = new PageRuntimePool({pageComponent: page, readPageFile: undefined,
    readPageFiles: async commands => commands.map(command => command.fileName === 'rule.json' ? '[]' : ''),
    readCurrentRoute: () => router.currentRoute.value,
    readNavTree: () => ({title: 'App', childPlacement: 'header', items: [
      {id: 'NODE', title: 'Tool', path, tool: routeTool, blueprintScenarioId: 'SCENE'},
    ]}),
    refreshRoutes: async () => undefined,
    ...options,
  })
  const route = router.currentRoute.value
  const runtime = pool.getPageRuntime(route)
  if (!runtime) throw Error('缺少配置页调用')
  return {pool, route, runtime}
}

it('does not revive the old instance after the application projection disappears and returns', async () => {
  const tree = {projectId: 'APP', title: 'App', childPlacement: 'header' as const, items: [
    {id: 'NODE', title: 'Tool', path: '/tool', blueprintScenarioId: 'SCENE', tool: {projectId: 'APP', pageId: 'TOOL'}},
  ]}
  let present = true
  const publication = await proof('release-1', () => {})
  const {pool, runtime, route} = await openTool({
    readApplicationNavTree: () => present ? tree : null,
    resolvePageNavigationReceipt: async () => ({state: 'READY', publication, files, assertCurrent() {}}),
    loadScenario: async () => SparkData.createDataSet({dataSetName: 'SCENE', scenarioId: 'SCENE', tables: {}}),
  })
  try {
    await runtime.load()
    present = false
    expect(pool.getPageRuntime(route)).toBeUndefined()
    present = true
    expect(pool.getPageRuntime(route)).toBeUndefined()
    expect(pool.getPageRuntimeById(runtime.instanceId)).toBe(runtime)
  } finally {pool.invalidatePageRuntimes()}
})

it('discards a static lookup after the published node retires during option resolution', async () => {
  const publication = await proof('release-1', () => {})
  const data = SparkData.createDataSet({dataSetName: 'SCENE', scenarioId: 'SCENE', tables: {
    Items: {tableName: 'Items', resourceType: 'static-data', columns: [{name: 'id', type: 'string', isPrimaryKey: true}],
      views: {default: {rows: [{id: 'A'}, {id: 'B'}], queryConfig: {filterLookups: [
        {field: 'id', sourceViewKey: 'SCENE@Users@default', matchField: 'name', valueField: 'code'},
      ]}}}},
    Users: {tableName: 'Users', resourceType: 'static-data', columns: [{name: 'code', type: 'string', isPrimaryKey: true}, {name: 'name', type: 'string'}],
      views: {default: {rows: [{code: 'A', name: 'Alice'}]}}},
  }})
  const {pool, runtime} = await openTool({
    resolvePageNavigationReceipt: async () => ({state: 'READY', publication, files, assertCurrent() {}}),
    loadScenario: async () => data,
  })
  try {
    await runtime.load()
    const view = data.getView('Items')!, source = data.getView('Users')!
    await view.refresh()
    const lookup = source.queryOptionRows.bind(source)
    const read = vi.spyOn(source, 'queryOptionRows').mockImplementation(async input => {
      const rows = await lookup(input)
      pool.acceptApplicationNavigation({projectId: 'APP', title: 'App', childPlacement: 'header', items: []})
      return rows
    })
    await view.executeFilter({field: 'id', operator: 'contains', value: 'Alice'})
    expect(view.loadingError?.message).toContain('蓝图工具绑定已改变')
    expect(view.rows.map(row => row['id'])).toEqual(['A', 'B'])
    await view.refresh()
    expect(read).toHaveBeenCalledOnce()
  } finally {runtime.dispose()}
})

it('keeps the displayed list when a published tool loses its binding during a read', async () => {
  const publication = await proof('release-1', () => {})
  const data = SparkData.createDataSet({dataSetName: 'SCENE', scenarioId: 'SCENE', tables: {
    Orders: {tableName: 'Orders', columns: [{name: 'id', type: 'string', isPrimaryKey: true}],
      api: {list: {url: '/orders', method: 'GET'}}, views: {default: {rows: [{id: 'original'}]}}},
  }})
  const {pool, runtime} = await openTool({
    resolvePageNavigationReceipt: async () => ({state: 'READY', publication, files, assertCurrent() {}}),
    loadScenario: async () => data,
  })
  try {
    await runtime.load()
    const view = data.getView('Orders')!
    const list = vi.spyOn(view.crud, 'list').mockImplementation(async () => {
      pool.acceptApplicationNavigation({projectId: 'APP', title: 'App', childPlacement: 'header', items: []})
      return {success: true, data: {rows: [{id: 'late'}], total: 1}}
    })
    await expect(view.loadFromServer()).rejects.toThrow('蓝图工具绑定已改变')
    expect(view.rows.map(row => row['id'])).toEqual(['original'])
    await expect(view.loadFromServer()).rejects.toThrow('蓝图工具绑定已改变')
    expect(list).toHaveBeenCalledOnce()
  } finally {runtime.dispose()}
})

it.each(['companion', 'static input'] as const)('retires the mounted publication when the registered %s changes', async mode => {
  const staticQuery = (id: string) => `?scenarioInputs=${encodeURIComponent(JSON.stringify({SCENE: {id}}))}`
  const priorQuery = mode === 'companion' ? '?additionalScenarioIds=EXTRA' : staticQuery('old')
  const nextQuery = mode === 'companion' ? '?additionalScenarioIds=OTHER' : staticQuery('new')
  const tree = (query: string, title = 'Tool') => ({projectId: 'APP', title: 'App', childPlacement: 'header' as const, items: [
    {id: 'NODE', title, path: `/tool${query}`, blueprintScenarioId: 'SCENE', tool: {projectId: 'APP', pageId: 'TOOL'}},
  ]})
  let navigation = tree(priorQuery)
  const publication = await proof('release-1', () => {}, mode === 'companion' ? ['SCENE', 'EXTRA'] : ['SCENE'])
  const readProof = vi.fn<NonNullable<PageRuntimePoolOptions['resolvePageNavigationReceipt']>>()
    .mockResolvedValue({state: 'READY', publication, files, assertCurrent() {}})
  const {pool, route, runtime} = await openTool({readNavTree: () => navigation, resolvePageNavigationReceipt: readProof,
    loadScenario: async ({scenarioId}) => SparkData.createDataSet({dataSetName: scenarioId, scenarioId, tables: {}}),
  }, priorQuery)
  try {
    await runtime.load()
    const original = runtime.getDataSet('SCENE')
    const draft = runtime.getContent('draft')
    draft.acceptRead('{}')
    draft.setDraft('{"retained":true}')
    navigation = tree(priorQuery, 'Renamed tool')
    pool.acceptApplicationNavigation(navigation)
    expect(pool.getPageRuntime(route)).toBe(runtime)

    navigation = tree(nextQuery)
    pool.acceptApplicationNavigation(navigation)
    expect(pool.getPageRuntimeView(route)).toBeUndefined()
    expect(() => original?.formalQueryGuard?.()).toThrow('蓝图工具绑定已改变')
    expect(runtime.isDirty).toBe(true)
    expect(pool.getPageRuntimeById(runtime.instanceId)).toBe(runtime)
    expect(original?.destroyed).toBe(false)
    expect(() => pool.closePageRuntime(runtime.instanceId)).toThrow('未保存')

    navigation = tree(priorQuery)
    pool.acceptApplicationNavigation(navigation)
    expect(pool.getPageRuntime(route)).toBeUndefined()
    expect(readProof).toHaveBeenCalledOnce()
    draft.discardDraft()
    pool.closePageRuntime(runtime.instanceId)
    const reopened = pool.getPageRuntime(route)
    expect(reopened?.instanceId).not.toBe(runtime.instanceId)
    await reopened?.load()
    expect(readProof).toHaveBeenCalledTimes(2)
  } finally {pool.invalidatePageRuntimes()}
})

it.each(['navigation receipt', 'publication resolver'] as const)(
  'rejects and releases a scenario returned after its %s proof becomes stale',
  async kind => {
    let valid = true
    const publication = await proof('release-1', () => {if (!valid) throw Error('PUBLICATION_STALE')})
    const dataSet = SparkData.createDataSet({dataSetName: 'Scene', scenarioId: 'SCENE', tables: {}})
    const loadScenario = vi.fn(async () => {
      valid = false
      return dataSet
    })
    const {runtime} = await openTool({
      ...(kind === 'navigation receipt'
        ? {resolvePageNavigationReceipt: async () => ({state: 'READY', publication, files, assertCurrent: () => {}})}
        : {resolvePagePublication: async () => publication}),
      loadScenario,
    })
    try {
      await expect(runtime.load()).rejects.toThrow('PUBLICATION_STALE')
      expect(loadScenario).toHaveBeenCalledOnce()
      expect(runtime.isLoaded).toBe(false)
      expect(runtime.getDataSet('SCENE')).toBeUndefined()
      expect(dataSet.destroyed).toBe(true)
    } finally {
      runtime.dispose()
      if (!dataSet.destroyed) dataSet.destroy()
    }
  },
)

it('preserves retained edits on stale proof and takes a fresh proof on independent reopen', async () => {
  let valid = true
  const first = await proof('release-1', () => {if (!valid) throw Error('PUBLICATION_STALE')})
  const next = await proof('release-2', () => {})
  const resolvePagePublication = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(next)
  const {pool, route, runtime} = await openTool({resolvePagePublication,
    loadScenario: async () => SparkData.createDataSet({dataSetName: 'Scene', scenarioId: 'SCENE', tables: {}}),
  })
  let reopened: typeof runtime | undefined
  try {
    await runtime.load()
    const original = runtime.getDataSet('SCENE')
    const draft = runtime.getContent('draft')
    draft.acceptRead('{}')
    draft.setDraft('{"title":"本地草稿"}')
    valid = false
    expect(() => pool.getPageRuntime(route)).toThrow('PUBLICATION_STALE')
    expect(() => pool.closePageRuntime(runtime.instanceId)).toThrow('未保存')
    expect(runtime.isDirty).toBe(true)
    expect(original?.destroyed).toBe(false)
    draft.discardDraft()
    pool.closePageRuntime(runtime.instanceId)
    expect(original?.destroyed).toBe(true)
    reopened = pool.getPageRuntime(route)
    if (!reopened) throw Error('缺少独立重开实例')
    await reopened.load()
    expect(reopened.instanceId).not.toBe(runtime.instanceId)
    expect(reopened.source.publicationRef).toBe('release-2')
    expect(reopened.getDataSet('SCENE')).not.toBe(original)
    expect(resolvePagePublication).toHaveBeenCalledTimes(2)
  } finally {
    reopened?.dispose()
    runtime.dispose()
  }
})

it('keeps the newer receipt when a replaced publication request finishes after reload', async () => {
  let oldCurrent = true
  const old = await proof('release-1', () => {if (!oldCurrent) throw Error('OLD_PUBLICATION_STALE')})
  const next = await proof('release-2', () => {})
  let release: (value: RuntimePageNavigationReceipt) => void = () => {}
  const pending = new Promise<RuntimePageNavigationReceipt>(resolve => {release = resolve})
  const resolvePageNavigationReceipt = vi.fn<NonNullable<PageRuntimePoolOptions['resolvePageNavigationReceipt']>>()
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce({state: 'READY', publication: next, files, assertCurrent: () => {}})
  const {pool, route, runtime} = await openTool({resolvePageNavigationReceipt,
    loadScenario: async () => SparkData.createDataSet({dataSetName: 'Scene', scenarioId: 'SCENE', tables: {}}),
  })
  try {
    const firstOpen = runtime.load()
    const replaced = expect(firstOpen).rejects.toThrow('STALE')
    await vi.waitFor(() => expect(resolvePageNavigationReceipt).toHaveBeenCalledOnce())
    await runtime.reload()
    const current = runtime.getDataSet('SCENE')
    release({state: 'READY', publication: old, files, assertCurrent: old.assertCurrent})
    await replaced
    oldCurrent = false
    expect(pool.getPageRuntime(route)).toBe(runtime)
    expect(runtime.source.publicationRef).toBe('release-2')
    expect(runtime.getDataSet('SCENE')).toBe(current)
    expect(current?.destroyed).toBe(false)
  } finally {
    release({state: 'READY', publication: old, files, assertCurrent: old.assertCurrent})
    runtime.dispose()
  }
})

it.each([
  {state: 'BLUEPRINT_ONLY', reason: '装配期间入口已撤下'},
  {state: 'IDENTITY_CONFLICT', reason: '装配期间发布指针已改变'},
] as const)('rechecks the formal receipt before opening a regular published page: $state', async ({state, reason}) => {
  const publication = await proof('release-1', () => {})
  const next = await proof('release-2', () => {})
  const first = SparkData.createDataSet({dataSetName: 'Scene', scenarioId: 'SCENE', tables: {}})
  const second = SparkData.createDataSet({dataSetName: 'Scene', scenarioId: 'SCENE', tables: {}})
  const loadScenario = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second)
  const recheck = vi.fn(async () => ({state, reason, assertCurrent: () => {}}))
  const nextRecheck = vi.fn(async () => undefined)
  const resolvePageNavigationReceipt = vi.fn<NonNullable<PageRuntimePoolOptions['resolvePageNavigationReceipt']>>()
    .mockResolvedValueOnce({state: 'READY', publication, files, recheck, assertCurrent: () => {}})
    .mockResolvedValueOnce({state: 'READY', publication: next, files, recheck: nextRecheck, assertCurrent: () => {}})
  const {pool, route, runtime} = await openTool({resolvePageNavigationReceipt, loadScenario})
  let reopened: typeof runtime | undefined
  try {
    await expect(runtime.load()).rejects.toThrow(reason)
    expect(recheck).toHaveBeenCalledOnce()
    expect(loadScenario).toHaveBeenCalledOnce()
    expect(runtime.isLoaded).toBe(false)
    expect(runtime.getDataSet('SCENE')).toBeUndefined()
    expect(first.destroyed).toBe(true)
    expect(() => runtime.materialize()).toThrow('尚未装载')
    pool.closePageRuntime(runtime.instanceId)
    reopened = pool.getPageRuntime(route)
    if (!reopened) throw Error('缺少独立重开实例')
    await reopened.load()
    expect(nextRecheck).toHaveBeenCalledOnce()
    expect(reopened.instanceId).not.toBe(runtime.instanceId)
    expect(reopened.source.publicationRef).toBe('release-2')
    expect(reopened.getDataSet('SCENE')).toBe(second)
  } finally {
    reopened?.dispose()
    runtime.dispose()
    if (!first.destroyed) first.destroy()
    if (!second.destroyed) second.destroy()
  }
})

it.each(['valid','digest','file','binding','version','revision'])('checks all embedded plans before any scenario load: %s', async mode => {
  const ids = ['SCENE','EXTRA']
  const base = await proof('release-3', () => {}, ids)
  const dataset = await Promise.all(ids.map(async scenarioId => {
    const plan = buildRuntimeDataSetPlan({scenarioId, space:{rowid:scenarioId, Name:scenarioId},
      models:[],fields:[],relations:[],scenarioConfig:{scenarioId,schemaVersion:2,tables:{},resourceRelations:[]}})
    const text = JSON.stringify(plan)
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
    const extra = scenarioId === 'EXTRA'
    return {scenarioId, fileName: extra && mode === 'file' ? 'SCENE.dataset.json' : `${scenarioId}.dataset.json`,
      text: extra && mode === 'digest' ? 'changed' : text, sha256, sourceRevision: extra && mode === 'revision' ? 'other' : plan.contentHash,
      ...(extra && mode === 'binding' ? {} : {modelBindingSha256:'a'.repeat(64)}),
      ...(extra && mode === 'version' ? {} : {modelBindingVersion:2 as const})}
  }))
  const publication = {...base,manifest:{schemaVersion:3 as const,pageId:'TOOL',sourceRevision:'release-3',
    scenarioIds:ids,files:base.manifest.files,dataset}}
  const loadScenario = vi.fn<NonNullable<PageRuntimePoolOptions['loadScenario']>>(async command => {
    if (!command.dataset?.text) throw Error('missing embedded plan')
    return DataSet.fromRuntimeDataSetPlan(command.dataset.text)
  })
  const {pool,runtime} = await openTool({resolvePagePublication:async () => publication,loadScenario},'?additionalScenarioIds=EXTRA')
  try {
    if (mode === 'valid') {
      await runtime.load()
      expect(loadScenario).toHaveBeenCalledTimes(2)
      for (const [command] of loadScenario.mock.calls) {
        expect(command.dataset).toEqual(dataset.find(item => item.scenarioId === command.scenarioId))
        expect(runtime.getDataSet(command.scenarioId)?.scenarioId).toBe(command.scenarioId)
      }
    } else {
      await expect(runtime.load()).rejects.toThrow(/PAGE_PUBLICATION/)
      expect(loadScenario).not.toHaveBeenCalled()
      expect(runtime.isLoaded).toBe(false)
    }
  } finally {pool.disposePageRuntimes()}
})

it.each(['receipt', 'manifest'])('%s checks the reloaded publication without waiting for a previous generation notice', async kind => {
  const ready = async (revision: string) => ({state: 'READY' as const, files,
    publication: await proof(revision, () => {}), assertCurrent: () => {}})
  let release = () => {}
  const delayed = new Promise<void>(resolve => {release = resolve})
  const read = vi.fn<() => ReturnType<typeof ready>>()
    .mockResolvedValueOnce(await ready('release-1'))
    .mockImplementationOnce(async () => {await delayed; return ready('release-1')})
    .mockResolvedValueOnce(await ready('release-2'))
    .mockResolvedValueOnce(await ready('release-3'))
    .mockResolvedValueOnce(await ready('release-3'))
  const {runtime, pool, route} = await openTool({
    ...(kind === 'receipt' ? {resolvePageNavigationReceipt: read}
      : {resolvePagePublication: async () => (await read()).publication}),
    loadScenario: async () => SparkData.createDataSet({dataSetName: 'Scene', scenarioId: 'SCENE', tables: {}}),
  })
  try {
    await runtime.load()
    const original = runtime.getDataSet('SCENE')
    const oldNotice = pool.checkPublishedPageConfiguration(route, 'TOOL')
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    await runtime.reload()
    expect(original?.destroyed).toBe(true)
    const second = runtime.getDataSet('SCENE')
    const newNotice = pool.checkPublishedPageConfiguration(route, 'TOOL')
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(4))
    await expect(newNotice).resolves.toBe('updated')
    release()
    await expect(oldNotice).resolves.toBeUndefined()
    expect(runtime.source.publicationRef).toBe('release-2')
    expect(runtime.getDataSet('SCENE')).toBe(second)
    expect(runtime.configPending).toBe(true)
    await runtime.reload()
    expect(second?.destroyed).toBe(true)
    expect(runtime.source.publicationRef).toBe('release-3')
    expect(runtime.configPending).toBe(false)
  } finally {release(); pool.disposePageRuntimes()}
})

it('keeps a contradictory manifest version in conflict on later notices', async () => {
  const manifestFile = {version: 1, canonicalPublicationRef: 'file-1', authenticationIsCurrent: () => true}
  const first = {...await proof('first', () => {}), manifestFile}
  const changed = {...await proof('changed', () => {}), manifestFile}
  const resolvePagePublication = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(first)
    .mockResolvedValueOnce(changed).mockResolvedValue(first)
  const {runtime, pool, route} = await openTool({resolvePagePublication,
    loadScenario: async () => SparkData.createDataSet({dataSetName: 'Scene', scenarioId: 'SCENE', tables: {}}),
  })
  try {
    await runtime.load()
    const original = runtime.getDataSet('SCENE')
    await expect(pool.checkPublishedPageConfiguration(route, 'OTHER')).resolves.toBeUndefined()
    expect(resolvePagePublication).toHaveBeenCalledTimes(1)
    await expect(pool.checkPublishedPageConfiguration(route, 'TOOL')).resolves.toBe('current')
    await expect(pool.checkPublishedPageConfiguration(route, 'TOOL')).resolves.toBe('conflict')
    await expect(pool.checkPublishedPageConfiguration(route, 'TOOL')).resolves.toBe('conflict')
    expect(runtime.getDataSet('SCENE')).toBe(original)
    expect(runtime.configPending).toBe(false)
  } finally {pool.disposePageRuntimes()}
})

it('keeps newer assembled data when the previous receipt recheck settles after reload', async () => {
  const original = await proof('release-1', () => {})
  const next = await proof('release-2', () => {})
  const oldScene = SparkData.createDataSet({dataSetName: 'Old', scenarioId: 'SCENE', tables: {}})
  const newScene = SparkData.createDataSet({dataSetName: 'New', scenarioId: 'SCENE', tables: {}})
  let finishOldCheck: () => void = () => {}
  const hold = new Promise<void>(resolve => {finishOldCheck = resolve})
  const recheck = vi.fn(async () => {
    await hold
    return {state: 'BLUEPRINT_ONLY', reason: '旧入口撤下', assertCurrent: () => {}} as const
  })
  const nextRecheck = vi.fn(async () => undefined)
  const resolvePageNavigationReceipt = vi.fn<NonNullable<PageRuntimePoolOptions['resolvePageNavigationReceipt']>>()
    .mockResolvedValueOnce({state: 'READY', publication: original, files, recheck, assertCurrent: () => {}})
    .mockResolvedValueOnce({state: 'READY', publication: next, files, recheck: nextRecheck, assertCurrent: () => {}})
  const loadScenario = vi.fn().mockResolvedValueOnce(oldScene).mockResolvedValueOnce(newScene)
  const {runtime} = await openTool({resolvePageNavigationReceipt, loadScenario})
  try {
    const result = runtime.load().catch((error: unknown) => error)
    await vi.waitFor(() => expect(recheck).toHaveBeenCalledOnce())
    expect(runtime.isLoaded).toBe(false)
    expect(runtime.getDataSet('SCENE')).toBeUndefined()
    expect(oldScene.destroyed).toBe(false)
    await runtime.reload()
    finishOldCheck()
    expect(await result).toMatchObject({message: expect.stringContaining('STALE')})
    expect(oldScene.destroyed).toBe(true)
    expect(runtime.getDataSet('SCENE')).toBe(newScene)
    expect(runtime.source.publicationRef).toBe('release-2')
    expect(runtime.isLoaded).toBe(true)
    expect(newScene.destroyed).toBe(false)
    expect(nextRecheck).toHaveBeenCalledOnce()
  } finally {
    finishOldCheck()
    runtime.dispose()
    if (!oldScene.destroyed) oldScene.destroy()
    if (!newScene.destroyed) newScene.destroy()
  }
})

it('retires the prepared home before another enterprise adopts the same app, node and tool', async () => {
  let enterprise = 'A'
  const sets: ReturnType<typeof SparkData.createDataSet>[] = []
  const {pool, route, runtime} = await openTool({
    resolvePageNavigationReceipt: async () => ({
      state: 'READY', publication: await proof('shared', () => {}), files, assertCurrent() {},
    }),
    preparePageCall: () => ({
      scenarioInputs: {}, assertCurrent: () => {},
      nodeInputs: {declarations: {mode: {type: 'string', fixed: enterprise}}, args: {}},
    }),
    loadScenario: async () => {
      const data = SparkData.createDataSet({dataSetName: 'Scene', scenarioId: 'SCENE', tables: {}})
      sets.push(data)
      return data
    },
  })
  pool.closePageRuntime(runtime.instanceId)
  const pending = await pool.preparePageRuntime(route, () => {})
  if ('unavailable' in pending) throw pending.unavailable
  try {
    pending.assertCurrent(route)
    pool.invalidatePageRuntimes()
    enterprise = 'B'
    const active = pool.getPageRuntime(route)!
    await active.load()
    expect(active.call.pageInputs).toEqual({mode: 'B'})
    pending.adopt()
    expect(pool.getPageRuntime(route)).toBe(active)
    expect(sets[0]?.destroyed).toBe(true)
    expect(sets[1]?.destroyed).toBe(false)
    expect(() => pending.assertCurrent(route)).toThrow('PAGE_RUNTIME_STALE')
  } finally {
    pending.dispose()
    pool.invalidatePageRuntimes()
  }
})

it('rejects a late landing receipt after scope invalidation before any scenario can load', async () => {
  let release: (value: RuntimePageNavigationReceipt) => void = () => {}
  const waiting = new Promise<RuntimePageNavigationReceipt>(resolve => { release = resolve })
  const resolvePageNavigationReceipt = vi.fn(() => waiting)
  const loadScenario = vi.fn(async () => SparkData.createDataSet({dataSetName: 'Scene', scenarioId: 'SCENE', tables: {}}))
  const {pool, route, runtime} = await openTool({resolvePageNavigationReceipt, loadScenario})
  pool.closePageRuntime(runtime.instanceId)
  const prepared = pool.preparePageRuntime(route, () => {})
  await vi.waitFor(() => expect(resolvePageNavigationReceipt).toHaveBeenCalledOnce())
  const publication = await proof('shared', () => {})
  const rejected = expect(prepared).rejects.toThrow('PAGE_RUNTIME_STALE')
  pool.invalidatePageRuntimes()
  release({state: 'READY', publication, files, assertCurrent() {}})
  await rejected
  expect(loadScenario).not.toHaveBeenCalled()
})

it('disposes a published home with an obsolete inherited field before adoption', async () => {
  const text = JSON.stringify([{id:'form',type:'r-form',props:{dataViewKey:'Orders@default' as DataViewKey},
    children:[{id:'field',type:'r-input',props:{dataField:'retired'}}]}])
  const published = files.map(file => file.fileName === 'rule.json' ? {...file, text} : file)
  const original = await proof('release', () => {})
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  const sha256 = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,'0')).join('')
  const manifest = {...original.manifest, files:original.manifest.files.map(file =>
    file.fileName === 'rule.json' ? {...file, sha256} : file)}
  const data = DataSet.fromJson({scenarioId:'SCENE', tables:{Orders:{columns:[{name:'id',type:'string'}],views:{default:{}}}}})
  const {pool, route, runtime} = await openTool({
    resolvePageNavigationReceipt:async () => ({state:'READY',files:published,publication:{...original,manifest},assertCurrent(){}}),
    loadScenario:async () => data,
  })
  pool.closePageRuntime(runtime.instanceId)
  try {
    await expect(pool.preparePageRuntime(route, () => {})).rejects.toThrow('找不到视图输出字段 retired')
    expect(data.destroyed).toBe(true)
  } finally {pool.invalidatePageRuntimes()}
})

it('transfers a valid home once and leaves disposal to its new owner', async () => {
  const {pool, route, runtime} = await openTool({
    resolvePageNavigationReceipt: async () => ({
      state: 'READY', publication: await proof('shared', () => {}), files, assertCurrent() {},
    }),
    loadScenario: async () => SparkData.createDataSet({dataSetName: 'Scene', scenarioId: 'SCENE', tables: {}}),
  })
  pool.closePageRuntime(runtime.instanceId)
  const pending = await pool.preparePageRuntime(route, () => {})
  if ('unavailable' in pending) throw pending.unavailable
  pending.assertCurrent(route)
  pending.adopt()
  pending.dispose()
  const active = pool.getPageRuntime(route)!
  expect(active.isLoaded).toBe(true)
  pool.closePageRuntime(active.instanceId)
  pending.adopt()
  const reopened = pool.getPageRuntime(route)!
  expect(reopened.instanceId).not.toBe(active.instanceId)
  pool.invalidatePageRuntimes()
})

it.each(['distinct','duplicate','disabled parent','late'])('requires a unique page node across branches: %s',async mode=>{
  const node={id:'NODE',title:'Tool',path:'/tool',blueprintScenarioId:'SCENE',tool:{projectId:'APP',pageId:'TOOL'}}
  const tree=(id:string)=>({projectId:'APP',title:'App',childPlacement:'header' as const,items:[
    node,{id:'GROUP',title:'Group',disabled:mode==='disabled parent',children:[
      {...node,id,path:'/other?scenarioInputs=%7B%22SCENE%22%3A%7B%22id%22%3A2%7D%7D'},
    ]},
  ]})
  const navigation=tree(mode==='distinct'||mode==='late'?'OTHER':'NODE')
  const publication=await proof('release-1',()=>{})
  const receipt=vi.fn<NonNullable<PageRuntimePoolOptions['resolvePageNavigationReceipt']>>()
    .mockResolvedValue({state:'READY',publication,files,assertCurrent(){}})
  const load=vi.fn(async()=>SparkData.createDataSet({dataSetName:'Scene',scenarioId:'SCENE',tables:{}}))
  const opening=openTool({readNavTree:()=>navigation,resolvePageNavigationReceipt:receipt,loadScenario:load})
  if(mode==='duplicate'||mode==='disabled parent'){
    await expect(opening).rejects.toThrow('缺少配置页调用')
    expect(receipt).not.toHaveBeenCalled()
    expect(load).not.toHaveBeenCalled()
    return
  }
  const {pool,route,runtime}=await opening
  try{
    await runtime.load()
    expect(pool.getPageRuntime(route)).toBe(runtime)
    expect(receipt).toHaveBeenCalledOnce()
    expect(load).toHaveBeenCalledOnce()
    if(mode==='late'){
      const original=runtime.getDataSet('SCENE')!
      pool.acceptApplicationNavigation(tree('NODE'))
      pool.acceptApplicationNavigation(navigation)
      expect(pool.getPageRuntime(route)).toBeUndefined()
      expect(()=>original.formalQueryGuard?.()).toThrow('蓝图工具绑定已改变')
    }
  }finally{runtime.dispose()}
})

it.each(['preserve','override','omit','inject','extra','late','host','changedHost'])('checks node arguments with a publication resolver: %s',async mode=>{
  const queryFor=(params:Record<string,unknown>)=>`?scenarioInputs=${encodeURIComponent(JSON.stringify({SCENE:params}))}`
  const fixed=queryFor({enabled:false,count:0,empty:null})
  const incoming=mode==='override'?queryFor({enabled:true})
    :mode==='omit'||mode==='extra'?'':fixed
  const tree=(query:string)=>({projectId:'APP',title:'App',childPlacement:'header' as const,items:[
    {id:'NODE',title:'Tool',path:`/tool${query}`,blueprintScenarioId:'SCENE',tool:{projectId:'APP',pageId:'TOOL'}},
  ]})
  const registered=tree(mode==='host'?`${fixed}&viewInputs=%7B%7D`:mode==='inject'?'':mode==='extra'?'?additionalScenarioIds=EXTRA':fixed)
  const publication=await proof('release-1',()=>{})
  const resolve=vi.fn(async()=>publication)
  const load=vi.fn(async()=>SparkData.createDataSet({dataSetName:'Scene',scenarioId:'SCENE',tables:{}}))
  const opening=openTool({readNavTree:()=>registered,resolvePagePublication:resolve,loadScenario:load},incoming)
  if(mode!=='preserve'&&mode!=='late'&&mode!=='changedHost'){
    await expect(opening).rejects.toThrow('缺少配置页调用')
    expect(resolve).not.toHaveBeenCalled()
    expect(load).not.toHaveBeenCalled()
    return
  }
  const {pool,runtime,route}=await opening
  try{
    await runtime.load()
    expect(runtime.call.scenarioInputs?.['SCENE']).toEqual({enabled:false,count:0,empty:null})
    if(mode==='late'||mode==='changedHost'){
      pool.acceptApplicationNavigation(tree(mode==='late'?'':`${fixed}&nodeInputs=%7B%7D`))
      expect(pool.getPageRuntime(route)).toBeUndefined()
      expect(()=>runtime.getDataSet('SCENE')?.formalQueryGuard?.()).toThrow('蓝图工具绑定已改变')
    }
  }finally{runtime.dispose()}
})

it('retires the original call when an explicit companion is removed from a manifest-only entry',async()=>{
  const query='?additionalScenarioIds=EXTRA'
  const tree=(path:string)=>({projectId:'APP',title:'App',childPlacement:'header' as const,items:[
    {id:'NODE',title:'Tool',path,blueprintScenarioId:'SCENE',tool:{projectId:'APP',pageId:'TOOL'}},
  ]})
  const publication=await proof('release-1',()=>{},['SCENE','EXTRA'])
  const {pool,runtime,route}=await openTool({
    readNavTree:()=>tree(`/tool${query}`),resolvePagePublication:async()=>publication,
    loadScenario:async({scenarioId})=>SparkData.createDataSet({dataSetName:scenarioId,scenarioId,tables:{}}),
  },query)
  try{
    await runtime.load()
    const extra=runtime.getDataSet('EXTRA')!
    pool.acceptApplicationNavigation(tree('/tool'))
    expect(pool.getPageRuntime(route)).toBeUndefined()
    expect(()=>extra.formalQueryGuard?.()).toThrow('蓝图工具绑定已改变')
  }finally{runtime.dispose()}
})

it.each(['valid','foreign','invalid','replaced','version','revision'])('checks the whole pagedata group before loading scenarios: %s',async mode=>{
  const ids=['SCENE','EXTRA']
  const base=await proof('release-1',()=>{},ids)
  const pagedata=await Promise.all(ids.map(async scenarioId=>{
    const extra=scenarioId==='EXTRA'
    const text=JSON.stringify({scenarioId:extra&&mode==='foreign'?'SCENE':scenarioId,tables:extra&&mode==='invalid'?null:{}})
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
    const sha256=Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('')
    return {scenarioId,version:extra&&mode==='version'?2:1,fileName:'1__pagedata.json',text,sha256,
      sourceRevision:extra&&mode==='revision'?'':'working-1'}
  }))
  const original=pagedata[1]!.text
  const publication={...base,manifest:{schemaVersion:1 as const,pageId:'TOOL',scenarioIds:ids,
    files:base.manifest.files,sourceRevision:'release-1',pagedata}}
  const loadScenario=vi.fn<NonNullable<PageRuntimePoolOptions['loadScenario']>>(async command=>{
    if(mode==='replaced')pagedata[1]!.text='changed after check'
    return SparkData.createDataSet({scenarioId:command.scenarioId,dataSetName:command.scenarioId,tables:{}})
  })
  const {runtime}=await openTool({resolvePagePublication:async()=>publication,loadScenario},'?additionalScenarioIds=EXTRA')
  try{
    if(mode!=='valid'&&mode!=='replaced'){
      await expect(runtime.load()).rejects.toThrow(/PAGE_PUBLICATION/)
      expect(loadScenario).not.toHaveBeenCalled()
      return
    }
    await runtime.load()
    expect(loadScenario).toHaveBeenCalledTimes(2)
    const extra=loadScenario.mock.calls.find(([command])=>command.scenarioId==='EXTRA')?.[0].pagedata
    expect(extra?.text).toBe(original)
    expect(runtime.source.publicationRef).toBe('release-1')
  }finally{runtime.dispose()}
})

it.each(files)('delivers the checked $fileName even when the batch buffer is reused',async file=>{
  let batch:string[]=[]
  let index=-1
  const publication=await proof('release-1',()=>{
    if(index>=0)queueMicrotask(()=>{batch[index]=file.fileName==='rule.json'?'[{"type":"r-text"}]':'changed'})
  })
  const {runtime}=await openTool({
    resolvePagePublication:async()=>publication,
    readPageFiles:async commands=>{
      batch=commands.map(command=>files.find(item=>item.fileName===command.fileName)!.text)
      index=commands.findIndex(command=>command.fileName===file.fileName)
      return batch
    },
    loadScenario:async({scenarioId})=>SparkData.createDataSet({scenarioId,dataSetName:scenarioId,tables:{}}),
  })
  try{
    await runtime.load()
    expect(batch[index]).not.toBe(file.text)
    expect(runtime.tool.getFileText(file.fileName)).toBe(file.text)
  }finally{runtime.dispose()}
})

it('keeps the original file digests while waiting for the versioned batch',async()=>{
  const initial=await proof('release-1',()=>{})
  const entries=initial.manifest.files.map(item=>({...item}))
  const publication={...initial,manifest:{...initial.manifest,files:entries}}
  const loadScenario=vi.fn<NonNullable<PageRuntimePoolOptions['loadScenario']>>(async({scenarioId})=>
    SparkData.createDataSet({scenarioId,dataSetName:scenarioId,tables:{}}))
  const {runtime}=await openTool({
    resolvePagePublication:async()=>publication,loadScenario,
    readPageFiles:async commands=>{
      const text='/* later revision */'
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
      entries.find(item=>item.fileName==='script.js')!.sha256=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('')
      return commands.map(command=>command.fileName==='script.js'?text:command.fileName==='rule.json'?'[]':'')
    },
  })
  try{
    await expect(runtime.load()).rejects.toThrow('PAGE_PUBLICATION_PROOF_CONFLICT')
    expect(loadScenario).not.toHaveBeenCalled()
  }finally{runtime.dispose()}
})

it.each(['manifest', 'receipt'])('%s preserves the original page if a conflicting publication returns during route refresh', async kind => {
  const original = await proof('one', () => {})
  const conflicting = {...await proof('changed', () => {}), publicationRef: original.publicationRef}
  const next = await proof('two', () => {})
  let active = original
  const third = await proof('three', () => {})
  const read = vi.fn(async () => {
    const selected = active
    if (selected === next) active = third
    return selected
  })
  const render = vi.fn()
  const refreshRoutes = vi.fn(async () => {active = original})
  const {pool, runtime, route} = await openTool({
    refreshRoutes,
    ...(kind === 'manifest' ? {resolvePagePublication: read}
      : {resolvePageNavigationReceipt: async () => ({state: 'READY' as const, files,
        publication: await read(), assertCurrent: () => {}})}),
    pageComponent: defineComponent({setup(_, {expose}) {expose({reload: render}); return () => h('div')}}),
    loadScenario: async () => SparkData.createDataSet({dataSetName: 'Scene', scenarioId: 'SCENE', tables: {}}),
  })
  await runtime.load()
  const data = runtime.getDataSet('SCENE')
  const component = pool.getPageRuntimeView(route)
  if (!component) throw Error('缺少原页面')
  const wrapper = mount(component)
  const draft = {isDirty: true, subscribe: () => () => {}}
  try {
    const reload: unknown = Reflect.get(wrapper.vm, 'reload')
    if (typeof reload !== 'function') throw Error('缺少刷新入口')
    active = conflicting
    await expect(pool.checkPublishedPageConfiguration(route, 'TOOL')).resolves.toBe('conflict')
    active = next
    runtime.setExternalDirtySource('draft', draft)
    await expect(Reflect.apply(reload, wrapper.vm, [])).rejects.toThrow('PAGE_RUNTIME_DIRTY')
    expect(refreshRoutes).not.toHaveBeenCalled()
    draft.isDirty = false
    await expect(Reflect.apply(reload, wrapper.vm, [])).rejects.toThrow('PAGE_PUBLICATION_SNAPSHOT_CONFLICT')
    expect(runtime.getDataSet('SCENE')).toBe(data)
    expect(data?.destroyed).toBe(false)
    expect(render).not.toHaveBeenCalled()
    await expect(pool.checkPublishedPageConfiguration(route, 'TOOL')).resolves.toBe('conflict')
    refreshRoutes.mockImplementation(async () => {})
    active = next
    read.mockClear()
    await Reflect.apply(reload, wrapper.vm, [])
    expect(data?.destroyed).toBe(true)
    expect(runtime.source.publicationRef).toBe('two')
    expect(render).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledTimes(1)
    await expect(pool.checkPublishedPageConfiguration(route, 'TOOL')).resolves.toBe('updated')
    await Reflect.apply(reload, wrapper.vm, [])
    expect(runtime.source.publicationRef).toBe('three')
    expect(render).toHaveBeenCalledTimes(2)
    await expect(pool.checkPublishedPageConfiguration(route, 'TOOL')).resolves.toBe('current')
  } finally {draft.isDirty = false; wrapper.unmount(); pool.disposePageRuntimes()}
})

it('isolates validated inputs for two nodes sharing a published page and scene', async () => {
  const page = defineComponent({render: () => h('div')})
  const tool = {projectId:'APP',pageId:'TOOL'}
  const items = ['pending','all'].map(id=>({id,title:id,path:`/${id}`,tool,blueprintScenarioId:'SCENE'}))
  const router = createRouter({history:createMemoryHistory(),routes:items.map(item=>({
    path:item.path,component:page,meta:{type:'config-page',nodeId:item.id,tool,blueprintScenarioId:'SCENE'},
  }))})
  const publication = await proof('same-release',()=>{})
  const receipts:string[] = []
  const loaded:DataSet[] = []
  let rejected: 'wrong-file'|'missing-view'|undefined
  let failedScene:DataSet | undefined
  let supplied:Record<string,unknown> = {limit:0,expanded:false,note:null}
  const pool = new PageRuntimePool({
    pageComponent:page,readPageFile:undefined,refreshRoutes:async()=>undefined,
    readCurrentRoute:()=>router.currentRoute.value,
    readNavTree:()=>({title:'App',childPlacement:'header',items}),
    preparePageCall:route=>{
      const node = route.meta['nodeId']
      const viewKey = node === 'pending' ? 'SCENE@Orders@default' : rejected==='missing-view' ? 'SCENE@Orders@missing' : 'SCENE@Orders@archive'
      return {scenarioInputs:{},assertCurrent(){},nodeInputs:{args:supplied,declarations:{
        mode:{type:'string',fixed:node,viewKey},limit:{type:'number',required:true,viewKey},
        note:{type:'string',nullable:true,viewKey},expanded:{type:'boolean',defaultValue:true},
      }}}
    },
    resolvePageNavigationReceipt:async command=>{
      receipts.push(command.nodeId)
      if(rejected==='wrong-file')return {state:'READY',publication,
        files:files.map(file=>file.fileName==='rule.json'?{...file,text:'[{}]'}:file),assertCurrent(){}}
      return {state:'READY',publication,files,assertCurrent(){}}
    },
    loadScenario:async()=>{
      const data=SparkData.createDataSet({dataSetName:'Scene',scenarioId:'SCENE',tables:{Orders:{
        tableName:'Orders',columns:[{name:'id',type:'string',isPrimaryKey:true},{name:'status',type:'string'}],
        api:{list:{url:'/orders',method:'GET'}},views:{
        default:{queryContext:{limit:12}},archive:{queryContext:{limit:21,note:'preset'}},
      }}}})
      if(rejected) failedScene=data
      else loaded.push(data)
      return data
    },
  })
  const open=()=>pool.getPageRuntime(router.currentRoute.value)!
  try {
    await router.push('/pending')
    const first=open()
    await first.load()
    const original=first.resolveView('SCENE@Orders@default')!
    expect(first.call.pageInputs).toStrictEqual({expanded:false})
    expect(original.queryContext).toStrictEqual({mode:'pending',limit:0,note:null})
    expect(first.resolveView('SCENE@Orders@archive')?.queryContext).toStrictEqual({limit:21,note:'preset'})

    const readFirst=vi.spyOn(original.crud,'list').mockResolvedValue({
      success:true,data:{rows:[{id:'K',status:'pending'}],total:1},
    })
    await original.loadFromServer()
    expect(original.rows[0]?.['status']).toBe('pending')
    await router.push('/all')
    supplied={limit:Infinity}
    expect(open).toThrow('nodeInputs.args["limit"]')
    supplied={limit:false}
    expect(open).toThrow('nodeInputs.args["limit"]')
    supplied={limit:0,mode:'pending'}
    expect(open).toThrow('nodeInputs.args["mode"]')
    expect(receipts).toEqual(['pending'])
    expect(loaded).toHaveLength(1)
    expect(pool.getPageRuntimeNames()).toHaveLength(1)

    supplied={limit:5}
    const prepare = () => pool.preparePageRuntime(router.currentRoute.value,()=>{})
    rejected='wrong-file'
    await expect(prepare()).rejects.toThrow(/PAGE_PUBLICATION/)
    expect(failedScene).toBeUndefined()
    rejected='missing-view'
    await expect(prepare()).rejects.toThrow('SCENE@Orders@missing')
    expect(failedScene?.destroyed).toBe(true)
    expect(pool.getPageRuntimeNames()).toHaveLength(1)
    expect(original.rows[0]?.['status']).toBe('pending')
    rejected=undefined
    const second=open()
    await second.load()
    expect(second.instanceId).not.toBe(first.instanceId)
    expect(second.source.publicationRef).toBe(first.source.publicationRef)
    expect(second.call.pageInputs).toStrictEqual({expanded:true})
    expect(second.resolveView('SCENE@Orders@archive')?.queryContext).toStrictEqual({mode:'all',limit:5,note:'preset'})
    expect(second.resolveView('SCENE@Orders@default')?.queryContext).toStrictEqual({limit:12})
    expect(loaded[1]).not.toBe(loaded[0])
    const archive=second.resolveView('SCENE@Orders@archive')!
    const readSecond=vi.spyOn(archive.crud,'list').mockResolvedValue({
      success:true,data:{rows:[{id:'K',status:'closed'}],total:1},
    })
    await archive.loadFromServer()
    expect(archive.rows[0]?.['status']).toBe('closed')
    expect(original.rows[0]?.['status']).toBe('pending')
    readSecond.mockImplementationOnce(async()=>{
      pool.acceptApplicationNavigation({projectId:'APP',title:'App',childPlacement:'header',
        items:items.filter(item=>item.id==='pending')})
      return {success:true,data:{rows:[{id:'K',status:'late'}],total:1}}
    })
    await expect(archive.loadFromServer()).rejects.toThrow('蓝图工具绑定已改变')
    expect(archive.rows[0]?.['status']).toBe('closed')
    expect(open()).toBeUndefined()
    pool.closePageRuntime(second.instanceId)
    expect(loaded[1]?.destroyed).toBe(true)
    await router.push('/pending')
    expect(open()).toBe(first)
    expect(first.resolveView('SCENE@Orders@default')).toBe(original)
    expect(original.queryContext).toStrictEqual({mode:'pending',limit:0,note:null})
    expect(original.rows[0]?.['status']).toBe('pending')
    await original.loadFromServer()
    expect(readFirst).toHaveBeenCalledTimes(2)
    expect(readSecond).toHaveBeenCalledTimes(2)
    expect(receipts).toEqual(['pending','all','all','all'])
    expect(loaded).toHaveLength(2)
  } finally {pool.invalidatePageRuntimes()}
})

it.each(['preview:temporary','working:APP:TOOL:1'])('stops %s before reading published files or scenarios',async revision=>{
  const initial=await proof(revision,()=>{})
  const readPageFiles=vi.fn<NonNullable<PageRuntimePoolOptions['readPageFiles']>>(async commands=>
    commands.map(command=>command.fileName==='rule.json'?'[]':''))
  const loadScenario=vi.fn<NonNullable<PageRuntimePoolOptions['loadScenario']>>(async({scenarioId})=>
    SparkData.createDataSet({scenarioId,dataSetName:scenarioId,tables:{}}))
  const {runtime,pool}=await openTool({
    resolvePagePublication:async()=>({...initial,publicationRef:'release-1'}),readPageFiles,loadScenario,
  })
  try{
    await expect(runtime.load()).rejects.toThrow('PAGE_RUNTIME_SOURCE_CONFLICT')
    expect(readPageFiles).not.toHaveBeenCalled()
    expect(loadScenario).not.toHaveBeenCalled()
    expect(runtime.isLoaded).toBe(false)
  }finally{pool.invalidatePageRuntimes()}
})

it.each(['node','scene','tool','during','retired','background'])(
  'keeps a published order invocation on its original node when route metadata is reused (%s)',async mode=>{
    const page=defineComponent({render:()=>h('div')})
    const tool={projectId:'APP',pageId:'TOOL'}
    const items=['query','dispatch'].map(id=>({id,title:id,path:'/orders',tool,blueprintScenarioId:'SCENE'}))
    const router=createRouter({history:createMemoryHistory(),routes:[{path:'/orders',component:page,
      meta:{type:'config-page',nodeId:'query',tool:{...tool},blueprintScenarioId:'SCENE'}}]})
    await router.push('/orders')
    const route=router.currentRoute.value
    const publication=await proof('shared',()=>{})
    const receipts:string[]=[]
    const loadScenario=vi.fn(async()=>SparkData.createDataSet({dataSetName:'Scene',scenarioId:'SCENE',tables:{
      Orders:{tableName:'Orders',columns:[{name:'id',type:'string',isPrimaryKey:true},{name:'status',type:'string'}],
        api:{list:{url:'/orders',method:'GET'}},views:{default:{}}}}}))
    const pool=new PageRuntimePool({
      pageComponent:page,readPageFile:undefined,refreshRoutes:async()=>undefined,loadScenario,
      readCurrentRoute:()=>route,readNavTree:()=>({title:'App',childPlacement:'header',items}),
      preparePageCall:target=>({scenarioInputs:{},assertCurrent(){},nodeInputs:{args:{},
        declarations:{mode:{type:'string',fixed:target.meta['nodeId']}}}}),
      resolvePageNavigationReceipt:async command=>{
        receipts.push(command.nodeId)
        if(mode==='during'&&receipts.length===1)route.meta['nodeId']='dispatch'
        return {state:'READY',publication,files,assertCurrent(){}}
      },
    })
    try{
      const original=pool.getPageRuntime(route)!
      expect(original.call.pageInputs).toEqual({mode:'query'})
      if(mode==='retired'||mode==='background'){
        await original.load()
        const view=original.resolveView('SCENE@Orders@default')!
        const query=vi.spyOn(view.crud,'list').mockResolvedValue({success:true,data:{rows:[{id:'K',status:'query'}],total:1}})
        route.meta['nodeId']='dispatch'
        pool.acceptApplicationNavigation({projectId:'APP',title:'App',childPlacement:'header',
          items:mode==='retired'?items.slice(1):items})
        if(mode==='retired'){
          await expect(view.loadFromServer()).rejects.toThrow('蓝图工具绑定已改变')
          expect(query).not.toHaveBeenCalled()
        }else{
          await view.loadFromServer()
          expect(view.rows[0]?.['status']).toBe('query')
          expect(view.queryContext).not.toHaveProperty('mode')
        }
      }else{
        if(mode==='node')route.meta['nodeId']='dispatch'
        if(mode==='scene')route.meta['blueprintScenarioId']='OTHER'
        if(mode==='tool')Object.assign(route.meta['tool']??{},{pageId:'OTHER'})
        await expect(original.load()).rejects.toThrow('PAGE_RUNTIME_STALE')
        expect(loadScenario).not.toHaveBeenCalled()
      }
      expect(receipts).toEqual(['retired','background','during'].includes(mode)?['query']:[])
      Object.assign(route.meta,{nodeId:'dispatch',blueprintScenarioId:'SCENE',tool:{...tool}})
      const next=pool.getPageRuntime(route)!
      await next.load()
      expect(next.instanceId).not.toBe(original.instanceId)
      expect(next.call.pageInputs).toEqual({mode:'dispatch'})
      expect(receipts.at(-1)).toBe('dispatch')
      pool.closePageRuntime(original.instanceId)
      expect(next.isLoaded).toBe(true)
    }finally{pool.invalidatePageRuntimes()}
  })
