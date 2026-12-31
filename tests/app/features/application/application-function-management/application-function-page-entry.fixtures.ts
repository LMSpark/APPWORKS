import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {computed, defineComponent, h, ref, shallowRef} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import {flushPromises, mount} from '@vue/test-utils'
import {afterEach, beforeEach, expect, vi} from 'vitest'
import * as SparkComponent from '@spark-appworks/spark-component'
import ElementPlus from 'element-plus'
import {DataSet, DataViewFilter, isDataRow, type DataRow, type DataView, type DataViewFilterTree, type DataViewKey, type DataViewNewRowIdentity} from '@spark-appworks/spark-data'
import type {DevState} from '@/views/features/application/application-function-management/ui/blueprint-state/useDevState'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {LOWCODE_APPLICATION_CATALOG_FORM_KEY} from '@/platform-adapters/api'
import {BlueprintWorkspaceDataView, type BlueprintModuleCommand} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import {refreshNavigationOptions} from '@/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime'
import {blueprintChoiceFields, navigationChoiceKeys} from '@/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-choice-keys'
import {BLUEPRINT_DATA_SPACE_CATALOG_KEY} from '@/platform-adapters/project/blueprint-workspace/blueprint-binding-catalog'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'
import {LowcodeDictionary} from '@/platform-adapters/resources/structured-config/dictionary/resource'
import {useApplicationFunctionPage} from '@/views/features/application/application-function-management/ui/use-application-function-page'
import ApplicationFunctionPage from '@/views/features/application/application-function-management/ui/application-function-page.vue'
import {aiRunner, fixtureState, pageCapture} from './application-function-page-entry.mock-state'

export const CATALOG = LOWCODE_APPLICATION_CATALOG_FORM_KEY
const SPACE_CATALOG = '90A82E287930A234FEC3E687C94A93EA'
export const DIMENSION = '88A4D51B01702C3856F4632E234BF34B'
export const LEDGER = '07D264520034366B1DA25CEE5358E502'
export const TARGET = 'EXECUTION'
const NAVIGATION = 'BLUEPRINT-PAGE'
const HOST_FIELDS = ['rowid', 'prowid', 'dataSetId', 'DataName', 'ValParamName', 'TextParamName', 'selectValParam', 'selectTextParam', 'selectPid']
const NODE_FIELDS = ['rowid', 'SysId', 'prowid', 'FunOrderValue', 'name', 'FunName', 'funCode', 'conType', 'NavigationUrl', 'memo', 'status',
  'personCharge', 'NavigationImageWxz', 'MobileUrl', 'NavigationType', 'ChildItemLocation', 'NavigationShowType', 'HorizontalAlignment',
  'IsShowAtNav', 'IsShowChildItem', 'BeginGroup', 'conid', 'htmlDesc', 'VersionId']
const VERSION_FIELDS = ['rowid', 'prowid', 'VersionName', 'desc']
const datasets: DataSet[] = []
let createdRows = 0
export const disposals: Array<() => void> = []

/** 测试只消费已经收窄的正式视图键，缺失即失败。 */
export function requireDataViewKey(key: DataViewKey | undefined): DataViewKey {
  if (key === undefined) throw new Error('测试缺少正式视图绑定')
  return key
}

export function installFunctionPageLifecycle() {
  afterEach(() => {
    disposals.splice(0).forEach(dispose => dispose())
    datasets.splice(0).forEach(dataSet => {if (!dataSet.destroyed) dataSet.destroy()})
  })
  beforeEach(() => {fixtureState.allowRootCreate=false;fixtureState.loseNavigationReply=false;fixtureState.failVersionRead=false;fixtureState.loseVersionReply=false;fixtureState.remapVersionKey=false;fixtureState.beforeReadVersions=undefined;fixtureState.versionHidden=[];fixtureState.desktopReceipt=undefined;fixtureState.execution = 'EXECUTION'; fixtureState.createChild = 'disabled'; fixtureState.patchRows = undefined; fixtureState.dimension = undefined; fixtureState.catalogModels = []; fixtureState.catalogFields = []; fixtureState.ledgerRows = []; fixtureState.applications = undefined; vi.mocked(loadLowcodeRuntimeScenario).mockReset(); aiRunner.run.mockReset()})
}

function readPageInstance(): ReturnType<typeof useApplicationFunctionPage> {
  if (!pageCapture.page) throw new Error('page fixture did not mount')
  return pageCapture.page
}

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
  if (filter['operator'] === 'is-empty') return actual === undefined || actual === null || actual === ''
  return actual === expected
}

type PagedataColumn = Readonly<{name: string; type?: string; pattern?: string; patternMessage?: string; computeExpression?: string}>
type PagedataView = Readonly<{autoLoad?: boolean; queryConfig?: {fields?: string[]}; filterExpression?: unknown; scopeFilter?: DataViewFilterTree}>
type PagedataTable = Readonly<{crudConfig?:{requireOriginalReceipt?:true}; modelBinding: {modelId: string; modelName: string}; columns?: PagedataColumn[]; views: Record<string, PagedataView>}>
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
  return {...(table.crudConfig ? {crudConfig: table.crudConfig} : {}), modelBinding: table.modelBinding, views: table.views, columns: [...[...fields].filter(name => !computed.some(column => column.name === name))
    .map(name => ({name, type: NUMBER_FIELDS.includes(name) ? 'number' : 'string', isPrimaryKey: name === 'rowid'})), ...computed]}
}
function bindAllViews(dataSet: DataSet, source: Record<string, PagedataTable>, table: string, rows: DataRow[]) {
  for (const viewId of Object.keys(source[table]!.views)) bindRows(dataSet.getView(table, viewId)!, rows)
}
const CATALOG_MODEL_TABLES = ['Base_DataModel', 'Base_DataModel_Field'] as const
const NAVIGATION_URL_RULE = blueprintPagedata.tables['Base_NavigationInfo']?.columns?.find(column => column.name === 'NavigationUrl')
const DICTIONARY_VIEWS = ['NavigationType', 'NavigationShowType_Content', 'NavChildrenLocation', 'Navigationposition', 'DataCatalogParamType',
  'Dict_Page_Popup', 'Dict_Desktop_AppType', 'DesktopStyle']

export function catalogDataSet(numericFlags = false) {
  const tables: Record<string, unknown> = Object.fromEntries([
    {model: 'Base_Navigation_DataRelation', fields: HOST_FIELDS},
    {model: 'Base_AppSystemList', fields: ['rowid', 'AppName']},
    {model: 'Base_NavigationInfo', fields: NODE_FIELDS},
    {model: 'Base_Navigation_Desc_Version', fields: VERSION_FIELDS},
  ].map(({model, fields}) => {
    const navigation = model === 'Base_NavigationInfo'
    const crudConfig = blueprintPagedata.tables[model]?.crudConfig
    return [model, {...(crudConfig ? {crudConfig} : {}), modelBinding: {modelId: `${model}-ID`, modelName: model},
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
    const desktop = tables['Base_Desktop_System']
    if(isDataRow(desktop) && Array.isArray(desktop['columns']))desktop['columns'].push(
      {name:'AppType',type:'string',isPrimaryKey:false},{name:'ShortCNName',type:'string',isPrimaryKey:false})
    const host = tables['Base_Navigation_DataRelation']
    if(isDataRow(host) && Array.isArray(host['columns']))host['columns'].push({name:'title',type:'string',isPrimaryKey:false},{name:'paramType',type:'string',isPrimaryKey:false})
  }
  const dataSet = DataSet.fromJson({scenarioId: CATALOG, tables})
  datasets.push(dataSet)
  return dataSet
}

export function bindRows(view: DataView, rows: DataRow[], options: Readonly<{hidden?: readonly string[]; crud?: boolean; omitOutput?: readonly string[]; readRows?:()=>DataRow[] | Promise<DataRow[]>;remapAdded?:boolean|string;loseReply?:boolean}> = {}) {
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
  let lostCommand:Parameters<Save>[0]|undefined
  let lostOnce=false
  const save = vi.fn(async (command: Parameters<Save>[0]) =>
    {
    if(lostReply)throw Error('不能重复派发原提交')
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
     if(options.loseReply&&!lostOnce){lostOnce=true;lostReply=receipts;lostCommand=command;throw Error('回执中断')}
     return receipts
    })
  view.bindQueryExecutor({queryColumns: target => target.columns.filter(column => !options.omitOutput?.includes(column.name)),
    executeQuery: async (_target, params) => {
      const parsed = params.filter === undefined ? undefined : DataViewFilter.parse(params.filter)
      if (parsed && !parsed.ok) throw new Error('fixture query filter is invalid')
      const filter = parsed?.value.bindInputParams(params.context ?? {}).toJSON()
      const source = options.readRows ? await options.readRows() : rows
      return result(source.filter(row => matches(row, filter, params.context ?? {})))
    }, save,
    // 仅模拟可取回原请求回执的来源，不从当前记录值推断原次成功。
    verifyPendingSave:async command=>{
      const original=lostCommand
      if(!lostReply || !original || command.changes.length!==original.changes.length
        || command.changes.some((change,index)=>change.context!==original.changes[index]?.context))throw Error('缺少原提交回执')
      return lostReply
    },
    hasUnconfirmedSave:()=>lostReply!==undefined,
    acknowledgeSave:()=>{lostReply=undefined;lostCommand=undefined;return undefined},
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

export async function setup(query: Record<string, string | string[] | undefined> = {}, hidden: readonly string[] = [],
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
  const save = bindRows(view, rows,{crud:fixtureState.allowRootCreate,loseReply:fixtureState.loseNavigationReply})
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
    crud: true, hidden:fixtureState.versionHidden, loseReply: fixtureState.loseVersionReply,
    remapAdded: fixtureState.remapVersionKey ? 'FORMAL-VERSION' : false, readRows: async () => {
      if (fixtureState.beforeReadVersions) await fixtureState.beforeReadVersions()
      if (fixtureState.failVersionRead) throw new Error('隔离版本列表回读故障')
      return versionRows
    },
  })
  const spaceCatalogRows = ['SPACE-A', 'SPACE-B', 'SPACE-NEW', 'SPACE-FIRST', 'SPACE-LATER'].map(rowid => ({rowid, Name: '同名业务空间', sysid: 'ORIGINAL-APPLICATION'}))
  const beforeDefinitionRead = vi.fn<()=>Promise<void>>()
  const beforeChoiceRead = vi.fn<()=>void>()
  const workspaceRevision=ref(0)
  const dictionaryTypes: DataRow[] = DICTIONARY_VIEWS.map(rowid=>({rowid,AppId:'ORIGINAL',dictionaryType:null,lingma_sys_is_delete:0}))
  const dictionaryRows: DataRow[] = [{rowid: 'D1', typeid: 'NavigationType', val: '3', txt: '当前窗体'}]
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
        const dictionary = DataSet.fromJson({scenarioId, tables: {
          _Base_DictType:{modelBinding:{modelId:'TYPE-ID',modelName:'_Base_DictType'},
            columns:['rowid','AppId','dictionaryType','lingma_sys_is_delete'].map(name=>({name,type:'string',isPrimaryKey:name==='rowid'})),
            views:{default:{autoLoad:false},optionDefinitions:{autoLoad:false}}},
          _Base_DictData: {modelBinding: {modelId: 'DICT-ID', modelName: '_Base_DictData'},
          columns: ['rowid', 'typeid', 'val', 'txt'].map(name => ({name, type: 'string', isPrimaryKey: name === 'rowid'})),
          views: Object.fromEntries([['default', {autoLoad: false}], ...DICTIONARY_VIEWS.map(viewId => [viewId, {autoLoad: false, valueField: 'val', labelField: 'txt',
            filterExpression: {field: 'typeid', operator: 'eq', value: viewId}}])])}}})
        bindRows(dictionary.getView('_Base_DictType','optionDefinitions')!,dictionaryTypes,{readRows:async()=>{
          await beforeDefinitionRead()
          return dictionaryTypes
        }})
        datasets.push(dictionary)
        for (const viewId of DICTIONARY_VIEWS) bindRows(dictionary.getView('_Base_DictData', viewId)!, dictionaryRows,{readRows:()=>{beforeChoiceRead();return dictionaryRows}})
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
    navigationChoices: blueprintChoiceFields(navigationChoiceKeys,key=>runtime.resolveView(key)),
    dataSpaceCatalog: () => runtime.resolveView(BLUEPRINT_DATA_SPACE_CATALOG_KEY),
  })
  const selectedNode = ref<{nodeId: string}>()
  const revision = ref(0), editingProject = ref('EXECUTION')
  const dataSpaceBinding = computed(() => {
    void revision.value
    const node = selectedNode.value
    if (!node || owner.nodeId !== node.nodeId || owner.projectId !== editingProject.value) return undefined
    return owner.dataSpaceBinding
  })
  const projectPlanningDocumentImportDialogVisible = ref(false)
  const state = {
    projectPlanningDocumentImportDialogVisible,
    planningToolChecks:ref<{source:string;detail:string;checking:boolean;check:()=>Promise<void>}[]>([]),
    planningNodes:ref<DevState['planningNodes']['value']>([]),
    planningTargets:ref<DevState['planningTargets']['value']>([]),
    planningAdjustment:ref<DevState['planningAdjustment']['value']>(),
    planningRequirement: ref(''), planningFeedback: ref<{ text: string; type: 'warning'; requiresReopen?: boolean }>(),
    planningFileReview:ref<DevState['planningFileReview']['value']>(),
    handleProjectPlanningDocumentFileSelected:vi.fn(),recheckPlanningFile:vi.fn(),
    projectPlanningAttachmentRef: ref('orders.docx'), projectPlanningAiTimeline: ref([]),
    projectPlanningAiRunning: ref(false), projectPlanningDocumentUploading: ref(false),
    openProjectPlanningDocumentImportDialog: vi.fn(() => { projectPlanningDocumentImportDialogVisible.value = true }),
    closeProjectPlanningDocumentImportDialog: vi.fn(() => { projectPlanningDocumentImportDialogVisible.value = false }),
    runProjectPlanningDocumentImportAi: vi.fn(), approveAiTool: vi.fn(), rejectAiTool: vi.fn(), abortAiTool: vi.fn(),
    get projectId() {return editingProject.value},
    blueprintWorkspaceDataView: shallowRef(owner), blueprintPageRuntime: shallowRef(runtime),
    selectedNode, externalDataViewRevision: revision, scenarioDefinitionRevision: ref(0),
    activePageId: ref(''), projectRevision: ref(0), aiToolApprovalPending: ref<Array<{id:string;moduleId:string;toolName:string;argsPreview:string}>>([]), pageAiReview: shallowRef<DevState['pageAiReview']['value']>([]), hasUnresolvedPageAiFiles: () => false, capturePageAiDecisions: () => ({read: async () => [], assertCurrent: vi.fn()}), pageDesignAiRunning: ref(false),
    capturePlanningBatchCheck: vi.fn<()=>undefined|(()=>Promise<{type:'warning';text:string}>)>(),
    hasPendingBlueprintWrite: () => false, hasUnconfirmedBlueprintWrite: () => false, allSaving: ref(false), pageIoBusy: ref(false),
    persistedDataSpaceId: computed(() => dataSpaceBinding.value?.persistedId ?? ''),
    sceneBindingPending: computed(() => dataSpaceBinding.value?.pending ?? false),
    blueprintNodeFieldAccess: (field: string) => ({read: owner.canRead(field), write: owner.canWrite(field)}),
    hasAnyDirty: computed(() => {void revision.value; return owner.dirty}),
    hasAnyFileDirty: ref(false), blueprintSaving: ref(false), editor: {hasPendingScenarioChanges: false}, project: {},
    openEditingProject: vi.fn(async ({projectId}: {projectId: string}) => {editingProject.value = projectId; return true}),
    loadBlueprintWorkspaceDataView: vi.fn(async () => owner),
    loadBlueprintLazyTreeFromDataView: vi.fn(async () => owner.loadProjectTreeLazy()),
    loadBlueprintChildrenFromDataView: vi.fn(async (nodeId: string) => {await owner.loadChildren(nodeId); revision.value++}),
    locateBlueprintNodeFromDataView: vi.fn(async (nodeId: string) => owner.locateNode(nodeId)),
    addBlueprintModuleNode: vi.fn(async (_parent: string | null, _fields?: Readonly<Record<string, string>>) => 'NODE-2'),
    saveBlueprintModuleCandidate: vi.fn(async (candidate: BlueprintModuleCommand) => String(await owner.saveModuleCandidate(candidate))),
    removeNodeByIdAndWait: vi.fn(async () => true),
    statusMessages: ref<Array<{text: string}>>([]),
    selectNodeById: vi.fn(async (nodeId: string) => {await owner.load(nodeId); selectedNode.value = {nodeId}}),
    refreshBlueprintTreeProjection: vi.fn(),
    notifyExternalDataViewChanged: () => {revision.value++},
    childCreateActionState: () => 'disabled',
    loadNavigationDictionaryOptions: vi.fn((keys:readonly DataViewKey[])=>refreshNavigationOptions({
      blueprintPageRuntime:shallowRef(runtime),projectId:computed(()=>editingProject.value),blueprintWorkspaceLoadRevision:workspaceRevision,
    },keys)),
  }
  fixtureState.current = state
  let loadCount = 0
  vi.mocked(loadLowcodeRuntimeScenario).mockImplementation(async () => {
    const dataSet = catalogDataSet()
    bindRows(dataSet.getView('Base_AppSystemList')!, fixtureState.applications ?? [{rowid: TARGET, AppName: 'Designed application'}], {hidden})
    if (++loadCount === 1 && candidateLoaded) await candidateLoaded(dataSet)
    return dataSet
  })
  pageCapture.page = undefined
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
  return {page: readPageInstance(), state, owner, view, rows, spaceCatalogRows, save, wrapper, router, path, versionRows, versionSave, receiptSaves, dictionaryRows, dictionaryTypes, beforeChoiceRead, beforeDefinitionRead}
}

/** 走页面真实入口，按当前模态窗口找按钮。缺少入口或按钮立即失败。 */
export async function openPlanningDialog(wrapper: Awaited<ReturnType<typeof setup>>['wrapper']) {
  const trigger = wrapper.findAll('button').find(item => item.text() === 'AI 策划')
  if (!trigger) throw Error('缺少 AI 策划入口')
  await trigger.trigger('click')
  await flushPromises()
  const dialog: Element | null = document.querySelector('.project-planning-import') ?? wrapper.element.querySelector('.project-planning-import')
  if (!dialog) throw Error('未打开项目策划窗口')
  const findButton = (label: string) => {
    const button = Array.from(dialog.closest('[role=dialog]')?.querySelectorAll('button') ?? [])
      .find(item => item.textContent?.trim() === label)
    if (!button) throw Error(`策划窗口未找到按钮 ${label}`)
    return button
  }
  return {dialog, findButton}
}

/** 在同一策划对话框内修订当前项，再切到下一项验证迟回不会覆盖新稿。 */
export async function verifyPlanningAdjustment(
  {state,router}: Pick<Awaited<ReturnType<typeof setup>>, 'state' | 'router'>,
  {dialog,findButton}: Awaited<ReturnType<typeof openPlanningDialog>>,
) {
  state.planningAdjustment.value={nodeId:'original-key',fields:[{field:'memo',value:'初稿'}]}
  const service=SparkComponent.buildPageService(router)
  const call=vi.spyOn(SparkComponent,'consumeRequiredPageService').mockReturnValue(service)
  const prompt=vi.spyOn(service,'showPrompt').mockResolvedValueOnce('修订稿').mockImplementationOnce(async()=>{
    state.planningAdjustment.value={nodeId:'second-key',fields:[{field:'memo',value:'下一项'}]}
    return '旧稿迟回'
  })
  try {
    await flushPromises()
    findButton('修订说明').click()
    await flushPromises()
    expect(prompt).toHaveBeenCalledWith(expect.stringContaining('original-key'),'修订说明',{defaultValue:'初稿'})
    expect(dialog.textContent).toContain('修订稿')
    findButton('修订说明').click()
    await flushPromises()
    expect(dialog.textContent).toContain('下一项')
    expect(dialog.textContent).not.toContain('旧稿迟回')
    expect(state.approveAiTool).not.toHaveBeenCalled()
  } finally { call.mockRestore() }
}

/** 工作台按原键选取同名节点，清空选区不能回退到整项策划。 */
export async function verifyPlanningSelection() {
  const {state,wrapper}=await setup({nodeId:'NODE-1'})
  state.planningTargets.value=['a','b','c'].map(nodeId=>({nodeId,kind:'page',title:'同名',requirement:`人工${nodeId}`}))
  const {findButton,dialog}=await openPlanningDialog(wrapper)
  findButton('指定节点重新生成').click()
  await flushPromises()
  expect(findButton('重新生成所选节点（0）').disabled).toBe(true)
  for(const label of ['选入 a','选入 c','移除 a','选入 b']){
    findButton(label).click()
    await flushPromises()
  }
  expect(dialog.textContent).toContain('只修改所选节点的名称和说明')
  findButton('重新生成所选节点（2）').click()
  await flushPromises()
  expect(state.runProjectPlanningDocumentImportAi).toHaveBeenCalledWith(['b','c'])
  expect(state.runProjectPlanningDocumentImportAi).toHaveBeenCalledOnce()
}

/** 工具回传与蓝图保存回执必须分别只读核验。 */
export async function verifyPendingPlanning() {
  const {state, wrapper} = await setup({nodeId: 'NODE-1'})
  const verifyTool=vi.fn(async()=>undefined)
  const check=vi.fn(async()=>({type:'warning' as const,text:'新增 A 已对上，修改 B 不可读取'}))
  vi.spyOn(state, 'hasUnconfirmedBlueprintWrite').mockReturnValue(true)
  state.capturePlanningBatchCheck.mockReturnValue(check)
  state.planningToolChecks.value=[{source:'会话 S',detail:'待核调用',checking:false,check:verifyTool}]
  const {dialog, findButton} = await openPlanningDialog(wrapper)
  const start = findButton('开始项目策划')
  start.click()
  await flushPromises()
  expect(dialog.textContent).toContain('核验')
  expect(start.disabled).toBe(true)
  findButton('只核工具回传').click()
  await flushPromises()
  expect(verifyTool).toHaveBeenCalledOnce()
  expect(check).not.toHaveBeenCalled()
  findButton('只核原批节点').click()
  await flushPromises()
  expect(check).toHaveBeenCalledOnce()
  expect(dialog.textContent).toContain('新增 A 已对上，修改 B 不可读取')
  expect(state.runProjectPlanningDocumentImportAi).not.toHaveBeenCalled()
}
