import {PageTool} from '@spark-appworks/spark-project-model'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import {effectScope, nextTick} from 'vue'
import {markFileMutationMayHaveApplied} from '@/platform-adapters/api/design/file-mutation-state'
import {useDevState} from '@/views/features/application/application-function-management/ui/blueprint-state/useDevState'
import {ensureDevStateActivePageLoaded} from './dev-state-test-fixture'
import type {ProjectWorkspace} from '@spark-appworks/spark-project-model'
import {getAppProjectBlueprintWorkspace} from '@/platform-adapters/project/project-shell'
import {createPageFileResourceView, createPagePublicationManifestFileView} from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import {
  httpFns,
  pageFiles,
  mockBlueprintScenarioFixture,
  fileTransportHooks,
  node,
  blueprintRoot,
  createBlueprintRuntimeDataSet,
  resetDevStatePageFileFixture,
} from './dev-state-page-file-closed-loop.fixtures'

vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createDataSpaceRuntimeMock(importOriginal))
vi.mock('@/services/ai/agent-workflow-bindings', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createPageDesignWorkflowMock(importOriginal))
vi.mock('@spark-appworks/spark-app', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createSparkAppMock())
vi.mock('@/platform-adapters/lowcode-http', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createLowcodeHttpMock())
vi.mock('@/platform-adapters/project/project-gateways', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createProjectGatewaysMock())
vi.mock('@/platform-adapters/page-delivery/file-transport', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createFileTransportMock())

describe('DevState 页面文件闭环', () => {
  beforeEach(resetDevStatePageFileFixture)

  it.each(['binding','child'] as const)('continues original tool creation after lease handoff: %s',async kind=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const firstScope=effectScope(),first=firstScope.run(()=>useDevState())!
    const secondScope=effectScope(),second=secondScope.run(()=>useDevState())!
    let signal=()=>{},release=()=>{},pageId=''
    const started=new Promise<void>(resolve=>{signal=resolve})
    const paused=new Promise<void>(resolve=>{release=resolve})
    let creation:Promise<void|boolean>|undefined
    try{
      await first.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await first.loadBlueprintWorkspaceDataView()
      const selected=first.treeData.value.find(node=>node.nodeId==='CHILD-A')
      if(!selected)throw new Error('Missing tool creation target')
      await first.selectNode(selected)
      pageFiles.upload.mockImplementationOnce(async command=>{
        pageId=command.pageId
        pageFiles.files.set(`${pageId}/${command.fileName}`,command.text)
        signal()
        await paused
      })
      creation=kind==='child'?first.addChildNode(selected):
        first.createPageForSelectedNode({pageId:'lease-tool',title:'Lease tool',icon:'Document'})
      await Promise.race([started,creation.then(()=>{throw new Error('Tool creation did not dispatch its first file')})])
      firstScope.stop()
      await second.openEditingProject({projectId:'APP-A'},{force:true})
      expect(await second.loadBlueprintWorkspaceDataView()).toBe(owner)
      const reopened=second.treeData.value.find(node=>node.nodeId===selected.nodeId)
      if(!reopened)throw new Error('Missing reopened tool creation target')
      await second.selectNode(reopened)
      release()
      await creation
      expect(pageFiles.upload).toHaveBeenCalledOnce()
      expect(fixture.save).not.toHaveBeenCalled()
      await second.saveAll()
      await second.saveAll()
      expect(pageFiles.remove).not.toHaveBeenCalled()
      expect(pageFiles.upload.mock.calls.map(([command])=>[command.pageId,command.fileName])).toEqual([
        [pageId,'rule.json'],[pageId,'script.js'],[pageId,'style.css'],
      ])
      expect(fixture.save).toHaveBeenCalledOnce()
      const change=fixture.save.mock.calls[0]?.[0].changes[0]?.changes
      expect(kind==='child'?change?.added:change?.changed).toEqual([
        expect.objectContaining({NavigationUrl:`cfg:${pageId}`}),
      ])
    }finally{release();await creation;firstScope.stop();secondScope.stop()}
  })

  it('子节点父级 c 权限拒绝时在文件或蓝图写入前失败',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:false})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const parent=state.treeData.value[0]!
      await state.addChildNode(parent)
      expect(pageFiles.upload).not.toHaveBeenCalled()
      expect(fixture.save).not.toHaveBeenCalled()
      expect(httpFns.post).not.toHaveBeenCalled()
      expect(state.statusMessages.value.some(item=>item.text.includes('不允许在该父节点下新增子节点'))).toBe(true)
    }finally{ownerScope.stop()}
  })

  it('子节点候选字段写权限拒绝时不创建页面文件或导航行',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true,readonlyFields:['name']})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.addChildNode(state.treeData.value[0]!)
      expect(pageFiles.upload).not.toHaveBeenCalled()
      expect(fixture.save).not.toHaveBeenCalled()
      expect(state.statusMessages.value.some(item=>item.text.includes('不允许新增字段 name'))).toBe(true)
    }finally{ownerScope.stop()}
  })

  it('子节点查询不支持显式身份时不创建页面文件或导航行',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true,explicitIdentity:false})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.addChildNode(state.treeData.value[0]!)
      expect(pageFiles.upload).not.toHaveBeenCalled()
      expect(fixture.save).not.toHaveBeenCalled()
      expect(state.statusMessages.value.some(item=>item.text.includes('不支持显式正式身份新增'))).toBe(true)
    }finally{ownerScope.stop()}
  })

  it('子节点查询主键不是 rowid 时不创建页面文件或导航行',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true,identityField:'alternateKey'})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.addChildNode(state.treeData.value[0]!)
      expect(pageFiles.upload).not.toHaveBeenCalled()
      expect(fixture.save).not.toHaveBeenCalled()
      expect(state.statusMessages.value.some(item=>item.text.includes('不支持显式正式身份新增'))).toBe(true)
    }finally{ownerScope.stop()}
  })

  it('子节点候选 DataTable validator 拒绝时不创建页面文件或导航行',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true,requiredFields:['funCode']})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.addChildNode(state.treeData.value[0]!)
      expect(pageFiles.upload).not.toHaveBeenCalled()
      expect(fixture.save).not.toHaveBeenCalled()
      expect(state.statusMessages.value.some(item=>item.text.includes('funCode'))).toBe(true)
    }finally{ownerScope.stop()}
  })

  it('获准的子节点经同一文件命令 DataView 与导航 DataView 保存，不调用 mounted-page gateway',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:false,childAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const parent=state.treeData.value[0]!
      await state.addChildNode(parent)
      expect(state.statusMessages.value.map(item=>item.text).join('\n')).toContain('已在')
      await vi.waitFor(()=>expect(fixture.save).toHaveBeenCalledTimes(1))
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
      expect([...pageFiles.files.keys()]).toHaveLength(3)
      const added=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added
      expect(added).toHaveLength(1)
      expect(added?.[0]).toMatchObject({SysId:'APP-A',prowid:parent.nodeId,NavigationUrl:expect.stringMatching(/^cfg:/)})
      expect(added?.[0]).not.toHaveProperty('NavigationType')
      expect(added?.[0]).not.toHaveProperty('NavigationShowType')
      expect(httpFns.post).not.toHaveBeenCalled()
    }finally{ownerScope.stop()}
  })

  it('导航子行回执未知时只恢复专属 child ID，不重建文件或重复新增行',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true},true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const parent=state.treeData.value[0]!
      await state.addChildNode(parent)
      expect(state.blueprintWorkspaceDataView.value?.hasPendingChildCreate).toBe(true)
      const firstId=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added?.[0]?.['rowid']
      expect(firstId).toBeTruthy()
      await state.addChildNode(parent)
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.added?.[0]?.['rowid']).toBe(firstId)
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
      expect(fixture.dataSet.getView('Base_NavigationInfo')?.rows.filter(row=>row['prowid']===parent.nodeId)).toHaveLength(1)
      expect(state.blueprintWorkspaceDataView.value?.hasPendingChildCreate).toBe(false)
    }finally{ownerScope.stop()}
  })

  it('蓝图核验待定提交 在同一 owner 内恢复未知子行命令并清除专属待处理状态',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true},true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const parent=state.treeData.value[0]!,owner=await state.loadBlueprintWorkspaceDataView()
      await state.addChildNode(parent)
      expect(owner.hasPendingChildCreate).toBe(true)
      const firstId=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added?.[0]?.['rowid']
      expect(firstId).toBeTruthy()
      const otherRow=owner.view.rows.find(row=>row['rowid']==='CHILD-A')
      expect(otherRow).toBeTruthy()
      owner.view.setCurrentRow(otherRow??null)

      await state.saveAll()

      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.added?.[0]?.['rowid']).toBe(firstId)
      expect(owner.hasPendingChildCreate).toBe(false)
      expect(owner.dirty).toBe(false)
      expect(fixture.dataSet.getView('Base_NavigationInfo')?.rows.filter(row=>row['rowid']===firstId&&row['prowid']===parent.nodeId)).toHaveLength(1)

      await state.saveAll()
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(owner.hasPendingChildCreate).toBe(false)
      expect(owner.dirty).toBe(false)
    }finally{ownerScope.stop()}
  })

  it('子行回执核验为全未应用后 核验待定提交 保留原ID并安全重试同一批',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true},true,false,0,false)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const parent=state.treeData.value[0]!,owner=await state.loadBlueprintWorkspaceDataView()
      await state.addChildNode(parent)
      const id=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added?.[0]?.['rowid']
      expect(id).toBeTruthy()

      await state.saveAll()
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.added?.[0]?.['rowid']).toBe(id)
      expect(owner.hasPendingChildCreate).toBe(true)
      expect(owner.dirty).toBe(true)

      await state.saveAll()
      expect(fixture.save).toHaveBeenCalledTimes(3)
      expect(fixture.save.mock.calls[2]?.[0].changes[0]?.changes.added?.[0]?.['rowid']).toBe(id)
      expect(owner.hasPendingChildCreate).toBe(false)
      expect(owner.dirty).toBe(false)
      expect(fixture.dataSet.getView('Base_NavigationInfo')?.rows.filter(row=>row['rowid']===id&&row['SysId']==='APP-A'&&row['prowid']===parent.nodeId)).toHaveLength(1)
    }finally{ownerScope.stop()}
  })

  it('子行待核验父身份不可读或不匹配时 核验待定提交 拒绝并保留原命令',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true},true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const parent=state.treeData.value[0]!,owner=await state.loadBlueprintWorkspaceDataView()
      await state.addChildNode(parent)
      const id=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added?.[0]?.['rowid']
      expect(id).toBeTruthy()
      const child=owner.view.rows.find(row=>row['rowid']===id)
      expect(child).toBeTruthy()
      const originalParent=child?.['prowid']

      if(child)child['prowid']='OTHER-PARENT'
      await state.saveAll()
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(owner.hasPendingChildCreate).toBe(true)

      if(child)child['prowid']=originalParent
      const originalFieldAccess=owner.view.fieldAccess.bind(owner.view)
      const fieldAccess=vi.spyOn(owner.view,'fieldAccess').mockImplementation((row,field)=>field==='prowid'
        ? {...originalFieldAccess(row,field),read:'invisible',write:'denied'}
        : originalFieldAccess(row,field))
      await state.saveAll()
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(owner.hasPendingChildCreate).toBe(true)
      fieldAccess.mockRestore()

      await state.saveAll()
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(owner.hasPendingChildCreate).toBe(false)
      expect(owner.dirty).toBe(false)
    }finally{ownerScope.stop()}
  })

  it('子行已确认保存但刷新回读失败后只刷新原ID，不再次保存',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const parent=state.treeData.value[0]!,owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      const refresh=owner.view.refresh.bind(owner.view)
      vi.spyOn(owner.view,'refresh').mockRejectedValueOnce(Error('readback refresh failed')).mockImplementation(refresh)
      await state.addChildNode(parent)
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(owner.hasPendingChildCreate).toBe(true)
      const id=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added?.[0]?.['rowid']
      expect(id).toBeTruthy()
      await state.addChildNode(parent)
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(owner.hasPendingChildCreate).toBe(false)
      expect(fixture.dataSet.getView('Base_NavigationInfo')?.rows.filter(row=>row['rowid']===id)).toHaveLength(1)
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
      expect([...pageFiles.files.keys()]).toHaveLength(3)
      expect(pageFiles.remove).not.toHaveBeenCalled()
    }finally{ownerScope.stop()}
  })

  it('导航写入明确拒绝后清理子行与文件，重试重新创建完整资源链',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true},false,true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const parent=state.treeData.value[0]!
      await state.addChildNode(parent)
      expect(state.blueprintWorkspaceDataView.value?.hasPendingChildCreate).toBe(false)
      expect(fixture.dataSet.getView('Base_NavigationInfo')?.rows.filter(row=>row['prowid']===parent.nodeId)).toHaveLength(0)
      expect([...pageFiles.files.keys()]).toHaveLength(0)
      expect(pageFiles.remove).toHaveBeenCalledTimes(3)
      await state.addChildNode(parent)
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(pageFiles.upload).toHaveBeenCalledTimes(6)
      expect(fixture.dataSet.getView('Base_NavigationInfo')?.rows.filter(row=>row['prowid']===parent.nodeId)).toHaveLength(1)
      expect(state.statusMessages.value.some(item=>item.text.includes('已在'))).toBe(true)
    }finally{ownerScope.stop()}
  })

  it('创建并绑定工具只写页面文件 owner 与节点 DataView，不调用 ProjectWorkspace 蓝图 writer',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A')
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const node=state.treeData.value.find(candidate=>candidate.nodeId==='CHILD-A')!
      await state.selectNode(node)
      httpFns.put.mockClear()
      pageFiles.legacyReads.length=0
      const created=await state.createPageForSelectedNode({pageId:'new-tool',title:'New tool',icon:'Document'})
      expect(created,state.statusMessages.value.map(message=>message.text).join('\n')).toBe(true)
      const changed=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.changed?.find(row=>row['rowid']==='CHILD-A')
      expect(changed).toMatchObject({conType:'page',NavigationUrl:'cfg:new-tool',FunName:'New tool',NavigationImageWxz:'Document'})
      expect(httpFns.put.mock.calls.some(([url])=>String(url).startsWith('project-blueprint:'))).toBe(false)
      expect(httpFns.post).not.toHaveBeenCalledWith('designfile:APP-A/new-tool/create')
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
      expect(pageFiles.legacyReads).toEqual([])
      expect(fixture.dataSet.getTable('ProjectToolFile')?.viewList.some(view=>view.queryContext['pageId']==='new-tool')).toBe(true)
      expect(fixture.dataSet.getTable('PageToolFilesCommand')).toBeUndefined()
      expect(fixture.dataSet.getTable('PageToolFilesDirectory')).toBeUndefined()
      await expect(state.createPageForSelectedNode({pageId:'new-tool',title:'Duplicate',icon:'Document'})).resolves.toBe(false)
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
    }finally{ownerScope.stop()}
  })

  it('创建工具在 DataView 列权限预检失败时不创建任何页面文件',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{hiddenFields:['NavigationUrl']})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const node=state.treeData.value.find(candidate=>candidate.nodeId==='CHILD-A')!
      await state.selectNode(node)
      httpFns.put.mockClear()
      await expect(state.createPageForSelectedNode({pageId:'denied-tool',title:'Denied tool',icon:'Document'})).resolves.toBe(false)
      expect(httpFns.put).not.toHaveBeenCalled()
      expect(fixture.save).not.toHaveBeenCalled()
    }finally{ownerScope.stop()}
  })


  it.each(['initial-defaults','initial-mixed','late-same-default'] as const)('retains file ownership on a conflicting tool creation (%s)',async variant=>{
    const pageId=`owned-create-${variant}`
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{},false,true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const page=new PageTool({pageId})
    page.markLoaded()
    const fileName=`${pageId}/style.css`
    const defaultStyle=page.getFileText('style.css')
    if(variant!=='late-same-default'){
      pageFiles.files.set(`${pageId}/rule.json`,page.getFileText('rule.json'))
      pageFiles.files.set(`${pageId}/script.js`,variant==='initial-defaults'?page.getFileText('script.js'):'pre-existing custom script')
      pageFiles.files.set(fileName,defaultStyle)
    }else{
      pageFiles.upload.mockImplementationOnce(async command=>{
        pageFiles.files.set(`${command.pageId}/${command.fileName}`,command.text)
        pageFiles.files.set(fileName,defaultStyle)
      })
    }
    const initialEntries=[...pageFiles.files.entries()]
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value.find(candidate=>candidate.nodeId==='CHILD-A')!)
      await expect(state.createPageForSelectedNode({pageId,title:'Conflicting tool',icon:'Document'})).resolves.toBe(false)
      expect(fixture.save).not.toHaveBeenCalled()
      if(variant==='late-same-default'){
        expect(pageFiles.files.get(fileName)).toBe(defaultStyle)
        expect([...pageFiles.files.keys()]).toEqual([fileName])
        expect(pageFiles.remove.mock.calls.every(([, ,name])=>name!=='style.css')).toBe(true)
        expect(pageFiles.upload).toHaveBeenCalledTimes(2)
      }else{
        expect(pageFiles.upload).not.toHaveBeenCalled()
        expect(pageFiles.remove).not.toHaveBeenCalled()
        expect([...pageFiles.files.entries()]).toEqual(initialEntries)
      }
    }finally{scope.stop()}
  })

  it('蓝图绑定明确失败时经原文件 command owner 补偿默认文件，不调用旧删除 gateway',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{},false,true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value.find(candidate=>candidate.nodeId==='CHILD-A')!)
      httpFns.post.mockClear();httpFns.delete.mockClear()
      const dataSetSave=vi.spyOn(fixture.dataSet,'saveChanges')
      await expect(state.createPageForSelectedNode({pageId:'binding-fail',title:'Binding fail',icon:'Document'})).resolves.toBe(false)
      expect(dataSetSave.mock.calls.some(([request])=>request?.views?.some(view=>view.tableName==='ProjectToolFile'))).toBe(true)
      expect(fixture.dataSet.getTable('PageToolFilesCommand')).toBeUndefined()
      expect(fixture.dataSet.getTable('PageToolFilesDirectory')).toBeUndefined()
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
      expect(pageFiles.remove).toHaveBeenCalledTimes(3)
      expect([...pageFiles.files.keys()].some(key=>key.startsWith('binding-fail/'))).toBe(false)
      expect(httpFns.post).not.toHaveBeenCalled()
      expect(httpFns.delete).not.toHaveBeenCalled()
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(fixture.dataSet.getView('Base_NavigationInfo')?.rows.find(row=>row['rowid']==='CHILD-A')?.['NavigationUrl']).toBe('')
    }finally{ownerScope.stop()}
  })

  it('工具绑定保存回执未知时保留文件与原命令并等待 DataView 核验',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{},true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const node=state.treeData.value.find(candidate=>candidate.nodeId==='CHILD-A')!
      await state.selectNode(node)
      httpFns.post.mockClear();httpFns.delete.mockClear()
      await expect(state.createPageForSelectedNode({pageId:'uncertain-tool',title:'Uncertain tool',icon:'Document'})).resolves.toBe(false)
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(httpFns.post).not.toHaveBeenCalledWith('designfile:APP-A/uncertain-tool/create')
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
      const pageFileViews=fixture.dataSet.getTable('ProjectToolFile')?.viewList.filter(view=>view.queryContext['pageId']==='uncertain-tool'&&view.queryContext['fileName']!==undefined)??[]
      expect(pageFileViews).toHaveLength(3)
      expect(pageFileViews.some(view=>view.hasUnconfirmedSave)).toBe(false)
      expect(httpFns.delete).not.toHaveBeenCalled()
      expect(fixture.dataSet.getView('Base_NavigationInfo')?.hasUnconfirmedSave).toBe(true)
      expect(state.statusMessages.value.map(message=>message.text).join('\n')).toContain('工具绑定回执未知')
      await state.saveAll()
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
    }finally{ownerScope.stop()}
  })

  it('文件创建回执未知时 核验待定提交 核验原 DataView attempt 后继续创建并保存蓝图绑定',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A')
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const node=state.treeData.value.find(candidate=>candidate.nodeId==='CHILD-A')!
      await state.selectNode(node)
      pageFiles.upload.mockImplementationOnce(async(command)=>{
        pageFiles.files.set(`${command.pageId}/${command.fileName}`,command.text)
        const error=Object.assign(new Error('timeout after accept'),{name:'RequestError',config:{url:'/file-upload'}})
        throw error
      })
      await expect(state.createPageForSelectedNode({pageId:'file-unknown',title:'File unknown',icon:'Document'})).resolves.toBe(false)
      const fileView=fixture.dataSet.getTable('ProjectToolFile')?.viewList.find(view=>view.queryContext['pageId']==='file-unknown'&&view.queryContext['fileName']==='rule.json')
      expect(fileView?.hasUnconfirmedSave).toBe(true)
      expect(fixture.save).not.toHaveBeenCalled()
      expect(pageFiles.upload).toHaveBeenCalledTimes(1)
      await expect(state.openEditingProject({projectId:'OTHER-PROJECT'},{force:true})).resolves.toBe(false)
      await state.saveAll()
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(fileView?.hasUnconfirmedSave).toBe(false)
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
      await state.saveAll()
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
      expect([...pageFiles.files.keys()].filter(key=>key.startsWith('file-unknown/'))).toHaveLength(3)
    }finally{ownerScope.stop()}
  })

  it('unknown 文件创建跨 scope teardown 保留 page-binding saga 与原 command ID',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A')
    mockBlueprintScenarioFixture(fixture.dataSet)
    const firstScope=effectScope(),first=firstScope.run(()=>useDevState())!
    await first.openEditingProject({projectId:'APP-A'},{force:true})
    const node=first.treeData.value.find(candidate=>candidate.nodeId==='CHILD-A')!
    await first.selectNode(node)
    pageFiles.upload.mockImplementationOnce(async(command)=>{
      pageFiles.files.set(`${command.pageId}/${command.fileName}`,command.text)
      const error=Object.assign(new Error('timeout after accept'),{name:'RequestError',config:{url:'/file-upload'}})
      throw error
    })
    await expect(first.createPageForSelectedNode({pageId:'scope-create-page',title:'Scope create',icon:'Document'})).resolves.toBe(false)
    const fileView=fixture.dataSet.getTable('ProjectToolFile')?.viewList.find(view=>view.queryContext['pageId']==='scope-create-page'&&view.queryContext['fileName']==='rule.json')
    expect(fileView?.hasUnconfirmedSave,JSON.stringify({views:fixture.dataSet.getTable('ProjectToolFile')?.viewList.map(view=>({id:view.viewId,context:view.queryContext,unknown:view.hasUnconfirmedSave})),status:first.statusMessages.value})).toBe(true)
    const originalOwner=await first.loadBlueprintWorkspaceDataView(),runtime=first.blueprintPageRuntime.value
    firstScope.stop()

    const secondScope=effectScope(),second=secondScope.run(()=>useDevState())!
    try{
      await expect(second.openEditingProject({projectId:'APP-A'},{force:true})).resolves.toBe(true)
      const recovered=await second.loadBlueprintWorkspaceDataView()
      expect(recovered).toBe(originalOwner)
      expect(second.blueprintPageRuntime.value).toBe(runtime)
      expect(fileView?.hasUnconfirmedSave).toBe(true)
      await second.saveAll()
      await second.saveAll()
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(fileView?.hasUnconfirmedSave).toBe(false)
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
      expect([...pageFiles.files.keys()].filter(key=>key.startsWith('scope-create-page/'))).toHaveLength(3)
    }finally{secondScope.stop()}
  })

  it('挂载页面删除经蓝图与文件 DataView 保存，不调用旧组合删除 gateway', async () => {
    const mounted=node('MOUNTED-A','挂载页面','cfg:mounted-page','APP-A')
    const root=blueprintRoot([mounted],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.loadBlueprint()
      pageFiles.files.set('mounted-page/rule.json','[]')
      expect('removeMountedPage' in getAppProjectBlueprintWorkspace({projectId:'APP-A'})).toBe(false)
      state.removeNodeById(mounted.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.text.includes('已删除'))).toBe(true))
      expect('deleteNode' in getAppProjectBlueprintWorkspace({projectId:'APP-A'})).toBe(false)
      expect(httpFns.delete).not.toHaveBeenCalled()
      expect(fixture.save).toHaveBeenCalled()
    } finally {ownerScope.stop()}
  })

  it('keeps the blueprint node and files when an active publication manifest still has unsaved changes', async () => {
    const mounted = node('MOUNTED-MANIFEST-EDIT','工作清单还在编辑的挂载页','cfg:manifest-edit-page','APP-A')
    const root = blueprintRoot([mounted],'APP-A')
    const fixture = createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set('manifest-edit-page/rule.json','{}')
    pageFiles.files.set('manifest-edit-page/publication-manifest.json','confirmed manifest')
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner = await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      const manifest = createPagePublicationManifestFileView({
        dataSet:owner.dataSet,appId:'APP-A',pageId:'manifest-edit-page',assertCurrent:()=>undefined,
      })
      expect((await manifest.requestRefresh()).success).toBe(true)
      const row=manifest.rows[0], id=row&&manifest.getPkKey(row)
      if(id===undefined)throw new Error('Missing manifest identity')
      await manifest.editRowById(id,{text:'draft manifest'})
      state.removeNodeById(mounted.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.text.includes('删除节点失败')||item.text.includes('已删除'))).toBe(true))
      expect(fixture.save.mock.calls).toHaveLength(0)
      expect(pageFiles.remove).not.toHaveBeenCalled()
      expect(pageFiles.files.get('manifest-edit-page/rule.json')).toBe('{}')
      expect(pageFiles.files.get('manifest-edit-page/publication-manifest.json')).toBe('confirmed manifest')
      expect(manifest.getEditingRow(id)?.['text']).toBe('draft manifest')
    } finally {ownerScope.stop()}
  })


  it('keeps a mounted node while its working snapshot is allocating a version',async()=>{
    const pageId='archive-before-unlink'
    const mounted=node('MOUNTED-ARCHIVE-IN-FLIGHT','正在创建快照的挂载页',`cfg:${pageId}`,'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([mounted],'APP-A'),{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set(`${pageId}/rule.json`,'[]')
    pageFiles.files.set(`${pageId}/script.js`,'working script')
    const effect=effectScope(),state=effect.run(()=>useDevState())!
    let release: (()=>void)|undefined
    let started=false
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      const script=createPageFileResourceView({dataSet:owner.dataSet,appId:'APP-A',pageId,fileName:'script.js',assertCurrent:()=>undefined})
      expect((await script.requestRefresh()).success).toBe(true)
      fileTransportHooks.leaseRead=(page,name)=>{
        if(page!==pageId||name!=='script.js'||started)return
        started=true
        return new Promise(resolve=>{release=()=>resolve('working script')})
      }
      const history=script.createSourceVersion().then(result=>({result}),(error:unknown)=>({error}))
      await vi.waitFor(()=>expect(started).toBe(true))
      state.removeNodeById(mounted.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>/删除节点失败|已删除/.test(item.text))).toBe(true))
      const beforeSettlement=fixture.save.mock.calls.length
      release?.()
      const result=await history
      expect(beforeSettlement).toBe(0)
      expect(pageFiles.remove).not.toHaveBeenCalled()
      expect(result).toMatchObject({result:{state:'confirmed',version:1}})
      expect((await owner.loadProjectTree()).children.map(item=>item.nodeId)).toEqual([mounted.nodeId])
      expect(pageFiles.files.get(`${pageId}/1__script.js`)).toBe('working script')
    }finally{release?.();fileTransportHooks.leaseRead=undefined;effect.stop()}
  })

  it('checks the mounted file source again after the blueprint owner reads the tree',async()=>{
    const pageId='archive-during-blueprint-read'
    const mounted=node('MOUNTED-ARCHIVE-AFTER-DIRECTORY','蓝图读取期间启动归档',`cfg:${pageId}`,'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([mounted],'APP-A'),{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set(`${pageId}/rule.json`,'[]')
    pageFiles.files.set(`${pageId}/script.js`,'working script')
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    let resumeTree: (()=>void)|undefined
    let resumeVersion: (()=>void)|undefined
    let versionRequested=false
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      const script=createPageFileResourceView({dataSet:owner.dataSet,appId:'APP-A',pageId,fileName:'script.js',assertCurrent:()=>undefined})
      expect((await script.requestRefresh()).success).toBe(true)
      const currentRefresh=owner.view.refresh.bind(owner.view)
      vi.spyOn(owner.view,'refresh').mockImplementationOnce(async()=>{
        await new Promise<void>(resolve=>{resumeTree=resolve})
        return currentRefresh()
      })
      state.removeNodeById(mounted.nodeId)
      await vi.waitFor(()=>expect(resumeTree).toBeDefined())
      fileTransportHooks.leaseRead=(page,name)=>{
        if(page!==pageId||name!=='script.js'||versionRequested)return
        versionRequested=true
        return new Promise(resolve=>{resumeVersion=()=>resolve('working script')})
      }
      const history=script.createSourceVersion().then(result=>({result}),(error:unknown)=>({error}))
      await vi.waitFor(()=>expect(resumeVersion).toBeDefined())
      resumeTree?.()
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>/删除节点失败|已删除/.test(item.text))).toBe(true))
      const blueprintWrites=fixture.save.mock.calls.length
      resumeVersion?.()
      const outcome=await history
      expect(blueprintWrites).toBe(0)
      expect(pageFiles.remove).not.toHaveBeenCalled()
      expect(outcome).toMatchObject({result:{state:'confirmed',version:1}})
      expect((await owner.loadProjectTree()).children.map(item=>item.nodeId)).toEqual([mounted.nodeId])
    }finally{resumeTree?.();resumeVersion?.();fileTransportHooks.leaseRead=undefined;scope.stop()}
  })

  it.each([true,false])('retains files referenced by a second mounted node (menu visibility %s)',async publishInMenu=>{
    const selected=node('SHARED-FIRST','第一个挂载','cfg:shared-page','APP-A')
    const peer=node('SHARED-PEER','另一个挂载','cfg:shared-page','APP-A')
    if(!peer.navigation)throw new Error('Missing peer navigation fixture')
    peer.navigation={...peer.navigation,publishInMenu}
    const root=blueprintRoot([selected,peer],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const originalFiles=[
      ['shared-page/rule.json','{}'],['shared-page/script.js','script'],['shared-page/style.css','style'],
      ['shared-page/1__script.js','original version'],['shared-page/publication-manifest.json','original manifest'],
    ] as const
    for(const [file,contents] of originalFiles)pageFiles.files.set(file,contents)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      state.removeNodeById(selected.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>/已删除|已解除挂载/.test(item.text))).toBe(true))
      expect(fixture.save.mock.calls.flatMap(([command])=>command.changes.flatMap(change=>change.changes.deleted??[]))
        .map(row=>row['rowid'])).toEqual(['SHARED-FIRST'])
      const reloaded=await owner.loadProjectTree()
      expect(reloaded.children.map(item=>item.nodeId)).toEqual(['SHARED-PEER'])
      expect(reloaded.children[0]?.navigation?.publishInMenu).toBe(publishInMenu)
      expect(pageFiles.remove).not.toHaveBeenCalled()
      expect([...pageFiles.files.entries()]).toEqual(originalFiles)
    }finally{ownerScope.stop()}
  })

  it('checks the formal tree again before resuming file cleanup when a new shared mount appears',async()=>{
    const selected=node('SHARED-RESUME-FIRST','等待清理的挂载','cfg:resume-shared-page','APP-A')
    const peer=node('SHARED-RESUME-PEER','后来挂载的节点','cfg:resume-shared-page','APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([selected],'APP-A'),{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set('resume-shared-page/rule.json','{}')
    pageFiles.files.set('resume-shared-page/1__style.css','original version')
    pageFiles.remove.mockRejectedValueOnce(new Error('definite removal rejection'))
    const effect=effectScope(),state=effect.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      state.removeNodeById(selected.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.text.includes('部分成功'))).toBe(true))
      expect(fixture.save).toHaveBeenCalledOnce()
      expect(pageFiles.remove).toHaveBeenCalledOnce()
      fixture.attachNode(peer)
      await state.saveAll()
      const reloaded=await owner.loadProjectTree()
      expect(reloaded.children.map(item=>item.nodeId)).toEqual(['SHARED-RESUME-PEER'])
      expect(pageFiles.remove).toHaveBeenCalledOnce()
      const fileViews=fixture.dataSet.getTable('ProjectToolFile')?.viewList.filter(view=>view.queryContext['pageId']==='resume-shared-page')??[]
      expect(fileViews.some(view=>view.dirtyTracking.hasPendingChanges())).toBe(false)
      await state.saveAll()
      expect(pageFiles.remove).toHaveBeenCalledOnce()
      expect(pageFiles.files.get('resume-shared-page/rule.json')).toBe('{}')
      expect(pageFiles.files.get('resume-shared-page/1__style.css')).toBe('original version')
    }finally{effect.stop()}
  })

  it('verifies the original removal without deleting other files when a shared mount appears',async()=>{
    const selected=node('SHARED-UNKNOWN-FIRST','原挂载','cfg:unknown-shared-page','APP-A')
    const peer=node('SHARED-UNKNOWN-PEER','后来挂载的节点','cfg:unknown-shared-page','APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([selected],'APP-A'),{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set('unknown-shared-page/rule.json','{}')
    pageFiles.files.set('unknown-shared-page/1__style.css','original version')
    pageFiles.remove.mockImplementationOnce(async(_appId,pageId,fileName)=>{
      pageFiles.files.delete(`${pageId}/${fileName}`)
      throw markFileMutationMayHaveApplied(new Error('removal receipt lost'))
    })
    const effect=effectScope(),state=effect.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      state.removeNodeById(selected.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.text.includes('部分成功'))).toBe(true))
      expect(fixture.dataSet.saveJournal.views).toMatchObject([{owner:'file',state:'unknown'}])
      expect(pageFiles.remove).toHaveBeenCalledOnce()
      fixture.attachNode(peer)
      await state.saveAll()
      expect(fixture.dataSet.saveJournal.views).toMatchObject([{owner:'file',state:'applied'}])
      expect(pageFiles.remove).toHaveBeenCalledOnce()
      expect(pageFiles.files.get('unknown-shared-page/1__style.css')).toBe('original version')
      expect(state.statusMessages.value.some(item=>item.text.includes('剩余文件已保留'))).toBe(true)
    }finally{effect.stop()}
  })

  it('mounted page delete commits every listed filename through formal ProjectToolFile views',async()=>{
    const mounted=node('MOUNTED-COMPLETE','完整目录挂载页','cfg:complete-page','APP-A')
    const root=blueprintRoot([mounted],'APP-A'),fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    for(const [name,text] of [['rule.json','{}'],['script.js','script'],['style.css','style'],['4__script.js','snapshot'],['extra-template.txt','extra']] as const){
      pageFiles.files.set(`complete-page/${name}`,text)
    }
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.loadBlueprintWorkspaceDataView().then(owner=>owner.loadProjectTree())
      const dataSet=fixture.dataSet,save=vi.spyOn(dataSet,'saveChanges')
      state.removeNodeById(mounted.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.text.includes('已删除'))).toBe(true))
      const fileCommits=save.mock.calls.flatMap(([request])=>request?.views??[]).filter(view=>view.tableName==='ProjectToolFile')
      expect(fileCommits,JSON.stringify(state.statusMessages.value)).toHaveLength(5)
      expect(dataSet.getTable('PageToolFilesCommand')).toBeUndefined()
      expect(dataSet.getTable('PageToolFilesDirectory')).toBeUndefined()
      expect([...pageFiles.files.keys()].some(key=>key.startsWith('complete-page/'))).toBe(false)
    }finally{ownerScope.stop()}
  })

  it.each([
    ['权限不足',false,false,'APP-A'],
    ['目标有子节点',true,true,'APP-A'],
    ['项目身份错配',true,false,'OTHER-PROJECT'],
  ])('挂载页面删除在%s时拒绝且不删除文件',async(_label,deleteAllowed,hasChild,targetProject)=>{
    const child={...node('MOUNTED-CHILD','子页面','','APP-A'),kind:'module' as const}
    const mounted={...node('MOUNTED-GUARD','挂载页面','cfg:guard-page',targetProject),kind:'module' as const,...(hasChild?{children:[child]}:{})}
    const root=blueprintRoot([mounted],'APP-A'),fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed})
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set('guard-page/rule.json','{}')
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.loadBlueprintWorkspaceDataView().then(owner=>owner.loadProjectTree())
      expect('removeMountedPage' in getAppProjectBlueprintWorkspace({projectId:'APP-A'})).toBe(false)
      state.removeNodeById('OTHER-PROJECT')
      await nextTick()
      expect(fixture.save).not.toHaveBeenCalled()
      expect(pageFiles.remove).not.toHaveBeenCalled()
      expect([...pageFiles.files.keys()]).toContain('guard-page/rule.json')
    }finally{ownerScope.stop()}
  })

  it('挂载页面蓝图行保存失败时不启动文件删除命令',async()=>{
    const mounted=node('MOUNTED-FAIL','挂载页面','cfg:fail-page','APP-A')
    const root=blueprintRoot([mounted],'APP-A'),fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true},false,true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set('fail-page/rule.json','{}')
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.loadBlueprintWorkspaceDataView().then(owner=>owner.loadProjectTree())
      state.removeNodeById(mounted.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.text.includes('删除节点失败'))).toBe(true))
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(pageFiles.remove).not.toHaveBeenCalled()
      expect([...pageFiles.files.keys()]).toContain('fail-page/rule.json')
    }finally{ownerScope.stop()}
  })

  it('挂载蓝图删除成功但文件删除失败时报告部分成功，工作台 Save 沿原文件命令恢复',async()=>{
    const mounted=node('MOUNTED-PARTIAL','挂载页面','cfg:partial-page','APP-A')
    const root=blueprintRoot([mounted],'APP-A'),fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set('partial-page/rule.json','{}')
    pageFiles.remove.mockRejectedValueOnce(Error('explicit file delete rejection'))
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.loadBlueprintWorkspaceDataView().then(owner=>owner.loadProjectTree())
      expect('removeMountedPage' in getAppProjectBlueprintWorkspace({projectId:'APP-A'})).toBe(false)
      state.removeNodeById(mounted.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>/部分成功|蓝图.*已删除.*文件/.test(item.text))).toBe(true))
      const fileViews=fixture.dataSet.getTable('ProjectToolFile')?.viewList.filter(view=>view.queryContext['pageId']==='partial-page')??[]
      expect(fileViews.length).toBeGreaterThan(0)
      expect(fixture.save).toHaveBeenCalled()
      expect(state.statusMessages.value.some(item=>item.text.includes('部分成功'))).toBe(true)
      await expect(state.openEditingProject({projectId:'OTHER-PROJECT'},{force:true})).resolves.toBe(false)
      await state.saveAll()
      expect(pageFiles.remove.mock.calls,JSON.stringify(state.statusMessages.value)).toHaveLength(2)
      expect([...pageFiles.files.keys()].some(key=>key.startsWith('partial-page/'))).toBe(false)
    }finally{ownerScope.stop()}
  })

  it('挂载蓝图保存成功但删除回读失败时只复核原保存，不重发或提前清理文件',async()=>{
    const mounted=node('MOUNTED-READBACK','回读失败挂载页','cfg:readback-page','APP-A')
    const root=blueprintRoot([mounted],'APP-A'),fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set('readback-page/rule.json','{}')
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      const refresh=owner.view.refresh.bind(owner.view)
      vi.spyOn(owner.view,'refresh').mockImplementationOnce(refresh)
        .mockRejectedValueOnce(new Error('delete readback unavailable')).mockImplementation(refresh)
      state.removeNodeById(mounted.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.text.includes('删除节点失败'))).toBe(true))
      expect(fixture.save).toHaveBeenCalledOnce()
      expect(pageFiles.remove).not.toHaveBeenCalled()
      expect([...pageFiles.files.keys()]).toContain('readback-page/rule.json')
      await state.saveAll()
      expect(fixture.save).toHaveBeenCalledOnce()
      expect(pageFiles.remove).toHaveBeenCalledOnce()
      expect([...pageFiles.files.keys()].some(key=>key.startsWith('readback-page/'))).toBe(false)
    }finally{ownerScope.stop()}
  })

  it('挂载蓝图删除回读完整但仍含目标时保留原保存并阻止文件清理',async()=>{
    const mounted=node('MOUNTED-STALE-READBACK','未消失挂载页','cfg:stale-readback-page','APP-A')
    const root=blueprintRoot([mounted],'APP-A'),fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set('stale-readback-page/rule.json','{}')
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      const staleRows=owner.view.rows.map(row=>({...row})),refresh=owner.view.refresh.bind(owner.view)
      vi.spyOn(owner.view,'refresh').mockImplementationOnce(refresh)
        .mockImplementationOnce(async()=>{owner.view.replaceRows(staleRows)}).mockImplementation(refresh)
      state.removeNodeById(mounted.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.text.includes('删除节点失败'))).toBe(true))
      expect(fixture.save).toHaveBeenCalledOnce()
      expect(pageFiles.remove).not.toHaveBeenCalled()
      expect([...pageFiles.files.keys()]).toContain('stale-readback-page/rule.json')
      await state.saveAll()
      expect(fixture.save).toHaveBeenCalledOnce()
      expect(pageFiles.remove).toHaveBeenCalledOnce()
      expect([...pageFiles.files.keys()].some(key=>key.startsWith('stale-readback-page/'))).toBe(false)
    }finally{ownerScope.stop()}
  })

  it('挂载蓝图删除回执未知后 核验待定提交 核验原节点并接续目录文件删除',async()=>{
    const mounted=node('MOUNTED-UNKNOWN','未知回执挂载页','cfg:unknown-page','APP-A')
    const root=blueprintRoot([mounted],'APP-A'),fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true},true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set('unknown-page/rule.json','{}')
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.loadBlueprintWorkspaceDataView().then(owner=>owner.loadProjectTree())
      expect('removeMountedPage' in getAppProjectBlueprintWorkspace({projectId:'APP-A'})).toBe(false)
      state.removeNodeById(mounted.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.text.includes('删除节点失败'))).toBe(true))
      expect([...pageFiles.files.keys()]).toContain('unknown-page/rule.json')
      expect(pageFiles.remove).not.toHaveBeenCalled()
      expect(fixture.save.mock.calls[0]?.[0].changes[0]?.changes.deleted?.map(row=>row['rowid'])).toEqual(['MOUNTED-UNKNOWN'])
      await expect(state.openEditingProject({projectId:'OTHER-PROJECT'},{force:true})).resolves.toBe(false)
      await state.saveAll()
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.deleted?.map(row=>row['rowid'])).toEqual(['MOUNTED-UNKNOWN'])
      expect(pageFiles.remove).toHaveBeenCalledTimes(1)
      expect([...pageFiles.files.keys()].some(key=>key.startsWith('unknown-page/'))).toBe(false)
    }finally{ownerScope.stop()}
  })

  it('挂载删除跨 scope teardown 保留原双阶段 saga 与文件命令 owner',async()=>{
    const mounted=node('MOUNTED-SCOPE-RECOVERY','待恢复挂载页','cfg:scope-delete-page','APP-A')
    const root=blueprintRoot([mounted],'APP-A'),fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    pageFiles.files.set('scope-delete-page/rule.json','{}')
    pageFiles.remove.mockRejectedValueOnce(Error('temporary file delete failure'))
    const firstScope=effectScope(),first=firstScope.run(()=>useDevState())!
    await first.openEditingProject({projectId:'APP-A'},{force:true})
    const owner=await first.loadBlueprintWorkspaceDataView(),runtime=first.blueprintPageRuntime.value
    await owner.loadProjectTree()
    first.removeNodeById(mounted.nodeId)
    await vi.waitFor(()=>expect(first.statusMessages.value.some(item=>item.text.includes('部分成功'))).toBe(true))
    const directoryView=fixture.dataSet.getTable('ProjectToolFile')?.viewList.find(view=>String(view.viewId).startsWith('directory-'))
    expect(directoryView).toBeDefined()
    firstScope.stop()
    expect(runtime?.destroyed).toBe(false)

    const secondScope=effectScope(),second=secondScope.run(()=>useDevState())!
    try{
      await second.openEditingProject({projectId:'APP-A'},{force:true})
      const recovered=await second.loadBlueprintWorkspaceDataView()
      expect(recovered).toBe(owner)
      expect(second.blueprintPageRuntime.value).toBe(runtime)
      expect(fixture.dataSet.getTable('PageToolFilesCommand')).toBeUndefined()
      expect(fixture.dataSet.getTable('PageToolFilesDirectory')).toBeUndefined()
      await second.saveAll()
      expect(pageFiles.remove).toHaveBeenCalledTimes(2)
      expect([...pageFiles.files.keys()].some(key=>key.startsWith('scope-delete-page/'))).toBe(false)
    }finally{secondScope.stop()}
  })

  it.each([false,true])('绑定已写入后刷新失败只回读原节点，重开工作区 %s',async reopen=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A')
    mockBlueprintScenarioFixture(fixture.dataSet)
    const first=effectScope(),second=effectScope()
    let state=first.run(()=>useDevState())!
    try{
      const open=async()=>{
        await state.openEditingProject({projectId:'APP-A'},{force:true})
        await state.selectNode(state.treeData.value.find(node=>node.nodeId==='CHILD-A')!)
      }
      await open()
      const owner=await state.loadBlueprintWorkspaceDataView()
      const save=fixture.save.getMockImplementation()!
      fixture.save.mockImplementationOnce(async command=>{
        const receipt=await save(command)
        vi.spyOn(owner.view,'refresh').mockRejectedValueOnce(Error('readback failed'))
        return receipt
      })
      expect(await state.createPageForSelectedNode({pageId:'bound-tool',title:'Bound',icon:'Document'})).toBe(false)
      expect(fixture.snapshotRows().find(row=>row['rowid']==='CHILD-A')?.['NavigationUrl']).toBe('cfg:bound-tool')
      expect(pageFiles.remove).not.toHaveBeenCalled()
      expect(owner.hasPendingBlueprintCommand).toBe(true)
      expect(owner.hasPendingPageBinding('CHILD-A','bound-tool')).toBe(true)
      expect(owner.hasPendingPageBinding('CHILD-A','other')).toBe(false)
      expect(owner.hasPendingPageBinding('OTHER','bound-tool')).toBe(false)
      if(reopen){
        first.stop()
        state=second.run(()=>useDevState())!
        await state.openEditingProject({projectId:'APP-A'},{force:true})
        expect(await state.loadBlueprintWorkspaceDataView()).toBe(owner)
      }
      await state.saveAll()
      expect(owner.hasPendingBlueprintCommand,state.statusMessages.value.map(item=>item.text).join(' ')).toBe(false)
      expect(owner.nodeData().navigation?.target).toBe('cfg:bound-tool')
      expect(fixture.save).toHaveBeenCalledOnce()
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
      expect(pageFiles.remove).not.toHaveBeenCalled()
      expect([...pageFiles.files.keys()].filter(key=>key.startsWith('bound-tool/'))).toHaveLength(3)
    }finally{first.stop();second.stop()}
  })

  it.each([
    ['accepted',false],['readback',false],['unknown',false],['rejected',false],
    ['accepted',true],['unknown',true],['rejected',true],['verification',true],
  ] as const)('节点绑定在途移交后只接续原操作 %s，接管前返回 %s',async(outcome,gap)=>{
    const unknown=outcome==='unknown'||outcome==='verification'
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{},unknown,outcome==='rejected')
    mockBlueprintScenarioFixture(fixture.dataSet)
    const source=effectScope(),target=effectScope()
    const first=source.run(()=>useDevState())!,second=target.run(()=>useDevState())!
    let signal=()=>{},release=()=>{}
    const sent=new Promise<void>(resolve=>{signal=resolve})
    const paused=new Promise<void>(resolve=>{release=resolve})
    try{
      await first.openEditingProject({projectId:'APP-A'},{force:true})
      await first.selectNode(first.treeData.value.find(node=>node.nodeId==='CHILD-A')!)
      const owner=await first.loadBlueprintWorkspaceDataView()
      const save=fixture.save.getMockImplementation()!
      if(outcome==='verification')fixture.save.mockImplementationOnce(save)
      fixture.save.mockImplementationOnce(async command=>{
        signal()
        await paused
        const receipt=await save(command)
        if(outcome==='readback')vi.spyOn(owner.view,'refresh').mockRejectedValueOnce(Error('readback failed'))
        return receipt
      })
      const creation=first.createPageForSelectedNode({pageId:'handoff-tool',title:'Bound',icon:'Document'})
        .then(async()=>{if(outcome==='verification')await first.verifyUnconfirmedBlueprintWrites()})
      await Promise.race([sent,creation.then(()=>{throw Error('未发出绑定')})])
      source.stop()
      if(gap){
        release()
        await creation
        expect(pageFiles.remove).not.toHaveBeenCalled()
      }
      await second.openEditingProject({projectId:'APP-A'},{force:true})
      expect(await second.loadBlueprintWorkspaceDataView()).toBe(owner)
      if(!gap){
        await second.verifyUnconfirmedBlueprintWrites()
        expect(second.hasUnconfirmedBlueprintWrite()).toBe(true)
        expect(pageFiles.remove).not.toHaveBeenCalled()
        release()
        await creation
      }
      await second.verifyUnconfirmedBlueprintWrites()
      expect(second.hasUnconfirmedBlueprintWrite(),second.statusMessages.value.map(item=>item.text).join(' ')).toBe(false)
      expect(fixture.readWriteCount()).toBe(outcome==='rejected'?0:1)
      expect(fixture.save).toHaveBeenCalledTimes(unknown?2:1)
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
      expect(pageFiles.remove).toHaveBeenCalledTimes(outcome==='rejected'?3:0)
      expect(owner.nodeData().navigation?.target??'').toBe(outcome==='rejected'?'':'cfg:handoff-tool')
    }finally{release();source.stop();target.stop()}
  })

  it.each([true,false])('隐藏任务创建工具保留原导航开关，导航开关只读=%s',async readonlyFlags=>{
    const task=node('CHILD-A','Child','','APP-A')
    const root={...blueprintRoot([{...task,navigation:{...task.navigation!,publishInMenu:false,showChildren:false,beginGroup:true}}],'APP-A'),nodeId:'ROOT-A'}
    const flags=['IsShowAtNav','IsShowChildItem','BeginGroup']
    const fixture=createBlueprintRuntimeDataSet('APP-A',root,{readonlyFields:readonlyFlags?flags:[]})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.treeData.value.find(item=>item.nodeId==='CHILD-A')!)
      const created=await state.createPageForSelectedNode({pageId:'hidden-tool',title:'Hidden',icon:'Document'})
      expect(created,state.statusMessages.value.map(item=>item.text).join(' ')).toBe(true)
      expect(fixture.snapshotRows().find(row=>row['rowid']==='CHILD-A')).toMatchObject({
        NavigationUrl:'cfg:hidden-tool',IsShowAtNav:0,IsShowChildItem:0,BeginGroup:1,
      })
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(pageFiles.upload).toHaveBeenCalledTimes(3)
    }finally{scope.stop()}
  })
})
