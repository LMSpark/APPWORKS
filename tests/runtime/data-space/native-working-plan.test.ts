import {mocks} from './runtime-scenario-loader.fixture'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import {DataSet} from '@spark-appworks/spark-data'
import {LowcodeApiError} from '@/platform-adapters/api'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'
import {miniappWorkingModels} from './miniapp-working-plan.fixture'

const scope = (token: string, appId: string) => ({token, headers: {'X-AppId': appId}})

afterEach(() => { vi.restoreAllMocks() })

describe('D99 application entry explicitly reads its working Dataset Plan', () => {
  const projectId = 'D99A1DCE9894698799101EFD70F8FC76'
  const scenarioId = 'B9EB9A416B3AFC711E3787399368D247'
  const modelId = '42a0f810-edb8-46a1-9174-f6141d212c6d'
  const modelName = 'base_channel_miniapp_template_application'
  const routePath = '/features/integration/mp-open/ui/application-page'
  const workingSource = {nodeId: scenarioId, routePath, assertCurrent: () => undefined}
  const command = {projectId, scenarioId, workingSource}
  const fixtureFieldId = 'isolation-formal-id-field'
  const planModel = {id: modelId, metaName: modelName, name: modelName, description: '', sourceType: '数据库表',
    isBusinessMain: false, isBusiness: false, outputType: '', filter: '', parentField: '', hasChildField: '',
    selfType: '', topValue: '', cacheType: '', join: {joinType: '', foreignKeyFields: '', joinFilter: '', pId: ''},
    crud: {addApi: '', updateApi: '', deleteApi: ''}}

  function plan(overrides: Record<string, unknown> = {}) {
    return JSON.stringify({
      schemaVersion: 1, kind: 'spark.runtimeDataSetPlan', scenarioId, name: '申请审批', description: '', type: '数据源',
      savedAt: '2026-11-25T00:00:00.000Z', contentHash: 'fnv1a:12345678',
      source: {dataSetId: scenarioId, exportedFrom: 'data-space-design', graphFile: `${scenarioId}.json`},
      inputParams: [], models: [planModel],
      modelFields: [{id: fixtureFieldId, dataModelId: modelId, name: 'id', asName: '', fieldType: 'bigint',
        isPKey: true, isOutput: true, order: 0, orderType: '', group: 0, type: 'dataModel', description: ''}],
      views: [], viewFields: [], relations: [], linkage: {edges: []}, ...overrides,
    })
  }

  beforeEach(() => {
    vi.resetAllMocks()
    mocks.readRequestScope.mockReturnValue(scope('current-actor', projectId))
    mocks.readText.mockResolvedValue(null)
    mocks.activeApplication.mockReturnValue({application: {id: projectId}, navigationRootId: 'ROOT'})
    mocks.verifyNativeApplicationPlan.mockResolvedValue(undefined)
    mocks.readTextFile.mockResolvedValue(plan())
    mocks.readSpaceDefinition.mockResolvedValue({dataSpaceId: scenarioId, name: '申请审批'})
    mocks.readModelBatch.mockResolvedValue([{id: modelId, name: modelName, metaName: modelName,
      sourceName: modelName, sourceId: 'fixture-database', sourceType: '数据库表', primaryKey: 'id',
      businessMain: false, raw: {}, fields: [{id: fixtureFieldId, modelId, name: 'id',
        canonicalName: 'id', type: 'bigint', primaryKey: true, description: '', output: true, computed: false,
        order: 0, orderType: '', raw: {}}]}])
  })

  it('rejects native work Plan reads after delivery when the original call expires', async () => {
    const response = (id: string) => ({status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
      primaryKeyField: 'id', allowAdd: false, lingma_sys_key: 'table',
      data: {Items: [{id, lingma_sys_key: 'row', lingma_sys_params: {r: [], e: [], h: [], m: [], d: false}}], Count: 1},
    }}})

    let current = true
    const guardedCommand = {...command, workingSource: {...workingSource, assertCurrent() {
      if (!current) throw new Error('PAGE_RUNTIME_STALE: 原生工作来源已失效')
    }}}
    const beforeDispatch = await loadLowcodeRuntimeScenario(guardedCommand)
    try {
      current = false
      const view = beforeDispatch.getView(modelName, 'default')!
      const stale = await view.requestRefresh({defer: false})
      expect(stale).toMatchObject({success: false, refreshStatus: 'invalidated'})
      expect(mocks.request).not.toHaveBeenCalled()
    } finally { beforeDispatch.destroy() }
    mocks.request.mockClear()

    current = true
    const inFlight = await loadLowcodeRuntimeScenario(guardedCommand)
    try {
      const view = inFlight.getView(modelName, 'default')!
      let release: (() => void) | undefined
      const pending = new Promise<void>(resolve => { release = resolve })
      mocks.request.mockImplementationOnce(async () => { await pending; return response('late') })
      const read = view.requestRefresh({defer: false})
      await vi.waitFor(() => expect(mocks.request).toHaveBeenCalledOnce())
      current = false
      release?.()
      const result = await read
      expect(result).toMatchObject({success: false, refreshStatus: 'failed', message: expect.stringContaining('PAGE_RUNTIME_STALE')})
      expect(view.rows).toEqual([])
    } finally { inFlight.destroy() }

    const fresh = await loadLowcodeRuntimeScenario(command)
    try {
      const view = fresh.getView(modelName, 'default')!
      mocks.request.mockResolvedValueOnce(response('fresh'))
      const reopened = await view.requestRefresh({defer: false})
      expect(reopened.refreshStatus).toBe('read')
      expect(view.rows.map(row => row['id'])).toEqual(['fresh'])
      expect(mocks.request).toHaveBeenCalledTimes(2)
    } finally { fresh.destroy() }
  })


  const catalogScenario = '3F1AB1BEE8CDF6A4DE28F44A933CDCF5'
  const catalogPath = '/features/integration/mp-open/ui/catalog-page'
  const templateModel = {...planModel, id:'6b62d736-17ba-44fe-a93d-52a80fc124ea', metaName:'base_channel_miniapp_template'}
  const accountModel = {...planModel, id:'3104bca0-9393-4124-9eec-ca122be7a359', metaName:'base_enterprise_channel_account'}
  const catalogCommand = {projectId,scenarioId:catalogScenario,workingSource:{nodeId:catalogScenario,routePath:catalogPath,assertCurrent(){}}}
  const catalogFields = ['id','provider','display_name','catalog_visible','active','external_template_id']

  function mockCatalogPlan(models = [templateModel, accountModel]) {
    const modelFields = [templateModel, accountModel].flatMap(model =>
      (model === templateModel ? catalogFields : ['id']).map((name, order) => ({id: `${model.id}:${name}`,
        dataModelId:model.id, name, asName:'', fieldType:name === 'id' ? 'bigint' : 'string', isPKey:name === 'id',
        isOutput:true, order, orderType:'', group:0, type:'dataModel', description:''})))
    mocks.readTextFile.mockResolvedValue(plan({scenarioId:catalogScenario,name:'模板目录',models,modelFields,
      source:{dataSetId:catalogScenario,exportedFrom:'data-space-design',graphFile:`${catalogScenario}.json`}}))
    mocks.readSpaceDefinition.mockResolvedValue({dataSpaceId:catalogScenario,name:'模板目录'})
    mocks.readModelBatch.mockResolvedValue([templateModel,accountModel].map(model => ({...model,
      sourceName:model.metaName,sourceId:'fixture-database',primaryKey:'id',businessMain:false,raw:{},
      fields:modelFields.filter(field=>field.dataModelId===model.id).map(field=>({...field,modelId:model.id,
        canonicalName:field.name,type:field.fieldType,primaryKey:field.isPKey,output:true,computed:false,raw:{}}))})))
  }

  it.each([
    ['installableWechat','WECHAT_OPEN',true,true,true],
    ['installableDouyin','DOUYIN_OPEN',true,true,true],
    ['installableWechat','DOUYIN_OPEN',true,true,false],
    ['installableDouyin','WECHAT_OPEN',true,true,false],
    ['installableWechat','WECHAT_OPEN',false,true,false],
    ['installableDouyin','DOUYIN_OPEN',true,false,false],
    ['catalogWechat','WECHAT_OPEN',false,false,true],
    ['catalogDouyin','WECHAT_OPEN',true,true,false],
  ] as const)('模板范围 %s 返回 %s 上架 %s 启用 %s',async (viewId,provider,visible,active,accepted)=>{
    mockCatalogPlan()
    const ds=await loadLowcodeRuntimeScenario(catalogCommand)
    try{
      const view=ds.getView(templateModel.metaName,viewId)!
      const items=[1,2].map(id=>({id,provider:id===1?viewId.endsWith('Wechat')?'WECHAT_OPEN':'DOUYIN_OPEN':provider,
        display_name:'同名',catalog_visible:id===1||visible,active:id===1||active,external_template_id:`EXT-${id}`,
        lingma_sys_key:`row-${id}`,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}))
      mocks.request.mockResolvedValueOnce({status:200,statusText:'OK',headers:{},data:{Code:200,Result:{
        primaryKeyField:'id',allowAdd:false,lingma_sys_key:'table',data:{Items:items,Count:2},
      }}})
      const read=await view.requestRefresh()
      expect(read.refreshStatus,view.loadingError?.message).toBe(accepted?'read':'failed')
      if(accepted){
        expect(view.rows.map(row=>[view.getPkKey(row),row['external_template_id']])).toEqual([['1','EXT-1'],['2','EXT-2']])
      }else{
        expect(view.loadingError?.message).toContain('模板查询范围')
        expect(view.rows).toEqual([])
        expect(()=>view.captureReadResult()).toThrow()
      }
      expect(mocks.request).toHaveBeenCalledOnce()
    }finally{ds.destroy()}
  })

  it.each(['provider','active','catalog_visible','external_template_id'])('模板范围隐藏字段 %s 按实际读取权限处理',async hidden=>{
    mockCatalogPlan()
    const ds=await loadLowcodeRuntimeScenario(catalogCommand)
    try{
      const view=ds.getView(templateModel.metaName,'installableWechat')!
      const row={id:11,provider:'WECHAT_OPEN',display_name:'同名',catalog_visible:true,active:true,external_template_id:'EXT-11',
        lingma_sys_key:'row',lingma_sys_params:{r:[],e:[],h:[hidden],m:[],d:false}}
      mocks.request.mockResolvedValueOnce({status:200,statusText:'OK',headers:{},data:{Code:200,Result:{
        primaryKeyField:'id',allowAdd:false,lingma_sys_key:'table',data:{Items:[row],Count:1},
      }}})
      const read=await view.requestRefresh()
      if(hidden==='external_template_id'){
        expect(read.refreshStatus).toBe('read')
        expect(view.readSnapshot().rows[0]).not.toHaveProperty(hidden)
      }else{
        expect(read.refreshStatus).toBe('failed')
        expect(view.rows).toEqual([])
      }
    }finally{ds.destroy()}
  })

  it('admits the catalog by exact identity and binds distinct server-filtered views', async () => {
    mockCatalogPlan([accountModel,templateModel])
    const dataSet = await loadLowcodeRuntimeScenario(catalogCommand)
    try {
      const table = dataSet.getTable(templateModel.metaName)!
      const catalog = table.getView('catalogWechat')!
      const candidate = table.getView('installableWechat')!
      const douyin = table.getView('catalogDouyin')!
      expect(catalog.primaryKey).toBe('id')
      expect(candidate).not.toBe(catalog)
      expect(catalog.scopeFilter).toEqual({field:'provider',operator:'eq',value:'WECHAT_OPEN'})
      expect(douyin.scopeFilter).toEqual({field:'provider',operator:'eq',value:'DOUYIN_OPEN'})
      expect(candidate.scopeFilter).toEqual({logic:'and',filters:[{field:'provider',operator:'eq',value:'WECHAT_OPEN'},
        {field:'catalog_visible',operator:'eq',value:true},{field:'active',operator:'eq',value:true}]})
      expect(catalog.queryConfig.fields).toEqual(catalogFields)
      expect(catalog.sortExpression).toEqual([{field:'id',direction:'asc'}])
      expect(catalog.pageSize).toBe(10)
      expect(mocks.request).not.toHaveBeenCalled()
      expect(mocks.verifyNativeApplicationPlan).toHaveBeenCalledWith(expect.objectContaining({
        nodeId:catalogScenario, routePath:catalogPath, readBlueprintNode:expect.any(Function),
      }))
      expect(mocks.readTextFile).toHaveBeenCalledWith(expect.objectContaining({fileName:`${catalogScenario}.dataset.json`}))
    } finally {dataSet.destroy()}
  })

  it('binds candidate lists to the formal models of the My Miniapp working Plan', async () => {
    const {miniappScenario, models, modelFields} = miniappWorkingModels(planModel, catalogFields)
    mocks.readTextFile.mockResolvedValue(plan({scenarioId:miniappScenario,name:'我的小程序',models,modelFields,
      source:{dataSetId:miniappScenario,exportedFrom:'data-space-design',graphFile:`${miniappScenario}.json`}}))
    mocks.readSpaceDefinition.mockResolvedValue({dataSpaceId:miniappScenario,name:'我的小程序'})
    mocks.readModelBatch.mockResolvedValue(models.map(model => ({...model,sourceName:model.metaName,
      sourceId:'fixture-database',primaryKey:model.metaName==='Base_AppSystemList'?'rowid':'id',businessMain:false,raw:{},
      fields:modelFields.filter(field=>field.dataModelId===model.id).map(field=>({...field,modelId:model.id,
        canonicalName:field.name,type:field.fieldType,primaryKey:field.isPKey,output:true,computed:false,raw:{}}))})))
    const dataSet=await loadLowcodeRuntimeScenario({projectId,scenarioId:miniappScenario,
      workingSource:{nodeId:miniappScenario,routePath:'/features/integration/mp-open/ui/my-miniapp-page',assertCurrent(){}}})
    try {
      const template=dataSet.getTable('base_channel_miniapp_template')
      const wechat=template?.getView('installableWechat')
      const douyin=template?.getView('installableDouyin')
      const applications=dataSet.getView('Base_AppSystemList','businessApplications')
      expect(template?.modelBinding?.modelId).toBe('a8d2e26a-8f73-46f3-a36a-45b5f6b50adf')
      expect(template?.getView('catalogWechat')).toBeUndefined()
      expect(wechat).toBeDefined()
      expect(wechat).not.toBe(douyin)
      expect([wechat?.queryConfig.fields,douyin?.queryConfig.fields]).toEqual([catalogFields,catalogFields])
      expect([wechat,douyin].map(view=>view?.scopeFilter)).toEqual(['WECHAT_OPEN','DOUYIN_OPEN'].map(provider=>({
        logic:'and',filters:[{field:'provider',operator:'eq',value:provider},
          {field:'catalog_visible',operator:'eq',value:true},{field:'active',operator:'eq',value:true}],
      })))
      expect(wechat?.sortExpression).toEqual([{field:'id',direction:'asc'}])
      expect(wechat?.pageSize).toBe(10)
      expect(applications?.primaryKey).toBe('rowid')
      expect(applications?.queryConfig.fields).toEqual(['rowid','AppName'])
      expect(applications?.sortExpression).toEqual([{field:'rowid',direction:'asc'}])
      expect([wechat,douyin,applications].every(view=>view?.hasQueryExecutorBinding())).toBe(true)
      expect(mocks.request).not.toHaveBeenCalled()
    } finally {dataSet.destroy()}
  })


  it('rejects a catalog Plan when one of the two formal model identities is wrong', async () => {
    mockCatalogPlan([templateModel, {...accountModel, metaName:'base_other_account'}])
    await expect(loadLowcodeRuntimeScenario(catalogCommand)).rejects.toThrow('NATIVE_DATASET_PLAN_MODEL')
    expect(mocks.readSpaceDefinition).not.toHaveBeenCalled()
  })

  it('rejects an application-node identifier combined with the catalog route', async () => {
    await expect(loadLowcodeRuntimeScenario({...catalogCommand,workingSource:{...catalogCommand.workingSource,nodeId:scenarioId}}))
      .rejects.toThrow('NATIVE_DATASET_PLAN_IDENTITY')
    expect(mocks.verifyNativeApplicationPlan).not.toHaveBeenCalled()
    expect(mocks.readTextFile).not.toHaveBeenCalled()
  })

  it('rejects a catalog with revoked navigation before reading the working file', async () => {
    mocks.verifyNativeApplicationPlan.mockRejectedValue(new Error('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED'))
    await expect(loadLowcodeRuntimeScenario(catalogCommand)).rejects.toThrow('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED')
    expect(mocks.readTextFile).not.toHaveBeenCalled()
    expect(mocks.readSpaceDefinition).not.toHaveBeenCalled()
  })

  it('binds the one historical model through its current scoped working file and formal metadata', async () => {
    const native = new NativePageRuntimeSession()
    const open = (amount:number|null) => native.acquire({
      pageId: scenarioId, scenarioIds: [scenarioId], scenarioInputs:{[scenarioId]:{amount,enabled:false}}, targetId: `${projectId}:${scenarioId}`,
      loadScenario: id => loadLowcodeRuntimeScenario({...command, scenarioId: id}),
    })
    try {
      const runtime=open(null)
      await runtime.load()
      expect(()=>open(NaN)).toThrow('scenarioInputs')
      const view=runtime.getDataSet(scenarioId)?.getView(modelName,'default')
      if(!view)throw Error('缺少原生主视图')
      view.mutating=true
      try {
        expect(()=>open(1)).toThrow('正在提交')
        expect(native.isCurrent(runtime)).toBe(true)
        expect(view.destroyed).toBe(false)
      } finally {view.mutating=false}
      expect(open(null)).toBe(runtime)
      expect(runtime.getDataSet(scenarioId)?.getView(modelName,'default')?.queryContext).toMatchObject({amount:null,enabled:false})
      expect(runtime.getDataSet(scenarioId)?.getTable(modelName)?.modelBinding?.modelId).toBe(modelId)
      expect(runtime.resolveView(`${scenarioId}@${modelName}@default`)?.primaryKey).toBe('id')
      expect(mocks.readTextFile).toHaveBeenCalledExactlyOnceWith({
        appType: 'designfile', customPath: 'DataSet', fileName: `${scenarioId}.dataset.json`,
      })
      expect(mocks.readText).not.toHaveBeenCalled()
    } finally {native.dispose()}
  })

  it('stops before metadata when just the working navigation root changes during the file read', async () => {
    mocks.readTextFile.mockImplementationOnce(async () => {
      mocks.activeApplication.mockReturnValue({application: {id: projectId}, navigationRootId: 'OTHER'})
      return plan()
    })
    await expect(loadLowcodeRuntimeScenario(command)).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    expect(mocks.readSpaceDefinition).not.toHaveBeenCalled()
    expect(mocks.readText).not.toHaveBeenCalled()
  })

  it('rechecks personal admission before handing a working Plan to its consumer', async () => {
    const destroyed = vi.spyOn(DataSet.prototype, 'destroy')
    try {
      mocks.verifyNativeApplicationPlan.mockResolvedValueOnce(undefined).mockImplementationOnce(async () => {
        destroyed.mockClear()
        throw new Error('entry revoked')
      })
      await expect(loadLowcodeRuntimeScenario(command)).rejects.toThrow('entry revoked')
      expect(destroyed.mock.contexts.some(instance => instance instanceof DataSet && instance.scenarioId === scenarioId && instance.destroyed)).toBe(true)
    } finally { destroyed.mockRestore() }
    expect(mocks.verifyNativeApplicationPlan).toHaveBeenCalledTimes(2)
    expect(mocks.readTextFile).toHaveBeenCalledOnce()
    expect(mocks.readText).not.toHaveBeenCalled()
  })

  it('stops before both file and metadata reads when the formal node is absent', async () => {
    mocks.verifyNativeApplicationPlan.mockRejectedValue(new Error('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED'))
    await expect(loadLowcodeRuntimeScenario(command)).rejects.toThrow('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED')
    expect(mocks.readTextFile).not.toHaveBeenCalled()
    expect(mocks.readSpaceDefinition).not.toHaveBeenCalled()
  })

  it.each([
    ['node', {workingSource: {...workingSource, nodeId: 'different-node'}}],
    ['path', {workingSource: {...workingSource, routePath: '/another-entry'}}],
    ['scenario', {scenarioId: 'different-scenario'}],
    ['project', {projectId: 'different-application'}],
    ['directory', {projectId: 'homepage'}],
  ])('rejects a different %s before any Plan or metadata IO', async (_case, overrides) => {
    await expect(loadLowcodeRuntimeScenario({...command, ...overrides})).rejects.toThrow('NATIVE_DATASET_PLAN_IDENTITY')
    expect(mocks.verifyNativeApplicationPlan).not.toHaveBeenCalled()
    expect(mocks.readTextFile).not.toHaveBeenCalled()
    expect(mocks.readSpaceDefinition).not.toHaveBeenCalled()
  })

  it('does not treat a working-source admission as publication proof', async () => {
    await expect(loadLowcodeRuntimeScenario({...command, source: {
      mode: 'published', sourceRevision: 'revision', publicationRef: null, scenarioIds: [scenarioId],
    }})).rejects.toThrow('PAGE_RUNTIME_PUBLICATION_REQUIRED')
    expect(mocks.verifyNativeApplicationPlan).not.toHaveBeenCalled()
    expect(mocks.readTextFile).not.toHaveBeenCalled()
  })

  it('retains permission and missing file errors and never falls back to pagedata', async () => {
    mocks.readTextFile.mockRejectedValueOnce(new LowcodeApiError(403, 'Plan read denied'))
    await expect(loadLowcodeRuntimeScenario(command)).rejects.toThrow('Plan read denied')
    mocks.readTextFile.mockRejectedValueOnce(new LowcodeApiError(404, 'Plan file missing'))
    await expect(loadLowcodeRuntimeScenario(command)).rejects.toThrow('DATASET_PLAN_FILE_MISSING')
    expect(mocks.readText).not.toHaveBeenCalled()
    expect(mocks.readSpaceDefinition).not.toHaveBeenCalled()
  })

  it('rejects a valid-shaped Plan for another model before metadata IO', async () => {
    const replacementModel = {...planModel, id: 'other-model'}
    mocks.readTextFile.mockResolvedValue(plan({models: [replacementModel], modelFields: []}))
    await expect(loadLowcodeRuntimeScenario(command)).rejects.toThrow('NATIVE_DATASET_PLAN_MODEL')
    expect(mocks.readSpaceDefinition).not.toHaveBeenCalled()
  })

  it.each(['node', 'route', 'guard', 'source', 'scenario', 'project', 'removed', 'revision'])(
    'rejects a native page call reused during file loading (%s)', async change => {
      const source = {mode: 'design' as const, sourceRevision: 'working', publicationRef: null, scenarioIds: [scenarioId]}
      const input = {...command, workingSource: {...workingSource}, source}
      const replacement = vi.fn(() => undefined)
      mocks.readTextFile.mockImplementationOnce(async () => {
        if (change === 'node') input.workingSource.nodeId = 'OTHER'
        if (change === 'route') input.workingSource.routePath = catalogPath
        if (change === 'guard') input.workingSource.assertCurrent = replacement
        if (change === 'source') input.workingSource = {...workingSource}
        if (change === 'scenario') input.scenarioId = catalogScenario
        if (change === 'project') input.projectId = 'OTHER'
        if (change === 'removed') Reflect.deleteProperty(input, 'source')
        if (change === 'revision') source.sourceRevision = 'different'
        return plan()
      })
      await expect(loadLowcodeRuntimeScenario(input)).rejects.toThrow('NATIVE_DATASET_PLAN_IDENTITY')
      expect(replacement).not.toHaveBeenCalled()
      expect(mocks.readSpaceDefinition).not.toHaveBeenCalled()
      expect(mocks.request).not.toHaveBeenCalled()
    })

  it('discards a working file that arrives after the page or application identity changed', async () => {
    let currentPage = true
    const guardedCommand = {...command, workingSource: {...workingSource, assertCurrent() {
      if (!currentPage) throw new Error('page instance expired')
    }}}
    mocks.readTextFile.mockImplementationOnce(async () => {currentPage = false; return plan()})
    await expect(loadLowcodeRuntimeScenario(guardedCommand)).rejects.toThrow('page instance expired')
    mocks.readTextFile.mockImplementationOnce(async () => {
      mocks.readRequestScope.mockReturnValue(scope('replacement-actor', projectId))
      return plan()
    })
    await expect(loadLowcodeRuntimeScenario(command)).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    expect(mocks.readSpaceDefinition).not.toHaveBeenCalled()
  })
})
