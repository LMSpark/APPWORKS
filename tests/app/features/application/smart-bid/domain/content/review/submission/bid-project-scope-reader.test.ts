import {expect,it,vi} from 'vitest'
import {DataSet,DataSpaceQueryContext,DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {bidProjectScopeScenarioViews,readBidProjectScope} from '@/views/features/application/smart-bid/collaboration/handoff/bid-project-scope-reader'

it('does not treat an unverified head pointer as an unformed baseline',async()=>{
 const projectRow:{id:string;projectId:string;stageRefs:string[];headRevisionId:string|null;activeBaselineId:string|null}={
  id:'P',projectId:'P',stageRefs:['STAGE-1'],headRevisionId:'HEAD',activeBaselineId:null,
 }
 const headRow={id:'HEAD',projectId:'P',status:'ADOPTED',snapshotHash:'a'.repeat(64),stageRef:'STAGE-1',baselineId:'BASELINE'}
 const views=bidProjectScopeScenarioViews({ContentProject:'id',ContentRevision:'id',Baseline:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{
  ContentProject:{
   modelBinding:{modelName:'ContentProject',modelId:'PROJECT-M'},
   columns:Object.keys(projectRow).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...views.ContentProject},
  },
  ContentRevision:{
   modelBinding:{modelName:'ContentRevision',modelId:'REVISION-M'},
   columns:Object.keys(headRow).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...views.ContentRevision},
  },
  Baseline:{
   modelBinding:{modelName:'Baseline',modelId:'BASELINE-M'},
   columns:['id','projectId','stageRef'].map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...views.Baseline},
  },
 }})
 try{
  const proof={r:[],e:[],h:[],m:[],d:false}
  const bind=(model:string,viewName:string,row:Record<string,unknown>|undefined,fail=false)=>{
   const view=ds.getView(model,viewName)
   if(!view)throw Error('TEST_SCOPE_VIEW_REQUIRED')
   const table=new DataSpaceQueryTable({scenarioId:'S',metaName:model})
   view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>{
    if(fail)throw Error('TEST_HEAD_QUERY_UNAVAILABLE')
    return new DataSpaceQueryContext({
     identity:table.identity,scope:viewName,readScope:()=>viewName,
     snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,
      Items:row?[{...row,lingma_sys_params:proof}]:[]}}}),
    })
   }})
   return view
  }
  bind('ContentProject','originalProjectScope',projectRow)
  bind('Baseline','originalProjectBaseline',undefined)
  bind('Baseline','originalHeadBaseline',undefined)
  bind('ContentRevision','originalProjectHead',headRow,true)
  const host={scenarioId:'S',projectId:'P',assertCurrent:()=>{},runtime:{
   resolveView:(key:string)=>key==='S@ContentProject@originalProjectScope'?ds.getView('ContentProject','originalProjectScope'):
    key==='S@ContentRevision@originalProjectHead'?ds.getView('ContentRevision','originalProjectHead'):
    key==='S@Baseline@originalProjectBaseline'?ds.getView('Baseline','originalProjectBaseline'):
    key==='S@Baseline@originalHeadBaseline'?ds.getView('Baseline','originalHeadBaseline'):undefined,
  }}
  await expect(readBidProjectScope(host)).resolves.toMatchObject({
   state:'REGISTERED',headRevisionId:'HEAD',headState:'UNVERIFIED',
   headBaselineId:null,headBaselineState:'UNVERIFIED',
  })
  projectRow.headRevisionId=null
  await expect(readBidProjectScope(host)).resolves.toMatchObject({
   state:'REGISTERED',headRevisionId:null,headState:'NOT_FORMED',
   headBaselineId:null,headBaselineState:'NOT_FORMED',
  })
 }finally{ds.destroy()}
})

it('reads the original project scope again without keeping the previous query proof',async()=>{
 const projectRow={id:'P',projectId:'P',stageRefs:['STAGE-1'],headRevisionId:null as string|null,activeBaselineId:null as string|null}
 const views=bidProjectScopeScenarioViews({ContentProject:'id',ContentRevision:'id',Baseline:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{
  ContentProject:{
   modelBinding:{modelName:'ContentProject',modelId:'PROJECT-M'},
   columns:Object.keys(projectRow).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...views.ContentProject},
  },
  ContentRevision:{
   modelBinding:{modelName:'ContentRevision',modelId:'REVISION-M'},
   columns:['id','projectId','status','snapshotHash','stageRef','baselineId'].map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...views.ContentRevision},
  },
  Baseline:{
   modelBinding:{modelName:'Baseline',modelId:'BASELINE-M'},
   columns:['id','projectId','stageRef'].map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...views.Baseline},
  },
 }})
 try{
  const proof={r:[],e:[],h:[],m:[],d:false}
  const bind=(model:string,viewName:string)=>{
   const view=ds.getView(model,viewName)
   if(!view)throw Error('TEST_SCOPE_VIEW_REQUIRED')
   const table=new DataSpaceQueryTable({scenarioId:'S',metaName:model})
   view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
    identity:table.identity,scope:viewName,readScope:()=>viewName,
    snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:model==='ContentProject'?1:0,
     Items:model==='ContentProject'?[{...projectRow,lingma_sys_params:proof}]:[]}}}),
   })})
  }
  bind('ContentProject','originalProjectScope')
  bind('Baseline','originalProjectBaseline')
  bind('Baseline','originalHeadBaseline')
  bind('ContentRevision','originalProjectHead')
  const host={scenarioId:'S',projectId:'P',assertCurrent:()=>{},runtime:{
   resolveView:(key:string)=>key==='S@ContentProject@originalProjectScope'?ds.getView('ContentProject','originalProjectScope'):
    key==='S@ContentRevision@originalProjectHead'?ds.getView('ContentRevision','originalProjectHead'):
    key==='S@Baseline@originalProjectBaseline'?ds.getView('Baseline','originalProjectBaseline'):
    key==='S@Baseline@originalHeadBaseline'?ds.getView('Baseline','originalHeadBaseline'):undefined,
  }}
  const opened=await readBidProjectScope(host)
  opened.assertCurrent()
  const next=await readBidProjectScope(host)
  expect(ds.getView('ContentProject','originalProjectScope')?.queryContext).toMatchObject({projectId:'P'})
  expect(next).toMatchObject({state:'REGISTERED',headState:'NOT_FORMED'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})

it('keeps the in-flight original head pointer and rejects a competing project scope read',async()=>{
 const projectRow={id:'P',projectId:'P',stageRefs:['STAGE-1'],headRevisionId:'HEAD',activeBaselineId:'BASELINE'}
 const headRow={id:'HEAD',projectId:'P',status:'ADOPTED',snapshotHash:'a'.repeat(64),stageRef:'STAGE-1',baselineId:'BASELINE'}
 const baselineRow={id:'BASELINE',projectId:'P',stageRef:'STAGE-1'}
 const views=bidProjectScopeScenarioViews({ContentProject:'id',ContentRevision:'id',Baseline:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{
  ContentProject:{
   modelBinding:{modelName:'ContentProject',modelId:'PROJECT-M'},
   columns:Object.keys(projectRow).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...views.ContentProject},
  },
  ContentRevision:{
   modelBinding:{modelName:'ContentRevision',modelId:'REVISION-M'},
   columns:Object.keys(headRow).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...views.ContentRevision},
  },
  Baseline:{
   modelBinding:{modelName:'Baseline',modelId:'BASELINE-M'},
   columns:['id','projectId','stageRef'].map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...views.Baseline},
  },
 }})
 const proof={r:[],e:[],h:[],m:[],d:false}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 const bind=(model:string,viewName:string,row:Record<string,unknown>,hang=false)=>{
  const view=ds.getView(model,viewName)
  if(!view)throw Error('TEST_SCOPE_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:model})
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>{
   if(hang)await pending
   return new DataSpaceQueryContext({
    identity:table.identity,scope:viewName,readScope:()=>viewName,
    snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:1,
     Items:[{...row,lingma_sys_params:proof}]}}}),
   })
  }})
  return view
 }
 const project=bind('ContentProject','originalProjectScope',projectRow)
 const head=bind('ContentRevision','originalProjectHead',headRow,true)
 bind('Baseline','originalProjectBaseline',baselineRow)
 bind('Baseline','originalHeadBaseline',baselineRow)
 const host={scenarioId:'S',projectId:'P',assertCurrent:()=>{},runtime:{
  resolveView:(key:string)=>key==='S@ContentProject@originalProjectScope'?ds.getView('ContentProject','originalProjectScope'):
   key==='S@ContentRevision@originalProjectHead'?ds.getView('ContentRevision','originalProjectHead'):
   key==='S@Baseline@originalProjectBaseline'?ds.getView('Baseline','originalProjectBaseline'):
   key==='S@Baseline@originalHeadBaseline'?ds.getView('Baseline','originalHeadBaseline'):undefined,
 }}
 try{
  const opened=readBidProjectScope(host).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(head.requestState).toBe(2))
  await expect(readBidProjectScope(host)).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(project.queryContext).toMatchObject({projectId:'P'})
  expect(head.queryContext).toMatchObject({projectId:'P',id:'HEAD'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_SCOPE_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
