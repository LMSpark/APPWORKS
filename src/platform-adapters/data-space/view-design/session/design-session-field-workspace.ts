/**
 * @module lowcode/data-space/view-design/session/design-session-field-workspace
 * 职责：建立字段编辑工作区并协调字段定义读取。
 * 边界：工作区随原设计会话失效。
 * AI用途：编辑计算字段前核对目标模型和正式函数定义。
 */
import * as SparkData from '@spark-appworks/spark-data'
import type { DesignSessionCommandGate } from '../../model-source/data-space-definition-save'
import { loadDesignModelFields } from '../../model-source/field/field-edit-session'
import { loadDesignModelInputFields, loadDesignSourceInputFields } from '../../model-source/source/source-input-session'
import { createSourceInputHandle, createSourceInputHost, type SourceInputHandle } from '../../model-source/source/source-input-session'
import { createFieldEditHandle, createFieldEditHost, type FieldEditSession } from '../../model-source/field/field-edit-session'
import { createFieldCreateHandle, createFieldCreateHost, type FieldCreateHandle } from '../../model-source/field/field-create-session'
import { createFieldRemoveHandle, createFieldRemoveHost, type FieldRemoveHandle } from '../../model-source/removal/field-remove-session'
import type { ModelEditSession } from '../../model-source/model/model-edit-session'
import type { DesignSessionFormalModel, PageDataSpaceViewModelInput } from '../view-design-types'
import type { ScenarioViewConfig } from '@spark-appworks/spark-project-model'
import type { DesignSessionState } from './design-session-state'
import type { DesignSessionValidation } from './design-session-validation'

/** 为正式字段编辑提供原视图、模型读取、函数定义与会话校验。 */
export type DesignSessionFieldWorkspaceHost = Readonly<{
  targetId: string
  metadataDataSet: SparkData.DataSet
  state: DesignSessionState
  validation: DesignSessionValidation
  assertLive(): void
  assertOwner(): void
  assertMetadataClean(): void
  invalidate(): void
  commandGate(): DesignSessionCommandGate
  readModel(input: PageDataSpaceViewModelInput): Promise<DesignSessionFormalModel>
  readFunctionDefinition(): SparkData.DataSet | ScenarioViewConfig | null
  getModelEdit(modelId: string): ModelEditSession
  getModelSourceInputs(modelId: string): SourceInputHandle[]
  hasPendingModelRemovals(): boolean
  hasPendingModelCreate(): boolean
  hasPendingModelSourceEdits(): boolean
}>

export function designSessionGetSourceInput(host: DesignSessionFieldWorkspaceHost, fieldId: string, viewId: 'default' | 'sourceInputFields' = 'default'): SourceInputHandle {
  host.assertLive()
  const key = `${viewId}@${fieldId}`
  let owner = host.state.sourceInputs.get(key)
  if (!owner) {
    const inputHost = createSourceInputHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, fieldId, viewId,
      lifecycle: {assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
        assertEditable: () => host.validation.assertFieldViewEditable(fieldId, viewId),
        refreshDirectory: () => host.validation.refreshFieldDirectory(viewId)},
    })
    owner = createSourceInputHandle(inputHost)
    host.state.sourceInputs.set(key, owner)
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
  return [...host.state.sourceInputs.values()].filter(owner => owner.belongsTo(modelId, 'sourceInputFields'))
}

export function designSessionHasPendingSourceInputs(host: DesignSessionFieldWorkspaceHost): boolean {
  return [...host.state.sourceInputs.values()].some(owner => {const current = owner.getState(); return current.pending || current.status !== 'idle'})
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
  let editHost = host.state.fieldEdits.get(key)
  if (!editHost) {
    editHost = createFieldEditHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, fieldId, viewId,
      lifecycle: {assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
        readModel: (modelId, modelName) => host.readModel({scenarioId: host.targetId, modelId, modelName}),
        readDefinition: () => host.readFunctionDefinition(),
        validateOutputs: (changes, modelPatch) => host.validation.validateFieldOutputs(changes, modelPatch, viewId),
        stagePrimaryKey: (modelId, name) => host.getModelEdit(modelId).stage('PrimaryKeyFields', name),
        assertEditable: () => host.validation.assertFieldViewEditable(fieldId, viewId),
        refreshDirectory: () => host.validation.refreshFieldDirectory(viewId)},
    })
    host.state.fieldEdits.set(key, editHost)
  }
  return createFieldEditHandle(editHost)
}

export function designSessionGetFieldCreate(host: DesignSessionFieldWorkspaceHost, modelId: string, viewId: 'default' | 'modelFields' = 'default'): FieldCreateHandle {
  host.assertLive()
  const key = `${viewId}@${modelId}`
  let owner = host.state.fieldCreates.get(key)
  if (!owner) {
    const createHost = createFieldCreateHost({
      dataSet: host.metadataDataSet, targetId: host.targetId, modelId, viewId,
      lifecycle: {
        assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(),
        validate: values => host.validation.validateFieldCreation(modelId, values), readDefinition: () => host.readFunctionDefinition(),
        assertStaging: () => {
          host.assertLive(); host.assertMetadataClean()
          if ([...host.state.fieldEdits.values(), ...host.state.modelEdits.values(), ...host.state.sourceInputs.values()].some(edit => edit.getState().status !== 'idle')
            || host.hasPendingModelRemovals() || host.hasPendingModelCreate() || host.hasPendingModelSourceEdits()
            || [...host.state.fieldRemovals].some(([id, edit]) => edit.getState().pending && !(viewId === 'modelFields' && id.startsWith('modelFields@') && edit.getState().status === 'staged' && edit.getState().preview?.modelId === modelId))
            || [...host.state.fieldCreates].some(([id, edit]) => id !== key && edit.getState().pending)) throw new Error('请先核验其他未决操作')
          host.validation.assertModelFieldDrafts(modelId, viewId)
        },
      },
    })
    owner = createFieldCreateHandle(createHost)
    host.state.fieldCreates.set(key, owner)
  }
  return owner
}

export function designSessionReleaseFieldCreate(host: DesignSessionFieldWorkspaceHost, modelId: string, viewId: 'default' | 'modelFields' = 'default'): void {
  if (host.state.disposed || host.metadataDataSet.destroyed) return
  const key = `${viewId}@${modelId}`, owner = host.state.fieldCreates.get(key)
  if (!owner) return
  try {
    if (owner.getState().pending) return
  } catch {
    host.state.fieldCreates.delete(key)
    return
  }
  host.metadataDataSet.removeTable(owner.input.tableName)
  host.state.fieldCreates.delete(key)
}

export function designSessionGetUnresolvedFieldIds(host: DesignSessionFieldWorkspaceHost, modelId: string, viewId: 'default' | 'modelFields'): string[] {
  const view = host.metadataDataSet.getView('Base_DataModel_Field', viewId)
  if (view?.queryContext['modelId'] !== modelId) return []
  return [...host.state.fieldEdits].flatMap(([key, owner]) => key.startsWith(`${viewId}@`) && owner.getState().status !== 'idle' ? [key.slice(viewId.length + 1)] : [])
}

export function designSessionHasPendingFieldEdits(host: DesignSessionFieldWorkspaceHost): boolean {
  return [...host.state.fieldEdits.values()].some(owner => {const current = owner.getState(); return current.pending || current.status !== 'idle'})
    || ['default', 'modelFields'].some(id => host.metadataDataSet.getView('Base_DataModel_Field', id)?.dirtyTracking.hasPendingChanges())
    || [...host.state.fieldCreates.values()].some(owner => owner.getState().pending)
    || [...host.state.fieldRemovals.values()].some(owner => owner.getState().pending)
}

export function designSessionGetModelFieldRemovals(host: DesignSessionFieldWorkspaceHost, modelId: string, viewId = 'modelFields'): FieldRemoveHandle[] {
  return [...host.state.fieldRemovals].flatMap(([key, owner]) => key.startsWith(`${viewId}@`) && owner.getState().preview?.modelId === modelId
    && owner.getState().pending ? [owner] : [])
}

export function designSessionGetFieldRemove(host: DesignSessionFieldWorkspaceHost, fieldId: string, fieldViewId: 'default' | 'modelFields' = 'default'): FieldRemoveHandle {
  host.assertLive()
  const key = `${fieldViewId}@${fieldId}`
  let owner = host.state.fieldRemovals.get(key)
  if (!owner) {
    const removeHost = createFieldRemoveHost({dataSet: host.metadataDataSet, targetId: host.targetId, fieldId, fieldViewId, lifecycle: {
      assertCurrent: () => host.assertLive(), onDispatch: () => host.invalidate(), validate: (row, views) => host.validation.validateFieldRemoval(row, views, key),
      fieldWorkspaces: modelId => {
        if (fieldViewId !== 'modelFields') return []
        const inputs = designSessionGetModelSourceInputs(host, modelId)
        inputs.forEach(input => input.assertWorkspaceChanges())
        const view = host.metadataDataSet.getView('Base_DataModel_Field', 'sourceInputFields')
        return inputs.length && view ? [{view, ids: view.rows.map(row => String(view.getPkKey(row))), allowPending: true}] : []
      },
    }})
    owner = createFieldRemoveHandle(removeHost)
    host.state.fieldRemovals.set(key, owner)
  }
  return owner
}