import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, markRaw } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Spark, SparkPageRenderer } from '@spark-appworks/spark-component'
import { RequestState, SparkData } from '@spark-appworks/spark-data'
import { PageRuntime, PageTool } from '@spark-appworks/spark-project-model'

const routeSnapshot = {path: '/pages/test', fullPath: '/pages/test', name: 'test', params: {}, query: {}, hash: ''}
const ownedRuntimes: PageRuntime[] = []

afterEach(() => {
  for (const runtime of ownedRuntimes.splice(0)) if (!runtime.destroyed) runtime.dispose()
})

describe('configured DataView query completion', () => {
  const script = `function loaded({view, dataViewKey, signal}) {
    view.queryContext = {count: (view.queryContext.count || 0) + 1, key: dataViewKey, aborted: signal.aborted,
      current: view.currentRow && view.currentRow.id};
  }`
  type FixtureOptions = Readonly<{scenarioIds?: string[]; autoLoad?: boolean; loadDeferred?: 'before-mount' | 'after-load' | 'after-startup'}>
  async function fixture(scriptText = script, {scenarioIds = ['one'], autoLoad = false, loadDeferred}: FixtureOptions = {}) {
    const tool = markRaw(new PageTool({pageId: 'completion'}))
    tool.hydrateFileText('rule.json', '[]'); tool.hydrateFileText('script.js', scriptText); tool.markLoaded()
    const runtime = markRaw(new PageRuntime({tool, scenarioIds, deferredScenarioIds: loadDeferred ? ['late'] : [], mainScenarioId: scenarioIds[0]!,
      loadScenario: async scenarioId => SparkData.createDataSet({scenarioId, dataSetName: 'Completion', tables: {Internal: {
        tableName: 'Internal', resourceType: 'static-data', modelBinding: {modelId: 'M', modelName: 'Items'},
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}], views: {default: {
          rows: [{id: scenarioId}], onRequestComplete: 'loaded', autoCurrentFirst: true, autoLoad,
        }},
      }}}),
    }))
    ownedRuntimes.push(runtime)
    const router = createRouter({history: createMemoryHistory(), routes: [{path: '/', component: defineComponent({render: () => h('div')})}]})
    await router.push('/'); await router.isReady()
    const onRuntimeError = vi.fn()
    if (loadDeferred === 'before-mount') await runtime.ensureScenarioLoaded('late')
    const wrapper = mount(SparkPageRenderer, {props: {pageRuntime: runtime, routeSnapshot, onRuntimeError,
      afterLoad: async () => {if (loadDeferred === 'after-load') await runtime.ensureScenarioLoaded('late')}},
      global: {plugins: [Spark.createPlugin(), router]}, slots: {content: () => h('div', 'ready')}})
    await flushPromises()
    return {runtime, wrapper, onRuntimeError, view: runtime.resolveView(`${scenarioIds[0]}@Items@default`)!}
  }

  it.each([false, true])('does not run a page completion script after the Loaded observer changes its filter (%s)', async restored => {
    const {wrapper, view, onRuntimeError} = await fixture()
    const switchFilter = (state: RequestState) => {
      if (state !== RequestState.Loaded) return
      view.events.off('requestStateChanged', switchFilter)
      const before = view.filterExpression
      view.filterExpression = {field: 'id', operator: 'eq', value: 'another scope'}
      if (restored) view.filterExpression = before
    }
    try {
      view.events.on('requestStateChanged', switchFilter)
      await expect(view.requestRefresh({defer:false})).resolves.toMatchObject({success:false, refreshStatus:'invalidated'})
      expect(view.queryContext['count']).toBeUndefined()
      await view.refresh()
      expect(view.queryContext['count']).toBe(1)
      expect(onRuntimeError).not.toHaveBeenCalled()
    } finally {wrapper.unmount()}
  })

  it('runs for accepted queries in the right space/model/view, and detaches on release', async () => {
    const {runtime, wrapper, view, onRuntimeError} = await fixture(script, {scenarioIds: ['one', 'two']})
    try {
      expect(view.queryContext).toEqual({}) // hydration is not a request
      await view.refresh(); await flushPromises()
      expect(view.queryContext).toMatchObject({count: 1, key: 'one@Items@default', current: 'one', aborted: false})
      const other = runtime.resolveView('two@Items@default')!
      expect(other.queryContext).toEqual({})
      await other.refresh(); await view.refresh(); await flushPromises()
      expect(other.queryContext).toMatchObject({count: 1, key: 'two@Items@default', current: 'two'})
      expect(view.queryContext['count']).toBe(2)
      const named = view.dataTable!.getOrCreateView('named')
      named.configure({onRequestComplete: 'loaded'})
      await named.refresh(); await flushPromises()
      expect(named.queryContext).toMatchObject({count: 1, key: 'one@Items@named'})
      view.onRequestComplete = ''
      await view.refresh()
      expect(view.queryContext['count']).toBe(2)
      expect(onRuntimeError).not.toHaveBeenCalled()
      wrapper.unmount()
      expect(named.events.listenerCount('requestCompleted')).toBe(0)
      await named.refresh()
      expect(named.queryContext['count']).toBe(1)
    } finally {if (wrapper.exists()) wrapper.unmount()}
  })

  it('binds the handler before the initial automatic query', async () => {
    const {wrapper, view} = await fixture(script, {autoLoad: true})
    try {expect(view.queryContext).toMatchObject({count: 1, key: 'one@Items@default'})}
    finally {wrapper.unmount()}
  })

  it.each(['before-mount', 'after-load', 'after-startup'] as const)('preserves caller-owned queries for a deferred scenario loaded %s', async loadDeferred => {
    const {runtime, wrapper, onRuntimeError, view: main} = await fixture(script, {scenarioIds: ['one', 'late'], autoLoad: true, loadDeferred})
    try{
      expect(main.queryContext).toMatchObject({count: 1, key: 'one@Items@default'})
      expect(runtime.getDataSet('late') !== undefined).toBe(loadDeferred !== 'after-startup')
      const dataSet=await runtime.ensureScenarioLoaded('late')
      const view=dataSet.getView('Internal')!
      expect(view.queryContext).toEqual({})
      await view.refresh()
      expect(view.queryContext).toMatchObject({count:1,key:'late@Items@default',current:'late'})
      expect(onRuntimeError).not.toHaveBeenCalled()
      wrapper.unmount()
      await view.refresh()
      expect(view.queryContext['count']).toBe(1)
    }finally{if(wrapper.exists())wrapper.unmount()}
  })

  it.each(['missing', 'sync', 'async'])('reports %s handlers without turning accepted data into a query failure', async mode => {
    const text = mode === 'missing' ? '' : `${mode === 'async' ? 'async ' : ''}function loaded() { throw new Error('completion failed') }`
    const {wrapper, view, onRuntimeError} = await fixture(text)
    try {
      await view.refresh(); await flushPromises()
      expect(view.requestState).toBe(RequestState.Loaded)
      expect(view.loadingError).toBeNull()
      expect(view.rows).toHaveLength(1)
      expect(onRuntimeError).toHaveBeenCalledTimes(1)
      expect(onRuntimeError).toHaveBeenCalledWith(expect.objectContaining({phase: 'script-function',
        message: expect.stringContaining(mode === 'missing' ? 'DATA_VIEW_COMPLETION_HANDLER' : 'completion failed')}))
    } finally {wrapper.unmount()}
  })

  it('aborts the page signal for a pending handler on unmount', async () => {
    const {wrapper, view, onRuntimeError} = await fixture(`async function loaded({view, signal}) {
      view.queryContext = {signal};
      await new Promise(resolve => signal.addEventListener('abort', resolve, {once:true}));
      if (signal.aborted) return;
      throw new Error('released handler ran');
    }`)
    await view.refresh(); await flushPromises()
    const signal = view.queryContext['signal']
    if (!(signal instanceof AbortSignal)) throw new Error('Expected the page abort signal')
    expect(signal.aborted).toBe(false)
    wrapper.unmount(); await flushPromises()
    expect(signal.aborted).toBe(true)
    expect(onRuntimeError).not.toHaveBeenCalled()
  })
})
