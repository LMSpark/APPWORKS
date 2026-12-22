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

it('identifies outstanding original files without claiming that they failed or must be resubmitted',()=>{
  const evidence = new PdfInspectionTaskEvidence()
  const original = {input:{requestId:'REQ',configId:'R',files:[{fileId:'A'},{fileId:'B'},{fileId:'C'}]},hasArchive:false}
  const row = {requestId:'REQ',inspectJobId:'JOB',status:'RUNNING',total:3,finished:1,files:[{fileId:'B'}]}
  const summary = evidence.checkResult(row, original)
  expect(summary).toContain('尚无明细：第 1 件（A）、第 3 件（C）')
  expect(evidence.checkResult({...row,finished:2,files:[{fileId:'C'},{fileId:'B'}]},original)).not.toContain('（C）')
  expect(evidence.checkResult(row,{...original,hasArchive:true})).not.toContain('第 1 件')
})

it('keeps the first known rule on recovery and does not reserve an inconsistent batch',()=>{
  const evidence = new PdfInspectionTaskEvidence()
  const original = {input:{requestId:'REQ',configId:'R',files:[{fileId:'A'}]},hasArchive:false}
  const row = {requestId:'REQ',inspectJobId:'JOB',status:'RUNNING',files:[]}
  expect(()=>evidence.checkResult({...row,inspectJobId:'BAD',progress:{total:2,finished:0}},original)).toThrow(/总数/)
  evidence.checkResult({...row,configId:'R'})
  evidence.checkResult(row)
  expect(()=>evidence.checkResult({...row,configId:'OTHER'})).toThrow(/规则/)
  expect(evidence.checkResult({...row,configId:'R'})).toContain('未保留')
  expect(()=>new PdfInspectionTaskEvidence().checkResult({...row,configId:'OTHER'})).not.toThrow()
})
