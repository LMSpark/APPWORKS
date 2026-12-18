import {resolve} from 'node:path'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, DOMWrapper, flushPromises, type VueWrapper} from '@vue/test-utils'
import {ElSelect} from 'element-plus'
import {FieldSelect, RendererFilterExpression, RendererForm, registerAllRenderers, RendererTable} from '@spark-appworks/spark-component'
import {buildDataViewKey, DataView, DataViewFilter, DataViewFilterCodec, RequestState, type DataRow} from '@spark-appworks/spark-data'
import TableRelationDialog from '@/views/features/data-platform/database-management/table-and-view/ui/dialogs/table-relation-dialog.vue'
import {DATABASE_CATALOG_COMMAND_INPUT_TABLE, DATABASE_CATALOG_COPY_INPUT_VIEW, DATABASE_CATALOG_FIELD_MODEL} from '@/platform-adapters/resources/database/catalog/table-view'
import {DATABASE_TABLE_VIEW_SCENARIO_ID, DatabaseTableViewHttp, bootstrapDatabaseTableViewRuntime} from './table-view.fixture'
import {DATABASE_CATALOG_RELATION_MODEL, DATABASE_CATALOG_RELATION_TABLE_VIEW, DATABASE_CATALOG_TABLE_MODEL} from '@/platform-adapters/resources/database/catalog/table-view'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import type {HttpResponse, RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeDatabaseTableView} from '@/platform-adapters/resources/database/catalog/table-view'
import {wrappers, systemHosts, originalStubs, pageButton, selectDatabase, openTableDesignOnTable, findTableDesignDialog, open, openAsSystemPage} from './table-and-view-page.fixtures'

const service = vi.hoisted(() => ({readSpaceDefinition: vi.fn(), readModel: vi.fn(), readRequestScope: vi.fn()}))
let http: DatabaseTableViewHttp, runtime: DataSpaceRuntimeApi
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return http},
  lowcodeApi: {readRequestScope: service.readRequestScope, application: {get: () => ({application: {id: 'APP'}})}, dataSpace: {design: service, get runtime() {return runtime}}},
}))

beforeEach(() => {
  http = new DatabaseTableViewHttp()
  runtime = bootstrapDatabaseTableViewRuntime(http, service)
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})

afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  systemHosts.splice(0).forEach(dynamic => dynamic.resetSystemPageInstances())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  config.global.stubs = originalStubs
})

// Build a formal SPARK relation expression and store it using the same codec contract
// verified against the non-null service readback (JSON string with Type/Filters nodes).
const relationFilter = (marker: string) => DataViewFilterCodec.serializeStored(DataViewFilter.group({logic: 'and', filters: [
  {field: 'LineItems.Id', operator: 'eq', value: {Type: 'GetTableField', Field: 'Orders.Id'}},
  {field: 'LineItems.Name', operator: 'eq', value: marker},
]}))

const genericJsonPayload = (marker: string) => ({fixture: 'generic-json-save-path', marker})

function enabledPageButton(wrapper: VueWrapper, label: string) {
  const button = wrapper.findAll('button').find(item => item.text() === label && !item.element.hasAttribute('disabled'))
  expect(button).toBeTruthy()
  return button!
}

async function openRelationWorkspace(tableName = 'Orders') {
  const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
  const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
  const dataSet = await load.mock.results[0]?.value
  if (!dataSet) throw new Error('真实页面未装配目录 DataSet')
  const designDialog = await openTableDesignOnTable(wrapper, tableName)
  const relationsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '关系')
  if (!relationsTab) throw new Error('表设计缺少关系页签')
  await relationsTab.trigger('click')
  await flushPromises()
  await flushPromises()
  const relationView = dataSet.getView(DATABASE_CATALOG_RELATION_MODEL, DATABASE_CATALOG_RELATION_TABLE_VIEW)
  if (!relationView) throw new Error('真实 DataSet 缺少 Base_TblRln@forTable')
  return {wrapper, dataSet, designDialog, relationView}
}

async function fillNewRelationDialog(dialog: DOMWrapper<Element>, name: string, peerId = 'T3'): Promise<void> {
  const peerField = dialog.findComponent(FieldSelect)
  expect(peerField.exists()).toBe(true)
  peerField.getComponent(ElSelect).vm.$emit('update:modelValue', peerId)
  await flushPromises()
  const nameInput = dialog.findAll('input').find(input => input.element.getAttribute('placeholder') === '请输入关系名称')
  expect(nameInput).toBeTruthy()
  await nameInput!.setValue(name)
  await flushPromises()
}

describe('table-and-view-page', () => {
  it('deletes table relation from table design relations tab', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const designDialog = await openTableDesignOnTable(wrapper, 'Orders')
    const relationsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '关系')
    expect(relationsTab).toBeTruthy()
    await relationsTab!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('Orders to Other')
    const relationTable = wrapper.findAllComponents(RendererTable).find(table =>
      table.find('.el-table__body-wrapper').text().includes('Orders to Other'))
    expect(relationTable).toBeTruthy()
    await relationTable!.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    const toolbarButtons = wrapper.findAll('button')
    const editIndex = toolbarButtons.findIndex(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))
    expect(editIndex).toBeGreaterThanOrEqual(0)
    const deleteRelation = toolbarButtons.slice(editIndex + 1).find(button => button.text() === '删除' && !button.element.hasAttribute('disabled'))
    expect(deleteRelation).toBeTruthy()
    await deleteRelation!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('关系已删除')
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
    expect(designDialog.text()).not.toContain('Orders to Other')
  })

  it('creates table relation through table design relation tab and dialog', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await openTableDesignOnTable(wrapper, 'Orders')
    const relationsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '关系')
    expect(relationsTab).toBeTruthy()
    await relationsTab!.trigger('click')
    await flushPromises()
    await flushPromises()
    const designDialog = findTableDesignDialog('Orders')!
    const addRelation = designDialog.findAll('button').find(button => button.text() === '新增')
    expect(addRelation).toBeTruthy()
    await addRelation!.trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const dialog = body.findAll('.el-dialog').at(-1)!
    expect(dialog.text()).toContain('新增表关系')
    const peerSelect = dialog.findComponent(FieldSelect)
    expect(peerSelect.exists()).toBe(true)
    peerSelect.getComponent(ElSelect).vm.$emit('update:modelValue', 'T3')
    await flushPromises()
    const name = dialog.findAll('input').find(input => !(input.element as HTMLInputElement).value)
    expect(name).toBeTruthy()
    await name!.setValue('Orders to LineItems')
    await name!.trigger('input')
    const save = dialog.findAll('button').find(button => button.text() === '保存')
    expect(save).toBeTruthy()
    await save!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('表关系已保存')
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
    expect(wrapper.text()).toContain('Orders to LineItems')
  })

  it('binds relation fields and peer choices to the original SPARK DataViews instead of a copied dialog draft', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await openTableDesignOnTable(wrapper, 'Orders')
    const relationsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '关系')
    expect(relationsTab).toBeTruthy()
    await relationsTab!.trigger('click')
    await flushPromises()
    await flushPromises()

    const designDialog = findTableDesignDialog('Orders')!
    const addRelation = designDialog.findAll('button').find(button => button.text() === '新增')
    expect(addRelation).toBeTruthy()
    await addRelation!.trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const relationDialog = body.findAll('.el-dialog').at(-1)!

    const relationForm = relationDialog.findComponent(RendererForm)
    expect(relationForm.exists()).toBe(true)
    expect(relationForm.props('dataViewKey')).toBe(buildDataViewKey(
      DATABASE_CATALOG_RELATION_MODEL,
      DATABASE_CATALOG_RELATION_TABLE_VIEW,
      DATABASE_TABLE_VIEW_SCENARIO_ID,
    ))
    const peerField = relationDialog.findComponent(FieldSelect)
    expect(peerField.exists()).toBe(true)
    expect(peerField.props('field')).toBe('pktbid')
    expect(peerField.props('optionDataViewKey')).toBe(buildDataViewKey(
      DATABASE_CATALOG_TABLE_MODEL,
      'relationPeers',
      DATABASE_TABLE_VIEW_SCENARIO_ID,
    ))
    expect(peerField.props('optionDataMember')).toBe('rows')
    expect(peerField.props('optionLabelField')).toBe('tblname')
    expect(peerField.props('optionValueField')).toBe('rowid')
  })

  it('opens existing relation edits from its DataView editing overlay and restores only this interaction on cancel', async () => {
    const relationRefresh = vi.spyOn(DataView.prototype, 'refresh')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.push({
      rowid: 'RL3', pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders', fkdbid: 'DB1', fktbid: 'T3',
      fktable: 'LineItems', rlname: 'Orders to LineItems', RelshipExp: relationFilter('LineItems.OrderId'), IsCascadeDeletion: 0,
    })
    const designDialog = await openTableDesignOnTable(wrapper, 'Orders')
    const relationsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '关系')
    expect(relationsTab).toBeTruthy()
    await relationsTab!.trigger('click')
    await flushPromises()
    await flushPromises()

    const relationView = relationRefresh.mock.contexts.find(view =>
      view instanceof DataView
      && view.tableName === DATABASE_CATALOG_RELATION_MODEL
      && view.viewId === DATABASE_CATALOG_RELATION_TABLE_VIEW)
    if (!(relationView instanceof DataView)) throw new Error('真实页面未刷新 Base_TblRln@forTable DataView')
    const row = relationView.rows.find(item => relationView.getPkKey(item) === 'RL1')
    expect(row?.['rlname']).toBe('Orders to Other')
    relationView.updateEditingValue('RL3', 'rlname', '另一关系名称')
    expect(relationView.getEditingRow('RL3')?.['rlname']).toBe('另一关系名称')

    const relationTable = designDialog.findAllComponents(RendererTable).find((table: VueWrapper) =>
      table.find('.el-table__body-wrapper').text().includes('Orders to Other'))
    expect(relationTable).toBeTruthy()
    await relationTable!.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    const edit = designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))
    expect(edit).toBeTruthy()
    await edit!.trigger('click')
    await flushPromises()

    const body = new DOMWrapper(document.body)
    const relationEditor = body.findAll('.el-dialog').at(-1)!
    const nameInput = relationEditor.findAll('input').find(input => (input.element as HTMLInputElement).value === 'Orders to Other')
    expect(nameInput).toBeTruthy()
    await nameInput!.setValue('Orders to Other renamed')
    await nameInput!.trigger('input')
    await flushPromises()
    expect(relationView.getEditingRow('RL1')?.['rlname']).toBe('Orders to Other renamed')

    const cancel = relationEditor.findAll('button').find(button => button.text() === '取消')
    expect(cancel).toBeTruthy()
    await cancel!.trigger('click')
    await flushPromises()
    expect(relationView.getEditingRow('RL1')?.['rlname']).toBe('Orders to Other')
    expect(relationView.getEditingRow('RL3')?.['rlname']).toBe('另一关系名称')
  })

  it('opens the relation editor with the target relation name from its DataView overlay', async () => {
    const relationRefresh = vi.spyOn(DataView.prototype, 'refresh')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const designDialog = await openTableDesignOnTable(wrapper, 'Orders')
    const relationsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '关系')
    expect(relationsTab).toBeTruthy()
    await relationsTab!.trigger('click')
    await flushPromises()
    await flushPromises()

    const relationView = relationRefresh.mock.contexts.find(view =>
      view instanceof DataView
      && view.tableName === DATABASE_CATALOG_RELATION_MODEL
      && view.viewId === DATABASE_CATALOG_RELATION_TABLE_VIEW)
    if (!(relationView instanceof DataView)) throw new Error('真实页面未刷新 Base_TblRln@forTable DataView')
    relationView.updateEditingValue('RL1', 'rlname', '尚未提交的关系名称')
    expect(relationView.getEditingRow('RL1')?.['rlname']).toBe('尚未提交的关系名称')

    const relationTable = designDialog.findAllComponents(RendererTable).find((table: VueWrapper) =>
      table.find('.el-table__body-wrapper').text().includes('Orders to Other'))
    expect(relationTable).toBeTruthy()
    await relationTable!.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    const edit = designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))
    expect(edit).toBeTruthy()
    await edit!.trigger('click')
    await flushPromises()

    const body = new DOMWrapper(document.body)
    const relationEditor = body.findAll('.el-dialog').at(-1)!
    const nameInput = relationEditor.findAll('input').find(input => (input.element as HTMLInputElement).value === '尚未提交的关系名称')
    expect(nameInput).toBeTruthy()
  })

  it('infers the current relation role from a pre-existing endpoint overlay before editing', async () => {
    const {designDialog, relationView} = await openRelationWorkspace()
    relationView.updateEditingValue('RL1', 'pkdbid', 'DB2')
    relationView.updateEditingValue('RL1', 'pktbid', 'T2')
    relationView.updateEditingValue('RL1', 'pktable', 'Other')
    relationView.updateEditingValue('RL1', 'fkdbid', 'DB1')
    relationView.updateEditingValue('RL1', 'fktbid', 'T1')
    relationView.updateEditingValue('RL1', 'fktable', 'Orders')
    const target = designDialog.findAll('.el-table__body-wrapper tbody tr').find(row => row.text().includes('Orders to Other'))
    expect(target).toBeTruthy()
    await target!.trigger('click')
    await flushPromises()
    const edit = designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))
    expect(edit).toBeTruthy()
    await edit!.trigger('click')
    await flushPromises()
    const editor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    expect(editor.text()).toContain('当前作为从表')
    expect(editor.findComponent(FieldSelect).props('field')).toBe('pktbid')
    const switchToMaster = editor.findAll('button').find(button => button.text() === '当前作为主表')
    expect(switchToMaster?.element.hasAttribute('disabled')).toBe(false)
    await switchToMaster!.trigger('click')
    await flushPromises()
    expect(relationView.getEditingRow('RL1')).toMatchObject({
      pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders', fkdbid: 'DB2', fktbid: 'T2', fktable: 'Other',
    })
  })

  it('restores only the nine relation checkpoint fields and preserves other overlays and rows on cancel', async () => {
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.push({
      rowid: 'RL3', pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders', fkdbid: 'DB1', fktbid: 'T3',
      fktable: 'LineItems', rlname: 'Other relation', RelshipExp: '', IsCascadeDeletion: 0,
    })
    const {wrapper, designDialog, relationView} = await openRelationWorkspace()
    const ownedFields = ['pkdbid', 'pktbid', 'pktable', 'fkdbid', 'fktbid', 'fktable', 'rlname', 'RelshipExp', 'IsCascadeDeletion']
    const original = relationView.getEditingRow('RL1')
    expect(original).toBeTruthy()
    const beforeValues: Record<string, unknown> = {
      pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders', fkdbid: 'DB1', fktbid: 'T2', fktable: 'Other',
      rlname: '已有关系名称 overlay', RelshipExp: relationFilter('before'), IsCascadeDeletion: 1,
    }
    for (const field of ownedFields) {
      relationView.updateEditingValue('RL1', field, beforeValues[field])
    }
    relationView.updateEditingValue('RL1', 'createuser', '弹窗外字段-打开前')
    relationView.updateEditingValue('RL3', 'rlname', '另一行-打开前')
    const beforeCheckpoint = relationView.getEditingRow('RL1')!

    const relationTable = designDialog.findAllComponents(RendererTable).find((table: VueWrapper) =>
      table.find('.el-table__body-wrapper').text().includes('Orders to Other'))
    expect(relationTable).toBeTruthy()
    await relationTable!.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    const edit = designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))
    expect(edit).toBeTruthy()
    await edit!.trigger('click')
    await flushPromises()
    const relationEditor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    for (const field of ownedFields) {
      const value = field === 'IsCascadeDeletion' ? 0 : field === 'RelshipExp' ? relationFilter('during') : `弹窗编辑-${field}`
      relationView.updateEditingValue('RL1', field, value)
    }
    relationView.updateEditingValue('RL1', 'createuser', '弹窗外字段-本次变更')
    relationView.updateEditingValue('RL3', 'rlname', '另一行-本次变更')
    await relationEditor.findAll('button').find(button => button.text() === '取消')!.trigger('click')
    await flushPromises()

    const afterCancel = relationView.getEditingRow('RL1')!
    for (const field of ownedFields) expect(afterCancel[field]).toBe(beforeCheckpoint[field])
    expect(relationView.getEditingRow('RL1')?.['createuser']).toBe('弹窗外字段-本次变更')
    expect(relationView.getEditingRow('RL3')?.['rlname']).toBe('另一行-本次变更')
    await vi.waitFor(() => expect(wrapper.findComponent(TableRelationDialog).exists()).toBe(false))
    void wrapper
  })

  it('binds stored RelshipExp as a SPARK JSON string through the standard filter field on the relation DataView', async () => {
    const {designDialog, relationView} = await openRelationWorkspace()
    const relationTable = designDialog.findAllComponents(RendererTable).find((table: VueWrapper) =>
      table.find('.el-table__body-wrapper').text().includes('Orders to Other'))
    expect(relationTable).toBeTruthy()
    await relationTable!.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    const edit = designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))
    expect(edit).toBeTruthy()
    await edit!.trigger('click')
    await flushPromises()
    const relationEditor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    const expressionEditor = relationEditor.findComponent(RendererFilterExpression)
    expect(expressionEditor.exists()).toBe(true)
    expect(expressionEditor.props('field')).toBe('RelshipExp')
    expect(expressionEditor.props('dataViewKey')).toBe(buildDataViewKey(
      DATABASE_CATALOG_RELATION_MODEL, DATABASE_CATALOG_RELATION_TABLE_VIEW, DATABASE_TABLE_VIEW_SCENARIO_ID,
    ))
    expect(expressionEditor.props('format')).toBe('spark-json')
    expect((expressionEditor.props('columns') as Array<{name: string; type: string}>).find(column => column.name === 'Other.Id')?.type).toBe('number')
    const source = relationView.rows.find((row: DataRow) => relationView.getPkKey(row) === 'RL1')
    expect(typeof source?.['RelshipExp']).toBe('string')
    expect(DataViewFilterCodec.parseStored(String(source?.['RelshipExp']))?.toJSON()).toEqual(
      {field: 'Other.Id', operator: 'eq', value: {Type: 'GetTableField', Field: 'Orders.Id'}},
    )
    expect(relationView.getEditingRow('RL1')?.['RelshipExp']).toEqual(source?.['RelshipExp'])
  })

  it('keeps a valid expression editable when the formal endpoint response also contains an unknown field type', async () => {
    const originalExpression = DataViewFilterCodec.serializeStored(
      DataViewFilter.condition({field: 'Other.Id', operator: 'eq', value: 7}),
    )
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.find((row: Record<string, unknown>) => row['rowid'] === 'RL1')!['RelshipExp'] = originalExpression
    http.rows[DATABASE_CATALOG_FIELD_MODEL]!.push({rowid: 'F-T2-UNKNOWN', tblid: 'T2', enname: 'UnknownPayload',
      cnname: '未知类型字段', DataType: 'UNMAPPED_SERVICE_TYPE', DataTypeName: '未知', DataLen: '0', IsPKey: 0, ordIdx: 99})
    const {designDialog, relationView} = await openRelationWorkspace()
    const target = designDialog.findAll('.el-table__body-wrapper tbody tr').find((row: DOMWrapper<Element>) => row.text().includes('Orders to Other'))
    expect(target).toBeTruthy()
    await target!.trigger('click')
    await flushPromises()
    await designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))!.trigger('click')
    await flushPromises()
    const editor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    expect(editor.text()).toContain('部分端点字段的正式 DataType 未映射')
    const expression = editor.findComponent(RendererFilterExpression)
    expect(expression.exists()).toBe(true)
    expect((expression.props('columns') as readonly {name: string}[]).map(column => column.name)).toContain('Other.Id')
    expect((expression.props('columns') as readonly {name: string}[]).map(column => column.name)).not.toContain('Other.UnknownPayload')
    await expression.find('[data-action="open"]').trigger('click')
    await flushPromises()
    const candidate = new DOMWrapper(document.body).find('input[aria-label="数字常量"]')
    expect(candidate.exists()).toBe(true)
    await candidate.setValue('8')
    await flushPromises()
    expect(relationView.hasEditingChanges()).toBe(false)
    await new DOMWrapper(document.body).find('[data-action="apply"]').trigger('click')
    await flushPromises()
    expect(relationView.getEditingRow('RL1')?.['RelshipExp']).toBe(DataViewFilterCodec.serializeStored(
      DataViewFilter.condition({field: 'Other.Id', operator: 'eq', value: 8}),
    ))
  })

  it('identifies an existing expression reference whose formal field type is unmapped', async () => {
    const originalExpression = DataViewFilterCodec.serializeStored(
      DataViewFilter.condition({field: 'Other.UnknownPayload', operator: 'eq', value: 'original'}),
    )
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.find((row: Record<string, unknown>) => row['rowid'] === 'RL1')!['RelshipExp'] = originalExpression
    http.rows[DATABASE_CATALOG_FIELD_MODEL]!.push({rowid: 'F-T2-UNKNOWN', tblid: 'T2', enname: 'UnknownPayload',
      cnname: '未知类型字段', DataType: 'UNMAPPED_SERVICE_TYPE', DataTypeName: '未知', DataLen: '0', IsPKey: 0, ordIdx: 99})
    const {designDialog, relationView} = await openRelationWorkspace()
    const target = designDialog.findAll('.el-table__body-wrapper tbody tr').find((row: DOMWrapper<Element>) => row.text().includes('Orders to Other'))
    expect(target).toBeTruthy()
    await target!.trigger('click')
    await flushPromises()
    await designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))!.trigger('click')
    await flushPromises()
    const editor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    expect(editor.text()).toContain('字段类型未映射')
    expect(editor.text()).not.toContain('字段不属于当前端点')
    expect(relationView.getEditingRow('RL1')?.['RelshipExp']).toBe(originalExpression)
    expect(relationView.hasEditingChanges()).toBe(false)
  })

  it('protects a clean relation from system-page close while a standard expression candidate is uncommitted', async () => {
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.find(row => row['rowid'] === 'RL1')!['RelshipExp'] = DataViewFilterCodec.serializeStored(
      DataViewFilter.condition({field: 'Other.Id', operator: 'eq', value: 7}),
    )
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const {wrapper, dynamic} = await openAsSystemPage(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dataSet = await load.mock.results[0]?.value
    if (!dataSet) throw new Error('真实页面未装配目录 DataSet')
    const designDialog = await openTableDesignOnTable(wrapper, 'Orders')
    const relationsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '关系')
    await relationsTab!.trigger('click')
    await flushPromises()
    await flushPromises()
    const relationView = dataSet.getView(DATABASE_CATALOG_RELATION_MODEL, DATABASE_CATALOG_RELATION_TABLE_VIEW)!
    expect(relationView.hasEditingChanges()).toBe(false)
    const row = designDialog.findAll('.el-table__body-wrapper tbody tr').find(item => item.text().includes('Orders to Other'))
    await row!.trigger('click')
    await flushPromises()
    await designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))!.trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const relationEditor = body.findAll('.el-dialog').at(-1)!
    const expressionField = relationEditor.findComponent(RendererFilterExpression)
    expect(expressionField.exists()).toBe(true)
    const openExpression = expressionField.find('[data-action="open"]')
    expect(openExpression.exists()).toBe(true)
    await openExpression.trigger('click')
    await flushPromises()
    const constant = body.find('input[aria-label="数字常量"]')
    expect(constant.exists()).toBe(true)
    await constant.setValue('8')
    await flushPromises()
    expect(relationView.hasEditingChanges()).toBe(false)
    const instance = dynamic.getSystemPageInstance(wrapper.vm.$router.currentRoute.value)
    if (!instance) throw new Error('真实系统页实例未注册')
    expect(() => dynamic.closeSystemPageInstance(instance.instanceId)).toThrow('未保存')
    await body.find('[data-action="cancel"]').trigger('click')
    await flushPromises()
    expect(relationView.hasEditingChanges()).toBe(false)
    expect(() => dynamic.closeSystemPageInstance(instance.instanceId)).not.toThrow()
  })

  it('does not query Base_TblRln without a captured table filter during initialization or tab entry', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const relationQueries = () => http.requests.filter(request => request.url === '/api/DataOperation/GetData'
      && (request.data as {Table?: Array<{Name?: string}>}).Table?.some(table => table.Name === DATABASE_CATALOG_RELATION_MODEL))
    expect(relationQueries()).toHaveLength(0)
    await openTableDesignOnTable(wrapper, 'Orders')
    const relationsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '关系')
    expect(relationsTab).toBeTruthy()
    await relationsTab!.trigger('click')
    await flushPromises()
    await flushPromises()
    const requests = relationQueries()
    expect(requests.length).toBeGreaterThan(0)
    expect(requests.every(request => {
      const data = request.data as {Table?: Array<{Name?: string; Filter?: unknown}>}
      const filter = data.Table?.find(table => table.Name === DATABASE_CATALOG_RELATION_MODEL)?.Filter
      const text = JSON.stringify(filter)
      return filter !== null && filter !== undefined && text.includes('pktbid') && text.includes('fktbid') && text.includes('T1')
    })).toBe(true)
  })

  it('cancels only the new relation row and leaves an unrelated pending row intact', async () => {
    const {wrapper, designDialog, relationView} = await openRelationWorkspace()
    await relationView.addRowWithIdentity({field: 'rowid', value: 'UNRELATED-PENDING'}, {pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders',
      fkdbid: 'DB1', fktbid: 'T3', fktable: 'LineItems', rlname: 'unrelated', IsCascadeDeletion: 0})
    const writesBefore = http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD').length
    const addRelation = designDialog.findAll('button').find(button => button.text() === '新增')
    expect(addRelation).toBeTruthy()
    await addRelation!.trigger('click')
    await flushPromises()
    const targetId = relationView.getSelectedValues()[0]
    expect(targetId).toBeTruthy()
    const dialog = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    await dialog.findAll('button').find(button => button.text() === '取消')!.trigger('click')
    await flushPromises()

    expect([...relationView.dirtyTracking.pendingCreateIds]).toEqual(['UNRELATED-PENDING'])
    expect(relationView.getEditingRow('UNRELATED-PENDING')).toBeTruthy()
    expect(relationView.dirtyTracking.isPendingCreate(String(targetId))).toBe(false)
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(writesBefore)
    expect(wrapper.text()).not.toContain('新增表关系')
  })

  it('moves all six relation endpoints and clears the stored expression in both role-switch directions', async () => {
    const {designDialog, relationView} = await openRelationWorkspace()
    const addRelation = designDialog.findAll('button').find(button => button.text() === '新增')
    await addRelation!.trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    const relationId = relationView.getSelectedValues()[0]
    expect(relationId).toBeTruthy()
    relationView.updateEditingValue(relationId!, 'pkdbid', 'DB1')
    relationView.updateEditingValue(relationId!, 'pktbid', 'T3')
    relationView.updateEditingValue(relationId!, 'pktable', 'LineItems')
    relationView.updateEditingValue(relationId!, 'rlname', 'Orders to LineItems')
    relationView.updateEditingValue(relationId!, 'RelshipExp', relationFilter('must-be-cleared'))
    const masterRole = dialog.findAll('button').find(button => button.text() === '当前作为主表')
    expect(masterRole).toBeTruthy()

    await masterRole!.trigger('click')
    await flushPromises()
    let current = relationView.getEditingRow(relationId!)!
    expect.soft(current).toMatchObject({pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders',
      fkdbid: 'DB1', fktbid: 'T3', fktable: 'LineItems', RelshipExp: ''})

    await dialog.findAll('button').find(button => button.text() === '当前作为从表')!.trigger('click')
    await flushPromises()
    current = relationView.getEditingRow(relationId!)!
    expect(current).toMatchObject({pkdbid: 'DB1', pktbid: 'T3', pktable: 'LineItems',
      fkdbid: 'DB1', fktbid: 'T1', fktable: 'Orders', RelshipExp: ''})
  })

  it('allows role switching on an existing relation and clears only its stored expression', async () => {
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.push({
      rowid: 'RL3', pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders', fkdbid: 'DB1', fktbid: 'T3',
      fktable: 'LineItems', rlname: 'Orders to LineItems', RelshipExp: relationFilter('existing'), IsCascadeDeletion: 0,
    })
    const {designDialog, relationView} = await openRelationWorkspace()
    const relationTable = designDialog.findAllComponents(RendererTable).find((table: VueWrapper) =>
      table.find('.el-table__body-wrapper').text().includes('Orders to LineItems'))
    expect(relationTable).toBeTruthy()
    const targetRow = relationTable!.findAll('.el-table__body-wrapper tbody tr').find((row: DOMWrapper<Element>) => row.text().includes('Orders to LineItems'))
    expect(targetRow).toBeTruthy()
    await targetRow!.trigger('click')
    await flushPromises()
    const edit = designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))
    expect(edit).toBeTruthy()
    await edit!.trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    const role = dialog.findAll('button').find(button => button.text() === '当前作为从表')
    expect(role).toBeTruthy()
    expect(role!.element.hasAttribute('disabled')).toBe(false)
    await role!.trigger('click')
    await flushPromises()
    expect(relationView.getEditingRow('RL3')).toMatchObject({
      pkdbid: 'DB1', pktbid: 'T3', pktable: 'LineItems',
      fkdbid: 'DB1', fktbid: 'T1', fktable: 'Orders', RelshipExp: '',
    })
  })

  it('preflights every role endpoint field before changing any field when the final expression field is denied', async () => {
    http.deniedFieldsByModel[DATABASE_CATALOG_RELATION_MODEL] = ['RelshipExp']
    const {designDialog, relationView} = await openRelationWorkspace()
    const relationTable = designDialog.findAllComponents(RendererTable).find((table: VueWrapper) =>
      table.find('.el-table__body-wrapper').text().includes('Orders to Other'))
    expect(relationTable).toBeTruthy()
    await relationTable!.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    const edit = designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))
    expect(edit).toBeTruthy()
    await edit!.trigger('click')
    await flushPromises()
    const before = relationView.getEditingRow('RL1')
    const editor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    await editor.findAll('button').find(button => button.text() === '当前作为从表')!.trigger('click')
    await flushPromises()
    expect(relationView.getEditingRow('RL1')).toMatchObject({
      pkdbid: before?.['pkdbid'], pktbid: before?.['pktbid'], pktable: before?.['pktable'],
      fkdbid: before?.['fkdbid'], fktbid: before?.['fktbid'], fktable: before?.['fktable'],
      RelshipExp: before?.['RelshipExp'],
    })
    expect(relationView.getEditingPatch('RL1')).toBeUndefined()
    expect(editor.text()).toContain('RelshipExp')
  })

  it('cancels peer-field default when a later endpoint field is denied', async () => {
    http.deniedFieldsByModel[DATABASE_CATALOG_RELATION_MODEL] = ['fktable']
    http.rows[DATABASE_CATALOG_TABLE_MODEL]!.push({rowid: 'T4', dbid: 'DB1', tblname: 'PeerFour', tbldesc: '', schemaName: 'dbo', status: 1})
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.push({
      rowid: 'RL3', pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders', fkdbid: 'DB1', fktbid: 'T3',
      fktable: 'LineItems', rlname: 'Orders to LineItems', RelshipExp: '', IsCascadeDeletion: 0,
    })
    const {designDialog, relationView} = await openRelationWorkspace()
    const relationTable = designDialog.findAllComponents(RendererTable).find((table: VueWrapper) =>
      table.find('.el-table__body-wrapper').text().includes('Orders to LineItems'))
    const targetRow = relationTable?.findAll('.el-table__body-wrapper tbody tr').find((row: DOMWrapper<Element>) => row.text().includes('Orders to LineItems'))
    expect(targetRow).toBeTruthy()
    await targetRow!.trigger('click')
    await flushPromises()
    await designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))!.trigger('click')
    await flushPromises()
    const editor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    const before = relationView.getEditingRow('RL3')
    const peerField = editor.findComponent(FieldSelect)
    expect(peerField.props('field')).toBe('fktbid')
    peerField.getComponent(ElSelect).vm.$emit('update:modelValue', 'T4')
    await flushPromises()
    expect(relationView.getEditingRow('RL3')).toMatchObject({
      fkdbid: before?.['fkdbid'], fktbid: before?.['fktbid'], fktable: before?.['fktable'],
      RelshipExp: before?.['RelshipExp'],
    })
    expect(relationView.getEditingPatch('RL3')).toBeUndefined()
    expect(editor.text()).toContain('fktable')
  })

  it('keeps the page dialog and staged relation after query-owner save refusal', async () => {
    const {wrapper, designDialog, relationView} = await openRelationWorkspace()
    await designDialog.findAll('button').find(button => button.text() === '新增')!.trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    let editor = body.findAll('.el-dialog').at(-1)!
    await fillNewRelationDialog(editor, 'Refused relation')
    await vi.waitFor(() => expect(editor.findAll('button').find(button => button.text() === '保存')?.element.hasAttribute('disabled')).toBe(false))
    const rowId = String(relationView.getSelectedValues()[0])
    http.rejectNextRelationSave = true
    await editor.findAll('button').find(button => button.text() === '保存')!.trigger('click')
    await flushPromises()
    await flushPromises()
    editor = body.findAll('.el-dialog').at(-1)!
    expect(wrapper.findComponent(TableRelationDialog).exists()).toBe(true)
    expect(relationView.dirtyTracking.isPendingCreate(rowId)).toBe(true)
    expect(relationView.getEditingRow(rowId)?.['rlname']).toBe('Refused relation')
    expect(editor.text()).toContain('服务器拒绝关系保存')
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1)
  })

  it('rejects a staged relation with only one endpoint before issuing a write', async () => {
    const {designDialog, relationView} = await openRelationWorkspace()
    await designDialog.findAll('button').find(button => button.text() === '新增')!.trigger('click')
    await flushPromises()
    const editor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    const rowId = String(relationView.getSelectedValues()[0])
    const nameInput = editor.find('input[placeholder="请输入关系名称"]')
    await nameInput.setValue('Incomplete relation')
    await flushPromises()
    await editor.findAll('button').find(button => button.text() === '保存')!.trigger('click')
    await flushPromises()
    expect(relationView.dirtyTracking.isPendingCreate(rowId)).toBe(true)
    expect(relationView.getEditingRow(rowId)).toMatchObject({fktbid: 'T1', pktbid: ''})
    expect(editor.text()).toContain('两个不同且完整的物理表端点')
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
  })

  it('preserves a legacy cross-database expression when only the relation name changes', async () => {
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.push({
      rowid: 'RL3', pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders', fkdbid: 'DB2', fktbid: 'T2',
      fktable: 'Other', rlname: 'Legacy relation', RelshipExp: 'legacy expression payload', IsCascadeDeletion: 0,
    })
    const {designDialog, relationView} = await openRelationWorkspace()
    const target = designDialog.findAll('.el-table__body-wrapper tbody tr').find(row => row.text().includes('Legacy relation'))
    await target!.trigger('click')
    await flushPromises()
    await designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))!.trigger('click')
    await flushPromises()
    const editor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    expect(editor.text()).toContain('原值保留')
    const nameInput = editor.find('input[placeholder="请输入关系名称"]')
    await nameInput.setValue('Legacy relation renamed')
    await flushPromises()
    await editor.findAll('button').find(button => button.text() === '保存')!.trigger('click')
    await flushPromises()
    await flushPromises()
    expect(relationView.getEditingRow('RL3')?.['rlname']).toBe('Legacy relation renamed')
    expect(relationView.getEditingRow('RL3')).toMatchObject({pkdbid: 'DB1', pktbid: 'T1', fkdbid: 'DB2', fktbid: 'T2', RelshipExp: 'legacy expression payload'})
    expect(http.rows[DATABASE_CATALOG_RELATION_MODEL]?.find(row => row['rowid'] === 'RL3'))
      .toMatchObject({pkdbid: 'DB1', pktbid: 'T1', fkdbid: 'DB2', fktbid: 'T2', RelshipExp: 'legacy expression payload'})
    const writes = http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')
    expect(writes).toHaveLength(1)
    const payload = writes[0]!.data as Array<{TableName?: string; CrudModel?: {Changed?: Array<Record<string, unknown>>}}>
    const changed = payload.find(item => item.TableName === DATABASE_CATALOG_RELATION_MODEL)?.CrudModel?.Changed
    expect(changed).toHaveLength(1)
    expect(changed?.[0]).toMatchObject({rowid: 'RL3', rlname: 'Legacy relation renamed'})
    expect(Object.keys(changed?.[0] ?? {}).filter(field => !['rowid', 'lingma_sys_key'].includes(field))).toEqual(['rlname'])
  })

  it('refuses a structural change whose existing physical endpoint is absent from the formal directory', async () => {
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.push({
      rowid: 'RL3', pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders', fkdbid: 'DB1', fktbid: 'T-DELETED',
      fktable: 'DeletedTable', rlname: 'Orphaned endpoint', RelshipExp: '', IsCascadeDeletion: 0,
    })
    const {designDialog, relationView} = await openRelationWorkspace()
    const target = designDialog.findAll('.el-table__body-wrapper tbody tr').find(row => row.text().includes('Orphaned endpoint'))
    await target!.trigger('click')
    await flushPromises()
    await designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))!.trigger('click')
    await flushPromises()
    const editor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    const cascade = editor.findAllComponents(FieldSelect).at(-1)
    expect(cascade).toBeTruthy()
    cascade!.getComponent(ElSelect).vm.$emit('update:modelValue', 1)
    await flushPromises()
    await editor.findAll('button').find(button => button.text() === '保存')!.trigger('click')
    await flushPromises()
    expect(relationView.getEditingPatch('RL3')).toBeTruthy()
    expect(relationView.getEditingRow('RL3')?.['IsCascadeDeletion']).toBe(1)
    expect(editor.text()).toContain('关系端点目录缺失')
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
  })

  it.each(['reset', 'rename', 'partial'])('keeps the relation draft when endpoint evidence changes during field lookup (%s)', async mode => {
    const {designDialog, dataSet, relationView} = await openRelationWorkspace()
    await designDialog.findAll('button').find(button => button.text() === '新增')!.trigger('click')
    await flushPromises()
    const editor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    await fillNewRelationDialog(editor, 'Endpoint evidence')
    const save = editor.findAll('button').find(button => button.text() === '保存')!
    await vi.waitFor(() => expect(save.element.hasAttribute('disabled')).toBe(false))
    const rowId = String(relationView.getSelectedValues()[0])
    const endpoints = dataSet.getView(DATABASE_CATALOG_TABLE_MODEL, 'relationEndpoints')!
    const fields = dataSet.getView(DATABASE_CATALOG_FIELD_MODEL, 'relationEndpointFields')!
    const read = fields.setFilter.bind(fields)
    const intercepted = vi.spyOn(fields, 'setFilter').mockImplementationOnce(async filter => {
      const result = await read(filter)
      if (mode === 'reset') endpoints.resetState()
      if (mode === 'rename') endpoints.rows[0]!['tblname'] = 'Changed'
      if (mode === 'partial') vi.spyOn(fields, 'isCompleteResult').mockReturnValue(false)
      return result
    })
    await save.trigger('click')
    await flushPromises()
    await flushPromises()
    expect(intercepted).toHaveBeenCalledOnce()
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
    expect(relationView.dirtyTracking.isPendingCreate(rowId)).toBe(true)
    expect(editor.text()).toContain('关系端点')
  })

  it('rejects a structural save when the formal endpoint directory is already Loading', async () => {
    const {wrapper, designDialog, dataSet, relationView} = await openRelationWorkspace()
    await designDialog.findAll('button').find(button => button.text() === '新增')!.trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    let editor = body.findAll('.el-dialog').at(-1)!
    await fillNewRelationDialog(editor, 'Loading endpoint check')
    await vi.waitFor(() => expect(editor.findAll('button').find(button => button.text() === '保存')?.element.hasAttribute('disabled')).toBe(false))
    const rowId = String(relationView.getSelectedValues()[0])
    const endpoints = dataSet.getView(DATABASE_CATALOG_TABLE_MODEL, 'relationEndpoints')!
    const owner = http as unknown as {executeRequest: (config: RequestConfig) => Promise<HttpResponse<unknown>>}
    const originalExecute = owner.executeRequest.bind(http)
    let release!: () => void, markStarted!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const started = new Promise<void>(resolve => {markStarted = resolve})
    let hold = true
    owner.executeRequest = async config => {
      const response = await originalExecute(config)
      const request = config as {url?: string; data?: {Table?: Array<{Name?: string; Filter?: unknown}>}}
      const filter = request.data?.Table?.find(table => table.Name === DATABASE_CATALOG_TABLE_MODEL)?.Filter
      if (hold && request.url === '/api/DataOperation/GetData' && JSON.stringify(filter).includes('T1') && JSON.stringify(filter).includes('T3')) {
        hold = false
        markStarted()
        await gate
      }
      return response
    }
    try {
      const pendingDirectory = endpoints.setFilter(DataViewFilter.condition({field: endpoints.primaryKey, operator: 'in', value: ['T1', 'T3']}).toJSON())
      await started
      expect(endpoints.requestState).toBe(RequestState.Loading)
      await editor.findAll('button').find(button => button.text() === '保存')!.trigger('click')
      await flushPromises()
      editor = body.findAll('.el-dialog').at(-1)!
      expect(endpoints.requestState).toBe(RequestState.Loading)
      expect(relationView.dirtyTracking.isPendingCreate(rowId)).toBe(true)
      expect(editor.text()).toContain('关系端点目录正在读取')
      expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
      release()
      await pendingDirectory
    } finally {
      release()
      owner.executeRequest = originalExecute
      expect(wrapper.findComponent(TableRelationDialog).exists()).toBe(true)
    }
  })

  it('rejects a structural save when a formally returned endpoint field is unreadable', async () => {
    const load = vi.spyOn(LowcodeDatabaseTableView, 'loadCatalog')
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    const dataSet = await load.mock.results[0]?.value
    if (!dataSet) throw new Error('真实页面未装配目录 DataSet')
    const designDialog = await openTableDesignOnTable(wrapper, 'Orders')
    http.hiddenFieldsByModel[DATABASE_CATALOG_FIELD_MODEL] = ['enname']
    const relationsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '关系')
    expect(relationsTab).toBeTruthy()
    await relationsTab!.trigger('click')
    await flushPromises()
    await flushPromises()
    const relationView = dataSet.getView(DATABASE_CATALOG_RELATION_MODEL, DATABASE_CATALOG_RELATION_TABLE_VIEW)!
    await designDialog.findAll('button').find(button => button.text() === '新增')!.trigger('click')
    await flushPromises()
    const editor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    await fillNewRelationDialog(editor, 'Unreadable endpoint field')
    await vi.waitFor(() => expect(editor.findAll('button').find(button => button.text() === '保存')?.element.hasAttribute('disabled')).toBe(false))
    const rowId = String(relationView.getSelectedValues()[0])
    await editor.findAll('button').find(button => button.text() === '保存')!.trigger('click')
    await flushPromises()
    expect(relationView.dirtyTracking.isPendingCreate(rowId)).toBe(true)
    expect(editor.text()).toContain('关系端点字段目录不可读')
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
  })

  it('refuses to save when relation structure changes while the endpoint query is pending', async () => {
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.push({
      rowid: 'RL-RACE', pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders', fkdbid: 'DB2', fktbid: 'T2',
      fktable: 'Other', rlname: 'Race relation',
      RelshipExp: DataViewFilterCodec.serializeStored(DataViewFilter.condition({
        field: 'Other.Id', operator: 'eq', value: {Type: 'GetTableField', Field: 'Orders.Id'},
      })), IsCascadeDeletion: 0,
    })
    const {wrapper, designDialog, dataSet, relationView} = await openRelationWorkspace()
    const target = designDialog.findAll('.el-table__body-wrapper tbody tr').find(row => row.text().includes('Race relation'))
    expect(target).toBeTruthy()
    await target!.trigger('click')
    await flushPromises()
    await designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))!.trigger('click')
    await flushPromises()
    const editor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    const cascade = editor.findAllComponents(FieldSelect).at(-1)
    expect(cascade).toBeTruthy()
    cascade!.getComponent(ElSelect).vm.$emit('update:modelValue', 1)
    await flushPromises()

    const endpointView = dataSet.getView(DATABASE_CATALOG_TABLE_MODEL, 'relationEndpoints')!
    const owner = http as unknown as {executeRequest: (config: RequestConfig) => Promise<HttpResponse<unknown>>}
    const originalExecute = owner.executeRequest.bind(http)
    let release!: () => void, markStarted!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const started = new Promise<void>(resolve => {markStarted = resolve})
    let hold = true
    owner.executeRequest = async config => {
      const response = await originalExecute(config)
      const request = config as {url?: string; data?: {Table?: Array<{Name?: string; Filter?: unknown}>}}
      const filter = request.data?.Table?.find(table => table.Name === DATABASE_CATALOG_TABLE_MODEL)?.Filter
      if (hold && request.url === '/api/DataOperation/GetData' && JSON.stringify(filter).includes('T1') && JSON.stringify(filter).includes('T2')) {
        hold = false
        markStarted()
        await gate
      }
      return response
    }
    try {
      await editor.findAll('button').find(button => button.text() === '保存')!.trigger('click')
      await started
      expect(endpointView.requestState).toBe(RequestState.Loading)
      const lateExpression = '{"late":"overlay changed during endpoint query"}'
      relationView.updateEditingValue('RL-RACE', 'RelshipExp', lateExpression)
      release()
      await flushPromises()
      await flushPromises()
      expect(relationView.getEditingRow('RL-RACE')?.['RelshipExp']).toBe(lateExpression)
      expect(relationView.getEditingRow('RL-RACE')?.['IsCascadeDeletion']).toBe(1)
      expect(relationView.getEditingPatch('RL-RACE')).toBeTruthy()
      expect(wrapper.findComponent(TableRelationDialog).exists()).toBe(true)
      expect(new DOMWrapper(document.body).findAll('.el-dialog').at(-1)?.text()).toContain('关系端点或表达式在校验期间已变化')
      expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
    } finally {
      release()
      owner.executeRequest = originalExecute
    }
  })

  it('does not let a name-only save submit structure added across its async boundary', async () => {
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.push({
      rowid: 'RL-NAME-RACE', pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders', fkdbid: 'DB2', fktbid: 'T2',
      fktable: 'Other', rlname: 'Legacy cross-database', RelshipExp: 'legacy expression payload', IsCascadeDeletion: 0,
    })
    const {designDialog, relationView} = await openRelationWorkspace()
    const target = designDialog.findAll('.el-table__body-wrapper tbody tr').find(row => row.text().includes('Legacy cross-database'))
    expect(target).toBeTruthy()
    await target!.trigger('click')
    await flushPromises()
    await designDialog.findAll('button').find(button => button.text() === '编辑' && !button.element.hasAttribute('disabled'))!.trigger('click')
    await flushPromises()
    const editor = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    await editor.find('input[placeholder="请输入关系名称"]').setValue('Renamed only')
    await flushPromises()
    const saveClick = editor.findAll('button').find(button => button.text() === '保存')!.trigger('click')
    const lateExpression = '{"late":"structure added after name-only validation"}'
    relationView.updateEditingValue('RL-NAME-RACE', 'RelshipExp', lateExpression)
    await saveClick
    await flushPromises()
    expect(relationView.getEditingRow('RL-NAME-RACE')?.['rlname']).toBe('Renamed only')
    expect(relationView.getEditingRow('RL-NAME-RACE')?.['RelshipExp']).toBe(lateExpression)
    expect(relationView.getEditingPatch('RL-NAME-RACE')).toBeTruthy()
    expect(http.rows[DATABASE_CATALOG_RELATION_MODEL]?.find(row => row['rowid'] === 'RL-NAME-RACE'))
      .toMatchObject({rlname: 'Legacy cross-database', RelshipExp: 'legacy expression payload'})
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
  })

  it('keeps the page dialog locked after an unknown write and verifies the capture without a second POST', async () => {
    const {wrapper, designDialog, relationView} = await openRelationWorkspace()
    await designDialog.findAll('button').find(button => button.text() === '新增')!.trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    let editor = body.findAll('.el-dialog').at(-1)!
    await fillNewRelationDialog(editor, 'Unknown relation')
    await vi.waitFor(() => expect(editor.findAll('button').find(button => button.text() === '保存')?.element.hasAttribute('disabled')).toBe(false))
    const rowId = String(relationView.getSelectedValues()[0])
    const requestOwner = http as unknown as {executeRequest: (config: RequestConfig) => Promise<HttpResponse<unknown>>}
    const originalExecute = requestOwner.executeRequest.bind(http)
    let loseReceipt = true
    requestOwner.executeRequest = async config => {
      const response = await originalExecute(config)
      const request = config as {url?: string}
      if (loseReceipt && request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') {
        loseReceipt = false
        throw new Error('关系提交已到达服务，但客户端未收到回执')
      }
      return response
    }
    try {
      await editor.findAll('button').find(button => button.text() === '保存')!.trigger('click')
      await flushPromises()
      await flushPromises()
      editor = body.findAll('.el-dialog').at(-1)!
      expect(relationView.hasUnconfirmedSave).toBe(true)
      expect(relationView.dirtyTracking.isPendingCreate(rowId)).toBe(true)
      expect(editor.text()).toContain('核验保存结果')
      expect(editor.findAll('button').find(button => button.text() === '取消')?.element.hasAttribute('disabled')).toBe(true)
      const postsBeforeVerify = http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD').length
      await editor.findAll('button').find(button => button.text() === '核验保存结果')!.trigger('click')
      await flushPromises()
      await flushPromises()
      expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(postsBeforeVerify)
      expect(relationView.hasUnconfirmedSave).toBe(false)
      expect(relationView.dirtyTracking.isPendingCreate(rowId)).toBe(false)
      expect(wrapper.findComponent(TableRelationDialog).exists()).toBe(false)
    } finally {
      requestOwner.executeRequest = originalExecute
    }
  })

  it('loads endpoint field denial from the actual relation query permission response', async () => {
    http.deniedFieldsByModel[DATABASE_CATALOG_RELATION_MODEL] = ['pktable']
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.push({
      rowid: 'RL3', pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders', fkdbid: 'DB1', fktbid: 'T3',
      fktable: 'LineItems', rlname: 'Orders to LineItems', RelshipExp: relationFilter('existing'), IsCascadeDeletion: 0,
    })
    const {relationView} = await openRelationWorkspace()
    expect(relationView.requestState).toBe(RequestState.Loaded)
    const original = relationView.rows.find((row: DataRow) => relationView.getPkKey(row) === 'RL3')!
    expect(relationView.fieldAccess(original, 'pktable').write).toBe('denied')
    expect(relationView.getEditingPatch('RL3')).toBeUndefined()
    expect(relationView.getEditingRow('RL3')).toMatchObject({pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders',
      fkdbid: 'DB1', fktbid: 'T3', fktable: 'LineItems'})
  })

  it('binds peer selection to a paged same-database DataView that excludes the current table', async () => {
    for (let index = 1; index <= 24; index++) http.rows[DATABASE_CATALOG_TABLE_MODEL]!.push({
      rowid: `T-PEER-${index}`, dbid: 'DB1', tblname: `Peer${index}`, tbldesc: '', schemaName: 'dbo', status: 1,
    })
    const {designDialog, dataSet, relationView} = await openRelationWorkspace()
    const addRelation = designDialog.findAll('button').find(button => button.text() === '新增')
    await addRelation!.trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    const peerField = dialog.findComponent(FieldSelect)
    expect.soft(peerField.exists()).toBe(true)
    const peers = dataSet.getView(DATABASE_CATALOG_TABLE_MODEL, 'relationPeers')
    expect.soft(peers).toBeTruthy()
    if (!peers) return
    expect.soft(peerField.props('field')).toBe('pktbid')
    expect.soft(peerField.props('optionDataViewKey')).toBe(buildDataViewKey(
      DATABASE_CATALOG_TABLE_MODEL, 'relationPeers', DATABASE_TABLE_VIEW_SCENARIO_ID,
    ))
    expect.soft(peerField.props('optionDataMember')).toBe('rows')
    expect.soft(peerField.props('options')).toBeUndefined()
    expect(peers.queryConfig.allPages).toBe(false)
    expect(peers.total).toBeGreaterThan(peers.rows.length)
    expect(peers.rows.length).toBeLessThanOrEqual(peers.pageSize)
    expect(peers.rows.every((row: DataRow) => row['dbid'] === 'DB1' && peers.getPkKey(row) !== 'T1')).toBe(true)
    const request = http.requests.filter(item => item.url === '/api/DataOperation/GetData').find(item => {
      const data = item.data as {Table?: Array<{Name?: string; Filter?: unknown}>}
      return data.Table?.some(table => table.Name === DATABASE_CATALOG_TABLE_MODEL && JSON.stringify(table.Filter).includes('T1'))
    })
    expect(request).toBeTruthy()
    peers.page = 2
    await peers.refresh()
    expect(peers.rows.every((row: DataRow) => row['dbid'] === 'DB1' && peers.getPkKey(row) !== 'T1')).toBe(true)
    expect(relationView.getSelectedValues()).toHaveLength(1)
  })

  it('does not open a relation editor while its owning query is Loading', async () => {
    const {designDialog, relationView} = await openRelationWorkspace()
    const row = designDialog.findAll('.el-table__body-wrapper tbody tr').find(item => item.text().includes('Orders to Other'))
    expect(row).toBeTruthy()
    await row!.trigger('click')
    await flushPromises()
    const requestOwner = http as unknown as {executeRequest: (config: RequestConfig) => Promise<HttpResponse<unknown>>}
    const originalExecute = requestOwner.executeRequest.bind(http)
    let markStarted!: () => void
    let release!: () => void
    const started = new Promise<void>(resolve => {markStarted = resolve})
    const gate = new Promise<void>(resolve => {release = resolve})
    let holding = false
    requestOwner.executeRequest = async config => {
      const response = await originalExecute(config)
      const request = config as {url?: string; data?: {Table?: Array<{Name?: string}>}}
      if (!holding && request.url === '/api/DataOperation/GetData'
        && request.data?.Table?.some(table => table.Name === DATABASE_CATALOG_RELATION_MODEL)) {
        holding = true
        markStarted()
        await gate
      }
      return response
    }
    const pendingRefresh = relationView.refresh()
    await started
    try {
      expect(relationView.requestState).toBe(RequestState.Loading)
      const relationEditorOpen = () => new DOMWrapper(document.body).findAll('.el-dialog').some(dialog =>
        dialog.text().includes('新增表关系') || dialog.text().includes('编辑表关系'))
      const edit = designDialog.findAll('button').find(button => button.text() === '编辑')
      expect(edit).toBeTruthy()
      if (!edit!.element.hasAttribute('disabled')) {
        await edit!.trigger('click')
        await flushPromises()
      }
      expect(relationEditorOpen()).toBe(false)
      expect(relationView.hasEditingChanges()).toBe(false)
    } finally {
      release()
      await pendingRefresh
      requestOwner.executeRequest = originalExecute
    }
  })

  it('submits only the requested relation row through the real DataSet owner and preserves a JSON payload', async () => {
    const {dataSet, relationView} = await openRelationWorkspace()
    await relationView.addRowWithIdentity({field: 'rowid', value: 'REL-TARGET'}, {pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders',
      fkdbid: 'DB1', fktbid: 'T3', fktable: 'LineItems', rlname: 'Orders to LineItems',
      RelshipExp: genericJsonPayload('target'), IsCascadeDeletion: 0})
    await relationView.addRowWithIdentity({field: 'rowid', value: 'REL-OTHER'}, {pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders',
      fkdbid: 'DB1', fktbid: 'T3', fktable: 'LineItems', rlname: 'unrelated',
      RelshipExp: genericJsonPayload('other'), IsCascadeDeletion: 0})
    await dataSet.saveChanges({views: [{tableName: DATABASE_CATALOG_RELATION_MODEL,
      viewId: DATABASE_CATALOG_RELATION_TABLE_VIEW, ids: ['REL-TARGET']}]})

    const write = http.requests.find(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')
    const payload = write?.data as Array<{TableName?: string; CrudModel?: {Added?: Array<Record<string, unknown>>; Changed?: Array<Record<string, unknown>>}}>
    const relationAction = payload?.find(item => item.TableName === DATABASE_CATALOG_RELATION_MODEL)
    expect(relationAction?.CrudModel?.Added?.map(row => row['rowid'])).toEqual(['REL-TARGET'])
    expect(relationAction?.CrudModel?.Added?.[0]?.['RelshipExp']).toEqual(genericJsonPayload('target'))
    expect(relationView.dirtyTracking.isPendingCreate('REL-OTHER')).toBe(true)
  })

  it('preserves a relation pending row and generic JSON payload after a real query owner refusal', async () => {
    const {dataSet, relationView} = await openRelationWorkspace()
    await relationView.addRowWithIdentity({field: 'rowid', value: 'REL-REFUSED'}, {pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders',
      fkdbid: 'DB1', fktbid: 'T3', fktable: 'LineItems', rlname: 'Orders to LineItems',
      RelshipExp: genericJsonPayload('preserve-on-refusal'), IsCascadeDeletion: 0})
    http.rejectNextRelationSave = true
    await expect(dataSet.saveChanges({views: [{tableName: DATABASE_CATALOG_RELATION_MODEL,
      viewId: DATABASE_CATALOG_RELATION_TABLE_VIEW, ids: ['REL-REFUSED']}]})).rejects.toThrow('服务器拒绝关系保存')
    expect(relationView.dirtyTracking.isPendingCreate('REL-REFUSED')).toBe(true)
    expect(relationView.getEditingRow('REL-REFUSED')?.['RelshipExp']).toEqual(genericJsonPayload('preserve-on-refusal'))
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1)
  })

  it('keeps an unknown relation save capture for a generic JSON payload and does not send a second POST', async () => {
    const {dataSet, relationView} = await openRelationWorkspace()
    await relationView.addRowWithIdentity({field: 'rowid', value: 'REL-UNKNOWN'}, {pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders',
      fkdbid: 'DB1', fktbid: 'T3', fktable: 'LineItems', rlname: 'Orders to LineItems',
      RelshipExp: genericJsonPayload('unknown'), IsCascadeDeletion: 0})
    const requestOwner = http as unknown as {executeRequest: (config: RequestConfig) => Promise<HttpResponse<unknown>>}
    const originalExecute = requestOwner.executeRequest.bind(http)
    let loseResponse = true
    requestOwner.executeRequest = async config => {
      const response = await originalExecute(config)
      if (loseResponse && config.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') {
        loseResponse = false
        throw new Error('关系保存服务已受理但客户端未收到回执')
      }
      return response
    }
    await expect(dataSet.saveChanges({views: [{tableName: DATABASE_CATALOG_RELATION_MODEL,
      viewId: DATABASE_CATALOG_RELATION_TABLE_VIEW, ids: ['REL-UNKNOWN']}]})).rejects.toThrow('关系保存服务已受理但客户端未收到回执')
    const writesAfterUnknown = http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD').length
    expect(relationView.hasUnconfirmedSave).toBe(true)
    await expect(dataSet.saveChanges({views: [{tableName: DATABASE_CATALOG_RELATION_MODEL,
      viewId: DATABASE_CATALOG_RELATION_TABLE_VIEW, ids: ['REL-UNKNOWN']}]})).resolves.toMatchObject({success: true})
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(writesAfterUnknown)
    expect(relationView.hasUnconfirmedSave).toBe(false)
    expect(relationView.dirtyTracking.isPendingCreate('REL-UNKNOWN')).toBe(false)
    expect(http.rows[DATABASE_CATALOG_RELATION_MODEL]?.find(row => row['rowid'] === 'REL-UNKNOWN')?.['RelshipExp'])
      .toEqual(genericJsonPayload('unknown'))
    requestOwner.executeRequest = originalExecute
  })

  it('isolates a late relation query after switching the selected table', async () => {
    http.rows[DATABASE_CATALOG_RELATION_MODEL]!.push({
      rowid: 'RL3', pkdbid: 'DB1', pktbid: 'T1', pktable: 'Orders', fkdbid: 'DB1', fktbid: 'T3',
      fktable: 'LineItems', rlname: 'Orders.Id=LineItems.OrderId', IsCascadeDeletion: 0,
    })
    const {wrapper, designDialog, relationView} = await openRelationWorkspace()
    const requestOwner = http as unknown as {executeRequest: (config: RequestConfig) => Promise<HttpResponse<unknown>>}
    const originalExecute = requestOwner.executeRequest.bind(http)
    let markStarted!: () => void
    let release!: () => void
    const started = new Promise<void>(resolve => {markStarted = resolve})
    const gate = new Promise<void>(resolve => {release = resolve})
    let holding = false
    requestOwner.executeRequest = async config => {
      const response = await originalExecute(config)
      const request = config as {url?: string; data?: {Table?: Array<{Name?: string; Filter?: unknown}>}}
      const filter = JSON.stringify(request.data?.Table?.find(table => table.Name === DATABASE_CATALOG_RELATION_MODEL)?.Filter ?? '')
      if (!holding && request.url === '/api/DataOperation/GetData' && filter.includes('T1')) {
        holding = true
        markStarted()
        await gate
      }
      return response
    }
    const pendingOldQuery = relationView.refresh()
    await started
    try {
      const tableList = wrapper.findAllComponents(RendererTable).find(table => table.find('.el-table__body-wrapper').text().includes('LineItems'))
      const target = tableList?.findAll('.el-table__body-wrapper tbody tr').find(row => row.text().includes('LineItems'))
      expect(target).toBeTruthy()
      await target!.trigger('click')
      await flushPromises()
      await flushPromises()
      expect(relationView.rows.map((row: DataRow) => relationView.getPkKey(row))).toEqual(['RL3'])
      release()
      await pendingOldQuery
      await flushPromises()
      expect(relationView.rows.map((row: DataRow) => relationView.getPkKey(row))).toEqual(['RL3'])
    } finally {
      release()
      await pendingOldQuery
      requestOwner.executeRequest = originalExecute
    }
    expect(designDialog.findAll('input').some(input => (input.element as HTMLInputElement).value === 'LineItems')).toBe(true)
  })

  it('deletes selected table through confirm dialog and saveChanges', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    const tables = wrapper.findAllComponents(RendererTable)
    const tableList = tables[1]!
    const lineRow = tableList.findAll('.el-table__body-wrapper tbody tr').find(row => row.text().includes('LineItems'))
    expect(lineRow).toBeTruthy()
    await lineRow!.trigger('click')
    await flushPromises()
    await flushPromises()
    await pageButton(wrapper, '删除').trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const dialog = body.findAll('.el-dialog').at(-1)!
    expect(dialog.text()).toContain('确认删除表')
    expect(dialog.text()).toContain('LineItems')
    const confirm = dialog.findAll('button').find(button => button.text() === '删除')
    expect(confirm).toBeTruthy()
    await confirm!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('已删除')
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
    expect(tableList.find('.el-table__body-wrapper').text()).not.toContain('LineItems')
  })

  it('deletes selected view through confirm dialog and saveChanges', async () => {
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    const viewsTab = wrapper.findAll('.el-tabs__item').find(item => item.text() === '视图')
    await viewsTab!.trigger('click')
    await flushPromises()
    await flushPromises()
    const tables = wrapper.findAllComponents(RendererTable)
    const viewList = tables.find(table => table.find('.el-table__body-wrapper').text().includes('OrderView'))
    expect(viewList).toBeTruthy()
    await viewList!.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    await flushPromises()
    await enabledPageButton(wrapper, '删除').trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const dialog = body.findAll('.el-dialog').at(-1)!
    expect(dialog.text()).toContain('确认删除视图')
    expect(dialog.text()).toContain('OrderView')
    const confirm = dialog.findAll('button').find(button => button.text() === '删除')
    await confirm!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('已删除')
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
    expect(viewList!.find('.el-table__body-wrapper').text()).not.toContain('OrderView')
  })

  it('copies selected table through copy dialog and saveChanges', async () => {
    http.allowAddByModel.add(DATABASE_CATALOG_FIELD_MODEL)
    const wrapper = await open(DATABASE_TABLE_VIEW_SCENARIO_ID)
    await selectDatabase(wrapper)
    const tables = wrapper.findAllComponents(RendererTable)
    await tables[1]!.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    await flushPromises()
    await pageButton(wrapper, '复制').trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    expect(body.text()).toContain('复制表')
    expect(body.text()).toContain('源表')
    expect(body.text()).toContain('Orders')
    const copyForm = wrapper.findAllComponents(RendererForm).find(item =>
      item.props('dataViewKey') === buildDataViewKey(
        DATABASE_CATALOG_COMMAND_INPUT_TABLE,
        DATABASE_CATALOG_COPY_INPUT_VIEW,
        DATABASE_TABLE_VIEW_SCENARIO_ID,
      ))
    expect(copyForm).toBeTruthy()
    const nameInput = body.find('input[placeholder="请输入新表名"]')
    await nameInput.setValue('OrdersCopy')
    const descInput = body.find('textarea[placeholder="请输入描述"]')
    await descInput.setValue('复制订单')
    const save = body.findAll('button').find(button => button.text() === '保存')
    expect(save).toBeTruthy()
    await save!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('表已复制')
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
    expect(wrapper.text()).toContain('OrdersCopy')
  })
})
