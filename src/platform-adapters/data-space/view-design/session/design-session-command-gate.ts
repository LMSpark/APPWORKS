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
  /** 承载设计元数据的空间，独立于被设计的目标空间。 */
  metadataDataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 本次设计操作使用的工作区与装配选项。 */
  options: ViewDesignOptions
  /** 定位共享场景定义的文件资源。 */
  definitionResource: ScenarioDefinitionResource
  /** 承接当前会话设计与预览能力的宿主。 */
  design: LowcodeDataSpaceViewDesignHost
  /** 当前选定视图的字段与配置状态。 */
  viewState: PageDataSpaceViewState | null
  /** 集中核对设计命令所需的读取和编辑条件。 */
  access: DesignSessionCommandGateAccess
  /** 本次设计可调度的操作集合。 */
  actions: DesignSessionCommandGateActions
}>

/** 在读取或提交前按当前操作执行的会话校验与协作动作。 */
export type DesignSessionCommandGateActions = Readonly<{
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