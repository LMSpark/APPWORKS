import {afterEach, describe, expect, it, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import ElementPlus, {ElInputNumber, ElSelect, ElTable, ElTableColumn} from 'element-plus'
import {defineComponent, h} from 'vue'
import {PAGE_RUNTIME, Spark, registerAllRenderers, useSparkComponent} from '@spark-appworks/spark-component'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {buildFlowDesignScenario} from './flow-design-data.fixture'
import {FLOW_DESIGN_SCENARIO_ID, prepareFlowDesignViews, saveFlowDesignInfo} from '@/platform-adapters/resources/system/workflow/manage'
import EdgePanel from '@/views/features/workflow/flow-model/design/ui/edge-panel/flow-design-edge-panel.vue'
import FormPanel from '@/views/features/workflow/flow-model/design/ui/form-panel/flow-design-form-panel.vue'

const originalStubs = config.global.stubs
const wrappers: VueWrapper[] = []
const runtimes: PageRuntime[] = []
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  runtimes.splice(0).forEach(runtime => runtime.dispose())
  config.global.stubs = originalStubs
  vi.unstubAllGlobals()
})

async function openRuntime(dataSet: ReturnType<typeof buildFlowDesignScenario>['ds']) {
  const runtime = new PageRuntime({pageId:'design', scenarioIds:[FLOW_DESIGN_SCENARIO_ID], loadScenario:async () => dataSet})
  runtimes.push(runtime)
  await runtime.load()
  return {runtime, prepared: await prepareFlowDesignViews(runtime, 'FM-1')}
}

async function openPanels(denyFields = false) {
  const state = buildFlowDesignScenario(true, undefined, {Width:'int', Height:'varchar'})
  const {http} = state
  http.records['WFM_FLOW_NODE']!.push({rowid:'N2', FLOWID:'FM-1', TITLE:'Next', TYPEID:11})
  http.records['WFM_NODE_REALATION']!.push({rowid:'E1', FLOWID:'FM-1', UpNodeID:'N1', NextNodeID:'N2', TITLE:'Link', submitType:'oneToOne'})
  Object.assign(http.records['WFM_WORKFORM']![0]!, {mobileUrl:'/old-mobile', BusField:'old_column', CnPath:'旧目录', Width:640, Height:'80%'})
  http.records['WFM_WORKFORM']!.push({rowid:'WF2', FlowID:'FM-2', FORMID:'OTHER', mobileUrl:'/outside'})
  if (denyFields) {
    http.readonlyFields['WFM_NODE_REALATION'] = ['submitType']
    http.hiddenFields['WFM_WORKFORM'] = ['mobileUrl']
    http.readonlyFields['WFM_WORKFORM'] = ['BusField']
  }
  const {runtime, prepared} = await openRuntime(state.ds)
  const Host = defineComponent({setup() {
    const {sparkProvide} = useSparkComponent({type:'flow-design-record-panels-test'})
    sparkProvide(PAGE_RUNTIME, runtime)
    return () => h('div', [
      h(EdgePanel,{viewKey:prepared.edgeViewKey}),
      h(FormPanel,{viewKey:prepared.workFormViewKey}),
    ])
  }})
  const stubs = {...originalStubs}
  for (const name of ['el-table','el-table-column','SparkComponentRenderer','spark-component-renderer']) delete stubs[name]
  config.global.stubs = stubs
  registerAllRenderers()
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  const tables = {'el-table':ElTable, 'el-table-column':ElTableColumn}
  const wrapper = mount(Host,{attachTo:document.body,global:{plugins:[ElementPlus,Spark.createPlugin()], components:tables, stubs:tables}})
  wrappers.push(wrapper)
  await flushPromises()
  return {wrapper,runtime,...state}
}

async function openCell(wrapper: VueWrapper, value: string) {
  const cell = wrapper.findAll('tbody td').find(item => item.element.querySelector('.field-table-value')?.textContent === value)
  expect(cell, value).toBeDefined()
  const display = cell!.get('.field-table-value')
  await display.trigger('click')
  await flushPromises()
  await display.trigger('dblclick')
  await flushPromises()
  return cell!
}

async function editText(wrapper: VueWrapper, original: string, value: string) {
  const cell = await openCell(wrapper, original)
  const input = cell.get<HTMLInputElement>('input')
  await input.setValue(value)
  await flushPromises()
  await input.trigger('focusout')
  await flushPromises()
}

describe('formal flow design record panels', () => {
  it('edits the original edge and form, confirms the original batch and independently reopens both records', async () => {
    const {wrapper,runtime,ds,http,forms,assembleDataSet} = await openPanels()
    expect(wrapper.text()).toContain('提交类型')
    expect(wrapper.text()).not.toContain('/outside')
    const edgeCell = await openCell(wrapper,'一对一')
    const select = wrapper.getComponent(ElSelect)
    expect(select.props('modelValue')).toBe('oneToOne')
    select.vm.$emit('update:modelValue','oneToMany')
    await flushPromises()
    await edgeCell.get('.el-select').trigger('focusout')
    await flushPromises()
    await editText(wrapper,'/old-mobile','/new-mobile')
    await editText(wrapper,'old_column','new_column')
    await editText(wrapper,'旧目录','新目录')
    await editText(wrapper,'80%','75%')
    await openCell(wrapper,'640')
    const width = wrapper.getComponent(ElInputNumber)
    width.vm.$emit('update:modelValue',720)
    await flushPromises()
    const formPatch = {mobileUrl:'/new-mobile', BusField:'new_column', CnPath:'新目录', Width:720, Height:'75%'}
    expect(forms.getEditingPatch('WF1')).toEqual(formPatch)
    expect(ds.getView('WFM_NODE_REALATION')?.getEditingPatch('E1')).toEqual({submitType:'oneToMany'})
    expect(http.saves).toHaveLength(0)

    expect((await saveFlowDesignInfo({runtime,flowModelId:'FM-1'})).complete).toBe(true)
    expect(ds.saveJournal.views).toEqual(expect.arrayContaining([
      expect.objectContaining({tableName:'WFM_NODE_REALATION',ids:['E1'],state:'applied',confirmedCount:1}),
      expect.objectContaining({tableName:'WFM_WORKFORM',ids:['WF1'],state:'applied',confirmedCount:1}),
    ]))
    expect(http.saves).toEqual(expect.arrayContaining([
      expect.objectContaining({table:'WFM_NODE_REALATION',changed:[{rowid:'E1',submitType:'oneToMany'}]}),
      expect.objectContaining({table:'WFM_WORKFORM',changed:[{rowid:'WF1',...formPatch}]}),
    ]))
    const reopened = assembleDataSet()
    await openRuntime(reopened)
    expect(reopened.getView('WFM_NODE_REALATION')?.rows).toEqual([expect.objectContaining({rowid:'E1',submitType:'oneToMany'})])
    expect(reopened.getView('WFM_WORKFORM')?.rows).toEqual([expect.objectContaining({rowid:'WF1',...formPatch})])
    expect(http.records['WFM_WORKFORM']?.[1]).toMatchObject({rowid:'WF2',mobileUrl:'/outside'})
  })

  it('retains original read and write permissions for the new fields', async () => {
    const {wrapper,ds,http,forms} = await openPanels(true)
    expect(wrapper.text()).toContain('提交类型')
    expect(wrapper.text()).not.toContain('/old-mobile')
    await openCell(wrapper,'一对一')
    expect(wrapper.findComponent(ElSelect).exists()).toBe(false)
    const formCell = await openCell(wrapper,'old_column')
    expect(formCell.find('input').exists()).toBe(false)
    expect(forms.hasEditingChanges()).toBe(false)
    expect(ds.getView('WFM_NODE_REALATION')?.hasEditingChanges()).toBe(false)
    expect(http.saves).toHaveLength(0)
  })
})
