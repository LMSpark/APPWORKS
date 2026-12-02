import type { DataSpaceDesignApi } from '@/platform-adapters/api'
import type * as SparkData from '@spark-appworks/spark-data'
import type { ScenarioViewConfig, ProjectBlueprintTreeData, ProjectWorkspace, ScenarioDefinitionResource } from '@spark-appworks/spark-project-model'
import type { LowcodeDataSpaceAssembly } from '../lowcode-data-space-assembler'
import type { PublishRuntimeDataSetPlanInput } from '../runtime-data-set-plan-file'
import type { ModelCreateSources } from '../model-source/model/lowcode-data-space-model-create-session'
import type { LowcodeDataSpaceQueryPreview } from './preview/lowcode-data-space-query-preview'
import type { ArrayDefinitionChange } from '../model-source/array/lowcode-data-space-array-session'
import type { SourceContractChange } from '../model-source/source/lowcode-data-space-model-source-edit-session'

export type RuntimeDataSetPlanStatus = Exclude<SparkData.DataViewSourceWriteAttemptStatus['state'], 'confirmed' | 'not-applied'>
  | 'pending' | 'deferred' | 'retry'

export type DesignSessionFormalModel = Awaited<ReturnType<DataSpaceDesignApi['readModel']>>
export type PageDataSpaceViewState = Readonly<{
  scenarioId: string
  text: string
  config: Readonly<Record<string, unknown>>
  persisted: boolean
  dirty: boolean
  revision: number
  saveStatus: 'idle' | 'pending' | 'unknown'
  submittedText: string | null
}>
export type PageDataSpaceViewModelInput = Readonly<{ scenarioId: string; modelId: string; modelName: string }>
export type PageDataSpaceViewSelection = Readonly<{
  scenarioId: string
  tableName: string
  modelId: string
  modelName: string
  viewId: string
}>

export type ViewDesignAssembleInput = Readonly<{
  scenarioId: string
  config: ScenarioViewConfig
  /** 当前设计会话的正式元数据DataSet；仅设计预览/装配读取复用此查询owner。 */
  metadataDataSet?: SparkData.DataSet
  fileExecutors?: Readonly<Record<string, Parameters<SparkData.DataView['bindQueryExecutor']>[0]>>
  projectionBindings?: Readonly<Record<string,(view:SparkData.DataView)=>SparkData.BindReadonlyCommandQueryOptions>>
  modelScope?: string
}>

export type ViewDesignOptions = Readonly<{
  workspace: ProjectWorkspace
  /** 已注册并提供 executor 的 file resource；新绑定校验/预览与正式运行共用同一适配器。 */
  fileResourceExecutors?: Readonly<Record<string, Parameters<SparkData.DataView['bindQueryExecutor']>[0]>>
  readModel(input: PageDataSpaceViewModelInput, metadata: SparkData.DataSet): Promise<DesignSessionFormalModel>
  /**
   * 装配不可变运行配置；文件身份、版本与保存仍由设计owner核定。
   * scenarioId 必须与 config 一致；fileExecutors 与 projectionBindings 分别承接文件及只读投影；modelScope 可选表键。
   * @returns 独立SparkData.DataSet与转换诊断；调用者负责拒绝不完整预览并释放实例。
   */
  assemble(input: ViewDesignAssembleInput): Promise<LowcodeDataSpaceAssembly>
  loadMetadata?(targetId: string, bindings?: Pick<ViewDesignAssembleInput,'fileExecutors'|'projectionBindings'>): Promise<SparkData.DataSet>
  readLegacyLayout?(targetId: string): Promise<string | null>
  /** 正式保存确认后生成并回读独立 Runtime Dataset Plan。 */
  publishRuntimeDataSetPlan?(input: PublishRuntimeDataSetPlanInput): Promise<void>
  /** 当前应用绑定的正式来源查询及精确预览能力，供原生新增模型使用。 */
  modelSources?: ModelCreateSources
  assertScope(): void
}>

export type SessionSelection = Omit<PageDataSpaceViewSelection, 'scenarioId'>
/** 选定模型下的命名视图；数据库使用正式模型身份，文件使用原生表键与资源身份，二者不可混用。 */
export type NativeViewSelection = SessionSelection | Readonly<{tableName: string; viewId: string; fileResourceId: string}>
export type SessionAdopt = Readonly<{
  expectedRevision: number
  previewText: string | null
  /** 仅在远端核对成功后允许取消的文件定义视图；未列出的脏视图保持并阻止接纳。 */
  discardViews?: ReadonlyArray<Pick<SparkData.DataView, 'tableName' | 'viewId'>>
}>
/** 当前会话的加载阶段；省略时完成目标定义装配后交付。 */
export type SessionLoadOptions = Readonly<{
  /** 先交付元数据概览，目标定义由同一会话的loadDefinition按需装配。 */
  deferDefinition?: boolean
  /** 由页面唯一 PageRuntime 持有的正式导航 DataView 投影；工具目录查询时惰性调用。 */
  blueprintTreeProjection?: () => ProjectBlueprintTreeData | Promise<ProjectBlueprintTreeData>
}>

/** 当前定义操作实际依赖的读取范围和预览快照。 */
export type DefinitionReadOptions = Readonly<{
  /** 布局或模型预览允许目标空间尚无运行投影。 */
  allowMissingDefinition?: boolean
  /** 读取已保存初值的正式模型预览ID。 */
  previewModelId?: string
  /** 由字段工作区提供的本次快照校验。 */
  fieldPreviewGuard?: () => void
  /** The sole pending create consumed by a named-view draft preview. */
  newViewDraft?: Readonly<{id: string; signature: string}>
  /** The preview's selected resource identity, checked against the complete owner/model query results. */
  previewIdentity?: NativeViewSelection
  /** 命令需要完整读取的元表；不为布局保存扩大到字段/关系。 */
  metadataNames?: readonly string[]
}>
/** 精确解除当前场景文件中的数据库或文件模型绑定；不删除来源资源的内容。 */
export type SessionBindingRemoval = Readonly<Pick<SessionSelection, 'tableName'> & (Pick<SessionSelection, 'modelId' | 'modelName'> | {
  /** 文件资源的正式标识；与数据库modelId/modelName互斥，由当前查询配置核定。 */
  resourceId: string
}) & {
  /** 预览确认时的完整文件原文；与当前草稿不同则拒绝解除。 */
  expectedText: string
}>
export type DesignSessionConstruction = Readonly<{
  targetId: string
  metadataDataSet: SparkData.DataSet
  design: LowcodeDataSpaceViewDesignHost
  options: ViewDesignOptions
  definitionResource: ScenarioDefinitionResource
  blueprintTreeProjection?: SessionLoadOptions['blueprintTreeProjection']
}>
export type PrepareModelConfigurationChangeInput = Readonly<{
  modelId: string
  before: string
  after: string
  arrayChange?: ArrayDefinitionChange
  sourceChange?: SourceContractChange
}>

export type LowcodeDataSpaceViewDesignHost = Readonly<{
  openPreview(
    input: NativeViewSelection & {scenarioId: string},
    options?: Readonly<{
      assertCurrent?: () => void
      configOverride?: ScenarioViewConfig
      subscribe?: (listener: () => void) => () => void
      blueprintTreeProjection?: SessionLoadOptions['blueprintTreeProjection']
    }>,
  ): Promise<LowcodeDataSpaceQueryPreview>
  openModelPreview(
    input: PageDataSpaceViewModelInput,
    assertCurrent?: () => void,
    subscribe?: (listener: () => void) => () => void,
  ): Promise<LowcodeDataSpaceQueryPreview>
}>