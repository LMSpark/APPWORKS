/**
 * @module @spark-appworks/spark-data:data-view/data-view-query-save-types
 * 职责：定义视图查询执行、变更捕获、分项回执和恢复证明。
 * 边界：一次提交只对应其原始查询和捕获行，后续编辑不并入旧回执。
 * AI用途：追踪未知结果核验需要的目标、原值和执行器。
 */
import type {
  DataRow, DataColumn, QueryParams, TableMetadata, CrudResult, DataViewQueryContext,
} from '../types'
import type { DataViewFilterTree } from '../query/filter/data-view-filter-contract'
import type { DataViewSourceAdapter } from '../query/data-view-source'
import type { DataTable, DataTableQuerySaveRuleGroup, DataTableQueryReferenceChange } from '../data-table'
import type { DataView } from './data-view'
import type { SaveChangesData } from '../strategies/crud/dirty-tracking-delegate'
import type { DataViewSaveWriteback } from './data-view-save-writeback'
import type { DataViewNewRowIdentity } from './data-view-public-types'
import type { DataViewActionState, DataViewFieldAccess } from './data-view-field-access'

/** 原查询绑定的场景、正式模型 Name 或显式资源；结果和保存上下文必须匹配此身份。 */
export type DataViewQueryIdentity = Readonly<{
  /** 本次运行所属数据空间。 */
  scenarioId: string
  /** 正式模型名称；显式资源使用所属 DataTable 名称。 */
  metaName: string
  /** 仅非后端模型资源提供；不替代正式模型身份。 */
  resource?: DataViewResourceIdentity
}>
/** Internal explicit-identity staging mode; child permissions are supplied by the canonical parent's current query result. */
export type DataViewIdentityCreateOptions = Readonly<{
  /** 指定创建记录时使用的身份策略。 */
  mode: 'root'
}> | Readonly<{
  /** 指定创建记录时使用的身份策略。 */
  mode: 'child'; parentKey: string | number; parentField: string
  expectedField: Readonly<{field: string; value: unknown}>
}>
/** 原生子行创建的父身份及外键映射证明；不复制行数据或权限凭据。 */
export type DataViewChildCreateProof = Readonly<{
  /** 保留本次结果的查询上下文，用于核对行身份与权限。 */
  context: DataViewQueryResult;
    /** 创建子行时核验的原父行键。 */
    parentKey: string | number;
    /** 从父行提取关联值的字段。 */
    parentField: string;
    /** 子行接收父键值的关联字段。 */
    foreignKey: string
}>
/** 非后端模型资源的显式身份；与所属 DataTable 声明一致，不能借此覆盖正式模型绑定。 */
export type DataViewResourceIdentity = Readonly<{
  /** 资源种类，必须与所属 DataTable.resourceType 完全一致。 */
  resourceType: string
  /** 空间内的资源身份，必须与所属 DataTable.resourceId 完全一致。 */
  resourceId: string
}>
/** 已由资源 owner 读取的初始结果可直接接入同一查询/保存基线，不再查询一次。 */
export type DataViewQueryBindingOptions = Readonly<{
  /** 显式资源绑定；与 modelBinding 互斥，不能从元数据自行推导写权限。 */
  resource: DataViewResourceIdentity
  /** 同一 owner 已读取的结果及访问合同；只允许在首次绑定且无变更时接纳。 */
  initialResult?: DataViewQueryResult
}>
/** 查询 owner 提供的只读业务行；视图复制后编辑，原行保留为私有保存基线。 */
export type DataViewQueryRow = Readonly<Record<string, unknown>>
/** 单次查询的私有结果能力；区分实体与只读投影，保留逐行读取语义，不公开签名快照。 */
export type DataViewQueryResult = Readonly<{
  /** 显式undefined修改的资源语义；缺省沿用忽略，clear表示删除原可选值，由原资源适配负责持久化。 */
  undefinedChanges?: 'clear'
  /** 来源是否明确返回总数；未提供不等于总数为零。 */
  countReported?: boolean
  /** 来源已实际确认下一页存在与否；undefined表示尚未确认，不从当前行数推算。 */
  nextPageAvailable?: boolean | undefined
  /** 保存已确认，但新增行尚待原查询返回正式行权限。 */
  hasPendingSavedRowPermissions?: boolean
  /** 保存后仍需刷新查询状态的行键。 */
  pendingSavedRowIds?: readonly unknown[]
  /** 结果语义由查询owner声明；连接及聚合不能作为实体编辑基线。 */
  resultKind?: 'entity' | 'join' | 'navigation' | 'hierarchy' | 'aggregate'
  /** 来源实际报告的键；与本结果可写实体键分开，不修改模型或持久配置。 */
  reportedPrimaryKey?: string | undefined
  /** 本次正式结果列，只覆盖本视图显示目录；不替代查询候选目录或共享模型字段。 */
  columns?: readonly DataColumn[] | undefined
  /** 本结果可用于实体操作的主键；空表示只读行集合，不表示后端未报告键。省略沿用视图配置。 */
  resultPrimaryKey?: string
  /** 原层级owner按精确父行引用返回直接子结果。 */
  childResult?(parent: DataViewQueryRow | null, modelName: string): DataViewQueryResult
  /** 本次操作涉及的行集，分页时只代表已取得的范围。 */
  rows: readonly DataViewQueryRow[]
  /** 查询条件下的总行数，须区分服务报告值与本地计数。 */
  total: number
  /** 核对查询身份，拒绝跨模型或失效上下文的复用。 */
  assertIdentity(identity: DataViewQueryIdentity): void
  /** 按原查询的主键合同取行键。 */
  rowKey(row: DataViewQueryRow): unknown
  /** 依当前查询上下文准备待新增行的提交值。 */
  prepareNewRow?(row: DataViewQueryRow): Record<string, unknown>
  /** 原查询owner提供新增字段的读取/写入范围；DataView仍收窄失效、动作、主键与计算列限制。 */
  newRowFieldAccess?(field: string): Pick<DataViewFieldAccess, 'read' | 'write' | 'required'>
  /** 仅正式查询owner可选支持的显式身份新增；身份与普通字段分开传递并须原样保留。 */
  prepareNewRowWithIdentity?(row: DataViewQueryRow, identity: DataViewNewRowIdentity): Record<string, unknown>
  /** 查询owner的字段结构只读约束，供新增输入消费；缺省不增加约束，false不授予数据权限。 */
  isFieldReadOnly?(field: string): boolean
  /** 读取当前查询对指定行和字段的访问约束。 */
  fieldAccess(rowKey: unknown, field: string): DataViewFieldAccess
  /** 读取字段的可见范围，独立于写入许可。 */
  readFieldAccess(row: DataViewQueryRow, field: string): DataViewFieldAccess['read']
  /** 按本次查询返回新增入口的可用状态。 */
  addActionState(available?: boolean): DataViewActionState
  /** 核对目标行在本次查询中的编辑状态。 */
  editActionState(rowKey: unknown, available?: boolean): DataViewActionState
  /** 核对目标行在本次查询中的删除许可。 */
  deleteActionState(rowKey: unknown, available?: boolean): DataViewActionState
  /** 按指定父行的权限判断能否新增子项。 */
  createChildActionState(rowKey: unknown, available?: boolean): DataViewActionState
  /** 读取本次查询下视图动作的可用状态。 */
  viewActionState(rowKey: unknown, available?: boolean): DataViewActionState
}>
/** 一次运行绑定的查询保存 owner；保存消费原查询上下文，数据层不依赖具体 API 包。 */
export type DataViewQueryExecutor = Readonly<{
  /** 仅原绑定视图可用的命令/显式探测禁止隐式命名查询与选项查询；省略表示来源支持派生读取。独立正式声明并绑定的实例不属于派生。 */
  derivedQueries?: 'bound-view-only'
  /** 是否承接parentResult来源；缺少能力时须在派发前拒绝。 */
  parentResults?: boolean
  /** false表示本来源的业务汇总须由服务端执行；禁止旧aggregates及子表公式按当前页/选中缓存计算。省略保留纯本地来源行为。 */
  localAggregates?: boolean
  /** 来源的每个DataView是独立确认边界时逐视图接纳回执，保留已确认来源并显式报告后续部分失败。 */
  saveIndependently?: boolean
  /** 可选结果缓存协议；未实现时不能启用视图缓存。清除不改变编辑或原权限上下文。 */
  invalidateQueryCache?(): void
  /** 释放本次页面缓存，不影响浏览器会话复用。 */
  releaseQueryCache?(page: object): void
  /** 本来源实际可查询的字段；从原绑定定义派生，不是数据权限或当前视图的输出投影。 */
  queryColumns?(view: DataView): readonly DataColumn[]
  /** 正式查询可在实际传输前复核本次视图调用，准备期间失效时停止派发。 */
  executeQuery(view: DataView, params: QueryParams, isInvocationCurrent?: () => boolean): Promise<DataViewQueryResult>
  /** 按原查询上下文提交已捕获的变更并返回回执。 */
  save?(command: DataViewQuerySaveCommand): Promise<DataViewQuerySaveReceipt[]>
  /** 只核验原批次。原捕获消失、执行域失效或缺少权威回执时失败，绝不发起写入。 */
  verifyPendingSave?(command: DataViewQuerySaveCommand): Promise<DataViewQuerySaveReceipt[]>
  /** 原来源明确保留了待核验提交；只读判断，不把一般请求失败推断为未知。save再次接收原捕获时须先核验，不能重放写入。 */
  hasUnconfirmedSave?(context: DataViewQueryResult): boolean
  /** 同步通知原来源完成接纳，必须返回undefined；通知异常仅记录诊断，不反转已确认结果。此前来源须保留原提交事实。 */
  acknowledgeSave?(context: DataViewQueryResult): undefined
  /** 仅重读已确认新增行的权限，不重新提交保存。 */
  refreshSavedRowPermissions?(context: DataViewQueryResult): Promise<DataViewQueryResult>
  /** 将同owner的完整增量查询并入原基线并返回新基线；原行凭据、待确认新增行权限沿用原基线，不提交数据。 */
  appendQueryResult?(base: DataViewQueryResult, addition: DataViewQueryResult): DataViewQueryResult
  /** 调用方明确放弃核验并改用实际查询结果；不撤销服务端可能已生效的写入。 */
  abandonUnconfirmedSave?(context: DataViewQueryResult): void
  /** 可选资源来源生命周期；普通查询无此能力，不自动推导为可采用或可写。 */
  source?: DataViewSourceAdapter
}>
/** 完整辅助查询的输出与输入；不覆盖来源视图的状态或权限。 */
export type DataViewOptionQueryOptions = Readonly<{
  /** 必须返回且可读、未脱敏的标量字段。 */
  fields: readonly string[]
  /** 与来源调用参数合并的本次输入。 */
  context?: DataViewQueryContext
  /** 与来源自身过滤以AND合并的附加约束，不覆盖来源范围。 */
  filter?: DataViewFilterTree
}>
/** 按新增、更新、删除分组的待保存业务行，捕获时已经剥离前端计算字段。 */
export type DataViewQuerySaveChanges = Readonly<{
  /** 本批新增的行，按新增项单独核对。 */
  added?: readonly DataViewQueryRow[]
  /** 本批更新的行，核对时保留原行键。 */
  changed?: readonly DataViewQueryRow[]
  /** 本批显式删除的行，未加载的行不计入删除。 */
  deleted?: readonly DataViewQueryRow[]
}>
/** 原提交按正式主键字段捕获的行身份。 */
export type DataViewQuerySaveRecoveryIdentity = Readonly<Record<string, unknown>>
/** 单行操作对应的正式键、实际变更字段与核验摘要。 */
export type DataViewQuerySaveRecoveryEntry = Readonly<{
  /** 区分待核验行的新增、修改或删除操作。 */
  action: 'added' | 'changed' | 'deleted'
  /** 定位本次操作所绑定的查询或记录身份。 */
  identity: DataViewQuerySaveRecoveryIdentity
  /** 按实际变更限定要核对的字段。 */
  changedFields: readonly string[]
  /** 核验恢复对象是否对应原始变更内容。 */
  changeDigest: string
}>
/** 按动作汇总原次目标及摘要的只读恢复依据。 */
export type DataViewQuerySaveRecovery = Readonly<{
  /** 定位记录所用的主键定义。 */
  primaryKey: string
  /** 按主键组成顺序列出的字段。 */
  primaryKeyFields: readonly string[]
  /** 原提交要求逐项核对的目标身份。 */
  expectedIdentities: Readonly<{
    added: readonly DataViewQuerySaveRecoveryIdentity[]
    changed: readonly DataViewQuerySaveRecoveryIdentity[]
    deleted: readonly DataViewQuerySaveRecoveryIdentity[]
  }>
  /** 按操作与行身份保存的核验明细。 */
  entries: readonly DataViewQuerySaveRecoveryEntry[]
  /** 核验恢复对象是否对应原始变更内容。 */
  changeDigest: string
}>
/** 单模型保存输入，明确绑定原查询身份、私有上下文与当前变更。 */
export type DataViewQuerySaveChange = Readonly<{
  /** 定位本次操作所绑定的查询或记录身份。 */
  identity: DataViewQueryIdentity
  /** 本次查询和保存采用的表级接口配置。 */
  tableConfig?: Pick<TableMetadata, 'api' | 'crudConfig'>
  /** 保留本次结果的查询上下文，用于核对行身份与权限。 */
  context: DataViewQueryResult
  /** 按目标收集的变更，提交范围以捕获时为准。 */
  changes: DataViewQuerySaveChanges
  /** 原提交的恢复依据，用于核验未知结果。 */
  recovery?: DataViewQuerySaveRecovery
}>
/** 同场景视图的一次保存命令；同模型各视图的记录须不重叠，保留独立查询基线，不承诺事务。 */
export type DataViewQuerySaveCommand = Readonly<{
  /** 按目标收集的变更，提交范围以捕获时为准。 */
  changes: readonly DataViewQuerySaveChange[]
  /** 核当前正式页面调用，并在新的写入或核验读取派发前复核。 */
  assertDispatchCurrent?: () => void
  /** 首次写入的原业务输入及权限证明，仅在新写入准备和实际派发前复核。 */
  assertNewWriteCurrent?: () => void
}>
/** 模型保存回执；真实接受行、逐行更新字段和新上下文用于接纳结果并保留在途新编辑。 */
export type DataViewQuerySaveReceipt = Readonly<{
  /** 服务识别的模型元数据名称。 */
  metaName: string
  /** 本批新增的行，按新增项单独核对。 */
  added: readonly DataViewQueryRow[]
  /** 本批更新的行，核对时保留原行键。 */
  changed: readonly DataViewQueryRow[]
  /** 本批显式删除的行，未加载的行不计入删除。 */
  deleted: readonly DataViewQueryRow[]
  /** 按实际变更限定要核对的字段。 */
  changedFields: ReadonlyArray<readonly string[]>
  /** 原回执已确认时，本次提交中须保留为后续编辑而不覆盖的新值字段。 */
  deferredAddedFields?: ReadonlyArray<readonly string[]>
  /** 原回执已确认时，本次提交中须保留为后续编辑而不覆盖的新值字段。 */
  deferredChangedFields?: ReadonlyArray<readonly string[]>
  /** 保留本次结果的查询上下文，用于核对行身份与权限。 */
  context: DataViewQueryResult
  /** 回执接纳前复核来源自身的请求 generation；不改变接纳后长期 context 的 live binding。 */
  assertAcceptance?(): void
}>
/** 本次提交捕获的行键和对应业务行。 */
export type DataViewQuerySaveRow = Readonly<{
  /** 在本次操作范围内关联原行的键。 */
  id: string | number;
  /** 本项校验或处理所对应的行数据。 */
  row: DataRow
}>
/** 保存目标视图及可选本地行定位集合；省略 ids 时捕获全部待提交变更。 */
export type DataViewQuerySaveTarget = Readonly<{
  /** 持有本次查询与编辑状态的目标视图。 */
  view: DataView
  /** 限定本次处理范围的原始行键集合。 */
  ids?: Array<string | number>
  /** 记录实际发出请求的凭据，供失败后判断恢复路径。 */
  recordDispatch?: (proof: DataViewSaveDispatchProof) => void
  /** 整组首次派发前的同一断言，在引用预检和同步通知之后执行。 */
  assertFirstDispatch?: () => void
}>

/** 原派发已生效、明确未生效或仍待核验的结果分类。 */
export type DataViewSaveDispatchState = 'applied' | 'not-applied' | 'unknown'

/** @internal 只读定位一次实际派发的原捕获，调用方不读取业务行或凭据。 */
export type DataViewSaveDispatchProof = Readonly<{
  /** 检查待核验项是否仍对应原派发记录。 */
  matchesUnconfirmed(view: DataView): boolean
  /** 读取本次派发已知的执行结论。 */
  outcome(): DataViewSaveDispatchState
  /** 实际接纳的分项回执，在后续来源失败时仍属于原派发。 */
  receipt(): SaveChangesData | undefined
}>
/** 保存预检选中的行范围和相关约束。 */
export type DataViewQuerySaveValidationInput = Readonly<{
  /** 限定本次处理范围的原始行键集合。 */
  ids?: Array<string | number>;
  /** 是否将尚在编辑中的行纳入保存前校验。 */
  includeEditingRows: boolean
}>
/** 用于判断当前修改是否仍对应原捕获并记录合法写回的检查入口。 */
export type DataViewSaveIntent = Readonly<{
  /** 检查当前草稿是否仍符合已捕获的保存意图。 */
  matches(includeEditingRows?: boolean): boolean
  /** 登记确认结果回填到本地的字段值。 */
  recordWriteback?(write: DataViewSaveWriteback): void
}>
/** 保留原查询、执行器和三类行变化的提交快照。 */
export type DataViewQuerySaveCapture = Readonly<{
  /** 负责原查询及保存的执行器。 */
  executor: DataViewQueryExecutor
  /** 定位本次操作所绑定的查询或记录身份。 */
  identity: DataViewQueryIdentity
  /** 本次查询和保存采用的表级接口配置。 */
  tableConfig?: DataViewQuerySaveChange['tableConfig']
  /** 保留本次结果的查询上下文，用于核对行身份与权限。 */
  context: DataViewQueryResult
  /** 本批新增的行，按新增项单独核对。 */
  added: readonly DataViewQuerySaveRow[]
  /** 本批更新的行，核对时保留原行键。 */
  changed: readonly DataViewQuerySaveRow[]
  /** 本批显式删除的行，未加载的行不计入删除。 */
  deleted: readonly DataViewQuerySaveRow[]
  /** 本地暂存对象的原引用，仅供确认后区分同键后来意图。 */
  originalDraft: Readonly<{
    refreshIdentity: string | undefined
    /** 树查询和独立级联绑定实际输入，级联还须复核原来源与正式父键。 */
    readback?: Readonly<{input: QueryParams | undefined; matchesCascade?: () => boolean}>
    created: ReadonlyMap<string | number, Readonly<{row: DataRow; explicitId: boolean}>>
    deleted: ReadonlyMap<string | number, DataRow>
  }>
}>
/** 保存预检所需的原查询和分项变更子集。 */
export type DataViewQuerySavePreview = Pick<DataViewQuerySaveCapture, 'context' | 'added' | 'changed' | 'deleted'>

/** 数据集首次保存引用预检的内部输入，原目标集合不向业务回调暴露。 */
export type DataViewDomainPreflightInput = Readonly<{
  /** 本次全部选中视图，包含尚无修改的目标。 */
  targets: readonly DataViewQuerySaveTarget[]
  /** 是否将原编辑覆盖纳入本次捕获。 */
  includeEditingRows: boolean
}>
/** 已验证批次仅在同一原生保存链中消费一次，不提供跳过校验开关。 */
export type DataViewDomainPreflight = Readonly<{
  /** 应用任何编辑覆盖前重核原查询、规则、权限及变化。 */
  assertCurrent(): void
  /** 应用后核对实际捕获，再进入原查询owner保存管线。 */
  save(targets: readonly DataViewQuerySaveTarget[]): Promise<Array<CrudResult<SaveChangesData>>>
}>
/** 原保存捕获的私有派发前守卫。 */
export type DataViewDomainDispatchCheck = (captures: ReadonlyArray<Readonly<{view: DataView; capture: DataViewQuerySaveCapture}>>) => void
/** 同一实际派发来源中、同一模型的只读检查输入。 */
export type DataViewDomainReferenceGroup = {
  /** 本次不可替换的模型规则。 */
  rule: DataTableQuerySaveRuleGroup
  /** 已隔离投影的本批变化。 */
  changes: DataTableQueryReferenceChange[]
}
/** 已捕获的提交及接纳服务结果所需的回执信息。 */
export type DataViewQuerySaveAcceptance = DataViewQuerySaveCapture & Readonly<{
  /** 供逐项核对的服务回执。 */
  receipt: DataViewQuerySaveReceipt
  /** 说明本次确认是否来自原提交的恢复核验。 */
  recovered: boolean
}>
/** 延期刷新所绑定的输入身份及原表，恢复时重新核对。 */
export type DataViewRefreshRequest = Readonly<{
  /** 定位本次操作所绑定的查询或记录身份。 */
  identity: string;
  /** 承载目标视图及资源合同的数据表。 */
  table: DataTable | null
}>
