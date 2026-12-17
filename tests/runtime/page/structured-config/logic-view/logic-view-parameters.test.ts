import {PageRuntime} from '@spark-appworks/spark-project-model'
import {configureLogicFixture, LogicViewHttp} from './logic-view.fixture'
import {afterEach,beforeEach, describe, expect, it, vi} from 'vitest'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import { DATA_SPACE_DESIGN_FORM_KEY } from '@/platform-adapters/api'
import {LowcodeLogicView} from '@/platform-adapters/resources/structured-config/logic-view/resource'
import {buildFormalModels} from '../catalog/structured-config-catalog.fixture'


const service = vi.hoisted(() => ({readSpaceDefinition: vi.fn(), readModel: vi.fn(), readRequestScope: vi.fn(),readModelBatch:vi.fn(),readRelations:vi.fn(),createGateways:vi.fn()}))
let http: LogicViewHttp, runtime: DataSpaceRuntimeApi
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return http},
  lowcodeDesignFileUpload:undefined,
  lowcodeApi: {
  design:{},readRequestScope: service.readRequestScope, dataSpace: {design: service, get runtime() {return runtime}},
},
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways:(...args:unknown[])=>service.createGateways(...args),
}))
vi.mock('@/platform-adapters/page-delivery/file-transport', () => ({
  createPageToolFilesIo:()=>({readText:()=>{throw Error('Unexpected tool file read')},writeText:()=>{throw Error('Unexpected tool file write')}}),
}))
beforeEach(() => {
  vi.clearAllMocks()
  http = new LogicViewHttp(); http.primaryKeys['_Base_ParamList'] = 'parid'
  http.records = {_Base_ParamList: [{parid: 'P1', pid: 'V1', parname: 'first', pardesc: '原描述', testvalue: '1'},
    {parid: 'P2', pid: 'V2', parname: 'other', pardesc: '其它目标', testvalue: '2'}]}
  service.readRequestScope.mockReturnValue({token: 'scope', headers: {'X-AppId': 'APP'}})
  service.readSpaceDefinition.mockImplementation(({dataSpaceId}: {dataSpaceId: string}) => Promise.resolve({dataSpaceId, name: 'Metadata', raw: {}}))
  const base = buildFormalModels({_Base_ParamList: ['parid', 'pid', 'parname', 'pardesc', 'testvalue']})[0]!
  service.readModel.mockResolvedValue({...base, primaryKey: 'parid', fields: base.fields.map(field => ({...field, primaryKey: field.name === 'parid'}))})
  runtime = new DataSpaceRuntimeApi({http, readScope: service.readRequestScope})
  configureLogicFixture(service,http,[base])
})
const pages:PageRuntime[]=[]
afterEach(()=>pages.splice(0).forEach(page=>page.dispose()))
async function parameters(viewId:string){const page=new PageRuntime({...LowcodeLogicView.editorRuntimeOptions({scenarioId:LowcodeLogicView.navigationScenarioId,viewId}),pageId:'parameter-test'});pages.push(page);await page.load();return LowcodeLogicView.ensureParameters(page)}
describe('logical-view formal parameter resource', () => {
  it('rejects cached parameter results after the original request scope changes',async()=>{
    const page=new PageRuntime({...LowcodeLogicView.editorRuntimeOptions({scenarioId:LowcodeLogicView.navigationScenarioId,viewId:'V1'}),pageId:'cached-parameter-test'})
    pages.push(page);await page.load();await LowcodeLogicView.ensureParameters(page)
    const reads=http.reads.length
    service.readRequestScope.mockReturnValue({token:'changed-token',headers:{'X-AppId':'APP-B'}})
    await expect(LowcodeLogicView.ensureParameters(page)).rejects.toThrow()
    expect(http.reads).toHaveLength(reads)
  })
  it('loads exact output fields through the same deferred metadata instance without touching parameter drafts',async()=>{
    http.records['Base_TblField']=[{rowid:'F1',tblid:'V1',enname:'id',DataType:'int',IsPKey:1},{rowid:'F2',tblid:'V2',enname:'other',DataType:'varchar',IsPKey:0}]
    const page=new PageRuntime({...LowcodeLogicView.editorRuntimeOptions({scenarioId:LowcodeLogicView.navigationScenarioId,viewId:'V1'}),pageId:'publication-test'})
    pages.push(page);await page.load()
    const metadata=await LowcodeLogicView.ensureParameters(page),params=metadata.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!
    params.updateEditingValue('P1','testvalue','keep draft')
    await params.addRow({parname:'new-param',pardesc:'',testvalue:''})
    expect(await LowcodeLogicView.ensureParameters(page)).toBe(metadata)
    const result=await LowcodeLogicView.ensureOutputFields(page)
    expect(result).toBe(metadata)
    expect(result.getView('Base_TblField','logicViewOutputFields')?.rows.map(row=>row['rowid'])).toEqual(['F1'])
    expect(result.getView('Base_TblField','default')?.rows).toHaveLength(0)
    expect(params.getEditingRow('P1')?.['testvalue']).toBe('keep draft');expect(http.saves).toHaveLength(0)
  })
  it.each(['scope','changed-token'])('rejects a deferred metadata load after application changes with token %s',async token=>{
    const page=new PageRuntime({...LowcodeLogicView.editorRuntimeOptions({scenarioId:LowcodeLogicView.navigationScenarioId,viewId:'V1'}),pageId:'stale-parameter-test'})
    pages.push(page);await page.load()
    const reads=http.reads.length,batches=service.readModelBatch.mock.calls.length
    service.readRequestScope.mockReturnValue({token,headers:{'X-AppId':'APP-B'}})
    await expect(LowcodeLogicView.ensureParameters(page)).rejects.toThrow('身份已变化')
    expect(page.getDataSet(DATA_SPACE_DESIGN_FORM_KEY)).toBeUndefined()
    expect(http.reads).toHaveLength(reads);expect(service.readModelBatch).toHaveBeenCalledTimes(batches)
  })
  it('keeps parid as the current-row and save identity when a parameter name used by options is renamed',async()=>{
    const ds=await parameters('V1')
    try {
      const view=ds.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!;view.setCurrentRowById('P1')
      view.updateEditingValue('P1','parname','renamed')
      const result=await ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId,ids:['P1']}]})
      expect(result.success).toBe(true);expect(view.currentRow?.['parid']).toBe('P1')
      expect(view.currentRow?.['parname']).toBe('renamed')
      expect(http.saves[0]).toMatchObject({table:'_Base_ParamList',changed:[{parid:'P1',parname:'renamed'}]})
    }finally{ds.destroy()}
  })
  it('loads only the target pid using the formal parid primary key', async () => {
    const ds = await parameters('V1')
    try {
      expect(ds.scenarioId).toBe(DATA_SPACE_DESIGN_FORM_KEY)
      const view = ds.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!
      expect(view.primaryKey).toBe('parid')
      expect(view.valueField).toBe('parname')
      expect(view.labelField).toBe('parname')
      expect(view.rows.map(row => row['parid'])).toEqual(['P1'])
      expect(http.saves).toHaveLength(0)
    } finally {ds.destroy()}
  })
  it('inherits pid for a new row and saves only parameters through the native owner', async () => {
    const ds = await parameters('V1')
    try {
      const view = ds.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!
      await view.addRow({parname: ' newParam ', pardesc: '新增', testvalue: ''})
      const id = [...view.dirtyTracking.pendingCreateIds][0]
      if (id === undefined) throw new Error('expected a staged parameter row')
      expect(view.rows.find(row => view.getPkKey(row) === id)?.['pid']).toBe('V1')
      const result = await ds.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: [id]}]})
      expect(result.success).toBe(true)
      expect(http.saves[0]).toMatchObject({table: '_Base_ParamList', added: [{parid: id, pid: 'V1', parname: 'newParam'}]})
      expect(http.records['_Base_ParamList']?.find(item => item['parid'] === 'P2')?.['pid']).toBe('V2')
    } finally {ds.destroy()}
  })
  it('rejects a missing target before loading or querying metadata', async () => {
    expect(()=>LowcodeLogicView.editorRuntimeOptions({scenarioId:LowcodeLogicView.navigationScenarioId,viewId:' '})).toThrow('目标')
    expect(service.readModelBatch).not.toHaveBeenCalled();expect(service.createGateways).not.toHaveBeenCalled();expect(http.reads).toHaveLength(0)
    expect(service.readModel).not.toHaveBeenCalled()
  })
})

it.each(['rename','delete','missing','replaced','duplicate'])('blocks unsafe parameter changes before dispatch (%s)',async mode=>{
  const ds=await parameters('V1'),view=ds.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!
  if(mode==='missing')http.missingDesigns.add('V1')
  else if(mode==='replaced')http.records['_Base_ParamList']![0]!['parname']='changed'
  else if(mode==='duplicate')http.records['_Base_ParamList']!.push({pid:'V1',parid:'P3',parname:'renamed'})
  else http.logicDesigns['V1']=[{Filter:{Filters:[{ValueFun:{Type:'GetInputParam',ParamName:'first'}}]}}]
  if(mode==='delete')await view.removeRow('P1')
  else view.updateEditingValue('P1','parname','renamed')
  const result=await ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId,ids:['P1']}]}).catch(()=>({success:false}))
  expect(http.saves).toHaveLength(0)
  expect(result.success).toBe(false)
  if(mode==='delete')expect(view.dirtyTracking.pendingDeleteIds.has('P1')).toBe(true)
  else expect(view.getEditingRow('P1')?.['parname']).toBe('renamed')
})

it('allows editing test values without reading or modifying the design',async()=>{
  const ds=await parameters('V1'),view=ds.getView('_Base_ParamList',LowcodeLogicView.parameterViewId)!
  http.missingDesigns.add('V1')
  view.updateEditingValue('P1','testvalue','updated')
  expect((await ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId,ids:['P1']}]})).success).toBe(true)
  expect(http.posts).toHaveLength(0)
  expect(http.saves).toHaveLength(1)
})
