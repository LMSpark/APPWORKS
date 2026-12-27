import {expect,it} from 'vitest'
import {DataViewFilterLocal} from '@spark-appworks/spark-data'
import {matchBusinessCodeRule,readCodeUsage, codeSegmentReferenceFilter,matchCodeAllocation,CodeSequenceRange, prepareInitializationRecords, readInitializationCombinations, takeCodeSegmentNumber} from '../index'

it('never proposes an initialization predecessor outside the configured interval',()=>{
  expect(()=>new CodeSequenceRange('100-200',3).previous('101')).toThrow(/前驱/)
  expect(()=>new CodeSequenceRange('001-999',-2).previous('998')).toThrow(/前驱/)
  expect(()=>new CodeSequenceRange('A-Z',3).previous('B')).toThrow(/前驱/)
})

it('keeps zero use and long integer precision separate',()=>{
  expect(new CodeSequenceRange('001-999',2).previous('001')).toBeNull()
  expect(new CodeSequenceRange('1-9007199254740995',2).previous('9007199254740995')).toBe('9007199254740993')
})

it('reserves each normalized segment number once per design and keeps zero valid', () => {
  const used = new Set<number>()
  expect(takeCodeSegmentNumber('0', used)).toBe(0)
  expect(takeCodeSegmentNumber(' 02 ', used)).toBe(2)
  expect(() => takeCodeSegmentNumber(2, used)).toThrow(/重复/)
  expect(takeCodeSegmentNumber(2, new Set())).toBe(2)
})

it.each([null, undefined, false, '', ' ', -1, 1.2, Number.NaN, Infinity, '9007199254740992'])(
  'does not reserve invalid segment %j', value => {
    const used = new Set<number>()
    expect(() => takeCodeSegmentNumber(value, used)).toThrow(/序号/)
    expect(used.size).toBe(0)
  })

const rule = {format:'001-999', loopColumns:['2','1']}
const combination = {'1':'01', '2':0, min:'001', max:'999', InitVal:'005', rowid:'R1'}

it('reads declared keys and prefix conflicts only in the selected design', () => {
  const target = {...rule, codeId:'C1', nodeId:'SEQ'}
  const scope = prepareInitializationRecords(target, [combination, {...combination,'1':'02',rowid:null}])
  const filter = new DataViewFilterLocal(scope.filter)
  const other = {rowid:'R2', CodeDesignID:'C1', NodeDesignId:'SEQ', NodeCode:'002'}
  expect(filter.matches(other)).toBe(true)
  expect(filter.matches({...other, NodeDesignId:null})).toBe(true)
  expect(filter.matches({...other, NodeDesignId:''})).toBe(true)
  expect(filter.matches({...other, NodeCode:'001'})).toBe(true)
  expect(filter.matches({...other, NodeCode:'02'})).toBe(false)
  expect(filter.matches({...other, NodeDesignId:'OTHER'})).toBe(false)
  expect(filter.matches({...other, rowid:'R1', NodeCode:'moved', NodeDesignId:'OTHER'})).toBe(true)
  expect(filter.matches({...other, rowid:'R1', CodeDesignID:'C2'})).toBe(false)
  expect(new DataViewFilterLocal(prepareInitializationRecords(target, []).filter).matches(other)).toBe(false)
})

it('reads loop order, zero and explicit empty fields without inferring a missing identity', () => {
  expect(readInitializationCombinations(rule, [combination, {...combination,'2':'',rowid:null,InitVal:null},
    {...combination,'2':'B',rowid:''}])).toEqual([
    {prefix:'001',recordId:'R1',min:'001',max:'999',initial:'005'},
    {prefix:'01',recordId:'',min:'001',max:'999',initial:''},
    {prefix:'B01',recordId:'',min:'001',max:'999',initial:'005'}
  ])
})

it.each(['1','2','min','max','InitVal','rowid'])('requires an own %s value on every combination', name => {
  const row:Record<string,unknown> = {...combination, '1':'02'}
  delete row[name]
  expect(() => readInitializationCombinations(rule, [combination, row])).toThrow(/缺少字段/)
  expect(() => readInitializationCombinations(rule, [{...row,[name]:undefined}])).toThrow(/缺少字段/)
})

it.each([0, 1, false, ' ', ' R1', []])('does not convert a malformed record key %j into a query key', rowid => {
  expect(() => readInitializationCombinations(rule, [{...combination, rowid}])).toThrow(/正式身份/)
})

it('rejects ambiguous, malformed or out-of-rule combinations before returning any identities', () => {
  expect(() => readInitializationCombinations(rule, [combination,{...combination,'1':'02'}])).toThrow(/重复/)
  expect(() => readInitializationCombinations(rule, [combination,{...combination,'2':'00','1':'1',rowid:null}])).toThrow(/重复/)
  expect(() => readInitializationCombinations(rule, [{...combination,'2':false}])).toThrow(/字段无效/)
  expect(() => readInitializationCombinations(rule, [{...combination,max:'99'}])).toThrow(/区间/)
  expect(() => readInitializationCombinations({...rule,loopColumns:['2','2']}, [])).toThrow(/循环/)
})

it('accepts only one exact allocation for the original actor, object and rule', () => {
  const target = {actorId:'U',rowId:'B',ruleId:'R'}
  const row = {rowid:'REL',Creator:'U',CodeDesignId:'R',BusRowid:'B',UesCode:'A-123'}
  const proof = matchCodeAllocation([row],target)
  expect(proof).toEqual({...target,allocationId:'REL',code:'A-123'})
  expect(Object.isFrozen(proof)).toBe(true)
  for (const invalid of [[],[row,row],...[{Creator:'X'},{rowid:''},{BusRowid:'C'},{CodeDesignId:'X'},{UesCode:' '},{UesCode:42}].map(change => [{...row,...change}])]) {
    expect(() => matchCodeAllocation(invalid,target)).toThrow()
  }
})

it('checks every removed segment and unassigned counter only in the original design',()=>{
  const scope = new DataViewFilterLocal(codeSegmentReferenceFilter('C1',['S1','S2']))
  for(const NodeDesignId of ['S1','S2',null,'']) {
    expect(scope.matches({CodeDesignID:'C1',NodeDesignId})).toBe(true)
    expect(scope.matches({CodeDesignID:'C2',NodeDesignId})).toBe(false)
  }
  expect(scope.matches({CodeDesignID:'C1',NodeDesignId:'S3'})).toBe(false)
  for(const keys of [['S','S'],[' ']] as const) expect(()=>codeSegmentReferenceFilter('C1',keys)).toThrow(/正式/)
  // @ts-expect-error 动态入口仍须拒绝未选择任何号段的调用
  expect(()=>codeSegmentReferenceFilter('C1',[])).toThrow(/正式/)
  // @ts-expect-error 正式号段是文本键，不接受数字转换
  expect(()=>codeSegmentReferenceFilter('C1',[1])).toThrow(/正式/)
})

it('shows reference keys for a design without returning the allocated number or granting writeback',()=>{
  const row={rowid:'A',BusRowid:'B',CodeDesignId:'C',UesCode:'private',Creator:'someone'}
  expect(readCodeUsage(row,'C')).toEqual({allocationId:'A',rowId:'B',ruleId:'C'})
  expect(()=>readCodeUsage(row,'other')).toThrow()
  expect(()=>readCodeUsage({...row,BusRowid:' '},'C')).toThrow()
})

it('checks application and physical business identity before allocating a number',()=>{
  const target={applicationId:'A',ruleId:'R',tableId:'T',tableName:'Orders',keyField:'row_id',codeField:'coding'}
  const rule={rowid:'R',AppID:'A',BusTableRowid:'T',BusTableName:'Orders',KeyFields:'row_id',SaveCodeField:'coding'}
  for(const declared of ['coding',null,'']) expect(matchBusinessCodeRule({...rule,SaveCodeField:declared},target)).toEqual({...target,declared})
  for(const patch of [{rowid:'other'},{AppID:'B'},{KeyFields:'rowid'},{BusTableName:'Other'},{BusTableRowid:'another'},{SaveCodeField:'other'},{SaveCodeField:undefined}])
    expect(()=>matchBusinessCodeRule({...rule,...patch},target)).toThrow()
})
