import * as SparkData from '@spark-appworks/spark-data'
import type { DesignSessionCommandGate } from '../model-source/data-space-definition-save'
import { loadDesignModelFields } from '../model-source/field/lowcode-data-space-field-edit-session'
import { loadDesignModelInputFields, loadDesignSourceInputFields } from '../model-source/source/lowcode-data-space-source-input-session'
import { createSourceInputHandle, createSourceInputHost, type SourceInputHandle } from '../model-source/source/lowcode-data-space-source-input-session'
import { createFieldEditHandle, createFieldEditHost, type FieldEditSession } from '../model-source/field/lowcode-data-space-field-edit-session'
import { createFieldCreateHandle, createFieldCreateHost, type FieldCreateHandle } from '../model-source/field/lowcode-data-space-field-create-session'
import { createFieldRemoveHandle, createFieldRemoveHost, type FieldRemoveHandle } from '../model-source/removal/lowcode-data-space-field-remove-session'
import type { ModelEditSession } from '../model-source/model/lowcode-data-space-model-edit-session'
import type { DesignSessionFormalModel, PageDataSpaceViewModelInput } from './lowcode-data-space-view-design-types'
import type { ScenarioViewConfig } from '@spark-appworks/spark-project-model'

export type DesignSessionFieldWorkspaceHost = Readonly<{
  targetId: string
  metadataDataSet: SparkData.DataSet
  getDisposed(): boolean
  assertLive(): void
  assertOwner(): void
  assertMetadataClean(): void
  invalidate(): void
  commandGate(): DesignSessionCommandGate
  getSourceInputs(): Map<string, SourceInputHandle>
  getFieldEdits(): Map<string, FieldEditSession>
  getFieldCreates(): Map<string, FieldCreateHandle>
  getFieldRemovals(): Map<string, FieldRemoveHandle>
  getModelEdits(): Map<string, ModelEditSession>
  assertFieldViewEditable(fieldId: string, viewId: string): void
  refreshFieldDirectory(viewId: string): Promise<void>
  readModel(input: PageDataSpaceViewModelInput): Promise<DesignSessionFormalModel>
  readFunctionDefinition(): SparkData.DataSet | ScenarioViewConfig | null
  validateFieldOutputs(
    changes: ReadonlyArray<{original: SparkData.DataRow; patch: Readonly<Record<string, unknown>>; creating?: boolean}>,
    modelPatch: Readonly<Record<string, unknown>> | undefined,
    viewId: 'default' | 'modelFields',
  ): Promise<() => void>
  assertModelFieldDrafts(modelId: string, viewId: string): void
  validateFieldCreation(modelId: string, values: SparkData.DataRow): Promise<() => void>
  validateFieldRemoval(row: SparkData.DataRow, views: readonly SparkData.DataView[], ownerKey: string): Promise<() => void>
  getModelEdit(modelId: string): ModelEditSession
  getModelSourceInputs(modelId: string): SourceInputHandle[]
  hasPendingModelRemovals(): boolean
  hasPendingModelCreate(): boolean
  hasPendingModelSourceEdits(): boolean
}>

export function designSessionGetSourceInput(host: DesignSessionFieldWorkspaceHost, fieldId: string, viewId: 'default' | 'sourceInputFields' = 'default'): SourceInputHandle {
  host.assertLive()
  const key = `${viewId}@${fieldId}`
  let owner = host.getSourceInputs().get(key)
  if (!owner) {
    const inputHost = createSourceInputHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, fieldId, viewId,
      lifecycle: {assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
        assertEditable: () => host.assertFieldViewEditable(fieldId, viewId),
        refreshDirectory: () => host.refreshFieldDirectory(viewId)},
    })
    owner = createSourceInputHandle(inputHost)
    host.getSourceInputs().set(key, owner)
  }
  return owner
}

export async function designSessionLoadSourceInputFields(host: DesignSessionFieldWorkspaceHost, modelId: string): Promise<SparkData.DataView> {
  host.assertLive()
  return loadDesignSourceInputFields(host.commandGate(), modelId)
}

export function designSessionGetModelSourceInputs(host: DesignSessionFieldWorkspaceHost, modelId: string): SourceInputHandle[] {
  host.assertLive()
  const view = host.metadataDataSet.getView('Base_DataModel_Field', 'sourceInputFields')
  if (view?.requestState === SparkData.RequestState.Loaded && view.queryContext['modelId'] === modelId && view.queryContext['dataSpaceId'] === host.targetId) {
    for (const row of view.rows) {
      const id = view.getPkKey(row)
      if (typeof id === 'string' && ['rowid', 'dataSetId', 'dataModelId', 'Name', 'type', 'ValueFun'].every(field => view.fieldAccess(row, field).read === 'visible')) {
        designSessionGetSourceInput(host, id, 'sourceInputFields')
      }
    }
  }
  return [...host.getSourceInputs().values()].filter(owner => owner.belongsTo(modelId, 'sourceInputFields'))
}

export function designSessionHasPendingSourceInputs(host: DesignSessionFieldWorkspaceHost): boolean {
  return [...host.getSourceInputs().values()].some(owner => {const current = owner.getState(); return current.pending || current.status !== 'idle'})
}

export async function designSessionLoadModelInputFields(host: DesignSessionFieldWorkspaceHost, modelId: string): Promise<SparkData.DataView> {
  host.assertOwner()
  return loadDesignModelInputFields(host.commandGate(), modelId)
}

export async function designSessionLoadModelFields(host: DesignSessionFieldWorkspaceHost, modelId: string): Promise<SparkData.DataView> {
  host.assertLive()
  return loadDesignModelFields(host.commandGate(), modelId)
}

export function designSessionGetFieldEdit(host: DesignSessionFieldWorkspaceHost, fieldId: string, viewId: 'default' | 'modelFields' = 'default'): FieldEditSession {
  host.assertLive()
  const key = `${viewId}@${fieldId}`
  let editHost = host.getFieldEdits().get(key)
  if (!editHost) {
    editHost = createFieldEditHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, fieldId, viewId,
      lifecycle: {assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
        readModel: (modelId, modelName) => host.readModel({scenarioId: host.targetId, modelId, modelName}),
        readDefinition: () => host.readFunctionDefinition(),
        validateOutputs: (changes, modelPatch) => host.validateFieldOutputs(changes, modelPatch, viewId),
        stagePrimaryKey: (modelId, name) => host.getModelEdit(modelId).stage('PrimaryKeyFields', name),
        assertEditable: () => host.assertFieldViewEditable(fieldId, viewId),
        refreshDirectory: () => host.refreshFieldDirectory(viewId)},
    })
    host.getFieldEdits().set(key, editHost)
  }
  return createFieldEditHandle(editHost)
}

export function designSessionGetFieldCreate(host: DesignSessionFieldWorkspaceHost, modelId: string, viewId: 'default' | 'modelFields' = 'default'): FieldCreateHandle {
  host.assertLive()
  const key = `${viewId}@${modelId}`
  let owner = host.getFieldCreates().get(key)
  if (!owner) {
    const createHost = createFieldCreateHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, modelId, viewId,
      lifecycle: {
        assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
        validate: values => host.validateFieldCreation(modelId, values), readDefinition: () => host.readFunctionDefinition(),
        assertStaging: () => {
          host.assertLive(); host.assertMetadataClean()
          if ([...host.getFieldEdits().values(), ...host.getModelEdits().values(), ...host.getSourceInputs().values()].some(edit => edit.getState().status !== 'idle')
            || host.hasPendingModelRemovals() || host.hasPendingModelCreate() || host.hasPendingModelSourceEdits()
            || [...host.getFieldRemovals()].some(([id, edit]) => edit.getState().pending && !(viewId === 'modelFields' && id.startsWith('modelFields@') && edit.getState().status === 'staged' && edit.getState().preview?.modelId === modelId))
            || [...host.getFieldCreates()].some(([id, edit]) => id !== key && edit.getState().pending)) throw new Error('请先核验其他未决操作')
          host.assertModelFieldDrafts(modelId, viewId)
        },
      },
    })
    owner = createFieldCreateHandle(createHost)
    host.getFieldCreates().set(key, owner)
  }
  return owner
}

export function designSessionReleaseFieldCreate(host: DesignSessionFieldWorkspaceHost, modelId: string, viewId: 'default' | 'modelFields' = 'default'): void {
  if (host.getDisposed() || host.metadataDataSet.destroyed) return
  const key = `${viewId}@${modelId}`, owner = host.getFieldCreates().get(key)
  if (!owner) return
  try {
    if (owner.getState().pending) return
  } catch {
    host.getFieldCreates().delete(key)
    return
  }
  host.metadataDataSet.removeTable(owner.input.tableName)
  host.getFieldCreates().delete(key)
}

export function designSessionGetUnresolvedFieldIds(host: DesignSessionFieldWorkspaceHost, modelId: string, viewId: 'default' | 'modelFields'): string[] {
  const view = host.metadataDataSet.getView('Base_DataModel_Field', viewId)
  if (view?.queryContext['modelId'] !== modelId) return []
  return [...host.getFieldEdits()].flatMap(([key, owner]) => key.startsWith(`${viewId}@`) && owner.getState().status !== 'idle' ? [key.slice(viewId.length + 1)] : [])
}

export function designSessionHasPendingFieldEdits(host: DesignSessionFieldWorkspaceHost): boolean {
  return [...host.getFieldEdits().values()].some(owner => {const current = owner.getState(); return current.pending || current.status !== 'idle'})
    || ['default', 'modelFields'].some(id => host.metadataDataSet.getView('Base_DataModel_Field', id)?.dirtyTracking.hasPendingChanges())
    || [...host.getFieldCreates().values()].some(owner => owner.getState().pending)
    || [...host.getFieldRemovals().values()].some(owner => owner.getState().pending)
}

export function designSessionGetModelFieldRemovals(host: DesignSessionFieldWorkspaceHost, modelId: string, viewId = 'modelFields'): FieldRemoveHandle[] {
  return [...host.getFieldRemovals()].flatMap(([key, owner]) => key.startsWith(`${viewId}@`) && owner.getState().preview?.modelId === modelId
    && owner.getState().pending ? [owner] : [])
}

export function designSessionGetFieldRemove(host: DesignSessionFieldWorkspaceHost, fieldId: string, fieldViewId: 'default' | 'modelFields' = 'default'): FieldRemoveHandle {
  host.assertLive()
  const key = `${fieldViewId}@${fieldId}`
  let owner = host.getFieldRemovals().get(key)
  if (!owner) {
    const removeHost = createFieldRemoveHost({dataSet: host.metadataDataSet, targetId: host.targetId, fieldId, fieldViewId, lifecycle: {
      assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(), validate: (row, views) => host.validateFieldRemoval(row, views, key),
      fieldWorkspaces: modelId => {
        if (fieldViewId !== 'modelFields') return []
        const inputs = designSessionGetModelSourceInputs(host, modelId)
        inputs.forEach(input => input.assertWorkspaceChanges())
        const view = host.metadataDataSet.getView('Base_DataModel_Field', 'sourceInputFields')
        return inputs.length && view ? [{view, ids: view.rows.map(row => String(view.getPkKey(row))), allowPending: true}] : []
      },
    }})
    owner = createFieldRemoveHandle(removeHost)
    host.getFieldRemovals().set(key, owner)
  }
  return owner
}