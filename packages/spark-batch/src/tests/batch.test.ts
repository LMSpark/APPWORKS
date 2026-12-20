import {expect,it} from 'vitest'
import {validatePdfRuleConfig,validateSingleExportLayout} from '../index'

it('requires a scalar id of an earlier rule, never a coerced array',()=>{
  const rule={type:'DB_EXISTS',database:{}}
  const text=(ruleId:unknown)=>JSON.stringify({version:'1.0',rules:[{...rule,id:'A',source:{}},{...rule,id:'B',source:{ruleId}}]})
  expect(()=>validatePdfRuleConfig(text('A'))).not.toThrow()
  for(const id of [['A'],'B','absent'])expect(()=>validatePdfRuleConfig(text(id))).toThrow(/ruleId/)
})

it('does not replace a broken spreadsheet layout with a blank layout',()=>{
  expect(()=>validateSingleExportLayout('{')).toThrow()
})
