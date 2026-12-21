import {expect,it} from 'vitest'
import {PdfInspectionTaskEvidence,validatePdfRuleConfig,validateSingleExportLayout} from '../index'

it('requires a scalar id of an earlier rule, never a coerced array',()=>{
  const rule={type:'DB_EXISTS',database:{}}
  const text=(ruleId:unknown)=>JSON.stringify({version:'1.0',rules:[{...rule,id:'A',source:{}},{...rule,id:'B',source:{ruleId}}]})
  expect(()=>validatePdfRuleConfig(text('A'))).not.toThrow()
  for(const id of [['A'],'B','absent'])expect(()=>validatePdfRuleConfig(text(id))).toThrow(/ruleId/)
})

it('does not replace a broken spreadsheet layout with a blank layout',()=>{
  expect(()=>validateSingleExportLayout('{')).toThrow()
})

it('rejects both directions of a conflicting task pair without reserving either unused key',()=>{
  const evidence=new PdfInspectionTaskEvidence()
  evidence.confirm('FIRST','JOB')
  expect(()=>evidence.confirm('NEXT','JOB')).toThrow()
  expect(()=>evidence.confirm('FIRST','NEW')).toThrow()
  evidence.confirm('NEXT','NEW')
  expect(()=>evidence.confirm('FIRST','JOB')).not.toThrow()
  expect(()=>new PdfInspectionTaskEvidence().confirm('NEXT','JOB')).not.toThrow()
})

it('does not bind an invalid file result and accepts progress in any file order for the original job',()=>{
  const evidence=new PdfInspectionTaskEvidence()
  const input={requestId:'REQ',configId:'RULE',files:[{fileId:'F'},{fileId:'G'}]}
  const original={input,hasArchive:false}
  const partial={requestId:'REQ',inspectJobId:'JOB',status:'RUNNING',files:[{fileId:'G'}]}
  expect(()=>evidence.checkResult({...partial,inspectJobId:'BAD',status:'COMPLETED'},original)).toThrow()
  expect(evidence.checkResult(partial,original)).toContain('剩余 1 项')
  const result={...partial,status:'COMPLETED',files:[{fileId:'G'},{fileId:'F'}]}
  expect(()=>evidence.checkResult({...result,inspectJobId:'OTHER'},original)).toThrow()
  expect(evidence.checkResult(result,original)).toContain('剩余 0 项')
})
