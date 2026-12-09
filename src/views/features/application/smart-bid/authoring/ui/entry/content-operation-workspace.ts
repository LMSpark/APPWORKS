/**
 * @module app:views/features/application/smart-bid/authoring/ui/entry/content-operation-workspace
 * 职责：页18在当前 PageRuntime 和 ClassModel 根中办理发现、回读、验证与退回准备。
 * 边界：组织工艺工作区调用和原证据，按本次运行实例检查会话有效性。
 * AI用途：追踪页18从目录发现到原试次回查的操作顺序。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import type {ClassModelRuntime} from '@spark-appworks/spark-ai/class-model'
import {readDiscoveredOperationGuide} from '@/views/features/application/smart-bid/domain/operation/guides/operation-guide-discovery'
import {freezeOperationRouteContext} from '@/views/features/application/smart-bid/domain/operation/operation-route-context'
import {discoverRegisteredOperationGuides} from '../../model/operation/content-operation-guide-reader'

/** 调用方提供正式运行实例、当前业务项目和已绑定的 ClassModel 根。 */
export function openContentOperationWorkspace(
 runtime:Pick<PageRuntime,'resolveView'|'generation'|'destroyed'|'isLoaded'>,
 classModel:Pick<ClassModelRuntime,'executeTool'>,
 scope:Readonly<{scenarioId:string;projectId:string;rootKind:string;assertCurrent:()=>void;signal:AbortSignal}>,
){
 const {scenarioId,projectId,rootKind,assertCurrent:assertScope,signal}=scope
 const current=capturePageRuntimeCall(runtime,signal)
 const assertCurrent=()=>{
  assertScope()
  if(!current())
   throw Error('OPERATION_WORKSPACE_STALE')
 }
 assertCurrent()
 const host={runtime,scenarioId,projectId,assertCurrent}
 type Discovery=Awaited<ReturnType<typeof discoverRegisteredOperationGuides>>
 type Guide=Awaited<ReturnType<typeof readDiscoveredOperationGuide>>
 type Freeze=Parameters<typeof freezeOperationRouteContext>
 const discoveries=new WeakSet<Discovery>()
 const guides=new WeakSet<Guide>()
 const manifests=new WeakSet<Awaited<ReturnType<typeof freezeOperationRouteContext>>>()
 return Object.freeze({
  async discover(directoryRef:string){
   const discovery=await discoverRegisteredOperationGuides(host,classModel,{directoryRef,rootKind})
   assertCurrent()
   discoveries.add(discovery)
   return discovery
  },
  async readGuide(discovery:Discovery,selection:Parameters<typeof readDiscoveredOperationGuide>[2]){
   assertCurrent()
   if(!discoveries.has(discovery))throw Error('OPERATION_WORKSPACE_GUIDE_SCOPE')
   const guide=await readDiscoveredOperationGuide(classModel,discovery,selection)
   assertCurrent()
   guides.add(guide)
   return guide
  },
  async freeze(attempt:Freeze[0],guide:Guide,input:Readonly<{
   definition:Omit<Freeze[1],'action'|'guideVersionRef'>&Readonly<{
    versionRef:string;guideDigest:string;configurationLockHash:string;assertCurrent:()=>void
   }>
   sources:Freeze[2]
  }>){
   const {definition,sources}=input
   const assertDefinition=()=>{
    assertCurrent()
    if(!guides.has(guide)||attempt.projectId!==projectId||definition.versionRef!==guide.versionRef||
     definition.guideDigest!==guide.guideDigest||definition.configurationLockHash!==attempt.configurationLockHash)
     throw Error('OPERATION_WORKSPACE_GUIDE_SCOPE')
    guide.assertCurrent();definition.assertCurrent()
   }
   const manifest=await freezeOperationRouteContext(attempt,{guideVersionRef:guide.versionRef,createdAt:definition.createdAt,slots:definition.slots,
    action:{guideRef:guide.guideRef,guideDigest:guide.guideDigest,assertCurrent:assertDefinition}},sources)
   assertCurrent()
   manifests.add(manifest)
   return manifest
  },
 })
}
