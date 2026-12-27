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
    templateDigest: '11'.repeat(32),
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
  expect(await original.compare({...input(), templateDigest:'22'.repeat(32)})).toEqual(['模板内容'])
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
    {templateDigest:''}, {templateDigest:'/template.xls'}, {templateDigest:'AA'.repeat(32)},
  ]) await expect(original.compare({...input(),...change})).rejects.toThrow()
})

it('核原方案、工作簿、参数及二级值后才交派发，不把缺失外部值补成可执行命令',async()=>{
  const runtime = {params:'{"n":1}', values:'{"dict":{"enabled":1}}'}
  const source = {...input(),runtime,projectId:'app'}
  const original = await ExcelImportInput.capture(source)
  const same=await ExcelImportInput.capture(source)
  expect(await original.digest()).toBe(await same.digest())
  const changed=await ExcelImportInput.capture({...source,templateDigest:'33'.repeat(32)})
  expect(await original.digest()).not.toBe(await changed.digest())
  expect(await original.prepareImport(source)).toEqual({encodingId:'E1',file:source.file,...runtime})
  for (const patch of [{params:'{}'},{values:'{}'},{params:'[]'},{values:'{"a":2}'}]) {
    await expect(original.prepareImport({...source,runtime:{...runtime,...patch}})).rejects.toThrow()
  }
  await expect(original.prepareImport({...source,file:new File(['two'],'订单.xlsx')})).rejects.toThrow('工作簿')
  await expect(original.prepareImport({...source,templateDigest:'33'.repeat(32)})).rejects.toThrow('模板内容')
})

it('原方案虽未变更，明细节点或本次应用不一致仍拒绝正式导入',async()=>{
  const source={...input(),runtime:{params:'{}',values:'{}'},projectId:'app'}
  source.nodes[1]!.relatedappid='other'
  const original=await ExcelImportInput.capture(source)
  await expect(original.prepareImport(source)).rejects.toThrow('当前导入应用')
  await expect(original.prepareImport({...source,projectId:'other'})).rejects.toThrow('当前导入应用')
})

it('freezes only formal mapped fields and active transforms into the original sheet tree',async()=>{
  const base=input()
  const nodes=base.nodes.map(row=>({...row,sheet:0,sheetName:'订单',titleIndex:1,dataIndex:2,filters:'{"field":"key"}',sorted:'[]',
    sheet_layout_json:'',exportType:null,parentField:null,foreignKeyField:null,dbName:'private'}))
  const fields=base.fields.map(row=>({...row,index:'ab',title:'编码',type:1,isReadOnly:0,isDict:0,
    refTable:null,textField:null,valueField:null,filterField:null,filterValue:null,DesenID:null}))
  const rules=[...base.rules,{...base.rules[0],id:'R2',enabled:1,rule_type:'TRIM',rule_name:'整理',phase:'IMPORT',
    source_field:'code',target_field:'code',condition_json:'',sort_order:1,on_error:'FAIL_ROW'}]
  const source={...base,projectId:'app',nodes,fields,rules,runtime:{kind:'snapshot'} as const}
  const original=await ExcelImportInput.capture(source)
  const prepared=await original.prepareImport(source)
  if (prepared.kind!=='snapshot') throw Error('缺少配置')
  expect(prepared.sheetConfigs).not.toContain('private')
  expect(JSON.parse(prepared.sheetConfigs)).toMatchObject([{rowid:'A',filters:{field:'key'},fields:[{index:'AB'}],
    transformRules:[],childTables:[{rowid:'B',fields:[{name:'amount'}],transformRules:[{id:'R2'}]}]}])
  await expect(original.prepareImport({...source,runtime:{params:'{}',values:'{}'}})).rejects.toThrow('导入输入已变化')
  fields[0]!.index='00'
  await expect(original.prepareImport(source)).rejects.toThrow('列标')
  fields[0]!.index='A'
  await expect(original.prepareImport(source)).rejects.toThrow('字段映射')
})

it('only pairs an import target with a physical table and application from the captured scheme',async()=>{
  const source=input()
  source.nodes[1]!.table='db@lines'
  const baseline=await ExcelImportInput.capture(source)
  const origin={projectId:'app',db:'db',table:'lines'}
  source.nodes[1]!.table='db@later'
  expect(()=>baseline.assertTarget(origin)).not.toThrow()
  for (const changed of [{projectId:'foreign'},{db:'other'},{table:'later'},{table:'lines '}]) {
    expect(()=>baseline.assertTarget({...origin,...changed})).toThrow()
  }
})
