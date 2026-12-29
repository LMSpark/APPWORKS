/**
 * @module app:platform-adapters/resources/structured-config/data-code/design-entry
 * 职责：按目录的原生组件引用、当前人入口和隐藏子功能交付编码设计。
 * 边界：页面引用来自当前构建的登记及组件，节点键和场景键分别核验。选中的被管理应用不参与切域。
 * AI用途：复核编码目录与设计之间的打开方式、撤权及原调用。
 */
import type {NativeChildReference} from '@spark-appworks/spark-app'
import {getVuePageEntry} from '@/registries/vue-page-registry'
import {isBlueprintNodeInMaintenance, verifyLowcodeNativeApplicationPlan} from '../../../application-access/blueprint-navigation-authorization'
import {readLowcodeSavedBlueprintNode, readLowcodeExecutionProject} from '../../../data-space/runtime'
import {readNavigationChildGrant} from '../../shared/navigation-authorization-resource'
import {LowcodeDataCode} from './resource'

const catalog = '/features/data-platform/structured-config/data-code/ui/data-code-list-page'
const editor = '/features/data-platform/structured-config/data-code/ui/data-code-editor-page'

/** 调用来源取应用壳解析结果，禁止从地址参数或选中行补节点。 */
type DesignOrigin = Readonly<{
  /** 本人业务菜单入口时必须取得原节点和应用。 */
  blueprint: boolean
  /** 当前路由的正式节点。 */
  nodeId: unknown
  /** 应用壳实际解析的应用身份。 */
  projectId: string | undefined
  /** 当前路由的目录场景。 */
  scenarioId: string
  /** 检查宿主申请本次交付的状态。 */
  assertCurrent: () => void
}>

/** 在发起页装配前固定执行域。原生应用设计分组保持自身的登记与独立数据权限。 */
export function captureCodeDesignEntry(input: DesignOrigin) {
  const scope = readLowcodeExecutionProject()
  const {nodeId, projectId, scenarioId} = input
  const host = getVuePageEntry(catalog), target = getVuePageEntry(editor)
  if (host?.scope !== 'app' || host.hidden || host.dataSpaceId !== scenarioId
    || target?.scope !== 'app' || !target.hidden || !target.navigationId || target.dataSpaceId !== LowcodeDataCode.designScenarioId
    || target.source !== `src/views${editor}.vue` || host.source !== `src/views${catalog}.vue`) {
    throw Error('编码目录或内部设计页面登记不符')
  }
  const childId = target.navigationId
  const assertCurrent = (): void => {
    input.assertCurrent()
    scope.assertCurrent()
    if (host !== getVuePageEntry(catalog)
      || target !== getVuePageEntry(editor) || target.navigationId !== childId || target.dataSpaceId !== LowcodeDataCode.designScenarioId) {
      throw Error('原应用或编码设计引用已变化')
    }
  }
  const verifyCatalog = async (): Promise<void> => {
    assertCurrent()
    if (!input.blueprint) return
    if (!projectId || projectId !== scope.projectId || typeof nodeId !== 'string' || !nodeId.trim()) {
      throw Error('编码目录缺少正式发起节点')
    }
    await verifyLowcodeNativeApplicationPlan({projectId,nodeId,scenarioId,routePath:catalog,assertCurrent,
      readBlueprintNode:readLowcodeSavedBlueprintNode})
    assertCurrent()
  }
  const resolve = async (): Promise<NativeChildReference> => {
    assertCurrent()
    const reference = {nodeId:childId,pageId:editor,scenarioId:LowcodeDataCode.designScenarioId}
    if (!input.blueprint) return {...reference,mode:'modal'}
    if (!projectId || typeof nodeId !== 'string') throw Error('编码目录发起身份不完整')
    const [, granted, child] = await Promise.all([
      verifyCatalog(),
      readNavigationChildGrant({applicationId:projectId,parentId:nodeId,childId,assertCurrent}),
      readLowcodeSavedBlueprintNode({projectId,nodeId:childId,assertCurrent}),
    ])
    assertCurrent()
    if (!granted || child?.projectId !== projectId || child.parentNodeId !== nodeId || child.nodeId !== childId
      || child.kind !== 'page' || isBlueprintNodeInMaintenance(child) || child.navigation?.publishInMenu !== false
      || child.dataSpace?.scenarioId !== reference.scenarioId || (child.navigation.target && child.navigation.target !== `vue:${editor}`)) {
      throw Error('当前人无权从原目录打开编码设计，或原引用已变化')
    }
    const mode = child.navigation.openMode
    if (mode !== 'embedded' && mode !== 'modal') throw Error('编码设计未声明受支持的内部打开方式')
    return {...reference,mode}
  }
  return {assertCurrent, verifyCatalog, resolve}
}
