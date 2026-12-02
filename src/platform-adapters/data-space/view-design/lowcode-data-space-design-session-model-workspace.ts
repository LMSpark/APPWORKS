import type * as SparkData from '@spark-appworks/spark-data'
import type { DesignSessionCommandGate } from '../model-source/data-space-definition-save'
import type { ScenarioViewConfig } from '@spark-appworks/spark-project-model'
import { type ArrayDefinitionChange, type ArrayEditHandle, createArrayHandle, createArrayHost } from '../model-source/array/lowcode-data-space-array-session'
import { createModelEditHandle, createModelEditHost, type ModelEditSession } from '../model-source/model/lowcode-data-space-model-edit-session'
import { type ModelRenameFilePlan, type ModelRenameHandle, createModelRenameHandle, createModelRenameHost } from '../model-source/rename/lowcode-data-space-model-rename-session'
import { type LowcodeDataSpaceModelRemovalFilePlan, type ModelRemoveHandle, createModelRemoveHandle, createModelRemoveHost } from '../model-source/removal/lowcode-data-space-model-remove-session'
import { createModelCreateHandle, createModelCreateHost, type ModelCreateHandle } from '../model-source/model/lowcode-data-space-model-create-session'
import { createModelSourceEditHandle, createModelSourceEditHost, type ModelSourceEditHandle, type SourceContractChange, type SourceContractPlan } from '../model-source/source/lowcode-data-space-model-source-edit-session'
import type { FieldEditSession } from '../model-source/field/lowcode-data-space-field-edit-session'
import type { SourceInputHandle } from '../model-source/source/lowcode-data-space-source-input-session'
import type { DesignSessionFormalModel, PrepareModelConfigurationChangeInput, ViewDesignOptions } from './lowcode-data-space-view-design-types'

export type DesignSessionModelWorkspaceHost = Readonly<{
  targetId: string
  metadataDataSet: SparkData.DataSet
  options: ViewDesignOptions
  assertLive(): void
  assertOwner(): void
  assertMetadataClean(): void
  invalidate(options?: {preserveModelInputs?: boolean}): void
  commandGate(): DesignSessionCommandGate
  getModelEdits(): Map<string, ModelEditSession>
  getArrayEdits(): Map<string, ArrayEditHandle>
  getModelRenames(): Map<string, ModelRenameHandle>
  getModelRemovals(): Map<string, ModelRemoveHandle>
  getFieldEdits(): Map<string, FieldEditSession>
  getSourceInputs(): Map<string, SourceInputHandle>
  getModelSources(): Map<string, ModelSourceEditHandle>
  getModelCreate(): ModelCreateHandle | null
  setModelCreate(value: ModelCreateHandle | null): void
  validateModelViewConfiguration(model: DesignSessionFormalModel, configuration?: ScenarioViewConfig, validateViews?: boolean): Promise<() => void>
  validateArrayDefinition(change: ArrayDefinitionChange, views: readonly SparkData.DataView[]): Promise<() => void>
  prepareModelConfigurationChange(input: PrepareModelConfigurationChangeInput): Promise<ModelRenameFilePlan & Pick<SourceContractPlan, 'check' | 'viewChanges'>>
  validateModelRemoval(modelId: string, views: readonly SparkData.DataView[]): Promise<LowcodeDataSpaceModelRemovalFilePlan>
  validateSourceConfiguration(): Promise<() => void>
  validateSourceTransition(modelId: string, model: Pick<DesignSessionFormalModel, 'sourceType' | 'sourceName'>): Promise<() => void>
  validateSourceRemovals(modelId: string, ids: readonly string[], contract?: SourceContractChange): Promise<() => void>
}>

export function designSessionGetModelEdit(host: DesignSessionModelWorkspaceHost, modelId: string): ModelEditSession {
  host.assertLive()
  let editHost = host.getModelEdits().get(modelId)
  if (!editHost) {
    editHost = createModelEditHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, modelId,
      lifecycle: {assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
        validatePrimaryKey: model => host.validateModelViewConfiguration(model),
        primaryKeyChanged: retained => {
          for (const key of host.getFieldEdits().keys()) if (!retained || !key.startsWith(`${retained}@`)) host.getFieldEdits().delete(key)
          host.getModelSources().clear()
        }},
    })
    const fields = host.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')
    if (fields?.queryContext['dataSpaceId'] === host.targetId && fields.queryContext['modelId'] === modelId) editHost.bindFields(fields)
    host.getModelEdits().set(modelId, editHost)
  }
  return createModelEditHandle(editHost)
}

export function designSessionGetArrayEdit(host: DesignSessionModelWorkspaceHost, modelId: string, fieldViewId: 'default' | 'modelFields' = 'default'): ArrayEditHandle {
  host.assertLive()
  const key = `${fieldViewId}@${modelId}`
  let owner = host.getArrayEdits().get(key)
  if (!owner) {
    const arrayHost = createArrayHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, modelId, fieldViewId,
      lifecycle: {
        assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
        validate: (change, views) => host.validateArrayDefinition(change, views),
        prepareRename: change => host.prepareModelConfigurationChange({
          modelId, before: change.original.name, after: change.candidate.name, arrayChange: change,
        }),
        completed: () => {
          host.getModelEdits().clear(); host.getFieldEdits().clear(); host.getModelSources().clear()
          for (const rename of host.getModelRenames().values()) if (!rename.getState().pending) rename.cancel()
        },
      },
    })
    owner = createArrayHandle(arrayHost)
    host.getArrayEdits().set(key, owner)
  }
  return owner
}

export function designSessionReleaseArrayEdit(host: DesignSessionModelWorkspaceHost, modelId: string, fieldViewId: 'default' | 'modelFields' = 'default'): void {
  const key = `${fieldViewId}@${modelId}`
  const owner = host.getArrayEdits().get(key)
  if (owner && !owner.getState().pending) {owner.release(); host.getArrayEdits().delete(key)}
}

export function designSessionHasPendingModelEdits(host: DesignSessionModelWorkspaceHost): boolean {
  return [...host.getArrayEdits().values()].some(owner => owner.getState().pending)
    || [...host.getModelRenames().values()].some(owner => owner.getState().pending)
    || [...host.getModelEdits().values()].some(owner => {const current = owner.getState(); return current.pending || current.status !== 'idle'})
}

export function designSessionGetModelRename(host: DesignSessionModelWorkspaceHost, modelId: string): ModelRenameHandle {
  host.assertLive()
  let owner = host.getModelRenames().get(modelId)
  if (!owner) {
    const renameHost = createModelRenameHost({dataSet: host.metadataDataSet, targetId: host.targetId, modelId, lifecycle: {
      assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
      prepareFile: (before, after) => host.prepareModelConfigurationChange({modelId, before, after}),
      completed: () => {
        host.getModelEdits().clear(); host.getFieldEdits().clear(); host.getSourceInputs().clear(); host.getModelSources().clear()
        const directory = host.metadataDataSet.getView('Base_DataModel_Field', 'default')
        if (directory && !directory.hasEditingChanges() && !directory.dirtyTracking.hasPendingChanges() && !directory.mutating) {
          directory.discardEditingRows()
        }
      },
    }})
    owner = createModelRenameHandle(renameHost)
    host.getModelRenames().set(modelId, owner)
  }
  return owner
}

export function designSessionReleaseModelRename(host: DesignSessionModelWorkspaceHost, modelId: string): void {
  const owner = host.getModelRenames().get(modelId)
  if (!owner || owner.getState().pending) return
  owner.release(); host.getModelRenames().delete(modelId)
}

export function designSessionGetModelRemove(host: DesignSessionModelWorkspaceHost, modelId: string): ModelRemoveHandle {
  host.assertLive()
  let owner = host.getModelRemovals().get(modelId)
  if (!owner) {
    const removeHost = createModelRemoveHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, modelId,
      lifecycle: {assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(), validateFile: views => host.validateModelRemoval(modelId, views)},
    })
    owner = createModelRemoveHandle(removeHost)
    host.getModelRemovals().set(modelId, owner)
  }
  return owner
}

export function designSessionHasPendingModelRemovals(host: DesignSessionModelWorkspaceHost): boolean {
  return [...host.getModelRemovals().values()].some(owner => owner.getState().pending)
}

export function designSessionGetModelCreate(host: DesignSessionModelWorkspaceHost): ModelCreateHandle {
  host.assertLive()
  if (!host.getModelCreate()) {
    const createHost = createModelCreateHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, sources: host.options.modelSources,
      lifecycle: {assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate({preserveModelInputs: true})},
    })
    host.setModelCreate(createModelCreateHandle(createHost))
  }
  const created = host.getModelCreate()
  if (!created) throw new Error('模型创建流程未初始化')
  return created
}

export function designSessionHasPendingModelCreate(host: DesignSessionModelWorkspaceHost): boolean {
  return host.getModelCreate()?.getState().pending === true
}

export function designSessionGetModelSourceEdit(host: DesignSessionModelWorkspaceHost, modelId: string): ModelSourceEditHandle {
  host.assertLive()
  if (!host.options.modelSources) throw new Error('模型来源读取能力不可用')
  let owner = host.getModelSources().get(modelId)
  if (!owner) {
    const sourceHost = createModelSourceEditHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, modelId, sources: host.options.modelSources,
      lifecycle: {
        validateConfiguration: () => host.validateSourceConfiguration(),
        validateTransition: model => host.validateSourceTransition(modelId, {sourceType: model.Type, sourceName: model.MetaName}),
        prepareContract: change => host.prepareModelConfigurationChange({
          modelId, before: change.after.name, after: change.after.name, sourceChange: change,
        }),
        validateRemovals: (ids, contract) => host.validateSourceRemovals(modelId, ids, contract),
        assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
        completed: () => {host.getModelEdits().clear(); host.getFieldEdits().clear(); host.getSourceInputs().clear()},
      },
    })
    owner = createModelSourceEditHandle(sourceHost)
    host.getModelSources().set(modelId, owner)
  }
  return owner
}

export function designSessionHasPendingModelSourceEdits(host: DesignSessionModelWorkspaceHost): boolean {
  return [...host.getModelSources().values()].some(owner => owner.getState().pending)
}