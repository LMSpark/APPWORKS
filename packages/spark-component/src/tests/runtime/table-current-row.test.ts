import {expect, it, vi} from 'vitest'
import {flushPromises, mount} from '@vue/test-utils'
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
  const wrapper = mount(RendererTable, {
    props: {dataSource: markRaw(view), highlightCurrentRow: true, onCurrentChange: change, showPagination: false},
    global: {plugins: [ElementPlus, Spark.createPlugin({registry: Spark.createRegistry()})]},
  })
  try {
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
    expect(view.currentRow?.['id']).toBe('A')
    expect(rows[0]!.classes()).toContain('current-row')
  } finally {
    wrapper.unmount()
    dataSet.destroy()
    vi.unstubAllGlobals()
  }
})
