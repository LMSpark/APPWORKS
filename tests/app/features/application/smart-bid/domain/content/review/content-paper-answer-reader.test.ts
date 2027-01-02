import {expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {createContentReviewScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-review-script-host'
import {readRegisteredPaperAnswer} from '@/views/features/application/smart-bid/authoring/model/review/content-paper-answer-reader'
import {contentProductionReviewScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/production/production-scenario-views'
import rule from '@/views/features/application/smart-bid/authoring/page12/rule.json?raw'
import {PageRuntime,PageTool} from '@spark-appworks/spark-project-model'
import {Spark,SparkPageRenderer,registerAllRenderers} from '@spark-appworks/spark-component'
import {config,flushPromises,mount} from '@vue/test-utils'
import {createMemoryHistory,createRouter} from 'vue-router'
import ElementPlus from 'element-plus'
import {preparePublishedSmartBidPageCall} from '@/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call'

vi.mock('@/platform-adapters/lowcode-http',()=>({lowcodeApi:{
 session:{get:()=>({identity:{userId:'REVIEWER',enterpriseId:null},enterprise:{id:'ORG'}})},
 readRequestScope:()=>({token:'FIXTURE_SESSION',headers:{'X-AppId':'D8490EC99436A8B9AFDE205BE3153802'}}),
}}))
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('requires the exact registered copy and page before returning the original observed value',async()=>{
 const row={id:'OBS',projectId:'P',paperRef:'PAPER',copyRef:'COPY',revisionId:'R',
  pageRef:'P01',locationRef:'TOTAL',evidenceRef:'SCAN',value:'0.00',unit:'元',producedFileId:'REG'}
 const registration={id:'REG',projectId:'P',paperRef:'PAPER',revisionId:'R',copies:[
  {copyRef:'COPY',pageRefs:['P01']},{copyRef:'SECOND',pageRefs:['P02']},
 ]}
 const {ProducedFile,AnswerLocation}=contentProductionReviewScenarioViews()
 const ds=DataSet.fromJson({scenarioId:'S',tables:{AnswerLocation:{
  modelBinding:{modelId:'M',modelName:'AnswerLocation'},
  columns:Object.keys(row).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},selectedPaperObservation:AnswerLocation.selectedPaperObservation},
 },ProducedFile:{modelBinding:{modelId:'PAPER-M',modelName:'ProducedFile'},
  columns:Object.keys(registration).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPaperRegistration:ProducedFile.selectedPaperRegistration},
 }}})
 const view=ds.getView('AnswerLocation','selectedPaperObservation')
 if(!view)throw Error('TEST_PAPER_VIEW_REQUIRED')
 const paperView=ds.getView('ProducedFile','selectedPaperRegistration')!
 const paperTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 paperView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:paperTable.identity,scope:'paper',readScope:()=> 'paper',
  snapshot:paperTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{
   ...registration,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }]}}}),
 })})
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AnswerLocation'})
 let copyRef='COPY',pageRef='P01',hidden=false,producedFileId='REG'
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'p',readScope:()=> 'p',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...row,copyRef,pageRef,producedFileId,lingma_sys_params:{r:[],e:[],h:hidden?['value']:[],m:[],d:false}}]}}}),
 })})
 const host={runtime:{resolveView:(key:string)=>key==='S@AnswerLocation@selectedPaperObservation'?view:
  key==='S@ProducedFile@selectedPaperRegistration'?paperView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const unused=async()=>{throw Error('UNEXPECTED_REVIEW_CALL')}
  const page=createContentReviewScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
   readSelection:unused,openFile:unused,readField:unused,readDecision:unused,readCompleted:unused,
  })
  const controller=new AbortController()
  await expect(page.invoke('content.review.readPaperObservation',{selectionRef:'OTHER'},controller.signal))
   .rejects.toThrow('CONTENT_PAPER_ANSWER_SCOPE')
  const observed=await page.invoke('content.review.readPaperObservation',{selectionRef:'OBS'},controller.signal)
  expect(observed).toMatchObject({copyRef:'COPY',pageRef:'P01',observedValueJson:'"0.00"',unit:'元',evidenceRef:'SCAN'})
  const registrationQueryConfig=paperView.queryConfig
  paperView.queryConfig={...registrationQueryConfig,cacheType:'page'}
  expect(()=>observed.assertCurrent()).toThrow('CONTENT_PAPER_REGISTRATION_STALE')
  await expect(readRegisteredPaperAnswer(host,'OBS')).rejects.toThrow('CONTENT_PAPER_REGISTRATION_VIEW_REQUIRED')
  paperView.queryConfig=registrationQueryConfig
  const applicationId='D8490EC99436A8B9AFDE205BE3153802',pageId='smart-bid-authoring-page12'
  const path=`/apps/${applicationId}/review`,query={projectId:'P',scenarioId:'S',paperObservationRef:'OBS'}
  const entry=preparePublishedSmartBidPageCall({path,query,meta:{type:'config-page',nodeId:'NODE',pageId,
   blueprintScenarioId:'S',tool:{projectId:applicationId,pageId}}})
  if(!entry)throw Error('Missing published review host')
  registerAllRenderers()
  const tool=new PageTool({pageId})
  tool.hydrateFileText('rule.json',rule)
  tool.markLoaded()
  const runtime=new PageRuntime({tool,scenarioIds:['S'],mainScenarioId:'S',scenarioInputs:entry.scenarioInputs,loadScenario:async()=>ds})
  await runtime.load()
  const published=entry.createHost(runtime)
  const router=createRouter({history:createMemoryHistory(),routes:[{path,component:{render:()=>null}}]})
  await router.push({path,query})
  await router.isReady()
  const previous=config.global.stubs,stubs={...previous}
  for(const key of ['SparkComponentRenderer','spark-component-renderer','el-button'])delete stubs[key]
  config.global.stubs=stubs
  const alert=vi.fn(async()=>undefined),error=vi.fn()
  const wrapper=mount(SparkPageRenderer,{attachTo:document.body,props:{pageRuntime:runtime,host:published,
   messageService:{success:vi.fn(),error,warning:vi.fn(),info:vi.fn()},confirmService:{alert,confirm:async()=>true},
   routeSnapshot:{path,fullPath:router.currentRoute.value.fullPath,name:null,params:{},query,hash:''}},
   global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
  try{
   await flushPromises()
   const button=wrapper.findAll('button').find(item=>item.text()==='回读纸件实填值')
   if(!button)throw Error('Missing paper observation button')
   await button.trigger('click')
   await vi.waitFor(()=>expect(alert.mock.calls.length+error.mock.calls.length).toBe(1))
   expect(error).not.toHaveBeenCalled()
   expect(alert).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('0.00'),'纸件实填回读')
   const read=()=>published.invoke('content.review.readPaperObservation',{selectionRef:'OBS'},controller.signal)
   copyRef='SECOND'
   await expect(read()).rejects.toThrow('CONTENT_PAPER_ANSWER_SCOPE')
   pageRef='P02'
   producedFileId='DIFFERENT'
   await expect(read()).rejects.toThrow('CONTENT_PAPER_ANSWER_SCOPE')
   producedFileId='REG'
   hidden=true
   const queryRegistration=vi.spyOn(paperView,'requestRefresh')
   await expect(read()).rejects.toThrow('DATA_VIEW_READ_ROW')
   expect(queryRegistration).not.toHaveBeenCalled()
   hidden=false
   paperView.filterExpression={field:'id',operator:'eq',value:'REG'}
   await expect(read()).rejects.toThrow('CONTENT_PAPER_REGISTRATION_VIEW_REQUIRED')
   paperView.filterExpression=undefined
   const proof=await read()
   expect(proof).toMatchObject({copyRef:'SECOND',pageRef:'P02'})
   controller.abort()
   expect(()=>proof.assertCurrent()).toThrow()
  }finally{wrapper.unmount();config.global.stubs=previous;runtime.dispose()}
 }finally{ds.destroy()}
})

it('reads a second original paper observation without keeping the previous observation identity',async()=>{
 const first={id:'OBS',projectId:'P',paperRef:'PAPER',copyRef:'COPY',revisionId:'R',
  pageRef:'P01',locationRef:'TOTAL',evidenceRef:'SCAN',value:'0.00',unit:'元',producedFileId:'REG'}
 const second={...first,id:'OBS2',paperRef:'PAPER2',pageRef:'P02',locationRef:'UNIT',producedFileId:'REG2',value:'1.00'}
 const firstReg={id:'REG',projectId:'P',paperRef:'PAPER',revisionId:'R',copies:[{copyRef:'COPY',pageRefs:['P01']}]}
 const secondReg={id:'REG2',projectId:'P',paperRef:'PAPER2',revisionId:'R',copies:[{copyRef:'COPY',pageRefs:['P02']}]}
 const observations=[first,second],registrations=[firstReg,secondReg]
 const {ProducedFile,AnswerLocation}=contentProductionReviewScenarioViews()
 const ds=DataSet.fromJson({scenarioId:'S',tables:{AnswerLocation:{
  modelBinding:{modelId:'M',modelName:'AnswerLocation'},
  columns:Object.keys(first).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},selectedPaperObservation:AnswerLocation.selectedPaperObservation},
 },ProducedFile:{modelBinding:{modelId:'PAPER-M',modelName:'ProducedFile'},
  columns:Object.keys(firstReg).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPaperRegistration:ProducedFile.selectedPaperRegistration},
 }}})
 const view=ds.getView('AnswerLocation','selectedPaperObservation')
 if(!view)throw Error('TEST_PAPER_VIEW_REQUIRED')
 const paperView=ds.getView('ProducedFile','selectedPaperRegistration')!
 const paperTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 paperView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=registrations.find(item=>item.paperRef===params.context?.['paperRef']&&item.revisionId===params.context?.['revisionId'])
  return new DataSpaceQueryContext({identity:paperTable.identity,scope:'paper',readScope:()=>'paper',
   snapshot:paperTable.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AnswerLocation'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=observations.find(item=>item.id===params.context?.['observationId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'p',readScope:()=>'p',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@AnswerLocation@selectedPaperObservation'?view:
  key==='S@ProducedFile@selectedPaperRegistration'?paperView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readRegisteredPaperAnswer(host,'OBS')
  opened.assertCurrent()
  const next=await readRegisteredPaperAnswer(host,'OBS2')
  expect(view.queryContext).toMatchObject({projectId:'P',observationId:'OBS2'})
  expect(paperView.queryContext).toMatchObject({projectId:'P',paperRef:'PAPER2',revisionId:'R'})
  expect(next).toMatchObject({observationId:'OBS2',pageRef:'P02',observedValueJson:'"1.00"'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original paper registration and rejects a competing observation read',async()=>{
 const first={id:'OBS',projectId:'P',paperRef:'PAPER',copyRef:'COPY',revisionId:'R',
  pageRef:'P01',locationRef:'TOTAL',evidenceRef:'SCAN',value:'0.00',unit:'元',producedFileId:'REG'}
 const second={...first,id:'OBS2',paperRef:'PAPER2',pageRef:'P02',locationRef:'UNIT',producedFileId:'REG2',value:'1.00'}
 const firstReg={id:'REG',projectId:'P',paperRef:'PAPER',revisionId:'R',copies:[{copyRef:'COPY',pageRefs:['P01']}]}
 const secondReg={id:'REG2',projectId:'P',paperRef:'PAPER2',revisionId:'R',copies:[{copyRef:'COPY',pageRefs:['P02']}]}
 const observations=[first,second],registrations=[firstReg,secondReg]
 const {ProducedFile,AnswerLocation}=contentProductionReviewScenarioViews()
 const ds=DataSet.fromJson({scenarioId:'S',tables:{AnswerLocation:{
  modelBinding:{modelId:'M',modelName:'AnswerLocation'},
  columns:Object.keys(first).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},selectedPaperObservation:AnswerLocation.selectedPaperObservation},
 },ProducedFile:{modelBinding:{modelId:'PAPER-M',modelName:'ProducedFile'},
  columns:Object.keys(firstReg).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPaperRegistration:ProducedFile.selectedPaperRegistration},
 }}})
 const view=ds.getView('AnswerLocation','selectedPaperObservation')
 if(!view)throw Error('TEST_PAPER_VIEW_REQUIRED')
 const paperView=ds.getView('ProducedFile','selectedPaperRegistration')
 if(!paperView)throw Error('TEST_PAPER_REGISTRATION_VIEW_REQUIRED')
 const paperTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 const paperQuery=vi.fn(async(_view,params)=>{
  const row=registrations.find(item=>item.paperRef===params.context?.['paperRef']&&item.revisionId===params.context?.['revisionId'])
  return new DataSpaceQueryContext({identity:paperTable.identity,scope:'paper',readScope:()=>'paper',
   snapshot:paperTable.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 paperView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:paperQuery})
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AnswerLocation'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=observations.find(item=>item.id===params.context?.['observationId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'p',readScope:()=>'p',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@AnswerLocation@selectedPaperObservation'?view:
  key==='S@ProducedFile@selectedPaperRegistration'?paperView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 paperQuery.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=registrations.find(item=>item.paperRef===params.context?.['paperRef']&&item.revisionId===params.context?.['revisionId'])
  return new DataSpaceQueryContext({identity:paperTable.identity,scope:'paper',readScope:()=>'paper',
   snapshot:paperTable.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readRegisteredPaperAnswer(host,'OBS').catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(paperQuery).toHaveBeenCalledOnce())
  await expect(readRegisteredPaperAnswer(host,'OBS2')).rejects.toThrow('CONTENT_PAPER_REGISTRATION_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',observationId:'OBS'})
  expect(paperView.queryContext).toMatchObject({projectId:'P',paperRef:'PAPER',revisionId:'R'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_PAPER_ANSWER_PROOF_REQUIRED')
  expect(result).toMatchObject({observationId:'OBS',pageRef:'P01'})
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
