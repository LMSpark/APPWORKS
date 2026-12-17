import {afterEach, describe, expect, it, vi} from 'vitest'
import {readFileSync} from 'node:fs'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import type {DataSet} from '@spark-appworks/spark-data'
import {isRecord, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {WorkflowFlowModelManager} from '@/platform-adapters/resources/system/workflow/manage/flow-model-manager'
import {buildFormalModels} from '../../catalog/structured-config-catalog.fixture'
import {ApiBackend} from '../../../api-provider/api-provider.fixture'

const auth = vi.hoisted(() => ({userId: 'USER', applicationId: 'APP'}))
vi.mock('@/platform-adapters/lowcode-http', () => ({readLowcodePrincipal: () => auth.userId ? {...auth} : null}))
const dataSets: DataSet[] = []
afterEach(() => {dataSets.splice(0).forEach(ds => ds.destroy()); auth.userId = 'USER'; vi.useRealTimers()})

class AssignedFlowKeyBackend extends ApiBackend {
  protected override async executeRequest(request: RequestConfig): Promise<HttpResponse<unknown>> {
    const response = await super.executeRequest(request)
    if (request.url !== '/api/DataOperation/BatchTableOperateRequestByCRUD') return response
    const added = this.saves.at(-1)?.added[0]
    const saved = this.records['WFM_FLOW_MODLE']?.find(row => row['rowid'] === added?.['rowid'])
    if (!added || !saved || !isRecord(response.data) || !isRecord(response.data['Result'])) throw new Error('缺少新增回执')
    saved['rowid'] = 'FORMAL-FLOW-KEY'
    return {...response, data: {...response.data, Result: {...response.data['Result'], maplistadd: [{WFM_FLOW_MODLE: [{...saved}]}]}}}
  }
}

async function directory(existing?: ApiBackend, withForm = false) {
  const scenarioId = '87F0EF6AD1B64D67FFE597E7E3285994'
  const text = readFileSync('config/pages/workflow/flow-model-list/pagedata.json', 'utf8').replace('__SCENARIO__', scenarioId)
  // Independent formal fields captured from the directory contract; STATE is a real input but not an output.
  const models = buildFormalModels({WFM_FLOW_MODLE: ['rowid', 'TITLE', 'MEMO', 'CRTUSER', 'CRTDATE', 'STATE', 'BusinessTable', 'sysid', 'createuser', ...(withForm ? ['workFormId'] : [])],
    Base_UserInfo: ['ID', 'rowid', 'UserName']}, name => `${scenarioId}${name === 'WFM_FLOW_MODLE' ? 'p000' : 'p001'}`).map(model => ({...model,
      fields: model.fields.map(field => ({...field, output: field.name !== 'STATE'})),
    }))
  const http = existing ?? new ApiBackend()
  if (!existing) {
    http.records = {WFM_FLOW_MODLE: [{rowid: 'OLD', TITLE: 'Original', MEMO: '', CRTUSER: 'CREATOR', CRTDATE: '2026-01-01', STATE: '1', BusinessTable: '', sysid: 'APP', createuser: 'USER-ROW'}],
      Base_UserInfo: [{ID: 'USER-PERMISSION-ID', rowid: 'USER-ROW', UserName: '用户甲'}]}
  }
  const runtime = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'scope', headers: {'X-AppId': 'APP'}})})
  const ds = new LowcodeDataSpaceAssembler(runtime, http).assemble({config: new ScenarioViewConfig(scenarioId, text),
    space: {dataSpaceId: scenarioId, name: '流程目录'}, models, relations: []}).dataSet
  dataSets.push(ds)
  const view = ds.getView('WFM_FLOW_MODLE')!, users = ds.getView('Base_UserInfo')!
  if (withForm) {
    http.records['WFM_FLOW_MODLE']![0]!['workFormId'] = 'FORM-1'
    view.queryConfig = {...view.queryConfig, fields: ['rowid', 'workFormId']}
  }
  const manager = new WorkflowFlowModelManager(view, {userView: users})
  await manager.refresh()
  return {manager, view, users, http}
}

describe('workflow directory native creation and original records', () => {
  it.each(['copy', 'edit', 'delete'])('requires the original directory row for %s', async action => {
    const {manager, view, http} = await directory()
    const original = view.rows[0]!
    expect(manager.readModelKey(original)).toBe('OLD')
    await manager.refresh()
    expect(manager.readModelKey(view.rows[0]!)).toBe('OLD')
    if (action === 'copy') expect(() => manager.readModelKey(original)).toThrow()
    if (action === 'edit') expect(() => manager.beginEdit(original)).toThrow()
    if (action === 'delete') await expect(manager.removeRow(original)).rejects.toThrow()
    expect(http.saves).toEqual([])
  })

  it('distinguishes an unqueried form from an empty form and rejects injected aliases', async () => {
    const {manager, view} = await directory()
    const row = view.rows[0]!
    expect(() => manager.readWorkFormId(row)).toThrow('未读取')
    row['WORKFORMID'] = 'foreign'
    expect(() => manager.readWorkFormId(row)).toThrow()
  })

  it('reads only the original visible form field when the directory declares it', async () => {
    const {manager, view, http} = await directory(undefined, true)
    const row = view.rows[0]!
    expect(manager.readWorkFormId(row)).toBe('FORM-1')
    row['workFormId'] = 'FORM-2'
    expect(() => manager.readWorkFormId(row)).toThrow()
    http.records['WFM_FLOW_MODLE']![0]!['workFormId'] = ''
    await manager.refresh()
    expect(manager.readWorkFormId(view.rows[0]!)).toBe('')
    http.hiddenFields['WFM_FLOW_MODLE'] = ['workFormId']
    await manager.refresh()
    expect(() => manager.readWorkFormId(view.rows[0]!)).toThrow()
  })

  it('reads a newly created flow by the formal key assigned in the original receipt', async () => {
    const backend = new AssignedFlowKeyBackend()
    const {manager, view, http} = await directory(backend)
    await manager.beginAdd()
    const key = view.getPkKey(view.currentRow!)!
    expect(key).not.toBe('FORMAL-FLOW-KEY')
    view.updateEditingValue(key, 'TITLE', 'Assigned key flow')
    const before = http.reads.length
    await expect(manager.saveCurrent()).resolves.toEqual({})
    expect(http.saves[0]?.added[0]?.['rowid']).toBe(key)
    expect(http.reads.slice(before)).toEqual(expect.arrayContaining([expect.objectContaining({
      data: expect.objectContaining({Table: [expect.objectContaining({
        Filter:{Type:'cond',Field:'rowid',Operator:'equal',Value:null,ValueFun:{Type:'GetConstValue',Value:'FORMAL-FLOW-KEY'}},
      })]}),
    })]))
    const reopened = await directory(http)
    expect(reopened.view.rows).toMatchObject([{rowid:'FORMAL-FLOW-KEY',TITLE:'Assigned key flow'}])
    expect(http.saves).toHaveLength(1)
  })

  it('submits only the focused row and leaves the other draft in the original view', async () => {
    const {manager, view, http} = await directory()
    http.records['WFM_FLOW_MODLE']!.push({rowid: 'PEER', TITLE: 'Peer title', MEMO: '', sysid: 'APP'})
    await manager.refresh()
    view.updateEditingValue('PEER', 'TITLE', 'Peer draft')
    manager.beginEdit(view.rows.find(row => row['rowid'] === 'OLD')!)
    view.updateEditingValue('OLD', 'TITLE', 'Focused edit')
    await expect(manager.saveCurrent()).resolves.toEqual({})
    expect(http.saves).toMatchObject([{changed: [{rowid: 'OLD', TITLE: 'Focused edit'}]}])
    expect(view.getEditingRow('PEER')?.['TITLE']).toBe('Peer draft')
    expect(http.records['WFM_FLOW_MODLE']?.find(row => row['rowid'] === 'PEER')?.['TITLE']).toBe('Peer title')
  })

  it.each(['stale value', 'hidden field', 'wrong key'])('reports a confirmed save with %s as pending exact readback', async issue => {
    const {manager, view, http} = await directory()
    const original = http.records['WFM_FLOW_MODLE']![0]!
    http.beforeDefinitionRead = async table => {
      if (table !== 'WFM_FLOW_MODLE' || !http.saves.length) return
      if (issue === 'stale value') original['MEMO'] = 'Previous value'
      if (issue === 'hidden field') http.hiddenFields['WFM_FLOW_MODLE'] = ['MEMO']
      if (issue === 'wrong key') original['rowid'] = 'OTHER'
    }
    manager.beginEdit(view.rows[0]!)
    view.updateEditingValue('OLD', 'TITLE', 'Submitted name')
    view.updateEditingValue('OLD', 'MEMO', 'Submitted notes')
    await expect(manager.saveCurrent()).resolves.toMatchObject({readbackError: expect.any(Error)})
    expect(manager.awaitingReadback).toBe(true)
    expect(view.hasUnconfirmedSave).toBe(false)

    delete http.beforeDefinitionRead
    delete http.hiddenFields['WFM_FLOW_MODLE']
    original['rowid'] = 'OLD'
    original['MEMO'] = 'Submitted notes'
    const before = http.reads.length
    await expect(manager.verifyOriginalSave()).resolves.toEqual({})
    expect(manager.awaitingReadback).toBe(false)
    expect(http.saves).toHaveLength(1)
    expect(http.reads[before]).toMatchObject({table:'WFM_FLOW_MODLE', data:{Table:[{
      Filter:{Type:'cond',Field:'rowid',Operator:'equal',ValueFun:{Type:'GetConstValue',Value:'OLD'}},
      Fields: expect.arrayContaining(['rowid', 'TITLE', 'MEMO'].map(Name => expect.objectContaining({Name}))),
    }]}})
  })

  it('stages original defaults, cancels without writes, then saves only a complete new model and trims later edits', async () => {
    const {manager, view, http} = await directory()
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 10, 17, 14, 5))
    await manager.beginAdd()
    expect(http.saves).toEqual([])
    expect(view.currentRow).toMatchObject({CRTUSER: 'USER', CRTDATE: '2026-11-17', STATE: '1', BusinessTable: '', sysid: 'APP'})
    manager.cancelCurrent()
    expect(view.rows.map(row => row['rowid'])).toEqual(['OLD'])
    await manager.beginAdd()
    const key = view.getPkKey(view.currentRow!)!
    view.updateEditingValue(key, 'TITLE', '  New flow  '); view.updateEditingValue(key, 'MEMO', '  Notes  ')
    await manager.saveCurrent()
    expect(http.saves).toHaveLength(1)
    expect(http.saves[0]!.added).toEqual([{rowid: key, TITLE: 'New flow', MEMO: 'Notes', CRTUSER: 'USER', CRTDATE: '2026-11-17', STATE: '1', BusinessTable: '', sysid: 'APP'}])
    expect(view.rows.find(row => row['rowid'] === key)).not.toHaveProperty('STATE')
    const created = view.rows.find(row => row['rowid'] === key)!
    manager.beginEdit(created); view.updateEditingValue(key, 'TITLE', '  Renamed  ')
    await manager.saveCurrent()
    expect(http.saves[1]!.changed).toEqual([{rowid: key, TITLE: 'Renamed'}])
    expect(http.records['WFM_FLOW_MODLE']!.find(row => row['rowid'] === key)).toMatchObject({CRTUSER: 'USER', STATE: '1', TITLE: 'Renamed'})
  })

  it('preserves raw creator identity while loading standard user options and uses original delete permission', async () => {
    const {view, manager, http, users} = await directory()
    const stop = manager.observeCreateUsers(() => undefined)
    try {
      await vi.waitFor(() => expect(users.rows[0]).toMatchObject({ID:'USER-PERMISSION-ID',rowid:'USER-ROW',UserName:'用户甲'}))
      expect(view.rows[0]!['createuser']).toBe('USER-ROW')
      http.denyDelete.add('WFM_FLOW_MODLE'); await manager.refresh()
      expect(manager.canEditRow(view.rows[0]!)).toBe(true)
      expect(manager.canDeleteRow(view.rows[0]!)).toBe(false)
      expect(http.saves).toEqual([])
    } finally {stop()}
  })

  it('keeps the original save confirmed when its creator display read fails', async () => {
    const {view,manager,http,users} = await directory()
    const report = vi.fn()
    const stop = manager.observeCreateUsers(report)
    try {
      await vi.waitFor(() => expect(users.rows[0]?.['rowid']).toBe('USER-ROW'))
      http.beforeDefinitionRead = async table => {
        if (table === 'Base_UserInfo') throw Error('姓名读取中断')
      }
      manager.beginEdit(view.rows[0]!)
      view.updateEditingValue('OLD','TITLE','已确认变更')
      await expect(manager.saveCurrent()).resolves.toEqual({})
      await vi.waitFor(() => expect(report).toHaveBeenLastCalledWith({
        unresolvedCreateUserIds:[],error:expect.objectContaining({message:expect.stringContaining('姓名读取中断')}),
      }))
      expect(users.rows).toEqual([])
      expect(view.rows[0]?.['TITLE']).toBe('已确认变更')
      expect(view.hasUnconfirmedSave).toBe(false)
      expect(http.saves).toHaveLength(1)
    } finally {stop()}
  })

  it('reports a failed list refresh separately after confirming and reading the edit', async () => {
    const {view,manager,http} = await directory()
    const refresh = view.refresh.bind(view)
    vi.spyOn(view,'refresh').mockImplementationOnce(() => {
      http.beforeDefinitionRead = async table => {
        if (table === 'WFM_FLOW_MODLE') throw Error('流程列表回读中断')
      }
      return refresh()
    })
    manager.beginEdit(view.rows[0]!)
    view.updateEditingValue('OLD','TITLE','已确认变更')
    await expect(manager.saveCurrent()).resolves.toMatchObject({
      listRefreshError:expect.objectContaining({message:expect.stringContaining('流程列表回读中断')}),
    })
    expect(http.records['WFM_FLOW_MODLE']?.[0]?.['TITLE']).toBe('已确认变更')
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(manager.awaitingReadback).toBe(false)
    expect(http.saves).toHaveLength(1)
  })

  it('deletes the selected row and refreshes a clean directory after exact readback',async()=>{
    const {view,manager,http}=await directory()
    const refresh=vi.spyOn(view,'refresh')
    await manager.removeRow(view.rows[0]!)
    expect(http.saves).toHaveLength(1)
    expect(http.saves[0]!.deleted).toEqual([expect.objectContaining({rowid:'OLD'})])
    expect(view.rows).toEqual([])
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('keeps a lost delete receipt on the original view for readback without restaging',async()=>{
    const {view,manager,http}=await directory()
    const refresh=vi.spyOn(view,'refresh')
    http.failAfterWrite=true
    await expect(manager.removeRow(view.rows[0]!)).rejects.toThrow()
    expect(http.saves).toHaveLength(1)
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(refresh).not.toHaveBeenCalled()
    const dataSet = view.dataSet!
    const batchId = dataSet.saveJournal.batchId!
    const readsBeforeRecovery=http.reads.length
    const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: [view], discardNotApplied: true})
    expect(result).toMatchObject({settlement: 'unknown', readbacks: [], journal: {batchId, completed: false},
      verificationError: expect.objectContaining({message: expect.stringContaining('仍缺少原请求终态')})})
    const recoveryRead=http.reads.slice(readsBeforeRecovery).find(read=>read.table==='WFM_FLOW_MODLE')
    expect(recoveryRead?.data).toMatchObject({Table:[{Name:'WFM_FLOW_MODLE',
      Filter:{Type:'cond',Field:'rowid',Operator:'in',Value:null,ValueFun:{Type:'GetConstValue',Value:['OLD']}}}]})
    expect(refresh).not.toHaveBeenCalled()
    expect(http.saves).toHaveLength(1)
    const reopened = await directory(http)
    expect(reopened.view.rows).toEqual([])
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(dataSet.saveJournal.batchId).toBe(batchId)
    expect(refresh).not.toHaveBeenCalled()
    expect(http.saves).toHaveLength(1)
  })

  it('requires an authenticated creator and rejects a blank title without dispatching a write', async () => {
    const {manager, view, http} = await directory()
    auth.userId = ''
    await expect(manager.beginAdd()).rejects.toThrow()
    expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
    auth.userId = 'USER'; await manager.beginAdd()
    await expect(manager.saveCurrent()).rejects.toThrow('流程名称')
    expect(http.saves).toEqual([])
    expect(view.dirtyTracking.hasPendingChanges()).toBe(true)
  })
})
