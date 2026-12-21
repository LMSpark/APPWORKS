import {expect,it,vi} from 'vitest'
import {DataSet, DataViewLocalQuery} from '@spark-appworks/spark-data'
import {assertReportVersionScope,commitReportChangesAndRead,isReportVersionActive} from '../index'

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

it('preserves explicit inactive status and rejects a missing version state',()=>{
  expect(isReportVersionActive('0')).toBe(false)
  expect(()=>isReportVersionActive(null)).toThrow()
})
