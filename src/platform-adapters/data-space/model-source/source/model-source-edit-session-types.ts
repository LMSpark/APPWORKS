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
  inputTarget?:boolean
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
export type ModelSourceEditFieldEdit = {id: string; patch: Record<string, unknown>; snapshot: string}
/** 新增来源字段的分配键、完整写入值和核验快照。 */
export type ModelSourceEditFieldAddition = {id: string; values: Record<string, unknown>; snapshot: string}

/** 区分来源预览、就绪、保存、未知和核验阶段。 */
export type ModelSourceEditStatus = 'idle' | 'previewing' | 'ready' | 'saving' | 'unknown' | 'readback' | 'unsubmitted' | 'different' | 'configuration'
/** 显式控制未应用结果的放弃及本地修改处理。 */
export type ModelSourceEditRecoveryOptions = Readonly<{abandonNotApplied?: boolean; discardLocalChanges?: boolean}>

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
  validateConfiguration(): Promise<() => void>
  validateTransition?(model: ModelSourceEditPrepared['model']): Promise<() => void>
  prepareContract?(change: SourceContractChange): Promise<SourceContractPlan>
  validateRemovals?(ids: readonly string[], contract?: SourceContractChange): Promise<() => void>
  assertCurrent(): void
  onDispatch(): void
  completed(): void
}>

/** 跟踪预览代次、过滤重置选择、原始基线与预期结果。 */
export type ModelSourceEditFlow = {
  clearFilter:boolean
  status: ModelSourceEditStatus
  generation: number
  preview: ModelSourceEditPreview | null
  baseline: string
  expected: string
  pendingSnapshot: string
  patch: Record<string, unknown>
  verifiedSnapshot: string
  verification: Array<{table: string; id: string; result: string}>
  mappings: Map<string, string>
  included: Set<string>
  removals: Set<string>
  inputs: Map<string, string>
  acceptedContracts: Set<string>
  contractPlan: SourceContractPlan | null
  capture: DataSpaceDefinitionCaptureBatch | null
  captureBaseline: Array<{target: DataSpaceDefinitionCaptureBatch['targets'][number]; signature: string}> | null
  fieldEdits: ModelSourceEditFieldEdit[]
  relationEdits: ModelSourceEditFieldEdit[]
  modelEdits: ModelSourceEditFieldEdit[]
  added: ModelSourceEditFieldAddition[]
  removed: Array<{id: string; row: DataRow}>
}

/** 关联来源变更使用的模型、字段、关系及流程状态。 */
export type ModelSourceEditHost = {
  readonly dataSet: DataSet
  readonly targetId: string
  readonly modelId: string
  readonly sources: ModelSourceEditReader
  readonly lifecycle: ModelSourceEditLifecycle
  readonly fieldTemplate: DataView
  views: DataView[]
  models: DataView
  fields: DataView
  syncFields: DataView | undefined
  replacementFields: DataView | undefined
  relations: DataView
  replacementRelations: DataView | undefined
  contexts: string[]
  flow: ModelSourceEditFlow
}

/** 确定来源编辑所用元数据实例和目标空间。 */
export type ModelSourceEditHostInput = Readonly<{
  dataSet: DataSet
  targetId: string
  modelId: string
  sources: ModelSourceEditReader
  lifecycle: ModelSourceEditLifecycle
  /** 同一DataSet中的正式元数据视图；字段模板负责派生所属字段查询，原默认入口保持。 */
  views?: Readonly<{models: string; fields: string; relations: string; fieldTemplate: string}>
}>

/** 在当前预览中逐项比较原字段行和来源字段定义。 */
export type ModelSourceEditAssessFieldContractInput = Readonly<{
  host: ModelSourceEditHost
  row: DataRow
  source: ModelSourceEditPrepared['fields'][number]
  preview: Pick<ModelSourceEditPreview, 'contractChanges' | 'problems'>
}>

/** 按当前宿主和预览结果准备来源变更合同。 */
export type ModelSourceEditPrepareContractInput = Readonly<{host: ModelSourceEditHost; preview: ModelSourceEditPreview; generation: number; baseline: string}>