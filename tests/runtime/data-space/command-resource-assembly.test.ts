import {afterEach,expect,it,vi} from 'vitest'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import type {DataSet,DataView,DataRow,BindCommandSubmitOptions} from '@spark-appworks/spark-data'
import {HttpClientBase,type RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceAssembler} from '../../../src/platform-adapters/data-space/assembler'
const sets:DataSet[]=[]
afterEach(()=>sets.splice(0).forEach(ds=>ds.destroy()))
class NoNetwork extends HttpClientBase{protected override async executeRequest(_request:RequestConfig):Promise<never>{throw Error('Unexpected network')}}
function config(viewIds: readonly string[] = ['default']) {
  const views = Object.fromEntries(viewIds.map(id => [id, {
    autoLoad: false, commitMode: 'staged', queryConfig: {pagination: 'none'},
  }]))
  return new ScenarioViewConfig('SPACE', JSON.stringify({scenarioId: 'SPACE', tables: {
    Run: {resourceType: 'command', resourceId: 'test-command', views, columns: [
      {name: 'commandId', type: 'string', isPrimaryKey: true},
      {name: 'key', type: 'string'}, {name: 'receipt', type: 'string'},
    ]},
  }}))
}
function fixture(){const http=new NoNetwork(),runtime=new DataSpaceRuntimeApi({http,readScope:()=>({token:'scope',headers:{}})});return new LowcodeDataSpaceAssembler(runtime,http)}
function options(resourceId='test-command'){
 const submit=vi.fn(async(row:DataRow)=>({...row,receipt:'accepted'})),verify=vi.fn(async(_row:DataRow):Promise<DataRow|undefined>=>undefined)
 return{resource:{resourceType:'command' as const,resourceId},inputFields:['key'],guard:()=>undefined,createKey:()=> 'cmd1',submit,verify}
}
it('requires an exact command binding rather than a backend model or file owner',()=>{
 expect(()=>fixture().assemble({config:config(),space:{dataSpaceId:'SPACE',name:'Commands'},models:[],relations:[]})).toThrow('SCENARIO_COMMAND_BINDING')
 expect(()=>fixture().assemble({config:config(),space:{dataSpaceId:'SPACE',name:'Commands'},models:[],relations:[],commandBindings:{'test-command':(_view:DataView)=>options('other')}})).toThrow('SCENARIO_COMMAND_RESOURCE')
})
it('assembles the configured command view once and dispatches only through native DataSet save',async()=>{
 const command=options(),assembled=fixture().assemble({config:config(),space:{dataSpaceId:'SPACE',name:'Commands'},models:[],relations:[],commandBindings:{'test-command':(_view:DataView)=>command}})
 const ds=assembled.dataSet;sets.push(ds)
 const view=ds.getView('Run')!;expect(view.dataTable?.modelBinding).toBeUndefined();expect(view.dataTable?.resourceType).toBe('command')
 await view.refresh();expect(command.submit).not.toHaveBeenCalled()
 await view.addRow({key:'K'});expect(command.submit).not.toHaveBeenCalled();expect(view.rows[0]?.['commandId']).toBe('cmd1')
 await ds.saveChanges({views:[{tableName:'Run',viewId:'default'}]})
 expect(command.submit).toHaveBeenCalledOnce();expect(view.rows[0]).toMatchObject({commandId:'cmd1',key:'K',receipt:'accepted'})
})


it('selects the command owner by the declared resource and binds each scenario instance independently',async()=>{
 const factories=vi.fn((_view:DataView)=>options())
 const input={config:config(),space:{dataSpaceId:'SPACE',name:'Commands'},models:[],relations:[],
   commandBindings:{'test-command':factories}}
 const first=fixture().assemble(input).dataSet
 const second=fixture().assemble(input).dataSet
 sets.push(first,second)
 const firstView=first.getView('Run')!,secondView=second.getView('Run')!
 expect(factories.mock.calls).toEqual([[firstView],[secondView]])
 await firstView.refresh()
 await secondView.refresh()
 await firstView.addRow({key:'FIRST'})
 await secondView.addRow({key:'SECOND'})
 await first.saveChanges()
 expect(factories.mock.results[0]?.value.submit).toHaveBeenCalledTimes(1)
 expect(factories.mock.results[1]?.value.submit).not.toHaveBeenCalled()
 expect(firstView.rows[0]).toMatchObject({key:'FIRST',receipt:'accepted'})
 expect(secondView.rows[0]).toMatchObject({key:'SECOND'})
})

it('rejects registrations using a table key instead of the declared resource',()=>{
 const factory=vi.fn((_view:DataView)=>options())
 const input={config:config(),space:{dataSpaceId:'SPACE',name:'Commands'},models:[],relations:[],commandBindings:{Run:factory}}
 expect(()=>fixture().assemble(input)).toThrow('SCENARIO_COMMAND_BINDING')
 expect(factory).not.toHaveBeenCalled()
})

it('submits only the chosen named view and returns its receipt to the original command row', async () => {
  const primary = options(), secondary = options()
  const {dataSet} = fixture().assemble({
    config: config(['default', 'dispatch']), space: {dataSpaceId: 'SPACE', name: 'Commands'}, models: [], relations: [],
    commandBindings: {'test-command': view => view.viewId === 'dispatch' ? secondary : primary},
  })
  sets.push(dataSet)
  const first = dataSet.getView('Run', 'default')!, second = dataSet.getView('Run', 'dispatch')!
  await first.refresh()
  await second.refresh()
  await first.addRow({key: 'FIRST'})
  await second.addRow({key: 'SECOND'})
  const save = (viewId: string) => dataSet.saveChanges({views: [{tableName: 'Run', viewId, ids: ['cmd1']}]})
  expect((await save('dispatch')).success).toBe(true)
  expect(secondary.submit).toHaveBeenCalledOnce()
  expect(primary.submit).not.toHaveBeenCalled()
  expect(second.rows[0]).toMatchObject({commandId: 'cmd1', key: 'SECOND', receipt: 'accepted'})
  expect(first.rows[0]?.['receipt']).not.toBe('accepted')
  expect((await save('default')).success).toBe(true)
  expect(primary.submit).toHaveBeenCalledOnce()
  expect(first.rows[0]).toMatchObject({commandId: 'cmd1', key: 'FIRST', receipt: 'accepted'})
  expect(secondary.submit).toHaveBeenCalledOnce()
})

it.each(['commandId', 'missing'])('releases already bound views when the next command input is %s', field => {
  const bound: DataView[] = []
  const command = options()
  expect(() => fixture().assemble({
    config: config(['default', 'dispatch']), space: {dataSpaceId: 'SPACE', name: 'Commands'}, models: [], relations: [],
    commandBindings: {'test-command': view => {
      bound.push(view)
      return view.viewId === 'dispatch' ? {...command, inputFields: [field]} : command
    }},
  })).toThrow('SCENARIO_COMMAND_INPUT')
  expect(bound.map(view => view.viewId)).toEqual(['default', 'dispatch'])
  expect(bound.map(view => view.destroyed)).toEqual([true, true])
  expect(command.submit).not.toHaveBeenCalled()
})

it('verifies the original lost receipt without submitting the same-key draft in another view', async () => {
  const draft = options()
  let originalAvailable = true
  const lost = Error('回执未返回')
  const submit = vi.fn<BindCommandSubmitOptions['submit']>().mockRejectedValue(lost)
  const verify = vi.fn<BindCommandSubmitOptions['verify']>()
    .mockRejectedValueOnce(Error('原次结果仍未知'))
    .mockImplementationOnce(async row => ({...row, receipt: 'confirmed'}))
  const dispatch: BindCommandSubmitOptions = {
    ...options(), submit, verify, isUnconfirmed: error => error === lost,
    guard: () => { if (!originalAvailable) throw Error('原范围不可用') },
  }
  const {dataSet} = fixture().assemble({
    config: config(['default', 'dispatch']), space: {dataSpaceId: 'SPACE', name: 'Commands'}, models: [], relations: [],
    commandBindings: {'test-command': view => view.viewId === 'dispatch' ? dispatch : draft},
  })
  sets.push(dataSet)
  const other = dataSet.getView('Run', 'default')!, original = dataSet.getView('Run', 'dispatch')!
  await other.refresh()
  await original.refresh()
  await other.addRow({key: 'DRAFT'})
  await original.addRow({key: 'ORIGINAL'})
  const settle = () => dataSet.saveChanges({views: [{tableName: 'Run', viewId: 'dispatch', ids: ['cmd1']}]})
  await expect(settle()).rejects.toThrow('回执未返回')
  expect(original.hasUnconfirmedSaveFor(['cmd1'])).toBe(true)
  originalAvailable = false
  await expect(settle()).rejects.toThrow('原范围不可用')
  expect(verify).not.toHaveBeenCalled()
  originalAvailable = true
  await expect(settle()).rejects.toThrow('原次结果仍未知')
  expect(original.hasUnconfirmedSaveFor(['cmd1'])).toBe(true)
  expect((await settle()).success).toBe(true)
  expect(submit).toHaveBeenCalledOnce()
  expect(verify).toHaveBeenCalledTimes(2)
  const proof = submit.mock.calls[0]?.[1]
  expect(proof).toMatchObject({requestKey: 'cmd1', requestDigest: expect.stringMatching(/^[0-9a-f]{64}$/)})
  for (const [row, captured] of verify.mock.calls) {
    expect(captured).toBe(proof)
    expect(row).toMatchObject({commandId: 'cmd1', key: 'ORIGINAL'})
  }
  expect(original.hasUnconfirmedSave).toBe(false)
  expect(original.rows[0]).toMatchObject({commandId: 'cmd1', key: 'ORIGINAL', receipt: 'confirmed'})
  expect(other.rows[0]).toMatchObject({commandId: 'cmd1', key: 'DRAFT'})
  expect(other.dirtyTracking.hasPendingChanges()).toBe(true)
  expect(draft.submit).not.toHaveBeenCalled()
  expect(draft.verify).not.toHaveBeenCalled()
})
