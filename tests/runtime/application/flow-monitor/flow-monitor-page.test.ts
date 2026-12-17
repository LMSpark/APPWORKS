import {readFileSync} from 'node:fs'
import {expect, it, vi} from 'vitest'
import {config, flushPromises, mount} from '@vue/test-utils'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus from 'element-plus'
import {DataSpaceRuntimeApi, DataViewFilter} from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import {isRecord} from '@spark-appworks/spark-utils'
import FlowMonitorPage from '@/views/features/system/flow-monitor/ui/flow-monitor-page.vue'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import * as scenarioLoader from '@/platform-adapters/data-space/runtime'
import {buildFlowRunDetailRoute, buildFlowRunPageRoute} from '@/platform-adapters/resources/system/workflow/manage'
import {withTestPageService} from '../../../support/helpers/page-service-host'
import {ApiBackend} from '../../page/api-provider/api-provider.fixture'
import {buildFormalModels} from '../../page/structured-config/catalog/structured-config-catalog.fixture'

it.each([
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'visible'},
  {label: '办理', buildRoute: buildFlowRunPageRoute, hidden: false, lookup:'visible'},
  {label: '办理', buildRoute: buildFlowRunPageRoute, hidden: true, lookup:'visible'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'hidden-creator'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'masked-creator'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'no-creator'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'blank-creator'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'padded-creator'},
  {label: '办理', buildRoute: buildFlowRunPageRoute, hidden: false, lookup:'numeric-creator'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'late-creator'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'reopen-with-late-creator'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'unexpected-creator'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'unreadable-returned-key'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'unreadable-physical-key'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'missing-physical-key'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'duplicate-reference'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'missing-creator-count'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'partial-creator-result'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'changed-source-scope'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'restored-source-scope'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'readable-subset'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'unmapped-creator'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'masked-returned-name'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'source-label-change'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'retry'},
  {label: '办理', buildRoute: buildFlowRunPageRoute, hidden: false, lookup:'retry'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'host-retry'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'padded-instance'},
  {label: '办理', buildRoute: buildFlowRunPageRoute, hidden: false, lookup:'padded-instance'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'padded-model'},
  {label: '办理', buildRoute: buildFlowRunPageRoute, hidden: false, lookup:'padded-model'},
  ...['status-visible', 'status-hidden', 'status-no-people', 'status-unknown', 'status-duplicate'].map(lookup => ({label:'运行详情', buildRoute:buildFlowRunDetailRoute, hidden:false, lookup})),
])('checks original process identities for $label (hidden definition: $hidden, creator: $lookup)', async ({label, buildRoute, hidden, lookup}) => {
  const scene = 'E328FBBF518141973C575D612CD75151'
  const path = '/apps/APP/monitor'
  const source = readFileSync('config/pages/system/flow-monitor/pagedata.json', 'utf8')
  const tables = JSON.parse(source).tables as Record<string, {modelBinding: {modelId: string}; views: {default: {queryConfig: {fields: string[]}}}}>
  const fields = Object.fromEntries(Object.entries(tables).map(([name, table]) => [name, table.views.default.queryConfig.fields]))
  fields['Base_UserInfo'] = ['ID', ...(fields['Base_UserInfo'] ?? [])]
  const models = buildFormalModels(fields).map(model => {
    const id = tables[model.name]!.modelBinding.modelId
    return {...model, id, fields: model.fields.map(field => {
      const numericCreator = lookup === 'numeric-creator' && ((model.name === 'View_FlowObjList' && field.name === 'CrtUserID')
        || (model.name === 'Base_UserInfo' && field.name === 'rowid'))
      return {...field, modelId: id, type: numericCreator ? 'number' : field.type}
    })}
  })
  const http = new ApiBackend()
  http.primaryKeys['Base_UserInfo'] = 'ID'
  if (hidden) http.hiddenFields['View_FlowObjList'] = ['WFMID']
  const exactCreator = lookup === 'padded-creator' ? {rowid: ' CREATOR-ON-PAGE ', UserName: '原文本键创建人'}
    : lookup === 'numeric-creator' ? {rowid: 17, UserName: '原数字键创建人'} : undefined
  const creatorId = exactCreator?.rowid ?? (lookup === 'no-creator' ? '' : lookup === 'blank-creator' ? '  '
    : lookup === 'unmapped-creator' ? 'UNMAPPED-CREATOR' : 'CREATOR-ON-PAGE')
  const secondCreatorId = lookup === 'retry' ? 'NEXT-CREATOR' : lookup === 'readable-subset' ? 'NO-READABLE-CREATOR' : creatorId
  const instance = lookup === 'padded-instance' ? ' WF2' : 'WF2'
  const modelId = lookup === 'padded-model' ? 'DEF2 ' : 'DEF2'
  http.records = {
    View_FlowObjList: [
      {rowid: 'WF1', WFMID: 'DEF1', TITLE: '第一条', CrtUserID: creatorId},
      {rowid: instance, WFMID: modelId, TITLE: '第二条', CrtUserID: secondCreatorId},
    ],
    Base_UserInfo: [
      {rowid:'UNRELATED-USER',UserName:'其他人员'},
      {rowid:'CREATOR-ON-PAGE',UserName:'本页创建人'},
      {rowid:'NEXT-CREATOR',UserName:'新查询创建人'},
      {rowid:'17',UserName:'数字同名文本键人员'},
      ...(exactCreator ? [exactCreator] : []),
    ].map((row, index) => ({ID: `PERSON-${index}`, ...row})),
  }
  if (lookup.startsWith('status-')) {
    http.records['Dict_state'] = [{rowid:'S1', val:'1', txt:'等待补充资料'}, {rowid:'S2', val:'0', txt:'已正常归档'}]
    if (lookup === 'status-duplicate') http.records['Dict_state'].push({rowid:'S3', val:'1', txt:'互相冲突的终态'})
    const records = http.records['View_FlowObjList']!
    Object.assign(records[0]!, {status:'1', UserNameList:''})
    Object.assign(records[1]!, {status:lookup === 'status-unknown' ? 'OTHER' : '0', UserNameList:'原办理人甲'})
    if (lookup === 'status-hidden') http.hiddenFields['View_FlowObjList'] = ['status']
    if (lookup === 'status-no-people') http.hiddenFields['View_FlowObjList'] = ['UserNameList']
  }
  if (lookup === 'duplicate-reference') http.records['Base_UserInfo']?.push({ID: 'DUPLICATE-PERSON', rowid: creatorId, UserName: '重复引用人员'})
  if(lookup==='hidden-creator')http.hiddenFields['View_FlowObjList']=['CrtUserID']
  if(lookup==='masked-creator')http.maskedFields['View_FlowObjList']=['CrtUserID']
  if (lookup==='unreadable-returned-key') http.hiddenFields['Base_UserInfo']=['rowid']
  if (lookup==='unreadable-physical-key') http.hiddenFields['Base_UserInfo']=['ID']
  if (lookup==='masked-returned-name') http.maskedFields['Base_UserInfo']=['UserName']
  let changeCreatorResponse = ['unexpected-creator','missing-creator-count','partial-creator-result','missing-physical-key'].includes(lookup)
  http.interceptors.response.use({onResponse(response) {
    if (!changeCreatorResponse || !isRecord(response.data) || !isRecord(response.data['Result'])) return response
    const payload = response.data['Result']['data']
    if (!isRecord(payload) || !Array.isArray(payload['Items'])) return response
    const first = payload['Items'][0]
    if (!isRecord(first) || !Object.hasOwn(first, 'UserName')) return response
    changeCreatorResponse = false
    if (lookup==='unexpected-creator') first['rowid']='UNRELATED-USER'
    if (lookup==='missing-creator-count') delete payload['Count']
    if (lookup==='partial-creator-result') payload['Count']=2
    if (lookup==='missing-physical-key') delete first['ID']
    return response
  }})
  let releaseOlder: (()=>void)|undefined
  let firstLookup=true, failCreator=false
  const changesSourceScope = lookup==='changed-source-scope' || lookup==='restored-source-scope'
  http.beforeDefinitionRead=async table=>{
    if(table==='Base_UserInfo'&&failCreator){failCreator=false;throw Error('创建人读取失败')}
    if(table!=='Base_UserInfo'||!firstLookup)return
    firstLookup=false
    if (['late-creator', 'reopen-with-late-creator', 'source-label-change'].includes(lookup) || changesSourceScope) {
      await new Promise<void>(resolve => {releaseOlder=resolve})
    }
  }
  const api = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'scope', headers: {'X-AppId': 'APP'}})})
  const assemble = () => new LowcodeDataSpaceAssembler(api, http).assemble({config: new ScenarioViewConfig(scene, source),
    space: {dataSpaceId: scene, name: 'Flow monitor'}, models, relations: []}).dataSet
  const ds = assemble()
  const loader = vi.spyOn(scenarioLoader, 'loadLowcodeRuntimeScenario').mockResolvedValue(ds)
  if (lookup==='host-retry') loader.mockRejectedValueOnce(Error('流程场景首次装配失败'))
  const target = buildRoute({wfid: 'WF2', flowid: 'DEF2'}, {projectId: 'APP'})
  const router = createRouter({history: createMemoryHistory(), routes: [
    {path, component: FlowMonitorPage, meta: {nodeId: 'MONITOR', blueprintScenarioId: scene, systemPageIdentityState: 'resolved'}},
    {path: target.path, component: {template: '<div>运行详情目标</div>'}},
  ]})
  await router.push(path)
  registerAllRenderers()
  const originalStubs = config.global.stubs
  const stubs = {...originalStubs}
  for (const name of ['SparkComponentRenderer', 'spark-component-renderer', 'el-table', 'el-table-column', 'el-button']) delete stubs[name]
  config.global.stubs = stubs
  const wrapper = mount(withTestPageService(RouterView, router), {attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  try {
    const buttons = () => wrapper.findAll('button').filter(button => button.text() === label)
    const retry = async () => {
      const button = wrapper.findAll('button').find(item => item.text() === '重试')
      if (!button) throw Error('缺少正式重试按钮')
      await button.trigger('click')
      await flushPromises()
    }
    if (lookup==='host-retry') {
      await vi.waitFor(() => expect(wrapper.text()).toContain('流程场景首次装配失败'))
      await retry()
      await vi.waitFor(() => expect(loader).toHaveBeenCalledTimes(2))
    }
    await vi.waitFor(() => expect(buttons(), wrapper.text()).toHaveLength(2))

    if (lookup.startsWith('status-')) {
      const rows = wrapper.findAll('.el-table__row')
      const first = rows.find(item => item.text().includes('第一条'))!.text()
      const second = rows.find(item => item.text().includes('第二条'))!.text()
      expect(first).not.toContain('流程结束')
      expect(first).not.toContain('当前办理人员：无')
      expect(first.includes('等待补充资料')).toBe(lookup !== 'status-hidden' && lookup !== 'status-duplicate')
      if (lookup === 'status-duplicate') expect(first).toContain('状态待核实')
      expect(second.includes('原办理人甲')).toBe(lookup !== 'status-no-people')
      expect(second.includes('已正常归档')).toBe(lookup !== 'status-hidden' && lookup !== 'status-unknown')
      if (lookup === 'status-unknown') expect(second).toContain('状态待核实')
      expect(http.saves).toHaveLength(0)
      return
    }
    if (exactCreator) {
      await vi.waitFor(() => expect(ds.getView('Base_UserInfo')?.rows).toHaveLength(1))
      expect(ds.getView('Base_UserInfo')?.rows.map(row => row['rowid'])).toEqual([exactCreator.rowid])
      const creatorReads = http.reads.filter(read => read.table === 'Base_UserInfo')
      expect(creatorReads).toHaveLength(1)
      expect(creatorReads[0]?.data).toMatchObject({Table: [{Name: 'Base_UserInfo', Filter: {
        Field: 'rowid', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: [exactCreator.rowid]},
      }}]})
      await vi.waitFor(() => expect(wrapper.text()).toContain(exactCreator.UserName))
      expect(wrapper.text()).not.toContain('本页创建人')
      expect(wrapper.text()).not.toContain('数字同名文本键人员')
    }else if(['hidden-creator','masked-creator','no-creator','blank-creator'].includes(lookup)){
      expect(http.reads.filter(read=>read.table==='Base_UserInfo')).toHaveLength(0)
      expect(wrapper.text()).not.toContain('本页创建人')
    }else if (lookup === 'unmapped-creator' || lookup === 'masked-returned-name') {
      const creators = ds.getView('Base_UserInfo')!
      await vi.waitFor(() => expect(creators.countReported).toBe(true))
      expect(creators.loadingError).toBeNull()
      expect(creators.rows).toHaveLength(lookup === 'unmapped-creator' ? 0 : 1)
      expect(wrapper.text()).not.toContain('本页创建人')
    }else if (lookup === 'reopen-with-late-creator') {
      await vi.waitFor(() => expect(releaseOlder).toBeDefined())
      await router.push(target)
      await vi.waitFor(() => expect(ds.destroyed).toBe(true))
      http.records['View_FlowObjList'] = http.records['View_FlowObjList']?.map(row => ({...row, CrtUserID: 'NEXT-CREATOR'})) ?? []
      const reopened = assemble()
      loader.mockResolvedValueOnce(reopened)
      await router.push(path)
      await vi.waitFor(() => expect(wrapper.text()).toContain('新查询创建人'))
      releaseOlder?.()
      await flushPromises()
      expect(wrapper.text()).not.toContain('本页创建人')
      expect(reopened.getView('Base_UserInfo')?.rows.map(row => row['rowid'])).toEqual(['NEXT-CREATOR'])
    }else if(lookup==='late-creator'){
      await vi.waitFor(()=>expect(releaseOlder).toBeDefined())
      const records=http.records['View_FlowObjList']
      if(!records)throw new Error('Missing process fixture')
      http.records['View_FlowObjList']=records.map(row=>({...row,CrtUserID:'NEXT-CREATOR'}))
      await ds.getView('View_FlowObjList')?.refresh()
      await vi.waitFor(()=>expect(wrapper.text()).toContain('新查询创建人'))
      releaseOlder?.()
      await flushPromises()
      expect(wrapper.text()).not.toContain('本页创建人')
      expect(ds.getView('Base_UserInfo')?.rows.map(row=>row['rowid'])).toEqual(['NEXT-CREATOR'])
    }else if(['unexpected-creator','unreadable-returned-key','unreadable-physical-key','missing-physical-key',
      'missing-creator-count','partial-creator-result','duplicate-reference'].includes(lookup)){
      const creators = ds.getView('Base_UserInfo')!
      await vi.waitFor(() => expect(creators.loadingError).toBeInstanceOf(Error))
      expect(creators.rows).toEqual([])
      expect(wrapper.text()).not.toContain('本页创建人')
      await vi.waitFor(() => expect(wrapper.text()).toContain(creators.loadingError?.message ?? '缺少创建人查询诊断'))
      delete http.hiddenFields['Base_UserInfo']
      if (lookup === 'duplicate-reference') http.records['Base_UserInfo']?.pop()
      const beforeRetry = http.reads.length
      await retry()
      await vi.waitFor(() => expect(wrapper.text()).toContain('本页创建人'))
      expect(http.reads.slice(beforeRetry).map(read => read.table)).toEqual(['Base_UserInfo'])
      expect(creators.rows.map(row => row['rowid'])).toEqual(['CREATOR-ON-PAGE'])
      expect(loader).toHaveBeenCalledTimes(1)
    }else if(changesSourceScope){
      const list=ds.getView('View_FlowObjList')!, creators=ds.getView('Base_UserInfo')!
      await vi.waitFor(() => expect(releaseOlder).toBeDefined())
      const previousFilter = list.filterExpression
      list.filterExpression=DataViewFilter.condition({field:'TITLE',operator:'contains',value:'条'}).toJSON()
      if (lookup==='restored-source-scope') list.filterExpression=previousFilter
      releaseOlder?.()
      await flushPromises()
      expect(creators.rows).toEqual([])
      expect(wrapper.text()).not.toContain('本页创建人')
      expect(http.reads.filter(read=>read.table==='Base_UserInfo')).toHaveLength(1)
      await list.refresh()
      await vi.waitFor(() => expect(wrapper.text()).toContain('本页创建人'))
      expect(http.reads.filter(read=>read.table==='Base_UserInfo')).toHaveLength(2)
    }else if(lookup==='source-label-change'){
      await vi.waitFor(() => expect(releaseOlder).toBeDefined())
      ds.getTable('View_FlowObjList')!.updateColumn('TITLE', {label:'新的标题标签'})
      releaseOlder?.()
      await vi.waitFor(() => expect(wrapper.text()).toContain('本页创建人'))
      expect(http.reads.filter(read=>read.table==='Base_UserInfo')).toHaveLength(1)
    }else if(lookup==='retry'){
      const list=ds.getView('View_FlowObjList')!, creators=ds.getView('Base_UserInfo')!
      http.paginatedTables.add('View_FlowObjList')
      const filter=DataViewFilter.condition({field:'TITLE',operator:'contains',value:'条'}).toJSON()
      list.filterExpression=filter
      await list.setPageSize(1)
      await vi.waitFor(()=>expect(creators.rows.map(row=>row['rowid'])).toEqual(['CREATOR-ON-PAGE']))
      failCreator=true
      await list.setPage(2)
      await vi.waitFor(()=>expect(wrapper.text()).toContain('创建人读取失败'))
      expect(list.rows.map(row=>row['rowid'])).toEqual(['WF2'])
      const beforeRetry=http.reads.length
      await retry()
      expect(loader).toHaveBeenCalledTimes(1)
      await vi.waitFor(()=>expect(wrapper.text()).toContain('新查询创建人'))
      expect(list.page).toBe(2)
      expect(list.filterExpression).toEqual(filter)
      expect(list.rows.map(row=>row['rowid'])).toEqual(['WF2'])
      expect(creators.rows.map(row=>row['rowid'])).toEqual(['NEXT-CREATOR'])
      const readbacks=http.reads.slice(beforeRetry)
      expect(readbacks.map(read=>read.table)).toEqual(['Base_UserInfo'])
      expect(JSON.stringify(readbacks[0]?.data)).toContain('NEXT-CREATOR')
      expect(JSON.stringify(readbacks[0]?.data)).not.toContain('CREATOR-ON-PAGE')
      expect(wrapper.text()).not.toContain('创建人读取失败')
    }else{
      await vi.waitFor(()=>expect(wrapper.text()).toContain('本页创建人'))
      const creatorReads=http.reads.filter(read=>read.table==='Base_UserInfo')
      expect(creatorReads).toHaveLength(1)
      const request=JSON.stringify(creatorReads.at(-1)?.data)
      expect(creatorReads[0]?.data).toMatchObject({Table: [{Fields: expect.arrayContaining([{Name: 'ID', IsOutput: true}])}]})
      expect(request).toContain('CREATOR-ON-PAGE')
      expect(request).not.toContain('UNRELATED-USER')
      if (lookup==='readable-subset') {
        expect(request).toContain('NO-READABLE-CREATOR')
        expect(ds.getView('Base_UserInfo')?.loadingError).toBeNull()
      }
      expect(ds.getView('Base_UserInfo')?.rows.map(row=>row['rowid'])).toEqual(['CREATOR-ON-PAGE'])
      expect(ds.getView('Base_UserInfo')?.rows.map(row=>row['ID'])).toEqual(['PERSON-1'])
    }
    const invalidIdentity = lookup === 'padded-instance' || lookup === 'padded-model'
    if (invalidIdentity) expect(ds.getView('View_FlowObjList')?.rows[1]).toMatchObject({rowid: instance, WFMID: modelId})
    const navigate = vi.spyOn(router, 'push')
    await buttons()[lookup==='retry'?0:1]!.trigger('click')
    await flushPromises()
    if (hidden || invalidIdentity) {
      expect(navigate).not.toHaveBeenCalled()
      expect(router.currentRoute.value.path).toBe(path)
    } else {
      await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(target.path))
      expect(router.currentRoute.value.query).toEqual(target.query)
    }
    expect(http.saves).toHaveLength(0)
  } finally {
    releaseOlder?.()
    wrapper.unmount()
    config.global.stubs = originalStubs
    loader.mockRestore()
  }
})
