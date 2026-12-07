import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {computed, defineComponent, h, ref, shallowRef} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import {flushPromises, mount} from '@vue/test-utils'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import ElementPlus from 'element-plus'
import {DataSet, DataViewFilter, isDataRow, type DataRow, type DataView, type DataViewFilterTree, type DataViewNewRowIdentity} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {LOWCODE_APPLICATION_CATALOG_FORM_KEY, LowcodeDesignFileUpload} from '@/platform-adapters/api'
import {FieldText, sanitizeRichTextHtml} from '@spark-appworks/spark-component'
import {BLUEPRINT_AI_REJECTED} from '@/views/features/application/application-function-management/ui/application-function-page-contract'
import {BLUEPRINT_DATA_SPACE_CATALOG_KEY} from '@/platform-adapters/project/blueprint-workspace/blueprint-binding-catalog'
import {BlueprintWorkspaceDataView, type BlueprintModuleCreateCandidate} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/lowcode-data-space-runtime'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import * as BlueprintDocument from '@/platform-adapters/resources/application/project-blueprint-document'
import {LowcodeDictionary} from '@/platform-adapters/resources/structured-config/dictionary/resource'
import {catalogField, createDimensionRuntime} from '../../../../runtime/application/dimension/dimension.fixture'
import {useApplicationFunctionPage} from '@/views/features/application/application-function-management/ui/use-application-function-page'
import ApplicationFunctionPage from '@/views/features/application/application-function-management/ui/application-function-page.vue'
import {getVuePageOptions} from '@/registries/vue-page-registry'

let capturedPage: ReturnType<typeof useApplicationFunctionPage> | undefined
vi.mock('@/services/sse-events', async importOriginal => ({
  ...await importOriginal<typeof import('@/services/sse-events')>(),
  onPageConfigChange: () => () => {},
}))
function readPageInstance(): ReturnType<typeof useApplicationFunctionPage> {
  if (!capturedPage) throw new Error('page fixture did not mount')
  return capturedPage
}
vi.mock('@/views/features/application/application-function-management/ui/use-application-function-page', async importOriginal => {
  const actual = await importOriginal<typeof import('@/views/features/application/application-function-management/ui/use-application-function-page')>()
  return {...actual, useApplicationFunctionPage: () => {
    capturedPage = actual.useApplicationFunctionPage()
    return capturedPage
  }}
})
type BlueprintReceiptFixture = {hostRows:DataRow[];desktopRows:DataRow[];readDesktop?:()=>DataRow[];remapHost?:boolean;loseDesktop?:boolean}
const fixtureState = vi.hoisted(() => {
  const versionRead: {before?: (() => Promise<void>) | undefined} = {}
  return {versionRead, versionHidden: new Array<string>(), failVersionRead:false,loseVersionReply:false,remapVersionKey:false,desktopReceipt:undefined as BlueprintReceiptFixture|undefined,current: undefined as unknown, execution: 'EXECUTION', createChild: 'disabled' as 'enabled' | 'disabled',
  patchRows: undefined as undefined | ((rows: DataRow[]) => void), dimension: undefined as undefined | (() => Promise<DataSet>),
  catalogModels: [] as DataRow[], catalogFields: [] as DataRow[], ledgerRows: [] as DataRow[], applications: undefined as DataRow[] | undefined}
})
const aiRunner = vi.hoisted(() => ({run: vi.fn<(message: string, signal?: AbortSignal) => Promise<string>>()}))
vi.mock('@/platform-adapters/resources/shared/ai-data-entry-host', () => ({AiDataEntryHost: class {
  createDraftRunner() {return aiRunner}
}}))
vi.mock('@/views/features/application/application-function-management/ui/blueprint-state/useDevState', () => ({useDevState: () => fixtureState.current,
  BLUEPRINT_NODE_STATUS_SCENARIO_ID: 'FB291E325272007AEED8921C28B93CFD',
  BLUEPRINT_APPLICATION_MEMBER_SCENARIO_ID: '0C70F74793F9E858B71E0DBDEC784D57',
  BLUEPRINT_DIMENSION_DESIGN_SCENARIO_ID: '88A4D51B01702C3856F4632E234BF34B',
  BLUEPRINT_DIMENSION_LEDGER_SCENARIO_ID: '07D264520034366B1DA25CEE5358E502'}))
vi.mock('@spark-appworks/spark-app', async importOriginal => {
  const actual = await importOriginal<typeof import('@spark-appworks/spark-app')>()
  return {...actual, useSystemPageDirtySource: vi.fn()}
})
// 共享的 dev-system 数据空间选择器与内容设计器另有专测；此处以替身复现其合同：暂存 conid 覆盖后发出 sceneChosen。
const sceneChoice = vi.hoisted(() => ({next: ''}))
vi.mock('@/views/features/application/application-function-management/ui/blueprint-data-space/NodeDataSpaceBinding.vue', async () => {
  const {defineComponent: define, h: render} = await import('vue')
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
vi.mock('@/platform-adapters/data-space/lowcode-data-space-runtime', () => ({
  loadLowcodeRuntimeScenario: vi.fn(),
  readLowcodeExecutionProject: () => {
    const projectId = fixtureState.execution
    return {projectId, assertCurrent: () => {
      if (projectId !== fixtureState.execution) throw new Error('执行应用已切换')
    }}
  },
}))

const CATALOG = LOWCODE_APPLICATION_CATALOG_FORM_KEY
const DIMENSION = '88A4D51B01702C3856F4632E234BF34B'
const LEDGER = '07D264520034366B1DA25CEE5358E502'
const TARGET = 'EXECUTION'
const NAVIGATION = 'BLUEPRINT-PAGE'
const HOST_FIELDS = ['rowid', 'prowid', 'dataSetId', 'DataName', 'ValParamName', 'TextParamName', 'selectValParam', 'selectTextParam', 'selectPid']
const NODE_FIELDS = ['rowid', 'SysId', 'prowid', 'FunOrderValue', 'name', 'FunName', 'funCode', 'conType', 'NavigationUrl', 'memo', 'status',
  'personCharge', 'NavigationImageWxz', 'MobileUrl', 'NavigationType', 'ChildItemLocation', 'NavigationShowType', 'HorizontalAlignment',
  'IsShowAtNav', 'IsShowChildItem', 'BeginGroup', 'conid', 'htmlDesc']
const VERSION_FIELDS = ['rowid', 'prowid', 'VersionName', 'desc']
const datasets: DataSet[] = []
let createdRows = 0
const disposals: Array<() => void> = []
afterEach(() => {
  disposals.splice(0).forEach(dispose => dispose())
  datasets.splice(0).forEach(dataSet => {if (!dataSet.destroyed) dataSet.destroy()})
})
beforeEach(() => {fixtureState.versionRead.before=undefined;fixtureState.versionHidden=[];fixtureState.failVersionRead=false;fixtureState.loseVersionReply=false;fixtureState.remapVersionKey=false;fixtureState.desktopReceipt=undefined;fixtureState.execution = 'EXECUTION'; fixtureState.createChild = 'disabled'; fixtureState.patchRows = undefined; fixtureState.dimension = undefined; fixtureState.catalogModels = []; fixtureState.catalogFields = []; fixtureState.ledgerRows = []; fixtureState.applications = undefined; vi.mocked(loadLowcodeRuntimeScenario).mockReset(); aiRunner.run.mockReset()})

function matches(row: DataRow, filter: unknown, context: Readonly<Record<string, unknown>> = {}): boolean {
  if (!isDataRow(filter)) return true
  const conditions = filter['conditions'] ?? filter['filters']
  if (Array.isArray(conditions)) return filter['logic'] === 'or'
    ? conditions.some(condition => matches(row, condition, context))
    : conditions.every(condition => matches(row, condition, context))
  if (typeof filter['field'] !== 'string') return true
  const raw = filter['value']
  const actual = row[filter['field']], expected = isDataRow(raw) && raw['Type'] === 'GetInputParam' ? context[String(raw['ParamName'])]
    : isDataRow(raw) && raw['Type'] === 'GetConstValue' ? raw['Value'] : raw
  if (filter['operator'] === 'in') return Array.isArray(expected) && expected.includes(actual)
  if (filter['operator'] === 'ne') return actual !== expected
  if (filter['operator'] === 'is-null') return actual === null || actual === undefined
  if (filter['operator'] === 'is-empty') return actual === undefined || actual === null || actual === ''
  return actual === expected
}

type PagedataColumn = Readonly<{name: string; type?: string; pattern?: string; patternMessage?: string; computeExpression?: string}>
type PagedataView = Readonly<{autoLoad?: boolean; queryConfig?: {fields?: string[]}; filterExpression?: unknown; scopeFilter?: DataViewFilterTree}>
type PagedataTable = Readonly<{modelBinding: {modelId: string; modelName: string}; columns?: PagedataColumn[]; views: Record<string, PagedataView>}>
const readPagedata = (path: string): {tables: Record<string, PagedataTable>} => JSON.parse(readFileSync(resolve(process.cwd(), path), 'utf8'))
const blueprintPagedata = readPagedata('config/pages/application/project-blueprint/pagedata.json')
const applicationPagedata = readPagedata('config/pages/application/application-manager/pagedata.json')
const ledgerPagedata = readPagedata('config/pages/structured-config/dimension-ledger/pagedata.json')
const NUMBER_FIELDS = ['FunOrderValue', 'IsOutput', 'IsPKey', 'lingma_sys_is_delete']
/** 正式 pagedata 表：视图投影与过滤引用的字段为模型列，pagedata 计算列追加其后。 */
function pagedataTable(table: PagedataTable) {
  const computed = (table.columns ?? []).filter(column => column.computeExpression)
  const fields = new Set(['rowid'])
  for (const view of Object.values(table.views)) {
    view.queryConfig?.fields?.forEach(field => fields.add(field))
    for (const match of JSON.stringify(view.filterExpression ?? {}).matchAll(/"field":"([^"]+)"/g)) if (match[1]) fields.add(match[1])
  }
  return {modelBinding: table.modelBinding, views: table.views, columns: [...[...fields].filter(name => !computed.some(column => column.name === name))
    .map(name => ({name, type: NUMBER_FIELDS.includes(name) ? 'number' : 'string', isPrimaryKey: name === 'rowid'})), ...computed]}
}
function bindAllViews(dataSet: DataSet, source: Record<string, PagedataTable>, table: string, rows: DataRow[]) {
  for (const viewId of Object.keys(source[table]!.views)) bindRows(dataSet.getView(table, viewId)!, rows)
}
const CATALOG_MODEL_TABLES = ['Base_DataModel', 'Base_DataModel_Field'] as const
const SPACE_CATALOG = '90A82E287930A234FEC3E687C94A93EA'
const NAVIGATION_URL_RULE = blueprintPagedata.tables['Base_NavigationInfo']?.columns?.find(column => column.name === 'NavigationUrl')
const DICTIONARY_VIEWS = ['NavigationType', 'NavigationShowType_Content', 'NavChildrenLocation', 'Navigationposition', 'DataCatalogParamType',
  'Dict_Page_Popup', 'Dict_Desktop_AppType', 'DesktopStyle']

function catalogDataSet(numericFlags = false) {
  const tables: Record<string, unknown> = Object.fromEntries([
    {model: 'Base_Navigation_DataRelation', fields: HOST_FIELDS},
    {model: 'Base_AppSystemList', fields: ['rowid', 'AppName']},
    {model: 'Base_NavigationInfo', fields: NODE_FIELDS},
    {model: 'Base_Navigation_Desc_Version', fields: VERSION_FIELDS},
  ].map(({model, fields}) => {
    const navigation = model === 'Base_NavigationInfo'
    return [model, {modelBinding: {modelId: `${model}-ID`, modelName: model},
      columns: fields.map(name => ({name, type: name === 'FunOrderValue' || numericFlags && ['IsShowAtNav','IsShowChildItem','BeginGroup'].includes(name) ? 'number' : 'string', isPrimaryKey: name === 'rowid',
        ...(navigation && name === 'NavigationUrl' ? NAVIGATION_URL_RULE : {})})),
      views: {default: {autoLoad: false, ...(navigation
        ? {treeConfig: {idField: 'rowid', parentIdField: 'prowid', textField: 'FunName', rootParentValue: '000000'}} : {})},
      ...(navigation ? {savedProjectNodes: {autoLoad: false, queryConfig: {allPages: true, maxRows: 50000},
        filterExpression: {field: 'SysId', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'projectId'}}}} : {})}}]
  }))
  for (const table of CATALOG_MODEL_TABLES) tables[table] = pagedataTable(blueprintPagedata.tables[table]!)
  if(fixtureState.desktopReceipt){
    for(const table of ['Base_Navigation_DataRelation','Base_Desktop_System','Base_DataSet'])
      tables[table]=pagedataTable(blueprintPagedata.tables[table]!)
    const host = tables['Base_Navigation_DataRelation']
    if(isDataRow(host) && Array.isArray(host['columns']))host['columns'].push({name:'title',type:'string',isPrimaryKey:false})
  }
  const dataSet = DataSet.fromJson({scenarioId: CATALOG, tables})
  datasets.push(dataSet)
  return dataSet
}

function bindRows(view: DataView, rows: DataRow[], options: Readonly<{hidden?: readonly string[]; crud?: boolean; omitOutput?: readonly string[]; readRows?:()=>DataRow[]|Promise<DataRow[]>;remapAdded?:boolean|string;loseReply?:boolean}> = {}) {
  const hidden = options.hidden ?? []
  const crud = options.crud ? 'enabled' as const : 'disabled' as const
  const result = (selected: DataRow[]) => ({
    rows: selected.map(row => ({...row})), total: selected.length, countReported: true, resultPrimaryKey: 'rowid',
    assertIdentity: () => undefined,
    prepareNewRow: (data: DataRow) => ({...data, rowid: typeof data['rowid'] === 'string' && data['rowid'] ? data['rowid'] : `NEW-${++createdRows}`}),
    prepareNewRowWithIdentity: (data: DataRow, identity: DataViewNewRowIdentity) => {
      if (identity.field !== 'rowid' || Object.hasOwn(data, 'rowid')) throw new Error('fixture new-row identity mismatch')
      return {...data, [identity.field]: identity.value}
    },
    rowKey: (row: Readonly<DataRow>) => row['rowid'],
    fieldAccess: (_key: unknown, field: string) => ({
      read: hidden.includes(field) ? 'invisible' as const : 'visible' as const,
      write: hidden.includes(field) ? 'denied' as const : 'allowed' as const,
      component: 'editable' as const, required: false, writeMode: 'editable' as const,
    }),
    readFieldAccess: (_row: Readonly<DataRow>, field: string) => hidden.includes(field) ? 'invisible' as const : 'visible' as const,
    addActionState: () => crud, editActionState: () => 'enabled' as const,
    deleteActionState: () => crud, createChildActionState: () => fixtureState.createChild,
    viewActionState: () => 'enabled' as const,
  })
  type Save = NonNullable<Parameters<DataView['bindQueryExecutor']>[0]['save']>
  let lostReply:Awaited<ReturnType<Save>>|undefined
  let lostOnce=false
  const save = vi.fn(async (command: Parameters<Save>[0]) =>
    {
    if(lostReply)return lostReply
    const receipts=command.changes.map(change => {
      const changed = change.changes.changed ?? [], deleted = change.changes.deleted ?? []
      const added = (change.changes.added ?? []).map(row=>options.remapAdded?{...row,rowid:typeof options.remapAdded==='string'?options.remapAdded:'FORMAL-HOST'}:row)
      for (const patch of changed) {
        const row = rows.find(candidate => candidate['rowid'] === patch['rowid'])
        if (!row) throw new Error('test save target missing')
        Object.assign(row, patch)
      }
      for (const row of added) {
        const existing=rows.find(candidate=>candidate['rowid']===row['rowid'])
        if(existing)Object.assign(existing,row)
        else rows.push({...row})
      }
      for (const row of deleted) {
        const index = rows.findIndex(candidate => candidate['rowid'] === row['rowid'])
        if (index >= 0) rows.splice(index, 1)
      }
      return {metaName: change.identity.metaName, changed, added, deleted,
        changedFields: changed.map(row => Object.keys(row)), context: result(rows)}
    })
     if(options.loseReply&&!lostOnce){lostOnce=true;lostReply=receipts;throw Error('回执中断')}
     return receipts
    })
  view.bindQueryExecutor({queryColumns: target => target.columns.filter(column => !options.omitOutput?.includes(column.name)),
    executeQuery: async (_target, params) => {
      const parsed = params.filter === undefined ? undefined : DataViewFilter.parse(params.filter)
      if (parsed && !parsed.ok) throw new Error('fixture query filter is invalid')
      const filter = parsed?.value.bindInputParams(params.context ?? {}).toJSON()
      return result(((await options.readRows?.())??rows).filter(row => matches(row, filter, params.context ?? {})))
    }, save,
    hasUnconfirmedSave:()=>lostReply!==undefined,
    acknowledgeSave:()=>{lostReply=undefined;return undefined},
    appendQueryResult: (base, addition) => {
      const keys = new Set(base.rows.map(row => row['rowid']))
      return result([...base.rows, ...addition.rows.filter(row => !keys.has(row['rowid']))].map(row => ({...row})))
    }})
  return save
}

function optionDataSet(scenarioId: string, models: ReadonlyArray<{model: string; fields: readonly string[]; rows: DataRow[]; views?: Record<string, PagedataView>}>) {
  const dataSet = DataSet.fromJson({scenarioId, tables: Object.fromEntries(models.map(({model, fields, views}) => [model, {
    modelBinding: {modelId: `${model}-ID`, modelName: model},
    columns: fields.map(name => ({name, type: 'string', isPrimaryKey: name === 'rowid'})),
    views: views ?? {default: {autoLoad: false}}}]))})
  datasets.push(dataSet)
  for (const {model, rows} of models) bindRows(dataSet.getView(model)!, rows)
  return dataSet
}

async function setup(query: Record<string, string | string[] | undefined> = {}, hidden: readonly string[] = [],
  candidateLoaded?: (dataSet: DataSet) => Promise<void>, memberUserIds = 'USER-1, USER-2') {
  const ownerDataSet = catalogDataSet()
  const node = (row: DataRow): DataRow => ({...Object.fromEntries(NODE_FIELDS.map(field => [field, ''])), ...row})
  const rows: DataRow[] = [
    node({rowid: 'NODE-1', SysId: TARGET, prowid: '000000', FunOrderValue: 0, name: 'Root', FunName: 'Root', conType: 'Model', funCode: 'ROOT', memo: '', NavigationUrl: ''}),
    node({rowid: 'NODE-2', SysId: TARGET, prowid: 'NODE-1', FunOrderValue: 0, name: 'Child', FunName: 'Child', conType: 'Model', funCode: 'CHILD', memo: '', NavigationUrl: ''}),
    node({rowid: 'NODE-3', SysId: TARGET, prowid: 'NODE-2', FunOrderValue: 0, name: 'Grandchild', FunName: 'Grandchild', conType: 'Model', funCode: 'GRAND', memo: '', NavigationUrl: ''}),
    node({rowid: 'NODE-4', SysId: TARGET, prowid: 'NODE-3', FunOrderValue: 0, name: 'Leaf', FunName: 'Leaf', conType: 'Model', funCode: 'LEAF', memo: '', NavigationUrl: ''}),
  ]
  fixtureState.patchRows?.(rows)
  const view = ownerDataSet.getView('Base_NavigationInfo')!
  const save = bindRows(view, rows)
  bindRows(ownerDataSet.getView('Base_NavigationInfo', 'savedProjectNodes')!, rows)
  bindAllViews(ownerDataSet, blueprintPagedata.tables, 'Base_DataModel', fixtureState.catalogModels)
  bindAllViews(ownerDataSet, blueprintPagedata.tables, 'Base_DataModel_Field', fixtureState.catalogFields)
  const receiptFixture=fixtureState.desktopReceipt
  const receiptSaves=receiptFixture?{
    host:bindRows(ownerDataSet.getView('Base_Navigation_DataRelation','byNode')!,receiptFixture.hostRows,{crud:true,...(receiptFixture.remapHost?{remapAdded:true}:{})}),
    desktop:bindRows(ownerDataSet.getView('Base_Desktop_System','byNode')!,receiptFixture.desktopRows,{
      crud:true,...(receiptFixture.readDesktop?{readRows:receiptFixture.readDesktop}:{}),...(receiptFixture.loseDesktop?{loseReply:true}:{}),
    }),
  }:undefined
  if(receiptFixture)bindRows(ownerDataSet.getView('Base_DataSet','navHostDataSets')!,[])
  const versionRows: DataRow[] = [
    {rowid: 'VER-1', prowid: 'NODE-1', VersionName: 'Tester[2024-01-01 00:00:00] first', desc: '<p>v1<script>x()</script></p>'},
    {rowid: 'VER-OTHER', prowid: 'NODE-2', VersionName: 'other', desc: '<p>other</p>'},
  ]
  const versionSave = bindRows(ownerDataSet.getView('Base_Navigation_Desc_Version')!, versionRows, {
    crud: true, hidden: fixtureState.versionHidden, loseReply: fixtureState.loseVersionReply, remapAdded: fixtureState.remapVersionKey ? 'FORMAL-VERSION' : false, readRows: async () => {
      await fixtureState.versionRead.before?.()
      if (fixtureState.failVersionRead) throw new Error('隔离版本列表回读故障')
      return versionRows
    },
  })
  const spaceCatalogRows = ['SPACE-A', 'SPACE-B', 'SPACE-NEW', 'SPACE-FIRST', 'SPACE-LATER'].map(rowid => ({rowid, Name: '同名业务空间', sysid: 'ORIGINAL-APPLICATION'}))
  const statusScenario = 'FB291E325272007AEED8921C28B93CFD', memberScenario = '0C70F74793F9E858B71E0DBDEC784D57'
  const runtime = new PageRuntime({pageId: NAVIGATION, scenarioIds: [CATALOG, SPACE_CATALOG, LowcodeDictionary.editorScenarioId, statusScenario, memberScenario, DIMENSION, LEDGER],
    deferredScenarioIds: [statusScenario, memberScenario, DIMENSION, LEDGER],
    loadScenario: async scenarioId => {
      if (scenarioId === SPACE_CATALOG) {
        const catalog = optionDataSet(SPACE_CATALOG, [{model: 'Base_DataSet', fields: ['rowid', 'Name', 'sysid'], rows: spaceCatalogRows,
          views: {default: {autoLoad: false}, catalog: {autoLoad: false}}}])
        bindRows(catalog.getView('Base_DataSet', 'catalog')!, spaceCatalogRows)
        return catalog
      }
      if (scenarioId === LowcodeDictionary.editorScenarioId) {
        const dictionary = DataSet.fromJson({scenarioId, tables: {_Base_DictData: {modelBinding: {modelId: 'DICT-ID', modelName: '_Base_DictData'},
          columns: ['rowid', 'typeid', 'val', 'txt'].map(name => ({name, type: 'string', isPrimaryKey: name === 'rowid'})),
          views: Object.fromEntries([['default', {autoLoad: false}], ...DICTIONARY_VIEWS.map(viewId => [viewId, {autoLoad: false, valueField: 'val', labelField: 'txt',
            filterExpression: {field: 'typeid', operator: 'eq', value: viewId}}])])}}})
        datasets.push(dictionary)
        const dictionaryRows: DataRow[] = [{rowid: 'D1', typeid: 'NavigationType', val: '3', txt: '当前窗体'}]
        for (const viewId of DICTIONARY_VIEWS) bindRows(dictionary.getView('_Base_DictData', viewId)!, dictionaryRows)
        return dictionary
      }
      if (scenarioId === DIMENSION) {
        if (!fixtureState.dimension) throw new Error('fixture dimension scenario missing')
        return fixtureState.dimension()
      }
      if (scenarioId === LEDGER) {
        const ledger = DataSet.fromJson({scenarioId, tables: {Bil_Dimension_Set: pagedataTable(ledgerPagedata.tables['Bil_Dimension_Set']!)}})
        datasets.push(ledger)
        bindAllViews(ledger, ledgerPagedata.tables, 'Bil_Dimension_Set', fixtureState.ledgerRows)
        return ledger
      }
      if (scenarioId === statusScenario) return optionDataSet(statusScenario, [
        {model: '功能导航状态字典', fields: ['rowid', 'val', 'txt'], rows: [{rowid: 'S0', val: '0', txt: '规划'}, {rowid: 'S1', val: '1', txt: '开发'}]},
        {model: 'Base_UserInfo', fields: ['rowid', 'UserName'], rows: [
          {rowid: 'USER-1', UserName: 'Alice'}, {rowid: 'USER-2', UserName: 'Bob'}, {rowid: 'USER-X', UserName: 'Outsider'}]},
      ])
      if (scenarioId === memberScenario) return optionDataSet(memberScenario, [
        {model: 'Base_MainBody_RoleUser', fields: ['rowid', 'EntityPKValue', 'sysId', 'UserIdField', 'RoleIdField', 'CategoryID'],
          views: applicationPagedata.tables['Base_MainBody_RoleUser']!.views,
          rows: [
            {rowid: 'M1', EntityPKValue: TARGET, UserIdField: memberUserIds, RoleIdField: 'C80FF642A38841FF91D2953C4103E917', CategoryID: '1'},
            {rowid: 'M2', EntityPKValue: 'OTHER', UserIdField: 'USER-X', RoleIdField: 'C80FF642A38841FF91D2953C4103E917', CategoryID: '1'},
            {rowid: 'M3', EntityPKValue: TARGET, UserIdField: 'USER-X', RoleIdField: 'OTHER', CategoryID: '1'},
            {rowid: 'M4', EntityPKValue: TARGET, UserIdField: 'USER-X', RoleIdField: 'C80FF642A38841FF91D2953C4103E917', CategoryID: 'OTHER'},
          ]},
      ])
      return ownerDataSet
    }})
  await runtime.load()
  disposals.push(() => runtime.dispose())
  const owner = BlueprintWorkspaceDataView.forEditing(ownerDataSet, TARGET, {
    assertCurrent: () => {if (fixtureState.execution !== 'EXECUTION') throw new Error('owner执行应用已切换')},
    dataSpaceCatalog: () => runtime.resolveView(BLUEPRINT_DATA_SPACE_CATALOG_KEY),
  })

  const selectedNode = ref<{nodeId: string}>()
  const revision = ref(0), editingProject = ref('EXECUTION')
  const dataSpaceBinding = computed(() => {
    void revision.value
    const node = selectedNode.value
    if (!node || owner.nodeId !== node.nodeId || owner.projectId !== TARGET) return undefined
    return owner.dataSpaceBinding
  })
  const state = {
    get projectId() {return editingProject.value},
    blueprintWorkspaceDataView: shallowRef(owner), blueprintPageRuntime: shallowRef(runtime),
    selectedNode, externalDataViewRevision: revision,
    activePageId: ref(''), projectRevision: ref(0), aiToolApprovalPending: ref([]),
    hasPendingBlueprintWrite: () => false, hasUnconfirmedBlueprintWrite: () => false, allSaving: ref(false), pageIoBusy: ref(false),
    persistedDataSpaceId: computed(() => dataSpaceBinding.value?.persistedId ?? ''),
    sceneBindingPending: computed(() => dataSpaceBinding.value?.pending ?? false),
    blueprintNodeFieldAccess: (field: string) => ({read: owner.canRead(field), write: owner.canWrite(field)}),
    hasAnyDirty: computed(() => {void revision.value; return owner.dirty}),
    hasAnyFileDirty: ref(false), blueprintSaving: ref(false), editor: {dirtyScenarioIds: []}, project: {},
    openEditingProject: vi.fn(async ({projectId}: {projectId: string}) => {editingProject.value = projectId; return true}),
    loadBlueprintWorkspaceDataView: vi.fn(async () => owner),
    loadBlueprintLazyTreeFromDataView: vi.fn(async () => owner.loadProjectTreeLazy()),
    loadBlueprintChildrenFromDataView: vi.fn(async (nodeId: string) => {await owner.loadChildren(nodeId); revision.value++}),
    locateBlueprintNodeFromDataView: vi.fn(async (nodeId: string) => owner.locateNode(nodeId)),
    addBlueprintModuleNode: vi.fn(async (_parent: string | null, _fields?: Readonly<Record<string, string>>) => 'NODE-2'),
    saveBlueprintModuleCandidate: vi.fn(async (candidate: BlueprintModuleCreateCandidate) => String(await owner.saveModuleCandidate(candidate))),
    removeNodeByIdAndWait: vi.fn(async () => true),
    statusMessages: ref<Array<{text: string}>>([]),
    selectNodeById: vi.fn(async (nodeId: string) => {await owner.load(nodeId); selectedNode.value = {nodeId}}),
    refreshBlueprintTreeProjection: vi.fn(),
    notifyExternalDataViewChanged: () => {revision.value++},
    childCreateActionState: () => 'disabled',
    loadNavigationDictionaryOptions: vi.fn(async () => undefined),
  }
  fixtureState.current = state
  let loadCount = 0
  vi.mocked(loadLowcodeRuntimeScenario).mockImplementation(async () => {
    const dataSet = catalogDataSet()
    bindRows(dataSet.getView('Base_AppSystemList')!, fixtureState.applications ?? [{rowid: TARGET, AppName: 'Designed application'}], {hidden})
    if (++loadCount === 1 && candidateLoaded) await candidateLoaded(dataSet)
    return dataSet
  })
  capturedPage = undefined
  const router = createRouter({history: createMemoryHistory(), routes: [{
    path: '/apps/:projectId/:pathMatch(.*)*', component: ApplicationFunctionPage,
    meta: {systemPageIdentityState: 'resolved', nodeId: NAVIGATION},
  }]})
  const path = '/apps/EXECUTION/features/application/application-function-management/ui/application-function-page'
  await router.push({path, query: {__sparkNavigationId: NAVIGATION, ...query}})
  await router.isReady()
  const wrapper = mount(defineComponent({render: () => h(RouterView)}), {global: {
    plugins: [router, ElementPlus],
  }})
  disposals.push(() => wrapper.unmount())
  await flushPromises()
  return {page: readPageInstance(), state, owner, view, rows, spaceCatalogRows, save, wrapper, router, path, versionRows, versionSave, receiptSaves}
}

describe('application function page entry', () => {
  it('designs the execution application confirmed by the formal catalog without requiring a node', async () => {
    const {page, state} = await setup()
    expect(page.error.value).toBe('')
    expect(state.openEditingProject).toHaveBeenCalledWith({projectId: TARGET})
    expect(page.treeContext.value?.projectId).toBe(TARGET)
    expect(page.selectedNodeId.value).toBe('')
    expect(vi.mocked(loadLowcodeRuntimeScenario).mock.calls.every(([command]) => command.projectId === TARGET)).toBe(true)
  })

  it('ignores a legacy sysid query instead of designing another application', async () => {
    const {page, state} = await setup({sysid: 'ANOTHER-APP'})
    expect(page.error.value).toBe('')
    expect(state.openEditingProject).toHaveBeenCalledWith({projectId: TARGET})
  })

  it('uses the resolved formal navigation identity when an unambiguous route has no marker', async () => {
    const {page, state} = await setup({__sparkNavigationId: undefined})
    expect(page.error.value).toBe('')
    expect(state.openEditingProject).toHaveBeenCalledWith({projectId: TARGET})
  })

  it('rejects a query marker that disagrees with the resolved formal navigation identity', async () => {
    const {page, state} = await setup({__sparkNavigationId: 'FORGED-NAVIGATION'})
    expect(page.error.value).toContain('不匹配')
    expect(state.openEditingProject).not.toHaveBeenCalled()
    expect(vi.mocked(loadLowcodeRuntimeScenario)).not.toHaveBeenCalled()
  })

  it('honors deep-link location and tab without changing route identity on local selection', async () => {
    const {page, router} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    expect(page.error.value).toBe('')
    expect(page.activeTab.value).toBe('dataSpace')
    expect(page.selectedNodeId.value).toBe('NODE-1')
    const original = router.currentRoute.value.fullPath
    page.selectTab('basic')
    page.onNodeClick({rowid: 'NODE-2'})
    await flushPromises()
    expect(page.selectedNodeId.value).toBe('NODE-2')
    expect(router.currentRoute.value.fullPath).toBe(original)
  })

  it('loads the tree lazily by parent and locates a deep nodeId through its parent chain', async () => {
    const {page, owner, view} = await setup()
    expect(page.error.value).toBe('')
    expect(owner.isLazyTree).toBe(true)
    expect(view.rows.map(row => row['rowid']).sort()).toEqual(['NODE-1', 'NODE-2', 'NODE-3'])
    expect(owner.childrenLoaded('NODE-1')).toBe(true)
    expect(owner.childrenLoaded('NODE-2')).toBe(true)
    expect(owner.childrenLoaded('NODE-3')).toBe(false)
    page.onNodeExpand({rowid: 'NODE-2'})
    await flushPromises()
    expect(view.rows.map(row => row['rowid']).sort()).toEqual(['NODE-1', 'NODE-2', 'NODE-3', 'NODE-4'])
    expect(owner.childrenLoaded('NODE-3')).toBe(true)
    expect(page.expandedKeys.value).toContain('NODE-2')
  })

  it('prepares stage and member-scoped person options as deferred spaces of the same PageRuntime', async () => {
    const {page, state, wrapper} = await setup({nodeId: 'NODE-1'})
    expect(page.error.value).toBe('')
    expect(page.optionsReady.value).toBe(true)
    expect(page.peopleAvailable.value).toBe(true)
    expect(page.optionsError.value).toBe('')
    const runtime = state.blueprintPageRuntime.value
    expect(runtime.getDataSet('0C70F74793F9E858B71E0DBDEC784D57')?.getView('Base_MainBody_RoleUser')?.queryContext['appId']).toBe(TARGET)
    expect(runtime.resolveView(page.statusOptionViewKey)?.rows.map(row => row['val'])).toEqual(['0', '1'])
    expect(runtime.resolveView(page.personOptionViewKey)?.rows.map(row => row['rowid']).sort()).toEqual(['USER-1', 'USER-2'])
    const keys = wrapper.findAllComponents({name: 'FieldSelect'}).map(field => field.props('optionDataViewKey'))
    expect(keys).toEqual(expect.arrayContaining([page.statusOptionViewKey, page.personOptionViewKey]))
  })

  it('reports an application without members instead of offering the unfiltered user directory', async () => {
    const {page, state} = await setup({nodeId: 'NODE-1'}, [], undefined, '')
    expect(page.optionsReady.value).toBe(true)
    expect(page.peopleAvailable.value).toBe(false)
    expect(page.optionsError.value).toContain('尚无成员')
    expect(state.blueprintPageRuntime.value.resolveView(page.personOptionViewKey)?.rows).toEqual([])
  })

  it('locates a node outside the loaded layers and expands its ancestors', async () => {
    const {page, owner, view} = await setup({nodeId: 'NODE-4', blueprintTab: 'dataSpace'})
    expect(page.error.value).toBe('')
    expect(page.activeTab.value).toBe('dataSpace')
    expect(page.selectedNodeId.value).toBe('NODE-4')
    expect(view.rows.map(row => row['rowid']).sort()).toEqual(['NODE-1', 'NODE-2', 'NODE-3', 'NODE-4'])
    expect(page.expandedKeys.value).toEqual(expect.arrayContaining(['NODE-1', 'NODE-2', 'NODE-3']))
    expect(owner.childrenLoaded('NODE-3')).toBe(true)
  })

  it('saves the stage online alone and refuses it while other basic fields are pending', async () => {
    const {page, view, rows, save} = await setup({nodeId: 'NODE-1'})
    expect(page.error.value).toBe('')
    view.updateEditingValue('NODE-1', 'status', '1')
    await page.onStageChange()
    expect(save).toHaveBeenCalledTimes(1)
    expect(rows[0]?.['status']).toBe('1')
    expect(view.hasEditingChanges('NODE-1')).toBe(false)
    view.updateEditingValue('NODE-1', 'memo', 'draft memo')
    view.updateEditingValue('NODE-1', 'status', '2')
    await page.onStageChange()
    expect(save).toHaveBeenCalledTimes(1)
    expect(page.error.value).toContain('阶段只能单独在线保存')
  })

  it('creates root, sibling and child modules at the parent derived from the selected node', async () => {
    const {page, state} = await setup({nodeId: 'NODE-2'})
    expect(page.error.value).toBe('')
    page.addSiblingNode(); await flushPromises()
    page.addChildNode(); await flushPromises()
    page.addRootNode(); await flushPromises()
    expect(state.addBlueprintModuleNode.mock.calls.map(([parent]) => parent)).toEqual(['NODE-1', 'NODE-2', null])
  })

  it('stages a lazy-tree drop from fresh rows and keeps expanded parents loaded after the structural reload', async () => {
    const {page, owner, view} = await setup()
    page.onNodeExpand({rowid: 'NODE-2'})
    await flushPromises()
    await owner.moveNodeRelative({nodeId: 'NODE-3', targetNodeId: 'NODE-1', position: 'after'})
    expect(owner.dirty).toBe(true)
    expect(view.getEditingRow('NODE-3')?.['prowid']).toBe('000000')
    expect(view.rows.map(row => row['rowid']).sort()).toEqual(['NODE-1', 'NODE-2', 'NODE-3', 'NODE-4'])
    expect(owner.childrenLoaded('NODE-2')).toBe(true)
    owner.cancel()
    expect(owner.dirty).toBe(false)
  })

  it('keeps a lazily appended row whose parent is not loaded out of the root layer', async () => {
    const {owner, rows, view} = await setup()
    rows.push({rowid: 'NODE-ORPHAN', SysId: TARGET, prowid: 'NODE-GONE', FunOrderValue: 0, name: 'Orphan', FunName: 'Orphan', conType: 'Model', funCode: 'ORPHAN', memo: '', NavigationUrl: ''})
    await expect(owner.locateNode('NODE-ORPHAN')).rejects.toThrow('未读取到蓝图父节点')
    expect(view.rows.some(row => row['rowid'] === 'NODE-ORPHAN')).toBe(true)
    const tree = owner.treeProjection()
    expect(tree.nodeId).toBe('NODE-1')
    expect(JSON.stringify(tree)).not.toContain('NODE-ORPHAN')
  })

  it('appends a moved node under another parent without renumbering the published sibling', async () => {
    fixtureState.patchRows = rows => {rows[1]!['FunOrderValue'] = 10}
    const {owner, view} = await setup()
    await owner.moveNodeRelative({nodeId:'NODE-3', targetNodeId:'NODE-2', position:'after'})
    expect(view.getEditingPatch('NODE-2')).toBeUndefined()
    expect(view.getEditingPatch('NODE-3')).toEqual({prowid:'NODE-1', FunOrderValue:11})
  })

  it('queues a structural refresh behind an in-flight lazy expand so expanded children survive', async () => {
    fixtureState.createChild = 'enabled'
    const {owner, view} = await setup()
    const order: string[] = []
    const append = view.appendQueryRows.bind(view)
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const appendSpy = vi.spyOn(view, 'appendQueryRows').mockImplementationOnce(async options => {
      order.push('expand-start'); await gate; const result = await append(options); order.push('expand-end'); return result
    })
    const refresh = view.refresh.bind(view)
    const refreshSpy = vi.spyOn(view, 'refresh').mockImplementation(async () => {order.push('refresh'); return refresh()})
    const expanding = owner.loadChildren('NODE-3')
    await flushPromises()
    const adding = owner.addChildNode('NODE-1', {FunName: 'Added', name: 'Added', conType: 'Model', FunOrderValue: 9})
    await flushPromises()
    expect(order).toEqual(['expand-start'])
    release()
    await expanding
    await adding
    expect(order.indexOf('refresh')).toBeGreaterThan(order.indexOf('expand-end'))
    expect(owner.childrenLoaded('NODE-3')).toBe(true)
    appendSpy.mockRestore(); refreshSpy.mockRestore()
  })

  it.each([
    {name: 'missing', rows: []},
    {name: 'another application', rows: [{rowid: 'ANOTHER-APP', AppName: 'Other'}]},
    {name: 'ambiguous', rows: [{rowid: TARGET, AppName: 'A'}, {rowid: TARGET, AppName: 'B'}]},
  ])('refuses to design when the catalog does not confirm exactly the execution application: $name', async ({rows}) => {
    fixtureState.applications = rows
    const {page, state} = await setup()
    expect(page.error.value).toContain('未确认蓝图目标')
    expect(state.openEditingProject).not.toHaveBeenCalled()
    expect(page.treeContext.value).toBeUndefined()
  })

  it('refuses a catalog application whose identity cannot be read', async () => {
    const {page, state} = await setup({}, ['rowid'])
    expect(page.error.value).toContain('不可读')
    expect(state.openEditingProject).not.toHaveBeenCalled()
    expect(page.treeContext.value).toBeUndefined()
  })

  it('reports an invalid node without exposing the previous blueprint runtime', async () => {
    const {page} = await setup({nodeId: 'NODE-MISSING'})
    expect(page.error.value).toContain('未找到')
    expect(page.treeContext.value).toBeUndefined()
  })

  it('disposes late candidate runtimes after the execution application changes and never opens their target', async () => {
    let lateDataSet: DataSet | undefined
    const {page, state} = await setup({}, [], async dataSet => {
      lateDataSet = dataSet
      await Promise.resolve()
      fixtureState.execution = 'ANOTHER-EXECUTION'
    })
    expect(page.error.value).toContain('执行应用已切换')
    expect(state.openEditingProject).not.toHaveBeenCalled()
    expect(lateDataSet?.destroyed).toBe(true)
    expect(page.treeContext.value).toBeUndefined()
  })

  it('binds real fields to the owner runtime and only persists an explicit save; cancel restores the query baseline', async () => {
    const {page, state, owner, view, rows, save, wrapper, router, path} = await setup({nodeId: 'NODE-1'})
    expect(page.error.value).toBe('')
    const nameField = wrapper.findAllComponents(FieldText).find(field => field.props('dataField') === 'name')
    if (!nameField) throw new Error('native page name field did not bind')
    await nameField.get('input').setValue('Draft')
    await flushPromises()
    vi.useFakeTimers()
    try {await vi.advanceTimersByTimeAsync(1_600)}
    finally {vi.useRealTimers()}
    expect(view.getEditingRow('NODE-1')?.['name']).toBe('Draft')
    expect(rows[0]?.['name']).toBe('Root')
    expect(save).not.toHaveBeenCalled()
    expect(page.canCancelChanges.value).toBe(true)
    await router.push({path, query: {...router.currentRoute.value.query, nodeId: 'NODE-2'}})
    expect(router.currentRoute.value.query['nodeId']).toBe('NODE-1')
    page.cancelBlueprintChanges()
    await flushPromises()
    expect(nameField.get('input').element.value).toBe('Root')
    expect(state.hasAnyDirty.value).toBe(false)
    await nameField.get('input').setValue('Saved')
    await flushPromises()
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const originalSave = owner.save.bind(owner)
    const ownerSave = vi.spyOn(owner, 'save').mockImplementationOnce(async () => {await gate; await originalSave()})
    const saving = page.saveBlueprintChanges()
    expect(state.blueprintSaving.value).toBe(true)
    expect(page.canCancelChanges.value).toBe(false)
    await page.saveBlueprintChanges()
    expect(ownerSave).toHaveBeenCalledTimes(1)
    release()
    await saving
    expect(state.blueprintSaving.value).toBe(false)
    expect(save).toHaveBeenCalledTimes(1)
    expect(rows[0]?.['name']).toBe('Saved')
    expect(view.currentRow?.['name']).toBe('Saved')
    expect(state.hasAnyDirty.value).toBe(false)
  })
})

function aiDraft(name: string, kind = 'page') {
  return {navigationTitle: `Title ${name}`, capabilityName: name, description: `About ${name}`, kind, deliveryStatus: 'plan'}
}

/** 按标准字段路径写入页面输入 DataView（static-data，不参与正式保存）。 */
function typeInput(setupResult: Awaited<ReturnType<typeof setup>>, field: string, value: string): void {
  const {page, state} = setupResult
  const input = state.blueprintPageRuntime.value.resolveView(page.inputViewKey.value)
  expect(input?.dataTable?.resourceType).toBe('static-data')
  input?.updateEditingValue(page.inputRowId, field, value)
  page.touchInput()
}

function originalVersion(view: DataView | undefined, id: string): DataRow {
  const row = view?.rows.find(item => item['rowid'] === id)
  if (!row) throw new Error(`Missing fixture version ${id}`)
  return row
}

describe('application function page AI and prototype', () => {
  it('opens the tool workbench tab from a formal blueprint route', async () => {
    const {page, wrapper} = await setup({nodeId: 'NODE-1', blueprintTab: 'pageDesign'})
    expect(page.activeTab.value).toBe('pageDesign')
    expect(wrapper.find('.page-design-pane').exists()).toBe(true)
  })

  it('rejects a formally output grouping field whose write access is denied', async () => {
    const ds = catalogDataSet(), view = ds.getView('Base_NavigationInfo')!
    const rows: DataRow[] = [{rowid: 'ROOT', SysId: TARGET, prowid: '000000', FunOrderValue: 0, name: 'Root', FunName: 'Root', conType: 'Model', NavigationUrl: ''}]
    const save = bindRows(view, rows, {crud: true, hidden: ['BeginGroup']})
    const owner = new BlueprintWorkspaceDataView(ds, TARGET, () => undefined)
    await owner.loadProjectRecords()
    const access = view.newRowFieldAccess.bind(view)
    vi.spyOn(view, 'newRowFieldAccess').mockImplementation(field => field === 'BeginGroup'
      ? {...access(field), write: 'denied'} : access(field))
    await expect(owner.addRootModule()).rejects.toThrow('不允许新增字段 BeginGroup')
    expect(save).not.toHaveBeenCalled()
    expect(rows).toHaveLength(1)
  })

  it.each([
    {position: 'root', groupingOutput: false}, {position: 'child', groupingOutput: false},
    {position: 'root', groupingOutput: true}, {position: 'child', groupingOutput: true},
  ])('creates a $position module with numeric flags and grouping output=$groupingOutput', async ({position, groupingOutput}) => {
    fixtureState.createChild = 'enabled'
    const ds = catalogDataSet(true), view = ds.getView('Base_NavigationInfo')!
    const rows: DataRow[] = [{rowid: 'ROOT', SysId: TARGET, prowid: '000000', FunOrderValue: 0, name: 'Root', FunName: 'Root', conType: 'Model', NavigationUrl: ''}]
    const save = bindRows(view, rows, {crud: true, omitOutput: groupingOutput ? [] : ['BeginGroup']})
    const owner = new BlueprintWorkspaceDataView(ds, TARGET, () => undefined)
    await owner.loadProjectRecords()
    if (position === 'root') await owner.addRootModule({name: 'New', FunName: 'New'})
    else await owner.addModuleNode('ROOT', {name: 'New', FunName: 'New'})
    expect(save).toHaveBeenCalledTimes(1)
    if (groupingOutput) expect(rows.find(row => row['name'] === 'New')).toHaveProperty('BeginGroup', 0)
    else expect(rows.find(row => row['name'] === 'New')).not.toHaveProperty('BeginGroup')
    expect(rows.find(row => row['name'] === 'New')).not.toHaveProperty('NavigationType')
    expect(rows.find(row => row['name'] === 'New')).not.toHaveProperty('NavigationShowType')
    expect(rows.find(row => row['name'] === 'New')).toMatchObject({IsShowChildItem: 1, IsShowAtNav: position === 'root' ? 1 : 0})
  })

  it('merges only whitelisted AI fields into owner module creation', async () => {
    fixtureState.createChild = 'enabled'
    const {owner, rows} = await setup()
    await expect(owner.addModuleNode('NODE-1', {funCode: 'X'})).rejects.toThrow('不允许覆盖字段 funCode')
    await owner.addModuleNode('NODE-1', {FunName: 'AI Page', name: 'AiPage', memo: 'desc', status: 'plan', conType: 'Navitem'})
    expect(rows.find(row => row['name'] === 'AiPage')).toMatchObject({prowid: 'NODE-1', FunName: 'AI Page', memo: 'desc', status: 'plan', conType: 'Navitem'})
  })

  it('rejects invalid tree output and writes nothing on reject or cancel', async () => {
    const ctx = await setup({nodeId: 'NODE-1'})
    const {page, state} = ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx, 'requirement', 'build pages')
    expect(page.ai.treeAiRequirement.value).toBe('build pages')
    aiRunner.run.mockResolvedValueOnce('```json\n{"rows":[]}\n```')
    await page.ai.generateTreeAi()
    expect(page.error.value).toContain(BLUEPRINT_AI_REJECTED)
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(page.ai.treeAiOpen.value).toBe(true)
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows: [{...aiDraft('PageA'), extra: 1}]}))
    await page.ai.generateTreeAi()
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows: [aiDraft('PageA')]}))
    await page.ai.generateTreeAi()
    expect(page.error.value).toBe('')
    expect(page.ai.treeAiCandidateRows.value).toHaveLength(1)
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)?.rows).toHaveLength(1)
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiResultViewKey.value)?.rows).toHaveLength(1)
    expect(aiRunner.run.mock.calls[0]?.[0]).toContain('写入位置：Root')
    page.ai.cancelAi()
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)?.rows).toHaveLength(0)
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiResultViewKey.value)?.rows).toHaveLength(0)
    expect(state.addBlueprintModuleNode).not.toHaveBeenCalled()
    await flushPromises()
  })

  it('writes confirmed tree drafts under the selected parent and resumes after a partial failure', async () => {
    fixtureState.createChild = 'enabled'
    const ctx = await setup({nodeId: 'NODE-1'})
    const {page, state, rows} = ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx, 'requirement', 'two pages')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows: [aiDraft('PageA'), aiDraft('ModB', 'module')]}))
    await page.ai.generateTreeAi()
    const candidateIds=page.ai.treeAiCandidateRows.value.map(row=>String(row['candidateId']))
    const saveCandidate=state.saveBlueprintModuleCandidate
    const original=saveCandidate.getMockImplementation()
    if(!original)throw new Error('candidate saver missing')
    saveCandidate.mockImplementationOnce(original).mockRejectedValueOnce(new Error('denied'))
    await page.ai.confirmTreeAi()
    expect(page.error.value).toContain('1/2')
    expect(page.ai.treeAiCreated.value).toBe(1)
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiResultViewKey.value)?.rows.map(row=>row['status']))
      .toEqual(['已写入', '失败'])
    expect(rows.some(row=>row['name']==='PageA')).toBe(true)
    expect(rows.some(row=>row['name']==='ModB')).toBe(false)
    await page.ai.confirmTreeAi()
    expect(saveCandidate.mock.calls.map(([candidate])=>candidate.candidateId)).toEqual([candidateIds[0],candidateIds[1],candidateIds[1]])
    expect(rows.filter(row=>row['name']==='ModB')).toHaveLength(1)
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(page.notice.value).toContain('2')
    expect(page.expandedKeys.value).toContain('NODE-1')
    await flushPromises()
  })

  it('submits the exact candidate DataView tree row as the node payload', async () => {
    fixtureState.createChild='enabled'
    const ctx=await setup({nodeId:'NODE-1'})
    const {page,state,rows}=ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx,'requirement','exact row')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:[aiDraft('Original')]}))
    await page.ai.generateTreeAi()
    const candidate=page.ai.treeAiCandidateRows.value[0]!
    const candidateId=String(candidate['candidateId'])
    const candidateView=state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)!
    expect(candidateView.updateRowById(candidateId,{navigationTitle:'From DataView',capabilityName:'FromView',description:'Exact candidate payload'})).toBe(true)
    await page.ai.confirmTreeAi()
    expect(rows.filter(row=>row['rowid']===candidateId)).toHaveLength(1)
    expect(rows.find(row=>row['rowid']===candidateId)).toMatchObject({FunName:'From DataView',name:'FromView',memo:'Exact candidate payload'})
    expect(state.saveBlueprintModuleCandidate.mock.calls[0]?.[0]).toMatchObject({candidateId,
      fields:{FunName:'From DataView',name:'FromView',memo:'Exact candidate payload'}})
  })

  it('retries a lost AI candidate acknowledgement with the original identity and no duplicate', async () => {
    fixtureState.createChild='enabled'
    const ctx=await setup({nodeId:'NODE-1'})
    const {page,state,view,rows,save}=ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx,'requirement','one page')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:[aiDraft('AckLost')]}))
    await page.ai.generateTreeAi()
    const candidateId=String(page.ai.treeAiCandidateRows.value[0]?.['candidateId']??'')
    expect(candidateId).not.toBe('')
    const originalSave=save.getMockImplementation()
    if(!originalSave)throw new Error('fixture save missing')
    let unknown=false
    const unconfirmed=vi.spyOn(view,'hasUnconfirmedSave','get').mockImplementation(()=>unknown)
    save.mockImplementationOnce(async command=>{
      await originalSave(command)
      unknown=true
      throw Object.assign(new Error('ack lost'),{name:'RequestError'})
    })

    await page.ai.confirmTreeAi()
    expect(page.ai.treeAiPreview.value).toBeDefined()
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiResultViewKey.value)?.rows[0]?.['status']).toBe('结果未知')
    expect(rows.filter(row=>row['rowid']===candidateId)).toHaveLength(1)

    const candidates=state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)!
    expect(candidates.updateRowById(candidateId,{capabilityName:'Tampered'})).toBe(true)
    await page.ai.confirmTreeAi()
    expect(page.error.value).toContain('原提交身份或字段不一致')
    expect(rows.filter(row=>row['rowid']===candidateId)).toHaveLength(1)
    expect(candidates.updateRowById(candidateId,{capabilityName:'AckLost'})).toBe(true)

    unknown=false
    await page.ai.confirmTreeAi()
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(state.saveBlueprintModuleCandidate.mock.calls.map(([candidate])=>candidate.candidateId)).toEqual([candidateId,candidateId,candidateId])
    expect(rows.filter(row=>row['rowid']===candidateId)).toHaveLength(1)
    expect(rows.find(row=>row['rowid']===candidateId)?.['name']).toBe('AckLost')
    unconfirmed.mockRestore()
    await flushPromises()
  })

  it('clears AI candidates and progress on scope change without writing another node', async () => {
    fixtureState.createChild='enabled'
    const ctx=await setup({nodeId:'NODE-1'})
    const {page,state}=ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx,'requirement','scope page')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:[aiDraft('Scoped')]}))
    await page.ai.generateTreeAi()
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)?.rows).toHaveLength(1)
    page.onNodeClick({rowid:'NODE-2'})
    await flushPromises()
    expect(page.selectedNodeId.value).toBe('NODE-2')
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)?.rows).toHaveLength(0)
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiResultViewKey.value)?.rows).toHaveLength(0)
    expect(state.saveBlueprintModuleCandidate).not.toHaveBeenCalled()
    await flushPromises()
  })

  it('backfills a confirmed form draft into the editing overlay without saving', async () => {
    const {page, state, view, save} = await setup({nodeId: 'NODE-1'})
    aiRunner.run.mockResolvedValueOnce(JSON.stringify(aiDraft('Filled', 'module')))
    await page.ai.generateFormAi()
    expect(page.ai.formAiPreviewItems.value.map(item => item['value'])).toContain('Filled')
    expect(view.getEditingRow('NODE-1')?.['name']).toBe('Root')
    const candidate=state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)!
    expect(candidate.updateRowById('FORM:NODE-1:capabilityName',{value:'FilledFromView'})).toBe(true)
    page.ai.confirmFormAi()
    expect(page.error.value).toBe('')
    expect(view.getEditingRow('NODE-1')).toMatchObject({name: 'FilledFromView', FunName: 'Title Filled', conType: 'Model', status: 'plan'})
    expect(save).not.toHaveBeenCalled()
    expect(page.notice.value).toBe('AI内容已回填到表单')
  })

  it('writes no backfill field when any draft field is not writable', async () => {
    const {page, owner, view} = await setup({nodeId: 'NODE-1'})
    aiRunner.run.mockResolvedValueOnce(JSON.stringify(aiDraft('Denied')))
    await page.ai.generateFormAi()
    vi.spyOn(owner, 'canWrite').mockImplementation(field => field !== 'status')
    page.ai.confirmFormAi()
    expect(page.error.value).toContain('status')
    expect(view.hasEditingChanges('NODE-1')).toBe(false)
  })

  it('drops a late form result after the selected node changes', async () => {
    const {page, view} = await setup({nodeId: 'NODE-1'})
    let resolve!: (text: string) => void
    aiRunner.run.mockImplementationOnce(() => new Promise<string>(done => {resolve = done}))
    const pending = page.ai.generateFormAi()
    await flushPromises()
    page.onNodeClick({rowid: 'NODE-2'})
    await flushPromises()
    expect(page.selectedNodeId.value).toBe('NODE-2')
    resolve(JSON.stringify(aiDraft('Late')))
    await pending
    expect(page.ai.formAiPreview.value).toBeUndefined()
    expect(page.ai.aiGenerating.value).toBe(false)
    expect(view.getEditingRow('NODE-2')?.['name']).toBe('Child')
  })

  it('saves sanitized prototype html and blocks saving or switching while uploads are unsettled', async () => {
    const {page, view, rows, save, state} = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    expect(page.activeTab.value).toBe('prototype')
    const raw = '<p onclick="x()">hi</p><script>bad()</script>'
    view.updateEditingValue('NODE-1', 'htmlDesc', raw)
    state.notifyExternalDataViewChanged()
    page.prototype.onImageUploadState({pending: 1, error: ''})
    expect(await page.prototype.savePrototype()).toBe(false)
    page.selectTab('basic')
    expect(page.activeTab.value).toBe('prototype')
    expect(page.error.value).toContain('图片正在上传')
    page.prototype.onImageUploadState({pending: 0, error: 'boom'})
    expect(await page.prototype.savePrototype()).toBe(false)
    expect(save).not.toHaveBeenCalled()
    page.prototype.onImageUploadState({pending: 0, error: ''})
    const saved = await page.prototype.savePrototype()
    expect(page.error.value).toBe('')
    expect(saved).toBe(true)
    expect(rows[0]?.['htmlDesc']).toBe(sanitizeRichTextHtml(raw))
    expect(rows[0]?.['htmlDesc']).not.toMatch(/script|onclick/)
    expect(page.notice.value).toBe('需求原型已保存')
  })

  it('recovers the original image through the prototype field and saves its original path', async () => {
    const {page, wrapper, rows} = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    const path = '/tenant/ApplicationFunMan/Prototype/original.png'
    vi.spyOn(lowcodeApi, 'readRequestScope').mockReturnValue({token: 'scope', headers: {'X-AppId': TARGET, 'tenant-id': 'fixture'}})
    const upload = vi.spyOn(LowcodeDesignFileUpload.prototype, 'uploadBinaryVersion').mockResolvedValue({
      templatePath: path, locator: {appType: 'wwwroot', customPath: 'ApplicationFunMan/Prototype', fileName: 'original.png'},
    })
    const verify = vi.spyOn(LowcodeDesignFileUpload.prototype, 'verifyBinaryVersion')
      .mockRejectedValueOnce(Error('原字节回读暂时中断')).mockResolvedValue(undefined)
    const file = new File(['fixture'], 'original.png', {type: 'image/png'})
    const input = wrapper.get('input.html-editor-image-input')
    Object.defineProperty(input.element, 'files', {value: [file], configurable: true})
    await input.trigger('change')
    await vi.waitFor(() => expect(page.prototype.uploadState.value.error).toContain('未确认'))
    page.selectTab('basic')
    expect(page.activeTab.value).toBe('prototype')
    expect(page.error.value).toContain('待核验')
    const retry = wrapper.findAll('button').find(button => button.text() === '重试原图片')
    if (!retry) throw Error('原图片核验按钮缺失')
    await retry.trigger('click')
    await vi.waitFor(() => expect(wrapper.find('.html-editor-surface img').attributes('src')).toBe(path))
    expect(upload).toHaveBeenCalledOnce()
    expect(verify).toHaveBeenCalledTimes(2)
    expect(verify.mock.calls[1]?.[0].file).toBe(file)
    expect(await page.prototype.savePrototype()).toBe(true)
    expect(rows[0]?.['htmlDesc']).toContain(path)
  })

  it('hides the previous history and keeps the receiving node unchanged when its query fails', async () => {
    fixtureState.patchRows = rows => {rows[1]!['htmlDesc'] = '<p>Receiving node</p>'}
    const {page, wrapper, rows, save, versionSave, state} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    const previous = wrapper.get('.renderer-list-item-shell')
    await previous.trigger('click')
    expect(page.prototype.selectedVersion.value?.['prowid']).toBe('NODE-1')
    const oldView = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    const oldRow = oldView?.rows[0]
    fixtureState.failVersionRead = true
    page.onNodeClick({rowid:'NODE-2'})
    await vi.waitFor(() => expect(oldView?.loadingError?.message).toBe('隔离版本列表回读故障'))
    expect(wrapper.findAll('.renderer-list-item-shell')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('暂无历史版本')
    page.prototype.selectVersion(oldRow)
    expect(page.prototype.selectedVersion.value).toBeUndefined()
    await page.prototype.applySelectedVersion()
    page.prototype.beginDeleteVersion()
    await page.prototype.confirmDeleteVersion()
    page.prototype.openPreview()
    expect(page.prototype.previewHtml.value).toBe('<p>Receiving node</p>')
    expect(rows[1]?.['htmlDesc']).toBe('<p>Receiving node</p>')
    expect(save).not.toHaveBeenCalled()
    expect(versionSave).not.toHaveBeenCalled()
    fixtureState.failVersionRead = false
    await wrapper.findAll('button').find(button => button.text() === '重读历史版本')?.trigger('click')
    await vi.waitFor(() => expect(wrapper.get('.renderer-list-item-shell').text()).toBe('other'))
    expect(page.error.value).toBe('')
    await wrapper.get('.renderer-list-item-shell').trigger('click')
    await page.prototype.applySelectedVersion()
    expect(save).toHaveBeenCalledOnce()
    expect(rows[1]?.['htmlDesc']).toBe('<p>other</p>')
  })

  it('keeps the new node history when an earlier read returns late', async () => {
    const {page, wrapper} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    let release = () => {}
    const held = new Promise<void>(resolve => {release = resolve})
    const started = vi.fn()
    fixtureState.versionRead.before = async () => {
      fixtureState.versionRead.before = undefined
      started()
      await held
    }
    page.onNodeClick({rowid:'NODE-2'})
    try {
      await vi.waitFor(() => expect(started).toHaveBeenCalledOnce())
      expect(wrapper.text()).toContain('正在读取当前节点的历史版本')
      expect(wrapper.findAll('.renderer-list-item-shell')).toHaveLength(0)
      page.onNodeClick({rowid:'NODE-1'})
      await vi.waitFor(() => expect(page.selectedNodeId.value).toBe('NODE-1'))
      expect(wrapper.findAll('.renderer-list-item-shell')).toHaveLength(0)
    } finally {release()}
    await vi.waitFor(() => expect(wrapper.find('.renderer-list-item-shell').text()).toContain('first'))
    expect(page.selectedNodeId.value).toBe('NODE-1')
    expect(wrapper.get('.renderer-list-item-shell').text()).toContain('first')
    expect(wrapper.text()).not.toContain('历史版本读取失败')
  })

  it('cannot replay a delete dialog after another query returns the same version key', async () => {
    const {page, state, versionSave} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    const view = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    const initial = originalVersion(view, 'VER-1')
    page.prototype.selectVersion(initial)
    page.prototype.beginDeleteVersion()
    expect(page.prototype.deletingVersion.value).toBeDefined()
    await view?.requestRefresh({defer:false})
    expect(originalVersion(view, 'VER-1')).not.toBe(initial)
    await page.prototype.confirmDeleteVersion()
    expect(versionSave).not.toHaveBeenCalled()
    await expect(page.prototype.loadVersions()).resolves.toBe(true)
    page.prototype.selectVersion(initial)
    expect(page.prototype.selectedVersion.value).toBeUndefined()
  })

  it('makes a selected version unusable after switching the execution scope', async () => {
    const {page, wrapper, save, versionSave} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    await wrapper.get('.renderer-list-item-shell').trigger('click')
    page.prototype.beginDeleteVersion()
    expect(page.prototype.deletingVersion.value).toBeDefined()
    fixtureState.execution = 'OTHER'
    page.prototype.openVersionPreview()
    expect(page.prototype.previewHtml.value).toBeUndefined()
    await page.prototype.applySelectedVersion()
    await page.prototype.confirmDeleteVersion()
    expect(save).not.toHaveBeenCalled()
    expect(versionSave).not.toHaveBeenCalled()
  })

  it('keeps history unavailable when the version node field is hidden', async () => {
    fixtureState.versionHidden = ['prowid']
    const {page, wrapper, versionSave} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    expect(page.prototype.historyStatus.value).toBe('failed')
    expect(wrapper.findAll('.renderer-list-item-shell')).toHaveLength(0)
    page.prototype.beginCreateVersion()
    expect(page.prototype.versionDialogOpen.value).toBe(false)
    expect(versionSave).not.toHaveBeenCalled()
  })

  it('does not present a partial read as available history', async () => {
    const {page, wrapper, state} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    const view = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    if (!view) throw new Error('missing version view')
    vi.spyOn(view, 'countReported', 'get').mockReturnValue(false)
    await expect(page.prototype.loadVersions()).resolves.toBe(false)
    expect(wrapper.text()).toContain('需求原型版本读取不完整')
    expect(wrapper.findAll('.renderer-list-item-shell')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('暂无历史版本')
  })

  it('does not disclose hidden history names or bodies in the preview or actions', async () => {
    fixtureState.versionHidden = ['VersionName', 'desc']
    const {page, wrapper, save, versionSave} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    const item = wrapper.get('.renderer-list-item-shell')
    expect(item.text()).toBe('版本名称不可读')
    await item.trigger('click')
    page.prototype.openVersionPreview()
    expect(page.prototype.previewHtml.value).toBeUndefined()
    expect(page.prototype.canApplyVersion.value).toBe(false)
    await page.prototype.applySelectedVersion()
    page.prototype.beginDeleteVersion()
    expect(page.prototype.deletingVersion.value).toBeUndefined()
    expect(save).not.toHaveBeenCalled()
    expect(versionSave).not.toHaveBeenCalled()
  })

  it('opens the current node prototype after a complete empty history read', async () => {
    fixtureState.patchRows = rows => {rows[3]!['htmlDesc'] = '<p>Current prototype</p>'}
    const {page, wrapper, save, versionSave} = await setup({nodeId:'NODE-4', blueprintTab:'prototype'})
    await flushPromises()
    expect(page.prototype.historyStatus.value).toBe('ready')
    expect(wrapper.text()).toContain('暂无历史版本')
    page.prototype.openPreview()
    expect(page.prototype.previewHtml.value).toBe('<p>Current prototype</p>')
    expect(save).not.toHaveBeenCalled()
    expect(versionSave).not.toHaveBeenCalled()
  })

  it('retains version deletion confirmation separately when the subsequent read fails', async () => {
    const {page, state, versionRows, versionSave} = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    await flushPromises()
    const view = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    expect(view?.rows.map(row => row['rowid'])).toEqual(['VER-1'])
    page.prototype.selectVersion(originalVersion(view, 'VER-1'))
    page.prototype.beginDeleteVersion()
    fixtureState.failVersionRead = true
    await page.prototype.confirmDeleteVersion()
    expect(versionSave).toHaveBeenCalledOnce()
    expect(versionRows.map(row => row['rowid'])).toEqual(['VER-OTHER'])
    expect(view?.loadingError?.message).toContain('隔离版本列表回读故障')
    expect(page.notice.value).not.toBe('删除成功')
    expect(page.error.value).toContain('隔离版本列表回读故障')
  })

  it('verifies the captured version delete without a new save or input', async () => {
    fixtureState.loseVersionReply = true
    const {page, state, versionRows, versionSave, router, wrapper} = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    await flushPromises()
    const view = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    const dataSet = view?.dataSet
    if (!view || !dataSet) throw new Error('missing version view or DataSet')
    const save = vi.spyOn(dataSet, 'saveChanges')
    const verify = vi.spyOn(dataSet, 'verifySaveJournalAndRead')
    page.prototype.selectVersion(originalVersion(view, 'VER-1'))
    page.prototype.beginDeleteVersion()
    await page.prototype.confirmDeleteVersion()
    expect(versionSave).toHaveBeenCalledOnce()
    expect(versionRows.map(row => row['rowid'])).toEqual(['VER-OTHER'])
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(page.prototype.canVerifyOriginalVersion.value).toBe(true)
    await vi.waitFor(() => expect(wrapper.text()).toContain('核验原版本提交'))
    const originalRoute = router.currentRoute.value.fullPath
    await router.push(originalRoute.replace('/apps/EXECUTION/', '/apps/OTHER/'))
    expect(router.currentRoute.value.fullPath).toBe(originalRoute)
    const batchId = dataSet.saveJournal.batchId
    const originalFilter = structuredClone(view.filterExpression)
    page.onNodeClick({rowid: 'NODE-2'})
    await vi.waitFor(() => expect(page.selectedNodeId.value).toBe('NODE-2'))
    expect(page.prototype.versionViewKey.value).toBe('')
    expect(page.prototype.canVerifyOriginalVersion.value).toBe(false)
    expect(wrapper.text()).not.toContain('核验原版本提交')
    expect(view.filterExpression).toEqual(originalFilter)
    await page.prototype.verifyOriginalVersion()
    expect(verify).not.toHaveBeenCalled()
    expect(save).toHaveBeenCalledOnce()
    page.onNodeClick({rowid: 'NODE-1'})
    await vi.waitFor(() => expect(page.prototype.canVerifyOriginalVersion.value).toBe(true))
    await page.prototype.verifyOriginalVersion()
    expect(save).toHaveBeenCalledOnce()
    expect(verify).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({batchId, receiptViews: [view]}))
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(page.prototype.canVerifyOriginalVersion.value).toBe(false)
    expect(page.notice.value).toBe('原需求原型版本提交已确认')
    expect(versionRows.map(row => row['rowid'])).toEqual(['VER-OTHER'])
  })

  it('reads the formal version key when the create receipt remaps it', async () => {
    fixtureState.remapVersionKey = true
    const ctx = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    await flushPromises()
    const {page, state, versionRows, versionSave} = ctx
    page.prototype.beginCreateVersion()
    typeInput(ctx, 'versionDescription', 'remapped')
    await page.prototype.confirmCreateVersion()
    expect(versionSave).toHaveBeenCalledOnce()
    expect(versionRows.find(row => row['rowid'] === 'FORMAL-VERSION')).toMatchObject({
      prowid: 'NODE-1', VersionName: expect.stringContaining('remapped'), desc: '',
    })
    const view = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    expect(view?.rows.map(row => row['rowid'])).toContain('FORMAL-VERSION')
    expect(page.notice.value).toBe('历史版本保存成功')
    expect(page.error.value).toBe('')
  })

  it.each([true, false])('verifies a lost create receipt without saving again (formal key readable: %s)', async readable => {
    fixtureState.loseVersionReply = true
    fixtureState.remapVersionKey = true
    const ctx = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    const {page, state, versionRows} = ctx
    await flushPromises()
    const view = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    const dataSet = view?.dataSet
    if (!view || !dataSet) throw new Error('missing version view or DataSet')
    const save = vi.spyOn(dataSet, 'saveChanges')
    page.prototype.beginCreateVersion()
    typeInput(ctx, 'versionDescription', 'lost remapped version')
    await page.prototype.confirmCreateVersion()
    expect(page.prototype.canVerifyOriginalVersion.value).toBe(true)
    const formal = versionRows.find(row => row['rowid'] === 'FORMAL-VERSION')
    if (!formal) throw new Error('missing formal version')
    if (!readable) versionRows.splice(versionRows.indexOf(formal), 1)
    versionRows.push({...formal, rowid: 'DISTRACTOR-VERSION'})

    await page.prototype.verifyOriginalVersion()
    expect(save).toHaveBeenCalledOnce()
    expect(page.prototype.canVerifyOriginalVersion.value).toBe(false)
    expect(view.rows.map(row => row['rowid'])).toEqual(readable
      ? ['VER-1', 'FORMAL-VERSION', 'DISTRACTOR-VERSION'] : ['VER-1', 'DISTRACTOR-VERSION'])
    expect(page.notice.value).toBe('原需求原型版本提交已确认')
    expect(page.error.value).toBe(readable ? '' : '需求原型版本新增后按正式键回读未确认')
  })

  it('does not create an empty version from current prototype text missing from the original query', async () => {
    fixtureState.patchRows = rows => {delete rows[0]!['htmlDesc']}
    const ctx = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    const {page, wrapper, save, versionSave} = ctx
    await flushPromises()
    const create = wrapper.findAll('button').find(button => button.text() === '保存为历史版本')
    expect(create?.attributes('disabled')).toBeDefined()
    page.prototype.beginCreateVersion()
    expect(page.prototype.versionDialogOpen.value).toBe(false)
    typeInput(ctx, 'versionDescription', 'unread prototype')
    await page.prototype.confirmCreateVersion()
    expect(save).not.toHaveBeenCalled()
    expect(versionSave).not.toHaveBeenCalled()
  })

  it('lists, previews, applies, creates and deletes versions of the selected node only', async () => {
    const ctx = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    const {page, state, rows, versionRows} = ctx
    await flushPromises()
    const versions = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    expect(versions?.rows.map(row => row['rowid'])).toEqual(['VER-1'])
    page.prototype.selectVersion(originalVersion(versions, 'VER-1'))
    page.prototype.openVersionPreview()
    expect(page.prototype.previewHtml.value).toContain('v1')
    expect(page.prototype.previewHtml.value).not.toContain('script')
    await page.prototype.applySelectedVersion()
    expect(page.error.value).toBe('')
    expect(rows[0]?.['htmlDesc']).toBe(sanitizeRichTextHtml('<p>v1<script>x()</script></p>'))
    page.prototype.beginCreateVersion()
    await flushPromises()
    expect(page.prototype.versionDialogOpen.value).toBe(true)
    typeInput(ctx, 'versionDescription', 'second')
    await page.prototype.confirmCreateVersion()
    expect(page.error.value).toBe('')
    expect(page.prototype.versionDialogOpen.value).toBe(false)
    const created = versionRows.find(row => String(row['VersionName']).endsWith('] second'))
    expect(created).toMatchObject({prowid: 'NODE-1', desc: rows[0]?.['htmlDesc']})
    page.prototype.selectVersion(originalVersion(versions, 'VER-1'))
    page.prototype.beginDeleteVersion()
    expect(page.prototype.deletingVersion.value?.versionName).toContain('first')
    await page.prototype.confirmDeleteVersion()
    expect(page.error.value).toBe('')
    expect(versionRows.map(row => row['rowid'])).not.toContain('VER-1')
    expect(versionRows.map(row => row['rowid'])).toContain('VER-OTHER')
    expect(page.notice.value).toBe('删除成功')
  })

})

describe('application function page data space', () => {
  async function bound() {
    fixtureState.patchRows = rows => {
      rows.push({...rows[3], rowid: 'NODE-5', prowid: 'NODE-4', FunName: '', name: 'Deep cap', NavigationUrl: '/s', conid: 'SPACE-A'})
      rows[0]!['conid'] = 'SPACE-OTHER'
      rows[1]!['conid'] = 'SPACE-A'
      rows[1]!['NavigationUrl'] = '/g'
    }
    // 选中 NODE-2 只装载 NODE-1、NODE-2 的子层；NODE-4 及其子 NODE-5 需由影响范围查询按 conid 与父链增量读取。
    const ctx = await setup({nodeId: 'NODE-2', blueprintTab: 'dataSpace'})
    await flushPromises()
    return ctx
  }

  it('saves a chosen data space alone and verifies the formal readback', async () => {
    const {page, wrapper, rows, save, state} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    expect(page.error.value).toBe('')
    expect(wrapper.find('.node-basic-info-stub').exists()).toBe(true)
    sceneChoice.next = 'SPACE-A'
    await wrapper.get('.node-basic-info-stub').trigger('click')
    await flushPromises()
    expect(page.error.value).toBe('')
    expect(save).toHaveBeenCalledTimes(1)
    expect(rows[0]?.['conid']).toBe('SPACE-A')
    expect(state.persistedDataSpaceId.value).toBe('SPACE-A')
    expect(page.notice.value).toBe('数据空间绑定已保存')
    expect(page.dataSpace.canOpenDesign.value).toBe(true)
    page.dataSpace.openDesign()
    await flushPromises()
    expect(wrapper.find('.data-planning-pane-stub').exists()).toBe(true)
  })

  it('keeps the binding staged while other fields are pending and fences impact and design until saved', async () => {
    const {page, wrapper, view, save, state} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    view.updateEditingValue('NODE-1', 'memo', 'draft memo')
    sceneChoice.next = 'SPACE-B'
    await wrapper.get('.node-basic-info-stub').trigger('click')
    await flushPromises()
    expect(save).not.toHaveBeenCalled()
    expect(page.notice.value).toContain('已暂存')
    expect(state.sceneBindingPending.value).toBe(true)
    expect(page.dataSpace.canOpenDesign.value).toBe(false)
    expect(page.dataSpace.canQueryImpact.value).toBe(false)
    page.dataSpace.openDesign()
    expect(page.error.value).toContain('尚未保存回读')
  })

  it.each(['removed-after-selection', 'missing-name', 'duplicate-key'] as const)(
    'preserves a combined edit when the chosen data space is no longer a complete directory candidate (%s)', async mode => {
    const {page, wrapper, view, rows, spaceCatalogRows, save, state} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    const candidate = spaceCatalogRows.find(row => row.rowid === 'SPACE-A')
    if (!candidate) throw Error('missing initial catalog candidate')
    view.updateEditingValue('NODE-1', 'memo', 'keep this draft')
    sceneChoice.next = candidate.rowid
    await wrapper.get('.node-basic-info-stub').trigger('click')
    if (mode === 'removed-after-selection') spaceCatalogRows.splice(spaceCatalogRows.indexOf(candidate), 1)
    if (mode === 'missing-name') candidate.Name = ''
    if (mode === 'duplicate-key') spaceCatalogRows.push({...candidate})

    await page.saveBlueprintChanges()

    expect(save).not.toHaveBeenCalled()
    expect(rows[0]?.['conid']).toBe('')
    expect(view.getEditingPatch('NODE-1')).toMatchObject({conid: 'SPACE-A', memo: 'keep this draft'})
    expect(state.sceneBindingPending.value).toBe(true)
    expect(page.error.value).not.toBe('')
  })

  it.each(['selection', 'combined-save', 'already-staged'] as const)(
    'preserves the local data space choice when another workspace has changed the formal node binding (%s)', async mode => {
    fixtureState.patchRows = rows => {rows[0]!['conid'] = 'SPACE-OLD'}
    const {page, wrapper, view, rows, save} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    expect(page.error.value).toBe('')
    if (mode === 'combined-save') view.updateEditingValue('NODE-1', 'memo', 'draft memo')
    if (mode === 'already-staged') {
      view.updateEditingValue('NODE-1', 'conid', 'SPACE-NEW')
      expect((await view.applyEditingRows(['NODE-1'])).success).toBe(true)
    }
    rows[0]!['conid'] = 'SPACE-OTHER-WORKSPACE'

    if (mode === 'already-staged') await page.saveBlueprintChanges()
    else {
      sceneChoice.next = 'SPACE-NEW'
      await wrapper.get('.node-basic-info-stub').trigger('click')
      if (mode === 'combined-save') await page.saveBlueprintChanges()
    }
    await flushPromises()

    expect(save).not.toHaveBeenCalled()
    expect(rows[0]?.['conid']).toBe('SPACE-OTHER-WORKSPACE')
    expect(page.error.value).toContain('原数据空间绑定已变化')
    expect(view.getEditingRow('NODE-1')?.['conid']).toBe('SPACE-NEW')
    if (mode === 'combined-save') expect(view.getEditingRow('NODE-1')?.['memo']).toBe('draft memo')
  })

  it('does not submit a later data space choice using the pending check for an earlier draft', async () => {
    const {page, wrapper, view, rows, save} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    const createQueryView = view.createQueryView.bind(view)
    let entered = false
    let release = () => {}
    const gate = new Promise<void>(resolve => {release = resolve})
    vi.spyOn(view, 'createQueryView').mockImplementationOnce(name => {
      const probe = createQueryView(name)
      const refresh = probe.requestRefresh.bind(probe)
      vi.spyOn(probe, 'requestRefresh').mockImplementationOnce(async options => {
        entered = true
        await gate
        return refresh(options)
      })
      return probe
    })
    sceneChoice.next = 'SPACE-FIRST'
    await wrapper.get('.node-basic-info-stub').trigger('click')
    try {
      await vi.waitFor(() => expect(entered).toBe(true))
      view.updateEditingValue('NODE-1', 'conid', 'SPACE-LATER')
    } finally {release()}
    await flushPromises()

    expect(save).not.toHaveBeenCalled()
    expect(rows[0]?.['conid']).toBe('')
    expect(view.getEditingRow('NODE-1')?.['conid']).toBe('SPACE-LATER')
    expect(page.error.value).toContain('待保存的数据空间绑定已变化')
  })

  it('does not bind a data space when the formal node read returns duplicate identities', async () => {
    const {page, wrapper, view, rows, save} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    rows.push({...rows[0]})
    sceneChoice.next = 'SPACE-NEW'
    await wrapper.get('.node-basic-info-stub').trigger('click')
    await flushPromises()

    expect(save).not.toHaveBeenCalled()
    expect(page.error.value).not.toBe('')
    expect(view.getEditingRow('NODE-1')?.['conid']).toBe('SPACE-NEW')
  })

  it('requires each original binding before submitting a multi-node rewrite', async () => {
    const {owner, view, rows, save} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    view.updateEditingValue('NODE-1', 'conid', 'SPACE-A')
    view.updateEditingValue('NODE-2', 'conid', 'SPACE-B')
    rows[1]!['conid'] = 'SPACE-B'

    await expect(owner.saveNodes(['NODE-1', 'NODE-2'])).rejects.toThrow('原数据空间绑定已变化')

    expect(save).not.toHaveBeenCalled()
    expect(rows[0]?.['conid']).toBe('')
    expect(view.getEditingRow('NODE-1')?.['conid']).toBe('SPACE-A')
    expect(view.getEditingRow('NODE-2')?.['conid']).toBe('SPACE-B')
    rows[1]!['conid'] = ''
    await owner.saveNodes(['NODE-1', 'NODE-2'])
    expect(save).toHaveBeenCalledTimes(1)
    expect(rows.slice(0, 2).map(item => item['conid'])).toEqual(['SPACE-A', 'SPACE-B'])
  })

  it('reports a readback mismatch instead of claiming the binding was saved', async () => {
    const {page, wrapper, save, rows, state} = await setup({nodeId: 'NODE-1', blueprintTab: 'dataSpace'})
    const actual = save.getMockImplementation()
    if (!actual) throw new Error('fixture save missing')
    // 服务端规范化为不同的数据空间：正式回读与所选值不一致，不得报告保存成功。
    save.mockImplementationOnce(async command => actual({...command, changes: command.changes.map(change => ({...change,
      changes: {...change.changes, changed: (change.changes.changed ?? []).map(patch => ({...patch, conid: 'SPACE-X'}))}}))}))
    sceneChoice.next = 'SPACE-A'
    await wrapper.get('.node-basic-info-stub').trigger('click')
    await flushPromises()
    expect(rows[0]?.['conid']).toBe('SPACE-X')
    expect(page.notice.value).not.toBe('数据空间绑定已保存')
    expect(page.error.value).toContain('conid 保存后读回不一致')
    expect(state.persistedDataSpaceId.value).toBe('')
    expect(state.sceneBindingPending.value).toBe(true)
    expect(page.dataSpace.canOpenDesign.value).toBe(false)
  })

  it('lists every node bound to the saved space with its full path through the lazy DataView', async () => {
    const {page, state, owner, view} = await bound()
    expect(state.persistedDataSpaceId.value).toBe('SPACE-A')
    expect(view.rows.some(row => row['rowid'] === 'NODE-4' || row['rowid'] === 'NODE-5')).toBe(false)
    await page.dataSpace.openImpact()
    expect(page.error.value).toBe('')
    expect(page.dataSpace.impactError.value).toBe('')
    expect(page.dataSpace.impactTitle.value).toBe(`应用 ${TARGET} · 数据空间 SPACE-A`)
    const impact = state.blueprintPageRuntime.value.resolveView(page.dataSpace.impactViewKey.value)
    expect(impact?.dataTable?.resourceType).toBe('static-data')
    expect(impact?.rows.map(row => ({nodeId: row['nodeId'], path: row['path'], navigationTarget: row['navigationTarget']}))).toEqual([
      {nodeId: 'NODE-2', path: 'Root / Child', navigationTarget: '/g'},
      {nodeId: 'NODE-5', path: 'Root / Child / Grandchild / Leaf / Deep cap', navigationTarget: '/s'},
    ])
    expect(owner.childrenLoaded('NODE-3')).toBe(true)
    expect(owner.childrenLoaded('NODE-4')).toBe(true)
    expect(view.rows.filter(row => row['rowid'] === 'NODE-5')).toHaveLength(1)
  })

  it('fails the impact query when a bound candidate hides conid', async () => {
    const {page, view} = await bound()
    const original = view.fieldAccess.bind(view)
    vi.spyOn(view, 'fieldAccess').mockImplementation((row, field) => row?.['rowid'] === 'NODE-5' && field === 'conid'
      ? {...original(row, field), read: 'invisible'} : original(row, field))
    await page.dataSpace.openImpact()
    expect(page.dataSpace.impactError.value).toContain('conid 不可读')
  })

  it('drops a late impact result after the selected node changes', async () => {
    const {page, owner} = await bound()
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const original = owner.readDataSpaceImpact.bind(owner)
    vi.spyOn(owner, 'readDataSpaceImpact').mockImplementationOnce(async id => {await gate; return original(id)})
    const pending = page.dataSpace.openImpact()
    expect(page.dataSpace.impactOpen.value).toBe(true)
    page.onNodeClick({rowid: 'NODE-1'})
    await flushPromises()
    expect(page.selectedNodeId.value).toBe('NODE-1')
    expect(page.dataSpace.impactOpen.value).toBe(false)
    release()
    await pending
    expect(page.dataSpace.impactOpen.value).toBe(false)
    expect(page.dataSpace.impactError.value).toBe('')
    expect(page.dataSpace.impactLoading.value).toBe(false)
  })
})

describe('application function page dimension source design', () => {
  async function dimension() {
    const f = await createDimensionRuntime('R1', true, false)
    disposals.push(() => f.runtime.dispose())
    f.http.records['Bil_Dimension_Source_Mapping'] = []
    f.http.records['Bil_Dimension_Definition'] = [{id: 'D1', definition_code: 'cost', definition_name: '成本', status: true, version_no: 7}]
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
    const models = runtime.resolveView(page.dimensionSource.modelViewKey.value)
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
    expect(page.dimensionSource.modelViewKey.value).toBe('')
  })

  it('cancels a drafted binding without writing anything', async () => {
    const f = await dimension()
    const {page, state} = await bound()
    await page.dimensionSource.openEditor()
    await page.dimensionSource.selectModel({rowid: 'MODEL'})
    expect(page.dimensionSource.dialogError.value).toBe('')
    const binding = state.blueprintPageRuntime.value.resolveView(page.dimensionSource.bindingViewKey.value)!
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
    const binding = runtime.resolveView(page.dimensionSource.bindingViewKey.value)!
    const id = page.dimensionSource.bindingId.value!
    for (const [key, value] of Object.entries({binding_code: 'expense-source', event_code: 'expense', status: '1'})) {
      binding.updateEditingValue(id, key, value)
    }
    await page.dimensionSource.addMapping()
    const mapping = runtime.resolveView(page.dimensionSource.mappingViewKey.value)!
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
    binding.updateEditingValue(id, 'binding_version', 2)
    const saves = f.http.saves.length
    await page.dimensionSource.save()
    expect(runtime.getDataSet(LEDGER)).toBeDefined()
    expect(page.dimensionSource.dialogError.value).toContain('已有正式维度结果使用此来源绑定')
    expect(f.http.saves).toHaveLength(saves)
  })

  it('selects a registered platform event contract and forces its event code', async () => {
    await dimension()
    fixtureState.catalogModels = []
    const {page, state} = await bound()
    await page.dimensionSource.openEditor()
    expect(page.dimensionSource.candidateKind.value).toBe('platform-event')
    const contracts = state.blueprintPageRuntime.value.resolveView(page.dimensionSource.contractViewKey.value)!
    await page.dimensionSource.selectContract(contracts.rows[0]!)
    expect(page.dimensionSource.dialogError.value).toBe('')
    expect(page.dimensionSource.sourceKind.value).toBe('platform-event')
    const binding = state.blueprintPageRuntime.value.resolveView(page.dimensionSource.bindingViewKey.value)!
    expect(binding.getEditingRow(page.dimensionSource.bindingId.value!)).toMatchObject({source_kind: 'platform-event',
      event_code: 'enterprise.task.changed'})
    expect(page.dimensionSource.bindingSpecs.value.map(spec => spec.field)).not.toContain('account_field_id')
    expect(page.dimensionSource.bindingSpecs.value.find(spec => spec.field === 'event_code')?.readonly).toBe(true)
    page.dimensionSource.close()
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
    const {page,receiptSaves}=await setup({nodeId:'NODE-1',blueprintTab:'navAttr'})
    await vi.waitFor(()=>expect(page.navHost.view.value?.rows).toHaveLength(1))
    await page.navHost.openCreate()
    expect(page.navHost.editingId.value).toMatch(/^NEW-/)
    await page.navHost.save()
    expect(receiptSaves?.host).toHaveBeenCalledTimes(1)
    expect(hosts.map(row=>row['rowid'])).toEqual(['OLDER','FORMAL-HOST'])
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

  it('verifies the saved subtree against every registered Vue page and reports missing targets', async () => {
    const delivered = `vue:${getVuePageOptions().find(option => option.path.endsWith('/application-function-page'))!.path}`
    fixtureState.patchRows = rows => {
      Object.assign(rows[1]!, {conType: 'Navitem', IsShowAtNav: '1', NavigationUrl: delivered})
      Object.assign(rows[3]!, {conType: 'Navitem', IsShowAtNav: '1', NavigationUrl: 'vue:/not-delivered'})
    }
    const {page, owner} = await setup({nodeId: 'NODE-1', blueprintTab: 'navAttr'})
    expect(owner.dirty).toBe(false)
    await page.verifyCurrentNode()
    expect(page.verifyError.value).toBe('')
    expect(page.verifyResult.value?.visitedNodeIds).toEqual(['NODE-1', 'NODE-2', 'NODE-3', 'NODE-4'])
    expect(page.verifyResult.value?.issues.map(issue => [issue.nodeId, issue.code])).toEqual([['NODE-4', 'TARGET_NOT_IN_DELIVERY']])
    page.selectTab('basic')
    await flushPromises()
    expect(page.verifyResult.value).toBeUndefined()
  })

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
})
