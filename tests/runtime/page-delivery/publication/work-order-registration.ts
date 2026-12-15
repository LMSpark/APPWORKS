import {expect, it, vi} from 'vitest'
import {buildRuntimeDataSetPlanText} from '@spark-appworks/spark-data'
import {DataSpaceDesignApi} from '@/platform-adapters/api'
import {lowcodeApi, lowcodeHttp} from '@/platform-adapters/lowcode-http'
import {assembleLowcodeRuntimeDataSetPlan} from '@/platform-adapters/data-space/runtime'
import {executeActionDescriptor} from '../../../../packages/spark-component/src/page/actions/action-executor'

import {mount, flushPromises} from '@vue/test-utils'
import {createMemoryHistory, createRouter} from 'vue-router'
import {PageRuntime, PageTool} from '@spark-appworks/spark-project-model'
import {DisplayText, Spark, SparkPageRenderer} from '@spark-appworks/spark-component'

async function verifyLookup(runtime:PageRuntime) {
  const registry = Spark.createRegistry()
  registry.register('r-text-display',DisplayText)
  const router = createRouter({history:createMemoryHistory(),routes:[{path:'/',component:DisplayText}]})
  await router.push('/')
  const errors:unknown[] = []
  const wrapper = mount(SparkPageRenderer,{props:{pageRuntime:runtime,
    routeSnapshot:{...router.currentRoute.value,name:router.currentRoute.value.name ?? null},
    onRuntimeError:error=>{errors.push(error)}},global:{plugins:[Spark.createPlugin({registry}),router],
      stubs:{SparkComponentRenderer:false,'spark-component-renderer':false}}})
  try {
    await flushPromises()
    expect(errors).toEqual([])
    await vi.waitFor(()=>expect(wrapper.get('.ticket-title').text()).toBe('已登记工单'))
  } finally { wrapper.unmount() }
}

/** 用同一份发布计划分别装配登记和查询实例，按新增回执的正式键重开。 */
export function registerWorkOrderCases(saveScope: (app:string, tenant:string) => void) {
  it.each([true,false])('ticket registration hands off only a confirmed key with allowAdd=%s', async allowAdd => {
    const projectId = 'WORK', scenarioId = 'TICKETS'
    saveScope(projectId,'B')
    const model = {rowid:'MODEL',Name:'Tickets',MetaName:'tickets_physical',DbId:'DB',Type:'数据库表',PrimaryKeyFields:'id'}
    const fields = ['id','title'].map(name => ({rowid:`FIELD-${name}`,dataModelId:'MODEL',type:'dataModel',
      Name:name,FieldType:'varchar',IsOutput:1,IsPKey:name==='id'?1:0}))
    const text = buildRuntimeDataSetPlanText({scenarioId,space:{rowid:scenarioId,Name:'Tickets'},
      models:[model],fields,relations:[],scenarioConfig:{scenarioId,tables:{Tickets:{
        modelBinding:{modelId:'MODEL',modelName:'Tickets'},views:{registration:{commitMode:'staged'},lookup:{}},
      }}}})
    vi.spyOn(lowcodeApi.dataSpace.design,'readSpaceDefinition').mockResolvedValue({dataSpaceId:scenarioId,name:'Tickets'})
    vi.spyOn(lowcodeApi.dataSpace.design,'readModelBatch').mockResolvedValue([DataSpaceDesignApi.projectModel(model,fields,'id')])
    const request = vi.spyOn(lowcodeHttp,'request').mockRejectedValue(Error('Unexpected ticket request'))
    const reply = (Result:unknown) => ({status:200,statusText:'OK',headers:{},data:{Code:200,Result}})
    const open = async (pageId:string) => {
      const tool = new PageTool({pageId})
      const dataViewKey = `TICKETS@Tickets@${pageId}`
      const rule = pageId === 'registration' ? {type:'r-form',props:{dataViewKey}}
        : {type:'r-text-display',props:{dataViewKey,dataMember:'currentRow',dataField:'title',textClass:'ticket-title'}}
      tool.hydrateFileText('rule.json',JSON.stringify([rule]))
      tool.hydrateFileText('script.js','')
      tool.hydrateFileText('style.css','')
      tool.markLoaded()
      const page = new PageRuntime({tool,scenarioIds:[scenarioId],mainScenarioId:scenarioId,
        loadScenario:()=>assembleLowcodeRuntimeDataSetPlan({projectId,scenarioId,text,assertCurrent:()=>undefined})})
      await page.load()
      return page
    }
    const missing = await open('missing')
    try {
      expect(()=>missing.materialize()).toThrow('页面绑定的视图不存在: TICKETS@Tickets@missing')
      expect(request).not.toHaveBeenCalled()
    } finally { missing.dispose() }
    const registration = await open('registration')
    const headers = {'tenant-id':'tenant-B','visit-tenant-id':'tenant-B','X-AppId':projectId,'x-FormKey':scenarioId}
    let key: unknown
    try {
      const dataViewKey = registration.materialize().rule[0]?.props?.['dataViewKey']
      if (dataViewKey !== 'TICKETS@Tickets@registration') throw Error('登记绑定错误')
      const view = registration.resolveView(dataViewKey)!
      request.mockResolvedValueOnce(reply({primaryKeyField:'id',allowAdd,lingma_sys_key:'ADD-B',data:{Count:0,Items:[]}}))
      await view.loadFromServer()
      const control = {cancel:false}
      await executeActionDescriptor({action:'append-row',dataViewKey,appendPayload:{title:'恢复工单'},silent:true},{
        getDataSet:id=>registration.getDataSet(id) ?? null,getRouter:()=>null,getPageService:()=>null,
        resolveView:id=>registration.resolveView(id) ?? null,
      },{control})
      expect(request).toHaveBeenCalledOnce()
      expect(control.cancel).toBe(!allowAdd)
      expect(view.dirtyTracking.hasPendingChanges()).toBe(allowAdd)
      if (!allowAdd) return
      request.mockResolvedValueOnce(reply({maplistadd:[{tickets_physical:[{id:'K',title:'已登记工单'}]}]}))
      request.mockResolvedValueOnce(reply({primaryKeyField:'id',allowAdd:true,data:{Count:1,Items:[
        {id:'K',title:'登记回读',lingma_sys_key:'CREATED-B',lingma_sys_params:{r:['id','title'],e:['title']}},
      ]}}))
      await expect(view.saveChanges()).resolves.toMatchObject({success:true,data:{createdCount:1,savedCount:0,deletedCount:0,failedCount:0}})
      expect(request.mock.calls[1]?.[0]).toMatchObject({headers})
      expect(request.mock.calls[1]?.[0].data).toEqual([{TableName:'Tickets',CrudModel:{
        Added:[{id:expect.any(String),title:'恢复工单',lingma_sys_key:'ADD-B'}],Changed:[],Deleted:[],
      }}])
      expect(request.mock.calls[2]?.[0]).toMatchObject({headers,data:{PageParam:{size:1},Table:[
        {Name:'Tickets',Filter:{Field:'id',Operator:'in',ValueFun:{Value:['K']}}},
      ]}})
      expect(view.rows[0]).toMatchObject({title:'登记回读'})
      key = view.rows[0]?.['id']
      if (key !== 'K') throw Error('新增回执缺少正式工单键')
    } finally { registration.dispose() }
    const reopened = await open('lookup')
    try {
      expect(reopened.instanceId).not.toBe(registration.instanceId)
      const query = reopened.resolveView('TICKETS@Tickets@lookup')!
      request.mockResolvedValueOnce(reply({primaryKeyField:'id',allowAdd:false,data:{Count:1,Items:[
        {id:'K',title:'已登记工单',lingma_sys_key:'READ-B',lingma_sys_params:{r:['id','title'],e:[]}},
      ]}}))
      await query.loadFromServer({filter:{field:'id',operator:'eq',value:key}})
      expect(request).toHaveBeenCalledTimes(4)
      expect(request.mock.calls[3]?.[0]).toMatchObject({headers,data:{Table:[{Name:'Tickets',Filter:{Field:'id',Operator:'equal',ValueFun:{Value:'K'}}}]}})
      expect(query.rows[0]).toMatchObject({id:key,title:'已登记工单'})
      expect(query.fieldAccess(query.rows[0]!,'title').write).toBe('denied')
      query.setCurrentRowById(key)
      await verifyLookup(reopened)
      expect(request).toHaveBeenCalledTimes(4)
    } finally { reopened.dispose() }
  })
}
