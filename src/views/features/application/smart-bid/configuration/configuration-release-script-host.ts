/**
 * @module app:views/features/application/smart-bid/configuration/configuration-release-script-host
 * 职责：页19按已绑定作用域回查配置启停的原请求。
 * 边界：仅使用当前绑定的配置范围，启停由正式命令执行，影响核验另取使用记录。
 * AI用途：按按钮核对决定、候选版本及预期指针，证据更换后停止派发。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readRegisteredConfigurationRelease} from './configuration-release-reader'
import {readRegisteredConfigurationChannel,readRegisteredConfigurationVersion,type ConfigurationScope} from './configuration-channel-reader'
import {assessConfigurationDisableImpact} from '@/views/features/application/smart-bid/domain/content/references/configuration/configuration-disable-impact'

import {prepareConfigurationRelease} from '@/views/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision'
import type {JsonValue} from '@spark-appworks/spark-json-document'

/** 回查原配置办理所需的运行宿主与请求身份。 */
type Read=Parameters<typeof readRegisteredConfigurationRelease>
/** 停用影响核对使用的原决定及已锁定使用清单。 */
type Impact=Parameters<typeof assessConfigurationDisableImpact>
/** 按原配置版本和停用回执读取使用范围，响应当前调用的取消信号。 */
type ImpactReader=(original:Readonly<Pick<Impact[0],'kind'|'key'|'scopeId'|'versionId'|'digest'|'releaseRef'>>,signal:AbortSignal)=>
 Promise<Readonly<{stop:Impact[0];uses:Impact[1]}>>

/** 准备配置启停所需的范围、预期指针和编审决定。 */
type Prepare=Parameters<typeof prepareConfigurationRelease>

/** 外部读取结果必须与当前按钮对应，不能把另一种决定交给本次提交。 */
function matchesReleaseAction(decision:Prepare[2],expected:Prepare[2]['action']){
 return decision.action===expected
}
/** 当前作用域指针版本与已选配置版本，新建指针时可为空。 */
type Pointer=Prepare[0]&Readonly<{
  /** 核验当前生效指向是否改变的版本。 */
  pointerVersion:string|null;
  /** 与对象身份配对使用的版本值，核对时保持原版本。 */
  version:Readonly<{versionId:string;digest:string}>|null;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 按指定候选版本读取启用决定和同次指针依据。 */
type CandidateReader=(selection:Prepare[0]&Readonly<{versionId:string}>,signal:AbortSignal)=>Promise<Readonly<{
 decision:Extract<Prepare[2],{action:'ENABLE'}>
 pointer:Pointer
}>>
/** 按原生效版本及决定引用读取停用依据。 */
type DisableReader=(selection:Prepare[0]&Readonly<{versionId:string;decisionRef:string}>,signal:AbortSignal)=>Promise<Readonly<{
 decision:Extract<Prepare[2],{action:'DISABLE'}>
}>>
/** 提交前固定的启停记录、请求摘要及有效性检查。 */
type PreparedRelease=Awaited<ReturnType<typeof prepareConfigurationRelease>>
/** 当前宿主提供的启用和停用提交入口，分别核实是否可用。 */
type ReleaseOwner=Readonly<{
 /** 按原配置身份提交启用请求。 */
 submitEnable?:(prepared:PreparedRelease,signal:AbortSignal)=>Promise<JsonValue>
 /** 按原配置身份提交停用请求。 */
 submitDisable?:(prepared:PreparedRelease,signal:AbortSignal)=>Promise<JsonValue>
}>

/** 页面提供原配置与请求引用，作用域由当前正式宿主限定。 */
export function createConfigurationReleaseScriptHost<Runtime extends Pick<PageRuntime,'resolveView'|'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,host:Omit<Read[0],'runtime'>&Readonly<{configurationScope?:ConfigurationScope}>,
 {readDisableImpact,readCandidate,readDisableDecision,submitEnable,submitDisable}:Readonly<{
  readDisableImpact?:ImpactReader;readCandidate?:CandidateReader;readDisableDecision?:DisableReader
 }>&ReleaseOwner={}){
 const {scopeId,scenarioId,configurationScope}=host
 const assertBinding=()=>{
  host.assertCurrent()
  if(host.scopeId!==scopeId||host.scenarioId!==scenarioId||host.configurationScope!==configurationScope)
   throw Error('CONFIGURATION_RELEASE_PAGE_STALE')
 }
 // 回查不依赖新决定。准备须有对应读取方，提交还须有同方向的执行入口。
 const resolveCommand=(name:string)=>{
  if(name==='configuration.release.readOriginal')return {kind:'original'} as const
  if(!configurationScope)return undefined
  if(name==='configuration.release.readCurrentChannel')return {kind:'channel',configurationScope} as const
  if(readDisableDecision&&(name==='configuration.release.prepareDisable'||name==='configuration.release.submitDisable'&&submitDisable))
   return {kind:'disable',configurationScope,readDisableDecision,submit:name==='configuration.release.submitDisable'} as const
  if(readCandidate&&(name==='configuration.release.prepareEnable'||name==='configuration.release.submitEnable'&&submitEnable))
   return {kind:'enable',configurationScope,readCandidate,submit:name==='configuration.release.submitEnable'} as const
  return undefined
 }
 return {runtime,assertCurrent:assertBinding,supportsCommand:(name:string)=>resolveCommand(name)!==undefined,
  invoke(name:string,input:unknown,signal:AbortSignal){
  const error='CONFIGURATION_RELEASE_PAGE_REQUEST'
  if(!isRecord(input)||Object.hasOwn(input,'scopeId'))throw Error(error)
  const current=capturePageRuntimeCall(runtime,signal)
  const originalFields=Object.entries(input)
  const assertCurrent=()=>{
   assertBinding()
   if(!current()||Object.keys(input).length!==originalFields.length||originalFields.some(([field,value])=>input[field]!==value))
    throw Error('CONFIGURATION_RELEASE_PAGE_STALE')
  }
  assertBinding()
  const target=resolveCommand(name)
  if(!target)throw Error(error)
  if(target.kind==='channel'){
   const {kind,key}=input
   if(Object.keys(input).length!==2||!identity(kind)||!identity(key))throw Error(error)
   return readRegisteredConfigurationChannel({...host,runtime,assertCurrent,configurationScope:target.configurationScope},{kind,key})
  }
  if(target.kind==='disable'){
   const readDecision=target.readDisableDecision
   const {kind,key,requestKey,versionId,decisionRef}=input
   if(Object.keys(input).length!==5||!identity(kind)||!identity(key)||!identity(requestKey)||
    !identity(versionId)||!identity(decisionRef))throw Error(error)
   const selection={kind,key,scopeId}
   assertCurrent()
   return Promise.all([
    readDecision({...selection,versionId,decisionRef},signal),
    readRegisteredConfigurationChannel({...host,runtime,assertCurrent,configurationScope:target.configurationScope},{kind,key}),
   ]).then(async ([selected,pointer])=>{
    const {decision}=selected
    const assertEvidence=()=>{
     assertCurrent();pointer.assertCurrent();decision.assertCurrent()
     if(selected.decision!==decision)throw Error('CONFIGURATION_RELEASE_EVIDENCE_STALE')
    }
    assertEvidence()
    if(!matchesReleaseAction(decision,'DISABLE')||pointer.state!=='ACTIVE'||decision.decisionRef!==decisionRef||decision.original.versionId!==versionId||
     pointer.versionDigest!==decision.original.digest)
     throw Error('CONFIGURATION_RELEASE_DISABLE_SCOPE')
    const assertSelection=captureReleaseSelection(decision)
    const assertVersion=await readRegisteredConfigurationVersion({...host,runtime,assertCurrent},
     {kind,key,hash:pointer.versionDigest},versionId)
    const prepared=await prepareConfigurationRelease(selection,{requestKey,expectedPointerVersion:pointer.pointerVersion},
     {...decision,assertCurrent:()=>{assertEvidence();assertVersion();assertSelection()}})
    if(target.submit){
     prepared.assertCurrent()
     const outcome=await submitDisable?.(prepared,signal)
     prepared.assertCurrent()
     if(outcome===undefined)throw Error('CONFIGURATION_RELEASE_COMMAND_REQUIRED')
     return Object.freeze({release:prepared,outcome,assertCurrent:prepared.assertCurrent})
    }
    return prepared
   })
  }
  if(target.kind==='enable'){
   const readDecision=target.readCandidate
   const {kind,key,requestKey,versionId}=input
   if(Object.keys(input).length!==4||!identity(kind)||!identity(key)||!identity(requestKey)||!identity(versionId))throw Error(error)
   const selection={kind,key,scopeId}
   assertCurrent()
   return Promise.all([
    readDecision({...selection,versionId},signal),
    readRegisteredConfigurationChannel({...host,runtime,assertCurrent,configurationScope:target.configurationScope},{kind,key}),
   ]).then(async ([selected,channel])=>{
    const {decision,pointer}=selected
    const assertEvidence=()=>{
     assertCurrent();pointer.assertCurrent();decision.assertCurrent();channel.assertCurrent()
     if(selected.decision!==decision||selected.pointer!==pointer)throw Error('CONFIGURATION_RELEASE_EVIDENCE_STALE')
    }
    assertEvidence()
    const expectedPointerVersion=channel.state==='MISSING'?null:channel.pointerVersion
    if(!matchesReleaseAction(decision,'ENABLE')||pointer.kind!==kind||pointer.key!==key||pointer.scopeId!==scopeId||decision.candidate.versionId!==versionId||
     pointer.pointerVersion!==expectedPointerVersion||(channel.state==='ACTIVE'?
      !pointer.version||!identity(pointer.version.versionId)||pointer.version.digest!==channel.versionDigest:
      pointer.version!==null))throw Error('CONFIGURATION_RELEASE_CANDIDATE_SCOPE')
    const assertSelection=captureReleaseSelection(decision,pointer)
    const assertVersion=await readRegisteredConfigurationVersion({...host,runtime,assertCurrent},
     {kind,key,hash:decision.candidate.digest},versionId)
    const currentVersion=pointer.version===null?null:Object.freeze({...pointer.version})
    const prepared=await prepareConfigurationRelease(selection,{requestKey,expectedPointerVersion},
      {...decision,assertCurrent:()=>{assertEvidence();assertVersion();assertSelection()}})
    if(target.submit){
     prepared.assertCurrent()
     const outcome=await submitEnable?.(prepared,signal)
     prepared.assertCurrent()
     if(outcome===undefined)throw Error('CONFIGURATION_RELEASE_COMMAND_REQUIRED')
     return Object.freeze({release:prepared,currentVersion,outcome,assertCurrent:prepared.assertCurrent})
    }
    return Object.freeze({...prepared,currentVersion})
   })
  }
  const {kind,key,requestKey,requestDigest,action,versionId,versionDigest,expectedPointerVersion}=input
  if(!identity(kind)||!identity(key)||!identity(requestKey)||!identity(requestDigest)||!identity(versionId)||!identity(versionDigest)||
   (action!=='ENABLE'&&action!=='DISABLE')||(expectedPointerVersion!==null&&!identity(expectedPointerVersion)))throw Error(error)
  return readRegisteredConfigurationRelease({...host,runtime,assertCurrent},{kind,key,requestKey,requestDigest,action,
   expectedPointerVersion,scopeId,version:{versionId,digest:versionDigest}}).then(async result=>{
   if(result.status!=='APPLIED'||result.state!=='DISABLED')return result
   if(!readDisableImpact)return Object.freeze({...result,impactState:'PENDING' as const})
   const {releaseRef}=result,digest=versionDigest
   const original=Object.freeze({kind,key,scopeId,versionId,digest,releaseRef})
   try{
    const {stop,uses}=await readDisableImpact(original,signal)
    result.assertCurrent()
    if(stop.kind!==kind||stop.key!==key||stop.scopeId!==scopeId||stop.versionId!==versionId||stop.digest!==digest||
     stop.releaseRef!==releaseRef)throw Error('CONFIGURATION_DISABLE_IMPACT_SCOPE')
    const impact=assessConfigurationDisableImpact(stop,uses)
    return Object.freeze({...result,impact,assertCurrent:()=>{result.assertCurrent();impact.assertCurrent()}})
   }catch{
    result.assertCurrent()
    return Object.freeze({...result,impactState:'UNVERIFIED' as const})
   }
  })
 }}
}

/** 版本回读和摘要计算期间，原编审决定、原版及指针不得被同一宿主改写。 */
function captureReleaseSelection(decision:Prepare[2],pointer?:Pointer){
 const action=decision.action
 const values=()=>{
  if(decision.action!==action)throw Error('CONFIGURATION_RELEASE_EVIDENCE_STALE')
  const version=decision.action==='ENABLE'?decision.candidate:decision.original
  const evidence=decision.action==='ENABLE'?[decision.typeCheckRef,decision.closureCheckRef,decision.reviewRef]:
   [decision.effectiveAt,decision.stopScope]
  return [decision.action,decision.scopeId,decision.key,decision.kind,decision.decisionRef,decision.authorityRef,
   version,version.versionId,version.digest,pointer?.kind,pointer?.key,pointer?.scopeId,pointer?.pointerVersion,
   pointer?.version,pointer?.version?.versionId,pointer?.version?.digest,...evidence]
 }
 const original=values()
 return ()=>{
  const current=values()
  if(current.length!==original.length||original.some((value,index)=>current[index]!==value))
   throw Error('CONFIGURATION_RELEASE_EVIDENCE_STALE')
 }
}
