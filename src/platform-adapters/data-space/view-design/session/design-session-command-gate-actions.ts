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
  /** 核对当前对象仍由发起操作的实例持有。 */
  assertOwner(): void
  /** 操作前确认原实例尚未释放或失效。 */
  assertLive(): void
  /** 核对输入参数仍属于当前模型。 */
  assertInputParameterContext(): void
  /** 继续设计操作前检查尚未处理的元数据变更。 */
  assertMetadataClean(): void
  /** 检查是否存在未处理的投影修改。 */
  assertProjectionClean(): void
  /** 核验目标模型字段草稿的处理条件。 */
  assertModelFieldDrafts(modelId: string, viewId: string): void
  /** 核对预览所依赖的元数据身份。 */
  assertPreviewMetadataIdentity(input: NativeViewSelection): void
  /** 按正式标识定位当前模型记录。 */
  readModel(input: PageDataSpaceViewModelInput): Promise<DesignSessionFormalModel>
  /** 读取指定模型的列声明。 */
  readModelColumns(tableName: string): Promise<readonly DataColumn[]>
  /** 取得当前模型关联的函数定义。 */
  readFunctionDefinition(): DataSet | ScenarioViewConfig | null
  /** 先读取远端配置供比较，保留本地编辑。 */
  previewRemoteViews(): Promise<string | null>
  /** 检查是否存在需要核验的原元数据提交。 */
  hasMetadataSaveToVerify(intent: symbol): boolean
  /** 检查运行方案依赖的元数据是否仍待处理。 */
  hasPendingRuntimePlanMetadata(): boolean
  /** 检查来源输入是否仍有未确认变更。 */
  hasPendingSourceInputs(): boolean
  /** 检查字段编辑是否尚未结束。 */
  hasPendingFieldEdits(): boolean
  /** 检查模型是否仍有待处理的修改。 */
  hasPendingModelEdits(): boolean
  /** 检查是否仍有模型删除等待处理。 */
  hasPendingModelRemovals(): boolean
  /** 检查是否仍有模型创建等待确认。 */
  hasPendingModelCreate(): boolean
  /** 检查是否仍有模型来源编辑尚未确认。 */
  hasPendingModelSourceEdits(): boolean
  /** 按元数据确认进度推进运行方案处理。 */
  advanceRuntimeDataSetPlan(): Promise<void>
  /** 保存按当前定义生成的运行时数据集方案。 */
  persistRuntimeDataSetPlan(revision: number): Promise<boolean>
  /** 保留本次关系声明供后续比对。 */
  relationDefinitionSnapshot(): string
  /** 按字段标识取得当前编辑会话。 */
  getFieldEdit(fieldId: string, viewId?: 'default' | 'modelFields'): FieldEditSession
  /** 定位目标模型尚未结束的编辑。 */
  getModelEdit(modelId: string): ModelEditSession
  /** 读取目标模型声明的数据源参数。 */
  getModelSourceInputs(modelId: string): SourceInputHandle[]
  /** 检查模型与视图引用是否匹配。 */
  validateModelViewConfiguration(model: DesignSessionFormalModel, configuration?: ScenarioViewConfig, validateViews?: boolean): Promise<() => void>
  /** 检查数据来源配置是否足以装配。 */
  validateSourceConfiguration(): Promise<() => void>
  /** 按当前选择刷新设计数据。 */
  refresh(options?: SessionLoadOptions): Promise<void>
  /** 核对修订后采纳读取的视图配置。 */
  adoptViews(input: SessionAdopt): Promise<PageDataSpaceViewState | null>
  /** 采用场景定义中声明的命名视图。 */
  adoptDefinitionViews(input: SessionAdopt, refreshGraph: boolean): Promise<PageDataSpaceViewState | null>
  /** 保留本次模型字段预览的目标和输入。 */
  captureModelFieldPreview(modelId: string): {assertCurrent(): void; apply(view: DataView): void} | undefined
  /** 新建视图预览前捕获当前草稿。 */
  captureNewViewPreviewDraft(input: NativeViewSelection): {id: string; signature: string; config: ScenarioViewConfig} | undefined
  /** 在读取结果生效前核对定义版本。 */
  definitionReadGuard(options?: DefinitionReadOptions): () => void
  /** 订阅预览失效通知。 */
  subscribePreviewGuard(assertCurrent: () => void, listener: () => void): () => void
  /** 准备预览所需的默认字段目录。 */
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