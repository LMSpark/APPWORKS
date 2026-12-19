/**
 * @module lowcode/data-space/view-design/view-design-types
 * 职责：声明设计宿主、视图选择、装配与接纳输入。
 * 边界：表键、模型键、文件资源键和场景键各自独立。
 * AI用途：传递设计选择时明确命名视图及所属模型或文件资源。
 */
import type { DataSpaceDesignApi } from '@/platform-adapters/api'
import type * as SparkData from '@spark-appworks/spark-data'
import type { ScenarioViewConfig, ProjectBlueprintTreeData, ProjectWorkspace, ScenarioDefinitionResource } from '@spark-appworks/spark-project-model'
import type { LowcodeDataSpaceAssembly } from '../assembler'
import type { PublishRuntimeDataSetPlanInput } from '../runtime-data-set-plan-file'
import type { ModelCreateSources } from '../model-source/model/model-create-session'
import type { LowcodeDataSpaceQueryPreview } from './preview/query-preview'
import type { ArrayDefinitionChange } from '../model-source/array/array-session'
import type { SourceContractChange } from '../model-source/source/model-source-edit-session'

/** 运行计划文件写入尚需跟踪的阶段，包括待处理、延后与重试。 */
export type RuntimeDataSetPlanStatus = Exclude<SparkData.DataViewSourceWriteAttemptStatus['state'], 'confirmed' | 'not-applied'>
  | 'pending' | 'deferred' | 'retry'

/** 由正式模型读取接口返回的完整设计描述。 */
export type DesignSessionFormalModel = Awaited<ReturnType<DataSpaceDesignApi['readModel']>>
/** 场景定义的文本、配置、修订与保存状态，保留原次提交文本。 */
export type PageDataSpaceViewState = Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 场景文件当前正文。 */
  text: string
  /** 用于装配本次场景视图的配置声明。 */
  config: Readonly<Record<string, unknown>>
  /** 标记场景文件是否已有保存基线。 */
  persisted: boolean
  /** 当前内容是否偏离已确认版本。 */
  dirty: boolean
  /** 识别同一文件不同编辑轮次的修订号。 */
  revision: number
  /** 区分文件正在保存或结果仍待核验。 */
  saveStatus: 'idle' | 'pending' | 'unknown'
  /** 本轮实际提交的文件内容。 */
  submittedText: string | null
}>
/** 按场景、模型键和注册名定位正式模型。 */
export type PageDataSpaceViewModelInput = Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string;
  /** 定位正式模型，独立于显示名和场景内表键。 */
  modelId: string;
  /** 绑定正式模型时采用的模型名，独立于展示标题。 */
  modelName: string
}>
/** 在指定场景内同时标明表键、正式模型和命名视图。 */
export type PageDataSpaceViewSelection = Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 按所属空间定位数据表的名称。 */
  tableName: string
  /** 定位正式模型，独立于显示名和场景内表键。 */
  modelId: string
  /** 绑定正式模型时采用的模型名，独立于展示标题。 */
  modelName: string
  /** 在目标表内精确定位命名视图。 */
  viewId: string
}>

/** 以场景配置、原元数据及可选执行器约束本次装配。 */
export type ViewDesignAssembleInput = Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 用于装配本次场景视图的配置声明。 */
  config: ScenarioViewConfig
  /** 当前设计会话的正式元数据DataSet；仅设计预览/装配读取复用此查询owner。 */
  metadataDataSet?: SparkData.DataSet
  /** 按文件资源绑定的读写执行器。 */
  fileExecutors?: Readonly<Record<string, Parameters<SparkData.DataView['bindQueryExecutor']>[0]>>
  /** 保留模型字段与视图投影之间的对应关系。 */
  projectionBindings?: Readonly<Record<string,(view:SparkData.DataView)=>SparkData.BindReadonlyCommandQueryOptions>>
  /** 限定当前模型可用的读取与设计范围。 */
  modelScope?: string
}>

/** 项目工作区为设计和预览注入的模型读取、装配与资源能力。 */
export type ViewDesignOptions = Readonly<{
  /** 当前设计所依附的项目工作区。 */
  workspace: ProjectWorkspace
  /** 已注册并提供 executor 的 file resource；新绑定校验/预览与正式运行共用同一适配器。 */
  fileResourceExecutors?: Readonly<Record<string, Parameters<SparkData.DataView['bindQueryExecutor']>[0]>>
  /** 按正式标识定位当前模型记录。 */
  readModel(input: PageDataSpaceViewModelInput, metadata: SparkData.DataSet): Promise<DesignSessionFormalModel>
  /**
   * 装配不可变运行配置；文件身份、版本与保存仍由设计owner核定。
   * scenarioId 必须与 config 一致；fileExecutors 与 projectionBindings 分别承接文件及只读投影；modelScope 可选表键。
   * @returns 独立SparkData.DataSet与转换诊断；调用者负责拒绝不完整预览并释放实例。
   */
  assemble(input: ViewDesignAssembleInput): Promise<LowcodeDataSpaceAssembly>
  /** 读取目标空间的正式定义记录。 */
  loadMetadata?(targetId: string, bindings?: Pick<ViewDesignAssembleInput,'fileExecutors'|'projectionBindings'>): Promise<SparkData.DataSet>
  /** 读取旧布局用于兼容既有视图。 */
  readLegacyLayout?(targetId: string): Promise<string | null>
  /** 正式保存确认后生成并回读独立 Runtime Dataset Plan。 */
  publishRuntimeDataSetPlan?(input: PublishRuntimeDataSetPlanInput): Promise<void>
  /** 当前应用绑定的正式来源查询及精确预览能力，供原生新增模型使用。 */
  modelSources?: ModelCreateSources
  /** 核对调用仍属于原执行域。 */
  assertScope(): void
}>

/** 当前空间内的表键、命名视图和正式模型身份。 */
export type SessionSelection = Omit<PageDataSpaceViewSelection, 'scenarioId'>
/** 选定模型下的命名视图；数据库使用正式模型身份，文件使用原生表键与资源身份，二者不可混用。 */
export type NativeViewSelection = SessionSelection | Readonly<{tableName: string; viewId: string; fileResourceId: string}>
/** 用预期修订和预览文本核对本次可接纳的定义。 */
export type SessionAdopt = Readonly<{
  /** 采纳远端内容前需保持一致的本地修订。 */
  expectedRevision: number
  /** 已核对并准备采纳的远端正文。 */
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
/** 将目标空间、元数据实例、定义资源和设计宿主绑定到一次会话。 */
export type DesignSessionConstruction = Readonly<{
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 承载设计元数据的空间，独立于被设计的目标空间。 */
  metadataDataSet: SparkData.DataSet
  /** 承接当前会话设计与预览能力的宿主。 */
  design: LowcodeDataSpaceViewDesignHost
  /** 本次设计操作使用的工作区与装配选项。 */
  options: ViewDesignOptions
  /** 定位共享场景定义的文件资源。 */
  definitionResource: ScenarioDefinitionResource
  /** 供设计器选择节点的蓝图树投影。 */
  blueprintTreeProjection?: SessionLoadOptions['blueprintTreeProjection']
}>
/** 指定目标模型和变更前后名称，准备受影响的配置调整。 */
export type PrepareModelConfigurationChangeInput = Readonly<{
  /** 定位正式模型，独立于显示名和场景内表键。 */
  modelId: string
  /** 本次改写前用于校验的值。 */
  before: string
  /** 应用本次改写后预期的值。 */
  after: string
  /** 本轮数组配置修改的明细。 */
  arrayChange?: ArrayDefinitionChange
  /** 模型来源变化及其影响。 */
  sourceChange?: SourceContractChange
}>

/** 提供命名视图与模型两种独立预览入口。 */
export type LowcodeDataSpaceViewDesignHost = Readonly<{
  /** 按当前视图声明打开预览。 */
  openPreview(
    input: NativeViewSelection & {scenarioId: string},
    options?: Readonly<{
      assertCurrent?: () => void
      configOverride?: ScenarioViewConfig
      subscribe?: (listener: () => void) => () => void
      blueprintTreeProjection?: SessionLoadOptions['blueprintTreeProjection']
    }>,
  ): Promise<LowcodeDataSpaceQueryPreview>
  /** 按指定模型打开独立预览。 */
  openModelPreview(
    input: PageDataSpaceViewModelInput,
    assertCurrent?: () => void,
    subscribe?: (listener: () => void) => () => void,
  ): Promise<LowcodeDataSpaceQueryPreview>
}>