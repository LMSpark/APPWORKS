import {expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {readContentApproval,readContentApprovals} from '@/views/features/application/smart-bid/authoring/model/review/content-approval-reader'
import {readApprovalCoverageEvidence} from '@/views/features/application/smart-bid/authoring/model/review/content-approval-coverage'
import {readContentReviewCoverage} from '@/views/features/application/smart-bid/authoring/model/review/content-review-coverage-reader'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('reads the original approval by exact identity and refuses an unreadable authority record',async()=>{
 const row={id:'A',projectId:'P',nodeId:'D',scope:'DOCUMENT',effectiveHash:'a'.repeat(64),revisionId:'R',approverId:'U',
  note:'',createdAt:'2026-11-18',actorKind:'HUMAN',authorityRef:'AUTH',decisionTraceRef:'TRACE'}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{Approval:{modelBinding:{modelId:'M',modelName:'Approval'},
  columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),views:{default:{},
   selectedContentApproval:{commitMode:'staged',queryConfig:{autoQuery:false},scopeFilter:{logic:'and',
    filters:[['projectId','projectId'],['id','approvalId']].map(([field,param])=>({
     field:field!,operator:'eq',value:{Type:'GetInputParam',ParamName:param},
    }))}}}}}})
 const view=ds.getView('Approval','selectedContentApproval')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'Approval'})
 let hidden=false
 const save=vi.fn(async()=>{throw Error('NO_WRITE')})
 view.bindQueryExecutor({save,executeQuery:async()=>new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
  snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[
   {...row,lingma_sys_params:{r:[],e:[],h:hidden?['authorityRef']:[],m:[],d:false}},
  ]}}})})})
 const host={runtime:{resolveView:(key:string)=>key==='S@Approval@selectedContentApproval'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  view.filterExpression={field:'scope',operator:'eq',value:'SECTION'}
  await expect(readContentApproval(host,'A')).rejects.toThrow('CONTENT_APPROVAL_VIEW_REQUIRED')
  view.filterExpression=undefined
  const approval=await readContentApproval(host,'A')
  expect(view.queryContext).toMatchObject({projectId:'P',approvalId:'A'})
  expect(approval).toMatchObject({revisionId:'R',nodeId:'D',effectiveHash:row.effectiveHash,requiresCurrentCoverageCheck:true})
  const original=async (decisionTraceRef:string)=>({projectId:'P',revisionId:'R',approvalRef:'A',authorityRef:'AUTH',decisionTraceRef,
   approvalEffectiveHash:row.effectiveHash,
   approvedTargets:[{kind:'FILE',targetId:'FILE-1',effectiveHash:'b'.repeat(64),versionHash:'c'.repeat(64)}],assertCurrent:()=>{}})
  const coverage=await readApprovalCoverageEvidence(approval,original)
  expect(coverage.evidence).toEqual([{kind:'FILE',targetId:'FILE-1',effectiveHash:'b'.repeat(64),versionHash:'c'.repeat(64),approvalRef:'A'}])
  const target={kind:'FILE' as const,targetId:'FILE-1',effectiveHash:'b'.repeat(64),versionHash:'c'.repeat(64),requiredUseIds:['PRICE']}
  const selection={projectId:'P',revisionId:'CURRENT',targets:[target],assertCurrent:()=>{}}
  const readChecks=async()=>({projectId:'P',revisionId:'CURRENT',completed:[{...target,checkRef:'CHECK',
   checkedUses:[{id:'PRICE',useCheckRef:'USE'}]}],findings:[],assertCurrent:()=>{}})
  const review=await readContentReviewCoverage(selection,[coverage],readChecks)
  expect(review.complete).toBe(true)
  const finding:{kind:'FILE';targetId:string;effectiveHash:string;id:string;severity:'BLOCK';status:'RESOLVED'|'OPEN'}=
   {...target,id:'F',severity:'BLOCK',status:'RESOLVED'}
  const checked={...await readChecks(),findings:[finding]}
  const approvals=[coverage]
  const verified=await readContentReviewCoverage(selection,approvals,async()=>checked)
  expect(verified.complete).toBe(true)
  finding.status='OPEN'
  expect.soft(verified.assertCurrent).toThrow('CONTENT_REVIEW_COVERAGE_STALE')
  finding.status='RESOLVED'
  target.requiredUseIds.push('NEW')
  expect.soft(verified.assertCurrent).toThrow('CONTENT_REVIEW_COVERAGE_STALE')
  target.requiredUseIds.pop()
  approvals.pop()
  expect.soft(verified.assertCurrent).toThrow('CONTENT_REVIEW_COVERAGE_STALE')
  const unchecked=await readContentReviewCoverage(selection,[coverage],async()=>({...await readChecks(),completed:[]}))
  expect(unchecked.items[0]?.state).toBe('CHECK_REQUIRED')
  const blocked=await readContentReviewCoverage(selection,[coverage],async()=>({...await readChecks(),
   findings:[{...target,id:'FINDING',severity:'BLOCK',status:'OPEN'}]}))
  expect(blocked.items[0]?.state).toBe('BLOCKED')
  await expect(readContentReviewCoverage(selection,[coverage],async()=>({...await readChecks(),revisionId:'R'})))
   .rejects.toThrow('CONTENT_REVIEW_CHECK_REVISION')
  await expect(readApprovalCoverageEvidence(approval,async ref=>({...await original(ref),authorityRef:'OTHER'})))
   .rejects.toThrow('CONTENT_APPROVAL_TRACE_MISMATCH')
  await expect(readApprovalCoverageEvidence(approval,async ref=>({...await original(ref),
   approvedTargets:[{kind:'FIELD',targetId:'F',effectiveHash:'b'.repeat(64),versionHash:'c'.repeat(64)}]}))).rejects.toThrow('CONTENT_APPROVAL_TRACE_SCOPE')
  hidden=true
  await expect(readContentApproval(host,'A')).rejects.toThrow('DATA_VIEW_READ_ROW')
  expect(()=>approval.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(()=>coverage.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(()=>review.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(save).not.toHaveBeenCalled()
 }finally{ds.destroy()}
})

it('retains joint proof of the requested approval decisions for one project and query generation',async()=>{
 const shared={projectId:'P',nodeId:'D',scope:'DOCUMENT',effectiveHash:'a'.repeat(64),revisionId:'R',approverId:'U',
  note:'',createdAt:'2026-11-18',actorKind:'HUMAN',authorityRef:'AUTH'}
 const rows=['B','A'].map(id=>({...shared,id,decisionTraceRef:`TRACE-${id}`}))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{Approval:{modelBinding:{modelId:'M',modelName:'Approval'},
  columns:Object.keys(rows[0]!).map(name=>({name,isPrimaryKey:name==='id'})),views:{default:{},
   selectedContentApprovals:{commitMode:'staged',queryConfig:{autoQuery:false,allPages:true,pagination:'paged'},
    scopeFilter:{logic:'and',filters:[{field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}}]}}}}}})
 const view=ds.getView('Approval','selectedContentApprovals')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'Approval'})
 const executeQuery=vi.fn(async()=>new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
  snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
   ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }))}}})}))
 view.bindQueryExecutor({executeQuery,save:async()=>{throw Error('NO_WRITE')}})
 const host={runtime:{resolveView:(key:string)=>key==='S@Approval@selectedContentApprovals'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const approvals=await readContentApprovals(host,['A','B'])
  expect(approvals.map(item=>item.approvalRef)).toEqual(['A','B'])
  expect(executeQuery).toHaveBeenCalledOnce()
  const proofs=await Promise.all(approvals.map(approval=>readApprovalCoverageEvidence(approval,async decisionTraceRef=>({
   projectId:'P',revisionId:'R',approvalRef:approval.approvalRef,authorityRef:'AUTH',decisionTraceRef,
   approvalEffectiveHash:shared.effectiveHash,approvedTargets:[
    {kind:'FILE',targetId:decisionTraceRef,effectiveHash:'b'.repeat(64),versionHash:'c'.repeat(64)},
   ],assertCurrent:()=>{},
  }))))
  expect(proofs.map(proof=>proof.evidence[0]?.targetId)).toEqual(['TRACE-A','TRACE-B'])
  for(const proof of proofs)expect(()=>proof.assertCurrent()).not.toThrow()
  rows[0]!.projectId='OTHER'
  await expect(readContentApprovals(host,['A','B'])).rejects.toThrow('CONTENT_APPROVAL_UNAVAILABLE')
  for(const proof of proofs)expect(()=>proof.assertCurrent()).toThrow()
 }finally{ds.destroy()}
})

it('reads a second approval on the same original view without keeping the previous approval identity',async()=>{
 const rows=[{id:'A',projectId:'P',nodeId:'D',scope:'DOCUMENT',effectiveHash:'a'.repeat(64),revisionId:'R',approverId:'U',
  note:'',createdAt:'2026-11-18',actorKind:'HUMAN',authorityRef:'AUTH',decisionTraceRef:'TRACE-A'},
  {id:'B',projectId:'P',nodeId:'D',scope:'DOCUMENT',effectiveHash:'b'.repeat(64),revisionId:'R',approverId:'U',
  note:'',createdAt:'2026-11-18',actorKind:'HUMAN',authorityRef:'AUTH',decisionTraceRef:'TRACE-B'}]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{Approval:{modelBinding:{modelId:'M',modelName:'Approval'},
  columns:Object.keys(rows[0]!).map(name=>({name,isPrimaryKey:name==='id'})),views:{default:{},
   selectedContentApproval:{commitMode:'staged',queryConfig:{autoQuery:false},scopeFilter:{logic:'and',
    filters:[['projectId','projectId'],['id','approvalId']].map(([field,param])=>({
     field:field!,operator:'eq',value:{Type:'GetInputParam',ParamName:param},
    }))}}}}}})
 const view=ds.getView('Approval','selectedContentApproval')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'Approval'})
 const save=vi.fn(async()=>{throw Error('NO_WRITE')})
 view.bindQueryExecutor({save,executeQuery:async(_view,params)=>{
  const row=rows.find(item=>item.id===params.context?.['approvalId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@Approval@selectedContentApproval'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const first=await readContentApproval(host,'A')
  first.assertCurrent()
  const second=await readContentApproval(host,'B')
  expect(view.queryContext).toMatchObject({projectId:'P',approvalId:'B'})
  expect(second.approvalRef).toBe('B')
  expect(()=>first.assertCurrent()).toThrow()
  second.assertCurrent()
  expect(save).not.toHaveBeenCalled()
 }finally{ds.destroy()}
})
it('keeps the in-flight original approval and rejects a competing approval read',async()=>{
 const rows=[{id:'A',projectId:'P',nodeId:'D',scope:'DOCUMENT',effectiveHash:'a'.repeat(64),revisionId:'R',approverId:'U',
  note:'',createdAt:'2026-11-18',actorKind:'HUMAN',authorityRef:'AUTH',decisionTraceRef:'TRACE-A'},
  {id:'B',projectId:'P',nodeId:'D',scope:'DOCUMENT',effectiveHash:'b'.repeat(64),revisionId:'R',approverId:'U',
  note:'',createdAt:'2026-11-18',actorKind:'HUMAN',authorityRef:'AUTH',decisionTraceRef:'TRACE-B'}]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{Approval:{modelBinding:{modelId:'M',modelName:'Approval'},
  columns:Object.keys(rows[0]!).map(name=>({name,isPrimaryKey:name==='id'})),views:{default:{},
   selectedContentApproval:{commitMode:'staged',queryConfig:{autoQuery:false},scopeFilter:{logic:'and',
    filters:[['projectId','projectId'],['id','approvalId']].map(([field,param])=>({
     field:field!,operator:'eq',value:{Type:'GetInputParam',ParamName:param},
    }))}}}}}})
 const view=ds.getView('Approval','selectedContentApproval')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'Approval'})
 const query=vi.fn(async(_view,params)=>{
  const row=rows.find(item=>item.id===params.context?.['approvalId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:query})
 const host={runtime:{resolveView:(key:string)=>key==='S@Approval@selectedContentApproval'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=rows.find(item=>item.id===params.context?.['approvalId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readContentApproval(host,'A').catch(error=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readContentApproval(host,'B')).rejects.toThrow('CONTENT_APPROVAL_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',approvalId:'A'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  result.assertCurrent()
  expect(result.approvalRef).toBe('A')
 }finally{release();ds.destroy()}
})

it('batch-reads a second approval set without keeping the previous id filter',async()=>{
 const shared={projectId:'P',nodeId:'D',scope:'DOCUMENT',effectiveHash:'a'.repeat(64),revisionId:'R',approverId:'U',
  note:'',createdAt:'2026-11-18',actorKind:'HUMAN',authorityRef:'AUTH'}
 const catalog=['A','B','C'].map(id=>({...shared,id,decisionTraceRef:`TRACE-${id}`}))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{Approval:{modelBinding:{modelId:'M',modelName:'Approval'},
  columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),views:{default:{},
   selectedContentApprovals:{commitMode:'staged',queryConfig:{autoQuery:false,allPages:true,pagination:'paged'},
    scopeFilter:{logic:'and',filters:[{field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}}]}}}}}})
 const view=ds.getView('Approval','selectedContentApprovals')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'Approval'})
 const executeQuery=vi.fn(async(_view,params)=>{
  const requested=new Set<string>()
  const collect=(node:unknown)=>{
   if(node===null||typeof node!=='object')return
   const item=node as {logic?:unknown;filters?:unknown;field?:unknown;value?:unknown}
   if(Array.isArray(item.filters)){for(const child of item.filters)collect(child);return}
   if(item.field==='id'&&typeof item.value==='string')requested.add(item.value)
  }
  collect(params.filter)
  const rows=catalog.filter(item=>requested.has(item.id))
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 })
 view.bindQueryExecutor({executeQuery,save:async()=>{throw Error('NO_WRITE')}})
 const host={runtime:{resolveView:(key:string)=>key==='S@Approval@selectedContentApprovals'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const first=await readContentApprovals(host,['A','B'])
  expect(first.map(item=>item.approvalRef)).toEqual(['A','B'])
  const second=await readContentApprovals(host,['C'])
  expect(second.map(item=>item.approvalRef)).toEqual(['C'])
  expect(JSON.stringify(view.filterExpression)).toContain('"C"')
  expect(JSON.stringify(view.filterExpression)).not.toContain('"A"')
  expect(()=>first[0]?.assertCurrent()).toThrow()
  second[0]?.assertCurrent()
 }finally{ds.destroy()}
})
