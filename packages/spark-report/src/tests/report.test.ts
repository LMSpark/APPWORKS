import {expect,it,vi} from 'vitest'
import {DataSet, DataViewLocalQuery} from '@spark-appworks/spark-data'
import {describeReportScope,readReportOutputSource,readReportVersionLink,readReportVersionSet,assertReportVersionScope,captureReportDeletionReadback,commitReportChangesAndRead,isReportVersionActive} from '../index'

it('refuses readback in another report instance before submitting the original',async()=>{
  const open=()=>DataSet.fromJson({scenarioId:'R',tables:{Report:{columns:[{name:'key',type:'string',isPrimaryKey:true}],views:{default:{autoLoad:false}}}}})
  const first=open(),second=open()
  const view=first.getView('Report'),other=second.getView('Report')
  if(!view||!other)throw Error('missing report')
  const save=vi.spyOn(first,'prepareSaveJournal'),read=vi.spyOn(other,'requestRefresh')
  await expect(commitReportChangesAndRead({label:'report',kind:'update',targets:[{view,ids:['V']}]},{views:[other],scope:'report'})).rejects.toThrow(/同一DataSet/)
  expect(save).not.toHaveBeenCalled()
  expect(read).not.toHaveBeenCalled()
  first.destroy()
  second.destroy()
})

it('distinguishes a complete filtered page from the full report version catalog',async()=>{
  const dataSet=DataSet.fromJson({scenarioId:'R',tables:{Report:{
    resourceType:'report-test',resourceId:'report-test',columns:[{name:'key',type:'string',isPrimaryKey:true}],views:{default:{autoLoad:false,queryConfig:{allPages:true}}},
  }}})
  try {
    const view=dataSet.getView('Report')
    if(!view)throw Error('missing report')
    view.bindQueryExecutor({executeQuery:async()=>DataViewLocalQuery.readonlyResult({
      view,primaryKey:view.primaryKey,params:{},fields:new Set(['key']),rows:[{key:'V1'}],serverTotal:1,guard:()=>undefined,
    })},{resource:{resourceType:'report-test',resourceId:'report-test'}})
    await view.refresh()
    expect(()=>assertReportVersionScope(view,null)).not.toThrow()
    expect(()=>assertReportVersionScope(view,'R1')).toThrow('原报表范围')
    view.filterExpression={field:'key',operator:'eq',value:'V1'}
    await view.refresh()
    expect(view.isCompleteResult()).toBe(true)
    expect(()=>assertReportVersionScope(view,null)).toThrow('报表版本未完整读取')
  } finally {dataSet.destroy()}
})

it.each(['empty','changed','filtered','moved','missing-owner'] as const)('checks the original deletion against both report queries (%s)',async mode=>{
  const dataSet=DataSet.fromJson({scenarioId:'R',tables:{
    Header:{resourceType:'test',resourceId:'header',columns:[{name:'key',type:'string',isPrimaryKey:true}],views:{default:{autoLoad:false}}},
    Versions:{resourceType:'test',resourceId:'versions',columns:[{name:'key',type:'string',isPrimaryKey:true},{name:'RptID',type:'string'}],
      views:{default:{autoLoad:false,queryConfig:{allPages:true}}}},
  }})
  try {
    const directory=dataSet.getView('Header'),reports=dataSet.getView('Versions')
    if (!directory || !reports) throw Error('missing report views')
    const probes: unknown[]=[]
    directory.bindQueryExecutor({executeQuery:async view=>{
      if(view!==directory) {
        probes.push(view.filterExpression)
        if(mode==='changed') reports.queryContext={next:'other application'}
      }
      return DataViewLocalQuery.readonlyResult({view,primaryKey:view.primaryKey,params:{},fields:new Set(['key']),rows:[],serverTotal:0,guard:()=>undefined})
    }},{resource:{resourceType:'test',resourceId:'header'}})
    const row={key:mode==='moved'?'V1':'V9',RptID:mode==='missing-owner'?'':'R9'}
    reports.bindQueryExecutor({executeQuery:async view=>DataViewLocalQuery.readonlyResult({
      view,primaryKey:view.primaryKey,params:{},fields:new Set(['key','RptID']),rows:[row],serverTotal:1,guard:()=>undefined,
    })},{resource:{resourceType:'test',resourceId:'versions'}})
    const ids=['V1']
    const check=captureReportDeletionReadback({directory,reports,id:'R1',versionIds:ids})
    ids[0]='V9'
    if(mode==='filtered')reports.filterExpression={field:'key',operator:'eq',value:'V9'}
    if(mode==='empty') {
      await check('retry')
      expect(probes).toEqual([{field:'key',operator:'eq',value:'R1'}])
    } else if(mode==='changed')await expect(check('retry')).rejects.toThrow('查询来源已变化')
    else if(mode==='filtered')await expect(check('retry')).rejects.toThrow('版本未完整读取')
    else if(mode==='missing-owner')await expect(check('retry')).rejects.toThrow('版本归属')
    else await expect(check('retry')).rejects.toThrow('版本仍可见')
  } finally {dataSet.destroy()}
})

it('preserves explicit inactive status and rejects a missing version state',()=>{
  expect(isReportVersionActive('0')).toBe(false)
  expect(()=>isReportVersionActive(null)).toThrow()
})

it('uses the original active row only within its report and rejects ambiguous states',async()=>{
  const data=DataSet.fromJson({scenarioId:'R',tables:{Report:{
    resourceType:'report-test',resourceId:'report-test',
    columns:['key','RptID','State','DataFormID'].map(name=>({name,type:'string' as const,isPrimaryKey:name==='key'})),
    views:{default:{autoLoad:false,queryConfig:{allPages:true}}},
  }}})
  try {
    const view=data.getView('Report')!
    const rows=[{key:'V1',RptID:'R1',State:'0'},{key:'V2',RptID:'R1',State:'1',DataFormID:'D1'},{key:'V3',RptID:'R2',State:'1'}]
    view.bindQueryExecutor({executeQuery:async()=>DataViewLocalQuery.readonlyResult({
      view,primaryKey:view.primaryKey,params:{},fields:new Set(['key','RptID','State','DataFormID']),rows:structuredClone(rows),serverTotal:rows.length,guard:()=>undefined,
    })},{resource:{resourceType:'report-test',resourceId:'report-test'}})
    await view.refresh()
    const read=()=>readReportVersionSet(view,'R1','all')
    expect(read().active).toBe(view.rows[1])
    const head = {rowid:'R1',version_id:'V2',version_dataid:'D1'}
    expect(readReportVersionLink(head,view,read().active)).toEqual({version:'V2',model:'D1'})
    for (const diff of [{rowid:'R2'},{version_id:'V1'},{version_dataid:'D2'}]) {
      expect(() => readReportVersionLink({...head,...diff},view,read().active)).toThrow('不一致')
    }
    expect([...read().keys]).toEqual(['V1','V2'])
    rows[0]!.State='1'
    await view.refresh()
    expect(read).toThrow('多个启用版本')
    rows[0]!.State='unknown'
    await view.refresh()
    expect(read).toThrow('状态无效')
  } finally {data.destroy()}
})

it('refuses an application directory from another report session before querying any source', async () => {
  const open = () => DataSet.fromJson({scenarioId:'R',tables:{Report:{
    resourceType:'report-test',resourceId:'report-test',
    columns:['rowid','modid','version_id','version_dataid'].map(name => ({name,type:'string' as const,isPrimaryKey:name==='rowid'})),
    views:{default:{autoLoad:false}},
  }}})
  const first = open(), second = open()
  try {
    const view = first.getView('Report')!, apps = second.getView('Report')!
    const data = {rowid:'R1',modid:'A',version_id:'V',version_dataid:'D'}
    view.bindQueryExecutor({executeQuery:async()=>DataViewLocalQuery.readonlyResult({
      view,primaryKey:view.primaryKey,params:{},fields:new Set(Object.keys(data)),rows:[data],serverTotal:1,guard:()=>undefined,
    })},{resource:{resourceType:'report-test',resourceId:'report-test'}})
    await view.refresh()
    await expect(readReportOutputSource({info:view,head:view.rows[0]!,versions:view,models:view,apps,check:()=>undefined})).rejects.toThrow('所属应用')
  } finally {first.destroy();second.destroy()}
})

const main = {id:'A',name:'Order',sourceType:'表',sourceName:'orders',businessMain:true,primaryKey:'orderId'}
const line = {...main,id:'B',name:'Line',businessMain:false}
const edge = {parentModelId:'A',childModelId:'B'}
it('describes the selected business key and reachable detail models independently of catalog rows',()=>{
  const other = {...line,id:'C',name:'Other'}
  expect(describeReportScope([main,line,other,{...main,id:'D',name:'List',sourceType:'数组'}],[edge]))
    .toEqual({model:'Order',key:'orderId',details:['Line']})
})
it('rejects ambiguous roots, missing keys and incomplete or cyclic descendants',()=>{
  expect(()=>describeReportScope([main,{...line,businessMain:true}],[])).toThrow('唯一')
  expect(()=>describeReportScope([{...main,primaryKey:''}],[])).toThrow('主键')
  expect(()=>describeReportScope([{...main,sourceType:'字典'}],[])).toThrow('数据库表')
  expect(()=>describeReportScope([main],[edge])).toThrow('明细')
  expect(()=>describeReportScope([main,line],[edge,{parentModelId:'B',childModelId:'A'}])).toThrow('明细')
  expect(()=>describeReportScope([main,line],[edge,edge])).toThrow('明细')
})
