import {afterEach, describe, expect, it, vi} from 'vitest'
import type {DataSpaceDesignApi} from '@/platform-adapters/api'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import type {DimensionSourceSavedBinding} from '@spark-appworks/spark-reference-data'
import {DimensionSourceCommitPolicyEditor} from '@/platform-adapters/resources/structured-config/dimension-source/commit-policy-editor'
import {viewKey} from '@/platform-adapters/resources/structured-config/dimension-source/view-support'
import {catalogField, createDimensionSourceRuntime} from './dimension.fixture'

type FormalModel = Awaited<ReturnType<DataSpaceDesignApi['readModels']>>[number]

const runtimes: PageRuntime[] = []
afterEach(() => runtimes.splice(0).forEach(runtime => runtime.dispose()))

function formal(id: string, metaName: string, primaryKey: string, columns: Record<string, string>, sourceType = '数据库表'): FormalModel {
  return {id, name: metaName, metaName, sourceType, sourceId: 'DB', sourceName: metaName, primaryKey, businessMain: false, raw: {},
    fields: Object.entries(columns).map(([name, type], order) => ({id: `${id}-${name}`, modelId: id, name, canonicalName: name,
      primaryKey: name === primaryKey, description: name, type, output: true, computed: false, order, orderType: '', raw: {}}))}
}
const columns = (names: readonly string[]) => Object.fromEntries(names.map(name => [name, 'string']))
const PROTOCOL_MODELS: readonly FormalModel[] = [
  formal('MODEL', 'Expense', 'rowid', {rowid: 'string', commit_ref: 'nvarchar(64)', amount: 'decimal', payload: 'json'}),
  formal('ROOT', 'CommitRoot', 'id', columns(['id', 'initial_commit_id'])),
  formal('INTENT', 'CommitIntent', 'id', columns(['id', 'root_id', 'predecessor_id', 'binding_id', 'binding_version', 'policy_id', 'policy_version',
    'expected_source_commit_id', 'request_digest', 'facts_digest', 'ordinal'])),
  formal('SUCC', 'CommitSuccessor', 'id', columns(['id', 'root_id', 'next_commit_id'])),
  formal('FACT', 'CommitFact', 'id', columns(['id', 'commit_id', 'field_id', 'value_type', 'value_state', 'value_text', 'value_number',
    'value_boolean', 'value_datetime'])),
  formal('HEAD', 'CommitHead', 'root_id', columns(['root_id', 'head_commit_id', 'binding_id', 'binding_version', 'policy_id', 'policy_version',
    'chain_complete', 'commit_count', 'successor_count', 'source_established', 'source_state']), '数据库视图'),
]
const savedBinding: DimensionSourceSavedBinding = {id: 'B1', sourceKind: 'data-model', eventCode: 'expense.changed', bindingVersion: 2,
  applicationId: 'APP', nodeId: 'NODE', dataSpaceId: 'SPACE-A', contractId: '', payloadVersion: 1,
  projectionRole: 'business-result', modelId: 'MODEL', modelMetaName: 'Expense'}
const bindingRow = {id: 'B1', binding_code: 'expense-source', source_application_id: 'APP', source_node_id: 'NODE', source_kind: 'data-model',
  source_model_id: 'MODEL', source_model_meta_name: 'Expense', source_contract_id: '', event_code: 'expense.changed', payload_version: 1,
  binding_version: 2, status: 0, projection_role: 'business-result', account_field_id: '', account_field_name: ''}

async function open(policies: Array<Record<string, unknown>> = [], binding: Record<string, unknown> = bindingRow,
  original: DimensionSourceSavedBinding = savedBinding) {
  const f = await createDimensionSourceRuntime()
  runtimes.push(f.runtime)
  f.http.records['Base_DataModel']!.push(...PROTOCOL_MODELS.slice(1).map(model => ({rowid: model.id, dataSetId: 'SPACE-A', Name: model.metaName,
    MetaName: model.metaName, Type: model.sourceType})))
  f.http.records['Base_DataModel_Field']!.push(catalogField('F-REF', 'MODEL', 'commit_ref', {FieldType: 'nvarchar(64)'}),
    catalogField('F-PAYLOAD', 'MODEL', 'payload', {FieldType: 'json'}))
  f.http.records['Bil_Dimension_Source_Binding'] = [binding]
  f.http.records['Bil_Dimension_Source_Commit_Policy'] = policies
  const readModels = vi.fn<DataSpaceDesignApi['readModels']>(async () => [...PROTOCOL_MODELS])
  const editor = new DimensionSourceCommitPolicyEditor({dataSet: f.dataSet, readModels, binding: original,
    target: {applicationId: 'APP', nodeId: 'NODE', dataSpaceId: 'SPACE-A', assertCurrent: () => undefined}})
  return {...f, editor, readModels}
}

function fillDraft(f: Awaited<ReturnType<typeof open>>, values: Record<string, unknown> = {}) {
  for (const [key, value] of Object.entries({root_meta_name: 'CommitRoot', intent_meta_name: 'CommitIntent', successor_meta_name: 'CommitSuccessor',
    fact_meta_name: 'CommitFact', head_meta_name: 'CommitHead', source_commit_field: 'commit_ref', ...values})) {
    f.editor.draft.updateEditingValue(f.editor.draftId!, key, value)
  }
}
async function addFact(f: Awaited<ReturnType<typeof open>>, values: Record<string, unknown>) {
  await f.editor.addFact()
  const id = f.editor.factIds().at(-1)!
  for (const [key, value] of Object.entries(values)) f.editor.facts.updateEditingValue(id, key, value)
  return id
}
type Arrange = (f: Awaited<ReturnType<typeof open>>) => Promise<unknown>
const amountFact: Arrange = f => addFact(f, {field_id: 'a', source_field: 'amount', value_type: 'number'})

describe('维度来源提交协议草稿编辑 owner', () => {
  it('prefills the next version from the bound source model and offers its output non-computed fields', async () => {
    const f = await open([{id: 'P-OLD', binding_id: 'B1', status: 0, protocol_version: 1, binding_version: 2, policy_version: 3, field_count: 1}])
    await f.editor.load()
    expect(f.editor.sourceSelectable).toBe(false)
    expect(f.editor.policyIds()).toEqual(['P-OLD'])
    const draft = f.editor.draft.getEditingRow(f.editor.draftId!)
    expect(Number(draft?.['policy_version'])).toBe(4)
    expect(draft).toMatchObject({source_meta_name: 'Expense', source_key_field: 'rowid', source_commit_field: ''})
    expect(f.editor.sourceFields.rows.map(row => row['canonicalName'])).toEqual(['rowid', 'amount', 'account_set', 'commit_id', 'commit_ref', 'payload'])
    expect(f.editor.models.rows.map(row => row['Name'])).toEqual(['Expense', 'ExpenseLine', 'CommitRoot', 'CommitIntent', 'CommitSuccessor',
      'CommitFact', 'CommitHead'])
  })

  it('saves an immutable draft with a digest identity and facts in one DataSet save, then verifies the readback', async () => {
    const f = await open()
    await f.editor.load()
    fillDraft(f)
    await addFact(f, {field_id: 'amount', source_field: 'amount', value_type: 'number', required_flag: true})
    await addFact(f, {field_id: 'customer', source_field: 'payload', source_path: '["customer","id"]', value_type: 'string'})
    const requests = vi.fn(async () => undefined)
    f.http.beforeSave = requests
    await f.editor.saveDraft()
    expect(requests).toHaveBeenCalledTimes(1)
    const [policy] = f.http.records['Bil_Dimension_Source_Commit_Policy'] ?? []
    expect(policy).toMatchObject({binding_id: 'B1', source_meta_name: 'Expense', head_meta_name: 'CommitHead', source_key_field: 'rowid',
      source_commit_field: 'commit_ref'})
    expect([Number(policy?.['policy_version']), Number(policy?.['field_count'])]).toEqual([1, 2])
    expect(String(policy?.['id'])).toMatch(/^[0-9a-f]{32}$/)
    expect(f.http.records['Bil_Dimension_Source_Commit_Field']).toEqual(expect.arrayContaining([
      expect.objectContaining({policy_id: policy?.['id'], field_id: 'amount', source_path: '', value_type: 'number'}),
      expect.objectContaining({policy_id: policy?.['id'], field_id: 'customer', source_path: '["customer","id"]'}),
    ]))
    expect(f.editor.policyIds()).toEqual([policy?.['id']])
    expect(f.editor.factIds()).toEqual([])
    expect(f.editor.draftId).toBeUndefined()
    await f.editor.startNextDraft()
    expect(Number(f.editor.draft.getEditingRow(f.editor.draftId!)?.['policy_version'])).toBe(2)
  })


  it.each(['wrong fact', 'wrong value', 'masked fact', 'wrong version'] as const)(
    'keeps the saved policy and its original facts pending after %s comes back',
    async problem => {
      const policyTable = 'Bil_Dimension_Source_Commit_Policy'
      const factTable = 'Bil_Dimension_Source_Commit_Field'
      const f = await open()
      await f.editor.load()
      fillDraft(f)
      const originalId = f.editor.draftId
      const factId = await addFact(f, {field_id: 'customer', source_field: 'payload', source_path: '["customer", "id"]', value_type: 'string'})
      let policies: Array<Record<string, unknown>> | undefined
      let facts: Array<Record<string, unknown>> | undefined
      const dispatch = vi.fn(async () => undefined)
      f.http.beforeSave = dispatch
      f.http.beforeDefinitionRead = async name => {
        if (name !== policyTable || f.http.saves.length === 0 || policies) return
        policies = structuredClone(f.http.records[policyTable]!)
        facts = structuredClone(f.http.records[factTable]!)
        if (problem === 'wrong fact') f.http.records[factTable] = [{...facts[0], id: 'OTHER-FACT'}]
        if (problem === 'wrong value') f.http.records[factTable] = [{...facts[0], source_path: '["id", "customer"]'}]
        if (problem === 'masked fact') f.http.maskedFields[factTable] = ['source_path']
        if (problem === 'wrong version') f.http.records[policyTable] = [{...policies[0], policy_version: 4}]
      }

      await expect(f.editor.saveDraft()).rejects.toThrow('原协议和事实回读待确认')
      expect(f.editor.draftId).toBe(originalId)
      expect(() => f.editor.discard()).toThrow('原协议和事实回读待确认')
      expect(dispatch).toHaveBeenCalledTimes(1)
      delete f.http.beforeDefinitionRead
      delete f.http.maskedFields[factTable]
      f.http.records[policyTable] = policies!
      f.http.records[factTable] = facts!.map(fact => ({...fact, source_path: ['customer', 'id']}))
      await expect(f.editor.saveDraft()).resolves.toBe(originalId)
      expect(f.editor.fields.rows.map(row => f.editor.fields.getPkKey(row))).toEqual([factId])
      const reopened = await open(structuredClone(f.http.records[policyTable]))
      reopened.http.records[factTable] = structuredClone(f.http.records[factTable])
      await reopened.editor.load()
      await reopened.editor.selectVersion(originalId!)
      expect(reopened.editor.fields.rows.map(row => reopened.editor.fields.getPkKey(row))).toEqual([factId])
      expect(dispatch).toHaveBeenCalledTimes(1)
    },
  )

  it('keeps the original receipt unresolved even when both rows already exist', async () => {
    const f = await open()
    await f.editor.load()
    fillDraft(f)
    await amountFact(f)
    const dispatch = vi.fn(async () => undefined)
    f.http.beforeSave = dispatch
    f.http.failAfterWrite = true
    await expect(f.editor.saveDraft()).rejects.toThrow('保存结果未知')
    expect(f.editor.unknown).toBe(true)
    await expect(f.editor.saveDraft()).rejects.toThrow()
    expect(f.editor.unknown).toBe(true)
    expect(dispatch).toHaveBeenCalledTimes(1)
  })

  it.each<[string, Arrange, Record<string, unknown>, string]>([
    ['no facts', async () => undefined, {}, '来源提交字段集合不能为空'],
    ['a stale policy version', amountFact, {policy_version: 0}, '来源提交配置版本必须是正整数'],
    ['the commit field as a fact', f => addFact(f, {field_id: 'a', source_field: 'commit_ref', value_type: 'string'}), {}, '来源提交引用字段不能配置为事实：commit_ref'],
    ['a type mismatch', f => addFact(f, {field_id: 'a', source_field: 'amount', value_type: 'boolean'}), {}, '来源字段 amount 的正式类型与配置不一致：decimal'],
    ['a path on a non-JSON field', f => addFact(f, {field_id: 'a', source_field: 'amount', source_path: '["x"]', value_type: 'number'}),
      {}, '来源字段 amount 路径源必须是正式 JSON 字段：decimal'],
    ['a prototype path segment', f => addFact(f, {field_id: 'a', source_field: 'payload', source_path: '["__proto__"]', value_type: 'string'}),
      {}, '来源字段路径包含不允许的属性名'],
    ['duplicate protocol models', amountFact, {head_meta_name: 'CommitFact'}, '来源与五个协议 metaName 必须互不重复'],
    ['a table in the head role', amountFact, {head_meta_name: 'CommitRoot', root_meta_name: 'CommitHead'}, '来源提交需由五个普通表和一个数据库视图组成，且角色类型必须匹配'],
    ['a source field outside the model output', f => addFact(f, {field_id: 'a', source_field: 'secret', value_type: 'string'}),
      {}, '正式模型 Expense 的输出字段必须唯一：secret'],
    ['an unregistered protocol model', amountFact, {head_meta_name: 'Ghost'}, '正式蓝图数据空间缺少来源提交模型：Ghost'],
  ])('rejects %s without writing', async (_name, arrange, draft, message) => {
    const f = await open()
    await f.editor.load()
    fillDraft(f, draft)
    await arrange(f)
    await expect(f.editor.saveDraft()).rejects.toThrow(message)
    expect(f.http.saves).toEqual([])
  })

  it('requires a version above the latest formal version', async () => {
    const f = await open([{id: 'P-OLD', binding_id: 'B1', status: 0, protocol_version: 1, binding_version: 2, policy_version: 3, field_count: 1}])
    await f.editor.load()
    fillDraft(f, {policy_version: 3})
    await amountFact(f)
    await expect(f.editor.saveDraft()).rejects.toThrow('来源提交配置版本必须大于当前正式版本 3')
  })

  it('requires the prepared identity to match the submitted policy version', async () => {
    const f = await open()
    await f.editor.load()
    fillDraft(f, {policy_version: 4})
    await amountFact(f)
    await expect(f.editor.saveDraft()).rejects.toThrow('来源提交协议身份与原草稿版本不一致')
    expect(f.http.saves).toEqual([])
  })

  it('refuses to dispatch later facts after the formal preflight has started', async () => {
    const f = await open()
    await f.editor.load()
    fillDraft(f)
    const id = await addFact(f, {field_id: 'amount', source_field: 'amount', value_type: 'number'})
    f.http.beforeDefinitionRead = async table => {
      if (table === 'Bil_Dimension_Source_Binding') f.editor.facts.updateEditingValue(id, 'value_type', 'boolean')
    }
    await expect(f.editor.saveDraft()).rejects.toThrow('来源提交协议或事实字段在核验期间已变化')
    expect(f.http.saves).toEqual([])
  })

  it('discards the draft and its facts without writing', async () => {
    const f = await open()
    await f.editor.load()
    await amountFact(f)
    f.editor.discard()
    expect(f.editor.draftId).toBeUndefined()
    expect(f.editor.factIds()).toEqual([])
    expect(f.http.saves).toEqual([])
  })

  it('refuses non business-result bindings and binding version drift', async () => {
    const voucher = await open([], {...bindingRow, projection_role: 'source-voucher'})
    await expect(voucher.editor.load()).rejects.toThrow('来源提交只允许 business-result 来源绑定')
    const drift = await open([], {...bindingRow, binding_version: 3})
    await expect(drift.editor.load()).rejects.toThrow('来源提交请求绑定版本与正式绑定不一致')
  })

  it('keeps the selected facts until a complete replacement has been checked', async () => {
    const policy = {id: 'P1', binding_id: 'B1', status: 0, protocol_version: 1, binding_version: 2, policy_version: 1, field_count: 1}
    const f = await open([policy, {...policy, id: 'P2', policy_version: 2, field_count: 2}])
    const fact = {id: 'F1', policy_id: 'P1', field_id: 'amount', source_field: 'amount', source_path: '', value_type: 'number', required_flag: true}
    const rows = f.http.records['Bil_Dimension_Source_Commit_Field'] = [fact, {...fact, id: 'F2', policy_id: 'P2'}]
    await f.editor.load()
    await f.editor.selectVersion('P1')
    const first = f.editor.fields
    const prove = first.captureReadResult()
    await expect(f.editor.selectVersion('P2')).rejects.toThrow('field_count')
    expect(f.editor.fields).toBe(first)
    expect(first.queryContext).toEqual({policyId: 'P1'})
    expect(first.rows.map(row => row['id'])).toEqual(['F1'])
    prove()
    rows.push({...fact, id: 'F3', policy_id: 'P2', field_id: 'other'})
    await f.editor.selectVersion('P2')
    const second = f.editor.fields
    expect(second.rows.map(row => row['id']).sort()).toEqual(['F2', 'F3'])
    expect(f.dataSet.getView(second.tableName, second.viewId)).toBe(second)
    expect(first.destroyed).toBe(true)
    f.editor.discard()
    expect(second.destroyed).toBe(true)
  })

  it.each(['preflight', 'dispatch'] as const)('distinguishes a newer policy arriving at %s', async timing => {
    const f = await open()
    await f.editor.load()
    fillDraft(f)
    await amountFact(f)
    const policyId = f.editor.draftId
    const publish = () => f.http.records['Bil_Dimension_Source_Commit_Policy']!.push({
      id: 'P2', binding_id: 'B1', status: 0, protocol_version: 1, binding_version: 2, policy_version: 2, field_count: 1})
    if (timing === 'preflight') {
      publish()
      await expect(f.editor.saveDraft()).rejects.toThrow('必须大于当前正式版本')
      expect(f.http.saves).toHaveLength(0)
      return
    }
    const dispatch = vi.fn(async () => {publish()})
    f.http.beforeSave = dispatch
    await expect(f.editor.saveDraft()).resolves.toEqual({policyId, savedVersion: 1, newerVersion: 2})
    expect(f.editor.fields.rows.map(row => row['policy_id'])).toEqual([policyId])
    expect(f.editor.needsReadback).toBe(false)
    await f.editor.startNextDraft()
    expect(Number(f.editor.draft.getEditingRow(f.editor.draftId!)?.['policy_version'])).toBe(3)
    expect(dispatch).toHaveBeenCalledTimes(1)
  })

  it('keeps the runtime bound to the last selection after an earlier response arrives', async () => {
    const policy = {id: 'P1', binding_id: 'B1', status: 0, protocol_version: 1, binding_version: 2, policy_version: 1, field_count: 1}
    const f = await open([policy, {...policy, id: 'P2', policy_version: 2}])
    const fact = {id: 'F1', policy_id: 'P1', field_id: 'amount', source_field: 'amount', source_path: '', value_type: 'number', required_flag: true}
    f.http.records['Bil_Dimension_Source_Commit_Field'] = [fact, {...fact, id: 'F2', policy_id: 'P2'}]
    await f.editor.load()
    let resume: () => void = () => undefined
    const waiting = new Promise<void>(resolve => {resume = resolve})
    const started = vi.fn()
    f.http.beforeDefinitionRead = async name => {
      if (name !== 'Bil_Dimension_Source_Commit_Field') return
      delete f.http.beforeDefinitionRead
      started()
      await waiting
    }
    const earlier = f.editor.selectVersion('P1')
    try {
      await vi.waitFor(() => expect(started).toHaveBeenCalledOnce())
      await f.editor.selectVersion('P2')
    } finally {resume()}
    await expect(earlier).rejects.toThrow('选择已变化')
    const key = viewKey(f.editor.fields)
    expect(f.runtime.resolveView(key)?.rows.map(row => row['policy_id'])).toEqual(['P2'])
    f.editor.discard()
    expect(f.runtime.resolveView(key)).toBeUndefined()
  })

  it('shows a saved version only when its facts match field_count', async () => {
    const f = await open([{id: 'P1', binding_id: 'B1', status: 0, protocol_version: 1, binding_version: 2, policy_version: 1, field_count: 2}])
    f.http.records['Bil_Dimension_Source_Commit_Field'] = [{id: 'F1', policy_id: 'P1', field_id: 'amount', source_field: 'amount',
      source_path: '', value_type: 'number', required_flag: true}]
    await f.editor.load()
    await expect(f.editor.selectVersion('P1')).rejects.toThrow('来源提交字段集合与 field_count 不一致：1 / 2')
  })

  it.each([
    ['同键换事件', {event_code: 'other'}],
    ['载荷版本不符', {payload_version: 2}],
    ['版本是指数', {binding_version: '2e0'}],
    ['来源混入合同', {source_contract_id: 'platform.enterprise-task.v2'}],
  ])('协议核原绑定拒绝%s', async (_reason, patch) => {
    const f = await open([], {...bindingRow, ...patch})
    await expect(f.editor.load()).rejects.toThrow(/事件编码|版本|合同/)
    expect(f.editor.draftId).toBeUndefined()
    expect(f.http.saves).toEqual([])
  })

  it('平台注册事件按原合同和载荷版本开协议，拒绝同事件不同合同及未登记版本', async () => {
    const event = {sourceKind: 'platform-event', eventCode: 'enterprise.task.changed', modelId: '', modelMetaName: '',
      contractId: 'platform.enterprise-task.v2', payloadVersion: 2} as const
    const row = {...bindingRow, source_kind: event.sourceKind, event_code: event.eventCode, source_model_id: '', source_model_meta_name: '',
      source_contract_id: event.contractId, payload_version: event.payloadVersion}
    const original = {...savedBinding, ...event}
    const f = await open([], row, original)
    await f.editor.load()
    expect(f.editor.sourceSelectable).toBe(true)
    await f.editor.chooseSource('MODEL')
    expect(f.editor.draft.getEditingRow(f.editor.draftId!)).toMatchObject({source_meta_name: 'Expense'})
    fillDraft(f)
    await amountFact(f)
    f.http.records['Bil_Dimension_Source_Binding'] = [{...row, source_contract_id: 'another'}]
    await expect(f.editor.saveDraft()).rejects.toThrow(/平台事件合同/)
    expect(f.http.saves).toHaveLength(0)
    f.http.records['Bil_Dimension_Source_Binding'] = [{...row}]
    const id = f.editor.draftId!
    await expect(f.editor.saveDraft()).resolves.toBe(id)
    const other = await open([], {...row, payload_version: 3}, {...original, payloadVersion: 3})
    await expect(other.editor.load()).rejects.toThrow(/平台注册事件合同/)
    expect(other.editor.draftId).toBeUndefined()
  })

  it.each([{policy_version: '0x2'}, {policy_version: '9007199254740991'}, {protocol_version: '1e0'}])(
    '不以含混或不能递增的协议版本生成下一版 %o', async patch => {
      const f = await open([{id: 'P1', binding_id: 'B1', status: 0, protocol_version: 1, binding_version: 1, policy_version: 1,
        field_count: 1, ...patch}])
      await expect(f.editor.load()).rejects.toThrow(/版本/)
      expect(f.editor.draftId).toBeUndefined()
      expect(f.http.saves).toHaveLength(0)
    })

  it('协议核原绑定拒绝目录中同键已经更名的模型', async () => {
    const f = await open()
    f.http.records['Base_DataModel']![0]!['Name'] = 'Changed'
    await expect(f.editor.load()).rejects.toThrow(/绑定模型/)
    expect(f.editor.draftId).toBeUndefined()
    expect(f.http.saves).toHaveLength(0)
  })

  it('协议核原绑定拒绝正式模型目录里同名异键的来源', async () => {
    const f = await open()
    await f.editor.load()
    fillDraft(f)
    await amountFact(f)
    f.readModels.mockResolvedValueOnce([...PROTOCOL_MODELS, {...PROTOCOL_MODELS[0]!, id: 'ANOTHER'}])
    await expect(f.editor.saveDraft()).rejects.toThrow(/模型.*唯一/)
    expect(f.http.saves).toHaveLength(0)
  })

  it.each([{binding_version: '4'}, {binding_id: 'ANOTHER'}, {binding_version: '0x2'}, {status: '1'}, {protocol_version: '2'}])('协议核原绑定拒绝草稿指向另一绑定或版本 %o', async patch => {
    const f = await open()
    await f.editor.load()
    fillDraft(f, patch)
    await amountFact(f)
    await expect(f.editor.saveDraft()).rejects.toThrow(/绑定|草稿|协议版本/)
    expect(f.http.saves).toHaveLength(0)
    expect(f.editor.draftId).toBeDefined()
  })

  it('协议核原绑定拒绝把事实写到别的策略版本', async () => {
    const f = await open()
    await f.editor.load()
    fillDraft(f)
    await addFact(f, {field_id: 'a', source_field: 'amount', value_type: 'number', policy_id: 'ANOTHER'})
    await expect(f.editor.saveDraft()).rejects.toThrow(/事实.*原协议/)
    expect(f.http.saves).toHaveLength(0)
  })

  it('协议核原绑定在模型读取期间事件编码不可读时不建草稿', async () => {
    const f = await open()
    f.http.beforeDefinitionRead = async name => {
      if (name === 'Bil_Dimension_Source_Commit_Policy') f.http.maskedFields['Bil_Dimension_Source_Binding'] = ['event_code']
    }
    await expect(f.editor.load()).rejects.toThrow()
    expect(f.editor.draftId).toBeUndefined()
    expect(f.editor.draft.rows).toEqual([])
  })

  it('协议核原绑定在首写前事件变化时保留事实，恢复原绑定后才能提交', async () => {
    const f = await open()
    await f.editor.load()
    fillDraft(f)
    await amountFact(f)
    const table = 'Bil_Dimension_Source_Binding'
    const id = f.editor.draftId
    f.http.beforeDefinitionRead = async name => {
      if (name === 'Bil_Dimension_Source_Commit_Policy') f.http.records[table] = [{...bindingRow, event_code: 'other'}]
    }
    await expect(f.editor.saveDraft()).rejects.toThrow(/事件编码/)
    expect(f.editor.draftId).toBe(id)
    expect(f.editor.factIds()).toHaveLength(1)
    expect(f.http.saves).toEqual([])
    delete f.http.beforeDefinitionRead
    f.http.records[table] = [{...bindingRow}]
    await expect(f.editor.saveDraft()).resolves.toBe(id)
    f.http.records[table] = [{...bindingRow, event_code: 'other'}]
    await expect(f.editor.startNextDraft()).rejects.toThrow(/事件编码/)
    expect(f.editor.draftId).toBeUndefined()
    expect(f.http.records['Bil_Dimension_Source_Commit_Policy']).toHaveLength(1)
  })

  it('协议核原绑定在事实回读期间换事件，已确认的协议整组只读恢复', async () => {
    const f = await open()
    await f.editor.load()
    fillDraft(f)
    await amountFact(f)
    const id = f.editor.draftId!
    const table = 'Bil_Dimension_Source_Binding'
    f.http.beforeDefinitionRead = async name => {
      if (name === 'Bil_Dimension_Source_Commit_Field' && f.http.saves.length) f.http.records[table] = [{...bindingRow, event_code: 'other'}]
    }
    await expect(f.editor.saveDraft()).rejects.toThrow(/回读待确认.*事件编码/)
    expect(f.editor.needsReadback).toBe(true)
    expect(() => f.editor.discard()).toThrow(/回读待确认/)
    const attempts = f.http.saves.length
    expect(attempts).toBeGreaterThan(0)
    delete f.http.beforeDefinitionRead
    f.http.records[table] = [{...bindingRow}]
    await expect(f.editor.saveDraft()).resolves.toBe(id)
    expect(f.http.saves).toHaveLength(attempts)
    const next = await open(structuredClone(f.http.records['Bil_Dimension_Source_Commit_Policy']))
    next.http.records['Bil_Dimension_Source_Commit_Field'] = structuredClone(f.http.records['Bil_Dimension_Source_Commit_Field']!)
    await next.editor.load()
    await next.editor.selectVersion(id)
    expect(next.editor.fields.rows[0]).toMatchObject({policy_id: id, field_id: 'a'})
  })

  it('协议核原绑定在切换历史版本前重查当前来源，保留原选择', async () => {
    const policy = {id: 'P1', binding_id: 'B1', status: 0, protocol_version: 1, binding_version: 1, policy_version: 1, field_count: 1}
    const f = await open([policy, {...policy, id: 'P2', policy_version: 2}])
    f.http.records['Bil_Dimension_Source_Commit_Field'] = ['P1','P2'].map(id => ({id: `F${id}`, policy_id: id,
      field_id: 'amount', source_field: 'amount', source_path: '', value_type: 'number', required_flag: true}))
    await f.editor.load()
    await f.editor.selectVersion('P1')
    f.http.records['Bil_Dimension_Source_Binding'] = [{...bindingRow, event_code: 'other'}]
    await expect(f.editor.selectVersion('P2')).rejects.toThrow(/事件编码/)
    expect(f.editor.fields.rows[0]?.['policy_id']).toBe('P1')
    expect(f.http.saves).toHaveLength(0)
  })
})
