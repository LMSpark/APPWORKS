import {resolve} from 'node:path'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, DOMWrapper, flushPromises, type VueWrapper} from '@vue/test-utils'
import {FieldCheckbox, RendererFilter, RendererForm, registerAllRenderers, RendererTable} from '@spark-appworks/spark-component'
import {buildDataViewKey, DataView, type DataRow} from '@spark-appworks/spark-data'
import {DATABASE_TABLE_REGISTER_TABLE, DATABASE_CATALOG_COMMAND_INPUT_TABLE, DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_WORKFLOW_MODEL, DATABASE_CATALOG_WORKFLOW_TABLE_VIEW} from '@/platform-adapters/resources/database/catalog/table-view'
import {DATABASE_CATALOG_APP_SYSTEM_MODEL, DATABASE_CATALOG_DB_MODEL, DATABASE_CATALOG_VIEW_MODEL} from '@/platform-adapters/resources/database/catalog/table-view'
import {DATABASE_TABLE_VIEW_SCENARIO_ID, DatabaseTableViewHttp, bootstrapDatabaseTableViewRuntime, databaseTableViewModels} from './table-view.fixture'
import {DATABASE_CATALOG_TABLE_MODEL} from '@/platform-adapters/resources/database/catalog/table-view'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import type {HttpResponse, RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeDatabaseTableView} from '@/platform-adapters/resources/database/catalog/table-view'
import {wrappers, systemHosts, originalStubs, pageButton, selectDatabase, selectPhysicalTableByName, openTableDesignOnTable, findTableDesignDialog, open, openAsSystemPage} from './table-and-view-page.fixtures'

const service = vi.hoisted(() => ({readSpaceDefinition: vi.fn(), readModel: vi.fn(), readRequestScope: vi.fn()}))
let http: DatabaseTableViewHttp, runtime: DataSpaceRuntimeApi
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return http},
  lowcodeApi: {readRequestScope: service.readRequestScope, application: {get: () => ({application: {id: 'APP'}})}, dataSpace: {design: service, get runtime() {return runtime}}},
}))

beforeEach(() => {
  http = new DatabaseTableViewHttp()
  runtime = bootstrapDatabaseTableViewRuntime(http, service)
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})

afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  systemHosts.splice(0).forEach(dynamic => dynamic.resetSystemPageInstances())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  config.global.stubs = originalStubs
})

async function openViewDesignOnView(wrapper: VueWrapper, viewName: string): Promise<DOMWrapper<Element>> {
  await selectDatabase(wrapper)
  const viewsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '视图')
  await viewsTab!.trigger('click')
  await flushPromises()
  await flushPromises()
  const tables = wrapper.findAllComponents(RendererTable)
  const viewList = tables.find(table => table.find('.el-table__body-wrapper').text().includes(viewName))
  expect(viewList).toBeTruthy()
  await viewList!.find('.el-table__body-wrapper tbody tr').trigger('click')
  await flushPromises()
  await flushPromises()
  await pageButton(wrapper, '视图设计').trigger('click')
  await flushPromises()
  const body = new DOMWrapper(document.body)
  const designDialog = body.findAll('.el-dialog').find(dialog => dialog.text().includes('视图设计') && dialog.text().includes(`视图：${viewName}`))
  expect(designDialog).toBeTruthy()
  return designDialog!
}

async function openApplicationPicker(dialog: DOMWrapper<Element>) {
  await dialog.findAll('button').find(button => button.text() === '...')!.trigger('click')
  await flushPromises()
  const body = new DOMWrapper(document.body)
  const picker = body.findAll('.el-dialog').find(item => item.text().includes('选择应用'))
  if (!picker) throw new Error(`选择器未打开：${body.findAll('[role="alert"]').map(alert => alert.text()).join(' ')}`)
  return picker
}

function designSaveButton(wrapper: VueWrapper, designDialog: DOMWrapper<Element>) {
  const save = designDialog.findAll('button').find(button => button.text() === '保存' && !button.element.hasAttribute('disabled'))
    ?? wrapper.findAll('button').find(button => button.text() === '保存' && !button.element.hasAttribute('disabled'))
  expect(save).toBeTruthy()
  return save!
}

async function setDesignFieldCnname(
  designDialog: DOMWrapper<Element>,
  rowIncludes: string,
  value: string,
): Promise<DOMWrapper<Element>> {
  const fieldRow = designDialog.findAll('.el-table__body-wrapper tbody tr').find(row => row.text().includes(rowIncludes))
  expect(fieldRow).toBeTruthy()
  const fieldTable = new DOMWrapper(fieldRow!.element.closest('.el-table')!)
  const cnIndex = fieldTable.findAll('.el-table__header-wrapper th').findIndex(cell => cell.text().includes('描述'))
  expect(cnIndex).toBeGreaterThanOrEqual(0)
  const cnCell = fieldRow!.findAll('td')[cnIndex]
  expect(cnCell).toBeTruthy()
  const cnInput = cnCell!.find('input')
  expect(cnInput.exists()).toBe(true)
  await cnInput.setValue(value)
  await cnInput.trigger('input')
  await cnInput.trigger('change')
  await flushPromises()
  return cnInput
}

describe('table-and-view-page', () => {
  it('uses only formally output fields in field-view sorting when ordIdx is unavailable', async () => {
    service.readModel.mockImplementation(({metaName}: {metaName: string}) => {
      const found = databaseTableViewModels[metaName as keyof typeof databaseTableViewModels]
      if (!found) throw new Error(`unexpected model ${metaName}`)
      if (metaName !== DATABASE_CATALOG_FIELD_MODEL) return Promise.resolve(found)
      return Promise.resolve({...found, fields: found.fields.map(field => field.name === 'ordIdx'
        ? {...field, output: false}
        : field)})
    })
    const dataSet = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    try {
      const fieldView = dataSet.getView(DATABASE_CATALOG_FIELD_MODEL, 'tableFields')
      const outputFields = databaseTableViewModels[DATABASE_CATALOG_FIELD_MODEL].fields
        .filter(field => field.name !== 'ordIdx').map(field => field.name)
      expect(fieldView?.sortExpression?.every(item => outputFields.includes(item.field))).toBe(true)
    } finally {
      dataSet.destroy()
    }
  })

  it('uses canonical output names and the formal primary key when sorting field views', async () => {
    service.readModel.mockImplementation(({metaName}: {metaName: string}) => {
      const found = databaseTableViewModels[metaName as keyof typeof databaseTableViewModels]
      if (!found) throw new Error(`unexpected model ${metaName}`)
      if (metaName !== DATABASE_CATALOG_FIELD_MODEL) return Promise.resolve(found)
      return Promise.resolve({...found, fields: found.fields.map(field => field.name === 'ordIdx'
        ? {...field, canonicalName: 'sortPosition'}
        : field)})
    })
    const dataSet = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    try {
      const fieldView = dataSet.getView(DATABASE_CATALOG_FIELD_MODEL, 'tableFields')
      expect(fieldView?.sortExpression).toEqual([
        {field: 'sortPosition', direction: 'asc'},
        {field: 'rowid', direction: 'asc'},
      ])
    } finally {
      dataSet.destroy()
    }
  })

  it('registers its DataView draft with the actual system-page host before allowing close', async () => {
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const {wrapper, dynamic} = await openAsSystemPage(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dataSet = await load.mock.results[0]?.value
    const route = wrapper.vm.$router.currentRoute.value
    const instance = dynamic.getSystemPageInstance(route)
    const databaseView = dataSet?.getView(DATABASE_CATALOG_DB_MODEL, 'default')
    const row = databaseView?.rows[0]
    expect(instance).toBeTruthy()
    expect(databaseView && row).toBeTruthy()
    const id = databaseView!.getPkKey(row!)
    databaseView!.updateEditingValue(id, 'Remark', '待清理草稿')
    expect(dynamic.getSystemPageInstanceById(instance!.instanceId)?.isDirty).toBe(true)
    expect(() => dynamic.closeSystemPageInstance(instance!.instanceId)).toThrow('未保存')
    databaseView!.discardEditingRows([id])
    expect(dynamic.getSystemPageInstanceById(instance!.instanceId)?.isDirty).toBe(false)
    dynamic.closeSystemPageInstance(instance!.instanceId)
    expect(dynamic.getSystemPageInstanceById(instance!.instanceId)).toBeUndefined()
  })

  it('shows database name and description instead of every model field', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    expect(wrapper.text()).toContain('表和视图')
    expect(http.requests.some(request => JSON.stringify(request.data).includes('_base_dbInfo'))).toBe(true)
    const table = wrapper.findComponent(RendererTable)
    expect(table.exists()).toBe(true)
    const header = table.find('.el-table__header-wrapper').text()
    expect(header).toContain('数据库名称')
    expect(header).toContain('描述')
    expect(header).not.toContain('唯一标识')
    expect(header).not.toContain('ServerName')
    expect(table.find('.el-table__body-wrapper').text()).toContain('业务库')
  })

  it('filters the table tab by Chinese name through the DataView', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    expect(wrapper.findAll('.el-tabs__item').some(item => item.text() === '表')).toBe(true)
    expect(wrapper.findAll('.el-tabs__item').some(item => item.text() === '物理表')).toBe(false)
    const chineseName = wrapper.findAll('.renderer-table-filters .el-form-item').find(item => item.find('label').text() === '中文名')
    expect(chineseName).toBeTruthy()
    await chineseName!.get('input').setValue('订单')
    await flushPromises()
    await flushPromises()
    const tableList = wrapper.findAllComponents(RendererTable)[1]!
    const body = tableList.find('.el-table__body-wrapper').text()
    expect(body).toContain('Orders')
    expect(body).not.toContain('LineItems')
  })

  it('starts the database DataView with the same autoQuery identity used by the standard filter', async () => {
    let queryConfigAtLoad: unknown
    const originalLoad = LowcodeDatabaseTableView.loadCatalog
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog').mockImplementation(async (...args) => {
      const dataSet = await originalLoad.call(LowcodeDatabaseTableView, ...args)
      queryConfigAtLoad = dataSet.getView(DATABASE_CATALOG_DB_MODEL, 'default')?.queryConfig
      return dataSet
    })
    await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dataSet = await load.mock.results[0]?.value
    const databaseView = dataSet?.getView(DATABASE_CATALOG_DB_MODEL, 'default')
    expect(queryConfigAtLoad).toMatchObject({allPages: false, autoQuery: true})
    expect(databaseView?.queryConfig).toEqual(queryConfigAtLoad)
  })

  it('uses the directory single-database selection contract without rendering a multi-select checkbox column', async () => {
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dataSet = await load.mock.results[0]?.value
    const databaseView = dataSet?.getView(DATABASE_CATALOG_DB_MODEL, 'default')
    expect(databaseView?.selectionDelimiter).toBe('')
    expect(databaseView?.isMultiSelect).toBe(false)
    expect(wrapper.findAllComponents(RendererTable)[0]!.find('.el-table-column--selection').exists()).toBe(false)
  })

  it('queries and selects a specified database through the DataView primary-key filter', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID, {databaseId: 'DB1'})
    expect(wrapper.find('.el-alert').exists() ? wrapper.find('.el-alert').text() : wrapper.text()).not.toContain('唯一命中')
    const dbRequest = http.requests.find(request => request.url === '/api/DataOperation/GetData'
      && JSON.stringify(request.data).includes('_base_dbInfo'))
    expect(dbRequest).toBeTruthy()
    expect(JSON.stringify((dbRequest?.data as {Table: unknown[]}).Table[0])).toContain('DB1')
    expect(wrapper.findAllComponents(RendererTable)[0]?.find('.el-table__body-wrapper').text()).toContain('业务库')
  })

  it('loads table and view DataViews for the databaseId target on first page entry', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID, {databaseId: 'DB1'})
    await flushPromises()
    const childRequest = http.requests.find(request => request.url === '/api/DataOperation/GetData'
      && (request.data as {Table?: Array<{Name?: string}>}).Table?.some(table => table.Name === DATABASE_CATALOG_TABLE_MODEL))
    expect(childRequest, 'databaseId entry must query the formal table DataView owner').toBeTruthy()
    const requestTable = (childRequest?.data as {Table: Array<{Name?: string; Filter?: unknown}>}).Table
      .find(table => table.Name === DATABASE_CATALOG_TABLE_MODEL)
    expect(JSON.stringify(requestTable?.Filter)).toContain('DB1')
    const tableList = wrapper.findAllComponents(RendererTable)[1]
    expect(tableList?.find('.el-table__body-wrapper').text()).toContain('Orders')
    expect(tableList?.find('.el-table__body-wrapper').text()).toContain('LineItems')
    expect(tableList?.find('.el-table__body-wrapper').text()).not.toContain('Other')
  })

  it('requeries the formal child DataView owner when the databaseId route parameter changes', async () => {
    http.rows[DATABASE_CATALOG_DB_MODEL]!.push({rowid: 'DB2', serverId: 'S1', Name: '次库', ServerName: '主库', SchemaName: 'dbo', Remark: ''})
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID, {databaseId: 'DB1'})
    await wrapper.vm.$router.replace({query: {databaseId: 'DB2'}})
    await flushPromises()
    await flushPromises()
    const childRequests = http.requests.filter(request => request.url === '/api/DataOperation/GetData'
      && (request.data as {Table?: Array<{Name?: string}>}).Table?.some(table => table.Name === DATABASE_CATALOG_TABLE_MODEL))
    const tableFilters = childRequests.map(request => (request.data as {Table: Array<{Name?: string; Filter?: unknown}>}).Table
      .find(table => table.Name === DATABASE_CATALOG_TABLE_MODEL)?.Filter)
    expect(tableFilters).toHaveLength(2)
    expect(JSON.stringify(tableFilters[0])).toContain('DB1')
    expect(JSON.stringify(tableFilters[1])).toContain('DB2')
    const tableList = wrapper.findAllComponents(RendererTable)[1]
    expect(tableList?.find('.el-table__body-wrapper').text()).toContain('Other')
    expect(tableList?.find('.el-table__body-wrapper').text()).not.toContain('Orders')
  })

  it('does not query fields without a selected table and clears the old field result on database switch', async () => {
    http.rows[DATABASE_CATALOG_DB_MODEL]!.push({rowid: 'DB2', serverId: 'S1', Name: '次库', ServerName: '主库', SchemaName: 'dbo', Remark: ''})
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dataSet = await load.mock.results[0]?.value
    const fields = dataSet?.getView(DATABASE_CATALOG_FIELD_MODEL, 'tableFields')
    const tables = dataSet?.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')
    expect(fields && tables).toBeTruthy()
    const queryCount = (modelName: string) => http.requests.filter(request => request.url === '/api/DataOperation/GetData'
      && (request.data as {Table?: Array<{Name?: string}>}).Table?.some(table => table.Name === modelName)).length
    const databaseList = wrapper.findAllComponents(RendererTable)[0]!
    const dbRows = databaseList.findAll('.el-table__body-wrapper tbody tr')
    expect(dbRows).toHaveLength(2)
    await dbRows[0]!.trigger('click')
    await flushPromises()
    await flushPromises()
    const fieldsAfterDatabaseSelection = queryCount(DATABASE_CATALOG_FIELD_MODEL)
    const tableList = wrapper.findAllComponents(RendererTable)[1]!
    const ordersRow = tableList.findAll('.el-table__body-wrapper tbody tr').find(row => row.text().includes('Orders'))
    expect(ordersRow).toBeTruthy()
    await ordersRow!.trigger('click')
    await flushPromises()
    await flushPromises()
    expect(fields!.rows.some((row: DataRow) => row['enname'] === 'Name')).toBe(true)
    const fieldsBeforeDatabaseSwitch = queryCount(DATABASE_CATALOG_FIELD_MODEL)
    const refreshedDatabaseRows = wrapper.findAllComponents(RendererTable)[0]!.findAll('.el-table__body-wrapper tbody tr')
    await refreshedDatabaseRows[1]!.trigger('click')
    await flushPromises()
    await flushPromises()
    const fieldsAfterDatabaseSwitch = queryCount(DATABASE_CATALOG_FIELD_MODEL)
    expect(queryCount(DATABASE_CATALOG_TABLE_MODEL)).toBeGreaterThanOrEqual(2)
    expect.soft(fieldsAfterDatabaseSelection, 'database selection without a table must not issue a field query').toBe(0)
    expect(fieldsBeforeDatabaseSwitch).toBeGreaterThan(0)
    expect.soft(fieldsAfterDatabaseSwitch, 'switching to another database without a selected table must not issue a parentless field query')
      .toBe(fieldsBeforeDatabaseSwitch)
    expect(tables!.getSelectedValues()).toEqual([])
    expect(fields!.rows).toEqual([])
    expect(wrapper.text()).toContain('选择一张表或视图以查看字段目录。')
  })

  it('does not show or refresh the view-field DataView when changing tabs without a selected view', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID, {databaseId: 'DB1'})
    const tableList = wrapper.findAllComponents(RendererTable)[1]!
    const ordersRow = tableList.findAll('.el-table__body-wrapper tbody tr').find(row => row.text().includes('Orders'))
    expect(ordersRow).toBeTruthy()
    await ordersRow!.trigger('click')
    await flushPromises()
    await flushPromises()
    const fieldRequestCount = http.requests.filter(request => request.url === '/api/DataOperation/GetData'
      && (request.data as {Table?: Array<{Name?: string}>}).Table?.some(table => table.Name === DATABASE_CATALOG_FIELD_MODEL)).length

    const viewsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '视图')
    expect(viewsTab).toBeTruthy()
    await viewsTab!.trigger('click')
    await flushPromises()
    await flushPromises()

    expect(wrapper.text()).toContain('选择一张表或视图以查看字段目录。')
    expect(wrapper.findAllComponents(RendererTable)).toHaveLength(3)
    expect(http.requests.filter(request => request.url === '/api/DataOperation/GetData'
      && (request.data as {Table?: Array<{Name?: string}>}).Table?.some(table => table.Name === DATABASE_CATALOG_FIELD_MODEL))).toHaveLength(fieldRequestCount)
  })

  it('keeps current database/table selection and the field draft when a real row click cannot replace dirty results', async () => {
      http.rows[DATABASE_CATALOG_DB_MODEL]!.push({rowid: 'DB2', serverId: 'S1', Name: '次库', ServerName: '主库', SchemaName: 'dbo', Remark: ''})
      const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
      const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
      const dataSet = await load.mock.results[0]?.value
      const dbView = dataSet?.getView(DATABASE_CATALOG_DB_MODEL, 'default')
      const tableView = dataSet?.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')
      const fields = dataSet?.getView(DATABASE_CATALOG_FIELD_MODEL, 'tableFields')
      expect(dbView && tableView && fields).toBeTruthy()

      const initialDatabaseRows = wrapper.findAllComponents(RendererTable)[0]!.findAll('.el-table__body-wrapper tbody tr')
      await initialDatabaseRows[0]!.trigger('click')
      await flushPromises()
      await flushPromises()
      await flushPromises()
      const ordersRow = wrapper.findAllComponents(RendererTable)[1]!.findAll('.el-table__body-wrapper tbody tr')
        .find(row => row.text().includes('Orders'))
      expect(ordersRow).toBeTruthy()
      await ordersRow!.trigger('click')
      await flushPromises()
      await flushPromises()
      const fieldRow = fields!.rows.find((row: DataRow) => row['enname'] === 'Name')
      expect(fieldRow).toBeTruthy()
      fields!.updateEditingValue(fields!.getPkKey(fieldRow!), 'cnname', '保留的字段草稿')
      const previousDbCurrent = dbView!.currentRow
      const previousTableCurrent = tableView!.currentRow
      const previousFieldRows = [...fields!.rows]
      const databaseQueriesBefore = http.requests.filter(request => request.url === '/api/DataOperation/GetData'
        && (request.data as {Table?: Array<{Name?: string}>}).Table?.some(table => table.Name === DATABASE_CATALOG_DB_MODEL)).length
      const databaseTable = wrapper.findAllComponents(RendererTable)[0]!
      const databaseRows = databaseTable.findAll('.el-table__body-wrapper tbody tr')
      expect(databaseRows[0]!.classes()).toContain('current-row')
      const nextDatabaseRow = databaseRows[1]!
      await nextDatabaseRow.trigger('click')
      await flushPromises()
      await flushPromises()

      expect(dbView!.currentRow?.['rowid']).toBe(previousDbCurrent?.['rowid'])
      expect(dbView!.getSelectedValues()).toEqual(['DB1'])
      expect(tableView!.currentRow?.['rowid']).toBe(previousTableCurrent?.['rowid'])
      expect(tableView!.getSelectedValues()).toEqual(['T1'])
      expect(fields!.rows).toEqual(previousFieldRows)
      expect(fields!.getEditingRow(fields!.getPkKey(fieldRow!))?.['cnname']).toBe('保留的字段草稿')
      expect(databaseTable.findAll('.el-table__body-wrapper tbody tr')[0]!.classes()).toContain('current-row')
      expect(databaseTable.findAll('.el-table__body-wrapper tbody tr')[1]!.classes()).not.toContain('current-row')
      expect(http.requests.filter(request => request.url === '/api/DataOperation/GetData'
        && (request.data as {Table?: Array<{Name?: string}>}).Table?.some(table => table.Name === DATABASE_CATALOG_DB_MODEL))).toHaveLength(databaseQueriesBefore)

      const nextTableRow = wrapper.findAllComponents(RendererTable)[1]!.findAll('.el-table__body-wrapper tbody tr')
        .find(row => row.text().includes('LineItems'))!
      await nextTableRow.trigger('click'); await flushPromises()
      expect(tableView!.currentRow?.['rowid']).toBe(previousTableCurrent?.['rowid'])
      expect(tableView!.getSelectedValues()).toEqual(['T1'])
      expect(fields!.getEditingRow(fields!.getPkKey(fieldRow!))?.['cnname']).toBe('保留的字段草稿')
  })

  it('preserves the selected database after an unknown field save and verifies the original capture without resubmitting', async () => {
    http.rows[DATABASE_CATALOG_DB_MODEL]!.push({rowid: 'DB2', serverId: 'S1', Name: '次库', ServerName: '主库', SchemaName: 'dbo', Remark: ''})
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dataSet = await load.mock.results[0]?.value
    const dbView = dataSet?.getView(DATABASE_CATALOG_DB_MODEL, 'default')
    const tableView = dataSet?.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')
    const fields = dataSet?.getView(DATABASE_CATALOG_FIELD_MODEL, 'tableFields')
    expect(dbView && tableView && fields).toBeTruthy()
    await selectDatabase(wrapper)
    await selectPhysicalTableByName(wrapper, 'Orders')
    const fieldRow = fields!.rows.find((row: DataRow) => row['enname'] === 'Name')
    expect(fieldRow).toBeTruthy()
    fields!.updateEditingValue(fields!.getPkKey(fieldRow!), 'cnname', '由原查询捕获核验')

    const requestOwner = http as unknown as {executeRequest: (config: RequestConfig) => Promise<HttpResponse<unknown>>}
    const originalExecute = requestOwner.executeRequest.bind(http)
    requestOwner.executeRequest = async config => {
      const response = await originalExecute(config)
      if (config.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') {
        throw new Error('保存请求发出后连接中断')
      }
      return response
    }
    await expect(dataSet!.saveChanges({views: [{tableName: DATABASE_CATALOG_FIELD_MODEL, viewId: 'tableFields'}]}))
      .rejects.toThrow('保存请求发出后连接中断')
    expect(fields!.hasUnconfirmedSave).toBe(true)
    const writeCountBeforeSwitch = http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD').length
    const databaseRows = wrapper.findAllComponents(RendererTable)[0]!.findAll('.el-table__body-wrapper tbody tr')
    await databaseRows[1]!.trigger('click')
    await flushPromises()
    await flushPromises()

    expect.soft(dbView!.getSelectedValues()).toEqual(['DB1'])
    expect.soft(tableView!.getSelectedValues()).toEqual(['T1'])
    expect.soft(fields!.hasUnconfirmedSave).toBe(true)
    expect.soft(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(writeCountBeforeSwitch)
    expect(fields!.rows.find((row: DataRow) => row['rowid'] === fields!.getPkKey(fieldRow!))?.['cnname']).toBe('由原查询捕获核验')

    requestOwner.executeRequest = originalExecute
    await expect(dataSet!.saveChanges({views: [{tableName: DATABASE_CATALOG_FIELD_MODEL, viewId: 'tableFields'}]})).resolves.toMatchObject({success: true})
    expect(fields!.hasUnconfirmedSave).toBe(false)
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(writeCountBeforeSwitch)
  })

  it('drops a late child query from the previous database after a real database switch', async () => {
    http.rows[DATABASE_CATALOG_DB_MODEL]!.push({rowid: 'DB2', serverId: 'S1', Name: '次库', ServerName: '主库', SchemaName: 'dbo', Remark: ''})
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dataSet = await load.mock.results[0]?.value
    const dbView = dataSet?.getView(DATABASE_CATALOG_DB_MODEL, 'default')
    const tableView = dataSet?.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')
    expect(dbView && tableView).toBeTruthy()

    let markFirstRequestStarted!: () => void
    let releaseFirstRequest!: () => void
    const firstRequestStarted = new Promise<void>(resolve => {markFirstRequestStarted = resolve})
    const firstRequestGate = new Promise<void>(resolve => {releaseFirstRequest = resolve})
    const requestOwner = http as unknown as {executeRequest: (config: RequestConfig) => Promise<HttpResponse<unknown>>}
    const originalExecute = requestOwner.executeRequest.bind(http)
    let heldFirstDatabaseQuery = false
    requestOwner.executeRequest = async config => {
      const response = await originalExecute(config)
      const request = config as {url?: string; data?: {Table?: Array<{Name?: string; Filter?: unknown}>}}
      const table = request.data?.Table?.find(item => item.Name === DATABASE_CATALOG_TABLE_MODEL)
      if (!heldFirstDatabaseQuery && request.url === '/api/DataOperation/GetData' && (JSON.stringify(table?.Filter) ?? '').includes('DB1')) {
        heldFirstDatabaseQuery = true
        markFirstRequestStarted()
        await firstRequestGate
      }
      return response
    }

    const databaseRows = wrapper.findAllComponents(RendererTable)[0]!.findAll('.el-table__body-wrapper tbody tr')
    const pendingSelection = databaseRows[0]!.trigger('click')
    await firstRequestStarted
    const nextDatabaseRow = wrapper.findAllComponents(RendererTable)[0]!.findAll('.el-table__body-wrapper tbody tr')
      .find(row => row.text().includes('次库'))
    expect(nextDatabaseRow).toBeTruthy()
    await nextDatabaseRow!.trigger('click')
    await flushPromises()
    await flushPromises()
    expect(http.requests.some(request => request.url === '/api/DataOperation/GetData'
      && (JSON.stringify((request.data as {Table?: Array<{Name?: string; Filter?: unknown}>}).Table?.find(table => table.Name === DATABASE_CATALOG_TABLE_MODEL)?.Filter) ?? '').includes('DB2')))
      .toBe(true)
    releaseFirstRequest()
    await pendingSelection
    await flushPromises()
    await flushPromises()

    expect(dbView!.getSelectedValues()).toEqual(['DB2'])
    expect(tableView!.rows.map((row: DataRow) => row['dbid'])).toEqual(['DB2'])
    expect(tableView!.rows.map((row: DataRow) => row['tblname'])).toEqual(['Other'])
    expect(wrapper.findAllComponents(RendererTable)[1]!.find('.el-table__body-wrapper').text()).toContain('Other')
    expect(wrapper.findAllComponents(RendererTable)[1]!.find('.el-table__body-wrapper').text()).not.toContain('Orders')
  })

  it('does not publish a late field query after a real database switch clears the selected table', async () => {
    http.rows[DATABASE_CATALOG_DB_MODEL]!.push({rowid: 'DB2', serverId: 'S1', Name: '次库', ServerName: '主库', SchemaName: 'dbo', Remark: ''})
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dataSet = await load.mock.results[0]?.value
    const dbView = dataSet?.getView(DATABASE_CATALOG_DB_MODEL, 'default')
    const tableView = dataSet?.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')
    const fields = dataSet?.getView(DATABASE_CATALOG_FIELD_MODEL, 'tableFields')
    expect(fields).toBeTruthy()

    let markFieldRequestStarted!: () => void
    let releaseFieldRequest!: () => void
    const fieldRequestStarted = new Promise<void>(resolve => {markFieldRequestStarted = resolve})
    const fieldRequestGate = new Promise<void>(resolve => {releaseFieldRequest = resolve})
    const requestOwner = http as unknown as {executeRequest: (config: RequestConfig) => Promise<HttpResponse<unknown>>}
    const originalExecute = requestOwner.executeRequest.bind(http)
    let heldFieldRequest = false
    requestOwner.executeRequest = async config => {
      const response = await originalExecute(config)
      const request = config as {url?: string; data?: {Table?: Array<{Name?: string; Filter?: unknown}>}}
      const table = request.data?.Table?.find(item => item.Name === DATABASE_CATALOG_FIELD_MODEL)
      if (!heldFieldRequest && request.url === '/api/DataOperation/GetData' && (JSON.stringify(table?.Filter) ?? '').includes('T1')) {
        heldFieldRequest = true
        markFieldRequestStarted()
        await fieldRequestGate
      }
      return response
    }

    const databaseRows = wrapper.findAllComponents(RendererTable)[0]!.findAll('.el-table__body-wrapper tbody tr')
    await databaseRows[0]!.trigger('click')
    await flushPromises()
    await flushPromises()
    const ordersRow = wrapper.findAllComponents(RendererTable)[1]!.findAll('.el-table__body-wrapper tbody tr')
      .find(row => row.text().includes('Orders'))
    expect(ordersRow).toBeTruthy()
    const pendingFieldSelection = ordersRow!.trigger('click')
    await fieldRequestStarted
    const nextDatabaseRow = wrapper.findAllComponents(RendererTable)[0]!.findAll('.el-table__body-wrapper tbody tr')
      .find(row => row.text().includes('次库'))
    expect(nextDatabaseRow).toBeTruthy()
    await nextDatabaseRow!.trigger('click')
    await flushPromises()
    await flushPromises()
    releaseFieldRequest()
    await pendingFieldSelection
    await flushPromises()
    await flushPromises()

    expect(dbView?.getSelectedValues()).toEqual(['DB2'])
    expect(tableView?.getSelectedValues()).toEqual([])
    expect(fields!.rows).toEqual([])
    expect(wrapper.text()).toContain('选择一张表或视图以查看字段目录。')
  })

  it('releases the rejected catalog and opens a valid database through an independent page instance', async () => {
    let rejectedView: DataView | undefined
    const loadCatalog = LowcodeDatabaseTableView.loadCatalog
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog').mockImplementationOnce(async (...args) => {
      const dataSet = await loadCatalog.call(LowcodeDatabaseTableView, ...args)
      rejectedView = dataSet.getView(DATABASE_CATALOG_DB_MODEL, 'default')
      return dataSet
    })
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID, {databaseId: 'MISSING-DB'})
    expect(wrapper.text()).toContain('指定 databaseId 未在当前数据库目录中唯一命中')
    const dbRequest = http.requests.find(request => request.url === '/api/DataOperation/GetData'
      && JSON.stringify(request.data).includes('_base_dbInfo'))
    expect(JSON.stringify((dbRequest?.data as {Table: Array<{Filter: unknown}>}).Table[0]?.Filter)).toContain('MISSING-DB')
    const rejected = await load.mock.results[0]?.value
    if (!rejected) throw new Error('No DataSet returned for the rejected catalog')
    try {
      expect.soft(rejected.destroyed).toBe(true)
      expect.soft(rejectedView?.destroyed).toBe(true)

      const reopened = await open(DATABASE_TABLE_VIEW_SCENARIO_ID, {databaseId: 'DB1'})
      const current = await load.mock.results[1]?.value
      if (!current) throw new Error('No DataSet returned for the valid catalog')
      expect(current).not.toBe(rejected)
      expect(current.destroyed).toBe(false)
      expect(reopened.findComponent(RendererTable).find('.el-table__body-wrapper').text()).toContain('业务库')
    } finally {
      rejected.destroy()
    }
  })

  it('uses the formal database primary key for the server query when it is not rowid', async () => {
    http.databasePrimaryKey = 'Id'
    http.rows[DATABASE_CATALOG_DB_MODEL]![0]!['Id'] = 'DB-PK-1'
    const dbModel = databaseTableViewModels[DATABASE_CATALOG_DB_MODEL]
    service.readModel.mockImplementation(({metaName}: {metaName: string}) => Promise.resolve(metaName === DATABASE_CATALOG_DB_MODEL
      ? {...dbModel, primaryKey: 'Id', fields: dbModel.fields.map(field => ({...field, primaryKey: field.name === 'Id'}))}
      : databaseTableViewModels[metaName as keyof typeof databaseTableViewModels]))
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID, {databaseId: 'DB-PK-1'})
    const dbRequest = http.requests.find(request => request.url === '/api/DataOperation/GetData'
      && JSON.stringify(request.data).includes('_base_dbInfo'))
    expect(JSON.stringify((dbRequest?.data as {Table: Array<{Filter: unknown}>}).Table[0]?.Filter)).toContain('DB-PK-1')
    expect(wrapper.findAllComponents(RendererTable)[0]?.find('.el-table__body-wrapper').text()).toContain('业务库')
  })

  it.each([
    ['empty databaseId', ''],
    ['repeated databaseId', ['DB1', 'DB1']],
  ])('rejects %s before loading a catalog', async (_label, databaseId) => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID, {databaseId})
    expect(wrapper.text()).toContain('databaseId 参数必须是唯一的非空数据库主键')
    expect(http.requests.some(request => request.url === '/api/DataOperation/GetData')).toBe(false)
  })

  it('scopes table list after database row selection (cascade)', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const tables = wrapper.findAllComponents(RendererTable)
    expect(tables.length).toBeGreaterThan(0)
    const dbTable = tables[0]!
    const row = dbTable.find('.el-table__body-wrapper tbody tr')
    expect(row.exists()).toBe(true)
    await row.trigger('click')
    await flushPromises()
    await flushPromises()
    expect(http.requests.some(request => JSON.stringify(request.data).includes('_Base_TblList'))).toBe(true)
    const objectTables = wrapper.findAllComponents(RendererTable)
    expect(objectTables.length).toBeGreaterThan(1)
    const tblTable = objectTables[1]!
    expect(tblTable.findAll('.el-table__body-wrapper tbody tr').length).toBeGreaterThan(0)
  })

  it('opens table design dialog with field save toolbar after table selection', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    const tables = wrapper.findAllComponents(RendererTable)
    expect(tables.length).toBeGreaterThan(1)
    await tables[1]!.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    await flushPromises()
    await pageButton(wrapper, '表设计').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('表设计')
    expect(wrapper.text()).toContain('关系')
    expect(wrapper.text()).toContain('数据流')
    expect(wrapper.text()).toContain('数据')
    const flowTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '数据流')
    expect(flowTab).toBeTruthy()
    await flowTab!.trigger('click')
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('工作流编码')
    const workflowFilter = wrapper.findAllComponents(RendererFilter).find(item =>
      item.props('dataViewKey') === buildDataViewKey(
        DATABASE_CATALOG_WORKFLOW_MODEL,
        DATABASE_CATALOG_WORKFLOW_TABLE_VIEW,
        DATABASE_TABLE_VIEW_SCENARIO_ID,
      ))
    expect(workflowFilter).toBeTruthy()
    const filterApi = workflowFilter!.vm as unknown as {
      filterModel: Record<string, unknown>
      search: () => Promise<void>
    }
    filterApi.filterModel['name'] = '订单'
    filterApi.filterModel['status'] = '1'
    await filterApi.search()
    await flushPromises()
    const workflowRequest = http.requests.filter(request => request.url === '/api/DataOperation/GetData'
      && JSON.stringify(request.data).includes(DATABASE_CATALOG_WORKFLOW_MODEL)).at(-1)
    const requestBody = workflowRequest?.data as {Table?: Array<{Filter?: string}>}
    const workflowFilterPayload = JSON.stringify(requestBody.Table?.[0]?.Filter)
    expect(workflowFilterPayload).toContain('\"Field\":\"tblid\",\"Operator\":\"equal\"')
    expect(workflowFilterPayload).toContain('\"Type\":\"GetConstValue\",\"Value\":\"T1\"')
    expect(workflowFilterPayload).toContain('\"Field\":\"name\",\"Operator\":\"contains\"')
    expect(workflowFilterPayload).toContain('\"Field\":\"status\",\"Operator\":\"equal\"')
    expect(wrapper.text()).toMatch(/设计/)
    expect(wrapper.text()).toContain('保存')
    expect(wrapper.text()).toContain('取消')
    expect(wrapper.text()).toContain('同步元数据')
    expect(wrapper.text()).toContain('复制')
    expect(wrapper.findAll('.el-tabs__item').some(item => item.text() === '设计')).toBe(true)
    expect(wrapper.text()).not.toContain('未装配')
    expect(wrapper.text()).not.toContain('物理表：')
  })

  it('loads unregistered physical table names into add-table dialog hint', async () => {
    http.unregisteredByDb = {DB1: ['StagingOrders', 'RawArchive']}
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    await pageButton(wrapper, '新增').trigger('click')
    await flushPromises()
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const refresh = body.findAll('button').find(button => button.text() === '刷新未登记表名')
    expect(refresh).toBeTruthy()
    expect(refresh!.element.hasAttribute('disabled')).toBe(false)
    await refresh!.trigger('click')
    await flushPromises()
    await flushPromises()
    expect(body.text()).toContain('StagingOrders')
    expect(http.requests.some(request => request.url === '/api/Db/getUnregisteredTable/DB1')).toBe(true)
  })

  it('inserts catalog table row through add-table dialog confirm', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    await pageButton(wrapper, '新增').trigger('click')
    await flushPromises()
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const dialog = body.findAll('.el-dialog').at(-1)!
    expect(dialog.text()).toContain('新增数据表')
    const nameItem = dialog.findAll('.el-form-item').find(item => item.text().includes('tblname'))
    expect(nameItem).toBeTruthy()
    const nameInput = nameItem!.find('input')
    await nameInput.setValue('CustOrders')
    await nameInput.trigger('input')
    await flushPromises()
    const ok = dialog.findAll('button').find(button => button.text() === '确定')
    await ok!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('数据表已新增')
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
    expect(wrapper.text()).toContain('CustOrders')
  })

  it('opens add-table dialog with save and unregistered actions enabled', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    await pageButton(wrapper, '新增').trigger('click')
    await flushPromises()
    await flushPromises()
    const body = new DOMWrapper(document.body)
    expect(body.text()).toContain('新增数据表')
    expect(body.text()).toContain('数据库：业务库')
    const form = wrapper.findAllComponents(RendererForm).find(item => String(item.props('dataViewKey')).includes(DATABASE_CATALOG_TABLE_MODEL))
    expect(form?.props('autoColumns')).toBe(false)
    expect(body.text()).not.toContain('functiondesc')
    expect(body.text()).not.toContain('multiTenancy')
    const save = body.findAll('button').find(button => button.text() === '确定')
    const refresh = body.findAll('button').find(button => button.text() === '刷新未登记表名')
    expect(save).toBeTruthy()
    expect(refresh).toBeTruthy()
    expect(save!.element.hasAttribute('disabled')).toBe(false)
    expect(refresh!.element.hasAttribute('disabled')).toBe(false)
  })

  it('opens register dialog and loads unregistered tables for write command', async () => {
    http.unregisteredByDb = {DB1: ['StagingOrders']}
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    await pageButton(wrapper, '注册').trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    const body = new DOMWrapper(document.body)
    expect(body.text()).toContain('注册')
    expect(body.text()).toContain('数据库：业务库')
    expect(body.text()).toContain('StagingOrders')
    expect(http.requests.some(request => request.url === '/api/Db/getUnregisteredTable/DB1')).toBe(true)
  })

  it('registers selected unregistered view through register dialog confirm', async () => {
    http.unregisteredViewsByDb = {DB1: ['RawView']}
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    const viewsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '视图')
    await viewsTab!.trigger('click')
    await flushPromises()
    await flushPromises()
    const registerOnViews = wrapper.findAll('button').filter(button => button.text() === '注册' && !button.element.hasAttribute('disabled')).at(-1)
    expect(registerOnViews).toBeTruthy()
    await registerOnViews!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const dialog = body.findAll('.el-dialog').at(-1)!
    expect(dialog.text()).toContain('视图')
    expect(http.requests.some(request => request.url === '/api/View/getUnregisteredView/DB1')).toBe(true)
    expect(dialog.text()).toContain('RawView')
    const row = dialog.find('.el-table__body-wrapper tbody tr')
    await row.trigger('click')
    await flushPromises()
    const confirm = dialog.findAll('button').find(button => button.text() === '确认')
    await confirm!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('视图已注册')
    expect(http.requests.some(request => request.url === '/api/View/registerView/DB1')).toBe(true)
    expect(wrapper.text()).toContain('RawView')
  })

  it('rejects registration after the original database query is replaced under the same key', async () => {
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    http.unregisteredByDb = {DB1: ['StagingOrders']}
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    await pageButton(wrapper, '注册').trigger('click')
    await flushPromises()
    await flushPromises()
    const dialog = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    await dialog.get('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    const ds = await load.mock.results[0]!.value
    const databases = ds.getView(DATABASE_CATALOG_DB_MODEL, 'default')!
    await databases.refresh()
    databases.setSelectedRows([databases.rows[0]!])
    await dialog.findAll('button').find(button => button.text() === '确认')!.trigger('click')
    await flushPromises()
    expect(http.requests.filter(request => request.url?.startsWith('/api/Table/registerTable/'))).toHaveLength(0)
  })

  it('registers selected unregistered table through register dialog confirm', async () => {
    http.unregisteredByDb = {DB1: ['StagingOrders']}
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    await pageButton(wrapper, '注册').trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const dialog = body.findAll('.el-dialog').at(-1)!
    const row = dialog.find('.el-table__body-wrapper tbody tr')
    expect(row.exists()).toBe(true)
    await row.trigger('click')
    await flushPromises()
    const confirm = dialog.findAll('button').find(button => button.text() === '确认')
    expect(confirm).toBeTruthy()
    await confirm!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('表已注册')
    expect(http.requests.some(request => request.url === '/api/Table/registerTable/DB1')).toBe(true)
    expect(((http.requests.find(request => request.url === '/api/Table/registerTable/DB1')?.data as Array<{hasDefaultFields: number}>)[0]?.hasDefaultFields)).toBe(1)
    expect(wrapper.text()).toContain('StagingOrders')
  })

  it.each([true,false])('keeps an unknown batch open and verifies without replay (lost receipt=%s)', async lost => {
    http.unregisteredByDb = {DB1: ['UnknownAfterSubmit']}
    if(lost)http.applyThenFailRegisterTableNames.add('UnknownAfterSubmit')
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    await pageButton(wrapper, '注册').trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    const body = new DOMWrapper(document.body)
    let dialog = body.findAll('.el-dialog').at(-1)!
    const defaultFieldsField = dialog.findComponent(FieldCheckbox)
    expect(defaultFieldsField.exists()).toBe(true)
    expect(defaultFieldsField.find('.el-checkbox').classes()).toContain('is-checked')
    expect(defaultFieldsField.find('.el-checkbox').classes()).not.toContain('is-disabled')
    await defaultFieldsField.find('.el-checkbox').trigger('click')
    await flushPromises()
    expect(defaultFieldsField.find('.el-checkbox').classes()).not.toContain('is-checked')
    if(!lost)http.onRegisterTable=()=>{http.failNextCatalogRead=true;http.failNextVerifyRead=true}
    await dialog.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    await dialog.findAll('button').find(button => button.text() === '确认')!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    dialog = body.findAll('.el-dialog').at(-1)!

    expect(dialog.exists()).toBe(true)
    expect.soft(dialog.findAll('button').find(button => button.text() === '核验保存结果'), 'unknown batch must expose explicit recovery').toBeTruthy()
    expect.soft(dialog.findAll('button').find(button => button.text() === '取消'), 'unknown batch must not expose a close action').toBeUndefined()
    expect.soft(dialog.findAll('button').find(button => button.text() === '刷新列表')?.element.hasAttribute('disabled'), 'unknown batch must not replace the selected list').toBe(true)
    expect.soft(dialog.findComponent(FieldCheckbox).find('.el-checkbox').classes(), 'unknown batch must freeze its captured option').toContain('is-disabled')
    expect.soft(http.requests.filter(request => request.url === '/api/Table/registerTable/DB1'), 'verification must not replay the POST').toHaveLength(1)

    await dialog.findAll('button').find(button => button.text() === '核验保存结果')!.trigger('click')
    await flushPromises()
    await flushPromises()
    await dialog.findAll('button').find(button => button.text() === '核验保存结果')!.trigger('click')
    await flushPromises()
    await flushPromises()
    if(lost){
      expect(wrapper.text()).not.toContain('已核验当前注册结果')
      expect(dialog.findAll('button').some(button=>button.text()==='取消')).toBe(false)
      expect(http.requests.filter(request=>request.url==='/api/Table/registerTable/DB1')).toHaveLength(1)
      const command=(await load.mock.results[0]?.value)?.getView(DATABASE_TABLE_REGISTER_TABLE,'default')
      expect(command?.hasUnconfirmedSave).toBe(true)
      return
    }
    expect(wrapper.text()).toContain('已核验当前注册结果')
    expect(http.requests.filter(request => request.url === '/api/Table/registerTable/DB1')).toHaveLength(1)
    expect((http.requests.find(request => request.url === '/api/Table/registerTable/DB1')?.data as Array<{hasDefaultFields: number}>)[0]?.hasDefaultFields).toBe(0)
    const dataSet = await load.mock.results[0]?.value
    const commandInput = dataSet?.getView(DATABASE_CATALOG_COMMAND_INPUT_TABLE, 'default')
    expect(commandInput?.hasEditingChanges()).toBe(true)
    await dialog.findAll('button').find(button => button.text() === '取消')!.trigger('click')
    await flushPromises()
    expect(commandInput?.rows[0]?.['addDefaultFields']).toBe('0')
    expect(commandInput?.hasEditingChanges()).toBe(false)
    expect(commandInput?.dirtyTracking.hasPendingChanges()).toBe(false)
  })

  it('freezes the captured option while a known-failed batch awaits retry or cancel', async () => {
    http.unregisteredByDb = {DB1: ['RejectedRegistration']}
    http.registerTableResult = {RejectedRegistration: '表不存在'}
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    await pageButton(wrapper, '注册').trigger('click')
    await flushPromises()
    await flushPromises()
    const body = new DOMWrapper(document.body)
    let dialog = body.findAll('.el-dialog').at(-1)!
    const option = dialog.findComponent(FieldCheckbox)
    await option.find('.el-checkbox').trigger('click')
    await flushPromises()
    await dialog.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    await dialog.findAll('button').find(button => button.text() === '确认')!.trigger('click')
    await flushPromises()
    await flushPromises()
    dialog = body.findAll('.el-dialog').at(-1)!

    expect(wrapper.text()).toContain('明确失败，可重试')
    expect(dialog.findComponent(FieldCheckbox).find('.el-checkbox').classes()).not.toContain('is-checked')
    expect(dialog.findComponent(FieldCheckbox).find('.el-checkbox').classes()).toContain('is-disabled')
    expect(dialog.findAll('button').find(button => button.text() === '继续未完成项')).toBeTruthy()
    expect(dialog.findAll('button').find(button => button.text() === '取消未完成项')).toBeTruthy()
  })

  it('handles concurrent registration during submit and reads the existing key before any new batch', async () => {
    http.unregisteredByDb = {DB1: ['AlreadyRegisteredWithDefaults']}
    http.onRegisterTable=()=>http.rows[DATABASE_CATALOG_TABLE_MODEL]!.push({
      rowid: 'T-ALREADY-DEFAULT-UI', dbid: 'DB1', tblname: 'AlreadyRegisteredWithDefaults', schemaName: 'dbo',
    })
    http.registerTableResult = {AlreadyRegisteredWithDefaults: '表已注册'}
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    await pageButton(wrapper, '注册').trigger('click')
    await flushPromises()
    await flushPromises()
    const body = new DOMWrapper(document.body)
    let dialog = body.findAll('.el-dialog').at(-1)!
    expect(dialog.text()).toContain('默认字段')
    expect(dialog.text()).not.toContain('addDefaultFields')
    await dialog.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    await dialog.findAll('button').find(button => button.text() === '确认')!.trigger('click')
    await flushPromises()
    await flushPromises()
    dialog = body.findAll('.el-dialog').at(-1)!

    const requests = () => http.requests.filter(request => request.url === '/api/Table/registerTable/DB1')
    expect(requests()).toHaveLength(1)
    expect((requests()[0]?.data as Array<{hasDefaultFields: number}>)[0]?.hasDefaultFields).toBe(1)
    expect(wrapper.text()).toContain('默认字段补齐未执行')
    expect(dialog.findAll('button').find(button => button.text() === '继续未完成项')).toBeUndefined()
    expect(dialog.findAll('button').find(button => button.text() === '取消此项并结束批次')).toBeTruthy()

    await dialog.findAll('button').find(button => button.text() === '取消此项并结束批次')!.trigger('click')
    await flushPromises()
    await flushPromises()
    expect(body.findAll('.el-dialog')).toHaveLength(0)
    expect(requests()).toHaveLength(1)

    await pageButton(wrapper, '注册').trigger('click')
    await flushPromises()
    await flushPromises()
    dialog = body.findAll('.el-dialog').at(-1)!
    await dialog.findComponent(FieldCheckbox).find('.el-checkbox').trigger('click')
    await flushPromises()
    await dialog.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    await dialog.findAll('button').find(button => button.text() === '确认')!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()

    expect(requests()).toHaveLength(1)
    expect(wrapper.text()).toContain('正式目录已有登记')
    expect(wrapper.text()).toContain('T-ALREADY-DEFAULT-UI')
  })

  it('reads back the registered key after reopening even when an old unregistered name reappears', async () => {
    http.unregisteredByDb = {DB1: ['RepeatAcrossBatches']}
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    const register = async () => {
      await pageButton(wrapper, '注册').trigger('click')
      await flushPromises()
      await flushPromises()
      const dialog = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
      return dialog
    }
    let dialog = await register()
    await dialog.findComponent(FieldCheckbox).find('.el-checkbox').trigger('click')
    await flushPromises()
    await dialog.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    await dialog.findAll('button').find(button => button.text() === '确认')!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(http.requests.filter(request => request.url === '/api/Table/registerTable/DB1')).toHaveLength(1)

    http.registerTableResult = {RepeatAcrossBatches: '表已注册'}
    dialog = await register()
    await dialog.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    await dialog.findAll('button').find(button => button.text() === '确认')!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()

    expect(http.requests.filter(request => request.url === '/api/Table/registerTable/DB1')).toHaveLength(1)
    expect(wrapper.text()).toContain('T-REG-RepeatAcrossBatches')
    expect(wrapper.text()).not.toContain('batchId')
    expect(wrapper.text()).not.toContain('batchKey')
  })

  it('does not refresh or close a replacement page when a registration response resolves after release', async () => {
    http.unregisteredByDb = {DB1: ['DelayedRegistration']}
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const oldWrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(oldWrapper)
    await pageButton(oldWrapper, '注册').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    await dialog.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()

    let release!: () => void, markStarted!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const started = new Promise<void>(resolve => {markStarted = resolve})
    const owner = http as unknown as {executeRequest: (config: RequestConfig) => Promise<HttpResponse<unknown>>}
    const originalExecute = owner.executeRequest.bind(http)
    owner.executeRequest = async config => {
      const response = await originalExecute(config)
      if (config.url === '/api/Table/registerTable/DB1') {
        markStarted()
        await gate
      }
      return response
    }
    try {
      const confirm = dialog.findAll('button').find(button => button.text() === '确认')!
      const pending = confirm.trigger('click')
      await started
      oldWrapper.unmount()
      const newWrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
      const oldSet = await load.mock.results[0]?.value
      const newSet = await load.mock.results[1]?.value
      expect(oldSet).toBeTruthy()
      expect(newSet).toBeTruthy()
      release()
      await pending
      await flushPromises()
      await flushPromises()

      expect(newWrapper.text()).not.toContain('表已注册')
      expect(newWrapper.text()).not.toContain('DelayedRegistration')
      expect(http.requests.filter(request => request.url === '/api/Table/registerTable/DB1')).toHaveLength(1)
    } finally {
      release()
      owner.executeRequest = originalExecute
    }
  })

  it('opens view design dialog with design output and data tabs', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    const viewsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '视图')
    expect(viewsTab).toBeTruthy()
    await viewsTab!.trigger('click')
    await flushPromises()
    await flushPromises()
    const tables = wrapper.findAllComponents(RendererTable)
    const viewList = tables.find(table => table.find('.el-table__body-wrapper').text().includes('OrderView'))
    expect(viewList).toBeTruthy()
    await viewList!.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    await flushPromises()
    await pageButton(wrapper, '视图设计').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('视图设计')
    expect(wrapper.text()).toContain('设计')
    expect(wrapper.text()).toContain('输出模型')
    expect(wrapper.text()).toContain('视图sql')
    expect(wrapper.text()).toContain('应用选择')
    expect(wrapper.text()).toContain('保存')
  })

  it('shows table properties when the selected table has no current row', async () => {
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dataSet = await load.mock.results[0]?.value
    expect(dataSet).toBeTruthy()
    await selectDatabase(wrapper)
    const tables = dataSet.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')
    expect(tables).toBeTruthy()
    const orders = tables!.rows.find((row: DataRow) => row['tblname'] === 'Orders')
    expect(orders).toBeTruthy()
    tables!.setCurrentRow(null)
    tables!.setSelectedRows([orders!])
    expect(tables!.currentRow).toBeFalsy()
    await flushPromises()
    await pageButton(wrapper, '表设计').trigger('click')
    await flushPromises()
    const designDialog = findTableDesignDialog('Orders')
    expect(designDialog).toBeTruthy()
    const formText = designDialog!.find('.el-form').text()
    expect(formText).toContain('表名')
    expect(formText).toContain('中文名')
    expect(formText).toContain('功能描述')
  })

  it('shows the reference design-tab fields present on the catalog model', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const designDialog = await openTableDesignOnTable(wrapper, 'Orders')
    const formText = designDialog.find('.el-form').text()
    for (const label of ['表名', '中文名', '物理删除', '默认字段', '多租户', '可见(自动脱敏)', '功能描述']) {
      expect(formText).toContain(label)
    }
    expect(formText).not.toContain('摘要表达式')
    const fieldHeader = designDialog.find('.el-table__header-wrapper').text()
    for (const label of ['字段', '描述', '字段类型', '长度', '主键', '允许为空', '是否唯一', '是否自增长', '默认值', '别名', '加密', '脱敏', '备注']) {
      expect(fieldHeader).toContain(label)
    }
  })

  it('saves table design header through design save toolbar', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const designDialog = await openTableDesignOnTable(wrapper, 'Orders')
    const tbldescItem = designDialog.findAll('.el-form-item').find(item => item.text().includes('中文名'))
    expect(tbldescItem).toBeTruthy()
    const tbldescInput = tbldescItem!.find('input')
    await tbldescInput.setValue('订单维护')
    await tbldescInput.trigger('input')
    await flushPromises()
    await designSaveButton(wrapper, designDialog).trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('已保存')
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
    expect(wrapper.text()).toContain('订单维护')
  })

  it('saves field grid cnname edit through design save toolbar', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const designDialog = await openTableDesignOnTable(wrapper, 'Orders')
    const cnInput = await setDesignFieldCnname(designDialog, 'Name', '名称列')
    await designSaveButton(wrapper, designDialog).trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('已保存')
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
    const stored = http.rows[DATABASE_CATALOG_FIELD_MODEL]!.find(row => row['rowid'] === 'F2')
    expect(stored?.['cnname']).toBe('名称列')
    expect((cnInput.element as HTMLInputElement).value).toBe('名称列')
  })

  it('saves view output field grid cnname through design save toolbar', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const designDialog = await openViewDesignOnView(wrapper, 'OrderView')
    const outputTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '输出模型')
    await outputTab!.trigger('click')
    await flushPromises()
    await flushPromises()
    const cnInput = await setDesignFieldCnname(designDialog, 'Total', '合计列')
    await designSaveButton(wrapper, designDialog).trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('已保存')
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
    const stored = http.rows[DATABASE_CATALOG_FIELD_MODEL]!.find(row => row['rowid'] === 'F3')
    expect(stored?.['cnname']).toBe('合计列')
    expect((cnInput.element as HTMLInputElement).value).toBe('合计列')
  })

  it.each(['table', 'view'] as const)('uses the same design entry to check a lost %s save receipt', async kind => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const designDialog = kind === 'table'
      ? await openTableDesignOnTable(wrapper, 'Orders')
      : await openViewDesignOnView(wrapper, 'OrderView')
    if (kind === 'view') {
      const outputTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '输出模型')
      await outputTab!.trigger('click')
      await flushPromises()
    }
    await setDesignFieldCnname(designDialog, kind === 'table' ? 'Name' : 'Total', '订单统计字段')
    http.copySaveLostAck = true
    await designSaveButton(wrapper, designDialog).trigger('click')
    const writes = () => http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')
    await vi.waitFor(() => {
      expect(writes()).toHaveLength(1)
      expect(wrapper.text()).toContain('回执中断')
      expect(designSaveButton(wrapper, designDialog)).toBeTruthy()
    })
    await designSaveButton(wrapper, designDialog).trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('已保存'))
    expect(writes()).toHaveLength(1)
  })

  it('disables workflow design without a selected workflow', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const designDialog = await openTableDesignOnTable(wrapper, 'Orders')
    const flowTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '数据流')
    await flowTab!.trigger('click')
    await flushPromises()
    await flushPromises()
    const design = designDialog.findAll('button').find(button => button.text() === '设计')
    expect(design?.attributes('disabled')).toBeDefined()
  })

  it('opens the workflow designer for the selected physical table workflow', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dialog = await openTableDesignOnTable(wrapper, 'Orders')
    await dialog.findAll('.el-tabs__item').find(item => item.text() === '数据流')!.trigger('click')
    await flushPromises()
    const key = buildDataViewKey(DATABASE_CATALOG_WORKFLOW_MODEL, DATABASE_CATALOG_WORKFLOW_TABLE_VIEW, DATABASE_TABLE_VIEW_SCENARIO_ID)
    const workflowTable = wrapper.findAllComponents(RendererTable).find(table => table.props('dataViewKey') === key)!
    const row = workflowTable.findAll('tbody tr').find(item => item.text().includes('订单流'))
    await row!.trigger('click')
    await flushPromises()
    const workflowButton = (label: string) => workflowTable.findAll('button').find(button => button.text() === label)!
    expect(workflowButton('设计').attributes('disabled')).toBeUndefined()
    await workflowButton('刷新').trigger('click')
    await flushPromises()
    expect(workflowButton('设计').attributes('disabled')).toBeDefined()
    await workflowTable.findAll('tbody tr').find(item => item.text().includes('订单流'))!.trigger('click')
    await flushPromises()
    await workflowButton('设计').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('数据工作流设计')
    expect(wrapper.getComponent({name: 'WorkflowDesignPage'}).props('rowid')).toBe('W1')
    expect(dialog.findAll('button').find(button => button.text() === '取消')?.attributes('disabled')).toBeDefined()
    expect(findTableDesignDialog('Orders')).toBeDefined()
    expect(wrapper.getComponent({name: 'WorkflowDesignPage'}).props('rowid')).toBe('W1')
  })

  it('loads physical table preview when table design data tab opens', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await openTableDesignOnTable(wrapper, 'Orders')
    const dataTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '数据')
    expect(dataTab).toBeTruthy()
    await dataTab!.trigger('click')
    for (let attempt = 0; attempt < 8; attempt += 1) await flushPromises()
    const request = http.requests.find(request => {
      if (request.url !== '/api/DataOperation/GetData') return false
      const data = request.data as {Table?: Array<Record<string, unknown>>}
      const table = data.Table?.[0]
      return table?.['Type'] === '数据库表' && table?.['Name'] === 'Orders'
    })
    const table = (request?.data as {Table?: Array<Record<string, unknown>>} | undefined)?.Table?.[0]
    expect(table?.['Fields']).toEqual(expect.arrayContaining([
      expect.objectContaining({Name: 'Id', Description: '编号', AsName: 'Id', FieldType: '整数型', IsOutput: true, IsPKey: true}),
    ]))
    expect(table?.['Fields']).not.toEqual(expect.arrayContaining([expect.objectContaining({name: 'Id'})]))
    expect(http.requests.some(request => request.url === '/api/DataOperation/SysGetData')).toBe(false)
    const previewTable = findTableDesignDialog('Orders')!.findAll('.el-table').find(table => {
      const header = table.find('.el-table__header-wrapper').text()
      return header.includes('编号') && header.includes('名称') && !header.includes('字段')
    })
    expect(previewTable).toBeTruthy()
    expect(previewTable!.find('.el-table__header-wrapper').text()).not.toContain('rowid')
    expect(previewTable!.text()).toContain('预览行一')
  })

  it('keeps catalog field headers and a short message when physical preview fails', async () => {
    http.physicalPreviewResponseOverride = {Code: 500, Message: 'Network Error', Result: {data: {Items: [], Count: 0}}}
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await openTableDesignOnTable(wrapper, 'Orders')
    const dataTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '数据')
    await dataTab!.trigger('click')
    for (let attempt = 0; attempt < 8; attempt += 1) await flushPromises()
    const designDialog = findTableDesignDialog('Orders')!
    expect(designDialog.text()).toContain('加载数据预览失败')
    expect(designDialog.text()).not.toContain('Network Error')
    const previewTable = designDialog.findAll('.el-table').find(table => {
      const header = table.find('.el-table__header-wrapper').text()
      return header.includes('编号') && !header.includes('字段')
    })
    expect(previewTable).toBeTruthy()
    expect(previewTable!.find('.el-table__header-wrapper').text()).not.toContain('rowid')
    expect(previewTable!.text()).not.toContain('预览行一')
  })

  it('loads view preview when view design data tab opens', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await openViewDesignOnView(wrapper, 'OrderView')
    const dataTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '数据')
    await dataTab!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(http.requests.some(request => {
      if (request.url !== '/api/DataOperation/GetData') return false
      const data = request.data as {Table?: Array<Record<string, unknown>>}
      const table = data.Table?.[0]
      return table?.['Type'] === '数据库视图' && table?.['Name'] === 'OrderView'
    })).toBe(true)
    expect(wrapper.text()).toContain('100.00')
  })


  it('does not resolve a padded application reference to a different official key', async () => {
    http.rows[DATABASE_CATALOG_VIEW_MODEL]![0]!['modid'] = ' APP1 '
    http.rows[DATABASE_CATALOG_APP_SYSTEM_MODEL] = [{rowid: 'APP1', AppDesc: '主应用', AppName: 'MainApp'}]
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dialog = await openViewDesignOnView(wrapper, 'OrderView')
    await flushPromises()
    expect(dialog.get<HTMLInputElement>('input.view-design-app-row__input').element.value).toBe(' APP1 ')
  })

  it('keeps the second-page application draft on cancel and verifies a lost receipt without another write', async () => {
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const apps = Array.from({length: 21}, (_, index) => ({
      rowid: `APP${index + 1}`, AppDesc: `应用${index + 1}`, AppName: `App${index + 1}`,
    }))
    http.rows[DATABASE_CATALOG_APP_SYSTEM_MODEL] = apps
    const writes = () => http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dialog = await openViewDesignOnView(wrapper, 'OrderView')
    const ds = await load.mock.results[0]!.value
    const directory = ds.getView(DATABASE_CATALOG_APP_SYSTEM_MODEL, 'default')!
    const originalPage = directory.page
    directory.setSelectedRows([directory.rows[1]!])
    const originalSelection = directory.getSelectedValues()
    const originalView = ds.getView(DATABASE_CATALOG_VIEW_MODEL, 'default')!
    const label = () => dialog.get<HTMLInputElement>('input.view-design-app-row__input').element.value
    const picker = await openApplicationPicker(dialog)
    await picker.get('.btn-next').trigger('click')
    await vi.waitFor(() => expect(picker.text()).toContain('App21'))
    await picker.findAll('button').find(button => button.text() === '刷新候选')!.trigger('click')
    await vi.waitFor(() => expect(picker.findAll('button').some(button => button.text() === '选择' && !button.element.disabled)).toBe(true))
    await picker.findAll('button').find(button => button.text() === '选择')!.trigger('click')
    await vi.waitFor(() => expect(label()).toBe('应用21[App21]'))
    const reopened = await openApplicationPicker(dialog)
    await vi.waitFor(() => expect(reopened.text()).toContain('App1'))
    await reopened.findAll('tbody tr').find(row => row.text().includes('App1'))!.trigger('click')
    await reopened.findAll('button').find(button => button.text() === '取消')!.trigger('click')
    await flushPromises()
    expect(label()).toBe('应用21[App21]')
    expect(directory.page).toBe(originalPage)
    expect(directory.getSelectedValues()).toEqual(originalSelection)
    expect(originalView.getDirtyChanges('V1')).toEqual({modid: {from: '', to: 'APP21'}})
    expect(http.rows[DATABASE_CATALOG_VIEW_MODEL]?.[0]?.['modid']).toBe('')
    expect(writes()).toHaveLength(0)
    await wrapper.findAll('.el-tabs__item').find(item => item.text() === '输出模型')!.trigger('click')
    http.copySaveLostAck = true
    await designSaveButton(wrapper, dialog).trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('回执中断'))
    expect(writes()).toHaveLength(1)
    expect(writes()[0]?.data).toMatchObject([{TableName: DATABASE_CATALOG_VIEW_MODEL, CrudModel: {Changed: [{rowid: 'V1', modid: 'APP21'}]}}])
    expect(http.rows[DATABASE_CATALOG_VIEW_MODEL]?.[0]?.['modid']).toBe('APP21')
    const readStart = http.requests.length
    await designSaveButton(wrapper, dialog).trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('已保存'))
    const readback = http.requests.slice(readStart).find(request => request.url === '/api/DataOperation/GetData')
    expect(readback?.data).toMatchObject({Table: [{Name: DATABASE_CATALOG_VIEW_MODEL, Filter: {
      Field: 'rowid', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: ['V1']},
    }}]})
    expect(writes()).toHaveLength(1)
    wrapper.unmount()
    wrappers.splice(wrappers.indexOf(wrapper), 1)
    const other = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const fresh = await openViewDesignOnView(other, 'OrderView')
    await vi.waitFor(() => expect(fresh.get<HTMLInputElement>('input.view-design-app-row__input').element.value).toBe('应用21[App21]'))
    expect(writes()).toHaveLength(1)
  })

  it.each(['修改草稿', '刷新候选', '选择'])('retires the application picker when the target changes during %s', async label => {
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dialog = await openViewDesignOnView(wrapper, 'OrderView')
    const picker = await openApplicationPicker(dialog)
    await vi.waitFor(() => expect(picker.text()).toContain('MainApp'))
    const ds = await load.mock.results[0]!.value
    const catalog = ds.getView(DATABASE_CATALOG_VIEW_MODEL, 'default')!
    if (label === '修改草稿') {
      expect(await catalog.editRowById('V1', {modid: 'APP2'})).toBe(true)
      await flushPromises()
      expect(picker.element.isConnected).toBe(false)
      expect(catalog.getDirtyChanges('V1')).toEqual({modid: {from: '', to: 'APP2'}})
      return
    }
    const access = catalog.fieldAccess.bind(catalog)
    vi.spyOn(catalog, 'fieldAccess').mockImplementation((row, field) => {
      const current = access(row, field)
      return field === 'modid' ? {...current, write: 'denied', component: 'readonly'} : current
    })
    expect(picker.element.isConnected).toBe(true)
    const start = http.requests.length
    await picker.findAll('button').find(button => button.text() === label)!.trigger('click')
    await flushPromises()
    expect(http.requests.slice(start)).toHaveLength(0)
    expect(picker.text()).toContain('请重开选择')
    expect(catalog.getDirtyChanges('V1')).toEqual({})
  })

  it('ignores a late verified application after the original design selection changes', async () => {
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dialog = await openViewDesignOnView(wrapper, 'OrderView')
    const picker = await openApplicationPicker(dialog)
    const ds = await load.mock.results[0]!.value
    const candidate = ds.getView(DATABASE_CATALOG_APP_SYSTEM_MODEL, 'viewApplicationCandidates')!
    const catalog = ds.getView(DATABASE_CATALOG_VIEW_MODEL, 'default')!
    const create = candidate.createQueryView.bind(candidate)
    let unlock = () => {}
    const hold = new Promise<void>(resolve => { unlock = resolve })
    let read = false
    vi.spyOn(candidate, 'createQueryView').mockImplementation(id => {
      const exact = create(id)
      const original = exact.loadFromServer.bind(exact)
      vi.spyOn(exact, 'loadFromServer').mockImplementation(async options => {
        const result = await original(options)
        read = true
        await hold
        return result
      })
      return exact
    })
    try {
      await picker.findAll('button').find(button => button.text() === '选择')!.trigger('click')
      await vi.waitFor(() => expect(read).toBe(true))
      catalog.setSelectedRows([])
      await flushPromises()
    } finally { unlock() }
    await flushPromises()
    expect(catalog.getDirtyChanges('V1')).toEqual({})
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
  })

  it.each(['rename', 'revoke'] as const)('rejects the originally displayed application after %s', async change => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dialog = await openViewDesignOnView(wrapper, 'OrderView')
    const picker = await openApplicationPicker(dialog)
    await vi.waitFor(() => expect(picker.text()).toContain('MainApp'))
    if (change === 'rename') http.rows[DATABASE_CATALOG_APP_SYSTEM_MODEL]![0]!['AppDesc'] = '已改名'
    else http.hiddenFieldsByModel[DATABASE_CATALOG_APP_SYSTEM_MODEL] = ['AppName']
    await picker.findAll('button').find(button => button.text() === '选择')!.trigger('click')
    await vi.waitFor(() => expect(picker.get('[role="alert"]').text()).toMatch(/变化|不可读/))
    expect(dialog.get<HTMLInputElement>('input.view-design-app-row__input').element.value).toBe('')
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
  })

  it('does not resolve or change the stored application when the design row hides modid', async () => {
    http.rows[DATABASE_CATALOG_VIEW_MODEL]![0]!['modid'] = 'APP1'
    http.hiddenFieldsByModel[DATABASE_CATALOG_VIEW_MODEL] = ['modid']
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dialog = await openViewDesignOnView(wrapper, 'OrderView')
    expect(dialog.get<HTMLInputElement>('input.view-design-app-row__input').element.value).toBe('')
    await dialog.findAll('button').find(button => button.text() === '...')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('应用字段不可编辑'))
    expect(new DOMWrapper(document.body).findAll('.el-dialog').some(item => item.text().includes('刷新候选'))).toBe(false)
    expect(http.requests.some(request => request.url === '/api/DataOperation/GetData'
      && JSON.stringify(request.data).includes('"APP1"'))).toBe(false)
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(false)
  })

  it('picks application for view design through application option dialog', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const designDialog = await openViewDesignOnView(wrapper, 'OrderView')
    const pick = designDialog.findAll('button').find(button => button.text() === '...')
    expect(pick).toBeTruthy()
    await pick!.trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const appDialog = body.findAll('.el-dialog').find(dialog => dialog.text().includes('选择应用'))!
    const appRow = appDialog.findAll('.el-table__body-wrapper tbody tr').find(row => row.text().includes('MainApp'))
    expect(appRow).toBeTruthy()
    await appRow!.trigger('click')
    await flushPromises()
    const ok = appDialog.findAll('button').find(button => button.text() === '确定')
    await ok!.trigger('click')
    await flushPromises()
    await flushPromises()
    expect((designDialog.find('.view-design-app-row__input').element as HTMLInputElement).value).toBe('主应用[MainApp]')
    const outputTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '输出模型')
    await outputTab!.trigger('click')
    await flushPromises()
    await designSaveButton(wrapper, designDialog).trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('已保存')
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
  })

  it('syncs table metadata from table design toolbar write command', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await openTableDesignOnTable(wrapper, 'Orders')
    const sync = wrapper.findAll('button').find(button => button.text() === '同步元数据' && !button.element.hasAttribute('disabled'))
    expect(sync).toBeTruthy()
    await sync!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('元数据已同步')
    expect(http.requests.some(request => request.url?.startsWith('/api/Table/SyncMetaData/'))).toBe(true)
    expect(wrapper.text()).toContain('SyncedCol')
  })
})
