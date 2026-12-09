import {afterEach,expect,it} from 'vitest'
import {DataSet} from '../../../dataset/dataset'
import {withQueryView} from '../../../data-view/data-view-query-scope'
const dataSets:DataSet[]=[]
afterEach(()=>dataSets.splice(0).forEach(dataSet=>dataSet.destroy()))
type Remote={rows:number;total:number;countReported:boolean;next?:boolean}
function fixture(){
 const dataSet=DataSet.fromJson({scenarioId:'SPACE',tables:{Rows:{resourceType:'complete-test',resourceId:'complete-test',columns:[{name:'name',type:'string'}],views:{default:{pageSize:5}}}}});dataSets.push(dataSet)
 const view=dataSet.getView('Rows')!
 let remote:Remote={rows:0,total:0,countReported:true}
 view.bindQueryExecutor({executeQuery:async()=>{
  const result={rows:Array.from({length:remote.rows},(_,index)=>({name:`row-${index}`})),total:remote.total,countReported:remote.countReported,
   resultPrimaryKey:'',assertIdentity:()=>undefined,rowKey:()=>undefined,
   fieldAccess:()=>({read:'visible' as const,write:'denied' as const,component:'readonly' as const,required:false,writeMode:'readonly' as const}),
   readFieldAccess:()=> 'visible' as const,addActionState:()=> 'hidden' as const,editActionState:()=> 'hidden' as const,
   deleteActionState:()=> 'hidden' as const,createChildActionState:()=> 'hidden' as const,viewActionState:()=> 'enabled' as const}
  if(remote.next!==undefined)Object.defineProperty(result,'nextPageAvailable',{value:remote.next,enumerable:true})
  return result
 }},{resource:{resourceType:'complete-test',resourceId:'complete-test'}})
 return{view,table:dataSet.tables['Rows']!,remote:(value:Remote)=>{remote=value}}
}
it.each([
 [{rows:0,total:0,countReported:true},undefined,true],
 [{rows:2,total:2,countReported:true,next:false},undefined,true],
 [{rows:2,total:2,countReported:true},2,true],
 [{rows:2,total:2,countReported:true},1,false],
 [{rows:2,total:2,countReported:false},undefined,false],
 [{rows:2,total:3,countReported:true},undefined,false],
 [{rows:2,total:2,countReported:true,next:true},undefined,false],
] as const)('judges completeness only from the reported count, page state and returned rows %j expect %s',async(remote,expected,complete)=>{
 const f=fixture();expect(f.view.isCompleteResult()).toBe(false)
 f.remote(remote);await f.view.refresh()
 expect(f.view.isCompleteResult(expected)).toBe(complete)
})
it('releases the one-off query view after success and failure without touching the source view',async()=>{
 const f=fixture();f.remote({rows:1,total:1,countReported:true});await f.view.refresh()
 const before=Object.keys(f.table.views)
 let probeId=''
 const read=await withQueryView(f.view,'probe',async probe=>{
  probeId=probe.viewId;expect(probeId).toMatch(/^probe_/u);expect(f.table.getView(probeId)).toBe(probe)
  await probe.refresh();return probe.isCompleteResult(1)
 })
 expect(read).toBe(true);expect(f.table.getView(probeId)).toBeUndefined();expect(Object.keys(f.table.views)).toEqual(before)
 await expect(withQueryView(f.view,'probe',probe=>{probeId=probe.viewId;throw Error('consumer failed')})).rejects.toThrow('consumer failed')
 expect(f.table.getView(probeId)).toBeUndefined();expect(Object.keys(f.table.views)).toEqual(before)
 expect(f.view.rows).toHaveLength(1)
})
it.each(['',' ','a@b'])('rejects invalid one-off query view name %j',async name=>{
 const f=fixture()
 await expect(withQueryView(f.view,name,()=>true)).rejects.toThrow('DATA_VIEW_QUERY_IDENTITY')
})
