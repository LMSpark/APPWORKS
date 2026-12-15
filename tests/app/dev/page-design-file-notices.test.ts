import {flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import type {LowcodeRealtimeEvent} from '@spark-appworks/spark-ai/agent'
import {DataSet} from '@spark-appworks/spark-data'
import {LowcodeDictionary} from '@/platform-adapters/resources/structured-config/dictionary/resource'
import {usePageDesign} from '@/views/features/application/application-function-management/ui/page-design/use-page-design'
import {createDevStateWithConfigPages, ensureDevStateActivePageLoaded, isolateAppProjectWorkspaceForTest} from './dev-state-test-fixture'
import {fixtureText, httpGet, httpPut, previewCalls, sceneNode} from './use-dev-state-page-data-history.fixtures'

const realtime = vi.hoisted((): {emit: ((event: LowcodeRealtimeEvent) => void) | null} => ({emit: null}))
vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => (await import('./use-dev-state-page-data-history.fixtures')).createRuntimeMock(importOriginal))
vi.mock('@/platform-adapters/lowcode-http', async () => {
  const {createLowcodeHttpMock} = await import('./use-dev-state-page-data-history.fixtures')
  return {...createLowcodeHttpMock(), lowcodeRealtime: {
    connect(options: {onEvent(event: LowcodeRealtimeEvent): void}) {
      realtime.emit = options.onEvent
      return {closed: new Promise(() => undefined), close: () => {realtime.emit = null}}
    },
    decodeNotification: () => null,
  }}
})
vi.mock('@/platform-adapters/project/project-gateways', async () => ({
  createLowcodeProjectGateways: (await import('./use-dev-state-page-data-history.fixtures')).createLowcodePageFilesMock().createLowcodeProjectGateways,
}))
vi.mock('@/platform-adapters/page-delivery/file-transport', async () => ({
  createPageToolFilesIo: (await import('./use-dev-state-page-data-history.fixtures')).createLowcodePageFilesMock().createPageToolFilesIo,
}))

const toolId = 'orders-page'
const scriptPath = `designfile:homepage/${toolId}/script.js`
const original = '/* original working script */'
const draft = '/* local draft */'
const remote = '/* remote script */'

beforeEach(() => {
  isolateAppProjectWorkspaceForTest()
  localStorage.clear()
  sessionStorage.clear()
  httpGet.mockReset()
  httpPut.mockReset()
  vi.spyOn(LowcodeDictionary, 'loadEditor').mockResolvedValue({dataSet: DataSet.fromJson({
    scenarioId: LowcodeDictionary.editorScenarioId, tables: {_Base_DictType: {
      modelBinding: {modelId: `${LowcodeDictionary.editorScenarioId}dictionary`, modelName: '_Base_DictType'},
      columns: [{name: 'rowid', type: 'string', isPrimaryKey: true}, {name: 'Name', type: 'string'}], views: {default: {}},
    }},
  })})
})
afterEach(() => {previewCalls.clear(); vi.restoreAllMocks()})

it.each(['办理派工', ''])('uses only the selected node description for a shared page (%s)', async description => {
  httpGet.mockImplementation(async (path: string) => ({content: path.startsWith('scenario:')
    ? fixtureText(20) : path.endsWith('/rule.json') ? '[]' : ''}))
  const state = createDevStateWithConfigPages([], '')
  const query = sceneNode()
  query.capability.description = '查询工单'
  const dispatch = sceneNode()
  query.nodeId = 'aa-query'
  dispatch.navigation!.order = 2
  dispatch.capability = {name: '派工', description}
  for (const node of [query, dispatch]) previewCalls.set(node.nodeId, {target: `cfg:${toolId}`, main: 'scene', publish: true})
  state.project.replaceBlueprintChildren([query, dispatch])
  await state.selectNode(dispatch)
  await ensureDevStateActivePageLoaded(state)
  const run = vi.spyOn(state, 'runPageDesignAi').mockResolvedValue()
  let page!: ReturnType<typeof usePageDesign>
  const wrapper = mount(defineComponent({setup() {page = usePageDesign(state); return () => h('div')}}))
  try {
    expect(page.pageDesignPromptViewKey.value).toBeTruthy()
    page.actions.value.runPageDesignAi()
    await flushPromises()
    if (description) {
      expect(run).toHaveBeenCalledWith({description: '派工: 办理派工'}, expect.any(Function))
      const current = run.mock.calls[0]![1]!
      expect(current()).toBe(true)
      page.notifyPageDesignPromptChanged()
      expect(current()).toBe(false)
    }
    else expect(run).not.toHaveBeenCalled()
  } finally { wrapper.unmount() }
})

async function openDesign() {
  let script: string | Promise<string> = original
  httpGet.mockImplementation(async (path: string) => ({content: path.startsWith('scenario:')
    ? fixtureText(20) : path === scriptPath ? await script : path.endsWith('/rule.json') ? '[]' : ''}))
  const state = createDevStateWithConfigPages([], '')
  const node = sceneNode()
  previewCalls.set(node.nodeId, {target: `cfg:${toolId}`, main: 'scene', publish: true})
  state.project.replaceBlueprintChildren([node])
  await state.selectNode(node)
  await ensureDevStateActivePageLoaded(state)
  const wrapper = mount(defineComponent({setup() {usePageDesign(state); return () => h('div')}}))
  const tool = state.project.getActivePage()
  if (!tool) throw new Error('缺少测试工具')
  const view = await state.loadPageToolFileDataView({pageId: toolId, fileName: 'script.js'})
  const status = () => state.statusMessages.value.map(item => item.text).join(' ')
  httpGet.mockClear()
  return {state, tool, view, wrapper, status, setScript: (text: string | Promise<string>) => {script = text}}
}

function hint(file: string, pageId = toolId): void {
  if (!realtime.emit) throw new Error('测试文件提示未接入')
  realtime.emit({event: 'message', data: {title: 'page-config', content: JSON.stringify({pageId, file, timestamp: 1})}})
}

describe('page designer working file notices', () => {
  it('does not invalidate the tool for another project path or an unrelated file', async () => {
    const {state, status, tool, wrapper} = await openDesign()
    try {
      const revision = state.project.revision
      hint(`another-application/${toolId}/script.js`)
      hint(`homepage/${toolId}/1__script.js`)
      hint('script.js', 'another-tool')
      await flushPromises()
      expect(httpGet).not.toHaveBeenCalled()
      expect(state.project.revision).toBe(revision)
      expect(tool.isLoaded).toBe(true)
      expect(status()).not.toContain('远端正文')
    } finally {wrapper.unmount()}
  })

  it('probes the original working file without invalidating a matching baseline', async () => {
    const {state, status, tool, wrapper} = await openDesign()
    try {
      tool.setFileText('script.js', draft)
      const revision = state.project.revision
      hint('script.js')
      await flushPromises()
      expect(httpGet).toHaveBeenCalledExactlyOnceWith(scriptPath)
      expect(state.project.revision).toBe(revision)
      expect(tool.getFileText('script.js')).toBe(draft)
      expect(status()).not.toContain('远端正文')
      expect(httpPut).not.toHaveBeenCalled()
    } finally {wrapper.unmount()}
  })

  it.each([false, true])('reports the changed working file without changing the loaded view (draft: %s)', async dirty => {
    const {state, status, tool, view, wrapper, setScript} = await openDesign()
    try {
      if (dirty) tool.setFileText('script.js', draft)
      setScript(remote)
      hint(`homepage/${toolId}/script.js`)
      await vi.waitFor(() => expect(status()).toContain('script.js 的远端正文已变化'))
      expect(httpGet).toHaveBeenCalledExactlyOnceWith(scriptPath)
      expect(tool.getFileText('script.js')).toBe(dirty ? draft : original)
      expect(tool.isFileDirty('script.js')).toBe(dirty)
      expect(view.currentRow?.['text']).toBe(original)
      expect(state.pageToolFileDataViewState(toolId, 'script.js').view).toBe(view)
      expect(httpPut).not.toHaveBeenCalled()
      if (dirty) expect(status()).toContain('已保留本地草稿')
      else {
        await state.loadPageToolFileDataView({pageId: toolId, fileName: 'script.js', forceReload: true})
        expect(tool.getFileText('script.js')).toBe(remote)
      }
    } finally {wrapper.unmount()}
  })

  it.each(['clean', 'changed', 'withdrawn', 'recreated', 'rebound', 'confirmed'])('checks the original candidate at file dispatch %s', async mode => {
    const {state, tool, view, wrapper, setScript} = await openDesign()
    try {
      if (mode !== 'clean') tool.setFileText('script.js', draft)
      httpPut.mockImplementationOnce(async () => { setScript(draft) })
      const saving = state.savePageToolFile({pageId:toolId, fileName:'script.js', submittedText:mode === 'clean' ? original : draft})
      if (mode === 'changed') tool.setFileText('script.js', remote)
      if (mode === 'withdrawn' || mode === 'recreated') view.discardEditingRows()
      if (mode === 'recreated') tool.setFileText('script.js', draft)
      if (mode === 'rebound') tool.bindFileDataView('script.js', view)
      if (mode === 'confirmed') {
        await expect(saving).resolves.toMatchObject({state:'confirmed', text:draft, receipt:{
          viewCount:1, viewResults:[{tableName:view.tableName, viewId:view.viewId, savedCount:1}],
        }})
        expect(httpPut).toHaveBeenCalledOnce()
        expect(view.currentRow?.['text']).toBe(draft)
      } else {
        await expect(saving).rejects.toThrow(/PAGE_TOOL_FILE_SAVE_DRAFT|PAGE_TOOL_FILE_VIEW_IDENTITY/u)
        expect(httpPut).not.toHaveBeenCalled()
        expect(tool.getFileText('script.js')).toBe(mode === 'changed' ? remote : mode === 'rebound' || mode === 'recreated' ? draft : original)
      }
    } finally {wrapper.unmount()}
  })

  it.each(['changed', 'cleanThenEdited', 'withdrawn', 'recreated', 'rebound', 'unchanged', 'duringUpload'])('binds manual file save to the reviewed draft %s', async mode => {
    const {state, tool, view, wrapper, setScript} = await openDesign()
    try {
      if (mode !== 'cleanThenEdited') tool.setFileText('script.js', draft)
      httpPut.mockImplementationOnce(async () => {
        setScript(draft)
        if (mode === 'duringUpload') tool.setFileText('script.js', remote)
      })
      const saving = state.savePageToolFile({pageId: toolId, fileName: 'script.js'})
      if (mode === 'changed' || mode === 'cleanThenEdited') tool.setFileText('script.js', remote)
      if (mode === 'withdrawn' || mode === 'recreated') view.discardEditingRows()
      if (mode === 'recreated') tool.setFileText('script.js', draft)
      if (mode === 'rebound') tool.bindFileDataView('script.js', view)
      if (mode === 'unchanged' || mode === 'duringUpload') {
        await saving
        expect(httpPut).toHaveBeenCalledOnce()
        expect(view.currentRow?.['text']).toBe(draft)
        expect(tool.getFileText('script.js')).toBe(mode === 'duringUpload' ? remote : draft)
        return
      }
      if (mode === 'rebound') await expect(saving).rejects.toThrow('PAGE_TOOL_FILE_VIEW_IDENTITY')
      else await expect(saving).resolves.toEqual({state: 'not-submitted'})
      expect(httpPut).not.toHaveBeenCalled()
      expect(tool.getFileText('script.js')).toBe(mode === 'withdrawn' ? original : mode === 'rebound' || mode === 'recreated' ? draft : remote)
    } finally {wrapper.unmount()}
  })

  it('returns the confirmed candidate receipt with its follow-up failure', async () => {
    const {state, tool, view, wrapper, setScript} = await openDesign()
    try {
      tool.setFileText('script.js', draft)
      httpPut.mockImplementationOnce(async () => { setScript(draft) })
      view.dataSet?.setSaveCompletionHandler(() => {throw Error('follow-up unavailable')})
      const result = await state.savePageToolFile({pageId:toolId, fileName:'script.js', submittedText:draft})
      expect(result).toMatchObject({state:'confirmed', text:draft, receipt:{followUpError:expect.any(Error)}})
      expect(httpPut).toHaveBeenCalledOnce()
    } finally {wrapper.unmount()}
  })

  it('leaves an ambiguous original write and its draft for explicit verification', async () => {
    const {state, status, tool, view, wrapper, setScript} = await openDesign()
    try {
      tool.setFileText('script.js', draft)
      httpPut.mockRejectedValueOnce(new Error('fixture lost write response'))
      await expect(state.savePageToolFile({pageId: toolId, fileName: 'script.js'})).rejects.toThrow()
      expect(view.hasUnconfirmedSave).toBe(true)
      const journal = view.dataSet?.saveJournal
      await expect(state.savePageToolFile({pageId:toolId, fileName:'script.js', submittedText:draft}))
        .rejects.toThrow('PAGE_TOOL_FILE_SAVE_UNKNOWN')
      expect(view.dataSet?.saveJournal).toEqual(journal)
      const pending = state.pageToolFileDataViewState(toolId, 'script.js')
      expect(pending.view).toBe(view)
      expect(() => view.captureReadResult()).not.toThrow()
      expect((view.dirtyTracking.getOriginal(pending.id) ?? pending.row)['text']).toBe(original)
      setScript(remote)
      httpGet.mockClear()
      hint('script.js')
      await vi.waitFor(() => expect(status()).toContain('原提交仍待核验'))
      expect(httpGet).toHaveBeenCalledExactlyOnceWith(scriptPath)
      expect(httpPut).toHaveBeenCalledOnce()
      expect(tool.getFileText('script.js')).toBe(draft)
      expect(view.dataSet?.saveJournal).toEqual(journal)
      expect(view.hasUnconfirmedSave).toBe(true)
    } finally {wrapper.unmount()}
  })

  it('drops a delayed result when the design pane has been closed', async () => {
    const {status, wrapper, setScript} = await openDesign()
    let release = (text: string) => {void text}
    setScript(new Promise<string>(resolve => {release = resolve}))
    hint('script.js')
    await vi.waitFor(() => expect(httpGet).toHaveBeenCalledExactlyOnceWith(scriptPath))
    wrapper.unmount()
    release(remote)
    await flushPromises()
    expect(status()).not.toContain('远端正文已变化')
    expect(httpPut).not.toHaveBeenCalled()
  })

  it('ignores an older source read after a newer hint for the same working file', async () => {
    const {status, wrapper, tool, setScript} = await openDesign()
    let release = (text: string) => {void text}
    try {
      setScript(new Promise<string>(resolve => {release = resolve}))
      hint('script.js')
      await vi.waitFor(() => expect(httpGet).toHaveBeenCalledExactlyOnceWith(scriptPath))
      setScript(original)
      hint('script.js')
      await vi.waitFor(() => expect(httpGet.mock.calls).toEqual([[scriptPath], [scriptPath]]))
      await flushPromises()
      release(remote)
      await flushPromises()
      expect(status()).not.toContain('远端正文已变化')
      expect(tool.getFileText('script.js')).toBe(original)
      expect(httpPut).not.toHaveBeenCalled()
    } finally {release(remote); wrapper.unmount()}
  })
})
