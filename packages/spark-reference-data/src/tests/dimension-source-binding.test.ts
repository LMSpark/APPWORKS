import {expect, it} from 'vitest'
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
