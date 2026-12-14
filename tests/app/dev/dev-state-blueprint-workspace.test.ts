import {beforeEach, describe, expect, it, vi} from 'vitest'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {effectScope, nextTick, watchEffect} from 'vue'
import {DataSet, DataSetSavePreflightError, type DataRow} from '@spark-appworks/spark-data'
import {LOWCODE_APPLICATION_CATALOG_FORM_KEY} from '@/platform-adapters/api'
import * as planningRunner from '@/services/project-planning/project-planning-ai-runner'
import {buildProjectPlanningAgentInput} from '@/services/project-planning/project-planning-agent-workflow-binding'
import {useDevState} from '@/views/features/application/application-function-management/ui/blueprint-state/useDevState'
import type {ProjectBlueprintTreeData, ProjectWorkspace} from '@spark-appworks/spark-project-model'
import {refreshRoutes, type RuntimeNavigation} from '@spark-appworks/spark-app'
import {lowcodeHttp as http} from '@/platform-adapters/lowcode-http'
import {getAppProjectBlueprintWorkspace} from '@/platform-adapters/project/project-shell'
import {BlueprintOwnerLeaseIssuer} from '@/platform-adapters/project/blueprint-workspace/blueprint-owner-lease'
import {BlueprintWorkspaceDataView} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import {
  pageFileResponse,
  httpFns,
  navTreeState,
  blueprintRuntime,
  blueprintRuntimeTrees,
  DATA_SPACE_CATALOG_SCENARIO_ID,
  createDataSpaceCatalogRuntimeDataSet,
  mockBlueprintScenarioFixture,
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

const httpMock = vi.mocked(http)

function createDynamicBlueprintDataSetFromFullScenario(){
  const scenario=JSON.parse(readFileSync('config/pages/application/project-blueprint/pagedata.json','utf8')) as {tables:Record<string,Record<string,unknown>>}
  const tables=JSON.parse(JSON.stringify(scenario.tables)) as Record<string,Record<string,unknown>>
  for(const table of Object.values(tables)){
    if(!Array.isArray(table['columns']))table['columns']=[]
    if(typeof table['views']!=='object'||table['views']===null||Array.isArray(table['views']))table['views']={default:{autoLoad:false}}
    else if(!Object.hasOwn(table['views'],'default'))(table['views'] as Record<string,unknown>)['default']={autoLoad:false}
  }
  const fields=['rowid','SysId','prowid','FunOrderValue','name','FunName','funCode','NavigationUrl','NavigationImageWxz','MobileUrl',
    'NavigationType','ChildItemLocation','NavigationShowType','HorizontalAlignment','IsShowAtNav','IsShowChildItem','BeginGroup',
    'conid','conType','memo','htmlDesc','VersionId','DifficultyFactor','Manhour','Number','Sum','Total','personCharge','status']
  const base=tables['Base_NavigationInfo']!
  base['columns']=fields.map(name=>({name,type:'string',isPrimaryKey:name==='rowid'}))
  const dataSet=DataSet.fromJson({scenarioId:LOWCODE_APPLICATION_CATALOG_FORM_KEY,tables})
  const view=dataSet.getView('Base_NavigationInfo','default')!
  const rows:DataRow[]=[{...Object.fromEntries(fields.map(field=>[field,''])),rowid:'DYNAMIC-ROOT',SysId:'APP-A',
    prowid:'000000',FunOrderValue:0,name:'动态应用',FunName:'动态应用',conType:'Model'}]
  let queryCount=0
  const result=(selected:DataRow[])=>({rows:selected,total:selected.length,countReported:true,resultPrimaryKey:'rowid',
    assertIdentity(identity:{scenarioId:string;metaName:string}){if(identity.scenarioId!==LOWCODE_APPLICATION_CATALOG_FORM_KEY||identity.metaName!=='Base_NavigationInfo')throw new Error('dynamic blueprint identity mismatch')},
    rowKey:(row:Readonly<DataRow>)=>row['rowid'],
    fieldAccess:(key:unknown,field:string)=>selected.some(row=>row['rowid']===key&&Object.hasOwn(row,field))
      ? {read:'visible' as const,write:'allowed' as const,component:'editable' as const,required:false,writeMode:'editable' as const}
      : {read:'invisible' as const,write:'denied' as const,component:'hidden' as const,required:false,writeMode:'readonly' as const},
    readFieldAccess:(row:Readonly<DataRow>,field:string)=>Object.hasOwn(row,field)?'visible' as const:'invisible' as const,
    addActionState:()=>'enabled' as const,editActionState:()=>'enabled' as const,deleteActionState:()=>'enabled' as const,
    createChildActionState:()=>'enabled' as const,viewActionState:()=>'enabled' as const})
  const save=vi.fn(async(command:Parameters<NonNullable<Parameters<typeof view.bindQueryExecutor>[0]['save']>>[0])=>command.changes.map(change=>{
    const changed=[...(change.changes.changed??[])]
    for(const patch of changed){const row=rows.find(item=>item['rowid']===patch['rowid']);if(row)Object.assign(row,patch)}
    return {metaName:change.identity.metaName,added:[],changed,deleted:[],changedFields:changed.map(row=>Object.keys(row)),context:result(rows)}
  }))
  view.bindQueryExecutor({queryColumns:current=>current.columns,executeQuery:async()=>{queryCount++;return result(rows)},save})
  return {dataSet,view,save,readQueryCount:()=>queryCount,rootId:'DYNAMIC-ROOT'}
}

describe('DevState 页面文件闭环', () => {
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

  it.each(['attachmentBefore', 'attachmentSaved', 'attachmentPending', 'textOnly', 'acceptPlan', 'rejectPlan', 'requirementChanged', 'savedAfterChange', 'unsavedAfterChange', 'treeChanged', 'unbound', 'pageBusy', 'doubleClick', 'reopen', 'disposed', 'saved'])('keeps attachment planning tied to one dialog and receipt (%s)', async mode => {
    const fixture = createBlueprintRuntimeDataSet('APP-A', blueprintRoot([], 'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    let approvalStatus = ''
    let reviewPreview = ''
    const runner = vi.spyOn(planningRunner, 'runProjectPlanningAiSession').mockImplementation(async command => {
      if (mode === 'treeChanged') {
        command.editor.project.replaceProjectInfo({description: '同步后需求'})
        if (command.isPlanningCurrent?.() !== false) throw new Error('未阻止过期请求')
        throw new Error('需求已变化，请重新确认')
      }
      if (mode === 'acceptPlan' || mode === 'rejectPlan') {
        const review = command.reviewBlueprintChanges?.({
          projectId: 'APP-A', rootNodeId: 'root',
          commands: [{ kind: 'update', nodeId: 'orders', parentNodeId: 'root', depth: 1, siblingIndex: 0,
            fields: { memo: `${'工单'.repeat(400)}最后一项要求` } }],
        })
        const request = state.aiToolApprovalPending.value[0]
        if (!request) throw new Error('未生成蓝图差异审批')
        reviewPreview = request.argsPreview
        if (mode === 'acceptPlan') state.approveAiTool(request.id)
        else state.rejectAiTool(request.id, '需求需要修改')
        approvalStatus = String(await review)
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
        input,
        definitionSource: {directoryKey:'planning', workflowId:'plan', designId:'plan', designSchema:1, sha256:'planning-original'},
        savedBlueprint: mode === 'attachmentSaved' || mode === 'saved' || mode === 'savedAfterChange' || mode === 'reopen' || mode === 'disposed', sawToolCall: false, blueprintDirty: false,
      }
    })
    try {
      await state.openEditingProject({ projectId: 'APP-A' })
      const project = getAppProjectBlueprintWorkspace({ projectId: 'APP-A' }).project
      project.replaceProjectInfo(mode === 'textOnly' ? { description: '仅按工单需求策划' } : { planningAttachmentRef: 'original.docx' })
      state.openProjectPlanningDocumentImportDialog()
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
        expect(approvalStatus).toBe(String(mode === 'acceptPlan'))
        expect(state.aiToolApprovalPending.value).toHaveLength(0)
      }
      expect(runner).toHaveBeenCalledTimes(mode === 'attachmentBefore' || mode === 'unbound' || mode === 'pageBusy' || mode === 'requirementChanged' ? 0 : 1)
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

  it.each(['late release', 'resume takeover', 'scope change', 'active resume', 'valid resume', 'release during check', 'operation release'] as const)('protects the current blueprint lease on %s', async mode => {
    const fixture = createBlueprintRuntimeDataSet('APP-A', blueprintRoot([], 'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    const acquire = vi.spyOn(BlueprintWorkspaceDataView, 'acquire')
    try {
      await state.openEditingProject({projectId: 'APP-A'})
      await state.loadBlueprintWorkspaceDataView()
      const input = acquire.mock.calls[0]?.[0]
      if (!input) throw new Error('missing workspace lease')
      const issuer = new BlueprintOwnerLeaseIssuer()
      const lease = issuer.acquire(input)
      const replace = () => {
        issuer.release(lease)
        return issuer.acquire(input)
      }
      if (mode === 'late release') {
        const current = replace()
        issuer.release(lease)
        expect(issuer.find(input.workspace, input.key)).toBe(current)
      } else if (mode === 'release during check') {
        lease.holderCheck = replace
        expect(() => issuer.assertHeld(lease)).toThrow('PAGE_TOOL_FILE_VIEW_STALE')
      } else if (mode !== 'operation release') {
        const generation = lease.leaseGeneration
        const holder = vi.fn()
        lease.holderCheck = holder
        const previous = issuer.captureOperation(lease)
        if (mode !== 'active resume') lease.holderCheck = undefined
        let unchanged = true
        const resume = () => issuer.resume({
          lease, parkedGeneration: generation, fingerprint: input.scopeFingerprint,
          executionProjectId: input.executionProjectId, scopeUnchanged: () => unchanged,
          confirmIdentity: () => {
            if (mode === 'resume takeover') replace()
            if (mode === 'scope change') unchanged = false
          },
          assertCurrent: vi.fn(), holderCheck: vi.fn(),
        })
        if (mode === 'valid resume') {
          expect(resume()).toBeGreaterThan(generation)
          expect(previous).toThrow('PAGE_TOOL_FILE_VIEW_STALE')
          expect(issuer.captureOperation(lease)).not.toThrow()
        } else {
          expect(resume).toThrow(/DEV_SYSTEM_OWNER/)
          expect(lease.leaseGeneration).toBe(generation)
          expect(lease.holderCheck).toBe(mode === 'active resume' ? holder : undefined)
        }
      } else {
        lease.holderCheck = vi.fn()
        const check = issuer.pageFileScope(lease).captureOperationScope?.()
        if (!check) throw new Error('missing operation guard')
        replace()
        expect(check).toThrow(/原工作区租约已失效|未被同项目工作区持有/)
      }
      expect(fixture.save).not.toHaveBeenCalled()
    } finally {
      acquire.mockRestore()
      scope.stop()
    }
  })

  it('selects the formal application root from its DataView even when it has no child nodes', async () => {
    const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([],'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'})
      expect(state.treeData.value).toHaveLength(0)
      await state.selectNodeById('APP-A_root')
      expect(state.selectedNode.value).toMatchObject({nodeId:'APP-A_root',projectId:'APP-A',kind:'module'})
      const owner=await state.loadBlueprintWorkspaceDataView()
      expect(owner.nodeId).toBe('APP-A_root')
      expect(owner.row?.['rowid']).toBe('APP-A_root')
      expect(fixture.save).not.toHaveBeenCalled()
    } finally {scope.stop()}
  })

  it('在执行应用中装配元数据场景，按被设计应用查询和保存蓝图，不切换执行身份', async () => {
    const root=blueprintRoot([node('TARGET-NODE','目标节点','','TARGET-APP')],'TARGET-APP')
    const fixture=createBlueprintRuntimeDataSet('TARGET-APP',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'TARGET-APP'})
      const owner=await state.loadBlueprintWorkspaceDataView()
      expect(blueprintRuntime.load.mock.calls.map(([command])=>command.projectId)).toEqual(['APP-A','APP-A'])
      expect(owner.projectId).toBe('TARGET-APP')
      expect(owner.view.rows.every(row=>row['SysId']==='TARGET-APP')).toBe(true)
      await owner.load('TARGET-NODE')
      owner.update('FunName','目标节点已修改')
      expect(fixture.save).not.toHaveBeenCalled()
      await owner.save()
      expect(fixture.save.mock.calls[0]?.[0].changes[0]?.changes.changed).toEqual([
        expect.objectContaining({rowid:'TARGET-NODE',FunName:'目标节点已修改'}),
      ])
      expect(owner.row?.['FunName']).toBe('目标节点已修改')
      expect(httpFns.executionProjectId).toBe('APP-A')
      httpFns.executionProjectId='OTHER-EXECUTION'
      expect(()=>owner.update('FunName','错误执行应用')).toThrow(/认证请求作用域/)
      await expect(state.loadBlueprintWorkspaceDataView()).rejects.toThrow(/认证请求作用域/)
      expect(fixture.save).toHaveBeenCalledTimes(1)
    } finally {httpFns.executionProjectId='APP-A';scope.stop()}
  })

  it('相同令牌但执行应用改变时，未完成 owner 不得跨执行应用续接', async () => {
    const fixture=createBlueprintRuntimeDataSet('TARGET-APP',blueprintRoot([
      node('TARGET-NODE','目标节点','','TARGET-APP'),
    ],'TARGET-APP'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const firstScope=effectScope(),first=firstScope.run(()=>useDevState())!
    await first.openEditingProject({projectId:'TARGET-APP'})
    const owner=await first.loadBlueprintWorkspaceDataView()
    await owner.load('TARGET-NODE')
    owner.update('FunName','保留原执行应用的修改')
    firstScope.stop()
    httpFns.executionProjectId='OTHER-EXECUTION'
    const secondScope=effectScope(),second=secondScope.run(()=>useDevState())!
    try {
      await second.openEditingProject({projectId:'TARGET-APP'})
      await expect(second.loadBlueprintWorkspaceDataView()).rejects.toThrow(/DEV_SYSTEM_OWNER_AUTH_SCOPE/)
      expect(fixture.save).not.toHaveBeenCalled()
      httpFns.executionProjectId='APP-A'
      const recovered=await second.loadBlueprintWorkspaceDataView()
      expect(recovered).toBe(owner)
      expect(recovered.value('FunName')).toBe('保留原执行应用的修改')
      recovered.cancel()
    } finally {httpFns.executionProjectId='APP-A';secondScope.stop()}
  })

  it('场景装配迟到时若执行应用已切换，释放结果且不安装蓝图 owner', async () => {
    const fixture=createBlueprintRuntimeDataSet('homepage')
    let release:()=>void=()=>undefined
    const delayed=new Promise<void>(resolve=>{release=resolve})
    blueprintRuntime.load.mockImplementation(async ({scenarioId}:{scenarioId:string})=>{
      if(scenarioId===DATA_SPACE_CATALOG_SCENARIO_ID)return createDataSpaceCatalogRuntimeDataSet()
      await delayed
      return fixture.dataSet
    })
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try {
      const loading=state.loadBlueprintWorkspaceDataView()
      await vi.waitFor(()=>expect(blueprintRuntime.load).toHaveBeenCalled())
      httpFns.executionProjectId='OTHER-EXECUTION'
      release()
      await expect(loading).rejects.toThrow(/项目或认证作用域已切换/)
      expect(state.blueprintWorkspaceDataView.value).toBeUndefined()
      expect(state.blueprintPageRuntime.value).toBeUndefined()
      expect(fixture.dataSet.destroyed).toBe(true)
      expect(fixture.save).not.toHaveBeenCalled()
    } finally {release();httpFns.executionProjectId='APP-A';scope.stop()}
  })

  it('完整7AB场景沿正式Base_NavigationInfo查询保存',async()=>{
    const fixture=createDynamicBlueprintDataSetFromFullScenario()
    const owner=new BlueprintWorkspaceDataView(fixture.dataSet,'APP-A',()=>undefined)
    try{
      expect(owner.view).toBe(fixture.view)
      expect(owner.view.tableName).toBe('Base_NavigationInfo')
      expect((await owner.loadProjectTree()).nodeId).toBe('DYNAMIC-ROOT')
      expect(fixture.readQueryCount()).toBe(1)
      await owner.load(fixture.rootId)
      owner.update('memo','dynamic owner saved')
      await owner.save()
      expect(fixture.save).toHaveBeenCalledOnce()
      expect(owner.value('memo')).toBe('dynamic owner saved')
    }finally{owner.dispose();fixture.dataSet.destroy()}
  })

  it('保留动态 Base_NavigationInfo 节点的 BeginGroup 投影字段',async()=>{
    const grouped={...node('GROUPED-PAGE','分组页面','cfg:grouped','APP-A'),
      navigation:{...node('GROUPED-PAGE','分组页面','cfg:grouped','APP-A').navigation!,beginGroup:true}}
    const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([grouped],'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView()
      const tree=await owner.loadProjectTree()
      expect(tree.children?.find(item=>item.nodeId==='GROUPED-PAGE')?.navigation?.beginGroup).toBe(true)
    }finally{ownerScope.stop()}
  })

  it('节点基本信息通过共享 Base_NavigationInfo DataView 保存而不调用 ProjectWorkspace gateway', async () => {
    const fixture=createBlueprintRuntimeDataSet('APP-A')
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope()
    const state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const selected=state.selectedNode.value!
      const owner=await state.loadBlueprintWorkspaceDataView()
      await state.selectNode(selected)
      state.blueprintDraft.capability.name='DataView 名称'
      state.markBlueprintDirty()
      expect(httpFns.put).not.toHaveBeenCalled()
      await expect(state.saveNodeChanges()).resolves.toBe(true)
      expect(owner.value('name')).toBe('DataView 名称')
      expect(fixture.save.mock.calls[0]?.[0].changes[0]?.changes.changed?.map(row=>row['rowid'])).toEqual([selected.nodeId])
    } finally {ownerScope.stop()}
  })

  it('设计器目标只来自正式读回 conid，待保存改绑时拒绝加载新目标',async()=>{
    const root=blueprintRoot([{...node('SCENE-NODE','Scene node','cfg:scene','APP-A'),dataSpace:{scenarioId:'SCENE-SAVED',models:[]}}],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const selected=state.treeData.value[0]!
      await state.selectNode(selected)
      expect(state.persistedDataSpaceId.value).toBe('SCENE-SAVED')
      expect(state.sceneBindingPending.value).toBe(false)
      state.blueprintDraft.dataSpace={scenarioId:'SCENE-DRAFT',models:[]}
      expect(state.persistedDataSpaceId.value).toBe('SCENE-SAVED')
      expect(state.sceneBindingPending.value).toBe(true)
      await expect(state.createSelectedScenarioViews()).rejects.toThrow(/尚未正式保存并回读/)
    }finally{ownerScope.stop()}
  })

  it.each(['staged', 'before-dispatch-failed', 'receipt-unknown', 'readback-failed'] as const)(
    'keeps the previously proven scenario until the selected replacement is confirmed and reread (%s)', async stage => {
      const root = blueprintRoot([{...node('SCENE-NODE', 'Scene node', 'cfg:scene', 'APP-A'),
        dataSpace: {scenarioId: 'SCENE-SAVED', models: []}}], 'APP-A')
      const fixture = createBlueprintRuntimeDataSet('APP-A', root, {}, stage === 'receipt-unknown')
      const catalog = createDataSpaceCatalogRuntimeDataSet([{rowid: 'SCENE-DRAFT', Name: '目标场景'}])
      blueprintRuntime.load.mockImplementation(async ({scenarioId}: {scenarioId: string}) =>
        scenarioId === DATA_SPACE_CATALOG_SCENARIO_ID ? catalog : fixture.dataSet)
      const ownerScope = effectScope(), state = ownerScope.run(() => useDevState())!
      try {
        await state.openEditingProject({projectId: 'APP-A'}, {force: true})
        const selected = state.treeData.value[0]!
        await state.selectNode(selected)
        const owner = await state.loadBlueprintWorkspaceDataView()
        state.blueprintDraft.dataSpace = {scenarioId: 'SCENE-DRAFT', models: []}
        if (stage === 'staged') expect((await owner.view.applyEditingRows([selected.nodeId])).success).toBe(true)
        else {
          if (stage === 'before-dispatch-failed') {
            vi.spyOn(owner.dataSet, 'saveChanges').mockRejectedValueOnce(new DataSetSavePreflightError(Error('validated preflight failure')))
          } else if (stage === 'readback-failed') vi.spyOn(owner.view, 'refresh').mockRejectedValueOnce(Error('binding readback unavailable'))
          await expect(owner.save()).rejects.toThrow(/validated preflight failure|transport timeout|binding readback unavailable/)
        }
        state.notifyExternalDataViewChanged()

        expect(state.persistedDataSpaceId.value).toBe('SCENE-SAVED')
        expect(state.sceneBindingPending.value).toBe(true)
        await expect(state.createSelectedScenarioViews()).rejects.toThrow(/尚未正式保存并回读/)
        expect(fixture.save).toHaveBeenCalledTimes(stage === 'staged' || stage === 'before-dispatch-failed' ? 0 : 1)

        const {batchId} = owner.dataSet.saveJournal
        await owner.save()
        if (stage === 'receipt-unknown') expect(owner.dataSet.saveJournal).toMatchObject({batchId, completed: true})
        state.notifyExternalDataViewChanged()
        expect(state.persistedDataSpaceId.value).toBe('SCENE-DRAFT')
        expect(state.sceneBindingPending.value).toBe(false)
        expect(fixture.save).toHaveBeenCalledTimes(stage === 'receipt-unknown' ? 2 : 1)
      } finally {ownerScope.stop()}
    },
  )

  it('新增根模块通过共享 Base_NavigationInfo DataView 按正式创建权限保存', async () => {
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.addRootNode()
      expect(state.statusMessages.value.map(message=>message.text).join('\n')).toContain('通过 Base_NavigationInfo DataView 保存')
      await vi.waitFor(()=>expect(fixture.save).toHaveBeenCalled())
      const added=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added
      expect(added).toHaveLength(1)
      expect(added?.[0]).toMatchObject({SysId:'APP-A',prowid:'000000',name:'新模块',FunName:'新模块'})
      expect(String(added?.[0]?.['rowid']??'')).not.toBe('')
      expect(fixture.dataSet.getView('Base_NavigationInfo')?.rows.some(row=>row['rowid']===added?.[0]?.['rowid'])).toBe(true)
    } finally {ownerScope.stop()}
  })

  it('新增根模块任一必需字段没有 DataView 新行写权限时不提交', async () => {
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,readonlyFields:['name']})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.addRootNode()
      expect(fixture.save).not.toHaveBeenCalled()
      expect(state.statusMessages.value.map(message=>message.text).join('\n')).toContain('不允许新增字段 name')
    } finally {ownerScope.stop()}
  })

  it('策划同父叶子由 Base_NavigationInfo DataView 一次提交并逐行回读 wire 身份和字段',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView(),root=state.treeData.value[0]!
      await owner.loadProjectTree()
      const fields=(title:string,order:string,id:string)=>({name:title,FunName:title,funCode:id,conType:'Navitem',conid:'',
        NavigationUrl:`cfg:${id.toLowerCase()}`,FunOrderValue:order,IsShowAtNav:'1',IsShowChildItem:'1',BeginGroup:'0'})
      const ids=await owner.addChildNodes(root.nodeId,[
        {nodeId:'PLAN-A',fields:fields('Planned A','1','PLAN-A')},
        {nodeId:'PLAN-B',fields:fields('Planned B','2','PLAN-B')},
      ])

      expect(ids).toEqual(['PLAN-A','PLAN-B'])
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(fixture.save.mock.calls[0]?.[0].changes).toHaveLength(1)
      expect(fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added).toHaveLength(2)
      expect(owner.view.rows.filter(row=>row['rowid']==='PLAN-A'||row['rowid']==='PLAN-B')).toEqual(expect.arrayContaining([
        expect.objectContaining({rowid:'PLAN-A',SysId:'APP-A',prowid:root.nodeId,name:'Planned A',NavigationUrl:'cfg:plan-a'}),
        expect.objectContaining({rowid:'PLAN-B',SysId:'APP-A',prowid:root.nodeId,name:'Planned B',NavigationUrl:'cfg:plan-b'}),
      ]))
      expect(owner.hasPendingChildCreate).toBe(false)
    }finally{ownerScope.stop()}
  })

  it.each(['single', 'batch', 'mixed'] as const)('checks original spaces before staging a new blueprint node (%s)', async mode => {
    const fixture = createBlueprintRuntimeDataSet('APP-A', undefined, {addAllowed: true, childAllowed: true})
    const candidates: DataRow[] = [{rowid: 'ORIGINAL-ORG', Name: '机构管理'}]
    const catalog = createDataSpaceCatalogRuntimeDataSet(candidates)
    blueprintRuntime.load.mockImplementation(async ({scenarioId}: {scenarioId: string}) =>
      scenarioId === DATA_SPACE_CATALOG_SCENARIO_ID ? catalog : fixture.dataSet)
    const ownerScope = effectScope(), state = ownerScope.run(() => useDevState())!
    try {
      await state.openEditingProject({projectId: 'APP-A'}, {force: true})
      const owner = await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      const root = owner.treeProjection(), leaf = root.children[0]!
      const newNode = (nodeId: string, conid: string) => ({nodeId, parentNodeId: root.nodeId,
        fields: {name: nodeId, FunName: nodeId, conType: 'Navitem', FunOrderValue: '9', conid}})
      const organization = newNode('ORG-MASTER', 'ORIGINAL-ORG')
      const personnel = newNode('PERSONNEL-MASTER', 'ORIGINAL-PERSONNEL')
      const create = () => {
        if (mode === 'single') return owner.addChildNode(root.nodeId, personnel.fields, personnel.nodeId)
        if (mode === 'batch') return owner.addChildNodes(root.nodeId, [organization, personnel])
        return owner.addAndUpdateChildNodes([personnel], [{...leaf, capability: {...leaf.capability, description: 'New description'}}])
      }
      const addChildRow = vi.spyOn(owner.view, 'addChildRow')

      await expect(create()).rejects.toThrow('拟绑定的数据空间已不在可见目录中')
      expect(addChildRow).not.toHaveBeenCalled()
      expect(fixture.save).not.toHaveBeenCalled()
      expect(owner.dirty).toBe(false)

      candidates.push({rowid: 'ORIGINAL-PERSONNEL', Name: '人员管理'})
      await create()
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(owner.view.rows.find(row => row['rowid'] === personnel.nodeId)).toMatchObject({
        SysId: 'APP-A', prowid: root.nodeId, conid: 'ORIGINAL-PERSONNEL',
      })
      expect(owner.hasPendingBlueprintCommand).toBe(false)
    } finally {ownerScope.stop()}
  })

  it('mixed create and leaf name/memo update use one DataSet request and read back both rows',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView(),root=state.treeData.value[0]!
      await owner.loadProjectTree()
      const formalRoot=owner.treeProjection(),leaf=formalRoot.children[0]!
      const updated={...leaf,capability:{...leaf.capability,name:'Child revised',description:'Updated memo'}}
      await owner.addAndUpdateChildNodes([{nodeId:'MIXED-CREATE',parentNodeId:formalRoot.nodeId,fields:{name:'Mixed created',FunName:'Mixed created',funCode:'MIXED-CREATE',conType:'Navitem',FunOrderValue:'1',NavigationUrl:'cfg:mixed-create'}}],[updated])
      expect(fixture.save).toHaveBeenCalledTimes(1)
      const sent=fixture.save.mock.calls[0]?.[0].changes
      expect(sent).toHaveLength(1)
      expect(sent?.[0]?.changes.added?.map(row=>row['rowid'])).toEqual(['MIXED-CREATE'])
      expect(sent?.[0]?.changes.changed?.map(row=>row['rowid'])).toEqual([leaf.nodeId])
      expect(sent?.[0]?.changes.changed?.[0]).toMatchObject({NavigationType:'',NavigationShowType:''})
      expect(owner.view.rows).toEqual(expect.arrayContaining([
        expect.objectContaining({rowid:'MIXED-CREATE',SysId:'APP-A',prowid:formalRoot.nodeId,name:'Mixed created'}),
        expect.objectContaining({rowid:leaf.nodeId,SysId:'APP-A',prowid:leaf.parentNodeId,name:'Child revised',memo:'Updated memo'}),
      ]))
      expect(owner.hasPendingBlueprintCommand).toBe(false)
    }finally{ownerScope.stop()}
  })

  it('mixed unknown receipt resolves only the DataSet captured IDs and keeps partial results blocked',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true},true,false,0,1)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView();await owner.loadProjectTree()
      const root=owner.treeProjection(),leaf=root.children[0]!,updated={...leaf,capability:{...leaf.capability,name:'Partial revised',description:'Partial memo'}}
      const creates=[
        {nodeId:'MIXED-UNKNOWN-A',parentNodeId:root.nodeId,fields:{name:'Mixed unknown A',FunName:'Mixed unknown A',funCode:'MIXED-UNKNOWN-A',conType:'Navitem',FunOrderValue:'1',NavigationUrl:'cfg:mixed-unknown-a'}},
        {nodeId:'MIXED-UNKNOWN-B',parentNodeId:root.nodeId,fields:{name:'Mixed unknown B',FunName:'Mixed unknown B',funCode:'MIXED-UNKNOWN-B',conType:'Navitem',FunOrderValue:'2',NavigationUrl:'cfg:mixed-unknown-b'}},
      ]
      await expect(owner.addAndUpdateChildNodes(creates,[updated])).rejects.toThrow('transport timeout')
      const first=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added?.map(row=>row['rowid'])
      expect(owner.hasPendingBlueprintCommand).toBe(true)
      await expect(owner.save()).rejects.toThrow(/SPARK_SAVE_UNVERIFIABLE|partial|unknown/iu)
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.added?.map(row=>row['rowid'])).toEqual(first)
      expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.changed?.map(row=>row['rowid'])).toEqual([leaf.nodeId])
      expect(owner.hasPendingBlueprintCommand).toBe(true)
      expect(owner.hasUnconfirmedSave).toBe(true)
      expect(owner.view.dirtyTracking.pendingCreateIds).toEqual(new Set(['MIXED-UNKNOWN-A','MIXED-UNKNOWN-B']))
    }finally{ownerScope.stop()}
  })

  it('mixed update validator failure leaves no create or update overlay and does not save',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView();await owner.loadProjectTree()
      const root=owner.treeProjection(),leaf=root.children[0]!
      vi.spyOn(owner.view.validator!,'validateColumns').mockImplementation(row=>row['memo']==='REJECT-MIXED'?{valid:false,errors:[{message:'validator rejects mixed memo'}]} as never:{valid:true,errors:[]} as never)
      const updated={...leaf,capability:{...leaf.capability,description:'REJECT-MIXED'}}
      await expect(owner.addAndUpdateChildNodes([{nodeId:'MIXED-REJECT',parentNodeId:root.nodeId,fields:{name:'Mixed reject',FunName:'Mixed reject',funCode:'MIXED-REJECT',conType:'Navitem',FunOrderValue:'1',NavigationUrl:'cfg:mixed-reject'}}],[updated])).rejects.toThrow('validator rejects mixed memo')
      expect(owner.view.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect(owner.view.hasEditingChanges()).toBe(false)
      expect(owner.hasPendingBlueprintCommand).toBe(false)
      expect(fixture.save).not.toHaveBeenCalled()
    }finally{ownerScope.stop()}
  })

  it('mixed unknown receipt confirms through the original captured DataSet request',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true},true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView();await owner.loadProjectTree()
      const root=owner.treeProjection(),leaf=root.children[0]!,updated={...leaf,capability:{...leaf.capability,name:'Confirmed revised',description:'Confirmed memo'}}
      await expect(owner.addAndUpdateChildNodes([{nodeId:'MIXED-CONFIRMED',parentNodeId:root.nodeId,fields:{name:'Mixed confirmed',FunName:'Mixed confirmed',funCode:'MIXED-CONFIRMED',conType:'Navitem',FunOrderValue:'1',NavigationUrl:'cfg:mixed-confirmed'}}],[updated])).rejects.toThrow('transport timeout')
      const firstAdded=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added?.map(row=>row['rowid'])
      await owner.save()
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.added?.map(row=>row['rowid'])).toEqual(firstAdded)
      expect(owner.hasPendingBlueprintCommand).toBe(false)
      expect(owner.view.rows).toEqual(expect.arrayContaining([
        expect.objectContaining({rowid:'MIXED-CONFIRMED',name:'Mixed confirmed'}),
        expect.objectContaining({rowid:leaf.nodeId,name:'Confirmed revised',memo:'Confirmed memo'}),
      ]))
    }finally{ownerScope.stop()}
  })

  it('策划多父叶子由 Base_NavigationInfo DataView 一次提交并逐行回读稳定身份与父映射',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([
      node('PARENT-A','Parent A','','APP-A'),node('PARENT-B','Parent B','','APP-A'),
    ],'APP-A'),{addAllowed:true,childAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView(),[parentA,parentB]=state.treeData.value
      await owner.loadProjectTree()
      const fields=(title:string,id:string)=>({name:title,FunName:title,funCode:id,conType:'Navitem',FunOrderValue:'1',NavigationUrl:`cfg:${id.toLowerCase()}`})
      const ids=await owner.addChildNodesAcrossParents([
        {nodeId:'MULTI-ROOT',parentNodeId:parentA!.nodeId,fields:fields('Multi Root','MULTI-ROOT')},
        {nodeId:'MULTI-CHILD',parentNodeId:parentB!.nodeId,fields:fields('Multi Child','MULTI-CHILD')},
      ])

      expect(ids).toEqual(['MULTI-ROOT','MULTI-CHILD'])
      expect(fixture.save).toHaveBeenCalledTimes(1)
      const saved=fixture.save.mock.calls[0]?.[0].changes
      expect(saved).toHaveLength(1)
      expect(saved?.[0]?.changes.added?.map(row=>[row['rowid'],row['prowid']])).toEqual([
        ['MULTI-ROOT',parentA!.nodeId],['MULTI-CHILD',parentB!.nodeId],
      ])
      expect(owner.view.rows).toEqual(expect.arrayContaining([
        expect.objectContaining({rowid:'MULTI-ROOT',SysId:'APP-A',prowid:parentA!.nodeId,name:'Multi Root'}),
        expect.objectContaining({rowid:'MULTI-CHILD',SysId:'APP-A',prowid:parentB!.nodeId,name:'Multi Child'}),
      ]))
      expect(owner.hasPendingChildCreate).toBe(false)
    }finally{ownerScope.stop()}
  })

  it('RendererTree 相对移动按同一 Base_NavigationInfo DataView 的新鲜行排序并只暂存当前树 patch',async()=>{
    const root=blueprintRoot([
      {...node('MOVE-A','A','','APP-A'),navigation:{title:'A',order:0,publishInMenu:true,showChildren:true,beginGroup:false}},
      {...node('MOVE-B','B','','APP-A'),navigation:{title:'B',order:1,publishInMenu:true,showChildren:true,beginGroup:false}},
      {...node('MOVE-C','C','','APP-A'),navigation:{title:'C',order:2,publishInMenu:true,showChildren:true,beginGroup:false}},
    ],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      await owner.load('MOVE-A')
      const selected=owner.view.currentRow
      const rawBefore=owner.view.rows.map(row=>({rowid:row['rowid'],prowid:row['prowid'],FunOrderValue:row['FunOrderValue']}))
      const refresh=vi.spyOn(owner.view,'refresh')

      await owner.moveNodeRelative({nodeId:'MOVE-C',targetNodeId:'MOVE-A',position:'before'})

      expect(refresh).toHaveBeenCalledOnce()
      expect(owner.treeProjection().children.map(child=>child.nodeId)).toEqual(['MOVE-C','MOVE-A','MOVE-B'])
      expect(owner.view.editingRows.map(row=>row['rowid'])).toEqual(expect.arrayContaining(['MOVE-A','MOVE-C']))
      expect(owner.view.editingRows.find(row=>row['rowid']==='MOVE-C')?.['FunOrderValue']).toBe(0)
      expect(owner.view.editingRows.find(row=>row['rowid']==='MOVE-A')?.['FunOrderValue']).toBe(1)
      expect(owner.view.rows.map(row=>({rowid:row['rowid'],prowid:row['prowid'],FunOrderValue:row['FunOrderValue']}))).toEqual(rawBefore)
      expect(owner.view.currentRow?.['rowid']).toBe(selected?.['rowid'])
      expect(fixture.save).not.toHaveBeenCalled()
      await expect(owner.moveNodeRelative({nodeId:'MOVE-B',targetNodeId:'MOVE-A',position:'after'})).rejects.toThrow('未保存修改')
      expect(refresh).toHaveBeenCalledOnce()
    }finally{ownerScope.stop()}
  })

  it('RendererTree 相对移动缺失目标或任一受影响行无排序写权限时不留下 DataView patch',async()=>{
    const root=blueprintRoot([
      {...node('MOVE-A','A','','APP-A'),navigation:{title:'A',order:0,publishInMenu:true,showChildren:true,beginGroup:false}},
      {...node('MOVE-B','B','','APP-A'),navigation:{title:'B',order:1,publishInMenu:true,showChildren:true,beginGroup:false}},
      {...node('MOVE-C','C','','APP-A'),navigation:{title:'C',order:2,publishInMenu:true,showChildren:true,beginGroup:false}},
    ],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root,{readonlyFields:['FunOrderValue']})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      await owner.load('MOVE-A')
      const selected=owner.view.currentRow

      await expect(owner.moveNodeRelative({nodeId:'MOVE-C',targetNodeId:'MISSING',position:'before'})).rejects.toThrow('未返回相对移动目标')
      expect(owner.view.editingRows).toEqual([])
      await expect(owner.moveNodeRelative({nodeId:'MOVE-C',targetNodeId:'MOVE-A',position:'before'})).rejects.toThrow('权限拒绝移动行')
      expect(owner.view.editingRows).toEqual([])
      expect(owner.view.currentRow?.['rowid']).toBe(selected?.['rowid'])
      expect(fixture.save).not.toHaveBeenCalled()
    }finally{ownerScope.stop()}
  })

  it('多父批次任一父行 c 权限不足时完整预检拒绝且不留下部分草稿',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([
      node('PARENT-A','Parent A','','APP-A'),node('PARENT-B','Parent B','','APP-A'),
    ],'APP-A'),{addAllowed:true,childAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView(),[parentA,parentB]=state.treeData.value
      await owner.loadProjectTree()
      const action=owner.view.createChildActionState.bind(owner.view)
      vi.spyOn(owner.view,'createChildActionState').mockImplementation(parent=>parent?.['rowid']===parentB!.nodeId?'disabled':action(parent))
      const fields=(id:string)=>({name:id,FunName:id,funCode:id,conType:'Navitem',FunOrderValue:'1',NavigationUrl:`cfg:${id.toLowerCase()}`})

      await expect(owner.addChildNodesAcrossParents([
        {nodeId:'DENY-ROOT',parentNodeId:parentA!.nodeId,fields:fields('DENY-ROOT')},
        {nodeId:'DENY-CHILD',parentNodeId:parentB!.nodeId,fields:fields('DENY-CHILD')},
      ])).rejects.toThrow(`父节点 ${parentB!.nodeId}`)

      expect(owner.view.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect(owner.hasPendingChildCreate).toBe(false)
      expect(fixture.save).not.toHaveBeenCalled()
    }finally{ownerScope.stop()}
  })

  it('多父未知部分回执保留原 ID 与父映射并拒绝创建第二批',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([
      node('PARENT-A','Parent A','','APP-A'),node('PARENT-B','Parent B','','APP-A'),
    ],'APP-A'),{addAllowed:true,childAllowed:true},true,false,0,1)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView(),[parentA,parentB]=state.treeData.value
      await owner.loadProjectTree()
      const fields=(id:string)=>({name:id,FunName:id,funCode:id,conType:'Navitem',FunOrderValue:'1',NavigationUrl:`cfg:${id.toLowerCase()}`})
      const commands=[
        {nodeId:'MULTI-PART-A',parentNodeId:parentA!.nodeId,fields:fields('MULTI-PART-A')},
        {nodeId:'MULTI-PART-B',parentNodeId:parentB!.nodeId,fields:fields('MULTI-PART-B')},
      ]
      await expect(owner.addChildNodesAcrossParents(commands)).rejects.toThrow('transport timeout')
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(owner.hasUnconfirmedSave).toBe(true)
      await expect(owner.save()).rejects.toThrow(/SPARK_SAVE_UNVERIFIABLE|partial|unknown/iu)
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(owner.hasPendingChildCreate).toBe(true)
      expect(owner.view.dirtyTracking.pendingCreateIds).toEqual(new Set(['MULTI-PART-A','MULTI-PART-B']))
      expect(owner.view.rows.find(row=>row['rowid']==='MULTI-PART-A')?.['prowid']).toBe(parentA!.nodeId)
      expect(owner.view.rows.find(row=>row['rowid']==='MULTI-PART-B')?.['prowid']).toBe(parentB!.nodeId)
    }finally{ownerScope.stop()}
  })

  it('批次已受理但正式回读失败时仍阻止 蓝图 项目切换',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView(),root=state.treeData.value[0]!
      await owner.loadProjectTree()
      const refresh=owner.view.refresh.bind(owner.view)
      vi.spyOn(owner.view,'refresh').mockRejectedValueOnce(Error('batch readback unavailable')).mockImplementation(refresh)
      const fields=(id:string)=>({name:id,FunName:id,funCode:id,conType:'Navitem',FunOrderValue:'1',NavigationUrl:`cfg:${id.toLowerCase()}`})

      await expect(owner.addChildNodes(root.nodeId,[
        {nodeId:'READBACK-A',fields:fields('READBACK-A')},{nodeId:'READBACK-B',fields:fields('READBACK-B')},
      ])).rejects.toThrow('batch readback unavailable')

      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(owner.hasUnconfirmedSave).toBe(false)
      expect(owner.hasPendingBlueprintCommand).toBe(true)
      expect(state.hasPendingBlueprintWrite()).toBe(true)
      expect(await state.openEditingProject({projectId:'APP-B'},{force:true})).toBe(false)
      expect(state.blueprintWorkspaceDataView.value?.projectId).toBe('APP-A')
    }finally{ownerScope.stop()}
  })

  it('同父叶子批次完整预检失败时不暂存任何新增行',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView(),root=state.treeData.value[0]!
      await owner.loadProjectTree()
      const fields={name:'New',FunName:'New',funCode:'NEW',conType:'Navitem',FunOrderValue:'1',NavigationUrl:'cfg:new'}
      await expect(owner.addChildNodes(root.nodeId,[
        {nodeId:'PLAN-DUP',fields},{nodeId:'PLAN-DUP',fields},
      ])).rejects.toThrow(/rowid 缺失或重复/iu)
      expect(owner.view.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect(fixture.save).not.toHaveBeenCalled()
    }finally{ownerScope.stop()}
  })

  it('批次中途发现 DataView 新增行身份错配时回滚包括当前行在内的全部本地草稿',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView(),root=state.treeData.value[0]!
      await owner.loadProjectTree()
      const add=owner.view.addChildRow.bind(owner.view)
      let calls=0
      vi.spyOn(owner.view,'addChildRow').mockImplementation(async input=>{
        const row=await add(input)
        calls++
        if(calls===2&&row!==null&&typeof row==='object'&&!('success' in row))row['SysId']='OTHER-APP'
        return row
      })
      const fields=(name:string,order:string)=>({name,FunName:name,funCode:name,conType:'Navitem',FunOrderValue:order,NavigationUrl:`cfg:${name.toLowerCase()}`})
      await expect(owner.addChildNodes(root.nodeId,[
        {nodeId:'ROLL-A',fields:fields('Rollback A','1')},{nodeId:'ROLL-B',fields:fields('Rollback B','2')},
      ])).rejects.toThrow(/身份匹配|IDENTITY_MISMATCH/iu)
      expect(owner.view.dirtyTracking.pendingCreateIds.size).toBe(0)
      expect(owner.view.rows.some(row=>row['rowid']==='ROLL-A'||row['rowid']==='ROLL-B')).toBe(false)
      expect(fixture.save).not.toHaveBeenCalled()
    }finally{ownerScope.stop()}
  })

  it('多父批次 rollback 返回 false 时保留 blocked 原命令和可追踪草稿',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',blueprintRoot([
      node('PARENT-A','Parent A','','APP-A'),node('PARENT-B','Parent B','','APP-A'),
    ],'APP-A'),{addAllowed:true,childAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView(),[parentA,parentB]=state.treeData.value
      await owner.loadProjectTree()
      const add=owner.view.addChildRow.bind(owner.view),remove=owner.view.removeRow.bind(owner.view)
      let calls=0
      vi.spyOn(owner.view,'addChildRow').mockImplementation(async input=>{
        const row=await add(input)
        calls++
        if(calls===2&&row!==null&&typeof row==='object'&&!('success' in row))row['SysId']='OTHER-APP'
        return row
      })
      vi.spyOn(owner.view,'removeRow').mockImplementation(async id=>id==='ROLLBACK-B'?false:remove(id))
      const fields=(id:string)=>({name:id,FunName:id,funCode:id,conType:'Navitem',FunOrderValue:'1',NavigationUrl:`cfg:${id.toLowerCase()}`})

      await expect(owner.addChildNodesAcrossParents([
        {nodeId:'ROLLBACK-A',parentNodeId:parentA!.nodeId,fields:fields('ROLLBACK-A')},
        {nodeId:'ROLLBACK-B',parentNodeId:parentB!.nodeId,fields:fields('ROLLBACK-B')},
      ])).rejects.toThrow(/回滚未确认|原命令已锁定/iu)

      expect(owner.hasPendingChildCreate).toBe(true)
      expect(owner.view.dirtyTracking.pendingCreateIds).toEqual(new Set(['ROLLBACK-B']))
      expect(owner.view.rows.find(row=>row['rowid']==='ROLLBACK-B')).toMatchObject({rowid:'ROLLBACK-B',prowid:parentB!.nodeId})
      expect(fixture.save).not.toHaveBeenCalled()
    }finally{ownerScope.stop()}
  })

  it('批量未知回执核验部分写入时保留原ID集合并拒绝第二批重放',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true},true,false,0,1)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView(),root=state.treeData.value[0]!
      await owner.loadProjectTree()
      const fields=(id:string)=>({name:id,FunName:id,funCode:id,conType:'Navitem',FunOrderValue:'1',NavigationUrl:`cfg:${id.toLowerCase()}`})
      const commands=[{nodeId:'PART-A',fields:fields('PART-A')},{nodeId:'PART-B',fields:fields('PART-B')}]
      await expect(owner.addChildNodes(root.nodeId,commands)).rejects.toThrow('transport timeout')
      expect(owner.hasUnconfirmedSave).toBe(true)
      expect(fixture.save).toHaveBeenCalledTimes(1)
      await expect(owner.save()).rejects.toThrow(/SPARK_SAVE_UNVERIFIABLE|partial|unknown/iu)
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(owner.hasUnconfirmedSave).toBe(true)
      expect(owner.hasPendingChildCreate).toBe(true)
      expect(owner.view.dirtyTracking.pendingCreateIds).toEqual(new Set(['PART-A','PART-B']))
    }finally{ownerScope.stop()}
  })

  it('未知批次经同 owner 核验为全未应用后只允许重试原 ID 和原 patch',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true,childAllowed:true},true,false,0,false)
    const original = {rowid: 'ORIGINAL-ORG', Name: '机构管理'}
    const candidates = [original], catalog = createDataSpaceCatalogRuntimeDataSet(candidates)
    blueprintRuntime.load.mockImplementation(async ({scenarioId}: {scenarioId: string}) =>
      scenarioId === DATA_SPACE_CATALOG_SCENARIO_ID ? catalog : fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const owner=await state.loadBlueprintWorkspaceDataView(),root=state.treeData.value[0]!
      await owner.loadProjectTree()
      const fields=(id:string)=>({name:id,FunName:id,funCode:id,conType:'Navitem',FunOrderValue:'1',NavigationUrl:`cfg:${id.toLowerCase()}`,conid:original.rowid})
      const commands=[{nodeId:'ABSENT-A',fields:fields('ABSENT-A')},{nodeId:'ABSENT-B',fields:fields('ABSENT-B')}]
      await expect(owner.addChildNodes(root.nodeId,commands)).rejects.toThrow('transport timeout')
      expect(owner.hasUnconfirmedSave).toBe(true)
      candidates.length = 0
      await expect(owner.save()).rejects.toThrow('SPARK_SAVE_NOT_APPLIED')
      expect(owner.hasUnconfirmedSave).toBe(false)
      expect(owner.hasPendingChildCreate).toBe(true)
      await expect(owner.save()).rejects.toThrow('拟绑定的数据空间已不在可见目录中')
      expect(fixture.save).toHaveBeenCalledTimes(2)
      candidates.push(original)
      const firstIds=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added?.map(row=>row['rowid'])
      const firstPatches=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added
      const originalChildPermission=owner.view.createChildActionState.bind(owner.view)
      const permission=vi.spyOn(owner.view,'createChildActionState').mockReturnValue('disabled')
      await expect(owner.save()).rejects.toThrow('当次新增权限')
      expect(fixture.save).toHaveBeenCalledTimes(2)
      permission.mockImplementation(originalChildPermission)
      const staged=owner.view.rows.find(row=>row['rowid']==='ABSENT-A')!
      owner.view.updateRowById('ABSENT-A',{memo:'late native edit'})
      await expect(owner.save()).rejects.toThrow('字段快照已变化')
      expect(fixture.save).toHaveBeenCalledTimes(2)
      const restored=owner.view.rows.find(row=>row['rowid']==='ABSENT-A')!
      if(Object.hasOwn(staged,'memo'))restored['memo']=staged['memo']
      else delete restored['memo']
      owner.view.updateEditingValue('ABSENT-A','name','late draft')
      await expect(owner.save()).rejects.toThrow('字段快照已变化')
      expect(fixture.save).toHaveBeenCalledTimes(2)
      owner.view.updateEditingValue('ABSENT-A','name','ABSENT-A')
      await expect(owner.save()).resolves.toBeUndefined()
      expect(fixture.save.mock.calls.at(-1)?.[0].changes[0]?.changes.added?.map(row=>row['rowid'])).toEqual(firstIds)
      expect(fixture.save.mock.calls.at(-1)?.[0].changes[0]?.changes.added).toEqual(firstPatches)
      expect(owner.hasPendingChildCreate).toBe(false)
      expect(owner.view.rows.filter(row=>row['rowid']==='ABSENT-A'||row['rowid']==='ABSENT-B')).toHaveLength(2)
    }finally{ownerScope.stop()}
  })

  it('根模块新增回执未知时沿原新增 ID 核验，不创建第二根行',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true},true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.addRootNode()
      expect(state.blueprintWorkspaceDataView.value?.hasUnconfirmedSave).toBe(true)
      const firstId=fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added?.[0]?.['rowid']
      expect(firstId).toBeTruthy()
      await state.addRootNode()
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.added?.[0]?.['rowid']).toBe(firstId)
      expect(fixture.dataSet.getView('Base_NavigationInfo')?.rows.filter(row=>row['prowid']==='000000')).toHaveLength(2)
      expect(state.blueprintWorkspaceDataView.value?.hasUnconfirmedSave).toBe(false)
    }finally{ownerScope.stop()}
  })

  it('节点字段代理不暴露无读取权限值，也拒绝只读字段setter',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{hiddenFields:['name'],readonlyFields:['memo']})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      await state.selectNode(state.selectedNode.value!)
      expect(state.blueprintDraft.capability.name).toBeUndefined()
      expect(()=>{state.blueprintDraft.capability.name='Should not write'}).toThrow(/权限|字段|不能编辑/)
      expect(state.blueprintDraft.capability.description).toBe('')
      expect(()=>{state.blueprintDraft.capability.description='readonly'}).toThrow(/权限|字段|不能编辑/)
    }finally{ownerScope.stop()}
  })

  it('首载项目树由共享 Base_NavigationInfo DataView allPages 查询投影提供', async () => {
    const fixture=createBlueprintRuntimeDataSet('APP-A')
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope()
    const state=ownerScope.run(()=>useDevState())!
    try {
      await expect(state.openEditingProject({projectId:'APP-A'},{force:true})).resolves.toBe(true)
      expect(blueprintRuntime.load).toHaveBeenCalledWith({projectId:'APP-A',scenarioId:LOWCODE_APPLICATION_CATALOG_FORM_KEY})
      expect(fixture.readAllPages()).toBe(true)
      expect(state.blueprintWorkspaceDataView.value?.hasTreeProjection).toBe(true)
      expect(state.project.rootNode?.id).toBe('ROOT-A')
      expect(state.treeData.value[0]).toMatchObject({nodeId:'CHILD-A',capability:{code:'CHILD-CODE'}})
      expect(httpFns.get).not.toHaveBeenCalled()
    } finally {ownerScope.stop()}
  })

  it('首载 DataView 失败时隐藏缓存树且不回退 ProjectWorkspace gateway', async () => {
    const cached=getAppProjectBlueprintWorkspace({projectId:'APP-A'})
    cached.project.replaceBlueprintTree(blueprintRoot([node('STALE-NODE','缓存节点','cfg:stale','APP-A')],'APP-A'))
    const fixture=createBlueprintRuntimeDataSet('APP-A')
    let failBlueprintLoad=true
    blueprintRuntime.load.mockImplementation(async ({scenarioId}:{scenarioId:string})=>{
      if(scenarioId===DATA_SPACE_CATALOG_SCENARIO_ID)return createDataSpaceCatalogRuntimeDataSet()
      if(failBlueprintLoad){failBlueprintLoad=false;throw new Error('fixture DataView unavailable')}
      return fixture.dataSet
    })
    const ownerScope=effectScope()
    const state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      expect(state.treeData.value).toEqual([])
      expect(httpFns.get).not.toHaveBeenCalled()
      expect(state.statusMessages.value.some(item=>item.text.includes('fixture DataView unavailable'))).toBe(true)
      await state.loadBlueprint()
      expect(state.treeData.value[0]).toMatchObject({nodeId:'CHILD-A',capability:{code:'CHILD-CODE'}})
      expect(blueprintRuntime.load).toHaveBeenCalledTimes(4)
      expect(blueprintRuntime.load.mock.calls.filter(([input])=>input.scenarioId===DATA_SPACE_CATALOG_SCENARIO_ID)).toHaveLength(2)
      expect(httpFns.get).not.toHaveBeenCalled()
    } finally {ownerScope.stop()}
  })

  it('DataView dirty/unknown 回执阻断旧树写入口并保护 NodeBasicInfo 草稿', async () => {
    vi.useFakeTimers()
    const root=blueprintRoot([node('node-a','原名称','cfg:page-a')])
    const fixture=createBlueprintRuntimeDataSet('homepage',root)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    await state.openEditingProject({projectId:'homepage'},{force:true})
    await state.selectNode(state.selectedNode.value!)
    state.blueprintDraft.navigation!.title='尚未保存的基本信息'
    state.markBlueprintDirty()
    try {
      expect(state.blueprintDraft.navigation?.title).toBe('尚未保存的基本信息')
      state.addRootNode()
      state.removeNodeById(root.children![0]!.nodeId)
      await state.addChildNode(root)
      expect(fixture.save).not.toHaveBeenCalled()
      expect(httpFns.put).not.toHaveBeenCalled()
      expect(httpFns.post).not.toHaveBeenCalled()
      expect(state.blueprintDraft.navigation?.title).toBe('尚未保存的基本信息')
      expect(state.statusMessages.value.some(item=>item.text.includes('DataView'))).toBe(true)
    } finally {ownerScope.stop(); vi.useRealTimers()}
  })

  it('普通叶子蓝图节点删除经完整项目树 DataView 保存并正式回读', async () => {
    const leaf={...node('LEAF-A','普通叶子','', 'APP-A'),kind:'module' as const}
    const root=blueprintRoot([leaf],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      expect('deleteNode' in getAppProjectBlueprintWorkspace({projectId:'APP-A'})).toBe(false)
      await state.loadBlueprintWorkspaceDataView().then(owner=>owner.loadProjectTree())
      state.removeNodeById(leaf.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.text.includes('已删除')||item.text.includes('删除节点失败'))).toBe(true))
      expect(fixture.save).toHaveBeenCalled()
      expect(fixture.save.mock.calls[0]?.[0].changes[0]?.changes.deleted?.map(row=>row['rowid'])).toEqual(['LEAF-A'])
      expect(httpFns.delete).not.toHaveBeenCalled()
      expect(state.statusMessages.value.some(item=>item.text.includes('已删除'))).toBe(true)
    } finally {ownerScope.stop()}
  })

  it('普通节点删除权限不足时拒绝且不调用任何保存入口', async () => {
    const deniedRoot=blueprintRoot([{...node('DENIED-A','拒绝节点','','APP-A'),kind:'module' as const}],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',deniedRoot,{deleteAllowed:false})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      expect('deleteNode' in getAppProjectBlueprintWorkspace({projectId:'APP-A'})).toBe(false)
      await state.loadBlueprintWorkspaceDataView().then(owner=>owner.loadProjectTree())
      state.removeNodeById(deniedRoot.children![0]!.nodeId)
      await nextTick()
      expect(fixture.save).not.toHaveBeenCalled()
      expect(httpFns.delete).not.toHaveBeenCalled()
    } finally {ownerScope.stop()}

  })

  it('普通节点删除拒绝非叶子目标且不部分提交', async () => {
    const grandchild={...node('GRAND-A','孙节点','','APP-A'),kind:'module' as const}
    const parent={...node('PARENT-A','父节点','','APP-A'),kind:'module' as const,children:[grandchild]}
    const root=blueprintRoot([parent],'APP-A'),fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      expect('deleteNode' in getAppProjectBlueprintWorkspace({projectId:'APP-A'})).toBe(false)
      await state.loadBlueprintWorkspaceDataView().then(owner=>owner.loadProjectTree())
      state.removeNodeById(parent.nodeId)
      await nextTick()
      expect(fixture.save).not.toHaveBeenCalled()
    } finally {ownerScope.stop()}
  })

  it('普通节点删除拒绝目标项目身份错配且不部分提交', async () => {
    const leaf={...node('LEAF-MISMATCH','身份错配','','APP-A'),kind:'module' as const}
    const root=blueprintRoot([leaf],'APP-A'),fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      expect('deleteNode' in getAppProjectBlueprintWorkspace({projectId:'APP-A'})).toBe(false)
      await state.loadBlueprintWorkspaceDataView().then(owner=>owner.loadProjectTree())
      state.removeNodeById('OTHER-PROJECT')
      await nextTick()
      expect(fixture.save).not.toHaveBeenCalled()
    } finally {ownerScope.stop()}
  })

  it('普通叶子删除保存失败或结果未知时保留待核验状态且不回退旧 gateway', async () => {
    const leaf={...node('LEAF-A','普通叶子','', 'APP-A'),kind:'module' as const}
    const root=blueprintRoot([leaf],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true},true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      expect('deleteNode' in getAppProjectBlueprintWorkspace({projectId:'APP-A'})).toBe(false)
      const owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      state.removeNodeById(leaf.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.text.includes('已删除')||item.text.includes('删除节点失败'))).toBe(true))
      expect(fixture.save).toHaveBeenCalled()
      expect(owner.hasUnconfirmedSave).toBe(true)
      expect(fixture.save.mock.calls[0]?.[0].changes[0]?.changes.deleted?.map(row=>row['rowid'])).toEqual(['LEAF-A'])
      expect(httpFns.delete).not.toHaveBeenCalled()
      expect(state.statusMessages.value.some(item=>item.text.includes('删除节点失败'))).toBe(true)
      await owner.save()
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.deleted?.map(row=>row['rowid'])).toEqual(['LEAF-A'])
      expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.added).toEqual([])
      expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.changed).toEqual([])
      expect(owner.hasUnconfirmedSave).toBe(false)
      const refreshed=await owner.loadProjectTree()
      expect(refreshed.children?.some(item=>item.nodeId==='LEAF-A')).toBe(false)
    } finally {ownerScope.stop()}
  })

  it('effectScope teardown 后同项目重新 acquire 复用未知 Base_NavigationInfo owner 并沿原命令完成读回', async () => {
    const leaf={...node('LEAF-SCOPE-RECOVERY','作用域恢复叶子','','APP-A'),kind:'module' as const}
    const root=blueprintRoot([leaf],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true},true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const firstScope=effectScope(),first=firstScope.run(()=>useDevState())!
    await first.openEditingProject({projectId:'APP-A'},{force:true})
    const firstOwner=await first.loadBlueprintWorkspaceDataView()
    const runtime=first.blueprintPageRuntime.value
    await firstOwner.loadProjectTree()
    await expect(firstOwner.removeLeafNode({nodeId:leaf.nodeId,projectId:'APP-A',parentNodeId:leaf.parentNodeId})).rejects.toThrow('transport timeout')
    expect(firstOwner.hasUnconfirmedSave).toBe(true)
    firstScope.stop()

    expect(runtime?.destroyed).toBe(false)
    const secondScope=effectScope(),second=secondScope.run(()=>useDevState())!
    try {
      await expect(second.openEditingProject({projectId:'APP-A'},{force:true})).resolves.toBe(true)
      httpFns.scopeToken='different-auth-context'
      expect((await import('@/platform-adapters/lowcode-http')).lowcodeApi.readRequestScope().token).toBe('different-auth-context')
      await expect(second.loadBlueprintWorkspaceDataView()).rejects.toThrow('认证请求作用域已变化')
      httpFns.scopeToken='fixture-token'
      const recoveredOwner=await second.loadBlueprintWorkspaceDataView()
      expect(recoveredOwner).toBe(firstOwner)
      expect(second.blueprintPageRuntime.value).toBe(runtime)
      expect(recoveredOwner.dataSet).toBe(fixture.dataSet)
      expect(recoveredOwner.hasUnconfirmedSave).toBe(true)
      expect(fixture.save).toHaveBeenCalledTimes(1)
      await recoveredOwner.save()
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(recoveredOwner.hasUnconfirmedSave).toBe(false)
      expect((await recoveredOwner.loadProjectTree()).children?.some(item=>item.nodeId===leaf.nodeId)).toBe(false)
    } finally {secondScope.stop()}
  })

  it('删除请求未 settle 时 teardown 保留 owner，回执未知后新 scope 只核验原命令',async()=>{
    const leaf={...node('LEAF-INFLIGHT-SCOPE','in-flight 删除叶子','','APP-A'),kind:'module' as const}
    const root=blueprintRoot([leaf],'APP-A'),fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true},true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const nativeSave=fixture.save.getMockImplementation()!
    let accepted!:()=>void,settle!:()=>void
    const acceptedPromise=new Promise<void>(resolve=>{accepted=resolve})
    const settlePromise=new Promise<void>(resolve=>{settle=resolve})
    fixture.save.mockImplementation(async command=>{
      try{return await nativeSave(command)}catch(error){accepted();await settlePromise;throw error}
    })
    const firstScope=effectScope(),first=firstScope.run(()=>useDevState())!
    await first.openEditingProject({projectId:'APP-A'},{force:true})
    const owner=await first.loadBlueprintWorkspaceDataView(),runtime=first.blueprintPageRuntime.value
    await owner.loadProjectTree()
    const deletion=owner.removeLeafNode({nodeId:leaf.nodeId,projectId:'APP-A',parentNodeId:leaf.parentNodeId})
    await acceptedPromise
    expect(owner.isBusy).toBe(true)
    // Model the narrow acceptance window where mutation state is active before
    // pending/dirty receipt bookkeeping becomes visible to the shell.
    vi.spyOn(owner,'dirty','get').mockReturnValue(false)
    vi.spyOn(owner,'hasPendingBlueprintCommand','get').mockReturnValue(false)
    firstScope.stop()
    expect(runtime?.destroyed).toBe(false)

    const secondScope=effectScope(),second=secondScope.run(()=>useDevState())!
    try{
      await second.openEditingProject({projectId:'APP-A'},{force:true})
      const recovered=await second.loadBlueprintWorkspaceDataView()
      expect(recovered).toBe(owner)
      expect(second.blueprintPageRuntime.value).toBe(runtime)
      expect(recovered.isBusy).toBe(true)
      expect(fixture.save).toHaveBeenCalledOnce()
      settle()
      await expect(deletion).rejects.toThrow('transport timeout')
      expect(recovered.hasUnconfirmedSave).toBe(true)
      await recovered.save()
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(fixture.save.mock.calls.map(call=>call[0].changes[0]?.changes.deleted?.map(row=>row['rowid']))).toEqual([
        ['LEAF-INFLIGHT-SCOPE'],['LEAF-INFLIGHT-SCOPE'],
      ])
      expect(recovered.hasUnconfirmedSave).toBe(false)
      expect((await recovered.loadProjectTree()).children?.some(item=>item.nodeId===leaf.nodeId)).toBe(false)
    }finally{settle();secondScope.stop()}
  })

  it('clean scope teardown 释放 owner，且不同项目 acquire 不串用 DataSet',async()=>{
    const opened:DataSet[]=[]
    blueprintRuntime.load.mockImplementation(async ({projectId,scenarioId}:{projectId:string;scenarioId:string})=>{
      if(scenarioId===DATA_SPACE_CATALOG_SCENARIO_ID)return createDataSpaceCatalogRuntimeDataSet()
      const next=createBlueprintRuntimeDataSet(projectId).dataSet;opened.push(next);return next
    })
    const firstScope=effectScope(),first=firstScope.run(()=>useDevState())!
    await first.openEditingProject({projectId:'APP-A'},{force:true})
    const firstOwner=await first.loadBlueprintWorkspaceDataView(),firstRuntime=first.blueprintPageRuntime.value
    firstScope.stop()
    expect(firstRuntime?.destroyed).toBe(true)

    const secondScope=effectScope(),second=secondScope.run(()=>useDevState())!
    try{
      await second.openEditingProject({projectId:'APP-A'},{force:true})
      const sameProjectOwner=await second.loadBlueprintWorkspaceDataView()
      expect(sameProjectOwner).not.toBe(firstOwner)
      expect(second.blueprintPageRuntime.value).not.toBe(firstRuntime)
      expect(sameProjectOwner.dataSet).not.toBe(opened[0])
      await expect(second.openEditingProject({projectId:'APP-B'},{force:true})).resolves.toBe(true)
      const otherProjectOwner=await second.loadBlueprintWorkspaceDataView()
      expect(otherProjectOwner.projectId).toBe('APP-B')
      expect(otherProjectOwner).not.toBe(sameProjectOwner)
      expect(otherProjectOwner.dataSet).not.toBe(sameProjectOwner.dataSet)
    }finally{secondScope.stop()}
  })

  it('同项目 SPA scope 重叠时拒绝第二个活动 owner lease，旧 scope 清理后可重新 acquire',async()=>{
    const ownerScope=effectScope(),ownerState=ownerScope.run(()=>useDevState())!
    await ownerState.openEditingProject({projectId:'APP-A'},{force:true})
    const original=await ownerState.loadBlueprintWorkspaceDataView()
    const overlappingScope=effectScope(),overlapping=overlappingScope.run(()=>useDevState())!
    try{
      await overlapping.openEditingProject({projectId:'APP-A'},{force:true})
      await expect(overlapping.loadBlueprintWorkspaceDataView()).rejects.toThrow('DEV_SYSTEM_OWNER_LEASE_ACTIVE')
    }finally{overlappingScope.stop()}
    ownerScope.stop()
    const nextScope=effectScope(),next=nextScope.run(()=>useDevState())!
    try{
      await next.openEditingProject({projectId:'APP-A'},{force:true})
      const acquired=await next.loadBlueprintWorkspaceDataView()
      expect(acquired).not.toBe(original)
    }finally{nextScope.stop()}
  })

  it('普通叶子删除明确保存失败时保留 pending-delete 并可沿同一 DataSet 重试', async () => {
    const leaf={...node('LEAF-FAIL','保存失败叶子','','APP-A'),kind:'module' as const}
    const root=blueprintRoot([leaf],'APP-A')
    const fixture=createBlueprintRuntimeDataSet('APP-A',root,{deleteAllowed:true},false,true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const ownerScope=effectScope(),state=ownerScope.run(()=>useDevState())!
    try {
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      expect('deleteNode' in getAppProjectBlueprintWorkspace({projectId:'APP-A'})).toBe(false)
      const owner=await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      state.removeNodeById(leaf.nodeId)
      await vi.waitFor(()=>expect(state.statusMessages.value.some(item=>item.text.includes('删除节点失败'))).toBe(true))
      expect(fixture.save).toHaveBeenCalledTimes(1)
      expect(owner.view.dirtyTracking.hasPendingChanges('LEAF-FAIL')).toBe(true)
      expect(owner.dirty).toBe(true)

      const refreshed=await owner.removeLeafNode({nodeId:leaf.nodeId,projectId:'APP-A',parentNodeId:leaf.parentNodeId})
      expect(fixture.save).toHaveBeenCalledTimes(2)
      expect(owner.dirty).toBe(false)
      expect(refreshed.children?.some(item=>item.nodeId==='LEAF-FAIL')).toBe(false)
    } finally {ownerScope.stop()}
  })

  it('连续选择只允许最后一次请求装载节点，旧请求不触碰工作区', async () => {
    const state = useDevState()
    const root = blueprintRoot([node('alpha-node','Alpha','cfg:alpha'), node('beta-node','Beta','cfg:beta')])
    blueprintRuntimeTrees.set('homepage', root)
    mockBlueprintScenarioFixture(createBlueprintRuntimeDataSet('homepage', root).dataSet)
    httpMock.get.mockImplementation(async (url: string) => url === 'project-blueprint:homepage' ? root : pageFileResponse(url))
    await state.loadBlueprint()
    const owner = await state.loadBlueprintWorkspaceDataView()
    const load = vi.spyOn(owner, 'load')
    const earlier = state.selectNode(state.treeData.value[1]!)
    const latest = state.selectNode(state.treeData.value[0]!)
    await Promise.all([earlier, latest])
    expect(load).not.toHaveBeenCalledWith('beta-node')
    expect(load).toHaveBeenCalledWith('alpha-node')
    expect(state.selectedNode.value?.nodeId).toBe('alpha-node')
    expect(state.activePageId.value).toBe('alpha')
  })

  it('切换左侧节点时触发右侧 blueprintDraft 订阅刷新', async () => {
    const state = useDevState()
    const root=blueprintRoot([node('alpha-node','Alpha','cfg:alpha'),node('beta-node','Beta','cfg:beta')])
    blueprintRuntimeTrees.set('homepage',root)
    mockBlueprintScenarioFixture(createBlueprintRuntimeDataSet('homepage',root).dataSet)
    httpMock.get.mockImplementation(async (url: string) => {
      if (url === 'project-blueprint:homepage') {
        return {
          ...blueprintRoot([]),
          children: [
            node('alpha-node','Alpha','cfg:alpha'),
            node('beta-node','Beta','cfg:beta'),
          ],
        }
      }
      return pageFileResponse(url)
    })

    await state.loadBlueprint()
    const observedEditDtoIds: string[] = []
    const stop = watchEffect(() => {
      observedEditDtoIds.push(state.blueprintDraft.nodeId)
    })

    await state.selectNode(state.treeData.value[1]!)
    await nextTick()
    stop()

    expect(state.selectedNode.value?.nodeId).toBe('beta-node')
    expect(state.activePageId.value).toBe('beta')
    expect(observedEditDtoIds.at(-1)).toBe('beta-node')
  })

  it('初始化页面列表从项目蓝图派生，不请求页面文件清单', async () => {
    const state = useDevState()
    const root=blueprintRoot([
      node('alpha-node','Alpha','cfg:alpha','homepage','Alpha 页面需求'),node('sys-node','System','/system'),
    ])
    blueprintRuntimeTrees.set('homepage',root)
    mockBlueprintScenarioFixture(createBlueprintRuntimeDataSet('homepage',root).dataSet)
    httpMock.get.mockImplementation(async (url: string) => {
      if (url === 'project-blueprint:homepage') {
        return {
          ...blueprintRoot([]),
          children: [
            node('alpha-node','Alpha','cfg:alpha','homepage','Alpha 页面需求'),
            node('sys-node','System','/system'),
          ],
        }
      }
      if (url.includes(':__list')) {
        throw new Error(`unexpected GET ${url}`)
      }
      return pageFileResponse(url)
    })

    await state.initialize()

    expect(state.pageList.value).toEqual([
      expect.objectContaining({
        pageId: 'alpha',
        path: 'cfg:alpha',
        title: 'Alpha',
        nodeId: 'alpha-node',
        description: 'Alpha 页面需求',
        designSurface: 'config-files',
      }),
      expect.objectContaining({
        pageId: 'system',
        path: '/system',
        title: 'System',
        nodeId: 'sys-node',
        designSurface: 'system-page',
      }),
    ])
    expect(httpMock.get).not.toHaveBeenCalledWith('designfile:homepage/__list')
  })

  it('header 保存蓝图属性时只提交选中节点 patch，不整树保存', async () => {
    const state = useDevState()
    const root: ProjectBlueprintTreeData = {
      ...blueprintRoot([]),
      children: [
        node('alpha-node','Alpha','cfg:alpha'),
      ],
    }
    navTreeState.tree = root
    blueprintRuntimeTrees.set('homepage',root)
    const fixture=createBlueprintRuntimeDataSet('homepage',root)
    mockBlueprintScenarioFixture(fixture.dataSet)

    vi.mocked(refreshRoutes).mockImplementation(async (): Promise<RuntimeNavigation> => {
      const updated: ProjectBlueprintTreeData = {
        ...root,
        children: [
          node('alpha-node','Alpha updated','cfg:alpha'),
        ],
      }
      navTreeState.tree = updated
      return {
        title: updated.capability.name,
        childPlacement:'header',
        items: [{ id: 'alpha-node', title: 'Alpha updated', itemKind: 'page', path: '/alpha' }],
      }
    })

    await state.loadBlueprint()
    await state.selectNode(state.selectedNode.value!)
    state.blueprintDraft.navigation!.title = 'Alpha updated'
    const refreshCallsBeforeSave = vi.mocked(refreshRoutes).mock.calls.length

    await state.saveAll()

    expect(vi.mocked(refreshRoutes).mock.calls.length - refreshCallsBeforeSave).toBe(1)
    expect(navTreeState.tree?.children?.[0]?.navigation?.title).toBe('Alpha updated')
    expect(state.project.readBlueprintProjection().tree[0]?.navigation?.title).toBe('Alpha updated')

    expect(fixture.save.mock.calls[0]?.[0].changes[0]?.changes.changed?.map(row=>row['rowid'])).toEqual(['alpha-node'])
    expect(fixture.save.mock.calls[0]?.[0].changes[0]?.changes.changed?.[0]).toMatchObject({FunName:'Alpha updated'})
    expect(httpMock.put).not.toHaveBeenCalledWith('project-blueprint:homepage:nodes:alpha-node:move', expect.anything())
    expect(httpMock.put).not.toHaveBeenCalledWith('project-blueprint:homepage', expect.anything())
    expect(httpMock.post).not.toHaveBeenCalledWith('project-blueprint:homepage', expect.anything())
  })

  it('可打开其他应用模型编辑，保存时不刷新当前 APP 导航', async () => {
    const state = useDevState()
    const delegatedRoot: ProjectBlueprintTreeData = {
      ...blueprintRoot([], 'delegated-app'),
      children: [
        node('delegated-node','Delegated','cfg:delegated-page','delegated-app'),
      ],
    }
    blueprintRuntimeTrees.set('delegated-app',delegatedRoot)
    const fixture=createBlueprintRuntimeDataSet('delegated-app',delegatedRoot)
    mockBlueprintScenarioFixture(fixture.dataSet)

        state.projectPicker.projectId = 'delegated-app'

    await expect(state.openProjectPickerScope()).resolves.toBe(true)
    expect(state.projectId).toBe('delegated-app')
    expect(state.treeData.value[0]?.nodeId).toBe('delegated-node')
    expect(state.activePageId.value).toBe('delegated-page')

    await state.selectNode(state.selectedNode.value!)
    state.blueprintDraft.navigation!.title = 'Delegated updated'
    const refreshCallsBeforeSave = vi.mocked(refreshRoutes).mock.calls.length
    await state.saveAll()

    expect(fixture.save.mock.calls[0]?.[0].changes[0]?.changes.changed?.map(row=>row['rowid'])).toEqual(['delegated-node'])
    expect(fixture.save.mock.calls[0]?.[0].changes[0]?.changes.changed?.[0]).toMatchObject({FunName:'Delegated updated'})
    expect(vi.mocked(refreshRoutes).mock.calls.length).toBe(refreshCallsBeforeSave)
  })

  it('reports pending root readback and retries without a second write',async()=>{
    const fixture=createBlueprintRuntimeDataSet('APP-A',undefined,{addAllowed:true})
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope=effectScope(),state=scope.run(()=>useDevState())!
    try{
      await state.openEditingProject({projectId:'APP-A'},{force:true})
      const view=fixture.dataSet.getView('Base_NavigationInfo')!
      vi.spyOn(view,'refresh').mockRejectedValueOnce(Error('refresh failed'))
      await state.addRootNode()
      expect(state.statusMessages.value.some(message=>message.text.includes('已保存，回读未完成'))).toBe(true)
      await state.addRootNode()
      expect(fixture.save).toHaveBeenCalledOnce()
      expect(state.blueprintWorkspaceDataView.value?.hasPendingRootCreate).toBe(false)
    }finally{scope.stop()}
  })
})
