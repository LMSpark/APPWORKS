/**
 * @module @/platform-adapters/resources:integration/api-management/registered-interface-call-resource
 * 职责：把“调用已登记接口”适配为原命令DataView的单次服务命令，回执保存本次输出文本供页面显示。
 * 边界：接口按已保存的提供商、名称和参数类型定位；测试值与结果过滤取当前编辑值。每条命令只发送一次，失败或结果未知都不重发。
 * AI用途：核对接口调用时区分已保存的接口定义、本次输入和回执文本，结果未知时保留原命令。
 */
import {parseJsonValue} from '@spark-appworks/spark-json-document'
import {DataSetCommandAttempt,type BindCommandSubmitOptions,type DataRow,type DataView} from '@spark-appworks/spark-data'
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import {RegisteredInterfaceCallApi,type RegisteredInterfaceCallRequest} from '@/platform-adapters/api/platform/resources/integration/registered-interface-call-api'
import {apiAnd,apiEqual,readApiDefinitionRows} from './queries'
/** interfaces为接口列表视图，parameters为按所选接口级联的输入参数视图，二者与命令视图须属同一DataSet。 */
type RegisteredInterfaceCallOptions=Readonly<{
 /** 当前资源可绑定的接口声明。 */
 interfaces:DataView
 /** 调用或编辑时使用的具名参数。 */
 parameters:DataView
 /** 供资源适配器使用的请求客户端，执行域由宿主提供。 */
 http:HttpClientBase
 /** 使用前读取当前会话的请求范围，避免切域后沿用旧值。 */
 readScope:()=>Readonly<{token:string;headers:Readonly<Record<string,string>>}>
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
}>
type Intent={interfaceId:string;request:RegisteredInterfaceCallRequest;assertRead:()=>void;attempt:DataSetCommandAttempt;result?:string}
class RegisteredInterfaceCallUnknown extends Error{}
const identity=['rowid','ProviderID','Name','RequestType','LinkUrl','request'] as const
const parameterIdentity=['parid','pid','parname','parzdtype'] as const
const parameterFields=[...parameterIdentity,'testvalue'] as const
const text=(value:unknown)=>value===undefined||value===null?'':String(value)

function captureParameters(parameters:DataView,interfaces:DataView,interfaceId:string):()=>void{
 const assertScope=()=>{
  const dataSet=parameters.dataSet
  const cascades=dataSet?.getParentCascades(parameters.tableName,parameters.viewId)??[]
  const cascade=cascades[0]
  const filter=cascades.length===1&&cascade?.parentTable===interfaces.tableName
   &&cascade.parentViewId===interfaces.viewId?dataSet?.resolveCascadeFilter(cascade):null
  if(!filter||'logic'in filter||filter.field!=='pid'||filter.operator!=='in'
   ||!Array.isArray(filter.value)||filter.value.length!==1||filter.value[0]!==interfaceId
   ||parameters.queryConfig.allPages!==true||parameters.resultKind!=='entity'||!parameters.isCompleteResult()
   ||parameters.scopeFilter||parameters.filterExpression||parameters.refreshPending||parameters.mutating
   ||parameters.hasUnconfirmedSave||parameters.dirtyTracking.hasPendingChanges()){
   throw Error('INTERFACE_CALL_PARAMETERS: 请先完整读取当前接口的输入参数')
  }
 }
 let assertResult:()=>void
 try{assertResult=parameters.captureReadResult()}
 catch(cause){throw Error('INTERFACE_CALL_PARAMETERS: 请先完整读取当前接口的输入参数',{cause})}
 assertScope()
 return()=>{assertResult();assertScope()}
}

/** 命令行ID只标识本次本地捕获；放弃未知结果只结束本地等待，不撤销外部操作。 */
export class RegisteredInterfaceCallResource{
 /** 定位本次读写所指向的资源，独立于视图名称。 */
 static readonly resourceId='integration:registered-interface-call'
 readonly #api:RegisteredInterfaceCallApi
 readonly #scope:string
 readonly #applicationId:string|undefined
 /** 记录原执行范围标识及应用请求头，拒绝空白范围。此处仅创建服务适配器，绑定命令后另核同一数据集的接口与参数视图。 */
 constructor(private readonly input:RegisteredInterfaceCallOptions){
  const scope=input.readScope()
  this.#scope=scope.token
  this.#applicationId=scope.headers['X-AppId']
  if(!this.#scope.trim())throw Error('接口调用scope缺失')
  this.#api=new RegisteredInterfaceCallApi(input.http)
 }
 /** 把目标记录与正式来源关联的绑定声明。 */
 binding(command:DataView):BindCommandSubmitOptions{
  const {interfaces,parameters,readScope,assertCurrent}=this.input,intents=new Map<string,Intent>()
  const guard=()=>{
   assertCurrent()
   const ds=command.dataSet
   const scope=readScope()
   if(scope.token!==this.#scope||scope.headers['X-AppId']!==this.#applicationId||command.destroyed||interfaces.destroyed||parameters.destroyed||!ds||ds.destroyed
    ||interfaces.dataSet!==ds||parameters.dataSet!==ds||command.dataTable?.resourceType!=='command'
    ||command.dataTable.resourceId!==RegisteredInterfaceCallResource.resourceId||command.primaryKey!=='commandId'
    ||interfaces.tableName!=='Base_DataServiceInterface'||parameters.tableName!=='_Base_ParamList'
    ||interfaces.primaryKey!=='rowid'||parameters.primaryKey!=='parid')throw Error('INTERFACE_CALL_SCOPE: 接口调用命令资源已失效')
  }
  const capture=(row:Readonly<DataRow>):Intent=>{
   const id=row['commandId'],intent=typeof id==='string'?intents.get(id):undefined
   if(!intent||row['interfaceId']!==intent.interfaceId)throw Error('INTERFACE_CALL_CAPTURE: 命令与原调用意图不符')
   return intent
  }
  const receipt=(row:Readonly<DataRow>,intent:Intent)=>({commandId:row['commandId'],interfaceId:intent.interfaceId,result:intent.result??''})
  guard()
  return{resource:{resourceType:'command',resourceId:RegisteredInterfaceCallResource.resourceId},inputFields:['interfaceId','resultFilter'],guard,
   createKey:()=>crypto.randomUUID(),allowAbandonUnconfirmed:true,
   onPrepareInput:row=>{
    guard()
    for(const [id]of intents)if(!command.rows.some(candidate=>command.getPkKey(candidate)===id))intents.delete(id)
    const id=row['commandId'],interfaceId=row['interfaceId']
    if(typeof id!=='string'||!id||intents.has(id)||command.hasUnconfirmedSave)throw Error('INTERFACE_CALL_CAPTURE: 原调用未处理或命令身份重复')
    if(typeof interfaceId!=='string'||!interfaceId)throw Error('INTERFACE_CALL_CAPTURE: 缺少接口身份')
    const filter=text(row['resultFilter']).trim()||'$'
    receipts.get(command)?.release()
    intents.set(id,{interfaceId,...captureRequest(this.input,interfaceId,filter),attempt:new DataSetCommandAttempt()})
   },
   submit:async row=>{
    guard();const intent=capture(row)
    if(intent.attempt.isConfirmed())return receipt(row,intent)
    if(!intent.attempt.isPrepared())throw new RegisteredInterfaceCallUnknown('接口调用结果未知，不重新发送，请核对原请求')
    await verifyCallAddress(interfaces,intent,guard)
    await verifyParameterDefinitions(parameters,intent,guard)
    try{
     const value=await this.#api.call({request:intent.request,headers:readScope().headers,beforeDispatch:()=>{
       guard()
       intent.assertRead()
       intent.attempt.dispatch()
      }})
     guard()
     intent.assertRead()
     intent.result=typeof value==='string'?value:JSON.stringify(value===undefined?null:value,null,2)
     intent.attempt.confirm()
     const commandId=row['commandId']
     // 同一轮编辑可能先改后还原，不能等页面下一次渲染才判断原结果能否采用。
     const release=()=>{
      if(receipts.get(command)!==confirmed)return
      receipts.delete(command)
      interfaces.events.off('editingChanged',checkInput)
      parameters.events.off('editingChanged',checkInput)
      command.events.off('disposing',release)
     }
     const checkInput=()=>{
      try{intent.assertRead()}catch{release()}
     }
     const confirmed={result:intent.result,release,assertCurrent:()=>{
      const current=command.currentRow
      try{
       guard()
       intent.assertRead()
       if(receipts.get(command)===confirmed&&!command.hasUnconfirmedSave&&current
        &&current['commandId']===commandId&&current['interfaceId']===intent.interfaceId
        &&current['result']===intent.result&&command.fieldAccess(current,'result').read==='visible')return
       throw Error('原命令行或读取权限已变化')
      }catch(cause){
       release()
       throw Error('原调用结果已失效，请核对当前输入',{cause})
      }
     }}
     receipts.get(command)?.release()
     receipts.set(command,confirmed)
     interfaces.events.on('editingChanged',checkInput)
     parameters.events.on('editingChanged',checkInput)
     command.events.on('disposing',release)
     return receipt(row,intent)
    }catch(cause){
     if(!intent.attempt.isDispatched())throw cause
     // 服务在发送前和结果处理阶段共用错误信封，派发后无法从错误码确定外部执行状态。
     intent.attempt.unknown()
     // 迟到的异常也可能含原企业业务内容。失去原次读取证明后只交付待核状态。
     try{guard();intent.assertRead()}
     catch{throw new RegisteredInterfaceCallUnknown('接口调用结果未知，不重新发送，请在原执行域核对原请求')}
     throw new RegisteredInterfaceCallUnknown(`接口调用结果未知，不重新发送：${cause instanceof Error?cause.message:String(cause)}`,{cause})
    }
   },
   verify:row=>Promise.resolve().then(()=>{
    guard();const intent=capture(row)
    if(intent.attempt.isConfirmed())return receipt(row,intent)
    throw new RegisteredInterfaceCallUnknown('接口调用结果未知，不重新发送，请核对原请求')
   }),
   isUnconfirmed:failure=>failure instanceof RegisteredInterfaceCallUnknown,
  }
 }
}

/** 仅保留原命令视图最近确认的调用证明，供展示及输出定义在异步读取后再次核验。 */
export type InterfaceReceipt=Readonly<{
  /** 当前资源操作返回的处理结果。 */
  result:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent():void
}>
type ActiveReceipt=InterfaceReceipt & Readonly<{release:()=>void}>
const receipts=new WeakMap<DataView,ActiveReceipt>()

/** 原执行域、输入查询、编辑值和当前命令必须同时对应，旧回执仍留在原命令行。 */
export function currentInterfaceReceipt(command:DataView):InterfaceReceipt|undefined{
 const receipt=receipts.get(command)
 try{receipt?.assertCurrent();return receipt}
 catch{return undefined}
}

/** 取样确认和命令准备共用原查询与编辑值检查。确认框只接收目标与参数名。 */
function captureRequest(views:Pick<RegisteredInterfaceCallOptions,'interfaces'|'parameters'>,interfaceId:string,resultFilter?:string):Pick<Intent,'request'|'assertRead'>{
 const {interfaces,parameters}=views
 const row=interfaces.currentRow
 if(!row||interfaces.getPkKey(row)!==interfaceId||interfaces.hasUnconfirmedSave||interfaces.dirtyTracking.hasPendingChanges())throw Error('INTERFACE_CALL_SOURCE: 接口不在当前列表或尚有待提交修改，请先保存接口')
 const patch=interfaces.getEditingPatch(interfaceId)
 if(patch&&identity.some(field=>Object.hasOwn(patch,field)))throw Error('INTERFACE_CALL_SOURCE: 接口名称或参数类型尚未保存，请先保存接口')
 if(identity.some(field=>interfaces.fieldAccess(row,field).read!=='visible'))throw Error('INTERFACE_CALL_PERMISSION: 接口身份字段不可读')
 const provider=text(row['ProviderID']).trim(),name=text(row['Name']).trim(),form=usesFormData(row['RequestType'])
 if(!provider||!name)throw Error('INTERFACE_CALL_SOURCE: 接口缺少提供商或名称')
 const interfaceFields=[...identity,'resultPath']
 if(interfaces.fieldAccess(row,'resultPath').read!=='visible')throw Error('INTERFACE_CALL_PERMISSION: 结果过滤不可读')
 const readFilter=()=>text(interfaces.getEditingRow(interfaceId)?.['resultPath']).trim()||'$'
 const originalFilter=readFilter()
 const assertInterface=interfaces.captureReadRow(row,interfaceFields),assertParameters=captureParameters(parameters,interfaces,interfaceId)
 const parameterReads:Array<()=>void>=[]
 const values=new Map<string,unknown>()
 for(const source of parameters.rows){
  if(parameterFields.some(field=>parameters.fieldAccess(source,field).read!=='visible'))throw Error('INTERFACE_CALL_PERMISSION: 输入参数不可读')
  if(source['pid']!==interfaceId)throw Error('INTERFACE_CALL_PARAMETERS: 参数查询含其他接口记录')
  const key=parameters.getPkKey(source)
  if(key===undefined)throw Error('INTERFACE_CALL_PARAMETERS: 输入参数缺少原行身份')
  const parameterPatch=parameters.getEditingPatch(key)
  if(parameterPatch&&parameterIdentity.some(field=>Object.hasOwn(parameterPatch,field)))throw Error('INTERFACE_CALL_PARAMETERS: 请先保存参数定义')
  const assertParameter=parameters.captureReadRow(source,parameterFields)
  const readValue=()=>text((parameters.getEditingRow(key)??source)['testvalue'])
  parameterReads.push(()=>{
   assertParameter()
   const current=parameters.getEditingPatch(key)
   if(parameterFields.some(field=>parameters.fieldAccess(source,field).read!=='visible')
    ||(current&&parameterIdentity.some(field=>Object.hasOwn(current,field)))||readValue()!==value){
    throw Error('INTERFACE_CALL_PARAMETERS: 输入参数已变化，请核对原请求')
   }
  })
  const paramName=text(source['parname']).trim(),value=readValue(),type=text(source['parzdtype'])
  RegisteredInterfaceCallApi.assertParameterName(paramName,form)
  if(values.has(paramName))throw Error(`INTERFACE_CALL_SOURCE: 输入参数“${paramName}”重复`)
  const parsed=parseParameterValue(paramName,type,value)
  values.set(paramName,form?value:parsed)
 }
 const assertRead=()=>{
  if(interfaces.currentRow!==row)throw Error('INTERFACE_CALL_SOURCE: 当前接口已切换')
  assertInterface()
  const current=interfaces.getEditingPatch(interfaceId)
  if(interfaces.hasUnconfirmedSave||interfaces.dirtyTracking.hasPendingChanges()
   ||interfaceFields.some(field=>interfaces.fieldAccess(row,field).read!=='visible')
   ||(current&&identity.some(field=>Object.hasOwn(current,field)))||readFilter()!==originalFilter){
   throw Error('INTERFACE_CALL_SOURCE: 接口定义或结果过滤已变化，请核对原请求')
  }
  assertParameters()
  for(const read of parameterReads)read()
 }
 return{assertRead,request:{provider,name,form,values:Object.fromEntries(values),resultFilter:resultFilter??originalFilter}}
}

/** 本次确认只公开目标与字段名。确认结束时调用方须释放原视图上的监听。 */
type SampleConfirmation = Readonly<{
 provider:string
 name:string
 fields:readonly string[]
 assertRead():void
 release():void
}>

/** 确认新调用之前绑定本次输入，禁止用新值执行旧确认。 */
export function captureInterfaceSample(interfaces:DataView,interfaceId:string):SampleConfirmation{
 const parameters=interfaces.dataSet?.getView('_Base_ParamList','default')
 if(!parameters)throw Error('缺少当前接口的输入参数视图')
 const {request,assertRead}=captureRequest({interfaces,parameters},interfaceId)
 // 只比较实际请求所依赖的编辑值。改回原值不能恢复已失效的确认。
 let changed=false
 const verify=()=>{
  if(changed)return
  try{assertRead()}catch{changed=true}
 }
 const sources=[interfaces,parameters]
 for(const view of sources)view.events.on('editingChanged',verify)
 return {provider:request.provider,name:request.name,fields:Object.keys(request.values),
  assertRead(){
   if(changed)throw Error('接口输入或过滤已变化，请重新确认')
   assertRead()
  },
  release(){
   for(const view of sources)view.events.off('editingChanged',verify)
  },
 }
}

/** 与接口参数类型选项的正式值一致，显示文字不能决定实际请求路径。 */
function usesFormData(requestType:unknown):boolean{
 if(requestType==='Body')return false
 if(requestType==='FormData')return true
 throw Error('INTERFACE_CALL_SOURCE: 请求类型缺失或不受支持，请核对接口定义')
}

/** 两种正文均校验声明的结构，表单传原文本，JSON 正文使用解析值。 */
function parseParameterValue(name:string,type:string,value:string):unknown{
 if(type!=='object'&&type!=='array')return value
 let parsed:unknown
 try{parsed=parseJsonValue(value)}
 catch{throw Error(`INTERFACE_CALL_SOURCE: 输入参数“${name}”的测试值不是有效JSON`)}
 if(type==='array'&&!Array.isArray(parsed))throw Error(`INTERFACE_CALL_SOURCE: 输入参数“${name}”须为 JSON 数组`)
 if(type==='object'&&(parsed===null||typeof parsed!=='object'||Array.isArray(parsed))){
  throw Error(`INTERFACE_CALL_SOURCE: 输入参数“${name}”须为 JSON 对象`)
 }
 return parsed
}

/** 调用服务仅接收提供方和名称。按相同条件独立查询，不能用原键过滤掉同名的其他接口。 */
async function verifyCallAddress(interfaces:DataView,intent:Intent,guard:()=>void):Promise<void>{
 const {provider,name}=intent.request
 const check=()=>{guard();intent.assertRead()}
 check()
 const dataSet=interfaces.dataSet,source=interfaces.currentRow
 if(!dataSet||!source||interfaces.queryContext['providerId']!==provider||source['ProviderID']!==provider||source['Name']!==name){
  throw Error('INTERFACE_CALL_ADDRESS: 接口寻址与当前提供方或原名称不一致')
 }
 const rows=await readApiDefinitionRows({dataSet,modelName:'Base_DataServiceInterface',fields:identity,
  filter:apiAnd(apiEqual('ProviderID',provider),apiEqual('Name',name)),check})
 check()
 const row=rows[0]
 if(rows.length!==1||row?.['rowid']!==intent.interfaceId||identity.some(field=>row[field]!==source[field])){
  throw Error('INTERFACE_CALL_ADDRESS: 接口寻址不唯一或定义已变化，请重新读取后核对')
 }
}

/** 独立查询原接口全部参数定义。不能用旧参数键筛掉新增行，也不以另一会话保存的测试值替换本次输入。 */
async function verifyParameterDefinitions(parameters:DataView,intent:Intent,guard:()=>void):Promise<void>{
 const check=()=>{guard();intent.assertRead()}
 check()
 const dataSet=parameters.dataSet
 if(!dataSet)throw Error('INTERFACE_CALL_PARAMETERS: 输入参数视图已释放')
 const rows=await readApiDefinitionRows({dataSet,modelName:'_Base_ParamList',fields:parameterIdentity,
  filter:apiEqual('pid',intent.interfaceId),check})
 check()
 const expected=new Map(parameters.rows.map(row=>[row['parid'],row] as const))
 const conflict='INTERFACE_CALL_PARAMETERS: 输入参数定义已变化或身份不唯一，请重新读取后核对'
 if(expected.size!==parameters.rows.length||rows.length!==expected.size)throw Error(conflict)
 for(const row of rows){
  const key=row['parid'],original=expected.get(key)
  if(!original||parameters.getPkKey(original)!==key||parameterIdentity.some(field=>row[field]!==original[field])){
   throw Error(conflict)
  }
  expected.delete(key)
 }
}
