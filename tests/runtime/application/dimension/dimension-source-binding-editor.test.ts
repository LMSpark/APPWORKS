import {afterEach, describe, expect, it, vi} from 'vitest'
import type {DataSpaceDesignApi} from '@/platform-adapters/api'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {DimensionSourceBindingEditor} from '@/platform-adapters/resources/structured-config/dimension-source/binding-editor'
import {createDimensionSourceRuntime} from './dimension.fixture'

type FormalModel = Awaited<ReturnType<DataSpaceDesignApi['readModels']>>[number]
type FormalField = FormalModel['fields'][number]

const runtimes: PageRuntime[] = [], editors: DimensionSourceBindingEditor[] = []
afterEach(() => {
  editors.splice(0).forEach(editor => editor.dispose())
  runtimes.splice(0).forEach(runtime => runtime.dispose())
})

function field(id: string, canonicalName: string, changes: Partial<FormalField> = {}): FormalField {
  return {id, modelId: 'MODEL', name: canonicalName, canonicalName, primaryKey: false, description: canonicalName, type: 'string',
    output: true, computed: false, order: 0, orderType: '', raw: {}, ...changes}
}
function model(changes: Partial<FormalModel> = {}): FormalModel {
  return {id: 'MODEL', name: '费用单', metaName: 'Expense', sourceType: 'table', sourceId: 'DB', sourceName: 'expense_table', primaryKey: 'rowid',
    businessMain: false, raw: {}, fields: [field('F-ROWID', 'rowid', {primaryKey: true}), field('F-AMOUNT', 'amount'),
      field('F-ACCOUNT', 'account_set')], ...changes}
}
function lineModel(): FormalModel {
  return {id: 'LINE', name: '费用明细', metaName: 'ExpenseLine', sourceType: 'table', sourceId: 'DB', sourceName: 'expense_line_table', primaryKey: 'rowid',
    businessMain: false, raw: {}, fields: [field('L-ROWID', 'rowid', {primaryKey: true, modelId: 'LINE'}), field('L-EXPENSE', 'expense_id', {modelId: 'LINE'}),
      field('L-AMOUNT', 'amount', {modelId: 'LINE'})]}
}
function binding(changes: Record<string, unknown> = {}) {
  return {id: 'B1', binding_code: 'expense-source', source_application_id: 'APP', source_node_id: 'NODE', source_kind: 'data-model',
    source_model_id: 'MODEL', source_model_meta_name: 'Expense', source_contract_id: '', event_code: 'expense', payload_version: 1, binding_version: 2,
    effective_from: null, effective_to: null, status: 1, description: '', projection_role: 'business-result', account_field_id: '', account_field_name: '',
    ...changes}
}
const savedMapping = {id: 'M1', binding_id: 'B1', source_field_id: 'F-AMOUNT', source_field_name: 'amount', target_definition_id: 'D1',
  target_definition_code: 'cost', mapping_kind: 'direct', mapping_value: '', required_flag: true, sort_no: 1, version_no: 2}

type Seed = Readonly<{bindings?: Array<Record<string, unknown>>; mappings?: Array<Record<string, unknown>>; ledger?: () => Promise<boolean>}>

async function open(seed: Seed = {}) {
  const f = await createDimensionSourceRuntime()
  runtimes.push(f.runtime)
  f.http.records['Bil_Dimension_Source_Binding'] = structuredClone(seed.bindings ?? [])
  f.http.records['Bil_Dimension_Source_Mapping'] = structuredClone(seed.mappings ?? [])
  const formal = {models: [model(), lineModel()]}
  const readModels = vi.fn<DataSpaceDesignApi['readModels']>(async () => formal.models)
  const hasLedgerRecords = vi.fn(seed.ledger ?? (async () => false))
  const editor = new DimensionSourceBindingEditor({dataSet: f.dataSet, readModels, hasLedgerRecords,
    target: {applicationId: 'APP', nodeId: 'NODE', dataSpaceId: 'SPACE-A', assertCurrent: () => undefined}})
  editors.push(editor)
  await editor.loadModels()
  return {...f, editor, readModels, hasLedgerRecords, formal}
}
type Opened = Awaited<ReturnType<typeof open>>

function edit(f: Opened, values: Record<string, unknown>) {
  const id = f.editor.bindingId!
  for (const [key, value] of Object.entries(values)) f.editor.binding.updateEditingValue(id, key, value)
}
async function editMapping(f: Opened, id: string | number, values: Record<string, unknown>) {
  for (const [key, value] of Object.entries(values)) f.editor.mapping.updateEditingValue(id, key, value)
  await vi.waitFor(() => expect(f.editor.mapping.getEditingRow(id)).toMatchObject({source_field_name: expect.stringMatching(/./),
    ...('target_definition_id' in values ? {target_definition_code: expect.stringMatching(/./)} : {})}))
}

async function draft(f: Opened, mapping: Record<string, unknown> = {}) {
  await f.editor.selectSource('data-model', 'MODEL')
  const id = f.editor.bindingId!
  edit(f, {binding_code: 'expense-source', event_code: 'expense', status: '1'})
  await f.editor.addMapping()
  const mappingId = f.editor.mappingIds().at(-1)!
  await editMapping(f, mappingId, {source_field_id: 'F-AMOUNT', target_definition_id: 'D1', ...mapping})
  return {id, mappingId}
}

describe('维度来源绑定编辑 owner：数据模型来源', () => {
  it('lists node models from the catalog view and registered platform contracts from the option catalog', async () => {
    const f = await open()
    expect(f.editor.models.dataSet?.scenarioId).toBe(f.catalog.scenarioId)
    expect(f.editor.models.rows.map(row => row['rowid'])).toEqual(['MODEL', 'LINE'])
    expect(f.editor.contracts.rows.map(row => row['label'])).toEqual(['企业任务变化 · v2'])
    expect(f.readModels).not.toHaveBeenCalled()
  })

  it('creates a draft binding with defaults and loads formal output candidates through 7AB views', async () => {
    const f = await open({bindings: [binding({id: 'OTHER', source_node_id: 'NODE-2'})]})
    await f.editor.selectSource('data-model', 'MODEL')
    const id = f.editor.bindingId!
    expect(f.editor.binding.dirtyTracking.isPendingCreate(id)).toBe(true)
    expect(f.editor.binding.getEditingRow(id)).toMatchObject({source_application_id: 'APP', source_node_id: 'NODE', source_kind: 'data-model',
      source_model_id: 'MODEL', source_model_meta_name: 'Expense', source_contract_id: '', payload_version: '1', binding_version: '1', status: '0',
      projection_role: 'business-result', account_field_id: ''})
    expect(f.editor.mappingIds()).toEqual([])
    expect(f.editor.sourceFields.rows.map(row => row['canonicalName'])).toEqual(['rowid', 'amount', 'account_set', 'total', 'commit_id'])
    expect(f.editor.accountFields.rows.map(row => row['canonicalName'])).toEqual(['rowid', 'amount', 'account_set', 'commit_id'])
    expect(f.editor.savedBinding()).toBeUndefined()
  })

  it('loads the unique existing binding with only its own mappings', async () => {
    const f = await open({bindings: [binding()], mappings: [savedMapping, {...savedMapping, id: 'M9', binding_id: 'B9'}]})
    await f.editor.selectSource('data-model', 'MODEL')
    expect(f.editor.bindingId).toBe('B1')
    expect(f.editor.mappingIds()).toEqual(['M1'])
    expect(f.editor.hasDraft()).toBe(false)
    expect(f.editor.savedBinding()).toEqual({id: 'B1', sourceKind: 'data-model', eventCode: 'expense', bindingVersion: 2,
      applicationId: 'APP', nodeId: 'NODE', dataSpaceId: 'SPACE-A', contractId: '', payloadVersion: 1,
      projectionRole: 'business-result', modelId: 'MODEL', modelMetaName: 'Expense'})
  })

  it.each(['binding_version', 'payload_version'])('来源绑定交接拒绝隐式换算 %s，修正后按原版本交接', async field => {
    const f = await open({bindings: [binding()], mappings: [{...savedMapping}]})
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {binding_version: '3', [field]: '0x3'})
    await expect(f.editor.save()).rejects.toThrow(/版本/)
    expect(f.http.saves).toHaveLength(0)
    edit(f, {[field]: '3'})
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.editor.savedBinding()).toMatchObject({bindingVersion: 3, payloadVersion: field === 'binding_version' ? 1 : 3})
  })

  it('refuses to choose among duplicate bindings or a model outside the node data space', async () => {
    const f = await open({bindings: [binding(), binding({id: 'B2', binding_code: 'dup'})]})
    await expect(f.editor.selectSource('data-model', 'MODEL')).rejects.toThrow('蓝图节点来源存在 2 个绑定，不能自动选择，请先治理重复配置')
    await expect(f.editor.selectSource('data-model', 'FOREIGN')).rejects.toThrow('来源模型不属于当前数据空间：FOREIGN')
    expect(f.editor.bindingId).toBeUndefined()
  })

  it('fills mapping names on edit and saves binding with mappings in one DataSet save', async () => {
    const f = await open()
    const {id, mappingId} = await draft(f)
    expect(f.editor.mapping.getEditingRow(mappingId)).toMatchObject({source_field_name: 'amount', target_definition_code: 'cost'})
    const requests = vi.fn(async () => undefined)
    f.http.beforeSave = requests
    await expect(f.editor.save()).resolves.toBe(true)
    expect(requests).toHaveBeenCalledTimes(1)
    expect(f.http.records['Bil_Dimension_Source_Binding']).toEqual([expect.objectContaining({id, binding_code: 'expense-source',
      source_model_id: 'MODEL', status: '1', projection_role: 'business-result'})])
    expect(f.http.records['Bil_Dimension_Source_Mapping']).toEqual([expect.objectContaining({id: mappingId, binding_id: String(id),
      source_field_id: 'F-AMOUNT', source_field_name: 'amount', target_definition_id: 'D1', target_definition_code: 'cost', sort_no: 1})])
    expect(f.editor.hasDraft()).toBe(false)
    expect(f.editor.savedBinding()?.id).toBe(String(id))
    expect(f.hasLedgerRecords).not.toHaveBeenCalled()
    expect(f.readModels).not.toHaveBeenCalled()
  })

  it.each([
    ['a source field that is not a formal output', {source_field_id: 'F-SECRET'}, 'source_field_id 不在当前可选范围内或不唯一'],
    ['a missing target definition', {target_definition_id: 'D404'}, 'target_definition_id 不在当前可选范围内或不唯一'],
    ['a disabled definition on an enabled binding', {target_definition_id: 'D2'}, '第 1 行目标维度未启用：dept'],
    ['a constant mapping without value', {mapping_kind: 'constant'}, '常量映射缺少映射值'],
  ])('rejects %s without writing', async (_name, mapping, message) => {
    const f = await open()
    const {mappingId} = await draft(f)
    for (const [key, value] of Object.entries(mapping)) f.editor.mapping.updateEditingValue(mappingId, key, value)
    await expect(f.editor.save()).rejects.toThrow(message)
    expect(f.http.saves).toEqual([])
  })

  it('rejects an enabled binding without mappings and duplicate field-dimension pairs', async () => {
    const f = await open()
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {binding_code: 'expense-source', event_code: 'expense', status: '1'})
    await expect(f.editor.save()).rejects.toThrow('启用来源绑定前至少配置一个正式字段映射')
    for (let index = 0; index < 2; index++) {
      await f.editor.addMapping()
      await editMapping(f, f.editor.mappingIds().at(-1)!, {source_field_id: 'F-AMOUNT', target_definition_id: 'D1'})
    }
    await expect(f.editor.save()).rejects.toThrow('第 2 行与已有字段维度映射重复')
    expect(f.http.saves).toEqual([])
  })

  it('keeps an unknown save result and refuses to discard it', async () => {
    const f = await open()
    await draft(f)
    f.http.failAfterWrite = true
    await expect(f.editor.save()).rejects.toThrow('保存结果未知')
    expect(f.editor.unknown).toBe(true)
    expect(() => f.editor.discard()).toThrow('保存结果未知')
    await expect(f.editor.refreshDefinitions()).rejects.toThrow('保存结果未知')
    await expect(f.editor.addMapping()).rejects.toThrow('保存结果未知')
    f.http.records['Bil_Dimension_Definition']![0]!['effective_to'] = '2001-01-01'
    const writes = f.http.saves.length
    const reads = f.http.reads.length
    await f.editor.save().catch(() => undefined)
    expect(f.http.saves).toHaveLength(writes)
    expect(f.http.reads.slice(reads).some(read => read.table === 'Bil_Dimension_Definition')).toBe(false)
    const bindingIds = f.http.saves.filter(save => save.table === 'Bil_Dimension_Source_Binding')
      .flatMap(save => [...save.added, ...save.changed].map(row => row['id']))
    expect(new Set(bindingIds).size).toBe(1)
  })

  it('discards drafts without writing', async () => {
    const f = await open()
    const {id} = await draft(f)
    f.editor.discard()
    expect(f.editor.binding.rows.some(row => f.editor.binding.getPkKey(row) === id)).toBe(false)
    expect(f.editor.mapping.rows).toEqual([])
    expect(f.http.saves).toEqual([])
  })
})

describe('维度来源绑定编辑 owner：账套字段、投影角色与版本', () => {
  it('fills the account field name and requires it for source-voucher projections', async () => {
    const f = await open()
    await draft(f)
    edit(f, {projection_role: 'source-voucher'})
    await expect(f.editor.save()).rejects.toThrow('正式账套字段不能为空')
    edit(f, {account_field_id: 'F-ACCOUNT'})
    await vi.waitFor(() => expect(f.editor.binding.getEditingRow(f.editor.bindingId!)).toMatchObject({account_field_name: 'account_set'}))
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.records['Bil_Dimension_Source_Binding']?.[0]).toMatchObject({projection_role: 'source-voucher',
      account_field_id: 'F-ACCOUNT', account_field_name: 'account_set'})
  })

  it('rejects a computed account field through the catalog reference', async () => {
    const f = await open()
    await draft(f)
    edit(f, {account_field_id: 'F-TOTAL', account_field_name: 'total'})
    await expect(f.editor.save()).rejects.toThrow('不在当前可选范围内或不唯一')
    expect(f.http.saves).toEqual([])
  })

  it('requires a higher binding version when the event contract changes', async () => {
    const f = await open({bindings: [binding()], mappings: [savedMapping]})
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {event_code: 'expense.v2'})
    await expect(f.editor.save()).rejects.toThrow('平台事件合同或载荷版本变化时必须增加绑定版本')
    edit(f, {binding_version: '1'})
    await expect(f.editor.save()).rejects.toThrow('平台事件合同或载荷版本变化时必须增加绑定版本')
    edit(f, {event_code: 'expense'})
    await expect(f.editor.save()).rejects.toThrow('绑定版本不能倒退')
    expect(f.http.saves).toEqual([])
  })

  it('refuses protected changes when formal dimension results use the binding', async () => {
    const f = await open({bindings: [binding()], mappings: [savedMapping], ledger: async () => true})
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {description: '只改说明'})
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.hasLedgerRecords).not.toHaveBeenCalled()
    edit(f, {binding_version: '3'})
    await expect(f.editor.save()).rejects.toThrow('已有正式维度结果使用此来源绑定，不能变更角色、模型、关联字段或绑定版本')
    expect(f.hasLedgerRecords).toHaveBeenCalledWith('B1', expect.any(Function))
  })

  it('keeps a confirmed write pending when an active ledger record arrives after preflight', async () => {
    const f = await open({bindings: [binding()], mappings: [savedMapping]})
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {binding_version: '3'})
    f.hasLedgerRecords.mockResolvedValueOnce(false).mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    await expect(f.editor.save()).rejects.toThrow(/已保存.*台账/)
    expect(f.editor.needsReadback).toBe(true)
    expect(f.editor.savedBinding()).toBeUndefined()
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.editor.savedBinding()?.bindingVersion).toBe(3)
    expect(f.http.saves).toHaveLength(1)
    expect(f.hasLedgerRecords.mock.calls.map(args => Array.from(args))).toEqual(
      Array.from({length: 3}, () => ['B1', expect.any(Function)]))
  })

  it('refuses protected changes when the ledger cannot be verified', async () => {
    const f = await open({bindings: [binding()], mappings: [savedMapping], ledger: async () => { throw new Error('台账查询失败') }})
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {projection_role: 'source-voucher', account_field_id: 'F-ACCOUNT', account_field_name: 'account_set'})
    await expect(f.editor.save()).rejects.toThrow('台账查询失败')
    expect(f.http.saves).toEqual([])
  })

  it.each(['missing', 'duplicate', 'code-changed', 'invalid-version', 'hidden-version', 'invalid-state'] as const)(
    'requires the exact current definition before enabling an existing mapping (%s)', async mode => {
      const f = await open({bindings: [binding({status: 0})], mappings: [savedMapping]})
      await f.editor.selectSource('data-model', 'MODEL')
      const rows = f.http.records['Bil_Dimension_Definition']!
      const original = rows.find(row => row['id'] === 'D1')!
      if (mode === 'missing') f.http.records['Bil_Dimension_Definition'] = rows.filter(row => row !== original)
      if (mode === 'duplicate') rows.push({...original})
      if (mode === 'code-changed') original['definition_code'] = 'changed'
      if (mode === 'invalid-version') original['version_no'] = null
      if (mode === 'hidden-version') f.http.hiddenFieldsById['Bil_Dimension_Definition'] = {D1: ['version_no']}
      if (mode === 'invalid-state') original['status'] = 2
      edit(f, {status: '1'})
      await expect(f.editor.save()).rejects.toThrow(/目标维度|version_no|记录主键重复/)
      expect(f.http.saves).toEqual([])
      expect(f.editor.hasDraft()).toBe(true)
    })

  it('uses the formal definition ID and version while leaving the mapping version in its own domain', async () => {
    const f = await open({bindings: [binding({status: 0})], mappings: [savedMapping]})
    await f.editor.selectSource('data-model', 'MODEL')
    f.http.records['Bil_Dimension_Definition']?.push({id: 'OTHER-COST', definition_code: 'cost', status: true, version_no: 9})
    edit(f, {status: '1'})
    const before = f.http.reads.length
    await expect(f.editor.save()).resolves.toBe(true)
    const verification = f.http.reads.slice(before).filter(read => read.table === 'Bil_Dimension_Definition')
    expect(verification[0]?.data).toMatchObject({Table: [{Filter: {Field: 'id', Operator: 'in',
      ValueFun: {Type: 'GetConstValue', Value: ['D1']}}, Fields: expect.arrayContaining([
        expect.objectContaining({Name: 'version_no'}), expect.objectContaining({Name: 'effective_from'}),
        expect.objectContaining({Name: 'effective_to'})])}]})
    await f.editor.selectSource('data-model', 'MODEL')
    expect(f.editor.savedBinding()?.bindingVersion).toBe(2)
    expect(f.editor.mapping.rows[0]).toMatchObject({id: 'M1', target_definition_id: 'D1', version_no: 2})
  })

  it.each(['same-code remap', 'add mapping', 'remove mapping', 'change mapping value'] as const)(
    'checks the original binding ledger before a mapping change (%s)', async mode => {
      const second = {...savedMapping, id: 'M2', source_field_id: 'F-ACCOUNT', source_field_name: 'account_set', sort_no: 2}
      const f = await open({bindings: [binding()], mappings: mode === 'remove mapping' ? [savedMapping, second] : [savedMapping],
        ledger: async () => true})
      f.http.records['Bil_Dimension_Definition']?.push({id: 'OTHER-COST', definition_code: 'cost', definition_name: '其他同码定义', status: true, effective_from: null, effective_to: null, version_no: 8})
      await f.editor.selectSource('data-model', 'MODEL')
      await f.editor.definition.refresh()
      if (mode === 'same-code remap') await editMapping(f, 'M1', {target_definition_id: 'OTHER-COST'})
      else if (mode === 'remove mapping') await f.editor.removeMapping('M2')
      else if (mode === 'add mapping') {
        await f.editor.addMapping()
        await editMapping(f, f.editor.mappingIds().at(-1)!, {source_field_id: 'F-ACCOUNT', target_definition_id: 'D1'})
      } else await editMapping(f, 'M1', {mapping_kind: 'constant', mapping_value: '变更值'})
      await expect(f.editor.save()).rejects.toThrow('已有正式维度结果使用此来源绑定')
      expect(f.hasLedgerRecords).toHaveBeenCalledWith('B1', expect.any(Function))
      expect(f.http.saves).toEqual([])
      expect(f.editor.hasDraft()).toBe(true)
    })

  it('refuses to save a different draft after the original ledger check', async () => {
    let finishLedger: (used: boolean) => void = () => undefined
    const ledger = new Promise<boolean>(resolve => {finishLedger = resolve})
    const f = await open({bindings: [binding()], mappings: [savedMapping], ledger: () => ledger})
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {binding_version: '3'})
    const saving = f.editor.save()
    const rejected = expect(saving).rejects.toThrow('维度来源待提交内容已变化')
    try {
      await vi.waitFor(() => expect(f.hasLedgerRecords).toHaveBeenCalledTimes(1))
      await editMapping(f, 'M1', {mapping_kind: 'constant', mapping_value: '晚于台账查询的修改'})
    } finally {finishLedger(false)}
    await rejected
    expect(f.http.saves).toEqual([])
  })
})

describe('维度来源绑定编辑 owner：平台注册事件来源', () => {
  it('maps contract dimension fields through the platform mapping view and fills name and dimension code', async () => {
    const f = await open()
    await f.editor.selectSource('platform-event', 'platform.enterprise-task.v2')
    const id = f.editor.bindingId!
    expect(f.editor.mapping.viewId).toBe('platformByBinding')
    expect(f.editor.binding.getEditingRow(id)).toMatchObject({source_kind: 'platform-event', source_contract_id: 'platform.enterprise-task.v2',
      event_code: 'enterprise.task.changed', payload_version: '2', source_model_id: ''})
    expect(f.editor.contractFields.rows.map(row => row['value'])).toEqual(['status', 'kind', 'priority'])
    expect(f.editor.bindingFormFields()).not.toContain('account_field_id')
    expect(f.editor.platformNonDimensionFields()).toContain('任务标题')
    await expect(f.editor.addCollection()).rejects.toThrow('平台注册事件来源不支持数据空间集合')
    edit(f, {binding_code: 'task-source', status: '1'})
    await f.editor.addMapping()
    const mappingId = f.editor.mappingIds()[0]!
    await editMapping(f, mappingId, {source_field_id: 'status'})
    expect(f.editor.mapping.getEditingRow(mappingId)).toMatchObject({source_field_name: '任务状态', target_definition_code: 'task.status'})
    f.editor.mapping.updateEditingValue(mappingId, 'target_definition_id', 'D-STATUS')
    const definition = f.http.records['Bil_Dimension_Definition']!.find(row => row['id'] === 'D-STATUS')!
    definition['effective_to'] = '2999-01-01'
    await expect(f.editor.save()).rejects.toThrow(/目标维度.*有效期/)
    expect(f.http.saves).toHaveLength(0)
    await f.editor.definition.refresh()
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.records['Bil_Dimension_Source_Binding']?.[0]).toMatchObject({source_kind: 'platform-event', event_code: 'enterprise.task.changed'})
    expect(f.http.records['Bil_Dimension_Source_Mapping']?.[0]).toMatchObject({source_field_id: 'status', target_definition_id: 'D-STATUS'})
  })

  it('rejects a platform mapping to a definition other than the contract dimension', async () => {
    const f = await open()
    await f.editor.selectSource('platform-event', 'platform.enterprise-task.v2')
    edit(f, {binding_code: 'task-source'})
    await f.editor.addMapping()
    const mappingId = f.editor.mappingIds()[0]!
    await editMapping(f, mappingId, {source_field_id: 'status'})
    f.editor.mapping.updateEditingValue(mappingId, 'target_definition_id', 'D1')
    await expect(f.editor.save()).rejects.toThrow('不在当前可选范围内或不唯一')
    expect(f.http.saves).toEqual([])
  })

  it('rejects a tampered event code and source-voucher projections through the scene model rule', async () => {
    const f = await open()
    await f.editor.selectSource('platform-event', 'platform.enterprise-task.v2')
    edit(f, {binding_code: 'task-source', event_code: 'tampered'})
    await expect(f.editor.save()).rejects.toThrow('来源绑定与平台注册事件合同不一致')
    edit(f, {event_code: 'enterprise.task.changed', projection_role: 'source-voucher'})
    await expect(f.editor.save()).rejects.toThrow('来源凭证投影必须绑定节点数据空间模型')
    expect(f.http.saves).toEqual([])
  })

  it('rejects unregistered contracts', async () => {
    const f = await open()
    await expect(f.editor.selectSource('platform-event', 'platform.ghost')).rejects.toThrow('平台事件合同 platform.ghost 未登记或已退役')
  })
})

describe('维度来源绑定编辑 owner：来源子集合', () => {
  async function withCollection(f: Opened, values: Record<string, unknown> = {}) {
    await draft(f)
    await f.editor.addCollection()
    const id = f.editor.collectionIds().at(-1)!
    for (const [key, value] of Object.entries({collection_name: 'lines', source_model_id: 'LINE', child_key_field_id: 'L-EXPENSE',
      child_pk_field_id: 'L-ROWID', ...values})) {
      f.editor.collection.updateEditingValue(id, key, value)
    }
    await vi.waitFor(() => expect(f.editor.collection.getEditingRow(id)?.['child_pk_field_name']).not.toBe(''))
    return id
  }

  it('defaults the parent key, fills model and key names, and saves collections in the same DataSet save', async () => {
    const f = await open()
    const id = await withCollection(f)
    expect(f.editor.collection.currentRow && f.editor.collection.getPkKey(f.editor.collection.currentRow)).toBe(id)
    expect(f.editor.collection.getEditingRow(id)).toMatchObject({parent_key_field_id: 'F-ROWID', parent_key_field_name: 'rowid',
      source_model_meta_name: 'ExpenseLine', child_pk_field_name: 'rowid', child_key_field_name: 'expense_id'})
    const requests = vi.fn(async () => undefined)
    f.http.beforeSave = requests
    await expect(f.editor.save()).resolves.toBe(true)
    expect(requests).toHaveBeenCalledTimes(1)
    expect(f.readModels).toHaveBeenCalledWith(expect.objectContaining({dataSpaceId: 'SPACE-A'}))
    expect(f.http.records['Bil_Dimension_Source_Collection']).toEqual([expect.objectContaining({id, collection_name: 'lines',
      binding_id: String(f.editor.bindingId), source_model_id: 'LINE', sort_no: 1})])
    expect(f.editor.collectionParents.rows.map(row => row['id'])).toEqual([id])
  })

  it.each([
    ['an unsafe name', {collection_name: '1lines'}, '集合名称须为安全字段名'],
    ['a reserved name', {collection_name: 'constructor'}, '来源集合名称不能使用 constructor'],
    ['a name shadowing a parent field', {collection_name: 'amount'}, '集合名称不能覆盖父模型正式字段：amount'],
    ['a foreign key from another model', {child_key_field_id: 'F-AMOUNT'}, '第 1 行子外键字段与正式模型不一致'],
  ])('rejects %s without writing', async (_name, values, message) => {
    const f = await open()
    await withCollection(f, values)
    await expect(f.editor.save()).rejects.toThrow(message)
    expect(f.http.saves).toEqual([])
  })

  it('refuses removing a collection that still has children', async () => {
    const f = await open()
    const parent = await withCollection(f)
    await f.editor.addCollection()
    const child = f.editor.collectionIds().at(-1)!
    f.editor.collection.updateEditingValue(child, 'parent_collection_id', parent)
    await expect(f.editor.removeCollection(parent)).rejects.toThrow('请先移除 lines 下的子集合')
    await f.editor.removeCollection(child)
    expect(f.editor.collectionIds()).toEqual([parent])
  })
})

describe('来源绑定启用时保留原定义选择', () => {
  it.each(['effective_from','effective_to'] as const)('rejects a changed %s at the same version until the user reloads', async field => {
    const f = await open({bindings: [binding({status: 0})], mappings: [savedMapping]})
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {status: '1'})
    const target = f.http.records['Bil_Dimension_Definition']![0]!
    target[field] = field === 'effective_from' ? '2020-01-01T00:00:00Z' : '2999-01-01T00:00:00Z'
    await expect(f.editor.save()).rejects.toThrow(/目标维度.*有效期/)
    expect(f.http.saves).toHaveLength(0)
    expect(f.editor.hasDraft()).toBe(true)
    await f.editor.refreshDefinitions()
    expect(f.http.saves).toHaveLength(0)
    await expect(f.editor.save()).resolves.toBe(true)
    const reopened = await open({bindings:f.http.records['Bil_Dimension_Source_Binding']!,
      mappings:f.http.records['Bil_Dimension_Source_Mapping']!})
    reopened.http.records['Bil_Dimension_Definition'] = structuredClone(f.http.records['Bil_Dimension_Definition']!)
    await reopened.editor.definition.refresh()
    await reopened.editor.selectSource('data-model','MODEL')
    expect(reopened.editor.mapping.rows[0]).toMatchObject({target_definition_id:'D1',version_no:2})
    expect(reopened.editor.savedBinding()?.bindingVersion).toBe(2)
    expect(reopened.http.saves).toHaveLength(0)
  })

  it.each(['future', 'expired', 'invalid', 'masked', 'missing'] as const)('rejects an unusable definition (%s) even with unchanged version', async mode => {
    const f = await open()
    const target = f.http.records['Bil_Dimension_Definition']![0]!
    if (mode === 'future') target['effective_from'] = '2999-01-01T00:00:00Z'
    if (mode === 'expired') target['effective_to'] = '2000-01-01T00:00:00Z'
    if (mode === 'invalid') target['effective_from'] = '2023-02-29T00:00:00Z'
    await f.editor.definition.refresh()
    await draft(f)
    if (mode === 'masked') f.http.hiddenFieldsById['Bil_Dimension_Definition'] = {D1: ['effective_to']}
    if (mode === 'missing') delete target['effective_from']
    await expect(f.editor.save()).rejects.toThrow(/目标维度.*有效期|effective_from|effective_to/)
    expect(f.http.saves).toHaveLength(0)
    expect(f.editor.hasDraft()).toBe(true)
  })

  it('checks the selected key after the ledger lookup even without a version change', async () => {
    const f = await open({bindings:[binding()], mappings:[savedMapping]})
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {binding_version:'3'})
    f.hasLedgerRecords.mockImplementationOnce(async () => {
      f.http.records['Bil_Dimension_Definition']![0]!['effective_to'] = '2999-01-01'
      return false
    })
    await expect(f.editor.save()).rejects.toThrow(/目标维度.*有效期/)
    expect(f.http.saves).toHaveLength(0)
    expect(f.editor.hasDraft()).toBe(true)
  })

  it('checks date order in the definition DataTable before writing through its own view', async () => {
    const f = await open()
    const view = f.editor.definition
    view.updateEditingValue('D1','effective_from','2028-03-10')
    view.updateEditingValue('D1','effective_to','2028-03-09')
    const save = () => f.dataSet.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId,ids:['D1']}]})
    await expect(save()).rejects.toThrow('有效期')
    expect(f.http.saves).toHaveLength(0)
    view.updateEditingValue('D1','effective_to','2028-03-11')
    const saved = await save()
    expect(saved.success).toBe(true)
    await view.refresh()
    expect(view.rows[0]).toMatchObject({id:'D1',effective_from:'2028-03-10',effective_to:'2028-03-11'})
    expect(f.http.saves).toHaveLength(1)
  })

  it('rejects a definition that expires while checking the binding ledger', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-01-01T00:00:00Z'))
    try {
      const f = await open({bindings:[binding()], mappings:[savedMapping]})
      f.http.records['Bil_Dimension_Definition']![0]!['effective_to'] = '2026-01-02T00:00:00Z'
      await f.editor.definition.refresh()
      await f.editor.selectSource('data-model', 'MODEL')
      edit(f, {binding_version:'3'})
      f.hasLedgerRecords.mockImplementationOnce(async () => {
        clock.mockReturnValue(Date.parse('2026-01-03T00:00:00Z'))
        return false
      })
      await expect(f.editor.save()).rejects.toThrow(/目标维度.*有效期/)
      expect(f.hasLedgerRecords).toHaveBeenCalledOnce()
      expect(f.http.saves).toHaveLength(0)
    } finally { clock.mockRestore() }
  })

  it('rejects an inverted source period before dispatch and saves the corrected interval', async () => {
    const f = await open()
    await draft(f)
    edit(f, {effective_from:'2028-01-01', effective_to:'2027-01-01'})
    await expect(f.editor.save()).rejects.toThrow(/有效期/)
    expect(f.http.saves).toHaveLength(0)
    edit(f, {effective_from:'2025-01-01', effective_to:'2099-01-01'})
    await expect(f.editor.save()).resolves.toBe(true)
  })

  it('rejects a newer version of the same definition until the editor reloads the candidates', async () => {
    const f = await open({bindings: [binding({status: 0})], mappings: [savedMapping]})
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {status: '1'})
    const rows = f.http.records['Bil_Dimension_Definition']!
    const target = rows.find(row => row['id'] === 'D1')!
    rows.push({...target, id: 'D-OTHER'})
    target['version_no'] = 8
    await expect(f.editor.save()).rejects.toThrow(/目标维度.*版本/)
    expect(f.http.saves).toHaveLength(0)
    expect(f.editor.hasDraft()).toBe(true)
    await f.editor.definition.refresh()
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.saves).toHaveLength(1)
    expect(f.editor.mapping.rows[0]).toMatchObject({target_definition_id: 'D1', version_no: 2})
  })

  it('rejects a replaced candidate query while checking ledger dependencies', async () => {
    const f = await open({bindings: [binding()], mappings: [savedMapping]})
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {binding_version: '3'})
    f.hasLedgerRecords.mockImplementationOnce(async () => {
      await f.editor.definition.refresh()
      return false
    })
    await expect(f.editor.save()).rejects.toThrow(/目标维度/)
    expect(f.http.saves).toHaveLength(0)
    expect(f.editor.hasDraft()).toBe(true)
  })
})

it('checks a replacement on an inactive binding without reselecting the unchanged historical reference', async () => {
  const f = await open({bindings: [binding({status: 0})], mappings: [savedMapping]})
  await f.editor.selectSource('data-model', 'MODEL')
  await editMapping(f, 'M1', {target_definition_id: 'D2'})
  await expect(f.editor.save()).rejects.toThrow(/目标维度.*未启用/)
  expect(f.http.saves).toEqual([])
  f.editor.discard()
  await f.editor.selectSource('data-model', 'MODEL')
  f.http.records['Bil_Dimension_Definition'] = []
  edit(f, {description: '保留历史映射'})
  await expect(f.editor.save()).resolves.toBe(true)
  expect(f.http.records['Bil_Dimension_Source_Mapping']).toEqual([savedMapping])
})

it.each(['切换数据空间', '同键刷新'])('选择维度来源等待绑定时%s，不以旧选择新增绑定', async change => {
  const {editor} = await open()
  const refresh = editor.binding.refresh.bind(editor.binding)
  vi.spyOn(editor.binding, 'refresh').mockImplementationOnce(async (...args) => {
    const result = await refresh(...args)
    if (change === '切换数据空间') editor.models.queryContext = {dataSetId: 'OTHER'}
    else await editor.models.refresh()
    return result
  })
  await expect(editor.selectSource('data-model', 'MODEL')).rejects.toThrow()
  expect(editor.binding.dirtyTracking.pendingCreateIds.size).toBe(0)
  expect(editor.bindingId).toBeUndefined()
})

describe('来源集合与父候选交接', () => {
  const table = 'Bil_Dimension_Source_Collection'
  function branch() {
    const parent = {id: 'P', binding_id: 'B1', collection_name: 'lines', parent_collection_id: '',
      source_model_id: 'LINE', source_model_meta_name: 'ExpenseLine', parent_key_field_id: 'F-ROWID', parent_key_field_name: 'rowid',
      child_key_field_id: 'L-EXPENSE', child_key_field_name: 'expense_id', child_pk_field_id: 'L-ROWID', child_pk_field_name: 'rowid', sort_no: 1}
    return [parent, {...parent, id: 'C', parent_collection_id: 'P', parent_key_field_id: 'L-ROWID', collection_name: 'parts', sort_no: 2}]
  }
  async function initial() {
    const f = await open({bindings: [binding()], mappings: [savedMapping]})
    f.http.records[table] = branch()
    return f
  }

  it.each(['collection_name', 'source_model_meta_name', 'sort_no'])('同键父候选的 %s 在第二次读取时变化，不交接旧绑定', async field => {
    const f = await initial()
    let reads = 0
    f.http.beforeDefinitionRead = async name => {
      if (name === table && ++reads === 2) f.http.records[table]![0]![field] = field === 'sort_no' ? 9 : 'changed'
    }
    await expect(f.editor.selectSource('data-model', 'MODEL')).rejects.toThrow('父集合候选')
    expect(f.editor.savedBinding()).toBeUndefined()
    expect(f.editor.bindingId).toBeUndefined()
    f.http.records[table] = branch()
    await f.editor.selectSource('data-model', 'MODEL')
    expect(f.editor.savedBinding()?.id).toBe('B1')
    expect(f.http.saves).toEqual([])
  })

  it.each(['hidden', 'masked', 'loop', 'missing', 'filtered'])('首次装载拒绝未核实的父关系 %s', async mode => {
    const f = await initial()
    if (mode === 'hidden') f.http.hiddenFields[table] = ['parent_collection_id']
    if (mode === 'masked') f.http.maskedFields[table] = ['parent_collection_id']
    if (mode === 'loop') f.http.records[table]![0]!['parent_collection_id'] = 'C'
    if (mode === 'missing') f.http.records[table]![1]!['parent_collection_id'] = 'other'
    if (mode === 'filtered') {
      for (const view of [f.editor.collection, f.editor.collectionParents]) {
        view.filterExpression = {field: 'id', operator: 'eq', value: 'P'}
      }
    }
    await expect(f.editor.selectSource('data-model', 'MODEL')).rejects.toThrow(/集合|不可读/)
    expect(f.editor.savedBinding()).toBeUndefined()
    expect(f.http.saves).toEqual([])
  })

  it('首次读取失败清掉本次空白绑定，重新选择只留一份新草稿', async () => {
    const f = await open()
    f.http.beforeDefinitionRead = async name => { if (name === table) throw Error('子集合不可读') }
    await expect(f.editor.selectSource('data-model', 'MODEL')).rejects.toThrow('子集合不可读')
    expect(f.editor.bindingId).toBeUndefined()
    expect(f.editor.binding.rows).toHaveLength(0)
    delete f.http.beforeDefinitionRead
    await f.editor.selectSource('data-model', 'MODEL')
    expect(f.editor.binding.rows).toHaveLength(1)
    expect(f.editor.hasDraft()).toBe(true)
  })

  it('首写前原父链变化时保留编辑，改回后只提交本行，新实例按原键重开', async () => {
    const f = await initial()
    await f.editor.selectSource('data-model', 'MODEL')
    f.editor.collection.updateEditingValue('C', 'collection_name', 'receipts')
    f.http.records[table]![1]!['parent_collection_id'] = ''
    await expect(f.editor.save()).rejects.toThrow('来源集合')
    expect(f.http.saves).toHaveLength(0)
    expect(f.editor.collection.getEditingRow('C')?.['collection_name']).toBe('receipts')
    f.http.records[table] = branch()
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.saves[0]?.changed).toEqual([expect.objectContaining({id: 'C', collection_name: 'receipts'})])
    const next = await initial()
    next.http.records[table] = structuredClone(f.http.records[table]!)
    await next.editor.selectSource('data-model', 'MODEL')
    expect(next.editor.savedBinding()?.id).toBe('B1')
    expect(next.editor.collection.getEditingRow('C')).toMatchObject({parent_collection_id: 'P', collection_name: 'receipts'})
  })

  it.each(['parent', 'candidate'])('确认后仅重读 %s 漂移，恢复后不重发', async mode => {
    const f = await initial()
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {description: 'changed'})
    let reads = 0
    f.http.beforeDefinitionRead = async name => {
      if (name !== table || f.http.saves.length === 0) return
      ++reads
      if (mode === 'parent' && reads === 1) f.http.records[table]![1]!['parent_collection_id'] = ''
      if (mode === 'candidate' && reads === 2) f.http.records[table]![0]!['collection_name'] = 'wrong'
    }
    await expect(f.editor.save()).rejects.toThrow(/已保存.*(parent_collection_id|父集合候选)/)
    expect(f.editor.needsReadback).toBe(true)
    expect(f.editor.savedBinding()).toBeUndefined()
    f.http.records[table] = branch()
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.editor.savedBinding()?.id).toBe('B1')
    expect(f.http.saves).toHaveLength(1)
  })

  it('启用时即使开窗时没有集合，也要拒绝迟到的新父项', async () => {
    const f = await open({bindings: [binding({status: 0})], mappings: [savedMapping]})
    await f.editor.selectSource('data-model', 'MODEL')
    f.http.records[table] = branch()
    edit(f, {status: '1'})
    await expect(f.editor.save()).rejects.toThrow('来源集合原关系已变化')
    expect(f.http.saves).toEqual([])
    expect(f.editor.hasDraft()).toBe(true)
  })

  it('删除前复查同绑定下新出现的子项，不派发旧删除', async () => {
    const f = await initial()
    await f.editor.selectSource('data-model', 'MODEL')
    await f.editor.removeCollection('C')
    f.http.records[table]!.push({...branch()[1], id: 'late', parent_collection_id: 'C', sort_no: 3})
    await expect(f.editor.save()).rejects.toThrow('来源集合原关系已变化')
    expect(f.editor.collectionIds()).toEqual(['P'])
    expect(f.http.saves).toEqual([])
    f.http.records[table] = branch()
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.saves[0]?.deleted).toEqual([expect.objectContaining({id: 'C'})])
    expect(f.editor.collectionParents.rows.map(row => row['id'])).toEqual(['P'])
  })

  it('等待原键复核时再次编辑，保留后一次输入', async () => {
    const f = await initial()
    await f.editor.selectSource('data-model', 'MODEL')
    f.editor.collection.updateEditingValue('C', 'collection_name', 'charges')
    f.http.beforeDefinitionRead = async name => {
      if (name === table) f.editor.collection.updateEditingValue('C', 'collection_name', 'fees')
    }
    await expect(f.editor.save()).rejects.toThrow('待提交内容已变化')
    expect(f.editor.collection.getEditingRow('C')?.['collection_name']).toBe('fees')
    expect(f.http.saves).toEqual([])
  })

  it.each(['model name', 'model id', 'field id', 'field name'])('拒绝身份不唯一的正式模型或字段 %s', async kind => {
    const f = await initial()
    await f.editor.selectSource('data-model', 'MODEL')
    f.editor.collection.updateEditingValue('C', 'collection_name', 'charges')
    if (kind === 'model name') f.formal.models.unshift({...lineModel(), id: 'OTHER'})
    if (kind === 'model id') f.formal.models.push({...lineModel(), metaName: 'Other'})
    if (kind.startsWith('field')) {
      const line = lineModel()
      const duplicate = kind === 'field id' ? field('L-EXPENSE', 'another') : field('OTHER', 'expense_id')
      f.formal.models[1] = {...line, fields: [...line.fields, {...duplicate, modelId: 'LINE'}]}
    }
    await expect(f.editor.save()).rejects.toThrow('不唯一')
    expect(f.http.saves).toEqual([])
  })

  it('集合子外键不能借用其他模型的同名同键字段', async () => {
    const f = await initial()
    await f.editor.selectSource('data-model', 'MODEL')
    f.editor.collection.updateEditingValue('C', 'collection_name', 'charges')
    const line = lineModel()
    f.formal.models[1] = {...line, fields: line.fields.map(item => item.id === 'L-EXPENSE' ? {...item, modelId: 'OTHER'} : item)}
    await expect(f.editor.save()).rejects.toThrow('字段不属于正式模型')
    expect(f.http.saves).toEqual([])
  })

  it('确认后绑定同键换了根模型，不能交给事件或协议', async () => {
    const f = await initial()
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {description: 'changed'})
    f.http.beforeSave = async () => {f.http.records['Bil_Dimension_Source_Binding']![0]!['source_model_id'] = 'OTHER'}
    await expect(f.editor.save()).rejects.toThrow(/已保存.*source_model_id/)
    expect(f.editor.savedBinding()).toBeUndefined()
    expect(f.editor.needsReadback).toBe(true)
    f.http.records['Bil_Dimension_Source_Binding']![0]!['source_model_id'] = 'MODEL'
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.saves).toHaveLength(1)
  })

  it('同键父候选被独立刷新后，须重新选用完整的绑定结果', async () => {
    const f = await initial()
    await f.editor.selectSource('data-model', 'MODEL')
    await f.editor.collectionParents.refresh()
    expect(f.editor.savedBinding()).toBeUndefined()
    edit(f, {description: 'changed'})
    await expect(f.editor.save()).rejects.toThrow('来源集合')
    expect(f.http.saves).toHaveLength(0)
  })
})

describe('来源字段映射原键与版本交接', () => {
  const table = 'Bil_Dimension_Source_Mapping'
  async function selected(enabled = true) {
    const f = await open({bindings: [binding({status: enabled ? 1 : 0})], mappings: [savedMapping]})
    await f.editor.selectSource('data-model', 'MODEL')
    return f
  }

  it.each(['hidden', 'masked', 'filtered', 'invalid version', 'missing target', 'duplicate pair'])(
    '打开时不能把不完整或有歧义的映射交给下游 %s', async mode => {
      const row = {...savedMapping}
      const f = await open({bindings: [binding()], mappings: [row]})
      const rows = f.http.records[table]!
      if (mode === 'hidden') f.http.hiddenFields[table] = ['target_definition_id']
      if (mode === 'masked') f.http.maskedFields[table] = ['version_no']
      if (mode === 'filtered') f.editor.mapping.filterExpression = {field: 'id', operator: 'eq', value: 'OTHER'}
      if (mode === 'invalid version') rows[0]!['version_no'] = '1.5'
      if (mode === 'missing target') delete rows[0]!['target_definition_id']
      if (mode === 'duplicate pair') rows.push({...row, id: 'M2', sort_no: 2})
      await expect(f.editor.selectSource('data-model', 'MODEL')).rejects.toThrow(/映射|不可读/)
      expect(f.editor.savedBinding()).toBeUndefined()
      expect(f.editor.bindingId).toBeUndefined()
      expect(f.http.saves).toEqual([])
    })

  it.each(['activate', 'edit', 'delete', 'add elsewhere', 'read failed', 'masked'])(
    '首写前按原绑定重读映射并保留未提交编辑 %s', async mode => {
      const f = await selected(mode !== 'activate')
      if (mode === 'activate') edit(f, {status: '1'})
      else if (mode === 'delete') {
        edit(f, {status: '0'})
        await f.editor.removeMapping('M1')
      } else f.editor.mapping.updateEditingValue('M1', 'version_no', '3')
      const rows = f.http.records[table]!
      if (mode === 'add elsewhere') rows.push({...savedMapping, id: 'M2', source_field_id: 'F-ACCOUNT', source_field_name: 'account_set', sort_no: 2})
      else if (mode === 'read failed') f.http.beforeDefinitionRead = async name => {if (name === table) throw Error('读取中断')}
      else if (mode === 'masked') f.http.maskedFields[table] = ['source_field_id']
      else rows[0]!['target_definition_id'] = 'D-SAME-CODE'
      await expect(f.editor.save()).rejects.toThrow(/原映射|映射复核|不可读/)
      expect(f.http.saves).toEqual([])
      expect(f.editor.hasDraft()).toBe(true)
      expect(f.editor.needsReadback).toBe(false)
      expect(f.editor.mappingIds()).toEqual(mode === 'delete' ? [] : ['M1'])
      f.http.records[table] = [{...savedMapping}]
      delete f.http.maskedFields[table]
      delete f.http.beforeDefinitionRead
      const writes = vi.fn(async () => undefined)
      f.http.beforeSave = writes
      await expect(f.editor.save()).resolves.toBe(true)
      expect(writes).toHaveBeenCalledTimes(1)
      if (mode === 'delete') {
        expect(f.http.saves.find(item => item.table === table)?.deleted).toEqual([expect.objectContaining({id: 'M1'})])
        expect(f.editor.mappingIds()).toEqual([])
      }
      expect(f.editor.savedBinding()?.id).toBe('B1')
    })

  it.each(['target_definition_id', 'target_definition_code', 'source_field_id', 'source_field_name',
    'version_no', 'sort_no', 'mapping_kind', 'mapping_value', 'target_member_code', 'required_flag'])(
    '回执成功后未编辑的 %s 变化，仅核原提交', async field => {
      const f = await selected()
      edit(f, {description: '只改说明'})
      f.http.beforeSave = async () => {
        const row = f.http.records[table]![0]!
        row[field] = field === 'required_flag' ? false : ['version_no', 'sort_no'].includes(field) ? 9 : 'other'
      }
      await expect(f.editor.save()).rejects.toThrow(new RegExp(`已保存.*${field}`))
      expect(f.editor.needsReadback).toBe(true)
      expect(f.editor.savedBinding()).toBeUndefined()
      f.http.records[table] = [{...savedMapping}]
      await expect(f.editor.save()).resolves.toBe(true)
      expect(f.http.saves).toHaveLength(1)
      expect(f.editor.savedBinding()?.id).toBe('B1')
    })

  it.each(['mapping', 'binding'] as const)('原 %s 视图被同键刷新，不交接旧查询', async name => {
    const f = await selected()
    expect(f.editor.savedBinding()?.id).toBe('B1')
    await f.editor[name].refresh()
    expect(f.editor.savedBinding()).toBeUndefined()
    edit(f, {description: 'still here'})
    await expect(f.editor.save()).rejects.toThrow(/重新选择来源/)
    expect(f.http.saves).toEqual([])
  })

  it('等待台账时被改挂的原映射在首写前被识别', async () => {
    const f = await selected()
    edit(f, {binding_version: '3'})
    f.hasLedgerRecords.mockImplementationOnce(async () => {
      f.http.records[table]![0]!['version_no'] = 4
      return false
    })
    await expect(f.editor.save()).rejects.toThrow('原映射')
    expect(f.editor.hasDraft()).toBe(true)
    expect(f.http.saves).toEqual([])
  })

  it('映射复核等待期间继续输入，不提交原草稿', async () => {
    const f = await selected()
    f.editor.mapping.updateEditingValue('M1', 'version_no', '3')
    f.http.beforeDefinitionRead = async name => {
      if (name === table) f.editor.mapping.updateEditingValue('M1', 'version_no', '4')
    }
    await expect(f.editor.save()).rejects.toThrow('待提交内容已变化')
    expect(f.editor.mapping.getEditingRow('M1')?.['version_no']).toBe('4')
    expect(f.http.saves).toEqual([])
  })

  it('未改动的历史空标志按原值回读，不能解释成否', async () => {
    const f = await open({bindings: [binding({status: 0})], mappings: [{...savedMapping, required_flag: null}]})
    await f.editor.selectSource('data-model', 'MODEL')
    edit(f, {description: '原标志为空'})
    f.http.beforeSave = async () => {f.http.records[table]![0]!['required_flag'] = false}
    await expect(f.editor.save()).rejects.toThrow(/已保存.*required_flag/)
    f.http.records[table]![0]!['required_flag'] = null
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.saves).toHaveLength(1)
  })

  it.each(['1.5', '0x10', '9007199254740992'])('原表拒绝无效映射版本 %s，修正后只提交对应行', async value => {
    const f = await selected(false)
    f.editor.mapping.updateEditingValue('M1', 'version_no', value)
    await expect(f.editor.save()).rejects.toThrow(/映射版本|version_no/)
    expect(f.http.saves).toEqual([])
    expect(f.editor.hasDraft()).toBe(true)
    f.editor.mapping.updateEditingValue('M1', 'version_no', '4')
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.saves).toEqual([expect.objectContaining({table, changed: [expect.objectContaining({id: 'M1', version_no: '4'})]})])
    const next = await open({bindings: [binding({status: 0})], mappings: f.http.records[table]!})
    await next.editor.selectSource('data-model', 'MODEL')
    expect(next.editor.savedBinding()?.bindingVersion).toBe(2)
    expect(next.editor.mapping.rows[0]).toMatchObject({id: 'M1', target_definition_id: 'D1', version_no: '4'})
    expect(next.editor.definition.rows.find(item => item['id'] === 'D1')?.['version_no']).toBe(7)
    expect(next.http.saves).toEqual([])
  })

  it('首写复查只取原绑定，跨页有一条异动也应保留草稿', async () => {
    const second = {...savedMapping, id: 'M2', source_field_id: 'F-ACCOUNT', source_field_name: 'account_set', sort_no: 2}
    const f = await open({bindings: [binding()], mappings: [savedMapping, second, {...savedMapping, binding_id: 'B2', id: 'M3'}]})
    f.http.paginatedTables.add(table)
    f.editor.mapping.pageSize = 1
    await f.editor.selectSource('data-model', 'MODEL')
    expect(f.editor.mappingIds()).toEqual(['M1', 'M2'])
    edit(f, {description: '跨页核对'})
    const start = f.http.reads.length
    f.http.records[table]![1]!['target_definition_id'] = 'CHANGED'
    await expect(f.editor.save()).rejects.toThrow('原映射')
    const reads = f.http.reads.slice(start).filter(call => call.table === table)
    expect(reads).toHaveLength(2)
    for (const call of reads) expect(call.data).toMatchObject({Table: [{Filter: {Field: 'binding_id', Operator: 'equal'}}]})
    expect(f.http.saves).toEqual([])
    expect(f.editor.hasDraft()).toBe(true)
    f.http.records[table]![1]!['target_definition_id'] = 'D1'
    f.http.records[table]![2]!['target_definition_id'] = 'OTHER'
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.editor.mappingIds()).toEqual(['M1', 'M2'])
    expect(f.http.saves).toHaveLength(1)
  })

  it('载入集合期间映射独立重查不接收混合结果', async () => {
    const f = await open({bindings: [binding()], mappings: [savedMapping]})
    f.http.beforeDefinitionRead = async name => {
      if (name === 'Bil_Dimension_Source_Collection') {
        delete f.http.beforeDefinitionRead
        await f.editor.mapping.refresh()
      }
    }
    await expect(f.editor.selectSource('data-model', 'MODEL')).rejects.toThrow(/已失效|重新选择来源/)
    expect(f.editor.savedBinding()).toBeUndefined()
    expect(f.http.saves).toEqual([])
  })

  it('确认后映射字段不可读，撤掉遮蔽再核原键不重发', async () => {
    const f = await selected()
    edit(f, {description: '单独保存'})
    f.http.beforeSave = async () => {f.http.maskedFields[table] = ['target_definition_id']}
    await expect(f.editor.save()).rejects.toThrow(/已保存.*不可读/)
    expect(f.editor.savedBinding()).toBeUndefined()
    delete f.http.maskedFields[table]
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.saves).toHaveLength(1)
  })

  it('平台事件同键换定义，恢复后只写修改的映射并独立重开', async () => {
    const b = binding({source_kind: 'platform-event', source_model_id: '', source_model_meta_name: '',
      source_contract_id: 'platform.enterprise-task.v2', event_code: 'enterprise.task.changed', payload_version: 2})
    const m = {...savedMapping, source_field_id: 'status', source_field_name: '任务状态',
      target_definition_id: 'D-STATUS', target_definition_code: 'task.status'}
    const f = await open({bindings: [b], mappings: [m]})
    await f.editor.selectSource('platform-event', 'platform.enterprise-task.v2')
    f.editor.mapping.updateEditingValue('M1', 'version_no', '3')
    f.http.records[table]![0]!['target_definition_id'] = 'OTHER'
    await expect(f.editor.save()).rejects.toThrow('原映射')
    expect(f.http.saves).toEqual([])
    f.http.records[table] = [{...m}]
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.saves).toHaveLength(1)
    const next = await open({bindings: [b], mappings: f.http.records[table]!})
    await next.editor.selectSource('platform-event', 'platform.enterprise-task.v2')
    expect(next.editor.savedBinding()).toMatchObject({id: 'B1', bindingVersion: 2, sourceKind: 'platform-event',
      contractId: 'platform.enterprise-task.v2', payloadVersion: 2})
    expect(next.editor.mapping.rows).toEqual([expect.objectContaining({...m, version_no: '3'})])
  })
})

it.each(['0x3', '1e2', '0', '9007199254740993'])('新增映射拒绝无效的父版本 %s，修正前不创建草稿', async version => {
  const f = await open({bindings: [binding()]})
  await f.editor.selectSource('data-model', 'MODEL')
  edit(f, {binding_version: version})
  await expect(f.editor.addMapping()).rejects.toThrow(/版本/)
  expect(f.editor.mappingIds()).toHaveLength(0)
  expect(f.editor.mapping.rows).toHaveLength(0)
  edit(f, {binding_version: '3'})
  await f.editor.addMapping()
  const [id] = f.editor.mappingIds()
  expect(f.editor.mapping.getEditingRow(id!)?.['version_no']).toBe('3')
  expect(f.http.saves).toHaveLength(0)
})

describe('原绑定写前复查', () => {
  const table = 'Bil_Dimension_Source_Binding'

  it('启用已写入后目标维度换版，核原引用期间不再提交绑定',async()=>{
    const f=await open({bindings:[binding({status:0})],mappings:[savedMapping]})
    await f.editor.selectSource('data-model','MODEL')
    edit(f,{status:'1'})
    const target=f.http.records['Bil_Dimension_Definition']!.find(item=>item['id']==='D1')!
    const version=target['version_no']
    f.http.beforeDefinitionRead=async name=>{
      if(name===table && f.http.saves.length)target['version_no']=777
    }
    await expect(f.editor.save()).rejects.toThrow(/已保存.*定义版本已变化/)
    expect(f.editor.needsReadback).toBe(true)
    expect(f.editor.savedBinding()).toBeUndefined()
    await expect(f.editor.save()).rejects.toThrow('定义版本已变化')
    f.http.beforeDefinitionRead=async()=>{}
    target['version_no']=version
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.editor.savedBinding()).toMatchObject({id:'B1',bindingVersion:2})
    expect(f.editor.needsReadback).toBe(false)
    expect(f.http.saves).toHaveLength(1)
  })

  it('启用等待父绑定期间目标定义换版，仍保留未提交草稿',async()=>{
    const f=await open({bindings:[binding({status:0})],mappings:[savedMapping]})
    await f.editor.selectSource('data-model','MODEL')
    edit(f,{status:'1'})
    f.http.beforeDefinitionRead=async name=>{
      if(name===table)f.http.records['Bil_Dimension_Definition']!.find(item=>item['id']==='D1')!['version_no']=777
    }
    await expect(f.editor.save()).rejects.toThrow('定义版本已变化')
    expect(f.http.saves).toEqual([])
    expect(f.editor.hasDraft()).toBe(true)
  })

  it.each([
    {binding_version: '4'}, {binding_version: '0x2'}, {payload_version: '2'}, {event_code: 'other'},
    {source_node_id: 'OTHER'}, {source_application_id: 'OTHER'}, {source_model_id: 'OTHER'},
    {source_contract_id: 'HYBRID'}, {projection_role: 'source-voucher'}, {status: 0},
    {effective_from: '2020-01-01'}, {binding_code: 'other'}, {description: 'remote'}, {account_field_name: 'other'},
  ])('原行变化时阻止旧草稿覆盖，恢复原行后可重新核验 %o', async patch => {
    const f = await open({bindings: [binding()], mappings: [{...savedMapping}]})
    await f.editor.selectSource('data-model', 'MODEL')
    const original = f.editor.binding.rows[0]
    edit(f, {description: 'local', binding_version: '3'})
    f.http.records[table] = [binding(patch)]
    await expect(f.editor.save()).rejects.toThrow(/绑定|原来源|事件|版本|字段|模型/)
    expect(f.http.saves).toEqual([])
    expect(f.editor.needsReadback).toBe(false)
    expect(f.editor.binding.rows[0]).toBe(original)
    expect(f.editor.binding.getEditingRow('B1')).toMatchObject({description: 'local', binding_version: '3'})
    f.http.records[table] = [binding()]
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.saves).toHaveLength(1)
    expect(f.editor.savedBinding()?.bindingVersion).toBe(3)
  })

  it.each(['missing', 'hidden', 'duplicate', 'late', 'filter'])('只改映射也须核实原绑定 %s', async mode => {
    const f = await open({bindings: [binding()], mappings: [{...savedMapping}]})
    await f.editor.selectSource('data-model', 'MODEL')
    f.editor.mapping.updateEditingValue('M1', 'version_no', '3')
    if (mode === 'missing') f.http.records[table] = []
    if (mode === 'hidden') f.http.hiddenFields[table] = ['status']
    if (mode === 'duplicate') f.http.records[table] = [binding(), binding()]
    if (mode === 'filter') f.dataSet.getView(table, 'byId')!.filterExpression = {field: 'id', operator: 'eq', value: 'B1'}
    if (mode === 'late') f.http.beforeDefinitionRead = async name => {
      if (name === table) edit(f, {description: 'late'})
    }
    await expect(f.editor.save()).rejects.toThrow()
    expect(f.http.saves).toEqual([])
    expect(f.editor.needsReadback).toBe(false)
    expect(f.editor.mapping.getEditingRow('M1')?.['version_no']).toBe('3')
    if (mode === 'late') expect(f.editor.binding.getEditingRow('B1')?.['description']).toBe('late')
  })

  it('旧版本非法时没有可比较的起点', async () => {
    const f = await open({bindings: [binding({binding_version: 'invalid'})], mappings: [{...savedMapping}]})
    await expect(f.editor.selectSource('data-model', 'MODEL')).rejects.toThrow('版本')
    expect(f.editor.savedBinding()).toBeUndefined()
    expect(f.http.saves).toEqual([])
  })

  it('平台事件原绑定被换版后仅改映射也不能提交', async () => {
    const b = binding({source_kind: 'platform-event', source_model_id: '', source_model_meta_name: '',
      source_contract_id: 'platform.enterprise-task.v2', event_code: 'enterprise.task.changed', payload_version: 2})
    const m = {...savedMapping, source_field_id: 'status', source_field_name: '任务状态',
      target_definition_id: 'D-STATUS', target_definition_code: 'task.status'}
    const f = await open({bindings: [b], mappings: [m]})
    await f.editor.selectSource('platform-event', 'platform.enterprise-task.v2')
    f.editor.mapping.updateEditingValue('M1', 'version_no', '3')
    f.http.records[table] = [{...b, binding_version: '4'}]
    await expect(f.editor.save()).rejects.toThrow(/绑定版本/)
    expect(f.http.saves).toEqual([])
  })
})
