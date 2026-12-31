import {createFlowRunCandidatesBinding} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/query/candidates-binding'
import {submitFlowBusinessPage} from '@/views/features/workflow/flow-runtime/run-page/model/flow-run-business-submit'
import {handlingFixture} from './handling-waiting.fixture'
import {readFileSync} from 'node:fs'
import {expect, it, vi} from 'vitest'
import {DataSet, DataSpaceRuntimeApi, DataViewLocalQuery, type QueryParams, bindDataSetCommandSubmit, bindDataSetReadonlyCommandQuery, ensureDataSetResourceView} from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import type {HttpResponse, RequestConfig} from '@spark-appworks/spark-utils'
import {createApprovalCommandBindings} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/command/runtime-bindings'
import {submitApprovalCommand} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/command/submit'
import {createApprovalOptionsBindings} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/query/runtime-bindings'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {ApiBackend} from '../../../../api-provider/api-provider.fixture'
import {buildFormalModels} from '../../../catalog/structured-config-catalog.fixture'
class Http extends ApiBackend {
  result: unknown = true
  options: Record<string, unknown> = {curNode:{rowid:'N2', AllowToCreator:true}, AllowToForceBack:true,
    forceBackNodes:[{rowid:'N1'}], allowToBackSteps:[{rowid:'N1'}], nextNodes:[{rowid:'N1', direction:'backward', isTurnBack:true}], execUser:[{nodeId:'N1', userList:[]}]}
  httpFailure = false; token = 't'; appId = 'APP'
  afterDispatch?: () => void
  calls: RequestConfig[] = []
  beforeOptions?: () => Promise<void>
  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    if (config.url === '/api/DataOperation/GetData') return super.executeRequest(config)
    this.calls.push(config)
    this.afterDispatch?.()
    if (this.httpFailure) throw Object.assign(Error('transport rejected'), {
      name:'RequestError', config, status:503, response:{Code:200, Result:true},
    })
    if (config.url === '/api/Flow/GetOptionButtonHandleUserOptionData') {
      await this.beforeOptions?.()
      return {data: {Code: 200, Result: this.options}, status: 200, statusText: 'OK', headers: {}}
    }
    return {data: {Code: 200, Result: this.result}, status: 200, statusText: 'OK', headers: {}}
  }
}
async function fixture(stepRows = [{rowid: 'S1', WFOBJID: 'WF1'}], primeOptions = true) {
  const scene = 'A5BADCEE11D2438CB9E75C2453A220A6'
  const text = readFileSync('config/pages/workflow/flow-workbench/pagedata.json', 'utf8')
  const config = new ScenarioViewConfig(scene, text)
  const http = new Http(), modelId = '3c0d6640-9c84-4894-9996-cf1418bd4106'
  const target = {rowid: 'WF1', WFMID: 'FM1', BusTblObjID: 'BUS1'}
  http.records = {WFOBJ_FLOW: [{rowid: 'OTHER', WFMID: 'FM1', BusTblObjID: 'BUS-OTHER'}, target]}
  const readScope = () => ({token: 't', headers: {'X-AppId': 'APP'}})
  const api = new DataSpaceRuntimeApi({http, readScope})
  const models = buildFormalModels({WFOBJ_FLOW: ['rowid', 'WFMID', 'TITLE', 'AppDesc', 'status', 'createuser', 'CrtUserID', 'CrtTime', 'BusTblObjID']})
    .map(model => ({...model, id: modelId, fields: model.fields.map(field => ({...field, modelId}))}))
  const ds = new LowcodeDataSpaceAssembler(api, http).assemble({config: config.selectModelScope('WFOBJ_FLOW', []),
    space: {dataSpaceId: scene, name: '工作台'}, models, relations: []}).dataSet
  for (const name of ['ApprovalCommand', 'WFOBJ_FLOW_RELATIONLINE_STEP']) {
    ensureDataSetResourceView({dataSet: ds, tableName: name, resource: {resourceType: name === 'ApprovalCommand' ? 'command' : 'service-query', resourceId: name === 'ApprovalCommand' ? 'workflow:approval' : name}, columns: [{name: 'rowid', primary: true}, ...['action','flowObjectId','stepId','flowId','idea','WFOBJID','WFMID','busRowid','formKey','ReceiveNodeModelId','StepState','STATUS','STEPTYPE','FlowID','ReceiveUserId','LastStepID'].map(name => ({name})), {name: 'formParams', type: 'object'}, {name: 'nextNode', type: 'array'}, {name: 'isReturn', type: 'boolean'}]})
  }
  const bindings = createApprovalCommandBindings({config, http, readScope: () => ({token: http.token, headers: {'X-AppId':http.appId}}), assertCurrent: () => {}})
  const command = ds.getView('ApprovalCommand'), steps = ds.getView('WFOBJ_FLOW_RELATIONLINE_STEP'), objects = ds.getView('WFOBJ_FLOW')
  if (!command || !steps || !objects) throw Error('fixture views missing')
  bindDataSetReadonlyCommandQuery(steps, {resource: {resourceType: 'service-query', resourceId: steps.tableName}, guard: () => {}, loadPage: async (_,params) => stepPage(stepRows,params)})
  objects.queryContext = {...objects.queryContext, rowid: 'WF1'}
  await Promise.all([steps.refresh(), objects.refresh()])
  const factory = bindings.commandBindings?.['workflow:approval']
  if (!factory) throw Error('binding missing')
  bindDataSetCommandSubmit(command, factory(command))
  const optionsView = ensureDataSetResourceView({dataSet: ds, tableName: 'ApprovalOptions', resource: {resourceType: 'logical-view', resourceId: 'workflow:approval-options'}, columns: [{name: 'id', primary: true}, {name: 'payload', type: 'object'}]})
  const optionFactory = createApprovalOptionsBindings({config, http, readScope: () => ({token: 't', headers: {}}), assertCurrent: () => {}}).projectionBindings?.['ApprovalOptions']
  if (!optionFactory) throw Error('option factory missing')
  bindDataSetReadonlyCommandQuery(optionsView, optionFactory(optionsView))
  const pending = handlingFixture(ds, 'WF1', 'FM1')
  await pending.waiting.refresh()
  async function readOptions() {
    const before = http.calls.length
    optionsView.queryContext = {modelId:'FM1', stepId:'S1', busRowId:'BUS1', formid:'F1'}
    await optionsView.refresh()
    expect(optionsView.loadingError).toBeNull()
    expect(http.calls).toHaveLength(before + 1)
    expect(http.calls.pop()?.url).toBe('/api/Flow/GetOptionButtonHandleUserOptionData')
  }
  if (primeOptions && stepRows.length === 1) await readOptions()
  return {ds, http, config, target, objects, steps, command, optionsView, readOptions, ...pending}
}

it('refuses ambiguous step ownership before dispatch', async () => {
  const {ds, http, steps} = await fixture([{rowid:'S1',WFOBJID:'WF1'}, {rowid:'S1',WFOBJID:'WF2'}])
  try {
    expect(steps.rows).toHaveLength(2)
    await expect(submitApprovalCommand(ds, {action:'revoke', flowObjectId:'WF1', stepId:'S1'})).rejects.toThrow(/唯一正式步骤/)
    expect(http.calls).toHaveLength(0)
  } finally {ds.destroy()}
})

async function replaceableTarget(name: string) {
  const current = await fixture(undefined, false)
  const replacement = await fixture(undefined, false)
  const original = current.ds.getView.bind(current.ds)
  let replaced = false
  const lookup = vi.spyOn(current.ds, 'getView').mockImplementation((model, id) =>
    replaced && model === name ? replacement.ds.getView(model, id) : original(model, id))
  return {...current, replace: () => {replaced = true}, dispose: () => {
    lookup.mockRestore()
    current.ds.destroy()
    replacement.ds.destroy()
  }}
}

it.each(['WFOBJ_FLOW', 'WFOBJ_FLOW_RELATIONLINE_STEP'])('rejects replaced %s before dispatch', async name => {
  const {ds, http, command, replace, dispose} = await replaceableTarget(name)
  try {
    await command.refresh()
    await command.addRow({rowid:'C1', action:'revoke', flowObjectId:'WF1', stepId:'S1', nextNode:[], isReturn:false})
    replace()
    await expect(ds.saveRecord(command, 'C1')).rejects.toThrow(/视图已变化/)
    expect(http.calls).toHaveLength(0)
    expect(command.hasUnconfirmedSave).toBe(false)
  } finally {dispose()}
})

it.each(['WFOBJ_FLOW', 'WFOBJ_FLOW_RELATIONLINE_STEP'])('preserves an unresolved command after dispatch despite replaced %s', async name => {
  const {ds, http, command, replace, dispose} = await replaceableTarget(name)
  try {
    http.afterDispatch = replace
    const input = {action:'revoke', flowObjectId:'WF1', stepId:'S1'}
    await expect(submitApprovalCommand(ds, input)).rejects.toThrow(/结果未知/)
    expect(command.hasUnconfirmedSave).toBe(true)
    await expect(submitApprovalCommand(ds, input)).rejects.toThrow(/禁止重新提交/)
    expect(http.calls).toHaveLength(1)
  } finally {dispose()}
})

it.each(['WFOBJ_FLOW', 'WFOBJ_FLOW_RELATIONLINE_STEP'])('rejects replaced %s during option lookup', async name => {
  const {http, optionsView, replace, dispose} = await replaceableTarget(name)
  try {
    optionsView.queryContext = {modelId:'FM1', stepId:'S1', busRowId:'BUS1', formid:''}
    http.beforeOptions = async () => replace()
    await optionsView.refresh()
    expect(optionsView.loadingError?.message).toMatch(/视图已变化/)
    expect(optionsView.rows).toHaveLength(0)
    expect(http.calls).toHaveLength(1)
  } finally {dispose()}
})

it('submits the captured instance and step through the original command view', async () => {
  const {ds, http, config, target, objects, steps, command, optionsView, readOptions} = await fixture()
  try {
    expect(objects.loadingError).toBeNull()
    expect(objects.rows.map(row => row['rowid'])).toEqual(['WF1'])
    expect(http.reads[0]?.data).toMatchObject({Table: [{Name: 'WFOBJ_FLOW', Filter: expect.anything()}]})
    await expect(submitApprovalCommand(ds, {action: 'submit', flowObjectId: 'WF1', stepId: 'S1', flowId: 'FM1', busRowid: 'BUS-OTHER', nextNode: []})).rejects.toThrow(/业务行/)
    await expect(submitApprovalCommand(ds, {action: 'submit', flowObjectId: 'WF1', stepId: 'S1', flowId: 'wrong', nextNode: []})).rejects.toThrow(/模型/)
    expect(http.calls).toHaveLength(0)
    http.options['execUser'] = [{nodeId:'N1', maxNum:1, userList:[{UserId:'U1'}]}]
    await readOptions()
    await submitApprovalCommand(ds, {action: 'submit', flowObjectId: 'WF1', stepId: 'S1', flowId: 'FM1', busRowid: 'BUS1', formKey:'F1', idea: '同意', isReturn: true, nextNode: [{NodeId: 'N1', ExecUserList: ['U1']}]})
    expect(http.calls[0]?.url).toBe('/api/Flow/FlowSubmitOrStart')
    expect(http.calls[0]?.data).toMatchObject({flowObjId: 'WF1', curStepId: 'S1', busRowid: 'BUS1', isReturn: true, nextNode: [{NodeId: 'N1', ExecUserList: ['U1']}]})
    http.options['execUser'] = [{nodeId:'N1', userList:[]}]
    for (const [action, endpoint] of [['back', 'FlowBack'], ['forceBack', 'FlowForceBack'], ['toCreator', 'FlowToCreator'], ['revoke', 'FlowRevoke']]) {
      await steps.refresh()
      await readOptions()
      await submitApprovalCommand(ds, {...submission, action, nodeId: 'N1', idea: '退回'})
      expect(http.calls.at(-1)?.url).toBe(`/api/Flow/${endpoint}`)
    }

    optionsView.queryContext = {modelId: 'FM1', stepId: 'S1', busRowId: 'BUS-OTHER', formid: ''}
    const beforeOptions = http.calls.length
    await optionsView.refresh()
    expect(optionsView.loadingError?.message).toMatch(/业务行/)
    expect(http.calls).toHaveLength(beforeOptions)
    optionsView.queryContext = {...optionsView.queryContext, busRowId: 'BUS1'}
    let resume: (() => void) | undefined
    http.beforeOptions = () => new Promise(resolve => {resume = resolve})
    const reading = optionsView.refresh()
    await vi.waitFor(() => expect(resume).toBeDefined())
    await objects.refresh()
    resume?.()
    await reading
    expect(optionsView.loadingError).toBeTruthy()
    delete http.beforeOptions
    await optionsView.refresh()
    expect(optionsView.loadingError).toBeNull()
    expect(http.calls.at(-1)?.params).toMatchObject({modelId: 'FM1', stepId: 'S1', busRowId: 'BUS1'})
    expect(optionsView.rows[0]?.['payload']).toMatchObject({execUser: [{userList: []}]})
    const candidates = ensureDataSetResourceView({dataSet: ds, tableName: 'ApprovalCandidates', resource: {resourceType: 'logical-view', resourceId: 'workflow:approval-candidates'}, columns: [{name: 'id', primary: true}, {name: 'name'}, {name: 'value'}, {name: 'nodeId'}]})
    const candidateFactory = createApprovalOptionsBindings({config, http, readScope: () => ({token: 't', headers: {}}), assertCurrent: () => {}}).projectionBindings?.['ApprovalCandidates']
    if (!candidateFactory) throw Error('candidate factory missing')
    bindDataSetReadonlyCommandQuery(candidates, candidateFactory(candidates))
    candidates.queryContext = {nodeId: 'N1'}
    await candidates.refresh()
    expect(candidates.loadingError).toBeNull()
    expect(candidates.rows).toEqual([])
    const beforeInvalidObject = http.calls.length
    for (const rows of [[{...target, rowid: 'OTHER'}], [target, {...target}]]) {
      http.records['WFOBJ_FLOW'] = rows
      await objects.refresh()
      await optionsView.refresh()
      expect(optionsView.loadingError).toBeTruthy()
      await expect(submitApprovalCommand(ds, {action: 'revoke', flowObjectId: 'WF1', stepId: 'S1'})).rejects.toThrow(/正式/)
    }
    expect(http.calls).toHaveLength(beforeInvalidObject)
    http.records['WFOBJ_FLOW'] = [target]
    http.hiddenFields['WFOBJ_FLOW'] = ['BusTblObjID']
    await objects.refresh()
    await optionsView.refresh()
    expect(optionsView.loadingError?.message).toMatch(/字段不可读/)
    await expect(submitApprovalCommand(ds, {action: 'submit', flowObjectId: 'WF1', stepId: 'S1', flowId: 'FM1', busRowid: 'BUS1'})).rejects.toThrow(/字段不可读/)
    expect(http.calls).toHaveLength(beforeInvalidObject)
    delete http.hiddenFields['WFOBJ_FLOW']
    // A new formal read can represent a legitimately restored step with the same ID.
    await steps.refresh()
    await objects.refresh()
    http.result = false
    await expect(submitApprovalCommand(ds, {action: 'revoke', flowObjectId: 'WF1', stepId: 'S1'})).rejects.toThrow()
    expect(command.hasUnconfirmedSave).toBe(true)
  } finally {ds.destroy()}
})

const submission = {action:'submit', nextNode:[{NodeId:'N1', ExecUserList:[]}], flowObjectId:'WF1', stepId:'S1', flowId:'FM1', busRowid:'BUS1', formKey:'F1'}

it.each(['submit','back'])('accepts an exact service ok receipt for %s without replay', async action => {
  const {ds,http,command} = await fixture()
  try {
    http.result = 'ok'
    await submitApprovalCommand(ds, {...submission, action, idea:'决定'})
    expect(http.calls).toHaveLength(1)
    expect(command.hasUnconfirmedSave).toBe(false)
  } finally {ds.destroy()}
})

it('omits absent form parameters and does not send a synthetic form URL', async () => {
  const {ds, http} = await fixture()
  try {
    await submitApprovalCommand(ds, submission)
    expect(http.calls).toHaveLength(1)
    expect(http.calls[0]?.data).toMatchObject({formKey:'F1', busRowid:'BUS1'})
    expect(http.calls[0]?.data).not.toHaveProperty('formParams')
    expect(http.calls[0]?.data).not.toHaveProperty('formUrl')
  } finally {ds.destroy()}
})

it.each([{}, {filter:[false, 0, null, '', {name:' A '}]}])('preserves explicit JSON form parameters %j in the original request', async formParams => {
  const {ds, http} = await fixture()
  try {
    await submitApprovalCommand(ds, {...submission, formParams})
    expect(http.calls).toHaveLength(1)
    expect(http.calls[0]?.data).toHaveProperty('formParams', formParams)
  } finally {ds.destroy()}
})

it.each(['', 'rowid=BUS1', '{"x":1}', null, [1], {a:undefined}, {nested:[NaN]}, {nested:new Date(0)}])('rejects invalid form parameters %j before dispatch', async formParams => {
  const {ds, http, command} = await fixture()
  try {
    await expect(submitApprovalCommand(ds, {...submission, formParams})).rejects.toThrow(/表单参数/)
    expect(http.calls).toHaveLength(0)
    expect(command.hasUnconfirmedSave).toBe(false)
  } finally {ds.destroy()}
})

it('refuses changed nested form parameters between capture and dispatch', async () => {
  const {ds, command, http} = await fixture()
  try {
    await command.refresh()
    await command.addRow({...submission, rowid:'C1', isReturn:false, formParams:{flag:[false]}})
    command.updateEditingValue('C1', 'formParams', {flag:[true]})
    await expect(ds.saveRecord(command, 'C1')).rejects.toThrow(/捕获目标/)
    expect(http.calls).toHaveLength(0)
    expect(command.hasUnconfirmedSave).toBe(false)
  } finally {ds.destroy()}
})

it('rejects form parameters changed during the initial command refresh', async () => {
  const {ds, http, command} = await fixture()
  try {
    const formParams = {filter:[false]}
    const pending = submitApprovalCommand(ds, {...submission, formParams})
    formParams.filter[0] = true
    await expect(pending).rejects.toThrow(/表单参数/)
    expect(http.calls).toHaveLength(0)
    expect(command.hasUnconfirmedSave).toBe(false)
  } finally {ds.destroy()}
})

it('does not submit a form address or apply submission parameters to a return', async () => {
  const {ds, http} = await fixture()
  try {
    await expect(submitApprovalCommand(ds, {...submission, formUrl:'/form'})).rejects.toThrow(/表单地址/)
    await expect(submitApprovalCommand(ds, {...submission, action:'back', formParams:{}})).rejects.toThrow(/表单参数/)
    expect(http.calls).toHaveLength(0)
  } finally {ds.destroy()}
})

it.each(['submit','back','forceBack','toCreator'])('preserves original opinion text for %s', async action => {
  const {ds, http} = await fixture()
  try {
    const idea = '  意见一\n意见二  '
    await submitApprovalCommand(ds, {...submission, action, nodeId:'N1', idea})
    expect(http.calls[0]?.data).toMatchObject({Idea:idea})
    expect(http.calls[0]?.retry).toBe(0)
  } finally {ds.destroy()}
})

it.each([undefined, null, '', 'true', 'OK', 'ok ', 1, 0, {}, {success:false}, {stepId:'other'}, false, 'http-error'])
  ('retains the original command on unproven write result %j', async result => {
    const {ds, http, command} = await fixture()
    try {
      http.httpFailure = result === 'http-error'
      http.result = result
      await expect(submitApprovalCommand(ds, submission)).rejects.toThrow('结果未知')
      expect(command.hasUnconfirmedSave).toBe(true)
      await expect(submitApprovalCommand(ds, submission)).rejects.toThrow('禁止重新提交')
      expect(http.calls).toHaveLength(1)
    } finally {ds.destroy()}
  })

it.each(['submit', 'back', 'forceBack', 'toCreator', 'revoke'])('releases intercepted %s only for a fresh manual command', async action => {
  const {ds, http, command} = await fixture()
  try {
    const input = {...submission, action, nodeId:'N1'}
    const remove = http.interceptors.request.use({beforeDispatch: config => {
      if (config.url?.startsWith('/api/Flow/')) throw Error('审批发送已拦截')
    }})
    await expect(submitApprovalCommand(ds, input)).rejects.toThrow('审批发送已拦截')
    expect(http.calls).toHaveLength(0)
    expect(command.hasUnconfirmedSave).toBe(false)
    expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
    remove()
    await submitApprovalCommand(ds, input)
    expect(http.calls).toHaveLength(1)
  } finally {ds.destroy()}
})

it.each(['input', 'step', 'token', 'application'])('rechecks %s at the transport boundary', async change => {
  const {ds, http, command, steps} = await fixture()
  let current = true
  try {
    http.interceptors.request.use({onRequest: async config => {
      if (config.url === '/api/DataOperation/GetData') return config
      if (change === 'input') current = false
      if (change === 'step') await steps.refresh()
      if (change === 'token') http.token = 'changed'
      if (change === 'application') http.appId = 'other'
      return config
    }})
    await expect(submitApprovalCommand(ds, submission, () => {if (!current) throw Error('输入变化')})).rejects.toThrow()
    expect(http.calls).toHaveLength(0)
    expect(command.hasUnconfirmedSave).toBe(false)
  } finally {ds.destroy()}
})

it('rejects missing forceBack target before transport without locking the original step', async () => {
  const {ds, http, command} = await fixture()
  try {
    const input = {...submission, action:'forceBack'}
    await expect(submitApprovalCommand(ds, input)).rejects.toThrow('强制退回缺少目标节点')
    expect(command.hasUnconfirmedSave).toBe(false)
    expect(http.calls).toHaveLength(0)
    await submitApprovalCommand(ds, {...input, nodeId:'N1'})
    expect(http.calls).toHaveLength(1)
  } finally {ds.destroy()}
})

it.each(['submit', 'back', 'forceBack', 'toCreator', 'revoke'])('requires a new step query after confirmed %s before switching action', async action => {
  const target = {rowid:'S1', WFOBJID:'WF1'}
  const rows = [target]
  const {ds, http, command, objects, steps, readOptions} = await fixture(rows)
  const next = {...submission, action: action === 'submit' ? 'back' : 'submit', nodeId:'N1'}
  try {
    await submitApprovalCommand(ds, {...submission, action, nodeId:'N1'})
    await command.refresh()
    await expect(submitApprovalCommand(ds, next)).rejects.toThrow('已确认')
    await objects.refresh()
    await expect(submitApprovalCommand(ds, next)).rejects.toThrow()
    await readOptions()
    await expect(submitApprovalCommand(ds, next)).rejects.toThrow('已确认')
    expect(command.hasUnconfirmedSave).toBe(false)
    expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(http.calls).toHaveLength(1)
    await steps.refresh()
    await expect(submitApprovalCommand(ds, next)).rejects.toThrow()
    await readOptions()
    await submitApprovalCommand(ds, next)
    expect(http.calls).toHaveLength(2)
    expect(http.calls[1]?.url).toBe(action === 'submit' ? '/api/Flow/FlowBack' : '/api/Flow/FlowSubmitOrStart')
    rows.splice(0)
    await steps.refresh()
    await expect(submitApprovalCommand(ds, submission)).rejects.toThrow('唯一正式步骤')
    expect(http.calls).toHaveLength(2)
  } finally {ds.destroy()}
})

const actor = vi.hoisted(() => ({userId:'U1'}))
vi.mock('@/platform-adapters/lowcode-http', async original => ({...await original<typeof import('@/platform-adapters/lowcode-http')>(), readLowcodePrincipal: () => actor}))
it.each(['missing', 'other-user', 'wrong-step', 'wrong-node', 'wrong-model', 'conflict', 'duplicate', 'masked', 'refresh', 'switch-user'])('blocks ordinary handling with %s waiting evidence', async mode => {
  const {ds, http, waiting, rows, command} = await fixture()
  try {
    const row = rows[0]!
    if (mode === 'missing') rows.splice(0)
    if (mode === 'other-user') row.UserID = 'OTHER'
    if (mode === 'wrong-step') row.StepID = 'S2'
    if (mode === 'wrong-node') row.NodeID = 'N9'
    if (mode === 'wrong-model') row.FlowID = 'OTHER'
    if (mode === 'conflict') row.WFOBJID = 'OTHER'
    if (mode === 'duplicate') rows.push({...row, rowid:'WAIT2'})
    await waiting.refresh()
    if (mode === 'masked') {
      const access = waiting.fieldAccess.bind(waiting)
      vi.spyOn(waiting, 'fieldAccess').mockImplementation((item, field) => field === 'UserID' ? {...access(item, field), read:'masked'} : access(item, field))
    }
    if (mode === 'switch-user') http.interceptors.request.use({onRequest: async config => {actor.userId = 'OTHER'; return config}})
    if (mode === 'refresh') http.interceptors.request.use({onRequest: async config => {await waiting.refresh(); return config}})
    for (const action of ['submit', 'back', 'forceBack', 'toCreator']) {
      await expect(submitApprovalCommand(ds, {...submission, action, nodeId:'N1'})).rejects.toThrow()
      expect(http.calls).toHaveLength(0)
      expect(command.hasUnconfirmedSave).toBe(false)
      expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
    }
  } finally {actor.userId = 'U1'; ds.destroy()}
})

it.each(['wrong-node','missing-node','alias-conflict','creator-missing','creator-denied','force-missing','force-denied',
  'force-conflict','force-target','force-duplicate','force-mixed-id','creator-conflict','back-denied','back-empty','back-array','back-conflict','back-duplicate','other-form','options-refresh'])('rejects %s in original handling options', async mode => {
  const {ds, http, optionsView, command} = await fixture()
  try {
    const options = http.options
    if (mode === 'wrong-node') options['curNode'] = {rowid:'OTHER'}
    if (mode === 'missing-node') delete options['curNode']
    if (mode === 'alias-conflict') options['curNode'] = {rowid:'N2', ROWID:'N3'}
    if (mode === 'creator-missing') options['curNode'] = {rowid:'N2'}
    if (mode === 'creator-denied') options['curNode'] = {rowid:'N2', AllowToCreator:false}
    if (mode === 'force-missing') delete options['AllowToForceBack']
    if (mode === 'force-denied') options['AllowToForceBack'] = false
    if (mode === 'force-conflict') options['allowToForceBack'] = false
    if (mode === 'force-target') options['forceBackNodes'] = [{rowid:'OTHER'}]
    if (mode === 'force-duplicate') options['forceBackNodes'] = [{rowid:'N1'},{rowid:'N1'}]
    if (mode === 'force-mixed-id') options['forceBackNodes'] = [{NodeId:'N1', rowid:'N2'}]
    if (mode === 'creator-conflict') options['allowToCreator'] = false
    if (mode === 'back-denied') options['allowToBack'] = false
    if (mode === 'back-array') options['allowToBackSteps'] = [{rowid:['N1']}]
    if (mode === 'back-conflict') options['BackNodeList'] = []
    if (mode === 'back-duplicate') options['allowToBackSteps'] = [{rowid:'N1'},{rowid:'N1'}]
    if (mode === 'back-empty') options['allowToBackSteps'] = []
    await optionsView.refresh()
    expect(optionsView.loadingError).toBeNull()
    if (mode === 'options-refresh') http.interceptors.request.use({onRequest: async config => {
      if (config.method === 'POST') await optionsView.refresh()
      return config
    }})
    const action = mode.startsWith('creator') ? 'toCreator' : mode.startsWith('force') ? 'forceBack' : mode.startsWith('back-') ? 'back' : 'submit'
    await expect(submitApprovalCommand(ds, {...submission, action, nodeId:'N1', formKey:mode === 'other-form' ? 'OTHER' : 'F1'})).rejects.toThrow()
    expect(http.calls.filter(call => call.method === 'POST')).toHaveLength(0)
    expect(command.hasUnconfirmedSave).toBe(false)
    expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
  } finally {ds.destroy()}
})

it.each(['missing','empty','other','duplicate','ambiguous','conflict','two-lists','direction','unknown','mixed','single','return','denied','switched','parallel'])('checks original submit branches for %s', async mode => {
  const {ds, http, command, readOptions} = await fixture()
  try {
    const first = {rowid:'N1', direction:'forward'}
    const second = {rowid:'N2-next', direction: mode === 'mixed' ? 'backward' : 'forward'}
    http.options['curNode'] = {rowid:'N2', TYPEID: mode === 'single' ? '1' : '20'}
    http.options['nextNodes'] = [first, second]
    if (mode === 'ambiguous') http.options['nextNodes'] = [first, first]
    if (mode === 'conflict') http.options['nextNodes'] = [{...first, NodeId:'OTHER'}]
    if (mode === 'two-lists') http.options['nodes'] = [second]
    if (mode === 'direction') http.options['nextNodes'] = [{...first, Direction:'backward'}]
    if (mode === 'unknown') http.options['nextNodes'] = [{rowid:'N1'}]
    if (mode === 'denied') http.options['nextNodes'] = [{rowid:'N1', direction:'backward', isTurnBack:false}]
    if (mode === 'missing') delete http.options['nextNodes']
    await readOptions()
    const ids = mode === 'empty' ? [] : mode === 'other' ? ['OTHER'] : mode === 'duplicate' ? ['N1','N1']
      : ['parallel','mixed','single'].includes(mode) ? ['N2-next','N1'] : ['N1']
    const nextNode = ids.map(NodeId => ({NodeId, ExecUserList:[]}))
    const pending = submitApprovalCommand(ds, {...submission, nextNode, isReturn:mode === 'return' || mode === 'denied'})
    if (mode === 'switched') nextNode.splice(0, 1, {NodeId:'N2-next', ExecUserList:[]})
    if (mode === 'parallel') {
      await pending
      expect(http.calls).toHaveLength(1)
      expect(http.calls[0]?.data).toMatchObject({nextNode})
    } else {
      await expect(pending).rejects.toThrow()
      expect(http.calls).toHaveLength(0)
      expect(command.hasUnconfirmedSave).toBe(false)
      expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
    }
  } finally {ds.destroy()}
})

it.each(['default','same-name','forged','duplicate','mixed-key','over','under','zero','other-node','missing-view','extended','wrong-view','refresh','refresh-candidates','refresh-options'])('checks original people for %s', async mode => {
  const {ds, http, command, readOptions, optionsView} = await fixture()
  try {
    const expanded = ['missing-view','extended','wrong-view','refresh','refresh-candidates','refresh-options'].includes(mode)
    const users = [{UserId:'U1', UserName:'同名'}, {UserId:'U3', UserName:'王五'}]
    const definition = {nodeId:'N1', minNum:mode === 'zero' ? 0 : 1, maxNum:mode === 'zero' ? 0 : mode === 'over' ? 1 : 2, userList:users, allowChange:expanded}
    http.options['execUser'] = mode === 'other-node' ? [{...definition, nodeId:'N3'}] : [definition]
    await readOptions()
    if (expanded && mode !== 'missing-view') {
      const resource = {resourceType:'logical-view', resourceId:'workflow:approval-candidates'}
      const base = ensureDataSetResourceView({dataSet:ds, tableName:'ApprovalCandidates', resource, columns:[{name:'id', primary:true}, {name:'name'}, {name:'value'}, {name:'nodeId'}]})
      const view = base.dataTable?.addView('node-0')
      if (!view) throw Error('missing node view')
      const dir = {resourceType:'logical-view', resourceId:'directory'}
      const directory = ensureDataSetResourceView({dataSet:ds, tableName:'Base_UserInfo', resource:dir, columns:[{name:'rowid', primary:true}, {name:'UserName'}]})
      directory.queryConfig = {allPages:true}
      bindDataSetReadonlyCommandQuery(directory, {resource:dir, guard:() => {}, loadRows:async () => [{rowid:'U2', UserName:'同名'}]})
      await directory.refresh()
      bindDataSetReadonlyCommandQuery(view, createFlowRunCandidatesBinding({view, source:optionsView, guard:() => {}, userDirectory:() => directory}))
      view.queryContext = {nodeId:'N1'}
      view.queryConfig = {pagination:'none'}
      await view.refresh()
      expect(view.loadingError).toBeNull()
      expect(view.rows.map(row => row['value'])).toContain('U2:同名')
      if (mode === 'wrong-view') view.queryContext = {nodeId:'N3'}
      if (mode === 'refresh-options') await readOptions()
      http.interceptors.request.use({onRequest: async config => {
        if (config.method === 'POST' && mode === 'refresh') await directory.refresh()
        if (config.method === 'POST' && mode === 'refresh-candidates') await view.refresh()
        return config
      }})
    }
    const selected = expanded || mode === 'same-name' ? ['U2:同名'] : mode === 'forged' ? ['U1:王五']
      : mode === 'duplicate' ? ['U1:同名','U1:同名'] : mode === 'mixed-key' ? ['U1','U1:同名']
      : mode === 'under' ? [] : mode === 'over' ? ['U1:同名','U3:王五'] : ['U1:同名']
    const nextNode = [{NodeId:'N1', ExecUserList:selected}]
    const pending = submitApprovalCommand(ds, {...submission, nextNode})
    if (mode === 'default' || mode === 'extended') {
      await pending
      expect(http.calls).toHaveLength(1)
      expect(http.calls[0]?.data).toMatchObject({nextNode})
    } else {
      await expect(pending).rejects.toThrow()
      expect(http.calls).toHaveLength(0)
      expect(command.hasUnconfirmedSave).toBe(false)
      expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
    }
  } finally {ds.destroy()}
})

it.each(['options', 'submit', 'revoke', 'sent'])('rechecks step uniqueness during %s even if the original row stays intact', async mode => {
  const {ds, http, steps, command, optionsView, readOptions} = await fixture([{rowid:'S1', WFOBJID:'WF1'}, {rowid:'S2', WFOBJID:'WF2'}])
  const collide = () => {steps.rows[1]!['rowid'] = 'S1'}
  try {
    if (mode === 'options') {
      http.beforeOptions = async () => collide()
      optionsView.queryContext = {modelId:'FM1', stepId:'S1', busRowId:'BUS1', formid:'F1'}
      await optionsView.refresh()
      expect(optionsView.loadingError?.message).toMatch(/唯一/)
      expect(optionsView.rows).toHaveLength(0)
      return
    }
    await readOptions()
    if (mode === 'sent') http.afterDispatch = collide
    else http.interceptors.request.use({onRequest: async config => {
      if (config.url?.startsWith('/api/Flow/')) collide()
      return config
    }})
    const input = mode === 'revoke' ? {action:'revoke', flowObjectId:'WF1', stepId:'S1'} : submission
    await expect(submitApprovalCommand(ds, input)).rejects.toThrow(mode === 'sent' ? /未知/ : /唯一/)
    expect(command.hasUnconfirmedSave).toBe(mode === 'sent')
    if (mode === 'sent') await expect(submitApprovalCommand(ds, input)).rejects.toThrow(/未知/)
    else expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(http.calls).toHaveLength(mode === 'sent' ? 1 : 0)
  } finally {ds.destroy()}
})

it('P16 keeps a plain application independent of workbench projections and commands', async () => {
  const http = new Http(), scenarioId = 'plain-application'
  const config = new ScenarioViewConfig(scenarioId, JSON.stringify({scenarioId, tables:{
    ApprovalOptions:{modelBinding:{modelName:'ApprovalOptions',modelId:'plain-model'},views:{default:{autoLoad:false,queryConfig:{fields:['rowid','name']}}}},
  }}))
  const input = {config, http, readScope:vi.fn(() => ({token:'t',headers:{}})), assertCurrent:vi.fn()}
  expect(createApprovalOptionsBindings(input)).toEqual({})
  expect(createApprovalCommandBindings(input)).toEqual({})
  expect(input.readScope).not.toHaveBeenCalled()
  const api = new DataSpaceRuntimeApi({http,readScope:()=>({token:'t',headers:{'X-AppId':'APP'}})})
  http.records={ApprovalOptions:[{rowid:'BUS1',name:'普通事项'}]}
  const ds = new LowcodeDataSpaceAssembler(api,http).assemble({config,space:{dataSpaceId:scenarioId,name:'普通应用'},
    models:buildFormalModels({ApprovalOptions:['rowid','name']},()=> 'plain-model'),relations:[],
    ...createApprovalOptionsBindings(input),...createApprovalCommandBindings(input)}).dataSet
  try {
    const ordinary=ds.getView('ApprovalOptions')!
    await ordinary.refresh()
    expect(ordinary.loadingError).toBeNull()
    expect(ordinary.rows).toMatchObject([{rowid:'BUS1',name:'普通事项'}])
    expect(ds.getView('ApprovalCommand')).toBeUndefined()
  } finally {ds.destroy()}
  expect(http.calls).toHaveLength(0)
})

it.each(['ApprovalOptions','ApprovalCandidates','AppendOptions','AppendCandidates','ApprovalContinuation','AppendStepStates','AppendHandleStates'])('P16 refuses %s on a same-name plain application view', name => {
  const scene = 'A5BADCEE11D2438CB9E75C2453A220A6'
  const config = new ScenarioViewConfig(scene, readFileSync('config/pages/workflow/flow-workbench/pagedata.json','utf8'))
  const http = new Http(), readScope = vi.fn(() => ({token:'t',headers:{}}))
  const factory = createApprovalOptionsBindings({config,http,readScope,assertCurrent:()=>{}}).projectionBindings?.[name]
  if (!factory) throw Error('missing projection')
  const ds = new DataSet({dataSetName:'ordinary',scenarioId:'plain-application',tables:{}})
  try {
    for (const tableName of new Set(['ApprovalOptions','AppendOptions','WFOBJ_FLOW_RELATIONLINE_STEP',name])) {
      ensureDataSetResourceView({dataSet:ds,tableName,resource:{resourceType:'logical-view',resourceId:tableName},columns:[{name:'id',primary:true}]})
    }
    expect(() => factory(ds.getView(name)!)).toThrow(/审批工作台/)
    expect(readScope).not.toHaveBeenCalled()
    expect(http.calls).toHaveLength(0)
  } finally {ds.destroy()}
})

it('P16 drops late options when the same business object changes steps and reads the new step independently', async () => {
  const {ds,http,optionsView}=await fixture([{rowid:'S1',WFOBJID:'WF1'},{rowid:'S2',WFOBJID:'WF1'}],false)
  try {
    const context={modelId:'FM1',stepId:'S1',busRowId:'BUS1',formid:'F1'}
    optionsView.queryContext=context
    http.beforeOptions=async()=>{optionsView.queryContext={...context,stepId:'S2'}}
    await optionsView.refresh()
    expect(optionsView.rows).toHaveLength(0)
    delete http.beforeOptions
    http.options={curNode:{rowid:'NEW'}}
    await optionsView.refresh()
    expect(optionsView.loadingError).toBeNull()
    expect(optionsView.rows[0]?.['payload']).toEqual(http.options)
    expect(http.calls.map(call=>call.params)).toEqual([context,{...context,stepId:'S2'}])
  } finally {ds.destroy()}
})
it.each(['ApprovalOptions','ApprovalContinuation'])('P16 rejects replaced %s before consulting the successor', async name => {
  const {ds,config,http}=await fixture()
  try {
    const continuation=ensureDataSetResourceView({dataSet:ds,tableName:'ApprovalContinuation',resource:{resourceType:'logical-view',resourceId:'workflow:approval-continuation'},columns:[{name:'id',primary:true},{name:'enableNext',type:'boolean'}]})
    const factory=createApprovalOptionsBindings({config,http,readScope:()=>({token:'t',headers:{}}),assertCurrent:()=>{}}).projectionBindings?.['ApprovalContinuation']
    if (!factory) throw Error('missing continuation')
    bindDataSetReadonlyCommandQuery(continuation,factory(continuation))
    continuation.queryContext={stepId:'S1'}
    const get=ds.getView.bind(ds)
    const lookup=vi.spyOn(ds,'getView').mockImplementation((table,id)=>table===name?undefined:get(table,id))
    try {
      await continuation.refresh()
      expect(continuation.loadingError).toBeTruthy()
      expect(continuation.rows).toHaveLength(0)
      expect(http.calls).toHaveLength(0)
    } finally {lookup.mockRestore()}
    await continuation.refresh()
    expect(continuation.loadingError).toBeNull()
    expect(continuation.rows[0]?.['enableNext']).toBe(true)
    expect(http.calls).toMatchObject([{url:'/api/Flow/CanAutoSubmitAfter',data:{curStepId:'S1'}}])
  } finally {ds.destroy()}
})
it.each(['gone','other-person','other-task','other-step','other-node','other-model','other-instance','conflict','ambiguous'])('P17 checks the live waiting task before dispatch after %s',async mode=>{
  const {ds,http,waiting,rows,command}=await fixture()
  try {
    const initial=rows[0]!, loaded=waiting.rows[0]
    rows[0]={...initial}
    if(mode==='gone')rows.splice(0)
    if(mode==='other-person')rows[0]!.UserID='U2'
    if(mode==='other-task')rows[0]!.rowid='WAIT2'
    if(mode==='other-step')rows[0]!.StepID='S2'
    if(mode==='other-node')rows[0]!.NodeID='N3'
    if(mode==='other-model')rows[0]!.FlowID='FM2'
    if(mode==='other-instance')rows[0]!.wfid='WF2'
    if(mode==='conflict')rows[0]!.WFOBJID='WF2'
    if(mode==='ambiguous')rows.push({...initial,rowid:'WAIT2'})
    for(const action of ['submit','back','forceBack','toCreator']){
      await expect(submitApprovalCommand(ds,{...submission,action,nodeId:'N1'})).rejects.toThrow(/待办/)
      expect(waiting.rows[0]).toBe(loaded)
      expect(http.calls).toHaveLength(0)
      expect(command.hasUnconfirmedSave).toBe(false)
      expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
    }
    rows.splice(0,rows.length,initial)
    await submitApprovalCommand(ds,submission)
    expect(http.calls).toHaveLength(1)
  }finally{ds.destroy()}
})
it.each(['read-error','incomplete','user-switch','changed-context','hidden'])('P17 keeps a %s waiting check unsent and releases the temporary view',async mode=>{
  const {ds,http,waiting,command,waitingPage}=await fixture()
  const create=waiting.createQueryView.bind(waiting)
  const probe=vi.spyOn(waiting,'createQueryView').mockImplementationOnce(id=>{
    const fresh=create(id)
    if(mode==='read-error')vi.spyOn(fresh,'refresh').mockRejectedValueOnce(Error('待办读取失败'))
    if(mode==='incomplete')waitingPage.additionalRows=1
    if(mode==='user-switch')actor.userId='U2'
    if(mode==='changed-context')fresh.queryContext={...fresh.queryContext,stepId:'S2'}
    if(mode==='hidden'){
      const access=fresh.fieldAccess.bind(fresh)
      vi.spyOn(fresh,'fieldAccess').mockImplementation((row,key)=>key==='UserID'?{...access(row,key),read:'masked'}:access(row,key))
    }
    return fresh
  })
  try{
    await expect(submitApprovalCommand(ds,submission)).rejects.toThrow(/未发送审批/)
    expect(probe.mock.results[0]?.value.destroyed).toBe(true)
    expect(http.calls).toHaveLength(0)
    expect(command.hasUnconfirmedSave).toBe(false)
    expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
  }finally{actor.userId='U1';probe.mockRestore();ds.destroy()}
})
it.each(['before','after'])('P17 rechecks the captured pre-save proof only before transport when it expires %s dispatch',async mode=>{
  const {ds,http,command}=await fixture()
  try{
    let valid=true
    const save=vi.fn(async()=>()=>valid)
    if(mode==='before')http.interceptors.request.use({onRequest:async config=>{valid=false;return config}})
    else http.afterDispatch=()=>{valid=false}
    const result=submitFlowBusinessPage({
      page:{flowSaveRequired:true,flowSubmitEnd:save},payload:{},assertCurrent:()=>{},isUnconfirmed:()=>command.hasUnconfirmedSave,
      submit:assertReady=>submitApprovalCommand(ds,submission,assertReady),
    })
    if(mode==='before')await expect(result).rejects.toThrow(/表单保存/)
    else await expect(result).resolves.toBe(true)
    expect(save).toHaveBeenCalledOnce()
    expect(http.calls).toHaveLength(mode==='before'?0:1)
    expect(command.hasUnconfirmedSave).toBe(false)
    expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
  }finally{ds.destroy()}
})
function stepPage(input:readonly {rowid:string;WFOBJID:string}[],params:Readonly<QueryParams>){
  const defaults={ReceiveNodeModelId:'N2',StepState:0,STATUS:'0',STEPTYPE:'0',FlowID:'FM1',WFMID:'FM1',ReceiveUserId:'U1',LastStepID:'PREV'}
  const rows=input.map(row=>({...defaults,...row}))
  return DataViewLocalQuery.select({rows,params,primaryKeys:['rowid'],fields:new Set(['rowid','WFOBJID',...Object.keys(defaults)])})
}

it.each(['hidden-model', 'masked-business', 'missing', 'duplicate', 'refreshed'])('blocks a decision when the instance check is %s', async mode => {
  const {ds, http, target, command} = await fixture()
  try {
    if (mode === 'hidden-model') http.hiddenFields['WFOBJ_FLOW'] = ['WFMID']
    if (mode === 'masked-business') http.maskedFields['WFOBJ_FLOW'] = ['BusTblObjID']
    if (mode === 'missing') http.records['WFOBJ_FLOW'] = []
    if (mode === 'duplicate') http.records['WFOBJ_FLOW'] = [target, {...target}]
    if (mode === 'refreshed') http.interceptors.request.use({onRequest: async config => {
      if (config.url?.startsWith('/api/Flow/')) await ds.getView('WFOBJ_FLOW', 'handlingInstance')!.refresh()
      return config
    }})
    await expect(submitApprovalCommand(ds, submission)).rejects.toThrow()
    expect(http.calls).toHaveLength(0)
    expect(command.hasUnconfirmedSave).toBe(false)
    expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
  } finally {ds.destroy()}
})

const instanceChecks = ['submit', 'back', 'forceBack', 'toCreator'].flatMap(action =>
  ['WFMID', 'BusTblObjID', 'denied', 'unchanged'].map(change => ({action, change})))

it.each(instanceChecks)('checks the original instance before $action with $change', async ({action, change}) => {
  const {ds, http, objects, steps, waiting, command, target} = await fixture()
  try {
    const source = objects.rows[0], step = steps.rows[0], task = waiting.rows[0]
    const reads = http.reads.length
    if (change === 'denied') http.beforeDefinitionRead = async () => {throw Error('当前人已无实例读权')}
    if (change === 'WFMID' || change === 'BusTblObjID') {
      http.records['WFOBJ_FLOW'] = [{...target, [change]:'OTHER'}]
    }
    const result = submitApprovalCommand(ds, {...submission, action, nodeId:'N1'})
    if (change === 'unchanged') {
      await result
      expect(http.calls).toHaveLength(1)
    } else {
      await expect(result).rejects.toThrow(/未发送审批/)
      expect(http.calls).toHaveLength(0)
      expect(http.reads.slice(reads)).toMatchObject([{table:'WFOBJ_FLOW', data:{Table:[{Filter:expect.anything()}]}}])
    }
    expect(objects.rows[0]).toBe(source)
    expect(steps.rows[0]).toBe(step)
    expect(waiting.rows[0]).toBe(task)
    expect(command.hasUnconfirmedSave).toBe(false)
    expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
  } finally {ds.destroy()}
})

it.each(['StepState','STATUS','STEPTYPE','ReceiveUserId','ReceiveNodeModelId','LastStepID','WFMID','FlowID','gone','duplicate'])('rechecks decision state after competing change to %s while the waiting row remains',async change=>{
  const rows=[{rowid:'S1',WFOBJID:'WF1'}]
  const {ds,steps,http,command,waiting}=await fixture(rows)
  try {
    const original=steps.rows[0],task=waiting.rows[0]
    if(change==='gone')rows.splice(0)
    else if(change==='duplicate')rows.push({...rows[0]!})
    else Reflect.set(rows[0]!,change,change==='StepState'?1:'changed')
    for(const action of ['submit','back','forceBack','toCreator']){
      await expect(submitApprovalCommand(ds,{...submission,action,nodeId:'N1'})).rejects.toThrow(/步骤/)
      expect(steps.rows[0]).toBe(original)
      expect(waiting.rows[0]).toBe(task)
      expect(http.calls).toHaveLength(0)
      expect(command.hasUnconfirmedSave).toBe(false)
      expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
    }
    rows.splice(0,rows.length,{rowid:'S1',WFOBJID:'WF1'})
    await submitApprovalCommand(ds,submission)
    expect(http.calls).toHaveLength(1)
  } finally {ds.destroy()}
})

it.each(['before','after'])('retains decision state proof when the original step changes %s dispatch',async timing=>{
  const {ds,steps,http,command}=await fixture()
  try{
    const change=()=>{steps.rows[0]!['StepState']=1}
    if(timing==='before')http.interceptors.request.use({onRequest:async config=>{
      if (config.url?.startsWith('/api/Flow/')) change()
      return config
    }})
    else http.afterDispatch=change
    await expect(submitApprovalCommand(ds,submission)).rejects.toThrow()
    expect(http.calls).toHaveLength(timing==='before'?0:1)
    expect(command.hasUnconfirmedSave).toBe(timing==='after')
    if(timing==='after'){
      await expect(submitApprovalCommand(ds,submission)).rejects.toThrow(/未知/)
      expect(http.calls).toHaveLength(1)
    }
  }finally{ds.destroy()}
})
it.each([{StepState:null},{StepState:''},{StepState:['0']},{FlowID:'other'},{WFMID:'other'}])('rejects invalid original decision state %j',async invalid=>{
  const row={rowid:'S1',WFOBJID:'WF1',...invalid}
  const {ds,http,command}=await fixture([row])
  try{
    await expect(submitApprovalCommand(ds,submission)).rejects.toThrow(/步骤/)
    expect(http.calls).toHaveLength(0)
    expect(command.hasUnconfirmedSave).toBe(false)
  }finally{ds.destroy()}
})
