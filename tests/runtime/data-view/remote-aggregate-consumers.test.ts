import {afterEach, describe, expect, it, vi} from 'vitest'
import {flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import ElementPlus, {ElTable, ElTableColumn} from 'element-plus'
import {DataSet, type DataViewKey} from '@spark-appworks/spark-data'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import { DataSpaceDesignApi } from '@/platform-adapters/api'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {HttpClientBase, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {DisplayText, FieldNumber, FieldText, DATA_ROW, DATA_SOURCE, PAGE_HOST_COMMAND, PAGE_RUNTIME, RendererDetail, RendererSection, RendererTable,
  Spark, registerAllRenderers, useSparkComponent} from '@spark-appworks/spark-component'

const wrappers: VueWrapper[] = [], runtimes: PageRuntime[] = [], sets: DataSet[] = []
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  runtimes.splice(0).forEach(runtime => runtime.dispose())
  sets.splice(0).forEach(set => set.destroy())
})

async function setup(childFormula = false, beforeReply?: (read: number) => Promise<void>) {
  const formal = DataSpaceDesignApi.projectModel({rowid: 'MODEL', Name: 'Orders', Type: '数据库表', MetaName: 'OrderSource'}, [
    {rowid: 'KEY', dataModelId: 'MODEL', Name: 'rowid', FieldType: 'string', IsOutput: 1, IsPKey: 1},
    {rowid: 'AMOUNT', dataModelId: 'MODEL', Name: 'amount', AsName: 'revenue', FieldType: 'number', IsOutput: 1},
  ], {kind:'source',name:'rowid'})
  const response = {code: 200, key: 'ROW', total: 300, reads: 0}
  class QueryHttp extends HttpClientBase {
    protected override async executeRequest(_config: RequestConfig): Promise<HttpResponse<unknown>> {
      const {code, key, total} = response
      response.reads++
      await beforeReply?.(response.reads)
      if (code !== 200) return {status: 200, statusText: 'OK', headers: {},
        data: {Code: code, Message: '订单读取被拒绝', Result: null}}
      return {status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
        primaryKeyField: 'rowid', data: {Items: [{rowid: key, revenue: 3}], Count: total},
      }}}
    }
  }
  const dataSet = DataSet.fromJson({scenarioId: 'SCENE', tables: {Orders: {tableName: 'Orders',
    modelBinding: {modelId: 'MODEL', modelName: 'Orders'},
    columns: [{name: 'rowid', type: 'string', isPrimaryKey: true}, {name: 'revenue', type: 'number'},
      {name: 'doubleRevenue', type: 'number', computeExpression: 'revenue * 2'},
      ...(childFormula ? [{name: 'childTotal', type: 'number', computeExpression: "$sum('Items', 'amount')"}] : [])],
    views: {default: {autoLoad: false, pageSize: 1, aggregates: childFormula ? {} : {totalRevenue: {type: 'sum', field: 'revenue'}}}},
  }}})
  sets.push(dataSet)
  const view = dataSet.getView('Orders')!
  new DataSpaceRuntimeApi({http: new QueryHttp(), readScope: () => ({token: 'CURRENT', headers: {}})}).bindModelView(view, formal)
  expect((await view.loadFromServer()).success).toBe(true)
  view.setCurrentRow(view.rows[0]!)
  view.setSelectedRows([view.rows[0]!])
  const runtime = new PageRuntime({pageId: 'aggregate-consumers', scenarioIds: ['SCENE'], loadScenario: async () => dataSet})
  await runtime.load(); runtimes.push(runtime)
  return {view, runtime, response}
}

describe('formal remote aggregate diagnostics in standard consumers', () => {
  it.each([true, false])('removes refused table rows until retry with autoSelectFirst=%s', async autoSelectFirst => {
    const {ElButton} = await vi.importActual<typeof import('element-plus')>('element-plus/dist/index.full.mjs')
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    const {view, runtime, response} = await setup(false, async read => {
      if (read === 2) await gate
    })
    view.autoSelectFirst = autoSelectFirst
    const invoke = vi.fn(async () => ({}))
    registerAllRenderers()
    const Host = defineComponent({setup() {
      const {sparkProvide} = useSparkComponent({type: 'orders-test'})
      sparkProvide(PAGE_RUNTIME, runtime)
      sparkProvide(PAGE_HOST_COMMAND, invoke)
      return () => h(RendererTable, {dataViewKey: 'SCENE@Orders@default' as DataViewKey, showDataViewMeta: true,
        autoColumns: false, children: [{type: 'r-text', props: {field: 'rowid'}}],
        actions: {children: [{type: 'r-button', props: {label: '查看订单',
          action: 'host-command', command: 'order.open', input: {key: {$rowKey: true}}}}]}})
    }})
    const wrapper = mount(Host, {global: {plugins: [ElementPlus, Spark.createPlugin()],
      stubs: {'el-table': ElTable, 'el-table-column': ElTableColumn, 'el-button': ElButton,
        SparkComponentRenderer: false, 'spark-component-renderer': false}}})
    wrappers.push(wrapper)
    await flushPromises()
    const meta = '[data-testid="data-view-meta"]'
    expect(wrapper.get(meta).text()).toContain('已选 1')
    expect(wrapper.get(meta).text()).toContain('总数 300')
    expect(wrapper.text()).toContain('ROW')
    expect(wrapper.text()).toContain('查看订单')
    Object.assign(response, {key: 'STALE', total: 888})
    const late = view.loadFromServer()
    await flushPromises()
    expect(response.reads).toBe(2)
    view.queryContext = {active: false, offset: 0}
    response.code = 403
    await view.refresh()
    await flushPromises()
    expect(wrapper.get('[data-view-error]').text()).toContain('订单读取被拒绝')
    expect(wrapper.find(meta).exists()).toBe(false)
    expect(wrapper.text()).not.toContain('ROW')
    expect(wrapper.text()).not.toContain('查看订单')
    expect(wrapper.find('.renderer-table-pagination').exists()).toBe(false)
    expect(invoke).not.toHaveBeenCalled()
    expect(response.reads).toBe(3)
    Object.assign(response, {code: 200, key: 'NEXT', total: 12})
    await wrapper.get('[data-view-error] button').trigger('click')
    await flushPromises()
    expect(response.reads).toBe(4)
    expect(wrapper.text()).toContain('NEXT')
    expect(wrapper.get(meta).text()).toContain('总数 12')
    expect(wrapper.find('.renderer-table-pagination').exists()).toBe(true)
    release()
    await late
    await flushPromises()
    expect(wrapper.text()).not.toMatch(/STALE|总数 888/)
    expect(wrapper.find('[data-view-error]').exists()).toBe(false)
    expect(wrapper.get(meta).text()).toContain('总数 12')
    expect(wrapper.find('.renderer-table-pagination').exists()).toBe(true)
    expect(wrapper.get(meta).text().includes('已选 1')).toBe(autoSelectFirst)
    expect(wrapper.text()).toContain('NEXT')
    expect(wrapper.text()).toContain('查看订单')
    expect(view.selectedRows.map(row => row['rowid'])).toEqual(autoSelectFirst ? ['NEXT'] : [])
    await wrapper.get('.renderer-table-row-actions button').trigger('click')
    await flushPromises()
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(invoke.mock.calls[0]?.slice(0, 2)).toEqual(['order.open', {key: 'NEXT'}])
  })

  it('does not authorize a copied row merely because its primary key matches the computed source', async () => {
    const {view, runtime} = await setup(true)
    const Host = defineComponent({setup() {
      const {sparkProvide} = useSparkComponent({type: 'copied-computed-row'})
      sparkProvide(PAGE_RUNTIME, runtime); sparkProvide(DATA_SOURCE, view)
      sparkProvide(DATA_ROW, {...view.rows[0], doubleRevenue: 999})
      return () => h(FieldNumber, {field: 'doubleRevenue'})
    }})
    const wrapper = mount(Host, {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
    wrappers.push(wrapper); await flushPromises()
    expect(wrapper.text()).not.toContain('999')
    expect(wrapper.text()).not.toContain('6')
  })

  it.each([
    ['DATA_VIEW_REMOTE_COMPUTED_AGGREGATE: private formula', '子表聚合公式尚未迁移到服务端'],
    ['private formula', '读取失败'],
  ])('never renders computation error details for %s', async (detail, expected) => {
    const {view, runtime} = await setup(true)
    const diagnostic = vi.spyOn(view, 'computedColumnError').mockReturnValue(new Error(detail))
    try {
      const Host = defineComponent({setup() {
        useSparkComponent({type: 'diagnostic-test'}).sparkProvide(PAGE_RUNTIME, runtime)
        return () => h(DisplayText, {dataViewKey: 'SCENE@Orders@default' as DataViewKey, dataMember: 'currentRow',
          dataField: 'childTotal', prefix: 'amount:', suffix: 'USD'})
      }})
      const wrapper = mount(Host, {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
      wrappers.push(wrapper)
      await flushPromises()
      expect(wrapper.text()).toContain(expected)
      expect(wrapper.text()).not.toMatch(/private formula|amount:|USD/)
    } finally {diagnostic.mockRestore()}
  })

  it.each(['table', 'detail', 'display', 'field', 'layout'] as const)(
    'shows the child formula diagnostic without showing zero in %s', async consumer => {
      const {view, runtime} = await setup(true)
      registerAllRenderers()
      const dataViewKey: DataViewKey = 'SCENE@Orders@default'
      const Host = defineComponent({setup() {
        useSparkComponent({type: 'child-aggregate-test'}).sparkProvide(PAGE_RUNTIME, runtime)
        return () => {
          if (consumer === 'table') return h(RendererTable, {dataViewKey, showDataViewMeta: false, autoColumns: false,
            children: [{type: 'r-number', props: {field: 'childTotal'}}]})
          if (consumer === 'detail') return h(RendererDetail, {dataViewKey, showDataViewMeta: false, autoColumns: false},
            {default: () => h(FieldNumber, {field: 'childTotal'})})
          if (consumer === 'layout') return h(RendererSection, {dataViewKey},
            {default: () => h(FieldNumber, {field: 'childTotal'})})
          const props = {dataViewKey, dataMember: 'currentRow' as const, dataField: 'childTotal'}
          return consumer === 'field' ? h(FieldNumber, props) : h(DisplayText, props)
        }
      }})
      const wrapper = mount(Host, {global: {plugins: [ElementPlus, Spark.createPlugin()],
        stubs: {'el-table': ElTable, 'el-table-column': ElTableColumn,
          SparkComponentRenderer: false, 'spark-component-renderer': false}}})
      wrappers.push(wrapper); await flushPromises()
      expect(wrapper.text()).toContain('子表聚合公式尚未迁移到服务端')
      expect(view.rows[0]?.['childTotal']).toBeUndefined()
      expect(view.rows[0]?.['doubleRevenue']).toBe(6)
      expect(view.fieldAccess(view.rows[0]!, 'childTotal').read).toBe('invisible')
      view.dataTable!.updateColumn('childTotal', {computeExpression: 'revenue * 4'})
      await flushPromises()
      expect(wrapper.text()).not.toContain('子表聚合公式尚未迁移到服务端')
      expect(view.rows[0]?.['childTotal']).toBe(12)
      expect(wrapper.text()).toContain('12')
      view.dataTable!.updateColumn('childTotal', {computeExpression: 'revenue * 5'})
      await flushPromises()
      expect(wrapper.text()).toContain('15')
    }, 15000)

  it('preserves an explicitly supplied field value instead of reading the unsupported member', async () => {
    const {runtime} = await setup()
    const Host = defineComponent({setup() {
      useSparkComponent({type: 'aggregate-static-test'}).sparkProvide(PAGE_RUNTIME, runtime)
      return () => h(FieldNumber, {dataViewKey: 'SCENE@Orders@default' as DataViewKey, dataMember: 'aggregateResult',
        dataField: 'totalRevenue', value: 23})
    }})
    const wrapper = mount(Host, {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
    wrappers.push(wrapper); await flushPromises()
    expect(wrapper.text()).toContain('23')
    expect(wrapper.text()).not.toContain('旧汇总尚未迁移到服务端')
  })

  it.each(['table', 'detail', 'selection-detail', 'display', 'field-text', 'field-number', 'layout'] as const)(
    'shows an explicit diagnostic and retains the ordinary list in %s', async consumer => {
      const {view, runtime} = await setup()
      const dataViewKey: DataViewKey = 'SCENE@Orders@default'
      registerAllRenderers()
      const Host = defineComponent({setup() {
        useSparkComponent({type: 'aggregate-test'}).sparkProvide(PAGE_RUNTIME, runtime)
        return () => {
          if (consumer === 'table') return h(RendererTable, {dataViewKey, showDataViewMeta: false, children: []})
          if (consumer === 'detail' || consumer === 'selection-detail') return h(RendererDetail, {dataViewKey,
            contextDataMember: consumer === 'detail' ? 'aggregateResult' : 'selectionAggregateResult', autoColumns: false,
            showDataViewMeta: false}, {default: () => h(DisplayText, {field: 'revenue', placeholder: 'NO_SUMMARY'})})
          if (consumer === 'layout') return h(RendererSection, {dataViewKey, dataMember: 'aggregateResult'},
            {default: () => h(DisplayText, {field: 'revenue', placeholder: 'NO_SUMMARY'})})
          const props = {dataViewKey, dataMember: 'aggregateResult' as const, dataField: 'totalRevenue'}
          if (consumer === 'field-text') return h(FieldText, props)
          if (consumer === 'field-number') return h(FieldNumber, props)
          return h(DisplayText, props)
        }
      }})
      const wrapper = mount(Host, {global: {plugins: [ElementPlus, Spark.createPlugin()],
        stubs: {'el-table': ElTable, 'el-table-column': ElTableColumn, SparkComponentRenderer: false, 'spark-component-renderer': false}}})
      wrappers.push(wrapper); await flushPromises()
      expect(wrapper.text()).toContain('旧汇总尚未迁移到服务端')
      expect(view.total).toBe(300)
      expect(view.rows[0]?.['revenue']).toBe(3)
      expect(view.rows[0]?.['doubleRevenue']).toBe(6)
      if (consumer.includes('detail') || consumer === 'layout') expect(wrapper.getComponent(DisplayText).text()).toBe('NO_SUMMARY')
      view.configure({aggregates: {}}); await flushPromises()
      expect(wrapper.text()).not.toContain('旧汇总尚未迁移到服务端')
      view.configure({aggregates: {totalRevenue: {type: 'sum', field: 'revenue'}}}); await flushPromises()
      expect(wrapper.text()).toContain('旧汇总尚未迁移到服务端')
    }, 15000)
})
