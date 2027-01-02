import {expect,it,vi} from 'vitest'
import {preparePaperPackingRecord,reviewPaperSubmissionPackage} from '@/views/features/application/smart-bid/domain/content/review/paper-submission-package'
import {DataSet} from '@spark-appworks/spark-data'
import {assessSubmissionPackageRelease,bindPackageSignatureCoverage,readPackageSignatureChecks} from '@/views/features/application/smart-bid/authoring/model/review/package/content-package-release'
import {createContentSubmissionScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host'
import script from '@/views/features/application/smart-bid/authoring/page13/script.js?raw'
import {readRegisteredPaperPacking,reviewRegisteredPaperSubmissionPackage} from '@/views/features/application/smart-bid/authoring/model/review/package/content-paper-submission-package-reader'
import {contentDeliveryPackageScenarioViews,contentPackageSignatureScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-scenario-views'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('checks the actual seal, version and number of copies while retaining partial observations',()=>{
 let witnessCurrent=true
 const scope={projectId:'P',packageId:'PKG',sealRef:'SEAL',selectionHash:'a'.repeat(64)}
 const members=[{position:'商务册',paperRef:'BOOK',versionRef:'V1',copies:2},
  {position:'技术册',paperRef:'TECH',versionRef:'V1',copies:1}]
 const source={frozen:{...scope,members,assertCurrent:()=>{}},packed:{...scope,packingRef:'PACK',members,assertCurrent:()=>{}},
  observed:{...scope,witnessRef:'WITNESS',complete:true,members,assertCurrent:()=>{if(!witnessCurrent)throw Error('WITNESS_STALE')}}}
 expect(preparePaperPackingRecord(source.frozen,source.packed).record).toEqual({...scope,packingRef:'PACK',members})
 expect(()=>preparePaperPackingRecord(source.frozen,{...source.packed,members:members.slice(1)}))
  .toThrow('PAPER_PACKING_MEMBERS')
 expect(()=>preparePaperPackingRecord(source.frozen,{...source.packed,selectionHash:'b'.repeat(64)}))
  .toThrow('PAPER_PACKING_SCOPE')
 expect(reviewPaperSubmissionPackage(scope,source)).toMatchObject({membershipMatches:true,packingRef:'PACK',witnessRef:'WITNESS'})
 const observed={...source.observed,complete:false,members:[{...members[0],position:'商务册',paperRef:'BOOK',versionRef:'V2',copies:1}]}
 const partial=reviewPaperSubmissionPackage(scope,{...source,observed})
 expect(partial).toMatchObject({membershipMatches:false,members:[
  {position:'商务册',issues:['OBSERVED_VERSION_MISMATCH','COPY_COUNT_MISMATCH'],observed:{copies:1}},
  {position:'技术册',issues:['COUNT_PENDING'],observed:null},
 ]})
 expect(reviewPaperSubmissionPackage(scope,{...source,observed:{...observed,complete:true}}).members[1]?.issues)
  .toEqual(['MEMBER_MISSING'])
 expect(reviewPaperSubmissionPackage(scope,{...source,packed:{...source.packed,members:[]},observed}).members[0]?.issues)
  .toEqual(['PACKING_RECORD_MISSING','OBSERVED_VERSION_MISMATCH','COPY_COUNT_MISMATCH'])
 expect(()=>reviewPaperSubmissionPackage(scope,{...source,observed:{...observed,sealRef:'OTHER'}}))
  .toThrow('PAPER_SUBMISSION_PACKAGE_SCOPE')
 witnessCurrent=false
 expect(()=>partial.assertCurrent()).toThrow('WITNESS_STALE')
})

it('opens the original paper packing record before asking for same-seal witness evidence',async()=>{
 const scope={projectId:'P',packageId:'PKG',sealRef:'SEAL',selectionHash:'a'.repeat(64)}
 const members=[{position:'册',paperRef:'BOOK',versionRef:'V1',copies:1}]
 const row={id:'PKG',projectId:'P',packingRequestRef:'Q',format:'PAPER',sealRef:scope.sealRef,packageHash:'b'.repeat(64),
  selectionHash:scope.selectionHash,packingRef:'PACK',packed:members}
 const {SubmissionPackage}=contentDeliveryPackageScenarioViews({DeliveryManifest:'id',SubmissionPackage:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SubmissionPackage:{
  modelBinding:{modelId:'M',modelName:'SubmissionPackage'},
  columns:Object.keys(row).map(name=>({name,type:name==='packed'?'object':'string',isPrimaryKey:name==='id'})),
  views:{default:{},originalPackedPaper:SubmissionPackage.originalPackedPaper,
   originalPackedPaperByRequest:SubmissionPackage.originalPackedPaperByRequest},
 }}})
 const view=ds.getView('SubmissionPackage','originalPackedPaper')
 const requestView=ds.getView('SubmissionPackage','originalPackedPaperByRequest')
 if(!view||!requestView)throw Error('TEST_PAPER_PACKAGE_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionPackage'})
 const hidden=false
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'paper',readScope:()=> 'paper',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:hidden?['packed']:[],m:[],d:false}}]}}}),
 })})
 const found=false
 requestView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>{
  expect(requestView.queryContext).toMatchObject({projectId:'P',packingRequestRef:'Q',format:'PAPER'})
  return new DataSpaceQueryContext({
  identity:table.identity,scope:'paper-request',readScope:()=> 'paper-request',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:found?1:0,Items:found?[{...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]:[]}}}),
  })
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@SubmissionPackage@originalPackedPaper'?view:
  key==='S@SubmissionPackage@originalPackedPaperByRequest'?requestView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const input={packageId:'PKG',packingRequestRef:'Q'}
 const readWitness=vi.fn(async()=>({...scope,witnessRef:'W',complete:true,members,assertCurrent:host.assertCurrent}))
 const readFrozen=vi.fn(async()=>({...scope,members,assertCurrent:host.assertCurrent}))
 const requirements=[{kind:'SELECTION_USE',targetId:'SELECTION'},{kind:'APPROVAL',targetId:'APPROVAL'},
  {kind:'SIGNATURE',targetId:'SIGNATURE'}] as const
 const rules={...scope,packageHash:row.packageHash,requirements,assertCurrent:host.assertCurrent}
 const evidence=requirements.map(requirement=>({...requirement,...scope,packageHash:row.packageHash,
  evidenceRef:requirement.targetId,accepted:true,assertCurrent:host.assertCurrent}))
 const readPackageRelease=vi.fn(async()=>({rules,evidence}))
  const page=createContentSubmissionScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
   paperEvidence:{readFrozen,readWitness},readPackageRelease,
   readPaperPackingSelection:async()=>({selectionRef:'PAPER',state:'RECOVER',frozen:{...scope,members,assertCurrent:host.assertCurrent},
    packingRequestRef:input.packingRequestRef}),
  })
  const signal=new AbortController().signal,showAlert=vi.fn(async()=>{})
  view.filterExpression={field:'id',operator:'eq',value:'OTHER'}
  await expect(readRegisteredPaperPacking(host,input)).rejects.toThrow('PAPER_SUBMISSION_ORIGINAL_VIEW_REQUIRED')
  view.filterExpression=undefined
  await expect(page.invoke('content.submission.preparePaperPacking',{selectionRef:'OTHER'},signal))
   .rejects.toThrow('SUBMISSION_PAGE_PACKING_SCOPE')
})

it('reads a second original paper packing without keeping the previous packing identity',async()=>{
 const members=[{position:'册',paperRef:'BOOK',versionRef:'V1',copies:1}]
 const first={id:'PKG',projectId:'P',packingRequestRef:'Q',format:'PAPER',sealRef:'SEAL',packageHash:'b'.repeat(64),
  selectionHash:'a'.repeat(64),packingRef:'PACK',packed:members}
 const second={...first,id:'PKG2',packingRequestRef:'Q2',sealRef:'SEAL2',packageHash:'c'.repeat(64),
  selectionHash:'d'.repeat(64),packingRef:'PACK2'}
 const catalog=[first,second]
 const {SubmissionPackage}=contentDeliveryPackageScenarioViews({DeliveryManifest:'id',SubmissionPackage:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SubmissionPackage:{
  modelBinding:{modelId:'M',modelName:'SubmissionPackage'},
  columns:Object.keys(first).map(name=>({name,type:name==='packed'?'object':'string',isPrimaryKey:name==='id'})),
  views:{default:{},originalPackedPaper:SubmissionPackage.originalPackedPaper},
 }}})
 const view=ds.getView('SubmissionPackage','originalPackedPaper')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionPackage'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['packageId']&&item.packingRequestRef===params.context?.['packingRequestRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'paper',readScope:()=>'paper',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@SubmissionPackage@originalPackedPaper'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readRegisteredPaperPacking(host,{packageId:'PKG',packingRequestRef:'Q'})
  opened.packed.assertCurrent()
  const next=await readRegisteredPaperPacking(host,{packageId:'PKG2',packingRequestRef:'Q2'})
  expect(view.queryContext).toMatchObject({projectId:'P',packageId:'PKG2',packingRequestRef:'Q2'})
  expect(next.packageHash).toBe(second.packageHash)
  expect(()=>opened.packed.assertCurrent()).toThrow()
  next.packed.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original paper packing and rejects a competing packing read',async()=>{
 const members=[{position:'册',paperRef:'BOOK',versionRef:'V1',copies:1}]
 const first={id:'PKG',projectId:'P',packingRequestRef:'Q',format:'PAPER',sealRef:'SEAL',packageHash:'b'.repeat(64),
  selectionHash:'a'.repeat(64),packingRef:'PACK',packed:members}
 const second={...first,id:'PKG2',packingRequestRef:'Q2',sealRef:'SEAL2',packageHash:'c'.repeat(64),
  selectionHash:'d'.repeat(64),packingRef:'PACK2'}
 const catalog=[first,second]
 const {SubmissionPackage}=contentDeliveryPackageScenarioViews({DeliveryManifest:'id',SubmissionPackage:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SubmissionPackage:{
  modelBinding:{modelId:'M',modelName:'SubmissionPackage'},
  columns:Object.keys(first).map(name=>({name,type:name==='packed'?'object':'string',isPrimaryKey:name==='id'})),
  views:{default:{},originalPackedPaper:SubmissionPackage.originalPackedPaper},
 }}})
 const view=ds.getView('SubmissionPackage','originalPackedPaper')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionPackage'})
 const query=vi.fn(async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['packageId']&&item.packingRequestRef===params.context?.['packingRequestRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'paper',readScope:()=>'paper',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:query})
 const host={runtime:{resolveView:(key:string)=>key==='S@SubmissionPackage@originalPackedPaper'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=catalog.find(item=>item.id===params.context?.['packageId']&&item.packingRequestRef===params.context?.['packingRequestRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'paper',readScope:()=>'paper',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readRegisteredPaperPacking(host,{packageId:'PKG',packingRequestRef:'Q'}).catch(error=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readRegisteredPaperPacking(host,{packageId:'PKG2',packingRequestRef:'Q2'}))
   .rejects.toThrow('PAPER_SUBMISSION_ORIGINAL_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',packageId:'PKG',packingRequestRef:'Q'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  result.packed.assertCurrent()
  expect(result.packageHash).toBe(first.packageHash)
 }finally{release();ds.destroy()}
})

it('reads a second original package signature set without keeping the previous package identity',async()=>{
 const hash='a'.repeat(64),nextHash='c'.repeat(64)
 const pack={projectId:'P',packageId:'PKG',packageHash:hash,selectionHash:hash}
 const nextPack={projectId:'P',packageId:'PKG2',packageHash:nextHash,selectionHash:nextHash}
 const first={...pack,id:'SIG',targetId:'T',signerRef:'S',positionRef:'POS',verificationRef:'V',valid:true}
 const second={...nextPack,id:'SIG2',targetId:'T2',signerRef:'S2',positionRef:'POS2',verificationRef:'V2',valid:true}
 const catalog=[first,second]
 const {packageSignatureChecks}=contentPackageSignatureScenarioViews('id')
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SignatureRecord:{
  modelBinding:{modelId:'M',modelName:'SignatureRecord'},
  columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id',...(name==='valid'?{type:'boolean' as const}:{})})),
  views:{default:{},packageSignatureChecks},
 }}})
 const view=ds.getView('SignatureRecord','packageSignatureChecks')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SignatureRecord'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.packageId===params.context?.['packageId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@SignatureRecord@packageSignatureChecks'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readPackageSignatureChecks(host,pack,['SIG'])
  opened[0]?.assertCurrent()
  const next=await readPackageSignatureChecks(host,nextPack,['SIG2'])
  expect(view.queryContext).toMatchObject({projectId:'P',packageId:'PKG2',packageHash:nextHash,selectionHash:nextHash})
  expect(next[0]).toMatchObject({signatureRef:'SIG2',packageId:'PKG2'})
  expect(()=>opened[0]?.assertCurrent()).toThrow()
  next[0]?.assertCurrent()
 }finally{ds.destroy()}
})
it('batch-reads a second package signature set without keeping the previous signature filter',async()=>{
 const hash='a'.repeat(64)
 const pack={projectId:'P',packageId:'PKG',packageHash:hash,selectionHash:hash}
 const catalog=['SIG','SIG2','SIG3'].map((id,index)=>({...pack,id,targetId:`T${index+1}`,signerRef:`S${index+1}`,
  positionRef:`POS${index+1}`,verificationRef:`V${index+1}`,valid:true}))
 const {packageSignatureChecks}=contentPackageSignatureScenarioViews('id')
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SignatureRecord:{
  modelBinding:{modelId:'M',modelName:'SignatureRecord'},
  columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id',...(name==='valid'?{type:'boolean' as const}:{})})),
  views:{default:{},packageSignatureChecks},
 }}})
 const view=ds.getView('SignatureRecord','packageSignatureChecks')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SignatureRecord'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const requested=new Set<string>()
  const collect=(node:unknown)=>{
   if(node===null||typeof node!=='object')return
   if('filters' in node&&Array.isArray(node.filters)){for(const child of node.filters)collect(child);return}
   if('field' in node&&node.field==='id'&&'value' in node&&typeof node.value==='string')requested.add(node.value)
  }
  collect(params.filter)
  const rows=catalog.filter(item=>requested.has(item.id)&&item.packageId===params.context?.['packageId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@SignatureRecord@packageSignatureChecks'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const first=await readPackageSignatureChecks(host,pack,['SIG','SIG2'])
  expect(first.map(item=>item.signatureRef)).toEqual(['SIG','SIG2'])
  const second=await readPackageSignatureChecks(host,pack,['SIG3'])
  expect(second.map(item=>item.signatureRef)).toEqual(['SIG3'])
  expect(JSON.stringify(view.filterExpression)).toContain('"SIG3"')
  expect(JSON.stringify(view.filterExpression)).not.toContain('"SIG"')
  expect(()=>first[0]?.assertCurrent()).toThrow()
  second[0]?.assertCurrent()
 }finally{ds.destroy()}
})
it('rejects a complete package signature dump that omits a requested signature',async()=>{
 const hash='a'.repeat(64)
 const pack={projectId:'P',packageId:'PKG',packageHash:hash,selectionHash:hash}
 const row={...pack,id:'SIG',targetId:'T',signerRef:'S',positionRef:'POS',verificationRef:'V',valid:true}
 const {packageSignatureChecks}=contentPackageSignatureScenarioViews('id')
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SignatureRecord:{
  modelBinding:{modelId:'M',modelName:'SignatureRecord'},
  columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id',...(name==='valid'?{type:'boolean' as const}:{})})),
  views:{default:{},packageSignatureChecks},
 }}})
 const view=ds.getView('SignatureRecord','packageSignatureChecks')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SignatureRecord'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=>'q',
  snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{
   ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }]}}}),
 })})
 const host={runtime:{resolveView:(key:string)=>key==='S@SignatureRecord@packageSignatureChecks'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  await expect(readPackageSignatureChecks(host,pack,['SIG','SIG2'])).rejects.toThrow('SUBMISSION_PACKAGE_SIGNATURE_INCOMPLETE')
 }finally{ds.destroy()}
})
it('keeps the in-flight original package signatures and rejects a competing signature read',async()=>{
 const hash='a'.repeat(64),nextHash='c'.repeat(64)
 const pack={projectId:'P',packageId:'PKG',packageHash:hash,selectionHash:hash}
 const nextPack={projectId:'P',packageId:'PKG2',packageHash:nextHash,selectionHash:nextHash}
 const first={...pack,id:'SIG',targetId:'T',signerRef:'S',positionRef:'POS',verificationRef:'V',valid:true}
 const second={...nextPack,id:'SIG2',targetId:'T2',signerRef:'S2',positionRef:'POS2',verificationRef:'V2',valid:true}
 const catalog=[first,second]
 const {packageSignatureChecks}=contentPackageSignatureScenarioViews('id')
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SignatureRecord:{
  modelBinding:{modelId:'M',modelName:'SignatureRecord'},
  columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id',...(name==='valid'?{type:'boolean' as const}:{})})),
  views:{default:{},packageSignatureChecks},
 }}})
 const view=ds.getView('SignatureRecord','packageSignatureChecks')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SignatureRecord'})
 const query=vi.fn(async(_view,params)=>{
  const row=catalog.find(item=>item.packageId===params.context?.['packageId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:query})
 const host={runtime:{resolveView:(key:string)=>key==='S@SignatureRecord@packageSignatureChecks'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=catalog.find(item=>item.packageId===params.context?.['packageId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readPackageSignatureChecks(host,pack,['SIG']).catch(error=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readPackageSignatureChecks(host,nextPack,['SIG2'])).rejects.toThrow('SUBMISSION_PACKAGE_SIGNATURE_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',packageId:'PKG',packageHash:hash,selectionHash:hash})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  result[0]?.assertCurrent()
  expect(result[0]).toMatchObject({signatureRef:'SIG',packageId:'PKG'})
 }finally{release();ds.destroy()}
})
it('keeps the in-flight original paper packing and rejects a competing packing recover',async()=>{
 const members=[{position:'册',paperRef:'BOOK',versionRef:'V1',copies:1}]
 const first={id:'PKG',projectId:'P',packingRequestRef:'Q',format:'PAPER',sealRef:'SEAL',packageHash:'b'.repeat(64),
  selectionHash:'a'.repeat(64),packingRef:'PACK',packed:members}
 const second={...first,id:'PKG2',packingRequestRef:'Q2',sealRef:'SEAL2',packageHash:'c'.repeat(64),
  selectionHash:'d'.repeat(64),packingRef:'PACK2'}
 const catalog=[first,second]
 const {SubmissionPackage}=contentDeliveryPackageScenarioViews({DeliveryManifest:'id',SubmissionPackage:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SubmissionPackage:{
  modelBinding:{modelId:'M',modelName:'SubmissionPackage'},
  columns:Object.keys(first).map(name=>({name,type:name==='packed'?'object':'string',isPrimaryKey:name==='id'})),
  views:{default:{},originalPackedPaper:SubmissionPackage.originalPackedPaper,
   originalPackedPaperByRequest:SubmissionPackage.originalPackedPaperByRequest},
 }}})
 const view=ds.getView('SubmissionPackage','originalPackedPaper')
 const requestView=ds.getView('SubmissionPackage','originalPackedPaperByRequest')
 if(!view||!requestView)throw Error('TEST_PAPER_PACKAGE_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionPackage'})
 const packingQuery=vi.fn(async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['packageId']&&item.packingRequestRef===params.context?.['packingRequestRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'paper',readScope:()=>'paper',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:packingQuery})
 requestView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.packingRequestRef===params.context?.['packingRequestRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'paper-request',readScope:()=>'paper-request',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@SubmissionPackage@originalPackedPaper'?view:
  key==='S@SubmissionPackage@originalPackedPaperByRequest'?requestView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const frozen=(row:typeof first)=>({projectId:'P',packageId:row.id,sealRef:row.sealRef,selectionHash:row.selectionHash,
  members,assertCurrent:host.assertCurrent})
 const page=createContentSubmissionScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
  readPaperPackingSelection:async selectionRef=>{
   const row=selectionRef==='PAPER2'?second:first
   return {selectionRef,state:'RECOVER',frozen:frozen(row),packingRequestRef:row.packingRequestRef}
  },
 })
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 packingQuery.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=catalog.find(item=>item.id===params.context?.['packageId']&&item.packingRequestRef===params.context?.['packingRequestRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'paper',readScope:()=>'paper',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 const signal=new AbortController().signal
 try{
  const opened=page.invoke('content.submission.preparePaperPacking',{selectionRef:'PAPER'},signal).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(packingQuery).toHaveBeenCalledOnce())
  await expect(page.invoke('content.submission.preparePaperPacking',{selectionRef:'PAPER2'},signal))
   .rejects.toThrow('PAPER_SUBMISSION_ORIGINAL_STALE')
  expect(requestView.queryContext).toMatchObject({projectId:'P',packingRequestRef:'Q',format:'PAPER'})
  expect(view.queryContext).toMatchObject({projectId:'P',packageId:'PKG',packingRequestRef:'Q'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('status' in result))throw Error('TEST_PAPER_PACKING_PROOF_REQUIRED')
  expect(result).toMatchObject({status:'REGISTRATION_VERIFIED'})
 }finally{release();ds.destroy()}
})
it('keeps the in-flight original paper package signatures and rejects a competing paper review',async()=>{
 const scope={projectId:'P',packageId:'PKG',sealRef:'SEAL',selectionHash:'a'.repeat(64)}
 const members=[{position:'册',paperRef:'BOOK',versionRef:'V1',copies:1}]
 const row={id:'PKG',projectId:'P',packingRequestRef:'Q',format:'PAPER',sealRef:scope.sealRef,packageHash:'b'.repeat(64),
  selectionHash:scope.selectionHash,packingRef:'PACK',packed:members}
 const signature={...scope,packageHash:row.packageHash,id:'SIG',targetId:'SIGNATURE',signerRef:'S',positionRef:'POS',
  verificationRef:'V',valid:true}
 const {SubmissionPackage}=contentDeliveryPackageScenarioViews({DeliveryManifest:'id',SubmissionPackage:'id'})
 const {packageSignatureChecks}=contentPackageSignatureScenarioViews('id')
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SubmissionPackage:{
  modelBinding:{modelId:'M',modelName:'SubmissionPackage'},
  columns:Object.keys(row).map(name=>({name,type:name==='packed'?'object':'string',isPrimaryKey:name==='id'})),
  views:{default:{},originalPackedPaper:SubmissionPackage.originalPackedPaper},
 },SignatureRecord:{
  modelBinding:{modelId:'SIGN',modelName:'SignatureRecord'},
  columns:Object.keys(signature).map(name=>({name,isPrimaryKey:name==='id',...(name==='valid'?{type:'boolean' as const}:{})})),
  views:{default:{},packageSignatureChecks},
 }}})
 const view=ds.getView('SubmissionPackage','originalPackedPaper')
 const signatureView=ds.getView('SignatureRecord','packageSignatureChecks')
 if(!view||!signatureView)throw Error('TEST_PAPER_REVIEW_VIEWS_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionPackage'})
 const signatureTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'SignatureRecord'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'paper',readScope:()=> 'paper',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 const executeSignatures=async()=>new DataSpaceQueryContext({identity:signatureTable.identity,scope:'q',readScope:()=>'q',
  snapshot:signatureTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{
   ...signature,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }]}}})})
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 const signatureQuery=vi.fn(async()=>{await pending;return executeSignatures()})
 signatureView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:signatureQuery})
 const host={runtime:{resolveView:(key:string)=>key==='S@SubmissionPackage@originalPackedPaper'?view:
  key==='S@SignatureRecord@packageSignatureChecks'?signatureView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const input={packageId:'PKG',packingRequestRef:'Q'}
 const requirements=[{kind:'SELECTION_USE',targetId:'SELECTION'},{kind:'APPROVAL',targetId:'APPROVAL'},
  {kind:'SIGNATURE',targetId:'SIGNATURE'}] as const
 const releaseScope={...scope,packageHash:row.packageHash}
 const page=createContentSubmissionScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
  paperEvidence:{
   readFrozen:async()=>({...scope,members,assertCurrent:host.assertCurrent}),
   readWitness:async()=>({...scope,witnessRef:'W',complete:true,members,assertCurrent:host.assertCurrent}),
  },
  readPackageRelease:async()=>({
   rules:{...releaseScope,requirements,assertCurrent:host.assertCurrent},
   evidence:requirements.filter(requirement=>requirement.kind!=='SIGNATURE').map(requirement=>({
    ...releaseScope,...requirement,evidenceRef:requirement.targetId,accepted:true,assertCurrent:host.assertCurrent,
   })),
   signature:{recordIds:['SIG'],targets:[{targetId:'SIGNATURE',signerRef:'S',positionRef:'POS'}]},
  }),
 })
 const signal=new AbortController().signal
 try{
  const opened=page.invoke('content.submission.reviewPaperPackage',input,signal).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(signatureQuery).toHaveBeenCalledOnce())
  await expect(page.invoke('content.submission.reviewPaperPackage',input,signal))
   .rejects.toThrow('SUBMISSION_PACKAGE_SIGNATURE_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',packageId:'PKG',packingRequestRef:'Q'})
  expect(signatureView.queryContext).toMatchObject({projectId:'P',packageId:'PKG'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_PAPER_REVIEW_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
