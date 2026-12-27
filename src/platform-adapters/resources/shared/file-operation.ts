/**
 * @module app:resources/shared/file-operation
 * 职责：将一次获准的业务操作装配为独立 DataTable 命令，隔离页面草稿。
 * 边界：调用者供应原始授权检查和专用回包解析。不推导权限，不补发未知命令。
 * AI用途：工作流、导入和报表共用派发保护，保留各自的业务结果。
 */
import {DataSet,bindDataSetCommandSubmit,ensureDataSetResourceView,submitDataSetCommand} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {fingerprint} from '../../api/request-input-shared'
import {lowcodeApi} from '../../lowcode-http'

/** 仅可由原业务调用传入，不从路由或模板行构造。一次授权只对应一次用户确认。 */
type BusinessOperation = Readonly<{
  /** 原调用持有的单次授权，原对象不可复用。 */
  order: Readonly<{claim():void}>
  /** 原资源场景。 */
  scenarioId: string
  /** 正式资源身份。 */
  resourceId: 'excel:import' | 'report:export' | 'workflow:run'
  /** 正式定义、方案或报表键。 */
  target: string
  /** 原对象、作用域与当前人动作许可。 */
  check(): void
  /** 在命令 owner 内执行，返回已按端点验证的回执字段。 */
  send(headers: Readonly<Record<string,string>>, attempted: (started:boolean)=>void): Promise<string>
}>

const consumed = new WeakSet<object>()

/** 命令中仅保存对象键和已验证的回执，不复制文件、业务行或查询凭据。 */
export async function submitBusinessOperation(input: BusinessOperation): Promise<string> {
  const {order,scenarioId,resourceId,target} = input
  const scope = lowcodeApi.readRequestScope(), original = fingerprint(scope)
  if (!scope.token || !scope.headers['X-AppId'] || !scope.headers['tenant-id'] || !scenarioId || !target) throw Error('业务命令缺少原执行域或目标')
  const guard = () => {
    input.check()
    if (original !== fingerprint(lowcodeApi.readRequestScope())) throw Error('业务操作执行域已变化')
  }
  guard()
  if (consumed.has(order)) throw Error('原业务命令已受理或结果待核，不得重复提交')
  const dataSet = DataSet.fromJson({scenarioId,tables:{}})
  const attempt = {dispatched:false}
  try {
    const resource = {resourceType:'command',resourceId} as const
    const view = ensureDataSetResourceView({dataSet,tableName:'BusinessOperation',resource,
      columns:[{name:'commandId',primary:true},{name:'target'},{name:'receipt'}]})
    bindDataSetCommandSubmit(view,{
      resource,guard,inputFields:['target'],createKey:()=>crypto.randomUUID(),
      allowAbandonUnconfirmed:false,retainConfirmedOnRefresh:true,
      isUnconfirmed:()=>attempt.dispatched,
      submit:async row=>{
        if (row['target'] !== target) throw Error('业务命令目标已变化')
        const receipt = await input.send({...scope.headers,'X-FormKey':scenarioId},started=>{
          if (!started) return
          guard()
          if (consumed.has(order)) throw Error('原业务操作不能再次派发')
          order.claim()
          consumed.add(order)
          attempt.dispatched = true
        })
        guard()
        if (!attempt.dispatched || !receipt) throw Error('缺少原业务命令回执')
        return {...row,receipt}
      },
      verify:()=>Promise.reject(Error('须按原业务键独立核验，不允许重发')),
    })
    const row = await submitDataSetCommand(view,{target},{assertCurrent:guard})
    guard()
    if (row['target'] !== target || typeof row['receipt'] !== 'string') throw Error('业务回执与目标不符')
    return row['receipt']
  } catch (cause) {
    if (attempt.dispatched) throw Error('原业务命令已派发，结果待核，禁止重发',{cause})
    throw cause
  } finally {dataSet.destroy()}
}

/** 新业务命令只接收成功信封，拒绝错误类型与成功字段并存的矛盾回执。具体业务字段由各命令独立核验。 */
export function isSuccessfulBusinessResponse(body:unknown): body is Record<string,unknown> {
  return isRecord(body) && body['Code'] === 200 && (body['Type'] === undefined || body['Type'] === 'success')
}
