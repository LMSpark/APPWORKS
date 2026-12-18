import {expect,it,vi} from 'vitest'
import {config,flushPromises,mount} from '@vue/test-utils'
import {defineComponent,h} from 'vue'
import {createMemoryHistory,createRouter} from 'vue-router'
import ElementPlus from 'element-plus'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {DataSpaceRuntimeApi,type DataViewFilterTree} from '@spark-appworks/spark-data'
import {PageRuntime,PageTool,ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {Spark,SparkPageRenderer,registerAllRenderers} from '@spark-appworks/spark-component'
import {preparePublishedSmartBidPageCall} from '@/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call'
import {bidFindingRegistrationResultView} from '@/views/features/application/smart-bid/collaboration/tasks/bid-finding-registration-reader'
import {bidFindingRecheckResultView} from '@/views/features/application/smart-bid/collaboration/tasks/bid-finding-recheck-reader'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {ApiBackend} from '../api-provider/api-provider.fixture'
import {buildFormalModels} from '../structured-config/catalog/structured-config-catalog.fixture'

const app='D8490EC99436A8B9AFDE205BE3153802'
vi.mock('@/platform-adapters/lowcode-http',()=>({lowcodeApi:{
  session:{get:()=>({identity:{userId:'FINDINGS_FIXTURE_USER',enterpriseId:null},enterprise:{id:'ORG'}})},
  readRequestScope:()=>({token:'FINDINGS_FIXTURE_SESSION',headers:{'X-AppId':app}}),
}}))

const scenarios = [
  {action:'registration',mode:'missing-project'}, {action:'recheck',mode:'missing-project'},
  {action:'registration',mode:'mutable'}, {action:'registration',mode:'declared'},
  {action:'registration',mode:'query-context'}, {action:'registration',mode:'original'},
  {action:'recheck',mode:'cascade'}, {action:'recheck',mode:'original'},
  {action:'recheck',mode:'empty'}, {action:'recheck',mode:'reordered'},
] as const

it.each(scenarios)('reads the Page15 $action only by its original request ($mode)',async ({action,mode})=>{
  registerAllRenderers()
  const scenarioId='FINDINGS_SCENARIO', projectId='BID-PROJECT', pageId='smart-bid-collaboration-page15'
  const path=`/apps/${app}/__page/FINDINGS-NODE`, registration=action==='registration'
  const row={rowid:'ORIGINAL-ROW',id:'ORIGINAL-RESULT',projectId,checkRef:'CHECK-1',requestKey:'REQUEST-1',
    requestDigest:'a'.repeat(64),findingId:'FINDING-1',expectedFindingVersion:'VER-1',outcome:'CORRECTED',evidenceRef:'EVIDENCE-1'}
  const query={scenarioId,projectId,...(registration ? {
    findingCheckRef:row.checkRef,findingRegistrationKey:row.requestKey,findingRegistrationDigest:row.requestDigest,
  } : {
    findingId:row.findingId,expectedFindingVersion:row.expectedFindingVersion,
    recheckRequestKey:row.requestKey,recheckRequestDigest:row.requestDigest,
  })}
  const entry=preparePublishedSmartBidPageCall({path,query,meta:{title:'任务问题与复验',type:'config-page',
    nodeId:'FINDINGS-NODE',pageId,blueprintScenarioId:scenarioId,tool:{projectId:app,pageId}}})
  if(!entry)throw Error('Missing Page15 published binding')
  const tool=new PageTool({pageId})
  for(const filename of ['rule.json','script.js','style.css'] as const)
    tool.hydrateFileText(filename,await readFile(resolve('src/views/features/application/smart-bid/collaboration/tasks/page15',filename),'utf8'))
  tool.markLoaded()
  const http=new ApiBackend()
  http.records['CheckFinding']=mode==='empty'?[]:[row]
  const cascade=mode==='cascade'
  if(cascade)http.records['ResultSelection']=[{rowid:'RESULT-SELECTION',wanted:'UNRESOLVED'}]
  const models=buildFormalModels({CheckFinding:Object.keys(row),...(cascade?{ResultSelection:['rowid','wanted']}:{})})
  const viewName=registration?'originalFindingRegistration':'originalRecheckResult'
  const viewConfig=registration?bidFindingRegistrationResultView('rowid'):bidFindingRecheckResultView('rowid')
  const filter:DataViewFilterTree={field:'outcome',operator:'eq',value:'UNRESOLVED'}
  if(!viewConfig.scopeFilter)throw Error('Missing fixture identity scope')
  if(mode==='declared')viewConfig.scopeFilter={logic:'and',filters:[viewConfig.scopeFilter,filter]}
  if(mode==='reordered'&&'logic' in viewConfig.scopeFilter){
    const [first,...rest]=[...viewConfig.scopeFilter.filters].reverse()
    if(!first)throw Error('Missing fixture term')
    viewConfig.scopeFilter={logic:'and',filters:[first,{logic:'and',filters:rest}]}
  }
  const assembler=new LowcodeDataSpaceAssembler(new DataSpaceRuntimeApi({http,
    readScope:()=>({token:'FINDINGS_FIXTURE_SESSION',headers:{'X-AppId':app}})}),http)
  const dataSet=assembler.assemble({config:new ScenarioViewConfig(scenarioId,JSON.stringify({
    scenarioId,tables:{CheckFinding:{modelBinding:{modelId:'CheckFinding-model',modelName:'CheckFinding'},
      views:{default:{autoLoad:false},[viewName]:viewConfig}},
      ...(cascade?{ResultSelection:{modelBinding:{modelId:'ResultSelection-model',modelName:'ResultSelection'},
        views:{default:{autoLoad:false,autoCurrentFirst:true}}}}:{})},
    ...(cascade?{viewCascades:[{parentTable:'ResultSelection',parentViewId:'default',childTable:'CheckFinding',
      childViewId:viewName,autoLoad:false,filterBindings:[{sourceField:'wanted',targetField:'outcome'}]}]}:{}),
  })),space:{dataSpaceId:scenarioId,name:'Page15 results'},models,relations:[]}).dataSet
  const view=dataSet.getView('CheckFinding',viewName)
  if(!view)throw Error('Missing fixture finding result')
  if(mode==='mutable')view.filterExpression=filter
  const runtime=new PageRuntime({tool,scenarioIds:[scenarioId],mainScenarioId:scenarioId,
    scenarioInputs:entry.scenarioInputs,loadScenario:async()=>dataSet})
  const router=createRouter({history:createMemoryHistory(),routes:[{path,component:defineComponent({render:()=>h('div')})}]})
  if(mode==='missing-project')Reflect.deleteProperty(query,'projectId')
  await router.push({path,query})
  await router.isReady()
  await runtime.load()
  if(cascade){
    const parent=dataSet.getView('ResultSelection','default')
    await parent?.refresh()
    expect(parent?.currentRow?.['wanted']).toBe('UNRESOLVED')
  }
  const previous=config.global.stubs,stubs={...previous}
  for(const key of ['SparkComponentRenderer','spark-component-renderer','el-button'])delete stubs[key]
  config.global.stubs=stubs
  const error=vi.fn(),alert=vi.fn(async()=>undefined)
  const host=entry.createHost(runtime)
  const wrapper=mount(SparkPageRenderer,{attachTo:document.body,props:{pageRuntime:runtime,
    host,routeSnapshot:{path,fullPath:router.currentRoute.value.fullPath,name:null,params:{},query,hash:''},
    messageService:{success:vi.fn(),error,warning:vi.fn(),info:vi.fn()},confirmService:{alert,confirm:async()=>true}},
    global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
  try{
    await flushPromises()
    const label=registration?'回查原问题登记':'回查原复验结果'
    const button=wrapper.findAll('button').find(item=>item.text()===label)
    if(mode==='missing-project'){
      expect(button).toBeUndefined()
      expect(http.reads).toHaveLength(0)
      return
    }
    if(!button)throw Error('Missing deployed tool result button')
    if(mode==='original'){
      const command=registration?'bid.tasks.readFindingRegistration':'bid.tasks.readRecheckResult'
      const original={requestKey:row.requestKey,requestDigest:row.requestDigest,...(registration?
        {checkRef:row.checkRef}:{findingId:row.findingId,expectedFindingVersion:row.expectedFindingVersion})}
      for(const field of Object.keys(original)){
        const changed={...original,[field]:field==='requestDigest'?'b'.repeat(64):'OTHER'}
        await expect.soft(host.invoke(command,changed,new AbortController().signal))
          .rejects.toThrow('SMART_BID_ORIGINAL_REQUEST_SCOPE')
      }
      expect(http.reads).toHaveLength(0)
    }
    if(mode==='query-context'){
      const narrowRead=()=>{
        view.events.off('configChanged',narrowRead)
        view.filterExpression=filter
      }
      view.events.on('configChanged',narrowRead)
    }
    await button.trigger('click')
    await vi.waitFor(()=>expect(alert.mock.calls.length+error.mock.calls.length).toBe(1))
    const reads=http.reads.filter(read=>read.table==='CheckFinding')
    expect(http.saves).toHaveLength(0)
    if(mode==='mutable'||mode==='declared'||mode==='query-context'||cascade){
      expect({alerts:alert.mock.calls,reads:reads.length,errors:error.mock.calls}).toMatchObject({
        alerts:[],reads:0,errors:[[expect.stringContaining('ORIGINAL_REGISTRATION_VIEW_REQUIRED')]],
      })
    }else{
      expect(error).not.toHaveBeenCalled()
      expect(reads).toHaveLength(1)
      const expectedState=mode==='empty'?'UNKNOWN':'REGISTERED'
      expect(alert).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(`"state":"${expectedState}"`),
        registration?'原问题登记结果':'原复验结果')
    }
  }finally{
    wrapper.unmount()
    runtime.dispose()
    config.global.stubs=previous
  }
})
