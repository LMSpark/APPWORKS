import {expect, it} from 'vitest'
import {DataSet, type DataRow} from '@spark-appworks/spark-data'
import {DimensionSourceBindings} from '../index'

const scope = {applicationId: 'APP', nodeId: 'NODE', dataSpaceId: 'SPACE'}
const row = {id: 'B', source_kind: 'data-model', source_application_id: 'APP', source_node_id: 'NODE',
  source_model_id: 'MODEL', source_model_meta_name: 'Expense', source_contract_id: '', projection_role: 'business-result',
  event_code: 'changed', binding_version: '2.0', payload_version: '03'}

it('only retains the saved identity and two independent versions', () => {
  const saved = DimensionSourceBindings.capture({...row, description: 'private'}, scope)
  expect(saved).toEqual({...scope, id: 'B', sourceKind: 'data-model', modelId: 'MODEL', modelMetaName: 'Expense',
    contractId: '', projectionRole: 'business-result', eventCode: 'changed', bindingVersion: 2, payloadVersion: 3})
  expect(Object.isFrozen(saved)).toBe(true)
})

it.each([
  {id: ' '}, {source_kind: 'other'}, {source_application_id: 'OTHER'}, {source_node_id: 'OTHER'},
  {source_model_id: ''}, {source_model_meta_name: ' Expense'}, {source_contract_id: 'C'},
  {source_kind: 'platform-event'}, {projection_role: 'unknown'}, {event_code: 'changed '},
  {binding_version: true}, {binding_version: '2e0'}, {binding_version: '9007199254740993'},
  {payload_version: undefined}, {payload_version: '3.0000000000000001'},
])('refuses an invalid binding identity %o', patch => {
  expect(() => DimensionSourceBindings.capture({...row, ...patch}, scope)).toThrow(/绑定|事件编码|版本|合同|模型/)
})

it('requires the contract identity for a registered event and keeps its payload version', () => {
  const event = {...row, source_kind: 'platform-event', source_model_id: null, source_model_meta_name: null}
  expect(() => DimensionSourceBindings.capture(event, scope)).toThrow(/合同/)
  expect(DimensionSourceBindings.capture({...event, source_contract_id: 'C'}, scope)).toMatchObject({
    contractId: 'C', modelId: '', modelMetaName: '', payloadVersion: 3,
  })
})

it.each([{status: '1'}, {binding_id: 'OTHER'}, {binding_version: '3'}, {protocol_version: '2'}, {policy_version: '0x4'}])(
  'refuses a draft outside the saved binding or draft protocol %o', patch => {
    const saved = DimensionSourceBindings.capture(row, scope)
    const draft = {binding_id: 'B', binding_version: '2', protocol_version: '1', policy_version: '4', status: '0'}
    expect(DimensionSourceBindings.policyDraft(draft, saved)).toBe(4)
    expect(() => DimensionSourceBindings.policyDraft({...draft, ...patch}, saved)).toThrow(/草稿|协议版本|配置版本/)
  })

const active = {...row, binding_code: 'updated', status: 1, effective_from: null, effective_to: null}

function sources(rows: DataRow[]) {
  const modelName = 'Bil_Dimension_Source_Binding'
  const data = DataSet.fromJson({scenarioId: 'dimensions', tables: {[modelName]: {
    modelBinding: {modelName, modelId: 'binding'},
    views: {default: {autoLoad: false}, check: {autoLoad: false, filterExpression: {field: 'event_code', operator: 'eq',
      value: {Type: 'GetInputParam', ParamName: 'eventCode'}}}},
    columns: Object.keys(active).map(name => ({name, type: 'string', isPrimaryKey: name === 'id'})),
  }}})
  const view = data.getView(modelName, 'check')!
  view.bindQueryExecutor({executeQuery: async () => ({
    rows, total: rows.length, countReported: true, resultPrimaryKey: 'id', rowKey: item => item['id'], assertIdentity: () => undefined,
    readFieldAccess: () => 'visible', fieldAccess: () => ({read: 'visible', write: 'denied', component: 'readonly', required: false, writeMode: 'readonly'}),
    addActionState: () => 'hidden', editActionState: () => 'hidden', deleteActionState: () => 'hidden',
    createChildActionState: () => 'hidden', viewActionState: () => 'enabled',
  })})
  const verify = () => DimensionSourceBindings.requireActive(view, 'changed', (item, field) => item[field] === 1)
  return {data, view, verify}
}

it.each([
  {binding_version: '0x2'}, {payload_version: '3e0'}, {payload_version: false},
  {source_contract_id: 'C'}, {source_kind: 'platform-event', source_contract_id: 'C'},
  {source_application_id: ' APP'}, {source_node_id: 'NODE '}, {source_model_meta_name: ' Expense'},
  {binding_code: 3}, {event_code: 'other'}, {status: 0}, {effective_to: '2000-01-01'},
])('does not enable a rule using an invalid source %o', async patch => {
  const {data, verify} = sources([{...active, ...patch}])
  try {
    await expect(verify()).rejects.toThrow('来源锚点')
  } finally {data.destroy()}
})

it('accepts another valid platform source without replacing the view or inventing a blueprint', async () => {
  const {data, view, verify} = sources([{...active, binding_version: '0x2'}, {...active, id: 'C', binding_code: 'second',
    source_kind: 'platform-event', source_contract_id: 'contract', source_model_id: null, source_model_meta_name: null}])
  try {
    await verify()
    expect(view.rows).toHaveLength(0)
    expect(view.queryContext).toEqual({})
    view.filterExpression = {field: 'event_code', operator: 'eq', value: 'changed'}
    await expect(verify()).rejects.toThrow('按事件编码')
  } finally {data.destroy()}
})

it('keeps all eligible original sources and distinguishes same-name replacements in another application', async () => {
  const rows = [{...active}, {...active, id:'C', source_application_id:'APP2'}]
  const {data,verify} = sources(rows)
  try {
    const original = await verify()
    rows.reverse()
    rows[0]!.source_application_id = 'APP3'
    const retained = await verify()
    retained.assertRetained(original)
    rows[1]!.source_node_id = 'OTHER'
    const changed = await verify()
    expect(() => changed.assertRetained(original)).toThrow('来源')
    rows[1]!.source_node_id = 'NODE'
    rows[1]!.binding_version = '9'
    expect(() => changed.assertRetained(original)).toThrow('来源')
    const newer = await verify()
    expect(() => newer.assertRetained(original)).toThrow('来源')
  } finally {data.destroy()}
})
