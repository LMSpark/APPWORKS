/**
 * @module app:views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host
 * 职责：页14按原请求查办理及回执配对，供页13递交辅助共用。
 * 边界：仅查当前 PageRuntime 的原办理，正式递交和撤回由原服务执行。
 * AI用途：核对查询命令是否保留原请求和渠道身份。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable,capturePageSelection} from '../../../authority/original-registration-view'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {recoverSubmissionAttempt} from '@/views/features/application/smart-bid/domain/content/review/submission-attempt-recovery'
import {prepareDeliveryFreezeSelection} from '@/views/features/application/smart-bid/domain/content/review/delivery-selection-digest'
import {preparePaperPackingRecord} from '@/views/features/application/smart-bid/domain/content/review/paper-submission-package'
import {prepareSignatureRequest} from '@/views/features/application/smart-bid/domain/content/review/submission/signature-request'
import {readOriginalSignatureRequest} from '../../model/review/submission/content-signature-request-reader'
import {prepareRegisteredDeliveryZipPackage} from '../../model/review/package/content-delivery-package-preparation'
import {readPackingRegistrationIdentity,recoverRegisteredPackingCandidate} from '../../model/review/package/content-submission-package-reader'
import {readRegisteredSubmissionRequest} from '../../model/review/submission/content-submission-request-reader'
import {readRegisteredSubmissionEvents} from '../../model/review/submission/content-submission-events-reader'
import {readRegisteredChannelReceiptPairing} from '../../model/review/submission/content-channel-receipt-pairing-reader'
import {readRegisteredReceiptCandidates} from '../../model/review/submission/content-channel-receipt-candidates'
import {attachDeadlinePackageDisposition,reconcileDeadlineDelivery} from '../../model/review/deadline/content-deadline-reconciliation'
import {readRegisteredTenderOutcome} from '../../model/review/submission/content-tender-outcome-reader'
import {readRegisteredDeadlineRecord} from '../../model/review/deadline/content-deadline-record-reader'
import {reviewRegisteredDeliveryZipPackage} from '../../model/review/package/content-package-review'
import {readRegisteredPaperPacking,reviewRegisteredPaperSubmissionPackage} from '../../model/review/package/content-paper-submission-package-reader'
import {assessSubmissionPackageRelease,bindPackageSignatureCoverage,readPackageSignatureChecks} from '../../model/review/package/content-package-release'
import {checkRepresentedSubmission,checkSubmissionStart,prepareSubmissionRequest} from '../../model/review/submission/content-submission-preflight'
import type {SmartBidPageActionSubmit} from './publication/smart-bid-action-source'

/** 原递交请求的读取合同。 */
type Read=Parameters<typeof readRegisteredSubmissionRequest>
/** 截止对账的原记录、证据和核对选项合同。 */
type Deadline=Parameters<typeof reconcileDeadlineDelivery>
/** 同一截止核对可关联的后续开放与准入处置。 */
type DeadlineDisposition=Parameters<typeof attachDeadlinePackageDisposition>
/** 冻结包、原装封请求与 ZIP 字节核验合同。 */
type PackageReview=Parameters<typeof reviewRegisteredDeliveryZipPackage>
/** 当前实包的原放行规则及证据。 */
type PackageRelease=Parameters<typeof assessSubmissionPackageRelease>
/** 固定交付选件版本及范围所需的冻结准备参数。 */
type FreezePreparation=Parameters<typeof prepareDeliveryFreezeSelection>
/** 按原冻结记录和当前许可准备电子包的参数组。 */
type PackingPreparation=Parameters<typeof prepareRegisteredDeliveryZipPackage>
/** 沿原装封请求回查已登记候选包所需的参数组。 */
type PackingRecovery=Parameters<typeof recoverRegisteredPackingCandidate>
/** 准备纸件装封记录所需的冻结清单与实际装入信息。 */
type PaperPacking=Parameters<typeof preparePaperPackingRecord>
/** 确定待签对象及签署要求的请求准备参数。 */
type SignaturePreparation=Parameters<typeof prepareSignatureRequest>
/** 通过命名视图核查原签署办理时使用的请求身份。 */
type SignatureRecovery=Parameters<typeof readOriginalSignatureRequest>[1]
/** 区分本次装封准备与原装封恢复，保留选择引用及有效性检查。 */
type PackingSelection=Readonly<{
 /** 指向本轮锁定的选择记录。 */
 selectionRef:string;
   /** 本次需要与回执逐项配对的原请求。 */
   request:PackingPreparation[1];
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>&(
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'PREPARE';options:PackingPreparation[2]}>|
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'RECOVER';packingRequestRef:PackingRecovery[1]}>&PackingRecovery[2]
)
/** 读取原截止记录对应的回执和核对证据。 */
type ReadDeadline=(record:Awaited<ReturnType<typeof readRegisteredDeadlineRecord>>,signal:AbortSignal)=>Promise<Readonly<{
 options:Deadline[2]
 dispositions?:ReadonlyArray<Readonly<{binding:DeadlineDisposition[1];source:DeadlineDisposition[2]}>>
 receipts:Omit<Deadline[1],'receipts'>&Readonly<{
  receipts:ReadonlyArray<Deadline[1]['receipts'][number]&Readonly<{assertCurrent:()=>void}>>
 }>
}>>
/** 正式宿主按原包身份提供装封请求及原件读取能力。 */
type PackageSelection=(input:PackageReview[2]['package'],signal:AbortSignal)=>Promise<Readonly<{
 request:PackageReview[1];options:PackageReview[2];assertCurrent:()=>void
}>>

/** Resolve authoritative inputs for a proposed request in the current project. */
type SubmissionPreparation=(input:Readonly<{
 projectId:string;attemptRef:string;requestKey:string;combinedWithdrawalTarget:string|null
}>,signal:AbortSignal)=>Promise<Readonly<{
 contents:Parameters<typeof checkRepresentedSubmission>[0]
 representation:Parameters<typeof checkRepresentedSubmission>[1]
 channel:Parameters<typeof checkSubmissionStart>[1]
}>>

/** 原请求身份由当前项目与调用引用取得，原事件由已绑定办理记录读取方供给。 */
export function createContentSubmissionScriptHost<Runtime extends Pick<PageRuntime,'resolveView'|'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,scope:Omit<Read[0],'runtime'>,sources:Readonly<{
  assertCurrent?:()=>void
  readDeadline?:ReadDeadline;readPackageSelection?:PackageSelection
  paperEvidence?:Parameters<typeof reviewRegisteredPaperSubmissionPackage>[2]
  readPaperPackingSelection?:(selectionRef:string,signal:AbortSignal)=>Promise<Readonly<{
   selectionRef:string;frozen:PaperPacking[0]
  }>&(
   Readonly<{state:'PREPARE';packed:PaperPacking[1]}>|
   Readonly<{state:'RECOVER';packingRequestRef:string}>
  )>
  readPackageRelease?:(
   original:Readonly<Pick<PackageRelease[0],'projectId'|'packageId'|'packageHash'|'selectionHash'>>,signal:AbortSignal
  )=>Promise<Readonly<{rules:PackageRelease[1];evidence:PackageRelease[2];
   signature?:Readonly<{targets:Parameters<typeof bindPackageSignatureCoverage>[1];recordIds:readonly string[]}>
  }>>
  readSubmissionPreparation?:SubmissionPreparation
  readSignatureSelection?:(selectionRef:string,signal:AbortSignal)=>Promise<Readonly<{
   selectionRef:string;request:SignaturePreparation[0];basis:SignaturePreparation[1];authority:SignaturePreparation[2]
  }>>
  readOriginalSignatureSelection?:(selectionRef:string,signal:AbortSignal)=>Promise<Readonly<{
   selectionRef:string;request:SignatureRecovery;assertCurrent:()=>void
  }>>
  readFreezeSelection?:(selectionRef:string,signal:AbortSignal)=>Promise<Readonly<{
   selectionRef:string;selection:FreezePreparation[0];uses:FreezePreparation[1];assertCurrent:()=>void
  }>>
  readPackingSelection?:(selectionRef:string,signal:AbortSignal)=>Promise<PackingSelection>
  submitAction?:SmartBidPageActionSubmit
 }>={}){
 async function readRelease(proof:PackageRelease[0],signal:AbortSignal){
  proof.assertCurrent()
  if(!proof.membershipMatches||!sources.readPackageRelease)return null
  const {projectId,packageId,packageHash,selectionHash}=proof
  const selected=await sources.readPackageRelease(Object.freeze({projectId,packageId,packageHash,selectionHash}),signal)
  const signatures=selected.signature?bindPackageSignatureCoverage(proof,selected.signature.targets,
   await readPackageSignatureChecks({...scope,runtime,assertCurrent:proof.assertCurrent},proof,selected.signature.recordIds)):[]
  const otherEvidence=selected.evidence.filter(item=>item.kind!=='SIGNATURE')
  return assessSubmissionPackageRelease(proof,selected.rules,[...otherEvidence,...signatures])
 }
 const assertOwner=()=>{scope.assertCurrent();sources.assertCurrent?.()}
 const assertPackageSignatureRefreshable=()=>{
  const signatureView=runtime.resolveView(buildDataViewKey('SignatureRecord','packageSignatureChecks',scope.scenarioId))
  if(signatureView)assertRegistrationViewRefreshable(signatureView,'SUBMISSION_PACKAGE_SIGNATURE_STALE')
 }
 return {runtime,assertCurrent:assertOwner,
  async invoke(name:string,input:unknown,signal:AbortSignal){
   if(!isRecord(input))throw Error('SUBMISSION_PAGE_COMMAND_REQUIRED')
   const current=capturePageRuntimeCall(runtime,signal),projectId=scope.projectId
   const assertCurrent=()=>{
    assertOwner()
    if(!current())throw Error('SUBMISSION_PAGE_STALE')
   }
   const host={...scope,runtime,assertCurrent}
   const {submitAction}=sources
   const {selectionRef:originalSelection,attemptRef:originalAttempt,requestKey:originalKey,combinedWithdrawalTarget:originalTarget}=input
   // 提交前撤销阻止派发。已发请求仍由原办理方结算，失效页面不得消费回执。
   const submit=async <T extends {assertCurrent:()=>void}>(prepared:T,action:Parameters<SmartBidPageActionSubmit>[0],check?:()=>void)=>{
    const assertSubmission=()=>{
     assertCurrent()
     if(scope.projectId!==projectId||scope.scenarioId!==host.scenarioId||sources.submitAction!==submitAction||
      input['selectionRef']!==originalSelection||input['attemptRef']!==originalAttempt||
      input['requestKey']!==originalKey||input['combinedWithdrawalTarget']!==originalTarget)
      throw Error('SUBMISSION_PAGE_STALE')
     check?.()
     prepared.assertCurrent()
    }
    if(!submitAction)throw Error('SUBMISSION_PAGE_COMMAND_REQUIRED')
    assertSubmission()
    const receipt=await submitAction(action,signal)
    assertSubmission()
    return Object.freeze({state:'SUBMITTED' as const,prepared,receipt,assertCurrent:assertSubmission})
   }
   if(name==='content.submission.recoverSignature'&&sources.readOriginalSignatureSelection){
    const {selectionRef}=input
    if(!identity(selectionRef))throw Error('SUBMISSION_PAGE_SIGNATURE_SCOPE')
    assertCurrent()
    const selected=await sources.readOriginalSignatureSelection(selectionRef,signal)
    assertCurrent()
    if(selected.selectionRef!==selectionRef||selected.request.projectId!==projectId)
     throw Error('SUBMISSION_PAGE_SIGNATURE_SCOPE')
    return readOriginalSignatureRequest({...host,assertCurrent:()=>{assertCurrent();selected.assertCurrent()}},selected.request)
   }
   if((name==='content.submission.prepareSignature'||name==='content.submission.submitSignature')&&sources.readSignatureSelection){
    const {selectionRef}=input,{readSignatureSelection}=sources
    if(!identity(selectionRef)||name==='content.submission.submitSignature'&&!submitAction)
     throw Error('SUBMISSION_PAGE_SIGNATURE_SCOPE')
    assertCurrent()
    const selected=await readSignatureSelection(selectionRef,signal)
    const matches=capturePageSelection(selected)
    const assertSelection=()=>{
     assertCurrent()
     if(!matches()||sources.readSignatureSelection!==readSignatureSelection||input['selectionRef']!==selectionRef||
      scope.projectId!==projectId||scope.scenarioId!==host.scenarioId||selected.selectionRef!==selectionRef||
      selected.request.projectId!==projectId)throw Error('SUBMISSION_PAGE_SIGNATURE_SCOPE')
    }
    assertSelection()
    const prepared=await prepareSignatureRequest(selected.request,selected.basis,selected.authority)
    assertSelection()
    if(name==='content.submission.prepareSignature')
     return Object.freeze({...prepared,assertCurrent:()=>{assertSelection();prepared.assertCurrent()}})
    return submit(prepared,{operationId:'46',requestKey:prepared.record.requestKey,
     prompt:'办理签署',inputs:{record:prepared.record}},assertSelection)
   }
   if(name==='content.submission.preparePaperPacking'&&sources.readPaperPackingSelection){
    const {selectionRef}=input
    if(!identity(selectionRef))throw Error('SUBMISSION_PAGE_PACKING_SCOPE')
    assertCurrent()
    const selected=await sources.readPaperPackingSelection(selectionRef,signal)
    assertCurrent()
    if(selected.selectionRef!==selectionRef||selected.frozen.projectId!==projectId)
     throw Error('SUBMISSION_PAGE_PACKING_SCOPE')
    if(selected.state==='PREPARE'){
     const prepared=preparePaperPackingRecord(selected.frozen,selected.packed)
     return Object.freeze({status:'PREPARED' as const,...prepared,assertCurrent:()=>{assertCurrent();prepared.assertCurrent()}})
    }
    const packingView=runtime.resolveView(buildDataViewKey('SubmissionPackage','originalPackedPaper',scope.scenarioId))
    if(packingView)assertRegistrationViewRefreshable(packingView,'PAPER_SUBMISSION_ORIGINAL_STALE')
    const original=await readPackingRegistrationIdentity(host,selected.packingRequestRef,'PAPER')
    if(original.status!=='REGISTERED')return original
    const {packed}=await readRegisteredPaperPacking({...host,assertCurrent:original.assertCurrent},original)
    const prepared=preparePaperPackingRecord(selected.frozen,packed)
    return Object.freeze({status:'REGISTRATION_VERIFIED' as const,...prepared})
   }
   if(name==='content.submission.preparePacking'&&sources.readPackingSelection){
    const {selectionRef}=input
    if(!identity(selectionRef))throw Error('SUBMISSION_PAGE_PACKING_SCOPE')
    assertCurrent()
    const selected=await sources.readPackingSelection(selectionRef,signal)
    const assertSelection=()=>{assertCurrent();selected.assertCurrent()}
    assertSelection()
    if(selected.selectionRef!==selectionRef||selected.request.groupScope.projectId!==projectId)
     throw Error('SUBMISSION_PAGE_PACKING_SCOPE')
    const scopedHost={...host,assertCurrent:assertSelection}
    if(selected.state==='PREPARE')return prepareRegisteredDeliveryZipPackage(scopedHost,selected.request,selected.options)
    return recoverRegisteredPackingCandidate(scopedHost,selected.packingRequestRef,selected)
   }
   if(name==='content.submission.submitPacking'&&sources.readPackingSelection&&sources.submitAction){
    const {selectionRef}=input
    if(!identity(selectionRef))throw Error('SUBMISSION_PAGE_PACKING_SCOPE')
    assertCurrent()
    const selected=await sources.readPackingSelection(selectionRef,signal)
    const assertSelection=()=>{assertCurrent();selected.assertCurrent()}
    assertSelection()
    if(selected.selectionRef!==selectionRef||selected.request.groupScope.projectId!==projectId||selected.state!=='PREPARE')
     throw Error('SUBMISSION_PAGE_PACKING_SCOPE')
    const {requestKey,requestDigest}=selected.request
    const prepared=await prepareRegisteredDeliveryZipPackage({...host,assertCurrent:assertSelection},
     selected.request,selected.options)
    if(prepared.status!=='PREPARED')return prepared
    return submit(prepared,{operationId:'49',requestKey:selectionRef,prompt:'封装递交文件',
     inputs:{selectionRef}},()=>{
     selected.assertCurrent()
     if(selected.selectionRef!==selectionRef||selected.request.requestKey!==requestKey||
      selected.request.requestDigest!==requestDigest)throw Error('SUBMISSION_PAGE_PACKING_SCOPE')
    })
   }
   if(name==='content.submission.prepareFreeze'&&sources.readFreezeSelection){
    const {selectionRef}=input
    if(!identity(selectionRef))throw Error('SUBMISSION_PAGE_FREEZE_SCOPE')
    assertCurrent()
    const selected=await sources.readFreezeSelection(selectionRef,signal)
    const assertSelection=()=>{assertCurrent();selected.assertCurrent()}
    assertSelection()
    if(selected.selectionRef!==selectionRef||selected.selection.groupScope.projectId!==projectId)
     throw Error('SUBMISSION_PAGE_FREEZE_SCOPE')
    const prepared=await prepareDeliveryFreezeSelection(selected.selection,selected.uses)
    assertSelection()
    return Object.freeze({...prepared,assertCurrent:()=>{assertSelection();prepared.assertCurrent()}})
   }
   if(name==='content.submission.submitFreeze'&&sources.readFreezeSelection&&sources.submitAction){
    const {selectionRef}=input
    if(!identity(selectionRef))throw Error('SUBMISSION_PAGE_FREEZE_SCOPE')
    assertCurrent()
    const selected=await sources.readFreezeSelection(selectionRef,signal)
    const assertSelection=()=>{assertCurrent();selected.assertCurrent()}
    assertSelection()
    if(selected.selectionRef!==selectionRef||selected.selection.groupScope.projectId!==projectId)
     throw Error('SUBMISSION_PAGE_FREEZE_SCOPE')
    const prepared=await prepareDeliveryFreezeSelection(selected.selection,selected.uses)
    return submit(prepared,{operationId:'48',requestKey:prepared.record.requestKey,
     prompt:'冻结交付清单',inputs:{record:prepared.record,requestDigest:prepared.record.requestDigest}},()=>{
     selected.assertCurrent()
     if(selected.selectionRef!==selectionRef||selected.selection.requestKey!==prepared.record.requestKey||
      selected.selection.requestDigest!==prepared.record.requestDigest)throw Error('SUBMISSION_PAGE_FREEZE_SCOPE')
    })
   }
   if(name==='content.submission.prepareRequest'&&sources.readSubmissionPreparation){
    const {attemptRef,requestKey,combinedWithdrawalTarget=null}=input
    if(!identity(attemptRef)||!identity(requestKey)||
     (combinedWithdrawalTarget!==null&&(!identity(combinedWithdrawalTarget)||combinedWithdrawalTarget===attemptRef)))
     throw Error('SUBMISSION_PAGE_REQUEST_REQUIRED')
    assertCurrent()
    const request=Object.freeze({projectId,attemptRef,requestKey,combinedWithdrawalTarget})
    const {contents,representation,channel}=await sources.readSubmissionPreparation(request,signal)
    assertCurrent()
    if(contents.projectId!==projectId||contents.attemptRef!==attemptRef||
     (channel.combinedWithdrawal?.target.attemptRef??null)!==combinedWithdrawalTarget)
     throw Error('SUBMISSION_PAGE_PREPARATION_SCOPE')
    const represented=await checkRepresentedSubmission({...contents,assertCurrent:()=>{
     assertCurrent();contents.assertCurrent()
    }},representation)
    const start=checkSubmissionStart(represented,channel)
    if(start.state!=='READY')return Object.freeze({state:start.state,assertCurrent:start.assertCurrent})
    const prepared=await prepareSubmissionRequest(start,requestKey)
    return Object.freeze({state:'PREPARED' as const,...prepared})
   }
   if(name==='content.submission.submitRequest'&&sources.readSubmissionPreparation&&sources.submitAction){
    const {attemptRef,requestKey,combinedWithdrawalTarget=null}=input
    if(!identity(attemptRef)||!identity(requestKey)||
     (combinedWithdrawalTarget!==null&&(!identity(combinedWithdrawalTarget)||combinedWithdrawalTarget===attemptRef)))
     throw Error('SUBMISSION_PAGE_REQUEST_REQUIRED')
    assertCurrent()
    const request=Object.freeze({projectId,attemptRef,requestKey,combinedWithdrawalTarget})
    const {contents,representation,channel}=await sources.readSubmissionPreparation(request,signal)
    assertCurrent()
    if(contents.projectId!==projectId||contents.attemptRef!==attemptRef||
     (channel.combinedWithdrawal?.target.attemptRef??null)!==combinedWithdrawalTarget)
     throw Error('SUBMISSION_PAGE_PREPARATION_SCOPE')
    const represented=await checkRepresentedSubmission({...contents,assertCurrent:()=>{
     assertCurrent();contents.assertCurrent()
    }},representation)
    const start=checkSubmissionStart(represented,channel)
    if(start.state!=='READY')return Object.freeze({state:start.state,assertCurrent:start.assertCurrent})
    const prepared=await prepareSubmissionRequest(start,requestKey)
    return submit(prepared,{operationId:'51',requestKey,prompt:'办理递交或撤回',
     inputs:{record:prepared.record,requestDigest:prepared.requestDigest}})
   }
   if(name==='content.submission.reviewPaperPackage'&&sources.paperEvidence){
    const {packageId,packingRequestRef}=input
    if(!identity(packageId)||!identity(packingRequestRef))throw Error('SUBMISSION_PAGE_PACKAGE_SCOPE')
    assertPackageSignatureRefreshable()
    const report=await reviewRegisteredPaperSubmissionPackage(host,{packageId,packingRequestRef},sources.paperEvidence)
    const release=await readRelease(report,signal)
    return Object.freeze({...report,release,assertCurrent:release?.assertCurrent??report.assertCurrent})
   }
   if(name==='content.submission.reviewPackage'&&sources.readPackageSelection){
    const {packageId,packingRequestRef}=input
    if(!identity(packageId)||!identity(packingRequestRef))throw Error('SUBMISSION_PAGE_PACKAGE_SCOPE')
    assertCurrent()
    const selection=await sources.readPackageSelection(Object.freeze({packageId,packingRequestRef}),signal)
    const assertSelection=()=>{assertCurrent();selection.assertCurrent()}
    assertSelection()
    if(selection.request.groupScope.projectId!==projectId||selection.options.package.packageId!==packageId||
     selection.options.package.packingRequestRef!==packingRequestRef)throw Error('SUBMISSION_PAGE_PACKAGE_SCOPE')
    assertPackageSignatureRefreshable()
    const result=await reviewRegisteredDeliveryZipPackage({...host,assertCurrent:assertSelection},selection.request,selection.options)
    if(result.status!=='FROZEN')return result
    const release=await readRelease(result.proof,signal)
    return Object.freeze({...result,release,assertCurrent:release?.assertCurrent??result.assertCurrent})
   }
   if(name==='content.submission.readOutcome'){
    const {lotId,roundId,stageId,subjectId,knownAt}=input
    if(!identity(lotId)||!identity(roundId)||!identity(stageId)||!identity(subjectId)||!identity(knownAt))
     throw Error('SUBMISSION_PAGE_OUTCOME_SCOPE')
    return readRegisteredTenderOutcome(host,{lotId,roundId,stageId,subjectId,knownAt})
   }
   if(name==='content.submission.readDeadline'&&identity(input['deadlineRef'])){
    assertCurrent()
    const deadlineRef=input['deadlineRef'],{readDeadline}=sources
    const assertDeadline=()=>{
     assertCurrent()
     if(scope.projectId!==projectId||scope.scenarioId!==host.scenarioId||input['deadlineRef']!==deadlineRef||
      sources.readDeadline!==readDeadline)throw Error('SUBMISSION_PAGE_DEADLINE_SCOPE')
    }
    const record=await readRegisteredDeadlineRecord({...host,assertCurrent:assertDeadline},deadlineRef)
    record.assertCurrent()
    if(!readDeadline)return Object.freeze({status:'UNKNOWN' as const,deadlineRef:record.deadlineRef,
     scope:record.scope,roundId:record.roundId,stageId:record.stageId,...record.input,
     reason:'已回读原截止记录，渠道回执与义务履行证据待核',assertCurrent:record.assertCurrent})
    const selected=await readDeadline(record,signal)
    record.assertCurrent()
    const {scope:receiptScope}=selected.receipts
    if(record.scope.projectId!==receiptScope.projectId||record.scope.lotId!==receiptScope.lotId||
     record.scope.subjectId!==receiptScope.subjectId||record.scope.channelId!==receiptScope.channelId)
     throw Error('SUBMISSION_PAGE_DEADLINE_SCOPE')
    const evidence=selected.receipts,receipts=[...evidence.receipts]
    const delivery=reconcileDeadlineDelivery({...record.input,roundId:record.roundId},{get scope(){return evidence.scope},get decisions(){return evidence.decisions},receipts,assertCurrent:()=>{
     record.assertCurrent()
     evidence.assertCurrent()
     if(selected.receipts!==evidence||evidence.receipts.length!==receipts.length||
      receipts.some((receipt,index)=>evidence.receipts[index]!==receipt))throw Error('SUBMISSION_PAGE_DEADLINE_SCOPE')
     for(const receipt of receipts)receipt.assertCurrent()
    }},selected.options)
    // 截止结论与后续开标处置分别取证，清单换项后不得沿用旧包的处置。
    const inputs=(selected.dispositions??[]).map(({binding,source})=>({binding,source}))
    const attachments=inputs.map(({binding,source})=>attachDeadlinePackageDisposition(delivery,binding,source))
    const assertDelivery=()=>{
     delivery.assertCurrent()
     for(const item of attachments)item.assertCurrent()
     const latest=selected.dispositions??[]
     if(latest.length!==inputs.length||inputs.some(({binding,source},index)=>
      latest[index]?.binding!==binding||latest[index].source!==source))throw Error('SUBMISSION_PAGE_DEADLINE_SCOPE')
    }
    assertDelivery()
    return Object.freeze({...delivery,deadlineRef:record.deadlineRef,stageId:record.stageId,
     dispositions:Object.freeze(attachments.map(item=>item.disposition)),assertCurrent:assertDelivery})
   }
   // 两段查询共用原定位。切换对象后，旧回执不能触发候选查询或交给新对象。
   const fields=name==='content.submission.readReceipt'?['receiptRef']:['attemptRef','requestKey','requestDigest']
   const values=fields.map(field=>input[field])
   const readHost={...host,assertCurrent:()=>{
    assertCurrent()
    if(scope.projectId!==projectId||scope.scenarioId!==host.scenarioId||
     fields.some((field,index)=>input[field]!==values[index]))throw Error('SUBMISSION_PAGE_STALE')
   }}
   if(name==='content.submission.readReceipt'&&identity(input['receiptRef']))
    return readRegisteredChannelReceiptPairing(readHost,input['receiptRef'],(original,receipt)=>
     receipt.operationRef===null&&receipt.objectRef===null?Promise.resolve({attempts:[],assertCurrent}):
      readRegisteredReceiptCandidates(readHost,original))
   if(name!=='content.submission.readOriginal')throw Error('SUBMISSION_PAGE_COMMAND_REQUIRED')
   const {attemptRef,requestKey,requestDigest}=input
   if(!identity(attemptRef)||!identity(requestKey)||!identity(requestDigest)||!/^[a-f0-9]{64}$/u.test(requestDigest))
    throw Error('SUBMISSION_PAGE_REQUEST_REQUIRED')
   const eventView=runtime.resolveView(buildDataViewKey('SubmissionAttempt','originalEvents',host.scenarioId))
   if(eventView)assertRegistrationViewRefreshable(eventView,'SUBMISSION_EVENTS_STALE')
   const original=await readRegisteredSubmissionRequest(readHost,{projectId,attemptRef,requestKey,requestDigest})
   original.assertCurrent()
   if(original.state==='UNKNOWN')return Object.freeze({status:'UNKNOWN' as const,registered:false,assertCurrent:original.assertCurrent})
   const {lotId,subjectId,channelId,combinedWithdrawalTarget}=original
   const exact=Object.freeze({projectId,attemptRef,requestDigest,lotId,subjectId,channelId})
   const source=await readRegisteredSubmissionEvents({...host,assertCurrent:original.assertCurrent},exact)
   original.assertCurrent()
   if(source.recordFound&&(source.combinedWithdrawalTarget??null)!==combinedWithdrawalTarget)
    throw Error('SUBMISSION_PAGE_WITHDRAWAL_SCOPE')
   const result=recoverSubmissionAttempt(exact,{events:source.events,
    ...(combinedWithdrawalTarget===null?{}:{combinedWithdrawalTarget}),
    assertCurrent:()=>{original.assertCurrent();source.assertCurrent()}})
   return Object.freeze({...result,registered:true,combinedWithdrawalTarget})
  },
 }
}
