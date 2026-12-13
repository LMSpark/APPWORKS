/**
 * @module lowcode/data-space/view-design/session/design-session-command-gate
 * 职责：声明设计操作共用的状态来源和校验动作。
 * 边界：命令前提不能代替原视图的字段权限与提交回执。
 * AI用途：新增命令前核对所属空间、未确认提交与预览范围。
 */
import type { ScenarioViewConfig } from '@spark-appworks/spark-project-model'
import type { DesignSessionCommandGate } from '../../model-source/data-space-definition-save'
import type { SourceInputHandle } from '../../model-source/source/source-input-session'
import type { ModelEditSession } from '../../model-source/model/model-edit-session'
import type { FieldEditSession } from '../../model-source/field/field-edit-session'
import type {
  DesignSessionFormalModel,
  DefinitionReadOptions,
  NativeViewSelection,
  PageDataSpaceViewModelInput,
  PageDataSpaceViewState,
  SessionAdopt,
  SessionLoadOptions,
  ViewDesignOptions,
} from '../view-design-types'
import type { LowcodeDataSpaceViewDesignHost } from '../view-design-types'
import type { ScenarioDefinitionResource } from '@spark-appworks/spark-project-model'
import type { DataColumn, DataSet, DataView } from '@spark-appworks/spark-data'
import type { InputParameterEditHost } from '../../input-parameters/input-parameter-session'
import type { DesignSessionCommandGateAccess } from './design-session-command-gate-access'

export type { DesignSessionCommandGateAccess } from './design-session-command-gate-access'

/** 命令所属的元数据实例、目标空间和设计选项。 */
export type DesignSessionCommandGateSource = Readonly<{
  metadataDataSet: DataSet
  targetId: string
  options: ViewDesignOptions
  definitionResource: ScenarioDefinitionResource
  design: LowcodeDataSpaceViewDesignHost
  viewState: PageDataSpaceViewState | null
  access: DesignSessionCommandGateAccess
  actions: DesignSessionCommandGateActions
}>

/** 在读取或提交前按当前操作执行的会话校验与协作动作。 */
export type DesignSessionCommandGateActions = Readonly<{
  assertOwner(): void
  assertLive(): void
  assertInputParameterContext(): void
  assertMetadataClean(): void
  assertProjectionClean(): void
  assertModelFieldDrafts(modelId: string, viewId: string): void
  assertPreviewMetadataIdentity(input: NativeViewSelection): void
  readModel(input: PageDataSpaceViewModelInput): Promise<DesignSessionFormalModel>
  readModelColumns(tableName: string): Promise<readonly DataColumn[]>
  readFunctionDefinition(): DataSet | ScenarioViewConfig | null
  previewRemoteViews(): Promise<string | null>
  hasMetadataSaveToVerify(intent: symbol): boolean
  hasPendingRuntimePlanMetadata(): boolean
  hasPendingSourceInputs(): boolean
  hasPendingFieldEdits(): boolean
  hasPendingModelEdits(): boolean
  hasPendingModelRemovals(): boolean
  hasPendingModelCreate(): boolean
  hasPendingModelSourceEdits(): boolean
  advanceRuntimeDataSetPlan(): Promise<void>
  persistRuntimeDataSetPlan(revision: number): Promise<boolean>
  relationDefinitionSnapshot(): string
  getFieldEdit(fieldId: string, viewId?: 'default' | 'modelFields'): FieldEditSession
  getModelEdit(modelId: string): ModelEditSession
  getModelSourceInputs(modelId: string): SourceInputHandle[]
  validateModelViewConfiguration(model: DesignSessionFormalModel, configuration?: ScenarioViewConfig, validateViews?: boolean): Promise<() => void>
  validateSourceConfiguration(): Promise<() => void>
  refresh(options?: SessionLoadOptions): Promise<void>
  adoptViews(input: SessionAdopt): Promise<PageDataSpaceViewState | null>
  adoptDefinitionViews(input: SessionAdopt, refreshGraph: boolean): Promise<PageDataSpaceViewState | null>
  captureModelFieldPreview(modelId: string): {assertCurrent(): void; apply(view: DataView): void} | undefined
  captureNewViewPreviewDraft(input: NativeViewSelection): {id: string; signature: string; config: ScenarioViewConfig} | undefined
  definitionReadGuard(options?: DefinitionReadOptions): () => void
  subscribePreviewGuard(assertCurrent: () => void, listener: () => void): () => void
  ensureDefaultFieldCatalogForPreview(): Promise<void>
}>

/** 组装设计会话 commandGate；由会话在每次调用时提供当前 access/actions。 */
export function createDesignSessionCommandGate(source: DesignSessionCommandGateSource): DesignSessionCommandGate {
  const {metadataDataSet, targetId, options, definitionResource, design, viewState, access, actions} = source
  const publishRuntimeDataSetPlan = options.publishRuntimeDataSetPlan
  return {
    get metadataDataSet() { return metadataDataSet },
    get targetId() { return targetId },
    get disposed() { return access.disposed },
    get file() { return access.file },
    get generation() { return access.generation },
    get definition() { return access.definition },
    get definitionError() { return access.definitionError },
    set definitionError(value: Error | null) { access.definitionError = value },
    get diagnostics() { return access.diagnostics },
    set diagnostics(value: readonly string[]) { access.diagnostics = value },
    get relationDefinitionKey() { return access.relationDefinitionKey },
    set relationDefinitionKey(value: string | null) { access.relationDefinitionKey = value },
    get relationDefinitionReadVersion() { return access.relationDefinitionReadVersion },
    set relationDefinitionReadVersion(value: number) { access.relationDefinitionReadVersion = value },
    get metadata() { return access.metadata },
    get viewMetadata() { return access.viewMetadata },
    get relationMetadata() { return access.relationMetadata },
    get cascadeMetadata() { return access.cascadeMetadata },
    get inputParameterBaseline() { return access.inputParameterBaseline },
    get inputParameterHost() { return access.inputParameterHost },
    set inputParameterHost(value: InputParameterEditHost | null) { access.inputParameterHost = value },
    get sourceInputs() { return access.sourceInputs },
    get modelEdits() { return access.modelEdits },
    get arrayEdits() { return access.arrayEdits },
    get modelRenames() { return access.modelRenames },
    get fieldEdits() { return access.fieldEdits },
    get fieldCreates() { return access.fieldCreates },
    get fieldRemovals() { return access.fieldRemovals },
    get modelSources() { return access.modelSources },
    get sourceRemovalDependencies() { return access.sourceRemovalDependencies },
    get fieldOutputDependencies() { return access.fieldOutputDependencies },
    get modelFieldReads() { return access.modelFieldReads },
    get previewInvalidationListeners() { return access.previewInvalidationListeners },
    get blueprintTreeProjection() { return access.blueprintTreeProjection },
    get runtimePlanRequested() { return access.runtimePlanRequested },
    get runtimePlanConfirmed() { return access.runtimePlanConfirmed },
    set runtimePlanConfirmed(value: number) { access.runtimePlanConfirmed = value },
    get runtimePlanPending() { return access.runtimePlanPending },
    set runtimePlanPending(value: boolean) { access.runtimePlanPending = value },
    get runtimePlanError() { return access.runtimePlanError },
    set runtimePlanError(value: string | undefined) { access.runtimePlanError = value },
    get runtimePlanFileRevision() { return access.runtimePlanFileRevision },
    set runtimePlanFileRevision(value: number | undefined) { access.runtimePlanFileRevision = value },
    get metadataSave() { return access.metadataSave },
    set metadataSave(value: Readonly<{intent: symbol; batchId: string}> | undefined) { access.metadataSave = value },
    get options() { return {workspace: options.workspace, ...(publishRuntimeDataSetPlan ? {publishRuntimeDataSetPlan} : {})} },
    get definitionResource() { return definitionResource },
    get design() { return design },
    get viewState() { return viewState },
    assertOwner: () => actions.assertOwner(),
    assertLive: () => actions.assertLive(),
    assertInputParameterContext: () => actions.assertInputParameterContext(),
    assertMetadataClean: () => actions.assertMetadataClean(),
    assertProjectionClean: () => actions.assertProjectionClean(),
    assertModelFieldDrafts: (modelId: string, viewId: string) => actions.assertModelFieldDrafts(modelId, viewId),
    assertPreviewMetadataIdentity: (input: NativeViewSelection) => actions.assertPreviewMetadataIdentity(input),
    readModel: (input: PageDataSpaceViewModelInput) => actions.readModel(input),
    readModelColumns: (tableName: string) => actions.readModelColumns(tableName),
    readFunctionDefinition: () => actions.readFunctionDefinition(),
    previewRemoteViews: () => actions.previewRemoteViews(),
    hasMetadataSaveToVerify: (intent: symbol) => actions.hasMetadataSaveToVerify(intent),
    hasPendingRuntimePlanMetadata: () => actions.hasPendingRuntimePlanMetadata(),
    hasPendingSourceInputs: () => actions.hasPendingSourceInputs(),
    hasPendingFieldEdits: () => actions.hasPendingFieldEdits(),
    hasPendingModelEdits: () => actions.hasPendingModelEdits(),
    hasPendingModelRemovals: () => actions.hasPendingModelRemovals(),
    hasPendingModelCreate: () => actions.hasPendingModelCreate(),
    hasPendingModelSourceEdits: () => actions.hasPendingModelSourceEdits(),
    advanceRuntimeDataSetPlan: () => actions.advanceRuntimeDataSetPlan(),
    persistRuntimeDataSetPlan: (revision: number) => actions.persistRuntimeDataSetPlan(revision),
    relationDefinitionSnapshot: () => actions.relationDefinitionSnapshot(),
    getFieldEdit: (fieldId: string, viewId?: 'default' | 'modelFields') => actions.getFieldEdit(fieldId, viewId),
    getModelEdit: (modelId: string) => actions.getModelEdit(modelId),
    getModelSourceInputs: (modelId: string) => actions.getModelSourceInputs(modelId),
    validateModelViewConfiguration: (model: DesignSessionFormalModel, configuration?: ScenarioViewConfig, validateViews?: boolean) => actions.validateModelViewConfiguration(model, configuration, validateViews),
    validateSourceConfiguration: () => actions.validateSourceConfiguration(),
    refresh: (loadOptions?: SessionLoadOptions) => actions.refresh(loadOptions),
    adoptViews: (input: SessionAdopt) => actions.adoptViews(input),
    adoptDefinitionViews: (input: SessionAdopt, refreshGraph: boolean) => actions.adoptDefinitionViews(input, refreshGraph),
    captureModelFieldPreview: (modelId: string) => actions.captureModelFieldPreview(modelId),
    captureNewViewPreviewDraft: (input: NativeViewSelection) => actions.captureNewViewPreviewDraft(input),
    definitionReadGuard: (readOptions?: DefinitionReadOptions) => actions.definitionReadGuard(readOptions),
    subscribePreviewGuard: (assertCurrent: () => void, listener: () => void) => actions.subscribePreviewGuard(assertCurrent, listener),
    ensureDefaultFieldCatalogForPreview: () => actions.ensureDefaultFieldCatalogForPreview(),
  }
}