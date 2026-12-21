import {afterEach,expect,it} from 'vitest'
import {DataSet} from '../../../dataset/dataset'
const sets:DataSet[]=[]
afterEach(()=>sets.splice(0).forEach(ds=>ds.destroy()))
async function fixture(value:unknown=0,assertIdentity:()=>void=()=>undefined,empty=false){
 const ds=DataSet.fromJson({scenarioId:'SPACE',tables:{Rows:{resourceType:'read-proof-test',resourceId:'source',columns:[{name:'key',type:'string'},{name:'value',type:'number'},{name:'optional',type:'string'},{name:'hidden',type:'string'},{name:'computed',type:'number',computeExpression:'1'}],views:{default:{queryConfig:{pagination:'none'}}}}}});sets.push(ds)
 const view=ds.getView('Rows')!
 view.bindQueryExecutor({executeQuery:async()=>({rows:empty?[]:[Object.freeze({key:'A',value,optional:undefined,hidden:'private'})],total:empty?0:1,resultPrimaryKey:'',assertIdentity,rowKey:()=>undefined,
  fieldAccess:()=>({read:'visible' as const,write:'denied' as const,component:'readonly' as const,required:false,writeMode:'readonly' as const}),readFieldAccess:(_row,field)=>field==='hidden'?'invisible':'visible',addActionState:()=> 'hidden',editActionState:()=> 'hidden',deleteActionState:()=> 'hidden',createChildActionState:()=> 'hidden',viewActionState:()=> 'enabled'})},{resource:{resourceType:'read-proof-test',resourceId:'source'}})
 await view.refresh();return{view,row:view.rows[0]!}
}
it('空闲只证明当前查询可用，不要求读全或代授动作权限', async () => {
  let current = true
  const {view} = await fixture(0, () => { if (!current) throw Error('ORIGINAL_RESOURCE_STALE') })
  expect(view.isCompleteResult()).toBe(false)
  expect(view.isIdleQueryResult()).toBe(true)
  expect(view.addActionState()).toBe('hidden')
  current = false
  expect(view.isIdleQueryResult()).toBe(false)
  current = true
  view.queryContext = {other: 'scope'}
  expect(view.isIdleQueryResult()).toBe(false)
  view.dataSet!.destroy()
  expect(view.isIdleQueryResult()).toBe(false)
})

it('captures only original visible formal values without exposing the private query context',async()=>{
 const f=await fixture(),proof=f.view.captureReadRow(f.row,['key','value','optional'])
 expect(typeof proof).toBe('function');expect(()=>proof()).not.toThrow();f.view.setCurrentRow(null);expect(()=>proof()).not.toThrow()
})
it.each(['input','value','replacement','presence'] as const)('refuses a changed %s before initial capture',async mode=>{
 const f=await fixture()
 if(mode==='input')f.view.queryContext={prefix:'different'}
 if(mode==='value')f.row['key']='B'
 if(mode==='replacement')f.view.rows.splice(0,1,{...f.row})
 if(mode==='presence')delete f.row['optional']
 await expect(async()=>f.view.captureReadRow(mode==='replacement'?f.view.rows[0]!:f.row,['key','optional'])).rejects.toThrow('DATA_VIEW_READ_ROW')
})
it('keeps the original proof after a new query replaces same-valued rows',async()=>{
 const f=await fixture(),proof=f.view.captureReadRow(f.row,['key'])
 await f.view.refresh();expect(()=>proof()).toThrow('DATA_VIEW_READ_ROW')
})
it.each(['hidden','missing','computed'])('refuses unreadable or local-derived field %s',async field=>{
 const f=await fixture();expect(()=>f.view.captureReadRow(f.row,[field])).toThrow('DATA_VIEW_READ_ROW')
})
it.each([{before:NaN,after:null},{before:{kept:undefined},after:{}}])('distinguishes native values that JSON serialization conflates',async({before,after})=>{
 const f=await fixture(before),proof=f.view.captureReadRow(f.row,['value'])
 f.row['value']=after;expect(()=>proof()).toThrow('DATA_VIEW_READ_ROW')
})
it('rejects a source field becoming a local computation',async()=>{
 const f=await fixture(),proof=f.view.captureReadRow(f.row,['key'])
 f.view.dataTable!.updateColumn('key',{computeExpression:'"derived"'});expect(()=>proof()).toThrow('DATA_VIEW_READ_ROW')
})
it('rechecks the original resource identity without acquiring a replacement query',async()=>{
 let current=true
 const f=await fixture(0,()=>{if(!current)throw Error('ORIGINAL_RESOURCE_STALE')})
 const proof=f.view.captureReadRow(f.row,['key']);current=false
 expect(()=>proof()).toThrow('ORIGINAL_RESOURCE_STALE')
 expect(()=>f.view.captureReadRow(f.row,['key'])).toThrow('ORIGINAL_RESOURCE_STALE')
})
it('captures an empty formal result and rejects even a same-value refresh',async()=>{
 const f=await fixture(0,()=>{},true)
 const proof=f.view.captureReadResult()
 expect(()=>proof()).not.toThrow()
 await f.view.refresh()
 expect(()=>proof()).toThrow('DATA_VIEW_READ_RESULT')
 expect(()=>f.view.captureReadResult()()).not.toThrow()
})
it('result proofs recheck original ownership and query inputs without granting row access',async()=>{
 let current=true
 const f=await fixture(0,()=>{if(!current)throw Error('ORIGINAL_RESOURCE_STALE')})
 const proof=f.view.captureReadResult()
 current=false;expect(()=>proof()).toThrow('ORIGINAL_RESOURCE_STALE')
 current=true;f.view.queryContext={other:'scope'}
 expect(()=>proof()).toThrow('DATA_VIEW_READ_RESULT')
 expect(()=>f.view.captureReadResult()).toThrow('DATA_VIEW_READ_RESULT')
})
