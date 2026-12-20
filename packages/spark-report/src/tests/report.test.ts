import {expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {commitReportChangesAndRead,isReportVersionActive} from '../index'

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

it('preserves explicit inactive status and rejects a missing version state',()=>{
  expect(isReportVersionActive('0')).toBe(false)
  expect(()=>isReportVersionActive(null)).toThrow()
})
