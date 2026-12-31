import {describe, expect, it, vi} from 'vitest'
import {SparkData, DataSpaceQueryContext, DataSpaceQueryTable, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
import type {PageServiceCapability} from '@spark-appworks/spark-component'
import {executeActionDescriptor} from '../../../packages/spark-component/src/page/actions/action-executor'
import {isActionDescriptorDisabled, resolveActionDataCapabilities} from '../../../packages/spark-component/src/page/actions/executor-helpers'

const VIEW_KEY = 'SCENE@Orders@default' as DataViewKey
const TREE_KEY = 'SCENE@Tickets@default' as DataViewKey

type OrderPermission = Readonly<{allowDelete: boolean; allowWrite: boolean}>

it.each(['current','scope'] as const)('withdraws %s messages while the original read is unavailable',async target=>{
  let fail=false
  const {view,destroy}=await openOrders(()=>{if(fail) throw Error("query denied");return {allowWrite:true,allowDelete:true}})
  try {
    const row=view.rows[0]
    if(!row) throw Error('missing row')
    view.setCurrentRow(row)
    const scope={row}
    const service=actionContext(view).getPageService()
    const show=vi.spyOn(service,'showMessage').mockImplementation(()=>{})
    const desc={action:'message-row' as const,target,dataViewKey:VIEW_KEY,message:'record:{assignee}',then:{action:'show-message' as const,message:'continued'}} as const
    const run=()=>executeActionDescriptor(desc,{getDataSet:()=>view.dataSet??null,resolveView:()=>view,getPageService:()=>service,getRouter:()=>null},{scope})
    await run()
    expect(show.mock.calls.map(([text])=>text)).toContain('record:first')
    show.mockClear()
    fail=true
    await view.refresh()
    expect(view.loadingError?.message).toContain('query denied')
    expect(view.rows[0]).toBe(row)
    await run()
    expect(show.mock.calls.map(([text])=>text).filter(text=>text==='continued'||text.startsWith('record:'))).toEqual([])
    expect(isActionDescriptorDisabled(desc,view,scope)).toBe(true)
    expect(show).toHaveBeenCalledWith('读取失败，请重新查询','warning')
    fail=false
    const retry=view.refresh()
    show.mockClear()
    await run()
    expect(show.mock.calls.map(([text])=>text).filter(text=>text==='continued'||text.startsWith('record:'))).toEqual([])
    expect(show).toHaveBeenCalledWith('正在读取，请稍后查看','warning')
    await retry
    const fresh=view.rows[1]
    if (!fresh) throw Error('missing new row')
    view.setCurrentRow(fresh)
    scope.row=fresh
    show.mockClear()
    await run()
    expect(show.mock.calls.map(([text])=>text)).toEqual(['record:second','continued'])
  }finally{destroy()}
})

async function openOrders(readPermission?: () => OrderPermission): Promise<{view: DataView; destroy: () => void}> {
  const dataSet = SparkData.createDataSet({
    dataSetName: 'Orders', scenarioId: 'SCENE',
    tables: {Orders: {
      tableName: 'Orders', modelBinding: {modelId: 'MODEL', modelName: 'Orders'},
      columns: [
        {name: 'id', type: 'string', isPrimaryKey: true},
        {name: 'assignee', type: 'string'},
      ],
      views: {default: {commitMode: 'staged', rows: [
        {id: 'A', assignee: 'first'},
        {id: 'B', assignee: 'second'},
      ]}},
    }},
  })
  const view = dataSet.getView('Orders', 'default')
  if (!view) throw new Error('Orders@default missing')
  const identity = {scenarioId: 'SCENE', metaName: 'Orders'}
  const table = new DataSpaceQueryTable(identity)
  view.bindQueryExecutor({executeQuery: async () => {
    const permission = readPermission?.() ?? {allowDelete: true, allowWrite: true}
    const rows = [
      {id: 'A', assignee: 'first'},
      {id: 'B', assignee: 'second'},
    ].map(row => ({...row, lingma_sys_params: {
      r: [], e: permission.allowWrite ? ['assignee'] : [], d: permission.allowDelete, h: [], m: [],
    }}))
    return new DataSpaceQueryContext({
      identity, scope: 'fixture', readScope: () => 'fixture',
      snapshot: table.applyResult({Result: {primaryKeyField: 'id', allowAdd: true, data: {Items: rows, Count: rows.length}}}),
    })
  }})
  await view.loadFromServer()
  return {view, destroy: () => dataSet.destroy()}
}

async function openPagedOrders(mode: 'filter' | 'page'): Promise<{view: DataView; destroy: () => void}> {
  const dataSet = SparkData.createDataSet({
    dataSetName: 'Orders', scenarioId: 'SCENE',
    tables: {Orders: {
      tableName: 'Orders', modelBinding: {modelId: 'MODEL', modelName: 'Orders'},
      columns: [
        {name: 'id', type: 'string', isPrimaryKey: true},
        {name: 'assignee', type: 'string'},
      ],
      views: {default: {commitMode: 'staged', pageSize: mode === 'page' ? 1 : 20, rows: [
        {id: 'A', assignee: 'first'},
        {id: 'B', assignee: 'second'},
      ]}},
    }},
  })
  const view = dataSet.getView('Orders', 'default')
  if (!view) throw new Error('Orders@default missing')
  const identity = {scenarioId: 'SCENE', metaName: 'Orders'}
  const table = new DataSpaceQueryTable(identity)
  const source = [
    {id: 'A', assignee: 'first'},
    {id: 'B', assignee: 'second'},
  ]
  view.bindQueryExecutor({executeQuery: async (_view, params) => {
    const filter = params.filter
    const filtered = filter && 'field' in filter && filter.field === 'id' && 'value' in filter
      ? source.filter(row => row.id === filter.value)
      : source
    const page = params.page ?? 1
    const size = params.pageSize ?? filtered.length
    const rows = filtered.slice((page - 1) * size, page * size).map(row => ({
      ...row, lingma_sys_params: {r: [], e: ['assignee'], d: true, h: [], m: []},
    }))
    return new DataSpaceQueryContext({
      identity, scope: 'fixture', readScope: () => 'fixture',
      snapshot: table.applyResult({Result: {primaryKeyField: 'id', allowAdd: true, data: {Items: rows, Count: filtered.length}}}),
    })
  }})
  await view.loadFromServer()
  return {view, destroy: () => dataSet.destroy()}
}

async function openPagedTree(mode: 'filter' | 'page'): Promise<{view: DataView; destroy: () => void}> {
  const dataSet = SparkData.createDataSet({
    dataSetName: 'Tickets', scenarioId: 'SCENE',
    tables: {Tickets: {
      tableName: 'Tickets', modelBinding: {modelId: 'MODEL', modelName: 'Tickets'},
      columns: [
        {name: 'id', type: 'string', isPrimaryKey: true},
        {name: 'parentId', type: 'string'},
        {name: 'name', type: 'string'},
      ],
      views: {default: {
        commitMode: 'staged', pageSize: mode === 'page' ? 1 : 20,
        treeConfig: {idField: 'id', parentIdField: 'parentId', textField: 'name'},
        rows: [
          {id: 'A', parentId: null, name: 'first'},
          {id: 'B', parentId: null, name: 'second'},
        ],
      }},
    }},
  })
  const view = dataSet.getView('Tickets', 'default')
  if (!view) throw new Error('Tickets@default missing')
  const identity = {scenarioId: 'SCENE', metaName: 'Tickets'}
  const table = new DataSpaceQueryTable(identity)
  const source = [
    {id: 'A', parentId: null, name: 'first'},
    {id: 'B', parentId: null, name: 'second'},
  ]
  view.bindQueryExecutor({executeQuery: async (_view, params) => {
    const filter = params.filter
    const filtered = filter && 'field' in filter && filter.field === 'id' && 'value' in filter
      ? source.filter(row => row.id === filter.value)
      : source
    const page = params.page ?? 1
    const size = params.pageSize ?? filtered.length
    const rows = filtered.slice((page - 1) * size, page * size).map(row => ({
      ...row, lingma_sys_params: {r: [], e: ['parentId', 'name'], d: true, h: [], m: []},
    }))
    return new DataSpaceQueryContext({
      identity, scope: 'fixture', readScope: () => 'fixture',
      snapshot: table.applyResult({Result: {primaryKeyField: 'id', allowAdd: true, data: {Items: rows, Count: filtered.length}}}),
    })
  }})
  await view.loadFromServer()
  return {view, destroy: () => dataSet.destroy()}
}

function actionContext(view: DataView) {
  const pageService: PageServiceCapability = {
    copyText: async () => undefined,
    showMessage: () => undefined,
    showConfirm: async () => true,
    showPrompt: async () => null,
    showAlert: async () => undefined,
    showLoading: () => undefined,
    showDialog: async () => 'close',
    navigate: () => undefined,
    selectEntities: async () => [],
    browseFiles: async () => [],
    downloadFile: async () => {},
    openUrl: async () => {},
    assignUrl: async () => {},
    replaceUrl: async () => {},
    toggleFullscreen: async () => {},
    readDesktopNotificationPermission: () => 'unsupported' as const,
    requestDesktopNotificationPermission: async () => 'unsupported' as const,
    showDesktopNotification: async () => {},
    uploadFiles: async () => [],
  }
  return {
    getDataSet: () => view.dataSet ?? null,
    getDataSource: () => view,
    getRouter: () => null,
    resolveView: (key: DataViewKey) => key === VIEW_KEY ? view : null,
    getPageService: () => pageService,
  }
}

describe('auto first row is not an explicit business selection', () => {
  it('keeps auto current and selected pointers without treating them as action targets', async () => {
    const {view, destroy} = await openOrders()
    try {
      expect(view.currentRow?.['id']).toBe('A')
      expect(view.selectedRows.map(row => row['id'])).toEqual(['A'])
      const remove = vi.spyOn(view, 'removeRow')
      const edit = vi.spyOn(view, 'editRowById')
      const ctx = actionContext(view)
      expect(isActionDescriptorDisabled({action: 'delete', target: 'current', dataViewKey: VIEW_KEY}, view)).toBe(true)
      expect(isActionDescriptorDisabled({action: 'delete', target: 'selected', dataViewKey: VIEW_KEY}, view)).toBe(true)
      await executeActionDescriptor({action: 'delete', target: 'current', dataViewKey: VIEW_KEY, confirmMessage: ''}, ctx)
      await executeActionDescriptor({action: 'delete', target: 'selected', dataViewKey: VIEW_KEY, confirmMessage: ''}, ctx)
      await executeActionDescriptor({action: 'patch', target: 'current', dataViewKey: VIEW_KEY, patch: {assignee: 'changed'}}, ctx)
      await executeActionDescriptor({action: 'set-field', dataViewKey: VIEW_KEY, field: 'assignee', value: 'changed'}, ctx)
      expect(remove).not.toHaveBeenCalled()
      expect(edit).not.toHaveBeenCalled()
      expect(view.rows.map(row => row['assignee'])).toEqual(['first', 'second'])
    } finally {destroy()}
  })

  it('dispatches current and selected mutations only after an explicit choice', async () => {
    const {view, destroy} = await openOrders()
    try {
      const ctx = actionContext(view)
      view.setCurrentRowById('B')
      const edit = vi.spyOn(view, 'editRowById')
      await executeActionDescriptor({action: 'patch', target: 'current', dataViewKey: VIEW_KEY, patch: {assignee: 'picked'}}, ctx)
      expect(edit.mock.calls[0]?.[0]).toBe('B')
      expect(edit.mock.calls[0]?.[1]).toEqual({assignee: 'picked'})
      view.setSelectedRows([view.rows[1]!])
      const remove = vi.spyOn(view, 'removeRow').mockResolvedValue(true)
      await executeActionDescriptor({action: 'delete', target: 'selected', dataViewKey: VIEW_KEY, confirmMessage: ''}, ctx)
      expect(remove).toHaveBeenCalledWith('B')
    } finally {destroy()}
  })

  it('does not navigate, disable or expose an auto current row as a business target', async () => {
    const {view, destroy} = await openOrders()
    try {
      const router = {push: vi.fn()}
      const ctx = {...actionContext(view), getRouter: () => router}
      expect(view.currentRow?.['id']).toBe('A')
      expect(view.currentRowExplicit).toBe(false)
      expect(resolveActionDataCapabilities(VIEW_KEY, ctx).currentRow).toBeNull()
      expect(resolveActionDataCapabilities(VIEW_KEY, ctx).selectedRows).toEqual([])
      expect(isActionDescriptorDisabled({
        action: 'refresh', dataViewKey: VIEW_KEY, disabledWhenRow: {assignee: 'first'},
      }, view)).toBe(false)
      await executeActionDescriptor({action: 'navigate', path: '/ticket/{id}', dataViewKey: VIEW_KEY}, ctx)
      expect(router.push).not.toHaveBeenCalled()
      view.setCurrentRowById('B')
      view.setSelectedRows([view.rows[1]!])
      expect(resolveActionDataCapabilities(VIEW_KEY, ctx).currentRow?.['id']).toBe('B')
      expect(resolveActionDataCapabilities(VIEW_KEY, ctx).selectedRows.map(row => row['id'])).toEqual(['B'])
      expect(isActionDescriptorDisabled({
        action: 'refresh', dataViewKey: VIEW_KEY, disabledWhenRow: {assignee: 'second'},
      }, view)).toBe(true)
      await executeActionDescriptor({action: 'navigate', path: '/ticket/{id}', dataViewKey: VIEW_KEY}, ctx)
      expect(router.push).toHaveBeenCalledExactlyOnceWith('/ticket/B')
    } finally {destroy()}
  })

  it.each(['null','undefined','other','copy','original'] as const)(
    'never substitutes a late host row for the captured order (%s)', async mode => {
      const {view,destroy} = await openOrders()
      try {
        view.setCurrentRowById('B')
        const first = view.rows[0]
        if (!first) throw Error('missing first order')
        const scope = {}
        const ctx = actionContext(view)
        const command = {action:'host-command' as const,command:'ticket.open',confirmMessage:'确认办理',
          input:{key:{$rowKey:true},assignee:{$row:'assignee'}}}
        const empty = mode === 'null' || mode === 'undefined'
        if (empty) Reflect.set(scope, 'row', mode === 'null' ? null : undefined)
        const confirm = vi.spyOn(ctx.getPageService(),'showConfirm').mockImplementation(async () => {
          if (mode === 'other' || mode === 'copy') Reflect.set(scope,'row',mode === 'other' ? first : {...first})
          return true
        })
        const invokeHostCommand = vi.fn(async () => ({}))
        await executeActionDescriptor(command,{...ctx,invokeHostCommand},{scope})
        if (mode === 'original') expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('ticket.open',{key:'B',assignee:'second'})
        else expect(invokeHostCommand).not.toHaveBeenCalled()
        if (empty) expect(isActionDescriptorDisabled(command,view,scope)).toBe(true)
        else expect(confirm).toHaveBeenCalledOnce()
        expect(view.currentRow?.['id']).toBe('B')
      } finally {destroy()}
    },
  )

  it('dispatches host-command row inputs only from a trigger row or an explicit current row', async () => {
    const {view, destroy} = await openOrders()
    try {
      const invokeHostCommand = vi.fn(async () => ({}))
      const ctx = {...actionContext(view), invokeHostCommand}
      const command = {action: 'host-command' as const, command: 'ticket.open',
        input: {key: {$rowKey: true}, assignee: {$row: 'assignee'}}}
      expect(view.currentRow?.['id']).toBe('A')
      expect(view.currentRowExplicit).toBe(false)
      await executeActionDescriptor(command, ctx)
      expect(invokeHostCommand).not.toHaveBeenCalled()
      await executeActionDescriptor(command, ctx, {scope: {row: view.rows[0]!}})
      expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('ticket.open', {key: 'A', assignee: 'first'})
      invokeHostCommand.mockClear()
      view.setCurrentRowById('B')
      await executeActionDescriptor(command, ctx)
      expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('ticket.open', {key: 'B', assignee: 'second'})
    } finally {destroy()}
  })

  it.each(['filter', 'page'] as const)('does not dispatch current mutations after %s drops the explicit row', async mode => {
    const dataSet = SparkData.createDataSet({
      dataSetName: 'Orders', scenarioId: 'SCENE',
      tables: {Orders: {
        tableName: 'Orders', modelBinding: {modelId: 'MODEL', modelName: 'Orders'},
        columns: [
          {name: 'id', type: 'string', isPrimaryKey: true},
          {name: 'assignee', type: 'string'},
        ],
        views: {default: {commitMode: 'staged', pageSize: mode === 'page' ? 1 : 20, rows: [
          {id: 'A', assignee: 'first'},
          {id: 'B', assignee: 'second'},
        ]}},
      }},
    })
    const view = dataSet.getView('Orders', 'default')
    if (!view) throw new Error('Orders@default missing')
    const identity = {scenarioId: 'SCENE', metaName: 'Orders'}
    const table = new DataSpaceQueryTable(identity)
    const source = [
      {id: 'A', assignee: 'first'},
      {id: 'B', assignee: 'second'},
    ]
    view.bindQueryExecutor({executeQuery: async (_view, params) => {
      const filter = params.filter
      const filtered = filter && 'field' in filter && filter.field === 'id' && 'value' in filter
        ? source.filter(row => row.id === filter.value)
        : source
      const page = params.page ?? 1
      const size = params.pageSize ?? filtered.length
      const rows = filtered.slice((page - 1) * size, page * size).map(row => ({
        ...row, lingma_sys_params: {r: [], e: ['assignee'], d: true, h: [], m: []},
      }))
      return new DataSpaceQueryContext({
        identity, scope: 'fixture', readScope: () => 'fixture',
        snapshot: table.applyResult({Result: {primaryKeyField: 'id', allowAdd: true, data: {Items: rows, Count: filtered.length}}}),
      })
    }})
    await view.loadFromServer()
    try {
      if (mode === 'page') {
        await view.setPage(2)
        expect(view.rows.map(row => row['id'])).toEqual(['B'])
      }
      view.setCurrentRowById('B')
      view.setSelectedRows([view.rows[0]!])
      expect(view.currentRowExplicit).toBe(true)
      if (mode === 'filter') await view.setFilter({field: 'id', operator: 'eq', value: 'A'})
      else await view.setPage(1)
      expect(view.rows.map(row => row['id'])).toEqual(['A'])
      expect(view.currentRow?.['id']).toBe('A')
      expect(view.currentRowExplicit).toBe(false)
      const remove = vi.spyOn(view, 'removeRow')
      const edit = vi.spyOn(view, 'editRowById')
      const invokeHostCommand = vi.fn(async () => ({}))
      const ctx = {...actionContext(view), invokeHostCommand}
      await executeActionDescriptor({action: 'delete', target: 'current', dataViewKey: VIEW_KEY, confirmMessage: ''}, ctx)
      await executeActionDescriptor({action: 'patch', target: 'current', dataViewKey: VIEW_KEY, patch: {assignee: 'changed'}}, ctx)
      await executeActionDescriptor({action: 'host-command', command: 'ticket.open', input: {key: {$rowKey: true}}}, ctx)
      expect(remove).not.toHaveBeenCalled()
      expect(edit).not.toHaveBeenCalled()
      expect(invokeHostCommand).not.toHaveBeenCalled()
      expect(view.rows.map(row => row['assignee'])).toEqual(['first'])
    } finally {dataSet.destroy()}
  })

  it.each(['filter', 'page'] as const)('does not dispatch selected mutations after %s drops the explicit row', async mode => {
    const {view, destroy} = await openPagedOrders(mode)
    try {
      if (mode === 'page') {
        await view.setPage(2)
        expect(view.rows.map(row => row['id'])).toEqual(['B'])
        view.setSelectedRows([view.rows[0]!])
      } else {
        view.setSelectedRows([view.rows[1]!])
      }
      expect(view.selectionExplicit).toBe(true)
      if (mode === 'filter') await view.setFilter({field: 'id', operator: 'eq', value: 'A'})
      else await view.setPage(1)
      expect(view.rows.map(row => row['id'])).toEqual(['A'])
      expect(view.selectionExplicit).toBe(false)
      const remove = vi.spyOn(view, 'removeRow')
      const edit = vi.spyOn(view, 'editRowById')
      const ctx = actionContext(view)
      await executeActionDescriptor({action: 'delete', target: 'selected', dataViewKey: VIEW_KEY, confirmMessage: ''}, ctx)
      await executeActionDescriptor({action: 'patch', target: 'selected', dataViewKey: VIEW_KEY, patch: {assignee: 'changed'}}, ctx)
      expect(remove).not.toHaveBeenCalled()
      expect(edit).not.toHaveBeenCalled()
    } finally {destroy()}
  })

  it('keeps remaining explicit selected rows and dispatches only those keys', async () => {
    const {view, destroy} = await openPagedOrders('filter')
    try {
      view.setSelectedRows([view.rows[0]!, view.rows[1]!])
      expect(view.selectionExplicit).toBe(true)
      await view.setFilter({field: 'id', operator: 'eq', value: 'A'})
      expect(view.rows.map(row => row['id'])).toEqual(['A'])
      expect(view.selectedRows.map(row => row['id'])).toEqual(['A'])
      expect(view.selectionExplicit).toBe(true)
      expect(view.value).toBe('A')
      const remove = vi.spyOn(view, 'removeRow').mockResolvedValue(true)
      await executeActionDescriptor({action: 'delete', target: 'selected', dataViewKey: VIEW_KEY, confirmMessage: ''}, actionContext(view))
      expect(remove).toHaveBeenCalledExactlyOnceWith('A')
    } finally {destroy()}
  })

  it('does not dispatch current mutations after an explicit row loses delete or write permission', async () => {
    let allowDelete = true
    let allowWrite = true
    const {view, destroy} = await openOrders(() => ({allowDelete, allowWrite}))
    try {
      view.setCurrentRowById('B')
      expect(view.currentRowExplicit).toBe(true)
      allowDelete = false
      allowWrite = false
      await view.refresh()
      expect(view.currentRow?.['id']).toBe('B')
      expect(view.currentRowExplicit).toBe(true)
      const remove = vi.spyOn(view, 'removeRow')
      const edit = vi.spyOn(view, 'editRowById')
      const ctx = actionContext(view)
      await executeActionDescriptor({action: 'delete', target: 'current', dataViewKey: VIEW_KEY, confirmMessage: ''}, ctx)
      await executeActionDescriptor({action: 'patch', target: 'current', dataViewKey: VIEW_KEY, patch: {assignee: 'changed'}}, ctx)
      expect(remove).not.toHaveBeenCalled()
      expect(edit).not.toHaveBeenCalled()
    } finally {destroy()}
  })

  it('dispatches the original current row once while delete and write permission remain', async () => {
    const {view, destroy} = await openOrders()
    try {
      view.setCurrentRowById('B')
      const remove = vi.spyOn(view, 'removeRow').mockResolvedValue(true)
      const edit = vi.spyOn(view, 'editRowById')
      const ctx = actionContext(view)
      await executeActionDescriptor({action: 'patch', target: 'current', dataViewKey: VIEW_KEY, patch: {assignee: 'picked'}}, ctx)
      await executeActionDescriptor({action: 'delete', target: 'current', dataViewKey: VIEW_KEY, confirmMessage: ''}, ctx)
      expect(edit.mock.calls).toHaveLength(1)
      expect(edit.mock.calls[0]?.[0]).toBe('B')
      expect(edit.mock.calls[0]?.[1]).toEqual({assignee: 'picked'})
      expect(remove).toHaveBeenCalledExactlyOnceWith('B')
    } finally {destroy()}
  })

  it.each(['filter', 'page'] as const)('does not dispatch remaining current actions after %s drops the explicit row', async mode => {
    const {view, destroy} = await openPagedOrders(mode)
    try {
      if (mode === 'page') {
        await view.setPage(2)
        expect(view.rows.map(row => row['id'])).toEqual(['B'])
      }
      view.setCurrentRowById('B')
      expect(view.currentRowExplicit).toBe(true)
      if (mode === 'filter') await view.setFilter({field: 'id', operator: 'eq', value: 'A'})
      else await view.setPage(1)
      expect(view.rows.map(row => row['id'])).toEqual(['A'])
      expect(view.currentRowExplicit).toBe(false)
      const edit = vi.spyOn(view, 'editRowById')
      const router = {push: vi.fn()}
      const showMessage = vi.fn()
      const ctx = {
        ...actionContext(view),
        getRouter: () => router,
        getPageService: () => ({...actionContext(view).getPageService(), showMessage}),
      }
      await executeActionDescriptor({action: 'set-field', dataViewKey: VIEW_KEY, field: 'assignee', value: 'changed'}, ctx)
      await executeActionDescriptor({action: 'navigate', path: '/ticket/{id}', dataViewKey: VIEW_KEY}, ctx)
      await executeActionDescriptor({action: 'message-row', target: 'current', dataViewKey: VIEW_KEY, message: '{assignee}'}, ctx)
      expect(edit).not.toHaveBeenCalled()
      expect(router.push).not.toHaveBeenCalled()
      expect(showMessage.mock.calls.some(call => String(call[0]).includes('second'))).toBe(false)
    } finally {destroy()}
  })

  it.each(['filter', 'page'] as const)('does not dispatch current move after %s drops the explicit node', async mode => {
    const {view, destroy} = await openPagedTree(mode)
    try {
      if (mode === 'page') {
        await view.setPage(2)
        expect(view.rows.map(row => row['id'])).toEqual(['B'])
      }
      view.setCurrentRowById('B')
      expect(view.currentRowExplicit).toBe(true)
      if (mode === 'filter') await view.setFilter({field: 'id', operator: 'eq', value: 'A'})
      else await view.setPage(1)
      expect(view.rows.map(row => row['id'])).toEqual(['A'])
      expect(view.currentRowExplicit).toBe(false)
      const move = vi.spyOn(view, 'moveTreeNode')
      await executeActionDescriptor({
        action: 'move', target: 'current', dataViewKey: TREE_KEY, newParentId: null, confirmMessage: '',
      }, {...actionContext(view), resolveView: (key: DataViewKey) => key === TREE_KEY ? view : null})
      expect(move).not.toHaveBeenCalled()
    } finally {destroy()}
  })

  it('dispatches remaining current actions once against the original explicit row', async () => {
    const {view, destroy} = await openOrders()
    try {
      view.setCurrentRowById('B')
      const edit = vi.spyOn(view, 'editRowById')
      const router = {push: vi.fn()}
      const showMessage = vi.fn()
      const ctx = {
        ...actionContext(view),
        getRouter: () => router,
        getPageService: () => ({...actionContext(view).getPageService(), showMessage}),
      }
      await executeActionDescriptor({action: 'navigate', path: '/ticket/{id}', dataViewKey: VIEW_KEY}, ctx)
      await executeActionDescriptor({action: 'message-row', target: 'current', dataViewKey: VIEW_KEY, message: '{assignee}'}, ctx)
      await executeActionDescriptor({action: 'set-field', dataViewKey: VIEW_KEY, field: 'assignee', value: 'picked'}, ctx)
      expect(router.push).toHaveBeenCalledExactlyOnceWith('/ticket/B')
      expect(showMessage.mock.calls.some(call => String(call[0]).includes('second'))).toBe(true)
      expect(edit.mock.calls).toHaveLength(1)
      expect(edit.mock.calls[0]?.[0]).toBe('B')
      expect(edit.mock.calls[0]?.[1]).toEqual({assignee: 'picked'})
    } finally {destroy()}
  })

  it('dispatches current move once against the original explicit node', async () => {
    const {view, destroy} = await openPagedTree('filter')
    try {
      view.setCurrentRowById('B')
      const move = vi.spyOn(view, 'moveTreeNode').mockResolvedValue(view.rows[1]!)
      await executeActionDescriptor({
        action: 'move', target: 'current', dataViewKey: TREE_KEY, newParentId: null, confirmMessage: '',
      }, {...actionContext(view), resolveView: (key: DataViewKey) => key === TREE_KEY ? view : null})
      expect(move).toHaveBeenCalledExactlyOnceWith('B', null, undefined)
    } finally {destroy()}
  })

  it('does not dispatch selected mutations after an explicit selection loses delete or write permission', async () => {
    let allowDelete = true
    let allowWrite = true
    const {view, destroy} = await openOrders(() => ({allowDelete, allowWrite}))
    try {
      view.setSelectedRows([view.rows[1]!])
      expect(view.selectionExplicit).toBe(true)
      allowDelete = false
      allowWrite = false
      await view.refresh()
      expect(view.selectedRows.map(row => row['id'])).toEqual(['B'])
      expect(view.selectionExplicit).toBe(true)
      const remove = vi.spyOn(view, 'removeRow')
      const edit = vi.spyOn(view, 'editRowById')
      const ctx = actionContext(view)
      await executeActionDescriptor({action: 'delete', target: 'selected', dataViewKey: VIEW_KEY, confirmMessage: ''}, ctx)
      await executeActionDescriptor({action: 'patch', target: 'selected', dataViewKey: VIEW_KEY, patch: {assignee: 'changed'}}, ctx)
      expect(remove).not.toHaveBeenCalled()
      expect(edit).not.toHaveBeenCalled()
    } finally {destroy()}
  })

  it('dispatches the original selected row once while delete and write permission remain', async () => {
    const {view, destroy} = await openOrders()
    try {
      view.setSelectedRows([view.rows[1]!])
      const remove = vi.spyOn(view, 'removeRow').mockResolvedValue(true)
      const edit = vi.spyOn(view, 'editRowById')
      const ctx = actionContext(view)
      await executeActionDescriptor({action: 'patch', target: 'selected', dataViewKey: VIEW_KEY, patch: {assignee: 'picked'}}, ctx)
      await executeActionDescriptor({action: 'delete', target: 'selected', dataViewKey: VIEW_KEY, confirmMessage: ''}, ctx)
      expect(edit.mock.calls).toHaveLength(1)
      expect(edit.mock.calls[0]?.[0]).toBe('B')
      expect(edit.mock.calls[0]?.[1]).toEqual({assignee: 'picked'})
      expect(remove).toHaveBeenCalledExactlyOnceWith('B')
    } finally {destroy()}
  })

  it('dispatches an inline trigger row even when it equals the auto first row', async () => {
    const {view, destroy} = await openOrders()
    try {
      expect(view.currentRow?.['id']).toBe('A')
      expect(view.currentRowExplicit).toBe(false)
      const remove = vi.spyOn(view, 'removeRow').mockResolvedValue(true)
      await executeActionDescriptor(
        {action: 'delete', target: 'scope', dataViewKey: VIEW_KEY, confirmMessage: ''},
        actionContext(view),
        {scope: {row: view.rows[0]!}},
      )
      expect(remove).toHaveBeenCalledExactlyOnceWith('A')
    } finally {destroy()}
  })

  it('dispatches the trigger row when it differs from the explicit current row', async () => {
    const {view, destroy} = await openOrders()
    try {
      view.setCurrentRowById('B')
      expect(view.currentRow?.['id']).toBe('B')
      const remove = vi.spyOn(view, 'removeRow').mockResolvedValue(true)
      await executeActionDescriptor(
        {action: 'delete', target: 'scope', dataViewKey: VIEW_KEY, confirmMessage: ''},
        actionContext(view),
        {scope: {row: view.rows[0]!}},
      )
      expect(remove).toHaveBeenCalledExactlyOnceWith('A')
      expect(view.currentRow?.['id']).toBe('B')
    } finally {destroy()}
  })

  it('disables host-command buttons that need a row until the current row is explicit', async () => {
    const {view, destroy} = await openOrders()
    try {
      const command = {action: 'host-command' as const, command: 'ticket.open',
        input: {key: {$rowKey: true}, assignee: {$row: 'assignee'}}}
      expect(view.currentRowExplicit).toBe(false)
      expect(isActionDescriptorDisabled(command, view)).toBe(true)
      view.setCurrentRowById('B')
      expect(isActionDescriptorDisabled(command, view)).toBe(false)
    } finally {destroy()}
  })

  it('does not inherit an auto current parent when append-row has no trigger row', async () => {
    const {view, destroy} = await openOrders()
    try {
      const add = vi.spyOn(view, 'addRow').mockResolvedValue({id: 'C', assignee: 'child'})
      expect(view.currentRow?.['id']).toBe('A')
      expect(view.currentRowExplicit).toBe(false)
      await executeActionDescriptor({
        action: 'append-row', dataViewKey: VIEW_KEY, inheritFieldMap: {parentId: 'id'},
      }, actionContext(view))
      expect(add).not.toHaveBeenCalled()
      view.setCurrentRowById('B')
      await executeActionDescriptor({
        action: 'append-row', dataViewKey: VIEW_KEY, inheritFieldMap: {parentId: 'id'},
      }, actionContext(view))
      expect(add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({parentId: 'B'}))
    } finally {destroy()}
  })

  it.each(['filter', 'page'] as const)('does not inherit or dispatch host-command after %s drops the explicit parent', async mode => {
    const {view, destroy} = await openPagedOrders(mode)
    try {
      if (mode === 'page') {
        await view.setPage(2)
        expect(view.rows.map(row => row['id'])).toEqual(['B'])
      }
      view.setCurrentRowById('B')
      if (mode === 'filter') await view.setFilter({field: 'id', operator: 'eq', value: 'A'})
      else await view.setPage(1)
      expect(view.currentRowExplicit).toBe(false)
      const add = vi.spyOn(view, 'addRow').mockResolvedValue({id: 'C', assignee: 'child'})
      const invokeHostCommand = vi.fn(async () => ({}))
      const ctx = {...actionContext(view), invokeHostCommand}
      await executeActionDescriptor({
        action: 'append-row', dataViewKey: VIEW_KEY, inheritFieldMap: {parentId: 'id'},
      }, ctx)
      await executeActionDescriptor({
        action: 'host-command', command: 'ticket.open', input: {key: {$rowKey: true}},
      }, ctx)
      expect(add).not.toHaveBeenCalled()
      expect(invokeHostCommand).not.toHaveBeenCalled()
    } finally {destroy()}
  })

  it('disables navigate that needs a row field until the current row is explicit', async () => {
    const {view, destroy} = await openOrders()
    try {
      const action = {action: 'navigate' as const, path: '/ticket/{id}', dataViewKey: VIEW_KEY}
      expect(view.currentRowExplicit).toBe(false)
      expect(isActionDescriptorDisabled(action, view)).toBe(true)
      view.setCurrentRowById('B')
      expect(isActionDescriptorDisabled(action, view)).toBe(false)
    } finally {destroy()}
  })

  it('disables current-row discard until the current row is explicit', async () => {
    const {view, destroy} = await openOrders()
    try {
      view.updateEditingValue('A', 'assignee', 'draft-A')
      const action = {action: 'discard-changes' as const, target: 'current' as const, dataViewKey: VIEW_KEY}
      expect(view.currentRowExplicit).toBe(false)
      expect(isActionDescriptorDisabled(action, view)).toBe(true)
      view.setCurrentRowById('A')
      expect(isActionDescriptorDisabled(action, view)).toBe(false)
    } finally {destroy()}
  })

  it.each(['filter', 'page'] as const)('does not discard or submit the current form after %s drops the explicit row', async mode => {
    const {view, destroy} = await openPagedOrders(mode)
    try {
      if (mode === 'page') {
        await view.setPage(2)
        expect(view.rows.map(row => row['id'])).toEqual(['B'])
      }
      view.setCurrentRowById('B')
      const original = view.currentRow
      if (!original) throw new Error('explicit row missing')
      expect(view.currentRowExplicit).toBe(true)
      if (mode === 'filter') await view.setFilter({field: 'id', operator: 'eq', value: 'A'})
      else await view.setPage(1)
      expect(view.rows.map(row => row['id'])).toEqual(['A'])
      expect(view.currentRowExplicit).toBe(false)
      view.updateEditingValue('A', 'assignee', 'draft-A')
      const edit = vi.spyOn(view, 'editRowById')
      const discard = vi.spyOn(view, 'discardPendingChanges')
      const ctx = actionContext(view)
      await executeActionDescriptor({
        action: 'discard-changes', target: 'current', dataViewKey: VIEW_KEY, confirmMessage: '',
      }, ctx)
      await executeActionDescriptor({action: 'submit-current-form', dataViewKey: VIEW_KEY}, ctx, {scope: {formApi: {
        getCurrentRow: () => original,
        getFormData: () => ({id: 'B', assignee: 'picked'}),
      }}})
      expect(discard).not.toHaveBeenCalled()
      expect(edit).not.toHaveBeenCalled()
      expect(view.getEditingPatch('A')).toEqual({assignee: 'draft-A'})
    } finally {destroy()}
  })

  it('submits and discards only the explicit current row when it stays in the result', async () => {
    const {view, destroy} = await openOrders()
    try {
      view.setCurrentRowById('B')
      const original = view.currentRow
      if (!original) throw new Error('explicit row missing')
      const edit = vi.spyOn(view, 'editRowById').mockResolvedValue(true)
      const ctx = actionContext(view)
      await executeActionDescriptor({action: 'submit-current-form', dataViewKey: VIEW_KEY}, ctx, {scope: {formApi: {
        getCurrentRow: () => original,
        getFormData: () => ({id: 'B', assignee: 'picked'}),
      }}})
      expect(edit.mock.calls.map(([id, patch]) => [id, patch])).toEqual([['B', {assignee: 'picked'}]])
      view.updateEditingValue('B', 'assignee', 'draft-B')
      await executeActionDescriptor({
        action: 'discard-changes', target: 'current', dataViewKey: VIEW_KEY, confirmMessage: '',
      }, ctx)
      expect(view.getEditingPatch('B')).toBeUndefined()
      expect(view.getEditingPatch('A')).toBeUndefined()
    } finally {destroy()}
  })

  it('does not submit the current form after write permission is revoked', async () => {
    let allowWrite = true
    const {view, destroy} = await openOrders(() => ({allowDelete: true, allowWrite}))
    try {
      view.setCurrentRowById('B')
      const original = view.currentRow
      if (!original) throw new Error('explicit row missing')
      allowWrite = false
      await view.loadFromServer()
      view.setCurrentRowById('B')
      const edit = vi.spyOn(view, 'editRowById')
      await executeActionDescriptor({action: 'submit-current-form', dataViewKey: VIEW_KEY}, actionContext(view), {scope: {formApi: {
        getCurrentRow: () => view.currentRow ?? original,
        getFormData: () => ({id: 'B', assignee: 'picked'}),
      }}})
      expect(edit).not.toHaveBeenCalled()
    } finally {destroy()}
  })
})
