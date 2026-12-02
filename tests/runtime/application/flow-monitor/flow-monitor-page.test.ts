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
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/lowcode-data-space-assembler'
import * as scenarioLoader from '@/platform-adapters/data-space/lowcode-data-space-runtime'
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
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'unexpected-creator'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'unreadable-returned-key'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'missing-creator-count'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'partial-creator-result'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'changed-source-scope'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'restored-source-scope'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'readable-subset'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'source-label-change'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'retry'},
  {label: '办理', buildRoute: buildFlowRunPageRoute, hidden: false, lookup:'retry'},
  {label: '运行详情', buildRoute: buildFlowRunDetailRoute, hidden: false, lookup:'host-retry'},
])('checks original process identities for $label (hidden definition: $hidden, creator: $lookup)', async ({label, buildRoute, hidden, lookup}) => {
  const scene = 'E328FBBF518141973C575D612CD75151'
  const path = '/apps/APP/monitor'
  const source = readFileSync('config/pages/system/flow-monitor/pagedata.json', 'utf8')
  const tables = JSON.parse(source).tables as Record<string, {modelBinding: {modelId: string}; views: {default: {queryConfig: {fields: string[]}}}}>
  const fields = Object.fromEntries(Object.entries(tables).map(([name, table]) => [name, table.views.default.queryConfig.fields]))
  const models = buildFormalModels(fields).map(model => {
    const id = tables[model.name]!.modelBinding.modelId
    return {...model, id, primaryKey: 'rowid', fields: model.fields.map(field => {
      const numericCreator = lookup === 'numeric-creator' && ((model.name === 'View_FlowObjList' && field.name === 'CrtUserID')
        || (model.name === 'Base_UserInfo' && field.name === 'rowid'))
      return {...field, modelId: id, primaryKey: field.name === 'rowid', type: numericCreator ? 'number' : field.type}
    })}
  })
  const http = new ApiBackend()
  http.primaryKeys['Base_UserInfo'] = 'rowid'
  if (hidden) http.hiddenFields['View_FlowObjList'] = ['WFMID']
  const exactCreator = lookup === 'padded-creator' ? {rowid: ' CREATOR-ON-PAGE ', UserName: '原文本键创建人'}
    : lookup === 'numeric-creator' ? {rowid: 17, UserName: '原数字键创建人'} : undefined
  const creatorId = exactCreator?.rowid ?? (lookup === 'no-creator' ? '' : lookup === 'blank-creator' ? '  ' : 'CREATOR-ON-PAGE')
  const secondCreatorId = lookup === 'retry' ? 'NEXT-CREATOR' : lookup === 'readable-subset' ? 'NO-READABLE-CREATOR' : creatorId
  http.records = {
    View_FlowObjList: [
      {rowid: 'WF1', WFMID: 'DEF1', TITLE: '第一条', CrtUserID: creatorId},
      {rowid: 'WF2', WFMID: 'DEF2', TITLE: '第二条', CrtUserID: secondCreatorId},
    ],
    Base_UserInfo: [
      {rowid:'UNRELATED-USER',UserName:'其他人员'},
      {rowid:'CREATOR-ON-PAGE',UserName:'本页创建人'},
      {rowid:'NEXT-CREATOR',UserName:'新查询创建人'},
      {rowid:'17',UserName:'数字同名文本键人员'},
      ...(exactCreator ? [exactCreator] : []),
    ],
  }
  if(lookup==='hidden-creator')http.hiddenFields['View_FlowObjList']=['CrtUserID']
  if(lookup==='masked-creator')http.maskedFields['View_FlowObjList']=['CrtUserID']
  if (lookup==='unreadable-returned-key') http.hiddenFields['Base_UserInfo']=['rowid']
  let changeCreatorResponse = ['unexpected-creator','missing-creator-count','partial-creator-result'].includes(lookup)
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
    return response
  }})
  let releaseOlder: (()=>void)|undefined
  let firstLookup=true, failCreator=false
  const changesSourceScope = lookup==='changed-source-scope' || lookup==='restored-source-scope'
  http.beforeDefinitionRead=async table=>{
    if(table==='Base_UserInfo'&&failCreator){failCreator=false;throw Error('创建人读取失败')}
    if(table!=='Base_UserInfo'||!firstLookup)return
    firstLookup=false
    if(lookup==='late-creator' || changesSourceScope || lookup==='source-label-change')await new Promise<void>(resolve=>{releaseOlder=resolve})
  }
  const api = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'scope', headers: {'X-AppId': 'APP'}})})
  const ds = new LowcodeDataSpaceAssembler(api, http).assemble({config: new ScenarioViewConfig(scene, source),
    space: {dataSpaceId: scene, name: 'Flow monitor'}, models, relations: []}).dataSet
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
    }else if(['unexpected-creator','unreadable-returned-key','missing-creator-count','partial-creator-result'].includes(lookup)){
      const creators = ds.getView('Base_UserInfo')!
      await vi.waitFor(() => expect(creators.loadingError).toBeInstanceOf(Error))
      expect(creators.rows).toEqual([])
      expect(wrapper.text()).not.toContain('本页创建人')
      await vi.waitFor(() => expect(wrapper.text()).toContain(creators.loadingError?.message ?? '缺少创建人查询诊断'))
      delete http.hiddenFields['Base_UserInfo']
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
      expect(request).toContain('CREATOR-ON-PAGE')
      expect(request).not.toContain('UNRELATED-USER')
      if (lookup==='readable-subset') {
        expect(request).toContain('NO-READABLE-CREATOR')
        expect(ds.getView('Base_UserInfo')?.loadingError).toBeNull()
      }
      expect(ds.getView('Base_UserInfo')?.rows.map(row=>row['rowid'])).toEqual(['CREATOR-ON-PAGE'])
    }
    const navigate = vi.spyOn(router, 'push')
    await buttons()[lookup==='retry'?0:1]!.trigger('click')
    await flushPromises()
    if (hidden) {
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
