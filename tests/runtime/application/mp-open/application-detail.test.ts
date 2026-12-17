import {describe, expect, it, vi} from 'vitest'
import {mount, flushPromises} from '@vue/test-utils'
import {createMemoryHistory, createRouter} from 'vue-router'
import ElementPlus from 'element-plus'
import {RendererTable, RendererForm, Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import {bindDataSetReadonlyCommandQuery, DataSet, type DataRow} from '@spark-appworks/spark-data'
import Applications from '@/views/features/integration/mp-open/ui/application-page.vue'
import Detail from '@/views/features/integration/mp-open/ui/application-detail.vue'
import {applicationPageScope, detailFields} from '@/views/features/integration/mp-open/ui/application-fields'

const scenarioLoader=vi.hoisted(()=>vi.fn())
vi.mock('@/platform-adapters/data-space/runtime',()=>({loadLowcodeRuntimeScenario:scenarioLoader}))
registerAllRenderers()
const {scenarioId,modelName,workingPlanRoute}=applicationPageScope
const application={id:42,authorizer_appid:'APP-A',user_version:'1.2',status:'PENDING'}
function scenario(load:()=>Promise<DataRow[]>){
  const dataSet=DataSet.fromJson({scenarioId,tables:{[modelName]:{
    resourceType:'service-query',resourceId:modelName,
    columns:Object.keys(detailFields).map(name=>({name,type:name==='id'?'number':'string',isPrimaryKey:name==='id'})),
    views:{default:{}},
  }}})
  const view=dataSet.getView(modelName)!
  bindDataSetReadonlyCommandQuery(view,{resource:{resourceType:'service-query',resourceId:modelName},guard:()=>{},
    loadPage:async()=>{const rows=await load();return {rows,total:rows.length}}})
  scenarioLoader.mockResolvedValueOnce(dataSet)
  return view
}
async function open(load:()=>Promise<DataRow[]>){
  scenarioLoader.mockReset()
  const list=scenario(async()=>[{...application,id:41},{...application}])
  const detail=scenario(load)
  const path=`/apps/D99A1DCE9894698799101EFD70F8FC76${workingPlanRoute}`
  const router=createRouter({history:createMemoryHistory(),routes:[{path,component:Applications,meta:{
    nodeId:scenarioId,blueprintScenarioId:scenarioId,systemPageIdentityState:'resolved',
  }}]})
  await router.push(path)
  const wrapper=mount(Applications,{global:{plugins:[router,ElementPlus,Spark.createPlugin()],
    stubs:{RendererDialog:{template:'<div><slot /></div>'}}}})
  try{
    await vi.waitFor(()=>expect(list.rows).toHaveLength(2))
    const node=wrapper.getComponent(RendererTable).props('actions')?.children?.[0]
    const action=typeof node==='object'?node.props?.['onClick']:undefined
    if(typeof action!=='function')throw Error('Missing detail action')
    list.setCurrentRow(list.rows[0]!)
    action(list.rows[1])
    await flushPromises()
    return {wrapper,list,detail}
  }catch(error){wrapper.unmount();throw error}
}
describe('安装申请原次详情',()=>{
  it.each([0,2])('详情返回 %i 条时不展示首条',async count=>{
    const f=await open(async()=>Array.from({length:count},(_,i)=>({...application,id:42+i})))
    try{
      expect(f.wrapper.getComponent(Detail).findComponent(RendererForm).exists()).toBe(false)
    }finally{f.wrapper.unmount()}
  })
  it('详情独立重查后重新核对原版本',async()=>{
    let version='1.2'
    const f=await open(async()=>[{...application,user_version:version}])
    try{
      const detail=f.wrapper.getComponent(Detail)
      expect(detail.findComponent(RendererForm).exists()).toBe(true)
      version='2.0'
      await f.detail.refresh()
      await flushPromises()
      expect(detail.findComponent(RendererForm).exists()).toBe(false)
      expect(detail.text()).toContain('账号或版本已变化')
    }finally{f.wrapper.unmount()}
  })
  it('按触发行区分同账号同版本两笔申请，允许审批状态推进',async()=>{
    const f=await open(async()=>[{...application,status:'APPROVED',external_template_id:'T-7'}])
    try{
      expect(f.detail.filterExpression).toMatchObject({field:'id',operator:'eq',value:42})
      expect(f.detail.currentRow).toMatchObject({id:42,status:'APPROVED',external_template_id:'T-7'})
      expect(f.wrapper.getComponent(Detail).findComponent(RendererForm).exists()).toBe(true)
    }finally{f.wrapper.unmount()}
  })
  it.each([{id:41},{authorizer_appid:'APP-B'},{user_version:'1.3'}])('拒绝不匹配的详情 %o',async patch=>{
    const f=await open(async()=>[{...application,...patch}])
    try{
      expect(f.wrapper.getComponent(Detail).findComponent(RendererForm).exists()).toBe(false)
      expect(f.wrapper.getComponent(Detail).text()).toContain('无法按原申请键确认唯一详情')
    }finally{f.wrapper.unmount()}
  })
  it('列表同键重查后释放仍在读取的详情',async()=>{
    let finish=()=>{}
    const pending=new Promise<DataRow[]>(resolve=>{finish=()=>resolve([{...application}])})
    const f=await open(()=>pending)
    try{
      expect(f.wrapper.findComponent(Detail).exists()).toBe(true)
      await f.list.refresh()
      await flushPromises()
      expect(f.detail.destroyed).toBe(true)
      finish()
      await flushPromises()
      expect(f.wrapper.findComponent(Detail).exists()).toBe(false)
      expect(scenarioLoader).toHaveBeenCalledTimes(2)
    }finally{finish();f.wrapper.unmount()}
  })
})
