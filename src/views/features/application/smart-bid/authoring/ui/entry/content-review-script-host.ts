/**
 * @module app:views/features/application/smart-bid/authoring/ui/entry/content-review-script-host
 * 职责：为页12同次运行实例提供实填观察和审定覆盖证据。
 * 边界：只读取原选择与证据，批准及写入仍由正式办理方负责。
 * AI用途：核对页12脚本命令、审定范围和证据失效条件。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable,capturePageSelection} from '../../../authority/original-registration-view'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readContentReviewWorkspace} from '../../model/review/content-review-workspace'
import {readPlatformFieldObservation} from '../../model/review/content-platform-field-review'
import {compareApprovedFileAnswer,readRegisteredFileAnswer,verifyOriginalFormFileAnswer} from '../../model/review/content-file-answer-reader'
import {readPaperRegistration,readRegisteredPaperAnswer} from '../../model/review/content-paper-answer-reader'
import {prepareAdoptedProduction} from '../../model/adoption/adopted-production-reader'
import {prepareCandidateProduction} from '../../model/review/production/candidate-production-reader'
import {recoverProductionRequest} from '@/views/features/application/smart-bid/domain/content/review/production/production-recovery'
import {readCompletedProductionFiles} from '../../model/review/content-produced-file-review'
import {readOriginalExportRegistration,readOriginalSignedRegistration} from '../../model/review/production/production-registration-reader'
import {readOriginalSignatureRequest} from '../../model/review/submission/content-signature-request-reader'
import {prepareSignedOutputRegistration} from '@/views/features/application/smart-bid/domain/content/review/production/signed-output-registration'
import {preparePaperOutputRegistration} from '@/views/features/application/smart-bid/domain/content/review/production/paper-output-registration'
import type {SmartBidPageActionSubmit} from './publication/smart-bid-action-source'

/** 审定覆盖工作区的宿主、固定范围与证据读取合同。 */
type Review=Parameters<typeof readContentReviewWorkspace>
/** 平台实填观察和原批准依据的读取合同。 */
type Observation=Parameters<typeof readPlatformFieldObservation>
/** 核验原表格文件实填答复所需的定位与证据参数。 */
type FormVerification=Parameters<typeof verifyOriginalFormFileAnswer>
/** 用已采用修订准备正式制作的输入参数组。 */
type FormalProduction=Parameters<typeof prepareAdoptedProduction>
/** 制作指令来自正式选件。供审取候选，正式取原采用及提交证明，页面不能指定版本。 */
type ProductionInstruction=Readonly<{
 /** 指向本轮锁定的选择记录。 */
 selectionRef:string;
   /** 本次需要与回执逐项配对的原请求。 */
   request:FormalProduction[1];
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void;
     /** 按证据引用取得核验所需材料。 */
     readEvidence:FormalProduction[2]['readEvidence']
}>&(Readonly<{
  /** 明确说明本次材料的使用目的。 */
  purpose:'REVIEW';selection:Parameters<typeof prepareCandidateProduction>[1]['selection']}>|
 Readonly<{
   /** 明确说明本次材料的使用目的。 */
   purpose:'FORMAL';adoption:FormalProduction[2]['adoption']}>)
/** 按原制作请求恢复办理结果的定位与读取参数。 */
type ProductionRecovery=Parameters<typeof recoverProductionRequest>
/** 准备签署输出登记时核验签署结果和实件的参数组。 */
type SignedRegistration=Parameters<typeof prepareSignedOutputRegistration>
/** 准备纸质输出登记时核对纸件来源与办理的参数组。 */
type PaperRegistration=Parameters<typeof preparePaperOutputRegistration>

/** 固定审定范围由正式办理记录提供，调用地址只携带引用。 */
export function createContentReviewScriptHost<Runtime extends Pick<PageRuntime,'resolveView'|'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,scope:Omit<Review[0],'runtime'>,sources:Review[2]&Readonly<{
  assertCurrent?:()=>void
  readSelection:(selectionRef:string,signal:AbortSignal)=>Promise<Review[1]&Readonly<{selectionRef:string}>>
  readProductionInstruction?:(selectionRef:string,signal:AbortSignal)=>Promise<ProductionInstruction>
  readProductionSelection?:(selectionRef:string,signal:AbortSignal)=>Promise<Readonly<{
   selectionRef:string;request:ProductionRecovery[0];source:ProductionRecovery[1]
  }>>
  readExportRegistrationSelection?:(selectionRef:string,signal:AbortSignal)=>Promise<Readonly<{
   selectionRef:string;prepared:Parameters<typeof readOriginalExportRegistration>[1]
  }>>
  readSignedRegistrationSelection?:(selectionRef:string,signal:AbortSignal)=>Promise<Readonly<{
   selectionRef:string;request:Parameters<typeof readOriginalSignatureRequest>[1];
   original:SignedRegistration[0];receipt:SignedRegistration[1];open:SignedRegistration[2]['open'];assertCurrent:()=>void
  }>>
  readPaperRegistrationSelection?:(selectionRef:string,signal:AbortSignal)=>Promise<Readonly<{
   selectionRef:string;prepared:PaperRegistration[0];paper:PaperRegistration[1];observed:PaperRegistration[2]
  }>>
  readObservationSelection?:(observationRef:string,signal:AbortSignal)=>Promise<Readonly<{
   approved:Observation[1];input:Observation[2];assertCurrent:()=>void
  }>>
  readFileObservationContext?:(observationRef:string,signal:AbortSignal)=>Promise<Readonly<{
   projectId:string;observationId:string;approved?:Parameters<typeof compareApprovedFileAnswer>[1]
   originalForm?:Readonly<{mapping:FormVerification[1];placement:FormVerification[2]}>;assertCurrent:()=>void
  }>>
  submitAction?:SmartBidPageActionSubmit
 }>){
 const assertOwner=()=>{scope.assertCurrent();sources.assertCurrent?.()}
 return {runtime,assertCurrent:assertOwner,
  async invoke(name:string,input:unknown,signal:AbortSignal){
   if(!isRecord(input)||!identity(input['selectionRef']))
    throw Error('CONTENT_REVIEW_PAGE_COMMAND_REQUIRED')
   const {selectionRef}=input,current=capturePageRuntimeCall(runtime,signal)
   const initialProject=scope.projectId,initialScenario=scope.scenarioId
   const assertCurrent=()=>{
    assertOwner()
    if(!current())
     throw Error('CONTENT_REVIEW_PAGE_STALE')
    if(input['selectionRef']!==selectionRef||scope.projectId!==initialProject||scope.scenarioId!==initialScenario)
     throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
   }
   assertCurrent()
   if((name==='content.review.preparePaperRegistration'||name==='content.review.registerPaper')&&sources.readPaperRegistrationSelection){
    const {submitAction}=sources
    const read=sources.readPaperRegistrationSelection
    const selection=await read(selectionRef,signal)
    const matches=capturePageSelection(selection)
    const assertSelection=()=>{
     assertCurrent()
     if(!matches()||sources.readPaperRegistrationSelection!==read)throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
    }
    assertCurrent()
    if(selection.selectionRef!==selectionRef||selection.prepared.request.projectId!==scope.projectId)
     throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
    const prepared=preparePaperOutputRegistration(selection.prepared,selection.paper,selection.observed)
    const original=await readPaperRegistration({...scope,runtime,assertCurrent:assertSelection},prepared.record,prepared)
    original.assertCurrent()
    if(name==='content.review.preparePaperRegistration')
     return Object.freeze({...prepared,registrationRef:original.state==='REGISTERED'?original.registrationRef:null,
      assertCurrent:original.assertCurrent})
    if(original.state==='REGISTERED')return original
    if(!submitAction||sources.submitAction!==submitAction)throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
    const receipt=await submitAction({operationId:'41',requestKey:selection.prepared.request.requestKey,
     prompt:'登记制作完成的纸件',inputs:{record:prepared.record}},signal)
    return Object.freeze({state:'SUBMITTED' as const,prepared,receipt,assertCurrent:()=>{assertSelection();prepared.assertCurrent()}})
   }
   if((name==='content.review.prepareSignedRegistration'||name==='content.review.registerSigned')&&sources.readSignedRegistrationSelection){
    const {submitAction}=sources
    const read=sources.readSignedRegistrationSelection
    const selection=await read(selectionRef,signal)
    const matches=capturePageSelection(selection)
    const assertSelection=()=>{
     assertCurrent();selection.assertCurrent()
     if(!matches()||sources.readSignedRegistrationSelection!==read)throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
    }
    assertSelection()
    if(selection.selectionRef!==selectionRef||selection.request.projectId!==scope.projectId)
     throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
    const registrationView=runtime.resolveView(buildDataViewKey('ProducedFile','originalSignedRegistration',scope.scenarioId))
    if(registrationView)assertRegistrationViewRefreshable(registrationView,'BID_EXPORT_REGISTRATION_STALE')
    const recovered=await readOriginalSignatureRequest({...scope,runtime,assertCurrent:assertSelection},selection.request)
    if(recovered.state!=='SIGNED')return recovered
    const prepared=await prepareSignedOutputRegistration(selection.original,selection.receipt,{recovered,open:selection.open})
    const registration=await readOriginalSignedRegistration({...scope,runtime,assertCurrent:assertSelection},prepared)
    if(registration.state==='REGISTERED'){
     const registered=registration.resourceVersionId===prepared.record.resourceVersionId?prepared:
      await prepareSignedOutputRegistration(selection.original,{
       ...selection.receipt,resourceVersionId:registration.resourceVersionId,
       assertCurrent:()=>{selection.receipt.assertCurrent();registration.assertCurrent()},
      },{recovered,open:selection.open})
     const assertRegistered=()=>{registration.assertCurrent();registered.assertCurrent()}
     assertRegistered()
     return Object.freeze({...registration,state:'SIGNED_REGISTERED' as const,assertCurrent:assertRegistered})
    }
    registration.assertCurrent()
    if(name==='content.review.prepareSignedRegistration')
     return Object.freeze({state:'PREPARED' as const,...prepared,assertCurrent:registration.assertCurrent})
    if(!submitAction||sources.submitAction!==submitAction)throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
    const receipt=await submitAction({operationId:'41',requestKey:prepared.record.signing.requestKey,
     prompt:'登记制作完成的签后件',inputs:{record:prepared.record}},signal)
    prepared.assertCurrent()
    return Object.freeze({state:'SUBMITTED' as const,prepared,receipt,assertCurrent:prepared.assertCurrent})
   }
   if(name==='content.review.readExportRegistration'&&sources.readExportRegistrationSelection){
    const {projectId,scenarioId}=scope
    const read=sources.readExportRegistrationSelection
    const selection=await read(selectionRef,signal)
    const {prepared}=selection
    const assertSelection=()=>{
     assertCurrent()
     if(scope.projectId!==projectId||scope.scenarioId!==scenarioId||input['selectionRef']!==selectionRef||
      sources.readExportRegistrationSelection!==read||selection.selectionRef!==selectionRef||
      selection.prepared!==prepared||prepared.record.projectId!==projectId)
      throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
    }
    return readOriginalExportRegistration({...scope,runtime,assertCurrent:assertSelection},prepared)
   }
   if(name==='content.review.submitReviewProduction'||name==='content.review.submitFormalProduction'){
    const {readProductionInstruction,submitAction}=sources
    const purpose=name==='content.review.submitReviewProduction'?'REVIEW':'FORMAL'
    const {projectId,scenarioId}=scope
    const error='CONTENT_REVIEW_PAGE_SELECTION_SCOPE'
    if(Object.keys(input).length!==1||!readProductionInstruction||!submitAction)throw Error(error)
    const instruction=await readProductionInstruction(selectionRef,signal)
    const assertInstruction=()=>{
     assertCurrent()
     instruction.assertCurrent()
     if(instruction.selectionRef!==selectionRef||instruction.purpose!==purpose||instruction.request.projectId!==projectId||
      scope.projectId!==projectId||scope.scenarioId!==scenarioId||sources.readProductionInstruction!==readProductionInstruction||
      sources.submitAction!==submitAction)throw Error(error)
    }
    assertInstruction()
    const host={runtime,projectId,scenarioId,assertCurrent:assertInstruction}
    const prepared=instruction.purpose==='REVIEW'
     ?await prepareCandidateProduction(host,instruction,instruction.readEvidence)
     :await prepareAdoptedProduction(host,instruction.request,instruction)
    prepared.assertCurrent()
    assertInstruction()
    const receipt=await submitAction({operationId:'40',requestKey:prepared.request.requestKey,
     prompt:'生成待核件',inputs:prepared.request},signal)
    return Object.freeze({state:'SUBMITTED' as const,request:prepared.request,receipt,assertCurrent:prepared.assertCurrent})
   }
   if(name==='content.review.recoverProduction'&&sources.readProductionSelection){
    const {readProductionSelection,openFile}=sources
    const selection=await readProductionSelection(selectionRef,signal)
    const {request,source}=selection,{lookup}=source
    const assertSelection=()=>{
     assertCurrent();source.assertCurrent()
     if(selection.selectionRef!==selectionRef||selection.request!==request||selection.source!==source||
      source.lookup!==lookup||sources.readProductionSelection!==readProductionSelection||sources.openFile!==openFile||
      request.projectId!==scope.projectId)throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
    }
    assertSelection()
    const result=await recoverProductionRequest(request,{
     lookup:original=>source.lookup(original),assertCurrent:assertSelection,
    })
    if(result.state!=='COMPLETED'&&result.state!=='PARTIAL')return result
    const verified=await readCompletedProductionFiles({...scope,runtime,assertCurrent:assertSelection},result,openFile)
    return Object.freeze({state:result.state,verifiedFiles:verified.files,assertCurrent:verified.assertCurrent,
     ...(result.state==='PARTIAL'?{missingScopeRefs:result.missingScopeRefs}:{})})
   }
   if(name==='content.review.readPaperObservation')
    return readRegisteredPaperAnswer({...scope,runtime,assertCurrent},selectionRef)
   if(name==='content.review.readFileObservation'){
    const answer=await readRegisteredFileAnswer({...scope,runtime,assertCurrent},selectionRef,sources.openFile)
    const context=await sources.readFileObservationContext?.(selectionRef,signal)
    if(context&&(context.observationId!==selectionRef||context.projectId!==scope.projectId))
     throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
    context?.assertCurrent()
    answer.assertCurrent()
    const comparison=context?.approved&&compareApprovedFileAnswer(answer,context.approved)
    const originalForm=await answer.readOriginalForm()
    const form=originalForm??(context?.originalForm&&verifyOriginalFormFileAnswer(answer,context.originalForm.mapping,context.originalForm.placement))
    const assertAnswer=()=>{answer.assertCurrent();context?.assertCurrent();comparison?.assertCurrent();form?.assertCurrent()}
    return Object.freeze({...answer,...(comparison?{comparison}:{}),...(form?{form}:{}),assertCurrent:assertAnswer})
   }
   if(name==='content.review.readPlatformObservation'&&sources.readObservationSelection){
    const selection=await sources.readObservationSelection(selectionRef,signal)
    const assertSelection=()=>{assertCurrent();selection.assertCurrent()}
    assertSelection()
    if(selection.input.observationId!==selectionRef||selection.approved.projectId!==scope.projectId)
     throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
    return readPlatformFieldObservation({...scope,runtime,assertCurrent:assertSelection},selection.approved,selection.input)
   }
   if(name!=='content.review.readCoverage')throw Error('CONTENT_REVIEW_PAGE_COMMAND_REQUIRED')
   const {readSelection}=sources
   const {projectId,scenarioId}=scope
   const selection=await readSelection(selectionRef,signal)
   const assertReview=()=>{
    assertCurrent()
    if(sources.readSelection!==readSelection||scope.projectId!==projectId||scope.scenarioId!==scenarioId||
     input['selectionRef']!==selectionRef||selection.selectionRef!==selectionRef||selection.projectId!==projectId)
     throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
   }
   return readContentReviewWorkspace({...scope,runtime,assertCurrent:assertReview},selection,sources)
  },
 }
}
