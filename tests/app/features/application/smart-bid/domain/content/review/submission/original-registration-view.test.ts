import {expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {originalRegistrationView,readOriginalRegistrationView} from '@/views/features/application/smart-bid/authority/original-registration-view'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

function setup(options:{count?:number;incomplete?:boolean;hidden?:string;masked?:string}={}){
 const first={id:'ROW',projectId:'P',grantId:'GRANT',requestKey:'Q',status:'REGISTERED'}
 const second={...first,id:'ROW2',grantId:'GRANT2',requestKey:'Q2'}
 const catalog=[first,second]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{AuthorityGrant:{
  modelBinding:{modelId:'G',modelName:'AuthorityGrant'},
  columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalRegistration:originalRegistrationView('id',['projectId','grantId','requestKey'],['status'])},
 }}})
 const view=ds.getView('AuthorityGrant','originalRegistration'),table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AuthorityGrant'})
 if(!view)throw Error('TEST_ORIGINAL_REGISTRATION_VIEW_REQUIRED')
 const query=vi.fn(async(_view,params)=>{
  const row=catalog.find(item=>item.grantId===params.context?.['grantId']&&item.requestKey===params.context?.['requestKey'])
  const items=row?[{...row,lingma_sys_params:{r:[],e:[],h:options.hidden?[options.hidden]:[],
   m:options.masked?[options.masked]:[],d:false}}]:[]
  return new DataSpaceQueryContext({identity:table.identity,scope:'grant',readScope:()=>'grant',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{
    ...(options.incomplete?{}:{Count:options.count??items.length}),Items:options.count===2&&row?[{
     ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
    },{...row,id:'ROW-DUP',lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]:items,
   }}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:query})
 let active=true
 const host={scenarioId:'S',runtime:{resolveView:(key:string)=>key==='S@AuthorityGrant@originalRegistration'?view:undefined},
  assertCurrent:()=>{if(!active)throw Error('HOST_STALE')}}
 return {ds,view,query,host,first,expire:()=>{active=false}}
}

it('keeps the in-flight original registration and rejects a competing object read',async()=>{
 const scoped=setup()
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 scoped.query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=params.context?.['grantId']==='GRANT'?scoped.first:undefined
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AuthorityGrant'})
  return new DataSpaceQueryContext({identity:table.identity,scope:'grant',readScope:()=>'grant',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const first=readOriginalRegistrationView(scoped.host,{model:'AuthorityGrant'},
   {projectId:'P',grantId:'GRANT',requestKey:'Q'}).catch(error=>error)
  await vi.waitFor(()=>expect(scoped.query).toHaveBeenCalledOnce())
  await expect(readOriginalRegistrationView(scoped.host,{model:'AuthorityGrant'},
   {projectId:'P',grantId:'GRANT2',requestKey:'Q2'})).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(scoped.view.queryContext).toMatchObject({projectId:'P',grantId:'GRANT',requestKey:'Q'})
  release()
  const opened=await first
  if(opened instanceof Error)throw opened
  expect(opened.row).toMatchObject({grantId:'GRANT',requestKey:'Q'})
  opened.assertCurrent()
 }finally{release();scoped.ds.destroy()}
})

it('rejects leftover filters, incomplete dumps, hidden keys and released hosts',async()=>{
 const leftover=setup()
 try{
  leftover.view.filterExpression={field:'id',operator:'eq',value:'ROW'}
  await expect(readOriginalRegistrationView(leftover.host,{model:'AuthorityGrant'},
   {projectId:'P',grantId:'GRANT',requestKey:'Q'})).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(leftover.query).not.toHaveBeenCalled()
 }finally{leftover.ds.destroy()}
 const incomplete=setup({incomplete:true})
 try{
  await expect(readOriginalRegistrationView(incomplete.host,{model:'AuthorityGrant'},
   {projectId:'P',grantId:'GRANT',requestKey:'Q'})).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
 }finally{incomplete.ds.destroy()}
 const duplicate=setup({count:2})
 try{
  await expect(readOriginalRegistrationView(duplicate.host,{model:'AuthorityGrant'},
   {projectId:'P',grantId:'GRANT',requestKey:'Q'})).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
 }finally{duplicate.ds.destroy()}
 const hidden=setup({hidden:'status'})
 try{
  const read=await readOriginalRegistrationView(hidden.host,{model:'AuthorityGrant'},
   {projectId:'P',grantId:'GRANT',requestKey:'Q'})
  expect(()=>read.captureFields(['status'])()).toThrow()
 }finally{hidden.ds.destroy()}
 const hiddenKey=setup({hidden:'grantId'})
 try{
  const read=await readOriginalRegistrationView(hiddenKey.host,{model:'AuthorityGrant'},
   {projectId:'P',grantId:'GRANT',requestKey:'Q'})
  const row=read.row
  expect(row).toMatchObject({grantId:'GRANT'})
  if(!row)throw Error('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(hiddenKey.view.fieldAccess(row,'grantId').read).toBe('invisible')
  expect(()=>read.captureFields(['status'])()).toThrow()
 }finally{hiddenKey.ds.destroy()}
 const maskedKey=setup({masked:'grantId'})
 try{
  const read=await readOriginalRegistrationView(maskedKey.host,{model:'AuthorityGrant'},
   {projectId:'P',grantId:'GRANT',requestKey:'Q'})
  const row=read.row
  expect(row).toMatchObject({grantId:'GRANT'})
  if(!row)throw Error('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(maskedKey.view.fieldAccess(row,'grantId').read).toBe('masked')
  expect(()=>read.captureFields(['status'])()).toThrow()
 }finally{maskedKey.ds.destroy()}
 const stale=setup()
 try{
  const read=await readOriginalRegistrationView(stale.host,{model:'AuthorityGrant'},
   {projectId:'P',grantId:'GRANT',requestKey:'Q'})
  read.assertCurrent()
  stale.expire()
  expect(()=>read.assertCurrent()).toThrow('HOST_STALE')
 }finally{stale.ds.destroy()}
})
