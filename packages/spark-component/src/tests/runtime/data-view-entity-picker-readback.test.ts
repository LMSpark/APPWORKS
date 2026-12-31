import {afterEach, describe, expect, it, vi} from 'vitest'
import {flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h, ref} from 'vue'
import ElementPlus from 'element-plus'
import {DataSet, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {PageRuntime, PageTool} from '@spark-appworks/spark-project-model'
import {DataViewEntityPickerDialog, FieldUserPicker, PAGE_RUNTIME, Spark, useSparkComponent} from '@spark-appworks/spark-component'
import {leaseEntityPickerView, verifyEntityPickerRow} from '../../components/fields/data-components/picker/FieldEntityPicker/entity-picker-readback'

const dataSets: DataSet[] = []
afterEach(() => {dataSets.splice(0).forEach(dataSet => dataSet.destroy())})

type ExecuteQuery = Parameters<DataView['bindQueryExecutor']>[0]['executeQuery']
type DataViewQueryResult = Awaited<ReturnType<ExecuteQuery>>

function ownerResult(rows: readonly DataRow[], options: Partial<DataViewQueryResult> = {}): DataViewQueryResult {
  return {rows, total: rows.length, countReported: true, reportedPrimaryKey: 'id', resultPrimaryKey: 'id',
    rowKey: row => row['id'], assertIdentity: () => undefined, prepareNewRow: row => row,
    fieldAccess: () => ({read: 'visible', write: 'denied', required: false, component: 'readonly', writeMode: 'readonly'}),
    readFieldAccess: () => 'visible', addActionState: () => 'disabled', editActionState: () => 'disabled',
    deleteActionState: () => 'disabled', createChildActionState: () => 'disabled', viewActionState: () => 'enabled', ...options,
  }
}

async function candidateFixture(detail?: unknown, resourceType: 'logical-view' | 'database-table' = 'database-table') {
  const dataSet = DataSet.fromJson({scenarioId: 'SPACE', tables: {Items: {
    resourceType, modelBinding: {modelId: 'MODEL', modelName: 'Items'},
    columns: [{name: 'id', type: 'int', isPrimaryKey: true}, {name: 'label', type: 'string'}, {name: 'active', type: 'boolean'}, {name: 'detail', type: 'object'}],
    views: {default: {}, candidate: {page: 2, pageSize: 5, queryConfig: {pagination: 'paged'}, queryContext: {domain: 'enterprise'},
      scopeFilter: {field: 'active', operator: 'eq', value: true}, filterExpression: {field: 'label', operator: 'contains', value: 'candidate'}}},
  }}})
  dataSets.push(dataSet)
  const view = dataSet.getView('Items', 'candidate')
  if (!view) throw new Error('Missing fixture candidate')
  const values = [{id: 42, label: 'candidate', active: true, detail}]
  const executeQuery = vi.fn<ExecuteQuery>()
  executeQuery.mockImplementation(async () => ownerResult(values))
  view.bindQueryExecutor({executeQuery})
  await view.refresh()
  const [row] = view.rows
  if (!row) throw new Error('Missing original row')
  const table = view.dataTable
  if (!table) throw new Error('Missing fixture table')
  const controller = new AbortController()
  const verify = () => verifyEntityPickerRow({view, row, requiredFields: ['label'], signal: controller.signal})
  return {view, table, row, values, executeQuery, controller, verify}
}

describe('server candidate exact readback', () => {
  it('retires the original proof and refuses another browse or readback after the page changes', async () => {
    const f = await candidateFixture()
    let active = true
    f.view.dataSet!.bindFormalQueryGuard(() => {if (!active) throw Error('retired page')})
    const proof = await f.verify()
    const calls = f.executeQuery.mock.calls.length
    active = false
    expect(proof).toThrow('retired page')
    expect(() => leaseEntityPickerView(f.view)).toThrow('retired page')
    await expect(f.verify()).rejects.toThrow('retired page')
    expect(f.executeQuery).toHaveBeenCalledTimes(calls)
    expect(f.view.rows[0]).toBe(f.row)
  })

  it('keeps equivalent context order and invalidates nested input changes on the original proof', async () => {
    const {view} = await candidateFixture()
    view.queryContext = {branch: {amount: 0, enabled: false}}
    await view.refresh()
    const proof = view.captureReadResult()
    const branch: Record<string, unknown> = {enabled: false, amount: 0}
    view.queryContext = {branch}
    expect(proof).not.toThrow()
    branch['missing'] = undefined
    expect(proof).toThrow('DATA_VIEW_READ_RESULT')
  })

  it('keeps a concurrent browser from taking over the original query until its owner releases the view', async () => {
    const fixture = await candidateFixture()
    const first = leaseEntityPickerView(fixture.view)
    const proof = fixture.view.captureReadResult()
    expect(() => leaseEntityPickerView(fixture.view)).toThrow('另一选择窗口')
    expect(proof).not.toThrow()
    first.release()
    const second = leaseEntityPickerView(fixture.view)
    first.release()
    expect(() => leaseEntityPickerView(fixture.view)).toThrow('另一选择窗口')
    fixture.view.filterExpression = {field: 'label', operator: 'eq', value: 'temporary'}
    second.applyContext({domain: 'other'})
    expect(fixture.view.filterExpression).toMatchObject({field: 'label', operator: 'contains', value: 'candidate'})
    expect(fixture.view.queryContext).toEqual({domain: 'other'})
    second.release()
  })

  it.each([
    {original: {code: undefined}, next: {}, equal: false},
    {original: [undefined], next: [null], equal: false},
    {original: {amount: NaN}, next: {amount: null}, equal: false},
    {original: {amount: 0, enabled: false}, next: {enabled: false, amount: 0}, equal: true},
  ])('compares native nested candidate values $original and $next', async ({original, next, equal}) => {
    const {view, row, controller, executeQuery} = await candidateFixture(original)
    executeQuery.mockResolvedValueOnce(ownerResult([{...row, detail: next}]))
    const result = verifyEntityPickerRow({view, row, requiredFields: ['detail'], signal: controller.signal})
    if (equal) expect(await result).not.toThrow()
    else await expect(result).rejects.toThrow('所选记录已变化')
  })

  it('preserves original scope and row while reading the native formal key from the same DataTable', async () => {
    const fixture = await candidateFixture()
    const proof = fixture.view.captureReadRow(fixture.row, ['id', 'label'])
    await fixture.verify()
    const call = fixture.executeQuery.mock.calls[1]
    expect(call?.[0]).not.toBe(fixture.view)
    expect(call?.[0].destroyed).toBe(true)
    expect(call?.[1]).toMatchObject({page: 1, pageSize: 2, pagination: 'paged', allPages: false, viewConfig: {queryConfig: {cacheType: 'none'}},
      context: {domain: 'enterprise'}, filter: {logic: 'and', filters: [
        {field: 'active', operator: 'eq', value: true},
        {logic: 'and', filters: [{field: 'label', operator: 'contains', value: 'candidate'}, {field: 'id', operator: 'eq', value: 42}]},
      ]},
    })
    expect(fixture.view.rows[0]).toBe(fixture.row)
    expect(fixture.view.page).toBe(2)
    expect(proof).not.toThrow()
  })

  it('uses the host context and filter after closing and reopening an implicit candidate binding', async () => {
    const {view, executeQuery, controller} = await candidateFixture()
    const first = leaseEntityPickerView(view)
    first.applyContext()
    expect(view.queryContext).toEqual({domain: 'enterprise'})
    first.release()

    const context = {domain: 'host-next'}
    const filter = {field: 'label', operator: 'eq', value: 'candidate'} as const
    view.queryContext = context
    view.filterExpression = filter
    const reopened = leaseEntityPickerView(view)
    view.resetState()
    reopened.applyContext()
    try {
      await view.refresh()
      const [row] = view.rows
      if (!row) throw new Error('Missing candidate after reopen')
      await verifyEntityPickerRow({view, row, requiredFields: ['label'], signal: controller.signal})
      const [browse, readback] = executeQuery.mock.calls.slice(-2)
      expect(browse?.[1]).toMatchObject({context, filter: {logic: 'and', filters: expect.arrayContaining([filter])}})
      expect(readback?.[1]).toMatchObject({context, filter: {logic: 'and', filters: expect.arrayContaining([
        {logic: 'and', filters: [filter, {field: 'id', operator: 'eq', value: 42}]},
      ])}})
    } finally {
      reopened.release()
    }
  })

  it.each([
    {values: [{id: '42', label: 'candidate'}], options: {}},
    {values: [{id: 42, label: 'changed'}], options: {}},
    {values: [{id: 42, label: 'candidate'}], options: {countReported: false}},
    {values: [{id: 42, label: 'candidate'}], options: {total: 2}},
    {values: [{id: 42, label: 'candidate'}], options: {nextPageAvailable: true}},
    {values: [{id: 42}], options: {}},
    {values: [], options: {}},
  ])('rejects an unproven candidate and allows a new read', async ({values, options}) => {
    const fixture = await candidateFixture()
    fixture.executeQuery.mockResolvedValueOnce(ownerResult(values, options))
    await expect(fixture.verify()).rejects.toThrow()
    expect(fixture.view.rows[0]).toBe(fixture.row)
    await expect(fixture.verify()).resolves.toEqual(expect.any(Function))
  })

  it('drops a result sent after the dialog closes', async () => {
    const fixture = await candidateFixture()
    let release = () => undefined
    const held = new Promise<DataViewQueryResult>(resolve => {
      release = () => {resolve(ownerResult(fixture.values)); return undefined}
    })
    fixture.executeQuery.mockReturnValueOnce(held)
    const selection = fixture.verify()
    const readback = fixture.executeQuery.mock.calls[1]?.[0]
    fixture.controller.abort()
    expect(readback?.destroyed).toBe(true)
    release()
    await expect(selection).rejects.toThrow()
    expect(fixture.view.rows[0]).toBe(fixture.row)
  })

  it.each(['browse', 'search', 'page', 'confirm', 'retired search', 'retired page', 'retired confirm'])('retires an open picker on target change during %s', async mode => {
    const f = await candidateFixture()
    const source = f.view.dataSet!
    const target = DataSet.fromJson({scenarioId: 'EDIT', tables: {Orders: {resourceType: 'static-data',
      columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'user', type: 'int'}],
      views: {default: {commitMode: 'staged', rows: [{id: 'A', user: 41}, {id: 'B', user: 43}]}}},
    }})
    const runtime = new PageRuntime({pageId: 'test', scenarioIds: ['EDIT', 'SPACE'],
      loadScenario: async id => id === 'EDIT' ? target : source})
    await runtime.load()
    let active = true
    target.bindFormalQueryGuard(() => {if (!active) throw Error('retired target')})
    const orders = target.getView('Orders')!
    orders.setCurrentRowById('A')
    const onUpdate = vi.fn()
    const Root = defineComponent({setup() {
      useSparkComponent({type: 'r-form'}).sparkProvide(PAGE_RUNTIME, runtime)
      return () => h(FieldUserPicker, {dataViewKey: 'EDIT@Orders@default', dataField: 'user', dataMember: 'currentRow',
        optionValueField: 'id', serverCandidate: {dataViewKey: 'SPACE@Items@candidate', fields: []},
        'onUpdate:modelValue': onUpdate})
    }})
    const wrapper = mount(Root, {global: {plugins: [ElementPlus, Spark.createPlugin()], stubs: {
      FieldContextRenderer: {template: '<div><slot name="form" /></div>'},
      RendererDialog: {template: '<div><slot /><slot name="footer" /></div>'},
      RendererTable: defineComponent({inheritAttrs: false, props: ['actions'], setup: () => ({firstRow: () => f.view.rows[0]}),
        template: '<button class="choose" @click="actions.children[0].props.onClick(firstRow())" />'}),
      RendererButton: defineComponent({inheritAttrs: false, render: () => null}),
    }}})
    let release!: () => void
    const held = new Promise<DataViewQueryResult>(resolve => {release = () => resolve(ownerResult(f.values))})
    try {
      if (mode === 'browse') f.executeQuery.mockReturnValueOnce(held)
      await wrapper.get('.primary-action-button').trigger('click')
      await flushPromises()
      const dialog = wrapper.getComponent(DataViewEntityPickerDialog)
      expect(dialog.props('readonly')).toBe(false)
      if (mode.startsWith('retired')) {
        active = false
        if (mode === 'retired confirm') await wrapper.get('.choose').trigger('click')
        else {
          if (mode === 'retired page') f.view.page = 3
          else f.view.filterExpression = {field: 'label', operator: 'contains', value: 'new'}
          await f.view.refresh()
        }
        await flushPromises()
        expect(f.executeQuery).toHaveBeenCalledTimes(2)
        expect(onUpdate).not.toHaveBeenCalled()
        expect(orders.hasEditingChanges()).toBe(false)
        return
      }
      if (mode !== 'browse') {
        f.executeQuery.mockReturnValueOnce(held)
        if (mode === 'search') f.view.filterExpression = {field: 'label', operator: 'contains', value: 'new'}
        if (mode === 'page') f.view.page = 3
        if (mode === 'confirm') {
          await wrapper.get('.choose').trigger('click')
        } else void f.view.refresh()
        await flushPromises()
      }
      expect(f.executeQuery).toHaveBeenCalledTimes(mode === 'browse' ? 2 : 3)
      orders.setCurrentRowById('B')
      orders.setCurrentRowById('A')
      await flushPromises()
      expect(wrapper.findComponent(DataViewEntityPickerDialog).exists()).toBe(false)
      release()
      await flushPromises()
      expect(onUpdate).not.toHaveBeenCalled()
      expect(orders.hasEditingChanges()).toBe(false)
      if (mode === 'confirm') expect(f.executeQuery.mock.calls[2]?.[0].destroyed).toBe(true)
      else expect(f.view.rows).toHaveLength(0)
    } finally {release(); wrapper.unmount(); runtime.dispose()}
  })

  it.each(['refresh', 'retire', 'before confirmation'])('checks verified labels and the current user preset on %s', async mode => {
    const fixture = await candidateFixture()
    const dataSet = fixture.view.dataSet
    if (!dataSet) throw new Error('Missing fixture DataSet')
    const tool = new PageTool({pageId: '/candidate-picker-test'})
    tool.markLoaded()
    const runtime = new PageRuntime({tool, scenarioIds: ['SPACE'], loadScenario: async () => dataSet})
    await runtime.load()
    let active = true
    dataSet.bindFormalQueryGuard(() => {if (!active) throw Error('retired page')})
    const value = ref(41), placeholder = ref('initial')
    const onUpdate = vi.fn((next: number) => {value.value = next})
    const Root = defineComponent({setup() {
      useSparkComponent({type: 'r-form'}).sparkProvide(PAGE_RUNTIME, runtime)
      return () => h(FieldUserPicker, {placeholder: placeholder.value, modelValue: value.value, dataMember: 'currentRow', optionValueField: 'id',
        optionLabelFields: ['label', 'active'], optionLabelJoiner: ' / ',
        serverCandidate: {dataViewKey: 'SPACE@Items@candidate', fields: []}, 'onUpdate:modelValue': onUpdate})
    }})
    const wrapper = mount(Root, {global: {plugins: [ElementPlus, Spark.createPlugin()],
      stubs: {DataViewEntityPickerDialog: true, FieldContextRenderer: {template: '<div><slot name="form" /></div>'}}}})
    try {
      expect(wrapper.get('input').element.value).toBe('41')
      await wrapper.get('.primary-action-button').trigger('click')
      const dialog = wrapper.getComponent(DataViewEntityPickerDialog)
      expect(dialog.props('requiredFields')).toEqual(['id', 'label', 'active'])
      expect(dialog.props('readonly')).toBe(false)
      const assertCurrent = await fixture.verify()
      if (mode === 'before confirmation') active = false
      dialog.vm.$emit('choose', fixture.row, {assertCurrent, verify: async () => {await fixture.verify()}})
      await flushPromises()
      if (mode === 'before confirmation') {
        expect(onUpdate).not.toHaveBeenCalled()
        expect(wrapper.get('input').element.value).toBe('41')
        expect(dialog.props('issue')).toContain('retired page')
        return
      }
      expect(onUpdate).toHaveBeenCalledExactlyOnceWith(42)
      expect(wrapper.get('input').element.value).toBe('candidate / true')
      if (mode === 'refresh') await fixture.view.refresh()
      else {
        active = false
        placeholder.value = 'updated'
      }
      await flushPromises()
      expect(wrapper.get('input').element.value).toBe('42')
      if (mode === 'retire') {
        await wrapper.get('.primary-action-button').trigger('click')
        expect(wrapper.findComponent(DataViewEntityPickerDialog).exists()).toBe(false)
        expect(wrapper.get('[role="alert"]').text()).toContain('retired page')
      }
    } finally {
      wrapper.unmount()
      runtime.dispose()
    }
  })

  it('accepts one exact logical view row only at an explicit first-page end', async () => {
    const f = await candidateFixture(undefined, 'logical-view')
    f.executeQuery.mockResolvedValueOnce(ownerResult(f.values, {countReported: false, nextPageAvailable: false}))
    const assertCurrent = await f.verify()
    assertCurrent()
    expect(f.view.rows[0]).toBe(f.row)
    expect(f.executeQuery.mock.calls[1]?.[0].destroyed).toBe(true)
  })

  it.each(['no-end', 'more', 'duplicate', 'total', 'database'] as const)('refuses insufficient picker evidence (%s)', async mode => {
    const f = await candidateFixture(undefined, mode === 'database' ? 'database-table' : 'logical-view')
    f.executeQuery.mockResolvedValueOnce(ownerResult(mode === 'duplicate' ? [...f.values, ...f.values] : f.values, {
      countReported: false, total: mode === 'total' ? 2 : 1,
      ...(mode === 'no-end' ? {} : {nextPageAvailable: mode === 'more'}),
    }))
    await expect(f.verify()).rejects.toThrow()
    expect(f.view.rows[0]).toBe(f.row)
  })
})
