/**
 * DataView 事件流测试
 *
 * 覆盖：
 * - currentRowChanged / selectedRowsChanged / cleared 独立事件
 * - events.on / events.off 订阅语义
 * - 通过 DataView.selection 驱动 UI 状态变化
 */

import { describe, it, expect, vi } from 'vitest'
import { DataView, RequestState, SparkData, type CrudResult } from '@spark-appworks/spark-data'
import { setMember } from '../test-type-helpers'

describe('query completion lifecycle', () => {
  it('distinguishes missing query inputs from undefined without depending on property order', () => {
    const view = DataView.fromJson({}, 'Items', 'inputs'), changed = vi.fn()
    view.events.on('configChanged', changed)
    try {
      view.queryContext = {key: undefined}
      expect(changed).toHaveBeenCalledTimes(1)
      view.queryContext = {amount: 0, enabled: false}
      view.queryContext = {enabled: false, amount: 0}
      expect(changed).toHaveBeenCalledTimes(2)
      view.queryContext = {enabled: false, amount: null}
      view.queryContext = {enabled: false, amount: NaN}
      expect(changed).toHaveBeenCalledTimes(4)
    } finally {view.destroy()}
  })

  it('notifies native consumers when query inputs are replaced without dispatching a query', () => {
    const view = DataView.fromJson({}, 'Items', 'inputs'), changed = vi.fn()
    view.events.on('configChanged', changed)
    try {
      view.queryContext = {WFOBJID: 'WF-2'}
      expect(changed).toHaveBeenCalledTimes(1)
      expect(view.queryContext).toEqual({WFOBJID: 'WF-2'})
      expect(view.requestState).toBe(RequestState.Idle)
      view.queryContext = view.queryContext
      expect(changed).toHaveBeenCalledTimes(1)
    } finally {view.destroy()}
  })
  function fixture() {
    const ds = SparkData.createDataSet({scenarioId: 'S', dataSetName: 'Completion', tables: {Items: {
      tableName: 'Items', columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'name', type: 'string'}],
      api: {list: {url: '/items', method: 'GET'}}, views: {default: {onRequestComplete: 'loaded', autoCurrentFirst: true}},
    }}})
    const view = ds.getView('Items')!
    const list = vi.fn<() => Promise<CrudResult>>(async () => ({success: true, data: {rows: [{id: 1}], total: 1}}))
    setMember(view.dataTable!, '_crudService', {list})
    return {ds, view, list}
  }

  describe.each(['list', 'tree'])('published %s request', mode => {
    it.each(['dispatch', 'response', 'completion'])('honors the original guard at %s', async phase => {
      const {ds, view, list} = fixture(), completed = vi.fn()
      let current = phase !== 'dispatch'
      const respond = () => {if (phase === 'response') current = false}
      const fetchNested = vi.fn(async () => {respond(); return [{id: 2}]})
      setMember(view, 'treeManager', {fetchNested})
      list.mockImplementation(async () => {respond(); return {success: true, data: {rows: [{id: 2}], total: 1}}})
      ds.bindFormalQueryGuard(() => {if (!current) throw Error('publication changed')})
      view.events.on('requestCompleted', completed)
      view.events.on('requestStateChanged', state => {
        if (phase === 'completion' && state === RequestState.Loaded) current = false
      })
      try {
        const read = mode === 'list' ? view.loadFromServer() : view.loadTreeNested()
        if (phase === 'completion') await expect(read).resolves.toMatchObject({success: false})
        else {
          await expect(read).rejects.toThrow('publication changed')
          expect(view.rows).toHaveLength(0)
        }
        expect(mode === 'list' ? list : fetchNested).toHaveBeenCalledTimes(phase === 'dispatch' ? 0 : 1)
        expect(completed).not.toHaveBeenCalled()
      } finally {ds.destroy()}
    })
  })

  it('round trips the explicit function name, supports clearing and rejects script text', () => {
    const {ds, view} = fixture()
    try {
      expect(DataView.fromJson(view.toJson(), 'Items', 'copy').onRequestComplete).toBe('loaded')
      expect(view.createQueryView('auxiliary').onRequestComplete).toBe('')
      for (const value of [false, null, 'loaded()', 'function loaded() {}', ' loaded ', 'page.loaded']) {
        expect(() => DataView.fromJson({onRequestComplete: value}, 'Items', 'bad')).toThrow('onRequestComplete')
      }
      view.configure({onRequestComplete: ''})
      expect(view.onRequestComplete).toBe('')
      expect(view.toJson().onRequestComplete).toBeUndefined()
    } finally {ds.destroy()}
  })

  it('fires after result and pointer acceptance for each query, independently of row editing', async () => {
    const {ds, view, list} = fixture(), completed = vi.fn(() => ({state: view.requestState, id: view.currentRow?.['id']}))
    const off = ds.onAnyViewChange({requestCompleted: completed})
    try {
      await view.loadFromServer()
      await view.refresh()
      await view.setPage(2)
      await view.setSort([{field: 'id', direction: 'desc'}])
      await view.setFilter({field: 'id', operator: 'eq', value: 1})
      expect(completed).toHaveBeenCalledTimes(list.mock.calls.length)
      expect(completed).toHaveBeenCalledWith('Items', 'default')
      expect(completed.mock.results.every(result => result.type === 'return'
        && result.value.state === RequestState.Loaded && result.value.id === 1)).toBe(true)
      const count = completed.mock.calls.length
      view.setCurrentRow(null)
      view.updateFromServer([{id: 1}])
      expect(completed).toHaveBeenCalledTimes(count)
      off()
      await view.refresh()
      expect(completed).toHaveBeenCalledTimes(count)
    } finally {off(); ds.destroy()}
  })

  it.each([['list', false], ['list', true], ['nested', false], ['nested', true]] as const)(
    'does not emit %s completion after Loaded changes scope (restored: %s)', async (operation, restored) => {
      const {ds, view, list} = fixture(), completed = vi.fn()
      const fetchNested = vi.fn().mockResolvedValue([{id: 1, children: [{id: 2}]}])
      if (operation === 'nested') setMember(view, 'treeManager', {fetchNested})
      const load = () => operation === 'nested' ? view.loadTreeNested() : view.loadFromServer()
      const switchFilter = (state: RequestState) => {
        if (state !== RequestState.Loaded) return
        view.events.off('requestStateChanged', switchFilter)
        const before = view.filterExpression
        view.filterExpression = {field: 'id', operator: 'eq', value: 2}
        if (restored) view.filterExpression = before
      }
      try {
        view.events.on('requestCompleted', completed)
        view.events.on('requestStateChanged', switchFilter)
        const original = await load()
        expect(completed).not.toHaveBeenCalled()
        expect(original.success).toBe(false)
        expect(() => view.readSnapshot()).toThrow('DATA_VIEW_READ_RESULT')
        const executed = operation === 'nested' ? fetchNested : list
        expect(executed).toHaveBeenCalledOnce()
        await expect(load()).resolves.toMatchObject({success:true})
        expect(completed).toHaveBeenCalledOnce()
        expect(executed).toHaveBeenCalledTimes(2)
      } finally {
        if (operation === 'nested') setMember(view, 'treeManager', undefined)
        ds.destroy()
      }
    },
  )
  it.each(['page', 'sort'] as const)('requires the same %s when publishing completion', async field => {
    const {ds, view, list} = fixture(), completed = vi.fn()
    const changeScope = (state: RequestState) => {
      if (state !== RequestState.Loaded) return
      view.events.off('requestStateChanged', changeScope)
      if (field === 'page') view.page = 2
      else view.sortExpression = [{field: 'id', direction: 'desc'}]
    }
    try {
      view.events.on('requestCompleted', completed)
      view.events.on('requestStateChanged', changeScope)
      await expect(view.requestRefresh({defer:false})).resolves.toMatchObject({refreshStatus:'invalidated'})
      expect(completed).not.toHaveBeenCalled()
      expect(list).toHaveBeenCalledOnce()
      await expect(view.requestRefresh({defer:false})).resolves.toMatchObject({refreshStatus:'read'})
      expect(completed).toHaveBeenCalledOnce()
      expect(list).toHaveBeenCalledTimes(2)
    } finally {ds.destroy()}
  })

  it('still completes when the accepted list response sets the effective page and limit', async () => {
    const {ds, view, list} = fixture(), completed = vi.fn(() => [view.page, view.pageSize])
    list.mockResolvedValueOnce({success:true, data:{rows:[{id:1}], total:15, page:3, pageSize:4}})
    try {
      view.events.on('requestCompleted', completed)
      await expect(view.requestRefresh({defer:false})).resolves.toMatchObject({refreshStatus:'read'})
      expect(completed).toHaveBeenCalledOnce()
      expect(completed.mock.results[0]?.value).toEqual([3,4])
    } finally {ds.destroy()}
  })

  it('rejects a list when auto-positioning changes the sort after accepting server pagination', async () => {
    const {ds, view, list} = fixture(), completed = vi.fn()
    list.mockResolvedValueOnce({success: true, data: {rows: [{id: 1}], total: 15, page: 3, pageSize: 4}})
    view.events.on('requestCompleted', completed)
    const changeSort = () => {
      view.events.off('currentRowChanged', changeSort)
      view.sortExpression = [{field: 'id', direction: 'desc'}]
    }
    view.events.on('currentRowChanged', changeSort)
    try {
      await expect(view.loadFromServer()).resolves.toMatchObject({success: false})
      expect(completed).not.toHaveBeenCalled()
      expect([view.page, view.pageSize]).toEqual([3, 4])
      await expect(view.loadFromServer()).resolves.toMatchObject({success: true})
      expect(completed).toHaveBeenCalledOnce()
    } finally {ds.destroy()}
  })

  it('gives the completion notification to the newer query started by a Loaded observer', async () => {
    const {ds, view, list} = fixture(), completed = vi.fn(() => view.rows[0]?.['id'])
    list.mockResolvedValueOnce({success: true, data: {rows: [{id: 1}], total: 1}})
    list.mockResolvedValueOnce({success: true, data: {rows: [{id: 2}], total: 1}})
    let newer: Promise<CrudResult> | undefined
    const reload = (state: RequestState) => {
      if (state !== RequestState.Loaded) return
      view.events.off('requestStateChanged', reload)
      newer = view.loadFromServer()
    }
    view.events.on('requestStateChanged', reload)
    view.events.on('requestCompleted', completed)
    try {
      const original = await view.loadFromServer()
      expect(await newer).toMatchObject({success: true})
      expect(original).toMatchObject({success: false})
      expect(completed).toHaveBeenCalledOnce()
      expect(completed).toHaveReturnedWith(2)
    } finally {ds.destroy()}
  })

  it('does not dispatch an independent tree query if its Loading observer changes scope', async () => {
    const {ds, view} = fixture(), completed = vi.fn()
    const fetchNested = vi.fn().mockResolvedValue([{id: 1, children: [{id: 2}]}])
    setMember(view, 'treeManager', {fetchNested})
    view.events.on('requestCompleted', completed)
    const changePage = (state: RequestState) => {
      if (state !== RequestState.Loading) return
      view.events.off('requestStateChanged', changePage)
      view.page = 2
    }
    view.events.on('requestStateChanged', changePage)
    try {
      await expect(view.loadTreeNested()).resolves.toMatchObject({success: false})
      expect(fetchNested).not.toHaveBeenCalled()
      expect(completed).not.toHaveBeenCalled()
      await expect(view.loadTreeNested()).resolves.toMatchObject({success: true})
      expect(fetchNested).toHaveBeenCalledOnce()
      expect(completed).toHaveBeenCalledOnce()
    } finally {setMember(view, 'treeManager', undefined); ds.destroy()}
  })

  it('does not complete failed, superseded or disposed requests', async () => {
    const {ds, view, list} = fixture(), completed = vi.fn()
    view.events.on('requestCompleted', completed)
    list.mockResolvedValueOnce({success: false, message: 'rejected'})
    await view.loadFromServer()
    list.mockRejectedValueOnce(new Error('offline'))
    await view.refresh()
    expect(view.loadingError?.message).toBe('offline')
    for (const dispose of [false, true]) {
      let resolve!: (result: CrudResult) => void
      list.mockImplementationOnce(() => new Promise(done => {resolve = done}))
      const loading = view.refresh()
      await vi.waitFor(() => expect(resolve).toBeTypeOf('function'))
      if (dispose) ds.destroy()
      else view.queryConfig = {allPages: true}
      resolve({success: true, data: {rows: [{id: 2}], total: 1}})
      await loading
    }
    expect(completed).not.toHaveBeenCalled()
  })

  it('keeps an accepted query successful when a completion subscriber throws', async () => {
    const {ds, view} = fixture()
    view.events.on('requestCompleted', () => {throw new Error('completion failed')})
    try {
      expect((await view.loadFromServer()).success).toBe(true)
      expect(view.requestState).toBe(RequestState.Loaded)
      expect(view.loadingError).toBeNull()
    } finally {ds.destroy()}
  })

  it('completes the nested tree query only after successful acceptance', async () => {
    const {ds, view} = fixture(), completed = vi.fn()
    const fetchNested = vi.fn().mockResolvedValue([{id: 1, children: [{id: 2}]}])
    setMember(view, 'treeManager', {fetchNested})
    view.events.on('requestCompleted', completed)
    try {
      expect((await view.loadTreeNested()).success).toBe(true)
      expect(view.rows[0]?.['children']).toMatchObject([{id: 2}])
      expect(completed).toHaveBeenCalledTimes(1)
      fetchNested.mockRejectedValueOnce(new Error('tree failed'))
      await expect(view.loadTreeNested()).rejects.toThrow('tree failed')
      expect(completed).toHaveBeenCalledTimes(1)
    } finally {setMember(view, 'treeManager', undefined); ds.destroy()}
  })
})

function createTestDataSet() {
  return SparkData.createDataSet({
    dataSetName: 'TestDS',
    tables: {
      Departments: {
        tableName: 'Departments',
        columns: [
          { name: 'id', type: 'number', isPrimaryKey: true },
          { name: 'name', type: 'string' }
        ],
        views: {
          default: {
            rows: [
              { id: 1, name: 'Engineering' },
              { id: 2, name: 'Marketing' }
            ],
            autoCurrentFirst: false,
            autoSelectFirst: false
          }
        }
      },
      Users: {
        tableName: 'Users',
        columns: [
          { name: 'id', type: 'number', isPrimaryKey: true },
          { name: 'deptId', type: 'number' },
          { name: 'name', type: 'string' }
        ],
        views: {
          default: {
            rows: [
              { id: 101, deptId: 1, name: 'Alice' },
              { id: 102, deptId: 1, name: 'Bob' }
            ]
          }
        }
      }
    },
    resourceRelations: [
      {
        parentTable: 'Departments',
        childTable: 'Users',
        filterExpression: {logic: 'and', filters: [{field: 'deptId', operator: 'eq', value: {Type: 'GetTableField', Field: 'id'}}]},
      }
    ],
    viewCascades: [
      {
        parentTable: 'Departments',
        parentViewId: 'default',
        childTable: 'Users',
        childViewId: 'default',
        filterBindings: [{ sourceField: 'id', targetField: 'deptId' }],
        autoLoad: false,
      }
    ]
  })
}

describe('DataView 独立事件监听（currentRowChanged / selectedRowsChanged / cleared）', () => {
  it('setCurrentRow 触发 currentRowChanged 事件', () => {
    const ds = createTestDataSet()
    const handler = vi.fn()

    const deptView = ds.getView('Departments')!
    deptView.events.on('currentRowChanged', handler)
    deptView.selection.setCurrentRow(deptView.rows[0]!)

    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler).toHaveBeenCalledWith(deptView.rows[0], undefined)
  })

  it('setCurrentRow(null) 触发 currentRowChanged 事件', () => {
    const ds = createTestDataSet()
    const deptView = ds.getView('Departments')!
    deptView.selection.setCurrentRow(deptView.rows[0]!)

    const handler = vi.fn()
    deptView.events.on('currentRowChanged', handler)
    deptView.selection.setCurrentRow(null)

    expect(handler).toHaveBeenCalled()
    expect(handler).toHaveBeenCalledWith(null, undefined)
  })

  it('setSelectedRows 触发 selectedRowsChanged 事件', () => {
    const ds = createTestDataSet()
    const handler = vi.fn()

    const deptView = ds.getView('Departments')!
    deptView.events.on('selectedRowsChanged', handler)
    deptView.selection.setSelectedRows([deptView.rows[0]!, deptView.rows[1]!])

    expect(handler).toHaveBeenCalled()
    expect(handler).toHaveBeenCalledWith(
      [deptView.rows[0]!, deptView.rows[1]!],
      undefined
    )
  })

  it('clearAll 归零服务端总数并在只有总数残留时触发 cleared 事件', () => {
    const ds = createTestDataSet()
    const deptView = ds.getView('Departments')!
    deptView.selection.setCurrentRow(deptView.rows[0]!)
    deptView.updateFromServer({rows: [], total: 2})

    const handler = vi.fn()
    deptView.events.on('cleared', handler)
    deptView.clearAll()

    expect(deptView.total).toBe(0)
    expect(handler).toHaveBeenCalled()
  })

  it('setCurrentRow 同一行重复设置不触发事件（去重）', () => {
    const ds = createTestDataSet()
    const handler = vi.fn()

    const deptView = ds.getView('Departments')!
    deptView.events.on('currentRowChanged', handler)

    const row = deptView.rows[0]!
    deptView.selection.setCurrentRow(row)
    const countAfterFirst = handler.mock.calls.length
    deptView.selection.setCurrentRow(row)

    expect(handler).toHaveBeenCalledTimes(countAfterFirst)
  })

  it('setSelectedRows 同样内容重复设置不触发事件（去重）', () => {
    const ds = createTestDataSet()
    const handler = vi.fn()

    const deptView = ds.getView('Departments')!
    deptView.events.on('selectedRowsChanged', handler)

    const rows = [deptView.rows[0]!, deptView.rows[1]!]
    deptView.selection.setSelectedRows(rows)
    const countAfterFirst = handler.mock.calls.length
    deptView.selection.setSelectedRows(rows)

    expect(handler.mock.calls.length).toBe(countAfterFirst)
  })

  it('每次视图状态变化都触发对应的独立事件', () => {
    const ds = createTestDataSet()
    const currentRowHandler = vi.fn()
    const selectedRowsHandler = vi.fn()

    const deptView = ds.getView('Departments')!
    deptView.events.on('currentRowChanged', currentRowHandler)
    deptView.events.on('selectedRowsChanged', selectedRowsHandler)

    deptView.selection.setCurrentRow(deptView.rows[0]!)
    deptView.selection.setSelectedRows([deptView.rows[1]!])

    expect(currentRowHandler).toHaveBeenCalledTimes(1)
    expect(selectedRowsHandler).toHaveBeenCalledTimes(1)
  })

  it('events.off 取消监听', () => {
    const ds = createTestDataSet()
    const handler = vi.fn()

    const deptView = ds.getView('Departments')!
    deptView.events.on('currentRowChanged', handler)

    deptView.selection.setCurrentRow(deptView.rows[0]!)
    const countBeforeOff = handler.mock.calls.length
    expect(countBeforeOff).toBeGreaterThan(0)

    deptView.events.off('currentRowChanged', handler)
    deptView.selection.setCurrentRow(deptView.rows[1]!)
    expect(handler).toHaveBeenCalledTimes(countBeforeOff)
  })
})

describe('DataView 独立事件 events.on / events.off（事件订阅）', () => {
  it('setCurrentRow 自动触发 currentRowChanged，不自动同步 selectedRows', () => {
    const ds = createTestDataSet()
    const currentRowCb = vi.fn()
    const selectedRowsCb = vi.fn()
    const deptView = ds.getView('Departments')!
    deptView.events.on('currentRowChanged', currentRowCb)
    deptView.events.on('selectedRowsChanged', selectedRowsCb)

    deptView.selection.setCurrentRow(deptView.rows[0]!)

    expect(currentRowCb).toHaveBeenCalledTimes(1)
    expect(selectedRowsCb).toHaveBeenCalledTimes(0)
  })
})

describe('DataView 事件流端到端', () => {
  it('setCurrentRow 触发完整能力流：级联监听器与状态事件都收到通知', () => {
    const ds = createTestDataSet()
    const events: string[] = []

    const deptView = ds.getView('Departments')!
    deptView.events.on('currentRowChanged', () => events.push('currentRowChanged'))
    deptView.events.on('selectedRowsChanged', () => events.push('selectedRowsChanged'))
    deptView.events.on('currentRowChanged', () => events.push('listener2:Departments.default'))

    deptView.selection.setCurrentRow(deptView.rows[0]!)

    expect(events).toContain('listener2:Departments.default')
    expect(events).toContain('currentRowChanged')
  })

  it('retrieveRecord 触发 crud:before / crud:after 事件', async () => {
    const ds = SparkData.createDataSet({
      dataSetName: 'RetrieveEventDS',
      tables: {
        Users: {
          tableName: 'Users',
          columns: [
            { name: 'id', type: 'number', isPrimaryKey: true },
            { name: 'name', type: 'string' },
          ],
          api: { retrieve: { url: '/api/users/{id}', method: 'GET' } },
          views: { default: { rows: [] } },
        },
      },
    })
    const view = ds.getView('Users', 'default')!
    const table = view.dataTable!
    const before = vi.fn()
    const after = vi.fn()
    const mockCrud = {
      retrieve: vi.fn(async () => ({ success: true, data: { id: 7, name: 'Loaded' } })),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      list: vi.fn(),
      batchCreate: vi.fn(),
      batchUpdate: vi.fn(),
      batchDelete: vi.fn(),
      importData: vi.fn(),
      exportData: vi.fn(),
      getHttpClient: vi.fn(),
    }

    setMember(table, '_crudService', mockCrud)
    setMember(view, '_crudDelegate', undefined)

    view.events.on('crud:before', before)
    view.events.on('crud:after', after)

    const result = await view.retrieveRecordById(7)

    expect(result.success).toBe(true)
    expect(before).toHaveBeenCalledTimes(1)
    expect(before.mock.calls[0]?.[0].operation).toBe('retrieve')
    expect(after).toHaveBeenCalledTimes(1)
    expect(after.mock.calls[0]?.[0].operation).toBe('retrieve')
  })
})

describe('DataView 领域事件覆盖运行时状态', () => {
  const waitRowsDebounce = () => new Promise(resolve => setTimeout(resolve, 25))

  it('updateFromServer 通过 rowsChanged 通知行数据更新', async () => {
    const ds = createTestDataSet()
    const deptView = ds.getView('Departments')!
    const rowsChanged = vi.fn()

    deptView.events.on('rowsChanged', rowsChanged)
    deptView.updateFromServer([{ id: 3, name: 'Sales' }])
    await waitRowsDebounce()

    expect(deptView.rows).toHaveLength(1)
    expect(deptView.rows[0]?.['name']).toBe('Sales')
    expect(rowsChanged).toHaveBeenCalledTimes(1)
  })

  it('DataSet.onAnyViewChange 转发 configChanged 和 editingChanged', () => {
    const ds = createTestDataSet()
    const configChanged = vi.fn()
    const editingChanged = vi.fn()
    const off = ds.onAnyViewChange({ configChanged, editingChanged })

    const deptView = ds.getView('Departments')!
    deptView.applyViewConfig({ page: 2 })
    deptView.updateEditingValue(1, 'name', 'Engineering Draft')

    expect(configChanged).toHaveBeenCalledWith('Departments', 'default')
    expect(editingChanged).toHaveBeenCalledWith('Departments', 'default')

    off()
  })

  it('requestData 通过 requestStateChanged 通知请求状态', async () => {
    const ds = createTestDataSet()
    const deptView = ds.getView('Departments')!
    const states: RequestState[] = []

    deptView.events.on('requestStateChanged', state => states.push(state))
    await deptView.requestData()

    expect(states).toContain(RequestState.Loaded)
    expect(deptView.requestState).toBe(RequestState.Loaded)
  })

  it('resetState 通过领域事件清空 rows 和 selection', async () => {
    const ds = createTestDataSet()
    const deptView = ds.getView('Departments')!
    const rowsChanged = vi.fn()
    const currentRowChanged = vi.fn()
    const selectedRowsChanged = vi.fn()

    deptView.setCurrentRow(deptView.rows[0]!)
    deptView.events.on('rowsChanged', rowsChanged)
    deptView.events.on('currentRowChanged', currentRowChanged)
    deptView.events.on('selectedRowsChanged', selectedRowsChanged)

    deptView.resetState()
    await waitRowsDebounce()

    expect(deptView.rows).toHaveLength(0)
    expect(deptView.currentRow).toBeNull()
    expect(rowsChanged).toHaveBeenCalledTimes(1)
    expect(currentRowChanged).toHaveBeenCalledWith(null)
    expect(selectedRowsChanged).toHaveBeenCalledWith([])
  })

  it('recomputeColumns 通过 rowsChanged 通知计算列更新', async () => {
    const ds = SparkData.createDataSet({
      dataSetName: 'ComputedEventsDS',
      tables: {
        Orders: {
          tableName: 'Orders',
          columns: [
            { name: 'id', type: 'number', isPrimaryKey: true },
            { name: 'price', type: 'number' },
            { name: 'qty', type: 'number' },
            { name: 'total', type: 'number', computeExpression: 'price * qty' },
          ],
          views: {
            default: {
              rows: [{ id: 1, price: 8, qty: 5 }],
            },
          },
        },
      },
    })
    const orders = ds.getView('Orders')!
    const rowsChanged = vi.fn()

    orders.events.on('rowsChanged', rowsChanged)
    orders.rows[0]!['price'] = 10
    orders.recomputeColumns()
    await waitRowsDebounce()

    expect(orders.rows[0]?.['total']).toBe(50)
    expect(rowsChanged).toHaveBeenCalledTimes(1)
  })

  it('setComputedContext 通过 rowsChanged 通知计算列更新', async () => {
    const ds = SparkData.createDataSet({
      dataSetName: 'ComputedContextEventsDS',
      tables: {
        Orders: {
          tableName: 'Orders',
          columns: [
            { name: 'id', type: 'number', isPrimaryKey: true },
            { name: 'amount', type: 'number' },
            { name: 'tax', type: 'number', computeExpression: 'amount * ctx.taxRate' },
          ],
          views: {
            default: {
              rows: [{ id: 1, amount: 100 }],
            },
          },
        },
      },
    })
    const orders = ds.getView('Orders')!
    const rowsChanged = vi.fn()

    orders.events.on('rowsChanged', rowsChanged)
    orders.setComputedContext({ taxRate: 0.2 })
    await waitRowsDebounce()

    expect(orders.rows[0]?.['tax']).toBe(20)
    expect(rowsChanged).toHaveBeenCalledTimes(1)
  })

  it('deleteRowById 清理当前行时随 rowsChanged 补发 selection 事件', async () => {
    const ds = createTestDataSet()
    const deptView = ds.getView('Departments')!
    const rowsChanged = vi.fn()
    const currentRowChanged = vi.fn()

    deptView.setCurrentRow(deptView.rows[0]!)
    deptView.events.on('rowsChanged', rowsChanged)
    deptView.events.on('currentRowChanged', currentRowChanged)

    deptView.deleteRowById(1)
    await waitRowsDebounce()

    expect(deptView.currentRow).toBeNull()
    expect(rowsChanged).toHaveBeenCalledTimes(1)
    expect(currentRowChanged).toHaveBeenCalledWith(null)
  })

  it('replaceRows 裁剪选中行时随 rowsChanged 补发 selectedRowsChanged', async () => {
    const ds = createTestDataSet()
    const deptView = ds.getView('Departments')!
    const selectedRowsChanged = vi.fn()

    deptView.setSelectedRows([deptView.rows[0]!, deptView.rows[1]!])
    deptView.events.on('selectedRowsChanged', selectedRowsChanged)

    deptView.replaceRows([{ id: 2, name: 'Marketing' }])
    await waitRowsDebounce()

    expect(deptView.selectedRows).toHaveLength(1)
    expect(deptView.selectedRows[0]?.['id']).toBe(2)
    const emittedRows = selectedRowsChanged.mock.calls.at(-1)?.[0]
    expect(emittedRows).toHaveLength(1)
    expect(emittedRows?.[0]?.['id']).toBe(2)
  })

  it('updateFromServer 裁剪选中行时随 rowsChanged 补发 selectedRowsChanged', async () => {
    const ds = createTestDataSet()
    const deptView = ds.getView('Departments')!
    const selectedRowsChanged = vi.fn()

    deptView.setSelectedRows([deptView.rows[0]!, deptView.rows[1]!])
    deptView.events.on('selectedRowsChanged', selectedRowsChanged)

    deptView.updateFromServer([{ id: 2, name: 'Marketing' }])
    await waitRowsDebounce()

    expect(deptView.selectedRows).toHaveLength(1)
    expect(deptView.selectedRows[0]?.['id']).toBe(2)
    expect(deptView.value).toBe('2')
    const emittedRows = selectedRowsChanged.mock.calls.at(-1)?.[0]
    expect(emittedRows).toHaveLength(1)
    expect(emittedRows?.[0]?.['id']).toBe(2)
  })

  it('editingChanged 不携带整批 editingRows，editingRows 仅显式读取时生成', () => {
    const ds = createTestDataSet()
    const deptView = ds.getView('Departments')!
    const editingFieldChanged = vi.fn()
    const editingChanged = vi.fn()

    deptView.events.on('editingFieldChanged', editingFieldChanged)
    deptView.events.on('editingChanged', editingChanged)
    deptView.updateEditingValue(1, 'name', 'Engineering Draft')

    expect(editingFieldChanged).toHaveBeenCalledTimes(1)
    expect(editingChanged).toHaveBeenCalledTimes(1)
    expect(editingChanged.mock.calls[0]).toEqual([])
    expect(deptView.rows[0]?.['name']).toBe('Engineering')
    expect(deptView.editingRows).toMatchObject([{ id: 1, name: 'Engineering Draft' }])
  })

  it('clearAll 发出 cleared 并通过领域事件刷新行与选择', async () => {
    const ds = createTestDataSet()
    const deptView = ds.getView('Departments')!
    const cleared = vi.fn()
    const rowsChanged = vi.fn()
    const currentRowChanged = vi.fn()

    deptView.setCurrentRow(deptView.rows[0]!)
    deptView.events.on('cleared', cleared)
    deptView.events.on('rowsChanged', rowsChanged)
    deptView.events.on('currentRowChanged', currentRowChanged)

    deptView.clearAll()
    await waitRowsDebounce()

    expect(cleared).toHaveBeenCalledTimes(1)
    expect(rowsChanged).toHaveBeenCalledTimes(1)
    expect(currentRowChanged).toHaveBeenCalledWith(null)
  })
})
