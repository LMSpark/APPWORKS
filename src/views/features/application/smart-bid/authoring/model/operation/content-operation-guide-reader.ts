/**
 * @module app:views/features/application/smart-bid/authoring/model/operation/content-operation-guide-reader
 * 职责：页18第01项沿当前 ClassModel 发现当前根可达指南。
 * 边界：只读取技术动作指南。业务目录、编审版本及材料使用许可须由对应发布与授权记录提供。
 * AI用途：核对目录和指南是否来自同一 ClassModel 版本。
 */
import {discoverOperationGuides} from '@/views/features/application/smart-bid/domain/operation/guides/operation-guide-discovery'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import type {ContentRevisionReadHost} from '../content-revision-reader'

/** 当前 ClassModel 可达动作定义。 */
type Discovery = Parameters<typeof discoverOperationGuides>

/** 目录、动作指南及 digest 由同一 ClassModel query/actionGuide 回读。 */
export async function discoverRegisteredOperationGuides(host:ContentRevisionReadHost,runtime:Discovery[0],
 selection:Readonly<{directoryRef:string;rootKind:string}>){
 const {scenarioId,projectId}=host,{directoryRef,rootKind}=selection
 host.assertCurrent()
 if(![scenarioId,projectId,directoryRef,rootKind].every(identity))throw Error('OPERATION_GUIDE_DIRECTORY_SCOPE')
 return discoverOperationGuides(runtime,{rootKind,directoryRef,assertCurrent:host.assertCurrent})
}
