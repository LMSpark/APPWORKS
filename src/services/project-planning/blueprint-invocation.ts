/**
 * @module app:services/project-planning/blueprint-invocation
 * 职责：按节点固定策划与页面审查共用的入口、发布指针和逻辑数据引用。
 * 边界：不解析业务数据权限，也不把页面发布指针当成附件正文版本。
 * AI用途：核对原策划范围与正式回读是否仍指向同一次页面调用。
 */
import type {ProjectBlueprintTreeNodeData} from '@spark-appworks/spark-project-model'

/** 只取原值，避免后续原地编辑改变比较基准。模型顺序不影响绑定，重复次数仍须一致。 */
export function captureBlueprintInvocation(node: ProjectBlueprintTreeNodeData) {
  const {target, mobileTarget, publishInMenu, openMode} = node.navigation ?? {}
  const scenarioId = node.dataSpace?.scenarioId
  const models = node.dataSpace?.models.map(item => item.metaName).sort() ?? []
  const version = node.source['VersionId'] ?? ''
  return (current: ProjectBlueprintTreeNodeData): boolean => {
    const navigation = current.navigation
    const names = current.dataSpace?.models.map(item => item.metaName).sort() ?? []
    return version === (current.source['VersionId'] ?? '') &&
      target === navigation?.target && mobileTarget === navigation?.mobileTarget &&
      publishInMenu === navigation?.publishInMenu && openMode === navigation?.openMode &&
      scenarioId === current.dataSpace?.scenarioId && models.length === names.length &&
      models.every((name, index) => name === names[index])
  }
}
