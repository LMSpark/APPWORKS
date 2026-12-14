import {getAppProjectBlueprintWorkspace} from '@/platform-adapters/project/project-shell'
import {PageTool,ScenarioViewFile} from '@spark-appworks/spark-project-model'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import {effectScope, ref, defineComponent, h} from 'vue'
import {mount} from '@vue/test-utils'
import {usePageDesign} from '@/views/features/application/application-function-management/ui/page-design/use-page-design'
import {DataSet} from '@spark-appworks/spark-data'
import {LOWCODE_APPLICATION_CATALOG_FORM_KEY} from '@/platform-adapters/api'
import {markFileMutationMayHaveApplied} from '@/platform-adapters/api/design/file-mutation-state'
import {useDevState} from '@/views/features/application/application-function-management/ui/blueprint-state/useDevState'
import {createDevStateWithConfigPages, DEMO_PAGE_FIXTURE, ensureDevStateActivePageLoaded, isDevStatePageDocumentDirty} from './dev-state-test-fixture'
import type {ProjectWorkspace} from '@spark-appworks/spark-project-model'
import {guardPageDesignEditor} from '@/services/page-design/page-design-operation-guard'
import {readPageDesignRunContext} from '@/services/page-design/page-design-gates'
import {useDevFileEditor} from '@/views/features/application/application-function-management/ui/page-design/useDevFileEditor'
import {
  createAiPageBlueprint,
  pageFiles,
  pageDesignAiRun,
  blueprintRuntimeTrees,
  mockBlueprintScenarioFixture,
  pageDesignWorkflow,
  fileTransportHooks,
  node,
  blueprintRoot,
  createBlueprintRuntimeDataSet,
  resetDevStatePageFileFixture,
} from './dev-state-page-file-closed-loop.fixtures'

vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createDataSpaceRuntimeMock(importOriginal))
vi.mock('@/services/ai/agent-workflow-bindings', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createPageDesignWorkflowMock(importOriginal))
vi.mock('@/services/sse-events', () => ({onPageConfigChange: () => () => {}}))
vi.mock('@spark-appworks/spark-app', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createSparkAppMock())
vi.mock('@/platform-adapters/lowcode-http', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createLowcodeHttpMock())
vi.mock('@/platform-adapters/project/project-gateways', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createProjectGatewaysMock())
vi.mock('@/platform-adapters/page-delivery/file-transport', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createFileTransportMock())

describe('DevState 页面文件闭环', () => {
  beforeEach(resetDevStatePageFileFixture)

  async function isolatePendingToolWorkspace() {
    const root=blueprintRoot([node('lease-audit-node','工具','cfg:lease-audit','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set('lease-audit/rule.json','[]')
    pageFiles.files.set('lease-audit/script.js','initial')
    pageFiles.files.set('lease-audit/style.css','original-style')
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    await state.openEditingProject({projectId:'APP-A'},{force:true})
    const owner=await state.loadBlueprintWorkspaceDataView()
    await state.selectNode(state.treeData.value[0]!)
    await ensureDevStateActivePageLoaded(state)
    const script=await state.loadPageToolFileDataView({pageId:'lease-audit',fileName:'script.js'})
    const style=await state.loadPageToolFileDataView({pageId:'lease-audit',fileName:'style.css'})
    const styleRow=style.currentRow
    const styleId=styleRow&&style.getPkKey(styleRow)
    if(styleId===null||styleId===undefined)throw new Error('Missing original style identity')
    style.updateEditingValue(styleId,'text','retained-earlier-work')
    state.stagePageToolFileDataView({pageId:'lease-audit',fileName:'style.css',text:'retained-earlier-work'})
    expect(style.hasEditingChanges()).toBe(true)
    return {scope,state,owner,script,style}
  }
  it.each(['return-while-parked','return-after-reacquire'] as const)('ProjectToolFile workspace lease read: %s',async timing=>{
    const old=await isolatePendingToolWorkspace()
    let released=()=>{}, started=()=>{}
    const isStarted=new Promise<void>(resolve=>{started=resolve})
    const gate=new Promise<void>(resolve=>{released=resolve})
    let hits=0
    fileTransportHooks.leaseRead=(page,name)=>{
      if(page!=='lease-audit'||name!=='script.js'||hits++!==0)return
      started()
      return gate.then(()=>'old-inflight-text')
    }
    const nextScope=effectScope(),next=nextScope.run(()=>useDevState())!
    const attempted=old.state.loadPageToolFileDataView({pageId:'lease-audit',fileName:'script.js',forceReload:true})
     .then(()=>({state:'resolved'}),error=>({state:'rejected',message:String(error)}))
    try{
      await isStarted
      old.scope.stop()
      expect(old.owner.dataSet.destroyed).toBe(false)
      if(timing==='return-after-reacquire'){
        await next.openEditingProject({projectId:'APP-A'},{force:true})
        expect(await next.loadBlueprintWorkspaceDataView()).toBe(old.owner)
      }
      released()
      const original=await attempted
      expect(original.state).toBe('rejected')
      expect(old.script.rows[0]?.['text']).toBe('initial')
      const styleId=old.style.currentRow&&old.style.getPkKey(old.style.currentRow)
      if(styleId===null||styleId===undefined)throw new Error('Missing original style identity')
      expect(old.style.getEditingRow(styleId)?.['text']).toBe('retained-earlier-work')
      if(timing==='return-while-parked'){
        await next.openEditingProject({projectId:'APP-A'},{force:true})
        expect(await next.loadBlueprintWorkspaceDataView()).toBe(old.owner)
      }
      const reopened=await next.loadPageToolFileDataView({pageId:'lease-audit',fileName:'script.js'})
      expect(reopened.currentRow?.['text']).toBe('initial')
      expect(reopened.loadingError).toBeNull()
      pageFiles.files.set('lease-audit/script.js','new-holder-refresh')
      const refresh=await next.loadPageToolFileDataView({pageId:'lease-audit',fileName:'script.js',forceReload:true})
      expect(refresh.currentRow?.['text']).toBe('new-holder-refresh')
      expect(pageFiles.upload).not.toHaveBeenCalled()
    }finally{released();await attempted;fileTransportHooks.leaseRead=undefined;old.scope.stop();nextScope.stop()}
  })
  it.each(['two-waiters','disposed-waiter'] as const)('ProjectToolFile workspace lease acquisition: %s',async mode=>{
    const old=await isolatePendingToolWorkspace()
    old.scope.stop()
    const leftScope=effectScope(),left=leftScope.run(()=>useDevState())!
    const rightScope=effectScope(),right=rightScope.run(()=>useDevState())!
    let signal=()=>{},release=()=>{}
    const count=mode==='two-waiters'?2:1
    let inDigest=0
    const ready=new Promise<void>(resolve=>{signal=resolve})
    const pause=new Promise<void>(resolve=>{release=resolve})
    const digest=crypto.subtle.digest.bind(crypto.subtle)
    const spy=vi.spyOn(crypto.subtle,'digest').mockImplementation(async(...args)=>{
      inDigest++;if(inDigest===count)signal()
      await pause
      return digest(...args)
    })
    const contenders=[left.openEditingProject({projectId:'APP-A'},{force:true})]
    if(mode==='two-waiters')contenders.push(right.openEditingProject({projectId:'APP-A'},{force:true}))
    try{
      await ready
      if(mode==='disposed-waiter')leftScope.stop()
      release()
      await Promise.allSettled(contenders)
      const installed=[left,right].filter(candidate=>candidate.blueprintPageRuntime.value!==undefined)
      if(mode==='disposed-waiter'){
        expect(installed).toHaveLength(0)
        await right.openEditingProject({projectId:'APP-A'},{force:true})
        expect(await right.loadBlueprintWorkspaceDataView()).toBe(old.owner)
      }else{
        expect(installed).toHaveLength(1)
        const [winner]=installed
        if(!winner)throw new Error('Missing lease holder')
        expect(await winner.loadBlueprintWorkspaceDataView()).toBe(old.owner)
        const loser=winner===left?right:left
        await expect(loser.loadBlueprintWorkspaceDataView()).rejects.toThrow('DEV_SYSTEM_OWNER_LEASE_ACTIVE')
      }
      expect(pageFiles.upload).not.toHaveBeenCalled()
    }finally{release();await Promise.allSettled(contenders);spy.mockRestore();leftScope.stop();rightScope.stop()}
  })
  it.each(['ack-while-parked','ack-after-reacquire'] as const)('ProjectToolFile workspace lease write receipt: %s',async timing=>{
    const old=await isolatePendingToolWorkspace()
    const scriptRow=old.script.currentRow
    const scriptId=scriptRow&&old.script.getPkKey(scriptRow)
    if(scriptId===null||scriptId===undefined)throw new Error('Missing original script identity')
    old.script.updateEditingValue(scriptId,'text','accepted-in-original-lease')
    old.state.stagePageToolFileDataView({pageId:'lease-audit',fileName:'script.js',text:'accepted-in-original-lease'})
    let signal=()=>{},release=()=>{}
    const started=new Promise<void>(resolve=>{signal=resolve})
    const paused=new Promise<void>(resolve=>{release=resolve})
    pageFiles.upload.mockImplementationOnce(async command=>{
      pageFiles.files.set(`${command.pageId}/${command.fileName}`,command.text)
      signal()
      await paused
    })
    const nextScope=effectScope(),next=nextScope.run(()=>useDevState())!
    const attempted=old.state.savePageToolFile({pageId:'lease-audit',fileName:'script.js',requireActive:false})
      .then(()=>({state:'resolved'}),error=>({state:'rejected',message:String(error)}))
    const acquire=async()=>{
      await next.openEditingProject({projectId:'APP-A'},{force:true})
      expect(await next.loadBlueprintWorkspaceDataView()).toBe(old.owner)
    }
    try{
      await started
      old.scope.stop()
      if(timing==='ack-after-reacquire')await acquire()
      release()
      const original=await attempted
      const pending=old.script.hasUnconfirmedSave
      if(timing==='ack-while-parked')await acquire()
      const fresh=await next.loadPageToolFileDataView({pageId:'lease-audit',fileName:'script.js'})
      let recovery='n/a'
      if(pending){
        recovery=(await fresh.verifySourceWriteAttempt()).state
        if(recovery==='confirmed')await next.savePageToolFile({pageId:'lease-audit',fileName:'script.js',requireActive:false})
      }
      const readback=await next.loadPageToolFileDataView({pageId:'lease-audit',fileName:'script.js',forceReload:true})
      expect(readback.currentRow?.['text']).toBe('accepted-in-original-lease')
      expect(pageFiles.upload).toHaveBeenCalledOnce()
      expect(original.state).toBe('rejected')
      expect(pending).toBe(true)
      expect(recovery).toBe('confirmed')
    }finally{release();await attempted;old.scope.stop();nextScope.stop()}
  })

  it('selecting a cfg node binds its page without eager reads through the legacy page-file gateway', async () => {
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      pageFiles.files.set('demo/rule.json','{"rule":"active"}')
      pageFiles.files.set('demo/script.js','script')
      pageFiles.files.set('demo/style.css','style')

      await state.selectNode(state.treeData.value[0]!)

      expect(state.activePageId.value).toBe('demo')
      expect(state.project.getActivePage()?.pageId).toBe('demo')
      expect(pageFiles.legacyReads).toEqual([])
      expect(state.project.getActivePage()?.isLoaded).toBe(false)

      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'rule.json'})
      expect(view.currentRow?.['text']).toBe('{"rule":"active"}')
      expect(pageFiles.legacyReads).toEqual([])
    } finally { scope.stop() }
  })

  it('缺失 script/style 时 fail-fast，不静默写入空文档', async () => {
    const state = createDevStateWithConfigPages(DEMO_PAGE_FIXTURE, 'demo')
    pageFiles.files.set('demo/rule.json','[]')

    await expect(ensureDevStateActivePageLoaded(state, { forceReload: true })).rejects.toThrow('FILE_RESOURCE_MISSING')

    expect(state.project.getActivePage()?.isLoaded).toBe(false)
  })

  it('缺失 rule/pagedata 时 fail-fast，不创建占位模型', async () => {
    const state = createDevStateWithConfigPages(DEMO_PAGE_FIXTURE, 'demo')
    pageFiles.files.set('demo/script.js','script')
    pageFiles.files.set('demo/style.css','style')

    await expect(ensureDevStateActivePageLoaded(state)).rejects.toThrow('FILE_RESOURCE_MISSING')

    expect(state.project.getActivePage()?.isLoaded).toBe(false)
  })

  it.each(['unknown-before-close','settles-after-reopen'] as const)('retains only the original file archive for a same-owner workspace reopen (%s)',async timing=>{
    const pageId=`manual-history-${timing}`
    const mounted=node('ARCHIVE-REOPEN-NODE','手动快照恢复',`cfg:${pageId}`,'APP-A')
    const root=blueprintRoot([mounted],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet,()=>createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true}).dataSet)
    pageFiles.files.set(`${pageId}/rule.json`,'[]')
    pageFiles.files.set(`${pageId}/script.js`,'original script')
    pageFiles.files.set(`${pageId}/style.css`,'')
    const firstScope=effectScope(),first=firstScope.run(()=>useDevState())!
    const nextScope=effectScope(),next=nextScope.run(()=>useDevState())!
    let attempts=0
    let release: (()=>void)|undefined
    let firstAttempt:Promise<unknown>|undefined
    try{
      await first.openEditingProject({projectId:'APP-A'},{force:true})
      const originalOwner=await first.loadBlueprintWorkspaceDataView()
      await first.selectNode(first.treeData.value[0]!)
      await ensureDevStateActivePageLoaded(first)
      const script=await first.loadPageToolFileDataView({pageId,fileName:'script.js'})
      fileTransportHooks.archiveUpload=async(page,basename)=>{
        expect(page).toBe(pageId)
        expect(basename).toBe('1__script.js')
        attempts++
        if(timing==='settles-after-reopen')await new Promise<void>(resolve=>{release=resolve})
        throw markFileMutationMayHaveApplied(new Error('snapshot receipt lost'))
      }
      firstAttempt=script.createSourceVersion().catch((error:unknown)=>error)
      await vi.waitFor(()=>expect(attempts).toBe(1))
      if(timing==='unknown-before-close')expect(await firstAttempt).toMatchObject({message:'snapshot receipt lost'})
      firstScope.stop()
      const preserved=!originalOwner.dataSet.destroyed
      await next.openEditingProject({projectId:'APP-A'},{force:true})
      const reopened=await next.loadBlueprintWorkspaceDataView()
      await next.selectNode(next.treeData.value[0]!)
      await ensureDevStateActivePageLoaded(next)
      const reopenedFile=await next.loadPageToolFileDataView({pageId,fileName:'script.js'})
      release?.()
      await firstAttempt
      expect(preserved).toBe(true)
      expect(reopened).toBe(originalOwner)
      expect(reopenedFile.getSourceHistoryStatus()).toMatchObject({state:'unknown',version:1,fileName:'1__script.js'})
      await expect(reopenedFile.createSourceVersion()).resolves.toMatchObject({state:'confirmed',version:1})
      reopenedFile.acknowledgeSourceHistoryAttempt()
      expect(attempts).toBe(1)
      expect(pageFiles.files.has(`${pageId}/2__script.js`)).toBe(false)
    }finally{release?.();await firstAttempt;fileTransportHooks.archiveUpload=undefined;nextScope.stop();firstScope.stop()}
  })

  it.each(['manual', 'restore'] as const)('settles the original %s file journal without another save', async mode => {
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]')
      pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','baseline')
      pageFiles.files.set('demo/style.css','baseline style')
      pageFiles.files.set('demo/4__script.js','original intended text')
      await ensureDevStateActivePageLoaded(state)
      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const row=view.currentRow,id=row&&view.getPkKey(row),dataSet=view.dataSet
      if(id===null||id===undefined||!dataSet)throw Error('Missing original working view')
      pageFiles.upload.mockImplementationOnce(async command=>{
        pageFiles.files.set(`${command.pageId}/${command.fileName}`,command.text)
        pageFiles.readFailures=1
      })
      if(mode==='manual') {
        await view.editRowById(id,{text:'original intended text'})
        state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'original intended text'})
        await expect(state.savePageToolFile({pageId:'demo',fileName:'script.js'})).rejects.toThrow()
      } else {
        await expect(state.restorePageToolVersion({projectId:'APP-A',pageId:'demo',customPath:'APP-A/demo',
          fileName:'script.js',version:4,assertCurrent:()=>{}})).rejects.toThrow()
      }
      expect(pageFiles.files.get('demo/script.js')).toBe('original intended text')
      expect(view.hasUnconfirmedSave).toBe(true)
      const batchId=dataSet.saveJournal.batchId
      expect(batchId).toBeTruthy()
      expect(dataSet.saveJournal.views[0]?.state).toBe('unknown')
      const ordinary=vi.spyOn(dataSet,'saveChanges')
      const verify=vi.spyOn(dataSet,'resolveUnconfirmedSaves')
      await useDevFileEditor(state,ref('script.js')).save()
      expect(view.hasUnconfirmedSave).toBe(false)
      expect(pageFiles.upload).toHaveBeenCalledTimes(1)
      expect(view.currentRow?.['text']).toBe('original intended text')
      expect(dataSet.saveJournal).toMatchObject({batchId,completed:true,views:[{state:'applied'}]})
      expect(ordinary).not.toHaveBeenCalled()
      expect(verify).toHaveBeenCalledExactlyOnceWith([view])
      const sibling=await state.loadPageToolFileDataView({pageId:'demo',fileName:'style.css'})
      const siblingRow=sibling.currentRow,siblingId=siblingRow&&sibling.getPkKey(siblingRow)
      if(siblingId===null||siblingId===undefined)throw Error('Missing independent file row')
      await sibling.editRowById(siblingId,{text:'next style'})
      state.stagePageToolFileDataView({pageId:'demo',fileName:'style.css',text:'next style'})
      await expect(state.savePageToolFile({pageId:'demo',fileName:'style.css'})).resolves.toBeUndefined()
      expect(pageFiles.upload).toHaveBeenCalledTimes(2)
      expect(pageFiles.files.get('demo/style.css')).toBe('next style')
    } finally {scope.stop()}
  })

  it('通过正式 ProjectToolFile DataView 恢复版本并回读同一文件行', async () => {
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','working baseline');pageFiles.files.set('demo/style.css','.restored { color: red; }')
      await ensureDevStateActivePageLoaded(state)
      const page=state.project.getActivePage()!
      expect(page.pageId).toBe('demo')
      page.hydrateFileText('script.js','working baseline')
      const fileView=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'}),fileRow=fileView.currentRow,fileId=fileRow&&fileView.getPkKey(fileRow)
      if(fileId===null||fileId===undefined)throw new Error('fixture file row has no DataView identity')
      pageFiles.files.set('demo/4__script.js','restored text')
      const dataSet=state.blueprintPageRuntime.value!.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)!
      const save=vi.spyOn(dataSet,'saveChanges')
      await expect(state.restorePageToolVersion({projectId:'APP-A',pageId:'demo',customPath:'APP-A/demo',fileName:'script.js',version:4,assertCurrent:()=>{}}))
        .resolves.toBe('restored text')
      expect(save).toHaveBeenCalledWith({views:[{tableName:'ProjectToolFile',viewId:'page-demo-script.js',ids:[fileId]}]})
      expect(state.readPageToolFileDataViewText('demo','script.js')).toBe('restored text')
      expect(pageFiles.files.get('demo/script.js')).toBe('restored text')
      expect(isDevStatePageDocumentDirty(state,'script.js')).toBe(false)
      expect(pageFiles.files.get('demo/4__script.js')).toBe('restored text')
      expect('restoreRemotePageVersion' in state.editor).toBe(false)
      pageFiles.files.set('demo/5__script.js','second restored text')
      pageFiles.upload.mockImplementationOnce(async(command:{pageId:string;fileName:string;text:string})=>{
        pageFiles.files.set(`${command.pageId}/${command.fileName}`,command.text)
        await fileView.editRowById(fileId,{text:'new local edit'})
        state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'new local edit'})
      })
      await expect(state.restorePageToolVersion({projectId:'APP-A',pageId:'demo',customPath:'APP-A/demo',fileName:'script.js',version:5,assertCurrent:()=>{}}))
        .rejects.toThrow('PAGE_TOOL_RESTORE_REMOTE_CONFIRMED_LOCAL_CHANGED')
      expect(pageFiles.files.get('demo/script.js')).toBe('second restored text')
      expect(state.readPageToolFileDataViewText('demo','script.js')).toBe('new local edit')
      expect(isDevStatePageDocumentDirty(state,'script.js')).toBe(true)
    }finally{ownerScope.stop()}
  })

  it('确认后 UI 目标变更时保留恢复回执，SPA 重开后回读原文件 DataView', async () => {
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet,()=>createBlueprintRuntimeDataSet('APP-A',root).dataSet)
    const firstScope=effectScope(),first=firstScope.run(()=>useDevState())!
    await first.openEditingProject({projectId:'APP-A'},{force:true})
    await first.selectNode(first.treeData.value[0]!)
    pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
    pageFiles.files.set('demo/script.js','working baseline');pageFiles.files.set('demo/style.css','')
    await ensureDevStateActivePageLoaded(first)
    const page=first.project.getActivePage()!,runtime=first.blueprintPageRuntime.value!
    page.hydrateFileText('script.js','working baseline');pageFiles.files.set('demo/4__script.js','restored text')
    const dataSet=runtime.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)!,save=dataSet.saveChanges.bind(dataSet)
    let uiCurrent=true
    vi.spyOn(dataSet,'saveChanges').mockImplementation(async command=>{
      const result=await save(command)
      if(command?.views?.some(view=>view.tableName==='ProjectToolFile'))uiCurrent=false
      return result
    })
    const input={projectId:'APP-A',pageId:'demo',customPath:'APP-A/demo',fileName:'script.js' as const,version:4,
      assertCurrent:()=>{if(!uiCurrent)throw new Error('UI target switched')}}
    await expect(first.restorePageToolVersion(input)).rejects.toThrow('UI target switched')
    expect(first.readPageToolFileDataViewText('demo','script.js')).toBe('restored text')
    expect(pageFiles.files.get('demo/script.js')).toBe('restored text')
    expect(first.hasPendingBlueprintWrite()).toBe(false)
    firstScope.stop()
    expect(runtime.destroyed).toBe(true)

    const secondScope=effectScope(),second=secondScope.run(()=>useDevState())!
    try{
      await second.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await second.loadBlueprintWorkspaceDataView()
      expect(owner.dataSet).not.toBe(dataSet)
      await second.selectNode(second.treeData.value[0]!)
      expect(second.project.getActivePage()).toBe(page)
      await second.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      expect(second.readPageToolFileDataViewText('demo','script.js')).toBe('restored text')
      expect(pageFiles.files.get('demo/script.js')).toBe('restored text')
      expect(second.hasPendingBlueprintWrite()).toBe(false)
    }finally{secondScope.stop()}
  })

  it('拒绝恢复到脏文件或保存回执未知的文件', async () => {
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','baseline');pageFiles.files.set('demo/style.css','.restored { color: red; }')
      await ensureDevStateActivePageLoaded(state)
      const page=state.project.getActivePage()!
      page.hydrateFileText('script.js','baseline');pageFiles.files.set('demo/1__script.js','snapshot')
      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'}),row=view.currentRow,id=row&&view.getPkKey(row)
      if(id===null||id===undefined)throw new Error('fixture file row has no DataView identity')
      await view.editRowById(id,{text:'dirty'})
      state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'dirty'})
      await expect(state.restorePageToolVersion({projectId:'APP-A',pageId:'demo',customPath:'APP-A/demo',fileName:'script.js',version:1,assertCurrent:()=>{}}))
        .rejects.toThrow('PAGE_TOOL_RESTORE_LOCAL_PENDING')
      pageFiles.upload.mockImplementationOnce(async(command:{pageId:string;fileName:string;text:string})=>{
        pageFiles.files.set(`${command.pageId}/${command.fileName}`,command.text)
        const error=Object.assign(new Error('timeout after accept'),{name:'RequestError',config:{url:'/upload'}})
        throw error
      })
      await expect(state.savePageToolFile({pageId:'demo',fileName:'script.js'})).rejects.toThrow('timeout after accept')
      await expect(state.restorePageToolVersion({projectId:'APP-A',pageId:'demo',customPath:'APP-A/demo',fileName:'script.js',version:1,assertCurrent:()=>{}}))
        .rejects.toThrow('PAGE_TOOL_RESTORE_LOCAL_PENDING')
      expect(pageFiles.upload).toHaveBeenCalledOnce()
    }finally{ownerScope.stop()}
  })

  it.each([
    {mode:'later draft',error:'PAGE_TOOL_RESTORE_LOCAL_PENDING',visible:'later draft'},
    {mode:'zero upload',error:'原记录没有已确认的保存回执',visible:'baseline'},
    {mode:'same content',error:undefined,visible:'baseline'},
    {mode:'working file reloaded during listing',error:'DATA_VIEW_READ_RESULT',visible:'baseline'},
    {mode:'working file reloaded during preview',error:'DATA_VIEW_READ_RESULT',visible:'baseline'},
    {mode:'another file reloaded',error:undefined,visible:'snapshot'},
  ])('checks the working-file baseline when restoring with $mode', async ({mode,error,visible}) => {
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]')
      pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','baseline')
      pageFiles.files.set('demo/style.css','')
      pageFiles.files.set('demo/4__script.js',mode==='same content'?'baseline':'snapshot')
      await ensureDevStateActivePageLoaded(state)
      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const row=view.currentRow,id=row&&view.getPkKey(row),dataSet=view.dataSet
      if(id===null||id===undefined||!dataSet)throw new Error('missing original working file')
      const readVersion = view.previewSourceVersion.bind(view)
      const preview = vi.spyOn(view, 'previewSourceVersion')
      if(mode==='later draft'){
        preview.mockImplementationOnce(async version=>{
          const text=await readVersion(version)
          await view.editRowById(id,{text:'later draft'})
          state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'later draft'})
          return text
        })
      }
      const refreshSameRow = async (target: typeof view): Promise<void> => {
        const original = target.currentRow
        expect(original).toBeDefined()
        const baseline = {...original}
        expect(await target.requestRefresh({defer: false})).toMatchObject({success:true,refreshStatus:'read'})
        expect(target.currentRow).not.toBe(original)
        expect(target.currentRow).toEqual(baseline)
      }
      const listingChanged = mode === 'working file reloaded during listing'
      const previewChanged = mode === 'working file reloaded during preview'
      const anotherFile = mode === 'another file reloaded'
      if(listingChanged) {
        const list = view.listSourceVersions.bind(view)
        vi.spyOn(view, 'listSourceVersions').mockImplementationOnce(async () => {
          const versions = await list()
          await refreshSameRow(view)
          return versions
        })
      }
      if(previewChanged || anotherFile) {
        const target = anotherFile ? await state.loadPageToolFileDataView({pageId:'demo',fileName:'style.css'}) : view
        preview.mockImplementationOnce(async version => {
          const text = await readVersion(version)
          await refreshSameRow(target)
          return text
        })
      }
      if(mode==='zero upload'){
        const save=dataSet.saveChanges.bind(dataSet)
        vi.spyOn(dataSet,'saveChanges').mockImplementationOnce(options=>{
          view.discardPendingChanges([id])
          return save(options)
        })
      }
      const restore = () => state.restorePageToolVersion({
        projectId:'APP-A',pageId:'demo',customPath:'APP-A/demo',fileName:'script.js',version:4,assertCurrent:()=>{},
      })
      if(error) await expect(restore()).rejects.toThrow(error)
      else await expect(restore()).resolves.toBe(anotherFile ? 'snapshot' : undefined)
      expect(pageFiles.upload).toHaveBeenCalledTimes(anotherFile ? 1 : 0)
      expect(pageFiles.files.get('demo/script.js')).toBe(anotherFile ? 'snapshot' : 'baseline')
      expect(state.readPageToolFileDataViewText('demo','script.js')).toBe(visible)

      if(listingChanged) expect(preview).not.toHaveBeenCalled()
      if(listingChanged || previewChanged) {
        expect(view.hasEditingChanges()).toBe(false)
        expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
        expect(view.hasUnconfirmedSave).toBe(false)
        await expect(restore()).resolves.toBe('snapshot')
        expect(pageFiles.upload).toHaveBeenCalledTimes(1)
        expect(pageFiles.files.get('demo/script.js')).toBe('snapshot')
      }
    } finally {scope.stop()}
  })

  it('rejects zero dispatch as confirmation in the working file editor', async () => {
    const root = blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture = createBlueprintRuntimeDataSet('APP-A', root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]')
      pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','before')
      pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const view = await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const row = view.currentRow, id = row && view.getPkKey(row)
      if (id === null || id === undefined || !view.dataSet) throw new Error('missing original working file')
      await view.editRowById(id,{text:'submitted'})
      state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'submitted'})
      const dataSet = view.dataSet
      const originalSave = dataSet.saveChanges.bind(dataSet)
      const save = vi.spyOn(dataSet,'saveChanges').mockImplementationOnce(options => {
        view.discardPendingChanges([id])
        return originalSave(options)
      })
      await expect(useDevFileEditor(state,ref('script.js')).save()).rejects.toThrow('原记录没有已确认的保存回执')
      expect(save).toHaveBeenCalledOnce()
      expect(pageFiles.upload).not.toHaveBeenCalled()
      expect(pageFiles.files.get('demo/script.js')).toBe('before')
      const editor = useDevFileEditor(state,ref('script.js'))
      expect(state.statusMessages.value.map(item=>item.text).join('\n')).not.toContain('本轮提交已确认')
      await editor.save()
      expect(save).toHaveBeenCalledOnce()
      expect(pageFiles.upload).not.toHaveBeenCalled()
      expect(state.statusMessages.value.map(item=>item.text).join('\n')).toContain('本轮未提交更改')
      await view.editRowById(id,{text:'next draft'})
      state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'next draft'})
      await editor.save()
      expect(pageFiles.upload).toHaveBeenCalledOnce()
      expect(pageFiles.files.get('demo/script.js')).toBe('next draft')
      expect(state.statusMessages.value.map(item=>item.text).join('\n')).toContain('本轮提交已确认')
    } finally {scope.stop()}
  })

  it('reports the confirmed file and failed completion as separate outcomes', async () => {
    const root = blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture = createBlueprintRuntimeDataSet('APP-A', root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]')
      pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','before')
      pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const view = await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const row = view.currentRow, id = row && view.getPkKey(row)
      if (id === null || id === undefined || !view.dataSet) throw new Error('missing original working file')
      await view.editRowById(id,{text:'submitted'})
      state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'submitted'})
      view.dataSet.setSaveCompletionHandler(() => {throw new Error('隔离后续处理失败')})
      await useDevFileEditor(state,ref('script.js')).save()
      expect(pageFiles.upload).toHaveBeenCalledOnce()
      expect(pageFiles.files.get('demo/script.js')).toBe('submitted')
      expect(state.statusMessages.value[0]?.text).toContain('提交已确认，后续处理失败：隔离后续处理失败')
    } finally {scope.stop()}
  })

  it('does not confirm skipped working files during save all', async () => {
    const root = blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture = createBlueprintRuntimeDataSet('APP-A', root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]')
      pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','before')
      pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const view = await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const row = view.currentRow, id = row && view.getPkKey(row)
      if (id === null || id === undefined) throw new Error('missing original working file')
      await view.editRowById(id,{text:'first draft'})
      state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'first draft'})
      const laterEdit = vi.fn(async () => {
        await view.editRowById(id,{text:'later draft'})
        state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'later draft'})
      })
      const dataSet = view.dataSet
      if (!dataSet) throw new Error('missing working file DataSet')
      const save = dataSet.saveChanges.bind(dataSet)
      const first = vi.spyOn(dataSet,'saveChanges').mockImplementationOnce(async options => {
        view.discardPendingChanges([id])
        const result = await save(options)
        await laterEdit()
        return result
      })
      await state.saveAll()
      expect(laterEdit).toHaveBeenCalledOnce()
      expect(first).toHaveBeenCalledOnce()
      expect(pageFiles.upload).not.toHaveBeenCalled()
      expect(pageFiles.files.get('demo/script.js')).toBe('before')
      expect(view.getEditingRow(id)?.['text']).toBe('later draft')
      expect(state.statusMessages.value.map(item=>item.text).join('\n')).not.toContain('工具工作文件本轮提交已确认')
    } finally {scope.stop()}
  })

  it('uses the DataView and DataSet save chain without a PageTool file owner facade',async()=>{
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','before');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const page=state.project.getActivePage()!;page.hydrateFileText('script.js','before')
      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const row=view.currentRow,id=row&&view.getPkKey(row)
      if(id===null||id===undefined)throw new Error('fixture file row has no DataView identity')
      await view.editRowById(id,{text:'submitted'})
      state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'submitted'})
      expect(state.readPageToolFileDataViewText('demo','script.js')).toBe('submitted')
      expect(view.dirtyTracking.getOriginal(id)?.['text']).toBe('before')
      const dataSet=state.blueprintPageRuntime.value!.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)!,save=vi.spyOn(dataSet,'saveChanges')
      await state.savePageToolFile({pageId:'demo',fileName:'script.js'})
      expect(save).toHaveBeenCalledWith({views:[{tableName:'ProjectToolFile',viewId:'page-demo-script.js',ids:[id]}]})
      expect(pageFiles.files.get('demo/script.js')).toBe('submitted')
      expect(state.readPageToolFileDataViewText('demo','script.js')).toBe('submitted')
    }finally{scope.stop()}
  })

  it('keeps script and style drafts in separate file DataViews and saves each exact change',async()=>{
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','script baseline');pageFiles.files.set('demo/style.css','style baseline')
      await ensureDevStateActivePageLoaded(state)
      const page=state.project.getActivePage()!
      page.hydrateFileText('script.js','script baseline');page.hydrateFileText('style.css','style baseline')

      const scriptView=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const scriptRow=scriptView.currentRow,scriptId=scriptRow&&scriptView.getPkKey(scriptRow)
      if(scriptId===null||scriptId===undefined)throw new Error('fixture script row has no DataView identity')
      await scriptView.editRowById(scriptId,{text:'script edited'})
      state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'script edited'})

      const styleView=await state.loadPageToolFileDataView({pageId:'demo',fileName:'style.css'})
      const styleRow=styleView.currentRow,styleId=styleRow&&styleView.getPkKey(styleRow)
      if(styleId===null||styleId===undefined)throw new Error('fixture style row has no DataView identity')
      await styleView.editRowById(styleId,{text:'style edited'})
      state.stagePageToolFileDataView({pageId:'demo',fileName:'style.css',text:'style edited'})

      expect(scriptView).not.toBe(styleView)
      expect(scriptView.viewId).toBe('page-demo-script.js')
      expect(styleView.viewId).toBe('page-demo-style.css')
      expect(scriptView.getEditingRow(scriptId)?.['text']).toBe('script edited')
      expect(styleView.getEditingRow(styleId)?.['text']).toBe('style edited')
      const dataSet=state.blueprintPageRuntime.value!.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)!,save=vi.spyOn(dataSet,'saveChanges')
      await state.savePageToolFile({pageId:'demo',fileName:'script.js'})
      await state.savePageToolFile({pageId:'demo',fileName:'style.css'})
      expect(save).toHaveBeenNthCalledWith(1,{views:[{tableName:'ProjectToolFile',viewId:'page-demo-script.js',ids:[scriptId]}]})
      expect(save).toHaveBeenNthCalledWith(2,{views:[{tableName:'ProjectToolFile',viewId:'page-demo-style.css',ids:[styleId]}]})
      expect(pageFiles.files.get('demo/script.js')).toBe('script edited')
      expect(pageFiles.files.get('demo/style.css')).toBe('style edited')
    }finally{scope.stop()}
  })

  it('核验待定提交 independently submits a node DataView draft and the changed file DataView only',async()=>{
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','before');pageFiles.files.set('demo/style.css','unchanged')
      await ensureDevStateActivePageLoaded(state)
      const owner=await state.loadBlueprintWorkspaceDataView()
      owner.update('memo','node change')
      state.markBlueprintDirty()
      const fileView=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const fileId=fileView.currentRow&&fileView.getPkKey(fileView.currentRow)
      if(fileId===null||fileId===undefined)throw new Error('fixture file row has no DataView identity')
      await fileView.editRowById(fileId,{text:'file change'})
      state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'file change'})
      const dataSet=state.blueprintPageRuntime.value!.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)!,save=vi.spyOn(dataSet,'saveChanges')
      await state.saveAll()
      expect(save.mock.calls.some(([command])=>command?.views?.some(view=>view.tableName==='ProjectToolFile'&&view.viewId==='page-demo-script.js'))).toBe(true)
      expect(pageFiles.files.get('demo/script.js')).toBe('file change')
      expect(pageFiles.upload.mock.calls.filter(([command])=>command.fileName==='script.js')).toHaveLength(1)
      expect(pageFiles.upload.mock.calls.some(([command])=>command.fileName==='rule.json'||command.fileName==='style.css')).toBe(false)
      expect(state.statusMessages.value[0]?.text,JSON.stringify({dirty:state.project.readDirtyProjection(),scenarios:state.editor.dirtyScenarioIds,files:dataSet.getTable('ProjectToolFile')?.viewList.map(view=>({id:view.viewId,dirty:view.dirtyTracking.hasPendingChanges(),editing:view.hasEditingChanges(),unknown:view.hasUnconfirmedSave}))})).toBe('全部保存已确认')
    }finally{scope.stop()}
  })

  it('未绑定的 PageTool 仅保留已确认投影且不能产生本地草稿',async()=>{
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','saved baseline');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const page=state.project.getActivePage()!
      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const dataSet=state.blueprintPageRuntime.value!.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)!,save=vi.spyOn(dataSet,'saveChanges')
      page.unbindCleanFileDataViews()

      expect(()=>page.setFileText('script.js','unbound draft')).toThrow('PAGE_TOOL_FILE_VIEW_REQUIRED')

      const row=view.currentRow,id=row&&view.getPkKey(row)
      expect(id).toBeDefined()
      expect(view.hasEditingChanges()).toBe(false)
      expect(save).not.toHaveBeenCalled()
      expect(pageFiles.files.get('demo/script.js')).toBe('saved baseline')
      expect(page.getFileText('script.js')).toBe('saved baseline')
    }finally{scope.stop()}
  })

  it('每次 AI setFileText 都先进入正式文件 DataView，并由 核验待定提交 提交后重开读回',async()=>{
    const pageNode=node('demo-node','Demo','cfg:demo','APP-A','AI planning')
    pageNode.source={implGate:'open',upstreamContractsSatisfied:true}
    const root=blueprintRoot([pageNode],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    let releaseRun:()=>void=()=>undefined
    let releaseUpload:()=>void=()=>undefined
    let running:Promise<void>|undefined
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','baseline');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const row=view.currentRow,id=row&&view.getPkKey(row)
      if(id===null||id===undefined)throw new Error('fixture script row has no DataView identity')
      let signalEdit:()=>void=()=>undefined
      const editReached=new Promise<void>(resolve=>{signalEdit=resolve})
      const runGate=new Promise<void>(resolve=>{releaseRun=resolve})
      pageDesignAiRun.run.mockImplementationOnce(async()=>{
        state.project.openPageDesign('demo').setFileText('script.js','AI script')
        signalEdit()
        await runGate
        return 'completed'
      })

      running=state.runPageDesignAi({description:'更新脚本'})
      await Promise.race([editReached,running.then(()=>{
        throw new Error(`PageDesign run ended before the adapter edit: ${state.statusMessages.value.map(message=>message.text).join(' | ')}`)
      })])
      expect(view.getEditingRow(id)?.['text']).toBe('AI script')
      expect(view.hasEditingChanges(id)).toBe(true)
      releaseRun()
      await running

      const dataSet=state.blueprintPageRuntime.value!.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)!
      const save=vi.spyOn(dataSet,'saveChanges')
      let signalUpload:()=>void=()=>undefined
      const uploadStarted=new Promise<void>(resolve=>{signalUpload=resolve})
      const uploadGate=new Promise<void>(resolve=>{releaseUpload=resolve})
      pageFiles.upload.mockImplementationOnce(async command=>{signalUpload();await uploadGate;pageFiles.files.set(`${command.pageId}/${command.fileName}`,command.text)})
      const firstSave=state.saveAll()
      await uploadStarted
      state.project.openPageDesign('demo').setFileText('script.js','AI next script')
      releaseUpload()
      await firstSave
      expect(pageFiles.upload.mock.calls.filter(([command])=>command.pageId==='demo'&&command.fileName==='script.js')).toHaveLength(1)
      expect(save.mock.calls.some(([command])=>command?.views?.some(target=>target.tableName==='ProjectToolFile'&&target.viewId==='page-demo-script.js'))).toBe(true)
      expect(pageFiles.files.get('demo/script.js')).toBe('AI script')
      expect(view.getEditingRow(id)?.['text']).toBe('AI next script')
      expect(view.hasEditingChanges(id)).toBe(true)
      await state.saveAll()
      expect(pageFiles.upload.mock.calls.filter(([command])=>command.pageId==='demo'&&command.fileName==='script.js')).toHaveLength(2)
      const reopened=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js',forceReload:true})
      expect(reopened.currentRow?.['text']).toBe('AI next script')
      expect(pageFiles.files.get('demo/script.js')).toBe('AI next script')
    }finally{
      releaseUpload()
      releaseRun()
      await running
      scope.stop()
    }
  })

  it('AI 文件上传已接受但回读未知时，核验待定提交 重试核验原 DataView attempt 且不重复上传',async()=>{
    const pageNode=node('demo-node','Demo','cfg:demo','APP-A','AI planning')
    pageNode.source={implGate:'open',upstreamContractsSatisfied:true}
    const root=blueprintRoot([pageNode],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!);state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','baseline');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const row=view.currentRow,id=row&&view.getPkKey(row)
      if(id===null||id===undefined)throw new Error('fixture script row has no DataView identity')
      pageDesignAiRun.run.mockImplementationOnce(async()=>{state.project.openPageDesign('demo').setFileText('script.js','AI script');return 'completed'})
      await state.runPageDesignAi({description:'更新脚本'})
      expect(state.statusMessages.value.some(message => message.text.includes('本轮脚本以外的修改，请单独核对：script.js'))).toBe(true)
      await state.runPageDesignAi({description:'只读检查'})
      expect(state.statusMessages.value.some(message => message.text.includes('本轮没有新增待保存文件'))).toBe(true)
      expect(view.hasEditingChanges(id)).toBe(true)
      pageFiles.upload.mockImplementationOnce(async command=>{pageFiles.files.set(`${command.pageId}/${command.fileName}`,command.text);pageFiles.readFailures=1})

      await state.saveAll()

      expect(pageFiles.upload.mock.calls.filter(([command])=>command.pageId==='demo'&&command.fileName==='script.js'),JSON.stringify({calls:pageFiles.upload.mock.calls,status:state.statusMessages.value.map(item=>item.text)})).toHaveLength(1)
      expect(pageFiles.files.get('demo/script.js')).toBe('AI script')
      expect(view.hasUnconfirmedSave).toBe(true)
      expect(view.hasEditingChanges(id)||view.dirtyTracking.hasPendingChanges(id)).toBe(true)
      expect(state.project.openPageDesign('demo').isFileDirty('script.js')).toBe(true)
      const adapterRuns=pageDesignAiRun.run.mock.calls.length
      await view.editRowById(id,{text:'AI next draft'})
      state.stagePageToolFileDataView({pageId:'demo',fileName:'script.js',text:'AI next draft'})
      const verify=vi.spyOn(view,'verifySourceWriteAttempt')
      const editor=useDevFileEditor(state,ref('script.js'))
      await editor.save()

      expect(pageDesignAiRun.run).toHaveBeenCalledTimes(adapterRuns)
      expect(verify).toHaveBeenCalledOnce()
      expect(pageFiles.upload.mock.calls.filter(([command])=>command.pageId==='demo'&&command.fileName==='script.js')).toHaveLength(1)
      expect(view.hasUnconfirmedSave).toBe(false)
      expect(view.getEditingRow(id)?.['text']).toBe('AI next draft')
      expect(pageFiles.files.get('demo/script.js')).toBe('AI script')
      expect(state.project.openPageDesign('demo').getFileText('script.js')).toBe('AI next draft')
      await state.saveAll()
      expect(pageFiles.upload.mock.calls.filter(([command])=>command.pageId==='demo'&&command.fileName==='script.js')).toHaveLength(2)
      expect(view.hasEditingChanges(id)).toBe(false)
      expect(state.project.openPageDesign('demo').isFileDirty('script.js')).toBe(false)
      expect(pageFiles.files.get('demo/script.js')).toBe('AI next draft')
    }finally{scope.stop()}
  })

  it.each(['select', 'dispose', 'approve', 'late', 'prompt', 'latePromptApproval', 'unmount'])('页面工具审批跟随原工作区 %s', async mode => {
    const root = createAiPageBlueprint()
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','baseline');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      await state.runPageDesignAi({description:'前次运行'})
      const previous = pageDesignAiRun.run.mock.calls[0]![0]
      const tool = { args: {}, turnId: 'original', round: 1, durationMs: 1, status: 'success', result: {ok: true} } as const
      const notices = () => state.statusMessages.value.map(item => item.text).join('|')
      let decision = ''
      pageDesignAiRun.run.mockImplementationOnce(async command => {
        const result = await command.beforeFunctionCall?.({
          moduleId:'pageDesign',moduleInstanceId:'demo',instanceId:'demo',toolName:'model_script',args:{},
        })
        decision = result?.status ?? ''
        command.trace.appendToolCall({...tool, toolName: 'current-tool'})
        return 'completed'
      })
      if (mode === 'prompt' || mode === 'latePromptApproval' || mode === 'unmount') {
        let page!: ReturnType<typeof usePageDesign>
        const wrapper = mount(defineComponent({setup(){page=usePageDesign(state);return ()=>h('div')}}))
        try {
          expect(page.canRunPageDesignAi.value).toBe(true)
          page.actions.value.runPageDesignAi()
          await vi.waitFor(() => expect(state.aiToolApprovalPending.value).toHaveLength(1))
          const id = state.aiToolApprovalPending.value[0]!.id
          if (mode === 'latePromptApproval') state.approveAiTool(id)
          if (mode === 'unmount') wrapper.unmount()
          else page.notifyPageDesignPromptChanged()
          expect(state.aiToolApprovalPending.value).toHaveLength(0)
          await vi.waitFor(() => expect(state.pageDesignAiRunning.value).toBe(false))
          expect(decision).toBe('abort')
          if (mode === 'prompt') {
            pageDesignAiRun.run.mockImplementationOnce(async command => {
              const result = await command.beforeFunctionCall?.({
                moduleId:'pageDesign',moduleInstanceId:'demo',instanceId:'demo',toolName:'model_script',args:{},
              })
              decision = result?.status ?? ''
              return 'completed'
            })
            page.actions.value.runPageDesignAi()
            await vi.waitFor(() => expect(state.aiToolApprovalPending.value).toHaveLength(1))
            const nextId = state.aiToolApprovalPending.value[0]!.id
            expect(nextId).not.toBe(id)
            state.approveAiTool(id)
            expect(state.aiToolApprovalPending.value.map(item=>item.id)).toEqual([nextId])
            state.approveAiTool(nextId)
            await vi.waitFor(() => expect(state.pageDesignAiRunning.value).toBe(false))
            expect(decision).toBe('allow')
          }
          expect(pageFiles.upload).not.toHaveBeenCalled()
          return
        } finally { if (wrapper.exists()) wrapper.unmount() }
      }
      const running = state.runPageDesignAi({description:'审批等待'})
      await vi.waitFor(() => expect(state.aiToolApprovalPending.value).toHaveLength(1))
      const id = state.aiToolApprovalPending.value[0]!.id
      previous.onAbort?.('迟到取消')
      previous.trace.appendToolCall({...tool, toolName: 'previous-tool'})
      const oldDecision = previous.beforeFunctionCall?.({
        moduleId:'pageDesign',moduleInstanceId:'demo',instanceId:'demo',toolName:'model_script',args:{},
      })
      const pendingIds = state.aiToolApprovalPending.value.map(item => item.id)
      for (const stale of pendingIds.filter(key => key !== id)) state.approveAiTool(stale)
      expect((await oldDecision)?.status).toBe('abort')
      expect(pendingIds).toEqual([id])
      if (mode === 'dispose') scope.stop()
      if (mode === 'select') state.project.selectNode(null)
      const remaining = state.aiToolApprovalPending.value.length
      state.approveAiTool(id)
      if (mode === 'late') state.project.selectNode(null)
      await running
      expect(remaining).toBe(mode === 'approve' || mode === 'late' ? 1 : 0)
      expect(decision).toBe(mode === 'approve' ? 'allow' : 'abort')
      expect(notices().includes('current-tool')).toBe(mode === 'approve')
      expect(notices()).not.toContain('previous-tool')
      expect(state.pageDesignAiRunning.value).toBe(false)
    } finally { scope.stop() }
  })

  it.each(['accept', 'reject', 'modified', 'stale', 'deniedDuringRun', 'deniedDuringReview', 'failed', 'aborted', 'humanAfterFailure', 'multi', 'changedPrompt', 'modifiedPrompt', 'modifiedNode', 'rebound', 'newVersion', 'newAttachment', 'duringPrompt', 'duringHuman', 'latePrompt', 'deliveryPrompt'])('按原请求审查页面文件草稿 %s', async mode => {
    const pageNode=node('demo-node','Demo','cfg:demo','APP-A','AI planning')
    pageNode.source={implGate:'open',upstreamContractsSatisfied:true}
    const root=blueprintRoot([pageNode,node('other-node','Other','cfg:other','APP-A','Other planning')],'APP-A')
    blueprintRuntimeTrees.set('APP-A',root)
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet,()=>createBlueprintRuntimeDataSet('APP-A',root).dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','baseline');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const tool = state.project.openPageDesign('demo')
      tool.setFileText('script.js','original draft')
      let current = true
      let wroteCandidate = false
      const lateWrite = vi.fn()
      pageDesignAiRun.run.mockImplementationOnce(async () => {
        const context = readPageDesignRunContext('review')
        if (!context) throw new Error('缺少运行上下文')
        guardPageDesignEditor(state.editor, context.allowedOperations, context).project.writePageFile({fileName:'script.js',text:'proposal'})
        wroteCandidate = true
        if (mode === 'duringPrompt' || mode === 'duringHuman' || mode === 'latePrompt') {
          if (mode === 'duringHuman') tool.setFileText('script.js','human')
          if (mode === 'latePrompt') queueMicrotask(() => { current = false })
          else {
            current = false
            guardPageDesignEditor(state.editor, context.allowedOperations, context).project.writePageFile({
              fileName:'style.css',text:'.stale {}',
            })
            lateWrite()
          }
        }
        if (mode === 'multi') {
          guardPageDesignEditor(state.editor, context.allowedOperations, context).project.writePageFile({
            fileName:'style.css',text:'.candidate { color: red }',
          })
        }
        if (mode === 'deniedDuringRun') await state.selectNode(state.treeData.value[1]!)
        if (mode === 'humanAfterFailure') tool.setFileText('script.js','human')
        if (mode === 'failed' || mode === 'humanAfterFailure') throw new Error('模型中断')
        if (mode === 'aborted') return 'aborted'
        return 'completed'
      })
      await state.runPageDesignAi({requestId:'review',description:'派工'}, () =>
        current && !(mode === 'deliveryPrompt' && wroteCandidate && !readPageDesignRunContext('review')))
      if (mode === 'duringPrompt' || mode === 'duringHuman' || mode === 'latePrompt' || mode === 'deliveryPrompt') {
        expect(lateWrite).not.toHaveBeenCalled()
        expect(state.pageAiReview.value).toHaveLength(0)
        expect(state.statusMessages.value.some(item=>item.text.includes('需求已变化'))).toBe(true)
        const expected = mode === 'duringHuman' ? 'human' : 'original draft'
        expect(tool.getFileText('script.js')).toBe(expected)
        expect(tool.getFileText('style.css')).toBe('')
        await state.saveAll()
        expect(pageFiles.upload).toHaveBeenCalledOnce()
        expect(pageFiles.files.get('demo/script.js')).toBe(expected)
        return
      }
      const promptChanged = mode === 'changedPrompt' || mode === 'modifiedPrompt'
      if (promptChanged || ['modifiedNode', 'rebound', 'newVersion', 'newAttachment'].includes(mode)) {
        const item = state.pageAiReview.value[0]!
        const modified = mode === 'modifiedPrompt' || mode === 'modifiedNode'
        if (modified) tool.setFileText('script.js', 'human')
        if (promptChanged) current = false
        else {
          const entry = state.project.findNodeById('demo-node')!
          const data = entry.toNodeData()
          const key = mode === 'newAttachment' ? 'planningAttachmentRef' : 'VersionId'
          entry.applyBlueprintPatch(mode === 'rebound'
            ? { ...data, dataSpace: { scenarioId: 'other', models: [] } }
            : { ...data, source: { ...data.source, [key]: 'changed' } })
        }
        if (modified) item.decide('modified', 'human')
        else item.decide('accept')
        expect(tool.getFileText('script.js')).toBe(modified ? 'human' : 'original draft')
        expect(item.description).toBe('派工')
        expect(item.validation).toContain('未执行')
        expect(state.pageAiReview.value).toEqual([item])
        const reason = promptChanged ? '需求已变化' : 'PAGE_DESIGN_NODE_CHANGED'
        expect(state.statusMessages.value.some(message => message.text.includes(reason))).toBe(true)
        if (modified) {
          await expect(state.savePageToolFile({pageId:'demo', fileName:'script.js'})).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
          tool.setFileText('script.js', 'later draft')
          item.decide('reject', 'human')
          expect(state.pageAiReview.value).toEqual([item])
          item.decide('reject', 'later draft')
          expect(tool.getFileText('script.js')).toBe('later draft')
          expect(state.statusMessages.value.some(message => message.text.includes('拒绝候选，保留人工稿'))).toBe(true)
        } else item.decide('reject')
        expect(state.pageAiReview.value).toHaveLength(0)
        expect(pageFiles.upload).not.toHaveBeenCalled()
        return
      }
      if (mode === 'failed' || mode === 'aborted' || mode === 'humanAfterFailure') {
        expect(state.pageAiReview.value).toHaveLength(0)
        expect(pageFiles.upload).not.toHaveBeenCalled()
        await state.saveAll()
        expect(pageFiles.upload).toHaveBeenCalledOnce()
        expect(pageFiles.files.get('demo/script.js')).toBe(mode === 'humanAfterFailure' ? 'human' : 'original draft')
        return
      }
      if (mode === 'multi') {
        const script = state.pageAiReview.value.find(item => item.name === 'script.js')!
        const style = state.pageAiReview.value.find(item => item.name === 'style.css')!
        expect(state.pageAiReview.value).toHaveLength(2)
        script.decide('accept')
        expect(state.pageAiReview.value).toEqual([style])
        await state.savePageToolFile({pageId:'demo',fileName:'script.js'})
        expect(pageFiles.files.get('demo/script.js')).toBe('proposal')
        expect(pageFiles.files.get('demo/style.css')).toBe('')
        await state.saveAll()
        expect(state.pageAiReview.value).toEqual([style])
        expect(await state.saveNodeChanges()).toBe(false)
        expect(state.pageAiReview.value).toEqual([style])
        await expect(state.savePageToolFile({pageId:'demo',fileName:'style.css'})).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
        style.decide('reject')
        expect(state.pageAiReview.value).toHaveLength(0)
        expect(tool.getFileText('style.css')).toBe('')
        expect(pageFiles.upload).toHaveBeenCalledOnce()
        return
      }
      if (mode === 'deniedDuringReview') await state.selectNode(state.treeData.value[1]!)
      expect(state.project.readBlueprintProjection().selectedNodeId).toBe('demo-node')
      expect(state.pageAiReview.value).toHaveLength(1)
      const review = state.pageAiReview.value[0]!
      expect(review).toMatchObject({requestId:'review',nodeId:'demo-node',name:'script.js',before:'original draft',proposed:'proposal'})
      expect(review.sourceText).toContain('page-original')
      expect(review.sourceText).toContain('pages')
      expect(tool.getFileText('script.js')).toBe('original draft')
      await expect(state.savePageToolFile({pageId:'demo',fileName:'script.js'})).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
      if (mode === 'modified') tool.setFileText('script.js','human')
      if (mode === 'stale') state.project.selectNode(null)
      review.decide(mode === 'accept' ? 'accept' : 'reject')
      if (mode === 'modified') {
        expect(state.pageAiReview.value).toHaveLength(1)
        tool.setFileText('script.js','new draft')
        review.decide('modified', 'human')
        expect(state.pageAiReview.value).toEqual([review])
        expect(pageFiles.upload).not.toHaveBeenCalled()
        expect(review.readDraft()).toBe('new draft')
        review.decide('modified', 'new draft')
      }
      expect(state.pageAiReview.value).toHaveLength(0)
      review.decide('reject')
      const decisions = state.statusMessages.value.filter(item => item.text.includes('请求 review') && item.text.includes('page-original'))
      expect(decisions).toHaveLength(mode === 'stale' ? 0 : 1)
      const expected = mode === 'accept' ? 'proposal' : mode === 'modified' ? 'new draft' : 'original draft'
      expect(tool.getFileText('script.js')).toBe(expected)
      expect(pageFiles.upload).not.toHaveBeenCalled()
      if (mode !== 'stale') {
        await state.saveAll()
        expect(pageFiles.upload).toHaveBeenCalledOnce()
        expect(pageFiles.files.get('demo/script.js')).toBe(expected)
      }
    } finally { scope.stop() }
  })

  it.each(['direct', 'duringSelection', 'duringRestore', 'revertedCandidate', 'validCandidate', 'missingView', 'sceneReload', 'sceneUndo', 'sceneStable', 'sceneRevertedReload', 'sceneRevertedStable', 'sceneMissing'])('人工修改规则后按原入口复核，错误绑定保留审查并禁止保存，修正后仅提交人工稿 %s', async mode => {
    const pageNode=node('demo-node','Demo',(mode==='missingView'||mode.startsWith('scene'))?'cfg:demo?additionalScenarioIds=OTHER':'cfg:demo','APP-A','AI planning')
    pageNode.source={implGate:'open',upstreamContractsSatisfied:true}
    const root=blueprintRoot([pageNode,node('other-node','Other','cfg:other','APP-A','Other planning')],'APP-A')
    blueprintRuntimeTrees.set('APP-A',root)
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet,()=>createBlueprintRuntimeDataSet('APP-A',root).dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','baseline');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const tool = state.project.openPageDesign('demo')
      const duringEdit = vi.fn()
      const proposal = mode === 'revertedCandidate' || mode.startsWith('scene')
        ? JSON.stringify([{type:'r-table',id:'list',props:{dataViewKey:'OTHER@Orders@default'}}])
        : JSON.stringify([{type:'r-text',id:'label',props:{label:'AI'}}])
      pageDesignAiRun.run.mockImplementationOnce(async () => {
        const context = readPageDesignRunContext('review-rule')
        if (!context) throw new Error('缺少运行上下文')
        guardPageDesignEditor(state.editor, context.allowedOperations, context).project.writePageFile({
          fileName:'rule.json', text:proposal,
        })
        if (mode === 'revertedCandidate' || mode.startsWith('sceneReverted')) tool.setFileText('rule.json','[]')
        else await state.saveAll()
        duringEdit(pageFiles.upload.mock.calls.length)
        return 'completed'
      })
      const startReview = () => state.runPageDesignAi({requestId:'review-rule',description:'静态说明'})
      pageFiles.files.set('demo/4__rule.json',JSON.stringify([{type:'r-text',id:'old'}]))
      if (mode.startsWith('scene')) {
        const source = JSON.stringify({scenarioId:'OTHER',tables:{
          Internal:{modelBinding:{modelId:'1',modelName:'Orders'},views:{default:{}}},
        }})
        const file = new ScenarioViewFile('OTHER',source)
        const read = vi.spyOn(getAppProjectBlueprintWorkspace({projectId:'APP-A'}),'getScenarioViews').mockReturnValue(file)
        try {
          if (mode === 'sceneMissing') read.mockReturnValue(null)
          await startReview()
          const review = state.pageAiReview.value[0]!
          if (mode === 'sceneMissing') {
            expect(review.validation).toContain('待核场景：OTHER')
            review.decide('accept')
            expect(state.pageAiReview.value[0]).toBe(review)
            expect(tool.getFileText('rule.json')).toBe('[]')
            read.mockReturnValue(file)
            expect(review.validation).toContain('待核场景：OTHER')
          } else expect(review.validation).toContain('规则引用检查通过')
          if (mode === 'sceneReload' || mode === 'sceneRevertedReload') read.mockReturnValue(new ScenarioViewFile('OTHER',source))
          if (mode === 'sceneUndo') {
            file.setText(source.replace('"1"','"2"'))
            expect(file.undo()).toBe(true)
          }
          review.decide('accept')
          if (mode.endsWith('Stable') || mode === 'sceneMissing') expect(tool.getFileText('rule.json')).toBe(proposal)
          else {
            expect(state.pageAiReview.value[0]).toBe(review)
            expect(tool.getFileText('rule.json')).toBe('[]')
            expect(state.statusMessages.value.some(message => message.text.includes('场景配置已变化'))).toBe(true)
            review.decide('reject')
          }
          expect(state.pageAiReview.value).toHaveLength(0)
          expect(pageFiles.upload).not.toHaveBeenCalled()
        } finally { read.mockRestore() }
        return
      }
      if (mode === 'duringRestore') {
        const view = await state.loadPageToolFileDataView({pageId:'demo',fileName:'rule.json'})
        const preview = view.previewSourceVersion.bind(view)
        vi.spyOn(view,'previewSourceVersion').mockImplementationOnce(async version => {
          const text = await preview(version)
          await startReview()
          return text
        })
      } else await startReview()
      await expect(state.restorePageToolVersion({
        projectId:'APP-A',pageId:'demo',customPath:'APP-A/demo',fileName:'rule.json',version:4,assertCurrent:()=>{},
      })).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
      expect(duringEdit).toHaveBeenCalledExactlyOnceWith(0)
      const review = state.pageAiReview.value[0]!
      expect(review).toMatchObject({name:'rule.json', proposed:proposal, nodeId:'demo-node'})
      expect(pageFiles.upload).not.toHaveBeenCalled()
      expect(tool.getFileText('rule.json')).toBe('[]')
      const foreign = JSON.stringify([{type:'r-table',id:'list',props:{dataViewKey:'OTHER@Orders@default'}}])
      if (mode === 'validCandidate') {
        review.decide('accept')
        expect(state.pageAiReview.value).toHaveLength(0)
        expect(tool.getFileText('rule.json')).toBe(proposal)
        expect(pageFiles.upload).not.toHaveBeenCalled()
        await state.saveAll()
        expect(pageFiles.upload).toHaveBeenCalledOnce()
        expect(pageFiles.files.get('demo/rule.json')).toBe(proposal)
        return
      }
      if (mode === 'revertedCandidate') {
        expect(review.validation).toContain('规则引用检查失败')
        expect(review.validation).toContain('OTHER')
        review.decide('accept')
        expect(tool.getFileText('rule.json')).toBe('[]')
        expect(state.pageAiReview.value[0]).toBe(review)
        expect(state.statusMessages.value.some(message => message.text.includes('未声明的数据空间'))).toBe(true)
      }
      if(mode==='missingView'){
        const config=new ScenarioViewFile('OTHER',JSON.stringify({scenarioId:'OTHER',tables:{
          Internal:{modelBinding:{modelId:'1',modelName:'Orders'},views:{default:{}}},
        }}))
        const read=vi.spyOn(getAppProjectBlueprintWorkspace({projectId:'APP-A'}),'getScenarioViews').mockReturnValue(config)
        tool.setFileText('rule.json',foreign.replace('@default','@missing'))
        review.decide('modified', tool.getFileText('rule.json'))
        expect(state.pageAiReview.value[0]).toBe(review)
        expect(state.statusMessages.value.map(message=>message.text).join(' ')).toContain('模型或命名视图')
        expect(pageFiles.upload).not.toHaveBeenCalled()
        tool.setFileText('rule.json',foreign)
        review.decide('modified', tool.getFileText('rule.json'))
        expect(state.pageAiReview.value).toHaveLength(0)
        read.mockRestore()
        return
      }
      const switching = mode === 'duringSelection' ? state.selectNode(state.treeData.value[1]!) : undefined
      tool.setFileText('rule.json',foreign)
      await switching
      expect(state.project.readBlueprintProjection().selectedNodeId).toBe('demo-node')
      expect(state.pageAiReview.value[0]).toBe(review)
      review.decide('modified', tool.getFileText('rule.json'))
      expect(state.pageAiReview.value).toHaveLength(1)
      expect(tool.getFileText('rule.json')).toBe(foreign)
      await expect(state.savePageToolFile({pageId:'demo',fileName:'rule.json'})).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
      await state.saveAll()
      expect(pageFiles.upload).not.toHaveBeenCalled()
      const corrected = JSON.stringify([{type:'r-text',id:'label',props:{label:'人工修改'}}])
      tool.setFileText('rule.json',corrected)
      review.decide('modified', tool.getFileText('rule.json'))
      expect(state.pageAiReview.value).toHaveLength(0)
      await state.saveAll()
      expect(pageFiles.upload).toHaveBeenCalledOnce()
      expect(pageFiles.files.get('demo/rule.json')).toBe(corrected)
    } finally { scope.stop() }
  })

  it.each(['double', 'disposed', 'planning', 'nodeSave', 'allSave'])('保护页面 AI 准备阶段和共享审批窗口 %s', async mode => {
    const root = createAiPageBlueprint()
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','baseline');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      if (mode === 'nodeSave' || mode === 'allSave') {
        const saving = mode === 'nodeSave' ? state.saveNodeChanges() : state.saveAll()
        const duplicate = state.saveNodeChanges()
        const during = state.runPageDesignAi({description:'保存期间编辑'})
        const started = state.pageDesignAiRunning.value
        const [, , repeated] = await Promise.all([saving, during, duplicate])
        expect(repeated).toBe(false)
        expect(started).toBe(false)
        expect(pageDesignAiRun.run).not.toHaveBeenCalled()
        expect(state.statusMessages.value.some(message => message.text.includes('请等待蓝图保存完成'))).toBe(true)
        await state.runPageDesignAi({description:'保存后编辑'})
        expect(pageDesignAiRun.run).not.toHaveBeenCalled()
        expect(state.statusMessages.value.some(message => message.text.includes('implGate=closed'))).toBe(true)
        state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
        await ensureDevStateActivePageLoaded(state)
        await state.runPageDesignAi({description:'重新确认上游合同后编辑'})
        expect(pageDesignAiRun.run).toHaveBeenCalledOnce()
        return
      }
      if (mode === 'planning') state.projectPlanningAiRunning.value = true
      const running = state.runPageDesignAi({description:'编辑脚本'})
      const busy = state.pageDesignAiRunning.value
      if (mode === 'disposed') scope.stop()
      if (mode === 'double') await state.runPageDesignAi({description:'重复点击'})
      await running
      expect(pageDesignAiRun.run).toHaveBeenCalledTimes(mode === 'double' ? 1 : 0)
      expect(busy).toBe(mode !== 'planning')
      expect(state.pageDesignAiRunning.value).toBe(false)
    } finally { scope.stop() }
  })

  it('退出再回到相同 app/page 后，旧 AI 运行不能借新绑定写入',async()=>{
    const root = createAiPageBlueprint()
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    let getRunEditor:((context:{moduleInstanceId:string})=>ProjectWorkspace)|undefined
    let signalRun:()=>void=()=>undefined,releaseRun:()=>void=()=>undefined
    const runReached=new Promise<void>(resolve=>{signalRun=resolve})
    const runGate=new Promise<void>(resolve=>{releaseRun=resolve})
    let runError:unknown
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','baseline');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      pageDesignWorkflow.activate.mockImplementationOnce(async options=>{
        getRunEditor=(options as typeof options & {getPageDesignEditor:(context:{moduleInstanceId:string})=>ProjectWorkspace}).getPageDesignEditor
        return options.host
      })
      pageDesignAiRun.run.mockImplementationOnce(async()=>{
        const editor=getRunEditor?.({moduleInstanceId:'request-aba'})
        const context=readPageDesignRunContext('request-aba')
        if(!editor||!context?.assertCurrent)throw new Error('PageDesign run context did not capture its editor guard')
        const guarded=guardPageDesignEditor(editor,context.allowedOperations,context)
        try{await guarded.project.editNodeTree(async tree=>{
          signalRun()
          await runGate
          tree.replaceRoot({type:'spark-page',id:'spark-page-root',children:[{type:'r-text',id:'stale-ai-node',props:{label:'stale'}}]})
        })}
        catch(error){runError=error}
        return 'completed'
      })
      const running=state.runPageDesignAi({requestId:'request-aba',description:'编辑脚本'})
      await runReached
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      state.project.setActivePage('demo')
      const currentView=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const currentRow=currentView.currentRow,currentId=currentRow&&currentView.getPkKey(currentRow)
      if(currentId===null||currentId===undefined)throw new Error('reopened script row has no DataView identity')
      releaseRun()
      await running

      expect(runError).toBeInstanceOf(Error)
      expect(String(runError)).toMatch(/PAGE_TOOL_FILE_VIEW_STALE/)
      expect(currentView.hasEditingChanges(currentId)).toBe(false)
      expect(currentView.getEditingRow(currentId)?.['text']).toBe('baseline')
    }finally{releaseRun();scope.stop()}
  })

  it('editNodeTree 成功时把序列化规则写入正式文件 DataView 行',async()=>{
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'rule.json'})
      const row=view.currentRow,id=row&&view.getPkKey(row)
      if(id===null||id===undefined)throw new Error('fixture rule row has no DataView identity')

      await state.project.editNodeTree(tree=>tree.replaceRoot({type:'spark-page',id:'spark-page-root',children:[
        {type:'r-text',id:'ai-node',props:{label:'AI rule'}},
      ]}))

      expect(JSON.parse(String(view.getEditingRow(id)?.['text']))).toMatchObject({type:'r-text',props:{label:'AI rule'}})
      expect(view.hasEditingChanges(id)).toBe(true)
    }finally{scope.stop()}
  })

  it('editNodeTree 回调抛错时不污染正式文件 DataView 行',async()=>{
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'rule.json'})
      const row=view.currentRow,id=row&&view.getPkKey(row),baseline=row?.['text']
      if(id===null||id===undefined||typeof baseline!=='string')throw new Error('fixture rule row has no DataView identity')
      const page=state.project.openPageDesign('demo')
      const pageBaseline=JSON.parse(page.getFileText('rule.json')) as unknown

      await expect(state.project.editNodeTree(tree=>{
        tree.replaceRoot({type:'spark-page',id:'spark-page-root',children:[{type:'r-text',props:{label:'rejected'}}]})
        throw new Error('tree edit rejected')
      })).rejects.toThrow('tree edit rejected')

      expect(view.getEditingRow(id)?.['text']??view.currentRow?.['text']).toBe(baseline)
      expect(view.hasEditingChanges(id)).toBe(false)
      expect(JSON.parse(page.getFileText('rule.json'))).toEqual(pageBaseline)
    }finally{scope.stop()}
  })

  it('editNodeTree 无语义变化时保留规则文件原文且不产生编辑覆盖',async()=>{
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      const original='[ ]'
      pageFiles.files.set('demo/rule.json',original);pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'rule.json'})
      const row=view.currentRow,id=row&&view.getPkKey(row)
      if(id===null||id===undefined)throw new Error('fixture rule row has no DataView identity')

      await state.project.editNodeTree(()=>undefined)

      expect(view.getEditingRow(id)?.['text']).toBe(original)
      expect(view.currentRow?.['text']).toBe(original)
      expect(view.hasEditingChanges(id)).toBe(false)
      expect(state.project.openPageDesign('demo').getFileText('rule.json')).toBe(original)
    }finally{scope.stop()}
  })

  it('AI 文件字段只读时拒绝编辑且不留下 DataView 草稿',async()=>{
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','baseline');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const row=view.currentRow,id=row&&view.getPkKey(row)
      if(id===null||id===undefined)throw new Error('fixture script row has no DataView identity')
      const originalFieldAccess=view.fieldAccess.bind(view)
      vi.spyOn(view,'fieldAccess').mockImplementation((target,field)=>field==='text'
        ?{...originalFieldAccess(target,field),read:'invisible',write:'denied'}
        :originalFieldAccess(target,field))

      const page=state.project.openPageDesign('demo')
      expect(()=>page.getFileText('script.js')).toThrow(/FIELD|READ|可读|隐藏/i)
      expect(()=>page.setFileText('script.js','unauthorized edit')).toThrow(/FIELD|WRITE|授权|只读/i)
      page.unbindCleanFileDataViews()
      expect(()=>page.getFileText('script.js')).toThrow(/FIELD|READ|可读|隐藏/i)
      expect(view.getEditingRow(id)?.['text']).toBe('baseline')
      expect(view.hasEditingChanges(id)).toBe(false)
    }finally{scope.stop()}
  })

  it('绑定身份失效时不把仍存在的 DataView 编辑覆盖报告为 clean',async()=>{
    const root=blueprintRoot([node('demo-node','Demo','cfg:demo','APP-A')],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value[0]!)
      pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
      pageFiles.files.set('demo/script.js','baseline');pageFiles.files.set('demo/style.css','')
      await ensureDevStateActivePageLoaded(state)
      const view=await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
      const row=view.currentRow,id=row&&view.getPkKey(row)
      if(id===null||id===undefined)throw new Error('fixture script row has no DataView identity')
      const page=state.project.openPageDesign('demo')
      page.setFileText('script.js','pending edit')
      expect(view.hasEditingChanges(id)).toBe(true)
      view.queryContext={...view.queryContext,pageId:'other-page'}

      expect(()=>page.isDirty()).toThrow(/IDENTITY|身份|target/i)
      expect(view.hasEditingChanges(id)).toBe(true)
    }finally{scope.stop()}
  })
})
