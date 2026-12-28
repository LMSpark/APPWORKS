/**
 * @module lowcode/data-space/view-design/session/design-session-model-workspace
 * 职责：管理模型、数组及结构变更的编辑句柄。
 * 边界：每项变更沿原会话办理，不跨模型借用编辑状态。
 * AI用途：发起改名或删除前检查当前模型是否仍有未决编辑。
 */
import {catalogReadSources} from '../../../resources/shared/record-sources'
import type * as SparkData from '@spark-appworks/spark-data'
import { type ArrayEditHandle, createArrayHandle, createArrayHost } from '../../model-source/array/array-session'
import { createModelEditHandle, createModelEditHost, type ModelEditSession } from '../../model-source/model/model-edit-session'
import { type ModelRenameHandle, createModelRenameHandle, createModelRenameHost } from '../../model-source/rename/model-rename-session'
import { type ModelRemoveHandle, createModelRemoveHandle, createModelRemoveHost } from '../../model-source/removal/model-remove-session'
import { createModelCreateHandle, createModelCreateHost, type ModelCreateHandle } from '../../model-source/model/model-create-session'
import { createModelSourceEditHandle, createModelSourceEditHost, type ModelSourceEditHandle } from '../../model-source/source/model-source-edit-session'
import type { DesignSessionState } from './design-session-state'
import type { DesignSessionValidation } from './design-session-validation'
import type { ViewDesignOptions } from '../view-design-types'

/** 按目标模型管理编辑句柄和设计状态失效的宿主。 */
export type DesignSessionModelWorkspaceHost = Readonly<{
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 承载设计元数据的空间，独立于被设计的目标空间。 */
  metadataDataSet: SparkData.DataSet
  /** 本次设计操作使用的工作区与装配选项。 */
  options: ViewDesignOptions
  /** 各设计委托共享的会话状态，记录当前目标和编辑进度。 */
  state: DesignSessionState
  /** 检查当前设计变更的字段与依赖约束。 */
  validation: DesignSessionValidation
  /** 操作前确认原实例尚未释放或失效。 */
  assertLive(): void
  /** 使旧读取或旧编辑状态失效，防止切换后继续使用。 */
  invalidate(options?: {preserveModelInputs?: boolean}): void
}>

export function designSessionGetModelEdit(host: DesignSessionModelWorkspaceHost, modelId: string): ModelEditSession {
  host.assertLive()
  let editHost = host.state.modelEdits.get(modelId)
  if (!editHost) {
    editHost = createModelEditHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, modelId,
      lifecycle: {assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
        validatePrimaryKey: model => host.validation.validateModelViewConfiguration(model),
        primaryKeyChanged: retained => {
          for (const key of host.state.fieldEdits.keys()) if (!retained || !key.startsWith(`${retained}@`)) host.state.fieldEdits.delete(key)
          host.state.modelSources.clear()
        }},
    })
    const fields = host.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')
    if (fields?.queryContext['dataSpaceId'] === host.targetId && fields.queryContext['modelId'] === modelId) editHost.bindFields(fields)
    host.state.modelEdits.set(modelId, editHost)
  }
  return createModelEditHandle(editHost)
}

export function designSessionGetArrayEdit(host: DesignSessionModelWorkspaceHost, modelId: string, fieldViewId: 'default' | 'modelFields' = 'default'): ArrayEditHandle {
  host.assertLive()
  const key = `${fieldViewId}@${modelId}`
  let owner = host.state.arrayEdits.get(key)
  if (!owner) {
    const arrayHost = createArrayHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, modelId, fieldViewId,
      lifecycle: {
        assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
        validate: (change, views) => host.validation.validateArrayDefinition(change, views),
        prepareRename: change => host.validation.prepareModelConfigurationChange({
          modelId, before: change.original.name, after: change.candidate.name, arrayChange: change,
        }),
        completed: () => {
          host.state.modelEdits.clear(); host.state.fieldEdits.clear(); host.state.modelSources.clear()
          for (const rename of host.state.modelRenames.values()) if (!rename.getState().pending) rename.cancel()
        },
      },
    })
    owner = createArrayHandle(arrayHost)
    host.state.arrayEdits.set(key, owner)
  }
  return owner
}

export function designSessionReleaseArrayEdit(host: DesignSessionModelWorkspaceHost, modelId: string, fieldViewId: 'default' | 'modelFields' = 'default'): void {
  const key = `${fieldViewId}@${modelId}`
  const owner = host.state.arrayEdits.get(key)
  if (owner && !owner.getState().pending) {owner.release(); host.state.arrayEdits.delete(key)}
}

export function designSessionHasPendingModelEdits(host: DesignSessionModelWorkspaceHost): boolean {
  return [...host.state.arrayEdits.values()].some(owner => owner.getState().pending)
    || [...host.state.modelRenames.values()].some(owner => owner.getState().pending)
    || [...host.state.modelEdits.values()].some(owner => {const current = owner.getState(); return current.pending || current.status !== 'idle'})
}

export function designSessionGetModelRename(host: DesignSessionModelWorkspaceHost, modelId: string): ModelRenameHandle {
  host.assertLive()
  let owner = host.state.modelRenames.get(modelId)
  if (!owner) {
    const renameHost = createModelRenameHost({dataSet: host.metadataDataSet, targetId: host.targetId, modelId, lifecycle: {
      assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
      prepareFile: (before, after) => host.validation.prepareModelConfigurationChange({modelId, before, after}),
      completed: () => {
        host.state.modelEdits.clear(); host.state.fieldEdits.clear(); host.state.sourceInputs.clear(); host.state.modelSources.clear()
        const directory = host.metadataDataSet.getView('Base_DataModel_Field', 'default')
        if (directory && !directory.hasEditingChanges() && !directory.dirtyTracking.hasPendingChanges() && !directory.mutating) {
          directory.discardEditingRows()
        }
      },
    }})
    owner = createModelRenameHandle(renameHost)
    host.state.modelRenames.set(modelId, owner)
  }
  return owner
}

export function designSessionReleaseModelRename(host: DesignSessionModelWorkspaceHost, modelId: string): void {
  const owner = host.state.modelRenames.get(modelId)
  if (!owner || owner.getState().pending) return
  owner.release(); host.state.modelRenames.delete(modelId)
}

export function designSessionGetModelRemove(host: DesignSessionModelWorkspaceHost, modelId: string): ModelRemoveHandle {
  host.assertLive()
  let owner = host.state.modelRemovals.get(modelId)
  if (!owner) {
    const removeHost = createModelRemoveHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, modelId,
      lifecycle: {assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(), validateFile: views => host.validation.validateModelRemoval(modelId, views)},
    })
    owner = createModelRemoveHandle(removeHost)
    host.state.modelRemovals.set(modelId, owner)
  }
  return owner
}

export function designSessionHasPendingModelRemovals(host: DesignSessionModelWorkspaceHost): boolean {
  return [...host.state.modelRemovals.values()].some(owner => owner.getState().pending)
}

export function designSessionGetModelCreate(host: DesignSessionModelWorkspaceHost): ModelCreateHandle {
  host.assertLive()
  let created = host.state.modelCreate
  if (!created) {
    const createHost = createModelCreateHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, sources: host.options.modelSources,
      readSources: catalogReadSources(host.targetId),
      lifecycle: {assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate({preserveModelInputs: true})},
    })
    created = createModelCreateHandle(createHost)
    host.state.modelCreate = created
  }
  return created
}

export function designSessionHasPendingModelCreate(host: DesignSessionModelWorkspaceHost): boolean {
  return host.state.modelCreate?.getState().pending === true
}

export function designSessionGetModelSourceEdit(host: DesignSessionModelWorkspaceHost, modelId: string): ModelSourceEditHandle {
  host.assertLive()
  if (!host.options.modelSources) throw new Error('模型来源读取能力不可用')
  let owner = host.state.modelSources.get(modelId)
  if (!owner) {
    const sourceHost = createModelSourceEditHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, modelId, sources: host.options.modelSources,
      lifecycle: {
        validateConfiguration: () => host.validation.validateSourceConfiguration(),
        validateTransition: model => host.validation.validateSourceTransition(modelId, {sourceType: model.Type, sourceName: model.MetaName}),
        prepareContract: change => host.validation.prepareModelConfigurationChange({
          modelId, before: change.after.name, after: change.after.name, sourceChange: change,
        }),
        validateRemovals: (ids, contract) => host.validation.validateSourceRemovals(modelId, ids, contract),
        assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
        completed: () => {host.state.modelEdits.clear(); host.state.fieldEdits.clear(); host.state.sourceInputs.clear()},
      },
    })
    owner = createModelSourceEditHandle(sourceHost)
    host.state.modelSources.set(modelId, owner)
  }
  return owner
}

export function designSessionHasPendingModelSourceEdits(host: DesignSessionModelWorkspaceHost): boolean {
  return [...host.state.modelSources.values()].some(owner => owner.getState().pending)
}