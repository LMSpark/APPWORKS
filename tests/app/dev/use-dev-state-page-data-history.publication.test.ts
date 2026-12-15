import {shallowMount, mount, flushPromises} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import DevPreviewTab from '@/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue'
import {usePageDesign} from '@/views/features/application/application-function-management/ui/page-design/use-page-design'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {buildRuntimeDataSetPlanText, compileRuntimeDataSetPlan, DataSet, parseRuntimeDataSetPlanFile, type DataView} from '@spark-appworks/spark-data'
import { registerPublicationComponentCases } from './page-publication-component-contracts'
import {parsePageToolPublicationVersions} from '@spark-appworks/spark-project-model'
import {parsePageToolPublicationManifest} from '@/platform-adapters/page-delivery/page-tool-publication'
import {sha256} from '@/platform-adapters/sha256-shared'
import {LowcodeApiError} from '@/platform-adapters/api'
import {LowcodeDictionary} from '@/platform-adapters/resources/structured-config/dictionary/resource'

vi.mock('@/services/sse-events', async importOriginal => (await import('./use-dev-state-page-data-history.fixtures')).createSseEventsMock(importOriginal))
vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => (await import('./use-dev-state-page-data-history.fixtures')).createRuntimeMock(importOriginal))
vi.mock('@/platform-adapters/lowcode-http', async () => (await import('./use-dev-state-page-data-history.fixtures')).createLowcodeHttpMock())
vi.mock('@/platform-adapters/project/project-gateways', async () => ({
  createLowcodeProjectGateways: (await import('./use-dev-state-page-data-history.fixtures')).createLowcodePageFilesMock().createLowcodeProjectGateways,
}))
vi.mock('@/platform-adapters/page-delivery/file-transport', async () => ({
  createPageToolFilesIo: (await import('./use-dev-state-page-data-history.fixtures')).createLowcodePageFilesMock().createPageToolFilesIo,
}))

import {createDevStateWithConfigPages, ensureDevStateActivePageLoaded, isolateAppProjectWorkspaceForTest} from './dev-state-test-fixture'
import {scenario, configurePagedataAssembly, configurePublicationSources, httpGet, httpPut, readModels, previewLoad, previewCalls, savedVersions, scenarioVersions, scenarioCreateCalls, loseScenarioReceipt, designVersions, designWorking, readPlan, assemblePlan, planModelBindings, beforePublicationSnapshot, beforePublicationVersionRead, fixtureText, sceneNode, selectPreviewNode} from './use-dev-state-page-data-history.fixtures'
describe('tool and shared scenario editing owners',()=>{
 beforeEach(()=>{isolateAppProjectWorkspaceForTest();localStorage.clear();sessionStorage.clear();httpGet.mockReset();httpPut.mockReset();httpGet.mockResolvedValue({content:''});readModels.mockReset();previewLoad.mockReset();vi.spyOn(LowcodeDictionary,'loadEditor').mockImplementation(async()=>({dataSet:DataSet.fromJson({scenarioId:LowcodeDictionary.editorScenarioId,tables:{_Base_DictType:{modelBinding:{modelId:`${LowcodeDictionary.editorScenarioId}dictionary`,modelName:'_Base_DictType'},columns:[{name:'rowid',type:'string',isPrimaryKey:true},{name:'Name',type:'string'}],views:{default:{}}}}})}))})
 afterEach(()=>{vi.useRealTimers();previewCalls.clear();savedVersions.clear();scenarioVersions.clear();scenarioCreateCalls.length=0;loseScenarioReceipt.clear();designVersions.clear();designWorking.clear()})
 describe('publication binding preflight', () => {
  const target = 'cfg:orders-page?additionalScenarioIds=extra'
  const explicitFieldsText = fixtureText(20).replace('"pageSize":20', '"pageSize":20,"queryConfig":{"fields":["id"]}')

  beforeEach(() => {
   readPlan.mockReset().mockRejectedValue(new LowcodeApiError(404, 'fixture Plan absent'))
   assemblePlan.mockReset()
   planModelBindings.clear()
  })

  async function openPublication(rule: string, script = '') {
   httpGet.mockImplementation(async (url: string) => ({content: url.startsWith('scenario:')
    ? fixtureText(20).replaceAll('"scene"', JSON.stringify(url.slice('scenario:'.length)))
    : url.endsWith('/rule.json') ? rule : url.endsWith('/script.js') ? script : ''}))
   const state = createDevStateWithConfigPages([], '')
   const node = sceneNode()
   node.navigation!.target = target
   previewCalls.set(node.nodeId, {target, main:'scene', publish:true})
   state.project.replaceBlueprintChildren([node])
   await state.selectNode(node)
   await ensureDevStateActivePageLoaded(state)
   const owner = state.blueprintWorkspaceDataView.value!
   const save = vi.spyOn(owner, 'saveSelectedNode')
   let page!: ReturnType<typeof usePageDesign>
   const wrapper = mount(defineComponent({setup() {page = usePageDesign(state); return () => h('div')}}))
   return {page, state, save, wrapper}
  }

  it.each(['missing', 'stale'] as const)('blocks the pointer when the %s working manifest has no real save receipt', async kind => {
   configurePagedataAssembly()
   const path = 'homepage/orders-page/publication-manifest.json'
   if (kind === 'stale') designWorking.set(path, '{"previous":true}')
   const {page,state,save,wrapper}=await openPublication('[]')
   const write = vi.spyOn(designWorking,'set')
   try {
    const manifest = state.getPagePublicationManifestDataView('orders-page')
    const dataSet = manifest.dataSet!
    const original = dataSet.saveChanges.bind(dataSet)
    let withdrawn = 0
    let appliedBeforeSave = false
    vi.spyOn(dataSet,'saveChanges').mockImplementation(async options => {
     const requested = options?.views?.some(view => view.tableName === manifest.tableName && view.viewId === manifest.viewId)
     if (requested && withdrawn === 0) {
      appliedBeforeSave = manifest.hasEditingChanges() || manifest.dirtyTracking.hasPendingChanges()
      manifest.discardPendingChanges()
      withdrawn++
     }
     return original(options)
    })
    const status=()=>state.statusMessages.value.map(message=>message.text).join(' ')
    page.actions.value.saveDelivery()
    await vi.waitFor(()=>expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/))
    expect(withdrawn).toBe(1)
    expect(appliedBeforeSave).toBe(true)
    expect(designWorking.get(path)).toBe(kind === 'stale' ? '{"previous":true}' : undefined)
    expect.soft([...designVersions.keys()].filter(key=>key.includes('/versions/publication-manifest.json/'))).toEqual([])
    expect.soft([...designVersions.entries()].filter(([key])=>key.includes('/versions/publication-manifest.json/'))
     .map(([,text])=>text)).toEqual([])
    expect.soft(save).not.toHaveBeenCalled()
    expect.soft(savedVersions.has('orders-page-node')).toBe(false)
    expect.soft(status()).toContain('交付保存失败')
    expect(write).not.toHaveBeenCalled()

    page.actions.value.saveDelivery()
    await vi.waitFor(()=>expect(status()).toContain('发布指针已一次切换并读回'))
    expect(write).toHaveBeenCalledOnce()
    expect(save).toHaveBeenCalledOnce()
    const finalText = designWorking.get(path)
    expect(finalText).toContain('orders-page')
    expect(JSON.parse(finalText ?? 'null')).toMatchObject({call: {
     version: 1, projectId: 'homepage', nodeId: 'orders-page-node', mainScenarioId: 'scene', navigationSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
    }})
    expect([...designVersions.entries()].filter(([key])=>key.includes('/versions/publication-manifest.json/'))
      .map(([,text])=>text)).toEqual([finalText])
   } finally {write.mockRestore();wrapper.unmount()}
  })

  it.each(['pagedata', 'Dataset Plan'])('recovers the original working manifest write before completing publication with %s', async kind => {
   const {sources} = configurePublicationSources(kind)
   const key = 'homepage/orders-page/publication-manifest.json'
   const set = designWorking.set.bind(designWorking)
   const write = vi.spyOn(designWorking, 'set').mockImplementationOnce((path, text) => {
    set(path, text)
    const error = new Error('working manifest receipt lost')
    error.name = 'RequestError'
    Object.assign(error, {config: {url: '/api/File/UploadFile'}})
    throw error
   })
   const {page,state,save,wrapper}=await openPublication('[]')
   const status=()=>state.statusMessages.value.map(message=>message.text).join(' ')
   try {
    page.actions.value.saveDelivery()
    await vi.waitFor(()=>expect(status()).toContain('交付保存失败'))
    expect(designWorking.has(key)).toBe(true)
    const original = designWorking.get(key)!
    if (kind === 'Dataset Plan') expect(JSON.parse(original)).toMatchObject({schemaVersion: 3, dataset: expect.arrayContaining([
      expect.objectContaining({scenarioId: 'scene', text: sources.get('scene')}),
    ])})
    expect(write).toHaveBeenCalledOnce()
    expect(save).not.toHaveBeenCalled()
    page.verifyPendingWrites()
    await vi.waitFor(()=>expect(status()).toContain('原提交已确认'))
    expect(write).toHaveBeenCalledOnce()
    expect(save).not.toHaveBeenCalled()
    page.actions.value.saveDelivery()
    await vi.waitFor(()=>expect(status()).toContain('发布指针已一次切换并读回'))
    expect(write).toHaveBeenCalledOnce()
    expect(save).toHaveBeenCalledOnce()
    expect(designWorking.get(key)).toBe(original)
    expect([...designVersions.entries()].filter(([path]) => path.includes('/versions/publication-manifest.json/'))
      .map(([,text])=>text)).toEqual([designWorking.get(key)])
   } finally {write.mockRestore();wrapper.unmount()}
  })

  it.each(['disposed', 'denied'])('holds the delivery state while a browser lock is pending and recovers after it is %s', async outcome => {
   configurePagedataAssembly()
   const {page,state,save,wrapper}=await openPublication('[]')
   let enterLock = (_granted: boolean): void => {}
   let lockFinished: Promise<void> | undefined
   const request = vi.fn((name: string, _options: LockOptions, enter: LockGrantedCallback<void>) => {
    lockFinished = new Promise<boolean>(resolve => {enterLock = resolve})
     .then(granted => enter(granted ? {name, mode:'exclusive'} : null))
    return lockFinished
   })
   vi.stubGlobal('navigator', {locks:{request}})
   let unmounted = false
   try {
    page.actions.value.saveDelivery()
    expect(request).toHaveBeenCalledOnce()
    const busyBeforeLock = page.delivering.value
    if(outcome==='disposed') {
     wrapper.unmount()
     unmounted = true
     expect(state.blueprintPageRuntime.value?.destroyed).toBe(false)
    }
    enterLock(outcome==='disposed')
    await lockFinished?.catch(() => {})
    await vi.waitFor(() => expect(page.delivering.value).toBe(false))
    expect(save).not.toHaveBeenCalled()
    expect(designVersions.size).toBe(0)
    expect(designWorking.size).toBe(0)
    expect(savedVersions.size).toBe(0)
    expect(busyBeforeLock).toBe(true)
    if(outcome==='denied') {
     page.actions.value.saveDelivery()
     expect(request).toHaveBeenCalledTimes(2)
     enterLock(true)
     await lockFinished
     await vi.waitFor(() => expect(page.delivering.value).toBe(false))
     expect(save).toHaveBeenCalledOnce()
     expect(savedVersions.has('orders-page-node')).toBe(true)
    }
   } finally {
    enterLock(false)
    await lockFinished?.catch(() => {})
    if(!unmounted)wrapper.unmount()
    vi.unstubAllGlobals()
   }
  })

  it('keeps the original versions when formal model binding changes before switching the pointer', async () => {
   const {sources} = configurePublicationSources('Dataset Plan')
   const {page, state, save, wrapper} = await openPublication('[]')
   const replacement = 'b'.repeat(64)
   const status = () => state.statusMessages.value.map(message => message.text).join(' ')
   beforePublicationVersionRead.mockImplementation(async name => {
    if (name === 'publication-manifest.json') planModelBindings.set('extra', replacement)
   })
   try {
    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(status()).toContain('PAGE_PUBLICATION_MODEL_BINDING_CHANGED'))
    expect(save).not.toHaveBeenCalled()
    expect(savedVersions.has('orders-page-node')).toBe(false)
    expect(sessionStorage.length).toBe(0)
    const originalVersions = [...designVersions]
    const originalManifest = originalVersions.find(([path]) => path.includes('/versions/publication-manifest.json/'))?.[1]
    expect(JSON.parse(originalManifest!)).toMatchObject({schemaVersion: 3, dataset: expect.arrayContaining([
     {scenarioId: 'extra', fileName: 'extra.dataset.json', sha256: expect.any(String), sourceRevision: expect.any(String),
      text: sources.get('extra'), modelBindingSha256: 'a'.repeat(64), modelBindingVersion: 2},
    ])})

    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(status()).toContain('发布指针已一次切换并读回'))
    expect(save).toHaveBeenCalledOnce()
    for (const [key, value] of originalVersions) expect(designVersions.get(key)).toBe(value)
    const updated = [...designVersions].find(([path]) => path.endsWith('/versions/publication-manifest.json/2'))?.[1]
    expect(JSON.parse(updated!)).toMatchObject({dataset: expect.arrayContaining([
     expect.objectContaining({scenarioId: 'extra', modelBindingSha256: replacement, modelBindingVersion: 2}),
    ])})
   } finally {beforePublicationVersionRead.mockReset(); wrapper.unmount()}
  })

  it.each(['unbound', 'identity-only', 'execution'] as const)('recovers a pending legacy Dataset snapshot in the %s manifest format', async mode => {
   configurePublicationSources('Dataset Plan')
   const {page, state, save, wrapper} = await openPublication('[]')
   const status = () => state.statusMessages.value.map(message => message.text).join(' ')
   beforePublicationVersionRead.mockRejectedValueOnce(new Error('fixture lost original Dataset rule readback'))
   try {
    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(status()).toContain('fixture lost original Dataset rule readback'))
    const key = sessionStorage.key(0)
    if (!key) throw new Error('Missing original Dataset journal')
    const original = JSON.parse(sessionStorage.getItem(key)!)
    const {datasetModelBindings, datasetModelBindingVersion, datasetPlanSnapshot, ...legacy} = original
    expect(datasetModelBindings).toEqual({scene: 'a'.repeat(64), extra: 'a'.repeat(64)})
    expect(datasetModelBindingVersion).toBe(2)
    expect(datasetPlanSnapshot).toBe(true)
    sessionStorage.setItem(key, JSON.stringify({...legacy,
      ...(mode === 'unbound' ? {} : {datasetModelBindings}),
      ...(mode === 'execution' ? {datasetModelBindingVersion} : {}),
    }))
    if (mode === 'unbound') planModelBindings.set('extra', 'b'.repeat(64))

    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(status()).toContain('发布指针已一次切换并读回'))
    expect(save).toHaveBeenCalledOnce()
    expect([...designVersions.keys()].filter(path => path.includes('/versions/rule.json/'))).toHaveLength(1)
    const legacyManifest = [...designVersions].find(([path]) => path.endsWith('/versions/publication-manifest.json/1'))?.[1]
    expect(JSON.parse(legacyManifest!).schemaVersion).toBe(2)
    expect(JSON.parse(legacyManifest!).dataset).toHaveLength(2)
    expect(legacyManifest).not.toContain('"text"')
    if (mode === 'execution') expect(legacyManifest).toContain('"modelBindingVersion": 2')
    else expect(legacyManifest).not.toContain('modelBindingVersion')
    if (mode === 'unbound') expect(legacyManifest).not.toContain('modelBindingSha256')
    else expect(JSON.parse(legacyManifest!).dataset).toContainEqual(expect.objectContaining({modelBindingSha256: 'a'.repeat(64)}))
   } finally {beforePublicationVersionRead.mockReset(); wrapper.unmount()}
  })

  it('checks a stale working style before creating any publication snapshot', async () => {
    configurePagedataAssembly()
    const {page,state,save,wrapper} = await openPublication('[]')
    try {
      const style = await state.loadPageToolFileDataView({pageId:'orders-page',fileName:'style.css'})
      const originalRead = httpGet.getMockImplementation()
      if (!originalRead) throw Error('缺少原工作文件读取')
      httpGet.mockImplementation(async (url: string) => url === 'designfile:homepage/orders-page/style.css'
        ? {content:'.updated {color: red}'} : originalRead(url))
      expect(style.currentRow?.['text']).toBe('')
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' ')).toContain('交付保存失败'))
      expect(designVersions.size).toBe(0)
      expect(scenarioCreateCalls).toEqual([])
      expect(save).not.toHaveBeenCalled()
    } finally {wrapper.unmount()}
  })

  it.each(['missing', 'deleted', 'empty'])('distinguishes %s pagedata before publication', async mode => {
    configurePublicationSources('pagedata')
    const {page,state,save,wrapper} = await openPublication('[]')
    try {
      if (mode === 'deleted') await state.loadSelectedScenarioViews()
      const original = httpGet.getMockImplementation()
      if (!original) throw Error('缺少工作来源读取')
      const content = mode === 'empty' ? JSON.stringify({scenarioId:'scene',tables:{}}) : null
      httpGet.mockImplementation(async (url: string) => url === 'scenario:scene' ? {content} : original(url))
      page.actions.value.saveDelivery()
      const status = () => state.statusMessages.value.map(message => message.text).join(' ')
      await vi.waitFor(() => expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/))
      if (mode === 'empty') {
        expect(status()).toContain('发布指针已一次切换并读回')
        expect(state.editor.getScenarioViews('scene')?.savedText).toBe(content)
        return
      }
      expect(status()).toContain(mode === 'deleted' ? 'SCENARIO_VIEW_CONFLICT' : 'SCENARIO_VIEW_FILE_MISSING')
      expect(state.editor.getScenarioViews('scene')?.savedText).toBe(mode === 'deleted' ? fixtureText(20) : undefined)
      expect(designVersions.size).toBe(0)
      expect(scenarioCreateCalls).toEqual([])
      expect(save).not.toHaveBeenCalled()
    } finally {wrapper.unmount()}
  })

  it.each(['pagedata', 'Dataset Plan'].flatMap(kind => ['scene', 'extra'].map(id => ({kind,id}))))(
   'rejects an unseen remote update before $kind publication for $id', async ({kind,id}) => {
    configurePublicationSources(kind)
    const {page,state,save,wrapper} = await openPublication('[]')
    try {
      const workspace = state.editor
      const owner = (await workspace.loadScenarioDefinitions({scenarioId:id})).getView('DataViewDefinition')!
      await owner.refresh()
      const baseline = workspace.getScenarioViews(id)!.savedText
      const original = httpGet.getMockImplementation()
      if (!original) throw Error('缺少工作来源读取')
      httpGet.mockImplementation(async (url: string) => url === `scenario:${id}`
        ? {content:fixtureText(66).replaceAll('"scene"', JSON.stringify(id))} : original(url))
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' '))
        .toContain(`场景 ${id} 的工作来源在发布期间已保存变更`))
      expect(workspace.getScenarioViews(id)?.savedText).toBe(baseline)
      expect(designVersions.size).toBe(0)
      expect(scenarioCreateCalls).toEqual([])
      expect(save).not.toHaveBeenCalled()
    } finally {wrapper.unmount()}
   })

  it.each(['pagedata', 'script.js', 'plan-script'])('rechecks remote %s after manifest readback', async kind => {
    configurePublicationSources(kind === 'plan-script' ? 'Dataset Plan' : 'pagedata')
    const {page,state,save,wrapper} = await openPublication('[]')
    const original = httpGet.getMockImplementation()
    if (!original) throw Error('缺少工作来源读取')
    let changed = false
    beforePublicationVersionRead.mockImplementation(async name => {
      if (name === 'publication-manifest.json') changed = true
    })
    httpGet.mockImplementation(async (url: string) => {
      if (changed && kind === 'pagedata' && url === 'scenario:scene') return {content:fixtureText(66)}
      if (changed && kind !== 'pagedata' && url.endsWith('/script.js')) return {content:'// changed'}
      return original(url)
    })
    try {
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' '))
        .toContain(kind === 'pagedata' ? 'SCENARIO_VIEW_CONFLICT' : 'FILE_RESOURCE_SOURCE_CONFLICT'))
      expect(changed).toBe(true)
      expect(designVersions.size).toBeGreaterThan(0)
      expect(save).not.toHaveBeenCalled()
      expect(savedVersions.has('orders-page-node')).toBe(false)
    } finally {beforePublicationVersionRead.mockReset();wrapper.unmount()}
  })

  it.each(['initial', 'snapshot', 'refresh'])('stops publication when script read proof changes at %s', async stage => {
    configurePublicationSources('Dataset Plan')
    const {page,state,save,wrapper} = await openPublication('[]')
    try {
      const view = await state.loadPageToolFileDataView({pageId:'orders-page',fileName:'script.js'})
      const access = view.fieldAccess.bind(view)
      let hidden = stage === 'initial'
      vi.spyOn(view,'fieldAccess').mockImplementation((row,field) => hidden && field === 'text'
        ? {...access(row,field),read:'invisible'} : access(row,field))
      beforePublicationVersionRead.mockImplementation(async name => {
        if (name !== 'publication-manifest.json') return
        if (stage === 'refresh') await view.refresh()
        else hidden = true
      })
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' '))
        .toContain(stage === 'refresh' ? 'script.js 原查询已变化' : '不可读'))
      if (stage === 'initial') expect(designVersions.size).toBe(0)
      else expect(designVersions.size).toBeGreaterThan(0)
      expect(save).not.toHaveBeenCalled()
      expect(savedVersions.has('orders-page-node')).toBe(false)
      if (stage === 'refresh') {
        beforePublicationVersionRead.mockReset()
        const snapshots = [...designVersions]
        page.actions.value.saveDelivery()
        await vi.waitFor(() => expect(save).toHaveBeenCalledOnce())
        await vi.waitFor(() => expect(page.delivering.value).toBe(false))
        expect([...designVersions]).toEqual(snapshots)
        expect(savedVersions.has('orders-page-node')).toBe(true)
      }
    } finally {beforePublicationVersionRead.mockReset();wrapper.unmount()}
  })

  it.each(['before-snapshot','before-pointer'] as const)('stops publication when AI starts %s', async stage => {
    configurePublicationSources('Dataset Plan')
    const {page,state,save,wrapper} = await openPublication('[]')
    if (stage === 'before-snapshot') {
      assemblePlan.mockImplementation(async ({scenarioId}: {scenarioId: string}) => {
        state.pageDesignAiRunning.value = true
        return scenario(scenarioId)
      })
    } else beforePublicationVersionRead.mockImplementation(async name => {
      if (name === 'rule.json') state.pageDesignAiRunning.value = true
    })
    try {
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' '))
        .toContain('请先完成页面 AI 编辑和文件审查'))
      if (stage === 'before-snapshot') expect(designVersions.size).toBe(0)
      else expect(designVersions.size).toBeGreaterThan(0)
      expect(save).not.toHaveBeenCalled()
      expect(savedVersions.has('orders-page-node')).toBe(false)
    } finally {beforePublicationVersionRead.mockReset();wrapper.unmount()}
  })

  it.each(['before-snapshot','before-pointer'] as const)('checks the independent Plan generation %s', async stage => {
    const {sources} = configurePublicationSources('Dataset Plan')
    const newText = buildRuntimeDataSetPlanText({
      scenarioId:'extra', space:{rowid:'extra', Name:'更新空间', Type:'数据源'},
      models:[{rowid:'orders-model', Name:'Orders', Type:'数据库表', OutputType:'Table', IsBusiness:1, IsBusinessMain:1}],
      fields:[{rowid:'orders-id', dataModelId:'orders-model', type:'dataModel', Name:'id', FieldType:'varchar', IsOutput:1, IsPKey:1}],
      relations:[], scenarioConfig:{scenarioId:'extra',tables:{Orders:{
        modelBinding:{modelId:'orders-model',modelName:'Orders'},views:{default:{pageSize:61}},
      }}},
    })
    const {page,state,save,wrapper} = await openPublication('[]')
    if (stage === 'before-snapshot') {
      assemblePlan.mockImplementation(async ({scenarioId}: {scenarioId: string}) => {
        sources.set('extra',newText)
        return scenario(scenarioId)
      })
    } else beforePublicationVersionRead.mockImplementation(async name => {
      if (name === 'rule.json') sources.set('extra',newText)
    })
    try {
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' '))
        .toContain('场景 extra 的 Dataset Plan 来源已变化'))
      if (stage === 'before-snapshot') expect(designVersions.size).toBe(0)
      else expect(designVersions.size).toBeGreaterThan(0)
      expect(save).not.toHaveBeenCalled()
      expect(savedVersions.has('orders-page-node')).toBe(false)
    } finally {beforePublicationVersionRead.mockReset();wrapper.unmount()}
  })

  const materializeCascade = (options: Record<string, unknown>) => {
   const scenario=JSON.parse(fixtureText(20))
   scenario.viewCascades=[{kind:'query',cascadeId:'orders-parent',parentTable:'Orders',parentViewId:'detail',childTable:'Orders',childViewId:'default',
    filterBindings:[{sourceField:'id',targetField:'id',operator:'eq'}],...options}]
   return JSON.stringify(scenario)
  }
  const unsupportedPlanDefaults = [
   {member:'onRequestComplete',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"onRequestComplete":"loadFollowup"'),error:'不支持保存 onRequestComplete'},
   {member:'newRowFields',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"newRowFields":[]'),error:'不支持保存 newRowFields'},
   {member:'queryConfig.filterLookups',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"queryConfig":{"filterLookups":[{"field":"id","sourceViewKey":"scene@Orders@detail","matchField":"id","valueField":"id"}]}'),error:'不支持保存 queryConfig.filterLookups'},
   {member:'allowDelete',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"allowDelete":false'),error:'不支持保存 allowDelete'},
   {member:'lockCurrentWhilePending',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"lockCurrentWhilePending":true'),error:'不支持保存 lockCurrentWhilePending'},
   {member:'autoLoad',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"autoLoad":true'),error:'不支持保存 autoLoad'},
   {member:'autoSelectFirst',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"autoSelectFirst":false'),error:'不支持保存 autoSelectFirst'},
   {member:'selectionDelimiter',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"selectionDelimiter":""'),error:'不支持保存 selectionDelimiter'},
   {member:'treeConfig.rootParentValue',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"treeConfig":{"parentIdField":"id","rootParentValue":"000000"}'),error:'不支持保存 treeConfig.rootParentValue'},
    {member:'treeConfig.textField',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"treeConfig":{"parentIdField":"id","textField":"name"}'),error:'不支持保存 treeConfig.textField'},
   {member:'queryConfig.tree',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"queryConfig":{"outputType":"SelfRefData","tree":{"keyField":"id","parentField":"parentId","nodeId":"root","mode":"parent"}}'),error:'不支持保存 queryConfig.tree',cold:true},
    {member:'treeConfig.parentIdField',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"treeConfig":{"idField":"id","parentIdField":"parentId"}'),error:'发布树视图与工作场景不一致'},
    {member:'labelField',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"labelField":"id"'),error:'不支持保存 labelField'},
    {member:'fieldOptions',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"fieldOptions":{"id":{"tableName":"Orders","viewId":"detail","valueField":"id"}}'),error:'不支持保存 fieldOptions'},
    {member:'queryConfig.filterLookups',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"queryConfig":{"filterLookups":[{"field":"id","sourceViewKey":"scene@Orders@detail","matchField":"id","valueField":"id"}]}'),error:'不支持保存 queryConfig.filterLookups'},
   {member:'viewCascades input bindings',working:materializeCascade({inputBindings:[{sourceField:'id',target:'queryContext.parentId'}]}),error:'不支持查询输入级联'},
   {member:'viewCascades manual trigger',working:materializeCascade({autoLoad:false}),error:'不支持手动查询级联'},
   {member:'viewCascades text match',working:materializeCascade({filterBindings:[{sourceField:'id',targetField:'id',operator:'contains'}]}),error:'Orders@default.id 不支持 contains'},
   {member:'viewCascades when',working:materializeCascade({when:[{field:'id',equals:'READY'}]}),error:'不支持条件查询级联'},
   {member:'queryConfig.fields',working:explicitFieldsText,error:'不支持保存显式 queryConfig.fields'},
   {member:'queryConfig.maxRows',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"queryConfig":{"allPages":true,"maxRows":1}'),error:'不支持保存非默认 queryConfig.maxRows'},
   {member:'queryContext',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"queryContext":{"region":"north"}'),error:'不支持保存非空 queryContext'},
   {member:'sortExpression',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"sortExpression":[{"field":"id","direction":"desc"}]'),error:'不支持保存独立 sortExpression'},
   {member:'filterExpression',working:fixtureText(20).replace('"pageSize":20','"pageSize":20,"filterExpression":{"field":"id","operator":"eq","value":"ONE"}'),error:'不支持保存可替换的初始过滤'},
  ]
  it.each(unsupportedPlanDefaults.flatMap(definition=>
   (definition.cold ? ['initial','assembly','pointer','cold'] as const : ['initial','assembly','pointer'] as const)
    .map(phase=>({...definition,phase}))
  ))('rejects the stored Plan when $member is found at $phase',async ({member,phase,working,error})=>{
   configurePublicationSources('Dataset Plan')
   const {page,state,save,wrapper}=await openPublication('[]')
   expect(working).not.toBe(fixtureText(20))
   let workingVisible = phase === 'initial' || phase === 'cold'
   httpGet.mockImplementation(async (url:string)=>({content:url === 'scenario:scene'
    ? (workingVisible ? working : fixtureText(20)) : url.startsWith('scenario:') ? null : url.endsWith('/rule.json')?'[]':''}))
   const observe=async()=>{
    workingVisible = true
    await state.loadSelectedScenarioViews()
    const source=state.editor.getScenarioViews('scene')
    if(!source)throw Error('Missing the original loaded working scene')
    expect(source.savedText).toBe(working)
    expect(state.editor.getScenarioDefinitions('scene')?.getView('DataViewDefinition')?.hasEditingChanges()).toBe(false)
   }
   try{
    if(phase==='initial')await observe()
    else if(phase==='assembly'){
     assemblePlan.mockImplementationOnce(async ({scenarioId}: {scenarioId: string})=>{
      await observe()
      return scenario(scenarioId)
     })
    }else if(phase==='pointer'){
     const view=state.blueprintWorkspaceDataView.value!.view
     const apply=view.applyEditingRows.bind(view)
     vi.spyOn(view,'applyEditingRows').mockImplementationOnce(async ids=>{
      const result=await apply(ids)
      await observe()
      return result
     })
    }
    page.actions.value.saveDelivery()
    const status=()=>state.statusMessages.value.map(message=>message.text).join(' ')
    await vi.waitFor(()=>expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/))
    if(member.startsWith('viewCascades')){
     expect(status()).toContain('Orders@default')
     expect(status()).toContain(`场景 scene`)
     expect(status()).toContain(error)
    }else expect(status()).toContain(`scene Orders@default ${error}`)
    expect(savedVersions.has('orders-page-node')).toBe(false)
    expect(scenarioVersions.size).toBe(0)
    expect(httpPut).not.toHaveBeenCalled()
    if(phase!=='pointer'){
     expect(save).not.toHaveBeenCalled()
     expect(designVersions.size).toBe(0)
     expect(designWorking.size).toBe(0)
    }else{
     expect(save).toHaveBeenCalledOnce()
     expect(designVersions.size).toBeGreaterThan(0)
    }
   }finally{wrapper.unmount()}
  })

  it.each(['id', 'parentId'])('publishes a tree only if the formally assembled node key matches (%s)', async primaryKey => {
   const {sources} = configurePublicationSources('Dataset Plan')
   const treeConfig = {idField:'id', parentIdField:'parentId'}
   const working = fixtureText(20).replace('"pageSize":20', `"pageSize":20,"treeConfig":${JSON.stringify(treeConfig)}`)
   sources.set('scene', buildRuntimeDataSetPlanText({
    scenarioId:'scene', space:{rowid:'scene', Name:'scene'},
    models:[{rowid:'orders-model', Name:'Orders', Type:'数据库表'}],
    fields:['id', 'parentId'].map(name => ({rowid:`orders-${name}`, dataModelId:'orders-model', type:'dataModel',
     Name:name, FieldType:'varchar', IsOutput:1, IsPKey:name === 'id' ? 1 : 0})),
    relations:[], scenarioConfig:{tables:{Orders:{
     modelBinding:{modelId:'orders-model', modelName:'Orders'}, views:{default:{treeConfig}, detail:{}},
    }}},
   }))
   assemblePlan.mockImplementation(async ({scenarioId, text}: {scenarioId:string; text:string}) => {
    const plan = parseRuntimeDataSetPlanFile(text, scenarioId)
    return DataSet.fromJson(compileRuntimeDataSetPlan(plan, scenarioId === 'scene'
     ? {resolveFieldPrimaryKey: ({fieldName}) => fieldName === primaryKey} : {}).metadata)
   })
   const {page, state, save, wrapper} = await openPublication('[]')
   try {
    httpGet.mockImplementation(async (url:string) => ({content:url === 'scenario:scene'
     ? working : url.startsWith('scenario:') ? null : url.endsWith('/rule.json') ? '[]' : ''}))
    expect(state.editor.getScenarioViews('scene')).toBeNull()
    page.actions.value.saveDelivery()
    const status = () => state.statusMessages.value.map(message => message.text).join(' ')
    await vi.waitFor(() => expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/))
    if (primaryKey !== 'id') {
     expect(status()).toContain('scene Orders@default 发布树视图与工作场景不一致')
     expect(designVersions.size).toBe(0)
     expect(designWorking.size).toBe(0)
     expect(save).not.toHaveBeenCalled()
     return
    }
    expect(status()).toContain('发布指针已一次切换并读回')
    expect(save).toHaveBeenCalledOnce()
    const reopened = DataSet.fromRuntimeDataSetPlan(sources.get('scene')!)
    try {
     expect(reopened.getView('Orders', 'default')?.treeConfig).toEqual(treeConfig)
    } finally {reopened.destroy()}
   } finally {wrapper.unmount()}
  })

  it.each(['cold', 'assembly', 'pointer', 'unbound', 'regenerated', 'removed-detail'])('blocks a saved v1 Plan after a working binding changes at %s', async phase => {
   const {sources} = configurePublicationSources('Dataset Plan')
   const treeConfig = {idField:'id', parentIdField:'parentId'}
   const modelBinding = {modelId:'orders-model', modelName:'Orders'}
   const scenarioConfig = {scenarioId:'scene', tables:{Orders:{modelBinding,
    views:{default:{}, detail:{}, branches:{treeConfig}},
   }}}
   const unboundConfig = {schemaVersion:2, resourceRelations:[], scenarioId:'scene', tables:{}}
   const planText = buildRuntimeDataSetPlanText({
    scenarioId:'scene', space:{rowid:'scene', Name:'scene'},
    models:[{rowid:'orders-model', Name:'Orders', Type:'数据库表'}],
    fields:['id','parentId'].map(name=>({rowid:`orders-${name}`,dataModelId:'orders-model',type:'dataModel',
     Name:name,FieldType:'varchar',IsOutput:1,IsPKey:name==='id'?1:0})),
    relations:[],scenarioConfig:phase === 'regenerated' ? unboundConfig : scenarioConfig,
   })
   sources.set('scene', planText)
   const rule = phase === 'regenerated'
    ? JSON.stringify([{id:'unbound-default',type:'r-table',props:{dataViewKey:'scene@Orders@default'}}]) : '[]'
   const {page,state,save,wrapper} = await openPublication(rule)
   let removed = phase === 'cold' || phase === 'unbound'
   const observeRemoval = async () => {
    removed = true
    await state.loadSelectedScenarioViews()
   }
   assemblePlan.mockImplementation(async ({scenarioId,text}: {scenarioId:string; text:string}) => {
    if (phase === 'assembly' && scenarioId === 'scene' && !removed) await observeRemoval()
    return DataSet.fromJson(compileRuntimeDataSetPlan(parseRuntimeDataSetPlanFile(text,scenarioId)).metadata)
   })
   httpGet.mockImplementation(async (url:string) => ({content:url==='scenario:scene'
    ? (phase === 'unbound' || phase === 'regenerated' ? JSON.stringify(unboundConfig)
      : phase === 'removed-detail' ? JSON.stringify({...scenarioConfig,schemaVersion:2,resourceRelations:[],
        tables:{Orders:{modelBinding,views:{default:{},branches:{treeConfig}}}}})
      : removed ? fixtureText(20) : JSON.stringify(scenarioConfig))
    : url.startsWith('scenario:') ? null : url.endsWith('/rule.json') ? rule : ''}))
   try {
    expect(state.editor.getScenarioViews('scene')).toBeNull()
    if (phase === 'pointer') {
     const view = state.blueprintWorkspaceDataView.value!.view
     const apply = view.applyEditingRows.bind(view)
     vi.spyOn(view,'applyEditingRows').mockImplementationOnce(async ids => {
      const result = await apply(ids)
      await observeRemoval()
      return result
     })
    }
    page.actions.value.saveDelivery()
    const status=()=>state.statusMessages.value.map(message=>message.text).join(' ')
    await vi.waitFor(()=>expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/))
    const error = phase === 'removed-detail' ? 'detail' : phase === 'unbound' ? '发布 Plan 含未绑定模型 orders-model'
     : phase === 'regenerated' ? 'scene@Orders@default' : 'scene Orders@branches 已从工作场景删除'
    expect(status()).toContain(error)
    expect(savedVersions.has('orders-page-node')).toBe(false)
    if (phase === 'pointer') {
     expect(save).toHaveBeenCalledOnce()
     expect(designVersions.size).toBeGreaterThan(0)
    } else {
     expect(save).not.toHaveBeenCalled()
     expect(designVersions.size).toBe(0)
     expect(designWorking.size).toBe(0)
    }
   } finally {wrapper.unmount()}
  })

  it('reads the original Plan publication receipt after the working fields and formal model binding change', async () => {
   configurePublicationSources('Dataset Plan')
   const {page,state,wrapper}=await openPublication('[]')
   const writePointer=vi.spyOn(savedVersions,'set')
   previewCalls.get('orders-page-node')!.failReadback=true
   const status=()=>state.statusMessages.value.map(message=>message.text).join(' ')
   try {
    page.actions.value.saveDelivery()
    await vi.waitFor(()=>expect(status()).toContain('publication readback interrupted'))
    const snapshots=new Map(designVersions)
    const workingFiles=new Map(designWorking)
    httpGet.mockImplementation(async (url: string) => ({content:url==='scenario:scene'?explicitFieldsText:url.endsWith('/rule.json')?'[]':''}))
    await state.loadSelectedScenarioViews()
    expect(state.editor.getScenarioViews('scene')?.savedText).toBe(explicitFieldsText)
    planModelBindings.set('extra', 'b'.repeat(64))
    page.verifyPendingWrites()
    await vi.waitFor(()=>expect(status()).toContain('发布指针已一次切换并读回'))
    expect(savedVersions.get('orders-page-node')).toBe('r=1;s=1;t=1;m=1')
    expect(writePointer).toHaveBeenCalledExactlyOnceWith('orders-page-node','r=1;s=1;t=1;m=1')
    expect(designVersions).toEqual(snapshots)
    expect(designWorking).toEqual(workingFiles)
   } finally {writePointer.mockRestore();wrapper.unmount()}
  })

  it.each(['same', 'cold'] as const)('allows a new publication after the original pointer was formally rejected in a %s workspace', async kind => {
   configurePagedataAssembly()
   const nodeId = 'orders-page-node'
   let stage = await openPublication('[]')
   const first = stage.state.blueprintWorkspaceDataView.value!
   previewCalls.get(nodeId)!.rejectPointer = true
   const status = () => stage.state.statusMessages.value.map(item => item.text).join(' ')
   try {
    stage.page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(status()).toContain('fixture formal pointer rejection'))
    expect(stage.save).toHaveBeenCalledOnce()
    expect(first.hasPendingBlueprintCommand).toBe(false)
    expect(stage.page.canVerifyPendingWrites.value).toBe(false)
    expect(first.value('VersionId')).toBe('')
    expect(savedVersions.has(nodeId)).toBe(false)
    const snapshots = new Map(designVersions)
    const scenarioWrites = [...scenarioCreateCalls]
    expect(snapshots.size).toBeGreaterThan(0)
    if (kind === 'cold') {
     stage.wrapper.unmount()
     stage = await openPublication('[]')
     const reopened = stage.state.blueprintWorkspaceDataView.value!
     expect(reopened).not.toBe(first)
     expect(reopened.value('VersionId')).toBe('')
    }
    previewCalls.get(nodeId)!.rejectPointer = false
    stage.page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(status()).toContain('发布指针已一次切换并读回'))
    expect(stage.save).toHaveBeenCalledTimes(kind === 'same' ? 2 : 1)
    expect(designVersions).toEqual(snapshots)
    expect(scenarioCreateCalls).toEqual(scenarioWrites)
    expect(savedVersions.get(nodeId)).toBe('r=1;s=1;t=1;m=1')
   } finally {stage.wrapper.unmount()}
  })

  it.each(['Dataset Plan', 'pagedata'].flatMap(kind => [
   {scenarioId:'scene', phase:'initial'},
   {scenarioId:'extra', phase:'initial'},
   {scenarioId:'scene', phase:'assembly'},
   {scenarioId:'scene', phase:'pointer'},
  ].map(entry => ({kind,...entry}))))('does not publish $kind over a draft in $scenarioId at $phase', async ({kind, scenarioId, phase}) => {
   const {assembled} = configurePublicationSources(kind)
   const {page, state, save, wrapper} = await openPublication('[]')
   try {
    await state.loadSelectedScenarioViews()
    const draft = (await state.editor.loadScenarioDefinitions({scenarioId})).getView('DataViewDefinition')
    if (!draft) throw new Error('The original scenario owner is absent')
    if (phase === 'pointer') {
     const view = state.blueprintWorkspaceDataView.value!.view
     const apply = view.applyEditingRows.bind(view)
     vi.spyOn(view, 'applyEditingRows').mockImplementationOnce(async ids => {
      const result = await apply(ids)
      await state.writeScenarioViewText(fixtureText(66))
      return result
     })
    } else if (phase === 'assembly') {
     const assemble = kind === 'pagedata' ? previewLoad : assemblePlan
     assemble.mockImplementationOnce(async ({scenarioId: assemblyId}: {scenarioId: string}) => {
      await state.writeScenarioViewText(fixtureText(66))
      const dataSet = scenario(assemblyId)
      assembled.push(dataSet)
      return kind === 'pagedata' ? {dataSet} : dataSet
     })
    } else if (scenarioId === 'scene') {
     await state.writeScenarioViewText(fixtureText(66))
    } else {
     await draft.refresh()
     const row = draft.rows.find(item => item['viewId'] === 'default')
     const rowId = row ? draft.getPkKey(row) : undefined
     if (rowId === undefined) throw new Error('The original additional scenario row is absent')
     draft.updateEditingValue(rowId, 'pageSize', 66)
    }
    expect(draft.hasEditingChanges()).toBe(phase === 'initial')
    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join('\n'))
     .toContain(`场景 ${scenarioId} 有未保存或未确认的 pagedata 修改`))
    expect(draft.hasEditingChanges()).toBe(true)
    expect(httpPut).not.toHaveBeenCalled()
    expect(assembled.every(dataSet => dataSet.destroyed)).toBe(true)
    expect(savedVersions.has('orders-page-node')).toBe(false)
    if (phase === 'pointer') {
     expect(save).toHaveBeenCalledOnce()
     expect(designVersions.size).toBeGreaterThan(0)
    } else {
     expect(save).not.toHaveBeenCalled()
     expect(designVersions.size).toBe(0)
    }
    if (kind === 'pagedata' && phase === 'pointer') expect(scenarioCreateCalls.length).toBeGreaterThan(0)
    else expect(scenarioCreateCalls).toEqual([])
   } finally {wrapper.unmount()}
  })

  it('checks an independently confirmed working source immediately before Plan pointer submission', async () => {
   configurePublicationSources('Dataset Plan')
   const {page, state, save, wrapper} = await openPublication('[]')
   const original = fixtureText(20)
   const remote = new Map([['scenario:scene', original]])
   httpGet.mockImplementation(async (url: string) => ({content: remote.get(url)
    ?? (url.startsWith('scenario:') ? null : url.endsWith('/rule.json') ? '[]' : '')}))
   httpPut.mockImplementation(async (url: string, payload: {content: string}) => {remote.set(url, payload.content)})
   try {
    await state.loadSelectedScenarioViews()
    const workspace = state.editor
    const design = workspace.getScenarioDefinitions('scene')?.getView('DataViewDefinition')
    const baseline = workspace.getScenarioViews('scene')
    if (!design || !baseline) throw new Error('Original loaded definition is missing')
    expect(baseline.savedText).toBe(original)
    const view = state.blueprintWorkspaceDataView.value!.view
    const apply = view.applyEditingRows.bind(view)
    vi.spyOn(view, 'applyEditingRows').mockImplementationOnce(async ids => {
     const result = await apply(ids)
     await state.writeScenarioViewText(fixtureText(66))
     await state.saveScenarioViewText()
     expect(design.hasEditingChanges()).toBe(false)
     return result
    })
    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join('\n'))
     .toContain('场景 scene 的工作来源在发布期间已保存变更'))
    expect(JSON.parse(remote.get('scenario:scene') ?? '')).toMatchObject({tables:{Orders:{views:{default:{pageSize:66}}}}})
    expect(httpPut.mock.calls.filter(([key]) => key === 'scenario:scene')).toHaveLength(1)
    expect(design.hasEditingChanges()).toBe(false)
    expect(save).toHaveBeenCalledOnce()
    expect(designVersions.size).toBeGreaterThan(0)
    expect(savedVersions.has('orders-page-node')).toBe(false)
   } finally {wrapper.unmount()}
  })

  it.each(['pagedata', 'Dataset Plan'])('rejects an unavailable named view before writing snapshots with %s', async kind => {
   const {assembled, sources} = configurePublicationSources(kind)
   const rule = JSON.stringify([{id:'dialog', type:'r-dialog', props:{dataViewKey:'Orders@default',
    footer:{children:[{id:'select', type:'r-select', props:{optionDataViewKey:'extra@Orders@unavailable'}}]},
   }}])
   const {page, state, save, wrapper} = await openPublication(rule)
   try {
    page.actions.value.saveDelivery()
    const status = () => state.statusMessages.value.map(message => message.text).join('\n')
    await vi.waitFor(() => expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/))
    expect(status()).toContain('页面绑定的视图不存在: extra@Orders@unavailable')
    expect(designVersions.size).toBe(0)
    expect(scenarioVersions.size).toBe(0)
    expect(designWorking.size).toBe(0)
    expect(save).not.toHaveBeenCalled()
    expect(assembled).toHaveLength(2)
    expect(assembled.every(dataSet => dataSet.destroyed)).toBe(true)
    if (kind === 'Dataset Plan') {
     expect(assemblePlan.mock.calls.map(([input]) => [input.scenarioId, input.text])).toEqual([...sources])
     expect(previewLoad).not.toHaveBeenCalled()
    }
   } finally {wrapper.unmount()}
  })

  it.each(['pagedata', 'Dataset Plan'])('rejects an invalid captured script before writing with %s', async kind => {
   const {assembled} = configurePublicationSources(kind)
   const {page, state, save, wrapper} = await openPublication('[]', 'function broken( {')
   try {
    page.actions.value.saveDelivery()
    const status = () => state.statusMessages.value.map(message => message.text).join('\n')
    await vi.waitFor(() => expect(status()).toContain('交付保存失败'))
    expect(status()).toContain('orders-page 的 script.js')
    expect(designVersions.size).toBe(0)
    expect(scenarioVersions.size).toBe(0)
    expect(designWorking.size).toBe(0)
    expect(assembled).toHaveLength(0)
    expect(save).not.toHaveBeenCalled()
   } finally {wrapper.unmount()}
  })

  it.each(['pagedata', 'Dataset Plan'])('checks captured script syntax without executing it before publication with %s', async kind => {
   configurePublicationSources(kind)
   const script = 'throw new Error("publication must not execute this"); function __init__() {}'
   const {page, state, save, wrapper} = await openPublication('[]', script)
   try {
    page.actions.value.saveDelivery()
    const status = () => state.statusMessages.value.map(message => message.text).join('\n')
    await vi.waitFor(() => expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/))
    expect(status()).toContain('发布指针已一次切换并读回')
    expect([...designVersions.values()]).toContain(script)
    expect(save).toHaveBeenCalledOnce()
   } finally {wrapper.unmount()}
  })

  it('publishes a valid local binding and additional graph sources from the captured pagedata', async () => {
   const assembled = configurePagedataAssembly()
   const rule = JSON.stringify([{id:'graph', type:'r-graph', props:{
    dataViewKey:'Orders@default', edgeDataViewKey:'extra@Orders@default',
    additionalNodeSources:[{dataViewKey:'extra@Orders@default'}],
   }}])
   const {page, state, save, wrapper} = await openPublication(rule)
   try {
    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join('\n'))
     .toContain('发布指针已一次切换并读回'))
    expect(previewLoad.mock.calls.map(([input]) => [input.scenarioId, input.config.toJSON().tables.Orders.views.default.pageSize]))
     .toEqual([['scene', 20], ['extra', 20]])
    expect(assembled).toHaveLength(2)
    expect(assembled.every(dataSet => dataSet.destroyed)).toBe(true)
    expect([...scenarioVersions.keys()]).toEqual(['scene', 'extra'])
    expect([...designVersions.values()]).toContain(rule)
    expect(save).toHaveBeenCalledOnce()
    expect(savedVersions.get('orders-page-node')).toBe('r=1;s=1;t=1;m=1')
   } finally {wrapper.unmount()}
  })


  const missingView = 'extra@Orders@missing'
  const viewBindingCases = [
   {name:'mention trigger', node:{type:'r-mention', props:{field:'id', mentionTriggers:[
     {prefix:'@', split:' ', options:{dataViewKey:'Orders@default'}},
     {prefix:'#', split:' ', options:{dataViewKey:missingView}},
   ]}}},
   {name:'popover content', node:{type:'r-popover', props:{contentChildren:[{type:'r-form', props:{dataViewKey:missingView}}]}}},
   {name:'field header', node:{type:'r-table', props:{dataViewKey:'Orders@default'}, children:[
    {type:'r-text', props:{field:'id',header:{type:'r-form',props:{dataViewKey:missingView}}}},
   ]}},
   {name:'original simple header', node:{type:'r-form',props:{header:{dataViewKey:missingView}}}},
   {name:'nested JSON form option', node:{type:'r-json', props:{field:'id',mode:'form',schema:{
    properties:{outer:{type:'object',properties:{choice:{type:'string','x-optionDataViewKey':missingView}}}},
   }}}},
   {name:'JSON form array option', node:{type:'r-json',props:{field:'id',mode:'form',schema:{
    properties:{choices:{type:'array',items:{type:'string'},'x-optionDataViewKey':missingView}},
   }}}},
  ]
  it.each(['pagedata', 'Dataset Plan'].flatMap(kind => viewBindingCases.map(entry => ({kind,...entry}))))
   ('checks the published $name before writing with $kind', async ({kind,node}) => {
   configurePublicationSources(kind)
   const rule = JSON.stringify([{type:'r-form',props:{dataViewKey:'Orders@default'},children:[node]}])
   const {page, state, save, wrapper} = await openPublication(rule)
   try {
    page.actions.value.saveDelivery()
    const status = () => state.statusMessages.value.map(message => message.text).join(' ')
    await vi.waitFor(() => expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/))
    expect({wrotePointer:save.mock.calls.length, toolVersions:designVersions.size, scenarioVersions:scenarioVersions.size,
     workingFiles:designWorking.size, status:status()}).toEqual({
     wrotePointer:0, toolVersions:0, scenarioVersions:0, workingFiles:0,
     status:expect.stringContaining('页面绑定的视图不存在: extra@Orders@missing'),
    })
   } finally {wrapper.unmount()}
  })

  registerPublicationComponentCases(openPublication)

  it.each(['pagedata', 'Dataset Plan'])('publishes declared view bindings and preserves ordinary business data with %s', async kind => {
   configurePublicationSources(kind)
   const trigger = {prefix:'@', split:' ', options:{dataViewKey:'extra@Orders@default'}}
   const business = {'x-optionDataViewKey':'business-value', example:{type:'r-button', props:{requiredComponentVersion:'business-value'}}}
   const excluded = {properties:{choice:{type:'string',...business}}}
   const rule = JSON.stringify([{type:'r-form', props:{dataViewKey:'Orders@default'}, children:[
    {type:'r-mention', props:{field:'id', mentionTriggers:[trigger]}},
    {type:'r-popover', props:{contentChildren:[{type:'r-form',props:{dataViewKey:'Orders@default'}}]}},
    {type:'r-table',props:{dataViewKey:'Orders@default'},children:[{type:'r-text',props:{field:'id',
     header:{type:'r-form',props:{dataViewKey:'extra@Orders@default'}}}}]},
    {type:'r-json',props:{mode:'form',field:'id',schema:{...business,properties:{
     outer:{type:'object',...business,properties:{choice:{type:'string','x-optionDataViewKey':'extra@Orders@default',
      default:business,examples:[business],enum:[business],oneOf:[business]}}},
     choices:{type:'array',items:{type:'string',...business},'x-optionDataViewKey':'extra@Orders@default'},
    }}}},
    {type:'r-json',props:{mode:'properties',field:'id',schema:excluded}},
    {type:'r-json',props:{mode:'form',dataMember:'rows',dataViewKey:'Orders@default',schema:excluded}},
    {type:'r-section',props:{header:{type:'r-header',props:{dataViewKey:'business-value'},
     children:[{type:'r-form',props:{dataViewKey:'extra@Orders@default'}}]}}},
    {type:'r-button', props:{action:'host-command', command:'fixture.read',
     input:{mentionTriggers:[{...trigger, options:{dataViewKey:'business-value'}}],
      header:{type:'r-form',props:{dataViewKey:'business-value'}}, schema:excluded,
      contentChildren:[{type:'r-form',props:{dataViewKey:'business-value'}}]}}},
   ]}])
   const {page, state, save, wrapper} = await openPublication(rule)
   try {
    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' '))
     .toContain('发布指针已一次切换并读回'))
    expect([...designVersions.values()]).toContain(rule)
    expect(save).toHaveBeenCalledOnce()
   } finally {wrapper.unmount()}
  })

  const uncoveredLocations = [
   {type:'r-filter-expression', property:'columnDataViewKey'},
   {type:'r-filter-expression', property:'inputParameterDataViewKey'},
   {type:'r-value-function', property:'inputParameterDataViewKey'},
   {type:'r-value-function', property:'publicParameterDataViewKey'},
   {type:'r-button', property:'resultDataViewKey'},
  ]
  const sourceKinds = ['pagedata', 'Dataset Plan']
  async function rejectBinding(rule: string, error: string) {
    const {page, state, save, wrapper} = await openPublication(rule)
    try {
     page.actions.value.saveDelivery()
     const status = () => state.statusMessages.value.map(message => message.text).join('\n')
     await vi.waitFor(() => expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/))
     expect(status()).toContain(error)
     expect(designVersions.size).toBe(0)
     expect(scenarioVersions.size).toBe(0)
     expect(designWorking.size).toBe(0)
     expect(save).not.toHaveBeenCalled()
    } finally {wrapper.unmount()}
  }
  it.each(sourceKinds.flatMap(kind => ['body','actions'].map(zone => ({kind, zone}))))
   ('rejects a missing inherited $zone row field before writing with $kind', async ({kind,zone}) => {
    configurePublicationSources(kind)
    const children = [{id:'name',type:'r-input',props:{dataField:'missing'}}]
    const props = {dataViewKey:'extra@Orders@default'}
    const binding = zone === 'body' ? {props,children} : {props:{...props,actions:{children}}}
    await rejectBinding(JSON.stringify([{id:'table',type:'r-table',...binding}]), '找不到视图输出字段 missing')
   })

  it.each(sourceKinds.flatMap(kind => uncoveredLocations.map(location => ({kind, ...location}))))
   ('rejects a missing $type $property before writing with $kind', async ({kind, type, property}) => {
    configurePublicationSources(kind)
    const props = {[property]:'extra@Orders@missing', ...(type === 'r-button' ? {action:'host-command', command:'fixture.read'} : {})}
    await rejectBinding(JSON.stringify([{id:'binding', type, props}]), '页面绑定的视图不存在: extra@Orders@missing')
   })

  it.each([
   {type:'r-button', props:{on:{click:{action:'refresh', dataViewKey:'extra@Orders@missing'}}}},
   {type:'r-button', props:{action:'show-message', message:'confirm',
     then:{action:'host-command', command:'fixture.read', resultDataViewKey:'extra@Orders@missing'}}},
  ])('rejects a missing declared event view before writing', async ({type,props}) => {
   configurePublicationSources('pagedata')
   const {page, state, save, wrapper} = await openPublication(JSON.stringify([{id:'binding',type,props}]))
   try {
    page.actions.value.saveDelivery()
    const status = () => state.statusMessages.value.map(message => message.text).join('\n')
    await vi.waitFor(() => expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/))
    expect(status()).toContain('页面绑定的视图不存在: extra@Orders@missing')
    expect(designVersions.size).toBe(0)
    expect(scenarioVersions.size).toBe(0)
    expect(designWorking.size).toBe(0)
    expect(save).not.toHaveBeenCalled()
   } finally {wrapper.unmount()}
  })

  it.each(['landed', 'landed-with-plan', 'missing', 'mismatched', 'corrupt'] as const)('verifies the original scenario attempt after a working file change, %s',
   async outcome => {
    configurePublicationSources('pagedata')
    loseScenarioReceipt.add('scene')
    const first = await openPublication('[]', 'function previous() {}')
    const status = () => first.state.statusMessages.value.map(message => message.text).join('\n')
    first.page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(status()).toContain('scenario snapshot receipt lost'))
    const scenario = scenarioVersions.get('scene')
    const priorVersion = scenario ? [...scenario.keys()][0] : undefined
    if (scenario === undefined || priorVersion === undefined) throw Error('fixture original scenario version is absent')
    const originalToolVersions = [...designVersions]
    expect(scenarioCreateCalls).toEqual([`scene/${priorVersion}`])
    expect(designWorking.size).toBe(0)
    const key = Object.keys(sessionStorage).find(name => name.includes('spark:page-tool-publication:v1'))
    if (key === undefined) throw Error('fixture publication key is absent')
    const originalJournal = sessionStorage.getItem(key)
    if (originalJournal === null) throw Error('fixture original publication journal is absent')
    const originalScenarioText = scenario.get(priorVersion)
    if (originalScenarioText === undefined) throw Error('fixture original bytes are absent')
    if (outcome === 'missing') scenario.delete(priorVersion)
    if (outcome === 'mismatched') scenario.set(priorVersion, fixtureText(21))
    if (outcome === 'corrupt') scenario.set(priorVersion, 'invalid scenario fixture JSON')
    const originalMatches = outcome === 'landed' || outcome === 'landed-with-plan'
    try {
     httpGet.mockImplementation(async (url: string) => ({content: url.startsWith('scenario:')
      ? fixtureText(20).replaceAll('"scene"', JSON.stringify(url.slice('scenario:'.length)))
      : url.endsWith('/rule.json') ? '[]' : url.endsWith('/script.js') ? 'function newer() {}' : ''}))
     const scriptView = await first.state.loadPageToolFileDataView({pageId:'orders-page',fileName:'script.js'})
     await scriptView.refresh()
     expect(scriptView.currentRow?.['text']).toBe('function newer() {}')
     if (outcome === 'landed-with-plan') configurePublicationSources('Dataset Plan')
     const priorStatuses = new Set(first.state.statusMessages.value)
     const reopenedStatus = () => first.state.statusMessages.value.filter(message => !priorStatuses.has(message)).map(message => message.text).join('\n')
     first.page.actions.value.saveDelivery()
     await vi.waitFor(() => expect(reopenedStatus()).toMatch(/原场景快照已核验|交付保存失败|发布指针已一次切换并读回/))
     expect([...designVersions]).toEqual(originalToolVersions)
     expect(scenarioCreateCalls).toEqual([`scene/${priorVersion}`])
     expect(designWorking.size).toBe(0)
     expect(first.save).not.toHaveBeenCalled()
     if (!originalMatches) {
      expect(sessionStorage.getItem(key)).toBe(originalJournal)
      const expected = {missing:'原快照仍待核验', mismatched:'原快照与本次发布内容不符', corrupt:'JSON'}
      expect(reopenedStatus()).toContain(expected[outcome])
      return
     }
     expect(reopenedStatus()).toContain('原场景快照已核验')
     expect(sessionStorage.getItem(key)).not.toBe(originalJournal)
     first.page.actions.value.saveDelivery()
     await vi.waitFor(() => expect(reopenedStatus()).toContain('发布指针已一次切换并读回'))
     expect(first.save).toHaveBeenCalledOnce()
     expect(scenarioCreateCalls.filter(entry => entry === `scene/${priorVersion}`)).toHaveLength(1)
     if (outcome === 'landed-with-plan') expect(scenarioCreateCalls).toEqual([`scene/${priorVersion}`])
     expect([...designVersions.values()]).toContain('function newer() {}')
    } finally {
     scenario.set(priorVersion, originalScenarioText)
     const dataSet = await first.state.editor.loadScenarioDefinitions({scenarioId:'scene'})
     const view = dataSet.getView('DataViewDefinition')
     if (view?.getSourceHistoryStatus().state === 'unknown') {
      await view.verifySourceHistoryAttempt()
      view.acknowledgeSourceHistoryAttempt()
     }
     first.wrapper.unmount()
    }
   })

  it.each(['rule.json','script.js','style.css','pagedata.json','publication-manifest.json'] as const)(
   'stops a %s publication snapshot when its panel closes during allocation', async fileName=>{
    configurePagedataAssembly()
    const {page,state,save,wrapper}=await openPublication('[]')
    let entered:()=>void=()=>{}
    let release:()=>void=()=>{}
    const allocated=new Promise<void>(resolve=>{entered=resolve})
    const allowDispatch=new Promise<void>(resolve=>{release=resolve})
    beforePublicationSnapshot.mockImplementation(async (candidate:string)=>{
     if(candidate!==fileName)return
     entered()
     await allowDispatch
    })
    let closed=false
    try {
     page.actions.value.saveDelivery()
     await allocated
     const versionsBefore=new Map(designVersions)
     const scenariosBefore=scenarioCreateCalls.length
     expect(state.blueprintPageRuntime.value?.isLoaded).toBe(true)
     wrapper.unmount()
     closed=true
     release()
     await vi.waitFor(()=>expect(state.statusMessages.value.map(message=>message.text).join('\n')).toContain('交付目标已切换'))
     expect(state.blueprintPageRuntime.value?.isLoaded).toBe(true)
     expect(designVersions).toEqual(versionsBefore)
     expect(scenarioCreateCalls).toHaveLength(scenariosBefore)
     expect(save).not.toHaveBeenCalled()
     expect(savedVersions.get('orders-page-node')).toBeUndefined()
    }finally{
     release()
     if(!closed)wrapper.unmount()
     beforePublicationSnapshot.mockReset()
    }
   },
  )

  it('retains an original snapshot in the publication journal if the panel closes during readback', async()=>{
   configurePagedataAssembly()
   const {page,state,save,wrapper}=await openPublication('[]')
   const ruleView=await state.loadPageToolFileDataView({pageId:'orders-page',fileName:'rule.json'})
   const messages=()=>state.statusMessages.value.map(message=>message.text).join('\n')
   let entered:()=>void=()=>{}
   let release:()=>void=()=>{}
   const reading=new Promise<void>(resolve=>{entered=resolve})
   const allowReadback=new Promise<void>(resolve=>{release=resolve})
   let unmount=()=>wrapper.unmount()
   try {
    beforePublicationVersionRead.mockRejectedValueOnce(new Error('fixture lost original rule readback'))
    page.actions.value.saveDelivery()
    await vi.waitFor(()=>expect(messages()).toContain('fixture lost original rule readback'))
    expect(ruleView.getSourceHistoryStatus()).toMatchObject({state:'unknown',version:1})
    expect([...designVersions.values()]).toEqual(['[]'])
    const key=sessionStorage.key(0)
    if(!key)throw Error('Missing original publication journal')
    const retained=sessionStorage.getItem(key)
    expect(retained).toContain('"rule.json":{"version":1,"state":"pending"')
    let ruleReads=0
    beforePublicationVersionRead.mockImplementation(async fileName=>{
     if(fileName!=='rule.json'||++ruleReads!==2)return
     entered()
     await allowReadback
    })
    page.actions.value.saveDelivery()
    await reading
    unmount()
    unmount=()=>{}
    release()
    await vi.waitFor(()=>expect(messages()).toContain('交付目标已切换'))
    expect(ruleView.getSourceHistoryStatus()).toMatchObject({state:'confirmed',version:1})
    expect(sessionStorage.getItem(key)).toBe(retained)
    expect([...designVersions.values()]).toEqual(['[]'])
    expect(save).not.toHaveBeenCalled()
    let reopenedPage!: ReturnType<typeof usePageDesign>
    const reopened=mount(defineComponent({setup(){reopenedPage=usePageDesign(state);return ()=>h('div')}}))
    unmount=()=>reopened.unmount()
    reopenedPage.actions.value.saveDelivery()
    await vi.waitFor(()=>expect(messages()).toContain('发布指针已一次切换并读回'))
    expect([...designVersions.keys()].filter(path=>path.includes('/versions/rule.json/'))).toEqual([
     'homepage/homepage/orders-page/versions/rule.json/1',
    ])
    expect(save).toHaveBeenCalledOnce()
   }finally{
    release()
    unmount()
    beforePublicationVersionRead.mockReset()
   }
  })

  it.each([
   {fileName:'rule.json', result:'verified'}, {fileName:'script.js', result:'verified'},
   {fileName:'style.css', result:'verified'}, {fileName:'publication-manifest.json', result:'verified'},
   {fileName:'rule.json', result:'missing'}, {fileName:'script.js', result:'mismatched'}, {fileName:'style.css', result:'legacy'},
  ] as const)('recovers $fileName after cold reopen without reading the changed work, $result', async ({fileName, result}) => {
   configurePublicationSources('Dataset Plan')
   const first = await openPublication('[]')
   beforePublicationVersionRead.mockImplementation(async name => {
    if (name === fileName) throw Error('fixture lost snapshot receipt')
   })
   let reopened: Awaited<ReturnType<typeof openPublication>> | undefined
   try {
    first.page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(first.state.statusMessages.value.map(message => message.text).join(' ')).toContain('fixture lost snapshot receipt'))
    const original = [...designVersions.keys()].find(path => path.includes(`/versions/${fileName}/`))
    if (!original) throw Error('fixture missing the attempted snapshot')
    if (result === 'missing') designVersions.delete(original)
    if (result === 'mismatched') designVersions.set(original, 'changed snapshot bytes')
    if (result === 'legacy') {
     const key = sessionStorage.key(0)!
     const log = JSON.parse(sessionStorage.getItem(key)!)
     delete log.snapshots[fileName].sha256
     sessionStorage.setItem(key, JSON.stringify(log))
    }
    const originalVersions = [...designVersions]
    const originalJournal = sessionStorage.getItem(sessionStorage.key(0)!)
    const originalWork = [...designWorking]
    expect(first.save).not.toHaveBeenCalled()
    first.wrapper.unmount()
    beforePublicationVersionRead.mockReset()

    reopened = await openPublication('[]', 'function laterWork() {}')
    expect(reopened.state.blueprintWorkspaceDataView.value).not.toBe(first.state.blueprintWorkspaceDataView.value)
    httpGet.mockRejectedValue(Error('working text unavailable'))
    readPlan.mockRejectedValue(Error('working Plan unavailable'))
    httpGet.mockClear()
    readPlan.mockClear()
    expect(reopened.page.canVerifyPendingWrites.value).toBe(true)
    expect(reopened.page.pendingWriteActionLabel.value).toBe('核验原发布快照')
    reopened.page.verifyPendingWrites()
    const status = () => reopened?.state.statusMessages.value.map(message => message.text).join(' ')
    const expected = {verified:'原工具快照已核验', missing:'原快照仍待核验', mismatched:'原快照与本次发布内容不符', legacy:'旧记录需要原工作稿'}
    await vi.waitFor(() => expect(status()).toContain(expected[result]))
    expect(httpGet).not.toHaveBeenCalled()
    expect(readPlan).not.toHaveBeenCalled()
    expect([...designVersions]).toEqual(originalVersions)
    expect([...designWorking]).toEqual(originalWork)
    expect(reopened.save).not.toHaveBeenCalled()
    expect(reopened.page.canVerifyPendingWrites.value).toBe(result !== 'verified')
    if (result !== 'verified') expect(sessionStorage.getItem(sessionStorage.key(0)!)).toBe(originalJournal)
   } finally {
    beforePublicationVersionRead.mockReset()
    if (reopened) reopened.wrapper.unmount()
    else first.wrapper.unmount()
   }
  })

  it.each([
    {outcome:'confirmed', changed:false}, {outcome:'unknown', changed:false},
    {outcome:'confirmed', changed:true}, {outcome:'unknown', changed:true},
  ])('keeps $outcome snapshots while AI review holds publication, changed=$changed', async ({outcome,changed}) => {
    configurePublicationSources('Dataset Plan')
    const {page,state,save,wrapper} = await openPublication('[]')
    const status = () => state.statusMessages.value.map(message => message.text).join(' ')
    const upload = vi.spyOn(designVersions, 'set')
    const review = vi.spyOn(state.pageAiReview, 'value', 'get')
    beforePublicationVersionRead.mockImplementation(async name => {
      if (name !== 'publication-manifest.json') return
      review.mockReturnValue([{sourceText:'测试定义',planningText:'工单策划',description:'工单',name:'script.js', nodeId:'orders-page-node', requestId:'review',
        before:'', proposed:'return 1', validation:'未执行', available:()=>true, readDraft:()=>'', decide:vi.fn()}])
      if (outcome === 'unknown') throw Error('lost manifest readback during review')
    })
    try {
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(status()).toContain(outcome === 'unknown'
        ? 'lost manifest readback during review' : '请先完成页面 AI 编辑和文件审查'))
      beforePublicationVersionRead.mockReset()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      const original = [...designVersions]
      expect(original.some(([key]) => key.includes('/versions/publication-manifest.json/'))).toBe(true)
      upload.mockClear()
      if (outcome === 'unknown') {
        page.verifyPendingWrites()
        await vi.waitFor(() => expect(status()).toContain('原工具快照已核验'))
        await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      }
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(status()).toContain('请先完成页面 AI 编辑和文件审查'))
      expect(save).not.toHaveBeenCalled()
      await vi.waitFor(() => expect(page.delivering.value).toBe(false))
      expect(state.pageAiReview.value).toHaveLength(1)
      expect(upload).not.toHaveBeenCalled()
      review.mockReturnValue([])
      const script = changed ? 'function reviewed() {}' : ''
      if (changed) {
        const read = httpGet.getMockImplementation()
        if (!read) throw Error('缺少工作文件读取')
        httpGet.mockImplementation(async (url:string) => url === 'designfile:homepage/orders-page/script.js'
          ? {content:script} : read(url))
        const view = await state.loadPageToolFileDataView({pageId:'orders-page',fileName:'script.js'})
        await view.refresh()
        expect(view.currentRow?.['text']).toBe(script)
      }
      state.notifyExternalDataViewChanged()
      expect(page.canSaveDelivery.value).toBe(true)
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(status()).toContain('发布指针已一次切换并读回'))
      expect(save).toHaveBeenCalledOnce()
      const pointer = parsePageToolPublicationVersions(savedVersions.get('orders-page-node') ?? '')
      const version = changed ? 2 : 1
      expect(pointer).toMatchObject({script:version, manifest:version})
      const root = 'homepage/homepage/orders-page/versions/'
      expect(designVersions.get(`${root}script.js/${pointer.script}`)).toBe(script)
      const manifest = await parsePageToolPublicationManifest(designVersions.get(`${root}publication-manifest.json/${pointer.manifest}`) ?? '')
      expect(manifest.files.find(file => file.fileName === 'script.js')).toMatchObject({version, sha256:await sha256(script)})
      for (const [key,text] of original) expect(designVersions.get(key)).toBe(text)
      if (!changed) expect(upload).not.toHaveBeenCalled()
    } finally {upload.mockRestore();review.mockRestore();beforePublicationVersionRead.mockReset();wrapper.unmount()}
  })

  it('resumes with the original manifest snapshot and preserves a newer working manifest', async () => {
   configurePublicationSources('Dataset Plan')
   const {page, state, save, wrapper} = await openPublication('[]')
   const manifestKey = 'homepage/orders-page/publication-manifest.json'
   const status = () => state.statusMessages.value.map(message => message.text).join(' ')
   beforePublicationVersionRead.mockImplementation(async name => {
    if (name === 'publication-manifest.json') throw Error('fixture lost manifest snapshot receipt')
   })
   try {
    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(status()).toContain('fixture lost manifest snapshot receipt'))
    const original = [...designVersions]
    expect(original.some(([key]) => key.includes('/versions/publication-manifest.json/'))).toBe(true)
    designWorking.set(manifestKey, 'newer workspace manifest')
    beforePublicationVersionRead.mockReset()
    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(status()).toContain('发布指针已一次切换并读回'))
    expect([...designVersions]).toEqual(original)
    expect(designWorking.get(manifestKey)).toBe('newer workspace manifest')
    expect(save).toHaveBeenCalledOnce()
   } finally {beforePublicationVersionRead.mockReset(); wrapper.unmount()}
  })

  it('verifies the original pagedata while the working Plan is unavailable and keeps a later script draft', async () => {
   configurePublicationSources('pagedata')
   loseScenarioReceipt.add('scene')
   const {page, state, save, wrapper} = await openPublication('[]')
   const status = () => state.statusMessages.value.map(message => message.text).join(' ')
   try {
    await state.loadSelectedScenarioViews()
    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(status()).toContain('scenario snapshot receipt lost'))
    const script = await state.loadPageToolFileDataView({pageId:'orders-page', fileName:'script.js'})
    const row = script.currentRow
    const key = row && script.getPkKey(row)
    if (key === undefined || key === null) throw Error('fixture missing the script row')
    await script.editRowById(key, {text:'function laterDraft() {}'})
    await state.writeScenarioViewText(fixtureText(66))
    const draft = state.editor.getScenarioDefinitions('scene')?.getView('DataViewDefinition')
    expect(draft?.hasEditingChanges()).toBe(true)
    const original = [...designVersions]
    readPlan.mockRejectedValue(Error('working Plan unavailable'))
    readPlan.mockClear()
    expect(page.pendingWriteActionLabel.value).toBe('核验原发布快照')
    page.verifyPendingWrites()
    await vi.waitFor(() => expect(status()).toContain('原场景快照已核验'))
    expect(readPlan).not.toHaveBeenCalled()
    expect(script.getEditingRow(key)?.['text']).toBe('function laterDraft() {}')
    expect(draft?.hasEditingChanges()).toBe(true)
    expect([...designVersions]).toEqual(original)
    expect(scenarioCreateCalls).toHaveLength(1)
    expect(designWorking.size).toBe(0)
    expect(save).not.toHaveBeenCalled()
   } finally {wrapper.unmount()}
  })

  it('stops before writing when the captured tool changes during assembly', async () => {
   const {page, state, save, wrapper} = await openPublication('[]')
   const ruleView = await state.loadPageToolFileDataView({pageId:'orders-page', fileName:'rule.json'})
   const row = ruleView.currentRow
   const rowId = row ? ruleView.getPkKey(row) : undefined
   if (rowId === undefined) throw new Error('fixture tool file has no row key')
   const assembled = configurePagedataAssembly()
   previewLoad.mockImplementationOnce(async ({scenarioId}: {scenarioId: string}) => {
    await ruleView.editRowById(rowId, {text:'[ ]'})
    const dataSet = scenario(scenarioId)
    assembled.push(dataSet)
    return {dataSet}
   })
   try {
    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join('\n'))
     .toContain('rule.json 存在未保存的文件 DataView 修改'))
    expect(assembled).toHaveLength(2)
    expect(assembled.every(dataSet => dataSet.destroyed)).toBe(true)
    expect(designVersions.size).toBe(0)
    expect(scenarioVersions.size).toBe(0)
    expect(designWorking.size).toBe(0)
    expect(save).not.toHaveBeenCalled()
   } finally {wrapper.unmount()}
  })

  it('verifies a pending original snapshot before checking the next new write', async () => {
   configurePagedataAssembly()
   const rule = JSON.stringify([{id:'table', type:'r-table', props:{dataViewKey:'Orders@default'}}])
   const {page, state, save, wrapper} = await openPublication(rule)
   const ruleView = await state.loadPageToolFileDataView({pageId:'orders-page', fileName:'rule.json'})
   const createSourceVersion = ruleView.createSourceVersion.bind(ruleView)
   const create = vi.spyOn(ruleView, 'createSourceVersion').mockImplementationOnce(async notify => {
    await createSourceVersion(notify)
    throw new Error('fixture lost original rule snapshot receipt')
   })
   const readback = vi.spyOn(ruleView, 'previewSourceVersion')
   const status = () => state.statusMessages.value.map(message => message.text).join('\n')
   try {
    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(status()).toContain('fixture lost original rule snapshot receipt'))
    expect([...designVersions.values()]).toEqual([rule])
    readback.mockClear()
    previewLoad.mockImplementation(async ({scenarioId}: {scenarioId: string}) => ({dataSet:DataSet.fromJson({scenarioId, tables:{}})}))
    page.actions.value.saveDelivery()
    await vi.waitFor(() => expect(status()).toContain('页面绑定的视图不存在: scene@Orders@default'))
    expect(readback).toHaveBeenCalledWith(1)
    expect(create).toHaveBeenCalledOnce()
    expect([...designVersions.values()]).toEqual([rule])
    expect(scenarioVersions.size).toBe(0)
    expect(save).not.toHaveBeenCalled()
   } finally {wrapper.unmount()}
  })
  it.each([
   {change:'matching', stored:{crudConfig:{timeout:2100}}, current:{crudConfig:{timeout:2100}}},
   {change:'endpoint', stored:{api:{update:{url:'/api/old'}}}, current:{api:{update:{url:'/api/current'}}}},
   {change:'timeout', stored:{crudConfig:{timeout:2100}}, current:{crudConfig:{timeout:3100}}},
   {change:'removed', stored:{api:{create:{url:'/api/create'}}}, current:{}},
   {change:'legacy', stored:{}, current:{crudConfig:{requireOriginalReceipt:true}}},
  ])('checks table execution before snapshots ($change)', async ({change,stored,current}) => {
   const {sources} = configurePublicationSources('Dataset Plan')
   const plan = JSON.parse(sources.get('scene')!)
   Object.assign(plan.models[0], stored)
   sources.set('scene', JSON.stringify(plan))
   const working = JSON.parse(fixtureText(20))
   Object.assign(working.tables.Orders, current)
   const {page,state,save,wrapper} = await openPublication('[]')
   try {
    httpGet.mockImplementation(async (url:string) => ({content:url === 'scenario:scene'
     ? JSON.stringify(working) : url.startsWith('scenario:') ? null : url.endsWith('/rule.json') ? '[]' : ''}))
    await state.loadSelectedScenarioViews()
    page.actions.value.saveDelivery()
    if (change === 'matching') {
     await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' '))
      .toContain('发布指针已一次切换并读回'))
     expect(save).toHaveBeenCalledOnce()
     expect(savedVersions.has('orders-page-node')).toBe(true)
     return
    }
    await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' '))
     .toContain('orders-model 请求配置或原回执策略不一致'))
    expect(save).not.toHaveBeenCalled()
    expect(savedVersions.has('orders-page-node')).toBe(false)
    expect(designVersions.size).toBe(0)
    expect(designWorking.size).toBe(0)
    expect(scenarioVersions.size).toBe(0)
    expect(httpPut).not.toHaveBeenCalled()
   } finally {wrapper.unmount()}
  })
 })
 it.each(['same','cold','cold-missing','cold-mismatch','cold-recovered','cold-legacy'] as const)('resumes a partial publication with the original confirmed snapshot, %s workspace',async kind=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.endsWith('/rule.json')?'[]':''}))
  const writes = new Map<string, number>()
  const reads = vi.fn(async (name: string) => name === 'rule.json' ? '[]' : (name === 'script.js' && kind === 'cold-mismatch' ? 'different bytes' : ''))
  let rejectScript = true
  async function open() {
   const state=createDevStateWithConfigPages()
   await selectPreviewNode(state,undefined,true)
   await ensureDevStateActivePageLoaded(state)
   const owner=state.blueprintWorkspaceDataView.value!
   const save=vi.spyOn(owner,'saveSelectedNode')
   for (const fileName of state.pageFileNames) {
    const view=await state.loadPageToolFileDataView({pageId:'orders-page',fileName})
    vi.spyOn(view,'acknowledgeSourceHistoryAttempt').mockImplementation(()=>{})
    vi.spyOn(view,'previewSourceVersion').mockImplementation(()=>reads(fileName))
    vi.spyOn(view,'listSourceVersions').mockImplementation(async()=>kind === 'cold-missing' ? [] : [{version:1,label:`1__${fileName}`,lastModified:null}])
    vi.spyOn(view,'createSourceVersion').mockImplementation(async notify=>{
     if (fileName==='script.js' && rejectScript && (kind==='same'||kind==='cold')) {rejectScript=false;throw new Error('script upload rejected')}
     const version=(writes.get(fileName)??0)+1
     const result={version,fileName:`${version}__${fileName}`,message:null}
     notify?.({...result,state:'pending'})
     writes.set(fileName,version)
     if (fileName==='script.js' && rejectScript) {rejectScript=false;throw new Error('script receipt lost')}
     return {...result,state:'confirmed'}
    })
   }
   let page!:ReturnType<typeof usePageDesign>
   const wrapper=mount(defineComponent({setup(){page=usePageDesign(state);return ()=>h('div')}}))
   return {wrapper,state,page,save,owner}
  }
  let stage=await open()
  try {
   stage.page.actions.value.saveDelivery()
   const dispatched = kind !== 'same' && kind !== 'cold'
   await vi.waitFor(()=>expect(stage.state.statusMessages.value.map(status=>status.text).join('\n')).toContain(dispatched?'script receipt lost':'script upload rejected'))
   expect(stage.save).not.toHaveBeenCalled()
   expect(stage.owner.value('VersionId')).toBe('')
   expect(Object.fromEntries(writes)).toEqual(dispatched ? {'rule.json':1,'script.js':1} : {'rule.json':1})
   if (kind!=='same') {
    const original=stage.owner
    stage.wrapper.unmount()
    stage=await open()
    expect(stage.owner).not.toBe(original)
   }
   if (kind === 'cold-legacy') {
    const key = sessionStorage.key(0)!
    const log = JSON.parse(sessionStorage.getItem(key)!)
    delete log.snapshots['script.js'].sha256
    sessionStorage.setItem(key, JSON.stringify(log))
   }
   stage.page.actions.value.saveDelivery()
   if (kind==='cold-missing' || kind==='cold-mismatch') {
    await vi.waitFor(()=>expect(stage.state.statusMessages.value.map(status=>status.text).join('\n')).toContain(
     kind==='cold-missing'?'原快照仍待核验':'原快照与本次发布内容不符'))
    expect(Object.fromEntries(writes)).toEqual({'rule.json':1,'script.js':1})
    expect(stage.save).not.toHaveBeenCalled()
    return
   }
   await vi.waitFor(()=>expect(stage.state.statusMessages.value.map(status=>status.text).join('\n')).toContain('发布指针已一次切换并读回'))
   expect(stage.save).toHaveBeenCalledTimes(1)
   expect(stage.owner.row?.['VersionId']).toBe('r=1;s=1;t=1;m=1')
   expect(Object.fromEntries(writes)).toEqual({'rule.json':1,'script.js':1,'style.css':1})
   expect(reads).toHaveBeenCalledWith('rule.json')
  } finally {stage.wrapper.unmount()}
 })
 it('rejects an undeclared rule binding before loading any preview scenario',async()=>{
  const rule=JSON.stringify([{type:'r-select',props:{optionDataViewKey:'extra@Orders@default'}}])
  httpGet.mockImplementation(async(url:string)=>({content:url.endsWith('/rule.json')?rule:''}))
  const state=createDevStateWithConfigPages()
  await selectPreviewNode(state)
  await ensureDevStateActivePageLoaded(state)
  const wrapper=shallowMount(DevPreviewTab,{props:{state}})
  try {
   await flushPromises()
   expect(wrapper.findAllComponents({name:'DisplayAlert'}).some(alert=>
    String(alert.props('description')).includes('引用了未声明的数据空间'))).toBe(true)
   expect(previewLoad).not.toHaveBeenCalled()
  } finally {wrapper.unmount()}
 })
 it.each(['same','cold','cold-unknown'] as const)('recovers a publication pointer according to its original receipt, %s workspace',async kind=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.endsWith('/rule.json')?'[]':''}))
  const state=createDevStateWithConfigPages()
  await selectPreviewNode(state,undefined,true)
  const call=previewCalls.get('orders-page-node')!
  if(kind==='cold-unknown') call.loseReceipt=true
  else call.failReadback=true
  await ensureDevStateActivePageLoaded(state)
  const owner=state.blueprintWorkspaceDataView.value!
  for (const fileName of state.pageFileNames) {
   const view=await state.loadPageToolFileDataView({pageId:'orders-page',fileName})
   vi.spyOn(view,'acknowledgeSourceHistoryAttempt').mockImplementation(()=>{})
   vi.spyOn(view,'createSourceVersion').mockImplementation(async notify => {
    const attempt={version:1,fileName:`1__${fileName}`,message:null}
    notify?.({...attempt,state:'pending'})
    return {...attempt,state:'confirmed'}
   })
  }
  const save=vi.spyOn(owner.dataSet,'saveChanges')
  let page!:ReturnType<typeof usePageDesign>
  let wrapper=mount(defineComponent({setup(){page=usePageDesign(state);return ()=>h('div')}}))
  try {
   page.actions.value.saveDelivery()
   await vi.waitFor(()=>expect(state.statusMessages.value.map(status=>status.text).join('\n')).toContain(
    kind==='cold-unknown'?'publication receipt lost':'publication readback interrupted'))
   expect(page.canVerifyPendingWrites.value).toBe(true)
   expect(save).toHaveBeenCalledTimes(2)
   if(kind==='same'){
    page.verifyPendingWrites()
    await vi.waitFor(()=>expect(state.statusMessages.value.map(status=>status.text).join('\n')).toContain('发布指针已一次切换并读回'))
   }else{
    wrapper.unmount()
    httpGet.mockImplementation(async(url:string)=>({content:url.endsWith('/rule.json')?'[]':'working content changed since publication'}))
    const reopened=createDevStateWithConfigPages()
    await selectPreviewNode(reopened,undefined,true)
    await ensureDevStateActivePageLoaded(reopened)
    const fresh=reopened.blueprintWorkspaceDataView.value!
    expect(fresh).not.toBe(owner)
    expect(fresh.row?.['VersionId']).toBe('r=1;s=1;t=1;m=1')
    const newSave=vi.spyOn(fresh.dataSet,'saveChanges')
    const files=vi.spyOn(reopened,'loadPageToolFileDataView')
    const readback=vi.spyOn(fresh,'rereadSelectedNode')
    wrapper=mount(defineComponent({setup(){page=usePageDesign(reopened);return ()=>h('div')}}))
    page.actions.value.saveDelivery()
    await vi.waitFor(()=>expect(reopened.statusMessages.value.map(status=>status.text).join('\n')).toContain(
     kind==='cold-unknown'?'尚无权威回执':'发布指针已一次切换并读回'))
    expect(newSave).not.toHaveBeenCalled()
    expect(files).not.toHaveBeenCalled()
    expect(readback).toHaveBeenCalledTimes(kind==='cold-unknown'?0:1)
   }
   expect(save).toHaveBeenCalledTimes(2)
   expect(savedVersions.get('orders-page-node')).toBe('r=1;s=1;t=1;m=1')
  } finally {wrapper.unmount()}
 })
})
