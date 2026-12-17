import {readFileSync} from 'node:fs'
import {expect, it} from 'vitest'
import {DataSet, bindDataSetCommandSubmit, bindDataSetReadonlyCommandQuery, ensureDataSetResourceView, resolveDataViewKey} from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {HttpClientBase, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {FlowAppendInputWorkspace} from '@/platform-adapters/resources/system/workflow/manage/flow-append-user/input-workspace'
import {createApprovalOptionsBindings} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/query/runtime-bindings'
import {createApprovalCommandBindings} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/command/runtime-bindings'
import {submitApprovalCommand, verifyApprovalCommand} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/command/submit'

class AppendHttp extends HttpClientBase {
  readonly calls: RequestConfig[] = []
  mode = 'restricted'
  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    this.calls.push(config)
    if (config.method === 'POST' && this.mode === 'unknown') throw Error('lost receipt')
    const result = config.method === 'GET' ? [{nodeId: 'OTHER', maxNum: 10, userList: []}, {nodeId: 'N2', minNum: this.mode === 'zero' ? 0 : 1, maxNum: this.mode === 'zero' ? 0 : 2, allowChange: this.mode === 'expanded' || this.mode === 'zero' ? '1' : '0', userList: [{UserId: 'EXIST', UserName: '已有'}, {UserId: 'U1', UserName: '甲'}]}] : this.mode !== 'false'
    return {data: {Code: 200, Result: result}, status: 200, statusText: 'OK', headers: {}}
  }
}

it.each(['limited', 'missing-id', 'null-id', 'empty-id', 'blank-id', 'padded-id', 'compound-id', 'same-name', 'registered', 'wrong-node', 'wrong-list', 'restricted', 'expanded', 'unknown', 'false', 'zero', 'ambiguous-parent', 'stale-participants'])('keeps original selection and command proof for %s', async mode => {
  const scene = 'A5BADCEE11D2438CB9E75C2453A220A6', text = readFileSync('config/pages/workflow/flow-workbench/pagedata.json', 'utf8'), json = JSON.parse(text)
  const ds = DataSet.fromJson({scenarioId: scene, tables: {AppendOptions: json.tables.AppendOptions, AppendCandidates: json.tables.AppendCandidates, ApprovalCommand: json.tables.ApprovalCommand}}), directorySet = DataSet.fromJson({scenarioId: 'D', tables: {}})
  const target = {rowid: 'P', WFOBJID: 'WF', SendNodeModelId: 'N1', ReceiveNodeModelId: 'N2', LastStepID: 'L', TITLE: '原节点'}
  const source = ensureDataSetResourceView({dataSet: ds, tableName: 'WFOBJ_FLOW_RELATIONLINE_STEP', resource: {resourceType: 'service-query', resourceId: 'steps'}, columns: [{name: 'rowid', primary: true}, ...['WFOBJID', 'SendNodeModelId', 'ReceiveNodeModelId', 'LastStepID', 'ReceiveUserId', 'ReceiveUserName', 'StepState', 'STATUS'].map(name => ({name}))]})
  const assigned = source.dataTable!.addView('appendParticipants')
  assigned.configure(json.tables.WFOBJ_FLOW_RELATIONLINE_STEP.views.appendParticipants)
  assigned.queryContext = {WFOBJID: 'WF', SendNodeModelId: 'N1', ReceiveNodeModelId: 'N2', LastStepID: 'L'}
  const invalid: Record<string, unknown> = {'missing-id':undefined, 'null-id':null, 'empty-id':'', 'blank-id':'  ', 'padded-id':' EXIST ', 'compound-id':'EXIST:已有'}
  const participant = Object.hasOwn(invalid, mode) ? invalid[mode] : 'EXIST'
  for (const view of [source, assigned]) {
    bindDataSetReadonlyCommandQuery(view, {resource: {resourceType: 'service-query', resourceId: 'steps'}, guard: () => {}, loadRows: async () => [{...target, ReceiveUserId: participant, ReceiveUserName: mode === 'same-name' ? '甲' : '已有', StepState: '0', STATUS: '0'}, ...(mode === 'ambiguous-parent' && view === source ? [{...target, rowid:'OTHER'}] : [])]})
    await view.refresh()
  }
  const objects = ensureDataSetResourceView({dataSet: ds, tableName: 'WFOBJ_FLOW', resource: {resourceType: 'service-query', resourceId: 'objects'}, columns: [{name: 'rowid', primary: true}, {name: 'WFMID'}]})
  bindDataSetReadonlyCommandQuery(objects, {resource: {resourceType: 'service-query', resourceId: 'objects'}, guard: () => {}, loadRows: async () => [{rowid: 'WF', WFMID: 'M'}]}); await objects.refresh()
  const directory = ensureDataSetResourceView({dataSet: directorySet, tableName: 'Users', resource: {resourceType: 'service-query', resourceId: 'users'}, columns: [{name: 'rowid', primary: true}, {name: 'UserName'}]})
  directory.queryConfig = {allPages: true}; let directoryQueries = 0
  bindDataSetReadonlyCommandQuery(directory, {resource: {resourceType: 'service-query', resourceId: 'users'}, guard: () => {}, loadRows: async () => {directoryQueries++; return [{rowid:'EXIST', UserName:'已有'}, {rowid:'U1', UserName:'甲'}, {rowid: 'U2', UserName: '乙'}, {rowid: 'U3', UserName: '甲'}]}})
  const http = new AppendHttp(); http.mode = mode
  const config = new ScenarioViewConfig(scene, text), input = {config, http, readScope: () => ({token: 'fixture', headers: {'X-AppId': 'APP'}}), assertCurrent: () => {}}
  const optionFactory = createApprovalOptionsBindings(input).projectionBindings?.['AppendOptions'], commandFactory = createApprovalCommandBindings(input).commandBindings?.['workflow:approval']
  const options = ds.getView('AppendOptions')!, command = ds.getView('ApprovalCommand')!
  if (!optionFactory || !commandFactory) throw Error('missing factories')
  bindDataSetReadonlyCommandQuery(options, optionFactory(options)); bindDataSetCommandSubmit(command, commandFactory(command))
  const workspace = new FlowAppendInputWorkspace({dataSet: ds, stepView: () => source, listView: () => assigned, context: () => target, userDirectory: () => directory, assertCurrent: () => {}})
  try {
    if (mode === 'limited') {
      assigned.queryConfig = {...assigned.queryConfig, allPages:false, maxRows:1}
      await assigned.refresh()
      await expect(workspace.open(() => {})).rejects.toThrow(/已有办理人查询结果不完整/)
      expect(workspace.parameters.rows).toEqual([])
      expect(http.calls.filter(call => call.method === 'POST')).toEqual([])
      return
    }
    if (Object.hasOwn(invalid, mode)) {
      await expect(workspace.open(() => {})).rejects.toThrow(/已有办理人身份/)
      expect(workspace.parameters.rows).toEqual([])
      expect(workspace.active).toBe(false)
      expect(http.calls.filter(call => call.method === 'POST')).toEqual([])
      return
    }
    if (['registered', 'wrong-node', 'wrong-list'].includes(mode)) {
      options.queryContext = {stepId:'P', flowObjectId:'WF', upNodeId:'N1', nodeId:'N2', lastStepId:'L'}
      await options.refresh()
      const view = ds.getView('AppendCandidates')!
      const factory = createApprovalOptionsBindings(input).projectionBindings?.['AppendCandidates']
      if (!factory) throw Error('missing registered append candidates')
      bindDataSetReadonlyCommandQuery(view, factory(view))
      view.queryContext = {nodeId:mode === 'wrong-node' ? 'OTHER' : 'N2'}
      if (mode === 'wrong-list') {
        assigned.queryContext = {...assigned.queryContext, LastStepID:'other'}
        await assigned.refresh()
      }
      await view.refresh()
      if (mode === 'registered') {
        expect(view.loadingError).toBeNull()
        expect(view.rows.map(row => row['value'])).toEqual(['U1:甲'])
        const proof = view.captureReadResult()
        await assigned.refresh()
        expect(() => proof()).toThrow()
      } else {
        expect(view.loadingError?.message).toContain('原追加')
        expect(() => view.captureReadResult()).toThrow()
      }
      return
    }
    if (mode === 'zero') {
      await expect(workspace.open(() => {})).rejects.toThrow(/不可追加/)
      expect(directoryQueries).toBe(0); expect(workspace.parameters.rows).toEqual([]); return
    }
    await workspace.open(() => {})
    expect(directoryQueries).toBe(mode === 'expanded' ? 1 : 0)
    expect(workspace.parameters.rows[0]?.['receiveUsers']).toEqual(['U1:甲'])
    if (mode === 'expanded') {
      const view = resolveDataViewKey(workspace.candidateKey, ds)
      expect(view?.rows.map(row => row['value'])).toEqual(['U1:甲', 'U2:乙', 'U3:甲'])
      workspace.parameters.updateEditingValue('current', 'receiveUsers', ['EXIST:已有'])
      expect(() => workspace.capture()).toThrow('不在原候选范围')
      workspace.parameters.updateEditingValue('current', 'receiveUsers', ['U2:乙'])
    }
    const captured = workspace.capture()
    if (mode === 'ambiguous-parent') {
      source.rows[1]!['rowid'] = 'P'
      expect(() => captured.assertCurrent()).toThrow(/唯一/)
      await expect(submitApprovalCommand(ds, captured.input)).rejects.toThrow(/唯一/)
      expect(http.calls.filter(call => call.method === 'POST')).toEqual([])
      return
    }
    if (mode === 'stale-participants') {
      await assigned.refresh()
      expect(() => captured.assertCurrent()).toThrow()
      await expect(submitApprovalCommand(ds, captured.input, captured.assertCurrent)).rejects.toThrow()
      expect(http.calls.filter(call => call.method === 'POST')).toEqual([])
      expect(command.hasUnconfirmedSave).toBe(false)
      workspace.close()
      return
    }
    if (mode === 'unknown' || mode === 'false') {
      await expect(submitApprovalCommand(ds, captured.input, captured.assertCurrent)).rejects.toThrow(/未知/)
      const ids = [...command.dirtyTracking.pendingCreateIds]
      expect(() => workspace.close()).toThrow(/核验/)
      await expect(verifyApprovalCommand(ds)).rejects.toThrow()
      expect(command.hasUnconfirmedSave).toBe(true); expect([...command.dirtyTracking.pendingCreateIds]).toEqual(ids)
    } else {
      await submitApprovalCommand(ds, captured.input, captured.assertCurrent)
      workspace.close()
      await expect(submitApprovalCommand(ds, captured.input, captured.assertCurrent)).rejects.toThrow(/已确认/)
      await workspace.open(() => {})
      expect(() => captured.assertCurrent()).toThrow()
      if (mode === 'expanded') {
        workspace.parameters.updateEditingValue('current', 'receiveUsers', ['U3:甲', 'U2:乙'])
        const overlap = workspace.capture()
        await expect(submitApprovalCommand(ds, overlap.input, overlap.assertCurrent)).rejects.toThrow('加签已确认')
        expect(http.calls.filter(call => call.method === 'POST')).toHaveLength(1)
        expect(workspace.parameters.getEditingRow('current')?.['receiveUsers']).toEqual(['U3:甲', 'U2:乙'])
        workspace.parameters.updateEditingValue('current', 'receiveUsers', ['U3:甲'])
        const other = workspace.capture()
        await submitApprovalCommand(ds, other.input, other.assertCurrent)
        expect(http.calls.filter(call => call.method === 'POST').map(call => call.data)).toEqual([['U2:乙'], ['U3:甲']])
      }
      workspace.close()
    }
    const posts = http.calls.filter(call => call.method === 'POST')
    expect(posts).toHaveLength(mode === 'expanded' ? 2 : 1); expect(posts[0]?.url).toBe('/api/Flow/FlowAddReceiveUser')
    expect(posts[0]?.params).toEqual({stepId: 'P', wfId: 'WF'})
    expect(posts[0]?.data).toEqual(mode === 'expanded' ? ['U2:乙'] : ['U1:甲'])
  } finally {ds.destroy(); directorySet.destroy()}
})
