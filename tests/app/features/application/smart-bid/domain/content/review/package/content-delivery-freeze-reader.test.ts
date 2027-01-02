import {expect,it,vi} from 'vitest'
import {createSmartBidCommand} from '@/views/features/application/smart-bid/domain/operation/agent-module/smart-bid-command'
import type {SmartBidPageActionSubmit} from '@/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-action-source'
import {DataSet} from '@spark-appworks/spark-data'
import {BlobWriter,TextReader,ZipWriter} from '@zip.js/zip.js'
import {createHash} from 'node:crypto'
import {computeDeliverySelectionDigests} from '@/views/features/application/smart-bid/domain/content/review/delivery-selection-digest'
import {reviewRegisteredDeliveryZipPackage} from '@/views/features/application/smart-bid/authoring/model/review/package/content-package-review'
import {createContentSubmissionScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host'
import {prepareRegisteredDeliveryZipPackage} from '@/views/features/application/smart-bid/authoring/model/review/package/content-delivery-package-preparation'
import {verifyRegisteredPackingCandidate} from '@/views/features/application/smart-bid/authoring/model/review/package/content-submission-package-reader'
import {readRegisteredDeliveryFreeze} from '@/views/features/application/smart-bid/authoring/model/review/package/content-delivery-freeze-reader'
import {contentDeliveryPackageScenarioViews,contentPackageSignatureScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-scenario-views'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('preserves unknown on a complete empty original read and requires readable terminal evidence',async()=>{
 const groupScope={enterpriseId:'ORG',projectId:'P',lotId:'L',roundId:'R',stageId:'D',obligationGroupId:'G'}
 const request={groupScope,requestKey:'Q',requestDigest:'a'.repeat(64)}
 const original={...request,id:'FREEZE',projectId:'P',status:'NOT_EFFECTIVE',terminalRef:'STOP',frozenResult:null}
 const packageColumns=['id','projectId','packingRequestRef','format','packageHash','resourceVersionId',
  'selectionId','selectionVersion','selectionHash','requiredPositions','packed']
 const {DeliveryManifest,SubmissionPackage}=contentDeliveryPackageScenarioViews({DeliveryManifest:'id',SubmissionPackage:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{DeliveryManifest:{
  modelBinding:{modelId:'M',modelName:'DeliveryManifest'},columns:Object.keys(original).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalFreeze:DeliveryManifest.originalFreeze},
 },SubmissionPackage:{
  modelBinding:{modelId:'PKG-M',modelName:'SubmissionPackage'},columns:packageColumns.map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalPackedZip:SubmissionPackage.originalPackedZip,
   originalPackedZipByRequest:SubmissionPackage.originalPackedZipByRequest},
 }}})
 const view=ds.getView('DeliveryManifest','originalFreeze')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'DeliveryManifest'})
 let items:Array<Omit<typeof original,'frozenResult'>&{frozenResult:unknown}>=[],hidden=false
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:items.length,Items:items.map(item=>({...item,lingma_sys_params:{r:[],e:[],h:hidden?['terminalRef']:[],m:[],d:false}}))}}}),
 })})
 const packageView=ds.getView('SubmissionPackage','originalPackedZip')!
 const packageRequestView=ds.getView('SubmissionPackage','originalPackedZipByRequest')!
 const host={runtime:{resolveView:(key:string)=>key==='S@DeliveryManifest@originalFreeze'?view:
  key==='S@SubmissionPackage@originalPackedZip'?packageView:
  key==='S@SubmissionPackage@originalPackedZipByRequest'?packageRequestView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const unknown=await readRegisteredDeliveryFreeze(host,request)
  expect(unknown.status).toBe('UNKNOWN')
  view.filterExpression={field:'id',operator:'eq',value:'UNRELATED'}
  expect.soft(unknown.assertCurrent).toThrow('DELIVERY_FREEZE_STALE')
  await expect.soft(readRegisteredDeliveryFreeze(host,request)).rejects.toThrow('DELIVERY_FREEZE_VIEW_REQUIRED')
  view.filterExpression=undefined
  const config=view.queryConfig
  view.queryConfig={...config,cacheType:'page'}
  await expect(readRegisteredDeliveryFreeze(host,request)).rejects.toThrow('DELIVERY_FREEZE_VIEW_REQUIRED')
  view.queryConfig=config
  items=[original]
  const result=await readRegisteredDeliveryFreeze(host,request)
  expect(result).toMatchObject({status:'NOT_EFFECTIVE',terminalRef:'STOP'})
  expect(()=>unknown.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  hidden=true
  await expect(readRegisteredDeliveryFreeze(host,request)).rejects.toThrow('DATA_VIEW_READ_ROW')
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  const digest=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex')
  const text='冻结标书内容',position='标书.txt'
  const writer=new ZipWriter(new BlobWriter(),{useWebWorkers:false})
  await writer.add(position,new TextReader(text))
  const bytes=await (await writer.close()).arrayBuffer()
  const member={position,fileVersionId:'FILE1',fileHash:digest(new TextEncoder().encode(text))}
  const frozen={...request,selectionId:'SET',selectionVersion:'V1',expectedSelectionVersion:null,
   targetBasisRefs:['BASIS'],compatibilityRefs:['VERIFY'],checkedStateRefs:['APPROVAL'],
   members:[{...member,manifestId:'MANIFEST',manifestVersion:'M1'}]}
  const hashes=await computeDeliverySelectionDigests(frozen)
  const openAuthorized=vi.fn(async()=>({projectId:'P',resourceVersionId:'RESOURCE',bytes,assertCurrent:()=>{}}))
  const pack={projectId:'P',id:'PKG',packingRequestRef:'PACKING',format:'ZIP',resourceVersionId:'RESOURCE',packageHash:digest(new Uint8Array(bytes)),
   selectionId:frozen.selectionId,selectionVersion:frozen.selectionVersion,selectionHash:hashes.selectionHash,
   requiredPositions:[position],packed:[member]}
  const packageTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionPackage'})
  const executePackage=vi.fn(async()=>new DataSpaceQueryContext({
   identity:packageTable.identity,scope:'pkg',readScope:()=> 'pkg',snapshot:packageTable.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...pack,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
  }))
  packageView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:executePackage})
  let registrationMode:'EMPTY'|'FOUND'|'DUPLICATE'|'HIDDEN'|'WRONG_FORMAT'='EMPTY'
  packageRequestView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>{
   expect(packageRequestView.queryContext).toMatchObject({projectId:'P',packingRequestRef:pack.packingRequestRef,format:'ZIP'})
   const requestTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionPackage'})
   const registeredRow={...pack,format:registrationMode==='WRONG_FORMAT'?'PAPER':pack.format,
    lingma_sys_params:{r:[],e:[],h:registrationMode==='HIDDEN'?['packingRequestRef']:[],m:[],d:false}}
   const registrations=registrationMode==='EMPTY'?[]:registrationMode==='DUPLICATE'?
    [registeredRow,{...registeredRow,id:'DUPLICATE'}]:[registeredRow]
   return new DataSpaceQueryContext({identity:requestTable.identity,scope:'pkg-request',readScope:()=> 'pkg-request',
    snapshot:requestTable.applyResult({Result:{primaryKeyField:'id',data:{Count:registrations.length,Items:registrations}}})})
  }})
  const reviewOptions={package:{packageId:'PKG',packingRequestRef:'PACKING'},openAuthorized,limits:{maxEntries:1,maxExpandedBytes:128}}
  items=[]
  expect(await reviewRegisteredDeliveryZipPackage(host,request,reviewOptions)).toMatchObject({status:'UNKNOWN'})
  expect(executePackage).not.toHaveBeenCalled()
  expect(openAuthorized).not.toHaveBeenCalled()
  items=[{...original,status:'FROZEN',frozenResult:{...frozen,...hashes}}]
  const requirements=[{kind:'SELECTION_USE',targetId:'USE'},{kind:'APPROVAL',targetId:'APPROVAL'}] as const
  const releaseScope={projectId:'P',packageId:'PKG',packageHash:pack.packageHash,selectionHash:hashes.selectionHash}
  const readPackageRelease=vi.fn(async()=>({rules:{...releaseScope,requirements,assertCurrent:host.assertCurrent},
   evidence:requirements.map(requirement=>({...releaseScope,...requirement,evidenceRef:requirement.targetId,
    accepted:true,assertCurrent:host.assertCurrent}))}))
  const page=createContentSubmissionScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
   readPackingSelection:async()=>({selectionRef:'PACK',request,state:'PREPARE',assertCurrent:host.assertCurrent,
    options:{...options,readCurrentUse:async()=>use}}),
   readFreezeSelection:async()=>({selectionRef:'FIXED',selection:frozen,assertCurrent:host.assertCurrent,
    uses:[{...member,projectId:'P',evidenceRef:'APPROVAL',usage:null,allowed:true,assertCurrent:host.assertCurrent}]}),
   readPackageSelection:async()=>({request,options:reviewOptions,assertCurrent:host.assertCurrent}),
   readPackageRelease,
  })
  const signal=new AbortController().signal
  await expect(page.invoke('content.submission.prepareFreeze',{selectionRef:'OTHER'},signal))
   .rejects.toThrow('SUBMISSION_PAGE_FREEZE_SCOPE')
  await expect(page.invoke('content.submission.prepareFreeze',{selectionRef:'FIXED'},signal))
   .resolves.toMatchObject({record:{selectionHash:hashes.selectionHash}})
  await expect(page.invoke('content.submission.reviewPackage',{...reviewOptions.package,packingRequestRef:'OTHER'},signal))
   .rejects.toThrow('SUBMISSION_PAGE_PACKAGE_SCOPE')
  const checked=await page.invoke('content.submission.reviewPackage',reviewOptions.package,signal)
  expect(checked).toMatchObject({status:'FROZEN',proof:{membershipMatches:true},release:{deliverable:true}})
  expect(readPackageRelease).toHaveBeenCalledExactlyOnceWith(releaseScope,signal)
  expect(openAuthorized).toHaveBeenCalledWith({projectId:'P',packageId:'PKG',packingRequestRef:'PACKING',resourceVersionId:'RESOURCE'})
  await view.refresh()
  expect(()=>checked.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  const openOriginal=vi.fn(async()=>({projectId:'P',fileVersionId:'FILE1',bytes:new TextEncoder().encode(text).buffer,
   assertCurrent:()=>{}}))
  const options={positions:[position],maxMemberBytes:128,openOriginal}
  const memberUse:{position:string;fileVersionId:string;usage:string|null}={position,fileVersionId:'FILE1',usage:null}
  const use={allowed:true,selectionHash:hashes.selectionHash,positions:[position],members:[memberUse],assertCurrent:()=>{}}
  await expect(prepareRegisteredDeliveryZipPackage(host,request,{...options,readCurrentUse:async()=>({...use,allowed:false})}))
   .rejects.toThrow('DELIVERY_PACK_CURRENT_USE_REQUIRED')
  expect(openOriginal).not.toHaveBeenCalled()
  await expect(prepareRegisteredDeliveryZipPackage(host,request,{...options,
   readCurrentUse:async()=>({...use,members:[{...memberUse,usage:'READ_ONLY'}]})}))
   .rejects.toThrow('DELIVERY_PACK_MEMBER_USE_REQUIRED')
  expect(openOriginal).not.toHaveBeenCalled()
  const prepared=await prepareRegisteredDeliveryZipPackage(host,request,{...options,readCurrentUse:async scope=>{
   expect(scope.selectionHash).toBe(hashes.selectionHash)
   return use
  }})
  expect(prepared.status).toBe('PREPARED')
  expect(openOriginal).toHaveBeenCalledOnce()
  await expect(page.invoke('content.submission.preparePacking',{selectionRef:'OTHER'},signal))
   .rejects.toThrow('SUBMISSION_PAGE_PACKING_SCOPE')
  const latest=await page.invoke('content.submission.preparePacking',{selectionRef:'PACK'},signal)
  expect(latest).toMatchObject({status:'PREPARED',candidate:{selectionHash:hashes.selectionHash,packed:[member]}})
  expect(openOriginal).toHaveBeenCalledTimes(2)
  if(!('candidate' in latest))throw Error('TEST_PACKING_REQUIRED')
  memberUse.usage='READ_ONLY'
  expect.soft(latest.candidate.assertCurrent).toThrow('DELIVERY_PACK_MEMBER_USE_REQUIRED')
  memberUse.usage=null
  use.allowed=false
  expect.soft(latest.assertCurrent).toThrow('DELIVERY_PACK_CURRENT_USE_REQUIRED')
  use.allowed=true
  memberUse.fileVersionId='OTHER'
  expect.soft(latest.candidate.assertCurrent).toThrow('DELIVERY_PACK_MEMBER_USE_REQUIRED')
  memberUse.fileVersionId='FILE1'
  const registered={packageId:pack.id,packingRequestRef:pack.packingRequestRef}
  await expect(verifyRegisteredPackingCandidate(host,registered,{candidate:latest.candidate,openAuthorized}))
   .rejects.toThrow('SUBMISSION_ORIGINAL_PACKAGE_SCOPE')
  pack.packageHash=latest.candidate.packageHash
  const openRegistered=async()=>({...await openAuthorized(),bytes:latest.candidate.bytes})
  const verified=await verifyRegisteredPackingCandidate(host,registered,{candidate:latest.candidate,openAuthorized:openRegistered})
  use.positions[0]='OTHER'
  expect.soft(verified.assertCurrent).toThrow('DELIVERY_PACK_CURRENT_USE_REQUIRED')
  use.positions[0]=position
  expect(verified).toMatchObject({packageId:pack.id,packageHash:pack.packageHash,selectionHash:hashes.selectionHash})
  const candidateMember=latest.candidate.packed[0]
  if(!candidateMember)throw Error('TEST_PACKING_MEMBER_REQUIRED')
  pack.requiredPositions=[position,'SECOND']
  pack.packed=[member,{...member,position:'SECOND'}]
  await expect(verifyRegisteredPackingCandidate(host,registered,{
   candidate:{...latest.candidate,packed:[candidateMember,candidateMember]},openAuthorized:openRegistered,
  })).rejects.toThrow('SUBMISSION_ORIGINAL_PACKAGE_SCOPE')
  const priorDownloads=openAuthorized.mock.calls.length
  pack.packed=[member,member]
  await expect(verifyRegisteredPackingCandidate(host,registered,{
   candidate:{...latest.candidate,packed:[candidateMember,{...candidateMember,position:'SECOND'}]},openAuthorized:openRegistered,
  })).rejects.toThrow('SUBMISSION_ORIGINAL_PACKAGE_SCOPE')
  expect(openAuthorized).toHaveBeenCalledTimes(priorDownloads)
  pack.requiredPositions=[position]
  pack.packed=[member]
  const registeredPage=createContentSubmissionScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
   readPackingSelection:async()=>({selectionRef:'PACK',request,state:'RECOVER',assertCurrent:host.assertCurrent,
    packingRequestRef:registered.packingRequestRef,candidate:latest.candidate,openAuthorized:openRegistered}),
  })
  await expect(registeredPage.invoke('content.submission.preparePacking',{selectionRef:'PACK'},signal))
   .resolves.toMatchObject({status:'REGISTRATION_UNKNOWN'})
  expect(openOriginal).toHaveBeenCalledTimes(2)
  registrationMode='FOUND'
  const recovered=await registeredPage.invoke('content.submission.preparePacking',{selectionRef:'PACK'},signal)
  expect(recovered).toMatchObject({status:'REGISTRATION_VERIFIED',verified:{packageId:pack.id,packageHash:pack.packageHash}})
  for(const view of [packageRequestView,packageView]){
   const config=view.queryConfig
   view.queryConfig={...config,cacheType:'page'}
   expect(()=>recovered.assertCurrent()).toThrow()
   await expect(registeredPage.invoke('content.submission.preparePacking',{selectionRef:'PACK'},signal))
    .rejects.toThrow('SUBMISSION_ORIGINAL_PACKAGE_VIEW')
   view.queryConfig=config
  }
  const zipOpenCount=openAuthorized.mock.calls.length
  registrationMode='DUPLICATE'
  await expect(registeredPage.invoke('content.submission.preparePacking',{selectionRef:'PACK'},signal))
   .rejects.toThrow('SUBMISSION_ORIGINAL_PACKAGE_NOT_UNIQUE')
  expect(()=>recovered.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  registrationMode='HIDDEN'
  await expect(registeredPage.invoke('content.submission.preparePacking',{selectionRef:'PACK'},signal))
   .rejects.toThrow('DATA_VIEW_READ_ROW')
  registrationMode='WRONG_FORMAT'
  await expect(registeredPage.invoke('content.submission.preparePacking',{selectionRef:'PACK'},signal))
   .rejects.toThrow('SUBMISSION_ORIGINAL_PACKAGE_SCOPE')
  expect(openAuthorized).toHaveBeenCalledTimes(zipOpenCount)
  expect(openOriginal).toHaveBeenCalledTimes(2)
  await expect(verifyRegisteredPackingCandidate(host,registered,{candidate:latest.candidate,openAuthorized}))
   .rejects.toThrow('SUBMISSION_ORIGINAL_PACKAGE_HASH')
  registrationMode='FOUND'
  for(const target of [packageRequestView,packageView]){
   target.filterExpression={field:'id',operator:'eq',value:'OTHER'}
   const refresh=vi.spyOn(target,'requestRefresh')
   await expect.soft(registeredPage.invoke('content.submission.preparePacking',{selectionRef:'PACK'},signal))
    .rejects.toThrow('SUBMISSION_ORIGINAL_PACKAGE_VIEW')
   expect.soft(refresh).not.toHaveBeenCalled()
   refresh.mockRestore()
   target.filterExpression=undefined
  }
  const submitAction=vi.fn<SmartBidPageActionSubmit>(async()=>({receiptRef:'REGISTERED'}))
  const runtime={...host.runtime,generation:1,isLoaded:true,destroyed:false}
  const operations=createContentSubmissionScriptHost(runtime,host,{
   submitAction,
   readPackingSelection:async()=>({selectionRef:'PACK',request,state:'PREPARE',assertCurrent:host.assertCurrent,
    options:{...options,readCurrentUse:async()=>use}}),
   readFreezeSelection:async()=>({selectionRef:'FIXED',selection:frozen,assertCurrent:host.assertCurrent,
    uses:[{...member,projectId:'P',evidenceRef:'APPROVAL',usage:null,allowed:true,assertCurrent:host.assertCurrent}]}),
  })
  for(const [name,selectionRef,operationId] of [['submitFreeze','FIXED','48'],['submitPacking','PACK','49']] as const){
   submitAction.mockClear()
   const input={selectionRef:String(selectionRef)}
   const invoke=()=>operations.invoke(`content.submission.${name}`,input,signal)
   const stale=invoke()
   input.selectionRef='OTHER'
   await expect.soft(stale).rejects.toThrow('SUBMISSION_PAGE_STALE')
   expect.soft(submitAction).not.toHaveBeenCalled()
   input.selectionRef=selectionRef
   const result=await invoke()
   const requestKey=operationId==='49'?selectionRef:'Q'
   expect.soft(submitAction).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({operationId,requestKey}),signal)
   if(operationId==='49'){
    const command=createSmartBidCommand(submitAction.mock.calls[0]?.[0],{
     registrationId:'SmartBidOperationModule',businessInstanceId:'P',runtimeInstanceId:'INSTANCE',
    })
    expect(command.inputs).toEqual({selectionRef:'PACK'})
    expect(command.requestKey).not.toBe(request.requestKey)
   }
   runtime.generation++
   expect.soft(result.assertCurrent).toThrow('SUBMISSION_PAGE_STALE')
  }
 }finally{ds.destroy()}
})

it('reads a second original freeze without keeping the previous request identity',async()=>{
 const groupScope={enterpriseId:'ORG',projectId:'P',lotId:'L',roundId:'R',stageId:'D',obligationGroupId:'G'}
 const first={groupScope,requestKey:'Q',requestDigest:'a'.repeat(64)}
 const second={groupScope,requestKey:'NEXT',requestDigest:'b'.repeat(64)}
 const rows=[{...first,id:'FREEZE-Q',projectId:'P',status:'NOT_EFFECTIVE',terminalRef:'STOP-Q',frozenResult:null},
  {...second,id:'FREEZE-NEXT',projectId:'P',status:'NOT_EFFECTIVE',terminalRef:'STOP-NEXT',frozenResult:null}]
 const {DeliveryManifest}=contentDeliveryPackageScenarioViews({DeliveryManifest:'id',SubmissionPackage:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{DeliveryManifest:{
  modelBinding:{modelId:'M',modelName:'DeliveryManifest'},columns:Object.keys(rows[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalFreeze:DeliveryManifest.originalFreeze},
 }}})
 const view=ds.getView('DeliveryManifest','originalFreeze')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'DeliveryManifest'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=rows.find(item=>item.requestKey===params.context?.['requestKey']&&item.requestDigest===params.context?.['requestDigest'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@DeliveryManifest@originalFreeze'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readRegisteredDeliveryFreeze(host,first)
  expect(opened).toMatchObject({status:'NOT_EFFECTIVE',terminalRef:'STOP-Q'})
  opened.assertCurrent()
  const next=await readRegisteredDeliveryFreeze(host,second)
  expect(view.queryContext).toMatchObject({projectId:'P',requestKey:'NEXT',requestDigest:'b'.repeat(64)})
  expect(next).toMatchObject({status:'NOT_EFFECTIVE',terminalRef:'STOP-NEXT'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original package signatures and rejects a competing zip review',async()=>{
 const groupScope={enterpriseId:'ORG',projectId:'P',lotId:'L',roundId:'R',stageId:'D',obligationGroupId:'G'}
 const request={groupScope,requestKey:'Q',requestDigest:'a'.repeat(64)}
 const digest=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex')
 const text='冻结标书内容',position='标书.txt'
 const writer=new ZipWriter(new BlobWriter(),{useWebWorkers:false})
 await writer.add(position,new TextReader(text))
 const bytes=await (await writer.close()).arrayBuffer()
 const member={position,fileVersionId:'FILE1',fileHash:digest(new TextEncoder().encode(text))}
 const frozen={...request,selectionId:'SET',selectionVersion:'V1',expectedSelectionVersion:null,
  targetBasisRefs:['BASIS'],compatibilityRefs:['VERIFY'],checkedStateRefs:['APPROVAL'],
  members:[{...member,manifestId:'MANIFEST',manifestVersion:'M1'}]}
 const hashes=await computeDeliverySelectionDigests(frozen)
 const original={...request,id:'FREEZE',projectId:'P',status:'FROZEN',terminalRef:'STOP',
  frozenResult:{...frozen,...hashes}}
 const pack={projectId:'P',id:'PKG',packingRequestRef:'PACKING',format:'ZIP',resourceVersionId:'RESOURCE',
  packageHash:digest(new Uint8Array(bytes)),selectionId:frozen.selectionId,selectionVersion:frozen.selectionVersion,
  selectionHash:hashes.selectionHash,requiredPositions:[position],packed:[member]}
 const signature={projectId:'P',packageId:'PKG',packageHash:pack.packageHash,selectionHash:hashes.selectionHash,
  id:'SIG',targetId:'SIGNATURE',signerRef:'S',positionRef:'POS',verificationRef:'V',valid:true}
 const packageColumns=['id','projectId','packingRequestRef','format','packageHash','resourceVersionId',
  'selectionId','selectionVersion','selectionHash','requiredPositions','packed']
 const {DeliveryManifest,SubmissionPackage}=contentDeliveryPackageScenarioViews({DeliveryManifest:'id',SubmissionPackage:'id'})
 const {packageSignatureChecks}=contentPackageSignatureScenarioViews('id')
 const ds=DataSet.fromJson({scenarioId:'S',tables:{DeliveryManifest:{
  modelBinding:{modelId:'M',modelName:'DeliveryManifest'},columns:Object.keys(original).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalFreeze:DeliveryManifest.originalFreeze},
 },SubmissionPackage:{
  modelBinding:{modelId:'PKG-M',modelName:'SubmissionPackage'},columns:packageColumns.map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalPackedZip:SubmissionPackage.originalPackedZip},
 },SignatureRecord:{
  modelBinding:{modelId:'SIGN',modelName:'SignatureRecord'},
  columns:Object.keys(signature).map(name=>({name,isPrimaryKey:name==='id',...(name==='valid'?{type:'boolean' as const}:{})})),
  views:{default:{},packageSignatureChecks},
 }}})
 const view=ds.getView('DeliveryManifest','originalFreeze')
 const packageView=ds.getView('SubmissionPackage','originalPackedZip')
 const signatureView=ds.getView('SignatureRecord','packageSignatureChecks')
 if(!view||!packageView||!signatureView)throw Error('TEST_ZIP_REVIEW_VIEWS_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'DeliveryManifest'})
 const packageTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionPackage'})
 const signatureTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'SignatureRecord'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...original,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 packageView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:packageTable.identity,scope:'pkg',readScope:()=> 'pkg',snapshot:packageTable.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...pack,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 const executeSignatures=async()=>new DataSpaceQueryContext({identity:signatureTable.identity,scope:'q',readScope:()=>'q',
  snapshot:signatureTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{
   ...signature,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }]}}})})
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 const signatureQuery=vi.fn(async()=>{await pending;return executeSignatures()})
 signatureView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:signatureQuery})
 const host={runtime:{resolveView:(key:string)=>key==='S@DeliveryManifest@originalFreeze'?view:
  key==='S@SubmissionPackage@originalPackedZip'?packageView:
  key==='S@SignatureRecord@packageSignatureChecks'?signatureView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const openAuthorized=vi.fn(async()=>({projectId:'P',resourceVersionId:'RESOURCE',bytes,assertCurrent:()=>{}}))
 const reviewOptions={package:{packageId:'PKG',packingRequestRef:'PACKING'},openAuthorized,limits:{maxEntries:1,maxExpandedBytes:128}}
 const requirements=[{kind:'SELECTION_USE',targetId:'USE'},{kind:'APPROVAL',targetId:'APPROVAL'},
  {kind:'SIGNATURE',targetId:'SIGNATURE'}] as const
 const releaseScope={projectId:'P',packageId:'PKG',packageHash:pack.packageHash,selectionHash:hashes.selectionHash}
 const page=createContentSubmissionScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
  readPackageSelection:async()=>({request,options:reviewOptions,assertCurrent:host.assertCurrent}),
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
  const opened=page.invoke('content.submission.reviewPackage',reviewOptions.package,signal).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(signatureQuery).toHaveBeenCalledOnce())
  await expect(page.invoke('content.submission.reviewPackage',reviewOptions.package,signal))
   .rejects.toThrow('SUBMISSION_PACKAGE_SIGNATURE_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',requestKey:'Q',requestDigest:'a'.repeat(64)})
  expect(packageView.queryContext).toMatchObject({projectId:'P',packageId:'PKG',packingRequestRef:'PACKING'})
  expect(signatureView.queryContext).toMatchObject({projectId:'P',packageId:'PKG'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_ZIP_REVIEW_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
