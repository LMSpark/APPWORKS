import type { InputParameterEditHost } from '../input-parameters/lowcode-data-space-input-parameter-session'
import type { SourceInputHandle } from '../model-source/source/lowcode-data-space-source-input-session'
import type { ModelEditSession } from '../model-source/model/lowcode-data-space-model-edit-session'
import type { ArrayEditHandle } from '../model-source/array/lowcode-data-space-array-session'
import type { ModelRenameHandle } from '../model-source/rename/lowcode-data-space-model-rename-session'
import type { FieldEditSession } from '../model-source/field/lowcode-data-space-field-edit-session'
import type { FieldCreateHandle } from '../model-source/field/lowcode-data-space-field-create-session'
import type { FieldRemoveHandle } from '../model-source/removal/lowcode-data-space-field-remove-session'
import type { ModelSourceEditHandle } from '../model-source/source/lowcode-data-space-model-source-edit-session'
import type { LowcodeDataSpaceModelDependencies } from '../model-source/model/lowcode-data-space-model-dependencies'
import type { DesignSessionFormalModel, SessionLoadOptions } from './lowcode-data-space-view-design-types'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import type { LowcodeDataSpaceMetadata } from '../lowcode-data-space-metadata'
import type { LowcodeDataSpaceViewMetadata } from './lowcode-data-space-view-metadata'
import type { LowcodeDataSpaceRelationMetadata } from './lowcode-data-space-relation-metadata'
import type { LowcodeDataSpaceCascadeMetadata } from './lowcode-data-space-cascade-metadata'
import type { DataColumn, DataSet } from '@spark-appworks/spark-data'
export type DesignSessionCommandGateState = {
  get disposed(): boolean
  get file(): ScenarioViewFile | null
  get generation(): number
  get definition(): DataSet | null
  get definitionError(): Error | null
  set definitionError(value: Error | null)
  get diagnostics(): readonly string[]
  set diagnostics(value: readonly string[])
  get relationDefinitionKey(): string | null
  set relationDefinitionKey(value: string | null)
  get relationDefinitionReadVersion(): number
  set relationDefinitionReadVersion(value: number)
  get inputParameterHost(): InputParameterEditHost | null
  set inputParameterHost(value: InputParameterEditHost | null)
  get runtimePlanConfirmed(): number
  set runtimePlanConfirmed(value: number)
  get runtimePlanPending(): boolean
  set runtimePlanPending(value: boolean)
  get runtimePlanError(): string | undefined
  set runtimePlanError(value: string | undefined)
  get runtimePlanFileRevision(): number | undefined
  set runtimePlanFileRevision(value: number | undefined)
  get metadataSave(): Readonly<{intent: symbol; batchId: string}> | undefined
  set metadataSave(value: Readonly<{intent: symbol; batchId: string}> | undefined)
}

export type DesignSessionCommandGateRefs = Readonly<{
  metadata: LowcodeDataSpaceMetadata
  viewMetadata: LowcodeDataSpaceViewMetadata
  relationMetadata: LowcodeDataSpaceRelationMetadata
  cascadeMetadata: LowcodeDataSpaceCascadeMetadata
  inputParameterBaseline: unknown
  sourceInputs: Map<string, SourceInputHandle>
  modelEdits: Map<string, ModelEditSession>
  arrayEdits: Map<string, ArrayEditHandle>
  modelRenames: Map<string, ModelRenameHandle>
  fieldEdits: Map<string, FieldEditSession>
  fieldCreates: Map<string, FieldCreateHandle>
  fieldRemovals: Map<string, FieldRemoveHandle>
  modelSources: Map<string, ModelSourceEditHandle>
  sourceRemovalDependencies: Map<string, LowcodeDataSpaceModelDependencies>
  fieldOutputDependencies: Map<string, LowcodeDataSpaceModelDependencies>
  modelFieldReads: Map<string, {key: string; model?: DesignSessionFormalModel; columns?: readonly DataColumn[]; task: Promise<readonly DataColumn[]>}>
  previewInvalidationListeners: Set<() => void>
  blueprintTreeProjection: SessionLoadOptions['blueprintTreeProjection']
  runtimePlanRequested: number
}>

export function createDesignSessionCommandGateAccess(state: DesignSessionCommandGateState, refs: DesignSessionCommandGateRefs) {
  return {
    get disposed() { return state.disposed },
    get file() { return state.file },
    get generation() { return state.generation },
    get definition() { return state.definition },
    get definitionError() { return state.definitionError },
    set definitionError(value: Error | null) { state.definitionError = value },
    get diagnostics() { return state.diagnostics },
    set diagnostics(value: readonly string[]) { state.diagnostics = value },
    get relationDefinitionKey() { return state.relationDefinitionKey },
    set relationDefinitionKey(value: string | null) { state.relationDefinitionKey = value },
    get relationDefinitionReadVersion() { return state.relationDefinitionReadVersion },
    set relationDefinitionReadVersion(value: number) { state.relationDefinitionReadVersion = value },
    get metadata() { return refs.metadata },
    get viewMetadata() { return refs.viewMetadata },
    get relationMetadata() { return refs.relationMetadata },
    get cascadeMetadata() { return refs.cascadeMetadata },
    get inputParameterBaseline() { return refs.inputParameterBaseline },
    get inputParameterHost() { return state.inputParameterHost },
    set inputParameterHost(value: InputParameterEditHost | null) { state.inputParameterHost = value },
    get sourceInputs() { return refs.sourceInputs },
    get modelEdits() { return refs.modelEdits },
    get arrayEdits() { return refs.arrayEdits },
    get modelRenames() { return refs.modelRenames },
    get fieldEdits() { return refs.fieldEdits },
    get fieldCreates() { return refs.fieldCreates },
    get fieldRemovals() { return refs.fieldRemovals },
    get modelSources() { return refs.modelSources },
    get sourceRemovalDependencies() { return refs.sourceRemovalDependencies },
    get fieldOutputDependencies() { return refs.fieldOutputDependencies },
    get modelFieldReads() { return refs.modelFieldReads },
    get previewInvalidationListeners() { return refs.previewInvalidationListeners },
    get blueprintTreeProjection() { return refs.blueprintTreeProjection },
    get runtimePlanRequested() { return refs.runtimePlanRequested },
    get runtimePlanConfirmed() { return state.runtimePlanConfirmed },
    set runtimePlanConfirmed(value: number) { state.runtimePlanConfirmed = value },
    get runtimePlanPending() { return state.runtimePlanPending },
    set runtimePlanPending(value: boolean) { state.runtimePlanPending = value },
    get runtimePlanError() { return state.runtimePlanError },
    set runtimePlanError(value: string | undefined) { state.runtimePlanError = value },
    get runtimePlanFileRevision() { return state.runtimePlanFileRevision },
    set runtimePlanFileRevision(value: number | undefined) { state.runtimePlanFileRevision = value },
    get metadataSave() { return state.metadataSave },
    set metadataSave(value: Readonly<{intent: symbol; batchId: string}> | undefined) { state.metadataSave = value },
  }
}

export type DesignSessionCommandGateAccess = ReturnType<typeof createDesignSessionCommandGateAccess>