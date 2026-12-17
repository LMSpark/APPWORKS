import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {computed} from 'vue'
import {useTableAndViewState} from '@/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-state'
import {useTableAndViewAction} from '@/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-action'
import {useTableAndViewProjection} from '@/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-projection'
import {useTableAndViewRefresh} from '@/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-refresh'
import {DataSet, RequestState} from '@spark-appworks/spark-data'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {DATABASE_CATALOG_DB_MODEL, DATABASE_CATALOG_VIEW_MODEL, DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_TABLE_VIEW, DATABASE_CATALOG_TABLE_MODEL, LowcodeDatabaseTableView} from '@/platform-adapters/resources/database/catalog/table-view'
import {
  DATABASE_TABLE_PREVIEW_RESULT_TABLE,
  DATABASE_VIEW_PREVIEW_RESULT_TABLE,
  databaseCatalogHasTablePreview,
  databaseCatalogHasViewPreview,
  databaseCatalogPreviewColumns,
  databaseCatalogPreviewRefresh,
  databaseCatalogViewPreviewRefresh,
  requireDatabaseCatalogPreviewView,
  requireDatabaseCatalogViewPreviewView,
} from '@/platform-adapters/resources/database/catalog/table/preview-view-ops'
import {
  DATABASE_TABLE_VIEW_SCENARIO_ID,
  DatabaseTableViewHttp,
  bootstrapDatabaseTableViewRuntime,
} from './table-view.fixture'

const service = vi.hoisted(() => ({readSpaceDefinition: vi.fn(), readModel: vi.fn(), readRequestScope: vi.fn()}))
let http: DatabaseTableViewHttp, runtime: DataSpaceRuntimeApi
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return http},
  lowcodeApi: {readRequestScope: service.readRequestScope, application: {get: () => ({application: {id: 'APP'}})}, dataSpace: {design: service, get runtime() {return runtime}}},
}))

const sets: DataSet[] = []

beforeEach(() => {
  http = new DatabaseTableViewHttp()
  runtime = bootstrapDatabaseTableViewRuntime(http, service)
})

afterEach(() => {sets.splice(0).forEach(ds => ds.destroy()); vi.clearAllMocks()})

async function selectSource(ds:DataSet,kind:'table'|'view'='table'){
  const databases=ds.getView(DATABASE_CATALOG_DB_MODEL)!
  databases.setSelectedRows([databases.rows[0]!])
  const source=ds.getView(kind==='table'?DATABASE_CATALOG_TABLE_MODEL:DATABASE_CATALOG_VIEW_MODEL)!
  await source.refresh()
  source.setSelectedRows([source.rows.find(row=>source.getPkKey(row)===(kind==='table'?'T1':'V1'))!])
  if(kind==='table')await ds.getView(DATABASE_CATALOG_FIELD_MODEL,DATABASE_CATALOG_FIELD_TABLE_VIEW)!.refresh()
}

describe('database/catalog/table/preview-view-ops', () => {
  it('loads physical table preview through GetData readonly command view', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    expect(databaseCatalogHasTablePreview(ds)).toBe(true)
    const databases = ds.getView(DATABASE_CATALOG_DB_MODEL, 'default')!
    databases.setSelectedRows([databases.rows[0]!])
    const tables = ds.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')!
    await tables.refresh()
    const selectedTable = tables.rows.find(row => tables.getPkKey(row) === 'T1')!
    tables.setSelectedRows([selectedTable])
    const fields = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_TABLE_VIEW)!
    await fields.refresh()
    const preview = requireDatabaseCatalogPreviewView(ds)
    await databaseCatalogPreviewRefresh(ds, preview, {
      dbId: 'DB1',
      tableName: 'Orders',
      tblid: 'T1',
      pageIndex: 1,
      pageSize: 10,
    })
    expect(http.requests.some(request => {
      if (request.url !== '/api/DataOperation/GetData') return false
      const data = request.data as {Table?: Array<Record<string, unknown>>}
      const table = data.Table?.[0]
      return table?.['Type'] === '数据库表' && table?.['DbId'] === 'DB1' && table?.['Name'] === 'Orders'
    })).toBe(true)
    const request = http.requests.filter(request => request.url === '/api/DataOperation/GetData'
      && (request.data as {Table?: Array<Record<string, unknown>>}).Table?.[0]?.['Type'] === '数据库表').slice(-1)[0]
    const descriptor = (request?.data as {Table?: Array<Record<string, unknown>>} | undefined)?.Table?.[0]
    expect(descriptor?.['PrimaryKeyFields']).toBe('Id')
    expect(descriptor?.['DbName']).toBe('DB1')
    expect(descriptor?.['Fields']).toEqual([
      {Name: 'Id', Description: '编号', FieldType: '整数型', IsOutput: true, AsName: 'Id', IsPKey: true, Order: 1},
      {Name: 'Name', Description: '名称', FieldType: '字符串型', IsOutput: true, AsName: 'Name', IsPKey: false, Order: 2},
    ])
    expect(descriptor?.['Fields']).not.toEqual(expect.arrayContaining([expect.objectContaining({name: 'Id'})]))
    expect(preview.rows.some(row => row['Name'] === '预览行一')).toBe(true)
    expect(preview.total).toBe(2)
    expect(ds.getView(DATABASE_TABLE_PREVIEW_RESULT_TABLE, 'default')).toBe(preview)
  })

  it('does not save catalog IsVisible while previewing a physical table', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await selectSource(ds)
    const preview = requireDatabaseCatalogPreviewView(ds)
    const before = http.requests.length

    await databaseCatalogPreviewRefresh(ds, preview, {
      dbId: 'DB1', tableName: 'Orders', tblid: 'T1', pageIndex: 1, pageSize: 10,
    })

    const later = http.requests.slice(before)
    expect(later.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(false)
    expect(later.some(request => request.url === '/api/DataOperation/SysGetData')).toBe(false)
    expect(http.rows[DATABASE_CATALOG_TABLE_MODEL]?.find(row => row['rowid'] === 'T1')).not.toHaveProperty('IsVisible')
    expect(preview.rows.some(row => row['Name'] === '预览行一')).toBe(true)
  })

  it('preserves a public baseline rejection without changing query authority or metadata', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const databases = ds.getView(DATABASE_CATALOG_DB_MODEL, 'default')!
    databases.setSelectedRows([databases.rows[0]!])
    const tables = ds.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')!
    await tables.refresh()
    tables.setSelectedRows([tables.rows.find(row => tables.getPkKey(row) === 'T1')!])
    const fields = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_TABLE_VIEW)!
    await fields.refresh()
    const preview = requireDatabaseCatalogPreviewView(ds)
    http.physicalPreviewPublicBaseline = true
    const before = http.requests.length

    const failure:unknown=await databaseCatalogPreviewRefresh(ds, preview, {
      dbId: 'DB1', tableName: 'Orders', tblid: 'T1',
    }).catch((error:unknown)=>error)

    const later = http.requests.slice(before)
    expect(later.filter(request => request.url === '/api/DataOperation/GetData')).toHaveLength(1)
    expect(later.some(request => request.url === '/api/DataOperation/SysGetData')).toBe(false)
    expect(failure).toBe(preview.loadingError)
    expect(failure).toHaveProperty('message',expect.stringContaining('公开查询基线'))
    expect(later.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(false)
    const descriptor = (later[0]?.data as {Table?: Array<Record<string, unknown>>}).Table?.[0]
    expect(descriptor?.['Fields']).toEqual(expect.arrayContaining([
      expect.objectContaining({Name: 'Id', IsPKey: true, IsOutput: true}),
    ]))
    expect(preview.rows).toEqual([])
    expect(preview.requestState).toBe(RequestState.Failed)
    expect(preview.loadingError?.message).toContain('公开查询基线')
    expect(http.rows[DATABASE_CATALOG_TABLE_MODEL]?.find(row => row['rowid'] === 'T1')).not.toHaveProperty('IsVisible')
  })

  it('sends an empty Fields array when the catalog has no fields for the table', async () => {
    http.rows[DATABASE_CATALOG_FIELD_MODEL] = []
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await selectSource(ds)
    const preview = requireDatabaseCatalogPreviewView(ds)

    await databaseCatalogPreviewRefresh(ds, preview, {
      dbId: 'DB1', tableName: 'Orders', tblid: 'T1', pageIndex: 1, pageSize: 10,
    })

    const request = http.requests.filter(item => item.url === '/api/DataOperation/GetData'
      && (item.data as {Table?: Array<Record<string, unknown>>}).Table?.[0]?.['Type'] === '数据库表').slice(-1)[0]
    const descriptor = (request?.data as {Table?: Array<Record<string, unknown>>}).Table?.[0]
    expect(descriptor?.['Fields']).toEqual([])
    expect(descriptor).not.toHaveProperty('PrimaryKeyFields')
  })

  it('loads database view preview through GetData readonly command view', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await selectSource(ds,'view')
    expect(databaseCatalogHasViewPreview(ds)).toBe(true)
    const preview = requireDatabaseCatalogViewPreviewView(ds)
    await databaseCatalogViewPreviewRefresh(ds, preview, {
      dbId: 'DB1',
      viewName: 'OrderView',
      pageIndex: 1,
      pageSize: 10,
    })
    expect(http.requests.some(request => {
      if (request.url !== '/api/DataOperation/GetData') return false
      const data = request.data as {Table?: Array<Record<string, unknown>>}
      const table = data.Table?.[0]
      return table?.['Type'] === '数据库视图' && table?.['Name'] === 'OrderView'
    })).toBe(true)
    expect(preview.rows.some(row => row['Total'] === '100.00')).toBe(true)
    expect(ds.getView(DATABASE_VIEW_PREVIEW_RESULT_TABLE, 'default')).toBe(preview)
  })

  it('does not publish physical preview columns when the application scope changes during the request', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await selectSource(ds)
    const preview = requireDatabaseCatalogPreviewView(ds)
    const originalColumns = preview.columns.map(column => column.name)
    http.onPhysicalPreviewResponse = () => service.readRequestScope.mockReturnValue({
      token: 'changed-scope', headers: {'X-AppId': 'OTHER', 'x-FormKey': DATABASE_TABLE_VIEW_SCENARIO_ID},
    })

    await expect(databaseCatalogPreviewRefresh(ds, preview, {
      dbId: 'DB1', tableName: 'Orders', tblid: 'T1', pageIndex: 1, pageSize: 10,
    })).rejects.toThrow('请求所属应用或登录身份已变化')

    expect(preview.columns.map(column => column.name)).toEqual(originalColumns)
    expect(preview.rows).toEqual([])
  })

  it('uses DataView page inputs for the physical request and preserves the service total', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await selectSource(ds)
    const preview = requireDatabaseCatalogPreviewView(ds)

    await databaseCatalogPreviewRefresh(ds, preview, {
      dbId: 'DB1', tableName: 'Orders', tblid: 'T1', pageIndex: 1, pageSize: 1,
    })
    await databaseCatalogPreviewRefresh(ds, preview, {
      dbId: 'DB1', tableName: 'Orders', tblid: 'T1', pageIndex: 2, pageSize: 1,
    })

    const request = http.requests.filter(request => request.url === '/api/DataOperation/GetData'
      && (request.data as {Table?: Array<Record<string, unknown>>}).Table?.[0]?.['Type'] === '数据库表').slice(-1)[0]
    expect(request?.data).toMatchObject({PageParam: {index: 2, size: 1}})
    expect(preview.rows.map(row => row['Id'])).toEqual(['2'])
    expect(preview.total).toBe(2)
  })

  it('keeps an empty physical result as a successful loaded empty view', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await selectSource(ds)
    const preview = requireDatabaseCatalogPreviewView(ds)
    http.physicalPreviewRowsOverride = []

    await databaseCatalogPreviewRefresh(ds, preview, {
      dbId: 'DB1', tableName: 'Orders', tblid: 'T1', pageIndex: 1, pageSize: 10,
    })

    expect(preview.requestState).toBe(RequestState.Loaded)
    expect(preview.loadingError).toBeNull()
    expect(preview.rows).toEqual([])
    expect(preview.total).toBe(0)
  })

  it('rejects a non-success GetData AjaxResult instead of accepting it as an empty preview', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await selectSource(ds)
    const preview = requireDatabaseCatalogPreviewView(ds)
    http.physicalPreviewResponseOverride = {Code: 500, Message: '物理资源查询被拒绝', Result: {data: {Items: [], Count: 0}}}

    await expect(databaseCatalogPreviewRefresh(ds, preview, {
      dbId: 'DB1', tableName: 'Orders', tblid: 'T1', pageIndex: 1, pageSize: 10,
    })).rejects.toMatchObject({name: 'LowcodeApiError', code: 500, message: '物理资源查询被拒绝'})
    expect(http.requests.some(request => request.url === '/api/DataOperation/SysGetData')).toBe(false)
    expect(preview.requestState).toBe(RequestState.Failed)
    expect(preview.rows).toEqual([])
  })

  it('rejects a string success code because AjaxResult Code must be numeric', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await selectSource(ds)
    const preview = requireDatabaseCatalogPreviewView(ds)
    http.physicalPreviewResponseOverride = {Code: '200', Message: 'OK', Result: {data: {Items: [], Count: 0}}}

    const refresh = databaseCatalogPreviewRefresh(ds, preview, {
      dbId: 'DB1', tableName: 'Orders', tblid: 'T1', pageIndex: 1, pageSize: 10,
    })
    await expect(refresh).rejects.toMatchObject({name: 'LowcodeApiError', code: 0})
    await expect(refresh).rejects.toThrow('lowcode 响应缺少数字 Code')
    expect(preview.requestState).toBe(RequestState.Failed)
  })

  it('uses the standard failure message when a numeric error code has a blank message', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await selectSource(ds)
    const preview = requireDatabaseCatalogPreviewView(ds)
    http.physicalPreviewResponseOverride = {Code: 503, Message: '  ', Result: {data: {Items: [], Count: 0}}}

    const refresh = databaseCatalogPreviewRefresh(ds, preview, {
      dbId: 'DB1', tableName: 'Orders', tblid: 'T1', pageIndex: 1, pageSize: 10,
    })
    await expect(refresh).rejects.toMatchObject({name: 'LowcodeApiError', code: 503})
    await expect(refresh).rejects.toThrow('lowcode 请求失败')
  })

  it('rejects a bare payload without the formal GetData AjaxResult', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await selectSource(ds)
    const preview = requireDatabaseCatalogPreviewView(ds)
    http.physicalPreviewResponseOverride = {data: {Items: [{rowid: 'LEGACY', Name: 'Legacy'}], Count: 1}}

    await expect(databaseCatalogPreviewRefresh(ds, preview, {
      dbId: 'DB1', tableName: 'Orders', tblid: 'T1', pageIndex: 1, pageSize: 10,
    })).rejects.toThrow()
    expect(preview.rows).toEqual([])
  })
})

it('keeps the newer displayed table page when an earlier request returns last', async () => {
  const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
  sets.push(ds)
  const databases = ds.getView(DATABASE_CATALOG_DB_MODEL)!
  databases.setSelectedRows([databases.rows[0]!])
  const tables = ds.getView(DATABASE_CATALOG_TABLE_MODEL)!
  await tables.refresh()
  tables.setSelectedRows([tables.rows.find(row => tables.getPkKey(row) === 'T1')!])
  await ds.getView(DATABASE_CATALOG_FIELD_MODEL,DATABASE_CATALOG_FIELD_TABLE_VIEW)!.refresh()
  const state = useTableAndViewState({scenarioId: computed(() => DATABASE_TABLE_VIEW_SCENARIO_ID)})
  const display = requireDatabaseCatalogPreviewView(ds)
  state.dataSet.value = ds
  state.tableView.value = tables
  state.previewView.value = display
  const page = useTableAndViewRefresh({state, action: useTableAndViewAction({state}), projection: useTableAndViewProjection({state})})
  const replies: Array<(value: unknown) => void> = []
  const post = vi.spyOn(http, 'post').mockImplementation(() => new Promise(resolve => {replies.push(resolve)}))
  try {
    display.configure({page: 1, pageSize: 1})
    const first = page.refreshTablePreview()
    await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    display.configure({page: 2})
    const second = page.refreshTablePreview()
    await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    const response = (Id: string) => ({Code: 200, Result: {primaryKeyField: 'Id', data: {Items: [{Id}], Count: 2}}})
    replies[1]!(response('new'))
    await second
    expect(display.rows).toMatchObject([{Id: 'new'}])
    replies[0]!(response('old'))
    await first
    expect(state.previewFailure.value).toBe('')
    expect(display.rows).toMatchObject([{Id: 'new'}])
    expect(post).toHaveBeenCalledTimes(2)
  } finally {post.mockRestore()}
})

it.each(['db','name','id','missing','hidden','partial','duplicate','alias'])('refuses unproven table projection before GetData (%s)',async mode=>{
  if(mode==='hidden')http.hiddenFieldsByModel[DATABASE_CATALOG_FIELD_MODEL]=['enname']
  if(mode==='duplicate')http.rows[DATABASE_CATALOG_TABLE_MODEL]!.push({rowid:'T4',dbid:'DB1',tblname:'Orders',schemaName:'other'})
  if(mode==='alias')http.rows[DATABASE_CATALOG_FIELD_MODEL]![1]!['AsName']='Id'
  const ds=await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
  sets.push(ds)
  await selectSource(ds)
  const fields=ds.getView(DATABASE_CATALOG_FIELD_MODEL,DATABASE_CATALOG_FIELD_TABLE_VIEW)!
  if(mode==='partial'){fields.configure({pageSize:1});await fields.refresh()}
  if(mode==='hidden'||mode==='partial'||mode==='alias')expect(databaseCatalogPreviewColumns(ds,'T1')).toEqual([])
  const before=http.requests.length
  await expect(databaseCatalogPreviewRefresh(ds,requireDatabaseCatalogPreviewView(ds),{
    dbId:mode==='db'?'DB2':'DB1',tableName:mode==='name'?'Other':'Orders',tblid:mode==='id'?'T3':mode==='missing'?'MISSING':'T1',
  })).rejects.toThrow()
  expect(http.requests.slice(before)).toEqual([])
})

it('shows only requested output aliases and never projects unrequested response columns',async()=>{
  http.rows[DATABASE_CATALOG_FIELD_MODEL]![1]!['AsName']='Label'
  const ds=await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
  sets.push(ds)
  await selectSource(ds)
  http.physicalPreviewRowsOverride=[{Id:'1',Label:'allowed',Name:'original',Extra:'unexpected',rowid:'not-requested'}]
  const view=requireDatabaseCatalogPreviewView(ds)
  await databaseCatalogPreviewRefresh(ds,view,{dbId:'DB1',tableName:'Orders',tblid:'T1'})
  expect(databaseCatalogPreviewColumns(ds,'T1').map(column=>column.name)).toEqual(['Id','Label'])
  expect(view.readSnapshot().rows).toEqual([{Id:'1',Label:'allowed'}])
  expect(view.primaryKey).toBe('')
})

it('rejects the previous field query even if its replacement has the same names',async()=>{
  const ds=await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
  sets.push(ds)
  await selectSource(ds)
  const view=requireDatabaseCatalogPreviewView(ds)
  let release:(body:unknown)=>void=()=>{}
  const post=vi.spyOn(http,'post').mockReturnValueOnce(new Promise(resolve=>{release=resolve}))
  try{
    const pending=databaseCatalogPreviewRefresh(ds,view,{dbId:'DB1',tableName:'Orders',tblid:'T1'})
    await vi.waitFor(()=>expect(post).toHaveBeenCalledOnce())
    await ds.getView(DATABASE_CATALOG_FIELD_MODEL,DATABASE_CATALOG_FIELD_TABLE_VIEW)!.refresh()
    release({Code:200,Result:{primaryKeyField:'Id',data:{Items:[{Id:'1',Name:'late'}],Count:1}}})
    await expect(pending).rejects.toThrow()
    expect(view.rows).toEqual([])
  }finally{post.mockRestore()}
})

it.each(['schema','duplicate','selection','hidden'])('guards the selected database view before transport (%s)',async mode=>{
  if(mode==='schema')http.rows[DATABASE_CATALOG_VIEW_MODEL]![0]!['SchemaName']='other'
  if(mode==='duplicate')http.rows[DATABASE_CATALOG_VIEW_MODEL]!.push({rowid:'V2',dbid:'DB1',vewname:'OrderView',SchemaName:'other'})
  if(mode==='hidden')http.hiddenFieldsByModel[DATABASE_CATALOG_VIEW_MODEL]=['vewname']
  const ds=await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
  sets.push(ds)
  await selectSource(ds,'view')
  if(mode==='selection')http.interceptors.request.use({onRequest:config=>{
    ds.getView(DATABASE_CATALOG_VIEW_MODEL)!.setSelectedRows([])
    return config
  }})
  const before=http.requests.length
  await expect(databaseCatalogViewPreviewRefresh(ds,requireDatabaseCatalogViewPreviewView(ds),{dbId:'DB1',viewName:'OrderView'})).rejects.toThrow()
  expect(http.requests.slice(before)).toEqual([])
})
