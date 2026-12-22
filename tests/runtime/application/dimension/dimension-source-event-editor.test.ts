import {afterEach, describe, expect, it} from 'vitest'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import type {DimensionSourceSavedBinding} from '@spark-appworks/spark-reference-data'
import {DimensionSourceEventEditor} from '@/platform-adapters/resources/structured-config/dimension-source/event-editor'
import {catalogField, createDimensionSourceRuntime} from './dimension.fixture'

const runtimes: PageRuntime[] = []
afterEach(() => runtimes.splice(0).forEach(runtime => runtime.dispose()))

const savedBinding: DimensionSourceSavedBinding = {id: 'B1', sourceKind: 'data-model', eventCode: 'expense.changed', bindingVersion: 1,
  applicationId: 'APP', nodeId: 'NODE', dataSpaceId: 'SPACE-A', contractId: '', payloadVersion: 1,
  projectionRole: 'business-result', modelId: 'MODEL', modelMetaName: 'Expense'}
const bindingRow = {id: 'B1', binding_code: 'expense-source', source_application_id: 'APP', source_node_id: 'NODE', source_kind: 'data-model',
  source_model_id: 'MODEL', source_model_meta_name: 'Expense', source_contract_id: '', event_code: 'expense.changed', payload_version: 1,
  binding_version: 1, status: 0, projection_role: 'business-result', account_field_id: '', account_field_name: ''}
const eventRow = {rowid: 'E1', template_code: 'expense.changed', template_name: '费用变化', template_category: 'finance', event_code: 'expense.changed',
  biz_category: 'finance', source_table: 'Expense', source_pk_field: 'rowid', biz_no_field: 'bill_no', biz_date_field: 'bill_date', priority: 0,
  status: true, builtin_flag: false, voucher_required: false, auto_voucher_write: false, stop_after_match: true, description: ''}

type Seed = Readonly<{events?: Array<Record<string, unknown>>; rules?: Array<Record<string, unknown>>; bindings?: Array<Record<string, unknown>>
  binding?: DimensionSourceSavedBinding}>

async function open(seed: Seed = {}) {
  const f = await createDimensionSourceRuntime()
  runtimes.push(f.runtime)
  f.http.records['Base_DataModel_Field']!.push(catalogField('F-NO', 'MODEL', 'bill_no'), catalogField('F-DATE', 'MODEL', 'bill_date'))
  f.http.records['Bil_Dimension_Source_Binding'] = seed.bindings ?? [bindingRow]
  f.http.records['Bil_Dimension_Rule_Template'] = seed.events ?? []
  f.http.records['Bil_Dimension_Rule'] = seed.rules ?? []
  const editor = new DimensionSourceEventEditor({dataSet: f.dataSet, binding: seed.binding ?? savedBinding,
    target: {applicationId: 'APP', nodeId: 'NODE', dataSpaceId: 'SPACE-A', assertCurrent: () => undefined}})
  return {...f, editor}
}

function edit(f: Awaited<ReturnType<typeof open>>, values: Record<string, unknown>) {
  const id = f.editor.eventId!
  for (const [key, value] of Object.entries(values)) f.editor.template.updateEditingValue(id, key, value)
}

describe('维度来源数据模型事件编辑 owner', () => {
  it('creates a new event contract draft from the binding and saves create defaults with one DataSet save', async () => {
    const f = await open()
    await f.editor.load()
    expect(f.editor.isNew).toBe(true)
    expect(f.editor.template.getEditingRow(f.editor.eventId!)).toMatchObject({template_code: 'expense.changed', event_code: 'expense.changed',
      source_table: 'Expense', source_pk_field: 'rowid'})
    expect(f.editor.categories.rows.map(row => row['biz_category_code'])).toEqual(['finance'])
    expect(f.editor.outputFields.rows.map(row => row['canonicalName'])).toEqual(['rowid', 'amount', 'account_set', 'total', 'commit_id', 'bill_no', 'bill_date'])
    edit(f, {template_name: '费用变化', biz_category: 'finance', biz_date_field: 'bill_date', status: true})
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.records['Bil_Dimension_Rule_Template']).toEqual([expect.objectContaining({template_code: 'expense.changed',
      template_name: '费用变化', template_category: 'finance', biz_category: 'finance', source_table: 'Expense', source_pk_field: 'rowid',
      builtin_flag: false, voucher_required: false, auto_voucher_write: false, stop_after_match: true, status: true})])
    expect(f.editor.isNew).toBe(false)
  })

  it.each([
    ['an unregistered category', {template_name: 'x', biz_category: 'ghost'}, 'biz_category 不在当前可选范围内或不唯一'],
    ['a disabled category', {template_name: 'x', biz_category: 'retired'}, 'biz_category 不在当前可选范围内或不唯一'],
    ['a non-output business number field', {template_name: 'x', biz_category: 'finance', biz_no_field: 'secret'}, 'biz_no_field 不在当前可选范围内或不唯一'],
    ['enabling without a business date field', {template_name: 'x', biz_category: 'finance', status: true}, '启用事件业务日期字段不能为空'],
    ['a missing event name', {biz_category: 'finance'}, 'template_name 不能为空'],
  ])('rejects %s without writing', async (_name, values, message) => {
    const f = await open()
    await f.editor.load()
    edit(f, values)
    await expect(f.editor.save()).rejects.toThrow(message)
    expect(f.http.saves).toEqual([])
  })


  it.each(['stale', 'wrong key', 'masked', 'read error'] as const)(
    'keeps the original read pending after an accepted save with %s',
    async problem => {
      const table = 'Bil_Dimension_Rule_Template'
      const f = await open({events: [{...eventRow}]})
      await f.editor.load()
      edit(f, {description: '本次说明'})
      let captured: Array<Record<string, unknown>> | undefined
      f.http.beforeDefinitionRead = async name => {
        if (name !== table || f.http.saves.length === 0 || captured) return
        captured = structuredClone(f.http.records[table]!)
        if (problem === 'stale') f.http.records[table] = [{...eventRow}]
        if (problem === 'wrong key') f.http.records[table] = [{...captured[0], rowid: 'E2'}]
        if (problem === 'masked') f.http.maskedFields[table] = ['description']
        if (problem === 'read error') throw new Error('回读暂不可用')
      }

      await expect(f.editor.save()).rejects.toThrow('原事件回读待确认')
      expect(f.editor.needsReadback).toBe(true)
      expect(f.editor.unknown).toBe(false)
      expect(() => f.editor.discard()).toThrow('原事件回读待确认')
      expect(f.http.saves).toHaveLength(1)
      expect(captured).toBeDefined()
      f.http.records[table] = captured!
      delete f.http.maskedFields[table]
      delete f.http.beforeDefinitionRead
      await expect(f.editor.save()).resolves.toBe(true)
      expect(f.editor.needsReadback).toBe(false)
      expect(f.http.saves).toHaveLength(1)

      const reopened = await open({events: structuredClone(f.http.records[table])})
      await reopened.editor.load()
      expect(reopened.editor.eventId).toBe('E1')
      expect(reopened.editor.template.currentRow?.['description']).toBe('本次说明')
    },
  )

  it('keeps a lost receipt unresolved even when the new value is already visible in storage', async () => {
    const f = await open({events: [{...eventRow}]})
    await f.editor.load()
    edit(f, {description: '中断前的本次说明'})
    f.http.failAfterWrite = true
    await expect(f.editor.save()).rejects.toThrow('保存结果未知')
    expect(f.editor.unknown).toBe(true)
    await expect(f.editor.save()).rejects.toThrow()
    expect(f.editor.unknown).toBe(true)
    expect(f.editor.needsReadback).toBe(false)
    expect(f.http.saves).toHaveLength(1)
  })

  it('rejects a template code already used by another event', async () => {
    const f = await open({events: [{...eventRow, rowid: 'E9', event_code: 'other', template_code: 'taken'}]})
    await f.editor.load()
    edit(f, {template_code: 'taken', template_name: 'x', biz_category: 'finance'})
    await expect(f.editor.save()).rejects.toThrow('template_code 已存在：taken')
  })

  it('refuses contract changes or disabling while rules reference the event', async () => {
    const f = await open({events: [eventRow], rules: [{rowid: 'R1', event_code: 'expense.changed', status: true}]})
    await f.editor.load()
    expect(f.editor.isNew).toBe(false)
    edit(f, {biz_no_field: 'rowid'})
    await expect(f.editor.save()).rejects.toThrow('事件合同已有规则或其它来源引用，不能变更业务分类或来源字段：expense.changed')
    edit(f, {biz_no_field: 'bill_no', status: false})
    await expect(f.editor.save()).rejects.toThrow('事件存在启用规则引用，不能停用：expense.changed')
    edit(f, {status: true, template_name: '费用单变化'})
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.records['Bil_Dimension_Rule_Template']?.[0]).toMatchObject({template_name: '费用单变化'})
  })

  it('refuses builtin events, foreign source tables, models outside the node space and platform event codes', async () => {
    const builtin = await open({events: [{...eventRow, builtin_flag: true}]})
    await expect(builtin.editor.load()).rejects.toThrow('内置事件合同不能由数据模型事件编辑器修改：expense.changed')
    const foreign = await open({events: [{...eventRow, source_table: 'Other'}]})
    await expect(foreign.editor.load()).rejects.toThrow('现有事件来源资源与当前正式模型不一致：Expense')
    const outside = await open({bindings: [{...bindingRow, source_model_id: 'FOREIGN', source_model_meta_name: 'Foreign'}],
      binding: {...savedBinding, modelId: 'FOREIGN', modelMetaName: 'Foreign'}})
    await expect(outside.editor.load()).rejects.toThrow('当前蓝图节点未绑定维度来源模型：Foreign')
    const platform = await open({bindings: [{...bindingRow, event_code: 'enterprise.task.changed'}],
      binding: {...savedBinding, eventCode: 'enterprise.task.changed'}})
    await expect(platform.editor.load()).rejects.toThrow('事件编码属于平台注册事件，不能作为数据模型事件维护：enterprise.task.changed')
  })

  it('refuses a binding that changed since the source editor saved it', async () => {
    const f = await open({bindings: [{...bindingRow, event_code: 'expense.v2'}]})
    await expect(f.editor.load()).rejects.toThrow('维度来源绑定事件编码已变化，请刷新后重试')
  })

  it.each([
    ['版本改变', {binding_version: 2}],
    ['版本进制与原值不同', {binding_version: '0x1'}],
    ['载荷版本改变', {payload_version: 2}],
    ['投影用途改变', {projection_role: 'source-voucher'}],
    ['来源混入平台合同', {source_contract_id: 'platform.enterprise-task.v2'}],
    ['事件编码含尾空格', {event_code: 'expense.changed '}],
  ])('事件核原绑定拒绝%s', async (_reason, patch) => {
    const f = await open({bindings: [{...bindingRow, ...patch}]})
    await expect(f.editor.load()).rejects.toThrow(/绑定|版本|合同|事件编码/)
    expect(f.editor.eventId).toBeUndefined()
    expect(f.http.saves).toEqual([])
  })

  it.each(['binding_version', 'payload_version', 'id', 'projection_role'])('事件核原绑定拒绝不可读的 %s', async field => {
    const f = await open()
    f.http.hiddenFields['Bil_Dimension_Source_Binding'] = [field]
    await expect(f.editor.load()).rejects.toThrow()
    expect(f.editor.eventId).toBeUndefined()
    expect(f.http.saves).toEqual([])
  })

  it.each(['applicationId','nodeId','dataSpaceId'] as const)('拒绝从其他范围带入已保存的绑定 %s', async field => {
    const f = await open({binding: {...savedBinding, [field]: 'OLD'}})
    await expect(f.editor.load()).rejects.toThrow('执行域')
    expect(f.editor.hasDraft()).toBe(false)
    expect(f.http.saves).toHaveLength(0)
  })

  it('事件拒绝被其他条件收窄的原键查询，不能用单行结果替代查询范围', async () => {
    const f = await open()
    const view = f.dataSet.getView('Bil_Dimension_Source_Binding', 'byId')!
    view.filterExpression = {field: 'source_node_id', operator: 'eq', value: 'NODE'}
    await expect(f.editor.load()).rejects.toThrow(/原键/)
    expect(f.editor.hasDraft()).toBe(false)
    expect(f.http.saves).toHaveLength(0)
  })

  it('事件核原绑定拒绝同键换名，目录一同变更也不能沿用原绑定', async () => {
    const f = await open({bindings: [{...bindingRow, source_model_meta_name: 'Renamed'}]})
    f.http.records['Base_DataModel']![0]!['Name'] = 'Renamed'
    await expect(f.editor.load()).rejects.toThrow(/模型/)
    expect(f.editor.hasDraft()).toBe(false)
  })

  it('事件核原绑定在候选读取期间变更时不留下未就绪草稿', async () => {
    const f = await open()
    f.http.beforeDefinitionRead = async name => {
      if (name === 'Bil_Dimension_Biz_Category') f.http.records['Bil_Dimension_Source_Binding'] = [{...bindingRow, binding_version: 2}]
    }
    await expect(f.editor.load()).rejects.toThrow(/绑定版本/)
    expect(f.editor.eventId).toBeUndefined()
    expect(f.editor.template.rows).toEqual([])
  })

  it.each(['绑定', '编辑内容'])('事件核原绑定在规则检查时变更%s，保留原窗且首次写入为零', async changed => {
    const table = 'Bil_Dimension_Source_Binding'
    const f = await open({events: [{...eventRow}]})
    await f.editor.load()
    edit(f, {description: '已核对'})
    f.http.beforeDefinitionRead = async name => {
      if (name !== 'Bil_Dimension_Rule') return
      if (changed === '绑定') f.http.records[table] = [{...bindingRow, binding_version: 2}]
      else edit(f, {description: '等待时再次编辑'})
    }
    await expect(f.editor.save()).rejects.toThrow(/绑定版本|核验期间/)
    expect(f.editor.hasDraft()).toBe(true)
    expect(f.http.saves).toHaveLength(0)
    delete f.http.beforeDefinitionRead
    f.http.records[table] = [{...bindingRow}]
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.saves).toHaveLength(1)
    expect(f.http.records['Bil_Dimension_Rule_Template']![0]!['description']).toBe(changed === '绑定' ? '已核对' : '等待时再次编辑')
  })

  it('事件核原绑定在确认后变更，重试只回读并在独立实例接收', async () => {
    const table = 'Bil_Dimension_Source_Binding'
    const f = await open({events: [{...eventRow}]})
    await f.editor.load()
    edit(f, {description: '更新说明'})
    f.http.beforeDefinitionRead = async name => {
      if (name === 'Bil_Dimension_Rule_Template' && f.http.saves.length) f.http.records[table] = [{...bindingRow, binding_version: 2}]
    }
    await expect(f.editor.save()).rejects.toThrow(/回读待确认.*绑定版本/)
    expect(f.editor.needsReadback).toBe(true)
    expect(() => f.editor.discard()).toThrow(/回读待确认/)
    delete f.http.beforeDefinitionRead
    f.http.records[table] = [{...bindingRow}]
    await expect(f.editor.save()).resolves.toBe(true)
    expect(f.http.saves).toHaveLength(1)
    const next = await open({events: structuredClone(f.http.records['Bil_Dimension_Rule_Template']!)})
    await next.editor.load()
    expect(next.editor.template.currentRow?.['description']).toBe('更新说明')
  })
})
