import {expect,it,vi} from 'vitest'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {buildRuntimeDataSetPlanText, type DataRow, type DataView} from '@spark-appworks/spark-data'
const service=vi.hoisted(()=>({readSpaceDefinition:vi.fn(async()=>({dataSpaceId:'SPACE',name:'Commands'})),readModelBatch:vi.fn(async()=>[]),readRelations:vi.fn(async()=>[])}))
vi.mock('../../../src/platform-adapters/lowcode-http',async()=>{
 const {HttpClientBase}=await import('@spark-appworks/spark-utils'),{DataSpaceRuntimeApi}=await import('@spark-appworks/spark-data')
 const http=new class extends HttpClientBase{protected override async executeRequest():Promise<never>{throw Error('Unexpected network')}}()
 return{lowcodeApi:{readRequestScope:()=>({token:'scope',headers:{'X-AppId':'APP'}}),dataSpace:{design:service,runtime:new DataSpaceRuntimeApi({http,readScope:()=>({token:'scope',headers:{}})})}},lowcodeHttp:http,lowcodeDesignFileUpload:undefined}
})
vi.mock('../../../src/platform-adapters/project/project-gateways',()=>({createLowcodeProjectGateways:()=>{throw Error('Unexpected file owner')}}))
import {assembleLowcodeRuntimeDataSetPlan, loadScenarioDataSet} from '../../../src/platform-adapters/data-space/runtime'
function config(){return new ScenarioViewConfig('SPACE',JSON.stringify({scenarioId:'SPACE',schemaVersion:2,resourceRelations:[],tables:{Run:{resourceType:'command',resourceId:'test-command',columns:[{name:'commandId',type:'string',isPrimaryKey:true},{name:'key',type:'string'}],views:{default:{autoLoad:false,commitMode:'staged',queryConfig:{pagination:'none'}}}}}}))}
it('loads configured commands without querying a fake formal model',async()=>{
 service.readModelBatch.mockClear()
 const result=await loadScenarioDataSet({scenarioId:'SPACE',config:config(),modelScope:'Run',commandBindings:{'test-command':(_view:DataView)=>({resource:{resourceType:'command',resourceId:'test-command'},inputFields:['key'],guard:()=>undefined,createKey:()=> 'C1',submit:async(row:DataRow)=>row,verify:async()=>undefined})}})
 try{expect(service.readModelBatch).not.toHaveBeenCalled();expect(result.dataSet.getTable('Run')?.resourceType).toBe('command');await result.dataSet.getView('Run')!.refresh()}
 finally{result.dataSet.destroy()}
})
it('rejects an unbound command before metadata reads',async()=>{
 service.readSpaceDefinition.mockClear()
 await expect(loadScenarioDataSet({scenarioId:'SPACE',config:config()})).rejects.toThrow('SCENARIO_COMMAND_BINDING')
 expect(service.readSpaceDefinition).not.toHaveBeenCalled()
})

it.each(['factory','scope','accessor','during-bind'])('keeps the original command host during assembly: %s', async mode => {
 const factory = (tenant: string) => vi.fn((_view: DataView) => ({
  resource: {resourceType: 'command' as const, resourceId: 'test-command'},
  inputFields: ['key'], guard: () => undefined, createKey: () => tenant,
  submit: async (row: DataRow) => row, verify: async () => undefined,
 }))
 const original = factory('A'), other = factory('B'), getter = vi.fn(() => other)
 if (mode === 'during-bind') original.mockImplementationOnce(view => {
  active = false
  return factory('A')(view)
 })
 const commandBindings = {'test-command': original}
 if (mode === 'accessor') Object.defineProperty(commandBindings,'test-command',{get:getter})
 let active = true
 const input = {scenarioId:'SPACE',config:config(),commandBindings,assertCurrent:() => {
  if (!active) throw Error('original tenant released')
 }}
 const pending = loadScenarioDataSet(input)
 if (mode === 'factory') commandBindings['test-command'] = other
 if (mode === 'scope') {active = false; input.assertCurrent = () => undefined}
 if (mode === 'factory') {
  const result = await pending
  try {expect(original).toHaveBeenCalled()} finally {result.dataSet.destroy()}
 } else await expect(pending.then(result => result.dataSet.destroy())).rejects.toThrow(mode === 'accessor' ? 'SCENARIO_COMMAND_BINDING' : 'original tenant released')
 expect(getter).not.toHaveBeenCalled()
 expect(other).not.toHaveBeenCalled()
})

it('queries the original file owner after the caller replaces the same table registration', async () => {
 const definition = new ScenarioViewConfig('SPACE', JSON.stringify({scenarioId:'SPACE',schemaVersion:2,resourceRelations:[],tables:{
  Files:{resourceType:'file',resourceId:'pagedata.json',columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{autoLoad:false}}},
 }}))
 const original = vi.fn(async () => {throw Error('A file unavailable')})
 const other = vi.fn(async () => {throw Error('B file unavailable')})
 const fileExecutors = {Files:{executeQuery:original}}
 const pending = loadScenarioDataSet({scenarioId:'SPACE',config:definition,fileExecutors})
 fileExecutors.Files = {executeQuery:other}
 const {dataSet} = await pending
 try {
  await expect(dataSet.getView('Files')!.loadFromServer()).rejects.toThrow('A file unavailable')
  expect(original).toHaveBeenCalledOnce()
  expect(other).not.toHaveBeenCalled()
 } finally {dataSet.destroy()}
})

it.each(['configure','scope'])('keeps the original Plan host during assembly: %s', async mode => {
 const projectId = 'APP', scenarioId = 'SPACE'
 const text = buildRuntimeDataSetPlanText({scenarioId,space:{rowid:scenarioId,Name:'Orders'},
  models:[],fields:[],relations:[],scenarioConfig:{scenarioId,tables:{},schemaVersion:2,resourceRelations:[]}})
 const original = vi.fn(), other = vi.fn()
 let active = true
 const input = {projectId,scenarioId,text,configureViews:original,assertCurrent:() => {
  if (!active) throw Error('original tenant released')
 }}
 const pending = assembleLowcodeRuntimeDataSetPlan(input)
 input.configureViews = other
 if (mode === 'scope') {
  active = false
  input.assertCurrent = () => undefined
  await expect(pending.then(result => result.destroy())).rejects.toThrow('original tenant released')
  expect(original).not.toHaveBeenCalled()
 } else {
  const result = await pending
  try {expect(original).toHaveBeenCalledOnce()} finally {result.destroy()}
 }
 expect(other).not.toHaveBeenCalled()
})
