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
import {configurationChannelReadView} from '@/views/features/application/smart-bid/configuration/configuration-channel-reader'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {ApiBackend} from '../api-provider/api-provider.fixture'
import {buildFormalModels} from '../structured-config/catalog/structured-config-catalog.fixture'

const app='D8490EC99436A8B9AFDE205BE3153802'
vi.mock('@/platform-adapters/lowcode-http',()=>({lowcodeApi:{
  session:{get:()=>({identity:{userId:'FIXTURE_USER',enterpriseId:null},enterprise:{id:'ORG'}})},
  readRequestScope:()=>({token:'FIXTURE_SESSION',headers:{'X-AppId':app}}),
}}))

it.each(['mutable-filter','declared-scope','cascade-filter','context-notification','unfiltered-active','unfiltered-disabled','unfiltered-absent','reordered-scope'] as const)(
  'shows Page19 current pointer only for an exact named read (%s)',async mode=>{
    registerAllRenderers()
    const scenarioId='SPACE',projectId='PROJECT',pageId='smart-bid-configuration-page19'
    const path=`/apps/${app}/fixture`
    const row={rowid:'CHANNEL',kind:'template',key:'PROPOSAL',scope:'PROJECT',scopeId:projectId,
      version:'P3',state:mode==='unfiltered-active'?'ACTIVE':'DISABLED',hash:'a'.repeat(64)}
    const query={scenarioId,projectId,configurationKind:row.kind,configurationKey:row.key}
    const entry=preparePublishedSmartBidPageCall({path,query,meta:{title:'配置编审与启用',type:'config-page',
      nodeId:'NODE',pageId,blueprintScenarioId:scenarioId,tool:{projectId:app,pageId}}})
    if(!entry)throw Error('Missing published Page19 binding')
    const tool=new PageTool({pageId})
    for(const filename of ['rule.json','script.js','style.css'] as const)
      tool.hydrateFileText(filename,await readFile(resolve('src/views/features/application/smart-bid/configuration/page19',filename),'utf8'))
    tool.markLoaded()
    const http=new ApiBackend()
    http.records['ConfigChannel']=mode==='unfiltered-absent'?[]:[row]
    const withCascade=mode==='cascade-filter'
    if(withCascade)http.records['ChannelSelection']=[{rowid:'SELECTION',wanted:'ACTIVE'}]
    const models=buildFormalModels({ConfigChannel:Object.keys(row),...(withCascade?{ChannelSelection:['rowid','wanted']}:{})})
    const viewConfig=configurationChannelReadView('rowid')
    const predicate:DataViewFilterTree={field:'state',operator:'eq',value:'ACTIVE'}
    if(!viewConfig.scopeFilter)throw Error('Missing fixture channel scope')
    if(mode==='declared-scope')viewConfig.scopeFilter={logic:'and',filters:[viewConfig.scopeFilter,predicate]}
    if(mode==='reordered-scope'&&'logic' in viewConfig.scopeFilter)
      viewConfig.scopeFilter={logic:'and',filters:[...viewConfig.scopeFilter.filters].reverse()}
    const assemble=new LowcodeDataSpaceAssembler(new DataSpaceRuntimeApi({http,
      readScope:()=>({token:'FIXTURE_SESSION',headers:{'X-AppId':app}})}),http)
    const dataSet=assemble.assemble({config:new ScenarioViewConfig(scenarioId,JSON.stringify({
      scenarioId,tables:{ConfigChannel:{modelBinding:{modelId:'ConfigChannel-model',modelName:'ConfigChannel'},
        views:{default:{autoLoad:false},currentChannel:viewConfig}},
        ...(withCascade?{ChannelSelection:{modelBinding:{modelId:'ChannelSelection-model',modelName:'ChannelSelection'},
          views:{default:{autoLoad:false,autoCurrentFirst:true}}}}:{})},
      ...(withCascade?{viewCascades:[{parentTable:'ChannelSelection',parentViewId:'default',childTable:'ConfigChannel',
        childViewId:'currentChannel',autoLoad:false,filterBindings:[{sourceField:'wanted',targetField:'state'}]}]}:{}),
    })),space:{dataSpaceId:scenarioId,name:'Page19 channel'},models,relations:[]}).dataSet
    const view=dataSet.getView('ConfigChannel','currentChannel')!
    if(mode==='mutable-filter')view.filterExpression=predicate
    const runtime=new PageRuntime({tool,scenarioIds:[scenarioId],mainScenarioId:scenarioId,
      scenarioInputs:entry.scenarioInputs,loadScenario:async()=>dataSet})
    const router=createRouter({history:createMemoryHistory(),routes:[{path,component:defineComponent({render:()=>h('div')})}]})
    await router.push({path,query})
    await router.isReady()
    await runtime.load()
    if(withCascade){
      const parent=dataSet.getView('ChannelSelection')!
      await parent.refresh()
      expect(parent.currentRow?.['wanted']).toBe('ACTIVE')
    }
    const previous=config.global.stubs,stubs={...previous}
    for(const key of ['SparkComponentRenderer','spark-component-renderer','el-button'])delete stubs[key]
    config.global.stubs=stubs
    const error=vi.fn(),alert=vi.fn(async()=>undefined)
    const wrapper=mount(SparkPageRenderer,{attachTo:document.body,props:{pageRuntime:runtime,
      host:entry.createHost(runtime),routeSnapshot:{path,fullPath:router.currentRoute.value.fullPath,name:null,params:{},query,hash:''},
      messageService:{success:vi.fn(),error,warning:vi.fn(),info:vi.fn()},confirmService:{alert,confirm:async()=>true}},
      global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
    try{
      await flushPromises()
      const button=wrapper.findAll('button').find(item=>item.text()==='读取当前配置指针')
      if(!button)throw Error('Missing published Page19 current pointer button')
      if(mode==='context-notification'){
        const addFilter=()=>{
          view.events.off('configChanged',addFilter)
          view.filterExpression=predicate
        }
        view.events.on('configChanged',addFilter)
      }
      await button.trigger('click')
      await vi.waitFor(()=>expect(alert.mock.calls.length+error.mock.calls.length).toBe(1))
      expect(http.saves).toHaveLength(0)
      const refused = mode==='mutable-filter'||mode==='declared-scope'||withCascade||mode==='context-notification'
      const channelReads=http.reads.filter(read=>read.table==='ConfigChannel')
      if(refused){
        expect({alerts:alert.mock.calls,channelReads:channelReads.length,errors:error.mock.calls}).toMatchObject({
          alerts:[],channelReads:0,errors:[[expect.stringContaining('CONFIGURATION_CHANNEL_SCOPE')]],
        })
      }else{
        expect(error).not.toHaveBeenCalled()
        const expectedState=mode==='unfiltered-absent'?'MISSING':mode==='unfiltered-active'?'ACTIVE':'DISABLED'
        expect(alert).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(`"state":"${expectedState}"`),'当前配置指针')
        expect(channelReads).toHaveLength(1)
      }
    }finally{
      wrapper.unmount()
      runtime.dispose()
      config.global.stubs=previous
    }
  },
)
