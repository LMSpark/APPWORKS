import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {buildRuntimeDataSetPlanText, type DataSet, type DataView} from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import blueprint from '../../../config/pages/application/project-blueprint/pagedata.json'
import {createApiService, pagedata} from '../page/api-provider/api-provider.fixture'

const api = createApiService()
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return api.state.http},
  lowcodeApi: {
    readRequestScope: () => api.service.readRequestScope(),
    dataSpace: {get design() {return api.service}, get runtime() {return api.state.runtime}},
  },
  lowcodeDesignFileUpload: {},
}))

const {loadScenarioDataSet} = await import('@/platform-adapters/data-space/runtime')
const {assembleLowcodeRuntimeDataSetPlan} = await import('@/platform-adapters/data-space/runtime')
const model = 'Base_NavigationInfo', scenarioId = blueprint.scenarioId
const {modelBinding, columns, crudConfig} = blueprint.tables.Base_NavigationInfo
const fields = ['rowid', 'SysId', 'prowid', 'FunName', 'NavigationUrl', 'MobileUrl', 'VersionId', 'conid']
const defaultView = {autoLoad: false, commitMode: 'staged' as const, queryConfig: {fields}}
const scenarioConfig = {scenarioId, tables: {[model]: {modelBinding, crudConfig, columns, views: {default: defaultView}}}}
const scopeError = '蓝图导航地址不属于应用作用域'
const appPage = 'vue:/features/data-platform/data-set-management/ui/data-set-list-page'
const first = 'NODE-1', second = 'NODE-2'
const foreignTargets = [
  'vue:/login',
  'vue:/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page',
  'vue:/features/organization/organization-structure/ui/organization-structure-page?source=blueprint',
]
const dataSets: DataSet[] = []

beforeEach(() => {
  pagedata[scenarioId] = JSON.stringify(scenarioConfig)
  api.reset({[model]: [
    {rowid: first, SysId: 'APP', prowid: 'ROOT', FunName: '原节点', conid: 'META', NavigationUrl: '', MobileUrl: '', VersionId: ''},
    {rowid: second, SysId: 'APP', prowid: 'ROOT', FunName: '另一节点', conid: '', MobileUrl: '', NavigationUrl: appPage, VersionId: ''},
  ]})
})

afterEach(() => {
  for (const dataSet of dataSets.splice(0)) dataSet.destroy()
  delete pagedata[scenarioId]
})

async function openBlueprint(options: Readonly<{named?: boolean; plan?: boolean}> = {}): Promise<DataView> {
  const configuration = pagedata[scenarioId]!
  const dataSet = options.plan
    ? await assembleLowcodeRuntimeDataSetPlan({projectId: 'APP', scenarioId, assertCurrent: () => undefined,
      text: buildRuntimeDataSetPlanText({
        scenarioId, space: {rowid: scenarioId, Name: '项目蓝图', Type: '数据源'},
        models: [{rowid: modelBinding.modelId, Name: model, MetaName: model, DbId: 'DB', Type: '数据库表', PrimaryKeyFields: 'rowid'}],
        fields: fields.map(name => ({rowid: `${modelBinding.modelId}-${name}`, dataModelId: modelBinding.modelId, type: 'dataModel', Name: name,
          FieldType: 'string', IsOutput: 1, IsPKey: name === 'rowid' ? 1 : 0})),
        relations: [], scenarioConfig: {scenarioId, tables: {[model]: {modelBinding, crudConfig, views: {default: {autoLoad: false}}}}},
      }),
    })
    : (await loadScenarioDataSet({scenarioId, config: new ScenarioViewConfig(scenarioId, configuration)})).dataSet
  dataSets.push(dataSet)
  const original = dataSet.getView(model)
  if (!original) throw Error('Missing blueprint view')
  const view = options.named ? original.createQueryView('namedEditor') : original
  view.commitMode = 'staged'
  view.queryContext = {projectId: 'APP'}
  await view.refresh()
  expect(view.rows).toHaveLength(2)
  return view
}

function save(view: DataView, ids?: readonly (string | number)[]) {
  return view.getDataSet()?.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ...(ids ? {ids: [...ids]} : {})}]})
}

describe('formal blueprint navigation address save rule', () => {
  it.each(foreignTargets)('preserves the edit and rejects a registered page from another scope (%s)', async target => {
    const view = await openBlueprint()
    view.updateEditingValue(first, 'NavigationUrl', target)
    await expect(save(view)).rejects.toThrow(scopeError)
    expect(view.getEditingRow(first)?.['NavigationUrl']).toBe(target)
    expect(api.state.http.saves).toHaveLength(0)
  })

  it('rejects a staged target in a separately named view before the batch writes another valid row', async () => {
    const view = await openBlueprint({named: true})
    view.updateEditingValue(first, 'NavigationUrl', foreignTargets[1])
    view.updateEditingValue(second, 'FunName', '同批有效编辑')
    expect((await view.applyEditingRows([first])).success).toBe(true)
    await expect(save(view, [first, second])).rejects.toThrow(scopeError)
    expect(view.getEditingRow(first)?.['NavigationUrl']).toBe(foreignTargets[1])
    expect(view.getEditingRow(second)?.['FunName']).toBe('同批有效编辑')
    expect(api.state.http.saves).toHaveLength(0)
  })

  it('rejects a new formal node with a foreign-scope target', async () => {
    const view = await openBlueprint()
    const row = await view.addRow({SysId: 'APP', prowid: 'ROOT', FunName: '新节点', NavigationUrl: foreignTargets[2]})
    const id = view.getPkKey(row)
    if (id === undefined) throw Error('Missing new row key')
    await expect(save(view, [id])).rejects.toThrow(scopeError)
    expect(api.state.http.saves).toHaveLength(0)
    expect(view.dirtyTracking.isPendingCreate(id)).toBe(true)
  })

  it.each([{plan: true}, {named: true}])('rejects a foreign mobile target before dispatch (%j)', async options => {
    const view = await openBlueprint(options)
    view.updateEditingValue(first, 'MobileUrl', foreignTargets[2])
    await expect(save(view, [first])).rejects.toThrow(scopeError)
    expect(view.getEditingRow(first)?.['MobileUrl']).toBe(foreignTargets[2])
    expect(api.state.http.saves).toHaveLength(0)
  })

  it('saves a mobile target without resubmitting a historical desktop address', async () => {
    api.state.http.records[model]![0]!['NavigationUrl'] = foreignTargets[0]
    const view = await openBlueprint()
    view.updateEditingValue(first, 'MobileUrl', appPage)
    await expect(save(view, [first])).resolves.toMatchObject({success: true})
    expect(api.state.http.saves[0]?.changed).toEqual([{rowid: first, MobileUrl: appPage}])
    const reopened = await openBlueprint()
    expect(reopened.rows.find(row => row['rowid'] === first)).toMatchObject({NavigationUrl: foreignTargets[0], MobileUrl: appPage})
  })

  it.each(['NavigationUrl', 'MobileUrl'])('checks the updated main scenario against %s before dispatch', async field => {
    const target = `cfg:orders?scenarioInputs=${encodeURIComponent(JSON.stringify({META:{enabled:false, offset:0, note:null}}))}`
    const view = await openBlueprint({named:true})
    view.updateEditingValue(first, field, target)
    await expect(save(view, [first])).resolves.toMatchObject({success:true})
    const reopened = await openBlueprint()
    expect(reopened.rows.find(row => row['rowid'] === first)?.[field]).toBe(target)
    reopened.updateEditingValue(first, 'conid', 'OTHER')
    await expect(save(reopened, [first])).rejects.toThrow('未声明的场景')
    expect(reopened.getEditingRow(first)?.['conid']).toBe('OTHER')
    expect(api.state.http.saves).toHaveLength(1)
    const replacement = target.replace('META', 'OTHER')
    reopened.updateEditingValue(first, field, replacement)
    await expect(save(reopened, [first])).resolves.toMatchObject({success:true})
    expect(api.state.http.saves[1]?.changed).toEqual([{rowid:first, conid:'OTHER', [field]:replacement}])
    const final = await openBlueprint()
    expect(final.rows.find(row => row['rowid'] === first)).toMatchObject({conid:'OTHER', [field]:replacement})
  })

  it.each(['additionalScenarioIds=META', 'additionalScenarioIds=BAD%40ID', 'scenarioInputs=%7B', 'nodeInputs=ignored'])(
    'rejects invalid configuration call through the Plan before writing %s', async query => {
      const view = await openBlueprint({plan:true})
      const target = `cfg:orders?${query}`
      view.updateEditingValue(first, 'MobileUrl', target)
      await expect(save(view, [first])).rejects.toThrow(/调用|场景|scenarioInputs/)
      expect(view.getEditingRow(first)?.['MobileUrl']).toBe(target)
      expect(api.state.http.saves).toHaveLength(0)
    })

  it('keeps an invalid static input draft out of the saved blueprint',async()=>{
    const view=await openBlueprint({plan:true})
    const target='cfg:orders?scenarioInputs=%7B%7D'
    view.updateEditingValue(first,'conid','')
    view.updateEditingValue(first,'NavigationUrl',target)
    await expect(save(view,[first])).rejects.toThrow('静态页面')
    expect(view.getEditingRow(first)?.['NavigationUrl']).toBe(target)
    expect(api.state.http.saves).toHaveLength(0)
  })

  it('binds the same rule when assembling a DataSet Plan', async () => {
    const view = await openBlueprint({plan: true})
    view.updateEditingValue(first, 'NavigationUrl', foreignTargets[1])
    await expect(save(view)).rejects.toThrow(scopeError)
    expect(api.state.http.saves).toHaveLength(0)
  })

  it('saves an unrelated change on a historical node without touching its old target', async () => {
    api.state.http.records[model]![0]!['NavigationUrl'] = foreignTargets[1]
    const view = await openBlueprint()
    view.updateEditingValue(first, 'VersionId', 'r=1;s=1;t=1')
    await expect(save(view, [first])).resolves.toMatchObject({success: true})
    expect(api.state.http.saves[0]?.changed).toEqual([{rowid: first, VersionId: 'r=1;s=1;t=1'}])
    const reopened = await openBlueprint()
    expect(reopened.rows.find(row => row['rowid'] === first)).toMatchObject({
      NavigationUrl: foreignTargets[1], VersionId: 'r=1;s=1;t=1',
    })
  })

  it('keeps navigation optional when creating a structural node', async () => {
    const view = await openBlueprint()
    const row = await view.addRow({SysId: 'APP', prowid: 'ROOT', FunName: '新模块'})
    const id = view.getPkKey(row)
    if (id === undefined) throw Error('Missing new module key')
    await expect(save(view, [id])).resolves.toMatchObject({success: true})
    expect(api.state.http.saves[0]?.added).toMatchObject([{SysId: 'APP', prowid: 'ROOT', FunName: '新模块'}])
  })

  it.each([{named:false,plan:false},{named:true,plan:false},{named:true,plan:true}])(
    'keeps a lost navigation receipt pending after reading the updated address (named $named, plan $plan)', async options => {
      const view = await openBlueprint(options)
      view.updateEditingValue(first, 'NavigationUrl', appPage)
      api.state.http.failAfterWrite = true
      await expect(save(view, [first])).rejects.toThrow('SPARK_SAVE_UNCONFIRMED')
      expect(view.hasUnconfirmedSave).toBe(true)
      expect(api.state.http.saves).toHaveLength(1)
      expect(api.state.http.records[model]?.[0]?.['NavigationUrl']).toBe(appPage)
      await expect(save(view, [first])).rejects.toThrow('SPARK_SAVE_RECOVERY_OUTCOME_REQUIRED')
      expect(view.hasUnconfirmedSaveFor([first])).toBe(true)
      expect(api.state.http.saves).toHaveLength(1)
    })

  it.each([appPage, 'cfg:tool', ''])('saves and reopens valid application navigation (%s)', async target => {
    const view = await openBlueprint()
    const id = target === appPage ? first : second
    view.updateEditingValue(id, 'NavigationUrl', target)
    await expect(save(view, [id])).resolves.toMatchObject({success: true})
    const reopened = await openBlueprint()
    expect(reopened.rows.find(row => row['rowid'] === id)?.['NavigationUrl']).toBe(target)
  })

  it.each(['NavigationUrl','MobileUrl'])('rejects a reserved Vue identity before writing %s', async field => {
    const view = await openBlueprint()
    const target = `${appPage}?mode=edit&%5F%5FsparkNavigationId=OTHER`
    view.updateEditingValue(first,field,target)
    await expect(save(view)).rejects.toThrow('保留身份参数')
    expect(api.state.http.saves).toHaveLength(0)
    expect(view.getEditingRow(first)?.[field]).toBe(target)
  })
})
