import {expect, it, vi} from 'vitest'
import {buildRuntimeDataSetPlanText,parseRuntimeDataSetPlanFile} from '@spark-appworks/spark-data'
import {DataSpaceDesignApi} from '@/platform-adapters/api'
import {lowcodeApi, lowcodeHttp,lowcodeBlueprintRecords} from '@/platform-adapters/lowcode-http'
import {assembleLowcodeRuntimeDataSetPlan,loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'
import {executeActionDescriptor} from '../../../../packages/spark-component/src/page/actions/action-executor'

import {mount, flushPromises} from '@vue/test-utils'
import {createMemoryHistory, createRouter} from 'vue-router'
import {createDynamicRouter} from '@spark-appworks/spark-app'
import type {PageRuntime,ProjectBlueprintRecord} from '@spark-appworks/spark-project-model'
import {sha256} from '@spark-appworks/spark-utils'
import {createPageToolDatasetPublicationManifest,createPageToolPublicationManifest,parsePageToolPublicationManifest} from '@spark-appworks/spark-page-delivery'
import {assembleLowcodeRuntimeNavigation,resolveLowcodePageNavigationReceipt} from '@/platform-adapters/application-access/lowcode-navigation'
import {lowcodeNavigationAuthorization} from '@/platform-adapters/resources/shared/navigation-authorization-resource'
import ElementPlus from 'element-plus'
import {FieldText, RendererButton, RendererForm, DisplayText, Spark, SparkPageRenderer} from '@spark-appworks/spark-component'

async function mountTicketPage(runtime:PageRuntime) {
  const registry = Spark.createRegistry()
  registry.register('r-text-display',DisplayText)
  registry.register('r-button',RendererButton)
  registry.register('r-form',RendererForm)
  registry.register('r-text',FieldText)
  const router = createRouter({history:createMemoryHistory(),routes:[{path:'/',component:DisplayText}]})
  await router.push('/')
  const errors:unknown[] = []
  const invoke = vi.fn(async () => ({}))
  const wrapper = mount(SparkPageRenderer,{props:{pageRuntime:runtime,host:{runtime,assertCurrent(){if (runtime.destroyed) throw Error('工单页面已释放')},invoke},
    routeSnapshot:{...router.currentRoute.value,name:router.currentRoute.value.name ?? null},
    onRuntimeError:error=>{errors.push(error)}},global:{plugins:[ElementPlus,Spark.createPlugin({registry}),router],
      stubs:{SparkComponentRenderer:false,'spark-component-renderer':false}}})
  return {wrapper,errors,invoke}
}

async function verifyLookup(runtime:PageRuntime, expected:string, readable:boolean) {
  const {wrapper,errors,invoke} = await mountTicketPage(runtime)
  try {
    await flushPromises()
    expect(errors).toEqual([])
    await vi.waitFor(()=>expect(wrapper.get('.ticket-title').text()).toBe(expected))
    const lookup = runtime.resolveView('TICKETS@Tickets@lookup')
    const key = lookup?.rows[0] ? lookup.getPkKey(lookup.rows[0]) : undefined
    if (key !== undefined) lookup?.setCurrentRowById(key)
    const button = wrapper.get('button')
    expect(button.text()).toBe('办理工单')
    await button.trigger('click')
    await flushPromises()
    if (readable) expect(invoke).toHaveBeenCalledExactlyOnceWith('ticket.open',{key:'K',reference:'source-B-K'},expect.anything())
    else expect(invoke).not.toHaveBeenCalled()
  } finally { wrapper.unmount() }
}

/** 用同一份发布计划分别装配登记和查询实例，按新增回执的正式键重开。 */
export function registerWorkOrderCases(saveScope: (app:string, tenant:string) => void, blueprintRecord: (app:string,page:string,version:string) => ProjectBlueprintRecord) {
  it.each(['allowed','denied','edit pending','revoked','lost receipt','lost readback','hidden reference','masked reference'])('ticket registration hands off only a confirmed key for %s', async mode => {
    const revoked = mode === 'revoked'
    const allowAdd = mode !== 'denied', editPending = mode === 'edit pending' || revoked
    const expected = editPending ? '补充工单' : '已登记工单'
    const lost = mode === 'lost receipt', retry = mode === 'lost readback'
    const count = (editPending && !revoked) || retry ? 5 : 4
    const publishedTitle = revoked ? '登记回读' : expected
    const projectId = 'WORK', scenarioId = 'TICKETS'
    saveScope(projectId,'B')
    const model = {rowid:'MODEL',Name:'Tickets',MetaName:'tickets_physical',DbId:'DB',Type:'数据库表',PrimaryKeyFields:'id'}
    const fields = ['id','title','ticketRef'].map(name => ({rowid:`FIELD-${name}`,dataModelId:'MODEL',type:'dataModel',
      Name:name,FieldType:'varchar',IsOutput:1,IsPKey:name==='id'?1:0}))
    const text = buildRuntimeDataSetPlanText({scenarioId,space:{rowid:scenarioId,Name:'Tickets'},
      models:[model],fields,relations:[],scenarioConfig:{scenarioId,tables:{Tickets:{
        modelBinding:{modelId:'MODEL',modelName:'Tickets'},views:{registration:{commitMode:'staged'},lookup:{}},
      }}}})
    vi.spyOn(lowcodeApi.dataSpace.design,'readSpaceDefinition').mockResolvedValue({dataSpaceId:scenarioId,name:'Tickets'})
    vi.spyOn(lowcodeApi.dataSpace.design,'readModelBatch').mockResolvedValue([DataSpaceDesignApi.projectModel(model,fields,{kind:'source',name:'id'})])
    const request = vi.spyOn(lowcodeHttp,'request').mockRejectedValue(Error('Unexpected ticket request'))
    const reply = (Result:unknown) => ({status:200,statusText:'OK',headers:{},data:{Code:200,Result}})
    const capture = vi.fn<(hash:string)=>void>()
    const design = await assembleLowcodeRuntimeDataSetPlan({projectId,scenarioId,text,assertCurrent:()=>undefined,
      modelBinding:{version:2,capture}})
    design.destroy()
    const modelBindingSha256 = capture.mock.calls[0]?.[0]
    if (!modelBindingSha256) throw Error('缺少工单模型绑定摘要')
    const records = vi.spyOn(lowcodeBlueprintRecords,'readRecords')
    const grants = vi.spyOn(lowcodeNavigationAuthorization,'readNavigationAuthorization')
    const readManifest = vi.spyOn(lowcodeApi.design,'readFileBytes')
    const open = async (pageId:string, foreign = false) => {
      const dataViewKey = `TICKETS@Tickets@${pageId}`
      const rule = pageId === 'registration' ? {type:'r-form',props:{dataViewKey,autoColumns:false},
        children:[{type:'r-text',props:{field:'title',label:'工单标题'}}]}
        : {type:'r-text-display',props:{dataViewKey,dataMember:'currentRow',dataField:'title',textClass:'ticket-title'}}
      const rules = pageId === 'registration' ? [rule,
        {type:'r-button',props:{label:'新增工单',action:'append-row',dataViewKey,setCurrentRowOnSuccess:true,silent:true}},
        {type:'r-button',props:{label:'提交工单',action:'save-dataset',dataViewKey,scenarioId,applyEditingRows:true,views:[{tableName:'Tickets',viewId:'registration'}],silent:true}},
      ] : [rule,{type:'r-button',props:{label:'办理工单',action:'host-command',command:'ticket.open',dataViewKey,
        input:{key:{$rowKey:true},reference:{$row:'ticketRef'}}}}]
      const files = [{fileName:'rule.json',version:2,text:JSON.stringify(rules)},
        {fileName:'script.js',version:3,text:''},{fileName:'style.css',version:4,text:''}] as const
      const nodeId = `node-${pageId}`, target = `cfg:${pageId}`, pointer = 'r=2;s=3;t=4;m=6'
      const record = {nodeId,parentNodeId:'ROOT',projectId,kind:'page' as const,capability:{name:pageId},
        navigation:{title:pageId,target,order:0,publishInMenu:true,showChildren:true,beginGroup:false},
        dataSpace:{scenarioId,models:[]},source:{VersionId:pointer}}
      const authorization = {items:[{id:nodeId,target,targetKind:'cfg' as const,formKey:scenarioId,children:[]}],contexts:[]}
      records.mockResolvedValue([record])
      grants.mockResolvedValue(authorization)
      const manifest = await createPageToolDatasetPublicationManifest({pageId,files,snapshotPlan:true,
        call:{version:1,projectId,nodeId:foreign?'node-lookup':nodeId,mainScenarioId:scenarioId,navigationSha256:await sha256(target)},
        dataset:[{scenarioId,text,sourceRevision:parseRuntimeDataSetPlanFile(text,scenarioId).contentHash,modelBindingSha256,modelBindingVersion:2}]})
      readManifest.mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      const navigation = assembleLowcodeRuntimeNavigation({projectId,applicationName:'工单',navigationRootId:'ROOT',records:[record],authorization})
      const router = createRouter({history:createMemoryHistory(),routes:[]})
      const dynamic = createDynamicRouter({router,pageComponent:SparkPageRenderer,applicationPathPrefix:'/apps/:projectId',
        loadNavigation:async()=>navigation,
        resolvePageNavigationReceipt:command=>resolveLowcodePageNavigationReceipt(command,async commands=>{
          expect(foreign).toBe(false)
          return commands.map(item=>{
            expect(item).toMatchObject({projectId,pageId,versionId:pointer})
            const file = files.find(entry=>entry.fileName===item.fileName)
            if (!file) throw Error('未发布的工具文件')
            return file.text
          })
        }),
        async loadScenario(command) {
          expect(command.source).toMatchObject({mode:'published',publicationRef:pointer,sourceRevision:manifest.sourceRevision})
          expect(command.dataset?.text).toBe(text)
          return loadLowcodeRuntimeScenario(command)
        },
      })
      try {
        await dynamic.registerRoutes()
        await router.push(`/apps/${projectId}${navigation.items.find(item=>item.id===nodeId)?.path}`)
        const page = dynamic.getPageRuntime(router.currentRoute.value)
        if (!page) throw Error('工单页面未装载')
        await page.load()
        return {page,dispose:()=>dynamic.disposePageRuntimes()}
      } catch (error) { dynamic.disposePageRuntimes(); throw error }
    }
    await expect(open('registration',true)).rejects.toThrow('发布清单的项目、节点或场景声明与当前蓝图不一致')
    expect(request).not.toHaveBeenCalled()
    const missing = await open('missing')
    try {
      expect(()=>missing.page.materialize()).toThrow('页面绑定的视图不存在: TICKETS@Tickets@missing')
      expect(request).not.toHaveBeenCalled()
    } finally { missing.dispose() }
    const registration = await open('registration')
    const headers = {'tenant-id':'tenant-B','visit-tenant-id':'tenant-B','X-AppId':projectId,'x-FormKey':scenarioId}
    let key: unknown
    try {
      const dataViewKey = registration.page.materialize().rule[0]?.props?.['dataViewKey']
      if (dataViewKey !== 'TICKETS@Tickets@registration') throw Error('登记绑定错误')
      const view = registration.page.resolveView(dataViewKey)!
      request.mockResolvedValueOnce(reply({primaryKeyField:'id',allowAdd,lingma_sys_key:'ADD-B',data:{Count:0,Items:[]}}))
      await view.loadFromServer()
      const {wrapper,errors} = await mountTicketPage(registration.page)
      try {
        await flushPromises()
        expect(errors).toEqual([])
        const buttons = wrapper.findAll('button')
        expect(buttons.map(button=>button.text())).toEqual(['新增工单','提交工单'])
        await buttons[0]!.trigger('click')
        await flushPromises()
        expect(request).toHaveBeenCalledOnce()
        expect(view.dirtyTracking.hasPendingChanges()).toBe(allowAdd)
        if (!allowAdd) {
          const control = {cancel:false}
          await executeActionDescriptor({action:'append-row',dataViewKey,appendPayload:{title:'恢复工单'},silent:true},{
            getDataSet:id=>registration.page.getDataSet(id) ?? null,getRouter:()=>null,getPageService:()=>null,
            resolveView:id=>registration.page.resolveView(id) ?? null,
          },{control})
          expect(control.cancel).toBe(true)
          expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
          expect(request).toHaveBeenCalledOnce()
          return
        }
        const field = wrapper.getComponent(FieldText)
        expect(field.props('field')).toBe('title')
        const input = field.get('input')
        expect(input.attributes('disabled')).toBeUndefined()
        await input.setValue('恢复工单')
        await flushPromises()
        const pendingId = view.currentRow?.['id']
        if (typeof pendingId !== 'string') throw Error('缺少登记草稿键')
        expect(view.getEditingRow(pendingId)?.['title']).toBe('恢复工单')
        expect(request).toHaveBeenCalledOnce()
        let release = ():void => {}
        const pending = new Promise<void>(resolve=>{release=resolve})
        request.mockReturnValueOnce(pending.then(()=>{
          if (lost) throw Error('lost ticket receipt')
          return reply({maplistadd:[{tickets_physical:[{id:'K',title:'已登记工单'}]}]})
        }))
        if (lost) request.mockResolvedValueOnce(reply({primaryKeyField:'id',allowAdd:true,data:{Count:0,Items:[]}}))
        if (retry) request.mockRejectedValueOnce(Error('lost ticket readback'))
        request.mockResolvedValueOnce(reply({primaryKeyField:'id',allowAdd:true,data:{Count:1,Items:[
          {id:lost?pendingId:'K',title:lost?'恢复工单':'登记回读',lingma_sys_key:'CREATED-B',lingma_sys_params:{r:['id','title'],e:revoked?[]:['title']}},
        ]}}))
        const save = vi.spyOn(registration.page.getDataSet(scenarioId)!,'saveChanges')
        try {
          await Promise.all([buttons[1]!.trigger('click'), buttons[1]!.trigger('click')])
          await vi.waitFor(()=>expect(request).toHaveBeenCalledTimes(2))
          if (editPending) {
            const live = wrapper.getComponent(FieldText).get('input')
            expect(live.attributes('disabled')).toBeUndefined()
            await live.setValue(expected)
            await flushPromises()
            expect(view.getEditingRow(pendingId)?.['title']).toBe(expected)
          }
        } finally { release() }
        if (lost || retry) {
          await vi.waitFor(()=>expect(lost ? view.hasUnconfirmedSave : view.hasPendingSavedRowPermissions).toBe(true))
          await flushPromises()
          expect(request).toHaveBeenCalledTimes(lost ? 2 : 3)
          expect(save).toHaveBeenCalledOnce()
          if (lost) {
            expect(()=>registration.page.assertCanLeave()).toThrow('PAGE_RUNTIME_DIRTY')
            expect(request.mock.calls[1]?.[0]).toMatchObject({headers,data:[{TableName:'Tickets',CrudModel:{
              Added:[{id:pendingId,title:'恢复工单',lingma_sys_key:'ADD-B'}],Changed:[],Deleted:[],
            }}]})
            await buttons[1]!.trigger('click')
            await flushPromises()
            expect(request).toHaveBeenCalledTimes(3)
            expect(request.mock.calls[2]?.[0]).toMatchObject({headers,data:{Table:[
              {Name:'Tickets',Filter:{Field:'id',Operator:'in',ValueFun:{Value:[pendingId]}}},
            ]}})
            expect(view.hasUnconfirmedSave).toBe(true)
            expect(()=>registration.page.assertCanLeave()).toThrow('PAGE_RUNTIME_DIRTY')
          }
          await buttons[1]!.trigger('click')
          await flushPromises()
          expect(request).toHaveBeenCalledTimes(4)
          expect(view.hasUnconfirmedSave).toBe(false)
          expect(view.hasPendingSavedRowPermissions).toBe(false)
          expect(request.mock.calls.at(-1)?.[0]).toMatchObject({headers,data:{Table:[
            {Name:'Tickets',Filter:{Field:'id',Operator:'in',ValueFun:{Value:[lost?pendingId:'K']}}},
          ]}})
          if (lost) {
            expect(view.currentRow).toMatchObject({id:pendingId,title:'恢复工单'})
            expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
            return
          }
        }
        await vi.waitFor(()=>expect(view.rows[0]?.['title']).toBe('登记回读'))
        expect(errors).toEqual([])
        expect(save).toHaveBeenCalledOnce()
        expect(save).toHaveBeenCalledWith(expect.objectContaining({applyEditingRows:true,views:[{tableName:'Tickets',viewId:'registration'}]}))
        await expect(save.mock.results[0]?.value).resolves.toMatchObject({success:true,data:{createdCount:1,savedCount:0,deletedCount:0,failedCount:0}})
        expect(request.mock.calls[1]?.[0]).toMatchObject({headers})
        expect(request.mock.calls[1]?.[0].data).toEqual([{TableName:'Tickets',CrudModel:{
          Added:[{id:pendingId,title:'恢复工单',lingma_sys_key:'ADD-B'}],Changed:[],Deleted:[],
        }}])
        expect(request.mock.calls[2]?.[0]).toMatchObject({headers,data:{PageParam:{size:1},Table:[
          {Name:'Tickets',Filter:{Field:'id',Operator:'in',ValueFun:{Value:['K']}}},
        ]}})
        expect(view.currentRow).toMatchObject({id:'K',title:'登记回读'})
        expect(wrapper.getComponent(FieldText).get('input').element.value).toBe(editPending ? expected : '登记回读')
        if (editPending) {
          expect(view.getEditingRow('K')?.['title']).toBe(expected)
          expect(()=>registration.page.assertCanLeave()).toThrow('PAGE_RUNTIME_DIRTY')
          expect(request).toHaveBeenCalledTimes(3)
          if (revoked) {
            expect(view.fieldAccess(view.currentRow!,'title').write).toBe('denied')
            await buttons[1]!.trigger('click')
            await flushPromises()
            expect(request).toHaveBeenCalledTimes(3)
            expect(()=>registration.page.assertCanLeave()).toThrow('PAGE_RUNTIME_DIRTY')
            await executeActionDescriptor({action:'discard-changes',dataViewKey,target:'all',silent:true},{
              getDataSet:id=>registration.page.getDataSet(id) ?? null,getRouter:()=>null,getPageService:()=>null,
              resolveView:id=>registration.page.resolveView(id) ?? null,
            })
            expect(view.currentRow).toMatchObject({id:'K',title:'登记回读'})
          } else {
            request.mockResolvedValueOnce(reply({maplistedit:[{tickets_physical:[{id:'K',title:expected}]}]}))
            await buttons[1]!.trigger('click')
            await vi.waitFor(()=>expect(save).toHaveBeenCalledTimes(2))
            await expect(save.mock.results[1]?.value).resolves.toMatchObject({success:true,data:{createdCount:0,savedCount:1,failedCount:0}})
            expect(request.mock.calls[3]?.[0]).toMatchObject({headers})
            expect(request.mock.calls[3]?.[0].data).toEqual([{TableName:'Tickets',CrudModel:{
              Added:[],Changed:[{id:'K',title:expected,lingma_sys_key:'CREATED-B'}],Deleted:[],
            }}])
          }
        }
        expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
        key = view.rows[0]?.['id']
        if (key !== 'K') throw Error('新增回执缺少正式工单键')
      } finally { wrapper.unmount() }
    } catch (error) {
      registration.page.dispose()
      throw error
    } finally { registration.dispose() }
    const reopened = await open('lookup')
    try {
      expect(reopened.page.instanceId).not.toBe(registration.page.instanceId)
      const query = reopened.page.resolveView('TICKETS@Tickets@lookup')!
      request.mockResolvedValueOnce(reply({primaryKeyField:'id',allowAdd:false,data:{Count:1,Items:[
        {id:'K',title:publishedTitle,ticketRef:'source-B-K',lingma_sys_key:'READ-B',
          lingma_sys_params:{h:mode==='hidden reference'?['ticketRef']:[],m:mode==='masked reference'?['ticketRef']:[],e:[]}},
      ]}}))
      await query.loadFromServer({filter:{field:'id',operator:'eq',value:key}})
      expect(request).toHaveBeenCalledTimes(count)
      expect(request.mock.calls[count-1]?.[0]).toMatchObject({headers,data:{Table:[{Name:'Tickets',Filter:{Field:'id',Operator:'equal',ValueFun:{Value:'K'}}}]}})
      expect(query.rows[0]).toMatchObject({id:key,title:publishedTitle})
      expect(query.fieldAccess(query.rows[0]!,'title').write).toBe('denied')
      const access = mode==='hidden reference'?'invisible':mode==='masked reference'?'masked':'visible'
      expect(query.fieldAccess(query.rows[0]!,'ticketRef').read).toBe(access)
      query.setCurrentRowById(key)
      await verifyLookup(reopened.page,publishedTitle,access==='visible')
      expect(request).toHaveBeenCalledTimes(count)
    } finally { reopened.dispose() }
  })

  it.each(['A','B'])('requires the original published call for fixed scenario inputs on a shared tool in tenant %s', async tenant => {
    const projectId = 'APP-WORK-ORDERS'
    saveScope(projectId, tenant)
    const scenarioInputText = JSON.stringify({SCENE:{showClosed:false,offset:0}})
    const target = `cfg:TOOL?scenarioInputs=${encodeURIComponent(scenarioInputText)}`
    const base = blueprintRecord(projectId,'TOOL','r=1;s=1;t=1;m=1')
    const ids = ['NODE','SECOND']
    vi.spyOn(lowcodeBlueprintRecords,'readRecords').mockResolvedValue(ids.map(nodeId => ({
      ...base,nodeId,navigation:{...base.navigation!,target},
    })))
    vi.spyOn(lowcodeNavigationAuthorization,'readNavigationAuthorization').mockResolvedValue({
      items:ids.map(id => ({id,target,targetKind:'cfg' as const,formKey:'SCENE',children:[]})),contexts:[],
    })
    const files = [{fileName:'rule.json',version:1,text:'[]'}, {fileName:'script.js',version:1,text:''},
      {fileName:'style.css',version:1,text:''}] as const
    const pagedata = [{scenarioId:'SCENE',version:1,sourceRevision:'proof',text:'{"scenarioId":"SCENE","tables":{}}'}]
    const manifest = (nodeId?: string) => createPageToolPublicationManifest({
      pageId:'TOOL',files,pagedata,...(nodeId ? {call:{version:1 as const,projectId,nodeId,mainScenarioId:'SCENE',navigationSha256}} : {}),
    })
    const navigationSha256 = await sha256(target)
    const read = vi.spyOn(lowcodeApi.design,'readFileBytes')
    const readFiles = vi.fn(async () => ['[]','',''])
    const open = (nodeId:string) => resolveLowcodePageNavigationReceipt({
      projectId,nodeId,pageId:'TOOL',mainScenarioId:'SCENE',scenarioIds:['SCENE'],scenarioInputText,
    },readFiles)
    read.mockResolvedValue(new TextEncoder().encode(JSON.stringify(await manifest())))
    expect((await open('NODE')).state).toBe('IDENTITY_CONFLICT')
    read.mockResolvedValue(new TextEncoder().encode(JSON.stringify(await manifest('NODE'))))
    expect((await open('SECOND')).state).toBe('IDENTITY_CONFLICT')
    expect(readFiles).not.toHaveBeenCalled()
    expect((await open('NODE')).state).toBe('READY')
    expect(readFiles).toHaveBeenCalledOnce()
  })

  it.each(['padded','control','missing','ready'])('工单应用归属 A，B 按本企业来源启用，A 可独立重开 %s', async mode => {
    const projectId = 'WORK', scenarioId = 'TICKETS'
    saveScope(projectId, 'A')
    const model = {rowid:'MODEL',Name:'Tickets',MetaName:'tickets',DbId:'DB',Type:'数据库表',PrimaryKeyFields:'id'}
    const fields = [{rowid:'FIELD',dataModelId:'MODEL',type:'dataModel',Name:'id',FieldType:'varchar',IsOutput:1,IsPKey:1}]
    const text = buildRuntimeDataSetPlanText({scenarioId,space:{rowid:scenarioId,Name:'Tickets'},
      models:[model],fields,relations:[],scenarioConfig:{scenarioId,tables:{Tickets:{
        modelBinding:{modelId:'MODEL',modelName:'Tickets'},views:{default:{}},
      }}}})
    const space = vi.spyOn(lowcodeApi.dataSpace.design,'readSpaceDefinition').mockResolvedValue({dataSpaceId:scenarioId,name:'Tickets'})
    const models = vi.spyOn(lowcodeApi.dataSpace.design,'readModelBatch').mockResolvedValue([DataSpaceDesignApi.projectModel(model,fields,{kind:'source',name:'id'})])
    const request = vi.spyOn(lowcodeHttp,'request').mockRejectedValue(Error('unexpected business query'))
    const capture = vi.fn<(hash:string)=>void>()
    const design = await assembleLowcodeRuntimeDataSetPlan({projectId,scenarioId,text,assertCurrent:()=>undefined,modelBinding:{version:2,capture}})
    design.destroy()
    const manifest = await createPageToolDatasetPublicationManifest({pageId:'query',snapshotPlan:true,
      call:{version:1,projectId,nodeId:'query-node',mainScenarioId:scenarioId,navigationSha256:await sha256('cfg:query')},
      files:[{fileName:'rule.json',version:1,text:'[]'},{fileName:'script.js',version:1,text:''},{fileName:'style.css',version:1,text:''}],
      dataset:[{scenarioId,text,sourceRevision:parseRuntimeDataSetPlanFile(text,scenarioId).contentHash,
        modelBindingVersion:2,modelBindingSha256:capture.mock.calls[0]![0]}]})
    const released = await parsePageToolPublicationManifest(JSON.stringify(manifest))
    const dataset = released.dataset?.[0]
    if (!dataset) throw Error('缺少工单发布计划')
    const published = {projectId,scenarioId,dataset,source:{mode:'published' as const,sourceRevision:released.sourceRevision,
      publicationRef:'r=1;s=1;t=1;m=1',scenarioIds:released.scenarioIds}}
    const open = async (tenant:string) => {
      const ds = await loadLowcodeRuntimeScenario(published)
      try {
        request.mockResolvedValueOnce({status:200,statusText:'OK',headers:{},data:{Code:200,Result:{
          primaryKeyField:'id',data:{Count:1,Items:[{id:'K',lingma_sys_key:'ROW',lingma_sys_params:{r:['id']}}]},
        }}})
        const view = ds.getView('Tickets')!
        await view.loadFromServer({filter:{field:'id',operator:'eq',value:'K'}})
        expect(request.mock.calls.at(-1)?.[0]).toMatchObject({headers:{'tenant-id':tenant,'visit-tenant-id':tenant,'x-FirstFolder':tenant,'X-AppId':projectId}})
        expect(view.rows.map(row=>row['id'])).toEqual(['K'])
      } finally { ds.destroy() }
    }
    saveScope(projectId,'B')
    expect(lowcodeApi.application.get()?.application.enterpriseId).toBe('A')
    space.mockClear()
    models.mockClear()
    if (mode==='padded' || mode==='control') {
      const session = lowcodeApi.session.get()!
      lowcodeApi.session.save({...session,enterprise:{...session.enterprise,shortName:mode==='padded'?' tenant-A ':'tenant\tB'}})
      await expect(loadLowcodeRuntimeScenario(published).then(ds=>ds.destroy())).rejects.toThrow('租户标识格式无效')
      expect(space).not.toHaveBeenCalled()
      expect(models).not.toHaveBeenCalled()
    } else if (mode==='missing') {
      models.mockResolvedValueOnce([])
      await expect(loadLowcodeRuntimeScenario(published).then(ds=>ds.destroy())).rejects.toThrow('PAGE_PUBLICATION_MODEL_BINDING')
    } else await open('tenant-B')
    expect(request).toHaveBeenCalledTimes(mode==='ready'?1:0)
    saveScope(projectId,'A')
    await open('tenant-A')
    expect(request).toHaveBeenCalledTimes(mode==='ready'?2:1)
  })
}
