import {expect, it} from 'vitest'
import {ExcelImportInput} from '../index'

function input() {
  return {
    file: new File(['one'], '订单.xlsx'),
    schemeId: 'E1',
    scheme: {rowid:'E1', templatePath:'/template.xls', transform_enabled:1},
    nodes: [
      {rowid:'A', schemeid:'E1', pid:'E1', table:'订单', relatedappid:'app'},
      {rowid:'B', schemeid:'E1', pid:'A', table:'明细', relatedappid:'app'},
    ],
    fields: [{rowid:'F1',configid:'A',name:'code'}, {rowid:'F2',configid:'B',name:'amount'}],
    rules: [{id:'R1',scheme_id:'E1',config_id:'B',enabled:0,config_json:'{}'}],
  }
}

it('compares exact workbook bytes and stable keys, independent of query order', async () => {
  const source = input()
  const original = await ExcelImportInput.capture(source)
  source.fields.reverse()
  source.nodes.reverse()
  expect(await original.compare(source)).toEqual([])
  source.file = new File(['two'], '订单.xlsx')
  expect(await original.compare(source)).toEqual(['工作簿'])
  source.file = new File(['one'], '订单.xlsx')
  source.nodes[0]!.table = '明细新版'
  source.fields[0]!.name = 'price'
  source.rules[0]!.enabled = 1
  source.scheme.templatePath = '/replaced.xlsx'
  source.scheme.transform_enabled = 0
  expect(await original.compare(source)).toEqual(['方案','模板引用','配置节点','字段映射','转换规则'])
  expect(await original.compare(input())).toEqual([])
  expect(JSON.stringify(original)).not.toContain('price')
})

it('rejects incomplete or misattributed input and unsupported files', async () => {
  const original = await ExcelImportInput.capture(input())
  for (const change of [
    {file:new File([], '空表.xls')}, {file:new File(['x'], '表.csv')}, {nodes:[]},
    {schemeId:'E2'}, {nodes:input().nodes.slice(1)}, {fields:input().fields.slice(1)},
    {nodes:input().nodes.map(row=>({...row,pid:'B'}))},
    {nodes:input().nodes.map(row=>({...row,schemeid:'E2'}))},
    {nodes:input().nodes.map(row=>({...row,table:''}))},
    {fields:input().fields.map(row=>({...row,rowid:'F1'}))},
    {fields:input().fields.map(row=>({...row,configid:'orphan'}))},
    {rules:input().rules.map(row=>({...row,scheme_id:'E2'}))},
    {rules:input().rules.map(row=>({...row,config_id:'orphan'}))},
  ]) await expect(original.compare({...input(),...change})).rejects.toThrow()
})
