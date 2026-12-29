import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h, ref} from 'vue'
import ElementPlus from 'element-plus'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {FieldSelect, FieldText, PAGE_RUNTIME, PAGE_SERVICE, RendererButton, RendererDialog, Spark, registerAllRenderers, useSparkComponent} from '@spark-appworks/spark-component'
import {createTestPageService} from '../../../support/helpers/page-service-host'
import DimensionRuleEditor from '@/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue'
import {createDimensionRuntime, keys, seedDimensionRule, validRuleDefinition} from './dimension.fixture'

const wrappers: VueWrapper[] = [], runtimes: PageRuntime[] = []
beforeEach(() => {
  registerAllRenderers()
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  runtimes.splice(0).forEach(runtime => runtime.dispose())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function open(existing = false, anchorMetadata = true, saved?: Awaited<ReturnType<typeof createDimensionRuntime>>['http']['records']) {
  const f = await createDimensionRuntime('R1', anchorMetadata)
  runtimes.push(f.runtime)
  f.http.records['Bil_Dimension_Definition'] = [validRuleDefinition()]
  if (saved) {
    f.http.records = saved
    await Promise.all([f.rule.refresh(), f.result.refresh(), f.condition.refresh(), f.events.refresh()])
  } else if (existing) {
    await seedDimensionRule(f)
  } else {
    await f.rule.addRowWithIdentity({field: 'rowid', value: 'R1'}, {rule_code: 'new-rule', rule_name: '新规则', event_code: 'expense',
      biz_category: 'finance', account_set_id: 'GLOBAL', priority: 0, voucher_required: false, auto_voucher_write: false,
      stop_after_match: false, status: false})
  }
  const closed = vi.fn(), boundId = ref('R1')
  const Host = defineComponent({setup() {
    const {sparkProvide} = useSparkComponent({type: 'dimension-rule-test'})
    sparkProvide(PAGE_RUNTIME, f.runtime)
    sparkProvide(PAGE_SERVICE, createTestPageService())
    return () => h(DimensionRuleEditor, {ruleKey: keys.rule, conditionKey: keys.condition, resultKey: keys.result,
      eventKey: keys.event, bindingKey: keys.validationBinding, definitionKey: keys.validationDefinition, ruleId: boundId.value, created: !existing, onClose: closed})
  }})
  const wrapper = mount(Host, {attachTo: document.body, global: {plugins: [ElementPlus, Spark.createPlugin()]}})
  wrappers.push(wrapper)
  await flushPromises()
  const button = (label: string) => {
    const found = wrapper.findAllComponents(RendererButton).find(item => item.props('label') === label)
    if (!found) throw new Error(`按钮不存在: ${label}`)
    return found
  }
  const click = async (label: string) => {
    await button(label).get('button').trigger('click')
    await flushPromises()
  }
  const addResult = async () => {
    await click('添加结果')
    const row = f.result.rows.at(-1), id = row && f.result.getPkKey(row)
    if (id === undefined) throw new Error('结果未新增')
    for (const [field, value] of Object.entries({dim_category: 'finance', dim_code: 'cost', value_expr: 'item.code'})) {
      f.result.updateEditingValue(id, field, value)
    }
    await flushPromises()
    return id
  }
  const addCondition = async (resultId: string | number) => {
    await click('添加条件')
    const row = f.condition.rows.at(-1), id = row && f.condition.getPkKey(row)
    if (id === undefined) throw new Error('条件未新增')
    for (const [field, value] of Object.entries({result_id: resultId, field_code: 'kind', compare_value: 'x'})) {
      f.condition.updateEditingValue(id, field, value)
    }
    await flushPromises()
    return id
  }
  return {...f, wrapper, button, click, addResult, addCondition, closed, boundId}
}

function anchor(changes: Record<string, unknown> = {}) {
  return {id: 'B1', binding_code: 'anchor', source_application_id: 'APP', source_node_id: 'NODE',
    source_kind: 'data-model', source_model_id: 'MODEL', source_model_meta_name: 'Expense', source_contract_id: null,
    event_code: 'expense', payload_version: 1, binding_version: 1, effective_from: null, effective_to: null, status: 1, ...changes}
}

describe('维度规则整组编辑', () => {
  it('停用草稿也必须有结果', async () => {
    const f = await open()
    await f.click('保存规则')
    expect(document.body.textContent).toContain('规则须至少配置一条结果')
    expect(f.http.saves).toHaveLength(0)
    expect(f.closed).not.toHaveBeenCalled()
  })

  it('停用草稿保留未填写的条件和可选表达式', async () => {
    const f = await open()
    const resultId = await f.addResult(), conditionId = await f.addCondition(resultId)
    f.result.updateEditingValue(resultId, 'amount_type', 'FIELD')
    f.result.updateEditingValue(resultId, 'amount_expr', '')
    f.result.updateEditingValue(resultId, 'direction_type', 'FIELD')
    f.result.updateEditingValue(resultId, 'direction_expr', '')
    f.result.updateEditingValue(resultId, 'value_name_type', 'CONST')
    f.result.updateEditingValue(resultId, 'value_name_expr', '')
    f.condition.updateEditingValue(conditionId, 'compare_value', '')
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认'))
    expect(f.http.records['Bil_Dimension_Rule_Result']).toMatchObject([{amount_type: 'FIELD', amount_expr: '',
      direction_type: 'FIELD', direction_expr: '', value_name_type: 'CONST', value_name_expr: ''}])
    expect(f.http.records['Bil_Dimension_Rule_Condition']).toMatchObject([{compare_value: ''}])
  })

  it('启用规则必须填写已选类型对应的表达式', async () => {
    const f = await open()
    const resultId = await f.addResult()
    f.result.updateEditingValue(resultId, 'amount_type', 'FIELD')
    f.result.updateEditingValue(resultId, 'amount_expr', '')
    f.rule.updateEditingValue('R1', 'status', true)
    await f.click('保存规则')
    expect(document.body.textContent).toContain('结果 1请填写金额表达式')
    expect(f.http.saves).toHaveLength(0)
  })

  it('规则结果在根事实时也能配置来源行身份', async () => {
    const f = await open()
    const resultId = await f.addResult()
    const type = f.wrapper.findAllComponents(FieldSelect).find(item => item.props('field') === 'source_id_type')
    const expression = f.wrapper.findAllComponents(FieldText).find(item => item.props('field') === 'source_id_expr')
    if (!type || !expression) throw new Error('根事实结果缺少来源行身份字段')
    expect(type.props('clearable')).toBe(true)
    expect(expression.props('readonly')).toBe(true)
    f.result.updateEditingValue(resultId, 'source_id_type', 'FIELD')
    f.result.updateEditingValue(resultId, 'source_id_expr', 'root.id')
    await flushPromises()
    expect(expression.props('readonly')).toBe(false)
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认'))
    expect(f.http.records['Bil_Dimension_Rule_Result']).toMatchObject([{source_id_type: 'FIELD', source_id_expr: 'root.id'}])
  })

  it('停用规则的历史事件已不在列表时仍可保存草稿', async () => {
    const f = await open(true)
    f.http.records['Bil_Dimension_Rule_Template'] = []
    await f.events.refresh()
    f.rule.updateEditingValue('R1', 'rule_name', '暂存规则')
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认'))
    expect(f.http.records['Bil_Dimension_Rule']).toMatchObject([{rule_name: '暂存规则', event_code: 'expense'}])
  })

  it('事件业务分类不可读时不写入被隐藏的值', async () => {
    const f = await open()
    f.http.records['Bil_Dimension_Rule_Template'] = [{rowid: 'E2', event_code: 'other', template_name: '其他事件',
      biz_category: 'hidden-category', status: true}]
    f.http.hiddenFields['Bil_Dimension_Rule_Template'] = ['biz_category']
    await f.events.refresh()
    f.rule.updateEditingValue('R1', 'event_code', 'other')
    await flushPromises()
    expect(f.rule.getEditingRow('R1')?.['biz_category']).toBe('finance')
    expect(document.body.textContent).toContain('事件合同字段不可读取，不能确定业务分类')
  })

  it('按参考合同补齐历史结果缺省的编码和金额类型', async () => {
    const f = await open(true)
    const stored = f.http.records['Bil_Dimension_Rule_Result']?.[0]
    if (!stored) throw new Error('缺少历史规则结果')
    stored['dim_code_type'] = ''
    stored['amount_type'] = ''
    await f.result.refresh()
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认'))
    expect(f.http.records['Bil_Dimension_Rule_Result']).toMatchObject([{dim_code_type: 'CONST', amount_type: 'NONE'}])
  })

  it('草稿也拒绝无效的条件运算符', async () => {
    const f = await open()
    const resultId = await f.addResult(), conditionId = await f.addCondition(resultId)
    f.condition.updateEditingValue(conditionId, 'operator', 'invalid')
    await f.click('保存规则')
    expect(document.body.textContent).toContain('条件 1运算符无效')
    expect(f.http.saves).toHaveLength(0)
  })

  it.each(['__proto__[]', 'details[].prototype[]', 'constructor[]'])('拒绝不安全的集合路径 %s', async path => {
    const f = await open()
    const resultId = await f.addResult()
    f.result.updateEditingValue(resultId, 'collection_path', path)
    f.result.updateEditingValue(resultId, 'source_id_type', 'FIELD')
    f.result.updateEditingValue(resultId, 'source_id_expr', 'item.id')
    await f.click('保存规则')
    expect(document.body.textContent).toContain('集合路径须使用安全的')
    expect(f.http.saves).toHaveLength(0)
  })

  it('同批提交规则、条件和结果，并按正式身份回读', async () => {
    const f = await open()
    const resultId = await f.addResult()
    const conditionId = await f.addCondition(resultId)
    f.rule.updateEditingValue('R1', 'account_set_id', 'SET-A')
    let requests = 0
    f.http.beforeSave = async () => {requests++}
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认'))
    expect(requests).toBe(1)
    expect(f.http.saves).toHaveLength(3)
    expect(f.http.records['Bil_Dimension_Rule']).toMatchObject([{rowid: 'R1', account_set_id: 'SET-A'}])
    expect(f.http.records['Bil_Dimension_Rule_Result']).toMatchObject([{rowid: resultId, rule_id: 'R1', account_set_id: 'SET-A'}])
    expect(f.http.records['Bil_Dimension_Rule_Condition']).toMatchObject([{rowid: conditionId, result_id: resultId, account_set_id: 'SET-A'}])
  })

  it.each(['rule', 'condition', 'result'] as const)('首次派发前撤回 %s 草稿，其余记录也不写入', async withdrawn => {
    const f = await open()
    const resultId = await f.addResult(), conditionId = await f.addCondition(resultId)
    const targets = {rule: [f.rule, 'R1'], condition: [f.condition, conditionId], result: [f.result, resultId]} as const
    const [view, id] = targets[withdrawn]
    const save = f.dataSet.saveChanges.bind(f.dataSet)
    vi.spyOn(f.dataSet, 'saveChanges').mockImplementationOnce(options => {
      view.discardPendingChanges([id]); return save(options)
    })

    await f.click('保存规则')
    expect(f.http.saves).toHaveLength(0)
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.dataSet.saveJournal.views.every(item => item.state !== 'applied')).toBe(true)
    await f.click('放弃原批次')
    expect(f.dataSet.saveJournal.batchId).toBeNull()
    const [retained, retainedId] = withdrawn === 'rule' ? targets.result : targets.rule
    expect(retained.dirtyTracking.isPendingCreate(retainedId)).toBe(true)
    if (withdrawn === 'condition') {
      const replacementId = await f.addCondition(resultId)
      await f.click('保存规则')
      expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认')
      expect(f.http.records['Bil_Dimension_Rule_Condition']).toMatchObject([{rowid: replacementId, rule_id: 'R1'}])
    }
  })

  it.each(['prepare', 'apply'] as const)('在 %s 中撤回原结果时整组不派发', async stage => {
    const f = await open()
    const resultId = await f.addResult()
    f.rule.updateEditingValue('R1', 'rule_name', '原捕获规则')
    if (stage === 'prepare') {
      const prepare = f.rule.prepareQuerySave.bind(f.rule)
      vi.spyOn(f.rule, 'prepareQuerySave').mockImplementationOnce(async options => {
        const checked = await prepare(options)
        f.result.discardPendingChanges([resultId])
        return () => checked?.()
      })
    } else {
      const apply = f.rule.applyEditingRows.bind(f.rule)
      vi.spyOn(f.rule, 'applyEditingRows').mockImplementationOnce(async ids => {
        const result = await apply(ids)
        f.result.discardPendingChanges([resultId])
        return result
      })
    }
    await f.click('保存规则')
    expect(f.http.saves).toHaveLength(0)
    expect(f.closed).not.toHaveBeenCalled()
  })

  it('预检失败保留原 DataSet journal，可在目标不变时重试', async () => {
    const f = await open()
    const resultId = await f.addResult()
    vi.spyOn(f.rule, 'prepareQuerySave').mockImplementationOnce(() => {throw new Error('临时预检失败')})
    await f.click('保存规则')
    expect(document.body.textContent).toContain('临时预检失败')
    const journal = f.dataSet.saveJournal
    expect(journal.currentRecoverableAction).toBe('discard-not-applied')
    expect(journal.views).toContainEqual(expect.objectContaining({
      tableName: f.rule.tableName, viewId: f.rule.viewId, ids: ['R1'],
    }))
    expect(f.button('重试原保存').props('disabled')).toBe(false)
    expect(f.result.dirtyTracking.isPendingCreate(resultId)).toBe(true)
    expect(f.http.saves).toHaveLength(0)
    await f.click('重试原保存')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认'))
    expect(f.dataSet.saveJournal.batchId).toBe(journal.batchId)
    expect(f.http.saves).toHaveLength(2)
  })

  it('预检失败后目标 ID 变化时拒绝重派发原 journal', async () => {
    const f = await open()
    const resultId = await f.addResult()
    vi.spyOn(f.rule, 'prepareQuerySave').mockImplementationOnce(() => {throw new Error('预检中断')})
    await f.click('保存规则')
    const batchId = f.dataSet.saveJournal.batchId
    f.result.discardPendingChanges([resultId])
    await f.result.addRowWithIdentity({field: 'rowid', value: 'OTHER-RESULT'}, {rule_id: 'R1', account_set_id: 'GLOBAL',
      sort_no: 1, dim_category: 'finance', dim_code_type: 'CONST', dim_code: 'other', value_type: 'FIELD',
      value_expr: 'item.other', amount_type: 'NONE', required_flag: true})
    await f.click('重试原保存')
    expect(document.body.textContent).toContain('原规则保存目标或修改已变化')
    expect(f.dataSet.saveJournal.batchId).toBe(batchId)
    expect(f.result.dirtyTracking.isPendingCreate('OTHER-RESULT')).toBe(true)
    expect(f.http.saves).toHaveLength(0)
  })

  it('条件的结果选项区分相同编码并跟随未保存的结果编辑', async () => {
    const f = await open()
    const firstId = await f.addResult()
    const secondId = await f.addResult()
    f.result.updateEditingValue(secondId, 'dim_category', 'operations')
    const conditionId = await f.addCondition(firstId)
    const select = f.wrapper.findAllComponents(FieldSelect).find(item => item.props('field') === 'result_id')
    if (!select) throw new Error('结果字段未绑定标准选项组件')
    expect(select.text()).toContain(`finance / cost / ${firstId}`)
    f.condition.updateEditingValue(conditionId, 'result_id', secondId)
    await flushPromises()
    expect(select.text()).toContain(`operations / cost / ${secondId}`)
    f.result.updateEditingValue(secondId, 'dim_code', 'updated-cost')
    await flushPromises()
    expect(select.text()).toContain(`operations / updated-cost / ${secondId}`)
  })

  it('条件引用结果时禁止删除，调整条件后可删除', async () => {
    const f = await open(true)
    await f.click('删除结果')
    expect(document.body.textContent).toContain('该结果仍被条件引用')
    expect(f.result.rows).toHaveLength(1)
    await f.click('删除条件')
    await f.click('删除结果')
    expect(f.condition.rows).toHaveLength(0)
    expect(f.result.rows).toHaveLength(0)
    await f.click('取消')
    expect(f.condition.rows).toHaveLength(1)
    expect(f.result.rows).toHaveLength(1)
    expect(f.http.saves).toHaveLength(0)
  })

  it('增删子项后按当前顺序保存连续序号', async () => {
    const f = await open(true)
    const resultId = await f.addResult()
    await f.click('删除条件')
    await f.click('删除结果')
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认'))
    expect(f.http.records['Bil_Dimension_Rule_Condition']).toHaveLength(0)
    expect(f.http.records['Bil_Dimension_Rule_Result']).toMatchObject([{rowid: resultId, sort_no: 1}])
  })

  it('取消只恢复本次新增、删除和编辑覆盖', async () => {
    const f = await open(true)
    f.rule.updateEditingValue('R1', 'rule_name', '未保存')
    await f.click('删除条件')
    await f.addResult()
    await f.click('取消')
    expect(f.closed).toHaveBeenCalledOnce()
    expect(f.rule.getEditingRow('R1')?.['rule_name']).toBe('原规则')
    expect(f.condition.rows).toHaveLength(1)
    expect(f.result.rows).toHaveLength(1)
    expect(f.http.saves).toHaveLength(0)
  })

  it.each(['disabled', 'replaced', 'duplicate', 'category', 'hidden'] as const)('首次启用重查页面打开后发生变化的事件合同 %s', async mode => {
    const f = await open(true)
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
    const records = f.http.records['Bil_Dimension_Rule_Template']!
    if (mode === 'disabled') records[0]!['status'] = false
    if (mode === 'replaced') records[0]!['rowid'] = 'EVENT2'
    if (mode === 'duplicate') records.push({...records[0], rowid: 'EVENT2'})
    if (mode === 'category') records[0]!['biz_category'] = 'other'
    if (mode === 'hidden') f.http.hiddenFieldsById['Bil_Dimension_Rule_Template'] = {EVENT1: ['biz_category']}
    const original = f.events.rows[0]
    const reads = f.http.reads.length
    f.rule.updateEditingValue('R1', 'status', true)
    await f.click('保存规则')
    expect(f.http.saves).toHaveLength(0)
    expect(f.http.reads.slice(reads).some(r => r.table === 'Bil_Dimension_Rule_Template')).toBe(true)
    expect(f.events.rows[0]).toBe(original)
    expect(f.rule.getEditingRow('R1')?.['status']).toBe(true)
    expect(document.querySelector('.rule-editor [role=alert]')?.textContent).toMatch(/事件合同|biz_category/)
    expect(f.closed).not.toHaveBeenCalled()
  })

  it.each(['missing', 'disabled', 'duplicate', 'expired', 'invalid version', 'hidden'] as const)('固定编码启用须查唯一有效定义 %s', async mode => {
    const f = await open(true)
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
    const definitions = f.http.records['Bil_Dimension_Definition']!
    if (mode === 'missing') definitions.splice(0, 1)
    if (mode === 'disabled') definitions[0]!['status'] = false
    if (mode === 'duplicate') definitions.push({...definitions[0], id: 'D2'})
    if (mode === 'expired') definitions[0]!['effective_to'] = '2001-01-01'
    if (mode === 'invalid version') definitions[0]!['version_no'] = 0
    if (mode === 'hidden') f.http.hiddenFieldsById['Bil_Dimension_Definition'] = {D1: ['version_no']}
    f.rule.updateEditingValue('R1', 'status', true)
    await f.click('保存规则')
    expect(f.http.saves).toHaveLength(0)
    expect(f.closed).not.toHaveBeenCalled()
    expect(document.querySelector('.rule-editor [role=alert]')?.textContent).toMatch(/固定维度|version_no/)
    expect(f.rule.getEditingRow('R1')?.['status']).toBe(true)
    expect(f.result.getEditingRow('RESULT1')?.['dim_code']).toBe('cost')
  })

  it.each(['事件合同', '固定维度'])('额外筛选不能把重复的%s判为唯一', async kind => {
    const f = await open(true)
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
    if (kind === '固定维度') {
      f.http.records['Bil_Dimension_Definition']!.push({...validRuleDefinition(), id: 'OTHER'})
      const view = f.runtime.resolveView(keys.validationDefinition)!
      view.filterExpression = {field: 'id', operator: 'eq', value: 'D1'}
    } else {
      const events = f.http.records['Bil_Dimension_Rule_Template']!
      events.push({...events[0], rowid: 'OTHER'})
      f.events.filterExpression = {field: 'rowid', operator: 'eq', value: 'EVENT1'}
    }
    f.rule.updateEditingValue('R1', 'status', true)
    await f.click('保存规则')
    expect(f.http.saves).toHaveLength(0)
    expect(document.querySelector('.rule-editor [role=alert]')?.textContent).toContain(kind)
    expect(f.closed).not.toHaveBeenCalled()
  })

  it('固定维度查询等待期间来源过期，不能沿用查询前的时点', async () => {
    const f = await open(true)
    const deadline = Date.now() + 60_000
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor({effective_to: new Date(deadline).toISOString()})]
    f.http.beforeDefinitionRead = async table => {
      if (table === 'Bil_Dimension_Definition') vi.spyOn(Date, 'now').mockReturnValue(deadline + 1)
    }
    f.rule.updateEditingValue('R1', 'status', true)
    await f.click('保存规则')
    expect(document.body.textContent).toContain('有效期内的已启用来源锚点')
    expect(f.http.saves).toHaveLength(0)
    expect(f.closed).not.toHaveBeenCalled()
  })

  it('批量核验不同固定编码，不按字段名查定义，也不刷新定义目录', async () => {
    const f = await open()
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
    const defs = f.http.records['Bil_Dimension_Definition']!
    defs.push({...validRuleDefinition(), id: 'D2', definition_code: 'dept'},
      {...validRuleDefinition(), id: 'D3', definition_code: 'private'}, {...validRuleDefinition(), id: 'D4', status: false})
    f.http.hiddenFieldsById['Bil_Dimension_Definition'] = {D3: ['version_no']}
    const directory = f.dataSet.getView('Bil_Dimension_Definition')!
    await directory.refresh()
    const original = directory.rows[0]
    await f.addResult()
    await f.addResult()
    const other = await f.addResult(), dynamic = await f.addResult()
    f.result.updateEditingValue(other, 'dim_code', 'dept')
    f.result.updateEditingValue(dynamic, 'dim_code_type', 'FIELD')
    f.result.updateEditingValue(dynamic, 'dim_code', 'root.dynamicCode')
    f.rule.updateEditingValue('R1', 'status', true)
    const reads = f.http.reads.length
    await f.click('保存规则')
    expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认')
    const queries = f.http.reads.slice(reads).filter(r => r.table === 'Bil_Dimension_Definition')
    expect(queries).toHaveLength(2)
    expect(JSON.stringify(queries[1]?.data)).not.toContain('root.dynamicCode')
    const query = JSON.stringify(queries[0]?.data)
    expect(query).toContain('cost')
    expect(query).toContain('dept')
    expect(query).not.toContain('root.dynamicCode')
    expect(directory.rows[0]).toBe(original)
    expect(f.http.records['Bil_Dimension_Rule_Result']?.[3]).toMatchObject({dim_code_type: 'FIELD', dim_code: 'root.dynamicCode'})
  })

  it('只按字段取码时不请求固定定义', async () => {
    const f = await open(true)
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
    f.http.records['Bil_Dimension_Definition'] = []
    f.result.updateEditingValue('RESULT1', 'dim_code_type', 'FIELD')
    f.result.updateEditingValue('RESULT1', 'dim_code', 'root.dynamicCode')
    f.rule.updateEditingValue('R1', 'status', true)
    await f.click('保存规则')
    expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认')
    expect(f.http.reads.filter(r => r.table === 'Bil_Dimension_Definition')).toHaveLength(0)
  })

  it('核固定编码期间改动原结果，保留新输入且不派发', async () => {
    const f = await open(true)
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
    f.rule.updateEditingValue('R1', 'status', true)
    f.http.beforeDefinitionRead = async table => {
      if (table === 'Bil_Dimension_Definition') f.result.updateEditingValue('RESULT1', 'dim_code', 'late')
    }
    await f.click('保存规则')
    expect(f.http.saves).toHaveLength(0)
    expect(f.result.getEditingRow('RESULT1')?.['dim_code']).toBe('late')
    expect(f.closed).not.toHaveBeenCalled()
  })

  it('缺少正式锚点完整身份时明确阻止启用', async () => {
    const f = await open(false, false)
    await f.addResult()
    f.http.records['Bil_Dimension_Source_Binding'] = [{id: 'B1', event_code: 'expense', status: 1}]
    await f.bindings.refresh()
    f.rule.updateEditingValue('R1', 'status', true)
    await f.click('保存规则')
    expect(document.body.textContent).toContain('无法完整读取正式来源锚点')
    expect(f.http.saves).toHaveLength(0)
  })

  it.each(['data-model', 'platform-event'])('正式 %s 锚点完整且有效时允许启用', async kind => {
    const f = await open()
    await f.addResult()
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor({source_kind: kind,
      source_model_id: kind === 'data-model' ? 'MODEL' : null, source_model_meta_name: kind === 'data-model' ? 'Expense' : null,
      source_contract_id: kind === 'platform-event' ? 'CONTRACT' : null})]
    f.rule.updateEditingValue('R1', 'status', true)
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认'))
    expect(f.http.records['Bil_Dimension_Rule']).toMatchObject([{rowid: 'R1', status: true}])
  })

  it.each([
    ['来源模型身份缺失', {source_model_id: null}],
    ['来源版本无效', {binding_version: 0}],
    ['非法日历日期', {effective_from: '2023-02-29T00:00:00Z'}],
    ['布尔边界', {effective_from: false}],
    ['数字边界', {effective_from: 1}],
    ['尚未生效', {effective_from: '2999-01-01T00:00:00Z'}],
    ['已经失效', {effective_to: '2000-01-01T00:00:00Z'}],
  ])('%s 的锚点不能用于启用规则', async (_label, changes) => {
    const f = await open()
    await f.addResult()
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor(changes)]
    f.rule.updateEditingValue('R1', 'status', true)
    await f.click('保存规则')
    expect(document.body.textContent).toContain('身份完整且在有效期内的已启用来源锚点')
    expect(f.http.saves).toHaveLength(0)
  })

  it('来源锚点身份不可读时不能启用', async () => {
    const f = await open()
    await f.addResult()
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
    f.http.hiddenFields['Bil_Dimension_Source_Binding'] = ['source_model_id']
    f.rule.updateEditingValue('R1', 'status', true)
    await f.click('保存规则')
    expect(document.body.textContent).toContain('无法完整读取正式来源锚点')
    expect(f.http.saves).toHaveLength(0)
  })

  it('锚点查询期间编辑身份切换时不提交旧规则', async () => {
    const f = await open()
    await f.addResult()
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
    let release = () => {}, started = false
    const held = new Promise<void>(resolve => {release = resolve})
    f.http.beforeDefinitionRead = async table => {
      if (table === 'Bil_Dimension_Source_Binding') {started = true; await held}
    }
    f.rule.updateEditingValue('R1', 'status', true)
    await f.click('保存规则')
    await vi.waitFor(() => expect(started).toBe(true))
    f.boundId.value = 'R2'
    await flushPromises()
    release()
    await flushPromises()
    expect(f.http.saves).toHaveLength(0)
    expect(f.closed).not.toHaveBeenCalled()
  })

  it('锚点查询期间规则内容变化时不提交未核验的新内容', async () => {
    const f = await open()
    await f.addResult()
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
    let release = () => {}, started = false
    const held = new Promise<void>(resolve => {release = resolve})
    f.http.beforeDefinitionRead = async table => {
      if (table === 'Bil_Dimension_Source_Binding') {started = true; await held}
    }
    f.rule.updateEditingValue('R1', 'status', true)
    await f.click('保存规则')
    await vi.waitFor(() => expect(started).toBe(true))
    f.rule.updateEditingValue('R1', 'event_code', 'other-event')
    release()
    await flushPromises()
    expect(document.body.textContent).toContain('规则或事件合同在核验期间已变化')
    expect(f.http.saves).toHaveLength(0)
  })

  it('回执中断后只核验原批次，不重发', async () => {
    const f = await open()
    await f.addResult()
    f.http.failAfterWrite = true
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.rule.hasUnconfirmedSave).toBe(true))
    expect(f.button('取消').props('disabled')).toBe(true)
    expect(f.wrapper.getComponent(RendererDialog).props('closeDisabled')).toBe(true)
    expect(f.http.saves).toHaveLength(2)
    await f.click('核验原保存结果')
    expect(document.body.textContent).not.toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认')
    expect(f.rule.hasUnconfirmedSave).toBe(false)
    expect(f.result.hasUnconfirmedSave).toBe(false)
    expect(f.http.records['Bil_Dimension_Rule']).toMatchObject([{rowid: 'R1'}])
    expect(f.http.records['Bil_Dimension_Rule_Result']).toMatchObject([{rule_id: 'R1', dim_code: 'cost'}])
    expect(f.http.saves).toHaveLength(2)
  })

  it('更新未取得回执且仍是原值时不允许重提，保留原规则修改', async () => {
    const f = await open(true)
    f.rule.updateEditingValue('R1', 'rule_name', '已修改规则')
    let dispatches = 0
    f.http.beforeSave = async () => {dispatches++; throw new Error('派发后连接中断')}
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.rule.hasUnconfirmedSave).toBe(true))
    await f.click('核验原保存结果')
    expect(document.body.textContent).toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(f.rule.hasUnconfirmedSave).toBe(true)
    expect(f.rule.getEditingRow('R1')?.['rule_name']).toBe('已修改规则')
    expect(f.http.records['Bil_Dimension_Rule']).toMatchObject([{rowid: 'R1', rule_name: '原规则'}])
    expect(f.wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '重新保存原修改')).toBe(false)
    expect(f.closed).not.toHaveBeenCalled()
    expect(dispatches).toBe(1)
    expect(f.http.saves).toHaveLength(0)
  })

  it('原回执待核时锚点过期，核验保留原规则且不派发新的启用请求', async () => {
    const f = await open(true)
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
    f.rule.updateEditingValue('R1', 'status', true)
    let dispatches = 0
    f.http.beforeSave = async () => {dispatches++; throw new Error('派发后连接中断')}
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.rule.hasUnconfirmedSave).toBe(true))
    const priorReads = f.http.reads.length
    f.http.records['Bil_Dimension_Source_Binding'] = [anchor({effective_to: '2000-01-01T00:00:00Z'})]
    f.http.records['Bil_Dimension_Definition'] = []
    f.http.records['Bil_Dimension_Rule_Template'] = []
    await f.click('核验原保存结果')
    expect(document.body.textContent).toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(f.rule.hasUnconfirmedSave).toBe(true)
    expect(f.rule.getEditingRow('R1')?.['status']).toBe(true)
    expect(f.http.records['Bil_Dimension_Rule']).toMatchObject([{rowid: 'R1', status: false}])
    expect(f.wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '重新保存原修改')).toBe(false)
    expect(f.http.reads).toHaveLength(priorReads + 1)
    expect(dispatches).toBe(1)
    expect(f.http.saves).toHaveLength(0)
    expect(f.closed).not.toHaveBeenCalled()
  })

  it('新增原批次空回读仍保持未知，不提供重提或取消', async () => {
    const f = await open()
    await f.addResult()
    f.http.beforeSave = async () => {throw new Error('派发后连接中断')}
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.rule.hasUnconfirmedSave).toBe(true))
    for (let attempt = 0; attempt < 2; attempt++) {
      await f.click('核验原保存结果')
      expect(f.rule.hasUnconfirmedSave).toBe(true)
      expect(f.button('取消').props('disabled')).toBe(true)
      expect(f.wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '重新保存原修改' && !button.props('disabled'))).toBe(false)
    }
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.http.saves).toHaveLength(0)
  })

  it('部分生效时保留原批次未知，不提供重放或放弃', async () => {
    const f = await open()
    await f.addResult()
    f.http.failAfterWrite = true
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.rule.hasUnconfirmedSave).toBe(true))
    f.http.records['Bil_Dimension_Rule_Result'] = []
    await f.click('核验原保存结果')
    expect(document.body.textContent).toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(f.result.hasUnconfirmedSave).toBe(true)
    expect(f.rule.hasUnconfirmedSave).toBe(true)
    expect(f.http.saves).toHaveLength(2)
    expect(f.dataSet.saveJournal).toMatchObject({currentRecoverableAction: 'verify-original-receipt'})
    expect(f.button('取消').props('disabled')).toBe(true)
    expect(f.wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '放弃核验并返回')).toBe(false)
    await f.click('核验原保存结果')
    expect(f.rule.hasUnconfirmedSave).toBe(true)
    expect(f.result.hasUnconfirmedSave).toBe(true)
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.http.saves).toHaveLength(2)
  })

  it('原提交后出现其他编辑时只核验原捕获并保留后续草稿', async () => {
    const f = await open()
    await f.addResult()
    f.http.failAfterWrite = true
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.rule.hasUnconfirmedSave).toBe(true))
    f.rule.updateEditingValue('R1', 'rule_name', '后来修改')
    await f.click('核验原保存结果')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认'))
    expect(f.rule.getEditingRow('R1')?.['rule_name']).toBe('后来修改')
    expect(f.http.records['Bil_Dimension_Rule']).toMatchObject([{rowid: 'R1', rule_name: '新规则'}])
    expect(f.rule.hasUnconfirmedSave).toBe(false)
    expect(f.http.saves).toHaveLength(2)
  })

  it('不接管其他入口的相同 DataSet 未知捕获', async () => {
    const f = await open()
    const resultId = await f.addResult()
    f.rule.updateEditingValue('R1', 'rule_name', '外部入口修改')
    f.http.failAfterWrite = true
    await expect(f.dataSet.saveChanges({views: [{tableName: f.rule.tableName, viewId: f.rule.viewId, ids: ['R1']}]})).rejects.toThrow()
    await flushPromises()
    expect(document.body.textContent).toContain('其他操作的待核验提交')
    expect(f.button('保存规则').props('disabled')).toBe(true)
    expect(f.button('取消').props('disabled')).toBe(true)
    expect(f.wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '核验原保存结果')).toBe(false)
    await f.click('保存规则')
    expect(f.result.dirtyTracking.isPendingCreate(resultId)).toBe(true)
    expect(f.http.saves).toHaveLength(1)
  })

  it('权限收窄导致回读不可证实时保留原回执且只重试回读', async () => {
    const f = await open()
    await f.addResult()
    f.http.beforeSave = async () => {f.http.hiddenFields['Bil_Dimension_Rule_Result'] = ['dim_code']}
    await f.click('保存规则')
    await vi.waitFor(() => expect(document.body.textContent).toContain('字段 dim_code 无法读取，不能核验保存结果'))
    expect(f.dataSet.saveJournal).toMatchObject({completed: true, currentRecoverableAction: 'none'})
    expect(f.rule.hasUnconfirmedSave).toBe(false)
    expect(f.result.hasUnconfirmedSave).toBe(false)
    expect(f.http.saves).toHaveLength(2)
    f.http.hiddenFields['Bil_Dimension_Rule_Result'] = []
    await f.click('重试回读')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认'))
    expect(f.http.saves).toHaveLength(2)
  })

  it('只回读原目标 ID，忽略同范围其他行的隐藏字段', async () => {
    const f = await open()
    const resultId = await f.addResult()
    f.http.records['Bil_Dimension_Rule_Result']!.push({
      rowid: 'UNRELATED-RESULT', rule_id: 'R1', account_set_id: 'GLOBAL', sort_no: 2,
      dim_category: 'finance', dim_code_type: 'CONST', dim_code: 'hidden-other', value_type: 'FIELD',
      value_expr: 'item.other', amount_type: 'NONE', required_flag: true,
    })
    f.http.hiddenFieldsById['Bil_Dimension_Rule_Result'] = {'UNRELATED-RESULT': ['dim_code']}
    await f.click('保存规则')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认'))
    const resultRead = f.http.reads.filter(read => read.table === 'Bil_Dimension_Rule_Result').at(-1)
    expect(JSON.stringify(resultRead?.data)).toContain(String(resultId))
    expect(f.http.saves).toHaveLength(2)
  })

  it('提交后回读失败时只重试回读，不重发', async () => {
    const f = await open()
    await f.addResult()
    let fail = true
    f.http.beforeSave = async () => {
      f.http.beforeDefinitionRead = async table => {
        if (fail && table === 'Bil_Dimension_Rule_Result') throw new Error('回读断连')
      }
    }
    await f.click('保存规则')
    await vi.waitFor(() => expect(document.body.textContent).toContain('保存已确认，但回读失败'))
    expect(f.http.saves).toHaveLength(2)
    fail = false
    await f.click('重试回读')
    await vi.waitFor(() => expect(f.closed).toHaveBeenCalledOnce())
    expect(f.http.saves).toHaveLength(2)
  })

  it('编辑身份变化后不操作原规则', async () => {
    const f = await open()
    await f.addResult()
    f.boundId.value = 'R2'
    await flushPromises()
    expect(document.body.textContent).toContain('原规则编辑身份已变化')
    await f.click('保存规则')
    expect(f.http.saves).toHaveLength(0)
    expect(f.closed).not.toHaveBeenCalled()
  })
})

it.each(['existing', 'mixed', 'replaced'] as const)('已有规则改账套不能跨范围保存 %s 子项', async mode => {
  const f = await open(true)
  if (mode === 'replaced') {
    await f.click('删除条件')
    await f.click('删除结果')
  }
  const added = mode === 'existing' ? undefined : await f.addResult()
  f.rule.updateEditingValue('R1', 'account_set_id', 'SET-B')
  await f.click('保存规则')
  expect(f.http.saves).toHaveLength(0)
  expect(document.body.textContent).toContain('账套')
  expect(f.closed).not.toHaveBeenCalled()
  if (added) expect(f.result.getEditingRow(added)?.['account_set_id']).toBe('GLOBAL')
  f.rule.updateEditingValue('R1', 'account_set_id', 'GLOBAL')
  f.rule.updateEditingValue('R1', 'rule_name', '原账套规则')
  await f.click('保存规则')
  await vi.waitFor(() => expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认'))
  expect(f.http.records['Bil_Dimension_Rule']![0]).toMatchObject({account_set_id: 'GLOBAL', rule_name: '原账套规则'})
})

it.each(['condition', 'result'] as const)('拒绝把存量 %s 子项改挂到其他账套', async kind => {
  const f = await open(true)
  const child = f[kind], id = child.getPkKey(child.rows[0]!)!
  child.updateEditingValue(id, 'account_set_id', 'OTHER')
  await f.click('保存规则')
  expect(f.http.saves).toHaveLength(0)
  expect(document.body.textContent).toContain('账套')
  expect(child.getEditingRow(id)?.['account_set_id']).toBe('OTHER')
})

it.each(['expired', 'disabled', 'event', 'replaced', 'valid'] as const)('零派发重试重新核验事件及来源锚点 %s', async mode => {
  const f = await open(true)
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  f.rule.updateEditingValue('R1', 'status', true)
  vi.spyOn(f.rule, 'prepareQuerySave').mockImplementationOnce(() => {throw new Error('临时预检失败')})
  await f.click('保存规则')
  expect(document.body.textContent).toContain('临时预检失败')
  const batch = f.dataSet.saveJournal.batchId
  expect(batch).toBeTruthy()
  if (mode === 'expired') f.http.records['Bil_Dimension_Source_Binding'] = [anchor({effective_to: '2000-01-01T00:00:00Z'})]
  if (mode === 'disabled') f.http.records['Bil_Dimension_Source_Binding'] = [anchor({status: false})]
  if (mode === 'event') f.http.records['Bil_Dimension_Rule_Template']![0]!['status'] = false
  if (mode === 'replaced') f.http.records['Bil_Dimension_Rule_Template']![0]!['rowid'] = 'OTHER'
  const reads = f.http.reads.length
  await f.click('重试原保存')
  expect(f.dataSet.saveJournal.batchId).toBe(batch)
  expect(f.http.saves).toHaveLength(mode === 'valid' ? 1 : 0)
  expect(f.http.reads.length).toBeGreaterThan(reads)
  if (mode === 'valid') expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认')
  else {
    expect(f.closed).not.toHaveBeenCalled()
    expect(f.rule.getEditingRow('R1')?.['status']).toBe(true)
    expect(f.button('放弃原批次').props('disabled')).toBe(false)
  }
})

it.each(['id', 'version_no', 'effective_to'] as const)('零派发重试拒绝同码定义改变 %s，放弃原批次后可重新确认', async field => {
  const f = await open(true)
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  f.rule.updateEditingValue('R1', 'status', true)
  vi.spyOn(f.rule, 'prepareQuerySave').mockImplementationOnce(() => {throw new Error('临时预检失败')})
  await f.click('保存规则')
  const batch = f.dataSet.saveJournal.batchId
  expect(batch).toBeTruthy()
  f.http.records['Bil_Dimension_Definition']![0]![field] = {id: 'D2', version_no: 8, effective_to: '2999-12-31'}[field]
  await f.click('重试原保存')
  expect(f.http.saves).toHaveLength(0)
  expect(f.dataSet.saveJournal.batchId).toBe(batch)
  expect(document.querySelector('.rule-editor [role=alert]')?.textContent).toContain('固定维度')
  await f.click('放弃原批次')
  expect(f.dataSet.saveJournal.batchId).toBeNull()
  await f.click('保存规则')
  expect(f.http.saves).toHaveLength(1)
  expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认')
})

it('启用重试等待锚点时原批次被取消，不得新建批次派发', async () => {
  const f = await open(true)
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  f.rule.updateEditingValue('R1', 'status', true)
  vi.spyOn(f.rule, 'prepareQuerySave').mockImplementationOnce(() => {throw new Error('临时预检失败')})
  await f.click('保存规则')
  const batchId = f.dataSet.saveJournal.batchId
  expect(batchId).toBeTruthy()
  f.http.beforeDefinitionRead = async table => {
    if (table !== 'Bil_Dimension_Source_Binding') return
    f.dataSet.cancelPreparedSaveJournal({
      views: [{tableName: f.rule.tableName, viewId: f.rule.viewId, ids: ['R1']}], requireCompletePhase: true,
    }, batchId)
  }
  await f.click('重试原保存')
  expect(f.dataSet.saveJournal.batchId).toBeNull()
  expect(f.http.saves).toHaveLength(0)
  expect(f.closed).not.toHaveBeenCalled()
  expect(f.rule.getEditingRow('R1')?.['status']).toBe(true)
})

it.each([
  {binding_version: '0x1'}, {payload_version: '1e0'}, {binding_version: '9007199254740993'},
  {payload_version: true}, {binding_version: '1.00000000000000001'},
  {source_contract_id: 'unrelated'}, {source_kind: 'platform-event', source_contract_id: 'C'},
  {binding_code: ' anchor'}, {source_node_id: 'NODE '}, {source_application_id: 7},
])('规则来源复核拒绝无效版本和混用的正式身份 %o', async patch => {
  const f = await open(true)
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor(patch)]
  f.rule.updateEditingValue('R1', 'status', true)
  await f.click('保存规则')
  expect(f.http.saves).toHaveLength(0)
  expect(document.querySelector('.rule-editor [role=alert]')?.textContent).toContain('来源锚点')
  expect(f.rule.getEditingRow('R1')?.['status']).toBe(true)
  expect(f.closed).not.toHaveBeenCalled()
})

it.each([true, false])('规则来源复核允许同事件多个来源，合法候选在前 %s', async first => {
  const f = await open(true)
  const rows = [anchor({id: 'B2', binding_code: 'active', binding_version: '02', payload_version: '3.0'}),
    anchor({source_contract_id: 'unrelated'})]
  f.http.records['Bil_Dimension_Source_Binding'] = first ? rows : rows.reverse()
  f.rule.updateEditingValue('R1', 'status', true)
  const before = f.http.reads.length
  await f.click('保存规则')
  expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认')
  expect(f.http.reads.slice(before).filter(r => r.table === 'Bil_Dimension_Source_Binding')).toHaveLength(2)
  expect(f.validationBindings.rows).toHaveLength(0)
  expect(f.http.saves).toHaveLength(1)
})

it('规则来源复核在读取固定定义期间来源停用，不再派发', async () => {
  const f = await open(true)
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  f.http.beforeDefinitionRead = async name => {
    if (name === 'Bil_Dimension_Definition') f.http.records['Bil_Dimension_Source_Binding'] = [anchor({status: 0})]
  }
  f.rule.updateEditingValue('R1', 'status', true)
  await f.click('保存规则')
  expect(f.http.saves).toHaveLength(0)
  expect(document.body.textContent).toContain('来源锚点')
})

it.each(['expired', 'overlap'])('规则来源复核等待期间固定定义有效范围变化 %s', async mode => {
  const f = await open(true)
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  const deadline = Date.now() + 60_000
  const limit = new Date(deadline).toISOString()
  const defs = f.http.records['Bil_Dimension_Definition']!
  if (mode === 'expired') defs[0]!['effective_to'] = limit
  else defs.push({...validRuleDefinition(), id: 'D2', effective_from: limit})
  f.http.beforeDefinitionRead = async name => {
    if (name === 'Bil_Dimension_Source_Binding') vi.spyOn(Date, 'now').mockReturnValue(deadline + 1)
  }
  f.rule.updateEditingValue('R1', 'status', true)
  await f.click('保存规则')
  expect(f.http.saves).toHaveLength(0)
  expect(document.querySelector('.rule-editor [role=alert]')?.textContent).toContain('固定维度')
})

it('规则来源复核禁止把按事件核验换成按其他列筛选', async () => {
  const f = await open(true)
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  f.validationBindings.filterExpression = {field: 'id', operator: 'eq', value: 'B1'}
  f.rule.updateEditingValue('R1', 'status', true)
  await f.click('保存规则')
  expect(f.http.saves).toHaveLength(0)
  expect(document.body.textContent).toContain('来源锚点')
})

it('规则来源复核在零派发后重查版本，修正后只派发原批次一次', async () => {
  const f = await open(true)
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  f.rule.updateEditingValue('R1', 'status', true)
  vi.spyOn(f.rule, 'prepareQuerySave').mockImplementationOnce(() => {throw new Error('临时预检失败')})
  await f.click('保存规则')
  const batch = f.dataSet.saveJournal.batchId
  expect(batch).toBeTruthy()
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor({payload_version: '1e0'})]
  await f.click('重试原保存')
  expect(f.http.saves).toHaveLength(0)
  expect(f.dataSet.saveJournal.batchId).toBe(batch)
  expect(document.body.textContent).toContain('来源锚点')
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  await f.click('重试原保存')
  expect(f.http.saves).toHaveLength(1)
  expect(f.dataSet.saveJournal.batchId).toBe(batch)
  expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认')
})


it.each(['换键','改版','改期','停用','跨应用','换节点','换来源版本','事件替换','改结果','增结果','换账套','撤权'])(
  '启用回执已确认后独立复核发现%s，只重查原引用，不重发', async mode => {
    const f = await open(true)
    const records = f.http.records
    records['Bil_Dimension_Source_Binding'] = [anchor()]
    f.rule.updateEditingValue('R1','status',true)
    const definition = records['Bil_Dimension_Definition']![0]!
    const event = records['Bil_Dimension_Rule_Template']![0]!
    const results = records['Bil_Dimension_Rule_Result']!
    const before = structuredClone({definition,event,results})
    f.http.beforeSave = async () => {
      if (mode === '换键') definition['id'] = 'D2'
      if (mode === '改版') definition['version_no'] = 8
      if (mode === '改期') definition['effective_from'] = '2024-01-01'
      if (mode === '停用') definition['status'] = false
      if (mode === '跨应用') records['Bil_Dimension_Source_Binding'] = [anchor({source_application_id:'OTHER'})]
      if (mode === '换节点') records['Bil_Dimension_Source_Binding'] = [anchor({source_node_id:'N2'})]
      if (mode === '换来源版本') records['Bil_Dimension_Source_Binding'] = [anchor({binding_version:2})]
      if (mode === '事件替换') event['rowid'] = 'other-event'
      if (mode === '改结果') results[0]!['dim_code'] = 'other'
      if (mode === '增结果') results.push({...results[0],rowid:'R2'})
      if (mode === '换账套') results[0]!['account_set_id'] = 'other'
      if (mode === '撤权') f.http.hiddenFields['Bil_Dimension_Definition'] = ['version_no']
    }
    await f.click('保存规则')
    expect(f.http.saves).toHaveLength(1)
    expect(f.closed).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('保存已确认，但回读失败')
    expect(document.body.textContent).not.toContain('other-event')
    await f.click('重试回读')
    expect(f.closed).not.toHaveBeenCalled()
    records['Bil_Dimension_Source_Binding'] = [anchor()]
    records['Bil_Dimension_Definition'] = [before.definition]
    records['Bil_Dimension_Rule_Template'] = [before.event]
    records['Bil_Dimension_Rule_Result'] = before.results
    f.http.hiddenFields['Bil_Dimension_Definition'] = []
    await f.click('重试回读')
    expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认')
    expect(f.http.saves).toHaveLength(1)
  })

it('启用前未编辑结果已被另一人换码，拒绝派发，原规则可修正', async () => {
  const f = await open(true)
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  f.rule.updateEditingValue('R1','status',true)
  const result = f.http.records['Bil_Dimension_Rule_Result']![0]!
  result['dim_code'] = 'other'
  await f.click('保存规则')
  expect(f.http.saves).toHaveLength(0)
  expect(document.body.textContent).toContain('规则结果')
  expect(f.rule.getEditingRow('R1')?.['status']).toBe(true)
  result['dim_code'] = 'cost'
  await f.click('保存规则')
  expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认')
  expect(f.http.saves).toHaveLength(1)
})

it('失联后核原启用回执，不能用已换版的同码定义确认本次引用', async () => {
  const f = await open(true)
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  f.rule.updateEditingValue('R1','status',true)
  f.http.failAfterWrite = true
  await f.click('保存规则')
  expect(f.rule.hasUnconfirmedSave).toBe(true)
  f.http.records['Bil_Dimension_Definition'] = [{...validRuleDefinition(), version_no:8}]
  await f.click('核验原保存结果')
  expect(f.rule.hasUnconfirmedSave).toBe(false)
  expect(f.closed).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('保存已确认，但回读失败')
  f.http.records['Bil_Dimension_Definition'] = [validRuleDefinition()]
  await f.click('重试回读')
  expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认')
  expect(f.http.saves).toHaveLength(1)
})


it('独立重开只读查看本次定义，跨期换键重新读取，改稿后撤下上次结论', async () => {
  const first = await open(true)
  first.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  first.rule.updateEditingValue('R1','status',true)
  await first.click('保存规则')
  expect(first.closed).toHaveBeenCalledWith('规则已保存并回读确认')
  const f = await open(true,true,first.http.records)
  expect(f.runtime).not.toBe(first.runtime)
  await f.click('核对当前引用')
  expect(document.body.textContent).toContain('定义 D1，版本 7')
  expect(document.body.textContent).toContain('业务发生时的版本')
  f.http.records['Bil_Dimension_Definition'] = [
    {...validRuleDefinition(),effective_to:'2020-01-01'},
    {...validRuleDefinition(),id:'D2',version_no:8,effective_from:'2020-01-02'},
  ]
  await f.click('核对当前引用')
  expect(document.body.textContent).toContain('定义 D2，版本 8')
  expect(document.body.textContent).not.toContain('定义 D1，版本 7')
  f.http.hiddenFields['Bil_Dimension_Definition'] = ['version_no']
  await f.click('核对当前引用')
  expect(document.body.textContent).not.toContain('定义 D2，版本 8')
  f.http.hiddenFields['Bil_Dimension_Definition'] = []
  await f.click('核对当前引用')
  expect(document.body.textContent).toContain('定义 D2，版本 8')
  f.result.updateEditingValue('RESULT1','dim_code','other')
  await flushPromises()
  expect(document.body.textContent).not.toContain('定义 D2，版本 8')
  expect(f.http.saves).toHaveLength(0)
})

it('启用前账套已被更改，不能派发另一账套的规则', async () => {
  const f = await open(true)
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  f.rule.updateEditingValue('R1','status',true)
  f.http.records['Bil_Dimension_Rule']![0]!['account_set_id'] = 'OTHER'
  await f.click('保存规则')
  expect(f.closed).not.toHaveBeenCalled()
  expect(f.http.saves).toHaveLength(0)
  expect(document.body.textContent).toContain('账套')
})

it('暂存字段也按原值回读，不用成功回执掩盖不同的规则名称', async () => {
  const f = await open(true)
  f.rule.updateEditingValue('R1','rule_name','原提交名称')
  expect((await f.rule.applyEditingRows(['R1'])).success).toBe(true)
  expect(f.rule.getDirtyChanges('R1')['rule_name']).toMatchObject({to:'原提交名称'})
  f.http.beforeSave = async () => {
    f.http.beforeDefinitionRead = async table => {
      if (table === 'Bil_Dimension_Rule') f.http.records[table]![0]!['rule_name'] = '他人改名'
    }
  }
  await f.click('保存规则')
  expect(f.http.saves,document.body.querySelector('[role=alert]')?.textContent ?? '').toHaveLength(1)
  expect(f.closed).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('rule_name 回读不一致')
  delete f.http.beforeDefinitionRead
  f.http.records['Bil_Dimension_Rule']![0]!['rule_name'] = '原提交名称'
  await f.click('重试回读')
  expect(f.closed).toHaveBeenCalledWith('规则已保存并回读确认')
  expect(f.http.saves).toHaveLength(1)
})

it.each(['改名','改账套','撤权','重写草稿'])('暂存规则在启用前遇到%s，保留本地修改且零派发', async mode => {
  const f = await open(true)
  f.http.records['Bil_Dimension_Source_Binding'] = [anchor()]
  f.rule.updateEditingValue('R1','rule_name','待提交名称')
  expect((await f.rule.applyEditingRows(['R1'])).success).toBe(true)
  f.rule.updateEditingValue('R1','status',true)
  const record = f.http.records['Bil_Dimension_Rule']![0]!
  if (mode === '改名') record['rule_name'] = '其他名称'
  if (mode === '改账套') record['account_set_id'] = 'OTHER'
  if (mode === '撤权') f.http.hiddenFields['Bil_Dimension_Rule'] = ['rule_name']
  if (mode === '重写草稿') {
    let reads = 0
    f.http.beforeDefinitionRead = async table => {
      if (table === 'Bil_Dimension_Rule' && ++reads === 2) f.rule.updateEditingValue('R1','priority',9)
    }
  }
  await f.click('保存规则')
  expect(f.http.saves).toHaveLength(0)
  expect(f.closed).not.toHaveBeenCalled()
  expect(f.rule.getEditingRow('R1')).toMatchObject({rule_name:'待提交名称', status:true})
  if (mode === '重写草稿') expect(f.rule.getEditingRow('R1')?.['priority']).toBe(9)
  expect(f.button('保存规则').props('disabled')).toBe(false)
})
