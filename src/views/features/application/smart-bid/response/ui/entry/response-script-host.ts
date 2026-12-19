/**
 * @module app:views/features/application/smart-bid/response/ui/entry/response-script-host
 * 职责：在同一页10运行实例提供报价、担保及固定事实读取。
 * 边界：消费发布宿主的正式来源，不能由页面自定项目或授权。
 * AI用途：在同次响应中复核报价、担保、拟任与承诺来源，换依据后重新读取。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {createApprovedPriceScriptHost} from './approved-price-script-host'
import {createBidSecurityScriptHost} from './bid-security-script-host'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readContentBaselineFactUse} from '../../../authoring/model/content-baseline-reader'
import {capturePageSelection} from '../../../authority/original-registration-view'
import {readRegisteredResponseAssignment} from '../../model/response-assignment-reader'

import {reviewPersonAppointment} from '@/views/features/application/smart-bid/domain/content/references/commercial/person-appointment-review'

import {checkCommitmentApprovalCoverage,prepareApprovedCommitmentFacts} from '@/views/features/application/smart-bid/domain/content/references/commercial/commitment-approval-coverage'

/**
 * 当前项目和用途下待逐项核对的承诺字段及批准记录。
 * @property projectId 定位本次投标业务项目，独立于承载页面的应用标识。
 * @property scopeRef 指向原操作允许覆盖的范围。
 * @property purposeRef 指向明确登记的业务用途。
 * @property fields 当前内容需要逐项处理的字段集合。
 * @property approvals 本次核验所依据的审批记录。
 * @property assertCurrent 在采用结果或发起下一步前核对原调用仍有效，失效即中止。
 */
type Commitment=Parameters<typeof checkCommitmentApprovalCoverage>[0]
/**
 * 提供事实来源清单、主张身份与有效性检查的宿主依据。
 * @property projectId 定位本次投标业务项目，独立于承载页面的应用标识。
 * @property scopeRef 指向原操作允许覆盖的范围。
 * @property sourceIds 限定本次实际采用的来源集合。
 * @property claimId 标识需要核对证据的具体主张。
 * @property assertCurrent 在采用结果或发起下一步前核对原调用仍有效，失效即中止。
 */
type CommitmentSource=Parameters<typeof prepareApprovedCommitmentFacts>[1]
/** 按拟任请求和原证据复核人员安排所需的参数组。 */
type Appointment=Parameters<typeof reviewPersonAppointment>

/**
 * 页10共同使用的报价范围、担保场景和业务时点。
 * @property assertCurrent 在采用结果或发起下一步前核对原调用仍有效，失效即中止。
 * @property scenarioId 定位本次装配或读取的场景，区别于页面工具标识。
 * @property scopeRef 指向原操作允许覆盖的范围。
 */
type Scope=Parameters<typeof createApprovedPriceScriptHost>[1]&Parameters<typeof createBidSecurityScriptHost>[1]
/** 由当前宿主提供的商务证据、分工及固定事实读取能力。 */
type Sources=Readonly<{
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent?:()=>void
 /** 按原报价与版本读取价格依据。 */
 readPriceEvidence:Parameters<typeof createApprovedPriceScriptHost>[2]
 /** 读取本次保证事项对应的原始回执。 */
 readSecurityReceipts:Parameters<typeof createBidSecurityScriptHost>[2]
 /** 核实人员任用所依据的证明。 */
 appointmentBasis?:Readonly<{projectId:string;enterpriseId:string;assertCurrent:()=>void;
  read:(appointmentRef:string,signal:AbortSignal)=>Promise<Readonly<{appointmentRef:string;request:Appointment[0];evidence:Appointment[1]}>>}>
 /** 本项承诺所依据的原始记录。 */
 commitmentBasis?:Readonly<{projectId:string;assertCurrent:()=>void;
  read:(commitmentRef:string,signal:AbortSignal)=>Promise<Readonly<{
   commitmentRef:string;coverage:Commitment;source:CommitmentSource
  }>>}>
 /** 追溯责任分派所采用的依据。 */
 assignmentBasis?:Readonly<{projectId:string;baselineId:string;assertCurrent:()=>void}>
 /** 本次内容明确锁定的事实及版本。 */
 fixedFacts?:Readonly<{
  projectId:string
  basis:Omit<Parameters<typeof readContentBaselineFactUse>[1],'factId'|'version'|'purposeRef'|'useAt'>
  assertCurrent:()=>void
  readUse:Parameters<typeof readContentBaselineFactUse>[2]
 }>
}>

/** 页面传事实键；目标修订基线从正式宿主取得。 */
export function createBidResponseScriptHost<Runtime extends Pick<PageRuntime,'resolveView'|'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,scope:Scope,sources:Sources,
){
 const assertOwner=()=>{scope.assertCurrent();sources.assertCurrent?.()}
 const ownedScope={...scope,assertCurrent:assertOwner}
 const {readPriceEvidence}=sources
 const {readSecurityReceipts}=sources
 const security=createBidSecurityScriptHost(runtime,{...ownedScope,assertCurrent:()=>{
  assertOwner()
  if(sources.readSecurityReceipts!==readSecurityReceipts||scope.scenarioId!==ownedScope.scenarioId||
   scope.scopeRef!==ownedScope.scopeRef||scope.asOf!==ownedScope.asOf)throw Error('BID_SECURITY_PAGE_STALE')
 }},readSecurityReceipts)
 return {runtime,assertCurrent:assertOwner,invoke(name:string,input:unknown,signal:AbortSignal){
  if(name==='bid.response.reviewCommitment'){
   const basis=sources.commitmentBasis
   if(!basis||!isRecord(input)||Object.keys(input).length!==1||!identity(input['commitmentRef']))
    throw Error('BID_RESPONSE_COMMITMENT_REQUEST')
   const {commitmentRef}=input,current=capturePageRuntimeCall(runtime,signal)
   const {projectId,read}=basis,{scenarioId,scopeRef,purposeRef,asOf}=scope
   const assertCurrent=()=>{
    assertOwner()
    basis.assertCurrent()
    if(!current()||sources.commitmentBasis!==basis||basis.projectId!==projectId||basis.read!==read||
     input['commitmentRef']!==commitmentRef||scope.scenarioId!==scenarioId||scope.scopeRef!==scopeRef||
     scope.purposeRef!==purposeRef||scope.asOf!==asOf)
     throw Error('BID_RESPONSE_COMMITMENT_STALE')
   }
   assertCurrent()
   return basis.read(commitmentRef,signal).then(selected=>{
    assertCurrent()
    const {coverage,source}=selected
    if(selected.commitmentRef!==commitmentRef||coverage.projectId!==basis.projectId||source.projectId!==basis.projectId||
     coverage.scopeRef!==scope.scopeRef||source.scopeRef!==scope.scopeRef||coverage.purposeRef!==scope.purposeRef)
     throw Error('BID_RESPONSE_COMMITMENT_REQUEST')
    const reviewed=checkCommitmentApprovalCoverage({...coverage,
     get fields(){return coverage.fields},
     get approvals(){return coverage.approvals},
     assertCurrent:()=>{
      coverage.assertCurrent();source.assertCurrent();assertCurrent()
      if(selected.commitmentRef!==commitmentRef||selected.coverage!==coverage||selected.source!==source||
       coverage.projectId!==projectId||coverage.scopeRef!==scopeRef||coverage.purposeRef!==purposeRef||
       source.projectId!==projectId||source.scopeRef!==scopeRef)throw Error('BID_RESPONSE_COMMITMENT_STALE')
     },
    })
    if(!reviewed.ready)return reviewed
    const prepared=prepareApprovedCommitmentFacts(reviewed,source)
    return Object.freeze({...reviewed,facts:prepared.facts,assertCurrent:prepared.assertCurrent})
   })
  }
  if(name==='bid.response.reviewAppointment'){
   const basis=sources.appointmentBasis
   if(!basis||!isRecord(input)||Object.keys(input).length!==1||!identity(input['appointmentRef']))
    throw Error('BID_RESPONSE_APPOINTMENT_REQUEST')
   const {appointmentRef}=input,current=capturePageRuntimeCall(runtime,signal)
   const {projectId,enterpriseId,read}=basis,{scenarioId,scopeRef,purposeRef}=scope
   const assertCurrent=()=>{
    assertOwner()
    basis.assertCurrent()
    if(!current()||input['appointmentRef']!==appointmentRef||sources.appointmentBasis!==basis||
     basis.read!==read||basis.projectId!==projectId||basis.enterpriseId!==enterpriseId||
     scope.scenarioId!==scenarioId||scope.scopeRef!==scopeRef||scope.purposeRef!==purposeRef)
     throw Error('BID_RESPONSE_APPOINTMENT_STALE')
   }
   assertCurrent()
   return basis.read(appointmentRef,signal).then(selected=>{
    assertCurrent()
    const {request,evidence}=selected
    if(selected.appointmentRef!==appointmentRef||request.projectId!==basis.projectId||request.enterpriseId!==basis.enterpriseId||
     request.scopeRef!==scope.scopeRef||request.purposeRef!==scope.purposeRef)throw Error('BID_RESPONSE_APPOINTMENT_REQUEST')
    const reviewed=reviewPersonAppointment(request,evidence)
    return Object.freeze({...reviewed,assertCurrent:()=>{
     assertCurrent();reviewed.assertCurrent()
     if(selected.appointmentRef!==appointmentRef||selected.request!==request||selected.evidence!==evidence)
      throw Error('BID_RESPONSE_APPOINTMENT_STALE')
    }})
   })
  }
  if(name==='bid.response.readSecurity')return security.invoke(name,input,signal)
  if(name==='bid.response.readAssignment'){
   const {assignmentBasis}=sources
   if(!assignmentBasis||!isRecord(input)||Object.keys(input).length!==1||!identity(input['assignmentId']))
    throw Error('BID_RESPONSE_ASSIGNMENT_REQUEST')
   const selected=capturePageSelection(input)
   const {projectId,baselineId}=assignmentBasis
   const scenarioId=scope.scenarioId,assignmentId=input['assignmentId']
   const current=capturePageRuntimeCall(runtime,signal)
   const assertCurrent=()=>{
    assertOwner()
    assignmentBasis.assertCurrent()
    if(!selected()||sources.assignmentBasis!==assignmentBasis||scope.scenarioId!==scenarioId||
     assignmentBasis.projectId!==projectId||assignmentBasis.baselineId!==baselineId)throw Error('BID_RESPONSE_ASSIGNMENT_STALE')
    if(!current())
     throw Error('BID_RESPONSE_ASSIGNMENT_STALE')
   }
   assertCurrent()
   return readRegisteredResponseAssignment({projectId,baselineId,runtime,scenarioId,assertCurrent},assignmentId)
  }
  if(name==='bid.response.readFixedFact'){
   const {fixedFacts}=sources
   if(!fixedFacts||!isRecord(input)||Object.keys(input).length!==1||!identity(input['factId']))
    throw Error('BID_RESPONSE_FACT_REQUEST')
   const current=capturePageRuntimeCall(runtime,signal)
   const {projectId,basis,readUse}=fixedFacts,{baselineId,stageRef,scopeRef}=basis
   const {scenarioId,purposeRef,asOf:useAt}=scope,factId=input['factId']
   const assertCurrent=()=>{
    assertOwner()
    fixedFacts.assertCurrent()
    if(!current()||sources.fixedFacts!==fixedFacts||fixedFacts.projectId!==projectId||
     fixedFacts.readUse!==readUse||fixedFacts.basis!==basis||basis.baselineId!==baselineId||
     basis.stageRef!==stageRef||basis.scopeRef!==scopeRef||input['factId']!==factId||
     scope.scenarioId!==scenarioId||scope.purposeRef!==purposeRef||scope.asOf!==useAt)
     throw Error('BID_RESPONSE_FACT_STALE')
   }
   return readContentBaselineFactUse({runtime,scenarioId,projectId,assertCurrent},
    {baselineId,stageRef,scopeRef,factId,purposeRef,useAt},readUse)
  }
  const assertPrice=()=>{
   assertOwner()
   if(sources.readPriceEvidence!==readPriceEvidence||scope.scopeRef!==ownedScope.scopeRef||
    scope.scenarioId!==ownedScope.scenarioId||scope.purposeRef!==ownedScope.purposeRef||
    scope.rateOnly!==ownedScope.rateOnly)throw Error('BID_APPROVED_PRICE_PAGE_STALE')
  }
  const price=createApprovedPriceScriptHost(runtime,{...ownedScope,assertCurrent:assertPrice},readPriceEvidence)
  return price.invoke(name,input,signal)
 }}
}
