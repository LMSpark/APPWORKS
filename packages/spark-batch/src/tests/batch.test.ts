import {expect,it} from 'vitest'
import {prepareExcelBatch,prepareExcelTarget,prepareInspectionReview,describeExcelImport,verifyExcelImportRecords,readExcelTargetPage,prepareExcelRuleTrial,createSingleExportLayout,readSingleExportLayout,readExcelLayoutPreview,PdfInspectionRecoveryJournal,PdfInspectionTaskEvidence,validatePdfRuleConfig,validateSingleExportLayout} from '../index'

it('requires a scalar id of an earlier rule, never a coerced array',()=>{
  const rule={type:'DB_EXISTS',database:{}}
  const text=(ruleId:unknown)=>JSON.stringify({version:'1.0',rules:[{...rule,id:'A',source:{}},{...rule,id:'B',source:{ruleId}}]})
  expect(()=>validatePdfRuleConfig(text('A'))).not.toThrow()
  for(const id of [['A'],'B','absent'])expect(()=>validatePdfRuleConfig(text(id))).toThrow(/ruleId/)
})

it('does not replace a broken spreadsheet layout with a blank layout',()=>{
  expect(()=>validateSingleExportLayout('{')).toThrow()
})

it('按原请求结清时不读取或覆盖同域的损坏定位',()=>{
  const values=new Map<string,string>()
  const storage={
    get length(){return values.size},
    key:(i:number)=>[...values.keys()][i]??null,
    getItem:(key:string)=>values.get(key)??null,
    setItem:(key:string,value:string)=>{values.set(key,value)},
    removeItem:(key:string)=>{values.delete(key)},
  }
  const journal=new PdfInspectionRecoveryJournal({storage,
    owner:{enterpriseId:'T',enterpriseShortName:'tenant',actorId:'U',applicationId:'APP',scenarioId:'PDF'},
    resolveUrl:id=>`/pdf?pdfInspectionRequestId=${id}`})
  const first=journal.begin('REQ_A')
  journal.begin('REQ_B')
  const damaged=storage.key(1)
  if(!damaged)throw Error('缺少第二条定位')
  storage.setItem(damaged,'{')
  expect(journal.findPending('REQ_A')).toEqual(first)
  journal.settle(first)
  expect(journal.findPending('REQ_A')).toBeUndefined()
  expect(()=>journal.findPending('REQ_B')).toThrow()
  expect(()=>journal.pending()).toThrow()
  expect(storage.getItem(damaged)).toBe('{')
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
    expect(()=>evidence.checkResult({...partial,inspectJobId:'BAD',finished:0},original)).toThrow(/进度/)
    expect(()=>evidence.checkResult({...partial,inspectJobId:'BAD',files:[null]})).toThrow(/明细/)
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

it('separates parsed rows, zero-based v3 scan positions and partial grid without exposing the workbook', () => {
  const cell = {row:4,col:0,role:'list',field:'code',raw:'private'}
  const value = {sourceRowCount:10,gridRowCount:8,truncated:true,sections:[{}],messages:['layout.version=3','跳过区'],
    highlights:[cell,{...cell,col:2},{...cell,row:6}],tableLists:{detail:[{code:'private'}]}}
  const result = readExcelLayoutPreview(value, 0)
  expect(result.warning).toBe(true)
  expect(result.summary).toContain('已截断')
  expect(result.summary).toContain('5、7，解析明细 1 条')
  expect(result.summary).not.toContain('private')
  for (const change of [{sheetIndex:1},{truncated:false},{messages:[]},{highlights:[{...cell,row:-1}]},{tableLists:null}]) {
    expect(() => readExcelLayoutPreview({...value,...change}, 0)).toThrow()
  }
})

it('uses only enabled import rules on this node and reconciles errors by parsed ordinal, not sheet row', () => {
  const layout = createSingleExportLayout('db@parent','db@child')
  layout['enabled'] = true
  const text = JSON.stringify(layout)
  const detail = String(readSingleExportLayout(text)?.detailTable['id'])
  const rule = {scheme_id:'S', config_id:'N', id:'R1', enabled:1, sort_order:1, config_json:'{}', description:'private'}
  const input = {scheme:{rowid:'S',transform_enabled:1}, node:'N', sheet:0, rules:[rule]}
  const select = prepareExcelRuleTrial({...input, rules:[
    {...rule, id:'R2', sort_order:2, config_json:'{"executionScope":"BOTH"}'},
    {...rule,id:'export',config_json:'{"executionScope":"EXPORT"}'}, {...rule,enabled:0},
    {...rule,config_id:'other'},rule,
  ]},text)
  const parsed = {truncated:false,tableLists:{[detail]:[{a:'private'}]}}
  const trial = select(parsed)
  expect(trial.data.rules.map(r => r.id)).toEqual(['R1','R2'])
  expect(trial.data.rules[0]).not.toHaveProperty('description')
  const result = {sourceRowCount:1,outputRowCount:2,rows:[{},{}],errors:[{sourceRow:1,ruleId:'R2',message:'private'}]}
  expect(trial.summarize(result).summary).toContain('明细 #1 / 规则 R2')
  expect(trial.summarize(result).summary).not.toContain('private')
  expect(trial.summarize({...result,errors:[]})).toMatchObject({warning:false})
  for (const diff of [{sourceRowCount:2},{outputRowCount:3},{errors:[{sourceRow:2,ruleId:'R2'}]},{errors:[{sourceRow:1,ruleId:'export'}]}]) {
    expect(() => trial.summarize({...result,...diff})).toThrow()
  }
  for (const diff of [{truncated:true},{tableLists:{other:[{}]}},{tableLists:{[detail]:Array(2001).fill({})}}]) {
    expect(() => select({...parsed,...diff})).toThrow()
  }
  expect(() => prepareExcelRuleTrial({...input,rules:[rule,{...rule,id:'R2'}]},text)).toThrow('顺序')
  expect(() => prepareExcelRuleTrial({...input,scheme:{rowid:'S',transform_enabled:0}},text)).toThrow('启用')
})

it('checks mixed archive members, separates failed execution and rule verdicts, and locates evidence without raw values', () => {
  const tasks = new PdfInspectionTaskEvidence()
  const original = {input:{requestId:'REQ',configId:'R',files:[{fileId:'ZIP'},{fileId:'PDF'}]},hasArchive:true,archiveIds:['ZIP']}
  const entry = {fileId:'entry1',sourceFileId:'ZIP',entryName:'same.pdf',executionStatus:'COMPLETED',conclusion:'FAIL',
    rules:[{ruleId:'price',status:'FAIL',actualRaw:'private',evidence:{page:3}}]}
  const other = {...entry,fileId:'entry2',executionStatus:'FAILED',conclusion:'ERROR',rules:[]}
  const normal = {fileId:'PDF',sourceFileId:'PDF',executionStatus:'COMPLETED',conclusion:'PASS'}
  const row = {requestId:'REQ',inspectJobId:'JOB',status:'COMPLETED',files:[entry,normal,other],total:3,finished:3}
  const message = tasks.checkResult(row,original)
  expect(message).toContain('第 1 件 ZIP 已对应 2 项、第 2 件 PDF 已对应 1 项')
  expect(message).toContain('通过 1，不通过 1，待复核 0，核验异常 0，执行失败 1')
  expect(message).toContain('结果 #1，规则 price，第 3 页，原件 #1（ZIP），ZIP 成员 same.pdf（entry1）')
  expect(tasks.checkResult(row)).toContain('原件待核')
  expect(message).not.toContain('private')
  for (const change of [{sourceFileId:'other'},{sourceFileId:'PDF'},{fileId:'PDF'},{fileId:'entry2'},{entryName:''}]) {
    expect(() => tasks.checkResult({...row,files:[{...entry,...change},normal,other]},original)).toThrow()
  }
    expect(tasks.checkResult({...row,files:[normal,other,entry]},original)).toContain('第 3 页')
    for(const changed of [{sourceFileName:'new.zip'},{reasonCode:'ERR'},{rules:[{ruleId:'price',status:'FAIL',evidence:{page:3,region:{x:1,y:2,width:30,height:40}}}]},{fileId:'entry3'},{conclusion:'PASS'},{rules:[{ruleId:'price',status:'FAIL',evidence:{page:4}}]}]){
      expect(()=>tasks.checkResult({...row,files:[{...entry,...changed},normal,other]},original)).toThrow('已完成任务')
    }
    expect(()=>tasks.checkResult({...row,status:'RUNNING'},original)).toThrow('已完成任务')
  expect(new PdfInspectionTaskEvidence().checkResult({...row,files:[{fileId:'unknown'},normal,other]},original)).toContain('缺少原文件键')
  expect(new PdfInspectionTaskEvidence().checkResult({...row,status:'RUNNING',files:[entry],finished:1},original)).toContain('尚无明细 2 项')
  expect(tasks.checkResult(row)).toContain('本次未保留')
})

it('restores original PDF and ZIP membership from history and rejects mismatched snapshots before accepting a job', () => {
  const tasks = new PdfInspectionTaskEvidence()
  const sources = [{fileId:'P',format:'PDF'},{fileId:'Z',format:'ZIP'}]
  const history = {requestId:'REQ',inspectJobId:'JOB',configId:'R',fileCount:3,sourceFiles:sources}
  const file = {fileId:'E',sourceFileId:'Z',entryName:'part.pdf',rules:[{ruleId:'seal',status:'FAIL',evidence:{page:4}}]}
  const row = {requestId:'REQ',inspectJobId:'JOB',configId:null,status:'RUNNING',files:[file],total:3,finished:1}
  for (const change of [{inspectJobId:'OTHER'},{requestId:'wrong'},{fileCount:2},{sourceFiles:[]},{sourceFiles:[...sources,sources[0]]},
    {sourceFiles:[{fileId:'Z',format:'RAR'}]},{sourceFiles:[sources[0]]}]) {
    expect(() => tasks.checkResult(row,undefined,{...history,...change})).toThrow()
  }
  const original = {input:{requestId:'REQ',configId:'R',files:[{fileId:'Q'},{fileId:'Z'}]},hasArchive:true,archiveIds:['Z']}
  expect(() => tasks.checkResult(row,original,history)).toThrow('原上传')
  const result = tasks.checkResult(row,undefined,history)
  expect(result).toContain('第 2 件 ZIP 已对应 1 项')
  expect(result).toContain('第 4 页，原件 #2')
  expect(result).toContain('尚无明细 2 项')
  expect(() => tasks.checkResult(row,undefined,{...history,configId:'OTHER'})).toThrow('原核验规则')
})

const logRow = {rowid:'LOG',batch_id:'LOG',type:'excel',import_status:'success',uploadFileName:'清单.xlsx'}
const detail = {rowid:'D1',log_id:'LOG',db_name:'db',table_name:'orders',row_count:'12'}

it.each(['next','first','missing-count','truncated','changed','reordered','duplicate','overlap','other-log','more-than-written','wrong-page','more','invalid'])('按原批查看当前人可见目标页 %s',async mode=>{
  const ledger=describeExcelImport(logRow,[{...detail,row_count:mode==='more-than-written'?21:31}])
  const pages:number[]=[]
  const result=readExcelTargetPage({ledger,scope:{db:'db',table:'orders',model:'Order'},
    choose:mode==='first'?null:async range=>{
      expect(range).toEqual({visibleTotal:22,pageSize:20,pageCount:2})
      return mode==='invalid'?1.5:2
    },
    read:async ({page,pageSize,logId})=>{
      pages.push(page)
      expect(logId).toBe('LOG')
      const rows=Array.from({length:page===1?20:2},(_,i)=>({key:`K${(page-1)*pageSize+i}`,logId}))
      if(page===2) {
        if(mode==='truncated') rows.pop()
        if(mode==='duplicate') rows[1]!.key=rows[0]!.key
        if(mode==='overlap') rows[1]!.key='K0'
        if(mode==='other-log') rows[1]!.logId='OTHER'
        if(pages.length===3 && mode==='reordered') rows.reverse()
        if(pages.length===3 && mode==='changed') rows[1]!.key='replacement'
      }
      return {rows,page:mode==='wrong-page'?1:page,pageSize,total:22,
        countReported:mode==='missing-count'?undefined:true,nextPageAvailable:mode==='more'||page===1}
    }})
  if(mode!=='next'&&mode!=='first') return expect(result).rejects.toThrow()
  const first=mode==='first'
  const value=await result
  expect(pages).toEqual(first?[1,1]:[1,2,2])
  expect(value.targetPage).toEqual({page:first?1:2,pageSize:20,visibleTotal:22,hasNextPage:first})
  expect(value.targets[0]).toMatchObject({key:first?'K0':'K20',detailKey:'D1',logId:'LOG',rowOutcome:'unknown',replayAllowed:false})
})

it('跨查询核对分表时容许重排，其他表换键、少读或同键改量均不沿用原结论',()=>{
  const other={...detail,rowid:'D2',db_name:'other',row_count:1}
  const initial=describeExcelImport(logRow,[detail,other]).records
  const current=describeExcelImport(logRow,[other,detail]).records
  verifyExcelImportRecords(initial,current)
  const [a,b]=current
  if(!a||!b)throw Error('缺分表')
  for(const changed of [{logId:'X'},{status:'voided'} as const,{written:0},{db:'db2'},{table:'new'},{key:'D3'}]){
    expect(()=>verifyExcelImportRecords(initial,[{...a,...changed},b])).toThrow('分表')
  }
  for(const known of [[a],[a,a],[],[a,b,a]])expect(()=>verifyExcelImportRecords(initial,known)).toThrow('分表')
})

it('reads only original per-table counts and distinguishes a whole-file void from current contents',()=>{
  const result=describeExcelImport(logRow,[detail,{...detail,rowid:'D2',db_name:'other',row_count:0}])
  expect(result).toMatchObject({visibility:'visible',rowOutcome:'unknown',replayAllowed:false,
    details:[{key:'D1',written:12},{key:'D2',written:0}]})
    expect(result.records).toEqual(result.details.map(detail=>({...detail,logId:'LOG',status:'success',rowOutcome:'unknown',replayAllowed:false})))
    expect(Object.isFrozen(result.records)).toBe(true)
  const target={key:'ORDER',logId:'LOG'}
  const origin={model:'Order',db:'db',table:'orders',key:null}
  expect(result.locate({...origin,key:'ORDER'},[target])).toEqual([{...target,db:'db',table:'orders',detailKey:'D1',model:'Order',rowOutcome:'unknown',replayAllowed:false}])
  expect(()=>result.locate(origin,[target,target])).toThrow('重复')
  expect(()=>result.locate(origin,[{...target,logId:'other'}])).toThrow('跨批')
  for (const change of [{key:'other'},{db:'other'},{table:'invoices'},{db:'missing'}]) {
    expect(()=>result.locate({...origin,...change},[target])).toThrow()
  }
  expect(()=>result.locate({...origin,key:'ORDER'},[])).toThrow()
  expect(()=>describeExcelImport({...logRow,import_status:'voided'},[detail]).locate(origin,[target])).toThrow()
  expect(()=>describeExcelImport(logRow,[]).locate(origin,[target])).toThrow()
  expect(result.locate(origin,[])).toEqual([])
  const other={...detail,rowid:'D2',db_name:'other',row_count:0}
  result.verifyDetails([other,{...detail,row_count:12}])
  for(const changed of [{rowid:'D3'},{log_id:'B'},{db_name:'new'},{row_count:13},{table_name:'new'},{rowid:'D2'}]){
    expect(()=>result.verifyDetails([{...detail,...changed},other])).toThrow()
  }
  expect(()=>result.verifyDetails([detail])).toThrow()
  expect(result.text).toContain('批次 LOG')
  expect(result.text).toContain('db.orders 12 行')
  expect(result.text).toContain('other.orders 0 行')
  expect(result.text).toContain('不代表当前存量')
  expect(describeExcelImport({...logRow,import_status:'voided'},[detail]).text).toContain('整文件已作废')
  expect(describeExcelImport(logRow,[])).toMatchObject({visibility:'not-visible',text:expect.stringContaining('无可见分表记录')})
})
it('rejects a different file, unknown decision and mismatched or repeated detail identities',()=>{
  for(const change of [{rowid:''},{type:'pdf'},{batch_id:'other'},{import_status:'pending'},{uploadFileName:null}])
    expect(()=>describeExcelImport({...logRow,...change},[detail])).toThrow()
  for(const change of [{log_id:'other'},{db_name:null},{table_name:''},{rowid:' '},{row_count:null},{row_count:-1},{row_count:0.4},{row_count:'2e5'},{row_count:'9007199254740992'}])
    expect(()=>describeExcelImport(logRow,[{...detail,...change}])).toThrow()
  expect(()=>describeExcelImport(logRow,[detail,{...detail,table_name:'extra'}])).toThrow()
  expect(()=>describeExcelImport(logRow,[detail,{...detail,rowid:'D2'}])).toThrow()
})

it('按原任务、来源和规则结果核对 PDF 复核清单，ZIP 同名成员不能互换',async()=>{
  const history={inspectJobId:'J',requestId:'R',configId:'C',status:'COMPLETED',fileCount:2,sourceFiles:[{fileId:'Z',format:'ZIP'}]}
  const issue={fileId:'E',sourceFileId:'Z',entryName:'doc.pdf',rules:[{ruleId:'x',status:'FAIL',evidence:{page:1}}]}
  const row={...history,total:2,finished:2,files:[issue,{...issue,fileId:'F'}]}
  const bytes=new Uint8Array([1,2])
  const review=await prepareInspectionReview(row,history)
  expect(review?.targets[0]).toEqual({fileId:'E',source:'Z',format:'ZIP'})
  const manifest=await review?.manifest(0,bytes)
  expect(manifest).not.toContain('doc.pdf')
  expect(await review?.manifest(1,bytes)).not.toEqual(manifest)
  expect(await review?.manifest(0,new Uint8Array([2,1]))).not.toEqual(manifest)
  const reordered=await prepareInspectionReview({...row,files:row.files.slice().reverse()},history)
  expect(await reordered?.manifest(1,bytes)).toBe(manifest)
  const changed=await prepareInspectionReview({...row,files:[{...issue,rules:[]},row.files[1]]},history)
  expect(changed?.reportDigest).not.toBe(review?.reportDigest)
  const detail={...issue,rules:[{...issue.rules[0],actualRaw:'内部原文',expected:'另一个值'}]}
  const updated=await prepareInspectionReview({...row,files:[detail,row.files[1]]},history)
  expect(updated?.reportDigest).not.toBe(review?.reportDigest)
  expect(await updated?.manifest(0,bytes)).not.toContain('内部原文')
  expect(await prepareInspectionReview({...row,status:'RUNNING'},history)).toBeUndefined()
  await expect(prepareInspectionReview(row,{...history,requestId:'other'})).rejects.toThrow()
})

it('pins the exact registration across parameter-only submissions and never infers target rows',()=>{
  const input={model:'Order',key:'O1',inputDigest:'a'.repeat(64),workbook:'原件.xlsx'}
  const batch=prepareExcelBatch(input), next=prepareExcelBatch(input)
  const file={...logRow,uploadFileName:batch.uploadName}
  const proof=batch.locate('submitted').read(file)
  expect(proof).toMatchObject({logId:'LOG',status:'success',rowOutcome:'unknown',replayAllowed:false})
  expect(()=>next.locate('submitted').read(file)).toThrow()
  expect(next.locate({evidence:batch.pendingEvidence}).read(file)).toEqual(proof)
  const lookup=next.locate(proof)
  expect(()=>lookup.read({...file,rowid:'REPLACED',batch_id:'REPLACED'})).toThrow()
  expect(lookup.read({...file,import_status:'voided'}).status).toBe('voided')
  expect(()=>prepareExcelBatch({...input,key:'O2'}).locate(proof)).toThrow()
  expect(()=>next.locate({evidence:'[]'})).toThrow()
})

it('matches a submitted workbook only through the original target and its new ledger key',()=>{
  const input={model:'Order',key:'O1',inputDigest:'a'.repeat(64),previousLogId:'OLD',workbook:'原件.xlsx'}
  const target=prepareExcelTarget(input), other=prepareExcelTarget(input)
  const row={key:'O1',logId:'LOG'}, file={...logRow,uploadFileName:target.uploadName}
  expect(target.uploadName).not.toBe(other.uploadName)
  const first=target.locate('submitted')
  const original=first.reconcile(row,file)
  if (original.targetScope!=='exact') throw Error('原提交未核到目标')
  expect(original.target).toMatchObject({model:'Order',key:'O1',logId:'LOG',inputDigest:input.inputDigest,status:'success',replayAllowed:false})
  expect(()=>first.reconcile({...row,key:'O2'},file)).toThrow()
  expect(()=>first.reconcile({...row,logId:'OLD'},{...file,rowid:'OLD',batch_id:'OLD'})).toThrow()
  expect(()=>first.reconcile(row,{...file,uploadFileName:other.uploadName})).toThrow()
  expect(()=>first.reconcile(row,{...file,batch_id:'OTHER'})).toThrow()
  expect(()=>first.reconcile({...row,logId:'NEW'},file)).toThrow()
  const reopened=prepareExcelTarget({...input,previousLogId:'LOG'})
  const next=prepareExcelTarget({...input,previousLogId:'OTHER'})
  for(const proof of [original.target,{evidence:target.pendingEvidence}]){
    expect(reopened.locate(proof).reconcile(row,file)).toEqual(original)
    const lookup=next.locate(proof)
    expect(lookup.uploadFileName).toBe(target.uploadName)
    const changed=lookup.reconcile({...row,logId:'OTHER'},file)
    expect(changed).toMatchObject({targetScope:'file-only',reason:'different-log',target:null,batch:{logId:'LOG',status:'success',replayAllowed:false,rowOutcome:'unknown'}})
    expect(JSON.stringify(changed)).not.toContain('OTHER')
    expect(()=>lookup.reconcile(row,file)).toThrow()
    expect(()=>lookup.reconcile({...row,logId:'OTHER'},{...file,uploadFileName:other.uploadName})).toThrow()
    const unlinked=prepareExcelTarget({...input,previousLogId:null}).locate(proof)
    expect(unlinked.reconcile({...row,logId:null},{...file,import_status:'voided'})).toMatchObject({targetScope:'file-only',reason:'no-log',batch:{status:'voided'}})
  }
  expect(()=>next.locate(original.target).reconcile({...row,logId:'OTHER'},{...file,rowid:'OTHER',batch_id:'OTHER'})).toThrow()
  expect(()=>prepareExcelTarget({...input,inputDigest:'b'.repeat(64)}).locate(original.target)).toThrow()
  expect(()=>prepareExcelTarget({...input,key:'O2'}).locate(original.target)).toThrow()
  expect(()=>prepareExcelBatch(input).locate(original.target)).toThrow()
  expect(()=>next.locate({evidence:prepareExcelBatch(input).pendingEvidence})).toThrow()
  expect(()=>prepareExcelTarget({...input,workbook:`${'A'.repeat(230)}.xlsx`})).toThrow()
})

it.each(['已定位','回包失联'])('参数行只用原文件凭据与另行指定的目标核对日志 %s',mode=>{
  const input={model:'Parameters',key:'P1',inputDigest:'a'.repeat(64),workbook:'同一工作簿.xlsx'}
  const first=prepareExcelBatch(input),second=prepareExcelBatch(input)
  const file={...logRow,uploadFileName:first.uploadName}
  const registered=first.locate('submitted').read(file)
  const evidence=mode==='回包失联'?first.pendingEvidence:registered.evidence
  const targetKey='O27'
  const lookup=second.reviewTarget({evidence,targetKey})
  const row={key:targetKey,logId:'LOG'}
  expect(lookup.reconcile(row,file)).toEqual({targetScope:'exact',target:null,batch:registered})
  const detached=lookup.reconcile({...row,logId:'ANOTHER'},file)
  expect(detached).toEqual({targetScope:'file-only',target:null,reason:'different-log',batch:registered})
  expect(JSON.stringify(detached)).not.toMatch(/ANOTHER|O27/)
  expect(lookup.reconcile({...row,logId:null},{...file,import_status:'voided'})).toMatchObject({
    targetScope:'file-only',reason:'no-log',batch:{status:'voided',replayAllowed:false},
  })
  expect(()=>lookup.reconcile({...row,key:'P1'},file)).toThrow('指定目标行')
  expect(()=>lookup.reconcile({...row,logId:' '},file)).toThrow()
  expect(()=>lookup.reconcile(row,{...file,import_status:'voided'})).toThrow('作废')
  expect(()=>lookup.reconcile(row,{...file,uploadFileName:second.uploadName})).toThrow()
  expect(()=>second.reviewTarget({evidence,targetKey:''})).toThrow()
  expect(()=>prepareExcelBatch({...input,key:'P2'}).reviewTarget({evidence,targetKey})).toThrow()
  const original=prepareExcelTarget({...input,previousLogId:null})
  expect(()=>second.reviewTarget({evidence:original.pendingEvidence,targetKey})).toThrow()
})
