/**
 * @module @spark-appworks/spark-app:router/cross-project-ref-page
 * 职责：解析蓝图引用的明确调用目标并导航。
 * 边界：目标由既有路由装配，不重复加载数据空间。
 * AI用途：定位跨项目引用的请求作用域与场景参数传递。
 */
import { defineComponent, h, onMounted, ref } from 'vue'
import { useRouter, type RouteLocationNormalizedLoaded } from 'vue-router'
import { getNavTree } from '../navigation/nav-access'
import { findNavigationReference } from '../navigation/runtime-target'
import { readReferenceTarget } from './cross-project-ref-route'

/** 本次引用调用的路由快照；保留场景 query 和 hash 传给实际目标。 */
type CrossProjectRefPageRouteProps = {
  /** 本次引用入口匹配的路由快照。 */
  route: RouteLocationNormalizedLoaded
}

export function createCrossProjectRefRouteProps() {
  return (route: RouteLocationNormalizedLoaded): CrossProjectRefPageRouteProps => ({ route })
}

/** 引用只导航到明确目标；目标调用由同一个 DynamicRouter 装配，不创建第二条数据装载链。 */
export const CrossProjectRefPage = defineComponent({
  name: 'SparkCrossProjectRefPage',
  props: { route: { type: Object, required: true } },
  setup(props: Readonly<CrossProjectRefPageRouteProps>) {
    const router = useRouter()
    const error = ref('')
    onMounted(async () => {
      try {
        const nodeId = props.route.params['refNodeId'] ?? props.route.meta['nodeId']
        const tree = getNavTree()
        const host = props.route.params['projectId']
        if (!tree || (host !== undefined && tree.projectId !== host)) throw new Error('引用来源应用已变化')
        const reference = typeof nodeId === 'string' ? findNavigationReference(tree.items, nodeId) : undefined
        if (!reference) throw new Error('引用节点已失效')
        const meta = props.route.meta
        if ((meta['refPath'] !== undefined && meta['refPath'] !== reference.refPath)
          || (meta['refProjectId'] !== undefined && meta['refProjectId'] !== reference.refProjectId)) {
          throw new Error('引用目标已变化，请重新打开')
        }
        const target = readReferenceTarget(reference)
        if (target?.path.startsWith('/') !== true) throw new Error('引用缺少明确调用目标')
        const projectId = target.projectId ?? host
        if (typeof projectId !== 'string' || !projectId.trim()) throw new Error('引用缺少项目请求作用域')
        const resolved = router.resolve(`/apps/${encodeURIComponent(projectId)}${target.path}`)
        const result = await router.replace({ path: resolved.path, query: { ...props.route.query, ...resolved.query }, hash: resolved.hash || props.route.hash })
        if (result) throw new Error('引用导航未完成')
      } catch (failure) { error.value = failure instanceof Error ? failure.message : String(failure) }
    })
    return () => h('div', { class: 'spark-cross-project-ref' }, error.value || '正在打开引用目标…')
  },
})
