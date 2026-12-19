/**
 * @module lowcode/data-space/model-source/source/model-source-edit-session-types
 * 职责：定义来源改绑和字段同步的会话输入、状态与恢复选项。
 * 边界：类型描述会话状态，不构成提交凭据。
 * AI用途：编排来源变更时沿用预览、差异、原批回读与恢复所需的宿主合同。
 */
import type {DataRow, DataSet, DataView} from '@spark-appworks/spark-data'
import type {DataSpaceDesignApi} from '@/platform-adapters/api'
import type {ModelCreateSources} from '../model/model-create-session'
import type {LowcodeDataSpaceFieldMigration} from '../migration/field-migration'
import type {LowcodeDataSpaceModelMigration} from '../model/model-migration'
import type {DataSpaceDefinitionCaptureBatch} from '../data-space-definition-save'

/** 与新增模型共享的正式来源能力。 */
export type ModelSourceEditReader = NonNullable<ModelCreateSources>
/** 精确读取后的来源配置。 */
export type ModelSourceEditPrepared = Awaited<ReturnType<ModelSourceEditReader['prepare']>>
/** SQL操作目标的只读设计差异；输入不伪装为查询输出，不分配拟新增行正式ID。 */
export type SourceInputTargetChange=Readonly<{
  /** 本次被修改的正式模型ID，隔离后是已确认的新模型。 */
  modelId:string
  /** 精确来源中排除企业隔离键后的唯一业务主键。 */
  sourcePrimaryKey:string
  /** 本次预览的已保存模型与所属字段，只作不变基线。 */
  before:Readonly<{model:Readonly<DataRow>;fields:ReadonlyArray<Readonly<DataRow>>}>
  /** 拟保存模型和字段；id仅用于已有字段，新字段没有正式身份。 */
  after:Readonly<{model:Readonly<DataRow>;fields:ReadonlyArray<Readonly<{id?:string;sourceName:string;values:Readonly<DataRow>}>>}>
}>
/** 同一查询模型在来源变更前后的投影；只描述定义，不携带运行行。 */
export type SourceContractChange = Readonly<{
  /** 仅固定投影迁移及删除检查需要原合同；纯来源修复不要求旧来源先可装配。无数据字段时返回null。 */
  previous(): ReturnType<typeof DataSpaceDesignApi.projectModel> | null
  /** 来源变更候选模型，字段沿用正式ID，只包含预览中的合同变化。 */
  after: ReturnType<typeof DataSpaceDesignApi.projectModel>
}>
/** 数据库确认后接续原定义DataView的文件迁移，不另开文件写入通道。 */
export type SourceContractPlan = Readonly<{
  /** 用户确认时可见的命名视图字段差异。 */
  viewChanges: Array<{tableName: string; viewId: string; fieldId: string; before: string; after: string}>
  /** 应用与派发期间核对本地文件基线及其他定义操作。 */
  check(): void
  /** 数据库派发前核对远端文件基线。 */
  assertCurrent(): Promise<void>
  /** 数据库已确认后保存或核验文件；不会重放数据库写入。 */
  complete(reconcile: boolean): Promise<void>
}>
/** 来源替换的预览；正式记录仍归原DataView。 */
export type ModelSourceEditPreview = {
  /** 标记本次来源预览是否针对输入目标。 */
  inputTarget?:boolean
  /** 切换来源时是否清除原筛选。 */
  clearFilter?:boolean
  /** 同步保持已绑定来源；替换允许显式选择另一个来源。 */
  operation: 'replace' | 'synchronize'
  /** 同步已消失的字段或替换时明确选中的字段；保存前核验命令依赖。 */
  removals: Array<{id: string; name: string; type: string}>
  /** 来源已消失的普通字段可以显式选择移除，主键须同时校验候选合同。 */
  removalChoices: Array<{id: string; name: string; removed: boolean}>
  /** 新来源参数的明确取值；未配置时不得提交替换或同步。 */
  inputChoices: Array<{sourceName: string; value: string}>
  /** 当前已保存的空间参数目录；不可读时常量仍可编辑。 */
  inputParams: Array<{value: string; label: string}>
  /** 参数声明不可用的原因；不猜测引用。 */
  parameterWarning: string
  /** 已有字段的类型/主键差异；只有明确确认才进入原视图变更。 */
  contractChanges: Array<{id: string; name: string; before: string; after: string; accepted: boolean; patch: Record<string, unknown>}>
  /** 与本次来源合同一起确认、在数据库回读后提交的命名视图变化。 */
  viewChanges: SourceContractPlan['viewChanges']
  /** 保持不变的模型注册名。 */
  name: string
  /** 精确重读得到的来源。 */
  prepared: ModelSourceEditPrepared
  /** 逐字段兼容性结果，不包含运行行或权限凭据。 */
  differences: Array<{name: string; result: string}>
  /** 须先处理的迁移或诊断项。 */
  problems: string[]
  /** 原字段到同用途来源字段的显式选择；数据字段的合同差异另行确认。 */
  fieldChoices: Array<{id: string; name: string; outputName: string; sourceName: string; candidates: string[]}>
  /** 尚未绑定的数据字段，可显式引入为输出列。 */
  additions: Array<{sourceName: string; included: boolean}>
  /** 原始关系表达式与按本次字段映射生成的提交值；只在确认时写入。 */
  relationChanges: Array<{id: string; before: string; after: string}>
  /** 模型自身来源字段引用的原值和显式映射结果；输出名称不参与迁移。 */
  modelChanges: Array<{property: string; before: string; after: string}>
  /** 自身和依赖模型Filter、JoinFilter及外键的明确引用变更。 */
  expressionChanges: ReturnType<typeof LowcodeDataSpaceModelMigration.prepare>
  /** 本模型字段ValueFun中的明确来源引用变更；不修改输出名称。 */
  fieldExpressionChanges: ReturnType<typeof LowcodeDataSpaceFieldMigration.prepare>
}
/** 已有字段的正式键、待写差异和变更前快照。 */
export type ModelSourceEditFieldEdit = {
  /** 在本次元数据查询中定位目标记录的键。 */
  id: string;
  /** 按实际修改限定的字段补丁。 */
  patch: Record<string, unknown>;
  /** 保留操作开始时的状态供后续核验。 */
  snapshot: string
}
/** 新增来源字段的分配键、完整写入值和核验快照。 */
export type ModelSourceEditFieldAddition = {
  /** 在本次元数据查询中定位目标记录的键。 */
  id: string;
  /** 本次操作涉及的输入值集合。 */
  values: Record<string, unknown>;
  /** 保留操作开始时的状态供后续核验。 */
  snapshot: string
}

/** 区分来源预览、就绪、保存、未知和核验阶段。 */
export type ModelSourceEditStatus = 'idle' | 'previewing' | 'ready' | 'saving' | 'unknown' | 'readback' | 'unsubmitted' | 'different' | 'configuration'
/** 显式控制未应用结果的放弃及本地修改处理。 */
export type ModelSourceEditRecoveryOptions = Readonly<{
  /** 确认原写入未生效后结束该次尝试。 */
  abandonNotApplied?: boolean;
  /** 撤回本次未提交的本地修改。 */
  discardLocalChanges?: boolean
}>

export const SOURCE_KEYS = ['Type', 'MetaName', 'DbId', 'DbName'] as const

/** 约束来源编辑与操作目标、必填接口参数之间的交接。 */
export type ModelSourceEditLifecycle = Readonly<{
  /** SQL操作目标与必填API参数分别策划，复用本owner的提交、回读和未知批次。 */
  inputTarget?:Readonly<{
    requestType:'add'|'edit'|'delete'
    prepareContract(change:SourceInputTargetChange):Promise<SourceContractPlan>
    validateRemovals(ids:readonly string[],change:SourceInputTargetChange):Promise<()=>void>
  }>
  /** 宿主提供自身正式参数目录及校验；省略时继续使用数据空间参数合同。 */
  inputParameters?: Readonly<{
    read(): Array<{value: string; label: string}>
    validate(input: Readonly<{name: string; value: string}>): void
  }>
  /** 检查来源配置能否用于当前模型。 */
  validateConfiguration(): Promise<() => void>
  /** 核对新旧数据源切换时的兼容条件。 */
  validateTransition?(model: ModelSourceEditPrepared['model']): Promise<() => void>
  /** 确认变更前整理字段与关联约束。 */
  prepareContract?(change: SourceContractChange): Promise<SourceContractPlan>
  /** 检查待移除字段是否仍被引用。 */
  validateRemovals?(ids: readonly string[], contract?: SourceContractChange): Promise<() => void>
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent(): void
  /** 记录请求已实际发出，供后续区分未提交与结果未知。 */
  onDispatch(): void
  /** 标记本项编辑流程是否结束。 */
  completed(): void
}>

/** 跟踪预览代次、过滤重置选择、原始基线与预期结果。 */
export type ModelSourceEditFlow = {
  /** 切换来源时是否清除原筛选。 */
  clearFilter:boolean
  /** 区分当前编辑尝试所处的处理阶段。 */
  status: ModelSourceEditStatus
  /** 区分同一会话内不同轮次的操作。 */
  generation: number
  /** 准备本次来源或字段变更的预览。 */
  preview: ModelSourceEditPreview | null
  /** 捕获修改前的值，供比较后续变更与回读结果。 */
  baseline: string
  /** 用于核对保存后回读结果的预期内容。 */
  expected: string
  /** 为后续恢复保留的待确认修改。 */
  pendingSnapshot: string
  /** 按实际修改限定的字段补丁。 */
  patch: Record<string, unknown>
  /** 按正式回读核验后的内容快照。 */
  verifiedSnapshot: string
  /** 保留核验本次变更所需的目标与预期信息。 */
  verification: Array<{table: string; id: string; result: string}>
  /** 按原字段与目标字段组织的映射。 */
  mappings: Map<string, string>
  /** 标记该字段是否进入目标模型。 */
  included: Set<string>
  /** 本次需要移除的原始声明。 */
  removals: Set<string>
  /** 来源需要的输入参数集合。 */
  inputs: Map<string, string>
  /** 已经明确采纳的字段约束。 */
  acceptedContracts: Set<string>
  /** 本次来源调整涉及的字段与关系变更方案。 */
  contractPlan: SourceContractPlan | null
  /** 本次提交前捕获的定义变更，供回读核验。 */
  capture: DataSpaceDefinitionCaptureBatch | null
  /** 保留来源变更前的字段与关系原值。 */
  captureBaseline: Array<{target: DataSpaceDefinitionCaptureBatch['targets'][number]; signature: string}> | null
  /** 保存当前字段的编辑会话及待提交内容。 */
  fieldEdits: ModelSourceEditFieldEdit[]
  /** 本次需要同步的资源关系调整。 */
  relationEdits: ModelSourceEditFieldEdit[]
  /** 按目标模型跟踪尚未确认的编辑。 */
  modelEdits: ModelSourceEditFieldEdit[]
  /** 本次新引入的字段或声明。 */
  added: ModelSourceEditFieldAddition[]
  /** 本次明确移除的原有声明。 */
  removed: Array<{id: string; row: DataRow}>
}

/** 关联来源变更使用的模型、字段、关系及流程状态。 */
export type ModelSourceEditHost = {
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  readonly dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  readonly targetId: string
  /** 定位正式模型，独立于显示名和场景内表键。 */
  readonly modelId: string
  /** 本次装配可选择的模型来源。 */
  readonly sources: ModelSourceEditReader
  /** 跟踪本次编辑的有效期与释放状态。 */
  readonly lifecycle: ModelSourceEditLifecycle
  /** 装配新字段时采用的初始声明。 */
  readonly fieldTemplate: DataView
  /** 需要同步或复核的命名视图集合。 */
  views: DataView[]
  /** 用于定位模型声明并保留原查询的模型视图。 */
  models: DataView
  /** 本次设计引用的模型字段及其约束。 */
  fields: DataView
  /** 按已选来源更新目标字段映射。 */
  syncFields: DataView | undefined
  /** 切换来源时拟采用的字段集合。 */
  replacementFields: DataView | undefined
  /** 按字段与模型维护的资源关系数据。 */
  relations: DataView
  /** 变更后应保留或重新绑定的资源关系。 */
  replacementRelations: DataView | undefined
  /** 保留各视图独立的查询上下文。 */
  contexts: string[]
  /** 本项编辑持有的草稿、提交与核验进度。 */
  flow: ModelSourceEditFlow
}

/** 确定来源编辑所用元数据实例和目标空间。 */
export type ModelSourceEditHostInput = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 定位正式模型，独立于显示名和场景内表键。 */
  modelId: string
  /** 本次装配可选择的模型来源。 */
  sources: ModelSourceEditReader
  /** 跟踪本次编辑的有效期与释放状态。 */
  lifecycle: ModelSourceEditLifecycle
  /** 同一DataSet中的正式元数据视图；字段模板负责派生所属字段查询，原默认入口保持。 */
  views?: Readonly<{models: string; fields: string; relations: string; fieldTemplate: string}>
}>

/** 在当前预览中逐项比较原字段行和来源字段定义。 */
export type ModelSourceEditAssessFieldContractInput = Readonly<{
  /** 提供本次编辑查询与提交能力的宿主。 */
  host: ModelSourceEditHost
  /** 持有原查询身份的目标元数据行。 */
  row: DataRow
  /** 为本次映射提供原始字段的来源。 */
  source: ModelSourceEditPrepared['fields'][number]
  /** 准备本次来源或字段变更的预览。 */
  preview: Pick<ModelSourceEditPreview, 'contractChanges' | 'problems'>
}>

/** 按当前宿主和预览结果准备来源变更合同。 */
export type ModelSourceEditPrepareContractInput = Readonly<{
  /** 提供本次编辑查询与提交能力的宿主。 */
  host: ModelSourceEditHost;
  /** 准备本次来源或字段变更的预览。 */
  preview: ModelSourceEditPreview;
  /** 区分同一会话内不同轮次的操作。 */
  generation: number;
  /** 捕获修改前的值，供比较后续变更与回读结果。 */
  baseline: string
}>