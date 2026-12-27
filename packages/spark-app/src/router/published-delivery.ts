/**
 * @module @spark-appworks/spark-app:router/published-delivery
 * 职责：从已提交的本人导航装配独立发布实例，交还可与原交付比较的定位。
 * 边界：不导航、不采纳实例、不执行页面脚本。运行证明不授予数据访问权。
 * AI用途：区分发布指针已保存与当前人的真实发布装载。
 */
import type {Router} from 'vue-router'
import type {DynamicRouter} from './dynamic'

/** 核验人必须持有原交付指针和内容修订。路径不能替代项目及工具身份。 */
export type PublishedDelivery = Readonly<{
  /** 当前执行的正式应用。 */
  projectId:string
  /** 当前人已获准的导航节点。 */
  nodeId:string
  /** 原工具身份。 */
  pageId:string
  /** 宿主在当前应用下解析的完整路径。 */
  path:string
  /** 已经正式回读的发布指针。 */
  publicationRef:string
  /** 原交付文件和场景的内容修订。 */
  sourceRevision:string
  /** 发布者和原交付对象均未切换。 */
  assertCurrent():void
}>

/** 只使用已登记且本次仍然有效的应用与路由，完成或失败均释放独立实例。 */
export async function verifyPublishedDelivery(router:Router,host:Pick<DynamicRouter,'getApplicationNavTree'|'preparePageRuntime'>,input:PublishedDelivery) {
  const {projectId,nodeId,pageId,path,publicationRef,sourceRevision,assertCurrent}=input
  const tree=host.getApplicationNavTree()
  const route=router.resolve(path)
  const check=()=>{
    assertCurrent()
    const current=router.resolve(path)
    if (tree?.projectId!==projectId || tree!==host.getApplicationNavTree() ||
      route.meta['type']!=='config-page' || route.meta['nodeId']!==nodeId || route.meta['pageId']!==pageId ||
      route.meta['programmaticTool']===true || !route.matched.length || route.matched.at(-1)!==current.matched.at(-1) ||
      current.fullPath!==route.fullPath) throw Error('原发布应用、导航或页面工具已变化')
  }
  check()
  const target={...route,name:route.name??undefined}
  const pending=await host.preparePageRuntime(target,check)
  if ('unavailable' in pending) throw pending.unavailable
  try {
    check()
    const observed=await pending.readDelivery()
    check()
    if (observed.publicationRef!==publicationRef || observed.sourceRevision!==sourceRevision) {
      throw Error('已装载版本与原发布指针或修订不符')
    }
    return Object.freeze({projectId,nodeId,pageId,...observed})
  } finally {pending.dispose()}
}
