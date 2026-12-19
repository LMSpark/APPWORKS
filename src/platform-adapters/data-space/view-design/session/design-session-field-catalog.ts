/**
 * @module lowcode/data-space/view-design/session/design-session-field-catalog
 * 职责：读取模型列、视图投影和过滤函数所需字段。
 * 边界：异步结果只属于原文件和选择快照。
 * AI用途：按正式模型或文件资源身份读取字段，区分模型列和视图输出。
 */
import { DataSpaceDesignApi } from '@/platform-adapters/api'
import * as SparkData from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'
import type { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import { LowcodeDataSpaceViewFields } from '../view-fields'
import { LowcodeModelRelationAdapter } from '../../lowcode-model-relation-adapter'
import type { DesignSessionFormalModel, NativeViewSelection, PageDataSpaceViewModelInput, SessionSelection } from '../view-design-types'
import type { LowcodeDataSpaceMetadata } from '../../metadata'

/** 在原空间读取模型和当前文件，跟踪模型字段的在途任务。 */
export type DesignSessionFieldCatalogHost = Readonly<{
  /** 核对当前对象仍由发起操作的实例持有。 */
  assertOwner(): void
  /** 定位被设计的目标对象，不能用元数据场景标识替代。 */
  targetId: string
  /** 承载设计元数据的空间，独立于被设计的目标空间。 */
  metadataDataSet: SparkData.DataSet
  /** 取得当前场景对应的定义文件。 */
  getFile(): ScenarioViewFile | null
  /** 为本次设计提供正式模型与字段信息的元数据。 */
  metadata: LowcodeDataSpaceMetadata
  /** 跟踪各模型的字段装载，隔离迟到结果。 */
  modelFieldReads: Map<string, {key: string; model?: DesignSessionFormalModel; columns?: readonly SparkData.DataColumn[]; task: Promise<readonly SparkData.DataColumn[]>}>
  /** 按正式标识定位当前模型记录。 */
  readModel(input: PageDataSpaceViewModelInput): Promise<DesignSessionFormalModel>
}>

/** 在字段目录宿主上补充按场景表读取模型列的能力。 */
export type DesignSessionFieldCatalogReadHost = DesignSessionFieldCatalogHost & Readonly<{
  /** 读取指定模型的列声明。 */
  readModelColumns(tableName: string): Promise<readonly SparkData.DataColumn[]>
}>

export function designSessionFieldCatalogReadHost(host: DesignSessionFieldCatalogHost): DesignSessionFieldCatalogReadHost {
  return {...host, readModelColumns: tableName => designSessionReadModelColumns(host, tableName)}
}

export async function designSessionLoadQueryPlanFields(
  host: DesignSessionFieldCatalogReadHost,
  input: Pick<SessionSelection, 'tableName' | 'modelId' | 'modelName'>,
): Promise<Readonly<{outputColumns: readonly SparkData.DataColumn[]; filterColumns: readonly SparkData.DataColumn[]; context: SparkData.DataViewFilterFunctionContext}>> {
  host.assertOwner()
  const snapshot = designSessionModelFieldSnapshot(host, input.tableName)
  if (snapshot.input?.modelId !== input.modelId || snapshot.input.modelName !== input.modelName) throw Error('子计划字段目录正式模型身份不一致')
  const assertCurrent = (): void => {
    host.assertOwner()
    const current = designSessionModelFieldSnapshot(host, input.tableName)
    if (current.file !== snapshot.file || current.key !== snapshot.key) throw Error('子计划字段目录模型身份已变化')
  }
  const columns = await host.readModelColumns(input.tableName)
  assertCurrent()
  const model = host.modelFieldReads.get(input.tableName)?.model
  if (!model) throw Error('子计划字段目录正式模型读取未完成')
  const fields = new Set(DataSpaceDesignApi.resolveFields(model).map(field => field.canonicalName))
  const outputs = new Set(DataSpaceDesignApi.resolveOutputFields(model).map(field => field.canonicalName))
  const filterColumns = columns.filter(column => fields.has(column.name))
  const context = await designSessionReadFilterContext(host, {input, assertCurrent, currentColumns: filterColumns})
  assertCurrent()
  return {filterColumns, outputColumns: filterColumns.filter(column => outputs.has(column.name)), context}
}

export function designSessionModelFieldSnapshot(host: DesignSessionFieldCatalogHost, tableName: string) {
  host.assertOwner()
  const file = host.getFile(), tables = file?.value.toJSON()['tables']
  let table = isRecord(tables) ? tables[tableName] : undefined
  if (table === undefined) {
    // 首个视图尚未保存时，模型绑定只从原定义SparkData.DataView的新增记录读取，不另存绑定草稿。
    const definitions = host.metadataDataSet.getView('DataViewDefinition', 'default')
    const pending = definitions?.rows.filter(row => row['tableName'] === tableName).map(row => {
      const key = definitions.getPkKey(row), draft = key === undefined ? undefined : definitions.getEditingRow(key)
      if (key === undefined || !definitions.dirtyTracking.isPendingCreate(key) || draft?.['dataSetId'] !== host.targetId
        || draft['tableName'] !== tableName || typeof draft['dataModelId'] !== 'string' || typeof draft['dataModelName'] !== 'string'
        || ['dataSetId', 'tableName', 'dataModelId', 'dataModelName'].some(field => definitions.fieldAccess(row, field).read !== 'visible')) {
        throw new Error('字段目录新增绑定身份不可确认')
      }
      return {modelId: draft['dataModelId'], modelName: draft['dataModelName']}
    }) ?? []
    const binding = pending[0]
    if (binding && pending.every(item => item.modelId === binding.modelId && item.modelName === binding.modelName)) table = {modelBinding: binding}
  }
  const binding = isRecord(table) ? table['modelBinding'] : undefined
  if (file && isRecord(table) && table['resourceType'] === 'file' && binding === undefined) {
    // 文件模型以正式声明的资源及字段为真源，不伪造数据库模型身份或补查Base_DataModel_Field。
    return {file, table, input: undefined, sourceName: undefined, key: JSON.stringify([tableName, table['resourceId'], table['columns']])}
  }
  const modelId = isRecord(binding) ? binding['modelId'] : undefined
  const modelName = isRecord(binding) ? binding['modelName'] : undefined
  if (!isRecord(table) || typeof modelId !== 'string' || typeof modelName !== 'string') {
    throw new Error(file ? '字段目录绑定与正式模型不一致' : '尚无视图文件')
  }
  const input = {scenarioId: host.targetId, modelId, modelName}
  const models = host.metadataDataSet.getView('Base_DataModel', 'default')
  const matches = models?.rows.filter(row => row['rowid'] === input.modelId) ?? [], model = matches[0]
  if (models?.requestState !== SparkData.RequestState.Loaded
    || models.queryContext['dataSpaceId'] !== host.targetId || models.dataTable?.modelBinding?.modelName !== 'Base_DataModel'
    || !model || matches.length !== 1 || model['Name'] !== input.modelName || model['dataSetId'] !== host.targetId
    || ['rowid', 'dataSetId', 'Name', 'MetaName'].some(field => models.fieldAccess(model, field).read !== 'visible')) {
    throw new Error('字段目录模型身份不可确认')
  }
  return {file, table, input, sourceName: model['MetaName'], key: JSON.stringify([tableName, input, model, table['columns']])}
}

export function designSessionViewFieldSnapshot(host: DesignSessionFieldCatalogHost, input: NativeViewSelection) {
  const snapshot = designSessionModelFieldSnapshot(host, input.tableName)
  const fileModel = 'fileResourceId' in input
  if (fileModel ? snapshot.input !== undefined || snapshot.table['resourceId'] !== input.fileResourceId
    : snapshot.input?.modelId !== input.modelId || snapshot.input.modelName !== input.modelName) throw new Error('字段目录模型身份不可确认')
  const view = host.metadataDataSet.getView('DataViewDefinition', 'default')
  const rows = view?.rows.filter(row => row['tableName'] === input.tableName && row['viewId'] === input.viewId) ?? [], row = rows[0]
  const rowKey = row && view?.getPkKey(row), definition = rowKey === undefined ? undefined : view?.getEditingRow(rowKey)
  if (!view || !row || rows.length !== 1 || definition?.['dataSetId'] !== host.targetId
    || (fileModel ? definition['dataModelId'] !== undefined || definition['dataModelName'] !== undefined : definition['dataModelId'] !== input.modelId || definition['dataModelName'] !== input.modelName)
    || ['dataSetId', ...fileModel ? [] : ['dataModelId', 'dataModelName'], 'tableName', 'viewId', 'fieldProjection', 'treeConfig', 'queryConfig'].some(field => view.fieldAccess(row, field).read !== 'visible')) {
    throw new Error('字段目录视图身份不可确认')
  }
  const projection = Object.fromEntries(['fieldProjection', 'treeConfig', 'queryConfig'].map(key => [key, definition[key]]))
  return {...snapshot, projection,
    // Save-state generations guard writes, not column identity. Real definition/model invalidation
    // already clears the catalog and pending read; query edits/receipts must not discard either.
    key: JSON.stringify([input, snapshot.key, projection['fieldProjection']])}
}

export async function designSessionReadModelColumns(host: DesignSessionFieldCatalogHost, tableName: string): Promise<readonly SparkData.DataColumn[]> {
  const snapshot = designSessionModelFieldSnapshot(host, tableName), previous = host.modelFieldReads.get(tableName)
  if (previous?.key === snapshot.key) return previous.task
  const pending: {key: string; model?: DesignSessionFormalModel; columns?: readonly SparkData.DataColumn[]; task: Promise<readonly SparkData.DataColumn[]>} = {key: snapshot.key, task: Promise.resolve([])}
  host.modelFieldReads.set(tableName, pending)
  pending.task = (async () => {
    if (!snapshot.input) {
      const table = SparkData.DataTable.fromJson({tableName, ...snapshot.table, views: {default: {autoLoad: false}}})
      try {pending.columns = Object.freeze(table.columns.filter(column => column.name !== '_pk').map(column => Object.freeze({...column})))}
      finally {table.destroy()}
      return pending.columns
    }
    const model = await host.readModel(snapshot.input)
    if (host.modelFieldReads.get(tableName) !== pending || designSessionModelFieldSnapshot(host, tableName).key !== snapshot.key || host.getFile() !== snapshot.file) throw new Error('字段目录读取已过期')
    if (model.id !== snapshot.input.modelId || model.metaName !== snapshot.input.modelName || model.sourceName !== snapshot.sourceName) throw new Error('字段目录正式模型身份已变化')
    const columns = LowcodeDataSpaceViewFields.columns(model, snapshot.table['columns'], tableName).filter(column => column.name !== '_pk')
    pending.model = model
    pending.columns = Object.freeze(columns.map(column => Object.freeze(column)))
    return pending.columns
  })()
  try {return await pending.task} catch (cause) {
    if (host.modelFieldReads.get(tableName) === pending) host.modelFieldReads.delete(tableName)
    throw cause
  }
}

export async function designSessionLoadRelationFields(host: DesignSessionFieldCatalogReadHost, rowKey: string | number): Promise<Readonly<{columns: readonly SparkData.DataColumn[]; context: SparkData.DataViewFilterFunctionContext}>> {
  host.assertOwner()
  const file = host.getFile(), originalText = file?.getText()
  const view = host.metadataDataSet.getView('DataResourceRelationDefinition')
  const row = view?.getEditingRow(rowKey)
  const parent = row?.['parentTable'], child = row?.['childTable']
  const assertCurrent = (): void => {
    host.assertOwner()
    const current = view?.getEditingRow(rowKey)
    if (!file || host.getFile() !== file || file.getText() !== originalText || !view
      || current?.['dataSetId'] !== host.targetId || current['parentTable'] !== parent || current['childTable'] !== child
      || ['dataSetId', 'parentTable', 'childTable', 'filterExpression'].some(field => view.fieldAccess(current, field).read !== 'visible')) {
      throw new Error('关系字段目录身份已失效，请重新选择关系')
    }
  }
  assertCurrent()
  if (typeof parent !== 'string' || typeof child !== 'string' || !parent || !child) throw new Error('请选择当前空间已绑定的父模型和子模型；原条件保留，保存前重新校验')
  const tables = file?.value.toJSON()['tables']
  if (!isRecord(tables)) throw new Error('关系字段目录缺少模型绑定')
  // Validate catalogue identity before issuing any read, including models offered to value functions.
  const snapshots = Object.keys(tables).map(tableName => ({tableName, ...designSessionModelFieldSnapshot(host, tableName)}))
  const assertCatalogCurrent = (): void => {
    assertCurrent()
    if (snapshots.some(snapshot => designSessionModelFieldSnapshot(host, snapshot.tableName).key !== snapshot.key)) throw new Error('关系字段目录模型身份已变化')
  }
  const [parentColumns, childColumns] = await Promise.all([host.readModelColumns(parent), host.readModelColumns(child)])
  assertCatalogCurrent()
  const fields = (columns: readonly SparkData.DataColumn[]) => columns.map(column => ({name: column.name, label: column.label ?? column.name}))
  const parameters = host.metadataDataSet.getView('Base_DataSet', 'default')
  const spaceRow = parameters?.rows.find(item => parameters.getPkKey(item) === host.targetId)
  const inputParams = spaceRow && parameters?.fieldAccess(spaceRow, 'inputParams').read === 'visible'
    ? DataSpaceDesignApi.readInputParameters({value: spaceRow['inputParams'], editable: true}).map(item => {
      const name = item['Name']
      if (typeof name !== 'string') throw new Error('空间参数名称无效')
      return {label: name, value: name}
    }) : []
  const context = SparkData.DataViewFilter.editorContext({inputParams,
    relatedFields: parentColumns.flatMap(column => [{label: column.name, value: column.name}, {label: `${parent}.${column.name}`, value: `${parent}.${column.name}`}]),
    tables: snapshots.map(snapshot => {
      const cached = host.modelFieldReads.get(snapshot.tableName)
      const columns = cached?.key === snapshot.key ? cached.columns : undefined
      return {name: snapshot.tableName, ...(columns ? {fields: fields(columns)} : {}), loadFields: async () => {
        assertCurrent()
        if (designSessionModelFieldSnapshot(host, snapshot.tableName).key !== snapshot.key) throw new Error('关系字段目录模型身份已变化')
        const result = await host.readModelColumns(snapshot.tableName)
        assertCurrent()
        return fields(result)
      }}
    })})
  const filter = SparkData.DataViewFilter.parse(row['filterExpression'])
  const resolved = filter.ok ? await filter.value.loadEditorContext(context) : context
  assertCatalogCurrent()
  return {columns: childColumns.flatMap(column => [column, {...column, name: `${child}.${column.name}`}]), context: resolved}
}

/** 指定过滤表达式所依赖的模型或文件身份及读取期间的有效性检查。 */
export type DesignSessionReadFilterContextCommand = Readonly<{
  /** 当前编辑流程接收的输入或来源视图。 */
  input: Pick<SessionSelection, 'modelId' | 'modelName'> & {tableName?: string} | Readonly<{tableName: string; fileResourceId: string}>
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent(): void
  /** 按当前选中模型解析列声明。 */
  currentColumns?: readonly SparkData.DataColumn[]
}>

export async function designSessionReadFilterContext(
  host: DesignSessionFieldCatalogReadHost,
  command: DesignSessionReadFilterContextCommand,
): Promise<SparkData.DataViewFilterFunctionContext> {
  const {input, assertCurrent, currentColumns} = command
  const file = host.getFile(), text = file?.getText()
  const check = (): void => {
    assertCurrent()
    if (host.getFile() !== file || file?.getText() !== text) throw new Error('函数目录配置已变化')
  }
  check()
  if (file && !file.value.usesNativeResourceRelations) await host.metadata.load(['Base_DataModel_Relation'])
  check()
  const tables = file?.value.toJSON()['tables']
  const entries = isRecord(tables) ? Object.entries(tables) : []
  if (input.tableName !== undefined && !entries.some(([name]) => name === input.tableName)) {
    entries.push([input.tableName, designSessionModelFieldSnapshot(host, input.tableName).table])
  }
  const matches = entries.filter(([name, table]) => 'fileResourceId' in input ? name === input.tableName
    : isRecord(table) && isRecord(table['modelBinding']) && table['modelBinding']['modelId'] === input.modelId)
  if (matches.length > 1 || !currentColumns && matches.length !== 1) throw new Error('视图函数目录模型绑定不唯一')
  const ownTable = matches[0]?.[0]
  if (ownTable) {
    const own = designSessionModelFieldSnapshot(host, ownTable)
    if ('fileResourceId' in input ? own.input !== undefined || own.table['resourceId'] !== input.fileResourceId
      : own.input?.modelId !== input.modelId || own.input.modelName !== input.modelName) throw new Error('视图函数目录模型身份不可确认')
  }
  const adapter = new LowcodeModelRelationAdapter()
  const bindings = new Map(entries.flatMap(([name, table]) => isRecord(table) && isRecord(table['modelBinding'])
    && typeof table['modelBinding']['modelId'] === 'string' ? [[name, {id: table['modelBinding']['modelId']}] as const] : []))
  const relations = file?.value.resolveResourceRelationEndpoints(file.value.usesNativeResourceRelations
    ? [] : adapter.endpoints(adapter.readMetadataEndpoints(host.metadataDataSet, host.targetId), bindings)) ?? []
  const names = ownTable ? [ownTable] : [], visited = new Set(names)
  for (const child of names) for (const relation of relations) {
    if (relation.childTable !== child || visited.has(relation.parentTable)) continue
    designSessionModelFieldSnapshot(host, relation.parentTable)
    names.push(relation.parentTable); visited.add(relation.parentTable)
  }
  const snapshots = (currentColumns ? names.slice(1) : names).map(tableName => ({tableName, ...designSessionModelFieldSnapshot(host, tableName)}))
  const columns = await Promise.all(snapshots.map(snapshot => host.readModelColumns(snapshot.tableName)))
  check()
  if (snapshots.some(snapshot => designSessionModelFieldSnapshot(host, snapshot.tableName).key !== snapshot.key)) throw new Error('视图函数目录模型身份已变化')
  const fields = (items: readonly SparkData.DataColumn[]) => items.filter(column => column.name !== '_pk' && !column.isComputed && !column.computeExpression)
    .map(column => ({name: column.name, label: column.label ?? column.name}))
  const directory = [...currentColumns ? [{name: 'fileResourceId' in input ? input.tableName : input.modelName, fields: fields(currentColumns)}] : [], ...snapshots.map((snapshot, index) => {
    const items = columns[index]
    if (!items) throw new Error('视图函数目录字段读取未完成')
    const model = host.modelFieldReads.get(snapshot.tableName)?.model
    if (snapshot.input && !model) throw new Error('视图函数目录正式模型读取未完成')
    const outputs = model ? new Set(DataSpaceDesignApi.resolveOutputFields(model).map(field => field.canonicalName)) : undefined
    return {name: snapshot.input?.modelName ?? snapshot.tableName, fields: fields(outputs ? items.filter(column => outputs.has(column.name)) : items)}
  })]
  return SparkData.DataViewFilter.editorContext({
    tables: directory,
    relatedFields: directory.flatMap((table, index) => index === 0 ? [] : table.fields.map(field => ({
      label: `${table.name}.${field.label}`, value: `${table.name}.${field.name}`,
    }))),
  })
}

export async function designSessionReadViewFieldCatalog(host: DesignSessionFieldCatalogReadHost, input: NativeViewSelection) {
  const snapshot = designSessionViewFieldSnapshot(host, input)
  await host.readModelColumns(input.tableName)
  const model = host.modelFieldReads.get(input.tableName)?.model
  if (designSessionViewFieldSnapshot(host, input).key !== snapshot.key || host.getFile() !== snapshot.file) throw new Error('字段目录读取已过期')
  let catalog: ReturnType<typeof LowcodeDataSpaceViewFields.project>
  if ('fileResourceId' in input) {
    const table = SparkData.DataTable.fromJson({tableName: input.tableName, ...snapshot.table, views: {default: {}, [input.viewId]: snapshot.projection}})
    try {
      const view = table.getOrCreateView(input.viewId)
      catalog = {columns: [...view.columns], selectionColumns: LowcodeDataSpaceViewFields.selectionColumns(view), primaryKeys: [...view.effectivePkFields]}
    } finally {table.destroy()}
  } else {
    if (model?.id !== input.modelId || model.metaName !== input.modelName || model.sourceName !== snapshot.sourceName) throw new Error('字段目录正式模型身份已变化')
    catalog = LowcodeDataSpaceViewFields.project({
      model, tableName: input.tableName, configured: snapshot.table['columns'], viewId: input.viewId, definition: snapshot.projection,
    })
  }
  return {snapshot, catalog}
}