/**
 * @module app:platform-adapters/project/publication-delivery
 * 职责：打开页面和交付复核共用当前人的唯一应用导航节点。
 * 边界：当前导航不能授予数据权，不用工作台的候选清单装配运行页。
 * AI用途：区分已保存的版本和本人实际装载的版本。
 */
import {getDynamicRouter,resolveNavNodeRuntimeTarget,type RuntimeNavigation,type RuntimeNavigationItem} from '@spark-appworks/spark-app'
import {parseConfigToolPageId} from '@spark-appworks/spark-project-model'
import {buildApplicationPath,buildConfigPageNavigationPath} from '../application-access/application-scope'

/** 来自已回读蓝图的原始页面调用。 */
type PageTarget = Readonly<{
  /** 入口所属应用。 */
  projectId:string
  /** 正式节点身份。 */
  nodeId:string
  /** 页面工具身份，原生页面可无。 */
  pageId:string|undefined
  /** 当前节点正式存储的导航地址。 */
  target:string
  /** 正式主场景，未声明时为空字符串。 */
  scenarioId:string
}>

/** 不从其他同名工具、隐藏节点或父节点权限推测本次调用。 */
export function resolveDeliveryEntry(tree:RuntimeNavigation,scope:PageTarget) {
  if (tree.projectId!==scope.projectId) throw Error('当前应用的运行导航身份不可用，无法打开目标页面')
  const {scenarioId,target}=scope
  const matches:Array<{node:RuntimeNavigationItem; unavailable:boolean}>=[]
  const collect=(items:readonly RuntimeNavigationItem[], unavailable=false):void=>{
    for (const node of items) {
      const blocked=unavailable || node.disabled===true || node.hidden===true
      if (node.id===scope.nodeId) matches.push({node,unavailable:blocked})
      if (node.children) collect(node.children,blocked)
    }
  }
  collect(tree.items)
  const match=matches[0]
  if (!match || matches.length !== 1 || match.unavailable) {
    const warning = !match ? '当前应用的运行导航未返回所选节点'
      : matches.length !== 1 ? '当前应用的运行导航返回了重复的节点身份'
      : '所选运行节点或其上级已隐藏或停用'
    throw Error(warning)
  }
  const resource=target.startsWith('vue:') ? target.slice(4).replace(/^\/+/,'') : ''
  const matchesNative=resource!=='' && match.node.itemKind==='system-page' && match.node.path===`/${resource}`
  const toolPageId=parseConfigToolPageId(target)
  let configPath: string | undefined
  if (toolPageId) {
    configPath = buildConfigPageNavigationPath(scope.nodeId, scenarioId, target)
  }
  const matchesConfig=toolPageId!=='' && toolPageId===scope.pageId && match.node.itemKind==='page'
    && match.node.tool?.projectId===scope.projectId && match.node.tool.pageId===toolPageId
    && match.node.path===configPath
  if (!matchesNative && !matchesConfig) {
    throw Error('运行导航的页面类型、目标或路径与所选蓝图节点不一致')
  }
  if ((match.node.blueprintScenarioId ?? '')!==scenarioId) {
    throw Error('运行导航与所选蓝图节点的主数据空间不一致')
  }
  const resolved=resolveNavNodeRuntimeTarget(match.node)
  if (resolved.kind!=='route' || resolved.routeKind!=='page') {
    throw Error('运行导航目标不是可打开的页面')
  }
  return match.node
}

/** 本次交付和独立接收必须核到同一正式指针与整组修订。 */
type Delivery = PageTarget & Readonly<{
  /** 已回读的节点发布指针。 */
  publicationRef:string
  /** 原清单中的整组版本。 */
  sourceRevision:string
  /** 设计会话、目标行、原工具和发布指针仍然有效。 */
  assertCurrent():void
}>

/** 只允许原应用同一执行域的真实路由接收。 */
export async function verifyPageDelivery(input:Delivery) {
  const {projectId,nodeId,pageId,publicationRef,sourceRevision,assertCurrent}=input
  assertCurrent()
  const router=getDynamicRouter()
  const tree=router?.getApplicationNavTree()
  if (!router || !tree || !pageId) throw Error('没有当前应用的运行入口')
  const item=resolveDeliveryEntry(tree,input)
  if (!item.path || item.itemKind!=='page') throw Error('原节点未登记可装载的配置页路径')
  const path=buildApplicationPath({projectId},item.path)
  return router.verifyPublishedDelivery({projectId,nodeId,pageId,path,publicationRef,sourceRevision,
    assertCurrent(){
      assertCurrent()
      if (getDynamicRouter()!==router || resolveDeliveryEntry(tree,input)!==item) throw Error('原运行导航已替换')
    }})
}
