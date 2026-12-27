import {expect, it, vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {DimensionValidity, DimensionDefinitionVersion, DimensionRuleDefinitions, verifyDimensionReferences} from '../index'

const start = '2024-02-29T08:00:00+08:00'
const end = '2024-02-29T00:00:01Z'
const period = {effective_from: start, effective_to: end}

it('compares the captured version and both instants independently of current usability', () => {
  const row = {...period, version_no: '7'}
  const prior = DimensionDefinitionVersion.read(row, '原目录')
  prior.assertUnchanged({...row, version_no: 7, effective_from: '2024-02-29T00:00:00Z'}, '原目录')
  row.version_no = '8'
  expect(() => prior.assertUnchanged(row, '原目录')).toThrow('原目录定义版本已变化')
  expect(() => prior.assertUnchanged({...period, version_no: 7, effective_to: null}, '原目录')).toThrow('有效期')
  expect(() => prior.assertUnchanged({...period, version_no: 7, effective_from: null}, '原目录')).toThrow('有效期')
})

it('rejects missing, malformed and reversed version metadata', () => {
  for (const value of [undefined, null, 0, true, -2, '1.5', Number.MAX_SAFE_INTEGER + 1]) {
    expect(() => DimensionDefinitionVersion.read({...period, version_no: value}, '原目录')).toThrow('定义版本')
  }
  expect(() => DimensionDefinitionVersion.read({version_no: 7, effective_from: start}, '原目录')).toThrow('有效期')
  expect(() => DimensionDefinitionVersion.read({version_no: 7, effective_from: end, effective_to: start}, '原目录')).toThrow('有效期')
})

it.each(['0x10', '2.0000000000000001', '7e0', '9007199254740991.1'])('rejects version text %s before coercion can change its value', value => {
  expect(() => DimensionDefinitionVersion.read({...period, version_no: value}, '原目录')).toThrow('定义版本')
})

it('includes both instants and compares the same instant across offsets', () => {
  const span = DimensionValidity.read(period)!
  expect(span.contains(Date.parse(start))).toBe(true)
  expect(span.contains(Date.parse(end))).toBe(true)
  expect(span.contains(Date.parse(start) - 1)).toBe(false)
  expect(span.contains(Date.parse(end) + 1)).toBe(false)
  expect(span.matches(DimensionValidity.read({...period, effective_from:'2024-02-29T00:00:00Z'})!)).toBe(true)
  expect(span.matches(DimensionValidity.read({...period, effective_from:null})!)).toBe(false)
})

it('accepts explicit empty bounds and scheduled drafts, never an absent query field', () => {
  expect(DimensionValidity.read({effective_from:'', effective_to:null})?.contains(0)).toBe(true)
  expect(DimensionValidity.read({effective_from:null})).toBeUndefined()
  expect(DimensionValidity.read({effective_to:null})).toBeUndefined()
  expect(() => DimensionValidity.validateDraft({}, true)).not.toThrow()
  expect(() => DimensionValidity.validateDraft({}, false)).toThrow('有效期')
  expect(() => DimensionValidity.validateDraft({effective_from:'2999-01-01 12:30:00'}, true)).not.toThrow()
  expect(() => DimensionValidity.validateDraft({effective_from:end, effective_to:start}, false)).toThrow('有效期')
})

it.each(['2023-02-29','2024-04-31','2024-04-10T24:00:00Z','not a date',' ',true,0,{},[]])(
  'rejects invalid dates and non-text bounds %j', value => {
    expect(DimensionValidity.read({...period, effective_from:value})).toBeUndefined()
    expect(DimensionValidity.read({...period, effective_to:value})).toBeUndefined()
  })

async function fixture() {
  const modelName = 'Bil_Dimension_Definition'
  const data = DataSet.fromJson({scenarioId:'dimensions', tables:{[modelName]:{
    modelBinding:{modelName, modelId:'dimension'}, views:{default:{autoLoad:false}, check:{autoLoad:false}},
    columns:['id','definition_code','status','version_no','effective_from','effective_to'].map(name => ({name,type:'string',isPrimaryKey:name==='id'})),
  }}})
  const candidates = data.getView(modelName,'default')!
  const verification = data.getView(modelName,'check')!
  const row = {id:'D',definition_code:'cost',status:'1',version_no:'3',effective_from:'2020-01-01',effective_to:'2999-01-01'}
  for (const view of [candidates,verification]) view.bindQueryExecutor({executeQuery:async () => ({
    rows:[{...row}],total:1,countReported:true,resultPrimaryKey:'id',rowKey:item=>item['id'],assertIdentity:()=>undefined,
    readFieldAccess:()=>'visible',fieldAccess:()=>({read:'visible',write:'denied',component:'readonly',required:false,writeMode:'readonly'}),
    addActionState:()=>'hidden',editActionState:()=>'hidden',deleteActionState:()=>'hidden',
    createChildActionState:()=>'hidden',viewActionState:()=>'enabled',
  })})
  await candidates.refresh()
  const request = {candidates,verification,selections:[{line:2,id:'D',code:'cost'}],
    readFlag:(value:unknown) => value === '1' ? 1 as const : undefined, assertCurrent:()=>undefined}
  return {request,row,data}
}

it('isolates the original selection from rechecks and invalidates it after a refresh', async () => {
  const {data,request,row} = await fixture()
  try {
    const check = await verifyDimensionReferences(request)
    const original = request.candidates.rows[0]
    row.effective_from = '2021-01-01'
    await expect(verifyDimensionReferences(request)).rejects.toThrow('第 2 行目标维度有效期')
    expect(request.candidates.rows[0]).toBe(original)
    await request.candidates.refresh()
    expect(check.assertCurrent).toThrow('候选已变化')
    await expect(check.readback()).rejects.toThrow('有效期')
    row.effective_from='2020-01-01'
    await expect(check.readback()).resolves.toBeUndefined()
    row.version_no='4'
    await expect(check.readback()).rejects.toThrow('定义版本已变化')
    row.version_no='3'
    row.status='0'
    await expect(check.readback()).rejects.toThrow('停用')
    await expect(verifyDimensionReferences({...request,verification:request.candidates})).rejects.toThrow('独立核验视图')
  } finally {data.destroy()}
})

it('requires the same table in the same runtime, even with the same model ID and version', async () => {
  const first = await fixture(), second = await fixture()
  try {
    await expect(verifyDimensionReferences({...first.request,verification:second.request.verification})).rejects.toThrow('同一正式模型')
  } finally {
    first.data.destroy()
    second.data.destroy()
  }
})

it('checks only the current fixed codes, leaving the original directory and its selection alone', async () => {
  const {data, request, row} = await fixture()
  try {
    const codes = [{line:2, code:'cost'}, {line:4, code:'cost'}]
    const original = request.candidates.rows[0]
    const prior = await DimensionRuleDefinitions.resolve({...request,codes})
    const fresh = await DimensionRuleDefinitions.resolve({...request,codes})
    fresh.assertUnchanged(prior)
    expect(request.candidates.rows[0]).toBe(original)
    row.version_no = '4'
    const newer = await DimensionRuleDefinitions.resolve({...request,codes})
    expect(() => newer.assertUnchanged(prior)).toThrow('版本')
    row.version_no = '3'
    row.id = 'D2'
    const changed = await DimensionRuleDefinitions.resolve({...request,codes})
    expect(() => changed.assertUnchanged(prior)).toThrow('固定维度')
    const empty = await DimensionRuleDefinitions.resolve({...request,codes:[]})
    expect(() => empty.assertUnchanged(prior)).toThrow('范围')
  } finally {data.destroy()}
})

it('does not transfer a rule check to another runtime with an identical definition', async () => {
  const first = await fixture(), second = await fixture()
  try {
    const codes = [{line:1, code:'cost'}]
    const before = await DimensionRuleDefinitions.resolve({...first.request,codes})
    const after = await DimensionRuleDefinitions.resolve({...second.request,codes})
    expect(() => after.assertUnchanged(before)).toThrow('范围')
  } finally {first.data.destroy(); second.data.destroy()}
})

it('rejects unexpected, unreadable or expired definitions and a stale editor after the query', async () => {
  const {data, request, row} = await fixture()
  try {
    const input = {...request, codes:[{line:3, code:'cost'}]}
    await expect(DimensionRuleDefinitions.resolve({...input,codes:[{line:1,code:' cost'}]})).rejects.toThrow('编码无效')
    await expect(DimensionRuleDefinitions.resolve({...input,codes:[{line:1,code:'other'}]})).rejects.toThrow('未指定')
    let checked = false
    await expect(DimensionRuleDefinitions.resolve({...input,assertCurrent:() => {
      if (checked) throw Error('编辑器已释放')
      checked = true
    }})).rejects.toThrow('编辑器已释放')
    row.status = '?'
    await expect(DimensionRuleDefinitions.resolve(input)).rejects.toThrow('结果 3 固定维度定义状态')
    row.status = '1'
    row.effective_to = '2020-01-01'
    await expect(DimensionRuleDefinitions.resolve(input)).rejects.toThrow('没有可用定义')
  } finally {data.destroy()}
})

it('rechecks the inclusive end of the selected definition after a later query', async () => {
  const {request, row, data} = await fixture()
  const now = vi.spyOn(Date, 'now')
  try {
    now.mockReturnValue(Date.parse(end))
    row.effective_to = end
    const checked = await DimensionRuleDefinitions.resolve({...request, codes: [{line: 1, code: 'cost'}]})
    checked.assertEffective()
    now.mockReturnValue(Date.parse(end) + 1)
    expect(() => checked.assertEffective()).toThrow('有效期')
  } finally {now.mockRestore(); data.destroy()}
})
