/**
 * @module @spark-appworks/spark-data:data-table
 * 职责：装配模型字段、资源身份、接口和保存策略，并为同一表的命名视图提供执行器。
 * 边界：各视图独立维护查询与编辑状态，表级绑定不能授予当前用户数据权限。
 * AI用途：从模型追踪查询与保存的执行入口，检查多个视图怎样复用同一表级合同。
 */

import { DataView } from './data-view/data-view'
import type {
  DataRow,
  DataColumn,
  CrudApi,
  TableMetadata,
  CrudOperationConfig,
  TableResourceType,
  TableBusinessCategory,
  TableModelBinding,
} from './types'
import type { DataSet } from './dataset/dataset'
import { DataValidator } from './validation/validation'
import { type CrudService, createCrudService } from './strategies/crud/crud-service'
import { parseTableMetadataInput } from './metadata'
import { assertNoSeparator, resolveApi } from './core/utils'

/** 可直接装配到命名视图的表级查询执行器。 */
type DataTableQueryExecutor = Parameters<DataView['bindQueryExecutor']>[0]
/** 按目标视图实例装配其独立查询执行器的工厂。 */
type DataTableQueryExecutorFactory = (view: DataView) => DataTableQueryExecutor
/** 为目标视图捕获正式保存条件并返回派发前复核函数。 */
type DataTableFormalSaveGuard = (view: DataView) => () => void
/** 将表级执行器绑定到视图时需要保持一致的资源身份。 */
type DataTableQueryBindingOptions = Readonly<{
  /** 绑定查询或提交能力所对应的目标资源。 */
  resource: NonNullable<Parameters<DataView['bindQueryExecutor']>[1]>['resource']
}>
/** 模型表对查询和保存统一提供的接口及操作策略。 */
type DataTableExecutionConfig = Readonly<Pick<TableMetadata, 'api' | 'crudConfig'>>

/** DataTable.addColumns 的执行结果摘要。 */
export type DataTableAddColumnsResult = {
  /** 实际追加成功的列名列表。 */
  added: string[]
  /** 因列名已存在而跳过的列名列表。 */
  skipped: string[]
}

/** 领域保存规则的隔离只读输入，不暴露原查询身份和权限。 */
export type DataTableQuerySaveRuleInput = Readonly<{
  /** 仅声明依赖的可读值，独立于原草稿和捕获；不含行身份或权限凭据。 */
  values: Readonly<Record<string, unknown>>
  /** 本次依赖字段的真实变更交集。 */
  changedFields: readonly string[]
  /** 本次提交是否新增行。 */
  created: boolean
}>

/** 模型引用预检的隔离变更；身份仅用于与正式查询行匹配，不暴露原行或凭据。 */
export type DataTableQueryReferenceChange = Readonly<{
  /** 本批实际操作。 */
  kind: 'create' | 'update' | 'delete'
  /** 声明的可读依赖值副本。删除时为原正式值。 */
  values: Readonly<Record<string, unknown>>
  /** 既有记录的原正式依赖值。新增或只校验拟提交值的更新不投影原值。 */
  originalValues?: Readonly<Record<string, unknown>>
  /** 声明依赖中本次实际修改的字段。 */
  changedFields: readonly string[]
  /** 仅判断候选原生主键是否对应本变更，不返回身份。 */
  matchesKey(value: unknown): boolean
}>

/** 同一模型按实际派发顺序的累计引用检查；所有提交前缀均须成立，不承诺跨来源事务。 */
export type DataTableQuerySaveReferences = Readonly<{
  /** 仅对指定操作读取依赖并检查引用；省略检查全部。排除操作仍执行原查询身份和数据权限校验。 */
  operations?: ReadonlyArray<'create'|'update'|'delete'>
  /** 回调所需可读业务字段，不允许主键及内部凭据。 */
  fields: readonly string[]
  /** 默认同时投影更新前的依赖。仅验证新引用的规则可显式省略旧值，仍核原行键、当前字段读取及写入许可。删除始终使用原值。 */
  includeOriginalValues?: boolean
  /** 更新时触发检查的依赖字段；新增、删除始终参加。 */
  triggerFields: readonly string[]
  /** 只读校验该模型的本次累计变化；每个派发前缀均在首写前检查，等待后公共链重核身份、权限及实际变化。 */
  validate(input: Readonly<{changes: readonly DataTableQueryReferenceChange[]}>): Promise<void>
}>

/** 独立投影依赖的领域保存规则组；只在本组依赖实际变化或新增时校验。 */
export type DataTableQuerySaveRuleGroup = Readonly<{
  /** 回调所需的真实声明字段；不允许主键、内部凭据或重复字段。 */
  fields: readonly string[]
  /** 仅新增或依赖字段实际改变时执行；抛错拒绝首轮提交，不能异步查询、写值或保存。 */
  validate(input: DataTableQuerySaveRuleInput): undefined
  /** 首次提交的异步批量引用预检；原未知捕获恢复不重跑。 */
  references?: DataTableQuerySaveReferences
}>

/** 本次DataTable实例唯一的领域保存约束；不序列化、不替代列规则和来源授权。 */
export type DataTableQuerySaveRule = Readonly<{
  /** 按声明顺序独立校验的非空规则组；共享原保存捕获，不合并依赖或拆分提交。 */
  groups: readonly DataTableQuerySaveRuleGroup[]
}>

/**
 * DataTable - 管理单表的结构定义与配置
 *
 * 说明：管理表结构（columns）、资源语义（resourceType/resourceId/businessCategory）、
 * 视图集合（DataView）、CRUD 配置（api, crudConfig）；
 * 其中 `api` 负责定义“各 CRUD 操作映射到哪个端点”，`crudConfig` 负责定义“调用这些端点时采用什么通用运行策略”。
 * 数据操作由 DataView 负责。
 *
 */
export class DataTable {
  // ===== DataSet 引用 =====

  /** 所属 DataSet（由 DataSet 在构建时通过 setDataSet 设置，独立使用时为 undefined） */
  dataSet: DataSet | undefined

  // ===== 表元数据 =====

  /** 表名 */
  tableName: string

  /** 列定义 */
  columns: DataColumn[]

  /**
  * 资源类型：描述该表背后真实对应的资源形态。
  * 例如数据库表、数据库视图、第三方 API、静态数据、字典表、逻辑视图等。
   *
  * 当前建模约定下，只有 resourceType = 'static-data' 的表才应直接声明 rows；
  * 其他资源类型默认视为远端数据来源。
   */
  resourceType?: TableResourceType

  /**
   * 资源 ID：描述该表在外部资源系统中的稳定标识。
   *
   * 示例：
   * - 数据库表：`crm.customer`
   * - 数据库视图：`vw_order_summary`
   * - 第三方 API：`sap.business-partner`
   * - 字典：`common.order-status`
   */
  resourceId?: string

  /**
   * 模型绑定：该表对应的后端模型身份（模型 ID 与查询用 Name）。
   * 运行绑定只读；模型改名或迁移时重新装配，保留页面内 tableName。
   */
  readonly modelBinding?: TableModelBinding
  private _modelBinding: TableModelBinding | undefined

  /**
   * 业务分类：描述该表在当前业务模型中的角色。
   * 例如主表、从表、引用表、静态数据表。
   *
   * 注意：该字段仅用于语义建模，不代替 resourceRelations / viewCascades。
   */
  businessCategory?: TableBusinessCategory

  /**
    * 远端 CRUD 操作到端点的映射定义。
   *
    * 语义：描述“每个操作对应哪个接口”。
    * 这里存放 list/create/retrieve/update/delete/batch/tree 等操作对应的 URL、HTTP 方法及端点级参数。
   */
  api?: CrudApi

  /**
    * CRUD 通用运行策略配置。
   *
    * 语义：描述“调用端点时应用什么策略”。
    * 这里存放 timeout、retryCount、validateData、权限跳过、请求/响应转换等与端点无关的运行参数。
   */
  crudConfig?: CrudOperationConfig

  // ===== CrudService 缓存 =====

  /** CrudService 实例缓存（懒初始化，模型级共享） */
  private _crudService?: CrudService | undefined
  private _queryBinding: Readonly<{
    executor: DataTableQueryExecutor | DataTableQueryExecutorFactory
    options?: DataTableQueryBindingOptions
  }> | undefined

  /**
   * 获取或创建 CrudService（懒初始化，配置变更时自动清除缓存）
   *
   * CrudService 属于模型层（DataTable），多个 DataView 共享同一实例。
   */
  get crudService(): CrudService | undefined {
    if (this._crudService === undefined && this.api !== undefined) {
      // M5: 若 DataSet 提供共享 httpClient，所有表的 CrudService 复用同一 Request 实例
      const sharedClient = this.dataSet?._sharedHttpClient
      const endpointContextProvider = () => this.dataSet?.getRequestTemplateParams() ?? {}
      this._crudService = createCrudService(this.api, sharedClient, endpointContextProvider)
    }
    return this._crudService
  }

  /** 捕获本模型在当前查询或保存时使用的接口与策略；转换函数保留引用，嵌套 endpoint 配置独立复制。 */
  captureExecutionConfig(): DataTableExecutionConfig {
    return {
      ...(this.api === undefined ? {} : {api: structuredClone(this.api)}),
      ...(this.crudConfig === undefined ? {} : {crudConfig: {...this.crudConfig}}),
    }
  }

  // ===== 数据校验 =====

  /** 数据校验器（基于列定义创建） */
  validator?: DataValidator

  #querySaveRule: DataTableQuerySaveRule | undefined
  #formalSaveGuard: DataTableFormalSaveGuard | undefined

  /**
   * 由模型适配器绑定首次保存的来源证明。对每个实际提交视图捕获一次，正式派发前复核。
   * 原批次核验继续使用原查询和回执，无需重新取得业务选择。
   */
  bindFormalSaveGuard(capture: DataTableFormalSaveGuard): void {
    if (this.#formalSaveGuard && this.#formalSaveGuard !== capture) {
      throw new Error('DATA_TABLE_SAVE_GUARD: 已绑定正式保存检查')
    }
    this.#formalSaveGuard = capture
  }

  /** 模型的正式保存证明捕获器。 */
  get formalSaveGuard(): DataTableFormalSaveGuard | undefined { return this.#formalSaveGuard }

  /** 当前模型实例的领域保存约束；所有命名视图共用，其他DataTable实例不继承。 */
  get querySaveRule(): DataTableQuerySaveRule | undefined { return this.#querySaveRule }

  /** 注册或清除本实例的同步保存约束；原未知提交继续按原捕获核验，不执行新规则。 */
  setQuerySaveRule(rule: DataTableQuerySaveRule | undefined): void {
    if (rule === undefined) { this.#querySaveRule = undefined; return }
    if(!Array.isArray(rule.groups)||!rule.groups.length)throw new Error('DATA_TABLE_SAVE_RULE: 必须声明非空规则组')
    const checkFields = (fields: readonly string[]): void => {
    if (!fields.length || new Set(fields).size !== fields.length || fields.some(field =>
      field === '_pk' || field.startsWith('lingma_sys_') || !this.columns.some(column => column.name === field && !column.isPrimaryKey))) {
      throw new Error('DATA_TABLE_SAVE_RULE: 依赖必须是唯一的正式业务字段')
    }
    }
    const groups=Array.from(rule.groups,(group:DataTableQuerySaveRuleGroup|undefined|null)=>{
    if(group===undefined||group===null||typeof group.validate!=='function')throw new Error('DATA_TABLE_SAVE_RULE: 规则组必须声明同步校验函数')
    checkFields(group.fields)
    const references=group.references
    if(references){
      if(typeof references.validate!=='function')throw new Error('DATA_TABLE_SAVE_RULE: 引用必须声明校验函数')
      if(references.includeOriginalValues!==undefined && typeof references.includeOriginalValues!=='boolean')throw new Error('DATA_TABLE_SAVE_RULE: 原值投影必须为布尔值')
      checkFields(references.fields)
      if(new Set(references.triggerFields).size!==references.triggerFields.length||references.triggerFields.some(field=>!references.fields.includes(field)))throw new Error('DATA_TABLE_SAVE_RULE: 引用触发字段须属于声明依赖')
      if(references.operations&&(!references.operations.length||new Set(references.operations).size!==references.operations.length||references.operations.some(operation=>!['create','update','delete'].includes(operation))))throw new Error('DATA_TABLE_SAVE_RULE: 引用操作须非空且唯一')
    }
    return Object.freeze({fields: Object.freeze([...group.fields]), validate: group.validate,
      ...(references===undefined?{}:{references:Object.freeze({fields:Object.freeze([...references.fields]),triggerFields:Object.freeze([...references.triggerFields]),...(references.operations===undefined?{}:{operations:Object.freeze([...references.operations])}),
        ...(references.includeOriginalValues===undefined?{}:{includeOriginalValues:references.includeOriginalValues}),validate:references.validate})})})
    })
    this.#querySaveRule=Object.freeze({groups:Object.freeze(groups)})
  }

  // ===== 视图容器 =====

  /**
  * 内联静态行（来自 pagedata.json 配置）——级联内存过滤的 source of truth。
   *
   * 与 DataView.rows 不同：DataView.rows 是当前视图（可能已过滤）的行；
   * 此字段存储全量原始行，供无 API 的内存级联过滤重复使用。
  * 按当前建模约定，该字段主要仅用于 resourceType = 'static-data' 的表；
  * 其他资源类型应视为远端数据来源，此字段通常保持空数组。
   */
  rows: DataRow[] = []

  /** 视图集合（包含 'default'） */
  views: Record<string, DataView> = {}

  /** 当前表的全部视图实例。 */
  get viewList(): DataView[] {
    return Object.values(this.views)
  }

  // ===== 构造函数 =====

  /**
   * 创建 DataTable 实例，并自动创建 `default` DataView。
   *
   * @param tableName 表名，在所属 DataSet 内必须唯一。
   * @param columns 初始列定义；后续列变更必须通过公开方法维护派生状态。
   */
  constructor(tableName: string, columns: DataColumn[] = []) {
    // 保留只读属性声明供ClassModel消费，同时禁止脚本改绑。
    Object.defineProperty(this, 'modelBinding', { get: () => this._modelBinding, enumerable: true, configurable: false })
    assertNoSeparator(tableName, 'tableName')
    this.tableName = tableName
    this.columns = columns

    // 保存原始用户列数（dataTable setter 会注入 _pk 计算列变更 columns.length）
    const hasUserColumns = columns.length > 0
    const defaultView = new DataView(tableName, 'default')
    // 提前设置引用，使 view.primaryKey getter 可访问列定义。
    defaultView.dataTable = this
    this.views['default'] = defaultView

    // 初始化数据校验器（仅对用户定义列创建，排除框架计算列）
    if (hasUserColumns) {
      this.validator = new DataValidator({ columns: this._validationColumns() })
    }
  }

  private _validationColumns(): DataColumn[] {
    return this.columns.filter((column) => column.isComputed !== true)
  }

  /**
   * 列结构变更后刷新运行时派生状态。
   *
   * 作用：
   * - 重建 validator，使校验规则与最新列定义一致。
   * - 重新把 dataTable 绑定到所有视图，刷新列缓存、主键列等派生信息。
   */
  private _refreshColumnRuntime(): void {
    const schemaColumns = this._validationColumns()

    if (schemaColumns.length > 0) {
      this.validator = new DataValidator({ columns: schemaColumns })
    } else {
      delete this.validator
    }

    for (const view of Object.values(this.views)) {
      view.dataTable = this
    }
  }

  // ===== DataSet 关联（设置引用链） =====

  /**
   * 将 DataTable 绑定到 DataSet
   *
   * - 设置 `this.dataSet = ds`
   * - 为已存在的所有视图建立级联订阅
   *
  * 注意：`view.dataTable` 在视图创建时（构造函数 / getOrCreateView / fromJson）
   * 已确保赋值，此处不重复赋值，避免触发冗余的 syncFromConfig()。
   *
   * @param ds 所属 DataSet 实例。
   */
  setDataSet(ds: DataSet): void {
    this.dataSet = ds
    for (const view of Object.values(this.views)) {
      view.cascade.setupCascade()
    }
  }

  /**
   * DataSet 资源关系与视图级联索引完成后调用——通知所有视图重编译含聚合的计算列并重算聚合行。
   *
   * 封装后置重算职责：DataSet 只需调用此方法，不直接触碰 view 内部。
   * 遍历各视图委托给 view.onDataSetStructureReady()，DataSet 不需要了解视图内部细节。
   */
  onDataSetStructureReady(): void {
    for (const view of Object.values(this.views)) {
      view.onDataSetStructureReady()
    }
  }

  // ===== 视图管理 =====

  /**
   * 获取已存在的视图（不会创建新视图）。
   *
   * @param viewId 视图 ID。
   */
  getView(viewId: string): DataView | undefined {
    return this.views[viewId]
  }

  /**
   * 获取或创建视图
   * @throws 所属 DataSet 已释放时拒绝创建或重用视图；读取旧引用使用 getView。
   * @param viewId - 视图 ID（'default' 为主视图）
   * @returns 对应的 DataView 实例
   * @behavior 若表已关联 DataSet，会为新视图设置 dataTable 引用并触发 setupCascade
   */
  getOrCreateView(viewId: string): DataView {
    if (this.dataSet?.destroyed) throw new Error(`DataSet "${this.dataSet.dataSetName}" has been destroyed`)
    if (!this.views[viewId]) {
      const view = new DataView(this.tableName, viewId)
      // 始终设置 dataTable 引用（使 view.primaryKey getter 可访问列定义）
      view.dataTable = this
      // 视图管理职责：设置级联
      view.cascade.setupCascade()
      // Phase 6 M2: 动态视图自动订阅——通知 DataSet 将活跃的 on/onAnyViewChange 绑定到新视图
      this.dataSet?._subscribeNewView(view)
      this.views[viewId] = view
      if (this._queryBinding) view.bindQueryExecutor(this.resolveQueryExecutor(view), this._queryBinding.options)
    }
    return this.views[viewId]
  }

  /**
   * 遍历所有视图（包含 default 和命名视图）——DataSet 的内部实现可选择此入口，
   * 避免直接访问 `views` 属性（封装内部集合）。
   *
   * @param cb 每个视图都会调用一次的回调函数。
   */
  forEachView(cb: (view: DataView) => void): void {
    for (const view of Object.values(this.views)) {
      cb(view)
    }
  }

  // ===== 配置管理 =====

  /**
    * 设置 CRUD 端点映射配置（支持字符串简写和 `true` 约定模式）
   * @param api - CRUD 端点配置（完整对象 / 字符串基础路径 / `true` 约定）
   * @remarks 配置变更时自动清除 CrudService 缓存，下次访问时重建
   */
  setApi(api: CrudApi | string | boolean): void {
    const resolved = resolveApi(api, this.tableName)
    if (JSON.stringify(resolved) === JSON.stringify(this.api)) return
    if (resolved !== undefined) this.api = resolved
    else delete this.api
    this._crudService = undefined
    this.forEachView(view => view.onDataTableExecutionConfigChanged())
  }

  /**
   * 设置 CRUD 通用运行策略（权限、超时、重试、转换等）
   * @param config - CRUD 通用运行策略配置
   */
  setCrudConfig(config: CrudOperationConfig): void {
    this.crudConfig = config
    this.forEachView(view => view.onDataTableExecutionConfigChanged())
  }

  /** 清除模型级 CRUD 策略，并使所有视图的缓存执行适配回到当前表配置。 */
  clearCrudConfig(): void {
    if (this.crudConfig === undefined) return
    delete this.crudConfig
    this.forEachView(view => view.onDataTableExecutionConfigChanged())
  }

  /**
   * 为当前 DataTable 绑定一次模型级 query/save owner adapter。
   * 各 DataView 仍持有独立查询结果、权限、编辑态与私有保存基线；新增命名视图自动继承同一适配器。
   */
  bindQueryExecutor(executor: DataTableQueryExecutor | DataTableQueryExecutorFactory, options?: DataTableQueryBindingOptions): void {
    for (const view of this.viewList) view.assertCanBindQueryExecutor(this.resolveQueryExecutor(view, executor), options)
    const current = this._queryBinding
    if (current && (current.executor !== executor
      || current.options?.resource.resourceType !== options?.resource.resourceType
      || current.options?.resource.resourceId !== options?.resource.resourceId)) {
      throw new Error('DATA_TABLE_QUERY_BINDING: 同一模型不能切换 owner adapter，须重新装配 DataSet')
    }
    this._queryBinding = Object.freeze({
      executor,
      ...(options === undefined ? {} : {options: Object.freeze({resource: Object.freeze({...options.resource})})}),
    })
    this.forEachView(view => view.bindQueryExecutor(this.resolveQueryExecutor(view), options))
  }

  private resolveQueryExecutor(
    view: DataView,
    binding: DataTableQueryExecutor | DataTableQueryExecutorFactory | undefined = this._queryBinding?.executor,
  ): DataTableQueryExecutor {
    if (binding === undefined) throw new Error('DATA_TABLE_QUERY_BINDING: DataTable 尚未绑定 owner adapter')
    return typeof binding === 'function' ? binding(view) : binding
  }

  // ===== 序列化 / 反序列化 =====

  /**
   * 将 DataTable 序列化为 canonical TableMetadata（表核 + views 壳）。
   */
  toJson(): TableMetadata {
    const defaultView = this.views['default']
    if (defaultView === undefined) {
      throw new Error(`Table "${this.tableName}" is missing required default view`)
    }
    const viewsData: TableMetadata['views'] = { default: defaultView.toJson() }
    for (const [id, view] of Object.entries(this.views)) {
      if (id === 'default') continue
      viewsData[id] = view.toJson()
    }

    return {
      tableName: this.tableName,
      columns: this.columns.filter(c => !c.isComputed),
      views: viewsData,
      ...(this.resourceType !== undefined ? { resourceType: this.resourceType } : {}),
      ...(this.resourceId !== undefined ? { resourceId: this.resourceId } : {}),
      ...(this.modelBinding !== undefined ? { modelBinding: { ...this.modelBinding } } : {}),
      ...(this.businessCategory !== undefined ? { businessCategory: this.businessCategory } : {}),
      ...(this.api !== undefined ? { api: this.api } : {}),
      ...(this.crudConfig !== undefined ? { crudConfig: this.crudConfig } : {}),
    }
  }

  // ===== 结构变更 =====

  /**
   * 向表追加列（同名列跳过不覆盖）。
   *
   * @param columns 待追加的列定义列表。
   * @returns `{ added, skipped }` — 分别列出实际追加和因同名跳过的列名
   */
  addColumns(columns: DataColumn[]): DataTableAddColumnsResult {
    const existingNames = new Set(this.columns.map((c) => c.name))
    const added: string[] = []
    const skipped: string[] = []

    for (const col of columns) {
      if (existingNames.has(col.name)) {
        skipped.push(col.name)
      } else {
        this.columns.push(col)
        existingNames.add(col.name)
        added.push(col.name)
      }
    }

    if (added.length > 0) {
      this._refreshColumnRuntime()
    }

    return { added, skipped }
  }

  /**
   * 修改单列属性（不允许改 name）。
   *
   * @param columnName 要更新的列名。
   * @param updates 要合并到列定义上的字段更新；name 会被忽略。
   * @returns 被变更的字段名列表
   * @throws 列不存在时抛 Error
   */
  updateColumn(columnName: string, updates: Partial<DataColumn>): string[] {
    const col = this.columns.find((c) => c.name === columnName)
    if (!col) {
      throw new Error(`Column "${columnName}" not found in table "${this.tableName}"`)
    }

    const { name: _name, ...safeUpdates } = updates
    Object.assign(col, safeUpdates)
    this._refreshColumnRuntime()
    return Object.keys(safeUpdates)
  }

  /**
   * 删除列。
   *
   * @param columnName 要删除的列名。
   * @throws 列不存在时抛 Error
   */
  removeColumn(columnName: string): void {
    const idx = this.columns.findIndex((c) => c.name === columnName)
    if (idx < 0) {
      throw new Error(`Column "${columnName}" not found in table "${this.tableName}"`)
    }
    this.columns.splice(idx, 1)
    this._refreshColumnRuntime()
  }

  /**
   * 写入内联静态行到 DataTable.rows 并同步到 default 视图。
   *
   * 追加模式：新行 append 到 table.rows 尾部，default 视图用完整 rows 替换。
   *
   * @param rows 要追加的行数据列表。
   * @returns 追加后的总行数
   */
  addRows(rows: DataRow[]): number {
    const nextRows = [...this.rows, ...rows]
    this.rows = nextRows

    const defaultView = this.getView('default')
    if (defaultView) {
      defaultView.replaceRows([...nextRows])
    }

    return nextRows.length
  }

  /**
   * 创建命名视图。
   *
   * @param viewId - 视图 ID
   * @returns 新创建的 DataView
   * @throws 当视图已存在时抛 Error
   */
  addView(viewId: string): DataView {
    if (this.getView(viewId)) {
      throw new Error(`View "${viewId}" already exists in table "${this.tableName}"`)
    }

    return this.getOrCreateView(viewId)
  }

  // ===== 销毁与内存管理 =====

  /**
   * 销毁指定视图
   * @param viewId - 视图ID
   * @remarks 调用视图的 destroy() 方法并从视图集合中移除
   */
  destroyView(viewId: string): void {
    const view = this.views[viewId]
    if (view) {
      view.destroy()
      const { [viewId]: _, ...rest } = this.views
      this.views = rest
    }
  }

  /**
   * 销毁所有视图（包括 default 视图）
   * @remarks 应在 DataTable 不再使用时调用，防止内存泄漏
   */
  destroy(): void {
    this.#querySaveRule = undefined
    this.#formalSaveGuard = undefined
    this._queryBinding = undefined
    for (const view of Object.values(this.views)) {
      view.destroy()
    }
    this.views = {}
    this._crudService = undefined
  }

  /**
   * 核对正式数据库表中唯一可定位的业务列。仅检查模型级列声明，
   * 不使用视图临时计算的 _pk、默认 id 或本次汇总行的结果身份。
   * @param expected 由正式来源主键映射出的规范输出名。
   * @throws SPARK_MODEL_PRIMARY_KEY 列缺失、重名、计算所得或主键标记冲突。
   */
  assertFormalPrimaryKey(expected: string): void {
    const matches = this.columns.filter(column => column.name === expected)
    const key = matches[0]
    if (typeof expected !== 'string' || expected.trim() !== expected || expected === '' || expected === '_pk' || expected.toLowerCase() === 'lingma_sys_ent'
      || matches.length !== 1 || !key?.isPrimaryKey || key.isComputed || key.computeExpression
      || this.columns.some(column => column !== key && column.isPrimaryKey)) {
      throw new Error(`SPARK_MODEL_PRIMARY_KEY: ${this.tableName} 的正式主键与表列不一致`)
    }
  }

  // ===== 工厂方法 =====

  /**
   * 从表元数据恢复 DataTable。
   */
  static fromJson(data: TableMetadata | Record<string, unknown> | string): DataTable {
    const normalized = parseTableMetadataInput(data)
    const t = new DataTable(normalized.tableName, normalized.columns)
    // P2: API 简写展开（字符串 / true → CrudApi 对象）
    if (normalized.api !== undefined) {
      const resolved = resolveApi(normalized.api, normalized.tableName)
      if (resolved !== undefined) t.api = resolved
    }
    if (normalized.resourceType !== undefined) t.resourceType = normalized.resourceType
    if (normalized.resourceId !== undefined) t.resourceId = normalized.resourceId
    if (normalized.modelBinding !== undefined) t._modelBinding = Object.freeze({ ...normalized.modelBinding })
    if (normalized.businessCategory !== undefined) t.businessCategory = normalized.businessCategory
    if (normalized.crudConfig !== undefined) t.crudConfig = normalized.crudConfig

    const def = t.getOrCreateView('default')
    const defaultViewCfg = normalized.views['default']
    const sourceRows = defaultViewCfg.rows
    if (sourceRows) {
      // 存入 DataTable.rows（内联静态数据 source of truth，供无 API 内存级联过滤使用）
      t.rows = [...sourceRows]
      // 同时初始化 default 视图的初始数据（渲染层可直接展示，无需 loadFromServer）
      def.rows = [...sourceRows]
    }

    def.applyViewConfig(defaultViewCfg)

    // 注意：不在此处调用 initAutoSelection()。
    // autoCurrentFirst / autoSelectFirst 的初始选中事件必须在消费者（如页面脚本）
    // 完成订阅后再发射，由渲染层在渲染器 mounted 后调用 DataSet.initAutoSelection() 统一触发。

    // 处理命名视图（非 default）
    for (const [cid, cd] of Object.entries(normalized.views)) {
      if (cid === 'default') continue
      const namedView = DataView.fromJson(cd, t.tableName, cid)
      namedView.dataTable = t   // 确保 primaryKey getter 可访问列定义
      t.views[cid] = namedView
    }
    return t
  }
}
