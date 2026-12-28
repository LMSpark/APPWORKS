import { expect, it, vi } from 'vitest'
import type { DataRow } from '@spark-appworks/spark-data'
import { readBlueprintBatch, type BlueprintBatchTarget } from '@spark-appworks/spark-project-model'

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
