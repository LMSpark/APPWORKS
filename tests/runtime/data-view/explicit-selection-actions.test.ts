import {describe, expect, it, vi} from 'vitest'
import {SparkData, DataSpaceQueryContext, DataSpaceQueryTable, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
import type {PageServiceCapability} from '@spark-appworks/spark-component'
import {executeActionDescriptor} from '../../../packages/spark-component/src/page/actions/action-executor'
import {isActionDescriptorDisabled, resolveActionDataCapabilities} from '../../../packages/spark-component/src/page/actions/executor-helpers'

const VIEW_KEY = 'SCENE@Orders@default' as DataViewKey

async function openOrders(): Promise<{view: DataView; destroy: () => void}> {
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
  const rows = view.rows.map(row => ({...row, lingma_sys_params: {r: [], e: ['assignee'], d: true, h: [], m: []}}))
  const context = new DataSpaceQueryContext({
    identity, scope: 'fixture', readScope: () => 'fixture',
    snapshot: table.applyResult({Result: {primaryKeyField: 'id', allowAdd: true, data: {Items: rows, Count: rows.length}}}),
  })
  view.bindQueryExecutor({executeQuery: async () => context})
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
      expect(isActionDescriptorDisabled({
        action: 'refresh', dataViewKey: VIEW_KEY, disabledWhenRow: {assignee: 'first'},
      }, view)).toBe(false)
      await executeActionDescriptor({action: 'navigate', path: '/ticket/{id}', dataViewKey: VIEW_KEY}, ctx)
      expect(router.push).not.toHaveBeenCalled()
      view.setCurrentRowById('B')
      expect(resolveActionDataCapabilities(VIEW_KEY, ctx).currentRow?.['id']).toBe('B')
      expect(isActionDescriptorDisabled({
        action: 'refresh', dataViewKey: VIEW_KEY, disabledWhenRow: {assignee: 'second'},
      }, view)).toBe(true)
      await executeActionDescriptor({action: 'navigate', path: '/ticket/{id}', dataViewKey: VIEW_KEY}, ctx)
      expect(router.push).toHaveBeenCalledExactlyOnceWith('/ticket/B')
    } finally {destroy()}
  })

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
})
