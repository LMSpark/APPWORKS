/**
 * @module app:platform-adapters/resources/shared/ai-tool-recovery
 * 职责：在当前标签页为已派发的策划工具保留只读复核入口，刷新后交给原项目。
 * 边界：只记录身份和摘要。不能保存消息正文、授权、令牌或执行结论，不提供派发能力。
 * AI用途：区分刷新、原页仍在等待、当前登录失效和独立核验完成。
 */
import {restoreAiToolReceipt, type AiToolReceiptReview} from '@spark-appworks/spark-ai/agent'
import {parseJsonValue,type JsonValue} from '@spark-appworks/spark-json-document'
import {blueprintObservation,type BlueprintObservation} from '@spark-appworks/spark-project-model'
import {withQueryView,type DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'

/** 项目和当前执行应用各有自己的正式键。 */
type Location = Readonly<{
  /** 本次登录的用户键。 */
  userId:string
  /** 来自当前登录的企业键。 */
  enterpriseId:string
  /** 当前登录实际进入的应用。 */
  applicationId:string
  /** 本次策划的目标项目。 */
  projectId:string
}>

/** 只供已发起过的原工具回传使用。 */
type Dispatch = Location & Readonly<{
  /** 原策划命令号。 */
  requestId:string
  /** 服务受理返回的轮次键。 */
  acceptedTurnId:string
  /** 原 SSE 通知的工具轮次键。 */
  pendingTurnId:string
  /** 已捕获本组结果的只读复核对象。 */
  review:AiToolReceiptReview
  /** 只有实际经过人工采纳的本组工具才有关联节点。 */
  blueprint?:BlueprintObservation
}>

const storageKey='spark_planning_tool_checks'
const inFlight=new Set<string>()

/** 保留数组中的原项。登记和确认只改本次指针，不能用清洗后的列表覆盖其他待核记录。 */
function readPointers():readonly JsonValue[] {
  const raw=window.sessionStorage.getItem(storageKey)
  if (raw===null) return []
  const rows=parseJsonValue(raw)
  if (!Array.isArray(rows)) throw Error('原工具核对列表损坏')
  return rows
}

function key(value:unknown):string {
  if (typeof value!=='string'||!value.trim()||value.trim()!==value||/[\u0000-\u001f\u007f]/.test(value)) throw Error('原操作身份无效')
  return value
}

function readEntry(raw:string):Dispatch {
  const data=parseJsonValue(raw)
  if (!isRecord(data)||Object.keys(data).length!==9||typeof data['pointer']!=='string') throw Error('原操作缺少定位信息')
  const blueprint=typeof data['blueprint']==='string'?blueprintObservation.restore(data['blueprint']):undefined
  if(blueprint?blueprint.projectId!==data['projectId']:data['blueprint']!==null)throw Error('原工具候选归属无效')
  return {...(blueprint?{blueprint}:{}),userId:key(data['userId']),enterpriseId:key(data['enterpriseId']),applicationId:key(data['applicationId']),
    projectId:key(data['projectId']),requestId:key(data['requestId']),acceptedTurnId:key(data['acceptedTurnId']),
    pendingTurnId:key(data['pendingTurnId']),review:restoreAiToolReceipt(data['pointer'])}
}

function forget(raw:string):void {
  inFlight.delete(raw)
  try {
    const rows=readPointers()
    if (!rows.includes(raw)) return
    const remaining=rows.filter(item=>item!==raw)
    if (remaining.length) window.sessionStorage.setItem(storageKey,JSON.stringify(remaining))
    else window.sessionStorage.removeItem(storageKey)
  } catch {
    // 不以本机清理失败推翻服务回执。下次进入仍须从正式消息取证。
  }
}

/** 登录或选中应用失效时同步清空，不随普通令牌续期或同域刷新丢失。 */
export function clearToolRecovery():void {
  inFlight.clear()
  try { window.sessionStorage.removeItem(storageKey) } catch { /* 浏览器禁用存储不影响退出登录。 */ }
}

/** 在派发前登记。存储不可用时显式降为本页核验，不能因本地容量耗尽而重发。 */
export function beginToolRecovery(input:Dispatch,previous?:ReturnType<typeof createAttempt>) {
  const {userId,enterpriseId,applicationId,projectId,requestId,acceptedTurnId,pendingTurnId,review}=input
  const raw=JSON.stringify({userId,enterpriseId,applicationId,projectId,requestId,acceptedTurnId,pendingTurnId,pointer:review.serialize(),blueprint:input.blueprint?.serialize()??null})
  readEntry(raw)
  if (inFlight.has(raw)) throw Error('原回传进行中，禁止重发')
  let stored=false
  let duplicate=false
  try {
    const rows=readPointers()
    duplicate=rows.includes(raw)
    if (!duplicate) {
      const remaining=previous?rows.filter(row=>row!==previous.raw):rows
      window.sessionStorage.setItem(storageKey,JSON.stringify([...remaining,raw]))
      stored=true
    }
  } catch {
    // 由工作台告知本次只能在内存中复核。
  }
  if (duplicate) throw Error('原回传待核，禁止重发')
  previous?.release()
  return createAttempt(raw,stored)
}

function createAttempt(raw:string,stored:boolean) {
  inFlight.add(raw)
  return {raw,stored,release:()=>inFlight.delete(raw),finish:()=>forget(raw)}
}

/** 标签页中的信息只能用于定位。接收方核当前登录和新工作区，以只读 DataView 重新查询。 */
export function recoverToolChecks(scope:Location) {
  let rows:readonly JsonValue[]
  try { rows=readPointers() } catch { return [] }
  // 只在复核入口按完整原指针去重。单项无效不影响同域回传的恢复和派发前查重。
  return [...new Set(rows)].flatMap(raw=>{
    if (typeof raw!=='string'||inFlight.has(raw)) return []
    try {
      const item=readEntry(raw)
      if (item.enterpriseId!==scope.enterpriseId || item.applicationId!==scope.applicationId ||
        item.userId!==scope.userId || item.projectId!==scope.projectId) return []
      return [{...item,finish:()=>forget(raw)}]
    } catch {
      // 单条损坏不影响同一项目中其他待核项。不接受手填正文或结论。
      return []
    }
  })
}

/** 使用重开后的蓝图 DataTable 读取本批节点，不改变当前树或工作区草稿。 */
export async function readPlanningNodes(source:DataView,target:BlueprintObservation,guard:()=>void){
  guard()
  return withQueryView(source,'planningNodeReadback',async probe=>{
    const {projectId,nodeIds,fields}=target
    probe.queryContext={...source.queryContext,projectId}
    probe.filterExpression={logic:'and',filters:[
      {field:'SysId',operator:'eq',value:projectId},
      {field:'rowid',operator:'in',value:[...nodeIds]},
    ]}
    probe.queryConfig={...probe.queryConfig,fields:[...fields],cacheType:'none',allPages:true,distinct:false,maxRows:nodeIds.length+1}
    const response=await probe.requestRefresh({defer:false})
    guard()
    if(!response.success||response.refreshStatus!=='read')throw Error('蓝图原节点核对未完成')
    const items=await target.inspect(probe)
    guard()
    return items
  })
}
