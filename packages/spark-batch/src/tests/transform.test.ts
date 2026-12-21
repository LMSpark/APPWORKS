import {expect,it} from 'vitest'
import {assertExcelTransformReferenceTransition,isExcelTransformRuleActive,projectExcelExportFields,selectExcelTransformInputs} from '../index'

it('does not silently skip a changed active rule with an unknown direction',()=>{
  const row={id:'R',rule_type:'TRIM',enabled:1,sort_order:1,source_field:'a',target_field:'b',on_error:null,config_json:'{"executionScope":"OUT"}'}
  expect(()=>assertExcelTransformReferenceTransition({
    before:[],after:[row],fields:{IMPORT:['a'],EXPORT:[]},changed:()=>true,allowRowShapes:true,
  })).toThrow('executionScope')
})

it('only isolates an unknown direction on the same untouched record, regardless of order',()=>{
  const old={id:'L',enabled:1,config_json:'{"executionScope":"OUT"}'}
  const valid={id:'V',enabled:null,config_json:'{"executionScope":"BOTH"}'}
  expect([undefined,{},old,valid,{enabled:0},{enabled:'1'}].map(isExcelTransformRuleActive)).toEqual([false,false,true,true,false,false])
  for(const after of [[old,valid],[valid,old]]){
    expect(selectExcelTransformInputs([old],after)).toEqual({needsImport:true,exportRules:[valid]})
    expect(()=>selectExcelTransformInputs([old],after.map(row=>({...row})))).toThrow('executionScope')
  }
  expect(selectExcelTransformInputs([old],[old])).toEqual({needsImport:false,exportRules:[]})
  const duplicate={...old,config_json:'{"executionScope":"EXPORT","executionScope":"IMPORT"}'}
  expect(()=>selectExcelTransformInputs([duplicate],[duplicate])).toThrow('config_json')
})

it('requires a physical input at a tied order regardless of row order',()=>{
  const rule=(source:string,target:string,order:number)=>({
    enabled:1,rule_type:'UNPIVOT',sort_order:order,
    config_json:JSON.stringify({executionScope:'BOTH',columns:[{sourceField:source,key:0}],keyTargetField:target,valueTargetField:`${target}Value`}),
  })
  const producer=rule('a','b',10),consumer=rule('b','c',10)
  for(const rows of [[producer,consumer],[consumer,producer]]){
    expect(projectExcelExportFields(rows,['b','c'])).toEqual(new Set(['a','b']))
  }
  expect(projectExcelExportFields([rule('b','c',11),producer],['b','c'])).toEqual(new Set(['a']))
})
