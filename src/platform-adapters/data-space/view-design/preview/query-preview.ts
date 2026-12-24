/**
 * @module app:lowcode/data-space/view-design/preview/query-preview
 * 职责：经公共宿主持有查询预览的独立PageRuntime，查询实际命名DataView并管理释放。
 * 边界：不复制正式数据或权限，不保存配置；原DataView执行过滤、依赖与分页。
 * AI用途：原生设计页将标准组件绑定到runtime和dataViewKey，关闭时dispose。
 */
import * as SparkData from '@spark-appworks/spark-data'
import type { DataViewKey } from '@spark-appworks/spark-data'
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import {PageRuntime, ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import type {DesignSessionCommandGate} from '../../model-source/data-space-definition-save'
import {record} from '../view-design-helpers'

/** 一次预览调用的参数值；不修改参数声明或场景文件。 */
type DataSpacePreviewQuery = Readonly<{
  /** 本次调用参数值，按原类型叠加视图配置参数。 */
  context: SparkData.DataViewQueryContext
  /** 显式覆盖本次请求的每页条数，按SPARK API合同范围1至1000。 */
  pageSize?: number
  /** 替换本预览目标视图的查询配置；省略沿用，空对象恢复默认。不保存到场景文件。 */
  queryConfig?: SparkData.ViewMetadata['queryConfig']
}>

/** 查询实例只供预览呈现；保留原查询的数据权限，释放后不得继续使用。 */
export class LowcodeDataSpaceQueryPreview {
  /** 仅本预览持有的运行实例，供标准子组件解析完整绑定。 */
  readonly runtime: PageRuntime
  readonly #session: NativePageRuntimeSession
  /** 目标空间ID@正式模型注册名@命名视图ID。 */
  readonly dataViewKey: DataViewKey
  readonly #contexts = new Map<SparkData.DataView, SparkData.DataViewQueryContext>()
  readonly #disposeListeners = new Set<() => void>()
  #disposed = false
  #pending = false
  #unsubscribe: (() => void) | undefined

  /** 接管已装配的独立DataSet；文件通知或调用方关闭时释放。 */
  constructor(dataSet: SparkData.DataSet, modelName: string, viewId: string,
    private readonly lifecycle: Readonly<{assertCurrent(): void; subscribe(listener: () => void): () => void}>) {
    const scenarioId = dataSet.scenarioId
    if (!scenarioId) throw new Error('SCENARIO_VIEW_PREVIEW_IDENTITY: 预览空间身份缺失')
    this.dataViewKey = SparkData.buildDataViewKey(modelName, viewId, scenarioId)
    // 父结果、同表其他视图和模型默认视图均属于本次预览，设计元数据另有实例。
    SparkData.restrictPreviewDataSet(dataSet)
    this.#session = new NativePageRuntimeSession()
    this.runtime = this.#session.acquire({
      pageId: '/features/data-platform/data-set-management/design/ui/data-set-design-page',
      scenarioIds: [scenarioId],
      targetId: [scenarioId, modelName, viewId].join(':'),
      loadScenario: () => Promise.resolve(dataSet),
    })
    for (const table of Object.values(dataSet.tables)) for (const view of Object.values(table.views)) {
      this.#contexts.set(view, structuredClone(view.queryContext))
    }
    this.#unsubscribe = lifecycle.subscribe(() => this.dispose())
  }

  /** 已装配的实际命名视图，不是结果快照或另一份本地行。 */
  get view(): SparkData.DataView {
    this.assertCurrent()
    const view = this.runtime.resolveView(this.dataViewKey)
    if (!view) throw new Error('SCENARIO_VIEW_PREVIEW_VIEW: 预览视图不存在')
    return view
  }

  /** 当前目标沿具体parentResult链最终依赖的查询视图；参数和请求设置归它所有。 */
  get queryView(): SparkData.DataView {
    let view = this.view
    for (let parent = SparkData.DataViewParentResult.resolve(view); parent; parent = SparkData.DataViewParentResult.resolve(view)) view = parent
    return view
  }

  /** 同一根查询的实际具名消费视图，按父先子后排列；返回原视图，不复制运行数据。 */
  get resultViews(): readonly SparkData.DataView[] {
    const result = [this.queryView], seen = new Set(result)
    for (const parent of result) {
      for (const view of this.#contexts.keys()) {
        if (!seen.has(view) && view.queryConfig.parentResult && SparkData.DataViewParentResult.resolve(view) === parent) {
          seen.add(view); result.push(view)
        }
      }
    }
    return result
  }

  /** 标记设计实例是否已释放。 */
  get disposed(): boolean {return this.#disposed}

  /**
   * 订阅本次预览的释放，供宿主撤下旧结果与操作；不订阅业务数据。
   * @param listener 运行实例释放后同步调用一次；已经释放时立即调用。
   * @returns 取消订阅函数；宿主卸载时调用，不影响预览本身。
   */
  onDispose(listener: () => void): () => void {
    if (this.#disposed) {listener(); return () => {}}
    this.#disposeListeners.add(listener)
    return () => {this.#disposeListeners.delete(listener)}
  }

  /** 将参数表绑定为查询级联输入；依赖视图只失效待用，结果视图自动重查。 */
  bindInputs(source: SparkData.DataView, bindings: readonly SparkData.DataViewCascadeInputBinding[]): void {
    this.assertCurrent()
    const target = this.queryView, ds = target.dataSet
    if (!ds || source.dataSet !== ds) throw new Error('SCENARIO_VIEW_PREVIEW_INPUT: 输入必须属于本次预览实例')
    for (const view of this.#contexts.keys()) {
      if (view === source || view.queryConfig.parentResult) continue
      const inputs = view === target ? bindings : bindings.filter(binding => binding.target === 'queryContext')
      if (!inputs.length) continue
      ds.addCascade({parentTable: source.tableName, parentViewId: source.viewId,
        childTable: view.tableName, childViewId: view.viewId, filterBindings: [], inputBindings: inputs, autoLoad: view === target})
    }
  }

  /** 已绑定输入的重试入口；查询配置、依赖和数据权限均由DataView执行。 */
  async refresh(): Promise<void> {
    this.assertCurrent()
    await this.queryView.refresh()
    for (const view of this.resultViews) {
      if (view !== this.queryView) await view.refresh()
      this.assertCurrent()
      if (view.requestState !== SparkData.RequestState.Loaded) throw view.loadingError ?? new Error('SCENARIO_VIEW_PREVIEW_QUERY: 来源链查询未完成')
    }
    this.assertCurrent()
    if (this.view.requestState !== SparkData.RequestState.Loaded) throw this.view.loadingError ?? new Error('SCENARIO_VIEW_PREVIEW_QUERY: 正式查询未完成')
  }

  private assertCurrent(): void {
    if (this.#disposed) throw new Error('SCENARIO_VIEW_PREVIEW_STALE: 预览已关闭或配置已变化')
    this.lifecycle.assertCurrent()
  }

  /** 按本次JSON参数查询；保留类型、视图默认参数、依赖过滤和分页，不写回设计配置。 */
  async query(input: DataSpacePreviewQuery): Promise<void> {
    if (this.#pending) throw new Error('SCENARIO_VIEW_PREVIEW_PENDING: 查询仍在进行')
    this.#pending = true
    try {
      this.assertCurrent()
      const scenarioId = this.runtime.call.scenarioIds[0]
      if (!scenarioId) throw new Error('SCENARIO_VIEW_PREVIEW_IDENTITY: 预览空间身份缺失')
      const context = PageRuntime.parseScenarioInputs(JSON.stringify({[scenarioId]: input.context}))[scenarioId]
      if (!context) throw new Error('SCENARIO_VIEW_PREVIEW_INPUT: 查询参数必须是JSON对象')
      if (input.pageSize !== undefined && (!Number.isSafeInteger(input.pageSize) || input.pageSize < 1 || input.pageSize > 1000)) {
        throw new Error('预览每页条数必须为1至1000的整数')
      }
      const target = this.view
      const queryConfig = input.queryConfig === undefined ? target.queryConfig : SparkData.DataViewQuery.parse(input.queryConfig)
      SparkData.DataViewQuery.validateFields(queryConfig, new Set(target.queryColumns.map(column => column.name)))
      target.queryConfig = queryConfig
      for (const [view, original] of this.#contexts) {
        if (!view.queryConfig.parentResult) view.queryContext = structuredClone({...original, ...context})
      }
      // 预览每次运行清空旧输入的结果与选择，再交回公共依赖请求链。
      for (const view of this.#contexts.keys()) view.resetState()
      const view = this.queryView
      view.page = 1
      if (input.pageSize !== undefined) view.pageSize = input.pageSize
      await this.refresh()
      this.assertCurrent()
      if (view.requestState !== SparkData.RequestState.Loaded) throw view.loadingError ?? new Error('SCENARIO_VIEW_PREVIEW_QUERY: 正式查询未完成')
    } catch (cause) {
      try {this.assertCurrent()} catch {this.dispose()}
      throw cause
    }
    finally {this.#pending = false}
  }

  /** 为现有四文件预览提供可显示快照；不输出隐藏字段或原始脱敏值。 */
  snapshot() {
    const view = this.view
    if (view.requestState !== SparkData.RequestState.Loaded) throw new Error('SCENARIO_VIEW_PREVIEW_QUERY: 尚未取得有效查询结果')
    const {total, countReported, fields, rows} = view.readSnapshot()
    return {total, countReported, fields, rows}
  }

  /** 释放预览及其运行数据；取消不改动元数据和场景文件。 */
  dispose(): void {
    if (this.#disposed) return
    this.#disposed = true; this.#unsubscribe?.(); this.#unsubscribe = undefined
    this.#session.dispose(); this.#contexts.clear()
    const listeners = [...this.#disposeListeners]
    this.#disposeListeners.clear()
    for (const listener of listeners) listener()
  }
}

function treeRelationMode(value: unknown): 'child' | 'parent' {
  if (value === 'child' || value === 'parent') return value
  throw new Error('树关系方向无效')
}

/** 当前空间内的表键、命名视图和正式模型身份。 */
type SessionSelection = Readonly<{
  /** 按所属空间定位数据表的名称。 */
  tableName: string;
  /** 在目标表内精确定位命名视图。 */
  viewId: string;
  /** 定位正式模型，独立于显示名和场景内表键。 */
  modelId: string;
  /** 绑定正式模型时采用的模型名，独立于展示标题。 */
  modelName: string
}>
/** 查询预览的命名视图目标，模型身份与文件资源身份互斥。 */
type DesignNativeViewSelection = Readonly<{
  /** 按所属空间定位数据表的名称。 */
  tableName: string;
  /** 在目标表内精确定位命名视图。 */
  viewId: string; modelId: string; modelName: string}> | Readonly<{
  /** 按所属空间定位数据表的名称。 */
  tableName: string;
  /** 在目标表内精确定位命名视图。 */
  viewId: string; fileResourceId: string}>
/** 描述预览所需的定义范围及允许缺少定义的条件。 */
type DesignDefinitionReadOptions = Readonly<{
  /** 限定未找到定义文件时能否继续装配。 */
  allowMissingDefinition?: boolean
  /** 当前预览绑定的模型标识。 */
  previewModelId?: string
  /** 确认预览仍属于原字段和查询。 */
  fieldPreviewGuard?: () => void
  /** 尚未形成正式视图的新建草稿。 */
  newViewDraft?: Readonly<{id: string; signature: string}>
  /** 核对预览是否仍指向原目标的身份。 */
  previewIdentity?: DesignNativeViewSelection
  /** 装配元数据时用于定位各声明的名称。 */
  metadataNames?: readonly string[]
}>

export async function ensureDesignDefaultFieldCatalog(gate: DesignSessionCommandGate) {
    gate.assertLive()
    const directory = gate.metadataDataSet.getView('Base_DataModel_Field', 'default')
    if (!directory || directory.hasEditingChanges() || directory.dirtyTracking.hasPendingChanges() || directory.mutating) return
    if (directory.dirtyTracking.dirtyRowIds.size) directory.discardEditingRows()
    if (directory.requestState === SparkData.RequestState.Loaded && directory.rows.length === directory.total) return
    const result = await directory.loadFromServer({allPages: true})
    gate.assertLive()
    if (!result.success || directory.rows.length !== directory.total) throw new Error('字段候选尚未完整读取或有未保存修改')
}

export function captureDesignModelFieldPreview(gate: DesignSessionCommandGate, modelId: string) {
    const scoped = gate.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')
    const viewId = scoped?.requestState === SparkData.RequestState.Loaded && scoped.queryContext['modelId'] === modelId
      && scoped.queryContext['dataSpaceId'] === gate.targetId ? 'modelFields' : 'default'
    const view = gate.metadataDataSet.getView('Base_DataModel_Field', viewId)
    if (view?.requestState !== SparkData.RequestState.Loaded || view.rows.length !== view.total
      || viewId === 'default' && (view.hasEditingChanges()
        || !view.rows.some(row => row['dataModelId'] === modelId && row['type'] === 'dataModel'))) return undefined
    if (!view.rows.length && !view.hasEditingChanges() && !view.dirtyTracking.hasPendingChanges()) return undefined
    const read = () => {
      gate.assertLive()
      if (view !== gate.metadataDataSet.getView('Base_DataModel_Field', viewId) || view.requestState !== SparkData.RequestState.Loaded
        || view.rows.length !== view.total || viewId === 'modelFields' && view.queryContext['modelId'] !== modelId
        || view.queryContext['dataSpaceId'] !== gate.targetId || view.dirtyTracking.hasPendingChanges()
        || [...gate.fieldCreates.values(), ...gate.fieldRemovals.values()].some(owner => owner.getState().pending)
        || [...gate.fieldEdits.values()].some(owner => owner.getState().status !== 'idle')) throw new Error('字段预览工作区或提交状态已变化')
      for (const other of Object.values(gate.metadataDataSet.getTable('Base_DataModel_Field')?.views ?? {})) {
        if (other !== view && (other.hasEditingChanges() || other.dirtyTracking.hasPendingChanges())) throw new Error('其他字段视图仍有草稿，不能预览')
      }
      const fields = view.rows.filter(row => viewId === 'modelFields' || row['dataModelId'] === modelId && row['type'] === 'dataModel').map(row => {
        const id = view.getPkKey(row)
        if (typeof id !== 'string' || row['dataModelId'] !== modelId) throw new Error('字段预览身份或所属模型不一致')
        return gate.getFieldEdit(id, viewId).readPreview()
      })
      if (!fields.length || new Set(fields.map(field => field.name)).size !== fields.length) throw new Error('字段预览为空或名称不唯一')
      return fields
    }
    const strictFieldGuard = viewId === 'modelFields'
    const applyProjection = (fields: ReturnType<typeof read>, target: SparkData.DataView): void => {
      const projection = target.fieldProjection.length ? target.fieldProjection : target.columns.filter(column => column.name !== '_pk').map(column => {
        const field = fields.find(candidate => candidate.name === column.name && candidate.formalOutput)
        if (!field) throw new Error('正式查询字段与预览工作区不一致，请重新读取')
        return {fieldId: field.id, source: 'resource' as const, resourceFieldId: field.id, resourceField: column.name,
          viewField: column.name, type: column.type, label: column.label ?? column.name, output: true,
          sortOrder: 0, sortDirection: null, group: 0, distinct: false, primaryKey: column.isPrimaryKey === true,
          value: '', valueFunction: '', expression: ''}
      })
      if (!projection.length || fields.some(field => field.formalOutput && !projection.some(item => item.viewField === field.name))) {
        throw new Error('正式查询字段与预览工作区不一致，请重新读取')
      }
      target.configure({fieldProjection: projection.map(item => {
        const field = fields.find(candidate => candidate.name === item.viewField)
        if (field?.id !== item.resourceFieldId || item.output !== field.formalOutput) throw new Error('正式字段身份或输出已变化，不能套用旧草稿')
        return {...item, output: field.output, label: field.label || field.name, sortOrder: 0, sortDirection: null}
      }), sortExpression: [...fields].sort((a, b) => b.order - a.order)
        .flatMap(field => field.output && field.order > 0 && field.direction !== undefined ? [{field: field.name, direction: field.direction}] : [])})
    }
    if (strictFieldGuard) {
      const fields = read(), snapshot = JSON.stringify(fields)
      const assertCurrent = () => {if (JSON.stringify(read()) !== snapshot) throw new Error('字段查询设置已变化，请重新打开预览')}
      return {assertCurrent, apply: (target: SparkData.DataView) => {assertCurrent(); applyProjection(fields, target)}}
    }
    return {assertCurrent: () => {}, apply: (target: SparkData.DataView) => applyProjection(read(), target)}
}

export function designDefinitionReadGuard(gate: DesignSessionCommandGate, options: DesignDefinitionReadOptions = {}) {
    const {allowMissingDefinition = false, previewModelId, fieldPreviewGuard, newViewDraft, previewIdentity,
      metadataNames = ['Base_DataSet', 'Base_DataModel', 'Base_DataModel_Field', 'Base_DataModel_Relation']} = options
    const generation = gate.generation
    const previewGuard = previewModelId === undefined ? undefined : gate.getModelEdit(previewModelId).capturePreview()
    const assertCurrent = (): void => {
      gate.assertOwner()
      if (newViewDraft) gate.viewMetadata.assertCleanExceptNewViewDraft(newViewDraft.id, gate.targetId)
      else gate.assertMetadataClean()
      if (newViewDraft) {
        const definitions = gate.metadataDataSet.getView('DataViewDefinition', 'default')
        const row = definitions?.rows.find(item => definitions.getPkKey(item) === newViewDraft.id)
        const draft = definitions?.getEditingRow(newViewDraft.id)
        if (!definitions || !row || !draft || !definitions.dirtyTracking.isPendingCreate(newViewDraft.id)
          || JSON.stringify(draft) !== newViewDraft.signature) throw new Error('SCENARIO_VIEW_DRAFT_STALE: 新视图草稿已变化')
      }
      previewGuard?.(); fieldPreviewGuard?.()
      if (!allowMissingDefinition || gate.definition) gate.assertProjectionClean()
      if (generation !== gate.generation || gate.file && gate.file.saveStatus !== 'idle') throw new Error('DATA_SPACE_DESIGN_SESSION_STALE: 定义已变化或保存待核验')
      const fieldDrafts = !fieldPreviewGuard && (gate.hasPendingFieldEdits() || ['default', 'modelFields']
        .some(id => gate.metadataDataSet.getView('Base_DataModel_Field', id)?.hasEditingChanges()))
      if (previewGuard && fieldDrafts) throw new Error('字段定义尚未保存，当前查询接口不支持字段结构草稿预览；请先保存或取消字段修改')
      const modelDrafts = previewGuard ? [...gate.arrayEdits.values(), ...gate.modelRenames.values()].some(owner => owner.getState().pending)
        || [...gate.modelEdits].some(([id, owner]) => id !== previewModelId && (owner.getState().pending || owner.getState().status !== 'idle'))
        : gate.hasPendingModelEdits()
      if (modelDrafts || fieldDrafts || gate.hasPendingSourceInputs()
        || gate.metadataDataSet.getTable('DataTableBindingDefinition')?.viewList.some(view => view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges() || view.mutating)
        || gate.hasPendingModelCreate() || gate.hasPendingModelSourceEdits() || gate.hasPendingModelRemovals()) throw new Error('请先处理元数据修改，再继续操作')
      for (const name of metadataNames) {
        const view = gate.metadataDataSet.getView(name, 'default')
        if (view?.requestState !== SparkData.RequestState.Loaded || view.mutating || view.rows.length !== view.total
          || view.queryContext['dataSpaceId'] !== gate.targetId || view.hasEditingChanges() && !(previewGuard && name === 'Base_DataModel')
          && !(newViewDraft && name === 'DataViewDefinition') || view.dirtyTracking.hasPendingChanges()
          && !(newViewDraft && name === 'DataViewDefinition' && view.dirtyTracking.pendingCreateIds.size === 1 && view.dirtyTracking.isPendingCreate(newViewDraft.id))) {
          throw new Error('所需元数据未完整读取或存在其他定义草稿，请先处理未保存修改')
        }
      }
      if (previewIdentity) gate.assertPreviewMetadataIdentity(previewIdentity)
    }
    assertCurrent()
    return assertCurrent
}

export function assertDesignPreviewMetadataIdentity(gate: DesignSessionCommandGate, input: DesignNativeViewSelection) {
    const space = gate.metadataDataSet.getView('Base_DataSet', 'default')
    if (!space) throw new Error('DATA_SPACE_PREVIEW_OWNER: Base_DataSet元数据视图缺失')
    const spaceRows = space.rows.filter(row => space.getPkKey(row) === gate.targetId)
    if (space.requestState !== SparkData.RequestState.Loaded || space.rows.length !== space.total || space.total !== 1
      || space.queryContext['dataSpaceId'] !== gate.targetId || spaceRows.length !== 1) {
      throw new Error('DATA_SPACE_PREVIEW_OWNER: Base_DataSet未唯一确认当前目标空间')
    }
    const spaceRow = spaceRows[0]
    if (spaceRow === undefined) throw new Error('DATA_SPACE_PREVIEW_OWNER: Base_DataSet未唯一确认当前目标空间')
    if (spaceRow['rowid'] !== gate.targetId || space.fieldAccess(spaceRow, 'rowid').read !== 'visible') {
      throw new Error('DATA_SPACE_PREVIEW_OWNER: Base_DataSet未唯一确认当前目标空间')
    }
    if ('fileResourceId' in input) return
    const models = gate.metadataDataSet.getView('Base_DataModel', 'default')
    if (!models) throw new Error('DATA_SPACE_PREVIEW_MODEL: Base_DataModel元数据视图缺失')
    const matches = models.rows.filter(row => models.getPkKey(row) === input.modelId)
    if (models.requestState !== SparkData.RequestState.Loaded || models.rows.length !== models.total
      || models.queryContext['dataSpaceId'] !== gate.targetId || matches.length !== 1) {
      throw new Error('DATA_SPACE_PREVIEW_MODEL: Base_DataModel未确认所选正式模型身份')
    }
    const model = matches[0]
    if (model === undefined) throw new Error('DATA_SPACE_PREVIEW_MODEL: Base_DataModel未确认所选正式模型身份')
    if (model['rowid'] !== input.modelId || model['dataSetId'] !== gate.targetId || model['Name'] !== input.modelName
      || ['rowid', 'dataSetId', 'Name'].some(field => models.fieldAccess(model, field).read !== 'visible')) {
      throw new Error('DATA_SPACE_PREVIEW_MODEL: Base_DataModel未确认所选正式模型身份')
    }
}

export function captureDesignNewViewPreviewDraft(gate: DesignSessionCommandGate, input: DesignNativeViewSelection) {
    const definitionView = gate.metadataDataSet.getView('DataViewDefinition', 'default')
    const draftRows = definitionView?.rows.filter(row => row['tableName'] === input.tableName && row['viewId'] === input.viewId
      && definitionView.dirtyTracking.isPendingCreate(definitionView.getPkKey(row) ?? '')) ?? []
    if (!draftRows.length) return undefined
    const row = draftRows[0]
    if (draftRows.length !== 1 || !definitionView || !row) throw new Error('SCENARIO_VIEW_DRAFT_IDENTITY: 新视图草稿身份无效')
    const id = definitionView.getPkKey(row), idKey = id === undefined ? undefined : String(id), draft = idKey === undefined ? undefined : definitionView.getEditingRow(idKey)
    if (idKey === undefined || !draft) throw new Error('SCENARIO_VIEW_DRAFT_IDENTITY: 新视图草稿身份无效')
    if (draft['dataSetId'] !== gate.targetId || draft['tableName'] !== input.tableName
      || draft['viewId'] !== input.viewId || ('fileResourceId' in input
        ? draft['dataModelId'] !== undefined || draft['dataModelName'] !== undefined
        : draft['dataModelId'] !== input.modelId || draft['dataModelName'] !== input.modelName)
      || ['dataSetId', 'tableName', 'viewId', ...('fileResourceId' in input ? [] : ['dataModelId', 'dataModelName']),
        ...Object.keys(draft).filter(key => ScenarioViewConfig.isViewProperty(key))].some(field => definitionView.fieldAccess(row, field).read !== 'visible')) {
      throw new Error('SCENARIO_VIEW_DRAFT_IDENTITY: 新视图草稿身份或读取权限无效')
    }
    const file = gate.file
    if (!file) throw new Error('SCENARIO_VIEW_FILE_MISSING: 新视图预览需要已加载的模型配置')
    const config = structuredClone(file.value.toJSON()), tables = record(config['tables'], 'tables')
    const table = tables[input.tableName]
    if (table === undefined) throw new Error('SCENARIO_VIEW_PREVIEW_VIEW: 新视图所属模型未配置')
    const views = record(record(table, 'table')['views'], 'views')
    if (Object.hasOwn(views, input.viewId)) throw new Error('SCENARIO_VIEW_DRAFT_IDENTITY: 新增视图与已保存视图冲突')
    views[input.viewId] = Object.fromEntries(Object.entries(draft).filter(([key, value]) => ScenarioViewConfig.isViewProperty(key) && value !== undefined))
    return {id: idKey, signature: JSON.stringify(draft), config: new ScenarioViewConfig(gate.targetId, JSON.stringify(config))}
}

export async function prepareDesignPreviewEligibility(gate: DesignSessionCommandGate, input: DesignNativeViewSelection) {
    try {
      const draft = gate.captureNewViewPreviewDraft(input)
      if (!draft) return false
      const newViewDraft = {id: draft.id, signature: draft.signature}
      gate.definitionReadGuard({allowMissingDefinition: true, metadataNames: [], newViewDraft})
      await gate.metadata.load(['Base_DataSet', 'Base_DataModel'])
      const assertCurrent = gate.definitionReadGuard({allowMissingDefinition: true,
        metadataNames: ['Base_DataSet', 'Base_DataModel'], newViewDraft, previewIdentity: input})
      assertCurrent()
      return true
    } catch {return false}
}

export async function openDesignSessionPreview(gate: DesignSessionCommandGate, input: DesignNativeViewSelection) {
    const draft = gate.captureNewViewPreviewDraft(input)
    const newViewDraft = draft ? {id: draft.id, signature: draft.signature} : undefined
    const assertCurrent = gate.definitionReadGuard({allowMissingDefinition: true, metadataNames: ['Base_DataSet', 'Base_DataModel'],
      previewIdentity: input, ...(newViewDraft ? {newViewDraft} : {})})
    return gate.design.openPreview({...input, scenarioId: gate.targetId}, {
      assertCurrent, ...(draft ? {configOverride: draft.config} : {}),
      subscribe: (listener: () => void) => gate.subscribePreviewGuard(assertCurrent, listener), blueprintTreeProjection: gate.blueprintTreeProjection,
    })
}

export function subscribeDesignPreviewGuard(gate: DesignSessionCommandGate, assertCurrent: () => void, listener: () => void) {
    const changed = () => {try {assertCurrent()} catch {listener()}}
    const stop = gate.metadataDataSet.onAnyViewChange({editingChanged: changed, rowsChanged: changed,
      configChanged: changed, requestStateChanged: changed, mutatingChanged: changed, cleared: changed})
    gate.previewInvalidationListeners.add(listener)
    return () => {stop(); gate.previewInvalidationListeners.delete(listener)}
}

export async function openDesignModelPreview(gate: DesignSessionCommandGate, selection: Pick<SessionSelection, 'modelId' | 'modelName'>) {
    const input = {...selection}
    await gate.ensureDefaultFieldCatalogForPreview()
    const fields = gate.captureModelFieldPreview(input.modelId)
    const guard = gate.definitionReadGuard({allowMissingDefinition: true, previewModelId: input.modelId,
      metadataNames: ['Base_DataSet', 'Base_DataModel'],
      ...(fields ? {fieldPreviewGuard: fields.assertCurrent} : {})})
    const assertCurrent = (): void => {
      guard()
      const models = gate.metadataDataSet.getView('Base_DataModel', 'default')
      const matches = models?.rows.filter(row => models.getPkKey(row) === input.modelId) ?? []
      const row = matches[0]
      if (!models || !row || matches.length !== 1 || row['rowid'] !== input.modelId || row['dataSetId'] !== gate.targetId
        || row['Name'] !== input.modelName || ['rowid', 'dataSetId', 'Name'].some(field => models.fieldAccess(row, field).read !== 'visible')) {
        throw new Error('SCENARIO_VIEW_MODEL_IDENTITY: 模型预览身份或读取权限已变化')
      }
    }
    assertCurrent()
    const preview = await gate.design.openModelPreview({...input, scenarioId: gate.targetId}, assertCurrent,
      listener => gate.subscribePreviewGuard(assertCurrent, listener))
    try {
      const view = preview.view
      const initial = gate.getModelEdit(input.modelId).readPreview(view)
      fields?.apply(view)
      view.filterExpression = initial.filterExpression
      view.queryConfig = {
        ...view.queryConfig,
        outputType: initial.outputType,
        ...(initial.outputType === 'SelfRefData' && initial.nodeId ? {
          tree: {
            keyField: initial.keyField,
            parentField: initial.parentField,
            ...(initial.hasChildrenField ? {hasChildrenField: initial.hasChildrenField} : {}),
            mode: treeRelationMode(initial.treeMode),
            nodeId: initial.nodeId,
          },
        } : {}),
      }
      assertCurrent()
      return preview
    } catch (cause) {
      preview.dispose()
      throw cause
    }
}
