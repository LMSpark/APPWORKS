import {getNavTree, type RuntimeNavigationItem} from '@spark-appworks/spark-app'
import {flushPromises} from '@vue/test-utils'
import {describe, expect, it, vi} from 'vitest'
import type {DataRow} from '@spark-appworks/spark-data'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import * as BlueprintDocument from '@/platform-adapters/resources/application/project-blueprint-document'
import {catalogField, createDimensionDataSet} from '../../../../runtime/application/dimension/dimension.fixture'
import {getVuePageOptions} from '@/registries/vue-page-registry'
import {installFunctionPageLifecycle, CATALOG, DIMENSION, LEDGER, TARGET, disposals, setup, requireDataViewKey} from './application-function-page-entry.fixtures'
import {LowcodeDictionary} from '@/platform-adapters/resources/structured-config/dictionary/resource'
import {fixtureState} from './application-function-page-entry.mock-state'

vi.mock('@/services/sse-events', async importOriginal => ({
  ...await importOriginal<typeof import('@/services/sse-events')>(),
  onPageConfigChange: () => () => {},
}))
vi.mock('@/views/features/application/application-function-management/ui/use-application-function-page', async importOriginal => {
  const actual = await importOriginal<typeof import('@/views/features/application/application-function-management/ui/use-application-function-page')>()
  const {pageCapture} = await import('./application-function-page-entry.mock-state')
  return {...actual, useApplicationFunctionPage: () => {
    pageCapture.page = actual.useApplicationFunctionPage()
    return pageCapture.page
  }}
})
vi.mock('@/platform-adapters/resources/shared/ai-data-entry-host', async () => {
  const {aiRunner} = await import('./application-function-page-entry.mock-state')
  return {AiDataEntryHost: class {
    createDraftRunner() {return aiRunner}
  }}
})
vi.mock('@/views/features/application/application-function-management/ui/blueprint-state/useDevState', async () => {
  const {fixtureState} = await import('./application-function-page-entry.mock-state')
  return {useDevState: () => fixtureState.current,
    BLUEPRINT_NODE_STATUS_SCENARIO_ID: 'FB291E325272007AEED8921C28B93CFD',
    BLUEPRINT_APPLICATION_MEMBER_SCENARIO_ID: '0C70F74793F9E858B71E0DBDEC784D57',
    BLUEPRINT_DIMENSION_DESIGN_SCENARIO_ID: '88A4D51B01702C3856F4632E234BF34B',
    BLUEPRINT_DIMENSION_LEDGER_SCENARIO_ID: '07D264520034366B1DA25CEE5358E502'}
})
vi.mock('@spark-appworks/spark-app', async importOriginal => {
  const actual = await importOriginal<typeof import('@spark-appworks/spark-app')>()
  return {...actual, getNavTree: vi.fn(), useSystemPageDirtySource: vi.fn()}
})
// 共享的 dev-system 数据空间选择器与内容设计器另有专测；此处以替身复现其合同：暂存 conid 覆盖后发出 sceneChosen。
vi.mock('@/views/features/application/application-function-management/ui/blueprint-data-space/NodeDataSpaceBinding.vue', async () => {
  const {defineComponent: define, h: render} = await import('vue')
  const {sceneChoice} = await import('./application-function-page-entry.mock-state')
  return {default: define({
    name: 'NodeDataSpaceBinding',
    props: {state: {type: Object, required: true}},
    emits: ['sceneChosen'],
    setup(props, {emit}) {
      return () => render('button', {class: 'node-basic-info-stub', onClick: () => {
        const state = props.state
        const owner = state['blueprintWorkspaceDataView'].value
        owner.view.updateEditingValue(owner.nodeId, 'conid', sceneChoice.next)
        emit('sceneChosen', sceneChoice.next)
      }}, 'choose')
    },
  })}
})
vi.mock('@/views/features/application/application-function-management/ui/blueprint-data-space/DataPlanningPane.vue', async () => {
  const {defineComponent: define, h: render} = await import('vue')
  return {default: define({name: 'DataPlanningPane', props: {state: {type: Object, required: true}, fieldAccess: {type: Object, required: true}},
    setup: () => () => render('div', {class: 'data-planning-pane-stub'})})}
})
vi.mock('@/platform-adapters/data-space/runtime', async () => {
  const {fixtureState} = await import('./application-function-page-entry.mock-state')
  return {
    loadLowcodeRuntimeScenario: vi.fn(),
    readLowcodeExecutionProject: () => {
      const projectId = fixtureState.execution
      return {projectId, assertCurrent: () => {
        if (projectId !== fixtureState.execution) throw new Error('执行应用已切换')
      }}
    },
  }
})
installFunctionPageLifecycle()

describe('application function page dimension source design', () => {
  async function dimension() {
    const f = createDimensionDataSet()
    disposals.push(() => {if (!f.dataSet.destroyed) f.dataSet.destroy()})
    f.http.records['Bil_Dimension_Source_Mapping'] = []
    f.http.records['Bil_Dimension_Definition'] = [{id: 'D1', definition_code: 'cost', definition_name: '成本', status: true, effective_from: null, effective_to: null, version_no: 7}]
    fixtureState.dimension = async () => f.dataSet
    fixtureState.catalogModels = [{rowid: 'MODEL', dataSetId: 'SPACE-A', Name: 'Expense', MetaName: 'expense_table', Type: '数据库表'},
      {rowid: 'OTHER', dataSetId: 'SPACE-B', Name: 'Other', MetaName: 'other_table', Type: '数据库表'}]
    fixtureState.catalogFields = [catalogField('F-ROWID', 'MODEL', 'RowID', {IsPKey: 1}), catalogField('F-AMOUNT', 'MODEL', 'amount')]
    return f
  }
  async function bound() {
    fixtureState.patchRows = rows => {rows[1]!['conid'] = 'SPACE-A'}
    const ctx = await setup({nodeId: 'NODE-2', blueprintTab: 'dataSpace'})
    await flushPromises()
    return ctx
  }
  function button(wrapper: Awaited<ReturnType<typeof setup>>['wrapper']) {
    const found = wrapper.findAll('button').find(candidate => candidate.text() === '维度来源设计')
    if (!found) throw new Error('维度来源设计按钮缺失')
    return found
  }

  it('disables the entry with a visible reason until the node has a saved data space', async () => {
    const {page, wrapper} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    expect(page.dimensionSource.canOpen.value).toBe(false)
    expect(page.dimensionSource.disabledReason.value).toBe('当前节点未绑定主数据空间，不能进行维度来源设计')
    expect(button(wrapper).attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('当前节点未绑定主数据空间')
    const {page: pending, view, state} = await bound()
    view.updateEditingValue('NODE-2', 'conid', 'SPACE-B')
    state.notifyExternalDataViewChanged()
    expect(pending.dimensionSource.disabledReason.value).toBe('数据空间绑定尚未保存回读，不能进行维度来源设计')
  })

  it('loads the deferred dimension scenario on open and lists the saved space models from the catalog', async () => {
    const f = await dimension()
    const {page, state, wrapper} = await bound()
    const runtime = state.blueprintPageRuntime.value
    expect(runtime.getDataSet(DIMENSION)).toBeUndefined()
    expect(button(wrapper).attributes('disabled')).toBeUndefined()
    await page.dimensionSource.openEditor()
    expect(page.dimensionSource.dialogError.value).toBe('')
    expect(runtime.getDataSet(DIMENSION)).toBe(f.dataSet)
    const models = runtime.resolveView(requireDataViewKey(page.dimensionSource.modelViewKey.value))
    expect(models?.rows.map(row => row['rowid'])).toEqual(['MODEL'])
    expect(models?.dataSet).toBe(runtime.getDataSet(CATALOG))
  })

  it('drops a late model result when the selected node changes', async () => {
    const f = await dimension()
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    fixtureState.dimension = async () => {await gate; return f.dataSet}
    const {page} = await bound()
    const pending = page.dimensionSource.openEditor()
    expect(page.dimensionSource.open.value).toBe(true)
    page.onNodeClick({rowid: 'NODE-1'})
    await flushPromises()
    expect(page.dimensionSource.open.value).toBe(false)
    release()
    await pending
    expect(page.dimensionSource.open.value).toBe(false)
    expect(page.dimensionSource.dialogError.value).toBe('')
    expect(page.dimensionSource.modelViewKey.value).toBeUndefined()
  })

  it('cancels a drafted binding without writing anything', async () => {
    const f = await dimension()
    const {page, state} = await bound()
    await page.dimensionSource.openEditor()
    await page.dimensionSource.selectModel({rowid: 'MODEL'})
    expect(page.dimensionSource.dialogError.value).toBe('')
    const binding = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.dimensionSource.bindingViewKey.value))!
    binding.updateEditingValue(page.dimensionSource.bindingId.value!, 'binding_code', 'draft')
    await page.dimensionSource.addMapping()
    page.dimensionSource.close()
    expect(page.dimensionSource.open.value).toBe(false)
    expect(binding.rows.filter(row => row['binding_code'] === 'draft')).toEqual([])
    expect(f.http.saves).toEqual([])
  })

  it('saves the binding and mappings once, fills names from the option views, and refuses protected changes once the ledger uses it', async () => {
    const f = await dimension()
    const {page, state} = await bound()
    await page.dimensionSource.openEditor()
    await page.dimensionSource.selectModel({rowid: 'MODEL'})
    const runtime = state.blueprintPageRuntime.value
    const binding = runtime.resolveView(requireDataViewKey(page.dimensionSource.bindingViewKey.value))!
    const id = page.dimensionSource.bindingId.value!
    for (const [key, value] of Object.entries({binding_code: 'expense-source', event_code: 'expense', status: '1'})) {
      binding.updateEditingValue(id, key, value)
    }
    await page.dimensionSource.addMapping()
    const mapping = runtime.resolveView(requireDataViewKey(page.dimensionSource.mappingViewKey.value))!
    const mappingId = mapping.rows.map(row => mapping.getPkKey(row)).at(-1)!
    mapping.updateEditingValue(mappingId, 'source_field_id', 'F-AMOUNT')
    mapping.updateEditingValue(mappingId, 'target_definition_id', 'D1')
    await vi.waitFor(() => expect(mapping.getEditingRow(mappingId)).toMatchObject({source_field_name: 'amount', target_definition_code: 'cost'}))
    await page.dimensionSource.save()
    expect(page.dimensionSource.dialogError.value).toBe('')
    expect(page.notice.value).toBe('维度来源绑定已保存并回读确认')
    expect(page.dimensionSource.open.value).toBe(true)
    expect(page.dimensionSource.eventEntryReason.value).toBe('')
    expect(page.dimensionSource.commitEntryReason.value).toBe('')
    expect(f.http.records['Bil_Dimension_Source_Binding']).toEqual([expect.objectContaining({id, source_application_id: TARGET,
      source_node_id: 'NODE-2', source_model_id: 'MODEL', binding_code: 'expense-source'})])
    expect(f.http.records['Bil_Dimension_Source_Mapping']).toEqual([expect.objectContaining({binding_id: id, source_field_id: 'F-AMOUNT',
      source_field_name: 'amount', target_definition_id: 'D1', target_definition_code: 'cost'})])

    fixtureState.ledgerRows.push({rowid: 'S1', source_binding_id: String(id), lingma_sys_is_delete: 0})
    const originalVersion = binding.getEditingRow(id)?.['binding_version']
    binding.updateEditingValue(id, 'binding_version', 2)
    const saves = f.http.saves.length
    await page.dimensionSource.save()
    expect(runtime.getDataSet(LEDGER)).toBeDefined()
    expect(page.dimensionSource.dialogError.value).toContain('已有正式维度结果使用此来源绑定')
    expect(f.http.saves).toHaveLength(saves)

    binding.updateEditingValue(id, 'binding_version', originalVersion)
    mapping.updateEditingValue(mappingId, 'mapping_kind', 'constant')
    mapping.updateEditingValue(mappingId, 'mapping_value', '固定成本')
    await page.dimensionSource.save()
    expect(page.dimensionSource.dialogError.value).toContain('也不能变更维度映射')
    expect(f.http.saves).toHaveLength(saves)
  })

  it.each(['already open', 'new instance', 'removed', 'changed period', 'expired at open'] as const)('checks newly selected definitions even before activation (%s)', async mode => {
    const f = await dimension()
    const definitions = f.http.records['Bil_Dimension_Definition']!
    definitions.push({...definitions[0], id: 'D-OTHER', version_no: 3})
    if (mode === 'expired at open') definitions[0]!['effective_to'] = '2000-01-01T00:00:00Z'
    if (mode === 'new instance') definitions[0]!['status'] = false
    const {page, state, wrapper} = await bound()
    const source = page.dimensionSource
    await source.openEditor()
    await source.selectModel({rowid: 'MODEL'})
    const runtime = state.blueprintPageRuntime.value
    const binding = runtime.resolveView(requireDataViewKey(source.bindingViewKey.value))!
    binding.updateEditingValue(source.bindingId.value!, 'binding_code', 'expense-source')
    binding.updateEditingValue(source.bindingId.value!, 'event_code', 'expense')
    await source.addMapping()
    const mapping = runtime.resolveView(requireDataViewKey(source.mappingViewKey.value))!
    const id = mapping.getPkKey(mapping.rows[0]!)!
    mapping.updateEditingValue(id, 'source_field_id', 'F-AMOUNT')
    mapping.updateEditingValue(id, 'target_definition_id', 'D1')
    await vi.waitFor(() => expect(mapping.getEditingRow(id)?.['target_definition_code']).toBe('cost'))
    if (mode === 'changed period') definitions[0]!['effective_from'] = '2020-01-01T00:00:00Z'
    if (mode === 'already open') definitions[0]!['status'] = false
    if (mode === 'removed') definitions.splice(0, 1)
    await source.save()
    expect(f.http.saves).toHaveLength(0)
    expect(source.dialogError.value).toMatch(/目标维度|target_definition_id/)
    expect(mapping.getEditingRow(id)?.['target_definition_id']).toBe('D1')
    if (mode === 'changed period') {
      await flushPromises()
      const refresh = [...wrapper.element.querySelectorAll('button'), ...document.querySelectorAll('button')]
        .find(candidate => candidate.textContent?.trim() === '刷新目标维度')
      if (!refresh) throw Error('缺少刷新目标维度入口')
      refresh.click()
      await vi.waitFor(() => expect(source.dialogNotice.value).toContain('原映射已保留'))
      expect(source.dialogError.value).toBe('')
      expect(f.http.saves).toHaveLength(0)
      expect(mapping.getEditingRow(id)).toMatchObject({target_definition_id: 'D1', source_field_id: 'F-AMOUNT'})
      await source.save()
      expect(source.dialogError.value).toBe('')
      expect(f.http.records['Bil_Dimension_Source_Mapping']).toEqual([expect.objectContaining({
        target_definition_id: 'D1', target_definition_code: 'cost',
      })])
      return
    }
    mapping.updateEditingValue(id, 'target_definition_id', 'D-OTHER')
    await flushPromises()
    await source.save()
    expect(source.dialogError.value).toBe('')
    expect(f.http.records['Bil_Dimension_Source_Mapping']).toEqual([expect.objectContaining({
      target_definition_id: 'D-OTHER', target_definition_code: 'cost',
    })])
  })

  it('来源集合读取失败时不提前开放事件和提交协议，重选后才接收绑定', async () => {
    const f = await dimension()
    f.http.records['Bil_Dimension_Source_Binding'] = [{id: 'B', source_application_id: TARGET, source_node_id: 'NODE-2',
      source_kind: 'data-model', binding_code: 'expense', source_model_id: 'MODEL', source_model_meta_name: 'Expense',
      source_contract_id: '', event_code: 'expense', binding_version: 1, payload_version: 1, status: 0, projection_role: 'business-result'}]
    const {page} = await bound()
    const source = page.dimensionSource
    await source.openEditor()
    let reads = 0
    f.http.beforeDefinitionRead = async name => {
      if (name === 'Bil_Dimension_Source_Collection' && ++reads === 2) throw Error('无法读取父集合')
    }
    await source.selectModel({rowid: 'MODEL'})
    expect(source.dialogError.value).toContain('无法读取父集合')
    expect(source.bindingId.value).toBeUndefined()
    expect(source.eventEntryReason.value).toContain('先保存并回读')
    expect(source.commitEntryReason.value).toContain('先保存并回读')
    await source.selectModel({rowid: 'MODEL'})
    expect(source.dialogError.value).toBe('')
    expect(source.bindingId.value).toBe('B')
    expect(source.eventEntryReason.value).toBe('')
    expect(source.commitEntryReason.value).toBe('')
    expect(f.http.saves).toHaveLength(0)
  })

  it('selects a registered platform event contract and forces its event code', async () => {
    await dimension()
    fixtureState.catalogModels = []
    const {page, state} = await bound()
    await page.dimensionSource.openEditor()
    expect(page.dimensionSource.candidateKind.value).toBe('platform-event')
    const contracts = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.dimensionSource.contractViewKey.value))!
    await page.dimensionSource.selectContract(contracts.rows[0]!)
    expect(page.dimensionSource.dialogError.value).toBe('')
    expect(page.dimensionSource.sourceKind.value).toBe('platform-event')
    const binding = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.dimensionSource.bindingViewKey.value))!
    expect(binding.getEditingRow(page.dimensionSource.bindingId.value!)).toMatchObject({source_kind: 'platform-event',
      event_code: 'enterprise.task.changed'})
    expect(page.dimensionSource.bindingSpecs.value.map(spec => spec.field)).not.toContain('account_field_id')
    expect(page.dimensionSource.bindingSpecs.value.find(spec => spec.field === 'event_code')?.readonly).toBe(true)
    page.dimensionSource.close()
  })

  it('来源字段映射确认后换目标，页面阻断事件和提交协议，核对原键后恢复', async () => {
    const f = await dimension()
    const table = 'Bil_Dimension_Source_Mapping'
    f.http.records['Bil_Dimension_Source_Binding'] = [{id: 'B', source_application_id: TARGET, source_node_id: 'NODE-2',
      source_kind: 'data-model', binding_code: 'expense', source_model_id: 'MODEL', source_model_meta_name: 'Expense',
      source_contract_id: '', event_code: 'expense', binding_version: 1, payload_version: 1, status: 1, projection_role: 'business-result'}]
    const original = {id: 'M', binding_id: 'B', source_field_id: 'F-AMOUNT', source_field_name: 'amount',
      target_definition_id: 'D1', target_definition_code: 'cost', mapping_kind: 'direct', sort_no: 1, version_no: 3, required_flag: false}
    f.http.records[table] = [{...original}]
    const {page, state} = await bound()
    const source = page.dimensionSource
    await source.openEditor()
    await source.selectModel({rowid: 'MODEL'})
    const binding = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(source.bindingViewKey.value))!
    binding.updateEditingValue('B', 'description', '核对目标')
    const parent = f.http.records['Bil_Dimension_Source_Binding']![0]!
    parent['binding_version'] = 4
    await source.save()
    expect(source.dialogError.value).toContain('绑定版本')
    expect(source.needsReadback.value).toBe(false)
    expect(f.http.saves).toEqual([])
    expect(binding.getEditingRow('B')?.['description']).toBe('核对目标')
    parent['binding_version'] = 1
    f.http.beforeSave = async () => {f.http.records[table]![0]!['target_definition_id'] = 'another'}
    await source.save()
    expect(source.dialogError.value).toContain('target_definition_id')
    expect(source.needsReadback.value).toBe(true)
    expect(source.eventEntryReason.value).toContain('先保存并回读')
    expect(source.commitEntryReason.value).toContain('先保存并回读')
    f.http.records[table] = [original]
    await source.save()
    expect(source.dialogError.value).toBe('')
    expect(source.eventEntryReason.value).toBe('')
    expect(source.commitEntryReason.value).toBe('')
    expect(f.http.saves).toHaveLength(1)
  })

  it('页面核原绑定拒绝不同版本的事件和改码的协议，恢复后可分别打开', async () => {
    const f = await dimension()
    const table = 'Bil_Dimension_Source_Binding'
    const row = {id: 'B', source_application_id: TARGET, source_node_id: 'NODE-2', source_kind: 'data-model',
      binding_code: 'expense', source_model_id: 'MODEL', source_model_meta_name: 'Expense', source_contract_id: '',
      event_code: 'expense', binding_version: 1, payload_version: 1, status: 0, projection_role: 'business-result'}
    f.http.records[table] = [{...row}]
    const {page} = await bound()
    const source = page.dimensionSource
    await source.openEditor()
    await source.selectModel({rowid: 'MODEL'})
    expect(source.eventEntryReason.value).toBe('')
    f.http.records[table] = [{...row, binding_version: 2}]
    await source.openEventEditor()
    expect(source.eventError.value).toContain('绑定版本')
    expect(source.eventId.value).toBeUndefined()
    source.closeEvent()
    f.http.records[table] = [{...row, event_code: 'other'}]
    await source.openCommitEditor()
    expect(source.commitError.value).toContain('事件编码')
    expect(source.commitDraftId.value).toBeUndefined()
    source.closeCommit()
    f.http.records[table] = [{...row}]
    await source.openEventEditor()
    expect(source.eventError.value).toBe('')
    expect(source.eventId.value).toBeDefined()
    source.closeEvent()
    await source.openCommitEditor()
    expect(source.commitError.value).toBe('')
    expect(source.commitDraftId.value).toBeDefined()
    source.closeCommit()
    expect(f.http.saves).toEqual([])
  })
})

describe('application function page navigation and delivery', () => {
  it('compares the submitted field value after editing moves into the original dirty row',async()=>{
    const hosts:DataRow[]=[{rowid:'H1',prowid:'NODE-1',title:'旧值'}]
    fixtureState.desktopReceipt={hostRows:hosts,desktopRows:[]}
    const {page,receiptSaves}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await vi.waitFor(()=>expect(page.navHost.view.value?.rows).toHaveLength(1))
    const view=page.navHost.view.value!
    await page.navHost.openEdit(view.rows[0]!)
    view.updateEditingValue('H1','title','正式新值')
    expect((await view.applyEditingRows(['H1'])).success).toBe(true)
    await page.navHost.save()
    expect(receiptSaves?.host).toHaveBeenCalledTimes(1)
    expect(hosts[0]?.['title']).toBe('正式新值')
    expect(page.navHost.dialogError.value).toBe('')
    expect(page.notice.value).toBe('修改导航宿主成功')
  })
  it.each(['unavailable','empty','replaced'])('重选处理方式遇到 %s 时保留原文档，恢复后只清空原类型',async mode=>{
    const original='{"type":"3","name":"old"}'
    fixtureState.desktopReceipt={hostRows:[{rowid:'H',prowid:'NODE-1',paramType:original}],desktopRows:[]}
    const {page,dictionaryRows,receiptSaves,beforeChoiceRead}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    const host=page.navHost
    await vi.waitFor(()=>expect(host.view.value?.rows).toHaveLength(1))
    const source=host.view.value!
    await host.openEdit(source.rows[0]!)
    const draft='{"type":"3","name":"draft"}', later='{"type":"3","name":"later"}'
    source.updateEditingValue('H','paramType',draft)
    if(mode!=='empty')dictionaryRows[0]!['typeid']='DataCatalogParamType'
    if(mode==='unavailable')beforeChoiceRead.mockImplementationOnce(()=>{throw Error('已撤权')})
    if(mode==='replaced')beforeChoiceRead.mockImplementationOnce(()=>source.updateEditingValue('H','paramType',later))
    await host.reselectParameter()
    expect(source.getEditingPatch('H')?.['paramType']).toBe(mode==='replaced'?later:draft)
    expect(host.dialogError.value).toContain(mode==='unavailable'?'已撤权':mode==='empty'?'没有可选':'已变化')
    dictionaryRows[0]!['typeid']='DataCatalogParamType'
    await host.reselectParameter()
    expect(host.dialogError.value).toBe('')
    expect(source.getEditingPatch('H')?.['paramType']).toBe(mode==='replaced'?'{"name":"later"}':'{"name":"draft"}')
    expect(receiptSaves!.host).not.toHaveBeenCalled()
  })
  it('reselects a replaced host parameter in place, then only rereads its confirmed reference',async()=>{
    const hosts:DataRow[]=[{rowid:'H1',prowid:'NODE-1',paramType:'{"type":"old","name":"p"}'}]
    fixtureState.desktopReceipt={hostRows:hosts,desktopRows:[]}
    const {page,receiptSaves,dictionaryRows}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    const host=page.navHost, save=receiptSaves!.host
    await vi.waitFor(()=>expect(host.view.value?.rows).toHaveLength(1))
    const view=host.view.value!, entry=dictionaryRows[0]!
    const options=page.treeContext.value!.runtime.getDataSet(LowcodeDictionary.editorScenarioId)!.getView('_Base_DictData','DataCatalogParamType')!
    entry['typeid']='DataCatalogParamType'
    await page.navigation.refreshOptions()
    await host.openEdit(view.rows[0]!)
    const draft='{"type":"3","name":"customer"}'
    view.updateEditingValue('H1','paramType',draft)
    expect((await view.applyEditingRows(['H1'])).success).toBe(true)
    entry['rowid']='D2'
    await host.save()
    expect(save).not.toHaveBeenCalled()
    expect(host.dialogError.value).toContain('原字典条目')
    expect(options.rows).toHaveLength(0)
    await host.reselectParameter()
    expect(options.rows[0]?.['rowid']).toBe('D2')
    expect(JSON.parse(String(view.getEditingPatch('H1')?.['paramType']))).toEqual({name:'customer'})
    view.updateEditingValue('H1','paramType',draft)
    const write=save.getMockImplementation()!
    save.mockImplementationOnce(async command=>{
      const result=await write(command)
      dictionaryRows.push({...entry,rowid:'conflict'})
      return result
    })
    await host.save()
    expect(host.readbackPending.value).toBe(true)
    expect(host.dialogError.value).toContain('保存已确认')
    expect(hosts[0]?.['paramType']).toBe(draft)
    dictionaryRows.pop()
    entry['rowid']='D3'
    await host.save()
    expect(host.readbackPending.value).toBe(false)
    expect(host.dialogError.value).toBe('')
    expect(page.notice.value).toContain('字典条目已变化')
    expect(save).toHaveBeenCalledTimes(1)
    expect(options.rows).toHaveLength(0)
    await host.openEdit(view.rows[0]!)
    expect(view.currentRow?.['paramType']).toBe(draft)
  })

  it('处理方式拒读仍能从原表单改属性名，刷新后只保存原文档一次',async()=>{
    const hosts:DataRow[]=[{rowid:'H',prowid:'NODE-1',paramType:'{"type":"hidden","name":"original","keep":"x"}'}]
    fixtureState.desktopReceipt={hostRows:hosts,desktopRows:[]}
    const {page,receiptSaves,dictionaryRows}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    const host=page.navHost
    await vi.waitFor(()=>expect(host.view.value?.rows).toHaveLength(1))
    const options=page.treeContext.value!.runtime.getDataSet(LowcodeDictionary.editorScenarioId)!.getView('_Base_DictData','DataCatalogParamType')!
    vi.spyOn(options,'requestRefresh').mockRejectedValueOnce(Error('拒绝读取处理方式'))
    await page.navigation.refreshOptions()
    await host.openEdit(host.view.value!.rows[0]!)
    const member=(key:string)=>document.querySelector<HTMLInputElement>(`[data-json-member="${key}"] input`)
    await vi.waitFor(()=>expect(member('type')?.value).toBe('hidden'))
    expect(member('type')?.disabled).toBe(true)
    const name=member('name')!
    expect(name.value).toBe('original')
    expect(name.disabled).toBe(false)
    name.value='renamed'
    name.dispatchEvent(new Event('input',{bubbles:true}))
    await flushPromises()
    dictionaryRows[0]!['typeid']='DataCatalogParamType'
    await page.navigation.refreshOptions()
    await flushPromises()
    expect(member('name')?.value).toBe('renamed')
    name.dispatchEvent(new Event('change',{bubbles:true}))
    await flushPromises()
    await host.save()
    expect(receiptSaves!.host).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(hosts[0]?.['paramType']))).toEqual({type:'hidden',name:'renamed',keep:'x'})
  })

  it('keeps a historical type on a name-only edit and rejects a new non-string or malformed parameter',async()=>{
    const hosts:DataRow[]=[{rowid:'H1',prowid:'NODE-1',paramType:'{"type":"hidden","name":"a"}'}]
    fixtureState.desktopReceipt={hostRows:hosts,desktopRows:[]}
    const {page,receiptSaves}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    const host=page.navHost
    await vi.waitFor(()=>expect(host.view.value?.rows).toHaveLength(1))
    const view=host.view.value!
    await host.openEdit(view.rows[0]!)
    for(const invalid of ['[','{"type":3}','{"name":3}']){
      view.updateEditingValue('H1','paramType',invalid)
      await host.save()
      expect(host.dialogError.value).toContain('参数处理方式')
      expect(receiptSaves?.host).not.toHaveBeenCalled()
    }
    const history='{"type":"hidden","name":"b"}'
    view.updateEditingValue('H1','paramType',history)
    await host.save()
    expect(hosts[0]?.['paramType']).toBe(history)
    expect(receiptSaves?.host).toHaveBeenCalledTimes(1)
  })

  it('桌面分类本次失败时旧查询即使有数据也不能重选，恢复后可继续原新增行',async()=>{
    fixtureState.desktopReceipt={hostRows:[],desktopRows:[]}
    const {page,wrapper,receiptSaves,dictionaryRows}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    const {desktop,navigation}=page
    await vi.waitFor(()=>expect(desktop.view.value).toBeDefined())
    const options=page.treeContext.value!.runtime.getDataSet(LowcodeDictionary.editorScenarioId)!.getView('_Base_DictData','Dict_Desktop_AppType')!
    dictionaryRows.push({rowid:'A',typeid:'Dict_Desktop_AppType',val:'3',txt:'报表'})
    await navigation.refreshOptions()
    await desktop.toggle()
    const target=desktop.view.value!
    target.updateEditingValue('NODE-1','AppType','3')
    const selectable=()=>wrapper.findAllComponents({name:'FieldSelect'}).some(field=>field.props('dataField')==='AppType')
    await vi.waitFor(()=>expect(selectable()).toBe(true))
    vi.spyOn(options,'requestRefresh').mockRejectedValueOnce(Error('已撤权'))
    await navigation.refreshOptions()
    await flushPromises()
    expect(options.rows).toHaveLength(0)
    expect(selectable()).toBe(false)
    expect(navigation.canChoose(navigation.openModeOptionsKey)).toBe(true)
    expect(target.getEditingPatch('NODE-1')?.['AppType']).toBe('3')
    await navigation.refreshOptions()
    await vi.waitFor(()=>expect(selectable()).toBe(true))
    await desktop.saveCreate()
    expect(receiptSaves?.desktop).toHaveBeenCalledTimes(1)
  })

  it.each(['navigation','desktop'])('rejects a replaced %s option and reports loss after the confirmed write', async mode=>{
    fixtureState.desktopReceipt={hostRows:[],desktopRows:[]}
    const {page,view,save,receiptSaves,dictionaryRows}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await vi.waitFor(()=>expect(page.desktop.view.value).toBeDefined())
    const desktop=mode==='desktop'
    const name=desktop?'Dict_Desktop_AppType':'NavigationType'
    const options=page.treeContext.value!.runtime.getDataSet(LowcodeDictionary.editorScenarioId)!.getView('_Base_DictData',name)!
    const entry=dictionaryRows[0]!
    entry['typeid']=name
    await page.navigation.refreshOptions()
    if(desktop)await page.desktop.toggle()
    const target=desktop?page.desktop.view.value!:view
    target.updateEditingValue('NODE-1',desktop?'AppType':'NavigationType','3')
    entry['rowid']='D2'
    if(desktop)await page.desktop.saveCreate()
    else await page.saveBlueprintChanges()
    expect(desktop?page.desktop.dialogError.value:page.error.value).toContain('原字典条目')
    expect(options.rows).toHaveLength(0)
    expect(receiptSaves?.desktop).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
    entry['rowid']='D1'
    expect(target.getEditingPatch('NODE-1')?.[desktop?'AppType':'NavigationType']).toBe('3')
    await page.navigation.refreshOptions()
    const send=desktop?receiptSaves!.desktop:save
    const write=send.getMockImplementation()!
    send.mockImplementationOnce(async command=>{
      const reply=await write(command)
      dictionaryRows.length=0
      return reply
    })
    if(desktop)await page.desktop.saveCreate()
    else expect(await page.saveBlueprintChanges()).toBe(true)
    if(desktop)expect(page.desktop.dialogError.value).toBe('')
    expect(desktop?page.notice.value:page.error.value).toContain('原字典值已不可见')
    expect(send).toHaveBeenCalledTimes(1)
  })
  it('can reopen the original desktop receipt after returning to its node',async()=>{
    const rows:DataRow[]=[]
    fixtureState.desktopReceipt={hostRows:[],desktopRows:rows,loseDesktop:true}
    const {page,router,path}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await vi.waitFor(()=>expect(page.desktop.view.value).toBeDefined())
    const target=page.desktop.view.value!
    await page.desktop.toggle()
    await page.desktop.saveCreate()
    expect(target.hasUnconfirmedSave).toBe(true)
    expect(rows).toHaveLength(1)
    const ordinary=vi.spyOn(target.dataSet!,'saveChanges')
    try{
      await router.push({path,query:{...router.currentRoute.value.query,nodeId:'NODE-2'}})
      await vi.waitFor(()=>expect(page.selectedNodeId.value).toBe('NODE-2'))
      expect(target.queryContext['nodeId']).toBe('NODE-1')
      await router.push({path,query:{...router.currentRoute.value.query,nodeId:'NODE-1'}})
      await vi.waitFor(()=>expect(page.desktop.dialogOpen.value).toBe(true))
      await page.desktop.saveCreate()
      expect(ordinary).not.toHaveBeenCalled()
      expect(page.desktop.dialogError.value).toBe('')
      expect(page.notice.value).toBe('桌面显示保存成功')
      expect(rows).toHaveLength(1)
    }finally{ordinary.mockRestore()}
  })
  it('uses the confirmed navigation host key when the service assigns another key',async()=>{
    const hosts:DataRow[]=[{rowid:'OLDER',prowid:'NODE-1'}]
    fixtureState.desktopReceipt={hostRows:hosts,desktopRows:[],remapHost:true}
    const {page,receiptSaves,dictionaryRows}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await vi.waitFor(()=>expect(page.navHost.view.value?.rows).toHaveLength(1))
    dictionaryRows[0]!['typeid']='DataCatalogParamType'
    await page.navigation.refreshOptions()
    await page.navHost.openCreate()
    const id=page.navHost.editingId.value!
    page.navHost.view.value!.updateEditingValue(id,'paramType','{"type":"3","name":"x"}')
    const save=page.navHost.save()
    page.navHost.view.value!.updateEditingValue(id,'paramType','{"type":"3","name":"y"}')
    await save
    expect(page.navHost.dialogError.value).toContain('变化')
    expect(receiptSaves?.host).not.toHaveBeenCalled()
    expect(page.navHost.editingId.value).toMatch(/^NEW-/)
    await page.navHost.save()
    expect(receiptSaves?.host).toHaveBeenCalledTimes(1)
    expect(hosts.map(row=>row['rowid'])).toEqual(['OLDER','FORMAL-HOST'])
    expect(hosts[1]?.['paramType']).toBe('{"type":"3","name":"y"}')
    expect(page.navHost.dialogError.value).toBe('')
    expect(page.notice.value).toBe('新增导航宿主成功')
  })
  it('does not feed a late desktop readback into a reselected instance of the same node',async()=>{
    fixtureState.desktopReceipt={hostRows:[],desktopRows:[]}
    const {page,receiptSaves,router,path}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await vi.waitFor(()=>expect(page.desktop.view.value).toBeDefined())
    const target=page.desktop.view.value!
    const refresh=target.requestRefresh.bind(target)
    let release!:()=>void
    const held=new Promise<void>(resolve=>{release=resolve})
    const read=vi.spyOn(target,'requestRefresh').mockImplementationOnce(async options=>{
      const outcome=await refresh(options)
      await held
      return outcome
    })
    await page.desktop.toggle()
    const save=page.desktop.saveCreate()
    try{
      await vi.waitFor(()=>expect(read).toHaveBeenCalledTimes(1))
      await router.push({path,query:{...router.currentRoute.value.query,nodeId:'NODE-2'}})
      await vi.waitFor(()=>expect(page.selectedNodeId.value).toBe('NODE-2'))
      await router.push({path,query:{...router.currentRoute.value.query,nodeId:'NODE-1'}})
      await vi.waitFor(()=>expect(page.selectedNodeId.value).toBe('NODE-1'))
    }finally{release();await save;read.mockRestore()}
    expect(page.notice.value).not.toContain('桌面显示保存成功')
    expect(page.desktop.readbackPending.value).toBe(true)
    expect(page.desktop.dialogOpen.value).toBe(true)
    await page.desktop.saveCreate()
    expect(page.notice.value).toBe('桌面显示保存成功')
    expect(receiptSaves?.desktop).toHaveBeenCalledTimes(1)
  })
  it('does not announce a saved navigation host after an unchanged form',async()=>{
    fixtureState.desktopReceipt={hostRows:[{rowid:'H1',prowid:'NODE-1'}],desktopRows:[]}
    const {page,receiptSaves}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await vi.waitFor(()=>expect(page.navHost.view.value?.rows).toHaveLength(1))
    await page.navHost.openEdit(page.navHost.view.value!.rows[0]!)
    await page.navHost.save()
    expect(receiptSaves?.host).not.toHaveBeenCalled()
    expect(page.notice.value).toContain('未提交')
  })
  it.each(['create','delete'] as const)('reports desktop %s as confirmed but readback not established',async operation=>{
    const persisted:DataRow[]=operation==='delete'?[{rowid:'NODE-1'}]:[]
    let alleged=structuredClone(persisted)
    fixtureState.desktopReceipt={hostRows:[],desktopRows:persisted,readDesktop:()=>alleged}
    const {page,receiptSaves}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await vi.waitFor(()=>expect(page.desktop.view.value).toBeDefined())
    await page.desktop.toggle()
    if(operation==='create')await page.desktop.saveCreate()
    else await page.desktop.confirmRemove()
    expect(receiptSaves?.desktop).toHaveBeenCalledTimes(1)
    expect(persisted).toHaveLength(operation==='create'?1:0)
    expect(page.desktop.dialogError.value).toContain('已确认')
    expect(page.desktop.dialogError.value).toContain('回读')
    expect(page.notice.value).not.toContain('成功')
    if(operation==='create')page.desktop.cancelCreate()
    else page.desktop.cancelRemove()
    expect(page.desktop.readbackPending.value).toBe(true)
    await page.desktop.toggle()
    alleged=structuredClone(persisted)
    if(operation==='create')await page.desktop.saveCreate()
    else await page.desktop.confirmRemove()
    expect(receiptSaves?.desktop).toHaveBeenCalledTimes(1)
    expect(page.desktop.dialogError.value).toBe('')
    expect(page.notice.value).toContain('成功')
  })

  it('opens the navAttr deep link, loads navigation dictionaries and shows why desktop and host are unavailable', async () => {
    const readModel = vi.spyOn(lowcodeApi.dataSpace.design, 'readModel').mockRejectedValue(new Error('模型不存在'))
    const readSpace = vi.spyOn(lowcodeApi.dataSpace.design, 'readSpaceDefinition')
      .mockImplementation(async ({dataSpaceId}) => ({dataSpaceId, name: 'Blueprint', raw: {}}))
    const {page, state} = await setup({nodeId: 'NODE-1', blueprintTab: 'navAttr'})
    await flushPromises()
    expect(page.activeTab.value).toBe('navAttr')
    expect(state.loadNavigationDictionaryOptions).toHaveBeenCalled()
    expect(page.desktop.unavailable.value).toContain('蓝图运行时缺少桌面视图')
    expect(page.navHost.error.value).toContain('导航宿主不可用')
    readModel.mockRestore()
    readSpace.mockRestore()
  })

  it('一项字典拒读只展示可读原值，其他选项可用，刷新成功后原处恢复',async()=>{
    fixtureState.patchRows=rows=>Object.assign(rows[0]!,{conType:'Navitem',NavigationType:'3',HorizontalAlignment:'historical'})
    const {page,wrapper,view,dictionaryRows,save}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    const navigation=page.navigation
    const mode=navigation.openModeOptionsKey, alignment=navigation.alignmentOptionsKey
    const options=page.treeContext.value!.runtime.resolveView(mode)!
    expect(navigation.canChoose(mode)).toBe(true)
    expect(navigation.canChoose(alignment)).toBe(false)
    expect(navigation.issue(alignment)).toContain('没有可选')
    dictionaryRows.push({rowid:'A',typeid:'Navigationposition',val:'1',txt:'居中'})
    vi.spyOn(options,'requestRefresh').mockRejectedValueOnce(Error('读取被拒绝'))
    await navigation.refreshOptions()
    await flushPromises()
    expect(options.rows).toHaveLength(0)
    expect(navigation.canChoose(mode)).toBe(false)
    expect(navigation.issue(mode)).toContain('读取被拒绝')
    expect(navigation.canChoose(alignment)).toBe(true)
    const fields=()=>wrapper.findAllComponents({name:'FieldSelect'}).map(field=>field.props('dataField'))
    expect(fields()).toContain('HorizontalAlignment')
    expect(fields()).not.toContain('NavigationType')
    const original=wrapper.findAllComponents({name:'FieldText'}).find(field=>field.props('dataField')==='NavigationType')
    expect(original?.props('readonly')).toBe(true)
    expect(view.currentRow?.['NavigationType']).toBe('3')
    view.updateEditingValue('NODE-1','HorizontalAlignment','1')
    expect(await page.saveBlueprintChanges()).toBe(true)
    expect(save).toHaveBeenCalledTimes(1)
    await navigation.refreshOptions()
    await flushPromises()
    expect(navigation.canChoose(mode)).toBe(true)
    expect(fields()).toContain('NavigationType')
    expect(view.currentRow?.['NavigationType']).toBe('3')
  })

  it('drops the previous choices while a re-opened navigation tab reads again and recovers after denial',async()=>{
    const {page,state,wrapper}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await flushPromises()
    expect(page.navigation.canChoose(page.navigation.openModeOptionsKey)).toBe(true)
    page.selectTab('basic')
    await flushPromises()
    expect(page.navigation.canChoose(page.navigation.openModeOptionsKey)).toBe(false)
    state.loadNavigationDictionaryOptions.mockRejectedValueOnce(new Error('字典已不可读'))
    page.selectTab('navAttr')
    await flushPromises()
    expect(page.navigation.canChoose(page.navigation.openModeOptionsKey)).toBe(false)
    expect(page.navigation.dictionaryError.value).toContain('字典已不可读')
    const retry=wrapper.findAll('button').find(button=>button.text().includes('刷新字典选项'))
    if(!retry)throw Error('缺少刷新字典入口')
    await retry.trigger('click')
    await flushPromises()
    expect(page.navigation.canChoose(page.navigation.openModeOptionsKey)).toBe(true)
    expect(page.navigation.dictionaryError.value).toBe('')
  })

  it('verifies application Vue resources by path and rejects public pages in the saved subtree', async () => {
    const delivered = `vue:${getVuePageOptions().find(option => option.path.endsWith('/application-function-page'))!.path}`
    fixtureState.patchRows = rows => {
      Object.assign(rows[0]!, {NavigationUrl: 'vue:/features/organization/organization-structure/ui/organization-structure-page'})
      Object.assign(rows[1]!, {conType: 'Navitem', IsShowAtNav: '1', NavigationUrl: `${delivered}?mode=edit#panel`})
      Object.assign(rows[2]!, {conType: 'Navitem', IsShowAtNav: '1', NavigationUrl: 'vue:/login'})
      Object.assign(rows[3]!, {conType: 'Navitem', IsShowAtNav: '1', NavigationUrl: 'vue:/not-delivered'})
    }
    const {page, owner} = await setup({nodeId: 'NODE-1', blueprintTab: 'navAttr'})
    expect(owner.dirty).toBe(false)
    await page.verifyCurrentNode()
    expect(page.verifyError.value).toBe('')
    expect(page.verifyResult.value?.visitedNodeIds).toEqual(['NODE-1', 'NODE-2', 'NODE-3', 'NODE-4'])
    expect(page.verifyResult.value?.issues.map(issue => [issue.nodeId, issue.code])).toEqual([['NODE-3', 'TARGET_NOT_IN_DELIVERY'], ['NODE-4', 'TARGET_NOT_IN_DELIVERY']])
    page.selectTab('basic')
    await flushPromises()
    expect(page.verifyResult.value).toBeUndefined()
  })

  it.each(['valid', 'other-project', 'other-space', 'missing-space', 'duplicate', 'incomplete-version', 'legacy', 'shared-version'] as const)(
    'checks the exact config page delivery in the current application (%s)', async variant => {
      fixtureState.patchRows = rows => {
        Object.assign(rows[1]!, {conType: 'Navitem', IsShowAtNav: '1', NavigationUrl: 'cfg:orders', conid: 'SPACE',
          VersionId: variant === 'incomplete-version' ? 'r=1;s=1' : variant === 'legacy' ? 'r=1;s=1;t=1' : variant === 'shared-version' ? '1' : 'r=1;s=1;t=1;m=2'})
      }
      const {page} = await setup({nodeId: 'NODE-2', blueprintTab: 'navAttr'})
      const item: RuntimeNavigationItem = {id: 'NODE-2', title: '订单', itemKind: 'page', path: '/__page/NODE-2?scenarioId=SPACE',
        tool: {projectId: TARGET, pageId: 'orders'},
        ...(variant === 'missing-space' ? {} : {blueprintScenarioId: variant === 'other-space' ? 'OTHER' : 'SPACE'})}
      vi.mocked(getNavTree).mockReturnValueOnce({projectId: variant === 'other-project' ? 'OTHER' : TARGET, title: '应用',
        childPlacement: 'header', items: variant === 'duplicate' ? [{...item, path: '/other'}, item] : [item]})
      await page.verifyCurrentNode()
      expect(page.verifyError.value).toBe('')
      expect(page.verifyResult.value?.issues.map(issue => issue.code)).toEqual(variant === 'valid' ? [] : ['TARGET_NOT_IN_DELIVERY'])
    },
  )

  it('blocks verification while navigation changes are pending', async () => {
    const {page, view, state} = await setup({nodeId: 'NODE-1', blueprintTab: 'navAttr'})
    view.updateEditingValue('NODE-1', 'NavigationUrl', 'vue:/draft')
    state.notifyExternalDataViewChanged()
    expect(page.verifyBlockedReason.value).toContain('请先保存当前导航地址')
    await page.verifyCurrentNode()
    expect(page.verifyResult.value).toBeUndefined()
  })

  it('reports the export receipt without claiming the document was generated', async () => {
    const submit = vi.spyOn(BlueprintDocument, 'submitBlueprintDocument')
      .mockResolvedValue({projectId: TARGET, kind: 'requirements-specification', status: 'submitted', coverage: 'legacy-menu-scope',
        message: '任务提交请求已确认；文档生成状态未知'})
    const {page} = await setup({nodeId: 'NODE-1'})
    await page.exportRequirements()
    expect(submit).toHaveBeenCalledWith(TARGET, 'requirements-specification')
    expect(page.notice.value).toBe('需求说明书请求已收到提交回执；文件生成状态未知。')
    submit.mockRejectedValueOnce(new Error('socket reset'))
    await page.exportRequirements()
    expect(page.error.value).toBe('导出需求说明书失败：socket reset')
    submit.mockRestore()
  })

  it.each(['static','additional','borrowed','changed-input','changed-extra'] as const)(
    'checks a saved tool without a main scenario (%s)', async variant => {
      const additional = variant !== 'static' && variant !== 'borrowed'
      const query = (id:string, enabled:boolean) => new URLSearchParams({
        additionalScenarioIds:id,scenarioInputs:JSON.stringify({[id]:{enabled,limit:0}}),
      }).toString()
      const target = additional ? `cfg:orders?${query('EXTRA',false)}` : 'cfg:orders'
      fixtureState.patchRows = rows => {
        Object.assign(rows[1]!, {conType:'Navitem',IsShowAtNav:'1',NavigationUrl:target,
          conid:additional ? '' : null,VersionId:'r=1;s=2;t=3;m=4'})
      }
      const {page} = await setup({nodeId:'NODE-2',blueprintTab:'navAttr'})
      const params = query(variant === 'changed-extra' ? 'OTHER' : 'EXTRA',variant === 'changed-input')
      const item:RuntimeNavigationItem = {id:'NODE-2',title:'工单',itemKind:'page',tool:{projectId:TARGET,pageId:'orders'},
        path:additional ? `/__page/NODE-2?${params}` : '/__page/NODE-2',
        ...(variant === 'borrowed' ? {blueprintScenarioId:'OTHER'} : {})}
      vi.mocked(getNavTree).mockReturnValueOnce({projectId:TARGET,title:'应用',childPlacement:'header',items:[item]})
      await page.verifyCurrentNode()
      expect(page.verifyError.value).toBe('')
      const valid = variant === 'static' || variant === 'additional'
      if (!valid) {
        const message = page.verifyResult.value?.issues[0]?.message
        expect(message).toContain('发布清单指针')
        expect(message).not.toContain('scenarioInputs')
      }
      expect(page.verifyResult.value?.issues.map(issue => issue.code)).toEqual(valid ? [] : ['TARGET_NOT_IN_DELIVERY'])
    },
  )

  it.each(['navigation','staged','desktop','host'])('选值后刷新不能自动改用同值的新条目，明确清空后可重选 %s',async mode=>{
    fixtureState.desktopReceipt={hostRows:[{rowid:'H',prowid:'NODE-1',paramType:'{}'}],desktopRows:[]}
    const {page,view,save,receiptSaves,dictionaryRows}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    const {desktop,navHost:host}=page
    await vi.waitFor(()=>expect(host.view.value?.rows).toHaveLength(1))
    const type=mode==='desktop'?'Dict_Desktop_AppType':mode==='host'?'DataCatalogParamType':'NavigationType'
    dictionaryRows[0]!['typeid']=type
    await page.navigation.refreshOptions()
    if(mode==='desktop')await desktop.toggle()
    if(mode==='host')await host.openEdit(host.view.value!.rows[0]!)
    const id=mode==='host'?'H':'NODE-1'
    const target=mode==='desktop'?desktop.view.value!:mode==='host'?host.view.value!:view
    const field=mode==='desktop'?'AppType':mode==='host'?'paramType':'NavigationType'
    const send=mode==='desktop'?receiptSaves!.desktop:mode==='host'?receiptSaves!.host:save
    const commit=()=>mode==='desktop'?desktop.saveCreate():mode==='host'?host.save():page.saveBlueprintChanges()
    const select=()=>target.updateEditingValue(id,field,mode==='host'?'{"type":"3","name":"first"}':'3')
    select()
    if(mode==='staged')expect((await target.applyEditingRows([id])).success).toBe(true)
    dictionaryRows[0]!['rowid']='D2'
    await page.navigation.refreshOptions()
    if(mode==='host')target.updateEditingValue(id,field,'{"type":"3","name":"renamed"}')
    await commit()
    expect(send).not.toHaveBeenCalled()
    expect(mode==='desktop'?desktop.dialogError.value:mode==='host'?host.dialogError.value:page.error.value).toContain('重新选择')
    if(mode==='host')await host.reselectParameter()
    else target.updateEditingValue(id,field,'')
    select()
    await commit()
    expect(send).toHaveBeenCalledTimes(1)
  })

  it.each(['lost','accepted','staged'])('导航只读恢复沿原提交核字典，确认后不再写入 %s',async mode=>{
    fixtureState.loseNavigationReply=mode==='lost'
    const {page,view,save,dictionaryRows,owner}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await page.navigation.refreshOptions()
    view.updateEditingValue('NODE-1','NavigationType','3')
    if(mode==='staged')expect((await view.applyEditingRows(['NODE-1'])).success).toBe(true)
    const write=save.getMockImplementation()!
    save.mockImplementationOnce(async command=>{
      const result=await write(command)
      dictionaryRows.push({...dictionaryRows[0],rowid:'D2'})
      return result
    })
    expect(await page.saveBlueprintChanges()).toBe(false)
    expect(save).toHaveBeenCalledTimes(1)
    expect(owner.hasPendingBlueprintCommand).toBe(true)
    if(mode!=='lost'){
      expect(page.error.value).toContain('保存已确认')
      dictionaryRows.pop()
    }
    dictionaryRows[0]!['rowid']='D3'
    await page.navigation.refreshOptions()
    expect(await page.saveBlueprintChanges()).toBe(true)
    expect(page.error.value).toContain('原字典条目已变化')
    expect(owner.hasPendingBlueprintCommand).toBe(false)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('原字典核验期间改动其他字段，不把新草稿提交到上一次操作',async()=>{
    const {page,view,save,beforeChoiceRead}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await page.navigation.refreshOptions()
    view.updateEditingValue('NODE-1','NavigationType','3')
    beforeChoiceRead.mockImplementationOnce(()=>view.updateEditingValue('NODE-1','FunName','核验中的新标题'))
    expect(await page.saveBlueprintChanges()).toBe(false)
    expect(page.error.value).toContain('草稿已变化')
    expect(save).not.toHaveBeenCalled()
    expect(view.getEditingPatch('NODE-1')).toMatchObject({FunName:'核验中的新标题',NavigationType:'3'})
  })

  it.each(['定义删除','定义拒读','条目拒读','同值换键','来源有效','刷新后迟回'])('导航保存期间改备注并遇到%s，保留草稿和独立来源，不再展示失效的原次选项',async mode=>{
    const {page,view,save,dictionaryRows,dictionaryTypes,beforeChoiceRead,beforeDefinitionRead}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    const navigation=page.navigation, key=navigation.openModeOptionsKey
    dictionaryRows.push({rowid:'A',typeid:'Navigationposition',val:'1',txt:'居中'})
    await navigation.refreshOptions()
    const original=page.treeContext.value!.runtime.resolveView(key)!
    expect(navigation.canChoose(key)).toBe(true)
    view.updateEditingValue('NODE-1','NavigationType','3')
    const edit=()=>view.updateEditingValue('NODE-1','memo','新备注')
    if(mode.startsWith('定义')||mode==='刷新后迟回'){
      beforeDefinitionRead.mockImplementationOnce(async()=>{
        edit()
        if(mode==='定义删除'){dictionaryTypes[0]!['lingma_sys_is_delete']=1;return}
        if(mode==='刷新后迟回'){
          dictionaryRows[0]!['rowid']='fresh'
          await navigation.refreshOptions()
        }
        throw Error('定义读取被拒绝')
      })
    }else beforeChoiceRead.mockImplementationOnce(()=>{
      edit()
      if(mode==='条目拒读')throw Error('条目读取被拒绝')
      if(mode==='同值换键')dictionaryRows[0]!['rowid']='replacement'
    })
    expect(await page.saveBlueprintChanges()).toBe(false)
    expect(save).not.toHaveBeenCalled()
    expect(view.getEditingPatch('NODE-1')).toMatchObject({memo:'新备注',NavigationType:'3'})
    expect(navigation.canChoose(navigation.alignmentOptionsKey)).toBe(true)
    const available=mode==='来源有效'||mode==='刷新后迟回'
    expect(navigation.canChoose(key)).toBe(available)
    if(available)expect(original.rows[0]?.['rowid']).toBe(mode==='来源有效'?'D1':'fresh')
    else expect(original.rows).toHaveLength(0)
  })

  it.each(['撤回','拒读','定义撤回','定义删除'])('保存前%s原候选，已开页与新实例均不能新选，独立来源和业务修改仍可用',async mode=>{
    fixtureState.patchRows=rows=>Object.assign(rows[0]!,{conType:'Navitem'})
    const {page,view,save,dictionaryRows,dictionaryTypes,beforeChoiceRead,wrapper}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    const navigation=page.navigation
    const key=navigation.openModeOptionsKey
    const original=page.treeContext.value!.runtime.resolveView(key)!
    dictionaryRows.push({rowid:'A',typeid:'Navigationposition',val:'1',txt:'居中'})
    await navigation.refreshOptions()
    view.updateEditingValue('NODE-1','NavigationType','3')
    view.updateEditingValue('NODE-1','FunName','业务修改')
    if(mode==='拒读')beforeChoiceRead.mockImplementationOnce(()=>{throw Error('选项读取被拒绝')})
    else if(mode==='定义撤回')dictionaryTypes.shift()
    else if(mode==='定义删除')dictionaryTypes[0]!['lingma_sys_is_delete']=1
    else dictionaryRows.shift()
    expect(await page.saveBlueprintChanges()).toBe(false)
    expect(save).not.toHaveBeenCalled()
    expect(original.rows).toHaveLength(0)
    expect(navigation.canChoose(key)).toBe(false)
    expect(navigation.issue(key)).toContain('刷新')
    expect(navigation.canChoose(navigation.alignmentOptionsKey)).toBe(true)
    await flushPromises()
    const fields=()=>wrapper.findAllComponents({name:'FieldSelect'}).map(field=>field.props('dataField'))
    expect(fields()).not.toContain('NavigationType')
    expect(fields()).toContain('HorizontalAlignment')
    expect(view.getEditingPatch('NODE-1')).toMatchObject({NavigationType:'3',FunName:'业务修改'})
    const reopened=await setup({nodeId:'NODE-1',blueprintTab:'basic'})
    reopened.dictionaryTypes.splice(0,reopened.dictionaryTypes.length,...structuredClone(dictionaryTypes))
    reopened.dictionaryRows.splice(0,reopened.dictionaryRows.length,...structuredClone(dictionaryRows))
    const fresh=reopened.page.treeContext.value!.runtime.resolveView(key)!
    expect(fresh).not.toBe(original)
    if(mode==='拒读')vi.spyOn(fresh,'requestRefresh').mockRejectedValueOnce(Error('本次读取被拒绝'))
    reopened.page.selectTab('navAttr')
    await vi.waitFor(()=>expect(reopened.page.navigation.canChoose(navigation.alignmentOptionsKey)).toBe(true))
    expect(reopened.page.navigation.canChoose(key)).toBe(false)
    expect(reopened.page.navigation.issue(key)).toContain(mode==='拒读'?'被拒绝':mode==='撤回'?'没有可选':'字典定义')
    expect(reopened.save).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it('数值型字典追加等价编码时撤下冲突来源，重新读取后仍按原键保存',async()=>{
    const {page,view,save,dictionaryRows,dictionaryTypes}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    dictionaryTypes[0]!['dictionaryType']='1'
    dictionaryRows.push({rowid:'A',typeid:'Navigationposition',val:'1',txt:'居中'})
    const nav=page.navigation
    await nav.refreshOptions()
    view.updateEditingValue('NODE-1','NavigationType','3')
    dictionaryRows.push({rowid:'other',typeid:'NavigationType',val:'03',txt:'另一个窗口'})
    expect(await page.saveBlueprintChanges()).toBe(false)
    expect(save).not.toHaveBeenCalled()
    expect(nav.canChoose(nav.openModeOptionsKey)).toBe(false)
    await nav.refreshOptions()
    expect(nav.issue(nav.openModeOptionsKey)).toContain('编码重复')
    expect(nav.canChoose(nav.alignmentOptionsKey)).toBe(true)
    expect(view.getEditingPatch('NODE-1')).toMatchObject({NavigationType:'3'})
    dictionaryRows.pop()
    await nav.refreshOptions()
    expect(await page.saveBlueprintChanges()).toBe(true)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('定义改挂后不能沿用旧选择，新选提交后定义撤回仅提示原字段，不重发',async()=>{
    const {page,view,save,dictionaryTypes}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await page.navigation.refreshOptions()
    view.updateEditingValue('NODE-1','NavigationType','3')
    dictionaryTypes[0]!['AppId']='NEW-OWNER'
    await page.navigation.refreshOptions()
    expect(await page.saveBlueprintChanges()).toBe(false)
    expect(save).not.toHaveBeenCalled()
    expect(page.error.value).toContain('定义')
    view.updateEditingValue('NODE-1','NavigationType','')
    view.updateEditingValue('NODE-1','NavigationType','3')
    const write=save.getMockImplementation()!
    save.mockImplementationOnce(async command=>{
      const result=await write(command)
      dictionaryTypes.shift()
      return result
    })
    expect(await page.saveBlueprintChanges()).toBe(true)
    expect(save).toHaveBeenCalledTimes(1)
    expect(page.error.value).toContain('跳转方式')
    expect(page.error.value).toContain('字典定义')
    expect(page.error.value).not.toMatch(/NEW-OWNER|当前窗体/)
    expect(page.navigation.canChoose(page.navigation.openModeOptionsKey)).toBe(false)
  })

  it.each(['编辑','暂存','叠加'])('撤回失效选值只恢复原跳转方式，其他修改可独立提交 %s',async mode=>{
    fixtureState.patchRows=rows=>Object.assign(rows[0]!,{conType:'Navitem',NavigationType:'1'})
    const {page,view,save,dictionaryRows,wrapper}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await page.navigation.refreshOptions()
    expect(page.navigation.canChoose(page.navigation.openModeOptionsKey),page.error.value).toBe(true)
    view.updateEditingValue('NODE-1','NavigationType','3')
    if(mode!=='编辑')expect((await view.applyEditingRows(['NODE-1'])).success).toBe(true)
    if(mode==='叠加')view.updateEditingValue('NODE-1','NavigationType','4')
    view.updateEditingValue('NODE-1','FunName','其他编辑')
    page.selectTab('basic')
    await flushPromises()
    dictionaryRows.length=0
    page.selectTab('navAttr')
    await flushPromises()
    expect(page.navigation.issue(page.navigation.openModeOptionsKey)).toContain('没有可选')
    expect(await page.saveBlueprintChanges()).toBe(false)
    expect(save).not.toHaveBeenCalled()
    await flushPromises()
    const action=()=>wrapper.findAll('button').find(b=>b.text()==='撤回跳转方式改选')
    expect(action()).toBeDefined()
    await action()!.trigger('click')
    await flushPromises()
    expect(action()).toBeUndefined()
    expect(view.getEditingRow('NODE-1')).toMatchObject({NavigationType:'1',FunName:'其他编辑'})
    expect(view.getEditingPatch('NODE-1')).toEqual({FunName:'其他编辑'})
    expect(view.dirtyTracking.hasPendingChanges('NODE-1')).toBe(false)
    expect(save).not.toHaveBeenCalled()
    expect(await page.saveBlueprintChanges()).toBe(true)
    expect(save).toHaveBeenCalledTimes(1)
    expect(view.currentRow).toMatchObject({NavigationType:'1',FunName:'其他编辑'})
  })

  it.each(['desktop','host'])('撤回失效选值保留桌面新增和宿主属性，按原行保存 %s',async mode=>{
    fixtureState.desktopReceipt={hostRows:[{rowid:'H',prowid:'NODE-1',paramType:'{"type":"old","name":"甲"}'}],desktopRows:[]}
    const {page,wrapper,dictionaryRows,receiptSaves}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    const {desktop,navHost:host}=page
    await vi.waitFor(()=>expect(host.view.value?.rows).toHaveLength(1))
    const isDesktop=mode==='desktop'
    dictionaryRows[0]!['typeid']=isDesktop?'Dict_Desktop_AppType':'DataCatalogParamType'
    await page.navigation.refreshOptions()
    if(isDesktop)await desktop.toggle()
    else await host.openEdit(host.view.value!.rows[0]!)
    const target=isDesktop?desktop.view.value!:host.view.value!
    const send=isDesktop?receiptSaves!.desktop:receiptSaves!.host
    const id=isDesktop?'NODE-1':'H'
    if(isDesktop){
      target.updateEditingValue(id,'ShortCNName','保留名称')
      target.updateEditingValue(id,'AppType','3')
    }else target.updateEditingValue(id,'paramType','{"type":"3","name":"乙","other":5}')
    dictionaryRows.length=0
    await page.navigation.refreshOptions()
    const commit=()=>isDesktop?desktop.saveCreate():host.save()
    await commit()
    expect(send).not.toHaveBeenCalled()
    const label=isDesktop?'撤回分类改选':'撤回处理方式改选'
    const button=()=>[...wrapper.element.querySelectorAll('button'),...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label)
    await vi.waitFor(()=>expect(button()).toBeDefined())
    button()!.click()
    await flushPromises()
    if(isDesktop){
      expect(target.dirtyTracking.isPendingCreate(id)).toBe(true)
      expect(target.getEditingPatch(id)).toEqual({ShortCNName:'保留名称'})
    }else expect(target.getEditingPatch(id)).toEqual({paramType:'{"type":"old","name":"乙","other":5}'})
    expect(send).not.toHaveBeenCalled()
    await commit()
    expect(send).toHaveBeenCalledTimes(1)
    expect(isDesktop?desktop.dialogError.value:host.dialogError.value).toBe('')
  })

  it('一笔导航提交同时报告换键和不可见的字段，保留原提交结果',async()=>{
    const {page,view,save,dictionaryRows,owner}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    dictionaryRows.push({rowid:'A',typeid:'Navigationposition',val:'1',txt:'居中'})
    await page.navigation.refreshOptions()
    view.updateEditingValue('NODE-1','NavigationType','3')
    view.updateEditingValue('NODE-1','HorizontalAlignment','1')
    const write=save.getMockImplementation()!
    save.mockImplementationOnce(async command=>{
      const result=await write(command)
      dictionaryRows[0]!['rowid']='replacement'
      dictionaryRows.pop()
      return result
    })
    expect(await page.saveBlueprintChanges()).toBe(true)
    expect(page.error.value).toContain('跳转方式')
    expect(page.error.value).toContain('原字典条目已变化')
    expect(page.error.value).toContain('水平对齐')
    expect(page.error.value).toContain('原字典值已不可见')
    expect(page.error.value).not.toMatch(/replacement|当前窗体|居中/)
    expect(page.navigation.canChoose(page.navigation.openModeOptionsKey)).toBe(false)
    expect(page.navigation.canChoose(page.navigation.alignmentOptionsKey)).toBe(false)
    expect(owner.hasPendingBlueprintCommand).toBe(false)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it.each(['写前','写后'])('%s首个字典拒读仍收回另一字段已撤销的候选，修复后只执行一次保存',async phase=>{
    const {page,view,save,dictionaryRows,owner,beforeChoiceRead}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    const nav=page.navigation
    const alignment={rowid:'A',typeid:'Navigationposition',val:'1',txt:'居中'}
    dictionaryRows.push(alignment)
    await nav.refreshOptions()
    view.updateEditingValue('NODE-1','NavigationType','3')
    view.updateEditingValue('NODE-1','HorizontalAlignment','1')
    const fail=()=>{
      dictionaryRows.pop()
      beforeChoiceRead.mockClear().mockImplementationOnce(()=>{throw Error('内部错误 D3')})
    }
    if(phase==='写前')fail()
    else{
      const write=save.getMockImplementation()!
      save.mockImplementationOnce(async command=>{
        const receipt=await write(command)
        fail()
        return receipt
      })
    }
    expect(await page.saveBlueprintChanges()).toBe(false)
    expect(beforeChoiceRead).toHaveBeenCalledTimes(2)
    expect(nav.canChoose(nav.openModeOptionsKey)).toBe(false)
    expect(nav.canChoose(nav.alignmentOptionsKey)).toBe(false)
    expect(page.error.value).not.toMatch(/内部错误|D3|当前窗体|居中/)
    expect(owner.hasPendingBlueprintCommand).toBe(phase==='写后')
    if(phase==='写前'){
      expect(save).not.toHaveBeenCalled()
      expect(view.getEditingPatch('NODE-1')).toMatchObject({NavigationType:'3',HorizontalAlignment:'1'})
      dictionaryRows.push(alignment)
      await nav.refreshOptions()
    }else{
      expect(save).toHaveBeenCalledTimes(1)
      expect(page.error.value).toContain('保存已确认')
      expect(page.error.value).toContain('跳转方式，原字典选项未读全')
      expect(page.error.value).toContain('水平对齐，原字典值已不可见')
      dictionaryRows[0]!['rowid']='replacement'
    }
    expect(await page.saveBlueprintChanges()).toBe(true)
    expect(owner.hasPendingBlueprintCommand).toBe(false)
    expect(save).toHaveBeenCalledTimes(1)
    if(phase==='写后'){
      expect(page.error.value).toContain('跳转方式，原字典条目已变化')
      expect(page.error.value).not.toContain('未读全')
    }
  })

  it('旧按钮在切走节点后不能替另一行撤回，也不能跨新查询复用',async()=>{
    const {page,view,save,router,path}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await page.navigation.refreshOptions()
    view.updateEditingValue('NODE-1','NavigationType','3')
    await flushPromises()
    const previous=page.navigationDiscards.value.find(action=>action.field==='NavigationType')!
    expect(previous).toBeDefined()
    page.selectTab('basic')
    previous.run()
    expect(view.getEditingPatch('NODE-1')).toMatchObject({NavigationType:'3'})
    page.selectTab('navAttr')
    await flushPromises()
    page.navigationDiscards.value.find(item=>item.field==='NavigationType')!.run()
    expect(view.hasEditingChanges()).toBe(false)
    await router.push({path,query:{...router.currentRoute.value.query,nodeId:'NODE-2'}})
    await vi.waitFor(()=>expect(page.selectedNodeId.value).toBe('NODE-2'))
    await page.navigation.refreshOptions()
    view.updateEditingValue('NODE-2','NavigationType','3')
    previous.run()
    expect(view.getEditingPatch('NODE-1')).toBeUndefined()
    expect(view.getEditingPatch('NODE-2')).toMatchObject({NavigationType:'3'})
    expect(save).not.toHaveBeenCalled()
  })

  it.each(['定义删除','标志异常'])('保存后%s按原行提示，缺依据时只复查不重发',async mode=>{
    fixtureState.patchRows=rows=>Object.assign(rows[0]!,{conType:'Navitem'})
    const {page,view,save,dictionaryTypes,wrapper,owner}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await page.navigation.refreshOptions()
    view.updateEditingValue('NODE-1','NavigationType','3')
    await flushPromises()
    const old=page.navigationDiscards.value.find(item=>item.field==='NavigationType')
    expect(old).toBeDefined()
    const write=save.getMockImplementation()!
    save.mockImplementationOnce(async command=>{
      const result=await write(command)
      dictionaryTypes[0]!['lingma_sys_is_delete']=mode==='定义删除'?'1':9
      return result
    })
    expect(await page.saveBlueprintChanges()).toBe(mode==='定义删除')
    expect(owner.hasPendingBlueprintCommand).toBe(mode==='标志异常')
    expect(page.error.value).toContain(mode==='定义删除'?'跳转方式，原字典定义已删除':'跳转方式，原字典选项未读全')
    expect(page.error.value).not.toMatch(/停用|当前窗体|ORIGINAL/)
    await flushPromises()
    expect(wrapper.findAll('button').some(b=>b.text()==='撤回跳转方式改选')).toBe(false)
    old!.run()
    expect(view.hasEditingChanges()).toBe(false)
    if(mode==='标志异常'){
      dictionaryTypes[0]!['lingma_sys_is_delete']=0
      expect(await page.saveBlueprintChanges()).toBe(true)
      expect(owner.hasPendingBlueprintCommand).toBe(false)
    }
    expect(save).toHaveBeenCalledTimes(1)
  })
})
