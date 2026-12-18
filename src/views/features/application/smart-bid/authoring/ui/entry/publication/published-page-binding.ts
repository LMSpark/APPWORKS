/**
 * @module app:views/features/application/smart-bid/authoring/ui/entry/publication/published-page-binding
 * 职责：统一已发布 SmartBid 页面入口的导航身份校验与本次 PageRuntime 绑定。
 * 边界：只处理公共发布身份和生命周期；项目、业务范围、命令及 owner 仍由调用方 policy 提供。
 * AI用途：按节点、工具和场景核对发布入口，装配前比对本次调用的输入与场景集合。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {sameQueryReplacementValue} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import type {ContentAuthoringRoute} from '../content-authoring-target'

/** 正式导航绑定的应用、节点、页面工具和主场景身份。 */
export type PublishedPageEntry=Readonly<{
 applicationId:string;nodeId:string;pageId:string;scenarioId:string
}>

/** 规定入口冲突处理、禁止传入的查询字段及场景声明要求。 */
type PublishedPagePolicy=Readonly<{
 identityError:string
 conflictError:string
 forbiddenQuery?:readonly string[]
 allowMissingBlueprintScenario?:boolean
 requireScenarioQuery?:boolean
}>

/** 提供发布时固定的场景输入和本次会话有效性检查。 */
export type PublishedPageSession=Readonly<{
 scenarioInputs:Readonly<Record<string,Readonly<Record<string,unknown>>>>
 assertCurrent:()=>void
}>

export function matchesPublishedPageBinding(
 route:ContentAuthoringRoute,
 entry:PublishedPageEntry,
 policy:PublishedPagePolicy,
):boolean{
 if(![entry.applicationId,entry.nodeId,entry.pageId,entry.scenarioId].every(identity))
  throw Error(policy.identityError)
 if(resolveExecutionProjectId(route.path)!==entry.applicationId||route.meta['nodeId']!==entry.nodeId)
  return false
 const tool=route.meta['tool'],blueprintScenarioId=route.meta['blueprintScenarioId']
 if(route.meta['type']!=='config-page'||route.meta['programmaticTool']===true||
  !isRecord(tool)||tool['projectId']!==entry.applicationId||tool['pageId']!==entry.pageId||
  route.meta['pageId']!==entry.pageId||
  ((policy.requireScenarioQuery===true||Object.hasOwn(route.query,'scenarioId'))&&route.query['scenarioId']!==entry.scenarioId)||
  blueprintScenarioId!==entry.scenarioId&&(blueprintScenarioId!==undefined||policy.allowMissingBlueprintScenario!==true))
  throw Error(policy.conflictError)
 if(policy.forbiddenQuery?.some(key=>Object.hasOwn(route.query,key)))throw Error(policy.conflictError)
 for(const [key,value] of Object.entries(entry)){
  if(key!=='nodeId'&&Object.hasOwn(route.query,key)&&route.query[key]!==value)
   throw Error(policy.conflictError)
 }
 return true
}

export function bindPublishedPageRuntime<Host>(input:Readonly<{
 entry:PublishedPageEntry
 session:PublishedPageSession
 additionalScenarioIds?:readonly string[]
 runtimeConflictError?:string
 requireMainScenario?:boolean
 createHost:(runtime:PageRuntime)=>Host
}>){
 const {entry:{pageId,scenarioId},session,requireMainScenario,createHost}=input
 const expectedIds=new Set([scenarioId,...(input.additionalScenarioIds??[])])
 const expected=session.scenarioInputs
 return Object.freeze({
  scenarioInputs:session.scenarioInputs,
  assertCurrent:session.assertCurrent,
  createHost(runtime:PageRuntime){
   session.assertCurrent()
   // 伙伴空间按集合核对。此宿主只准备场景输入，不能混入其他调用的页面与视图条件。
   const call=runtime.call
   if(runtime.destroyed||runtime.pageId!==pageId||
    !Object.hasOwn(expected,scenarioId)||!sameQueryReplacementValue(call.scenarioInputs,expected)||
    call.viewInputs!==undefined||call.pageInputs!==undefined||
    ((requireMainScenario||call.mainScenarioId!==undefined)&&call.mainScenarioId!==scenarioId)||
    call.scenarioIds.length!==expectedIds.size||call.scenarioIds.some(id=>!expectedIds.has(id)))
    throw Error(input.runtimeConflictError??'SMART_BID_PUBLISHED_RUNTIME_CONFLICT')
   return createHost(runtime)
  },
 })
}
