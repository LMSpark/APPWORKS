import {DataSet,DataViewLocalQuery} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import type {PageServiceCapability} from '@spark-appworks/spark-component'
import {expect,vi} from 'vitest'
import {sha256} from '@spark-appworks/spark-utils'
import {defineComponent} from 'vue'
import {mount} from '@vue/test-utils'
import {createMemoryHistory,createRouter} from 'vue-router'
import ElementPlus from 'element-plus'
import {Spark,SparkPageRenderer,registerAllRenderers} from '@spark-appworks/spark-component'
import {PageRuntimePool} from '../../../../packages/spark-app/src/router/page-runtime-pool'
import {createBusinessFileHost} from '@/platform-adapters/resources/shared/business-file-host'

type BusinessFileTest = {
  projectId:string
  command:string
  input:Record<string,string>
  ui:Pick<PageServiceCapability,'showConfirm'|'browseFiles'|'downloadFile'>
  evidence?:string|(()=>string)
  targetLog?:()=>string
  targetKeys?:readonly string[]
  sourcePage?:string
  params?:string
  onPage?:(keys:string[],logId:string)=>string[]
}

export const binding = {dataViewKey:'D1@Order@default',tagId:'TAG'}
export const permitted = {rowid:'TAG',hasPermission:true,status:1}
export function menuGrant(tag:unknown = permitted) {
  return {Code:200,Type:'success',Result:{Count:1,Items:[{rowid:'NODE',conid:'D1',permCodes:[tag]}]}}
}

export async function businessPage(options:BusinessFileTest) {
  const {projectId,command,input,ui}=options
  const {ds,view}=makeBusinessData(options)
  const runtime = new PageRuntime({pageId:'T1',scenarioIds:['D1'],mainScenarioId:'D1',loadScenario:async()=>ds})
  await runtime.load()
  await view.refresh()
  view.setCurrentRow(view.rows[0]!)
  const rule = JSON.stringify([{type:'r-space',children:[{type:'r-button',props:{action:'host-command',command,input}}]}])
  const source = {runtime,projectId,nodeId:'NODE',scenarioId:'D1',readRule:()=>rule,verifyEntry:async()=>undefined}
  const host = createBusinessFileHost(source,()=>({...ui,showPrompt:async()=>options.sourcePage??null}))
  const controller = new AbortController()
  const run = async () => host.invoke(command,input,controller.signal)
  return {runtime,view,host,run,controller}
}

type BusinessFixtureOptions=Pick<BusinessFileTest,'evidence'|'targetLog'|'targetKeys'|'onPage'|'params'>
export function makeBusinessData({evidence,targetLog,targetKeys,onPage,params}:BusinessFixtureOptions={}) {
  const row = {orderId:'O1',sourceLog:'L2',targetOrder:'O27',folder:'original/01',receipt:typeof evidence==='string'?evidence:'',params:params??'{"p":1}',values:'{"dict":{"v":1}}'}
  const fields = Object.keys(row)
  const ds=DataSet.fromJson({scenarioId:'D1',tables:{Receipt:{
    resourceType:'static-data',columns:['rowId','reportId','version','fileName','sha256','receipt'].map(name=>({name,type:'string'})),
    views:{default:{autoLoad:false}},
  },WorkflowSteps:{
    resourceType:'static-data',columns:['definitionId','instanceId','id','nodeId','startExecutionId','eventState','status','input','output','eventOutput']
      .map(name=>({name,type:'string'})),views:{default:{autoLoad:false}},
  },Order:{
    resourceType:'database-table',resourceId:'orders',modelBinding:{modelId:'M1',modelName:'Order'},
    columns:fields.map(name=>({name,type:'string',isPrimaryKey:name==='orderId'})),views:{default:{autoLoad:false}},
  }}})
  const view=ds.getView('Order')!
  view.fieldProjection=fields.map((field,i)=>({fieldId:`F${i+1}`,resourceFieldId:`F${i+1}`,source:'resource',resourceField:field,
    viewField:field,type:'string',label:field,output:true,primaryKey:field==='orderId',sortOrder:0,sortDirection:null,group:0,
    distinct:false,value:'',valueFunction:'',expression:''}))
  view.bindQueryExecutor({executeQuery:async owner=>{
    const existing={...row,receipt:typeof evidence==='function'?evidence():row.receipt,sourceLog:targetLog?.()??row.sourceLog}
    const filter=owner.filterExpression
    const all=(targetKeys??(filter && targetLog?['O1']:['O1','O2'])).map(orderId=>({...existing,orderId}))
    let matches=all
    if(filter && 'filters' in filter && onPage){
      const [log,keys]=filter.filters
      if(filter.logic!=='and'||filter.filters.length!==2||!log||!keys||
        !('field' in log)||log.field!=='sourceLog'||log.operator!=='eq'||typeof log.value!=='string' ||
        !('field' in keys)||keys.field!=='orderId'||keys.operator!=='in'||!Array.isArray(keys.value))throw Error('未按原日志和本页主键下推')
      matches=onPage(keys.value.map(String),log.value).map(orderId=>({...existing,orderId}))
    }else if(filter && 'field' in filter && filter.field==='orderId')matches=all.filter(row=>row.orderId===filter.value)
    const rows=matches.slice((owner.page-1)*owner.pageSize,owner.page*owner.pageSize)
    return DataViewLocalQuery.readonlyResult({
      view:owner,primaryKey:'orderId',params:{},fields:new Set(fields),rows,serverTotal:matches.length,guard:()=>undefined,
    })
  }})
  return {ds,view}
}

/** 原始任务号只通过登记的业务别名读取，模型和物理表分别命名。 */
type PublishedButton=BusinessFileTest & {
  label:string
  resultDataViewKey:string
  resultPath:string
}

/** 用应用运行池装载三文件，点击真实按钮后交给各业务用例检查结果视图。 */
export async function publishedBusinessButton(options:PublishedButton) {
  registerAllRenderers()
  const {projectId,command,input,ui,resultPath,resultDataViewKey,label}=options
  const tool={projectId,pageId:'TOOL'}
  const rule=JSON.stringify([{type:'r-button',id:'action',props:{label,action:'host-command',command,input,resultDataViewKey,resultPath}}])
  const files=[{fileName:'rule.json',version:1,text:rule},{fileName:'script.js',version:1,text:''},{fileName:'style.css',version:1,text:''}] as const
  const fileProofs=await Promise.all(files.map(async({fileName,version,text})=>({fileName,version,sha256:await sha256(text)})))
  const publication={publicationRef:'P1',assertCurrent:()=>{},manifest:{schemaVersion:2 as const,pageId:'TOOL',sourceRevision:'R1',scenarioIds:['D1'],
    dataset:[{scenarioId:'D1',fileName:'D1.dataset.json',sha256:'proof',sourceRevision:'plan'}],files:fileProofs}}
  const router=createRouter({history:createMemoryHistory(),routes:[{path:'/orders',component:defineComponent({}),meta:{type:'config-page',nodeId:'NODE',blueprintScenarioId:'D1',tool}}]})
  await router.push('/orders')
  const recheck=vi.fn(async()=>undefined)
  const {ds,view}=makeBusinessData(options)
  const pool=new PageRuntimePool({pageComponent:SparkPageRenderer,readPageFile:undefined,readCurrentRoute:()=>router.currentRoute.value,
    readNavTree:()=>({projectId,title:'App',childPlacement:'header',items:[{id:'NODE',title:'Order',path:'/orders',tool,blueprintScenarioId:'D1'}]}),
    refreshRoutes:async()=>undefined,resolvePageNavigationReceipt:async()=>({state:'READY',publication,files,recheck,assertCurrent(){}}),
    loadScenario:async()=>ds,createPublishedHost:source=>createBusinessFileHost(source,()=>({...ui,showPrompt:async()=>null})),
  })
  const component=pool.getPageRuntimeView(router.currentRoute.value)
  if(!component)throw Error('missing view')
  const wrapper=mount(component,{global:{plugins:[router,Spark.createPlugin(),ElementPlus],stubs:{SparkComponentRenderer:false,'spark-component-renderer':false}}})
  try{
    await vi.waitFor(()=>expect(wrapper.text()).toContain(label),{timeout:3000})
    await view.refresh()
    view.setCurrentRow(view.rows[0]!)
    await wrapper.get('button').trigger('click')
    return {ds,view,recheck,again:()=>wrapper.get('button').trigger('click'),dispose(){wrapper.unmount();pool.invalidatePageRuntimes()}}
  } catch (error) {
    wrapper.unmount()
    pool.invalidatePageRuntimes()
    throw error
  }
}

export function orderRegistration() {
  return {id:'M1',name:'Order',metaName:'Order',sourceName:'orders',sourceType:'table',sourceId:'D1',sourceTableId:'T1',primaryKey:'orderId',
    fields:[{id:'F1',modelId:'M1',name:'order_id',canonicalName:'orderId',primaryKey:true,output:true,computed:false},
      {id:'F2',modelId:'M1',name:'lingma_sys_task_id',canonicalName:'sourceLog',primaryKey:false,output:true,computed:false}]}
}
