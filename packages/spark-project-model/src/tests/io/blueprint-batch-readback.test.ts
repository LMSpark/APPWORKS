import { expect, it, vi } from 'vitest'
import { DataSet, type DataRow } from '@spark-appworks/spark-data'
import { captureBlueprintReceipt, blueprintObservation, captureBlueprintUpdates, readBlueprintBatch, type BlueprintBatchTarget } from '@spark-appworks/spark-project-model'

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
  const independent = {...fixture().view, editActionState:source.editActionState, fieldAccess:source.fieldAccess}
  one.assertOriginal(independent)
  expect(()=>captureBlueprintUpdates({...single,approved:[]})).toThrow('采纳')
  expect(()=>captureBlueprintUpdates({...single,approved:[{...approved,fields:{name:'另一份'}}]})).toThrow('采纳')
  expect(()=>captureBlueprintUpdates({...single,approved:[{...approved,parentNodeId:'Q'}]})).toThrow('采纳')
  expect(()=>captureBlueprintUpdates({...single,approved:[{...approved,fields:{name:'甲',memo:'未批准'}}]})).toThrow('采纳')
  expect(()=>captureBlueprintUpdates({...single,approved:[{...approved,kind:'move'}]})).toThrow('采纳')
  expect(()=>captureBlueprintUpdates({...single,nodeIds:[]})).toThrow()
  const nodeIds=['A','B']
  const batch=captureBlueprintUpdates({view:source,projectId:'P',nodeIds})
  nodeIds.reverse()
  batch.assertOriginal(independent)
  batch.assertCurrent()
  edits['B']!['memo']='丙'
  expect(()=>batch.assertCurrent()).toThrow('编辑已变化')
  const fresh=fixture().view
  fresh.rows[1]!['name']='甲'
  fresh.rows[0]!['memo']='乙'
  expect(()=>batch.assertOriginal({...fresh,editActionState:source.editActionState})).toThrow('原值已变化')
  expect(batch.read(fresh,'unconfirmed').complete).toBe(false)
  expect(batch.read(fresh,'accepted').complete).toBe(true)
  fresh.rows[0]!['prowid']='Q'
  expect(batch.read(fresh,'accepted').items.map(item=>item.state)).toEqual(['matched','identity'])
  expect(()=>captureBlueprintUpdates({view:source,projectId:'P',nodeIds:['A','A']})).toThrow()
  edits['B']={VersionId:'伪版本'}
  expect(()=>captureBlueprintUpdates({view:source,projectId:'P',nodeIds})).toThrow()
})

it.each(['row','field','allowed'])('独立预检核当前行和实际更新字段的写权，回执只核可读结果 %s', mode => {
  const original = fixture().view
  const source = {
    ...original, editActionState: () => 'enabled' as const,
    fieldAccess: () => ({...original.fieldAccess(), write:'allowed' as const}),
    dirtyTracking:{isDirty:()=>false, isPendingCreate:()=>false, isPendingDelete:()=>false},
    getEditingPatch:(id:string|number) => id === 'A' ? {name:'甲'} : {memo:'乙'}, getDirtyChanges:()=>({}),
  }
  const batch = captureBlueprintUpdates({projectId:'P', view:source, nodeIds:['A','B']})
  const fresh = fixture().view
  const probe = {
    ...fresh,
    editActionState: (row:DataRow) => mode === 'row' && row['rowid'] === 'B' ? 'hidden' as const : 'enabled' as const,
    fieldAccess: (row:DataRow, key:string) => {
      const allowed = row['rowid'] === 'A' ? key === 'name' : key === 'memo' && mode !== 'field'
      return allowed ? source.fieldAccess() : fresh.fieldAccess()
    },
  }
  if (mode === 'allowed') batch.assertOriginal(probe)
  else expect(() => batch.assertOriginal(probe)).toThrow(/B.*权限/)
  fresh.rows[1]!['name']='甲'
  fresh.rows[0]!['memo']='乙'
  expect(batch.read(fresh,'accepted').complete).toBe(true)
  expect(batch.read(fresh,'unconfirmed').complete).toBe(false)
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

function receiptFixture(){
  const ds=DataSet.fromJson({scenarioId:'catalog',tables:{Navigation:{
    columns:[{name:'rowid',isPrimaryKey:true}],views:{default:{autoLoad:false}},
  }}})
  const view=ds.getView('Navigation','default')!
  const receive=vi.fn()
  const scope={projectId:'P',view,commands:targets,receive}
  const track=captureBlueprintReceipt(scope)
  const counts={appliedEditingRows:1,failedEditingRows:0,createdCount:1,savedCount:1,deletedCount:0,failedCount:0}
  const item={...counts,tableName:view.tableName,viewId:view.viewId,failedIds:[],failedErrors:{},
    createdIdentities:[{submittedId:'A',savedId:'A'}]}
  const data={...counts,viewCount:1,failedViews:[],viewResults:[item]}
  return {ds,view,track,item,data,receive,scope}
}

it('只有原视图、原键和完整批次可登记恢复。派发前登记只触发一次',async()=>{
  const {view,scope,data,receive}=receiptFixture()
  const dispatch=vi.fn(),save=vi.fn(async()=>({success:true,data}))
  const receipt=captureBlueprintReceipt({...scope,beforeSave:dispatch})
  await expect(receipt.observe(receiptFixture().view,['A','B'],save)).rejects.toThrow()
  await expect(receipt.observe(view,['A'],save)).rejects.toThrow()
  expect(dispatch).not.toHaveBeenCalled()
  await receipt.observe(view,['B','A'],save)
  await expect(receipt.observe(view,['A','B'],save)).rejects.toThrow()
  expect(dispatch).toHaveBeenCalledOnce()
  expect(dispatch).toHaveBeenCalledBefore(save)
  expect(save).toHaveBeenCalledBefore(receive)
  const failed=captureBlueprintReceipt({...scope,beforeSave:()=>{throw Error('提交前会话失效')}})
  await expect(failed.observe(view,['A','B'],save)).rejects.toThrow('提交前会话失效')
  expect(save).toHaveBeenCalledOnce()
  expect(receive).toHaveBeenCalledOnce()
})

it('只接收采纳时的原命令集，拒绝替换、漏项、额外动作和错配的新增键',async()=>{
  const {view,scope,track,data,item,receive}=receiptFixture()
  const submit=vi.fn(async()=>({success:true,data}))
  await expect(track.observe(receiptFixture().view,['A','B'],submit)).rejects.toThrow()
  for(const ids of [['A'],['A','A'],['B','X']])await expect(track.observe(view,ids,submit)).rejects.toThrow()
  expect(submit).not.toHaveBeenCalled()
  for(const wrong of [{viewId:'other'},{savedCount:0},{failedCount:1},{createdIdentities:[]},
    {createdIdentities:[{submittedId:'A',savedId:'B'}]}]){
    const check=captureBlueprintReceipt(scope)
    await expect(check.observe(view,['A','B'],async()=>({success:true,data:{...data,viewResults:[{...item,...wrong}]}}))).rejects.toThrow('回执')
  }
  expect(receive).not.toHaveBeenCalled()
  await track.observe(view,['B','A'],submit)
  expect(receive).toHaveBeenCalledWith({projectId:'P',state:'confirmed',source:'direct',createdNodeIds:['A'],updatedNodeIds:['B']})
  await expect(track.observe(view,['B','A'],submit)).rejects.toThrow()
  expect(submit).toHaveBeenCalledOnce()
  expect(receive).toHaveBeenCalledOnce()
})

it.each(['original','changed','wrong-rows','wrong-view','not-applied','contradiction','wrong-rejection','partial','unverified','mixed'])('仅按原次保存日志核验迟回 %s',async mode=>{
  const {ds,view,track,receive,item}=receiptFixture()
  const entry={tableName:view.tableName,viewId:view.viewId,ids:['B','A'],resourceType:undefined,owner:'database',
    state:'unknown',completed:false,confirmedCount:0,originalError:undefined} as const
  const journal={...ds.saveJournal,batchId:'one',views:[entry],currentRecoverableAction:'verify-original-receipt'} as const
  const lookup=vi.spyOn(ds,'saveJournal','get').mockReturnValueOnce(ds.saveJournal).mockReturnValue(journal)
  const lost=vi.spyOn(view,'hasUnconfirmedSave','get').mockReturnValue(false)
  const send=vi.fn(async()=>{lost.mockReturnValue(true);throw Error('lost')})
  await expect(track.observe(view,['A','B'],send)).rejects.toThrow('lost')
  const applied={...entry,state:'applied' as const,confirmedCount:mode==='mixed'?1:2,completed:true}
  const rejected=mode==='not-applied'||mode==='wrong-rejection'
  const verify=vi.spyOn(ds,'verifyViewSave').mockResolvedValue({
    journal:rejected?{...journal,views:[{...entry,state:'not-applied',ids:mode==='wrong-rejection'?['X','A']:entry.ids}],
      currentRecoverableAction:'discard-not-applied'}:{...journal,completed:true,views:[applied],currentRecoverableAction:'none'},
    settlement:rejected||mode==='contradiction'?'not-applied':mode==='partial'?'partial':'confirmed',
    draftCleanup:'untouched',journalReleased:false,readbacks:[],confirmedViewResults:rejected||mode==='unverified'?[]:[item],
  })
  if(mode==='changed')lookup.mockReturnValue({...journal,batchId:'two'})
  if(mode==='wrong-rows')lookup.mockReturnValue({...journal,views:[{...entry,ids:['A','X']}]})
  if(['changed','wrong-rows','wrong-view'].includes(mode)){
    await expect(track.verify(mode==='wrong-view'?receiptFixture().view:view)).rejects.toThrow('日志')
    expect(verify).not.toHaveBeenCalled()
  }else{
    if(['unverified','mixed','contradiction','wrong-rejection'].includes(mode))await expect(track.verify(view)).rejects.toThrow('回执')
    else expect(await track.verify(view)).toBe(mode==='original'?'confirmed':mode==='partial'?'unknown':'not-applied')
    expect(verify).toHaveBeenCalledWith(view,{requireOriginalReceipt:true})
  }
  if(mode==='original'){
    expect(receive).toHaveBeenCalledWith({projectId:'P',state:'confirmed',source:'verified',createdNodeIds:['A'],updatedNodeIds:['B']})
    await expect(track.verify(view)).rejects.toThrow()
  }
  if(mode==='not-applied'){
    expect(receive).toHaveBeenCalledWith({projectId:'P',state:'not-applied',source:'verified',rejectedNodeIds:['A','B']})
    await expect(track.verify(view)).rejects.toThrow()
  }
  expect(send).toHaveBeenCalledOnce()
  expect(receive).toHaveBeenCalledTimes(mode==='original'||mode==='not-applied'?1:0)
})

it.each(['old','partial','wrong','changed'])('拒绝结论和清理不能套用别批日志或部分成功 %s',async mode=>{
  const {ds,view,track,data,receive}=receiptFixture()
  const entry={tableName:view.tableName,viewId:view.viewId,ids:['B','A'],resourceType:undefined,owner:'database',
    state:'not-applied',completed:false,confirmedCount:0,originalError:undefined} as const
  const journal={...ds.saveJournal,batchId:'one',views:[entry],currentRecoverableAction:'discard-not-applied'} as const
  const lookup=vi.spyOn(ds,'saveJournal','get').mockReturnValue(journal)
  const discard=vi.spyOn(ds,'discardSaveJournalNotApplied')
  const send=async()=>{
    if(mode!=='old')lookup.mockReturnValue({...journal,batchId:'two',views:[{...entry,ids:mode==='wrong'?['A','X']:entry.ids}]})
    return {success:false,...(mode==='partial'?{data}:{})}
  }
  if(mode==='wrong')await expect(track.observe(view,['A','B'],send)).rejects.toThrow('原批节点')
  else await track.observe(view,['A','B'],send)
  lookup.mockReturnValue(journal)
  expect(receive).toHaveBeenCalledTimes(mode==='changed'?1:0)
  expect(track.discardRejectedDraft(view)).toBe(mode==='changed'?'retained':'unresolved')
  expect(discard).not.toHaveBeenCalled()
})
