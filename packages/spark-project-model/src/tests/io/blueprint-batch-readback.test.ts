import { expect, it, vi } from 'vitest'
import type { DataRow } from '@spark-appworks/spark-data'
import { blueprintObservation, captureBlueprintUpdates, readBlueprintBatch, type BlueprintBatchTarget } from '@spark-appworks/spark-project-model'

const targets:readonly BlueprintBatchTarget[]=[
  {kind:'create',nodeId:'A',parentNodeId:'R',fields:{name:'a',FunOrderValue:'1',conid:'C'}},
  {kind:'update',nodeId:'B',parentNodeId:'R',fields:{memo:'b'}},
]
function fixture(){
  const rows:DataRow[]=[
    {rowid:'B',prowid:'R',SysId:'P',memo:'b'},
    {rowid:'A',prowid:'R',SysId:'P',name:'a',FunOrderValue:1,conid:'C'},
  ]
  const view={
    rows, getPkKey:(row:DataRow)=>String(row['rowid']), isCompleteResult:()=>true,
    captureReadResult:()=>()=>{},captureReadRow:vi.fn((_row:DataRow,_fields:readonly string[])=>()=>{}),
    fieldAccess:()=>({read:'visible' as const,write:'denied' as const,component:'readonly' as const,required:false,writeMode:'readonly' as const}),
  }
  return {projectId:'P',view,targets,receipt:'accepted' as const}
}

it.each(['matched','unknown','missing','duplicate','parent','value','binding','hidden','project','key'])('核原命令顺序和本次可读的逐项回读 %s',mode=>{
  const input=fixture(),{view}=input
  const changed=view.rows[0]!
  if(mode==='parent')changed['prowid']='other'
  if(mode==='value')changed['memo']='other'
  if(mode==='project')changed['SysId']='other'
  if(mode==='binding')view.rows[1]!['conid']='different'
  if(mode==='hidden')view.captureReadRow.mockImplementationOnce(()=>{throw Error('不可读')})
  if(mode==='duplicate')view.rows.push({...changed})
  if(mode==='missing')view.rows.shift()
  if(mode==='key')view.getPkKey=()=> 'A'
  const result=readBlueprintBatch({...input,receipt:mode==='unknown'?'unconfirmed':'accepted'})
  expect(result.complete).toBe(mode==='matched')
  expect(result.items.map(item=>item.nodeId)).toEqual(['A','B'])
  expect(result.items.map(item=>item.state)).toEqual([
    mode==='binding'?'different':mode==='hidden'?'unreadable':'matched',
    mode==='missing'?'missing':mode==='duplicate'?'duplicate':mode==='parent'||mode==='project'||mode==='key'?'identity':
      mode==='value'?'different':'matched',
  ])
  expect(Object.isFrozen(result)&&Object.isFrozen(result.items)&&result.items.every(Object.isFrozen)).toBe(true)
  expect(JSON.stringify(result)).not.toContain('other')
})

it('同键的两个命令、缺少目标、未读全或查询失效时不得给出结论',()=>{
  const input=fixture()
  expect(()=>readBlueprintBatch({...input,targets:[...targets,targets[0]!]})).toThrow('重复')
  expect(()=>readBlueprintBatch({...input,targets:[]})).toThrow()
  input.view.isCompleteResult=()=>false
  expect(()=>readBlueprintBatch(input)).toThrow()
  input.view.isCompleteResult=()=>true
  input.view.captureReadResult=()=>()=>{throw Error('换人')}
  expect(()=>readBlueprintBatch(input)).toThrow('换人')
})

it('冻结暂存和编辑的共同原值，换父、错行、编辑改变和无回执不能放行',()=>{
  const {view}=fixture()
  const edits:Record<string,DataRow>={A:{name:'甲'},B:{memo:'乙'}}
  const source={
    ...view,editActionState:()=>'enabled' as const,
    dirtyTracking:{isDirty:()=>false,isPendingCreate:()=>false,isPendingDelete:()=>false},
    getEditingPatch:(id:string|number)=>edits[id],getDirtyChanges:()=>({}),
    fieldAccess:()=>({...view.fieldAccess(),write:'allowed' as const}),
  }
  const single = {view:source,projectId:'P',nodeIds:['A']}
  const approved = {kind:'update',nodeId:'A',parentNodeId:'R',fields:{name:'甲'}} as const
  const one=captureBlueprintUpdates({...single,approved:[approved]})
  one.assertOriginal(view)
  expect(()=>captureBlueprintUpdates({...single,approved:[]})).toThrow('采纳')
  expect(()=>captureBlueprintUpdates({...single,approved:[{...approved,fields:{name:'另一份'}}]})).toThrow('采纳')
  expect(()=>captureBlueprintUpdates({...single,approved:[{...approved,parentNodeId:'Q'}]})).toThrow('采纳')
  expect(()=>captureBlueprintUpdates({...single,approved:[{...approved,fields:{name:'甲',memo:'未批准'}}]})).toThrow('采纳')
  expect(()=>captureBlueprintUpdates({...single,approved:[{...approved,kind:'move'}]})).toThrow('采纳')
  expect(()=>captureBlueprintUpdates({...single,nodeIds:[]})).toThrow()
  const nodeIds=['A','B']
  const batch=captureBlueprintUpdates({view:source,projectId:'P',nodeIds})
  nodeIds.reverse()
  batch.assertOriginal(view)
  batch.assertCurrent()
  edits['B']!['memo']='丙'
  expect(()=>batch.assertCurrent()).toThrow('编辑已变化')
  const fresh=fixture().view
  fresh.rows[1]!['name']='甲'
  fresh.rows[0]!['memo']='乙'
  expect(()=>batch.assertOriginal(fresh)).toThrow('原值已变化')
  expect(batch.read(fresh,'unconfirmed').complete).toBe(false)
  expect(batch.read(fresh,'accepted').complete).toBe(true)
  fresh.rows[0]!['prowid']='Q'
  expect(batch.read(fresh,'accepted').items.map(item=>item.state)).toEqual(['matched','identity'])
  expect(()=>captureBlueprintUpdates({view:source,projectId:'P',nodeIds:['A','A']})).toThrow()
  edits['B']={VersionId:'伪版本'}
  expect(()=>captureBlueprintUpdates({view:source,projectId:'P',nodeIds})).toThrow()
})

it('独立重开按节点、父键与采纳字段摘要核现值，不能用存储数据恢复业务行',async()=>{
  const review=await blueprintObservation.prepare({projectId:'P',callId:'call1',candidateId:'choice1',commands:[
    {kind:'create',nodeId:'A',parentNodeId:'R',fields:{name:'秘密甲',FunOrderValue:'1'}},
    {kind:'update',nodeId:'B',parentNodeId:'R',fields:{memo:'秘密乙'}},
  ]})
  const raw=review.serialize()
  expect(raw).not.toMatch(/秘密甲|秘密乙/)
  const check=blueprintObservation.restore(raw)
  const {view}=fixture()
  view.rows[1]!['name']='秘密甲'
  expect(await check.inspect(view)).toEqual([{nodeId:'A',state:'matched'},{nodeId:'B',state:'different'}])
  view.rows[0]!['memo']='秘密乙'
  view.rows[1]!['prowid']='new'
  expect((await check.inspect(view)).map(item=>item.state)).toEqual(['identity','matched'])
  view.captureReadRow.mockImplementationOnce(()=>{throw Error('已撤权')})
  expect((await check.inspect(view))[1]?.state).toBe('unreadable')
  const data=JSON.parse(raw)
  data.targets[1].names=['_pk']
  expect(()=>blueprintObservation.restore(JSON.stringify(data))).toThrow()
  data.targets[1].names=['memo']
  data.targets[1].nodeId='A'
  expect(()=>blueprintObservation.restore(JSON.stringify(data))).toThrow()
})
