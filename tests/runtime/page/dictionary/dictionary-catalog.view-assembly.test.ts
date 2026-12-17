import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {DataSet, SparkData, DataViewFilterCodec} from '@spark-appworks/spark-data'
import {DataViewFilterLocal} from '../../../../packages/spark-data/src/query/filter/data-view-filter-local'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {LowcodeDictionary} from '@/platform-adapters/resources/structured-config/dictionary/resource'
import {config, DOMWrapper, flushPromises} from '@vue/test-utils'
import {RendererTable, RendererFilter, SparkPageRenderer} from '@spark-appworks/spark-component'
import {DictionaryHttp, fixture} from '../../../../src/platform-adapters/api/platform/resources/structured-config/dictionary/tests/workspace.fixture'
import {buildOptionSourceFromView} from '../../../../packages/spark-component/src/components/fields/options/option-source'
import {models, CatalogHttp, CatalogDictionaryHttp, sets, wrappers, originalStubs, openCatalog} from './dictionary-catalog.fixtures'

vi.mock('@/views/features/data-platform/structured-config/data-dictionary/ui/catalog-tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/data-platform/structured-config/data-dictionary/ui/catalog-tool/style.css', 'utf8')}
})
vi.mock('@/views/features/data-platform/structured-config/data-dictionary/ui/definition-tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/data-platform/structured-config/data-dictionary/ui/definition-tool/style.css', 'utf8')}
})
vi.mock('@/views/features/data-platform/structured-config/data-dictionary/ui/entries-tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/data-platform/structured-config/data-dictionary/ui/entries-tool/style.css', 'utf8')}
})

const service = vi.hoisted(() => ({readSpaceDefinition: vi.fn(), readModel: vi.fn(), readRequestScope: vi.fn()}))
let http: CatalogHttp, runtime: DataSpaceRuntimeApi, dictionaryHttp: DictionaryHttp
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return http},
  lowcodeApi: {readRequestScope: service.readRequestScope, dataSpace: {design: service, get runtime() {return runtime}}},
}))

beforeEach(() => {
  http = new CatalogHttp()
  dictionaryHttp = new CatalogDictionaryHttp()
  service.readRequestScope.mockReturnValue({token: 'scope', headers: {'X-AppId': 'APP'}})
  service.readSpaceDefinition.mockResolvedValue({dataSpaceId: 'CATALOG', name: '字典目录', raw: {}})
  service.readModel.mockImplementation(({metaName}: {metaName: string}) => Promise.resolve(models.find(m => m.metaName === metaName)))
  runtime = new DataSpaceRuntimeApi({http, readScope: service.readRequestScope})
  vi.spyOn(LowcodeDictionary, 'loadEditor').mockImplementation(async () => {
    const {dataSet} = fixture(dictionaryHttp, false, LowcodeDictionary.editorScenarioId)
    sets.push(dataSet)
    return {dataSet}
  })
})
afterEach(() => {wrappers.splice(0).forEach(w => w.unmount()); sets.splice(0).forEach(ds => ds.destroy()); vi.restoreAllMocks(); vi.unstubAllGlobals(); config.global.stubs = originalStubs})

describe('dictionary catalog formal view assembly', () => {
  it('follows a changed formal catalog sort and lookup instead of a TypeScript literal', async () => {
    const sourcePath = resolve(process.cwd(), 'config/pages/data-platform/data-dictionary/catalog-views.json')
    const document = JSON.parse(readFileSync(sourcePath, 'utf8')) as {
      tables: {_Base_DictType: {views: {default: {sortExpression: unknown; queryConfig: {filterLookups: Array<Record<string, string>>}}}}}
    }
    document.tables._Base_DictType.views.default.sortExpression = [{field: 'TypeName', direction: 'asc'}]
    document.tables._Base_DictType.views.default.queryConfig.filterLookups[0]!['matchField'] = 'rowid'
    const dataSet = await LowcodeDictionary.loadCatalog('CATALOG', JSON.stringify(document)); sets.push(dataSet)
    const view = dataSet.getView('_Base_DictType', 'default')!
    expect(view.sortExpression).toEqual([{field: 'TypeName', direction: 'asc'}])
    expect(view.toJson().queryConfig?.filterLookups?.[0]).toEqual({
      field: 'createuser', sourceViewKey: 'CATALOG@Base_UserInfo@default', matchField: 'rowid', valueField: 'rowid',
    })
    const implementation = readFileSync(resolve(process.cwd(), 'src/platform-adapters/resources/structured-config/dictionary/resource.ts'), 'utf8')
    expect(implementation).not.toContain('filterLookups')
    expect(implementation).not.toContain('crttime')
    expect(implementation).not.toContain('rootParentValue')
    service.readModel.mockClear()
  })

  it('loads application options from their own formal DataSet without rereading catalog models', async () => {
    const dataSet = await LowcodeDictionary.loadApplicationOptions('CATALOG'); sets.push(dataSet)
    const options = dataSet.getView('Base_AppSystemList', 'default')!
    expect(dataSet.scenarioId).toBe('CATALOG')
    expect(Object.keys(dataSet.tables)).toEqual(['Base_AppSystemList'])
    expect(options.valueField).toBe('rowid')
    expect(options.labelField).toBe('AppDesc')
    expect(options.rows).toMatchObject([{rowid: 'APP', AppDesc: '应用说明', AppName: '应用名称'}])
    expect(service.readModel).toHaveBeenCalledTimes(1)
    expect(service.readModel).toHaveBeenCalledWith(expect.objectContaining({dataSpaceId: 'CATALOG', metaName: 'Base_AppSystemList'}))
    expect(http.requests.map(request => (request.data as {Table: Array<{Name: string}>}).Table[0]?.Name)).toEqual(['Base_AppSystemList'])
  })

  it('loads every formally returned dictionary in the unscoped directory, including other and empty AppIds', async () => {
    http.dictionaryRows = [
      {rowid: 'D1', AppId: 'APP', TypeName: '当前应用'},
      {rowid: 'D2', AppId: 'OTHER-APP', TypeName: '其它应用'},
      {rowid: 'D3', AppId: null, TypeName: '共享目录'},
      {rowid: 'D4', AppId: '', TypeName: '未归属目录'},
    ]
    const dataSet = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(dataSet)
    const view = dataSet.getView('_Base_DictType', 'default')!
    expect(view.rows.map(row => row['rowid'])).toEqual(['D1', 'D2', 'D3', 'D4'])
    expect(view.total).toBe(4)
    expect(http.requests.filter(request => (request.data as {Table?: Array<{Name: string}>}).Table?.[0]?.Name === '_Base_DictType'))
      .toHaveLength(1)
    expect(JSON.stringify(http.requests.at(-1)?.data)).not.toContain('OTHER-APP')
  })
  it('keeps the request scope guard while not deriving the directory filter from X-AppId', async () => {
    service.readRequestScope.mockReturnValue({token: 'scope', headers: {}})
    await expect(LowcodeDictionary.loadCatalog('CATALOG')).rejects.toThrow('请先选择应用')
    expect(http.requests).toHaveLength(0)
  })

  it('consumes the catalog add permission while retaining browsing and refresh', async () => {
    http.allowAdd = false
    const {wrapper} = await openCatalog()
    const add = wrapper.findAll('button').find(button => button.text() === '新增字典')!
    expect(add.attributes('disabled')).toBeDefined()
    expect(wrapper.findComponent(RendererTable).text()).toContain('配色')
    expect(wrapper.findAll('button').find(button => button.text() === '刷新')!.attributes('disabled')).toBeUndefined()
    await add.trigger('click'); await flushPromises()
    expect(wrapper.text()).not.toContain('正在读取字典设计')
    expect(wrapper.text()).not.toContain('保存设计')
  })
  it('keeps standard toolbar actions bound and sorts through the catalog view with its application filter', async () => {
    const {wrapper} = await openCatalog()
    expect(wrapper.text()).toContain('数据字典')
    const table = wrapper.findComponent(RendererTable)
    const headerButtons = () => wrapper.findAll('button').filter(button => ['新增字典', '方案设计', '打开数据维护', '刷新'].some(label => button.text() === label))
    expect(headerButtons().map(button => button.text())).toEqual(expect.arrayContaining(['新增字典', '方案设计', '打开数据维护', '刷新']))
    expect(wrapper.findAll('button').find(button => button.text() === '新增字典')!.element.hasAttribute('disabled')).toBe(false)
    const design = () => wrapper.findAll('button').find(button => button.text() === '方案设计')!
    expect(design().attributes('disabled')).toBeDefined()
    await table.get('.el-table__body .el-table__row').trigger('click'); await flushPromises()
    expect(design().attributes('disabled')).toBeUndefined()
    http.requests.length = 0
    const nameHeader = table.findAll('th').find(header => header.text().includes('字典名称'))!
    await nameHeader.get('.sort-caret.descending').trigger('click'); await flushPromises()
    expect(http.requests).toHaveLength(1)
    expect(http.requests[0]!.data).toMatchObject({Table: [{Name: '_Base_DictType', Fields: expect.arrayContaining([
      expect.objectContaining({Name: 'TypeName', OrderType: 'descending'}),
    ])}]})
    expect(JSON.stringify(http.requests[0]!.data)).not.toContain('"Value":"APP"')
  })
  it('renders the catalog tool against the exact directory data space', async () => {
    const {wrapper} = await openCatalog()
    const renderer = wrapper.getComponent(SparkPageRenderer)
    const runtime = renderer.props('pageRuntime')
    expect(runtime.call.mainScenarioId).toBe('CATALOG')
    const catalog = runtime.getDataSet('CATALOG')?.getView('_Base_DictType', 'default')
    const table = renderer.getComponent(RendererTable)
    expect(table.props('dataViewKey')).toBe('CATALOG@_Base_DictType@default')
    expect(runtime.resolveView(table.props('dataViewKey')!)).toBe(catalog)
    const queries = http.requests.length
    await table.get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    expect(catalog?.getSelectedValues()).toEqual(['D1'])
    expect(http.requests).toHaveLength(queries)
    expect(renderer.get('style').text()).toContain(`[data-page="${runtime.instanceId}"].spark-page-container .dictionary-catalog-page`)
  })
  it.each(['000000', 0, ''])('roundtrips an explicit root parent %j without treating unrelated orphans as roots', rootParentValue => {
    const config = new ScenarioViewConfig('CATALOG', JSON.stringify({scenarioId: 'CATALOG', tables: {
      Categories: {modelBinding: {modelId: 'categories', modelName: 'Categories'}, views: {default: {treeConfig: {rootParentValue}}}},
    }}))
    expect(config.toJSON()).toMatchObject({tables: {Categories: {views: {default: {treeConfig: {rootParentValue}}}}}})
    const tree = SparkData.createTreeManager({rootParentValue}, [
      {id: 'root', parentId: rootParentValue, name: '根'}, {id: 'child', parentId: 'root', name: '子'},
      {id: 'orphan', parentId: 'missing', name: '孤立'},
    ])
    expect(tree.buildNestedTree()).toMatchObject([{id: 'root', children: [{id: 'child'}]}])
    expect(tree.getRoots()).toHaveLength(1)
    expect(tree.getNode('root')?.parentId).toBe(rootParentValue)
  })
  it('roundtrips an exact typed root-parent set through scenario config and DataSet assembly', () => {
    const rootParentValues=[null,'',0,'0','000000'] as const
    const input={
      scenarioId:'ROOTS',
      tables:{
        Categories:{
          modelBinding:{modelId:'categories',modelName:'Categories'},
          views:{
            default:{
              treeConfig:{idField:'rowid',parentIdField:'prowid',textField:'Name',rootParentValues},
            },
          },
        },
      },
    }
    const config=new ScenarioViewConfig('ROOTS',JSON.stringify(input))
    expect(config.toJSON()).toMatchObject({tables:{Categories:{views:{default:{treeConfig:{rootParentValues}}}}}})
    const assemble=(scenario:ScenarioViewConfig)=>{
      const tables=(scenario.toJSON() as {tables:Record<string,{modelBinding:unknown;views:unknown}>}).tables
      const definition=tables['Categories']!
      return DataSet.fromJson({scenarioId:'ROOTS',dataSetName:'Roots',tables:{Categories:{tableName:'Categories',
        modelBinding:definition.modelBinding,columns:[{name:'rowid',type:'string',isPrimaryKey:true},
          {name:'prowid',type:'string'},{name:'Name',type:'string'}],views:definition.views}}})
    }
    const first=assemble(config)
    expect(first.getView('Categories','default')?.treeConfig?.rootParentValues).toEqual(rootParentValues)
    const reopenedConfig=new ScenarioViewConfig('ROOTS',JSON.stringify(config.toJSON()))
    const reopened=assemble(reopenedConfig)
    expect(reopened.getView('Categories','default')?.treeConfig?.rootParentValues).toEqual(rootParentValues)
    first.destroy();reopened.destroy()
  })
  it.each([{value:true},{value:{}},{value:[null,true]}])('rejects invalid tree root-parent sets %j and dual declarations', ({value:invalidRootParentValues}) => {
    expect(()=>new ScenarioViewConfig('ROOTS',JSON.stringify({scenarioId:'ROOTS',tables:{Categories:{
      modelBinding:{modelId:'categories',modelName:'Categories'},views:{default:{treeConfig:{rootParentValues:invalidRootParentValues}}},
    }}}))).toThrow('rootParentValues')
    expect(()=>new ScenarioViewConfig('ROOTS',JSON.stringify({scenarioId:'ROOTS',tables:{Categories:{
      modelBinding:{modelId:'categories',modelName:'Categories'},views:{default:{treeConfig:{rootParentValue:'root',rootParentValues:[null,'root']}}},
    }}}))).toThrow('rootParentValue')
  })
  it('binds auxiliary labels by their formal reference field without changing dictionary IDs', async () => {
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    expect(ds.getView('Base_UserInfo', 'default')?.valueField).toBe('rowid')
    expect(ds.getView('Base_UserInfo', 'default')?.primaryKey).toBe('ID')
    expect(ds.getView('Base_UserInfo', 'default')?.rows[0]?.['UserName']).toBe('张三')
    expect(ds.getView('Base_StructureType', 'default')?.treeConfig).toMatchObject({idField: 'rowid', parentIdField: 'Mrowid', textField: 'Name'})
    expect(ds.getView('_Base_DictType', 'default')?.rows[0]).toMatchObject({createuser: 'U-ROW', StructureTypeID: 'S1'})
  })
  it('filters by a selected application, clears back to the full native scope, and preserves server page totals', async () => {
    http.dictionaryRows = Array.from({length: 23}, (_, index) => ({rowid: `D${index + 1}`,
      AppId: index % 2 ? 'OTHER' : 'APP', TypeName: `字典${index + 1}`}))
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    const view = ds.getView('_Base_DictType', 'default')!
    http.requests.length = 0
    await view.executeFilter({field: 'AppId', operator: 'eq', value: 'APP'})
    expect(view.rows).toHaveLength(12)
    expect(view.total).toBe(12)
    await view.setPageSize(10)
    await view.setPage(2)
    expect(view.rows).toHaveLength(2)
    expect(view.total).toBe(12)
    expect(http.requests.at(-1)?.data).toMatchObject({PageParam: {index: 2, size: 10}})
    await view.executeFilter(undefined)
    expect(view.rows).toHaveLength(10)
    expect(view.total).toBe(23)
    expect(http.requests.at(-1)?.data).toMatchObject({PageParam: {index: 1, size: 10}})
    expect(JSON.stringify(http.requests.at(-1)?.data)).not.toContain('"Field":"AppId"')
    expect(view.filterExpression).toBeUndefined()
  })
  it('selects and clears the standard AppId filter through its bound application DataView', async () => {
    http.dictionaryRows = [
      {rowid: 'D1', AppId: 'APP', TypeName: '当前应用字典'},
      {rowid: 'D2', AppId: 'OTHER', TypeName: '其它应用字典'},
    ]
    const {wrapper} = await openCatalog()
    const table = wrapper.findComponent(RendererTable)
    const filter = table.findComponent(RendererFilter)
    const appItem = filter.findAll('.el-form-item').find(item => item.find('label').text() === '所属应用')!
    const select = appItem.find('.el-select')
    expect(select.exists()).toBe(true)
    await select.find('.el-select__wrapper').trigger('click'); await flushPromises()
    const appOption = Array.from(document.querySelectorAll('.el-select-dropdown__item')).find(item => item.textContent?.includes('应用说明'))
    expect(appOption).toBeDefined()
    await new DOMWrapper(appOption!).trigger('click'); await flushPromises()
    expect(table.find('.el-table__body').text()).toContain('当前应用字典')
    expect(table.find('.el-table__body').text()).not.toContain('其它应用字典')
    expect(JSON.stringify(http.requests.at(-1)?.data)).toContain('"Value":"APP"')
    await select.find('.el-select__wrapper').trigger('mouseenter')
    const clear = select.find('.el-select__clear')
    expect(clear.exists()).toBe(true)
    await clear.trigger('click'); await flushPromises()
    expect(table.find('.el-table__body').text()).toContain('其它应用字典')
    expect(table.find('.el-table__body').text()).toContain('当前应用字典')
    expect(JSON.stringify(http.requests.at(-1)?.data)).not.toContain('"Value":"APP"')
  })
  it('reports auxiliary query failures and releases the partially assembled DataSet', async () => {
    http.failUsers = true
    const destroy = vi.spyOn(DataSet.prototype, 'destroy')
    await expect(LowcodeDictionary.loadCatalog('CATALOG')).rejects.toThrow('用户目录读取失败')
    expect(destroy).toHaveBeenCalled()
  })
  it('queries all matching creator names and sends reference ROWIDs without mutating auxiliary view state', async () => {
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    const users = ds.getView('Base_UserInfo', 'default')!
    const rows = users.rows
    users.setSelectedRows([rows[0]!])
    http.userRows.push({ID: 'U-PK2', rowid: 'U-ROW2', UserName: '张四'}, {ID: 'U-PK3', rowid: 'U-ROW3', UserName: '李三'})
    http.requests.length = 0
    const view = ds.getView('_Base_DictType', 'default')!
    await view.executeFilter({field: 'createuser', operator: 'contains', value: '张'})
    expect(http.requests).toHaveLength(2)
    const request = http.requests.at(-1)?.data as {Table: Array<{Filter: unknown}>}
    expect(DataViewFilterCodec.decode(request.Table[0]!.Filter).toJSON()).toMatchObject(
      {field: 'createuser', operator: 'in', value: ['U-ROW', 'U-ROW2']})
    expect(view.filterExpression).toEqual({field: 'createuser', operator: 'contains', value: '张'})
    expect(users.rows).toBe(rows)
    expect(users.getSelectedValues()).toEqual(['U-PK'])
  })
  it('keeps an empty name match false even inside an OR expression', async () => {
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    const view = ds.getView('_Base_DictType', 'default')!
    await view.executeFilter({logic:'or', filters:[{field:'createuser',operator:'contains',value:'无人匹配'},
      {field:'TypeName',operator:'eq',value:'特定字典'}]})
    const request = http.requests.at(-1)?.data as {Table: Array<{Filter: unknown}>}
    const filter = new DataViewFilterLocal(DataViewFilterCodec.decode(request.Table[0]!.Filter))
    expect(filter.matches({AppId:'APP',createuser:'无人匹配ID',TypeName:'其他字典'})).toBe(false)
    expect(filter.matches({AppId:'APP',createuser:'U-ROW',TypeName:'特定字典'})).toBe(true)
    expect(filter.matches({AppId:'OTHER',createuser:'U-ROW',TypeName:'特定字典'})).toBe(true)
  })
  it.each(['hideUserName','maskUserName','hideUserValue','failUsers'] as const)('does not dispatch the catalog query when creator lookup %s fails', async flag => {
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    http[flag] = true; http.requests.length = 0
    const view = ds.getView('_Base_DictType', 'default')!
    await view.executeFilter({field:'createuser',operator:'contains',value:'张'})
    expect(view.loadingError).not.toBeNull()
    expect(http.requests.every(request => (request.data as {Table:Array<{Name:string}>}).Table[0]!.Name === 'Base_UserInfo')).toBe(true)
  })
  it('keeps creator lookup on sorting and paging and removes it on filter reset', async () => {
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    const view = ds.getView('_Base_DictType', 'default')!
    http.requests.length = 0
    await view.executeFilter({field:'createuser',operator:'contains',value:'张'})
    await view.setSort([{field:'TypeName',direction:'asc'}]); await view.setPage(2); await view.refresh()
    expect(http.requests).toHaveLength(8)
    for (const request of http.requests.filter(request => (request.data as {Table:Array<{Name:string}>}).Table[0]!.Name === '_Base_DictType')) {
      expect(JSON.stringify(request.data)).toContain('U-ROW')
      expect(JSON.stringify(request.data)).not.toContain('APP')
    }
    await view.executeFilter(undefined)
    expect(http.requests).toHaveLength(9)
    expect(JSON.stringify(http.requests.at(-1)?.data)).not.toContain('U-ROW')
  })
  it('does not dispatch an obsolete catalog request after a slower creator search resolves', async () => {
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    const view = ds.getView('_Base_DictType', 'default')!
    http.userRows.push({ID:'U-PK2',rowid:'U-ROW2',UserName:'李四'})
    let release!: () => void, started!: () => void
    const ready = new Promise<void>(resolve => {started=resolve})
    const wait = new Promise<void>(resolve => {release=resolve})
    http.pauseNextUsers = () => {started(); return wait}
    http.requests.length = 0
    const previous = view.executeFilter({field:'createuser',operator:'contains',value:'张'})
    await ready
    await view.executeFilter({field:'createuser',operator:'contains',value:'李'})
    release(); await previous
    const targetRequests = http.requests.filter(request => (request.data as {Table:Array<{Name:string}>}).Table[0]!.Name === '_Base_DictType')
    expect(targetRequests).toHaveLength(1)
    expect(JSON.stringify(targetRequests[0]?.data)).toContain('U-ROW2')
    expect(view.filterExpression).toEqual({field:'createuser',operator:'contains',value:'李'})
    expect(view.loadingError).toBeNull()
  })
  it('fails an invalid scoped lookup and preserves configuration through serialization', async () => {
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    const view = ds.getView('_Base_DictType', 'default')!
    expect(view.toJson().queryConfig?.filterLookups?.[0]).toEqual({field:'createuser',sourceViewKey:'CATALOG@Base_UserInfo@default',matchField:'UserName',valueField:'rowid'})
    view.queryConfig = {...view.queryConfig,filterLookups:[{...view.queryConfig.filterLookups![0]!,sourceViewKey:'OTHER@Base_UserInfo@default'}]}
    http.requests.length = 0
    await view.executeFilter({field:'createuser',operator:'contains',value:'张'})
    expect(view.loadingError?.message).toContain('DATA_VIEW_FILTER_LOOKUP_SOURCE')
    expect(http.requests).toHaveLength(0)
  })
  it('combines lookup input with the auxiliary view scope rather than replacing it', async () => {
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    http.userRows.push({ID:'OTHER-PK',rowid:'OTHER-ROW',UserName:'张四'})
    const users = ds.getView('Base_UserInfo','default')!
    users.filterExpression = {field:'rowid',operator:'eq',value:'U-ROW'}
    await ds.getView('_Base_DictType','default')!.executeFilter({field:'createuser',operator:'contains',value:'张'})
    expect(JSON.stringify(http.requests.at(-1)?.data)).toContain('U-ROW')
    expect(JSON.stringify(http.requests.at(-1)?.data)).not.toContain('OTHER-ROW')
  })
  it('withdraws catalog options on deselection and waits for an explicit scoped read', async () => {
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    const parent = ds.getView('Base_StructureType', 'default')!, types = ds.getView('_Base_DictType', 'default')!
    parent.setSelectedRows(parent.rows)
    ds.addCascade({parentTable: 'Base_StructureType', parentViewId: 'default', childTable: '_Base_DictType', childViewId: 'default',
      autoLoad: false, filterBindings: [{targetField: 'StructureTypeID', emptyValueMode: 'omit'}]})
    await types.refresh()
    expect(types.loadingError).toBeNull()
    expect(types.rows).toHaveLength(1)
    http.requests.length = 0
    parent.setSelectedRows([])
    expect(buildOptionSourceFromView(types, {labelField: 'TypeName', childrenField: 'children'})).toEqual([])
    await types.refresh()
    expect(types.loadingError).toBeNull()
    expect(http.requests).toHaveLength(0)
    expect(types.rows).toEqual([])
    parent.setSelectedRows(parent.rows)
    expect(http.requests).toHaveLength(0)
    await types.refresh()
    expect(types.loadingError).toBeNull()
    expect(http.requests).toHaveLength(1)
    expect(types.rows).toHaveLength(1)
  })
  it('does not bypass query dependencies on a lookup source', async () => {
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    ds.addCascade({parentTable: 'Base_StructureType', parentViewId: 'default', childTable: 'Base_UserInfo', childViewId: 'default',
      autoLoad: false, filterBindings: [{sourceField: 'rowid', targetField: 'rowid'}]})
    http.requests.length = 0
    const view = ds.getView('_Base_DictType', 'default')!
    await view.executeFilter({field: 'createuser', operator: 'contains', value: '张'})
    expect(view.loadingError?.message).toContain('DATA_VIEW_FILTER_LOOKUP_SOURCE')
    expect(http.requests).toHaveLength(0)
  })
  it('roundtrips lookup configuration through scenario pagedata without runtime rows', async () => {
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    const queryConfig = ds.getView('_Base_DictType', 'default')!.queryConfig
    const config = new ScenarioViewConfig('CATALOG', JSON.stringify({scenarioId: 'CATALOG', tables: {
      _Base_DictType: {modelBinding: {modelId: '_Base_DictType-model', modelName: '_Base_DictType'}, views: {default: {queryConfig}}},
    }}))
    const reopened = new ScenarioViewConfig('CATALOG', JSON.stringify(config.toJSON()))
    expect(reopened.toJSON()).toMatchObject({tables: {_Base_DictType: {views: {default: {queryConfig}}}}})
    expect(JSON.stringify(reopened.toJSON())).not.toContain('张三')
    expect(JSON.stringify(reopened.toJSON())).not.toContain('U-ROW')
  })
  it('does not expose a hidden auxiliary label through standard option presentation', async () => {
    http.hideUserName = true
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    const source = buildOptionSourceFromView(ds.getView('Base_UserInfo', 'default')!, {labelField: 'UserName', childrenField: 'children'})
    expect(JSON.stringify(source)).not.toContain('张三')
    expect(source).toEqual([])
  })
  it.each(['maskUserName', 'hideUserValue'] as const)('excludes options when %s is protected', async protection => {
    http[protection] = true
    const ds = await LowcodeDictionary.loadCatalog('CATALOG'); sets.push(ds)
    expect(buildOptionSourceFromView(ds.getView('Base_UserInfo', 'default')!, {labelField: 'UserName', childrenField: 'children'})).toEqual([])
  })
  it('rejects unreadable tree labels before they can enter the tree manager cache', async () => {
    http.hideStructureName = true
    await expect(LowcodeDictionary.loadCatalog('CATALOG')).rejects.toThrow('SPARK_TREE_FIELD_UNAVAILABLE')
  })
  it.each([null, true, {}, []])('rejects invalid root parent configuration %j', rootParentValue => {
    expect(() => new ScenarioViewConfig('CATALOG', JSON.stringify({scenarioId: 'CATALOG', tables: {
      Categories: {modelBinding: {modelId: 'categories', modelName: 'Categories'}, views: {default: {treeConfig: {rootParentValue}}}},
    }}))).toThrow('rootParentValue')
  })
  it('renders resolved labels and applies and resets the standard filter without a page query implementation', async () => {
    const {wrapper} = await openCatalog()
    const table = wrapper.findComponent(RendererTable)
    expect(table.find('.el-table__body').text()).toContain('张三')
    expect(table.find('.el-table__body').text()).toContain('基础')
    const filter = table.findComponent(RendererFilter)
    expect(filter.exists()).toBe(true)
    http.requests.length = 0
    await filter.findAll('.el-form-item').find(item => item.find('label').text() === '字典名称')!.get('input').setValue('配色')
    await flushPromises()
    expect(JSON.stringify(http.requests.at(-1)?.data)).toContain('配色')
    expect(JSON.stringify(http.requests.at(-1)?.data)).not.toContain('"Value":"APP"')
    const reset = filter.findAll('button').find(button => button.text().includes('重置'))!
    await reset.trigger('click'); await flushPromises()
    expect(JSON.stringify(http.requests.at(-1)?.data)).not.toContain('"Value":"APP"')
    expect(JSON.stringify(http.requests.at(-1)?.data)).not.toContain('配色')
    await filter.findAll('.el-form-item').find(item => item.find('label').text() === '创建人')!.get('input').setValue('张')
    await flushPromises()
    expect(JSON.stringify(http.requests.at(-1)?.data)).toContain('U-ROW')
    await reset.trigger('click'); await flushPromises()
    http.unresolvedCreator = true
    const beforeRefresh = http.requests.length
    await wrapper.findAll('button').find(button => button.text() === '刷新')!.trigger('click'); await flushPromises()
    expect(http.requests.length).toBe(beforeRefresh + 1)
    expect(table.find('.el-table__body').text()).toContain('OLD-ID')
    expect(wrapper.text()).toContain('创建人')
  })
})
