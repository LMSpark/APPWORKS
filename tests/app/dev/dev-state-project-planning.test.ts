import {blueprintObservation, type ProjectBlueprintReplacementPlan} from '@spark-appworks/spark-project-model'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import {effectScope} from 'vue'
import {prepareAiToolReceipt} from '@spark-appworks/spark-ai/agent'
import {beginToolRecovery, clearToolRecovery} from '@/platform-adapters/resources/shared/ai-tool-recovery'
import * as pageFiles from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import {createAiDeliveryFailureError} from '@/services/ai/ai-delivery-port'
import * as planningRunner from '@/services/project-planning/project-planning-ai-runner'
import {buildProjectPlanningAgentInput, resolveProjectPlanningDomainRoot} from '@/services/project-planning/project-planning-agent-workflow-binding'
import {useDevState} from '@/views/features/application/application-function-management/ui/blueprint-state/useDevState'
import {getAppProjectBlueprintWorkspace} from '@/platform-adapters/project/project-shell'
import {
  httpFns, mockBlueprintScenarioFixture, node, blueprintRoot, createBlueprintRuntimeDataSet, resetDevStatePageFileFixture,
} from './dev-state-page-file-closed-loop.fixtures'

vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createDataSpaceRuntimeMock(importOriginal))
vi.mock('@/services/ai/agent-workflow-bindings', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createPageDesignWorkflowMock(importOriginal))
vi.mock('@spark-appworks/spark-app', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createSparkAppMock())
const login=vi.hoisted(()=>({userId:'',enterpriseId:'tenant',applicationId:'host'}))
vi.mock('@/platform-adapters/lowcode-http', async () => {
  const base=(await import('./dev-state-page-file-closed-loop.fixtures')).createLowcodeHttpMock()
  return {...base,readLowcodePrincipal:()=>login.userId?login:null,lowcodeApi:{...base.lowcodeApi,application:{revision:1},
    session:{get:()=>login.userId?{identity:{enterpriseId:login.enterpriseId,userId:login.userId,raw:{ID:'OWNER',ROWID:login.userId}},enterprise:{id:login.enterpriseId}}:null}}}
})
vi.mock('@/platform-adapters/project/project-gateways', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createProjectGatewaysMock())
vi.mock('@/platform-adapters/page-delivery/file-transport', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createFileTransportMock())

describe('项目策划附件与人工采纳', () => {
  beforeEach(resetDevStatePageFileFixture)

  it.each([false, true])('keeps a failed attachment upload in its original dialog (reopened %s)', async reopen => {
    const fixture = createBlueprintRuntimeDataSet('APP-A', blueprintRoot([], 'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    try {
      await state.openEditingProject({ projectId: 'APP-A' })
      const project = getAppProjectBlueprintWorkspace({ projectId: 'APP-A' }).project
      project.replaceProjectInfo({ planningAttachmentRef: 'original.docx' })
      state.openProjectPlanningDocumentImportDialog()
      const upload = state.handleProjectPlanningDocumentFileSelected(new File([], 'failed.docx'))
      if (reopen) {
        state.closeProjectPlanningDocumentImportDialog()
        project.replaceProjectInfo({ planningAttachmentRef: 'new.docx' })
        state.openProjectPlanningDocumentImportDialog()
      }
      await upload
      expect(state.projectPlanningDocumentFileName.value).toBe('')
      expect(state.projectPlanningAttachmentRef.value).toBe(reopen ? 'new.docx' : 'original.docx')
      expect(state.statusMessages.value.some(message => message.text.includes('项目策划文档上传失败'))).toBe(!reopen)
      expect(fixture.save).not.toHaveBeenCalled()
    } finally { scope.stop() }
  })

  it.each(['register','existing','wrong','late','late-closed','late-revision','late-denied','late-tenant','late-bytes','scope','tenant','content','unknown','denied','progress','stale','empty-id','late-read','quarantine','bad-ack','changed'])('核对个人 DOCX 登记，保留原项目输入 %s',async mode=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([], 'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(), state=scope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'})
      const project=getAppProjectBlueprintWorkspace({projectId:'APP-A'}).project
      project.replaceProjectInfo({planningAttachmentRef:'keep.docx'})
      state.openProjectPlanningDocumentImportDialog()
      const file=new File(['a'],'plan.docx')
      Object.defineProperty(file,'arrayBuffer',{value:async()=>new Uint8Array([97]).buffer})
      const asset={fileId:'aif_17',originalName:file.name,sizeBytes:1,statusVersion:2,status:'UPLOADED'}
      const calls:string[]=[]
      let damaged=mode==='content'||mode==='late-bytes'
      httpFns.request.mockImplementation(async config=>{
        config.onTransportAttempt?.(true)
        calls.push(`${config.method} ${config.url}`)
        if(config.method==='POST'){
          expect(config.data.get('file')).toBe(file)
          expect(config.retry).toBe(0)
          if(mode==='unknown')throw Error('offline')
          if(mode==='bad-ack')return {Code:200,Result:{}}
          if(mode==='changed')project.replaceProjectInfo({description:'changed'})
          if(mode==='denied')return {Code:403,Message:'无权登记'}
          if(mode.startsWith('late')&&mode!=='late-read'){
            state.closeProjectPlanningDocumentImportDialog()
            if(mode==='late-revision')project.replaceProjectInfo({description:'其他版本'})
            if(mode==='late-tenant')httpFns.fileTenant='changed'
            if(mode!=='late-closed')state.openProjectPlanningDocumentImportDialog()
            if(mode==='late-denied')return {Code:403,Message:'无权登记'}
          }
          if(mode==='scope')httpFns.scopeToken='different'
          if(mode==='tenant')httpFns.fileTenant='changed'
          return {Code:200,Result:asset}
        }
        if(config.url.endsWith('/download')){
          expect(config.responseType).toBe('arraybuffer')
          if(mode==='late-read' && calls.length===3){
            state.closeProjectPlanningDocumentImportDialog()
            state.openProjectPlanningDocumentImportDialog()
          }
          return new Uint8Array([0,damaged?98:97,0]).subarray(1,2)
        }
        return {Code:200,Result:{...asset,fileId:mode==='wrong'?'aif_28':asset.fileId,
          status:mode==='quarantine'?'QUARANTINED':mode==='progress'?'READY':'UPLOADED',statusVersion:mode==='stale'?1:mode==='progress'?3:2}}
      })
      const known=mode==='existing'||mode==='wrong'?'aif_17':mode==='empty-id'?'':undefined
      await state.handleProjectPlanningDocumentFileSelected(file,known)
      if(mode==='late-closed')state.openProjectPlanningDocumentImportDialog()
      const detail=state.planningFileReview.value
      const base='/api/ai/v1/files',item=`${base}/aif_17`
      if(['existing','register','progress'].includes(mode)){
        expect(calls).toEqual([...(mode==='existing'?[]:[`POST ${base}`]),`GET ${item}`,`GET ${item}/download`,`GET ${item}`])
        expect(detail?.verified,detail?.text).toBe(true)
        expect(detail?.text).toContain('aif_17')
      }else{
        expect(detail?.verified).not.toBe(true)
        if(mode==='wrong'||mode==='stale'||mode==='quarantine')expect(calls).not.toContain(`GET ${item}/download`)
        if(mode==='scope'||mode==='tenant'||mode.startsWith('late')&&mode!=='late-read'){
          expect(calls).toEqual([`POST ${base}`])
          expect(detail?.fileId).toBeUndefined()
          expect(detail?.text??'').not.toContain('aif_17')
          if(['late-tenant','late-revision','tenant','scope'].includes(mode)){
            expect(detail?.canCheck).not.toBe(true)
            await state.recheckPlanningFile()
            expect(calls).toEqual([`POST ${base}`])
          }
          if(mode==='late-denied')expect(detail?.pending).not.toBe(true)
        }
        if(mode==='empty-id')expect(calls).toEqual([])
        if(mode==='denied')expect(detail?.text).toContain('无权登记')
        if(mode==='changed')expect(calls).toEqual([`POST ${base}`])
        if(['content','unknown','bad-ack','late','late-read','late-closed','late-bytes'].includes(mode)){
          expect(detail?.pending).toBe(true)
          const knownReceipt=mode==='content'||mode.startsWith('late')
          expect(detail?.canCheck).toBe(knownReceipt)
          damaged=mode==='late-bytes'
          await state.handleProjectPlanningDocumentFileSelected(file)
          await state.recheckPlanningFile()
          expect(calls.filter(call=>call.startsWith('POST'))).toHaveLength(1)
          if(mode==='late-bytes'){
            expect(state.planningFileReview.value?.verified).toBe(false)
            damaged=false
            await state.recheckPlanningFile()
          }
          expect(state.planningFileReview.value?.verified).toBe(knownReceipt)
          if(knownReceipt){
            expect(calls.slice(-3)).toEqual([`GET ${item}`,`GET ${item}/download`,`GET ${item}`])
            expect(calls.filter(call=>call.startsWith('POST'))).toHaveLength(1)
            expect(state.planningFileReview.value?.fileId).toBe('aif_17')
          }
          if(mode==='bad-ack'||mode==='unknown')expect(calls).toHaveLength(1)
        }
      }
      expect(state.projectPlanningAttachmentRef.value).toBe('keep.docx')
      expect(project.readProjectPlanningInput().planningAttachmentRef).toBe('keep.docx')
      expect(fixture.save).not.toHaveBeenCalled()
    }finally{scope.stop()}
  })

  it('用工作台实际取得的登记键在两个新工作区重查，拒绝同名替换及撤权，不重传或新增引用',async()=>{
    const projectId='APP-A'
    let id:string|undefined
    let mode='register'
    const calls:string[]=[]
    const file=new File(['a'],'同名.docx')
    Object.defineProperty(file,'arrayBuffer',{value:async()=>new Uint8Array([97]).buffer})
    const record={fileId:'aif_888',originalName:file.name,sizeBytes:1,status:'READY',statusVersion:31}
    httpFns.request.mockImplementation(async config=>{
      config.onTransportAttempt(true)
      calls.push(config.method)
      if(config.method==='POST'){
        expect(mode).toBe('register')
        return {Code:200,Result:record}
      }
      expect(config.url).toMatch(/^\/api\/ai\/v1\/files\/aif_888(?:\/download)?$/)
      if(mode==='revoked')return {Code:403,Message:'拒绝读取'}
      return config.url.endsWith('/download') ? new Uint8Array([mode==='other'?98:97]) : {Code:200,Result:record}
    })
    for(mode of ['register','first','second','other','revoked']){
      const fixture=createBlueprintRuntimeDataSet(projectId,blueprintRoot([],projectId))
      mockBlueprintScenarioFixture(fixture.dataSet)
      const scope=effectScope(), state=scope.run(()=>useDevState())!
      try{
        await state.openEditingProject({projectId},{force:true})
        state.openProjectPlanningDocumentImportDialog()
        expect(state.planningFileReview.value).toBeUndefined()
        await state.handleProjectPlanningDocumentFileSelected(file,id)
        const result=state.planningFileReview.value
        if(mode==='register')id=result?.fileId
        expect(id).toBe('aif_888')
        if(mode==='revoked'||mode==='other'){
          expect(result?.verified).toBe(false)
          expect(result?.fileId).toBeUndefined()
          expect(result?.text).toContain(mode==='other'?'字节不一致':'拒绝读取')
        }else expect(result).toMatchObject({fileId:id,verified:true,pending:false})
        expect(state.projectPlanningAttachmentRef.value).toBe('')
        expect(fixture.save).not.toHaveBeenCalled()
      }finally{scope.stop()}
    }
    expect(calls[0]).toBe('POST')
    expect(calls.filter(method=>method==='POST')).toHaveLength(1)
    expect(calls.filter(method=>method==='GET')).toHaveLength(12)
  })

  it.each(['existing','register'])('核对成功后仅按原键重查，撤权和处理版本回退撤下原确认 %s',async mode=>{
    const projectId='APP-A'
    const fixture=createBlueprintRuntimeDataSet(projectId,blueprintRoot([],projectId))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(), state=scope.run(()=>useDevState())!
    const file=new File(['a'],'原件.docx')
    const bytes=vi.fn(async()=>Uint8Array.of(97).buffer)
    Object.defineProperty(file,'arrayBuffer',{value:bytes})
    const asset={fileId:'aif_35',originalName:file.name,sizeBytes:1,status:'READY',statusVersion:4}
    const calls:string[]=[]
    let revoked=false
    httpFns.request.mockImplementation(async config=>{
      config.onTransportAttempt(true)
      calls.push(config.method)
      if(config.method==='POST')return {Code:200,Result:{...asset,statusVersion:1,status:'UPLOADED'}}
      expect(config.url).toMatch(/^\/api\/ai\/v1\/files\/aif_35(?:\/download)?$/)
      if(revoked)return {Code:403,Message:'无权读取'}
      return config.url.endsWith('/download')?Uint8Array.of(97):{Code:200,Result:asset}
    })
    try{
      await state.openEditingProject({projectId},{force:true})
      state.openProjectPlanningDocumentImportDialog()
      await state.handleProjectPlanningDocumentFileSelected(file,mode==='existing'?asset.fileId:undefined)
      expect(state.planningFileReview.value).toMatchObject({verified:true,canCheck:true,fileId:asset.fileId})
      asset.statusVersion=3
      await state.recheckPlanningFile()
      expect(state.planningFileReview.value).toMatchObject({verified:false,canCheck:true})
      expect(state.planningFileReview.value?.fileId).toBeUndefined()
      expect(state.planningFileReview.value?.text).toContain('版本')
      revoked=true
      await state.recheckPlanningFile()
      expect(state.planningFileReview.value?.text).toContain('无权读取')
      revoked=false
      asset.statusVersion=5
      const pending=state.recheckPlanningFile()
      expect(state.planningFileReview.value?.verified).toBe(false)
      await pending
      expect(state.planningFileReview.value?.text).toContain('处理版本 5')
      expect(state.planningFileReview.value?.verified).toBe(true)
      const beforeEdit=calls.length
      const previous=state.planningFileReview.value
      getAppProjectBlueprintWorkspace({projectId}).project.replaceProjectInfo({description:'新修订'})
      // 同一窗口不点“只核原件”就必须失效，已渲染按钮也无法取得旧 ID。
      expect(state.planningFileReview.value).not.toBe(previous)
      expect(state.planningFileReview.value?.verified).not.toBe(true)
      expect(state.planningFileReview.value?.fileId).toBeUndefined()
      expect(state.planningFeedback.value?.requiresReopen).toBe(true)
      expect(calls).toHaveLength(beforeEdit)
      await state.recheckPlanningFile()
      expect(state.planningFileReview.value).toBeUndefined()
      expect(state.planningFeedback.value?.requiresReopen).toBe(true)
      state.closeProjectPlanningDocumentImportDialog()
      state.openProjectPlanningDocumentImportDialog()
      expect(state.planningFileReview.value).toBeUndefined()
      await state.recheckPlanningFile()
      expect(bytes).toHaveBeenCalledOnce()
      expect(calls.filter(call=>call==='POST')).toHaveLength(mode==='existing'?0:1)
      expect(calls.filter(call=>call==='GET')).toHaveLength(8)
      expect(fixture.save).not.toHaveBeenCalled()
    }finally{scope.stop()}
  })

  it('原策划窗口可指定没有说明的节点，重开后不能沿用旧选区或回退提交全树', async () => {
    const projectId='APP-A'
    const fixture=createBlueprintRuntimeDataSet(projectId,blueprintRoot([
      node('one','同名','cfg:one',projectId,'按原件派单'),node('two','同名','cfg:two',projectId,''),
    ],projectId))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(), state=scope.run(()=>useDevState())!
    const runner=vi.spyOn(planningRunner,'runProjectPlanningAiSession').mockRejectedValue(Error('本次未采纳'))
    login.userId='U'
    try {
      await state.openEditingProject({projectId},{force:true})
      getAppProjectBlueprintWorkspace({projectId}).project.replaceProjectInfo({description:'工单'})
      state.openProjectPlanningDocumentImportDialog()
      expect(state.planningNodes.value.map(item=>item.nodeId)).toEqual(['one'])
      expect(state.planningTargets.value.map(item=>item.nodeId).sort()).toEqual(['one','two'])
      await state.runProjectPlanningDocumentImportAi(['two'])
      const review=runner.mock.calls[0]?.[0].dialog?.review
      expect(review?.scopeNodeIds).toEqual(['two'])
      expect(review?.nodes.map(item=>item.nodeId)).toEqual(['two'])
      state.closeProjectPlanningDocumentImportDialog()
      state.openProjectPlanningDocumentImportDialog()
      await state.runProjectPlanningDocumentImportAi([])
      expect(state.planningFeedback.value?.requiresReopen).toBe(true)
      expect(runner).toHaveBeenCalledOnce()
      expect(fixture.save).not.toHaveBeenCalled()
    } finally {runner.mockRestore();login.userId='';scope.stop()}
  })

  it('项目需求不变时，新出现的节点材料也须重开确认，不能直接交给 Agent',async()=>{
    const projectId='APP-A'
    const fixture=createBlueprintRuntimeDataSet(projectId,blueprintRoot([node('one','同名','cfg:one',projectId,'按原件派单')],projectId))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(), state=scope.run(()=>useDevState())!
    login.userId='U'
    try{
      await state.openEditingProject({projectId},{force:true})
      const project=getAppProjectBlueprintWorkspace({projectId}).project
      project.replaceProjectInfo({description:'工单'})
      state.openProjectPlanningDocumentImportDialog()
      expect(state.planningNodes.value.map(item=>item.nodeId)).toEqual(['one'])
      fixture.attachNode(node('two','同名','cfg:two',projectId,'新增收件人'))
      await state.runProjectPlanningDocumentImportAi()
      expect(state.planningFeedback.value?.text).toContain('重新确认')
      expect(state.planningFeedback.value?.requiresReopen).toBe(true)
      expect(state.aiToolApprovalPending.value).toHaveLength(0)
      expect(fixture.save).not.toHaveBeenCalled()
      state.closeProjectPlanningDocumentImportDialog()
      state.openProjectPlanningDocumentImportDialog()
      expect(state.planningNodes.value.map(item=>item.requirement).sort()).toEqual(['按原件派单','新增收件人'].sort())
    }finally{login.userId='';scope.stop()}
  })

  it.each([true, false])('reopens the approved node by original identity after recovery (accepted %s)', async accepted => {
    const projectId = 'APP-A'
    const manual = node('manual', '工单', 'cfg:manual', projectId, '人工版本')
    const fixture = createBlueprintRuntimeDataSet(projectId, blueprintRoot([manual], projectId), {childAllowed:true, addAllowed:true}, true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const first = effectScope(), state = first.run(() => useDevState())!
    const candidate = {...node('generated', '工单', 'cfg:generated', projectId, '候选版本'), navigation: {
      title:'工单', target:'cfg:generated', order:1, publishInMenu:false, showChildren:false, beginGroup:false,
    }}
    try {
      await state.openEditingProject({projectId}, {force:true})
      const owner = await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      const review = vi.fn(async ({commands}: Pick<ProjectBlueprintReplacementPlan,'commands'>) => ({
      decisions:commands.map(command => ({command, decision:accepted ? 'accept' as const : 'reject' as const})),
    }))
      const editor = getAppProjectBlueprintWorkspace({projectId})
      const facade = resolveProjectPlanningDomainRoot({
        getProjectPlanningEditor: () => editor, blueprintDataView: owner, reviewBlueprintChanges: review,
      }, {moduleInstanceId:projectId})
      const request = facade.replaceBlueprintChildren({children:[...owner.treeProjection().children, candidate]})
      await expect(request).rejects.toThrow(accepted ? '回执未知' : '未采纳')
      expect(review).toHaveBeenCalledWith(expect.objectContaining({projectId, commands:[
        expect.objectContaining({kind:'create', nodeId:'generated', parentNodeId:'APP-A_root', fields:expect.objectContaining({memo:'候选版本'})}),
      ]}))
      expect(state.hasUnconfirmedBlueprintWrite()).toBe(accepted)
      await state.verifyUnconfirmedBlueprintWrites()
      expect(state.hasUnconfirmedBlueprintWrite()).toBe(false)
      expect(fixture.save).toHaveBeenCalledTimes(accepted ? 2 : 0)
      expect(fixture.readWriteCount()).toBe(accepted ? 1 : 0)
      if (accepted) {
        const original = fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added
        expect(original).toMatchObject([{rowid:'generated', FunOrderValue:'1', IsShowAtNav:'0', BeginGroup:'0'}])
        expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.added).toEqual(original)
      }
    } finally { first.stop() }

    const reopened = createBlueprintRuntimeDataSet(projectId, undefined, {initialRows:fixture.snapshotRows()})
    mockBlueprintScenarioFixture(reopened.dataSet)
    const second = effectScope(), next = second.run(() => useDevState())!
    try {
      await next.openEditingProject({projectId}, {force:true})
      const owner = await next.loadBlueprintWorkspaceDataView()
      expect(owner.dataSet).toBe(reopened.dataSet)
      expect(reopened.readQueryCount()).toBeGreaterThan(0)
      const children = owner.treeProjection().children
      expect(children.find(item => item.nodeId === 'manual')?.capability.description).toBe('人工版本')
      const adopted = children.filter(item => item.nodeId === 'generated')
      expect(adopted).toHaveLength(accepted ? 1 : 0)
      if (accepted) expect(adopted[0]).toMatchObject({
        projectId, parentNodeId:'APP-A_root', capability:{description:'候选版本'}, navigation:{target:'cfg:generated'},
      })
      expect(next.planningFeedback.value).toBeUndefined()
      expect(reopened.save).not.toHaveBeenCalled()
    } finally { second.stop() }
  })

  it.each(['confirmed', 'remaining', 'files', 'failed', 'refresh', 'released', 'releasedFailure'])('reports only the original workspace recovery result (%s)', async mode => {
    const fixture = createBlueprintRuntimeDataSet('APP-A', blueprintRoot([], 'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    const files = vi.spyOn(pageFiles, 'hasUnconfirmedPageFileViews')
    try {
      await state.openEditingProject({projectId:'APP-A'})
      const owner = await state.loadBlueprintWorkspaceDataView()
      const pending = vi.spyOn(owner, 'hasPendingBlueprintCommand', 'get').mockReturnValue(true)
      if (mode === 'files') files.mockReturnValue(true)
      const save = vi.spyOn(owner, 'save').mockImplementation(async () => {
        await Promise.resolve()
        if (mode === 'released' || mode === 'releasedFailure') scope.stop()
        if (mode === 'failed' || mode === 'releasedFailure') throw Error('回读未确认')
        pending.mockReturnValue(mode === 'remaining')
        if (mode === 'refresh') vi.spyOn(owner, 'treeProjection').mockImplementationOnce(() => { throw Error('投影失败') })
      })
      const verify = state.verifyUnconfirmedBlueprintWrites()
      await state.verifyUnconfirmedBlueprintWrites()
      await verify
      expect(save).toHaveBeenCalledOnce()
      expect(state.allSaving.value).toBe(false)
      expect(fixture.save).not.toHaveBeenCalled()
      const status = state.statusMessages.value[0]
      if (mode.startsWith('released')) {
        expect(state.statusMessages.value.some(item => item.text.includes('原提交'))).toBe(false)
      } else if (mode === 'remaining' || mode === 'files') {
        expect(status?.type).toBe('warning')
        expect(status?.text).toContain('仍有待核验')
        expect(state.hasUnconfirmedBlueprintWrite()).toBe(true)
      } else if (mode === 'refresh') {
        expect(status?.type).toBe('warning')
        expect(status?.text).toContain('原提交已确认')
        expect(status?.text).toContain('刷新')
      } else if (mode === 'failed') {
        expect(status?.text).toContain('原提交仍待核验')
      } else expect(status?.text).toContain('原提交已确认')
    } finally { files.mockRestore(); scope.stop() }
  })

  it.each(['match','changed','hidden','chain','later','arguments','prepared','offline','offline-hidden','offline-expired'])('重开原项目从独立视图核候选，不把消息当成蓝图保存 %s',async mode=>{
    clearToolRecovery()
    const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([
      node('A','甲','','APP-A','说明甲'),node('B','乙','','APP-A',mode==='changed'?'另一次编辑':'说明乙'),
    ],'APP-A'),mode==='hidden'||mode==='offline-hidden'?{hiddenFields:['memo']}:{})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope()
    try{
      login.userId='U';login.applicationId='host';login.enterpriseId='tenant'
      const review=await prepareAiToolReceipt({conversationUserId:'OWNER',agentId:'agent',scenarioId:fixture.dataSet.scenarioId!,
        prompt:'秘密材料',sessionId:'S1',toolResults:[{toolCallId:'C',toolName:'apply',arguments:'原参数',result:mode==='prepared'?null:'回传正文'}]})
      const blueprint=await blueprintObservation.prepare({projectId:'APP-A',callId:'C',candidateId:'candidate',
        commands:['B','A'].map(nodeId=>({nodeId,kind:'update',parentNodeId:'APP-A_root',fields:{memo:nodeId==='A'?'说明甲':'说明乙'}}))})
      const original=beginToolRecovery({userId:'U',applicationId:'host',enterpriseId:'tenant',projectId:'APP-A',
        requestId:'dispatch-id',acceptedTurnId:'T',pendingTurnId:'T_1',review,blueprint})
      original.release()
      const state=scope.run(()=>useDevState())!
      await state.openEditingProject({projectId:'APP-A'})
      const owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      owner.view.updateEditingValue('A','name','当前未提交编辑')
      state.openProjectPlanningDocumentImportDialog()
      const request=state.planningToolChecks.value[0]!
      const messages=[
        {role:'user',content:'秘密材料'},
        {role:'assistant',toolCalls:JSON.stringify([{type:'function',id:'C',function:{name:'apply',arguments:mode==='arguments'?'其他参数':'原参数'}}])},
        {role:'tool',toolCallId:'C',content:'回传正文'},
        ...(['chain','later'].includes(mode)?[{role:'assistant',toolCalls:JSON.stringify([{type:'function',id:'D',function:{name:'apply',arguments:'新参数'}}])}]:[]),
        ...(mode==='later'?[{role:'tool',toolCallId:'D',content:'后续工具正文'}]:[]),
        {role:'assistant',content:'私有答复'},
      ].map((m,i)=>({...m,seq:i+1,id:i+1,conversationId:'S1'}))
      const head={id:'S1',agent_id:'agent',user_id:'OWNER',message_count:messages.length,status:1}
      if(mode.startsWith('offline'))httpFns.request.mockImplementationOnce(async()=>{
        if(mode==='offline-expired')httpFns.scopeToken='relogin'
        throw Error('私有答复')
      })
      else httpFns.request.mockResolvedValueOnce({Code:200,Result:head}).mockResolvedValueOnce(JSON.stringify({Code:200,Result:messages}))
        .mockResolvedValueOnce({Code:200,Result:head})
      await request.check()
      const detail=state.planningToolChecks.value[0]!.detail
      if(mode==='offline-expired'){
        expect(detail).not.toMatch(/现值相符|原批保存回执|私有答复/)
        expect(fixture.readWriteCount()).toBe(0)
        return
      }
      if(mode.startsWith('offline')){
        expect(detail).toContain('会话消息未核实')
        expect(detail).not.toContain('消息已记录')
        expect(httpFns.request).toHaveBeenCalledTimes(1)
        httpFns.request.mockResolvedValueOnce({Code:200,Result:head}).mockResolvedValueOnce(JSON.stringify({Code:200,Result:messages}))
          .mockResolvedValueOnce({Code:200,Result:head})
        await request.check()
        expect(state.planningToolChecks.value[0]!.detail).toMatch(/消息已记录.*原批保存回执待核/)
        expect(httpFns.request).toHaveBeenCalledTimes(4)
      }
      expect(detail).toContain(mode==='hidden'||mode==='offline-hidden'?'B 不可读取，A 不可读取':mode==='changed'?'B 字段不符，A 现值相符':'B 现值相符，A 现值相符')
      if(mode==='arguments')expect(detail).toContain('冲突')
      if(mode==='prepared')expect(detail).toContain('未确认')
      if(mode==='later')expect(detail).toContain('连续工具组后已有答复')
      expect(detail).not.toMatch(/说明甲|说明乙|当前未提交|另一次编辑|秘密材料|回传正文|原参数|私有答复|保存成功/)
      expect(owner.view.getEditingRow('A')?.['name']).toBe('当前未提交编辑')
      expect(fixture.readWriteCount()).toBe(0)
      expect(httpFns.request.mock.calls.every(([request])=>request.method==='GET')).toBe(true)
      state.closeProjectPlanningDocumentImportDialog()
      state.openProjectPlanningDocumentImportDialog()
      expect(state.planningToolChecks.value).toHaveLength(1)
      expect(detail).toContain('原批保存回执待核')
    }finally{login.userId='';scope.stop();clearToolRecovery()}
  })

  it.each(['fresh','user','tenant','app','project','conflict','corrupt','late','scope','sibling','detached','mixed-null','mixed-duplicate','mixed-both','mixed-bad'])(
    '刷新后新工作区独立恢复本人同应用原项目工具消息 %s',async mode=>{
      const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([], 'APP-A'))
      mockBlueprintScenarioFixture(fixture.dataSet)
      const scope=effectScope()
      clearToolRecovery()
      const review=await prepareAiToolReceipt({conversationUserId:'OWNER',agentId:'agent',scenarioId:mode==='scope'?'other':fixture.dataSet.scenarioId!,
        prompt:'私有策划内容',sessionId:'S1',toolResults:[{toolCallId:'C',toolName:'apply',arguments:'参数',result:'处理正文'}]})
      const origin={userId:'U',applicationId:'host',enterpriseId:'tenant',projectId:'APP-A',requestId:'dispatch-id',
        acceptedTurnId:'T',pendingTurnId:'T_1',review}
      const saved=beginToolRecovery(origin)
      saved.release()
      const other=beginToolRecovery({...origin,requestId:'sibling',projectId:mode==='sibling'?'APP-A':'APP-B',pendingTurnId:'T_2'})
      other.release()
      const extra:Array<string|null>=[]
      if(mode==='mixed-null'||mode==='mixed-both')extra.push(null)
      if(mode==='mixed-duplicate'||mode==='mixed-both')extra.push(saved.raw)
      if(mode==='mixed-bad'||mode==='mixed-both')extra.push('bad')
      const storageKey='spark_planning_tool_checks'
      const mixed=JSON.stringify([saved.raw,other.raw,...extra])
      if(extra.length)window.sessionStorage.setItem(storageKey,mixed)
      if(mode==='corrupt') window.sessionStorage.setItem('spark_planning_tool_checks','["bad"]')
      login.userId=mode==='user'?'someone':'U'
      login.applicationId=mode==='app'?'other':'host'
      login.enterpriseId=mode==='tenant'?'other':'tenant'
      if(mode==='project')saved.finish()
      try{
        const state=scope.run(()=>useDevState())!
        await state.openEditingProject({projectId:'APP-A'})
        await state.loadBlueprintWorkspaceDataView()
        state.openProjectPlanningDocumentImportDialog()
        expect(httpFns.request).not.toHaveBeenCalled()
        if(['user','tenant','app','project','corrupt'].includes(mode)){
          expect(state.planningToolChecks.value).toEqual([])
          return
        }
        const checks=state.planningToolChecks.value
        expect(checks).toHaveLength(mode==='sibling'?2:1)
        if(extra.length)expect(window.sessionStorage.getItem(storageKey)).toBe(mixed)
        expect(checks[0]!.source).toMatch(/dispatch-id.*S1.*T_1/)
        const head={id:'S1',agent_id:'agent',user_id:'OWNER',message_count:mode==='detached'?5:4,status:1}
        const messages=[{role:'user',content:'私有策划内容'},
          ...(mode==='detached'?[{role:'assistant',toolCalls:JSON.stringify([{type:'function',id:'prev',function:{name:'other',arguments:'{}'}}])}]:[]),
          {role:'assistant',toolCalls:JSON.stringify([{type:'function',id:'C',function:{name:'apply',arguments:'参数'}}])},
          {role:'tool',toolCallId:'C',content:mode==='conflict'?'不一致':'处理正文'},
          {role:'assistant',content:'回复正文'}].map((m,i)=>({...m,seq:i+1,id:i+1,conversationId:'S1'}))
        httpFns.request.mockResolvedValueOnce({Code:200,Result:head}).mockImplementationOnce(async()=>{
          if(mode==='late')httpFns.scopeToken='relogin'
          return JSON.stringify({Code:200,Result:messages})
        }).mockResolvedValueOnce({Code:200,Result:head})
        await checks[0]!.check()
        const detail=state.planningToolChecks.value[0]!.detail
        expect(detail).not.toMatch(/私有策划内容|处理正文|回复正文/)
        if(mode==='scope')expect(httpFns.request).not.toHaveBeenCalled()
        if(mode==='late'||mode==='scope')expect(detail).toContain('未能核实')
        else if(mode==='conflict')expect(detail).toContain('冲突')
        else if(mode==='detached'){
          expect(detail).toContain('消息已记录')
          expect(detail).toContain('与原需求之间的工具记录不连续')
          expect(detail).not.toContain('已查到后续答复')
        }
        else expect(detail).toMatch(/消息已记录.*后续答复/)
        expect(httpFns.request.mock.calls.every(([request])=>request.method==='GET')).toBe(true)
        expect(fixture.save).not.toHaveBeenCalled()
        state.closeProjectPlanningDocumentImportDialog()
        state.openProjectPlanningDocumentImportDialog()
        expect(state.planningToolChecks.value).toHaveLength(['conflict','late','scope','sibling','detached'].includes(mode)?1:0)
        if(mode==='sibling')expect(state.planningToolChecks.value[0]?.source).toContain('sibling')
        expect(window.sessionStorage.getItem(storageKey)).toContain('sibling')
        if(extra.length){
          expect(httpFns.request).toHaveBeenCalledTimes(3)
          const retained=JSON.stringify([other.raw,...extra.filter(item=>item!==saved.raw)])
          expect(window.sessionStorage.getItem(storageKey)).toBe(retained)
        }
      } finally {
        login.userId=''
        scope.stop()
        clearToolRecovery()
      }
    })

  it.each(['late','remount','otherProject','expired','staleRead','closed','rejected'])('策划回传跟随本人原项目，释放原页面再独立核对 %s',async mode=>{
    const original=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([], 'APP-A'))
    const target=mode==='otherProject'?'APP-B':'APP-A'
    const reopened=createBlueprintRuntimeDataSet(target,blueprintRoot([],target))
    mockBlueprintScenarioFixture(original.dataSet,()=>reopened.dataSet)
    let available=true
    let notify:NonNullable<Parameters<typeof planningRunner.runProjectPlanningAiSession>[0]['events']>['onToolReceiptMissing']
    const inspect=vi.fn(async()=>{
      if(mode==='staleRead')available=false
      if(mode==='rejected')return {origin:'initial' as const,items:[{toolCallId:'C',toolName:'apply',status:'recorded' as const}],
        next:'reply' as const,replyObserved:true,blueprintReceipt:'not-applied' as const,rejectedNodeIds:['B','A']}
      return {origin:'initial' as const,items:[{toolCallId:'C',toolName:'apply',status:'recorded' as const}],next:'reply' as const,replyObserved:true}
    })
    const deliver=()=>notify?.({sessionId:'service',acceptedTurnId:'accepted',pendingTurnId:'accepted_1',
      requestId:'original-request',projectId:'APP-A',refreshable:true,available:()=>available,inspect})
    const runner=vi.spyOn(planningRunner,'runProjectPlanningAiSession').mockImplementation(async command=>{
      notify=command.events?.onToolReceiptMissing
      if(mode!=='late')deliver()
      throw Error('连接中断')
    })
    const first=effectScope(), second=effectScope()
    try{
      const state=first.run(()=>useDevState())!
      await state.openEditingProject({projectId:'APP-A'})
      await state.loadBlueprintWorkspaceDataView()
      getAppProjectBlueprintWorkspace({projectId:'APP-A'}).project.replaceProjectInfo({description:'原策划'})
      state.openProjectPlanningDocumentImportDialog()
      await state.runProjectPlanningDocumentImportAi()
      const old=state.planningToolChecks.value[0]
      first.stop()
      await old?.check()
      expect(inspect).not.toHaveBeenCalled()
      if(mode==='expired')available=false
      const next=second.run(()=>useDevState())!
      await next.openEditingProject({projectId:target})
      const owner=await next.loadBlueprintWorkspaceDataView()
      expect(owner.dataSet).toBe(reopened.dataSet)
      next.openProjectPlanningDocumentImportDialog()
      if(mode==='late')deliver()
      if(mode==='otherProject'||mode==='expired'){
        expect(next.planningToolChecks.value).toEqual([])
        return
      }
      const check=next.planningToolChecks.value[0]
      if(!check)throw Error('独立工作区缺少原工具核验')
      expect(check.source).toContain('original-request')
      if(mode==='closed')next.closeProjectPlanningDocumentImportDialog()
      await Promise.all([check.check(),check.check()])
      if(mode==='closed'){
        expect(inspect).not.toHaveBeenCalled()
        return
      }
      expect(inspect).toHaveBeenCalledOnce()
      expect(inspect).toHaveBeenCalledWith(expect.objectContaining({scenarioId:reopened.dataSet.scenarioId}))
      const detail=next.planningToolChecks.value[0]?.detail ?? ''
      if(mode==='staleRead')expect(detail).not.toMatch(/消息已记录|后续答复/)
      else{
        expect(detail).toMatch(/消息已记录.*后续答复/)
        if(mode==='rejected'){
          expect(detail).toMatch(/原批明确未应用（B、A）.*重新审查/)
          expect(detail).not.toMatch(/保存回执待核|现值相符|保存成功/)
        }
        next.closeProjectPlanningDocumentImportDialog()
        next.openProjectPlanningDocumentImportDialog()
        expect(next.planningToolChecks.value).toEqual([])
      }
      expect(runner).toHaveBeenCalledOnce()
      expect(reopened.save).not.toHaveBeenCalled()
    }finally{runner.mockRestore();first.stop();second.stop()}
  })

  it.each(['otherPending', 'originalPending', 'lostReceipt', 'pending', 'saving', 'savedError', 'plainError'])('guards planning recovery on %s', async mode => {
    const fixture = createBlueprintRuntimeDataSet('APP-A', blueprintRoot([], 'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    const inspect=vi.fn(async()=>({origin:'initial' as const,next:'unknown' as const,replyObserved:false,items:[
      {toolCallId:'C',toolName:'apply',status:'recorded' as const},
      {toolCallId:'D',toolName:'review',status:'unconfirmed' as const},
    ]}))
    const runner = vi.spyOn(planningRunner, 'runProjectPlanningAiSession').mockImplementation(async command => {
      if(mode==='savedError')command.events?.onToolReceiptMissing?.({
        sessionId:'service-session',acceptedTurnId:'accepted',pendingTurnId:'accepted_2',inspect,
        requestId:'run-A',projectId:'APP-A',refreshable:true,available:()=>true,
      })
      if (mode === 'plainError') throw new Error('已确认保存')
      throw createAiDeliveryFailureError('后续处理失败', {
        toolCall: {turnId:'planning-turn', round:1, toolName:'model_script', callId:'apply-plan',
          serviceTurn:{sessionId:'service-session', acceptedTurnId:'accepted', pendingTurnId:'accepted_2'}},
        requestId: 'run-A', candidateId: 'plan-A', mode:'manual', status:'failed', artifacts:[{kind:'project-blueprint', name:'project-blueprint', status:'saved'}],
      })
    })
    try {
      await state.openEditingProject({projectId:'APP-A'})
      const owner = await state.loadBlueprintWorkspaceDataView()
      getAppProjectBlueprintWorkspace({projectId:'APP-A'}).project.replaceProjectInfo({description:'工单要求'})
      const load = vi.spyOn(owner, 'loadProjectTree')
      const pending = vi.spyOn(owner, 'hasPendingBlueprintCommand', 'get').mockReturnValue(mode === 'pending')
      if (mode === 'otherPending' || mode === 'originalPending') runner.mockImplementationOnce(async () => {
        pending.mockReturnValue(mode === 'otherPending')
        throw createAiDeliveryFailureError('中断', {
          requestId: 'run-C', candidateId: 'plan-C', mode: 'manual', status: 'failed',
          blueprintPending: mode === 'originalPending', artifacts: [{kind:'project-blueprint', name:'project-blueprint', status:'dirty'}],
        })
      })
      if (mode === 'lostReceipt') runner.mockImplementationOnce(async () => {
        pending.mockReturnValue(true)
        throw createAiDeliveryFailureError('回执未知', { requestId: 'run-B', candidateId: 'plan-B', mode: 'manual', status: 'failed', artifacts: [] })
      })
      state.allSaving.value = mode === 'saving'
      state.openProjectPlanningDocumentImportDialog()
      await state.runProjectPlanningDocumentImportAi()
      if (mode === 'otherPending' || mode === 'originalPending') {
        const message = state.planningFeedback.value?.text
        expect(message).toContain('请求 run-C · 候选 plan-C')
        expect(message).toContain(mode === 'originalPending' ? '原提交仍待核验' : '工作区另有待核验')
        expect(message).toContain('勿重复提交')
        expect(runner).toHaveBeenCalledOnce()
        expect(fixture.save).not.toHaveBeenCalled()
        return
      }
      if (mode === 'lostReceipt') {
        expect(state.planningFeedback.value?.text).toContain('回执未知')
        expect(state.planningFeedback.value?.text).toContain('请求 run-B · 候选 plan-B')
        expect(state.planningFeedback.value?.text).toContain('勿重复提交')
        state.closeProjectPlanningDocumentImportDialog()
        state.openProjectPlanningDocumentImportDialog()
        await state.runProjectPlanningDocumentImportAi()
        expect(state.planningFeedback.value?.text).toContain('核验')
        expect(runner).toHaveBeenCalledOnce()
        expect(load).toHaveBeenCalledOnce()
        expect(fixture.save).not.toHaveBeenCalled()
        return
      }
      if (mode === 'pending' || mode === 'saving') {
        expect(load).not.toHaveBeenCalled()
        expect(runner).not.toHaveBeenCalled()
        expect(state.planningFeedback.value?.text).toContain(mode === 'pending' ? '核验' : '保存')
        state.closeProjectPlanningDocumentImportDialog()
        state.openProjectPlanningDocumentImportDialog()
        pending.mockReturnValue(false)
        state.allSaving.value = false
        await state.runProjectPlanningDocumentImportAi()
      }
      expect(runner).toHaveBeenCalledOnce()
      expect(state.planningFeedback.value?.type).toBe(mode === 'plainError' ? 'error' : 'warning')
      if (mode !== 'plainError') {
        expect(state.planningFeedback.value?.text).toContain('蓝图已确认保存')
        expect(state.planningFeedback.value?.text).toContain('apply-plan')
        expect(state.planningFeedback.value?.text).toContain('受理轮次 accepted · 工具轮次 accepted_2')
        expect(state.planningFeedback.value?.text).toContain('请求 run-A · 候选 plan-A')
        expect(state.planningFeedback.value?.text).toContain('APP-A')
        expect(state.planningFeedback.value?.text).toContain('勿重复提交')
        if(mode==='savedError'){
          state.closeProjectPlanningDocumentImportDialog()
          state.openProjectPlanningDocumentImportDialog()
          const item=state.planningToolChecks.value[0]
          if(!item)throw Error('原工作区重开后未找到回传核验入口')
          await Promise.all([item.check(),item.check()])
          expect(inspect).toHaveBeenCalledOnce()
          expect(state.planningToolChecks.value[0]?.detail).toMatch(/apply.*C.*已记录.*review.*D.*未确认/)
          expect(runner).toHaveBeenCalledOnce()
          scope.stop()
          await item.check()
          expect(inspect).toHaveBeenCalledOnce()
        }
      }
      expect(state.projectPlanningDocumentImportDialogVisible.value).toBe(true)
      expect(fixture.save).not.toHaveBeenCalled()
    } finally { runner.mockRestore(); scope.stop() }
  })

  it.each(['submit','revise','abort','cancel','reopen','rejectAll'])('工作台逐项核对后仅提交最终确认范围 %s', async mode => {
    const projectId = 'APP-A'
    const fixture = createBlueprintRuntimeDataSet(projectId, blueprintRoot([
      node('A','工单','',projectId,'原甲'), node('B','工单','',projectId,'原乙'),
    ],projectId))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    const runner = vi.spyOn(planningRunner,'runProjectPlanningAiSession').mockImplementation(async command => {
      const owner = command.blueprintDataView
      if (!owner || !command.reviewBlueprintChanges) throw Error('工作台没有审查入口')
      const review = command.reviewBlueprintChanges
      const planningInput = buildProjectPlanningAgentInput(command.editor.project,command)
      const source = {directoryKey:'planning',workflowId:'plan',designId:'plan',designSchema:1,sha256:'original'}
      const facade = resolveProjectPlanningDomainRoot({
        blueprintDataView: owner, getProjectPlanningEditor: () => command.editor,
        reviewBlueprintChanges: change => review({...change,requestId:'R',candidateId:'C',planningInput,
          userMessage:'分别处理同名工单',definitionSource:source}),
      },{moduleInstanceId:projectId})
      const children = owner.treeProjection().children.map(item => ({
        ...item,capability:{...item.capability,description:item.nodeId === 'A' ? '候选甲' : '候选乙'},
      }))
      await facade.replaceBlueprintChildren({children})
      return {input:planningInput,requestId:'R',definitionSource:source,savedBlueprint:true,sawToolCall:true,blueprintDirty:false}
    })
    try {
      await state.openEditingProject({projectId},{force:true})
      getAppProjectBlueprintWorkspace({projectId}).project.replaceProjectInfo({description:'分别处理同名工单'})
      state.openProjectPlanningDocumentImportDialog()
      const run = state.runProjectPlanningDocumentImportAi()
      const next = async (step:string) => {
        await vi.waitFor(() => expect(state.aiToolApprovalPending.value[0]?.argsPreview).toContain(step))
        expect(fixture.save).not.toHaveBeenCalled()
        return state.aiToolApprovalPending.value[0]!
      }
      const first = await next('第 1/2 项')
      expect(first.argsPreview).toContain('候选甲')
      expect(first.argsPreview).not.toContain('候选乙')
      const draft = state.planningAdjustment.value
      expect(draft?.fields.map(item => item.field)).toEqual(['memo'])
      if (mode === 'revise' && draft) draft.fields[0]!.value = '人工修订甲'
      if (mode === 'rejectAll') state.rejectAiTool(first.id,'保留甲')
      else state.approveAiTool(first.id)
      const second = await next('第 2/2 项')
      expect(second.argsPreview).toContain('候选乙')
      expect(state.planningAdjustment.value?.nodeId).toBe('B')
      if (draft) draft.fields[0]!.value = '迟到文本'
      state.approveAiTool(first.id)
      expect(state.aiToolApprovalPending.value[0]?.id).toBe(second.id)
      if (mode === 'abort') state.abortAiTool(second.id,'撤回全部决定')
      else state.rejectAiTool(second.id,'保留乙')
      if (mode !== 'abort' && mode !== 'rejectAll') {
        const last = await next('最终确认')
        expect(last.argsPreview).toContain(mode === 'revise' ? '人工修订甲' : '候选甲')
        expect(state.planningAdjustment.value).toBeUndefined()
        expect(last.argsPreview).not.toContain('候选乙')
        if (mode === 'submit' || mode === 'revise') state.approveAiTool(last.id)
        else if (mode === 'cancel') state.rejectAiTool(last.id,'暂不提交')
        else {
          state.closeProjectPlanningDocumentImportDialog()
          state.openProjectPlanningDocumentImportDialog()
          state.approveAiTool(last.id)
        }
      }
      await run
      expect(state.aiToolApprovalPending.value).toHaveLength(0)
      expect(fixture.save).toHaveBeenCalledTimes(mode === 'submit' || mode === 'revise' ? 1 : 0)
      const rows = fixture.snapshotRows()
      expect(rows.find(item => item['rowid'] === 'A')?.['memo']).toBe(mode === 'revise' ? '人工修订甲' : mode === 'submit' ? '候选甲' : '原甲')
      expect(rows.find(item => item['rowid'] === 'B')?.['memo']).toBe('原乙')
    } finally { runner.mockRestore(); scope.stop() }
  })

  it.each(['attachmentBefore', 'attachmentSaved', 'attachmentPending', 'textOnly', 'acceptPlan', 'rejectPlan', 'requirementChanged', 'savedAfterChange', 'unsavedAfterChange', 'treeChanged', 'beforeStart', 'unbound', 'pageBusy', 'doubleClick', 'reopen', 'disposed', 'saved'])('keeps attachment planning tied to one dialog and receipt (%s)', async mode => {
    const fixture = createBlueprintRuntimeDataSet('APP-A', blueprintRoot([], 'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    let approvalStatus = ''
    let reviewPreview = ''
    const runner = vi.spyOn(planningRunner, 'runProjectPlanningAiSession').mockImplementation(async command => {
      if (mode === 'treeChanged') {
        command.editor.project.replaceProjectInfo({description: '同步后需求'})
        if (command.dialog?.isCurrent() !== false) throw new Error('未阻止过期请求')
        throw new Error('需求已变化，请重新确认')
      }
      if (mode === 'acceptPlan' || mode === 'rejectPlan') {
        const review = command.reviewBlueprintChanges?.({
          projectId: 'APP-A', rootNodeId: 'root',
          userMessage: '本次生成指令',
          toolCall: {turnId:'planning-turn', round:1, toolName:'model_script', callId:'replace-orders',
          serviceTurn:{sessionId:'service-session', acceptedTurnId:'accepted', pendingTurnId:'accepted_2'}},
          requestId: 'planning-request', candidateId: 'candidate-one',
          definitionSource: {directoryKey:'planning', workflowId:'plan', designId:'plan', designSchema:1, sha256:'planning-original'},
          planningInput: {projectScopeKey: 'APP-A', projectId: 'APP-A', requirement: '原始工单要求', planningAttachmentRef: 'original.docx',
            blueprintNodes: [{nodeId: 'orders', title: '工单', kind: 'page', requirement: '原节点需求', planningAttachmentRef: 'node.docx'}]},
          commands: [{ kind: 'update', nodeId: 'orders', parentNodeId: 'root', depth: 1, siblingIndex: 0,
            fields: { memo: `${'工单'.repeat(400)}最后一项要求` } }],
        })
        const request = state.aiToolApprovalPending.value[0]
        if (!request) throw new Error('未生成蓝图差异审批')
        reviewPreview = request.argsPreview
        if (mode === 'acceptPlan') state.approveAiTool(request.id)
        else state.rejectAiTool(request.id, '需求需要修改')
        const result = await review
        approvalStatus = result && result !== 'cancel' ? result.decisions[0]?.decision ?? '' : 'cancel'
      }
      const pending = mode === 'reopen' || mode === 'disposed' ? command.beforeFunctionCall?.({
        moduleId:'projectPlanning', moduleInstanceId:'original', instanceId:'original', toolName:'model_script', args:{},
      }) : undefined
      if (mode === 'disposed') scope.stop()
      if (mode === 'reopen') {
        state.closeProjectPlanningDocumentImportDialog()
        state.openProjectPlanningDocumentImportDialog()
      }
      if (pending) {
        for (const request of state.aiToolApprovalPending.value) state.approveAiTool(request.id)
        approvalStatus = (await pending).status
      }
      const input = buildProjectPlanningAgentInput(command.editor.project, command)
      if (mode === 'attachmentSaved' || mode === 'attachmentPending') {
        command.editor.project.replaceProjectInfo({ planningAttachmentRef: 'replacement.docx' })
      }
      if (mode === 'savedAfterChange' || mode === 'unsavedAfterChange') {
        command.editor.project.replaceProjectInfo({description: '保留最新分派规则'})
      }
      return {
        input, requestId: 'planning-request',
        definitionSource: {directoryKey:'planning', workflowId:'plan', designId:'plan', designSchema:1, sha256:'planning-original'},
        savedBlueprint: mode === 'attachmentSaved' || mode === 'saved' || mode === 'savedAfterChange' || mode === 'reopen' || mode === 'disposed', sawToolCall: false, blueprintDirty: false,
      }
    })
    try {
      await state.openEditingProject({ projectId: 'APP-A' })
      const project = getAppProjectBlueprintWorkspace({ projectId: 'APP-A' }).project
      project.replaceProjectInfo(mode === 'textOnly' ? { description: '仅按工单需求策划' } : { planningAttachmentRef: 'original.docx' })
      state.openProjectPlanningDocumentImportDialog()
      if (mode === 'beforeStart') {
        project.addRootModule(() => 'manual-module')
        await state.runProjectPlanningDocumentImportAi()
        expect(state.planningFeedback.value?.text).toContain('蓝图版本已变化')
        expect(state.planningFeedback.value?.requiresReopen).toBe(true)
        expect(runner).not.toHaveBeenCalled()
        expect(project.findNodeById('manual-module')).toBeTruthy()
        state.closeProjectPlanningDocumentImportDialog()
        state.openProjectPlanningDocumentImportDialog()
      }
      if (mode === 'pageBusy') state.pageDesignAiRunning.value = true
      if (mode === 'unbound') state.projectPlanningAttachmentRef.value = 'other.docx'
      const run = state.runProjectPlanningDocumentImportAi()
      if (mode === 'attachmentBefore') project.replaceProjectInfo({ planningAttachmentRef: 'replacement.docx' })
      if (mode === 'requirementChanged') project.replaceProjectInfo({description: '改为派单后复核'})
      if (mode === 'doubleClick') await state.runProjectPlanningDocumentImportAi()
      await run
      if (mode === 'reopen' || mode === 'disposed') expect(approvalStatus).toBe('abort')
      if (mode === 'textOnly') {
        const command = runner.mock.calls[0]![0]
        command.events?.onToolCall?.({
          toolName: 'late-planning', args: {}, turnId: 'original', round: 1,
          durationMs: 1, status: 'success', result: {ok: true},
        })
        expect(state.statusMessages.value.some(item => item.text.includes('late-planning'))).toBe(false)
        expect(runner).toHaveBeenCalledOnce()
        expect(runner.mock.calls[0]?.[0].planningAttachmentRef).toBeUndefined()
        expect(state.planningRequirement.value).toBe('仅按工单需求策划')
        expect(state.planningFeedback.value?.text).toContain('未确认保存')
      }
      if (mode === 'saved') expect(state.planningFeedback.value?.type).toBe('success')
      if (['saved', 'textOnly', 'savedAfterChange'].includes(mode)) expect(state.planningFeedback.value?.text).toContain('planning-original')
      if (mode.startsWith('attachment')) {
        expect(state.planningFeedback.value?.type).toBe('warning')
        expect(state.planningFeedback.value?.text).toContain('附件')
        if (mode !== 'attachmentBefore') expect(state.planningFeedback.value?.text).toContain(
          mode === 'attachmentSaved' ? '已确认保存' : '未确认保存',
        )
      }
      if (mode === 'treeChanged') expect(state.planningFeedback.value?.type).toBe('error')
      if (mode === 'reopen') expect(state.planningFeedback.value).toBeUndefined()
      if (mode === 'acceptPlan' || mode === 'rejectPlan') {
        expect(reviewPreview).toContain('最后一项要求')
        expect(reviewPreview).toContain('original.docx')
        expect(reviewPreview).toContain('本次生成指令')
        expect(reviewPreview).toContain('planning-request')
        expect(reviewPreview).toContain('replace-orders')
        expect(reviewPreview).toContain('accepted_2')
        expect(reviewPreview).toContain('candidate-one')
        expect(reviewPreview).toContain('planning-original')
        expect(state.statusMessages.value.some(item => item.text.includes('candidate-one') &&
          item.text.includes(mode === 'acceptPlan' ? '接受' : '拒绝'))).toBe(true)
        expect(reviewPreview).toContain('原始工单要求')
        expect(reviewPreview).toContain('原节点需求')
        expect(reviewPreview).toContain('node.docx')
        expect(reviewPreview).toContain('个人文件登记和核对不作为项目材料')
        expect(reviewPreview).toContain('送审输入')
        expect(reviewPreview).toContain('附件正文版本未核验')
        expect(approvalStatus).toBe(mode === 'acceptPlan' ? 'accept' : 'reject')
        expect(state.aiToolApprovalPending.value).toHaveLength(0)
      }
      expect(runner).toHaveBeenCalledTimes(mode === 'attachmentBefore' || mode === 'unbound' || mode === 'pageBusy' || mode === 'requirementChanged' ? 0 : 1)
      if (['unbound','requirementChanged','attachmentBefore','attachmentPending','treeChanged','unsavedAfterChange'].includes(mode)) {
        expect(state.planningFeedback.value?.requiresReopen).toBe(true)
        const attempts = runner.mock.calls.length
        state.projectPlanningAttachmentRef.value = 'original.docx'
        await state.runProjectPlanningDocumentImportAi()
        expect(runner).toHaveBeenCalledTimes(attempts)
      }
      if (mode === 'requirementChanged') {
        expect(project.readProjectPlanningInput().requirement).toBe('改为派单后复核')
        expect(state.statusMessages.value.some(message => message.text.includes('重新确认'))).toBe(true)
      }
      if (mode === 'treeChanged') expect(state.statusMessages.value.some(message => message.text.includes('重新确认'))).toBe(true)
      if (mode === 'savedAfterChange' || mode === 'unsavedAfterChange') {
        expect(project.readProjectPlanningInput().requirement).toBe('保留最新分派规则')
        const messages = state.statusMessages.value.map(message => message.text).join(' ')
        expect(messages).toContain('当前需求已变化')
        expect(messages.includes('原需求的蓝图已确认保存')).toBe(mode === 'savedAfterChange')
        expect(messages.includes('未确认保存')).toBe(mode === 'unsavedAfterChange')
      }
      expect(state.projectPlanningDocumentImportDialogVisible.value).toBe(mode !== 'saved')
      expect(state.projectPlanningAiRunning.value).toBe(false)
      expect(state.statusMessages.value.some(message => message.text.includes('项目策划完成'))).toBe(mode === 'saved')
      expect(fixture.save).not.toHaveBeenCalled()
    } finally {
      runner.mockRestore()
      scope.stop()
    }
  })
})

it.each(['APP-A', 'APP-B'])('isolates planning decisions across concurrent workspaces %s', async secondApp => {
  const {createDevStateAiRunState} = await import('@/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state')
  const left = createDevStateAiRunState({addStatus: vi.fn()})
  const rightStatus = vi.fn()
  const right = createDevStateAiRunState({addStatus: rightStatus})
  const request = (moduleInstanceId: string, instanceId: string) => ({
    moduleId: 'projectPlanning', moduleInstanceId, instanceId, toolName: 'model_script', args: {script: instanceId},
  })
  const first = left.aiToolApprovals.beforeFunctionCall(request('APP-A', 'first-run'))
  const second = right.aiToolApprovals.beforeFunctionCall(request(secondApp, 'second-run'))
  const a = left.aiToolApprovalPending.value[0]!
  const b = right.aiToolApprovalPending.value[0]!
  expect(a.argsPreview).toContain('first-run')
  expect(b.argsPreview).toContain('second-run')
  right.approveAiTool(a.id)
  left.rejectAiTool(b.id, '其他工作区')
  expect(rightStatus).not.toHaveBeenCalled()
  expect(right.aiToolApprovalPending.value).toEqual([b])
  expect(left.aiToolApprovals.cancelPending()).toBe(1)
  expect((await first).status).toBe('abort')
  right.approveAiTool(b.id)
  expect((await second).status).toBe('allow')
  expect(rightStatus).toHaveBeenCalledOnce()
  expect(right.aiToolApprovalPending.value).toEqual([])
})
