import {beforeEach, describe, expect, it, vi} from 'vitest'
import {effectScope} from 'vue'
import {refreshRoutes} from '@spark-appworks/spark-app'
import {useDevState} from '@/views/features/application/application-function-management/ui/blueprint-state/useDevState'
import {
  navTreeState, blueprintRuntimeTrees, mockBlueprintScenarioFixture, node, blueprintRoot,
  createBlueprintRuntimeDataSet, resetDevStatePageFileFixture,
} from './dev-state-page-file-closed-loop.fixtures'

vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createDataSpaceRuntimeMock(importOriginal))
vi.mock('@/services/ai/agent-workflow-bindings', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createPageDesignWorkflowMock(importOriginal))
vi.mock('@spark-appworks/spark-app', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createSparkAppMock())
const actor=vi.hoisted(()=>({tenant:'A',user:'P'}))
vi.mock('@/platform-adapters/lowcode-http', async () => {
  const http=(await import('./dev-state-page-file-closed-loop.fixtures')).createLowcodeHttpMock()
  return {...http,lowcodeApi:{...http.lowcodeApi,session:{get:()=>({
    enterprise:{id:actor.tenant || null},identity:{userId:actor.user,enterpriseId:actor.tenant || 'A'},
  })}}}
})
vi.mock('@/platform-adapters/project/project-gateways', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createProjectGatewaysMock())
vi.mock('@/platform-adapters/page-delivery/file-transport', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createFileTransportMock())

describe('蓝图写入后的导航同步',()=>{
  beforeEach(resetDevStatePageFileFixture)

  it.each(['same','updated','removed','rebound','legacy','unique','tenant','person','missing','unscoped','late'])('restores the original blueprint call for a shared tool (%s)',async mode=>{
    const legacyKey='project-blueprint:active-page:homepage'
    const key=`project-blueprint:selection:v2:${JSON.stringify(['A','P','homepage'])}`
    if(mode==='missing')actor.tenant=''
    const first=node('FIRST','First','cfg:orders')
    const second=node('SECOND','Second','cfg:orders?additionalScenarioIds=LOOKUP&scenarioInputs=%7B%22LOOKUP%22%3A%7B%22limit%22%3A0%7D%7D')
    const open=(children:typeof first[])=>{
      const root=blueprintRoot(children)
      navTreeState.tree=root
      blueprintRuntimeTrees.set('homepage',root)
      mockBlueprintScenarioFixture(createBlueprintRuntimeDataSet('homepage',root).dataSet)
      const scope=effectScope()
      return {scope,state:scope.run(()=>useDevState())!}
    }
    localStorage.removeItem(key)
    const original=open([first,second])
    try {
      await original.state.loadBlueprint()
      await original.state.selectNode(second)
      expect(original.state.selectedNode.value?.nodeId).toBe('SECOND')
      if(mode==='late'){
        actor.tenant='B'
        await original.state.selectNode(first)
        expect(localStorage.getItem('project-blueprint:selection:v2:["B","P","homepage"]')).toBeNull()
        actor.tenant='A'
      }
      original.scope.stop()
      if(mode==='tenant')actor.tenant='B'
      if(mode==='person')actor.user='Q'
      if(mode==='unscoped'){
        localStorage.removeItem(key)
        localStorage.setItem(legacyKey,'orders/SECOND')
      }
      await resetDevStatePageFileFixture()
      if(mode==='legacy'||mode==='unique') localStorage.setItem(key,'orders')
      const next=mode==='rebound'?node('SECOND','Second','cfg:other')
        :mode==='updated'?node('SECOND','Second','cfg:orders?additionalScenarioIds=NEW'):second
      const reopened=open(mode==='removed'||mode==='unique'?[first]:[first,next])
      try {
        await reopened.state.initialize()
        const selected=reopened.state.selectedNode.value
        if(['tenant','person','missing','unscoped'].includes(mode)){
          expect(selected?.nodeId).not.toBe('SECOND')
          if(mode==='missing')expect(localStorage.getItem(legacyKey)).toBeNull()
          if(mode==='tenant'||mode==='person')expect(localStorage.getItem(key)).toBe('orders/SECOND')
        }else if(mode==='same'||mode==='unique'||mode==='updated'||mode==='late'){
          expect(selected?.nodeId).toBe(mode==='unique'?'FIRST':'SECOND')
          expect(selected?.navigation?.target).toBe(mode==='unique'?first.navigation?.target:next.navigation?.target)
        }else{
          expect(selected).toBeNull()
          expect(reopened.state.activePageId.value).toBeFalsy()
        }
      } finally {reopened.scope.stop()}
    } finally {
      original.scope.stop()
      actor.tenant='A'
      actor.user='P'
      localStorage.removeItem(legacyKey)
      for(const pair of [['A','P'],['B','P'],['A','Q']]){
        localStorage.removeItem(`project-blueprint:selection:v2:${JSON.stringify([...pair,'homepage'])}`)
      }
    }
  })

  it.each(['root','module','candidate'])('preserves the confirmed node on navigation failure after %s creation',async mode=>{
    const fixture=createBlueprintRuntimeDataSet('homepage',undefined,{addAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.loadBlueprint()
      vi.mocked(refreshRoutes).mockRejectedValueOnce(Error('navigation unavailable'))
      const fields={name:'A',FunName:'A',memo:'',status:'',conType:'Model'}
      const id=mode==='root'?await state.addRootNode():mode==='module'?await state.addBlueprintModuleNode(null,fields)
        :await state.saveBlueprintModuleCandidate({candidateId:'AI-ROOT',parentNodeId:null,fields})
      expect(fixture.save).toHaveBeenCalledOnce()
      const key=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added?.[0]?.['rowid']
      expect(key).toBeTruthy()
      if(mode!=='root')expect(id).toBe(key)
      expect(state.blueprintWorkspaceDataView.value?.hasPendingBlueprintCommand).toBe(false)
      expect(state.statusMessages.value.some(message=>message.text.includes('已保存')&&message.text.includes('导航刷新失败'))).toBe(true)
      expect(state.statusMessages.value.some(message=>message.text.includes('添加根模块失败'))).toBe(false)
    }finally{scope.stop()}
  })

  it('ignores late navigation failure after switching the editing project',async()=>{
    const fixture=createBlueprintRuntimeDataSet('homepage',undefined,{addAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    let release!:()=>void
    const gate=new Promise<void>(resolve=>{release=resolve})
    try{
      await state.loadBlueprint()
      const reload=vi.fn(async()=>{await gate;throw Error('obsolete navigation')})
      vi.mocked(refreshRoutes).mockImplementationOnce(reload)
      const pending=state.addRootNode()
      await vi.waitFor(()=>expect(reload).toHaveBeenCalledOnce())
      mockBlueprintScenarioFixture(createBlueprintRuntimeDataSet('APP-B').dataSet)
      expect(await state.openEditingProject({projectId:'APP-B'},{force:true})).toBe(true)
      release()
      await pending
      expect(fixture.save).toHaveBeenCalledOnce()
      expect(state.statusMessages.value.some(message=>message.text.includes('obsolete navigation')||message.text.includes('导航刷新失败'))).toBe(false)
    }finally{release();scope.stop()}
  })

  it.each(['save','delete'])('separates navigation errors after confirmed %s',async mode=>{
    const leaf={...node('LEAF-NAV','Original','','homepage'),kind:'module' as const}
    const root=blueprintRoot([leaf],'homepage')
    navTreeState.tree=root
    blueprintRuntimeTrees.set('homepage',root)
    const fixture=createBlueprintRuntimeDataSet('homepage',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.loadBlueprint()
      await state.loadBlueprintWorkspaceDataView().then(owner=>owner.loadProjectTree())
      if(mode==='save'){
        await state.selectNode(state.selectedNode.value!)
        state.blueprintDraft.navigation!.title='Changed'
      }
      vi.mocked(refreshRoutes).mockRejectedValueOnce(Error('routes unavailable'))
      const confirmed=mode==='save'?await state.saveNodeChanges():await state.removeNodeByIdAndWait(leaf.nodeId)
      expect(confirmed).toBe(true)
      expect(fixture.save).toHaveBeenCalledOnce()
      const changes=fixture.save.mock.calls[0]?.[0].changes[0]?.changes
      expect((mode==='save'?changes?.changed:changes?.deleted)?.map(row=>row['rowid'])).toEqual([leaf.nodeId])
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.type==='warning'&&item.text.includes('导航刷新失败'))).toBe(true))
      expect(state.statusMessages.value.some(item=>item.text.includes('节点保存失败')||item.text.includes('删除节点失败'))).toBe(false)
    }finally{scope.stop()}
  })
  it('同页换节点时关闭旧策划窗口，重开后按项目原件恢复需求',async()=>{
    const first=node('FIRST','登记','cfg:orders')
    const second=node('SECOND','查询','cfg:orders')
    const root=blueprintRoot([first,second])
    navTreeState.tree=root
    blueprintRuntimeTrees.set('homepage',root)
    mockBlueprintScenarioFixture(createBlueprintRuntimeDataSet('homepage',root).dataSet)
    const scope=effectScope(), state=scope.run(()=>useDevState())!
    try{
      await state.loadBlueprint()
      await state.selectNode(first)
      state.project.replaceProjectInfo({description:'工单登记与查询',planningAttachmentRef:'orders.docx'})
      state.openProjectPlanningDocumentImportDialog()
      expect(state.planningRequirement.value).toBe('工单登记与查询')
      expect(state.projectPlanningDocumentImportDialogVisible.value).toBe(true)
      await state.selectNode(second)
      expect(state.selectedNode.value?.nodeId).toBe('SECOND')
      expect(state.projectPlanningDocumentImportDialogVisible.value).toBe(false)
      expect(state.planningRequirement.value).toBe('')
      expect(state.projectPlanningAttachmentRef.value).toBe('')
      state.openProjectPlanningDocumentImportDialog()
      expect(state.planningRequirement.value).toBe('工单登记与查询')
      expect(state.projectPlanningAttachmentRef.value).toBe('orders.docx')
    }finally{scope.stop()}
  })
})
