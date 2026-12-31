/**
 * @module @/platform-adapters/resources:system/enterprise-registration/enterprise-initialization-resource
 * 职责：提交单次企业初始化命令，确认本次受理回执并查询原企业的审核状态。
 * 边界：已收到本次受理回执且原企业状态为已入驻时结清该命令。企业开通就绪需要独立服务证据。
 * AI用途：按原命令和企业键核对受理与入驻状态，结果未知时避免重复初始化。
 */
import {DataSetCommandAttempt,type BindCommandSubmitOptions,type DataRow,type DataView} from '@spark-appworks/spark-data'
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {LowcodeApiError} from '@/platform-adapters/api/core/lowcode-api-error'
import {EnterpriseInitializationApi, type InitializationReceipt} from '@/platform-adapters/api/platform/resources/system/enterprise-initialization-api'
import {readEnterpriseAuditState, uniqueEnterpriseRow} from './enterprise-audit-readback'

/** list为审核列表视图，readback为按enterpriseId输入参数过滤的同模型回读视图，二者与命令视图须属同一DataSet。 */
type EnterpriseInitializationOptions=Readonly<{
 /** 按范围读取配置目录。 */
 list:DataView
 /** 按原始目标回读提交后的结果。 */
 readback:DataView
 /** 供资源适配器使用的请求客户端，执行域由宿主提供。 */
 http:HttpClientBase
 /** 使用前读取当前会话的请求范围，避免切域后沿用旧值。 */
 readScope:()=>Readonly<{token:string;headers:Readonly<Record<string,string>>}>
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
}>
type Intent = {
 readonly enterpriseId: string
 readonly shortName: string
 readonly assertRead: () => void
 readonly attempt: DataSetCommandAttempt
 acceptance?: InitializationReceipt
}
class EnterpriseInitializationUnknown extends Error{}

const admissionsByCommand = new WeakMap<DataView, ReadonlySet<string>>()

/** 仅用于阻止本次办理中滞后列表的矛盾决定，不能证明企业已开通或授予审核权。 */
export function hasObservedAdmission(command: DataView, enterpriseId: string): boolean {
  return admissionsByCommand.get(command)?.has(enterpriseId) === true
}

/** 命令行ID只标识本次本地捕获，不作为后端幂等键或初始化任务ID。 */
export class EnterpriseInitializationResource{
 /** 定位本次读写所指向的资源，独立于视图名称。 */
 static readonly resourceId='enterprise:initialization'
 readonly #api:EnterpriseInitializationApi
 readonly #scope:string
 /** 从原场景接收企业审核、回读视图和执行域检查，限定一次初始化办理。 */
 constructor(private readonly input:EnterpriseInitializationOptions){
  this.#scope=input.readScope().token
  if(!this.#scope.trim())throw Error('企业初始化scope缺失')
  this.#api=new EnterpriseInitializationApi(input.http)
 }
 /** 绑定pagedata已装配的命令视图；未知结果不提供放弃能力，避免二次初始化。 */
 binding(command:DataView):BindCommandSubmitOptions{
  const {list,readback,readScope,assertCurrent}=this.input,intents=new Map<string,Intent>()
  // 原列表可能尚未刷新，命令行也可能已被清理。仅在本次绑定内防止重复初始化。
  const observedAdmissions = new Set<string>()
  let submitting = false
  const guard=()=>{
   assertCurrent()
   const ds=command.dataSet
   if(readScope().token!==this.#scope||command.destroyed||list.destroyed||readback.destroyed||!ds||ds.destroyed
    ||list.dataSet!==ds||readback.dataSet!==ds||command.dataTable?.resourceType!=='command'
    ||command.dataTable.resourceId!==EnterpriseInitializationResource.resourceId||command.primaryKey!=='commandId'
    ||list.dataTable?.modelBinding?.modelName!=='Base_Enterprise_Info'||list.dataTable!==readback.dataTable||list===readback
    ||list.primaryKey!=='rowid'||readback.primaryKey!=='rowid')throw Error('ENTERPRISE_INIT_SCOPE: 企业初始化命令资源已失效')
  }
  const source=(enterpriseId:string)=>{
   if(observedAdmissions.has(enterpriseId))throw Error('ENTERPRISE_INIT_STATE: 原企业已入驻，请刷新列表核对开通状态')
   const row=uniqueEnterpriseRow(list,enterpriseId)
   if(!row||list.hasEditingChanges()||list.dirtyTracking.hasPendingChanges()||list.hasUnconfirmedSave)throw Error('ENTERPRISE_INIT_SOURCE: 企业不在当前列表或列表有待提交修改')
   const state=list.fieldAccess(row,'CheckState')
   if(state.read!=='visible'||state.write!=='allowed'||list.fieldAccess(row,'ShortName').read!=='visible')throw Error('ENTERPRISE_INIT_PERMISSION: 当前企业审核状态不可写或英文简称不可读')
   if(String(row['CheckState'])!=='0')throw Error('ENTERPRISE_INIT_STATE: 仅待审核企业可以审核通过')
   const shortName=row['ShortName']
   if(typeof shortName!=='string'||!shortName.trim())throw Error('ENTERPRISE_INIT_SOURCE: 企业英文简称为空')
   // 接口只接收简称。可见冲突足以拒绝，当前页无冲突不能证明全局唯一。
   if(shortName!==shortName.trim())throw Error('ENTERPRISE_INIT_SOURCE: 企业英文简称含首尾空白，无法确定初始化目标')
   for(const candidate of list.rows){
    if(candidate===row||list.fieldAccess(candidate,'ShortName').read!=='visible')continue
    const other=candidate['ShortName']
    if(typeof other==='string'&&other.trim()===shortName)throw Error('ENTERPRISE_INIT_SOURCE: 企业英文简称冲突，无法唯一定位初始化目标')
   }
   return {row,shortName}
  }
  const assertSource=(intent:Intent)=>{
   intent.assertRead()
   if(source(intent.enterpriseId).shortName!==intent.shortName)throw Error('ENTERPRISE_INIT_SOURCE: 企业英文简称已变化')
  }
  const capture=(row:Readonly<DataRow>):Intent=>{
   const id=row['commandId'],intent=typeof id==='string'?intents.get(id):undefined
   if(!intent||row['enterpriseId']!==intent.enterpriseId)throw Error('ENTERPRISE_INIT_CAPTURE: 命令与原审核意图不符')
   return intent
  }
  const receipt=(row:Readonly<DataRow>)=>({commandId:row['commandId'],enterpriseId:row['enterpriseId'],outcome:'accepted-admission-observed'})
  const verifyAdmission=async(intent:Intent)=>{
   let state: string
   try {
    const readState=await readEnterpriseAuditState(readback,intent.enterpriseId,guard)
    const observed=readState()
    state=observed.state
    readback.captureReadRow(observed.row,['ShortName'])()
    const name=observed.row['ShortName']
    if(name!==intent.shortName)throw Error('原企业英文简称与初始化目标不一致')
   } catch (cause) {
    throw new EnterpriseInitializationUnknown(`原结果待核：${cause instanceof Error?cause.message:String(cause)}`,{cause})
   }
   if(state!=='1')throw new EnterpriseInitializationUnknown('原企业审核状态尚未变为已入驻；结果未知，请核验原提交')
   if(!intent.acceptance)throw new EnterpriseInitializationUnknown('原企业审核状态为已入驻，本次任务受理结果仍未知；禁止重发')
   intent.attempt.confirm()
   observedAdmissions.add(intent.enterpriseId)
  }
  guard()
  admissionsByCommand.set(command, observedAdmissions)
  return{resource:{resourceType:'command',resourceId:EnterpriseInitializationResource.resourceId},inputFields:['enterpriseId'],guard,
   createKey:()=>crypto.randomUUID(),allowAbandonUnconfirmed:false,
   onPrepareInput:row=>{
    guard()
    for(const [id,intent]of intents)if(!intent.attempt.isActive()&&!command.rows.some(candidate=>command.getPkKey(candidate)===id))intents.delete(id)
    const id=row['commandId'],enterpriseId=row['enterpriseId']
    if(typeof id!=='string'||!id||intents.has(id)||submitting||command.hasUnconfirmedSave||[...intents.values()].some(intent=>intent.attempt.isActive()))throw Error('ENTERPRISE_INIT_CAPTURE: 原初始化命令未处理或命令身份重复')
    if(typeof enterpriseId!=='string'||!enterpriseId)throw Error('ENTERPRISE_INIT_CAPTURE: 缺少企业身份')
    const {row:sourceRow,shortName}=source(enterpriseId)
    intents.set(id,{enterpriseId,shortName,assertRead:list.captureReadRow(sourceRow,['rowid','CheckState','ShortName']),
     attempt:new DataSetCommandAttempt()})
   },
   submit:async row=>{
    guard();const intent=capture(row)
    if(intent.attempt.isConfirmed())return receipt(row)
    if(!intent.attempt.isPrepared())throw new EnterpriseInitializationUnknown('企业初始化结果未知；保留原命令，不重新发送')
    if(submitting||[...intents.values()].some(other=>other!==intent&&other.attempt.isActive()))throw Error('其它企业初始化仍未确认；本命令未发送，可取消此待处理输入')
    assertSource(intent)
    submitting = true
    try{
     try{
      const acknowledgement=await this.#api.submit({shortName:intent.shortName,headers:readScope().headers,beforeDispatch:()=>{
        guard()
        assertSource(intent)
        intent.attempt.dispatch()
        return undefined
       }})
      if(!intent.attempt.isDispatched())throw Error('企业初始化请求未发生正式派发')
      intent.acceptance = acknowledgement
     }catch(cause){
      if(!intent.attempt.isDispatched())throw cause
      if(cause instanceof LowcodeApiError&&[401,403,404].includes(cause.code)){
       intent.attempt.reset()
       throw cause
      }
      throw new EnterpriseInitializationUnknown(`企业初始化提交结果未知，禁止重发：${cause instanceof Error?cause.message:String(cause)}`,{cause})
     }
     try{
      guard()
      await verifyAdmission(intent)
     }catch(cause){
      if(cause instanceof EnterpriseInitializationUnknown)throw cause
      throw new EnterpriseInitializationUnknown(`企业初始化已受理，原结果待核：${cause instanceof Error?cause.message:String(cause)}`,{cause})
     }
    }finally{
     submitting = false
    }
    return receipt(row)
   },
   verify:async row=>{
    guard();const intent=capture(row)
    if(intent.attempt.isConfirmed())return receipt(row)
    if(submitting||!intent.attempt.isDispatched())throw new EnterpriseInitializationUnknown('企业初始化命令仍在发送，结果未知')
    await verifyAdmission(intent)
    return receipt(row)
   },
   isUnconfirmed:failure=>failure instanceof EnterpriseInitializationUnknown,
  }
 }
}
