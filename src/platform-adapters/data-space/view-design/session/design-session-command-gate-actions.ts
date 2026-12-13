/**
 * @module lowcode/data-space/view-design/session/design-session-command-gate-actions
 * 职责：组合设计命令所需的上下文和草稿检查。
 * 边界：每项操作只核查其依赖，不推导业务写入权限。
 * AI用途：按命令选择元数据、字段草稿和预览身份检查。
 */
import type { DesignSessionCommandGateActions } from './design-session-command-gate'
import type {
  DefinitionReadOptions,
  DesignSessionFormalModel,
  NativeViewSelection,
  PageDataSpaceViewModelInput,
  PageDataSpaceViewState,
  SessionAdopt,
  SessionLoadOptions,
} from '../view-design-types'
import type { ScenarioViewConfig } from '@spark-appworks/spark-project-model'
import type { DataColumn, DataSet, DataView } from '@spark-appworks/spark-data'
import type { FieldEditSession } from '../../model-source/field/field-edit-session'
import type { ModelEditSession } from '../../model-source/model/model-edit-session'
import type { SourceInputHandle } from '../../model-source/source/source-input-session'

/** 提供域检查、草稿核验和预览身份校验的设计会话能力。 */
export type DesignSessionCommandGateActionsHost = Readonly<{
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

export function createDesignSessionCommandGateActions(host: DesignSessionCommandGateActionsHost): DesignSessionCommandGateActions {
  return {
    assertOwner: () => host.assertOwner(),
    assertLive: () => host.assertLive(),
    assertInputParameterContext: () => host.assertInputParameterContext(),
    assertMetadataClean: () => host.assertMetadataClean(),
    assertProjectionClean: () => host.assertProjectionClean(),
    assertModelFieldDrafts: (modelId, viewId) => host.assertModelFieldDrafts(modelId, viewId),
    assertPreviewMetadataIdentity: input => host.assertPreviewMetadataIdentity(input),
    readModel: input => host.readModel(input),
    readModelColumns: tableName => host.readModelColumns(tableName),
    readFunctionDefinition: () => host.readFunctionDefinition(),
    previewRemoteViews: () => host.previewRemoteViews(),
    hasMetadataSaveToVerify: intent => host.hasMetadataSaveToVerify(intent),
    hasPendingRuntimePlanMetadata: () => host.hasPendingRuntimePlanMetadata(),
    hasPendingSourceInputs: () => host.hasPendingSourceInputs(),
    hasPendingFieldEdits: () => host.hasPendingFieldEdits(),
    hasPendingModelEdits: () => host.hasPendingModelEdits(),
    hasPendingModelRemovals: () => host.hasPendingModelRemovals(),
    hasPendingModelCreate: () => host.hasPendingModelCreate(),
    hasPendingModelSourceEdits: () => host.hasPendingModelSourceEdits(),
    advanceRuntimeDataSetPlan: () => host.advanceRuntimeDataSetPlan(),
    persistRuntimeDataSetPlan: revision => host.persistRuntimeDataSetPlan(revision),
    relationDefinitionSnapshot: () => host.relationDefinitionSnapshot(),
    getFieldEdit: (fieldId, viewId) => host.getFieldEdit(fieldId, viewId),
    getModelEdit: modelId => host.getModelEdit(modelId),
    getModelSourceInputs: modelId => host.getModelSourceInputs(modelId),
    validateModelViewConfiguration: (model, configuration, validateViews) => host.validateModelViewConfiguration(model, configuration, validateViews),
    validateSourceConfiguration: () => host.validateSourceConfiguration(),
    refresh: options => host.refresh(options),
    adoptViews: input => host.adoptViews(input),
    adoptDefinitionViews: (input, refreshGraph) => host.adoptDefinitionViews(input, refreshGraph),
    captureModelFieldPreview: modelId => host.captureModelFieldPreview(modelId),
    captureNewViewPreviewDraft: input => host.captureNewViewPreviewDraft(input),
    definitionReadGuard: options => host.definitionReadGuard(options),
    subscribePreviewGuard: (assertCurrent, listener) => host.subscribePreviewGuard(assertCurrent, listener),
    ensureDefaultFieldCatalogForPreview: () => host.ensureDefaultFieldCatalogForPreview(),
  }
}