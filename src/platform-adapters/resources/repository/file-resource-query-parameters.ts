/**
 * @module app:platform-adapters/resources/repository/file-resource-query-parameters
 * 职责：按文件资源标识和命名视图解析查询参数声明。
 * 边界：布局、页面工具和场景定义使用各自合同，已登记资源缺少视图或参数目录时直接报错。
 * AI用途：配置文件视图前检查对应的参数名，不沿用其他资源的查询上下文。
 */
import {ScenarioDefinitionResource, DataSpaceReferenceLayoutResource, ProjectToolResource} from '@spark-appworks/spark-project-model'
import {LOWCODE_FILE_RESOURCE_REGISTRY} from './file-resource-registry'

/** Resolve parameter fields only for resource families that own that contract. */
export function fileResourceQueryParameters(resourceId: string, viewId: string) {
  if (resourceId === DataSpaceReferenceLayoutResource.resourceId) return DataSpaceReferenceLayoutResource.queryParameters()
  if (resourceId === ProjectToolResource.resources.ProjectToolFile) return ProjectToolResource.queryParameters(resourceId)
  const registered = LOWCODE_FILE_RESOURCE_REGISTRY.find(resource => resource.resourceId === resourceId)
  if (registered) {
    if (!Object.hasOwn(registered.views, viewId)) throw new Error(`FILE_RESOURCE_VIEW_IDENTITY: ${resourceId}@${viewId} 未注册`)
    const parameters = registered.queryParameters[viewId]
    if (!parameters) throw new Error(`FILE_RESOURCE_QUERY_PARAMETERS: ${resourceId}@${viewId} 未声明参数目录`)
    return parameters
  }
  return ScenarioDefinitionResource.queryParameters(resourceId)
}
