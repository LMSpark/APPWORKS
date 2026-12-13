/**
 * @module lowcode/data-space/view-design/session/design-session-command-gate-access
 * 职责：从当前会话取得命令需要的状态与引用。
 * 边界：读取实时状态，不复制编辑会话。
 * AI用途：判断命令是否可继续时取当前文件与编辑句柄。
 */
import type { InputParameterEditHost } from '../../input-parameters/input-parameter-session'
import type { SourceInputHandle } from '../../model-source/source/source-input-session'
import type { ModelEditSession } from '../../model-source/model/model-edit-session'
import type { ArrayEditHandle } from '../../model-source/array/array-session'
import type { ModelRenameHandle } from '../../model-source/rename/model-rename-session'
import type { FieldEditSession } from '../../model-source/field/field-edit-session'
import type { FieldCreateHandle } from '../../model-source/field/field-create-session'
import type { FieldRemoveHandle } from '../../model-source/removal/field-remove-session'
import type { ModelSourceEditHandle } from '../../model-source/source/model-source-edit-session'
import type { LowcodeDataSpaceModelDependencies } from '../../model-source/model/model-dependencies'
import type { DesignSessionFormalModel, SessionLoadOptions } from '../view-design-types'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import type { LowcodeDataSpaceMetadata } from '../../metadata'
import type { LowcodeDataSpaceViewMetadata } from '../view-metadata'
import type { LowcodeDataSpaceRelationMetadata } from '../relation-metadata'
import type { LowcodeDataSpaceCascadeMetadata } from '../cascade-metadata'
import type { DataColumn, DataSet } from '@spark-appworks/spark-data'
/** 命令执行时读取的会话存活状态、定义文件和当前编辑数据。 */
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

/** 供命令复用的元数据、视图元数据与会话服务引用。 */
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

/** 在命令执行时读取当前状态和编辑引用的访问入口。 */
export type DesignSessionCommandGateAccess = ReturnType<typeof createDesignSessionCommandGateAccess>