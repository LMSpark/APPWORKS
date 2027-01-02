/**
 * @module app:views/features/data-platform/data-set-management/ui/data-set-auth-host
 * 职责：在授权场景原 DataView 上读取并提交目标数据空间的默认权限、功能标签和权限明细。
 * 边界：只消费本次页面实例的正式视图；保存核回执，未知结果只核原提交。
 * AI用途：跟踪授权配置的查询范围、原键回读和失败恢复。
 */
import {
  RequestState, withQueryView, type DataRow, type DataSet, type DataView,
} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {encodeAuthFields, omitFunctionOptionId, projectAuthFields, type DataSetAuthFieldRow} from './data-set-auth-fields'

const SCENARIO_ID = '70E2F859E011F351D8BC0FF0411FFBA6'
const PUBLIC_TABLE_IDS = [
  'C50CD4A8899A4415A2F4B687E234FC9D',
  'D85E82F7195C442C8B196C0B93D6174E',
  'CD6E7540CE3042EA8576E0DCD8C3D217',
] as const
const DEFAULT_PERMISSIONS = ['edit', 'visible', 'none', 'all_visible'] as const

function isDefaultPermission(value: string): boolean {
  return DEFAULT_PERMISSIONS.some(item => item === value)
}

/** 资源范围。 */
export type DataSetAuthScope = 'space' | 'public' | 'reference' | 'business'

/** 授权页资源行。 */
export type DataSetAuthResource = Readonly<{
  rowid: string
  name: string
  metaName: string
  dbName: string
  kind: 'model' | 'table'
  business: boolean
  reference: boolean
}>

function text(row: Readonly<DataRow> | undefined, field: string): string {
  const value = row?.[field]
  return typeof value === 'string' ? value.trim() : ''
}

function flag(row: Readonly<DataRow>, field: string): boolean {
  return row[field] === 1 || row[field] === true
}

function pk(view: DataView, row: DataRow): string | number {
  const id = view.getPkKey(row)
  if (id === undefined) throw new Error('原记录主键不可读')
  return id
}

function rowById(view: DataView, id: string | number): DataRow | undefined {
  return view.rows.find(item => view.getPkKey(item) === id)
}

async function addedRow(view: DataView, data: Partial<DataRow>): Promise<DataRow> {
  const before = new Set(view.rows.flatMap(row => {
    const id = view.getPkKey(row)
    return id === undefined ? [] : [id]
  }))
  const created = await view.addRow(data)
  if ('success' in created && created.success === false) {
    throw created.error instanceof Error ? created.error : new Error(
      typeof created.message === 'string' && created.message ? created.message : '新增记录未确认',
    )
  }
  if (!('success' in created)) {
    const id = view.getPkKey(created)
    const row = id === undefined ? undefined : rowById(view, id)
    if (row) return row
  }
  const added = view.rows.filter(row => {
    const id = view.getPkKey(row)
    return id !== undefined && !before.has(id)
  })
  if (added.length === 1 && added[0]) return added[0]
  throw new Error('新增记录缺少原生身份')
}

async function readView(view: DataView, title: string): Promise<void> {
  if (view.requestState === RequestState.Loading || view.requestState === RequestState.Preparing) {
    throw new Error(`${title}仍在读取，不能改写本次查询`)
  }
  const result = await view.requestRefresh({defer: false})
  if (!result.success || result.refreshStatus !== 'read') {
    throw view.loadingError ?? new Error(typeof result.message === 'string' && result.message ? result.message : `${title}查询未完成`)
  }
}

/** 一次授权页调用持有的原查询与提交状态。 */
export class DataSetAuthHost {
  readonly scenarioId = SCENARIO_ID
  readonly #runtime: PageRuntime
  readonly #dataSet: DataSet
  readonly targetId: string
  #publicTables: DataSetAuthResource[] = []

  constructor(runtime: PageRuntime, targetId: string) {
    const id = targetId.trim()
    if (!id || id !== targetId) throw new Error('数据空间授权缺少正式目标身份')
    const dataSet = runtime.getDataSet(SCENARIO_ID)
    if (!dataSet) throw new Error('数据空间授权缺少正式场景')
    this.#runtime = runtime
    this.#dataSet = dataSet
    this.targetId = id
  }

  view(modelName: string): DataView {
    const view = this.#runtime.resolveView(`${SCENARIO_ID}@${modelName}@default`)
    if (!view) throw new Error(`数据空间授权缺少正式视图 ${modelName}`)
    return view
  }

  hasPending(): boolean {
    return this.#runtime.isDirty || this.writableViews().some(view => view.hasUnconfirmedSave)
  }

  unconfirmed(): boolean {
    return this.writableViews().some(view => view.hasUnconfirmedSave)
  }

  writableViews(): DataView[] {
    return ['Base_DataSet_Config', '_Base_FunctionNode', 'Base_FunctionDetail', 'FunctionNodeAuth'].map(name => this.view(name))
  }

  spaceName(): string {
    const rows = this.view('Base_DataSet').rows
    return rows.length === 1 ? text(rows[0], 'Name') || this.targetId : this.targetId
  }

  configRow(): DataRow | undefined {
    const rows = this.view('Base_DataSet_Config').rows
    if (rows.length > 1) throw new Error('默认权限配置不是唯一记录')
    return rows[0]
  }

  defaultPermission(): string {
    return text(this.configRow(), 'DefaultPermission')
  }

  nodes(): readonly DataRow[] {
    return this.view('_Base_FunctionNode').rows
  }

  resources(scope: DataSetAuthScope): DataSetAuthResource[] {
    if (scope === 'public') return this.#publicTables
    const models = this.view('Base_DataModel').rows.map(row => ({
      rowid: text(row, 'rowid'),
      name: text(row, 'Name') || text(row, 'MetaName') || text(row, 'rowid'),
      metaName: text(row, 'MetaName') || text(row, 'Name'),
      dbName: text(row, 'DbName'),
      kind: 'model' as const,
      business: flag(row, 'IsBusiness') || flag(row, 'IsBusinessMain'),
      reference: !flag(row, 'IsBusiness') && !flag(row, 'IsBusinessMain'),
    })).filter(item => item.rowid && item.metaName)
    if (scope === 'business') return models.filter(item => item.business)
    if (scope === 'reference') return models.filter(item => item.reference)
    return models
  }

  fieldCatalog(resource: DataSetAuthResource): ReadonlyArray<Readonly<{name: string; label: string}>> {
    if (resource.kind === 'table') {
      return this.view('Base_TblField').rows.map(row => ({
        name: text(row, 'enname'),
        label: text(row, 'cnname') || text(row, 'enname'),
      })).filter(item => item.name)
    }
    return this.view('Base_DataModel_Field').rows.map(row => ({
      name: text(row, 'Name'),
      label: text(row, 'description') || text(row, 'AsName') || text(row, 'Name'),
    })).filter(item => item.name)
  }

  detailRow(): DataRow | undefined {
    const rows = this.view('Base_FunctionDetail').rows
    if (rows.length > 1) throw new Error('权限明细不是唯一记录')
    return rows[0]
  }

  fieldRows(resource: DataSetAuthResource): DataSetAuthFieldRow[] {
    return projectAuthFields(this.fieldCatalog(resource), this.detailRow())
  }

  async load(): Promise<void> {
    const space = this.view('Base_DataSet')
    const config = this.view('Base_DataSet_Config')
    const nodes = this.view('_Base_FunctionNode')
    const models = this.view('Base_DataModel')
    const auths = this.view('FunctionNodeAuth')
    const menus = this.view('Base_DataMenu')
    for (const view of [space, config, nodes, models, auths]) {
      view.queryContext = {...view.queryContext, dataSetId: this.targetId}
    }
    await readView(space, '目标数据空间')
    if (space.rows.length !== 1 || text(space.rows[0], 'rowid') !== this.targetId) {
      throw new Error('目标数据空间不可唯一读取')
    }
    await readView(config, '默认权限')
    this.configRow()
    await readView(nodes, '功能标签')
    await readView(models, '资源模型')
    await readView(auths, '功能授权')
    await readView(menus, '公共数据目录')
    await this.#loadPublicTables()
  }

  async selectResource(resource: DataSetAuthResource): Promise<void> {
    if (resource.kind === 'table') {
      const fields = this.view('Base_TblField')
      fields.queryContext = {...fields.queryContext, tableId: resource.rowid}
      await readView(fields, '公共表字段')
      return
    }
    const fields = this.view('Base_DataModel_Field')
    fields.queryContext = {...fields.queryContext, modelId: resource.rowid}
    await readView(fields, '模型字段')
  }

  async selectDetail(functionNodeId: string, resource: DataSetAuthResource): Promise<void> {
    await this.selectResource(resource)
    const detail = this.view('Base_FunctionDetail')
    detail.queryContext = {...detail.queryContext, functionNodeId, modelMetaName: resource.metaName}
    await readView(detail, '权限明细')
    this.detailRow()
  }

  async ensureConfig(permission: string): Promise<DataRow> {
    if (!isDefaultPermission(permission) && permission !== this.defaultPermission()) {
      throw new Error('默认权限取值无效')
    }
    const view = this.view('Base_DataSet_Config')
    const current = this.configRow()
    if (current) {
      if (view.editActionState(current) !== 'enabled') throw new Error('当前查询不允许修改默认权限')
      return view.updateEditingValue(pk(view, current), 'DefaultPermission', permission)
    }
    if (view.addActionState() !== 'enabled') throw new Error('当前查询不允许新增默认权限')
    return addedRow(view, {dataSetId: this.targetId, DefaultPermission: permission})
  }

  async createNode(name: string): Promise<DataRow> {
    const title = name.trim()
    if (!title) throw new Error('功能名称不能为空')
    const view = this.view('_Base_FunctionNode')
    if (view.addActionState() !== 'enabled') throw new Error('当前查询不允许新增功能标签')
    return addedRow(view, {Nodetext: title, prowid: this.targetId})
  }

  renameNode(row: DataRow, name: string): void {
    const title = name.trim()
    if (!title) throw new Error('功能名称不能为空')
    const view = this.view('_Base_FunctionNode')
    if (!view.rows.includes(row) || view.editActionState(row) !== 'enabled') throw new Error('原功能标签不可编辑')
    view.updateEditingValue(pk(view, row), 'Nodetext', title)
  }

  deleteNode(row: DataRow): void {
    const view = this.view('_Base_FunctionNode')
    const id = text(row, 'rowid')
    if (!id || !view.rows.includes(row) || view.deleteActionState(row) !== 'enabled') {
      throw new Error('原功能标签不可删除')
    }
    const auths = this.view('FunctionNodeAuth')
    for (const auth of auths.rows) {
      const next = omitFunctionOptionId(auth['functionoption'], id)
      if (!next.removed) continue
      if (auths.editActionState(auth) !== 'enabled') throw new Error('当前查询不允许改写功能授权选项')
      auths.updateEditingValue(pk(auths, auth), 'functionoption', next.functionoption)
    }
    if (!view.deleteRowById(pk(view, row))) throw new Error('原功能标签删除未进入本次草稿')
  }

  async ensureDetail(functionNodeId: string, resource: DataSetAuthResource): Promise<DataRow> {
    const view = this.view('Base_FunctionDetail')
    const current = this.detailRow()
    if (current) return current
    if (view.addActionState() !== 'enabled') throw new Error('当前查询不允许新增权限明细')
    return addedRow(view, {
      FunId: functionNodeId, ConName: resource.metaName, DbName: resource.dbName, allowAddData: 0,
    })
  }

  applyFields(detail: DataRow, rows: readonly DataSetAuthFieldRow[]): void {
    const view = this.view('Base_FunctionDetail')
    view.updateEditingValues(pk(view, detail), encodeAuthFields(rows))
  }

  async save(): Promise<void> {
    if (this.unconfirmed()) throw new Error('原保存结果待核验，不能重复提交')
    const views = this.writableViews().filter(view => view.dirtyTracking.hasPendingChanges() || view.hasEditingChanges())
    if (!views.length) throw new Error('本次没有待保存的授权变更')
    const result = await this.#dataSet.saveChanges({
      views: views.map(view => ({tableName: view.tableName, viewId: view.viewId})),
    })
    if (!result.success) throw result.error ?? new Error(typeof result.message === 'string' && result.message ? result.message : '授权保存未确认')
    await this.load()
  }

  async verifyOriginal(): Promise<void> {
    const journal = this.#dataSet.saveJournal
    const batchId = journal.batchId
    if (!batchId || !this.unconfirmed()) throw new Error('没有待核验的原保存')
    const views = this.writableViews()
    const result = await this.#dataSet.verifySaveJournalAndRead({batchId, receiptViews: views, readbackViews: views})
    if (result.settlement !== 'confirmed') {
      throw new Error(result.settlement === 'not-applied' ? '原保存结果已确认未生效' : '原保存结果仍未确认')
    }
    await this.load()
  }

  async #loadPublicTables(): Promise<void> {
    const ids = new Set<string>(PUBLIC_TABLE_IDS)
    for (const row of this.view('Base_DataMenu').rows) {
      const id = text(row, 'DataId')
      if (id) ids.add(id)
    }
    const tables = this.view('_Base_TblList')
    const found: DataSetAuthResource[] = []
    for (const id of ids) {
      await withQueryView(tables, 'publicTable', async view => {
        view.filterExpression = {field: 'rowid', operator: 'eq', value: id}
        const result = await view.requestRefresh({defer: false})
        if (!result.success || result.refreshStatus !== 'read') {
          throw view.loadingError ?? new Error('公共表查询未完成')
        }
        if (view.rows.length !== 1 || text(view.rows[0], 'rowid') !== id) return
        const row = view.rows[0]
        if (!row) return
        found.push({
          rowid: id,
          name: text(row, 'tblname') || id,
          metaName: text(row, 'tblname') || id,
          dbName: text(row, 'dbid'),
          kind: 'table',
          business: false,
          reference: false,
        })
      })
    }
    this.#publicTables = found
  }
}
