import {expect, it, vi} from 'vitest'
import {config, flushPromises, mount} from '@vue/test-utils'
import {markRaw} from 'vue'
import ElementPlus from 'element-plus'
import {DataSet} from '@spark-appworks/spark-data'
import {RendererTable, Spark, type RTableProps} from '@spark-appworks/spark-component'

it('定位与清空只同步高亮，实际点击仍派发一次当前行事件', async () => {
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  const dataSet = DataSet.fromJson({scenarioId: 'SPACE', tables: {Items: {
    resourceType: 'static-data', columns: [{name: 'id', type: 'string', isPrimaryKey: true}],
    views: {default: {autoCurrentFirst: false, rows: [{id: 'A'}, {id: 'B'}]}},
  }}})
  const view = dataSet.getView('Items')!
  const change = vi.fn<NonNullable<RTableProps['onCurrentChange']>>()
  const click = vi.fn<NonNullable<RTableProps['onRowClick']>>()
  const defaults = config.global.stubs
  const stubs = {...defaults}
  delete stubs['el-table']
  delete stubs['el-table-column']
  config.global.stubs = stubs
  const render = () => mount(RendererTable, {
    props: {dataSource: markRaw(view), highlightCurrentRow: true, onCurrentChange: change, onRowClick: click, showPagination: false},
    global: {plugins: [ElementPlus, Spark.createPlugin({registry: Spark.createRegistry()})]},
  })
  let wrapper: ReturnType<typeof render> | undefined
  try {
    wrapper = render()
    await flushPromises()
    const rows = wrapper.findAll('.el-table__body tr')
    expect(rows).toHaveLength(2)
    view.setCurrentRowById('B')
    await flushPromises()
    expect(rows[1]!.classes()).toContain('current-row')
    view.setCurrentRow(null)
    await flushPromises()
    expect(wrapper.find('.current-row').exists()).toBe(false)
    expect(change).not.toHaveBeenCalled()
    await rows[0]!.trigger('click')
    await flushPromises()
    expect(change).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalledOnce()
    expect(change.mock.calls[0]?.[0]).toBe(view.rows[0])
    expect(click.mock.calls[0]?.[0]).toBe(view.rows[0])
    expect(view.currentRow?.['id']).toBe('A')
    expect(rows[0]!.classes()).toContain('current-row')
  } finally {
    config.global.stubs = defaults
    wrapper?.unmount()
    dataSet.destroy()
    vi.unstubAllGlobals()
  }
})
