import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { computed, effectScope, reactive, shallowRef } from 'vue'
import { syncReactiveRow } from '../../components/containers/support/scope/row-mirror-sync'
import { useRendererTreeViewState } from '../../components/containers/data-views/view-tree-state'
import { SparkData, RequestState, type DataView } from '@spark-appworks/spark-data'
import { captureMutationTarget } from '../../page/actions/action-data'
import { Logger } from '@spark-appworks/spark-utils'
import { createRendererFormZeroCode } from '../../components/containers/data-views/RendererForm/zero-code'
import { createRendererDetailZeroCode } from '../../components/containers/data-views/RendererDetail/zero-code'
import { createRendererListZeroCode } from '../../components/containers/data-views/RendererList/zero-code'
import { createRendererVirtualCardZeroCode } from '../../components/containers/data-views/RendererVirtualCard/zero-code'
import { createRendererTreeZeroCode } from '../../components/containers/data-views/RendererTree/zero-code'
import { createContainerCrudContext } from '../../components/containers/data-views/zero-code-shared'
import { resolveEmptyState, useDataViewState } from '../../components/containers/data-views/view-runtime-state'
function createView(): DataView {
  const ds = SparkData.createDataSet({
    dataSetName: 'ViewRuntimeStateDS',
    tables: {
      Users: {
        tableName: 'Users',
        columns: [
          { name: 'id', type: 'number', isPrimaryKey: true },
          { name: 'name', type: 'string' },
        ],
        views: {
          default: {
            rows: [
              { id: 1, name: 'Alice' },
              { id: 2, name: 'Bob' },
            ],
            autoCurrentFirst: false,
            autoSelectFirst: false,
          },
        },
      },
    },
  })
  return ds.getView('Users', 'default')!
}

const waitRowsDebounce = () => new Promise(resolve => setTimeout(resolve, 25))

describe('useDataViewState', () => {
  const scopes: Array<ReturnType<typeof effectScope>> = []

  afterEach(() => {
    for (const scope of scopes.splice(0)) scope.stop()
  })

  it.each(['countReported','nextPageAvailable'] as const)('projects an unavailable query when %s throws without clearing the original draft',member=>{
    const view=createView(),other=createView(),resolvedView=shallowRef<DataView|null>(view),failure=Error('Original query identity expired')
    let invalid=false
    const getter=vi.spyOn(view,member,'get').mockImplementation(()=>{if(invalid)throw failure;return true})
    const scope=effectScope();scopes.push(scope);const state=scope.run(()=>useDataViewState(resolvedView))!
    view.setCurrentRow(view.rows[0]!);view.setSelectedRows([view.rows[0]!]);view.updateEditingValue(1,'name','original draft')
    expect(state.rows.value).toHaveLength(2);expect(state.editingRows.value).toHaveLength(1)
    invalid=true;resolvedView.value=null;resolvedView.value=view
    expect(state.loadingError.value).toBe(failure);expect(state.aggregateError.value).toBeNull()
    expect(state.rows.value).toEqual([]);expect(state.currentRow.value).toBeNull();expect(state.selectedRows.value).toEqual([]);expect(state.editingRows.value).toEqual([])
    expect(state.total.value).toBe(0);expect(state.countReported.value).toBeUndefined();expect(state.nextPageAvailable.value).toBeUndefined();expect(state.resultReplacementBlocked.value).toBe(true)
    expect(()=>view[member]).toThrow(failure);expect(view.rows).toHaveLength(2);expect(view.getEditingRow(1)?.['name']).toBe('original draft')
    resolvedView.value=other;expect(state.loadingError.value).toBeNull();expect(state.rows.value).toHaveLength(2)
    getter.mockRestore();view.dataSet?.destroy();other.dataSet?.destroy()
  })

  it('isolates a failed view projection from drafts and the next binding', () => {
    const first = createView(), other = createView(), binding = shallowRef(first)
    const scope = effectScope()
    scopes.push(scope)
    const state = scope.run(() => useDataViewState(binding))
    const row = first.rows[0]
    if (!state || !row) throw Error('missing original view')
    try {
      first.setCurrentRow(row)
      first.setSelectedRows([row])
      first.updateEditingValue(1, 'name', 'keep draft')
      expect(state.rows.value).toHaveLength(2)
      first.requestState = RequestState.Failed
      first.events.emit('requestStateChanged', first.requestState)
      expect(resolveEmptyState(state)).toBe('failed')
      expect(state.rows.value).toHaveLength(0)
      expect(state.currentRow.value).toBeNull()
      expect(state.selectedRows.value).toHaveLength(0)
      expect(state.editingRows.value).toHaveLength(0)
      expect(state.total.value).toBe(0)
      expect(state.countReported.value).toBeUndefined()
      expect(state.nextPageAvailable.value).toBeUndefined()
      expect(state.completeResult.value).toBe(false)
      expect(state.resultReplacementBlocked.value).toBe(true)
      binding.value = other
      expect(state.rows.value).toHaveLength(2)
      expect(state.editingRows.value).toHaveLength(0)
      expectTypeOf(state.rows.value).not.toExtend<unknown[]>()
      expectTypeOf(state.countReported.value).toEqualTypeOf<boolean | undefined>()
      expectTypeOf(state.requestState.value).toEqualTypeOf<RequestState>()
      expect(first.getEditingRow(1)?.['name']).toBe('keep draft')
      binding.value = first
      expect(state.rows.value).toHaveLength(0)
      first.requestState = RequestState.Loaded
      first.events.emit('requestStateChanged', first.requestState)
      expect(state.currentRow.value).toBe(row)
      expect(state.selectedRows.value).toEqual([row])
      expect(state.editingRows.value).toHaveLength(1)
    } finally {first.dataSet?.destroy(); other.dataSet?.destroy()}
  })

  it('projects pagination across query configuration and binding changes', () => {
    const view = createView(), other = createView(), resolvedView = shallowRef<DataView | null>(view)
    const scope = effectScope(); scopes.push(scope)
    const state = scope.run(() => useDataViewState(resolvedView))!
    expect(state.paginated.value).toBe(true)
    view.queryConfig = {tree: {keyField: 'id', parentField: 'parentId', nodeId: 'root'}}
    expect(state.paginated.value).toBe(false)
    view.queryConfig = {outputType: 'Table', allPages: true}
    expect(state.paginated.value).toBe(false)
    view.queryConfig = {outputType: 'Table', allPages: false}
    expect(state.paginated.value).toBe(true)
    other.queryConfig = {tree: {keyField: 'id', parentField: 'parentId', nodeId: 'root'}}
    resolvedView.value = other
    expect(state.paginated.value).toBe(false)
    view.queryConfig = {}
    expect(state.paginated.value).toBe(false)
    view.dataSet?.destroy(); other.dataSet?.destroy()
  })

  it('uses DataView domain events instead of getSnapshot', async () => {
    const view = createView()
    const getSnapshot = vi.fn(() => {
      throw new Error('getSnapshot should not be called')
    })
    Object.defineProperty(view, 'getSnapshot', {
      configurable: true,
      value: getSnapshot,
    })

    const resolvedView = shallowRef<DataView | null>(view)
    const scope = effectScope()
    scopes.push(scope)
    const state = scope.run(() => useDataViewState(resolvedView))!

    expect(state.rows.value).toHaveLength(2)
    expect(getSnapshot).not.toHaveBeenCalled()

    view.updateFromServer([{ id: 3, name: 'Cara' }])
    await waitRowsDebounce()
    expect(state.rows.value).toHaveLength(1)
    expect(state.rows.value[0]?.['name']).toBe('Cara')

    view.setCurrentRow(view.rows[0]!)
    expect(state.currentRow.value?.['id']).toBe(3)

    view.setSelectedRows([view.rows[0]!])
    expect(state.selectedRows.value.map(row => row['id'])).toEqual([3])

    view.updateEditingValue(3, 'name', 'Cara Draft')
    expect(state.editingRows.value).toMatchObject([{ id: 3, name: 'Cara Draft' }])

    expect(() => view.applyViewConfig({ page: 2, pageSize: 50 })).toThrow('UNSAVED')
    expect(state.editingRows.value).toMatchObject([{ id: 3, name: 'Cara Draft' }])
    expect(view.discardEditingRows()).toBe(1)
    view.applyViewConfig({ page: 2, pageSize: 50 })
    expect(state.page.value).toBe(2)
    expect(state.pageSize.value).toBe(50)

    expect(getSnapshot).not.toHaveBeenCalled()
  })
})

it.each(['switch', 'release'])('stops CRUD before dispatch after a binding %s during confirmation', async mode => {
  const original = createView(), other = createView()
  const resolvedView = shallowRef(original)
  const scope = effectScope()
  const {baseMethods} = scope.run(() => createContainerCrudContext({resolvedView, props:{}}))!
  const add = vi.spyOn(original, 'addRow'), edit = vi.spyOn(original, 'editRowById'), remove = vi.spyOn(original, 'removeRow')
  try {
    const pending = [baseMethods.addRow({id:3}), baseMethods.editRowById(1, {name:'updated'}), baseMethods.removeRow(2)]
    if (mode === 'release') scope.stop()
    else resolvedView.value = other
    await Promise.all(pending.map(result => expect(result).rejects.toThrow('COMPONENT_VIEW_STALE')))
    expect(add).not.toHaveBeenCalled()
    expect(edit).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
    expect(other.rows.map(row => row['name'])).toEqual(['Alice','Bob'])
  } finally {scope.stop(); original.dataSet?.destroy(); other.dataSet?.destroy()}
})

it.each(['list', 'card'] as const)('keeps the newer click after a late %s handler', async kind => {
  const view = createView(), scope = effectScope()
  let release = () => {}
  const wait = new Promise<void>(resolve => {release = resolve})
  const onItemClick = vi.fn().mockReturnValueOnce(wait)
  const shared = {props: {onItemClick}, resolvedView: shallowRef(view), logger: Logger('click-order'), rows: {value: view.rows}}
  const item = scope.run(() => kind === 'list' ? createRendererListZeroCode(shared)
    : createRendererVirtualCardZeroCode({...shared, cachedPages:{value:[]}, pendingPages:{value:[]},
      visiblePages:{value:[]}, currentPage:{value:1}, totalPages:{value:1}, progressText:{value:''},
      loadPolicyText:{value:''}, wheelStatusText:{value:''}, scrollToPage:async()=>{}, clearCache:vi.fn()}))!
  try {
    const pending = item.dispatch('item-click', view.rows[0])
    await item.dispatch('item-click', view.rows[1])
    expect(view.currentRow).toBe(view.rows[1])
    release()
    await pending
    expect(onItemClick).toHaveBeenCalledTimes(2)
    expect(view.currentRow).toBe(view.rows[1])
    await item.dispatch('item-click', view.rows[0])
    expect(view.currentRow).toBe(view.rows[0])
  } finally {release(); scope.stop(); view.dataSet?.destroy()}
})

it('keeps validation, item selection and tree expansion on the initiating view', async () => {
  const first = createView(), next = createView(), scope = effectScope()
  const resolvedView = shallowRef(first)
  const shared = {props:{}, resolvedView, logger:Logger('container-lifetime')}
  const model = {name:'Alice'}
  const resetFields = vi.fn(), clearCache = vi.fn(), filter = vi.fn()
  const rows = {value:first.rows}
  const {form, detail, list, card, tree} = scope.run(() => ({
    form:createRendererFormZeroCode({...shared, formModel:model, nativeFormRef:{value:{validate:async()=>true,resetFields}}}).formApi,
    detail:createRendererDetailZeroCode({...shared,detailData:model}).detailApi,
    list:createRendererListZeroCode({...shared,rows}),
    card:createRendererVirtualCardZeroCode({...shared,rows,cachedPages:{value:[]},pendingPages:{value:[]},
      visiblePages:{value:[]},currentPage:{value:1},totalPages:{value:1},progressText:{value:''},
      loadPolicyText:{value:''},wheelStatusText:{value:''},scrollToPage:async()=>{},clearCache}),
    tree:createRendererTreeZeroCode({...shared,treeData:{value:[]},refreshTreeData:()=>{},dropPending:{value:false},
      nativeTreeRef:{value:{filter}},nodeKeyField:{value:'id'},treeIdField:{value:'id'}}).treeApi,
  }))!
  vi.spyOn(first,'loadTreePath').mockResolvedValue({pathIds:[1]})
  const expand = vi.spyOn(first,'expandTreeToNode').mockResolvedValue(undefined)
  const select = vi.spyOn(next,'setCurrentRow')
  try {
    const validation = form.validate(), expansion = tree.expandToNode(1)
    const clicks = [list, card].map(item => item.dispatch('item-click', first.rows[0]))
    resolvedView.value = next
    await Promise.all(clicks)
    await expect(validation).resolves.toBe(false)
    await expect(expansion).rejects.toThrow('COMPONENT_VIEW_STALE')
    expect(expand).not.toHaveBeenCalled()
    expect(select).not.toHaveBeenCalled()
    resolvedView.value = first
    await expect(form.validate()).resolves.toBe(true)
    await tree.expandToNode(1)
    expect(expand).toHaveBeenCalledOnce()
    await list.dispatch('item-click', first.rows[0])
    expect(first.currentRow).toBe(first.rows[0])
    await card.dispatch('item-click', first.rows[1])
    expect(first.currentRow).toBe(first.rows[1])
    scope.stop()
    for (const call of [() => form.setFieldValue('name','other'), form.resetFields, detail.getDetailData,
      list.listApi.getRows, card.virtualCardApi.clearCache, () => tree.filter('old')]) {
      expect(call).toThrow('COMPONENT_VIEW_STALE')
    }
    expect(model.name).toBe('Alice')
    expect(resetFields).not.toHaveBeenCalled()
    expect(clearCache).not.toHaveBeenCalled()
    expect(filter).not.toHaveBeenCalled()
  } finally {scope.stop(); first.dataSet?.destroy(); next.dataSet?.destroy()}
})

it('rejects a same-key form copy and a row without write permission before changing the mirror', () => {
  const view = createView()
  const row = view.rows[0]!
  const write = vi.spyOn(view,'updateEditingValue')
  try {
    for (const formModel of [{...row}, row]) {
      const {formApi} = createRendererFormZeroCode({props:{},resolvedView:{value:view},
        formModel,nativeFormRef:{value:null},logger:Logger('form-view')})
      expect(() => formApi.setFieldValue('name','changed')).toThrow('FORM_FIELD')
      expect(formModel['name']).toBe('Alice')
    }
    expect(write).not.toHaveBeenCalled()
  } finally {view.dataSet?.destroy()}
})

it('compares the effective patch including explicit field overrides and falsy values',()=>{
  const view=createView()
  try {
    view.setCurrentRow(view.rows[0]!)
    const desc={action:'patch' as const,target:'current' as const,field:'name',patch:{name:1},value:0}
    const matches=captureMutationTarget(desc,view,undefined)
    desc.patch.name=2
    expect(matches(view)).toBe(true)
    desc.value=3
    expect(matches(view)).toBe(false)
  } finally {view.dataSet?.destroy()}
})

it.each(['view','native','row'])('invalidates pending form validation after a round trip of the %s binding', async mode => {
  const first = createView(), other = createView(), scope = effectScope()
  const resolvedView = shallowRef(first)
  const native = {validate:async()=>true}
  const nativeFormRef = shallowRef(native)
  const formModel = reactive({})
  const row = first.rows[0]!
  syncReactiveRow(formModel,row,{sourceRow:row})
  const {formApi} = scope.run(()=>createRendererFormZeroCode({
    props:{},resolvedView,formModel,nativeFormRef,logger:Logger('round-trip'),
  }))!
  try {
    const pending = formApi.validate()
    if (mode === 'view') {
      resolvedView.value = other
      resolvedView.value = first
    } else if (mode === 'native') {
      nativeFormRef.value = {...native}
      nativeFormRef.value = native
    } else {
      syncReactiveRow(formModel,other.rows[0],{sourceRow:other.rows[0]!})
      syncReactiveRow(formModel,row,{sourceRow:row})
    }
    await expect(pending).resolves.toBe(false)
    await expect(formApi.validate()).resolves.toBe(true)
  } finally {scope.stop();first.dataSet?.destroy();other.dataSet?.destroy()}
})

it('distinguishes an empty page from a complete empty query when the count is unavailable',()=>{
  const view=createView(), scope=effectScope()
  view.updateFromServer([])
  const count=vi.spyOn(view,'countReported','get').mockReturnValue(false)
  const next=vi.spyOn(view,'nextPageAvailable','get').mockReturnValue(false)
  const state=scope.run(()=>useDataViewState(shallowRef(view)))!
  try {
    expect(resolveEmptyState(state)).toBe('page')
    count.mockReturnValue(true)
    next.mockReturnValue(true)
    view.events.emit('rowsChanged')
    expect(resolveEmptyState(state)).toBe('page')
    next.mockReturnValue(false)
    view.events.emit('rowsChanged')
    expect(resolveEmptyState(state)).toBe('empty')
    count.mockImplementation(()=>{throw Error('expired')})
    view.events.emit('rowsChanged')
    expect(resolveEmptyState(state)).toBe('failed')
  } finally {scope.stop();view.dataSet?.destroy()}
})

it('mirrors only the current field set and preserves explicitly undefined members', () => {
  const mirror = reactive({id: 'K', oldField: 'draft'})
  const next = {id: 'K', newField: undefined, active: false, count: 0}
  syncReactiveRow(mirror, next, {sourceRow: next, exactFields: true})
  expect(mirror).toStrictEqual(next)
})

it('withdraws projected tree nodes on a failed read without deleting the original rows', () => {
  const view = createView(), scope = effectScope()
  const resolvedView = computed(() => view)
  const tree = scope.run(() => useRendererTreeViewState({dataState: {
    ...useDataViewState(resolvedView), resolvedView, resolvedDataRow: computed(() => null),
  }}))!
  try {
    expect(tree.treeData.value).toHaveLength(2)
    view.requestState = RequestState.Failed
    view.events.emit('requestStateChanged', view.requestState)
    expect(tree.treeData.value).toHaveLength(0)
    expect(view.rows).toHaveLength(2)
    view.requestState = RequestState.Loaded
    view.events.emit('requestStateChanged', view.requestState)
    expect(tree.treeData.value).toHaveLength(2)
  } finally {scope.stop();view.dataSet?.destroy()}
})
