import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { flushPromises } from '@vue/test-utils'
import { buildPageService } from '../../../packages/spark-component/src/page/services/buildPageService'
import { buildPageContext } from '../../../packages/spark-component/src/page/context/buildPageContext'
import { compileFunctions } from '../../../packages/spark-component/src/page/createSandbox'
import { createPageComponentRegistry } from '../../../packages/spark-component/src/page/context/page-component-registry'
import type { PageDialogOptions, PageDialogResult, PageServiceCapability } from '@spark-appworks/spark-component'
import { SparkData } from '@spark-appworks/spark-data'
import { PageRuntime, PageTool } from '@spark-appworks/spark-project-model'
import type { DataSet } from '@spark-appworks/spark-data'
import { DataSpaceQueryTable } from '@spark-appworks/spark-data'
import { DataSpaceQueryContext } from '@spark-appworks/spark-data'

const mockPageService: PageServiceCapability = {
  copyText: vi.fn(async () => {}),
  showDialog: vi.fn(async (_options: PageDialogOptions): Promise<PageDialogResult> => 'close'),
  selectEntities: vi.fn(async () => []),
  browseFiles: vi.fn(async () => []),
  downloadFile: vi.fn(async () => {}),
  openUrl: vi.fn(async () => {}),
  assignUrl: vi.fn(async () => {}),
  replaceUrl: vi.fn(async () => {}),
  toggleFullscreen: vi.fn(async () => {}),
  readDesktopNotificationPermission: () => 'unsupported' as const,
  requestDesktopNotificationPermission: vi.fn(async () => 'unsupported' as const),
  showDesktopNotification: vi.fn(async () => {}),
  uploadFiles: vi.fn(async () => []),
  showMessage: vi.fn(),
  showConfirm: vi.fn(async () => true),
  showPrompt: vi.fn(async () => null),
  showAlert: vi.fn(async () => {}),
  showLoading: vi.fn(),
  navigate: vi.fn(),
}

function contextRuntime(dataSet?: DataSet): PageRuntime {
  const tool = new PageTool({ pageId: 'tool' })
  tool.hydrateFileText('rule.json', '[]')
  tool.markLoaded()
  const scenarioId = dataSet?.scenarioId
  if (dataSet !== undefined && scenarioId === undefined) throw new Error('fixture requires scenarioId')
  return new PageRuntime({ tool, scenarioIds: scenarioId === undefined ? [] : [scenarioId],
    loadScenario: async () => { if (dataSet === undefined) throw new Error('unexpected scene'); return dataSet } })
}

describe('PageContext $components (metadata only)', () => {
  async function waitForSelectorDialog(): Promise<ParentNode> {
    await vi.waitFor(() => expect(document.querySelector('.el-overlay .r-selector-body')).not.toBeNull())
    const body = document.querySelector('.el-overlay .r-selector-body')
    if (!body) throw new Error('standard selector dialog did not open')
    return body.closest('.el-dialog') ?? document.body
  }

  async function clickSelectorButton(text: string): Promise<void> {
    const dialog = await waitForSelectorDialog()
    const button = Array.from(dialog.querySelectorAll('button')).find(item => item.textContent?.trim() === text)
    if (!button) throw new Error(`standard selector button missing: ${text}`)
    button.click()
    await vi.waitFor(() => expect(document.querySelector('.el-overlay .r-selector-body')).toBeNull())
  }

  it('distinguishes dismissing the standard selector from confirming an empty selection', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const service = buildPageService(router)
    const prompt = vi.spyOn(window, 'prompt')
    const options = { options: [{ label: '张三', value: 'U1' }], currentValue: 'U1' }
    try {
      const dismissed = service.selectEntities(options)
      await clickSelectorButton('取消')
      await expect(dismissed).resolves.toBeNull()

      const emptied = service.selectEntities({ options: options.options })
      await clickSelectorButton('确定')
      await expect(emptied).resolves.toEqual([])

      const emptyCandidates = service.selectEntities({ options: [], currentValue: [] })
      await clickSelectorButton('确定')
      await expect(emptyCandidates).resolves.toEqual([])
      expect(prompt).not.toHaveBeenCalled()
    } finally {
      prompt.mockRestore()
      const leftover = Array.from(document.querySelectorAll('button')).find(item => item.textContent?.trim() === '取消')
      leftover?.click()
    }
  })

  it('compiled scripts await the default clipboard write', async () => {
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    const writeText = vi.fn(async (_text: string) => {})
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    try {
      const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
      const runtime = contextRuntime()
      const context = buildPageContext({ pageRuntime: runtime, signal: new AbortController().signal,
        pageRoute: { path: '/', fullPath: '/', params: {}, query: {}, name: '', hash: '' },
        pageContainer: ref<HTMLElement | null>(null), pageService: buildPageService(router) })
      const fns = compileFunctions('var copy = async function(text) { await $page.copyText(text); return true }', context)

      await expect(fns['copy']!('hello clipboard')).resolves.toBe(true)
      expect(writeText).toHaveBeenCalledWith('hello clipboard')
      runtime.dispose()
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard)
      else Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  it('waits for native clipboard writing and propagates its rejection without retrying', async () => {
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    let rejectWrite: ((reason?: unknown) => void) | undefined
    const nativeError = new Error('native clipboard denied')
    const writeText = vi.fn(() => new Promise<void>((_resolve, reject) => { rejectWrite = reject }))
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    try {
      const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
      const pending = buildPageService(router).copyText('native text')
      let settled = false
      const observed = pending.then(
        () => { settled = true },
        error => { settled = true; throw error },
      )

      expect(writeText).toHaveBeenCalledTimes(1)
      expect(writeText).toHaveBeenCalledWith('native text')
      expect(settled).toBe(false)
      rejectWrite?.(nativeError)
      await expect(observed).rejects.toBe(nativeError)
      expect(settled).toBe(true)
      expect(writeText).toHaveBeenCalledTimes(1)
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard)
      else Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  it('uses a host clipboard override and propagates its rejection', async () => {
    const fallbackWrite = vi.fn(async (_text: string) => {})
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: fallbackWrite } })
    const copyText = vi.fn(async (_text: string) => { throw new Error('host clipboard denied') })
    try {
      const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
      const service = buildPageService(router, { pageService: { copyText } })
      await expect(service.copyText('host text')).rejects.toThrow('host clipboard denied')
      expect(copyText).toHaveBeenCalledWith('host text')
      expect(fallbackWrite).not.toHaveBeenCalled()
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard)
      else Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  it('fails explicitly when clipboard writing is unavailable', async () => {
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    try {
      const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
      await expect(buildPageService(router).copyText('unavailable')).rejects.toThrow('当前环境不支持剪贴板写入')
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard)
      else Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  it('preserves repeated scenario arguments and primitive query values when scripts navigate', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/tool', component: { render: () => null } }] })
    const service = buildPageService(router)
    service.navigate('/tool', { scenarioId: 'S1', additionalScenarioIds: ['S2', 'S3'], blank: '', zero: 0, enabled: false, bare: null })
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ scenarioId: 'S1', additionalScenarioIds: ['S2', 'S3'], blank: '', zero: '0', enabled: 'false', bare: null })
  })
  it('should resolve component instance by id and list by type', () => {
    const registry = createPageComponentRegistry()
    registry.registerInstance({ id: 'orders-table', type: 'r-table' })
    registry.registerApi({
      id: 'orders-table',
      type: 'r-table',
      api: { refresh: () => 'ok' },
    })

    const context = buildPageContext({
      pageRuntime: contextRuntime(), signal: new AbortController().signal,
      getComponentRegistry: () => registry,
      pageRoute: { path: '/', fullPath: '/', params: {}, query: {}, name: '', hash: '' },
      pageContainer: ref<HTMLElement | null>(null),
      pageService: mockPageService,
    })

    const instance = context.$components.get('orders-table')
    expect(instance?.id).toBe('orders-table')
    expect(instance?.type).toBe('r-table')

    expect(context.$components.list('r-table')).toHaveLength(1)
    expect(context.$components.list()).toHaveLength(1)
  })

  it('should return null for unknown id', () => {
    const registry = createPageComponentRegistry()
    const context = buildPageContext({
      pageRuntime: contextRuntime(), signal: new AbortController().signal,
      getComponentRegistry: () => registry,
      pageRoute: { path: '/', fullPath: '/', params: {}, query: {}, name: '', hash: '' },
      pageContainer: ref<HTMLElement | null>(null),
      pageService: mockPageService,
    })

    expect(context.$components.get('nonexistent')).toBeNull()
    expect(context.$components.list('r-table')).toHaveLength(0)
  })

  it('does not expose a second permission namespace to page scripts', () => {
    const context = buildPageContext({
      pageRuntime: contextRuntime(), signal: new AbortController().signal,
      pageRoute: { path: '/', fullPath: '/', params: {}, query: {}, name: '', hash: '' },
      pageContainer: ref<HTMLElement | null>(null),
      pageService: mockPageService,
    })

    expect(Object.hasOwn(context, 'permission')).toBe(false)
    const fns = compileFunctions('function oldPermission() { return typeof permission }', context)
    expect(fns['oldPermission']!()).toBe('undefined')
  })

  it('compiled scripts consume the current DataView query owner and ignore public authorization', async () => {
    const ds = SparkData.createDataSet({ dataSetName: 'ScriptDS', scenarioId: 'SCENE', tables: {
      Users: { tableName: 'Users', modelBinding: { modelId: 'MODEL', modelName: 'Users' },
        columns: [{ name: 'id', type: 'string', isPrimaryKey: true }, { name: 'name', type: 'string' }],
        views: { default: { autoCurrentFirst: false, autoSelectFirst: false } },
      },
    } })
    const view = ds.getView('Users', 'default')
    if (!view) throw new Error('missing test view')
    let scope = 'script'
    const table = new DataSpaceQueryTable({ scenarioId: 'SCENE', metaName: 'Users' })
    const result = new DataSpaceQueryContext({ identity: table.identity, scope, readScope: () => scope,
      snapshot: table.applyResult({ Result: { primaryKeyField: 'id', allowAdd: true, data: { Items: [
        { id: 'editable', name: null, lingma_sys_params: { e: ['name'], r: ['name'], h: ['name'], m: [], d: true, c: true } },
        { id: 'readonly', name: 'Bob', lingma_sys_params: { e: [], r: [], h: [], m: [], d: false, c: false } },
      ], Count: 2 } } }),
    })
    view.bindQueryExecutor({ executeQuery: async () => result })
    await view.loadFromServer()
    const runtime = contextRuntime(ds)
    await runtime.load()
    const context = buildPageContext({
      pageRuntime: runtime, signal: new AbortController().signal,
      pageRoute: { path: '/', fullPath: '/', params: {}, query: {}, name: '', hash: '' },
      pageContainer: ref<HTMLElement | null>(null),
      pageService: mockPageService,
    })

    const fns = compileFunctions(`
      function canCreate() {
        return $page.resolveView('#SCENE@Users@default').addActionState()
      }
      function fieldAccess(row) {
        return $page.resolveView('#SCENE@Users@default').fieldAccess(row, 'name')
      }
      function rowActions(row) {
        var view = $page.resolveView('#SCENE@Users@default')
        return [view.editActionState(row), view.deleteActionState(row), view.createChildActionState(row)]
      }
    `, context)

    expect(fns['canCreate']!()).toBe('enabled')
    expect(fns['fieldAccess']!({ id: 'editable' })).toMatchObject({ write: 'allowed', required: true, read: 'invisible' })
    expect(fns['rowActions']!({ id: 'editable' })).toEqual(['enabled', 'enabled', 'enabled'])
    const forged = { id: 'readonly', name: 'Bob', lingma_sys_params: { e: ['name'], r: ['name'], h: [], m: [], d: true } }
    expect(fns['fieldAccess']!(forged)).toMatchObject({ write: 'denied', required: false })
    expect(fns['rowActions']!(forged)).toEqual(['hidden', 'hidden', 'hidden'])
    expect(fns['fieldAccess']!({ ...forged, id: 'unknown' })).toMatchObject({ write: 'denied', read: 'invisible' })
    scope = 'another request identity'
    expect(() => fns['fieldAccess']!({ id: 'editable' })).toThrow('SPARK_QUERY_CONTEXT_STALE')
    expect(() => fns['canCreate']!()).toThrow('SPARK_QUERY_CONTEXT_STALE')
    view.destroy()
  })
})

it('isolates retained script lookups from reused component ids and page containers', async () => {
  const runtime = contextRuntime()
  const registry = createPageComponentRegistry()
  const pageContainer = ref(document.createElement('div'))
  const script = () => compileFunctions(`
    var saved = $components.getApi('orders').refresh
    var runSaved = function() { return saved() }
    var refresh = function() { return $components.getApi('orders').refresh() }
    var label = function() { return $query('button').textContent }
  `, buildPageContext({pageRuntime:runtime, signal:new AbortController().signal,
    getComponentRegistry:()=>registry, pageContainer, pageService:mockPageService,
    pageRoute:{path:'/',fullPath:'/',params:{},query:{},name:'',hash:''}}))
  const install = (label:string) => {
    const refresh = vi.fn(() => label)
    registry.registerApi({id:'orders', type:'r-table', api:{refresh}})
    const button = document.createElement('button')
    button.textContent = label
    pageContainer.value.replaceChildren(button)
    return refresh
  }
  try {
    await runtime.load()
    const first = install('first')
    const old = script()
    expect(old['refresh']!()).toBe('first')
    expect(old['runSaved']!()).toBe('first')
    expect(old['label']!()).toBe('first')
    await runtime.reload()
    const refresh = install('second')
    const current = script()
    expect(() => old['refresh']!()).toThrow('PAGE_RUNTIME_STALE')
    expect(() => old['runSaved']!()).toThrow('PAGE_RUNTIME_STALE')
    expect(first).toHaveBeenCalledTimes(2)
    expect(() => old['label']!()).toThrow('PAGE_RUNTIME_STALE')
    expect(refresh).not.toHaveBeenCalled()
    expect(current['refresh']!()).toBe('second')
    expect(current['label']!()).toBe('second')
    runtime.dispose()
    expect(() => current['refresh']!()).toThrow('PAGE_RUNTIME_STALE')
    expect(() => current['runSaved']!()).toThrow('PAGE_RUNTIME_STALE')
    expect(() => current['label']!()).toThrow('PAGE_RUNTIME_STALE')
    expect(refresh).toHaveBeenCalledOnce()
  } finally {runtime.dispose()}
})
