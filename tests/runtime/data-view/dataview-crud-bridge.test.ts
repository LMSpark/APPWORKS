import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h, KeepAlive, nextTick, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import {syncReactiveRow} from '../../../packages/spark-component/src/components/containers/support/scope/row-mirror-sync'
import ElementPlus from 'element-plus'
import { FieldCheckbox, FieldText, RendererButton, RendererForm } from '@spark-appworks/spark-component'
import { getMountedComponentApi, mountWithPageDataSet } from '../../support/helpers/mount-with-page-dataset'
import { RequestState, SparkData } from '@spark-appworks/spark-data'
import type { DataRow, DataView } from '@spark-appworks/spark-data'
import { createRequest } from '@spark-appworks/spark-utils'
import { isActionDescriptorDisabled } from '../../../packages/spark-component/src/page/actions/executor-helpers'
import { executeActionDescriptor } from '../../../packages/spark-component/src/page/actions/action-executor'
import { nodeToActionDescriptor } from '../../../packages/spark-component/src/page/actions/node-to-descriptor'
import { createBaseCrudMethods } from '../../../packages/spark-component/src/components/containers/support/crud/base-crud-methods'
import { DataSpaceQueryTable, DataSpaceRequest } from '@spark-appworks/spark-data'
import { DataSpaceQueryContext } from '@spark-appworks/spark-data'
import type {
  ActionExecutionContext,
  ActionExecutionScope,
  ActionFormApi,
} from '../../../packages/spark-component/src/page/actions/action-types'
import type { PageDialogOptions, PageDialogResult, PageServiceCapability } from '@spark-appworks/spark-component'

type GrantDataViewPermissionOptions = Readonly<{
  allowAdd?: boolean
  editableFields?: readonly string[]
  allowDelete?: boolean
}>

async function grantDataViewPermission(view: DataView, options: GrantDataViewPermissionOptions = {}): Promise<void> {
  const identity = {scenarioId: 'SCENE', metaName: view.tableName}
  const table = new DataSpaceQueryTable(identity)
  const rows = view.rows.map(row => ({...row, lingma_sys_params: {
    ...row.lingma_sys_params, r: [], e: options.editableFields ?? ['name'], d: options.allowDelete ?? true,
    h: row.lingma_sys_params?.h ?? [], m: row.lingma_sys_params?.m ?? [],
  }}))
  const context = new DataSpaceQueryContext({identity,scope:'fixture',readScope:()=> 'fixture',
    snapshot:table.applyResult({Result:{primaryKeyField:view.primaryKey,allowAdd:options.allowAdd ?? true,data:{Items:rows,Count:rows.length}}})})
  view.bindQueryExecutor({executeQuery:async()=>context})
  await view.loadFromServer()
}

async function createDataView(options: GrantDataViewPermissionOptions = {}, secondRow = false) {
  const dataSet = SparkData.createDataSet({
    dataSetName: 'CrudBridgeDS', scenarioId: 'SCENE',
    tables: {
      Users: {
        tableName: 'Users', modelBinding: {modelId:'MODEL',modelName:'Users'},
        columns: [
          { name: 'id', type: 'number' },
          { name: 'name', type: 'string' },
        ],
        views: {
          default: {
            rows: [{ id: 1, name: 'Alice' }, ...(secondRow ? [{id: 2, name: 'Bob'}] : [])],
          },
        },
      },
    },
  })

  const view = dataSet.getView('Users', 'default')
  if (!view) {
    throw new Error('Users@default view not created')
  }
  await grantDataViewPermission(view, options)
  view.setCurrentRowById(1)
  return { dataSet, view }
}

it('keeps keyless DataView reads tied to the current original query row', async () => {
  const dataSet = SparkData.createDataSet({ dataSetName: 'KeylessDS', scenarioId: 'SCENE', tables: {
    Picker: { tableName: 'Picker', modelBinding: { modelId: 'MODEL', modelName: 'Picker' },
      columns: [{ name: 'id', type: 'string' }, { name: 'name', type: 'string' }], views: { default: {} } },
  } })
  const view = dataSet.getView('Picker', 'default')
  if (!view) throw new Error('missing keyless view')
  view.primaryKey = ''
  const identity = { scenarioId: 'SCENE', metaName: 'Picker' }
  const table = new DataSpaceQueryTable(identity)
  const context = new DataSpaceQueryContext({ identity, scope: 'fixture', readScope: () => 'fixture',
    snapshot: table.applyResult({ Result: { primaryKeyField: 'id', allowAdd: true, data: { Items: [
      { id: 'WIRE-ID', name: 'Visible', secret: 'Hidden', masked: 'Mask',
        lingma_sys_params: { e: ['name'], h: ['secret'], m: ['masked'] } },
    ], Count: 1 } } }) })
  const formal = { id: 'MODEL', metaName: 'Picker', name: 'Picker', sourceName: 'dictionary', sourceId: '',
    sourceType: '字典', primaryKey: '', businessMain: false, raw: {}, fields: [
      { id: 'FIELD', modelId: 'MODEL', name: 'name', canonicalName: 'name', type: 'string', primaryKey: false,
        description: '', output: true, computed: false, order: 0, orderType: '', raw: {} },
    ] }
  context.bindFormalModel(formal)
  let nextContext = context
  let failNext = false
  const observedReads: string[] = []
  view.events.on('rowsChanged', () => {
    const current = view.rows[0]
    if (current) observedReads.push(view.fieldAccess(current, 'name').read)
  })
  view.bindQueryExecutor({ executeQuery: async () => {
    if (failNext) throw new Error('QUERY_FAILED')
    return nextContext
  } })
  await view.loadFromServer()
  await Promise.resolve()
  const row = view.rows[0]
  if (!row) throw new Error('missing keyless row')
  expect(view.getPkKey(row)).toBeUndefined()
  expect(view.fieldAccess(row, 'name')).toMatchObject({ read: 'visible', write: 'denied', component: 'readonly' })
  expect(view.fieldAccess(row, 'secret').read).toBe('invisible')
  expect(view.fieldAccess(row, 'masked').read).toBe('masked')
  expect(view.fieldAccess({ ...row }, 'name').read).toBe('invisible')
  expect(observedReads).toContain('visible')
  expect(observedReads).not.toContain('invisible')
  expect(view.addActionState()).toBe('hidden')
  expect(view.editActionState(row)).toBe('hidden')
  expect(view.deleteActionState(row)).toBe('hidden')
  failNext = true
  await view.refresh()
  expect(view.requestState).toBe(RequestState.Failed)
  expect(view.fieldAccess(row, 'name').read).toBe('visible')
  failNext = false
  nextContext = new DataSpaceQueryContext({ identity, scope: 'fixture', readScope: () => 'fixture',
    snapshot: table.applyResult({ Result: { primaryKeyField: 'id', allowAdd: true, data: { Items: [
      { id: 'WIRE-ID', name: 'New', lingma_sys_params: { e: ['name'] } },
    ], Count: 1 } } }) })
  nextContext.bindFormalModel(formal)
  vi.spyOn(view, 'updateFromServer').mockImplementationOnce(() => { throw new Error('REPLACEMENT_FAILED') })
  await view.refresh()
  expect(view.requestState).toBe(RequestState.Failed)
  expect(view.fieldAccess(row, 'name').read).toBe('visible')
  await view.refresh()
  const newRow = view.rows[0]
  if (!newRow) throw new Error('missing refreshed row')
  expect(view.fieldAccess(row, 'name').read).toBe('invisible')
  expect(view.fieldAccess(newRow, 'name').read).toBe('visible')
  expect(view.fieldAccess(context.rows[0] ?? null, 'name').read).toBe('invisible')
  view.clearAll()
  expect(view.fieldAccess(newRow, 'name').read).toBe('invisible')
  dataSet.destroy()
})

it('does not promote duplicate keyed rows through original-row read access', async () => {
  const dataSet = SparkData.createDataSet({ dataSetName: 'KeyedDS', scenarioId: 'SCENE', tables: {
    Users: { tableName: 'Users', modelBinding: { modelId: 'MODEL', modelName: 'Users' },
      columns: [{ name: 'id', type: 'string', isPrimaryKey: true }, { name: 'name', type: 'string' }],
      views: { default: {} } },
  } })
  const view = dataSet.getView('Users', 'default')
  if (!view) throw new Error('missing keyed view')
  const identity = { scenarioId: 'SCENE', metaName: 'Users' }
  const table = new DataSpaceQueryTable(identity)
  const context = new DataSpaceQueryContext({ identity, scope: 'fixture', readScope: () => 'fixture',
    snapshot: table.applyResult({ Result: { primaryKeyField: 'id', allowAdd: false, data: { Items: [
      { id: 'SAME', name: 'First', lingma_sys_params: { e: ['name'] } },
      { id: 'SAME', name: 'Second', lingma_sys_params: { e: ['name'] } },
    ], Count: 2 } } }) })
  view.bindQueryExecutor({ executeQuery: async () => context })
  await view.loadFromServer()
  const first = view.rows[0]
  if (!first) throw new Error('missing keyed row')
  expect(context.readFieldAccess(context.rows[0] ?? {}, 'name')).toBe('visible')
  expect(view.fieldAccess(first, 'name').read).toBe('invisible')
  expect(view.fieldAccess(first, 'name').write).toBe('denied')
  dataSet.destroy()
})

function createPageService(overrides: Partial<PageServiceCapability> = {}): PageServiceCapability {
  return {
    copyText: vi.fn(async () => {}),
    showMessage: vi.fn(),
    showConfirm: vi.fn(async () => true),
    showPrompt: vi.fn(async () => null),
    showAlert: vi.fn(async () => {}),
    showLoading: vi.fn(),
    showDialog: vi.fn(async (_options: PageDialogOptions): Promise<PageDialogResult> => 'close'),
    navigate: vi.fn(),
    selectEntities: vi.fn(async () => []),
    browseFiles: vi.fn(async () => []),
    uploadFiles: vi.fn(async () => []),
    ...overrides,
  }
}

function createActionContext(dataSet: Awaited<ReturnType<typeof createDataView>>['dataSet'], pageService: PageServiceCapability): ActionExecutionContext {
  return {
    getDataSet: () => dataSet,
    resolveView: binding => {const [table, view = 'default'] = binding.split('@'); return table ? dataSet.getView(table, view) ?? null : null},
    getPageService: () => pageService,
    getRouter: () => null,
  }
}

async function flushAsync() {
  await Promise.resolve()
  await Promise.resolve()
}

describe('DataView CRUD bridge', () => {
  it('base CRUD methods route formal explicit identities through DataView', async () => {
    const {dataSet, view} = await createDataView()
    const dispatch = vi.fn(async () => ({cancel: false}))
    const methods = createBaseCrudMethods({value: view}, dispatch)
    const identitySubmit = vi.spyOn(view, 'addRowWithIdentity')
    try {
      await expect(methods.addRow({id: 2, name: 'Bob'})).resolves.toMatchObject({id: 2, name: 'Bob'})
      expect(identitySubmit).toHaveBeenCalledWith({field: 'id', value: 2}, {name: 'Bob'})
      expect(dispatch).toHaveBeenCalledWith('add-row', {id: 2, name: 'Bob'})
    } finally { dataSet.destroy() }
  })

  it('view CRUD should direct-commit to remote when create/update/delete API is configured', async () => {
    const dataSet = SparkData.createDataSet({
      dataSetName: 'CrudRemoteDS',
      tables: {
        Users: {
          tableName: 'Users',
          columns: [
            { name: 'id', type: 'number', isPrimaryKey: true },
            { name: 'name', type: 'string' },
          ],
          api: {
            create: { url: '/api/users', method: 'POST' },
            update: { url: '/api/users/{id}', method: 'PUT' },
            delete: { url: '/api/users/{id}', method: 'DELETE' },
          },
          views: {
            default: {
              rows: [{ id: 1, name: 'Alice', status: 'active' }],
            },
          },
        },
      },
    })

    const httpClient = createRequest()
    const post = vi.spyOn(httpClient, 'post').mockResolvedValue({ id: 2, name: 'Bob' })
    const put = vi.spyOn(httpClient, 'put').mockResolvedValue({ id: 1, name: 'Alice-2', status: 'active' })
    const deleteRequest = vi.spyOn(httpClient, 'delete').mockResolvedValue(true)
    dataSet.setSharedHttpClient(httpClient)

    const view = dataSet.getView('Users', 'default')!
    const appendRowSpy = vi.spyOn(view, 'appendRow')
    const updateRowByIdSpy = vi.spyOn(view, 'updateRowById')
    const deleteRowByIdSpy = vi.spyOn(view, 'deleteRowById')

    const createResult = await view.addRow({ id: 2, name: 'Bob' })
    expect(post).toHaveBeenCalledOnce()
    expect(createResult).toMatchObject({ success: true, data: { id: 2, name: 'Bob' } })
    expect(appendRowSpy).toHaveBeenCalledWith(expect.objectContaining({ id: 2, name: 'Bob' }))
    expect(view.rows.map(row => row['id'])).toEqual([1, 2])

    const updateResult = await view.editRowById(1, { name: 'Alice-2' })
    expect(put).toHaveBeenCalledOnce()
    expect(put).toHaveBeenCalledWith('/api/users/1', { id: 1, name: 'Alice-2', status: 'active' }, expect.anything())
    expect(updateResult).toMatchObject({ success: true, data: { id: 1, name: 'Alice-2', status: 'active' } })
    expect(updateRowByIdSpy).toHaveBeenCalledWith(1, expect.objectContaining({ id: 1, name: 'Alice-2', status: 'active' }))
    expect(view.rows.find(row => row['id'] === 1)?.['name']).toBe('Alice-2')

    const deleteResult = await view.removeRow(2)
    expect(deleteRequest).toHaveBeenCalledOnce()
    expect(deleteResult).toMatchObject({ success: true, data: true })
    expect(deleteRowByIdSpy).toHaveBeenCalledWith(2)
    expect(view.rows.map(row => row['id'])).toEqual([1])
  })

  it('remote update should use the direct business entity and sync local row', async () => {
    const dataSet = SparkData.createDataSet({
      dataSetName: 'CrudWrappedUpdateDS',
      tables: {
        Nodes: {
          tableName: 'Nodes',
          columns: [
            { name: 'id', type: 'string', isPrimaryKey: true },
            { name: 'title', type: 'string' },
            { name: 'path', type: 'string', allowDBNull: true },
          ],
          api: {
            update: { url: '/api/nodes/{id}', method: 'PUT' },
          },
          views: {
            default: {
              rows: [{ id: 'node-1', title: '旧标题', path: '/old' }],
            },
          },
        },
      },
    })

    const httpClient = createRequest()
    vi.spyOn(httpClient, 'put').mockResolvedValue({
      id: 'node-1',
      title: '新标题',
      path: '/new',
    })
    dataSet.setSharedHttpClient(httpClient)

    const view = dataSet.getView('Nodes', 'default')!

    const result = await view.editRowById('node-1', { title: '新标题', path: '/new' })

    expect(result).toMatchObject({ success: true, data: { id: 'node-1', title: '新标题', path: '/new' } })
    expect(view.rows.find(row => row['id'] === 'node-1')?.['title']).toBe('新标题')
    expect(view.rows.find(row => row['id'] === 'node-1')?.['path']).toBe('/new')
  })

  it('builtin append-row submits a formal primary key through the separate identity API', async () => {
    const { dataSet, view } = await createDataView()
    const pageService = createPageService()
    const createdRow: DataRow = { id: 2, name: 'Bob' }
    const addRowWithIdentitySpy = vi.spyOn(view, 'addRowWithIdentity').mockResolvedValue(createdRow)
    const appendRowSpy = vi.spyOn(view, 'appendRow')

    const desc = nodeToActionDescriptor({
      type: 'r-button',
      props: {
        action: 'append-row',
        dataViewKey: 'Users@default',
        appendPayload: { id: 2, name: 'Bob' },
      },
    })!
    await executeActionDescriptor(desc, createActionContext(dataSet, pageService))
    await flushAsync()

    expect(addRowWithIdentitySpy).toHaveBeenCalledWith({field: 'id', value: 2}, {name: 'Bob'})
    expect(appendRowSpy).not.toHaveBeenCalled()
  })

  it('builtin append-row should switch currentRow to created row when configured', async () => {
    const { dataSet, view } = await createDataView()
    const pageService = createPageService()

    const desc = nodeToActionDescriptor({
      type: 'r-button',
      props: {
        action: 'append-row',
        dataViewKey: 'Users@default',
        setCurrentRowOnSuccess: true,
        appendPayload: { id: 2, name: 'Bob' },
      },
    })!
    await executeActionDescriptor(desc, createActionContext(dataSet, pageService))
    await flushAsync()

    expect(view.currentRow?.['id']).toBe(2)
    expect(view.currentRow?.['name']).toBe('Bob')
  })

  it('builtin prompt-edit should call view.editRowById instead of updateRowById', async () => {
    const { dataSet, view } = await createDataView()
    const pageService = createPageService({
      showPrompt: vi.fn(async () => 'Bob'),
    })
    const editRowSpy = vi.spyOn(view, 'editRowById').mockResolvedValue(true)
    const updateRowSpy = vi.spyOn(view, 'updateRowById')

    const desc = nodeToActionDescriptor({
      type: 'r-button',
      props: {
        action: 'prompt-edit',
        dataViewKey: 'Users@default',
        targetRow: 'current',
        field: 'name',
      },
    })!
    const scope: ActionExecutionScope = {}
    if (view.currentRow) scope.row = view.currentRow
    await executeActionDescriptor(desc, createActionContext(dataSet, pageService), { scope })
    await flushAsync()

    expect(editRowSpy).toHaveBeenCalledWith(1, { name: 'Bob' }, expect.any(Function))
    expect(updateRowSpy).not.toHaveBeenCalled()
  })

  it('builtin submit-current-form should call view.editRowById with current form draft', async () => {
    const { dataSet, view } = await createDataView()
    const pageService = createPageService()
    const editRowSpy = vi.spyOn(view, 'editRowById')
    const validateSpy = vi.fn(async () => true)

    const formApi: ActionFormApi = {
      getCurrentRow: () => view.currentRow,
      getFormData: () => ({ id: 1, name: 'Alice-2' }),
      validate: validateSpy,
    }

    const desc = nodeToActionDescriptor({
      type: 'r-button',
      props: {
        action: 'submit-current-form',
        dataViewKey: 'Users@default',
      },
    })!
    const scope: ActionExecutionScope = { formApi }
    await executeActionDescriptor(desc, createActionContext(dataSet, pageService), { scope })
    await flushAsync()

    expect(validateSpy).toHaveBeenCalledOnce()
    expect(editRowSpy).toHaveBeenCalledWith(1, { name: 'Alice-2' }, expect.any(Function))
    expect(pageService.showMessage).toHaveBeenCalledWith('已应用表单改动','success')
  })

  it('builtin prompt-append should build child row from scope row without script handlers', async () => {
    const dataSet = SparkData.createDataSet({
      scenarioId: 'SCENE', dataSetName: 'TreeAppendDS',
      tables: {
        Nodes: {
          tableName: 'Nodes', modelBinding:{modelId:'NODES',modelName:'Nodes'},
          columns: [
            { name: 'id', type: 'string', isPrimaryKey: true },
            { name: 'title', type: 'string' },
            { name: 'parentId', type: 'string' },
            { name: 'nodeKind', type: 'string' },
          ],
          views: {
            default: {
              rows: [{ id: 'root-1', title: '根节点', parentId: null, nodeKind: 'module' }],
            },
          },
        },
      },
    })

    const view = dataSet.getView('Nodes', 'default')!
    await grantDataViewPermission(view, { allowAdd: true, editableFields: ['title'] })
    const pageService = createPageService({
      showPrompt: vi.fn(async () => '子节点 A'),
    })
    const addRowSpy = vi.spyOn(view, 'addRow').mockResolvedValue({
      success: true,
      data: { id: 'child-a', title: '子节点 A', parentId: 'root-1', nodeKind: 'page' },
    })

    const desc = nodeToActionDescriptor({
      type: 'r-button',
      props: {
        action: 'prompt-append',
        dataViewKey: 'Nodes@default', dataMember: 'rows',
        field: 'title',
        inheritFieldMap: { parentId: 'id' },
        appendPayload: { nodeKind: 'page' },
      },
    })!
    await executeActionDescriptor(
      desc,
      { getDataSet: () => dataSet,
    resolveView: binding => {const [table, view = 'default'] = binding.split('@'); return table ? dataSet.getView(table, view) ?? null : null}, getPageService: () => pageService, getRouter: () => null },
      { scope: { row: view.rows[0]!, index: 0 } },
    )
    await flushAsync()

    expect(addRowSpy).toHaveBeenCalledWith(expect.objectContaining({
      title: '子节点 A',
      parentId: 'root-1',
      nodeKind: 'page',
    }))
  })

  it('builtin clear-rows should replace current view rows with empty list', async () => {
    const { dataSet, view } = await createDataView()
    const pageService = createPageService({
      showConfirm: vi.fn(async () => true),
    })

    view.selection.setSelectedRows([view.rows[0]!])

    expect(view.rows).toHaveLength(1)

    const desc = nodeToActionDescriptor({
      type: 'r-button',
      props: {
        action: 'clear-rows',
        dataViewKey: 'Users@default',
      },
    })!
    await executeActionDescriptor(desc, createActionContext(dataSet, pageService))
    await flushAsync()

    expect(view.rows).toHaveLength(0)
    expect(view.currentRow).toBeNull()
    expect(view.selectedRows).toHaveLength(0)
    expect(pageService.showConfirm).toHaveBeenCalledOnce()
  })

  it('does not clear rows when the required confirmation service is missing', async () => {
    const { dataSet, view } = await createDataView()
    const context = {...createActionContext(dataSet, createPageService()), getPageService: () => null}
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      await executeActionDescriptor({action: 'clear-rows', dataViewKey: 'Users@default'}, context)
      expect(view.rows).toHaveLength(1)
      expect(error.mock.calls.flat().join(' ')).toContain('PAGE_SERVICE')
    } finally {error.mockRestore()}
  })

  it('does not delete a row when the required confirmation service is missing', async () => {
    const { dataSet, view } = await createDataView()
    const context = {...createActionContext(dataSet, createPageService()), getPageService: () => null}
    const remove = vi.spyOn(view, 'removeRow').mockResolvedValue(true)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      await executeActionDescriptor({action: 'delete', target: 'current', dataViewKey: 'Users@default'}, context)
      expect(remove).not.toHaveBeenCalled()
      expect(error.mock.calls.flat().join(' ')).toContain('PAGE_SERVICE')
    } finally {error.mockRestore()}
  })

  it.each(['', '   '])('honors an explicitly disabled confirmation %j without a page service', async confirmMessage => {
    const { dataSet, view } = await createDataView()
    const context = {...createActionContext(dataSet, createPageService()), getPageService: () => null}
    const remove = vi.spyOn(view, 'removeRow').mockResolvedValue(true)
    await executeActionDescriptor({action: 'delete', target: 'current', dataViewKey: 'Users@default',
      confirmMessage, silent: true}, context)
    expect(remove).toHaveBeenCalledWith(1)
  })

  it('builtin disabledWhenRow should disable action for matching current row', () => {
    const dataSet = SparkData.createDataSet({
      dataSetName: 'BuiltinDisableDS',
      tables: {
        NavigationNodes: {
          tableName: 'NavigationNodes',
          columns: [
            { name: 'id', type: 'string', isPrimaryKey: true },
            { name: 'nodeKind', type: 'string' },
            { name: 'parentId', type: 'string' },
          ],
          views: {
            default: {
              rows: [{ id: '__toolbar__', nodeKind: 'system-directory', parentId: null }],
            },
          },
        },
      },
    })

    const view = dataSet.getView('NavigationNodes', 'default')!
    view.setCurrentRowById('__toolbar__')

    const descriptor = nodeToActionDescriptor({
      type: 'r-button',
      props: {
        action: 'submit-current-form',
        disabledWhenRow: {
          nodeKind: 'system-directory',
          parentId: null,
        },
      },
    })
    expect(isActionDescriptorDisabled(descriptor!, view)).toBe(true)
  })

  it('action executor append-row submits an explicit key through the identity API', async () => {
    const { dataSet, view } = await createDataView()
    const pageService = createPageService()
    const createdRow: DataRow = { id: 2, name: 'Bob' }
    const addRowWithIdentitySpy = vi.spyOn(view, 'addRowWithIdentity').mockResolvedValue(createdRow)
    const appendRowSpy = vi.spyOn(view, 'appendRow')

    await executeActionDescriptor(
      {
        action: 'append-row',
        dataViewKey: 'Users@default',
        appendPayload: { id: 2, name: 'Bob' },
      },
      createActionContext(dataSet, pageService),
    )

    expect(addRowWithIdentitySpy).toHaveBeenCalledWith({field: 'id', value: 2}, {name: 'Bob'})
    expect(appendRowSpy).not.toHaveBeenCalled()
  })

  it('action executor delete-current should call view.removeRow instead of deleteRowById', async () => {
    const { dataSet, view } = await createDataView()
    const pageService = createPageService({
      showConfirm: vi.fn(async () => true),
    })
    const removeRowSpy = vi.spyOn(view, 'removeRow').mockResolvedValue(true)
    const deleteRowSpy = vi.spyOn(view, 'deleteRowById')

    await executeActionDescriptor(
      {
        action: 'delete',
        target: 'current',
        dataViewKey: 'Users@default',
        confirmMessage: '确认删除？',
      },
      createActionContext(dataSet, pageService),
    )

    expect(removeRowSpy).toHaveBeenCalledWith(1)
    expect(deleteRowSpy).not.toHaveBeenCalled()
  })

  it('action executor rejects a direct mutation when backend permission is absent', async () => {
    const { dataSet, view } = await createDataView({editableFields: []})
    const pageService = createPageService()
    const editRowSpy = vi.spyOn(view, 'editRowById')
    const control = { cancel: false }
    if (view.currentRow) delete view.currentRow.lingma_sys_params

    await executeActionDescriptor(
      {
        action: 'patch',
        target: 'current',
        dataViewKey: 'Users@default',
        field: 'name',
        value: 'Blocked',
      },
      createActionContext(dataSet, pageService),
      { control },
    )

    expect(control.cancel).toBe(true)
    expect(editRowSpy).not.toHaveBeenCalled()
    expect(pageService.showMessage).toHaveBeenCalledWith('后端权限不允许执行 patch', 'warning')
  })

  it('message-row never interpolates hidden or masked backend fields as raw values', async () => {
    const { dataSet } = await createMessageDataView()
    const pageService = createPageService()

    await executeActionDescriptor(
      {
        action: 'message-row',
        target: 'current',
        dataViewKey: 'Users@default',
        message: '{name}|{secret}|{mobile}',
      },
      createActionContext(dataSet, pageService),
    )

    expect(pageService.showMessage).toHaveBeenCalledWith('Alice||••••', 'info')
  })
})

describe('query-backed pending change discard', () => {
  it('restores a failed query-backed edit from the original strong query baseline', async () => {
    const { dataSet, view } = await createDataView()
    expect(await view.editRowById(1, { name: 'Unsaved' })).toBe(true)
    view.updateEditingValue(1, 'name', 'Editor draft')

    expect(view.discardPendingChanges()).toBe(1)

    expect(view.rows[0]?.['name']).toBe('Alice')
    expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(view.hasEditingChanges()).toBe(false)
    await view.refresh()
    dataSet.destroy()
  })

  it('rejects stale query permissions without clearing local state', async () => {
    const { dataSet, view, invalidate } = await createMessageDataView()
    await view.editRowById(1, { name: 'Unsaved' })
    invalidate()

    expect(() => view.discardPendingChanges()).toThrow('SPARK_QUERY_CONTEXT_STALE')
    expect(view.rows[0]?.['name']).toBe('Unsaved')
    expect(view.dirtyTracking.isDirty(1)).toBe(true)
    dataSet.destroy()
  })

  it('rejects local CRUD views without a strong query owner baseline', async () => {
    const dataSet = SparkData.createDataSet({ dataSetName: 'LocalOnly', tables: {
      Users: { tableName: 'Users', columns: [{ name: 'id', type: 'number', isPrimaryKey: true },
        { name: 'name', type: 'string' }], views: { default: { rows: [{ id: 1, name: 'Alice' }] } } },
    } })
    const view = dataSet.getView('Users', 'default')
    if (!view) throw new Error('local view fixture missing')
    await view.editRowById(1, { name: 'Unsaved' })

    expect(() => view.discardPendingChanges()).toThrow('DATA_VIEW_DISCARD_OWNER')
    expect(view.rows[0]?.['name']).toBe('Unsaved')
    expect(view.dirtyTracking.isDirty(1)).toBe(true)
    dataSet.destroy()
  })
})

type FieldQueryMode = 'message' | 'mixed' | 'required' | 'empty' | 'default' | 'deny' | 'visible-readonly' | 'deny-when-system-key'

async function createMessageDataView(mode: FieldQueryMode = 'message', trim?: 'reject' | 'normalize') {
  const editable = mode === 'mixed' || mode === 'required'
  const policy = mode === 'deny' || mode === 'visible-readonly' || mode === 'deny-when-system-key' ? mode : undefined
  const permissions = mode === 'empty' ? {} : mode === 'required'
    ? {e:['name','active'],r:['name','active'],h:['secret'],m:['mobile'],d:false}
    : {e:editable ? ['name','secret'] : [],r:editable ? ['secret'] : [],h:['secret'],m:['mobile'],d:false}
  const dataSet = SparkData.createDataSet({ dataSetName: 'MessageDS', scenarioId: 'SCENE', tables: {
    Users: { tableName: 'Users', modelBinding: { modelId: 'MODEL', modelName: 'Users' },
      columns: [
        { name: 'id', type: 'number', isPrimaryKey: true },
        { name: 'name', type: 'string', ...(trim ? {trim, label:'工单名称'} : {}),
          ...(trim === 'normalize' ? {pattern:'^[a-z]+$',maxLength:9} : {}) }, { name: 'secret', type: 'string' },
        { name: 'mobile', type: 'string' }, { name: 'count', type: 'number' }, { name: 'active', type: 'boolean' },
      ], views: { default: {} },
    },
  } })
  const view = dataSet.getView('Users', 'default')
  if (!view) throw new Error('missing message view')
  let scope = 'message'
  const table = new DataSpaceQueryTable({ scenarioId: 'SCENE', metaName: 'Users' })
  const result = new DataSpaceQueryContext({ identity: table.identity, scope, readScope: () => scope,
    ...(policy ? {missingAuthPolicy:policy} : {}),
    snapshot: table.applyResult({ Result: { primaryKeyField: 'id', allowAdd: false, data: { Items: [
      { id: 1, name: 'Alice', secret: 'hidden-secret', mobile: '13800000000', count: 0, active: mode === 'required',
        lingma_sys_key: 'private-token', ...(policy || mode === 'default' ? {} : {lingma_sys_params:permissions}) },
    ], Count: 1 } } }),
  })
  const http = createRequest()
  const requests = vi.spyOn(http,'request').mockImplementation(async config=>{
    config.onTransportAttempt?.(false)
    throw Error('fixture transport stopped')
  })
  const request = new DataSpaceRequest({http,readScope:()=>({token:scope,headers:{}})})
  view.bindQueryExecutor({executeQuery: async () => result, ...(editable ? {save: async command => {
    await request.save({...command,changes:command.changes.map(change=>({...change,context:result}))})
    throw Error('unexpected transport completion')
  }} : {})})
  await view.loadFromServer()
  view.setCurrentRowById(1)
  return { dataSet, view, requests, invalidate: () => { scope = 'another identity' } }
}

describe('message-row original query permissions', () => {
  it('listed fields preserve zero and false and exclude hidden and system fields', async () => {
    const { dataSet } = await createMessageDataView()
    const pageService = createPageService()
    await executeActionDescriptor({ action: 'message-row', target: 'current', dataViewKey: 'Users@default',
      messageFields: ['name', 'secret', 'mobile', 'count', 'active', 'lingma_sys_key'],
    }, createActionContext(dataSet, pageService))
    expect(pageService.showMessage).toHaveBeenCalledWith('name: Alice | mobile: •••• | count: 0 | active: false', 'info')
  })

  it('compact messages consume the same query owner', async () => {
    const { dataSet } = await createMessageDataView()
    const pageService = createPageService()
    await executeActionDescriptor({ action: 'message-row', target: 'current', dataViewKey: 'Users@default' },
      createActionContext(dataSet, pageService))
    expect(pageService.showMessage).toHaveBeenCalledWith(
      JSON.stringify({ id: 1, name: 'Alice', mobile: '••••', count: 0, active: false, _pk: 1 }), 'info')
  })

  it('scope rows cannot replace the original hidden and masked permissions', async () => {
    const { dataSet, view } = await createMessageDataView()
    const pageService = createPageService()
    const row: DataRow = { ...view.currentRow, lingma_sys_params: { e: ['secret', 'mobile'], r: [], h: [], m: [], d: true } }
    await executeActionDescriptor({ action: 'message-row', target: 'scope', dataViewKey: 'Users@default',
      message: '{name}|{secret}|{mobile}' }, createActionContext(dataSet, pageService), { scope: { row } })
    expect(pageService.showMessage).not.toHaveBeenCalled()
  })

  it('unknown rows cannot display values with forged permissions', async () => {
    const { dataSet } = await createMessageDataView()
    const pageService = createPageService()
    const row: DataRow = { id: 99, name: 'unregistered', lingma_sys_params: { e: ['name'], r: [], h: [], m: [], d: true } }
    await executeActionDescriptor({ action: 'message-row', target: 'scope', dataViewKey: 'Users@default',
      message: '{name}' }, createActionContext(dataSet, pageService), { scope: { row } })
    expect(pageService.showMessage).not.toHaveBeenCalled()
  })

  it('invalidated request identity produces an error without displaying old values', async () => {
    const { dataSet, invalidate } = await createMessageDataView()
    const pageService = createPageService()
    invalidate()
    await executeActionDescriptor({ action: 'message-row', target: 'current', dataViewKey: 'Users@default',
      message: '{name}|{secret}|{mobile}' }, createActionContext(dataSet, pageService))
    expect(pageService.showMessage).toHaveBeenCalledWith(expect.stringContaining('SPARK_QUERY_CONTEXT_STALE'), 'error')
    expect(pageService.showMessage).not.toHaveBeenCalledWith(expect.stringContaining('Alice'), 'info')
  })
})

it.each([{newParentId:false},{targetParentSource:'unknown'},{index:0.5}])('rejects invalid move source %j', props => {
  expect(() => nodeToActionDescriptor({type:'r-button',props:{action:'move-row',...props}})).toThrow('移动')
})

it.each(['view','row','draft','nested','key','permission','form','outer','cancel','invalid','foreign','conflict','late-edit','stable'])(
  'submits only validated form changes across %s', async change => {
    const {dataSet,view} = await createDataView()
    try {
      const edit = vi.spyOn(view,'editRowById').mockResolvedValue(true)
      const row = view.currentRow!
      const nested = {text:'new'}
      const draft: DataRow = {id:1,name:change === 'nested' ? nested : 'new',_pk:'local',lingma_sys_note:'omit'}
      if (change === 'conflict') view.updateEditingValue(1,'name','different')
      let current = change === 'foreign' ? {...row} : row
      let active = true
      const scope: ActionExecutionScope = {}
      const service = createPageService({showConfirm:vi.fn(async () => {
        if (change === 'outer') draft['name'] = 'other'
        return change !== 'cancel'
      })})
      const ctx = {...createActionContext(dataSet,service),getDataSource:()=>active ? view : null}
      scope.formApi = {getCurrentRow:()=>current, getFormData:()=>draft, validate:async () => {
        if (change === 'row') current = {...row}
        if (change === 'late-edit') view.updateEditingValue(1,'name','other')
        if (change === 'draft') draft['name'] = 'other'
        if (change === 'nested') nested.text = 'other'
        if (change === 'key') row['id'] = 2
        if (change === 'permission') vi.spyOn(view,'editActionState').mockReturnValue('disabled')
        if (change === 'view') active = false
        if (change === 'form') delete scope.formApi
        return change !== 'invalid'
      }}
      const action = {action:'submit-current-form' as const,then:{action:'show-message' as const,message:'done'},
        ...(change === 'cancel' ? {confirmMessage:'确认'} : {})}
      await executeActionDescriptor(change === 'outer' ? {action:'confirm',message:'确认',onConfirm:action} : action,ctx,{scope})
      if (change === 'stable') expect(edit).toHaveBeenCalledExactlyOnceWith(1,{name:'new'},expect.any(Function))
      else {
        expect(edit).not.toHaveBeenCalled()
        expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
      }
    } finally {dataSet.destroy()}
  })

it.each(['stable','domain','failure','throw','query','current','scope','same-key','batch','batch-first','batch-last','batch-selection'])(
  'checks the delete receipt before continuing across %s', async mode => {
    const {dataSet,view} = await createDataView({},true)
    try {
      const service = createPageService()
      let active = true
      const ctx = {...createActionContext(dataSet,service),getDataSource:()=>active ? view : null}
      const scope = {row:view.rows[0]!}
      const batch = mode.startsWith('batch')
      if (batch) view.setSelectedRows(mode === 'batch-selection' ? [scope.row] : [...view.rows])
      const remove = view.removeRow.bind(view)
      const calls = vi.spyOn(view,'removeRow').mockImplementation(async id => {
        if (mode === 'failure' || mode === 'throw') {
          active = false
          if (mode === 'throw') throw Error('old request')
          return false
        }
        if (mode === 'same-key') {
          view.updateRowById(id,{name:'replacement'})
          return {success:true,data:true}
        }
        const result = await remove(id)
        if (mode === 'domain' || mode === 'batch-first' || (mode === 'batch-last' && id === 2)) active = false
        if (mode === 'current') view.setCurrentRowById(2)
        if (mode === 'scope') scope.row = view.rows[0]!
        if (mode === 'query') view.queryContext = {other:true}
        if (mode === 'batch-selection') view.setSelectedRows([...view.rows])
        return result
      })
      await executeActionDescriptor({action:'delete',target:batch ? 'selected' : mode === 'scope' ? 'scope' : 'current',
        confirmMessage:'',then:{action:'show-message',message:'done'}},ctx,{scope})
      expect(calls.mock.calls.map(([id])=>id)).toEqual(batch && !['batch-first','batch-selection'].includes(mode) ? [1,2] : [1])
      if (mode === 'stable' || mode === 'batch') expect(service.showMessage).toHaveBeenCalledWith('done','info')
      else expect(service.showMessage).not.toHaveBeenCalled()
      if (mode === 'same-key') expect(view.rows[0]?.['name']).toBe('replacement')
      if (mode === 'batch-first') expect(view.rows.map(row=>row['id'])).toEqual([2])
      if (mode === 'batch-selection') expect(view.selectedRows.map(row=>row['id'])).toEqual([2])
    } finally {dataSet.destroy()}
  })

it.each(['stable','failed','next-input','switched','replaced','released','domain','failed-after-release'])(
  'keeps form continuations on the applied row across %s', async mode => {
    const {dataSet,view} = await createDataView({},true)
    try {
      view.updateEditingValue(1,'name','submitted')
      const service = createPageService()
      let active = true
      const ctx = {...createActionContext(dataSet,service),getDataSource:()=>active ? view : null}
      const scope: ActionExecutionScope = {formApi:{
        getCurrentRow:()=>view.currentRow, getFormData:()=>view.getEditingRow(1) ?? {},
      }}
      const edit = view.editRowById.bind(view)
      const calls = vi.spyOn(view,'editRowById').mockImplementationOnce(async (id,patch) => {
        if (mode === 'failed-after-release') delete scope.formApi
        if (mode.startsWith('failed')) return false
        const result = await edit(id,patch)
        if (mode === 'next-input') view.updateEditingValue(1,'name','later')
        if (mode === 'switched') view.setCurrentRowById(2)
        if (mode === 'replaced') view.updateRowById(1,{name:'submitted'})
        if (mode === 'released') delete scope.formApi
        if (mode === 'domain') active = false
        return result
      })
      await executeActionDescriptor({action:'submit-current-form',then:{action:'show-message',message:'done'}},ctx,{scope})
      expect(calls).toHaveBeenCalledExactlyOnceWith(1,{name:'submitted'})
      expect(view.rows[0]?.['name']).toBe(mode.startsWith('failed') ? 'Alice' : 'submitted')
      expect(view.rows[1]?.['name']).toBe('Bob')
      if (mode.startsWith('failed')) expect(view.getEditingPatch(1)).toEqual({name:'submitted'})
      if (mode === 'next-input') expect(view.getEditingPatch(1)).toEqual({name:'later'})
      if (mode === 'stable') expect(service.showMessage).toHaveBeenCalledWith('done','info')
      else if (mode === 'failed') expect(service.showMessage).toHaveBeenCalledExactlyOnceWith(expect.any(String),'warning')
      else expect(service.showMessage).not.toHaveBeenCalled()
    } finally {dataSet.destroy()}
  })

it.each(['current','pinned'])('passes the nearest mounted %s form to its submit button', async mode => {
  const {dataSet,view} = await createDataView({}, true)
  view.updateEditingValue(2,'name','pending')
  const edit = vi.spyOn(view,'editRowById')
  const service = createPageService()
  if (mode === 'pinned') view.setCurrentRow(null)
  const wrapper = mountWithPageDataSet(RendererForm,{dataSet,props:{dataViewKey:'Users@default',
    ...(mode === 'pinned' ? {contextRowId:1} : {})},
    pageService:service,global:{plugins:[ElementPlus]},slots:{default:()=>[
      h(FieldText,{dataViewKey:'Users@default',dataField:'name'}),
      h(RendererButton,{type:'r-button', action:'submit-current-form'}),
    ]}})
  try {
    await nextTick()
    await wrapper.get('input').setValue('updated')
    await nextTick()
    expect(view.getEditingRow(1)?.['name']).toBe('updated')
    if (mode === 'current') {
      view.setCurrentRow(null)
      await nextTick()
      expect(wrapper.get('button').attributes('disabled')).toBeDefined()
      view.setCurrentRowById(1)
      await nextTick()
      expect(wrapper.get('input').element.value).toBe('updated')
    }
    await wrapper.get('button').trigger('click')
    await vi.waitFor(()=>expect(edit).toHaveBeenCalledExactlyOnceWith(1,{name:'updated'}))
    expect(view.rows[0]?.['name']).toBe('updated')
    expect(view.hasEditingChanges(1)).toBe(false)
    expect(view.rows[1]?.['name']).toBe('Bob')
    expect(view.getEditingPatch(2)).toEqual({name:'pending'})
    if (mode === 'current') expect(service.showMessage).toHaveBeenCalledWith('已应用表单改动','success')
    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
  } finally {wrapper.vm.$.appContext.app.unmount();dataSet.destroy()}
})

it('does not submit a disposed form after native validation returns', async () => {
  const {dataSet,view} = await createDataView()
  const edit = vi.spyOn(view,'editRowById').mockResolvedValue(true)
  let finish = () => {}
  const validate = vi.fn(() => new Promise<boolean>(resolve => {finish = () => resolve(true)}))
  const NativeForm = defineComponent({setup(_, {slots,expose}) {
    expose({validate})
    return () => h('form', slots['default']?.())
  }})
  const wrapper = mountWithPageDataSet(RendererForm,{dataSet,props:{dataViewKey:'Users@default'},
    global:{plugins:[ElementPlus],stubs:{'el-form':NativeForm}},
    slots:{default:()=>h(RendererButton,{type:'r-button',action:'submit-current-form'})}})
  try {
    await nextTick()
    const api = getMountedComponentApi<ActionFormApi>(wrapper,'r-form')
    api.getFormData()['name'] = 'late'
    await nextTick()
    await wrapper.get('button').trigger('click')
    await vi.waitFor(()=>expect(validate).toHaveBeenCalledOnce())
  } finally {
    wrapper.vm.$.appContext.app.unmount()
    finish()
    await flushPromises()
    dataSet.destroy()
  }
  expect(edit).not.toHaveBeenCalled()
})

describe('confirmed discard targets', () => {
  it.each(['current','all','switch','more','other','rewrite','value','outer','cancel','nested','binding','target'])(
    'preserves drafts after %s', async mode => {
      const {dataSet,view} = await createDataView({},true)
      const other = await createDataView()
      try {
        view.setCurrentRow(view.rows[0]!)
        view.updateEditingValue(1,'name','first')
        other.view.updateEditingValue(1,'name','other')
        let active = view
        const target: 'all' | 'current' = ['all','more','binding'].includes(mode) ? 'all' : 'current'
        const discard = {action:'discard-changes' as const,dataViewKey:'Users@default',
          target,then:{action:'show-message' as const,message:'done'}}
        const service = createPageService({showConfirm:vi.fn(async () => {
          if (mode === 'binding') active = other.view
          if (mode === 'target') discard.target = 'all'
          if (mode === 'more' || mode === 'other' || mode === 'switch') view.updateEditingValue(2,'name','second')
          if (mode === 'switch') view.setCurrentRow(view.rows[1]!)
          if (mode === 'rewrite') {
            view.discardPendingChanges([1])
            view.updateEditingValue(1,'name','first')
          }
          if (['value','cancel','outer','nested'].includes(mode)) view.updateEditingValue(1,'name','later')
          return mode !== 'cancel'
        })})
        const branch = mode === 'cancel' ? {onCancel:discard} : mode === 'outer' ? {then:discard}
          : mode === 'nested' ? {onConfirm:{action:'confirm' as const,message:'again',onConfirm:discard}} : {onConfirm:discard}
        await executeActionDescriptor({action:'confirm',message:'discard?',...branch},
          {...createActionContext(dataSet,service),resolveView:()=>active})
        const allowed = ['current','all','other'].includes(mode)
        expect(service.showConfirm).toHaveBeenCalled()
        expect(view.hasEditingChanges(1)).toBe(!allowed)
        expect(view.hasEditingChanges(2)).toBe(['more','other','switch'].includes(mode))
        expect(other.view.hasEditingChanges(1)).toBe(true)
        if (allowed) expect(service.showMessage).toHaveBeenCalledWith('done',expect.anything())
        else expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
      } finally {dataSet.destroy();other.dataSet.destroy()}
    })
})

describe('append-row original parent', () => {
  it.each(['mirror','rebind','copy','stable','cursor','scope','missing','mask','field','payload','map','view','permission','outer','cancel','released','replace','prompt'])(
    'checks inherited inputs after %s', async change => {
      const {view,dataSet} = await createDataView({allowAdd:true},true)
      const other = await createDataView({allowAdd:true})
      try {
        const add = vi.spyOn(view,'addRow').mockResolvedValue({id:3,name:'child'})
        const second = vi.spyOn(other.view,'addRow').mockResolvedValue({id:4,name:'other'})
        const scope = {row:change === 'copy' ? {...view.rows[1]!} : view.rows[1]!}
        if (['mirror','rebind'].includes(change)) {
          scope.row = {}
          syncReactiveRow(scope.row,{name:'display',id:99},{sourceRow:view.rows[1]!})
        }
        const prompt = {field:'title',message:'title'}
        const payload = {kind:{name:'item'}}
        const map = {parentId:'id'}
        const action = {action:'append-row' as const,dataViewKey:'Users@default',prompt,appendPayload:payload,
          inheritFields:['name'],inheritFieldMap:map,then:{action:'show-message' as const,message:'done'}}
        let active = view, live = true
        const changeTarget = () => {
          if (change === 'rebind') syncReactiveRow(scope.row,{}, {sourceRow:view.rows[0]!})
          if (change === 'cursor') view.setCurrentRow(view.rows[1]!)
          if (['scope','outer','cancel'].includes(change)) scope.row = view.rows[0]!
          if (change === 'mask') {
            const access = view.fieldAccess.bind(view)
            vi.spyOn(view,'fieldAccess').mockImplementation((row,field) => ({...access(row,field),read:'masked'}))
          }
          if (change === 'field') scope.row['name'] = 'changed'
          if (change === 'payload') payload.kind.name = 'new'
          if (change === 'map') map.parentId = 'name'
          if (change === 'view') active = other.view
          if (change === 'permission') vi.spyOn(view,'addActionState').mockReturnValue('disabled')
          if (change === 'released') live = false
          if (change === 'replace') view.replaceRows([{...scope.row}])
          if (change === 'prompt') prompt.field = 'other'
        }
        const service = createPageService({
          showConfirm:vi.fn(async () => {changeTarget();return change !== 'cancel'}),
          showPrompt:vi.fn(async () => {if (!['outer','cancel'].includes(change)) changeTarget();return 'child'}),
        })
        const branch = change === 'cancel' ? {onCancel:action} : {onConfirm:action}
        await executeActionDescriptor(['outer','cancel'].includes(change) ? {action:'confirm',message:'add?',...branch} : action,
          {...createActionContext(dataSet,service),resolveView:()=>active,isCurrent:()=>live},change === 'missing' ? {} : {scope})
        expect(second).not.toHaveBeenCalled()
        if (['stable','cursor','mirror'].includes(change)) {
          expect(add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({title:'child',name:'Bob',parentId:2,kind:{name:'item'}}))
        } else {
          expect(add).not.toHaveBeenCalled()
          expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
        }
      } finally {dataSet.destroy();other.dataSet.destroy()}
    })
})

describe('append-row consumer lifetime', () => {
  it.each(['mirror','rebind','stable','parent','target','released','error'])('keeps the original cross-view append during %s', async change => {
    const source = await createDataView({},true), destination = await createDataView({allowAdd:true})
    try {
      const view = destination.view, service = createPageService()
      let parent = source.view, target = view, live = true
      const row: DataRow = ['mirror','rebind'].includes(change) ? {} : source.view.rows[1]!
      if (row !== source.view.rows[1]) syncReactiveRow(row,{id:99},{sourceRow:source.view.rows[1]!})
      const select = vi.spyOn(view,'setCurrentRowById')
      const add = vi.spyOn(view,'addRow').mockImplementation(async () => {
        if (change === 'rebind') syncReactiveRow(row,{id:99},{sourceRow:source.view.rows[0]!})
        if (change === 'parent') parent = view
        if (change === 'target' || change === 'error') target = source.view
        if (change === 'released') live = false
        if (change === 'error') throw Error('old append')
        return {id:3}
      })
      await executeActionDescriptor({action:'append-row',dataViewKey:'Users@default',inheritFieldMap:{parentId:'id'},
        setCurrentRowOnSuccess:true,then:{action:'show-message',message:'done'}},
      {...createActionContext(destination.dataSet,service),resolveView:()=>target,getDataSource:()=>parent,isCurrent:()=>live},
      {scope:{row}})
      expect(add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({parentId:2}))
      if (change === 'stable' || change === 'mirror') {
        expect(select).toHaveBeenCalledWith(3)
        expect(service.showMessage).toHaveBeenCalledWith('done',expect.anything())
      } else {
        expect(select).not.toHaveBeenCalled()
        expect(service.showMessage).not.toHaveBeenCalled()
      }
    } finally {source.dataSet.destroy();destination.dataSet.destroy()}
  })
})

describe('message-row confirmation and origin', () => {
  it.each(['stable','cursor','scope','replace','view','current','cancel','nested','then','template','value','missing','mask'])(
    'shows only the original message after %s', async change => {
      const first = await createDataView({},true), other = await createDataView({},true)
      try {
        let active: typeof first.view | null = change === 'missing' ? null : first.view
        const scope = {row:first.view.rows[1]!}
        const target: 'scope' | 'current' = change === 'current' ? 'current' : 'scope'
        const action = {action:'message-row' as const,target,dataViewKey:'Users@default',message:'person:{name}',
          then:{action:'show-message' as const,message:'done'}}
        const service = createPageService({showConfirm:vi.fn(async () => {
          if (change === 'cursor' || change === 'current') first.view.setCurrentRow(first.view.rows[1]!)
          if (['scope','cancel','nested','then'].includes(change)) scope.row = first.view.rows[0]!
          if (change === 'view' || change === 'missing') active = other.view
          if (change === 'replace') await first.view.refresh()
          if (change === 'template') action.message = 'changed:{id}'
          if (change === 'value') scope.row['name'] = 'new'
          if (change === 'mask') {
            const access = first.view.fieldAccess.bind(first.view)
            vi.spyOn(first.view,'fieldAccess').mockImplementation((row,field) => ({...access(row,field),read:'masked'}))
          }
          return change !== 'cancel'
        })})
        const branch = change === 'cancel' ? {onCancel:action} : change === 'then' ? {then:action}
          : change === 'nested' ? {onConfirm:{action:'confirm' as const,message:'again',onConfirm:action}} : {onConfirm:action}
        const context = {...createActionContext(first.dataSet,service),resolveView:()=>active}
        await executeActionDescriptor({action:'confirm',message:'show?',...branch},
          context,{scope})
        const valid = change === 'stable' || change === 'cursor'
        expect(service.showConfirm).toHaveBeenCalled()
        if (valid) {
          expect(service.showMessage).toHaveBeenCalledWith('person:Bob','info')
          expect(service.showMessage).toHaveBeenCalledWith('done',expect.anything())
        } else {
          expect(service.showMessage).not.toHaveBeenCalledWith(expect.stringContaining(':'),'info')
          expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
        }
      } finally {first.dataSet.destroy();other.dataSet.destroy()}
    })

  it('rejects another query owner with the same key before displaying or continuing', async () => {
    const a = await createMessageDataView()
    const b = await createMessageDataView()
    try {
      const service = createPageService()
      const mirror: DataRow = {}
      syncReactiveRow(mirror, a.view.currentRow, {sourceRow: a.view.currentRow})
      for (const row of [a.view.currentRow!, mirror]) {
        await executeActionDescriptor({action:'message-row',target:'scope',dataViewKey:'Users@default',
          message:'person:{name}',then:{action:'show-message',message:'done'}},
        createActionContext(b.dataSet, service), {scope:{row}})
      }
      expect(service.showMessage).not.toHaveBeenCalled()
    } finally {a.dataSet.destroy(); b.dataSet.destroy()}
  })

  it('resolves a standard rendering mirror against the original query before formatting', async () => {
    const {dataSet,view} = await createMessageDataView()
    try {
      const service = createPageService()
      const row: DataRow = {}
      syncReactiveRow(row, {...view.currentRow,name:'other',mobile:'other',secret:'other'}, {sourceRow:view.currentRow})
      await executeActionDescriptor({action:'message-row',target:'scope',dataViewKey:'Users@default',
        message:'{name}|{secret}|{mobile}|{count}|{active}'},createActionContext(dataSet,service),{scope:{row}})
      expect(service.showMessage).toHaveBeenCalledWith('Alice||••••|0|false','info')
    } finally {dataSet.destroy()}
  })
})

describe('confirmed refresh targets', () => {
  it.each(['stable','cursor','switch','missing','key','query','late','released','late-error','error'])('%s', async mode => {
    const first = await createDataView({},true), other = await createDataView({},true)
    try {
      let active: typeof first.view | null = mode === 'missing' ? null : first.view
      let live = true
      const action = {action:'refresh' as const,dataViewKey:'Users@default',successMessage:'updated',
        then:{action:'show-message' as const,message:'done'}}
      const service = createPageService({showConfirm:vi.fn(async () => {
        if (mode === 'switch' || mode === 'missing') active = other.view
        if (mode === 'key') action.dataViewKey = 'Other@default'
        if (mode === 'query') first.view.queryContext = {other:true}
        if (mode === 'cursor') first.view.setCurrentRow(first.view.rows[1]!)
        return true
      })})
      const refresh = first.view.requestRefresh.bind(first.view)
      const sent = vi.spyOn(first.view,'requestRefresh').mockImplementation(async options => {
        const result = await refresh(options)
        if (mode.startsWith('late')) active = other.view
        if (mode === 'released') live = false
        if (mode.endsWith('error')) throw Error('refresh failed')
        return result
      })
      const replacement = vi.spyOn(other.view,'requestRefresh')
      await executeActionDescriptor({action:'confirm',message:'refresh?',onConfirm:action},
        {...createActionContext(first.dataSet,service),resolveView:()=>active,isCurrent:()=>live})
      expect(replacement).not.toHaveBeenCalled()
      expect(sent).toHaveBeenCalledTimes(['switch','missing','key','query'].includes(mode) ? 0 : 1)
      if (mode === 'stable' || mode === 'cursor') {
        expect(service.showMessage).toHaveBeenCalledWith('updated','success')
        expect(service.showMessage).toHaveBeenCalledWith('done',expect.anything())
      } else if (mode === 'error') expect(service.showMessage).toHaveBeenCalledWith(expect.stringContaining('refresh failed'),'error')
      else expect(service.showMessage).not.toHaveBeenCalled()
    } finally {first.dataSet.destroy();other.dataSet.destroy()}
  })
})

it.each(['refresh','show-message'])('isolates pending refresh feedback when only one button is removed (%s)', async follow => {
  const {dataSet,view} = await createDataView({},true)
  const service = createPageService()
  const visible = ref(true)
  const button = (key:string) => h(RendererButton,{key,type:'r-button',action:'refresh',
    dataViewKey:'Users@default',successMessage:key,then:follow === 'refresh'
      ? {action:'refresh',dataViewKey:'Users@default',successMessage:`${key} done`}
      : {action:'show-message',message:`${key} done`,messageType:'warning'}})
  const host = defineComponent({setup:()=>()=>h('div',[visible.value ? button('old') : null,button('live')])})
  let resume = () => { /* 初始化后由测试释放 */ }
  const pending = new Promise<void>(resolve => {resume = resolve})
  const refresh = view.requestRefresh.bind(view)
  const sent = vi.spyOn(view,'requestRefresh').mockImplementationOnce(async options => {
    const result = await refresh(options)
    await pending
    return result
  })
  const wrapper = mountWithPageDataSet(host,{dataSet,pageService:service,global:{plugins:[ElementPlus]}})
  try {
    await nextTick()
    const first = wrapper.get('button')
    first.element.dispatchEvent(new MouseEvent('click'))
    first.element.dispatchEvent(new MouseEvent('click'))
    await nextTick()
    expect(sent).toHaveBeenCalledTimes(1)
    expect(first.attributes('disabled')).toBeDefined()
    visible.value = false
    await nextTick()
    expect(wrapper.findAll('button')).toHaveLength(1)
    resume()
    await flushPromises()
    expect(service.showMessage).not.toHaveBeenCalled()
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(sent).toHaveBeenCalledTimes(follow === 'refresh' ? 3 : 2)
    expect(service.showMessage).toHaveBeenCalledWith('live','success')
    expect(service.showMessage).toHaveBeenCalledWith('live done',follow === 'refresh' ? 'success' : 'warning')
  } finally {resume();wrapper.vm.$.appContext.app.unmount();dataSet.destroy()}
})

// Node 直载分包会把 async-validator 的 CJS 命名空间当构造器，改用内嵌 Web 校验器的官方发行包。
function browserFormPlugin() {
  return vi.importActual<typeof import('element-plus')>('element-plus/dist/index.full.mjs')
}

it.each([
  {field:'name',value:'updated'}, {field:'name',value:''}, {field:'secret',value:'new-entry'},
])('submits only the edited field in a mixed-permission form ($field=$value)',async ({field,value})=>{
  const browser = await browserFormPlugin()
  const {dataSet,view,requests} = await createMessageDataView('mixed')
  const edit = vi.spyOn(view,'editRowById')
  const service = createPageService()
  const wrapper = mountWithPageDataSet(RendererForm,{dataSet,props:{dataViewKey:'Users@default'},
    pageService:service,global:{plugins:[browser.default]},slots:{default:()=>[
      ...['count','secret','mobile','name'].map(dataField=>h(FieldText,{dataViewKey:'Users@default',dataField})),
      h(RendererButton,{type:'r-button',action:'submit-current-form'}),
    ]}})
  try {
    await flushPromises()
    const row = view.currentRow!
    expect(view.fieldAccess(row,'secret')).toMatchObject({required:true,read:'invisible'})
    expect(view.fieldAccess(row,'mobile').read).toBe('masked')
    expect(view.fieldAccess(row,'count')).toMatchObject({read:'visible',write:'denied'})
    const inputs = wrapper.findAll('input')
    const displayed = [wrapper.text(),...inputs.map(input=>input.element.value)].join('|')
    const masked = inputs.find(input=>input.element.placeholder === '••••')
    expect(masked?.element.disabled).toBe(true)
    expect(masked?.element.value).toBe('')
    expect(displayed).toContain('0')
    expect(displayed).toContain('Alice')
    expect(displayed+wrapper.html()).not.toMatch(/hidden-secret|13800000000|private-token/)
    const writable = inputs.filter(input=>!input.element.disabled && !input.element.readOnly)
    expect(writable.map(input=>input.element.value)).toEqual(['','Alice'])
    await writable[field === 'secret' ? 0 : 1]!.setValue(value)
    expect(view.getEditingPatch(1)).toEqual({[field]:value})
    await wrapper.get('button').trigger('click')
    await vi.waitFor(()=>expect(edit).toHaveBeenCalledExactlyOnceWith(1,{[field]:value}))
    expect(service.showMessage).toHaveBeenCalledWith('已应用表单改动','success')
    expect(requests).not.toHaveBeenCalled()
    await expect(dataSet.saveChanges()).rejects.toThrow('fixture transport stopped')
    expect(requests).toHaveBeenCalledTimes(1)
    expect(requests.mock.calls[0]?.[0].data).toEqual([{TableName:'Users',CrudModel:{Added:[],Deleted:[],Changed:[
      {id:1,[field]:value,lingma_sys_key:'private-token'},
    ]}}])
  } finally {wrapper.vm.$.appContext.app.unmount();dataSet.destroy()}
})

describe('formal field input policy',()=>{
  it.each(['edit','restore','overlap','stable'])('matches native validation to the initiating draft (%s)',async mode=>{
    const {dataSet} = await createDataView()
    let finish = () => {}
    const pending = new Promise<boolean>(resolve=>{finish=()=>resolve(true)})
    const validate = vi.fn(async()=>true).mockReturnValueOnce(pending)
    const NativeForm = defineComponent({setup(_, {slots,expose}) {
      expose({validate})
      return ()=>h('form',slots['default']?.())
    }})
    const wrapper = mountWithPageDataSet(RendererForm,{dataSet,props:{dataViewKey:'Users@default'},
      global:{plugins:[ElementPlus],stubs:{'el-form':NativeForm}}})
    try {
      await flushPromises()
      const api = getMountedComponentApi<ActionFormApi>(wrapper,'r-form')
      const model = api.getFormData()
      model['name']='original'
      const first = api.validate?.()
      expect(validate).toHaveBeenCalledOnce()
      if (mode==='edit' || mode==='restore') model['name']=''
      if (mode==='restore') model['name']='original'
      if (mode==='overlap') await expect(api.validate?.()).resolves.toBe(true)
      finish()
      await expect(first).resolves.toBe(mode==='stable')
      expect(model['name']).toBe(mode==='edit'?'':'original')
      await expect(api.validate?.()).resolves.toBe(true)
    } finally {finish();wrapper.vm.$.appContext.app.unmount();dataSet.destroy()}
  })

  it.each(['missing','validating','error'])('blocks incomplete native validation (%s)',async state=>{
    const {dataSet,view} = await createDataView()
    const edit = vi.spyOn(view,'editRowById')
    const NativeForm = defineComponent({setup(_, {slots,expose}) {
      expose(state==='missing' ? {} : {validate:async()=>true,fields:[{validateState:state}]})
      return ()=>h('form',slots['default']?.())
    }})
    const wrapper = mountWithPageDataSet(RendererForm,{dataSet,props:{dataViewKey:'Users@default'},
      global:{plugins:[ElementPlus],stubs:{'el-form':NativeForm}},
      slots:{default:()=>h(RendererButton,{type:'r-button',action:'submit-current-form'})}})
    try {
      const api = getMountedComponentApi<ActionFormApi>(wrapper,'r-form')
      api.getFormData()['name']='pending'
      await nextTick()
      expect(await api.validate?.()).toBe(false)
      await wrapper.get('button').trigger('click')
      await flushPromises()
      expect(edit).not.toHaveBeenCalled()
      expect(api.getFormData()['name']).toBe('pending')
    } finally {wrapper.vm.$.appContext.app.unmount();dataSet.destroy()}
  })

  it.each(['default','deny','visible-readonly','deny-when-system-key','empty'] as const)(
    'respects the original model query policy: %s',async mode=>{
      const {dataSet,view} = await createMessageDataView(mode)
      const wrapper = mountWithPageDataSet(RendererForm,{dataSet,props:{dataViewKey:'Users@default'},
        global:{plugins:[ElementPlus]},slots:{default:()=>h(FieldText,{dataViewKey:'Users@default',dataField:'name'})}})
      try {
        await flushPromises()
        const editable = mode === 'default'
        const visible = mode !== 'deny' && mode !== 'deny-when-system-key'
        expect(view.fieldAccess(view.currentRow!,'name')).toMatchObject({
          write:editable?'allowed':'denied',read:visible?'visible':'invisible',required:false,
        })
        const input = wrapper.find('input')
        expect(input.exists()).toBe(visible)
        if (input.exists()) {
          expect(input.element.disabled).toBe(!editable)
          expect(input.element.value).toBe('Alice')
          await input.setValue('changed')
        } else expect(wrapper.html()).not.toContain('Alice')
        expect(view.hasEditingChanges()).toBe(editable)
      } finally {wrapper.vm.$.appContext.app.unmount();dataSet.destroy()}
    })

  it.each([undefined,'reject','normalize'] as const)('keeps false and the invalid draft until the required text is corrected (trim=%s)',async trim=>{
    const invalid = trim === 'reject' ? ' padded ' : trim === 'normalize' ? '   ' : ''
    const corrected = trim === 'normalize' ? ' corrected ' : 'corrected'
    const browser = await browserFormPlugin()
    const {dataSet,view,requests} = await createMessageDataView('required', trim)
    const service = createPageService()
    const edit = vi.spyOn(view,'editRowById')
    const wrapper = mountWithPageDataSet(RendererForm,{dataSet,props:{dataViewKey:'Users@default'},
      pageService:service,global:{plugins:[browser.default]},slots:{default:()=>[
        h(FieldText,{dataViewKey:'Users@default',dataField:'name',label:'工单名称'}),
        h(FieldCheckbox,{dataViewKey:'Users@default',dataField:'active'}),
        h(RendererButton,{type:'r-button',action:'submit-current-form'}),
      ]}})
    try {
      await flushPromises()
      const input = wrapper.get('input:not([type=checkbox])')
      expect(view.fieldAccess(view.currentRow!,'name').required).toBe(true)
      expect(wrapper.getComponent({name:'ElFormItem'}).props('rules')).toEqual(expect.arrayContaining([expect.objectContaining({required:true})]))
      const checkbox = wrapper.getComponent({name:'ElCheckbox'})
      expect(checkbox.props('modelValue')).toBe(true)
      checkbox.vm.$emit('update:modelValue',false)
      await input.setValue(invalid)
      await flushPromises()
      expect(wrapper.getComponent({name:'ElForm'}).props('model')).toMatchObject({name:invalid,active:false})
      expect(wrapper.getComponent({name:'ElFormItem'}).props('prop')).toBe('name')
      await wrapper.get('button').trigger('click')
      await flushPromises()
      expect(edit).not.toHaveBeenCalled()
      expect(requests).not.toHaveBeenCalled()
      expect(view.getEditingPatch(1)).toEqual({active:false,name:invalid})
      await vi.waitFor(()=>expect(wrapper.get('.el-form-item__error').text()).toContain('工单名称'))
      expect(service.showMessage).toHaveBeenCalledWith('请先修正表单校验错误','warning')
      if (trim) expect(wrapper.get('.el-form-item__error').text()).toContain(trim === 'reject' ? '首尾空白' : '必填')
      await input.setValue(corrected)
      await wrapper.get('button').trigger('click')
      await vi.waitFor(()=>expect(edit).toHaveBeenCalledExactlyOnceWith(1,{active:false,name:corrected}))
      await vi.waitFor(()=>expect(wrapper.find('.el-form-item__error').exists()).toBe(false))
      await expect(dataSet.saveChanges()).rejects.toThrow('fixture transport stopped')
      expect(requests).toHaveBeenCalledTimes(1)
      expect(requests.mock.calls[0]?.[0].data).toEqual([{TableName:'Users',CrudModel:{Added:[],Deleted:[],Changed:[
        {id:1,name:'corrected',active:false,lingma_sys_key:'private-token'},
      ]}}])
    } finally {wrapper.vm.$.appContext.app.unmount();dataSet.destroy()}
  })
})

it('does not resume an old button interaction after KeepAlive reactivation',async()=>{
  const {dataSet,view} = await createDataView()
  const service = createPageService()
  const visible = ref(true)
  const host = defineComponent({setup:()=>()=>h(KeepAlive,null,{default:()=>visible.value
    ? h(RendererButton,{type:'r-button',action:'refresh',dataViewKey:'Users@default',successMessage:'updated'})
    : null})})
  const refresh = view.requestRefresh.bind(view)
  let resume:()=>void=vi.fn()
  const pending = new Promise<void>(resolve=>{resume=resolve})
  const sent = vi.spyOn(view,'requestRefresh').mockImplementationOnce(async options=>{
    const result=await refresh(options)
    await pending
    return result
  })
  const wrapper = mountWithPageDataSet(host,{dataSet,pageService:service,global:{plugins:[ElementPlus]}})
  try {
    await nextTick()
    const original=wrapper.get('button').element
    await wrapper.get('button').trigger('click')
    expect(sent).toHaveBeenCalledTimes(1)
    visible.value=false
    await nextTick()
    visible.value=true
    await nextTick()
    expect(wrapper.get('button').element).toBe(original)
    resume()
    await flushPromises()
    expect(service.showMessage).not.toHaveBeenCalled()
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(service.showMessage).toHaveBeenCalledExactlyOnceWith('updated','success')
  } finally {resume();wrapper.vm.$.appContext.app.unmount();dataSet.destroy()}
})

it.each(['patch','prompt','move','delete','form','invalid','batch-edit','batch-delete','single-result'])(
  'stops pending mutations on page exit with a still live view across %s',async mode=>{
    const {dataSet,view}=await createDataView({},true)
    try {
      let active=true
      const service=createPageService({
        showConfirm:vi.fn(async()=>{active=false;return true}),
        showPrompt:vi.fn(async()=>{active=false;return 'new'}),
      })
      const ctx={...createActionContext(dataSet,service),getDataSource:()=>view,isCurrent:()=>active}
      view.setSelectedRows([...view.rows])
      const remove=view.removeRow.bind(view)
      const deleted=vi.spyOn(view,'removeRow').mockImplementation(async id=>{
        const result=await remove(id)
        active=false
        return result
      })
      const edit=view.editRowById.bind(view)
      const edited=vi.spyOn(view,'editRowById').mockImplementation(async(id,patch)=>{
        const result=await edit(id,patch)
        active=false
        return result
      })
      const moved=vi.spyOn(view,'moveTreeNode').mockResolvedValue(view.rows[0]!)
      const then={action:'show-message' as const,message:'done'}
      const confirmMessage=mode.startsWith('batch')||mode==='single-result'||mode==='prompt'?'':'confirm'
      if(mode==='delete'||mode==='batch-delete'){
        await executeActionDescriptor({action:'delete',target:mode==='delete'?'current':'selected',confirmMessage,then},ctx)
      } else if(mode==='move'){
        await executeActionDescriptor({action:'move',target:'current',newParentId:null,confirmMessage,then},ctx)
      } else if(mode==='form'||mode==='invalid'){
        await executeActionDescriptor({action:'submit-current-form',then},ctx,{scope:{formApi:{
          getCurrentRow:()=>view.currentRow,getFormData:()=>({id:1,name:'new'}),
          validate:async()=>{active=false;return mode==='form'},
        }}})
      } else {
        await executeActionDescriptor({action:'patch',target:mode==='batch-edit'?'selected':'current',confirmMessage,then,
          ...(mode==='prompt'?{prompt:{field:'name'}}:{patch:{name:'new'}})},ctx)
      }
      expect(active).toBe(false)
      expect(view.destroyed).toBe(false)
      expect(moved).not.toHaveBeenCalled()
      expect(deleted.mock.calls.map(([id])=>id)).toEqual(mode==='batch-delete'?[1]:[])
      const changed=mode==='batch-edit'||mode==='single-result'
      expect(edited.mock.calls.map(([id])=>id)).toEqual(changed?[1]:[])
      expect(view.rows.map(row=>row['name'])).toEqual(mode==='batch-delete'?['Bob']:[changed?'new':'Alice','Bob'])
      expect(service.showMessage).not.toHaveBeenCalled()
    } finally {dataSet.destroy()}
  })

import {registerAssignmentCases} from './assignment-action-cases'
registerAssignmentCases({grantDataViewPermission, createPageService, executeActionDescriptor, syncReactiveRow})
