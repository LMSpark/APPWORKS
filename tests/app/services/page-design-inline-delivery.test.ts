import type { AiAgentToolCallOrigin } from '@spark-appworks/spark-ai/agent'
import {describe,expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {ProjectWorkspace,ScenarioDefinitionResource,type PageToolFileName,type ProjectWorkspaceOptions} from '@spark-appworks/spark-project-model'
import {createDefinitionDrafts} from '@/services/page-design/page-design-definition-drafts'
import {createPageDesignInlineDeliveryPort, type PageDesignFileCall} from '@/services/page-design/page-design-inline-delivery'
import {createPageFileResourceView} from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import {guardPageDesignEditor} from '@/services/page-design/page-design-operation-guard'
import type {createPageToolFilesIo} from '@/platform-adapters/page-delivery/file-transport'
import {markFileMutationMayHaveApplied} from '@/platform-adapters/api/design/file-mutation-state'
import fileConfig from '../../../config/pages/application/project-blueprint/pagedata.json'
import definitionConfig from '../../../config/pages/data-platform/data-space-design/pagedata.json'

const storage=vi.hoisted(()=>({io:undefined as unknown}))
vi.mock('@/platform-adapters/page-delivery/file-transport',async importOriginal=>({...await importOriginal<typeof import('@/platform-adapters/page-delivery/file-transport')>(),createPageToolFilesIo:()=>storage.io}))

function createFileOwner(options:{rejectFile?:string;scenarioViews?:ProjectWorkspaceOptions['scenarioViews'];scenarioDefinitions?:ProjectWorkspaceOptions['scenarioDefinitions']}={}){
  const files=new Map<string,string>([['APP/PAGE/rule.json','[]'],['APP/PAGE/script.js','base'],['APP/PAGE/style.css','base']])
  const uploads=vi.fn(async(input:{appId:string;pageId:string;fileName:string;text:string})=>{
    if(input.fileName===options.rejectFile)throw Object.assign(new Error(`write rejected: ${input.fileName}`),{definiteNotApplied:true})
    files.set(`${input.appId}/${input.pageId}/${input.fileName}`,input.text)
  })
  storage.io={list:async()=>[],read:async(appId:string,pageId:string,fileName:string)=>files.get(`${appId}/${pageId}/${fileName}`)??null,
    upload:uploads,remove:async()=>{},listVersions:async()=>[],uploadVersion:async()=>{},readVersion:async()=>null} as unknown as ReturnType<typeof createPageToolFilesIo>
  const workspace=new ProjectWorkspace({projectId:'APP',blueprint:{},...(options.scenarioViews?{scenarioViews:options.scenarioViews}:{}),
    ...(options.scenarioDefinitions?{scenarioDefinitions:options.scenarioDefinitions}:{})})
  workspace.project.setActivePage('PAGE')
  const page=workspace.project.openPageDesign('PAGE');page.markLoaded()
  workspace.project.setActivePage('PAGE')
  const dataSet=DataSet.fromJson({scenarioId:'META',tables:{ProjectToolFile:fileConfig.tables.ProjectToolFile}})
  const views=new Map<PageToolFileName,ReturnType<typeof createPageFileResourceView>>()
  return {files,uploads,workspace,page,dataSet,views,async bind(name:PageToolFileName){
    const view=createPageFileResourceView({dataSet,appId:'APP',pageId:'PAGE',fileName:name,workspace,assertCurrent:()=>{}})
    await view.refresh();page.bindFileDataView(name,view);views.set(name,view);return view
  },async savePageFile(call:PageDesignFileCall){
    const {name}=call
    const view=views.get(name),row=view?.currentRow,id=row&&view?.getPkKey(row)
    if(!view||!row||id===null||id===undefined)throw new Error(`missing bound DataView for ${name}`)
    const result=await dataSet.saveChanges({views:[{tableName:'ProjectToolFile',viewId:view.viewId,ids:[id]}]})
    if(!result.success)throw result.error??new Error(result.message??`save failed: ${name}`)
    return result.data && {call, receipt:result.data}
  },dispose(){dataSet.destroy();workspace.dispose()}}
}

async function loadDefinitions(workspace:ProjectWorkspace,scenarioId:string):Promise<DataSet>{
  const tables=Object.fromEntries(Object.entries(definitionConfig.tables).filter(([,table])=>'resourceId'in table&&table.resourceId.startsWith('pagedata:')))
  const dataSet=DataSet.fromJson({scenarioId:definitionConfig.scenarioId,dataSetName:'Definitions',tables})
  const resource=new ScenarioDefinitionResource({workspace,metadataScenarioId:definitionConfig.scenarioId,targetScenarioId:scenarioId,
    assertCurrent:()=>{},validate:async()=>{}})
  for(const table of Object.values(dataSet.tables))for(const view of table.viewList){
    view.queryContext={...view.queryContext,dataSpaceId:scenarioId}
    view.bindQueryExecutor(resource,{resource:{resourceType:'file',resourceId:table.resourceId!}})
  }
  return dataSet
}

describe('pageDesign inline delivery',()=>{
  it.each(['all-original', 'withdrawn', 'replacement', 'partial-receipt-lost', 'same-key-late-draft', 'receipt-lost-with-later-view'] as const)(
    'checks each original named view row in inline delivery (%s)', async mode => {
      const tables = {Orders: {modelBinding: {modelId: 'orders-model', modelName: 'Orders'},
        views: {default: {pageSize: 20}, detail: {pageSize: 20}, audit: {pageSize: 20}}}}
      let remote = JSON.stringify({scenarioId: 'SCENE-A', tables}), writes = 0
      const losesReceipt = mode === 'partial-receipt-lost' || mode === 'receipt-lost-with-later-view'
      const scenarioViews = {readScope: () => 'scope-A', readText: async () => remote,
        writeText: async (_id: string, text: string) => {
          remote = text
          if (++writes === 1 && losesReceipt) throw Error('scene receipt lost')
        }}
      const owner = createFileOwner({scenarioViews, scenarioDefinitions: loadDefinitions})
      let reopened: ProjectWorkspace | undefined
      const coldRead = async (tableName: string) => {
        reopened?.dispose()
        reopened = new ProjectWorkspace({projectId: 'APP', blueprint: {}, scenarioViews, scenarioDefinitions: loadDefinitions})
        const independent = await reopened.loadScenarioDefinitions({scenarioId: 'SCENE-A'})
        const view = independent.getView(tableName)
        if (!view) throw Error(`missing reopened definition ${tableName}`)
        await view.refresh()
        if (view.loadingError) throw view.loadingError
        return view
      }
      try {
        await owner.bind('script.js')
        owner.page.setFileText('script.js', 'script delivered independently')
        const scene = await owner.workspace.loadScenarioDefinitions({scenarioId: 'SCENE-A'})
        const definitions = scene.getView('DataViewDefinition')!
        await definitions.refresh()
        const layout = scene.getView('DataSpaceLayoutDefinition')!
        if (mode === 'receipt-lost-with-later-view') await layout.refresh()
        const id = (name: string) => {
          const row = definitions.rows.find(item => item['viewId'] === name)
          const key = row && definitions.getPkKey(row)
          if (key === undefined) throw Error(`missing original view definition ${name}`)
          return key
        }
        const retained = id('default'), withdrawn = id('detail'), later = id('audit')
        definitions.updateEditingValue(retained, 'pageSize', 37)
        definitions.updateEditingValue(withdrawn, 'pageSize', 45)
        const port = createPageDesignInlineDeliveryPort({autoSave: true})
        let initialFile = true
        const deliver = () => port.save({editor: owner.workspace, pageId: 'PAGE', scenarioId: 'SCENE-A',
          savePageFile: async call => {
            if (initialFile && mode !== 'all-original') {
              initialFile = false
              if (mode === 'same-key-late-draft') definitions.updateEditingValue(retained, 'pageSize', 56)
              else {
                definitions.discardPendingChanges([withdrawn])
                if (mode === 'replacement') definitions.updateEditingValue(later, 'pageSize', 90)
              }
            }
            return owner.savePageFile(call)
          }})
        const first = await deliver()
        expect(owner.uploads).toHaveBeenCalledTimes(1)
        expect(owner.files.get('APP/PAGE/script.js')).toBe('script delivered independently')
        let read = await coldRead('DataViewDefinition')
        const pages = () => Object.fromEntries(read.rows.map(row => [String(row['viewId']), row['pageSize']]))
        if (mode === 'same-key-late-draft') {
          expect(writes).toBe(0)
          expect(pages()).toEqual({default: 20, detail: 20, audit: 20})
          expect(first.status).toBe('failed')
          expect(definitions.getEditingRow(retained)?.['pageSize']).toBe(56)
          expect(definitions.getEditingRow(withdrawn)?.['pageSize']).toBe(45)
          expect((await deliver()).status).toBe('saved')
          expect(writes).toBe(1)
          read = await coldRead('DataViewDefinition')
          expect(pages()).toEqual({default: 56, detail: 45, audit: 20})
          expect(owner.uploads).toHaveBeenCalledTimes(1)
          return
        }
        expect(writes).toBe(1)
        expect(pages()).toEqual({default: 37, detail: mode === 'all-original' ? 45 : 20, audit: 20})

        if (mode === 'all-original') {
          expect(first).toMatchObject({status: 'saved', artifacts: [
            {kind: 'page-file', name: 'script.js', status: 'saved'},
            {kind: 'scenario-view', name: 'SCENE-A', status: 'saved'},
          ]})
          return
        }
        expect(first.artifacts.find(artifact => artifact.kind === 'page-file')?.status).toBe('saved')
        let settled = first
        if (losesReceipt) {
          expect(first.status).toBe('failed')
          expect(definitions.hasUnconfirmedSave).toBe(true)
          const id = scene.saveJournal.batchId
          if (mode === 'receipt-lost-with-later-view') {
            layout.updateEditingValue(layout.getPkKey(layout.rows[0]!)!, 'modelPositions', {Model: {x: 44, y: 55}})
          }
          const ordinary = vi.spyOn(scene, 'saveChanges')
          const verify = vi.spyOn(scene, 'verifySaveJournalAndRead')
          settled = await deliver()
          expect(scene.saveJournal.batchId).toBe(id)
          expect(definitions.hasUnconfirmedSave).toBe(false)
          expect(ordinary).not.toHaveBeenCalled()
          expect(verify).toHaveBeenCalledExactlyOnceWith({batchId: id, receiptViews: [definitions], readbackViews: []})
          ordinary.mockRestore()
          verify.mockRestore()
        }
        expect(writes).toBe(1)
        expect(owner.uploads).toHaveBeenCalledTimes(1)
        expect(settled).toMatchObject({status: 'failed', message: expect.stringContaining('场景定义保存仅部分确认'),
          artifacts: expect.arrayContaining([{kind: 'scenario-view', name: 'SCENE-A', status: 'dirty'}])})
        if (mode === 'receipt-lost-with-later-view') {
          const reloadedLayout = await coldRead('DataSpaceLayoutDefinition')
          expect(reloadedLayout.rows[0]?.['modelPositions']).toBeUndefined()
          expect(layout.getEditingRow(layout.getPkKey(layout.rows[0]!)!)?.['modelPositions']).toEqual({Model: {x: 44, y: 55}})
          expect((await deliver()).status).toBe('saved')
          expect(writes).toBe(2)
          const afterExplicitSave = await coldRead('DataSpaceLayoutDefinition')
          expect(afterExplicitSave.rows[0]?.['modelPositions']).toEqual({Model: {x: 44, y: 55}})
          expect(owner.uploads).toHaveBeenCalledTimes(1)
        }
        if (mode === 'replacement') {
          expect(definitions.getEditingRow(later)?.['pageSize']).toBe(90)
          expect((await deliver()).status).toBe('saved')
          expect(writes).toBe(2)
          expect(owner.uploads).toHaveBeenCalledTimes(1)
          read = await coldRead('DataViewDefinition')
          expect(pages()).toEqual({default: 37, detail: 20, audit: 90})
        }
      } finally {reopened?.dispose(); owner.dispose()}
    },
  )

  it.each(['script.js','style.css'] as const)('keeps successful DataView receipts when %s is rejected',async failedName=>{
    const owner=createFileOwner({rejectFile:failedName})
    try{
      const script=await owner.bind('script.js'),style=await owner.bind('style.css')
      owner.page.setFileText('script.js','new script');owner.page.setFileText('style.css','new style')
      const result=await createPageDesignInlineDeliveryPort({autoSave:true})
        .save({editor:owner.workspace,pageId:'PAGE',requestId:'partial-1',savePageFile:owner.savePageFile})
      const confirmed = failedName === 'script.js' ? 'style.css' : 'script.js'
      expect(result).toMatchObject({requestId: 'partial-1', fileSettlement: {confirmed: [confirmed], unresolved: [failedName], notDispatched: []}})
      expect(result.message).toContain('partial-1')
      expect(result.message).toContain(`已确认：${confirmed}`)
      expect(result.message).toContain(`待核：${failedName}`)
      expect(result).toMatchObject({status:'failed',artifacts:[
        {kind:'page-file',name:'script.js',status:failedName==='script.js'?'dirty':'saved'},
        {kind:'page-file',name:'style.css',status:failedName==='style.css'?'dirty':'saved'},
      ]})
      const succeeded=failedName==='script.js'?style:script,failed=failedName==='script.js'?script:style
      expect(succeeded.hasEditingChanges()||succeeded.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(failed.hasUnconfirmedSave||failed.hasEditingChanges()||failed.dirtyTracking.hasPendingChanges()).toBe(true)
      expect(owner.uploads).toHaveBeenCalledTimes(2)
    }finally{owner.dispose()}
  })

  it('retains the first original receipt for verification while the second file is saved', async () => {
    const owner = createFileOwner()
    try {
      const script = await owner.bind('script.js'), style = await owner.bind('style.css')
      owner.page.setFileText('script.js', 'submitted script')
      owner.page.setFileText('style.css', 'submitted style')
      owner.uploads.mockImplementationOnce(async input => {
        owner.files.set(`${input.appId}/${input.pageId}/${input.fileName}`, input.text)
        throw markFileMutationMayHaveApplied(new Error('script receipt lost'))
      })
      const result = await createPageDesignInlineDeliveryPort({autoSave: true})
        .save({editor: owner.workspace, pageId: 'PAGE', savePageFile: owner.savePageFile})
      expect(result).toMatchObject({status: 'failed', artifacts: [
        {kind: 'page-file', name: 'script.js', status: 'dirty'}, {kind: 'page-file', name: 'style.css', status: 'saved'},
      ]})
      expect(script.hasUnconfirmedSave).toBe(true)
      expect(style.hasUnconfirmedSave).toBe(false)
      const batchId = owner.dataSet.saveJournal.batchId
      expect(owner.dataSet.saveJournal.views).toMatchObject([{viewId: script.viewId, state: 'unknown'}])
      expect(await owner.dataSet.verifySaveJournal()).toMatchObject({batchId, completed: true})
      expect(owner.uploads.mock.calls.map(([call]) => call.fileName)).toEqual(['script.js', 'style.css'])
      expect(owner.files.get('APP/PAGE/script.js')).toBe('submitted script')
      expect(owner.files.get('APP/PAGE/style.css')).toBe('submitted style')
    } finally {owner.dispose()}
  })

  it.each(['files', 'permission'])('keeps initial delivery scope after changing %s', async mode => {
    const owner = createFileOwner()
    try {
      await owner.bind('script.js')
      await owner.bind('style.css')
      owner.page.setFileText('script.js', 'new script')
      owner.page.setFileText('style.css', 'new style')
      const names: PageToolFileName[] = ['script.js']
      const operations = {style: mode === 'files'}
      if (mode === 'permission') names.push('style.css')
      const port = createPageDesignInlineDeliveryPort({autoSave:true, saveFileNames:names, allowedOperations:operations})
      if (mode === 'files') names.push('style.css')
      else operations.style = true
      const context = {editor:owner.workspace, pageId:'PAGE', savePageFile:owner.savePageFile}
      const report = await port.rollback?.(context, new Error('review'))
      expect((await port.save(context)).status).toBe('saved')
      expect(owner.uploads.mock.calls.map(([call]) => call.fileName)).toEqual(['script.js'])
      expect(owner.files.get('APP/PAGE/style.css')).toBe('base')
      if (mode === 'files') expect(report?.artifacts).toEqual([{kind:'page-file',name:'script.js',status:'dirty'}])
    } finally { owner.dispose() }
  })

  it('commits only the explicitly scoped dirty ProjectToolFile DataView and leaves other files pending',async()=>{
    const owner=createFileOwner()
    try{
      const script=await owner.bind('script.js'),style=await owner.bind('style.css')
      owner.page.setFileText('script.js','new script');owner.page.setFileText('style.css','new style')
      const result=await createPageDesignInlineDeliveryPort({autoSave:true,saveFileNames:['script.js']})
        .save({editor:owner.workspace,pageId:'PAGE',savePageFile:owner.savePageFile})
      expect(result).toMatchObject({status:'saved',artifacts:[{kind:'page-file',name:'script.js',status:'saved'}]})
      expect(owner.uploads.mock.calls.map(([call])=>call.fileName)).toEqual(['script.js'])
      expect(owner.files.get('APP/PAGE/script.js')).toBe('new script')
      expect(owner.files.get('APP/PAGE/style.css')).toBe('base')
      expect(script.hasUnconfirmedSave||script.hasEditingChanges()||script.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(style.hasEditingChanges()||style.dirtyTracking.hasPendingChanges()).toBe(true)
    }finally{owner.dispose()}
  })

  it('rejects a same-text receipt from a previous file call after an independent reload', async () => {
    const owner = createFileOwner()
    try {
      const view = await owner.bind('script.js')
      owner.page.setFileText('script.js', 'same')
      const old = await owner.savePageFile({pageId:'PAGE',name:'script.js',text:owner.page.getFileText('script.js')})
      expect(old?.receipt.viewCount).toBe(1)
      owner.files.set('APP/PAGE/script.js', 'other')
      await view.refresh()
      owner.page.setFileText('script.js', 'same')
      const result = await createPageDesignInlineDeliveryPort({autoSave:true}).save({
        editor:owner.workspace, pageId:'PAGE', savePageFile:async () => {
          view.discardEditingRows()
          owner.files.set('APP/PAGE/script.js', 'same')
          await view.refresh()
          return old
        },
      })
      expect(owner.page.getFileText('script.js')).toBe('same')
      expect(result.status).toBe('failed')
      expect(result.message).toContain('PAGE_DESIGN_FILE_RECEIPT')
      expect(owner.uploads).toHaveBeenCalledOnce()
    } finally {owner.dispose()}
  })

  it('retains the confirmed file when its follow-up fails without repeating the upload', async () => {
    const owner = createFileOwner()
    try {
      await owner.bind('script.js')
      owner.page.setFileText('script.js', 'submitted')
      owner.dataSet.setSaveCompletionHandler(() => {throw Error('follow-up unavailable')})
      const port = createPageDesignInlineDeliveryPort({autoSave:true})
      const context = {editor:owner.workspace, pageId:'PAGE', savePageFile:owner.savePageFile}
      expect(await port.save(context)).toMatchObject({status:'failed', message:expect.stringContaining('follow-up unavailable'),
        artifacts:[{kind:'page-file', name:'script.js', status:'saved'}]})
      expect((await port.save(context)).status).toBe('skipped')
      expect(owner.uploads).toHaveBeenCalledOnce()
      expect(owner.files.get('APP/PAGE/script.js')).toBe('submitted')
    } finally {owner.dispose()}
  })

  it('rejects an older receipt for the same file after the current edit was withdrawn', async () => {
    const owner = createFileOwner()
    try {
      const view = await owner.bind('script.js')
      owner.page.setFileText('script.js', 'previous')
      const old = await owner.savePageFile({pageId:'PAGE',name:'script.js',text:owner.page.getFileText('script.js')})
      expect(old?.receipt.viewCount).toBe(1)
      owner.page.setFileText('script.js', 'candidate')
      const result = await createPageDesignInlineDeliveryPort({autoSave:true}).save({
        editor:owner.workspace, pageId:'PAGE', savePageFile:async call => {
          view.discardEditingRows()
          return old && {call,receipt:old.receipt}
        },
      })
      expect(result.status).toBe('failed')
      expect(result.message).toContain('PAGE_DESIGN_FILE_RECEIPT')
      expect(owner.uploads).toHaveBeenCalledOnce()
      expect(owner.files.get('APP/PAGE/script.js')).toBe('previous')
    } finally {owner.dispose()}
  })

  it.each(['withdrawn', 'other', 'empty'])('requires the original file receipt after %s', async mode => {
    const owner = createFileOwner()
    try {
      const script = await owner.bind('script.js')
      const style = await owner.bind('style.css')
      owner.page.setFileText('script.js', 'candidate')
      const delivery = createPageDesignInlineDeliveryPort({autoSave:true, saveFileNames:['script.js']})
      const result = await delivery.save({editor:owner.workspace, pageId:'PAGE', savePageFile:async call => {
        script.discardEditingRows()
        if (mode === 'withdrawn') return undefined
        if (mode === 'other') owner.page.setFileText('style.css', 'independent')
        const target = mode === 'other' ? style : script
        const receipt = (await owner.dataSet.saveChanges({views:[{tableName:target.tableName, viewId:target.viewId}]})).data
        return receipt && {call, receipt}
      }})
      expect(result.status).toBe('failed')
      expect(result.message).toContain('PAGE_DESIGN_FILE_RECEIPT')
      expect(result.artifacts).toEqual([{kind:'page-file', name:'script.js', status:'skipped'}])
      expect(owner.files.get('APP/PAGE/script.js')).toBe('base')
      expect(owner.uploads).toHaveBeenCalledTimes(mode === 'other' ? 1 : 0)
    } finally {owner.dispose()}
  })

  it('retains an edit made during a DataView upload for the next explicit delivery',async()=>{
    const owner=createFileOwner(),view=await owner.bind('script.js')
    try{
      owner.page.setFileText('script.js','submitted')
      let signalStart:()=>void=()=>undefined,release:()=>void=()=>undefined
      const started=new Promise<void>(resolve=>{signalStart=resolve}),gate=new Promise<void>(resolve=>{release=resolve})
      owner.uploads.mockImplementationOnce(async input=>{signalStart();await gate;owner.files.set(`${input.appId}/${input.pageId}/${input.fileName}`,input.text)})
      const port=createPageDesignInlineDeliveryPort({autoSave:true}),saving=port.save({editor:owner.workspace,pageId:'PAGE',savePageFile:owner.savePageFile})
      await started
      owner.page.setFileText('script.js','next edit')
      release()
      const first=await saving
      expect(first).toMatchObject({
        fileSettlement: {confirmed: ['script.js'], unresolved: [], notDispatched: []},
        artifacts: [{kind: 'page-file', name: 'script.js', status: 'dirty'}],
      })
      expect(first.message).not.toContain('待核：script.js')
      const id=view.getPkKey(view.currentRow!)!
      expect(first.status).toBe('failed')
      expect(owner.uploads).toHaveBeenCalledOnce()
      expect(owner.files.get('APP/PAGE/script.js')).toBe('submitted')
      expect(view.getEditingRow(id)?.['text']).toBe('next edit')
      expect(view.hasEditingChanges(id)||view.dirtyTracking.hasPendingChanges(id)).toBe(true)
      expect(owner.page.getFileText('script.js')).toBe('next edit')
      expect(owner.page.isFileDirty('script.js')).toBe(true)
    }finally{owner.dispose()}
  })

  it('keeps a replacement made during rule preflight out of the captured delivery', async () => {
    const owner = createFileOwner()
    try {
      await owner.bind('rule.json')
      owner.page.setFileText('rule.json', '[{"id":"original","type":"r-text"}]')
      const replacement = '[{"id":"later","type":"r-text"}]'
      const result = await createPageDesignInlineDeliveryPort({autoSave:true}).save({
        editor:owner.workspace, pageId:'PAGE', savePageFile:owner.savePageFile,
        assertRuleReady: () => owner.page.setFileText('rule.json', replacement),
      })
      expect(result).toMatchObject({status:'failed',message:expect.stringContaining('PAGE_DESIGN_FILE_CHANGED')})
      expect(owner.uploads).not.toHaveBeenCalled()
      expect(owner.page.getFileText('rule.json')).toBe(replacement)
    } finally { owner.dispose() }
  })

  it.each(['draft', 'target', 'guard', 'refresh', 'rebind', 'recreated', 'denied', 'readonly'])('keeps a changed second file out of the original delivery after %s changes', async mode => {
    const owner = createFileOwner()
    let release = () => {}
    try {
      await owner.bind('script.js')
      const style = await owner.bind('style.css')
      owner.page.setFileText('script.js', 'submitted script')
      owner.page.setFileText('style.css', 'submitted style')
      let started = () => {}
      const entered = new Promise<void>(resolve => { started = resolve })
      const gate = new Promise<void>(resolve => { release = resolve })
      owner.uploads.mockImplementationOnce(async input => {
        started()
        await gate
        owner.files.set(`${input.appId}/${input.pageId}/${input.fileName}`, input.text)
      })
      const changeDraft = () => owner.page.setFileText('style.css', 'later style draft')
      const context = {
        editor: owner.workspace, pageId: 'PAGE', savePageFile: owner.savePageFile,
        assertCurrent: () => { if (mode === 'guard' && owner.uploads.mock.calls.length === 1) changeDraft() },
      }
      const saving = createPageDesignInlineDeliveryPort({autoSave: true}).save(context)
      await entered
      if (mode === 'draft') changeDraft()
      if (mode === 'target') context.pageId = 'OTHER'
      if (mode === 'refresh' || mode === 'recreated') {
        style.discardEditingRows()
        if (mode === 'refresh') await style.refresh()
        owner.page.setFileText('style.css', 'submitted style')
      }
      if (mode === 'readonly') {
        const access = style.fieldAccess.bind(style)
        vi.spyOn(style,'fieldAccess').mockImplementation((row,field) =>
          field === 'text' ? {...access(row,field),write:'denied'} : access(row,field))
      }
      if (mode === 'denied') vi.spyOn(style, 'editActionState').mockReturnValue('disabled')
      if (mode === 'rebind') owner.page.bindFileDataView('style.css', style)
      release()
      expect(await saving).toMatchObject({status: 'failed', message: expect.stringContaining('PAGE_DESIGN_FILE_CHANGED'),
        fileSettlement: {confirmed: ['script.js'], unresolved: [], notDispatched: ['style.css']},
        artifacts: [{kind: 'page-file', name: 'script.js', status: 'saved'}, {kind: 'page-file', name: 'style.css', status: 'dirty'}]})
      expect(owner.uploads.mock.calls.map(([call]) => call.fileName)).toEqual(['script.js'])
      expect(owner.files.get('APP/PAGE/style.css')).toBe('base')
      const id = style.getPkKey(style.currentRow!)!
      expect(style.getEditingRow(id)?.['text']).toBe(mode === 'draft' || mode === 'guard' ? 'later style draft' : 'submitted style')
    } finally {
      release()
      owner.dispose()
    }
  })

  it.each(['manualOnly', 'manualFirst', 'mixed', 'revised', 'restart', 'replacement', 'withdrawn', 'manualAfter', 'discardForeign', 'asyncEdit', 'duringEdit', 'missingRow'])('selects only original scenario drafts (%s)', async mode => {
    let writes = 0
    let remote = JSON.stringify({ scenarioId: 'SCENE-A', tables: { Orders: {
      modelBinding: { modelId: 'orders-model', modelName: 'Orders' },
      views: { default: { pageSize: 20 }, detail: { pageSize: 20 } },
    } } })
    const workspace = new ProjectWorkspace({ projectId: 'APP', blueprint: {}, scenarioDefinitions: loadDefinitions,
      scenarioViews: { readScope: () => 'scope', readText: async () => remote,
        writeText: async (_id, text) => { remote = text; writes++ } } })
    workspace.project.setActivePage('PAGE')
    workspace.project.openPageDesign('PAGE').markLoaded()
    try {
      const scene = await workspace.loadScenarioDefinitions({ scenarioId: 'SCENE-A' })
      const view = scene.getView('DataViewDefinition')!
      await view.refresh()
      const key = (name: string) => view.getPkKey(view.rows.find(row => row['viewId'] === name)!)!
      const first = key('default'), second = key('detail')
      const definitionDrafts = createDefinitionDrafts(scene)
      const toolCall = {toolName:'model_script', turnId:'orders', round:1, callId:'resize'}
      const initial = {...toolCall, callId:'first'}
      const scriptFor = (origin: AiAgentToolCallOrigin) => guardPageDesignEditor(workspace, { dataSet: true }, {
        pageId: 'PAGE', scenarioId: 'SCENE-A', definitionDrafts, toolCall: origin,
      }).getScenarioDefinitions('SCENE-A')!.getView('DataViewDefinition')!
      const script = scriptFor(toolCall)
      if (mode === 'revised' || mode === 'restart') {
        const firstTool = scriptFor(initial)
        firstTool.updateEditingValue(first, 'pageSize', 29)
        if (mode === 'restart') firstTool.discardEditingRows([first])
      }
      view.updateEditingValue(second, 'pageSize', 72)
      if (mode === 'manualFirst') {
        expect(() => script.updateEditingValue(second, 'pageSize', 75)).toThrow('草稿')
        expect(view.getEditingRow(second)?.['pageSize']).toBe(72)
        return
      }
      if (mode === 'discardForeign') {
        expect(() => script.discardEditingRows([second])).toThrow('草稿')
        expect(() => script.discardPendingChanges()).toThrow('行键')
        expect(view.getEditingRow(second)?.['pageSize']).toBe(72)
        return
      }
      const shouldSave = mode === 'mixed' || mode === 'asyncEdit' || mode === 'revised' || mode === 'restart'
      if (mode === 'asyncEdit' || mode === 'duringEdit') {
        const pending = script.editRowById(first, { pageSize: 37 })
        if (mode === 'duringEdit') view.updateEditingValue(first, 'pageSize', 41)
        expect(await pending).toBe(true)
      } else if (mode === 'missingRow') {
        expect(await script.editRowById('absent', { pageSize: 37 })).toBe(false)
      } else if (mode !== 'manualOnly') script.updateEditingValue(first, 'pageSize', 37)
      if (mode === 'manualAfter') view.updateEditingValue(first, 'pageSize', 41)
      if (mode === 'replacement' || mode === 'withdrawn') view.discardEditingRows([first])
      if (mode === 'replacement') view.updateEditingValue(first, 'pageSize', 37)
      const result = await createPageDesignInlineDeliveryPort({ autoSave: true }).save({
        editor: workspace, pageId: 'PAGE', scenarioId: 'SCENE-A', requestId: 'candidate', definitionDrafts,
      })
      expect(writes).toBe(shouldSave ? 1 : 0)
      if (mode === 'manualAfter' || mode === 'duringEdit') expect(view.getEditingRow(first)?.['pageSize']).toBe(41)
      expect(view.getEditingRow(second)?.['pageSize']).toBe(72)
      expect(JSON.parse(remote)).toMatchObject({ tables: { Orders: { views: {
        default: { pageSize: shouldSave ? 37 : 20 }, detail: { pageSize: 20 },
      } } } })
      if (shouldSave) {
        expect(scene.saveJournal.views).toMatchObject([{ ids: [first], confirmedCount: 1 }])
        const toolCalls = mode === 'revised' ? [initial, toolCall] : [toolCall]
        expect(result.scenarioSettlement).toMatchObject([{ids:[first], rowCalls:[{id:first, toolCalls}]}])
        expect(result.scenarioBatchId).toBeTruthy()
        expect(result.scenarioBatchId).toBe(scene.saveJournal.batchId)
        expect(result.status).toBe('saved')
      } else expect(result.status).toBe('skipped')
    } finally { workspace.dispose() }
  })

  it.each(['add', 'duringAdd', 'delete'])('binds asynchronous definition changes to the exact original row (%s)', async mode => {
    let writes = 0
    let remote = JSON.stringify({ scenarioId: 'SCENE-A', tables: { Orders: {
      modelBinding: { modelId: 'orders-model', modelName: 'Orders' },
      views: { default: { pageSize: 20 }, detail: { pageSize: 20 } },
    } } })
    const workspace = new ProjectWorkspace({ projectId: 'APP', blueprint: {}, scenarioDefinitions: loadDefinitions,
      scenarioViews: { readScope: () => 'scope', readText: async () => remote,
        writeText: async (_id, text) => { remote = text; writes++ } } })
    workspace.project.setActivePage('PAGE')
    workspace.project.openPageDesign('PAGE').markLoaded()
    try {
      const scene = await workspace.loadScenarioDefinitions({ scenarioId: 'SCENE-A' })
      const view = scene.getView('DataViewDefinition')!
      await view.refresh()
      const definitionDrafts = createDefinitionDrafts(scene)
      const guarded = guardPageDesignEditor(workspace, { dataSet: true }, { pageId: 'PAGE', scenarioId: 'SCENE-A', definitionDrafts })
      const script = guarded.getScenarioDefinitions('SCENE-A')!.getView('DataViewDefinition')!
      const key = (name: string) => view.getPkKey(view.rows.find(row => row['viewId'] === name)!)!
      const manual = key('default')
      view.updateEditingValue(manual, 'pageSize', 72)
      const id = mode === 'delete' ? key('detail') : undefined
      const pending = id !== undefined ? script.removeRow(id) : script.addRow({
        tableName: 'Orders', dataModelId: 'orders-model', dataModelName: 'Orders', viewId: 'review', pageSize: 37,
      })
      const target = id ?? key('review')
      if (mode === 'duringAdd') view.updateEditingValue(target, 'pageSize', 41)
      await pending
      const result = await createPageDesignInlineDeliveryPort({ autoSave: true }).save({
        editor: workspace, pageId: 'PAGE', scenarioId: 'SCENE-A', requestId: 'candidate', definitionDrafts,
      })
      expect(view.getEditingRow(manual)?.['pageSize']).toBe(72)
      expect(writes, result.message).toBe(mode === 'duringAdd' ? 0 : 1)
      expect(JSON.parse(remote)).toHaveProperty('tables.Orders.views.default.pageSize', 20)
      if (mode === 'duringAdd') {
        expect(view.getEditingRow(target)?.['pageSize']).toBe(41)
        expect(result.scenarioBatchId).toBeUndefined()
      } else {
        expect(scene.saveJournal.views).toMatchObject([{ ids: [target], confirmedCount: 1 }])
        if (mode === 'delete') expect(JSON.parse(remote)).not.toHaveProperty('tables.Orders.views.detail')
        else expect(JSON.parse(remote)).toHaveProperty('tables.Orders.views.review.pageSize', 37)
      }
    } finally { workspace.dispose() }
  })

  it.each(['current', 'changed-user', 'withdrawn', 'changed-scene'])('rechecks read-only definition query (%s)', async mode => {
    const writeText = vi.fn(async () => undefined)
    const workspace = new ProjectWorkspace({
      projectId: 'APP', blueprint: {}, scenarioDefinitions: loadDefinitions,
      scenarioViews: { readScope: () => 'scope', readText: async () => '{"scenarioId":"SCENE-A","tables":{}}', writeText },
    })
    try {
      let user = 'first', active = true
      const guarded = guardPageDesignEditor(workspace, { dataSet: true }, {
        pageId: 'PAGE', scenarioId: 'SCENE-A',
        assertCurrent: () => {
          if (user !== 'first' || !active) throw Error('RUN_CHANGED')
        },
      })
      const scene = await guarded.loadScenarioDefinitions({ scenarioId: 'SCENE-A' })
      const raw = workspace.getScenarioDefinitions('SCENE-A')!.getView('DataSpaceLayoutDefinition')!
      const save = vi.spyOn(raw, 'saveChanges')
      const query = scene.getView('DataSpaceLayoutDefinition')!.refresh()
      if (mode === 'changed-user') user = 'second'
      if (mode === 'withdrawn') active = false
      if (mode === 'changed-scene') raw.queryContext = { ...raw.queryContext, dataSpaceId: 'SCENE-B' }
      if (mode === 'current') {
        await query
        expect(raw.rows).toHaveLength(1)
      } else {
        await expect(query).rejects.toThrow(mode === 'changed-scene' ? 'PAGE_DESIGN_SCENARIO_SCOPE' : 'RUN_CHANGED')
      }
      expect(save).not.toHaveBeenCalled()
      expect(writeText).not.toHaveBeenCalled()
    } finally { workspace.dispose() }
  })

  it.each(['missing', 'foreign', 'stale', 'direct', 'valid'])('limits the script to its declared scenario (%s)', async mode => {
    const loader = vi.fn(loadDefinitions)
    const workspace = new ProjectWorkspace({
      projectId: 'APP', blueprint: {}, scenarioDefinitions: loader,
      scenarioViews: { readScope: () => 'scope', readText: async () => '{"scenarioId":"SCENE-A","tables":{}}' },
    })
    const original = await workspace.loadScenarioDefinitions({ scenarioId: 'SCENE-A' })
    const guarded = guardPageDesignEditor(workspace, { dataSet: true }, {
      pageId: 'PAGE', ...(mode === 'missing' ? {} : { scenarioId: 'SCENE-A' }),
    })
    try {
      if (mode === 'missing' || mode === 'foreign') {
        const target = mode === 'missing' ? 'SCENE-A' : 'SCENE-B'
        expect(() => guarded.getScenarioDefinitions(target)).toThrow('PAGE_DESIGN_SCENARIO_SCOPE')
        await expect(Promise.resolve().then(() => guarded.loadScenarioDefinitions({ scenarioId: target })))
          .rejects.toThrow('PAGE_DESIGN_SCENARIO_SCOPE')
        expect(loader).toHaveBeenCalledOnce()
        return
      }
      const scene = await guarded.loadScenarioDefinitions({ scenarioId: 'SCENE-A' })
      const view = scene.getView('DataSpaceLayoutDefinition')!
      if (mode === 'direct') {
        expect(() => scene.saveChanges()).toThrow('PAGE_DESIGN_STORAGE_INTERNAL')
        expect(() => view.saveChanges()).toThrow('PAGE_DESIGN_STORAGE_INTERNAL')
        expect(() => { view.queryContext = { dataSpaceId: 'SCENE-B' } }).toThrow('PAGE_DESIGN_STORAGE_INTERNAL')
        expect(original.getView('DataSpaceLayoutDefinition')!.queryContext['dataSpaceId']).toBe('SCENE-A')
        return
      }
      if (mode === 'stale') {
        const raw = original.getView('DataSpaceLayoutDefinition')!
        raw.queryContext = { ...raw.queryContext, dataSpaceId: 'SCENE-B' }
        expect(() => view.rows).toThrow('PAGE_DESIGN_SCENARIO_SCOPE')
        return
      }
      await view.refresh()
      const id = view.getPkKey(view.rows[0]!)!
      view.updateEditingValue(id, 'modelPositions', { Model: { x: 9, y: 10 } })
      expect(original.getView('DataSpaceLayoutDefinition')!.hasEditingChanges(id)).toBe(true)
    } finally { workspace.dispose() }
  })

  it('saves scenario-only edits through the same definition DataSet without requiring file delivery',async()=>{
    let remote=JSON.stringify({scenarioId:'SCENE-A',tables:{}}),writes=0
    const workspace=new ProjectWorkspace({projectId:'APP',blueprint:{},scenarioDefinitions:loadDefinitions,
      scenarioViews:{readScope:()=> 'scope-A',readText:async()=>remote,writeText:async(_id,text)=>{remote=text;writes++}}})
    workspace.project.setActivePage('PAGE');workspace.project.openPageDesign('PAGE').markLoaded()
    const scene=await workspace.loadScenarioDefinitions({scenarioId:'SCENE-A'}),view=scene.getView('DataSpaceLayoutDefinition')!
    try{
      await view.refresh()
      const id=view.getPkKey(view.rows[0]!)!
      view.updateEditingValue(id,'modelPositions',{Model:{x:12,y:30}})
      const result=await createPageDesignInlineDeliveryPort({autoSave:true,
        allowedOperations:{nodeTree:false,dataSet:true,script:false,style:false,blueprint:false}})
        .save({editor:workspace,pageId:'PAGE',scenarioId:'SCENE-A'})
      expect(result).toMatchObject({status:'saved',artifacts:[{kind:'scenario-view',name:'SCENE-A',status:'saved'}]})
      expect(writes).toBe(1)
      expect(JSON.parse(remote)).toMatchObject({layout:{modelPositions:{Model:{x:12,y:30}}}})
      expect(view.hasEditingChanges(id)||view.dirtyTracking.hasPendingChanges(id)).toBe(false)
    }finally{scene.destroy();workspace.dispose()}
  })

  it('shares manual and guarded scenario edits in one DataSet and delivers only on explicit autosave',async()=>{
    let remote=JSON.stringify({scenarioId:'SCENE-A',tables:{}}),writes=0
    const workspace=new ProjectWorkspace({projectId:'APP',blueprint:{},scenarioDefinitions:loadDefinitions,
      scenarioViews:{readScope:()=> 'scope-A',readText:async()=>remote,writeText:async(_id,text)=>{remote=text;writes++}}})
    workspace.project.setActivePage('PAGE');workspace.project.openPageDesign('PAGE').markLoaded()
    const guarded=guardPageDesignEditor(workspace,{nodeTree:false,dataSet:true,script:false,style:false,blueprint:false})
    const scene=await guarded.loadScenarioDefinitions({scenarioId:'SCENE-A'}),manualView=scene.getView('DataSpaceLayoutDefinition')!
    try{
      await manualView.refresh()
      const id=manualView.getPkKey(manualView.rows[0]!)!
      const aiView=scene.getView('DataSpaceLayoutDefinition')!
      expect(aiView).toBe(manualView)
      aiView.updateEditingValue(id,'modelPositions',{Model:{x:25,y:30}})
      const manual=await createPageDesignInlineDeliveryPort({autoSave:false}).save({editor:workspace,pageId:'PAGE',scenarioId:'SCENE-A'})
      expect(manual.artifacts).toEqual([{kind:'scenario-view',name:'SCENE-A',status:'dirty'}])
      expect(writes).toBe(0)
      const delivered=await createPageDesignInlineDeliveryPort({autoSave:true,
        allowedOperations:{nodeTree:false,dataSet:true,script:false,style:false,blueprint:false}})
        .save({editor:workspace,pageId:'PAGE',scenarioId:'SCENE-A'})
      expect(delivered.status).toBe('saved')
      expect(writes).toBe(1)
      expect(manualView.hasEditingChanges(id)||manualView.dirtyTracking.hasPendingChanges(id)).toBe(false)
      expect(JSON.parse(remote)).toMatchObject({layout:{modelPositions:{Model:{x:25,y:30}}}})
    }finally{scene.destroy();workspace.dispose()}
  })

  it('leaves a recovered scene attempt pending until a later explicit delivery',async()=>{
    let remote=JSON.stringify({scenarioId:'SCENE-A',tables:{}}),writes=0
    const workspace=new ProjectWorkspace({projectId:'APP',blueprint:{},scenarioDefinitions:loadDefinitions,
      scenarioViews:{readScope:()=> 'scope-A',readText:async()=>remote,writeText:async(_id,text)=>{remote=text;if(++writes===1)throw new Error('scene receipt lost')}}})
    workspace.project.setActivePage('PAGE');workspace.project.openPageDesign('PAGE').markLoaded()
    const scene=await workspace.loadScenarioDefinitions({scenarioId:'SCENE-A'}),view=scene.getView('DataSpaceLayoutDefinition')!
    try{
      await view.refresh();const id=view.getPkKey(view.rows[0]!)!
      view.updateEditingValue(id,'modelPositions',{Model:{x:25,y:30}})
      const port=createPageDesignInlineDeliveryPort({autoSave:true,allowedOperations:{nodeTree:false,dataSet:true,script:false,style:false,blueprint:false}})
      const first = await port.save({editor:workspace,pageId:'PAGE',scenarioId:'SCENE-A'})
      expect(first.status).toBe('failed')
      const target = {tableName:view.tableName,viewId:view.viewId,ids:[id]}
      expect(first).toMatchObject({scenarioId:'SCENE-A',scenarioSettlement:[{...target,state:'unknown',confirmedCount:0}]})
      view.updateEditingValue(id,'modelPositions',{Model:{x:55,y:60}})
      const recovered=await port.save({editor:workspace,pageId:'PAGE',scenarioId:'SCENE-A'})
      expect(recovered.status).toBe('failed')
      expect(recovered).toMatchObject({scenarioBatchId:first.scenarioBatchId,scenarioSettlement:[{...target,state:'applied',confirmedCount:1}]})
      expect(first).toMatchObject({scenarioSettlement:[{state:'unknown',confirmedCount:0}]})
      expect(recovered.artifacts).toEqual([{kind:'scenario-view',name:'SCENE-A',status:'dirty'}])
      expect(writes).toBe(1)
      expect(JSON.parse(remote).layout.modelPositions.Model.x).toBe(25)
      expect(view.getEditingRow(id)?.['modelPositions']).toEqual({Model:{x:55,y:60}})
      expect((await port.save({editor:workspace,pageId:'PAGE',scenarioId:'SCENE-A'})).status).toBe('saved')
      expect(writes).toBe(2)
      expect(JSON.parse(remote).layout.modelPositions.Model.x).toBe(55)
    }finally{scene.destroy();workspace.dispose()}
  })

  it('rejects empty inline scope and missing auto-save DataView callback before writing',async()=>{
    const owner=createFileOwner()
    try{
      const view=await owner.bind('script.js');owner.page.setFileText('script.js','dirty')
      await expect(createPageDesignInlineDeliveryPort({autoSave:true,saveFileNames:['script.js','script.js']})
        .save({editor:owner.workspace,pageId:'PAGE',savePageFile:owner.savePageFile})).rejects.toThrow('PAGE_DESIGN_SAVE_SCOPE_INVALID')
      await expect(createPageDesignInlineDeliveryPort({autoSave:true,saveFileNames:[]})
        .save({editor:owner.workspace,pageId:'PAGE',savePageFile:owner.savePageFile})).rejects.toThrow('PAGE_DESIGN_SAVE_SCOPE_INVALID')
      await expect(createPageDesignInlineDeliveryPort({autoSave:true})
        .save({editor:owner.workspace,pageId:'PAGE'})).rejects.toThrow('PAGE_TOOL_FILE_SAVE_DATAVIEW_REQUIRED')
      expect(owner.uploads).not.toHaveBeenCalled()
      expect(view.hasEditingChanges()||view.dirtyTracking.hasPendingChanges()).toBe(true)
    }finally{owner.dispose()}
  })

  it('reports actual dirty artifacts on rollback without pretending to undo the DataView',async()=>{
    const owner=createFileOwner(),view=await owner.bind('script.js')
    try{
      owner.page.setFileText('script.js','retained edit')
      const result=await createPageDesignInlineDeliveryPort({autoSave:true}).rollback?.(
        {editor:owner.workspace,pageId:'PAGE'},new Error('AI run failed'))
      expect(result).toMatchObject({status:'skipped',artifacts:[{kind:'page-file',name:'script.js',status:'dirty'}],message:'AI run failed'})
      expect(owner.uploads).not.toHaveBeenCalled()
      expect(view.hasEditingChanges()||view.dirtyTracking.hasPendingChanges()).toBe(true)
      expect(owner.page.getFileText('script.js')).toBe('retained edit')
    }finally{owner.dispose()}
  })

  it('keeps the confirmed file receipt when the shared scene DataSet commit fails',async()=>{
    const remote=JSON.stringify({scenarioId:'SCENE-A',tables:{}})
    const owner=createFileOwner({scenarioViews:{readScope:()=> 'scope-A',readText:async()=>remote,writeText:async()=>{throw new Error('scene write rejected')}},
      scenarioDefinitions:loadDefinitions})
    try{
      const fileView=await owner.bind('script.js');owner.page.setFileText('script.js','confirmed script')
      const scene=await owner.workspace.loadScenarioDefinitions({scenarioId:'SCENE-A'}),sceneView=scene.getView('DataSpaceLayoutDefinition')!
      await sceneView.refresh();sceneView.updateEditingValue(sceneView.getPkKey(sceneView.rows[0]!)!,'modelPositions',{Model:{x:5,y:6}})
      const result=await createPageDesignInlineDeliveryPort({autoSave:true})
        .save({editor:owner.workspace,pageId:'PAGE',scenarioId:'SCENE-A',savePageFile:owner.savePageFile})
      expect(result).toMatchObject({status:'failed',artifacts:[
        {kind:'page-file',name:'script.js',status:'saved'},
        {kind:'scenario-view',name:'SCENE-A',status:'dirty'},
      ]})
      expect(owner.files.get('APP/PAGE/script.js')).toBe('confirmed script')
      expect(fileView.hasUnconfirmedSave||fileView.hasEditingChanges()||fileView.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(sceneView.hasEditingChanges()||sceneView.dirtyTracking.hasPendingChanges()).toBe(true)
    }finally{owner.dispose()}
  })

  it.each([
    {withFile: false, withdrawn: true},
    {withFile: true, withdrawn: true},
    {withFile: true, withdrawn: false},
    {withFile: true, withdrawn: false, partial: true},
  ])('keeps actual scene receipts in inline delivery ($withFile, $withdrawn, $partial)', async ({withFile, withdrawn, partial}) => {
    const tables = partial ? {Orders: {modelBinding: {modelId: 'orders-model', modelName: 'Orders'}, views: {default: {pageSize: 20}}}} : {}
    let remote = JSON.stringify({scenarioId: 'SCENE-A', tables}), writes = 0
    const scenarioViews = {readScope: () => 'scope-A', readText: async () => remote,
      writeText: async (_id: string, text: string) => {remote = text; writes++}}
    const owner = createFileOwner({scenarioViews, scenarioDefinitions: loadDefinitions})
    const reopened = new ProjectWorkspace({projectId: 'APP', blueprint: {}, scenarioViews, scenarioDefinitions: loadDefinitions})
    try {
      if (withFile) {
        await owner.bind('script.js')
        owner.page.setFileText('script.js', 'independent file')
      }
      const scene = await owner.workspace.loadScenarioDefinitions({scenarioId: 'SCENE-A'})
      const view = scene.getView('DataSpaceLayoutDefinition')!
      await view.refresh()
      if (view.loadingError) throw view.loadingError
      const id = view.getPkKey(view.rows[0]!)!
      view.updateEditingValue(id, 'modelPositions', {Model: {x: 12, y: 30}})
      if (withdrawn || partial) {
        const target = partial ? scene.getView('DataViewDefinition')! : view
        if (partial) {
          await target.refresh()
          if (target.loadingError) throw target.loadingError
          target.updateEditingValue(target.getPkKey(target.rows[0]!)!, 'pageSize', 37)
        }
        const targetId = target.getPkKey(target.rows[0]!)!
        const save = scene.saveChanges.bind(scene)
        vi.spyOn(scene, 'saveChanges').mockImplementationOnce(options => {
          target.discardPendingChanges([targetId])
          return save(options)
        })
      } else {
        scene.setSaveCompletionHandler(() => {throw Error('工作 Plan 后续处理失败')})
      }

      const result = await createPageDesignInlineDeliveryPort({autoSave: true})
        .save({editor: owner.workspace, pageId: 'PAGE', scenarioId: 'SCENE-A', savePageFile: owner.savePageFile})
      expect(writes).toBe(withdrawn ? 0 : 1)
      expect(owner.uploads).toHaveBeenCalledTimes(withFile ? 1 : 0)
      if (withFile) expect(owner.files.get('APP/PAGE/script.js')).toBe('independent file')
      const independent = await reopened.loadScenarioDefinitions({scenarioId: 'SCENE-A'})
      const reopenedLayout = independent.getView('DataSpaceLayoutDefinition')!
      await reopenedLayout.refresh()
      expect(reopenedLayout.rows[0]?.['modelPositions']).toEqual(withdrawn ? undefined : {Model: {x: 12, y: 30}})
      if (partial) {
        const definition = independent.getView('DataViewDefinition')!
        await definition.refresh()
        expect(definition.rows[0]?.['pageSize']).toBe(20)
      }
      if (!withdrawn) {
        expect(result).toMatchObject({scenarioSettlement:expect.arrayContaining([
          expect.objectContaining({tableName:view.tableName,viewId:view.viewId,ids:[id],state:'applied',confirmedCount:1}),
        ])})
      }
      if (partial) expect(result.scenarioSettlement).toContainEqual(expect.objectContaining({tableName:'DataViewDefinition',confirmedCount:0}))
      const message = withdrawn ? '场景定义未提交' : partial ? '场景定义保存仅部分确认' : '工作 Plan 后续处理失败'
      expect(result).toMatchObject({status: 'failed', message: expect.stringContaining(message),
        artifacts: [
          ...(withFile ? [{kind: 'page-file', name: 'script.js', status: 'saved'}] : []),
          {kind: 'scenario-view', name: 'SCENE-A', status: withdrawn ? 'skipped' : partial ? 'dirty' : 'saved'},
        ]})
    } finally {reopened.dispose(); owner.dispose()}
  })
})

it.each(['view', 'row', 'error', 'operation', 'editing', 'counts'])('keeps contradictory file receipts unresolved (%s)', async mode => {
  const owner = createFileOwner()
  try {
    await owner.bind('script.js')
    owner.page.setFileText('script.js', 'submitted')
    const result = await createPageDesignInlineDeliveryPort({autoSave:true}).save({
      editor:owner.workspace, pageId:'PAGE', requestId:'original',
      savePageFile:async call => {
        const outcome = await owner.savePageFile(call)
        if (!outcome) throw new Error('missing file receipt')
        const receipt = outcome.receipt
        const item = receipt.viewResults[0]!
        if (mode === 'view') receipt.failedViews.push({tableName:item.tableName, viewId:item.viewId})
        if (mode === 'row') item.failedIds.push('original-row')
        if (mode === 'error') item.failedErrors['original-row'] = 'failed'
        if (mode === 'operation') { receipt.createdCount = 1; receipt.savedCount = 0 }
        if (mode === 'editing') receipt.appliedEditingRows++
        if (mode === 'counts') { item.createdCount = -1; item.savedCount = 2 }
        return outcome
      },
    })
    expect(result).toMatchObject({status:'failed', fileSettlement:{
      confirmed:[], unresolved:['script.js'], notDispatched:[],
    }})
    expect(result.message).toContain('PAGE_DESIGN_FILE_RECEIPT')
    expect(result.message).toContain('原请求 original')
    expect(owner.uploads).toHaveBeenCalledOnce()
    expect(owner.files.get('APP/PAGE/script.js')).toBe('submitted')
  } finally { owner.dispose() }
})
