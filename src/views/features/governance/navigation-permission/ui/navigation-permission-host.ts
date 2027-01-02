/**
 * @module app:views/features/governance/navigation-permission/ui/navigation-permission-host
 * 职责：在导航权限场景原 DataView 上读取导航树、功能选项和授权行，并提交 FunctionNodeAuth。
 * 边界：只消费本次页面实例的正式视图；保存核回执，未知结果只核原提交。
 * AI用途：跟踪导航节点绑定空间、授权查询范围和原键回读。
 */
import {
  RequestState, withQueryView, type DataRow, type DataSet, type DataView,
} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {
  emptyAuthDraft, encodeAuthDraft, projectAuthDraft, type NavigationAuthDraft, type NavigationGrantType,
} from './navigation-permission-grants'

const SCENARIO_ID = '3074BAF05FB59C2E0CB879C126A49989'
const PERSON_SCENARIO_ID = '4138A7C47ECB96EA85CA61A8A8B7191F'

function text(row: Readonly<DataRow> | undefined, field: string): string {
  const value = row?.[field]
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''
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

/** 一次导航权限页调用持有的原查询与提交状态。 */
export class NavigationPermissionHost {
  readonly scenarioId = SCENARIO_ID
  readonly personScenarioId = PERSON_SCENARIO_ID
  readonly #runtime: PageRuntime
  readonly #dataSet: DataSet
  #nodeId = ''
  #pageId = ''
  #funCode = ''
  #people: Array<Readonly<{id: string; name: string}>> = []
  #hosts: Array<Readonly<{id: string; name: string}>> = []
  #hostMessage = ''

  constructor(runtime: PageRuntime) {
    const dataSet = runtime.getDataSet(SCENARIO_ID)
    if (!dataSet) throw new Error('导航权限缺少正式场景')
    this.#runtime = runtime
    this.#dataSet = dataSet
  }

  view(modelName: string, viewId = 'default', scenarioId = SCENARIO_ID): DataView {
    const view = this.#runtime.resolveView(`${scenarioId}@${modelName}@${viewId}`)
    if (!view) throw new Error(`导航权限缺少正式视图 ${modelName}@${viewId}`)
    return view
  }

  hasPending(): boolean {
    const auth = this.view('FunctionNodeAuth')
    return this.#runtime.isDirty || auth.hasUnconfirmedSave
  }

  unconfirmed(): boolean {
    return this.view('FunctionNodeAuth').hasUnconfirmedSave
  }

  nodes(): readonly DataRow[] {
    return this.view('Base_NavigationInfo').rows
  }

  node(rowid: string): DataRow | undefined {
    return this.nodes().find(row => text(row, 'rowid') === rowid)
  }

  pageId(): string {
    return this.#pageId
  }

  funCode(): string {
    return this.#funCode
  }

  functionOptions(): readonly DataRow[] {
    return this.view('_Base_FunctionNode').rows
  }

  optionIds(): string[] {
    return this.functionOptions().map(row => text(row, 'rowid')).filter(Boolean)
  }

  grantTypes(): ReadonlyArray<Readonly<{value: string; label: string}>> {
    return this.view('授权对象类型').rows.map(row => ({value: text(row, 'val'), label: text(row, 'txt') || text(row, 'val')}))
      .filter(item => item.value)
  }

  ranks(): ReadonlyArray<Readonly<{value: string; label: string}>> {
    return this.view('pt_depRank').rows.map(row => ({value: text(row, 'val'), label: text(row, 'txt') || text(row, 'val')}))
      .filter(item => item.value)
  }

  categories(): readonly DataRow[] {
    return this.view('RoleCategories').rows
  }

  roles(): readonly DataRow[] {
    return this.view('Base_RoleInfo').rows
  }

  departments(): readonly DataRow[] {
    return this.view('Base_DepartInfo').rows
  }

  jobs(): readonly DataRow[] {
    return this.view('Base_JobInfo').rows
  }

  fields(): readonly DataRow[] {
    return this.view('Base_DataModel_Field').rows
  }

  people(): ReadonlyArray<Readonly<{id: string; name: string}>> {
    return this.#people
  }

  hosts(): ReadonlyArray<Readonly<{id: string; name: string}>> {
    return this.#hosts
  }

  hostMessage(): string {
    return this.#hostMessage
  }

  authRows(): NavigationAuthDraft[] {
    const optionIds = this.optionIds()
    return this.view('FunctionNodeAuth').rows.map(row => projectAuthDraft(row, optionIds))
  }

  authRow(rowid: string): DataRow | undefined {
    return this.view('FunctionNodeAuth').rows.find(row => text(row, 'rowid') === rowid)
  }

  nodeFunCode(row: DataRow): string {
    return text(row, 'FunCode') || text(row, 'funCode') || text(row, 'FunCodeID')
  }

  async load(): Promise<void> {
    await readView(this.view('Base_NavigationInfo'), '导航树')
    await readView(this.view('授权对象类型'), '授权对象类型')
    await readView(this.view('pt_depRank'), '机构级别')
    await readView(this.view('RoleCategories'), '角色分类')
    await readView(this.view('Base_DepartInfo'), '机构')
  }

  async selectNode(rowid: string): Promise<void> {
    const node = this.node(rowid)
    if (!node) throw new Error('导航节点不可读')
    this.#nodeId = rowid
    this.#pageId = text(node, 'conid')
    this.#funCode = this.nodeFunCode(node)
    const options = this.view('_Base_FunctionNode')
    const auths = this.view('FunctionNodeAuth')
    if (!this.#pageId) {
      options.queryContext = {...options.queryContext, pageId: ''}
      auths.queryContext = {...auths.queryContext, pageId: ''}
      return
    }
    options.queryContext = {...options.queryContext, pageId: this.#pageId}
    auths.queryContext = {...auths.queryContext, pageId: this.#pageId}
    await readView(options, '功能选项')
    await readView(auths, '导航授权')
    const models = this.view('Base_DataModel')
    models.queryContext = {...models.queryContext, dataSetId: this.#pageId}
    await readView(models, '业务主模型')
    const main = models.rows.length === 1 ? models.rows[0] : undefined
    const fields = this.view('Base_DataModel_Field')
    if (main && text(main, 'rowid')) {
      fields.queryContext = {...fields.queryContext, modelId: text(main, 'rowid')}
      await readView(fields, '业务字段')
    }
  }

  async loadRoles(classId: string): Promise<void> {
    const roles = this.view('Base_RoleInfo')
    roles.queryContext = {...roles.queryContext, classId}
    await readView(roles, '角色')
  }

  async loadJobs(draft: NavigationAuthDraft): Promise<void> {
    if (draft.valueType === 'depRank' || draft.valueType === 'flowBus') {
      const jobs = this.view('Base_JobInfo', 'byRank')
      jobs.queryContext = {...jobs.queryContext, depLevelCode: draft.roleClassId}
      await readView(jobs, '岗位')
      return
    }
    await readView(this.view('Base_JobInfo'), '岗位')
  }

  jobsFor(draft: NavigationAuthDraft): readonly DataRow[] {
    const source = draft.valueType === 'depRank' || draft.valueType === 'flowBus'
      ? this.view('Base_JobInfo', 'byRank').rows : this.view('Base_JobInfo').rows
    if (draft.valueType !== 'dep' || !draft.masterId) return source
    const department = this.departments().find(row => text(row, 'DepID') === draft.masterId)
    const csr = text(department, 'CSR')
    const descendants = this.departments().filter(row => {
      const code = text(row, 'CSR')
      return Boolean(csr) && code.startsWith(csr)
    })
    const depIds = new Set(descendants.map(row => text(row, 'DepID')).filter(Boolean))
    depIds.add(draft.masterId)
    const ranks = new Set(descendants.map(row => text(row, 'DepLevelCode')).filter(Boolean))
    return source.filter(row => {
      const depId = text(row, 'Depid')
      const rank = text(row, 'DepLevelCode')
      return ranks.has(rank) && (!depId || depIds.has(depId))
    })
  }

  async loadPeople(): Promise<void> {
    const assigned = this.view('View_UserDJAndDepCSR', 'navigationPeople', PERSON_SCENARIO_ID)
    const unassigned = this.view('View_NoJobUsers', 'navigationPeople', PERSON_SCENARIO_ID)
    await readView(assigned, '任职人员')
    await readView(unassigned, '未分配人员')
    const found = new Map<string, string>()
    for (const row of [...assigned.rows, ...unassigned.rows]) {
      const id = text(row, 'UserID')
      const name = text(row, 'UserName') || id
      if (id && !found.has(id)) found.set(id, name)
    }
    this.#people = [...found.entries()].map(([id, name]) => ({id, name}))
  }

  async loadHosts(category: DataRow | undefined): Promise<void> {
    this.#hosts = []
    this.#hostMessage = ''
    const table = text(category, 'TableName')
    const idField = text(category, 'PKField')
    const nameField = text(category, 'EntityTextField')
    if (!table || !idField || !nameField) return
    if (table === 'Base_DepartInfo') {
      this.#hosts = this.departments().map(row => ({
        id: text(row, idField) || text(row, 'DepID'),
        name: text(row, nameField) || text(row, 'DepName'),
      })).filter(item => item.id)
      return
    }
    if (table === 'Bil_Account_Info') {
      await readView(this.view('Bil_Account_Info'), '帐套')
      this.#hosts = this.view('Bil_Account_Info').rows.map(row => ({
        id: text(row, idField) || text(row, 'rowid'),
        name: text(row, nameField) || text(row, 'account_name'),
      })).filter(item => item.id)
      return
    }
    this.#hostMessage = `当前场景未绑定宿主表 ${table}，仍可只选角色`
  }

  async departmentById(depId: string): Promise<DataRow | undefined> {
    return withQueryView(this.view('Base_DepartInfo'), 'departmentById', async view => {
      view.filterExpression = {field: 'DepID', operator: 'eq', value: depId}
      await readView(view, '机构')
      if (view.rows.length !== 1) return undefined
      return view.rows[0]
    })
  }

  async createAuth(draft: NavigationAuthDraft): Promise<DataRow> {
    if (!this.#pageId) throw new Error('请先选择已绑定数据模型的导航节点')
    const view = this.view('FunctionNodeAuth')
    if (view.addActionState() !== 'enabled') throw new Error('当前查询不允许新增导航授权')
    return addedRow(view, encodeAuthDraft(draft, this.writeContext()))
  }

  updateAuth(rowid: string, draft: NavigationAuthDraft): void {
    const view = this.view('FunctionNodeAuth')
    const row = this.authRow(rowid)
    if (!row || view.editActionState(row) !== 'enabled') throw new Error('原导航授权不可编辑')
    view.updateEditingValues(pk(view, row), encodeAuthDraft(draft, this.writeContext()))
  }

  updateAuthOptions(rowid: string, selectedOptionIds: readonly string[]): void {
    const view = this.view('FunctionNodeAuth')
    const row = this.authRow(rowid)
    if (!row || view.editActionState(row) !== 'enabled') throw new Error('原导航授权不可编辑')
    const current = projectAuthDraft(row, this.optionIds())
    current.selectedOptionIds = [...selectedOptionIds]
    const encoded = encodeAuthDraft(current, this.writeContext())
    view.updateEditingValue(pk(view, row), 'functionoption', typeof encoded['functionoption'] === 'string' ? encoded['functionoption'] : '')
  }

  deleteAuth(rowid: string): void {
    const view = this.view('FunctionNodeAuth')
    const row = this.authRow(rowid)
    if (!row || view.deleteActionState(row) !== 'enabled') throw new Error('原导航授权不可删除')
    if (!view.deleteRowById(pk(view, row))) throw new Error('原导航授权删除未进入本次草稿')
  }

  async cancelAuthChanges(): Promise<void> {
    const view = this.view('FunctionNodeAuth')
    if (view.hasUnconfirmedSave) throw new Error('原保存结果待核验，不能撤销')
    await view.discardAndReload()
  }

  async save(): Promise<void> {
    if (this.unconfirmed()) throw new Error('原保存结果待核验，不能重复提交')
    const view = this.view('FunctionNodeAuth')
    if (!view.dirtyTracking.hasPendingChanges() && !view.hasEditingChanges()) throw new Error('本次没有待保存的导航授权')
    const result = await this.#dataSet.saveChanges({
      views: [{tableName: view.tableName, viewId: view.viewId}],
    })
    if (!result.success) throw result.error ?? new Error(typeof result.message === 'string' && result.message ? result.message : '导航授权保存未确认')
    if (this.#nodeId) await this.selectNode(this.#nodeId)
  }

  async verifyOriginal(): Promise<void> {
    const journal = this.#dataSet.saveJournal
    const batchId = journal.batchId
    if (!batchId || !this.unconfirmed()) throw new Error('没有待核验的原保存')
    const view = this.view('FunctionNodeAuth')
    const result = await this.#dataSet.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: [view]})
    if (result.settlement !== 'confirmed') {
      throw new Error(result.settlement === 'not-applied' ? '原保存结果已确认未生效' : '原保存结果仍未确认')
    }
    if (this.#nodeId) await this.selectNode(this.#nodeId)
  }

  createDraft(granttype: NavigationGrantType): NavigationAuthDraft {
    return emptyAuthDraft(granttype, this.#pageId, this.#funCode)
  }

  private writeContext(): Readonly<{pageId: string; funCode: string; currentOptionIds: readonly string[]}> {
    return {pageId: this.#pageId, funCode: this.#funCode, currentOptionIds: this.optionIds()}
  }
}
