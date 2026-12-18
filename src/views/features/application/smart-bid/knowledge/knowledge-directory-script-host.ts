/**
 * @module app:views/features/application/smart-bid/knowledge/knowledge-directory-script-host
 * 职责：页16复用已核知识目录及同版指南读取。
 * 边界：仅接受目录读取请求，模型定义和材料来自绑定的原目录。
 * AI用途：核对页16如何沿同一模型根读取目录及原版指南。
 */
import {createContentOperationScriptHost} from '../authoring/ui/entry/content-operation-script-host'

/** 知识目录复用的工艺宿主参数，包含页面实例、模型工具和读取范围。 */
type OperationHost=Parameters<typeof createContentOperationScriptHost>

/** 页16只消费目录及同版指南读取。 */
export function createKnowledgeDirectoryScriptHost<Runtime extends OperationHost[0]>(
 runtime:Runtime,classModel:OperationHost[1],scope:OperationHost[2]){
 const directory=createContentOperationScriptHost(runtime,classModel,scope)
 return {runtime,assertCurrent:directory.assertCurrent,invoke(name:string,input:unknown,signal:AbortSignal){
  if(name!=='knowledge.directory.read')throw Error('KNOWLEDGE_DIRECTORY_COMMAND_REQUIRED')
  return directory.invoke('content.operation.discover',input,signal)
 }}
}
