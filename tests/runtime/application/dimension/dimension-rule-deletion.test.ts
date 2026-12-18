import {afterEach, describe, expect, it, vi} from 'vitest'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {abandonRuleDeletion, retryRuleDeletionReadback, settleRuleDeletion, stageRuleDeletion, submitRuleDeletion,
  verifyRuleDeletion} from '@/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-deletion'
import {createDimensionRuntime, seedDimensionRule} from './dimension.fixture'

const runtimes: PageRuntime[] = []
afterEach(() => runtimes.splice(0).forEach(runtime => runtime.dispose()))

async function prepare() {
  const f = await createDimensionRuntime()
  runtimes.push(f.runtime)
  await seedDimensionRule(f)
  const state = await stageRuleDeletion({rule: f.rule, children: [f.condition, f.result], id: 'R1'})
  return {...f, state}
}

describe('维度规则删除回执', () => {
  it.each(['child','rule'])('撤回 %s 原删除目标后不派发',async withdrawn=>{
    const f=await prepare()
    const [view,id]=withdrawn==='child' ? [f.condition,'COND1'] as const : [f.rule,'R1'] as const
    view.discardPendingChanges([id])
    expect(view.dirtyTracking.isPendingDelete(id)).toBe(false)
    await submitRuleDeletion(f.state)
    expect(f.http.saves).toHaveLength(0)
    expect(f.state.message).toContain('原目标已撤回')
    expect(f.http.records['Bil_Dimension_Rule']).toMatchObject([{rowid:'R1'}])
    expect(f.http.records['Bil_Dimension_Rule_Condition']).toMatchObject([{rowid:'COND1'}])
    expect(f.http.records['Bil_Dimension_Rule_Result']).toMatchObject([{rowid:'RESULT1'}])
  })

  it.each(['child','rule'])('只核验 %s 阶段的原批次',async lost=>{
    const f=await prepare()
    let calls=0
    f.http.beforeSave=async()=>{if (++calls===(lost==='child'?1:2)) f.http.failAfterWrite=true}
    await submitRuleDeletion(f.state)
    expect(f.state.phase).toBe('verify')
    const batchId=f.state.batchId
    expect(batchId).toBeTruthy()
    const verify=vi.spyOn(f.dataSet,'verifySaveJournalAndRead')
    const ordinary=vi.spyOn(f.dataSet,'saveChanges')
    const count=f.http.saves.length
    await verifyRuleDeletion(f.state)
    expect(f.http.saves).toHaveLength(count)
    expect(verify).toHaveBeenCalledExactlyOnceWith({
      batchId,receiptViews:lost==='child'?[f.condition,f.result]:[f.rule],readbackViews:[],
    })
    expect(ordinary).not.toHaveBeenCalled()
    if(lost==='child') {
      expect(f.state.phase).toBe('continue')
      await submitRuleDeletion(f.state)
    }
    expect(f.state.phase, f.state.message).toBe('done')
    expect(f.http.saves.map(item=>item.table)).toEqual(['Bil_Dimension_Rule_Condition','Bil_Dimension_Rule_Result','Bil_Dimension_Rule'])
  })

  it('按子项、规则顺序提交，并精确回读确认删除', async () => {
    const f = await prepare()
    await submitRuleDeletion(f.state)
    expect(f.state.phase, f.state.message).toBe('done')
    expect(f.state.message).toBe('规则已删除并回读确认')
    expect(f.http.saves.map(item => item.table)).toEqual([
      'Bil_Dimension_Rule_Condition', 'Bil_Dimension_Rule_Result', 'Bil_Dimension_Rule',
    ])
    expect(f.rule.rows).toHaveLength(0)
    expect(f.condition.rows).toHaveLength(0)
    expect(f.result.rows).toHaveLength(0)
  })

  it('子项删除已写入但回执中断时保留原阶段，不派发规则删除', async () => {
    const f = await prepare()
    f.http.failAfterWrite = true
    await submitRuleDeletion(f.state)
    expect(f.state.phase).toBe('verify')
    expect(f.http.saves).toHaveLength(2)
    expect(f.http.records['Bil_Dimension_Rule']).toHaveLength(1)
    await verifyRuleDeletion(f.state)
    expect(f.state.phase).toBe('continue')
    expect(f.state.message).toContain('原删除阶段已确认')
    expect(f.condition.hasUnconfirmedSave).toBe(false)
    expect(f.result.hasUnconfirmedSave).toBe(false)
    expect(f.rule.hasUnconfirmedSave).toBe(false)
    await submitRuleDeletion(f.state)
    expect(f.http.saves).toHaveLength(3)
    expect(f.http.records['Bil_Dimension_Rule_Condition']).toEqual([])
    expect(f.http.records['Bil_Dimension_Rule_Result']).toEqual([])
    expect(f.http.records['Bil_Dimension_Rule']).toEqual([])
    expect(f.state.phase, f.state.message).toBe('done')
  })

  it('子项仍在且原请求没有回执时保持待核，不能重新提交', async () => {
    const f = await prepare()
    let dispatches = 0
    f.http.beforeSave = async () => {dispatches++; throw new Error('派发后连接中断')}
    await submitRuleDeletion(f.state)
    for (let attempt = 0; attempt < 2; attempt++) {
      await verifyRuleDeletion(f.state)
      expect(f.state.phase).toBe('verify')
      expect(f.state.message).toContain('SPARK_SAVE_UNVERIFIABLE')
      expect(f.condition.hasUnconfirmedSave).toBe(true)
      expect(f.result.hasUnconfirmedSave).toBe(true)
    }
    await expect(submitRuleDeletion(f.state)).rejects.toThrow('当前不能提交规则删除')
    expect(dispatches).toBe(1)
    expect(f.http.saves).toHaveLength(0)
    expect(f.http.records['Bil_Dimension_Rule_Condition']).toMatchObject([{rowid: 'COND1'}])
    expect(f.http.records['Bil_Dimension_Rule_Result']).toMatchObject([{rowid: 'RESULT1'}])
  })

  it('规则阶段回执中断后只核验该阶段，不重复删除子项', async () => {
    const f = await prepare()
    let requests = 0
    f.http.beforeSave = async () => {if (++requests === 2) f.http.failAfterWrite = true}
    await submitRuleDeletion(f.state)
    expect(f.state.phase).toBe('verify')
    expect(f.http.saves).toHaveLength(3)
    expect(f.http.records['Bil_Dimension_Rule']).toHaveLength(0)
    await verifyRuleDeletion(f.state)
    expect(f.state.phase, f.state.message).toBe('done')
    expect(f.rule.hasUnconfirmedSave).toBe(false)
    expect(f.condition.hasUnconfirmedSave).toBe(false)
    expect(f.result.hasUnconfirmedSave).toBe(false)
    await expect(submitRuleDeletion(f.state)).rejects.toThrow()
    expect(requests).toBe(2)
    expect(f.http.saves).toHaveLength(3)
  })

  it('规则仍在且回执中断时保留原规则捕获，已确认的子项不重发', async () => {
    const f = await prepare()
    let requests = 0
    f.http.beforeSave = async () => {if (++requests === 2) throw new Error('派发后连接中断')}
    await submitRuleDeletion(f.state)
    expect(f.state.phase).toBe('verify')
    expect(f.http.saves).toHaveLength(2)
    await verifyRuleDeletion(f.state)
    expect(f.state.phase).toBe('verify')
    expect(f.rule.hasUnconfirmedSave).toBe(true)
    expect(f.condition.hasUnconfirmedSave).toBe(false)
    expect(f.result.hasUnconfirmedSave).toBe(false)
    await expect(submitRuleDeletion(f.state)).rejects.toThrow('当前不能提交规则删除')
    expect(f.http.records['Bil_Dimension_Rule']).toMatchObject([{rowid: 'R1'}])
    expect(requests).toBe(2)
    expect(f.http.saves.map(item => item.table)).toEqual(['Bil_Dimension_Rule_Condition', 'Bil_Dimension_Rule_Result'])
  })

  it('子项已删除而规则被拒绝时，放弃剩余本地修改并如实回读', async () => {
    const f = await prepare()
    f.http.beforeSave = async () => {f.http.rejectNextSave = true}
    await submitRuleDeletion(f.state)
    expect(f.state.phase).toBe('settle')
    expect(f.http.records['Bil_Dimension_Rule']).toHaveLength(1)
    expect(f.http.records['Bil_Dimension_Rule_Condition']).toHaveLength(0)
    expect(f.http.records['Bil_Dimension_Rule_Result']).toHaveLength(0)
    await settleRuleDeletion(f.state)
    expect(f.state.phase, f.state.message).toBe('done')
    expect(f.state.message).toContain('请核对规则 R1 的实际结果')
    expect(f.rule.rows).toHaveLength(1)
    expect(f.condition.rows).toHaveLength(0)
    expect(f.result.rows).toHaveLength(0)
    f.rule.updateEditingValue('R1','rule_name','下一次编辑')
    await expect(f.dataSet.saveChanges({views:[{tableName:f.rule.tableName,viewId:f.rule.viewId,ids:['R1']}]}))
      .resolves.toMatchObject({success:true})
  })

  it('子项批次部分生效时保留未知捕获，明确放弃后回读', async () => {
    const f = await prepare()
    f.http.failAfterWrite = true
    await submitRuleDeletion(f.state)
    f.http.records['Bil_Dimension_Rule_Condition'] = [{rowid: 'COND1', rule_id: 'R1', result_id: 'RESULT1',
      account_set_id: 'GLOBAL', sort_no: 1, field_code: 'kind', operator: 'equal', value_source: 'CONST', compare_value: 'x'}]
    await verifyRuleDeletion(f.state)
    expect(f.state.phase).toBe('verify')
    expect(f.state.message).toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(f.condition.hasUnconfirmedSave).toBe(true)
    expect(f.result.hasUnconfirmedSave).toBe(true)
    expect(f.http.saves).toHaveLength(2)
    await abandonRuleDeletion(f.state)
    expect(f.state.phase, f.state.message).toBe('done')
    expect(f.state.message).toContain('请核对规则 R1 的实际结果')
    expect(f.rule.rows).toHaveLength(1)
    expect(f.condition.rows).toHaveLength(1)
    expect(f.result.rows).toHaveLength(0)
    expect(f.http.saves).toHaveLength(2)
  })

  it('已有其他待处理修改时不接管或覆盖', async () => {
    const f = await createDimensionRuntime()
    runtimes.push(f.runtime)
    await seedDimensionRule(f)
    f.rule.updateEditingValue('R1', 'rule_name', '其他编辑')
    await expect(stageRuleDeletion({rule: f.rule, children: [f.condition, f.result], id: 'R1'})).rejects.toThrow('必须先保存或明确放弃')
    expect(f.rule.getEditingRow('R1')?.['rule_name']).toBe('其他编辑')
    expect(f.condition.rows).toHaveLength(1)
    expect(f.http.saves).toHaveLength(0)
  })

  it('删除已确认后回读失败时只重试回读，不重发删除', async () => {
    const f = await prepare()
    let requests = 0, fail = true
    f.http.beforeSave = async () => {
      requests++
      if (requests === 2) f.http.beforeDefinitionRead = async () => {if (fail) throw new Error('回读断连')}
    }
    await submitRuleDeletion(f.state)
    expect(f.state.phase).toBe('reload')
    expect(f.state.message).toContain('删除已提交，但回读失败')
    expect(f.http.saves).toHaveLength(3)
    fail = false
    await retryRuleDeletionReadback(f.state)
    expect(f.state.phase, f.state.message).toBe('done')
    expect(f.http.saves).toHaveLength(3)
  })
})

it.each(['child', 'rule', 'continued'] as const)('旧命令不能提交或清除同键重建的 %s 删除草稿', async mode => {
  const f = await prepare()
  if (mode === 'continued') {
    f.http.failAfterWrite = true
    await submitRuleDeletion(f.state)
    await verifyRuleDeletion(f.state)
    expect(f.state.phase).toBe('continue')
  }
  const [view, id] = mode === 'child' ? [f.condition, 'COND1'] as const : [f.rule, 'R1'] as const
  const count = f.http.saves.length
  const previous = view.dirtyTracking.getPendingDeleteSnapshot(id)
  view.discardPendingChanges([id])
  expect(await view.removeRow(id)).toBe(true)
  const next = view.dirtyTracking.getPendingDeleteSnapshot(id)
  expect(next).toBeDefined()
  expect(next).not.toBe(previous)
  await expect(submitRuleDeletion(f.state)).rejects.toThrow(/删除草稿已变化/)
  await expect(settleRuleDeletion(f.state)).rejects.toThrow(/删除草稿已变化/)
  expect(view.dirtyTracking.getPendingDeleteSnapshot(id)).toBe(next)
  expect(f.http.saves).toHaveLength(count)
  expect(f.http.records['Bil_Dimension_Rule']).toHaveLength(1)
})

it.each(['missing', 'wrong-account', 'incomplete'] as const)('规则删除不能使用不完整或错属的子项 %s', async mode => {
  const f = await createDimensionRuntime()
  runtimes.push(f.runtime)
  await seedDimensionRule(f)
  if (mode === 'wrong-account') {
    f.http.records['Bil_Dimension_Rule_Result']![0]!['account_set_id'] = 'OTHER'
    await f.result.refresh()
  }
  if (mode === 'incomplete') vi.spyOn(f.condition, 'isCompleteResult').mockReturnValue(false)
  const children = mode === 'missing' ? [f.condition] : [f.condition, f.result]
  await expect(stageRuleDeletion({rule: f.rule, children, id: 'R1'})).rejects.toThrow(/子项/)
  for (const view of [f.rule, f.condition, f.result]) expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
  expect(f.http.saves).toHaveLength(0)
})

it('子项回读未读全时不能确认删除，恢复只重读原键', async () => {
  const f = await prepare()
  const complete = vi.spyOn(f.result, 'isCompleteResult').mockReturnValue(false)
  await submitRuleDeletion(f.state)
  expect(f.state.phase).toBe('reload')
  expect(f.http.saves).toHaveLength(3)
  complete.mockRestore()
  const probe = vi.spyOn(f.rule, 'createQueryView')
  await retryRuleDeletionReadback(f.state)
  expect(probe).toHaveBeenCalled()
  expect(f.state.phase).toBe('done')
  expect(f.http.saves).toHaveLength(3)
})

it.each(['condition', 'result'] as const)('额外筛选不能代表规则全部子项 %s', async source => {
  const f = await createDimensionRuntime()
  runtimes.push(f.runtime)
  await seedDimensionRule(f)
  const view = f[source]
  view.filterExpression = {logic: 'and', filters: [view.filterExpression!, {field: 'rowid', operator: 'eq', value: 'OTHER'}]}
  await view.refresh()
  expect(view.isCompleteResult(0)).toBe(true)
  await expect(stageRuleDeletion({rule: f.rule, children: [f.condition, f.result], id: 'R1'})).rejects.toThrow(/子项/)
  for (const target of [f.rule, f.condition, f.result]) expect(target.dirtyTracking.hasPendingChanges()).toBe(false)
  expect(f.http.saves).toHaveLength(0)
})

it('原空子项改为有记录后旧删除不能继续派发', async () => {
  const f = await createDimensionRuntime()
  runtimes.push(f.runtime)
  await seedDimensionRule(f)
  const table = 'Bil_Dimension_Rule_Condition'
  const original = f.http.records[table]!
  f.http.records[table] = []
  await f.condition.refresh()
  const state = await stageRuleDeletion({rule: f.rule, children: [f.condition, f.result], id: 'R1'})
  f.http.records[table] = original
  await f.condition.refresh()
  expect(f.condition.isCompleteResult(1)).toBe(true)
  await submitRuleDeletion(state)
  expect(f.http.saves).toHaveLength(0)
  expect(state.phase).toBe('settle')
  await settleRuleDeletion(state)
  expect(f.condition.rows).toMatchObject([{rowid: 'COND1'}])
  expect(f.rule.rows).toMatchObject([{rowid: 'R1'}])
})

it('删除后额外筛选不能证明子项已清空，恢复只读', async () => {
  const f = await prepare()
  const original = f.condition.filterExpression
  f.http.beforeSave = async () => {
    if (f.http.saves.length === 2) f.condition.filterExpression = {field: 'rowid', operator: 'eq', value: 'OTHER'}
  }
  await submitRuleDeletion(f.state)
  expect(f.http.saves).toHaveLength(3)
  expect(f.state.phase).toBe('reload')
  f.condition.filterExpression = original
  await retryRuleDeletionReadback(f.state)
  expect(f.state.phase).toBe('done')
  expect(f.http.saves).toHaveLength(3)
})

it('子项核验后出现新条件，续办不得删除规则或重发已确认子项', async () => {
  const f = await prepare()
  const table = 'Bil_Dimension_Rule_Condition'
  const added = {...f.http.records[table]![0], rowid: 'COND2'}
  f.http.failAfterWrite = true
  await submitRuleDeletion(f.state)
  await verifyRuleDeletion(f.state)
  expect(f.state.phase).toBe('continue')
  f.http.records[table] = [added]
  await submitRuleDeletion(f.state)
  expect(f.http.saves).toHaveLength(2)
  expect(f.state.message).toContain('规则子项未能回读为空')
  expect(f.state.phase).toBe('settle')
  await settleRuleDeletion(f.state)
  expect(f.condition.rows).toMatchObject([{rowid: 'COND2'}])
  expect(f.rule.rows).toMatchObject([{rowid: 'R1'}])
})

it('续办时原空条件也要重新核实，不能删除后来已有条件的规则', async () => {
  const f = await createDimensionRuntime()
  runtimes.push(f.runtime)
  await seedDimensionRule(f)
  const table = 'Bil_Dimension_Rule_Condition'
  const original = f.http.records[table]!
  f.http.records[table] = []
  await f.condition.refresh()
  const state = await stageRuleDeletion({rule: f.rule, children: [f.condition, f.result], id: 'R1'})
  f.http.failAfterWrite = true
  await submitRuleDeletion(state)
  await verifyRuleDeletion(state)
  expect(state.phase).toBe('continue')
  f.http.records[table] = original
  await submitRuleDeletion(state)
  expect(f.http.saves.map(item => item.table)).toEqual(['Bil_Dimension_Rule_Result'])
  expect(state.phase).toBe('settle')
  expect(f.http.records['Bil_Dimension_Rule']).toHaveLength(1)
})
