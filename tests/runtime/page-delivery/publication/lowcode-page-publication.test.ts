import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {defineComponent} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {createDynamicRouter} from '@spark-appworks/spark-app'
import {buildRuntimeDataSetPlanText, DataSet, parseRuntimeDataSetPlanFile, type DataViewKey} from '@spark-appworks/spark-data'
import * as runtimeSpace from '@/platform-adapters/data-space/runtime'
import * as repositoryScenarios from '@/platform-adapters/resources/repository/scenarios/resource'
import blueprintFileConfig from '../../../../config/pages/application/project-blueprint/pagedata.json'
import { DataSpaceDesignApi, LowcodeApiError } from '@/platform-adapters/api'
import {PageRuntime, PageTool, type ProjectBlueprintRecord} from '@spark-appworks/spark-project-model'
import { lowcodeApi, lowcodeBlueprintRecords, lowcodeHttp } from '@/platform-adapters/lowcode-http'
import { assembleLowcodeRuntimeNavigation, resolveLowcodePageNavigationReceipt } from '@/platform-adapters/application-access/lowcode-navigation'
import {lowcodeNavigationAuthorization} from '@/platform-adapters/resources/shared/navigation-authorization-resource'
import {createPageToolDatasetPublicationManifest, createPageToolPublicationManifest, parsePageToolPublicationManifest} from '@spark-appworks/spark-page-delivery'

function saveExecutionScope(applicationId: string, enterpriseId = 'TENANT', ownerId = enterpriseId): void {
  const shortName = enterpriseId === 'TENANT' ? 'tenant' : `tenant-${enterpriseId}`
  lowcodeApi.session.save({
    accessToken: 'access', refreshToken: 'refresh',
    accessExpiresAt: Date.now() + 60_000, refreshExpiresAt: Date.now() + 120_000,
    identity: {userId: 'USER', account: 'fixture', displayName: 'Fixture', enterpriseId,
      enterpriseShortName: shortName, role: null, raw: {}},
    enterprise: {id: enterpriseId, name: enterpriseId, code: enterpriseId, shortName,
      shortCode: shortName, raw: {}},
  })
  lowcodeApi.application.save({
    application: {id: applicationId, code: applicationId, name: applicationId, description: '',
      enterpriseId: ownerId, enterpriseShortName: ownerId === enterpriseId ? shortName : `tenant-${ownerId}`, isDefault: false},
    navigationRootId: 'ROOT',
  })
}

function mockRegisteredBlueprintMetadata() {
  const scenarioId = blueprintFileConfig.scenarioId
  const {modelId, modelName} = blueprintFileConfig.tables.Base_NavigationInfo.modelBinding
  const config = vi.spyOn(repositoryScenarios, 'readRepositoryScenarioText').mockResolvedValue(JSON.stringify(blueprintFileConfig))
  vi.spyOn(lowcodeApi.dataSpace.design, 'readSpaceDefinition').mockResolvedValue({dataSpaceId: scenarioId, name: 'Blueprint'})
  vi.spyOn(lowcodeApi.dataSpace.design, 'readRelations').mockResolvedValue([])
  const models = vi.spyOn(lowcodeApi.dataSpace.design, 'readModelBatch').mockResolvedValue([{
    id: modelId, metaName: modelName, name: modelName, sourceType: '数据库表', sourceId: 'DB', sourceName: modelName,
    primaryKey: 'rowid', businessMain: false, raw: {},
    fields: ['rowid', 'SysId', 'conid', 'NavigationUrl', 'NavigationType', 'IsShowAtNav', 'status', 'VersionId', 'prowid', 'conType', 'FunName', 'name']
      .map(name => ({id: name, modelId, name, canonicalName: name, type: 'varchar', description: '', output: true, computed: false,
        order: 0, orderType: '', primaryKey: name === 'rowid', raw: {}})),
  }])
  return {config, models}
}

function blueprintRecord(applicationId: string, pageId: string, versionId: string): ProjectBlueprintRecord {
  return {
    nodeId: 'NODE', parentNodeId: 'ROOT', projectId: applicationId, kind: 'page',
    capability: {name: pageId},
    navigation: {
      title: pageId, target: `cfg:${pageId}`, order: 0,
      publishInMenu: true, showChildren: true, beginGroup: false,
    },
    dataSpace: {scenarioId: 'SCENE', models: []},
    source: {VersionId: versionId},
  }
}

const authorizedNode = {
  id: 'NODE', target: 'cfg:TOOL', targetKind: 'cfg' as const, formKey: 'SCENE', children: [],
}

beforeEach(() => {
  vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockImplementation(async ({projectId, nodeId, assertCurrent}) => {
    assertCurrent()
    const records = await lowcodeBlueprintRecords.readRecords(projectId)
    assertCurrent()
    return records.find(record => record.nodeId === nodeId)
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  lowcodeApi.application.clear()
  lowcodeApi.session.clear()
})

describe('lowcode page publication resolver', () => {
  it('reads only the requested formal blueprint row before opening a configuration page', async () => {
    const projectId = 'APP-EXACT-PUBLICATION'
    saveExecutionScope(projectId)
    vi.mocked(runtimeSpace.readLowcodeSavedBlueprintNode).mockRestore()
    const {models} = mockRegisteredBlueprintMetadata()
    const views = vi.spyOn(DataSet.prototype, 'getView')
    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
      items: [{...authorizedNode, openMode:'new-window'}], contexts: [],
    })
    const query = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue({
      status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
        primaryKeyField: 'rowid', data: {Count: 1, Items: [{
          rowid: 'NODE', prowid: 'ROOT', SysId: projectId, conType: 'Navitem', FunName: 'TOOL',
          conid: 'SCENE', NavigationUrl: 'cfg:TOOL', NavigationType: 2, IsShowAtNav: 1, status: 'ready',
          VersionId: 'rule=2;script=3;style=4;manifest=6',
        }]},
      }},
    })
    const files = {'rule.json': '[]', 'script.js': '', 'style.css': ''} as const
    const manifest = await createPageToolPublicationManifest({pageId: 'TOOL', files: [
      {fileName: 'rule.json', version: 2, text: files['rule.json']},
      {fileName: 'script.js', version: 3, text: files['script.js']},
      {fileName: 'style.css', version: 4, text: files['style.css']},
    ], pagedata: [{scenarioId: 'SCENE', version: 5, sourceRevision: 'original',
      text: JSON.stringify({scenarioId: 'SCENE', tables: {}})}]})
    const readBytes = vi.spyOn(lowcodeApi.design, 'readFileBytes')
      .mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))

    const result = await resolveLowcodePageNavigationReceipt({
      projectId, nodeId: 'NODE', pageId: 'TOOL', mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
    }, async commands => commands.map(command => files[command.fileName]))

    expect(result).toMatchObject({state: 'READY', publication: {publicationRef: 'rule=2;script=3;style=4;manifest=6'}})
    expect(query).toHaveBeenCalledTimes(2)
    expect(views).toHaveBeenCalledWith('Base_NavigationInfo', 'savedProjectNode')
    expect(models).toHaveBeenCalledWith(expect.objectContaining({metaNames: ['Base_NavigationInfo']}), undefined)
    for (const [request] of query.mock.calls) {
      expect(request).toMatchObject({url: '/api/DataOperation/GetData', headers: {'X-AppId': projectId},
        data: {Table: [{Name: 'Base_NavigationInfo'}], PageParam: {index: 1, size: 2}}})
      const body = JSON.stringify(request?.data)
      for (const marker of ['NavigationType', '"Field":"rowid"']) expect(body).toContain(marker)
      expect(body).toContain('"Value":"NODE"')
      expect(body).toContain(`"Value":"${projectId}"`)
    }
    expect(readBytes).toHaveBeenCalledExactlyOnceWith({
      appType: 'designfile', customPath: `${projectId}/TOOL`, fileName: '6__publication-manifest.json',
    })
  })

  it.each(['wrong-app','session','capture','stable'])('ties direct Plan assembly to the original execution scope at %s', async mode => {
    const projectId = 'APP', scenarioId = 'SCENE'
    saveExecutionScope(mode === 'wrong-app' ? 'OTHER' : projectId)
    const text = buildRuntimeDataSetPlanText({scenarioId, space:{rowid:scenarioId,Name:'Orders'},
      models:[],fields:[],relations:[],scenarioConfig:{scenarioId,tables:{},schemaVersion:2,resourceRelations:[]}})
    const space = vi.spyOn(lowcodeApi.dataSpace.design,'readSpaceDefinition').mockResolvedValue({dataSpaceId:scenarioId,name:'Orders'})
    const models = vi.spyOn(lowcodeApi.dataSpace.design,'readModelBatch').mockImplementation(async () => {
      if (mode === 'session') saveExecutionScope(projectId)
      return []
    })
    const capture = vi.fn(() => {if (mode === 'capture') saveExecutionScope('OTHER')})
    const pending = runtimeSpace.assembleLowcodeRuntimeDataSetPlan({projectId,scenarioId,text,assertCurrent:() => undefined,
      modelBinding:{version:2,capture}})
    if (mode === 'stable') {
      const result = await pending
      try {expect(result.scenarioId).toBe(scenarioId)} finally {result.destroy()}
    } else await expect(pending).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    expect(space).toHaveBeenCalledTimes(mode === 'wrong-app' ? 0 : 1)
    expect(models).toHaveBeenCalledTimes(mode === 'wrong-app' ? 0 : 1)
    expect(capture).toHaveBeenCalledTimes(mode === 'stable' || mode === 'capture' ? 1 : 0)
  })

  it.each(['source','proof'])('uses the same model snapshot across asynchronous digest and assembly: %s', async mode => {
    const projectId = 'APP', scenarioId = 'SCENE'
    saveExecutionScope(projectId)
    const model = {rowid:'MODEL',Name:'Orders',MetaName:'orders_physical',DbId:'DB',Type:'数据库表',PrimaryKeyFields:'id'}
    const fields = [{rowid:'FIELD',dataModelId:'MODEL',type:'dataModel',Name:'id',FieldType:'varchar',IsOutput:1,IsPKey:1}]
    const text = buildRuntimeDataSetPlanText({scenarioId,space:{rowid:scenarioId,Name:'Orders'},
      models:[model],fields,relations:[],scenarioConfig:{scenarioId,tables:{Orders:{
        modelBinding:{modelId:'MODEL',modelName:'Orders'},views:{default:{}},
      }}}})
    const descriptor = {...DataSpaceDesignApi.projectModel(model,fields,{kind:'source',name:'id'})}
    vi.spyOn(lowcodeApi.dataSpace.design,'readSpaceDefinition').mockResolvedValue({dataSpaceId:scenarioId,name:'Orders'})
    vi.spyOn(lowcodeApi.dataSpace.design,'readModelBatch').mockResolvedValue([descriptor])
    const capture = vi.fn<(hash:string) => void>()
    const source = {projectId,scenarioId,text,assertCurrent:() => undefined}
    const baseline = await runtimeSpace.assembleLowcodeRuntimeDataSetPlan({...source,modelBinding:{version:2,capture}})
    const resource = baseline.getTable('Orders')?.resourceId
    expect(resource).toBe('orders_physical')
    baseline.destroy()
    const hash = capture.mock.calls[0]![0]
    const modelBinding = {version:2 as const,expectedSha256:mode === 'source' ? hash : '0'.repeat(64)}
    const digest = crypto.subtle.digest.bind(crypto.subtle)
    vi.spyOn(crypto.subtle,'digest').mockImplementationOnce(async (algorithm, data) => {
      if (mode === 'source') descriptor.sourceName = 'other_orders'
      else modelBinding.expectedSha256 = hash
      return digest(algorithm,data)
    })
    const open = () => runtimeSpace.assembleLowcodeRuntimeDataSetPlan({...source,modelBinding})
    if (mode === 'proof') {
      await expect(open().then(result => result.destroy())).rejects.toThrow('PAGE_PUBLICATION_MODEL_BINDING_CHANGED')
    } else {
      const opened = await open()
      try {expect(opened.getTable('Orders')?.resourceId).toBe(resource)} finally {opened.destroy()}
      await expect(open().then(result => result.destroy())).rejects.toThrow('PAGE_PUBLICATION_MODEL_BINDING_CHANGED')
    }
  })

  it('cold opens the released Dataset after the working Plan changes or is removed', async () => {
    const projectId = 'APP', scenarioId = 'SCENE'
    saveExecutionScope(projectId)
    const model = {rowid: 'MODEL', Name: 'Orders', MetaName: 'orders_physical', DbId: 'DB', Type: '数据库表', PrimaryKeyFields: 'id'}
    const fields = ['id', 'title'].map(name => ({rowid: `FIELD-${name}`, dataModelId: 'MODEL', type: 'dataModel',
      Name: name, FieldType: 'varchar', IsOutput: 1, IsPKey: name === 'id' ? 1 : 0}))
    const response = (Result: unknown) => ({status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result}})
    const read = (title: string) => response({primaryKeyField: 'id', allowAdd: false, data: {Items: [{id: 'A', title,
      lingma_sys_key: 'SIGNED', lingma_sys_params: {r: ['id', 'title'], e: ['title'], d: true}}], Count: 1}})
    const query = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(read('Before'))
    const policy = {timeout: 4600, retryCount: 0, requireOriginalReceipt: true}
    const buildPlan = (pageSize: number, url = '/api/orders/released') => buildRuntimeDataSetPlanText({scenarioId, space: {rowid: scenarioId, Name: 'Orders', Type: '数据源'},
      models: [model], fields, relations: [], scenarioConfig: {scenarioId, tables: {Orders: {
        modelBinding: {modelId: 'MODEL', modelName: 'Orders'}, views: {default: {pageSize, commitMode: 'staged'}},
        api: {list: {url, params: {scope: [0, false]}}, update: {url: '/api/orders/update'}}, crudConfig: policy,
      }}}})
    const original = buildPlan(5)
    const working = vi.spyOn(lowcodeApi.design, 'readTextFile').mockResolvedValue(original)
    const space = vi.spyOn(lowcodeApi.dataSpace.design, 'readSpaceDefinition').mockResolvedValue({dataSpaceId: scenarioId, name: 'Orders'})
    vi.spyOn(lowcodeApi.dataSpace.design, 'readModelBatch').mockResolvedValue([DataSpaceDesignApi.projectModel(model, fields, {kind:'source',name:'id'})])
    const capture = vi.fn<(sha256: string) => void>()
    const captured = await runtimeSpace.assembleLowcodeRuntimeDataSetPlan({projectId, scenarioId, text: original,
      assertCurrent: () => undefined, modelBinding: {version: 2, capture}})
    captured.destroy()
    const modelBindingSha256 = capture.mock.calls[0]?.[0]
    if (!modelBindingSha256) throw Error('Missing original model execution proof')
    const input = {pageId: 'TOOL', files: [
      {fileName: 'rule.json', version: 1, text: '[]'}, {fileName: 'script.js', version: 1, text: ''},
      {fileName: 'style.css', version: 1, text: ''},
    ], dataset: [{scenarioId, text: original, sourceRevision: parseRuntimeDataSetPlanFile(original, scenarioId).contentHash,
      modelBindingSha256, modelBindingVersion: 2}]} as const
    const legacy = await createPageToolDatasetPublicationManifest(input)
    const released = await createPageToolDatasetPublicationManifest({...input, snapshotPlan: true,
      call: {version: 1, projectId, nodeId: 'NODE', mainScenarioId: scenarioId, navigationSha256: 'a'.repeat(64)}})
    await expect(parsePageToolPublicationManifest(JSON.stringify(released).replace('{', '{"pageId":"other",'))).rejects.toThrow()
    expect(() => parseRuntimeDataSetPlanFile(original.replace('{', '{"schemaVersion":0,'), scenarioId)).toThrow()
    async function coldOpen(manifest: typeof released, action: 'read' | 'submit' | 'reopen' = 'read') {
      const parsed = await parsePageToolPublicationManifest(JSON.stringify(manifest))
      const dataset = parsed.dataset?.[0]
      if (!dataset) throw Error('Missing released Dataset proof')
      const result = await runtimeSpace.loadLowcodeRuntimeScenario({projectId, scenarioId, dataset,
        source: {mode: 'published', sourceRevision: parsed.sourceRevision, publicationRef: 'r=1;s=1;t=1;m=1', scenarioIds: [scenarioId]}})
      try {
        const view = result.getView('Orders')
        if (!view) throw Error('Missing released Orders view')
        expect(result.getTable('Orders')?.crudConfig).toEqual(policy)
        const previous = query.mock.calls.length
        await view.loadFromServer()
        expect(query).toHaveBeenCalledTimes(previous + 1)
        expect(query.mock.calls[previous]?.[0]).toMatchObject({
          url: '/api/orders/released', timeout: 4600, headers: {'X-AppId': projectId}, params: {scope: [0, false]},
        })
        expect(view.rows[0]).toMatchObject({id: 'A'})
        if (action === 'reopen') {
          expect(view.rows[0]).toMatchObject({id: 'A', title: 'Changed'})
          await view.editRowById('A', {title: 'Another change'})
          await expect(view.saveChanges()).rejects.toThrow('SPARK_SAVE_OTHER_RECEIPT_PENDING')
          expect(view.hasUnconfirmedSaveFor(['A'])).toBe(false)
          expect(query).toHaveBeenCalledTimes(previous + 1)
        }
        if (action === 'submit') {
          await view.editRowById('A', {title: 'Changed'})
          query.mockResolvedValueOnce(response({})).mockResolvedValueOnce(read('Changed'))
          await expect(view.saveChanges()).rejects.toThrow('SPARK_SAVE_UNCONFIRMED')
          expect(query.mock.calls[previous + 1]?.[0]).toMatchObject({
            url: '/api/orders/update', timeout: 4600, headers: {'X-AppId': projectId},
          })
          expect(query.mock.calls[previous + 1]?.[0].data).toEqual([{TableName: 'Orders', CrudModel: {
            Added: [], Changed: [{id: 'A', title: 'Changed', lingma_sys_key: 'SIGNED'}], Deleted: [],
          }}])
          await expect(view.saveChanges()).rejects.toThrow('SPARK_SAVE_RECOVERY_OUTCOME_REQUIRED')
          expect(view.hasUnconfirmedSaveFor(['A'])).toBe(true)
          expect(query.mock.calls[previous + 2]?.[0]).toMatchObject({
            url: '/api/orders/released', headers: {'X-AppId': projectId}, timeout: 4600,
            data: {Table: [{Name: 'Orders', Filter: {Field: 'id', Operator: 'in', ValueFun: {Value: ['A']}}}]},
          })
          expect(query).toHaveBeenCalledTimes(previous + 3)
        }
        return view.pageSize
      } finally {result.destroy()}
    }
    await expect(coldOpen(legacy)).resolves.toBe(5)
    working.mockResolvedValue(buildPlan(30))
    await expect(coldOpen(legacy)).rejects.toThrow('PAGE_PUBLICATION_DATASET_PROOF_CONFLICT')
    working.mockResolvedValue(buildPlan(5, '/api/orders/working'))
    await expect(coldOpen(legacy)).rejects.toThrow('PAGE_PUBLICATION_DATASET_PROOF_CONFLICT')
    working.mockClear()
    await expect(coldOpen(released)).resolves.toBe(5)
    working.mockRejectedValue(new LowcodeApiError(404, 'working Plan removed'))
    await expect(coldOpen(released, 'submit')).resolves.toBe(5)
    query.mockResolvedValueOnce(read('Changed'))
    await expect(coldOpen(released, 'reopen')).resolves.toBe(5)
    space.mockRejectedValueOnce(new LowcodeApiError(403, 'current user denied'))
    await expect(coldOpen(released)).rejects.toThrow('current user denied')
    expect(query).toHaveBeenCalledTimes(6)
    expect(working).not.toHaveBeenCalled()
    const snapshot = released.dataset?.[0]
    if (!snapshot) throw Error('Missing Dataset snapshot')
    await expect(parsePageToolPublicationManifest(JSON.stringify({...released, dataset: [{...snapshot, text: buildPlan(30)}]})))
      .rejects.toThrow('Dataset 原文 sha256 不一致')
    await expect(parsePageToolPublicationManifest(JSON.stringify({...released, dataset: [{...snapshot, sourceRevision: 'wrong'}]})))
      .rejects.toThrow('Dataset contentHash 不一致')
  })

  it.each(['primary key', 'source name', 'source id'] as const)('rejects a cold reopen when only the formal model %s changed', async change => {
    saveExecutionScope('APP')
    const scenarioId = 'SCENE'
    const plan = buildRuntimeDataSetPlanText({scenarioId,
      space: {rowid: scenarioId, Name: 'Orders', Type: '数据源'},
      models: [{rowid: 'MODEL', Name: 'Orders', Type: '数据库表', OutputType: 'Table', IsBusiness: 1}],
      fields: ['orderId', 'externalOrderId'].map((name, index) => ({rowid: `FIELD-${index}`, dataModelId: 'MODEL',
        type: 'dataModel', Name: name, FieldType: 'varchar', IsOutput: 1, IsPKey: index === 0 ? 1 : 0})),
      relations: [], scenarioConfig: {scenarioId, tables: {Orders: {
        modelBinding: {modelId: 'MODEL', modelName: 'Orders'}, views: {default: {}},
      }}},
    })
    const model = {id: 'MODEL', metaName: 'Orders', name: 'Orders', sourceType: '数据库表', sourceId: 'DATABASE',
      sourceName: 'physical_orders', primaryKey: 'orderId', businessMain: false, raw: {},
      fields: ['orderId', 'externalOrderId'].map((name, index) => ({id: `FIELD-${index}`, modelId: 'MODEL', name,
        canonicalName: name, type: 'varchar', description: '', output: true, computed: false, order: 0, orderType: '',
        primaryKey: index === 0, raw: {}})),
    }
    const revision = vi.fn<(hash: string) => void>()
    vi.spyOn(lowcodeApi.design, 'readTextFile').mockResolvedValue(plan)
    vi.spyOn(lowcodeApi.dataSpace.design, 'readSpaceDefinition').mockResolvedValue({dataSpaceId: scenarioId, name: 'Orders'})
    const models = vi.spyOn(lowcodeApi.dataSpace.design, 'readModelBatch').mockResolvedValue([model])
    const original = await runtimeSpace.assembleLowcodeRuntimeDataSetPlan({projectId: 'APP', scenarioId, text: plan,
      assertCurrent: () => undefined, modelBinding: {capture: revision}})
    original.destroy()
    const modelBindingSha256 = revision.mock.calls[0]?.[0]
    if (!modelBindingSha256) throw new Error('Missing original formal model binding receipt')
    const manifest = await createPageToolDatasetPublicationManifest({pageId: 'TOOL', files: [
      {fileName: 'rule.json', version: 1, text: '[]'}, {fileName: 'script.js', version: 1, text: ''},
      {fileName: 'style.css', version: 1, text: ''},
    ], dataset: [{scenarioId, text: plan, sourceRevision: parseRuntimeDataSetPlanFile(plan, scenarioId).contentHash, modelBindingSha256}]})
    const parsed = await parsePageToolPublicationManifest(JSON.stringify(manifest))
    const dataset = parsed.dataset?.[0]
    if (!dataset) throw new Error('Missing Dataset fixture')
    const coldOpen = () => runtimeSpace.loadLowcodeRuntimeScenario({projectId: 'APP', scenarioId, dataset,
      source: {mode: 'published', sourceRevision: parsed.sourceRevision, publicationRef: 'r=1;s=1;t=1;m=1', scenarioIds: [scenarioId]}})
    const opened = await coldOpen()
    expect(opened.getView('Orders')?.primaryKey).toBe('orderId')
    opened.destroy()
    models.mockResolvedValue([{...model, ...(change === 'primary key' ? {primaryKey: 'externalOrderId',
      fields: model.fields.map(field => ({...field, primaryKey: field.name === 'externalOrderId'}))} : change === 'source name'
        ? {sourceName: 'replacement_orders'} : {sourceId: 'REPLACEMENT-DATABASE'})}])
    await expect(coldOpen().then(result => {result.destroy()})).rejects.toThrow('PAGE_PUBLICATION_MODEL_BINDING_CHANGED')
    expect(revision).toHaveBeenCalledOnce()
    expect(dataset.modelBindingSha256).toBe(modelBindingSha256)
  })

  it.each([
    {change: 'value function', version: 2, compatible: false},
    {change: 'group', version: 2, compatible: false},
    {change: 'literal value', version: 2, compatible: false},
    {change: 'model distinct', version: 2, compatible: false},
    {change: 'model filter', version: 2, compatible: false},
    {change: 'equivalent field definition', version: 2, compatible: true},
    {change: 'value function', version: undefined, compatible: true},
  ] as const)('preserves its execution contract for $change under binding proof version $version', async ({change, version, compatible}) => {
    const projectId = change === 'group' ? 'APP-GROUP' : 'APP'
    saveExecutionScope(projectId)
    const originalScope = {rowid: 'MODEL', Name: 'Orders', MetaName: 'orders_physical', DbId: 'DB', Type: '数据库表', PrimaryKeyFields: 'id'}
    const fieldRows = ['id', 'department', 'amount'].map((name, index) => ({rowid: `FIELD-${index}`, dataModelId: 'MODEL',
      type: 'dataModel', Name: name, FieldType: name === 'amount' ? 'decimal' : 'varchar', IsOutput: 1, IsPKey: index === 0 ? 1 : 0,
      ...(name === 'amount' && change === 'equivalent field definition' ? {ValueFun: '{"Type":"GetConstValue","Value":10}', Group: '0'} : {}),
    }))
    const scenarioId = 'SCENE'
    const plan = buildRuntimeDataSetPlanText({scenarioId, space: {rowid: scenarioId, Name: 'Orders', Type: '数据源'},
      models: [originalScope], fields: fieldRows, relations: [], scenarioConfig: {scenarioId, tables: {Orders: {
        modelBinding: {modelId: 'MODEL', modelName: 'Orders'}, views: {default: {}},
      }}}})
    vi.spyOn(lowcodeApi.design, 'readTextFile').mockResolvedValue(plan)
    vi.spyOn(lowcodeApi.dataSpace.design, 'readSpaceDefinition').mockResolvedValue({dataSpaceId: scenarioId, name: 'Orders'})
    const models = vi.spyOn(lowcodeApi.dataSpace.design, 'readModelBatch')
      .mockResolvedValue([DataSpaceDesignApi.projectModel(originalScope, fieldRows, {kind:'source',name:'id'})])
    const runtimeSource = {projectId, scenarioId, text: plan, assertCurrent: () => undefined}
    const capture = vi.fn<(sha256: string) => void>()
    const versionOption = version === undefined ? {} : {version}
    const original = await runtimeSpace.assembleLowcodeRuntimeDataSetPlan({...runtimeSource, modelBinding: {...versionOption, capture}})
    original.destroy()
    const originalSha = capture.mock.calls[0]?.[0]
    if (!originalSha) throw new Error('Missing Dataset model binding')
    const versionProperty = version === undefined ? {} : {modelBindingVersion: version}
    const publish = (modelBindingSha256: string) => createPageToolDatasetPublicationManifest({pageId: 'TOOL', files: [
      {fileName: 'rule.json', version: 1, text: '[]'}, {fileName: 'script.js', version: 1, text: ''},
      {fileName: 'style.css', version: 1, text: ''},
    ], dataset: [{scenarioId, text: plan, sourceRevision: parseRuntimeDataSetPlanFile(plan, scenarioId).contentHash, modelBindingSha256, ...versionProperty}]})
    const manifest = await publish(originalSha)
    const coldOpen = async (source = manifest) => {
      const decoded = await parsePageToolPublicationManifest(JSON.stringify(source))
      const dataset = decoded.dataset?.[0]
      if (!dataset) throw new Error('Missing Dataset fixture')
      return runtimeSpace.loadLowcodeRuntimeScenario({projectId, scenarioId, dataset,
        source: {mode: 'published', sourceRevision: decoded.sourceRevision, publicationRef: 'r=1;s=1;t=1;m=1', scenarioIds: [scenarioId]}})
    }
    const tool = new PageTool({pageId: 'TOOL'})
    tool.hydrateFileText('rule.json', '[]')
    tool.hydrateFileText('script.js', '')
    tool.hydrateFileText('style.css', '')
    tool.markLoaded()
    const active = new PageRuntime({tool, scenarioIds: [scenarioId], mainScenarioId: scenarioId, loadScenario: () => coldOpen()})
    await active.load()
    const originalDetail = active.getDataSet(scenarioId)
    expect(originalDetail?.getView('Orders')?.primaryKey).toBe('id')
    const nextFields = fieldRows.map(field => {
      if (change === 'group' && field.Name === 'department') return {...field, Group: 1}
      if (field.Name !== 'amount') return field
      if (change === 'group') return {...field, ValueFun: {Type: 'GetGroupData', Field: 'amount', ValType: 'SUM'}}
      if (change === 'value function') return {...field, ValueFun: {Type: 'GetConstValue', Value: 20}}
      if (change === 'literal value') return {...field, Value: ''}
      if (change === 'equivalent field definition') return {...field, ValueFun: '{ "Value": 10, "Type": "GetConstValue" }', Group: 0,
        description: 'Amount (label only)', Expression: 'current-mask-rule'}
      return field
    })
    const nextScope = {...originalScope, ...(change === 'model distinct' ? {Distinct: 1} : {}),
      ...(change === 'model filter' ? {Filter: '{"Field":"department","Operator":"Equal","Value":"west"}'} : {})}
    models.mockResolvedValue([DataSpaceDesignApi.projectModel(nextScope, [...nextFields].reverse(), {kind:'source',name:'id'})])
    const query = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue({status: 200, statusText: 'OK', headers: {}, data: {
      Code: 200, Result: {primaryKeyField: 'id', allowAdd: false, data: {Items: [{department: 'west', amount: 30}], Count: 1}},
    }})
    try {
      if (compatible) {
        await active.reload()
        expect(active.getDataSet(scenarioId)?.getView('Orders')?.primaryKey).toBe('id')
      } else {
        await expect(active.reload()).rejects.toThrow('PAGE_PUBLICATION_MODEL_BINDING_CHANGED')
        await expect(coldOpen().then(result => {result.destroy()})).rejects.toThrow('PAGE_PUBLICATION_MODEL_BINDING_CHANGED')
      }
      expect(originalDetail?.destroyed).toBe(true)
    } finally {active.dispose()}
    expect(query).not.toHaveBeenCalled()
    expect(manifest.dataset?.[0]?.modelBindingVersion).toBe(version)
    if (change === 'group') {
      const captureSummary = vi.fn<(sha256: string) => void>()
      const confirmed = await runtimeSpace.assembleLowcodeRuntimeDataSetPlan({...runtimeSource,
        modelBinding: {version: 2, capture: captureSummary}})
      confirmed.destroy()
      const newSha = captureSummary.mock.calls[0]?.[0]
      if (!newSha) throw new Error('Missing summary model binding')
      const summary = await coldOpen(await publish(newSha))
      try {
        const view = summary.getView('Orders')
        if (!view) throw new Error('Missing summary view')
        await view.loadFromServer({fields: ['department', 'amount']})
        expect(query).toHaveBeenCalledOnce()
        expect(query.mock.calls[0]?.[0]).toMatchObject({url: '/api/DataOperation/GetData', headers: {'X-AppId': projectId}, data: {Table: [{
          Name: 'Orders', Fields: [{Name: 'department', Group: 1}, {Name: 'amount'}],
        }]}})
        const row = view.rows[0]
        if (!row) throw new Error('Missing summary row')
        expect(row).toMatchObject({department: 'west', amount: 30})
        expect(view.primaryKey).toBe('')
        expect(view.fieldAccess(row, 'amount').write).toBe('denied')
      } finally {summary.destroy()}
    }
  })


  describe('lowcode page navigation receipt', () => {
    it.each([1, 2, 3] as const)('loads publication schema %s only after restoring its original scenario roles', async schema => {
      const projectId = 'APP-ROLLBACK'
      const files = [
        {fileName: 'rule.json', version: 1, text: '[{"type":"r-table","props":{"dataViewKey":"Summary@default"}}]'},
        {fileName: 'script.js', version: 1, text: ''}, {fileName: 'style.css', version: 1, text: ''},
      ] as const
      const data = (scenarioId: string) => ({scenarioId, tables: {Summary: {
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}],
        views: {default: {rows: [{id: `${projectId}:${scenarioId}`}] }},
      }}})
      const scenes = ['PRIMARY', 'COMPANION']
      const originalTarget = 'cfg:TOOL?additionalScenarioIds=COMPANION'
      const navigationHash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(originalTarget))
      const manifest = schema === 1
        ? await createPageToolPublicationManifest({pageId: 'TOOL', files, pagedata: scenes.map(scenarioId => ({
          scenarioId, version: 1, sourceRevision: 'original', text: JSON.stringify(data(scenarioId)),
        }))})
        : await createPageToolDatasetPublicationManifest({pageId: 'TOOL', files,
          ...(schema === 3 ? {snapshotPlan: true, call: {version: 1, projectId, nodeId: 'NODE', mainScenarioId: 'PRIMARY',
            navigationSha256: Array.from(new Uint8Array(navigationHash), byte => byte.toString(16).padStart(2, '0')).join('')}} : {}),
          dataset: scenes.map(scenarioId => ({
          scenarioId, sourceRevision: 'fnv1a:12345678', modelBindingSha256: (scenarioId === 'PRIMARY' ? 'a' : 'b').repeat(64), modelBindingVersion: 2,
          text: JSON.stringify({schemaVersion: 1, kind: 'spark.runtimeDataSetPlan',
            scenarioId, name: scenarioId, description: '', type: '数据源', savedAt: '2026-12-05T00:00:00.000Z', contentHash: 'fnv1a:12345678',
            source: {dataSetId: scenarioId, exportedFrom: 'data-space-design', graphFile: `${scenarioId}.json`}, inputParams: [],
            models: [], modelFields: [], views: [], viewFields: [], relations: [], linkage: {edges: []}}),
        }))})
      vi.spyOn(lowcodeApi.design, 'readFileBytes').mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      const records = vi.spyOn(lowcodeBlueprintRecords, 'readRecords')
      const authorize = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization')
      const loads: string[] = []
      async function open(main: string, companion: string) {
        saveExecutionScope(projectId)
        const source = blueprintRecord(projectId, 'TOOL', 'r=1;s=1;t=1;m=1')
        const target = `cfg:TOOL?additionalScenarioIds=${companion}`
        const record = {...source, dataSpace: {scenarioId: main, models: []}, navigation: {...source.navigation!, target}}
        const authorization = {items: [{...authorizedNode, target, formKey: main}], contexts: []}
        records.mockResolvedValue([record])
        authorize.mockResolvedValue(authorization)
        const navigation = assembleLowcodeRuntimeNavigation({projectId, applicationName: projectId, navigationRootId: 'ROOT',
          records: [record], authorization})
        const router = createRouter({history: createMemoryHistory(), routes: []})
        const dynamic = createDynamicRouter({router, pageComponent: defineComponent({render: () => null}),
          applicationPathPrefix: '/apps/:projectId', loadNavigation: async () => navigation,
          resolvePageNavigationReceipt: command => resolveLowcodePageNavigationReceipt(command, async () => files.map(file => file.text)),
          async loadScenario(command) {
            expect(command.projectId).toBe(projectId)
            expect(command.source.publicationRef).toBe('r=1;s=1;t=1;m=1')
            const snapshot = command.pagedata ?? command.dataset
            expect(snapshot?.scenarioId).toBe(command.scenarioId)
            if (command.dataset) expect(command.dataset).toMatchObject({modelBindingVersion: 2,
              modelBindingSha256: (command.scenarioId === 'PRIMARY' ? 'a' : 'b').repeat(64)})
            if (schema === 3) expect(command.dataset?.text).toBe(manifest.dataset?.find(item => item.scenarioId === command.scenarioId)?.text)
            loads.push(command.scenarioId)
            return DataSet.fromJson(command.pagedata ? JSON.parse(command.pagedata.text) : data(command.scenarioId))
          },
        })
        try {
          await dynamic.registerRoutes()
          await router.push(`/apps/${projectId}${navigation.items.find(node => node.id === 'NODE')?.path}`)
          const runtime = dynamic.getPageRuntime(router.currentRoute.value)
          if (!runtime) throw new Error('缺少已登记的配置页')
          await runtime.load()
          return runtime.resolveView('Summary@default')?.rows[0]?.['id']
        } finally {
          dynamic.disposePageRuntimes()
        }
      }
      await expect(open('COMPANION', 'PRIMARY')).rejects.toThrow('发布清单的主场景与当前蓝图不一致')
      expect(loads).toEqual([])
      await expect(open('PRIMARY', 'COMPANION')).resolves.toBe(`${projectId}:PRIMARY`)
      expect(loads).toEqual(['PRIMARY', 'COMPANION'])
    })

    it('rejects an old multi-scene manifest whose first scene was never proven to be primary', async () => {
      const projectId = 'APP-SCENE-ROLE'
      saveExecutionScope(projectId)
      const manifest = await createPageToolPublicationManifest({pageId: 'TOOL', files: [
        {fileName: 'rule.json', version: 2, text: '[{"type":"r-table","props":{"dataViewKey":"SCENE@Summary@default"}}]'},
        {fileName: 'script.js', version: 3, text: ''}, {fileName: 'style.css', version: 4, text: ''},
      ], pagedata: ['SCENE', 'COMPANION'].map(scenarioId => ({scenarioId, version: 5, sourceRevision: 'proof',
        text: JSON.stringify({scenarioId, tables: {}})}))})
      const record = blueprintRecord(projectId, 'TOOL', 'r=2;s=3;t=4;m=6')
      const target = 'cfg:TOOL?additionalScenarioIds=COMPANION'
      vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([{
        ...record, navigation: {...record.navigation!, target},
      }])
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
        items: [{...authorizedNode, target}], contexts: [],
      })
      vi.spyOn(lowcodeApi.design, 'readFileBytes').mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      const readFiles = vi.fn(async () => ['[{"type":"r-table","props":{"dataViewKey":"SCENE@Summary@default"}}]', '', ''])
      await expect(resolveLowcodePageNavigationReceipt({
        projectId, nodeId: 'NODE', pageId: 'TOOL', mainScenarioId: 'SCENE', scenarioIds: ['SCENE', 'COMPANION'],
      }, readFiles)).resolves.toMatchObject({state: 'IDENTITY_CONFLICT', reason: expect.stringContaining('缺少可核验的主场景证明')})
    })

    it('requires the published call identity and rejects its alteration under an old digest', async () => {
      const projectId = 'APP-BOUND-CALL'
      const target = 'cfg:TOOL'
      saveExecutionScope(projectId)
      const navHash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(target))
      const call = {version: 1 as const, projectId, nodeId: 'NODE', mainScenarioId: 'SCENE',
        navigationSha256: Array.from(new Uint8Array(navHash), byte => byte.toString(16).padStart(2, '0')).join('')}
      const input = {pageId: 'TOOL', files: [
        {fileName: 'rule.json' as const, version: 2, text: '[]'}, {fileName: 'script.js' as const, version: 3, text: ''},
        {fileName: 'style.css' as const, version: 4, text: ''},
      ], pagedata: [{scenarioId: 'SCENE', version: 5, sourceRevision: 'proof', text: '{"scenarioId":"SCENE","tables":{}}'}], call}
      const manifest = await createPageToolPublicationManifest(input)
      await expect(parsePageToolPublicationManifest(JSON.stringify(manifest))).resolves.toMatchObject({call})
      await expect(parsePageToolPublicationManifest(JSON.stringify({...manifest, call: {...call, nodeId: 'OTHER'}})))
        .rejects.toThrow('sourceRevision')

      vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([blueprintRecord(projectId, 'TOOL', 'r=2;s=3;t=4;m=6')])
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({items: [authorizedNode], contexts: []})
      const readManifest = vi.spyOn(lowcodeApi.design, 'readFileBytes')
      const command = {projectId, nodeId: 'NODE', pageId: 'TOOL', mainScenarioId: 'SCENE', scenarioIds: ['SCENE']}
      const readFiles = vi.fn(async () => ['[]', '', ''])
      for (const changed of [{nodeId: 'OTHER'}, {projectId: 'FOREIGN-APP'}, {mainScenarioId: null}, {navigationSha256: 'a'.repeat(64)}]) {
        const foreign = await createPageToolPublicationManifest({...input, call: {...call, ...changed}})
        readManifest.mockResolvedValue(new TextEncoder().encode(JSON.stringify(foreign)))
        await expect(resolveLowcodePageNavigationReceipt(command, readFiles)).resolves.toMatchObject({state: 'IDENTITY_CONFLICT'})
      }
      await expect(resolveLowcodePageNavigationReceipt({...command, scenarioInputText: '{"SCENE":{"formid":"foreign-input"}}'}, readFiles))
        .resolves.toMatchObject({state: 'IDENTITY_CONFLICT', reason: expect.stringContaining('静态入参')})
      expect(readFiles).not.toHaveBeenCalled()
      readManifest.mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      await expect(resolveLowcodePageNavigationReceipt(command, readFiles)).resolves.toMatchObject({state: 'READY'})
    })

    it.each([
      ['AUTH_MISSING', undefined],
      ['BLUEPRINT_ONLY', []],
    ] as const)('reports %s before materializing a page', async (state, authorization) => {
      if (state === 'BLUEPRINT_ONLY') {
        saveExecutionScope('APP-RECEIPT')
        vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([
          blueprintRecord('APP-RECEIPT', 'TOOL', ''),
        ])
        vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
          items: authorization, contexts: [],
        })
      }
      const result = await resolveLowcodePageNavigationReceipt({
        projectId: 'APP-RECEIPT', nodeId: 'NODE', pageId: 'TOOL',
        mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
      })
      expect(result.state).toBe(state)
      expect(result.unavailableForLanding).toBe(state === 'BLUEPRINT_ONLY' ? true : undefined)
    })

    it('rejects divergent publication aliases before reading a manifest', async () => {
      const projectId = 'APP-STATES'
      saveExecutionScope(projectId)
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({items: [authorizedNode], contexts: []})
      const records = vi.spyOn(lowcodeBlueprintRecords, 'readRecords')
      const read = vi.spyOn(lowcodeApi.design, 'readFileBytes').mockRejectedValue(new Error('unexpected read'))
      const versionId = 'rule=2;script=3;style=4;manifest=6'
      for (const VersionId of [null, versionId.replace('manifest=6', 'manifest=7')]) {
        records.mockResolvedValue([{...blueprintRecord(projectId, 'TOOL', versionId), source: {VersionId, versionId}}])
        await expect(resolveLowcodePageNavigationReceipt({
          projectId, nodeId: 'NODE', pageId: 'TOOL', mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
        })).resolves.toMatchObject({state: 'IDENTITY_CONFLICT'})
        expect(read).not.toHaveBeenCalled()
      }
    })

    it('distinguishes missing manifest, scenario and identity requirements', async () => {
      saveExecutionScope('APP-STATES')
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
        items: [authorizedNode], contexts: [],
      })
      const records = vi.spyOn(lowcodeBlueprintRecords, 'readRecords')
      records.mockResolvedValue([blueprintRecord('APP-STATES', 'TOOL', '')])
      const command = {
        projectId: 'APP-STATES', nodeId: 'NODE', pageId: 'TOOL',
        mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
      }
      await expect(resolveLowcodePageNavigationReceipt(command)).resolves.toMatchObject({state:'MANIFEST_MISSING', unavailableForLanding:true})

      records.mockResolvedValue([blueprintRecord('APP-STATES', 'TOOL', 'rule=2;script=3;style=4;manifest=6')])
      vi.spyOn(lowcodeApi.design, 'readFileBytes').mockRejectedValue(new Error('文件服务不可用'))
      const unavailableRead = await resolveLowcodePageNavigationReceipt(command)
      expect(unavailableRead).toMatchObject({state:'MANIFEST_MISSING', reason:'发布清单不可读'})
      expect(unavailableRead.unavailableForLanding).toBeUndefined()

      await expect(resolveLowcodePageNavigationReceipt({
        ...command, mainScenarioId: 'OTHER', scenarioIds: ['OTHER'],
      })).resolves.toMatchObject({state: 'IDENTITY_CONFLICT'})

      const missingScenario = blueprintRecord('APP-STATES', 'TOOL', '')
      Reflect.deleteProperty(missingScenario, 'dataSpace')
      records.mockResolvedValue([missingScenario])
      await expect(resolveLowcodePageNavigationReceipt(command)).resolves.toMatchObject({state: 'SCENARIO_MISSING'})
    })

    it('opens an explicitly scoped companion without inventing a primary scenario', async () => {
      const projectId = 'APP-SCOPED'
      saveExecutionScope(projectId)
      const scenarioInputText = JSON.stringify({EXTRA: {mode: 'pending', includeClosed: false, offset: 0}})
      const target = `cfg:TOOL?additionalScenarioIds=EXTRA&scenarioInputs=${encodeURIComponent(scenarioInputText)}`
      const original = blueprintRecord(projectId, 'TOOL', 'r=1;s=1;t=1;m=1')
      const record = {...original, navigation: {...original.navigation!, target}}
      Reflect.deleteProperty(record, 'dataSpace')
      const authorization = {items: [{...authorizedNode, target, formKey: null}], contexts: []}
      vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([record])
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue(authorization)
      const files = [{fileName: 'rule.json', version: 1, text: '[]'}, {fileName: 'script.js', version: 1, text: ''},
        {fileName: 'style.css', version: 1, text: ''}] as const
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(target))
      const call = {version: 1 as const, projectId, nodeId: 'NODE', mainScenarioId: null,
        navigationSha256: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')}
      const data = {scenarioId: 'EXTRA', tables: {Orders: {tableName: 'Orders',
        columns: [{name: 'id', type: 'string'}], views: {default: {}}}}}
      const source = {pageId: 'TOOL', files, pagedata: [{
        scenarioId: 'EXTRA', version: 1, sourceRevision: 'original', text: JSON.stringify(data),
      }]}
      const manifest = await createPageToolPublicationManifest({...source, call})
      const read = vi.spyOn(lowcodeApi.design, 'readFileBytes').mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      const navigation = assembleLowcodeRuntimeNavigation({projectId, applicationName: projectId, navigationRootId: 'ROOT',
        records: [record], authorization})
      const path = navigation.items.find(node => node.id === 'NODE')?.path
      if (!path) throw Error('SCOPED_PAGE_ENTRY_MISSING')
      const router = createRouter({history: createMemoryHistory(), routes: []})
      const loads: string[] = []
      const dynamic = createDynamicRouter({router, pageComponent: defineComponent({render: () => null}),
        applicationPathPrefix: '/apps/:projectId', loadNavigation: async () => navigation,
        resolvePageNavigationReceipt: command => resolveLowcodePageNavigationReceipt(command, async () => files.map(file => file.text)),
        async loadScenario(command) {
          loads.push(command.scenarioId)
          return DataSet.fromJson(data)
        },
      })
      try {
        await dynamic.registerRoutes()
        await router.push(`/apps/${projectId}${path}`)
        const runtime = dynamic.getPageRuntime(router.currentRoute.value)!
        await runtime.load()
        expect(runtime.call.mainScenarioId).toBeUndefined()
        expect(runtime.resolveView('EXTRA@Orders@default')?.queryContext)
          .toMatchObject({mode: 'pending', includeClosed: false, offset: 0})
        expect(() => runtime.resolveView('Orders@default')).toThrow('必须声明主场景')
        expect(loads).toEqual(['EXTRA'])
      } finally { dynamic.disposePageRuntimes() }
      const command = {projectId, nodeId: 'NODE', pageId: 'TOOL', scenarioIds: ['EXTRA'], scenarioInputText}
      const readFiles = vi.fn(async () => files.map(file => file.text))
      await expect(resolveLowcodePageNavigationReceipt({...command, mainScenarioId: 'EXTRA'}, readFiles))
        .resolves.toMatchObject({state: 'SCENARIO_MISSING'})
      await expect(resolveLowcodePageNavigationReceipt({...command, scenarioIds: ['OTHER']}, readFiles))
        .resolves.toMatchObject({state: 'IDENTITY_CONFLICT'})
      await expect(resolveLowcodePageNavigationReceipt({...command, scenarioInputText: JSON.stringify({EXTRA: {mode: 'all'}})}, readFiles))
        .resolves.toMatchObject({state: 'IDENTITY_CONFLICT'})
      read.mockResolvedValue(new TextEncoder().encode(JSON.stringify(await createPageToolPublicationManifest(source))))
      await expect(resolveLowcodePageNavigationReceipt(command, readFiles)).resolves.toMatchObject({state: 'IDENTITY_CONFLICT'})
      expect(readFiles).not.toHaveBeenCalled()
    })

    it.each([1, 2])('opens a proven static configuration page without loading a scenario (v%i)', async schema => {
      const projectId = 'APP-STATIC'
      saveExecutionScope(projectId)
      const record = blueprintRecord(projectId, 'TOOL', 'r=1;s=1;t=1;m=1')
      Reflect.deleteProperty(record, 'dataSpace')
      const authorization = {items: [{...authorizedNode, formKey: null}], contexts: []}
      vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([record])
      const grants = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue(authorization)
      const files = [{fileName: 'rule.json', version: 1, text: '[]'}, {fileName: 'script.js', version: 1, text: ''},
        {fileName: 'style.css', version: 1, text: ''}] as const
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(authorizedNode.target))
      const call = {version: 1 as const, projectId, nodeId: 'NODE', mainScenarioId: null,
        navigationSha256: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')}
      const source = {pageId: 'TOOL', files, pagedata: []}
      const datasetSource = {pageId: source.pageId, files, dataset: []}
      const manifest = schema === 1 ? await createPageToolPublicationManifest({...source, call})
        : await createPageToolDatasetPublicationManifest({...datasetSource, call})
      if (schema === 2) {
        await expect(createPageToolDatasetPublicationManifest({...datasetSource, call, snapshotPlan: true}))
          .rejects.toThrow('缺少 Dataset 原文')
      }
      expect(manifest.schemaVersion).toBe(schema)
      const read = vi.spyOn(lowcodeApi.design, 'readFileBytes').mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      const navigation = assembleLowcodeRuntimeNavigation({projectId, applicationName: projectId, navigationRootId: 'ROOT',
        records: [record], authorization})
      const path = navigation.items.find(node => node.id === 'NODE')?.path
      if (!path) throw Error('STATIC_PAGE_ENTRY_MISSING')
      const router = createRouter({history: createMemoryHistory(), routes: []})
      const loadScenario = vi.fn(async () => { throw Error('STATIC_PAGE_SCENARIO') })
      const dynamic = createDynamicRouter({router, pageComponent: defineComponent({render: () => null}),
        applicationPathPrefix: '/apps/:projectId', loadNavigation: async () => navigation, loadScenario,
        resolvePageNavigationReceipt: command => resolveLowcodePageNavigationReceipt(command, async () => files.map(file => file.text)),
      })
      try {
        await dynamic.registerRoutes()
        await router.push(`/apps/${projectId}${path}`)
        const runtime = dynamic.getPageRuntime(router.currentRoute.value)!
        await runtime.load()
        expect(runtime.call.scenarioIds).toEqual([])
        expect(loadScenario).not.toHaveBeenCalled()
      } finally { dynamic.disposePageRuntimes() }
      const command = {projectId, nodeId: 'NODE', pageId: 'TOOL', scenarioIds: []}
      const readFiles = vi.fn(async () => files.map(file => file.text))
      await expect(resolveLowcodePageNavigationReceipt({...command, scenarioIds: ['EXTRA']}, readFiles))
        .resolves.toMatchObject({state: 'SCENARIO_MISSING'})
      grants.mockResolvedValueOnce({items: [authorizedNode], contexts: []})
      await expect(resolveLowcodePageNavigationReceipt(command, readFiles)).resolves.toMatchObject({state: 'IDENTITY_CONFLICT'})
      const unproven = schema === 1 ? await createPageToolPublicationManifest(source)
        : await createPageToolDatasetPublicationManifest(datasetSource)
      read.mockResolvedValue(new TextEncoder().encode(JSON.stringify(unproven)))
      await expect(resolveLowcodePageNavigationReceipt(command, readFiles)).resolves.toMatchObject({state: 'IDENTITY_CONFLICT'})
      expect(readFiles).not.toHaveBeenCalled()
    })

    it.each([
      {id:null, member:'TENANT', reason:'缺少企业主键'},
      {id:' TENANT', member:' TENANT', reason:'企业主键格式无效'},
      {id:'TENANT', member:'OTHER', reason:'登录人与当前企业身份不一致'},
    ])('rejects conflicting runtime enterprise keys before resolving a published page: $reason', async ({id,member,reason}) => {
      saveExecutionScope('APP-READY')
      const session = lowcodeApi.session.get()!
      lowcodeApi.session.save({...session, identity:{...session.identity, enterpriseId:member},
        enterprise:{...session.enterprise, id}})
      const record = vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockResolvedValue(undefined)
      const grant = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization')
      const files = vi.spyOn(lowcodeApi.design, 'readFileBytes')
      await expect(resolveLowcodePageNavigationReceipt({
        projectId:'APP-READY', nodeId:'NODE', pageId:'TOOL', mainScenarioId:'SCENE', scenarioIds:['SCENE'],
      }, async () => [])).rejects.toThrow(reason)
      expect(record).not.toHaveBeenCalled()
      expect(grant).not.toHaveBeenCalled()
      expect(files).not.toHaveBeenCalled()
    })

    it('returns READY only after the authorized manifest and every file proof match', async () => {
      saveExecutionScope('APP-READY')
      const files = {'rule.json': '[]', 'script.js': '', 'style.css': ''} as const
      const manifest = await createPageToolPublicationManifest({
        pageId: 'TOOL',
        files: [
          {fileName: 'rule.json', version: 2, text: files['rule.json']},
          {fileName: 'script.js', version: 3, text: files['script.js']},
          {fileName: 'style.css', version: 4, text: files['style.css']},
        ],
        pagedata: [{
          scenarioId: 'SCENE', version: 5, sourceRevision: 'proof',
          text: JSON.stringify({scenarioId: 'SCENE', tables: {}}),
        }],
      })
      vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([
        blueprintRecord('APP-READY', 'TOOL', 'rule=2;script=3;style=4;manifest=6'),
      ])
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
        items: [authorizedNode], contexts: [],
      })
      const readBytes = vi.spyOn(lowcodeApi.design, 'readFileBytes')
        .mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      const receipt = await resolveLowcodePageNavigationReceipt({
        projectId: 'APP-READY', nodeId: 'NODE', pageId: 'TOOL',
        mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
      }, async commands => commands.map(command => files[command.fileName]))

      expect(receipt).toMatchObject({state: 'READY', publication: {publicationRef: 'rule=2;script=3;style=4;manifest=6'}})
      expect(receipt.publication?.manifestFile).toMatchObject({version:6, canonicalPublicationRef:'r=2;s=3;t=4;m=6'})
      expect(receipt.publication?.manifestFile?.authenticationIsCurrent()).toBe(true)
      expect(receipt.publication?.manifest?.sourceRevision).toBe(manifest.sourceRevision)
      for (const part of [receipt, receipt.publication, receipt.publication?.manifestFile, receipt.files, ...(receipt.files ?? [])]) {
        expect(Object.isFrozen(part)).toBe(true)
      }
      expect(readBytes).toHaveBeenCalledExactlyOnceWith({
        appType: 'designfile', customPath: 'APP-READY/TOOL', fileName: '6__publication-manifest.json',
      })
      expect(receipt.files?.map(file => file.fileName)).toEqual(['rule.json', 'script.js', 'style.css'])
    })

    it.each([null, 'OTHER-SCENE'])('refuses a menu grant for the same tool but with formKey %s before downloading', async formKey => {
      const projectId = 'APP-MENU-SCENE'
      saveExecutionScope(projectId)
      vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([blueprintRecord(projectId, 'TOOL', 'r=1;s=1;t=1;m=1')])
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({items: [{...authorizedNode, formKey}], contexts: []})
      const manifest = await createPageToolPublicationManifest({pageId: 'TOOL', files: [
        {fileName:'rule.json', version:1, text:'[]'}, {fileName:'script.js', version:1, text:''}, {fileName:'style.css', version:1, text:''},
      ], pagedata: [{scenarioId:'SCENE', version:1, sourceRevision:'proof', text:'{"scenarioId":"SCENE","tables":{}}'}]})
      const bytes = vi.spyOn(lowcodeApi.design, 'readFileBytes').mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      const readFiles = vi.fn(async () => ['[]', '', ''])
      const result = await resolveLowcodePageNavigationReceipt({projectId, pageId:'TOOL', nodeId:'NODE', mainScenarioId:'SCENE', scenarioIds:['SCENE']}, readFiles)
      expect(result.state).toBe('IDENTITY_CONFLICT')
      expect(result.publication).toBeUndefined()
      expect(bytes).not.toHaveBeenCalled()
      expect(readFiles).not.toHaveBeenCalled()
    })

    it.each([
      ['rolled back', 'IDENTITY_CONFLICT'], ['rebound', 'IDENTITY_CONFLICT'], ['grant moved', 'IDENTITY_CONFLICT'],
      ['modal', 'IDENTITY_CONFLICT'], ['embedded', 'IDENTITY_CONFLICT'], ['grant mode', 'IDENTITY_CONFLICT'],
      ['revoked', 'BLUEPRINT_ONLY'], ['unpublished', 'BLUEPRINT_ONLY'], ['title edited', 'READY'],
    ] as const)('rechecks the original node and grant after file reads when %s', async (change, expected) => {
      const projectId = 'APP-OPEN-RECHECK'
      saveExecutionScope(projectId)
      const versionId = 'r=1;s=1;t=1;m=1'
      const initial = blueprintRecord(projectId, 'TOOL', versionId)
      const originalNav = initial.navigation!
      const records = vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([initial])
      const auth = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({items:[authorizedNode], contexts:[]})
      const manifest = await createPageToolPublicationManifest({pageId: 'TOOL', files: [
        {fileName:'rule.json', version:1, text:'[]'}, {fileName:'script.js', version:1, text:''}, {fileName:'style.css', version:1, text:''},
      ], pagedata: [{scenarioId:'SCENE', version:1, sourceRevision:'proof', text:'{"scenarioId":"SCENE","tables":{}}'}]})
      vi.spyOn(lowcodeApi.design, 'readFileBytes').mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      const readFiles = vi.fn(async () => {
        if (change === 'rolled back') records.mockResolvedValue([{...initial, source:{VersionId:'r=2;s=2;t=2;m=2'}}])
        if (change === 'rebound') records.mockResolvedValue([{...initial, dataSpace:{scenarioId:'OTHER', models:[]}}])
        if (change === 'unpublished') records.mockResolvedValue([{...initial, navigation:{...originalNav, publishInMenu:false}}])
        if (change === 'title edited') records.mockResolvedValue([{...initial, navigation:{...originalNav, title:'新名称'}}])
        if (change === 'grant mode') auth.mockResolvedValue({items:[{...authorizedNode,openMode:'new-window'}], contexts:[]})
        if (change === 'modal' || change === 'embedded') records.mockResolvedValue([{...initial,navigation:{...originalNav,openMode:change}}])
        if (change === 'grant moved') auth.mockResolvedValue({items:[{...authorizedNode, formKey:'OTHER'}], contexts:[]})
        if (change === 'revoked') auth.mockResolvedValue({items:[], contexts:[]})
        return ['[]', '', '']
      })
      const outcome = await resolveLowcodePageNavigationReceipt({projectId, pageId:'TOOL', nodeId:'NODE', mainScenarioId:'SCENE', scenarioIds:['SCENE']}, readFiles)
      expect(outcome.state).toBe(expected)
      expect(outcome.files?.length).toBe(expected === 'READY' ? 3 : undefined)
    })

    it.each(['node', 'page', 'main', 'scene', 'input', 'after'])('rejects changes to the original published call during %s', async change => {
      const projectId = 'APP-SHARED-CALL'
      saveExecutionScope(projectId)
      const first = blueprintRecord(projectId, 'TOOL', 'r=1;s=1;t=1;m=1')
      vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([first, {...first, nodeId:'SECOND'}])
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
        items:[authorizedNode, {...authorizedNode, id:'SECOND'}], contexts:[],
      })
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(authorizedNode.target))
      const manifest = await createPageToolPublicationManifest({pageId:'TOOL', files:[
        {fileName:'rule.json',version:1,text:'[]'}, {fileName:'script.js',version:1,text:''}, {fileName:'style.css',version:1,text:''},
      ], pagedata:[{scenarioId:'SCENE',version:1,sourceRevision:'proof',text:'{"scenarioId":"SCENE","tables":{}}'}],
      call:{version:1,projectId,nodeId:'NODE',mainScenarioId:'SCENE',
        navigationSha256:Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,'0')).join('')}})
      vi.spyOn(lowcodeApi.design,'readFileBytes').mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      const command = {projectId, nodeId:'NODE', pageId:'TOOL', mainScenarioId:'SCENE', scenarioIds:['SCENE']}
      const run = resolveLowcodePageNavigationReceipt(command, async () => {
        if (change === 'node') command.nodeId = 'SECOND'
        if (change === 'page') command.pageId = 'OTHER'
        if (change === 'main') command.mainScenarioId = 'OTHER'
        if (change === 'scene') command.scenarioIds[0] = 'OTHER'
        if (change === 'input') Object.assign(command, {scenarioInputText:'{}'})
        return ['[]','','']
      })
      if (change === 'after') {
        const original = await run
        expect(original.state).toBe('READY')
        command.nodeId = 'SECOND'
        await expect(original.recheck?.()).rejects.toThrow('PAGE_NAVIGATION_RECEIPT_SCOPE_STALE')
      } else await expect(run).rejects.toThrow('PAGE_NAVIGATION_RECEIPT_SCOPE_STALE')
    })

    it('assembles no scenario for a replaced publication and opens the new version on reload', async () => {
      const projectId = 'APP-PUBLISHED-RUNTIME'
      saveExecutionScope(projectId)
      const publication = (version: number) => createPageToolPublicationManifest({pageId: 'TOOL', files: [
        {fileName:'rule.json', version, text:'[]'}, {fileName:'script.js', version, text:''}, {fileName:'style.css', version, text:''},
      ], pagedata: [{scenarioId:'SCENE', version, sourceRevision:`proof-${version}`, text:'{"scenarioId":"SCENE","tables":{}}'}]})
      const initial = blueprintRecord(projectId, 'TOOL', 'r=1;s=1;t=1;m=1')
      const updated = blueprintRecord(projectId, 'TOOL', 'r=2;s=2;t=2;m=2')
      const [firstManifest, nextManifest] = await Promise.all([publication(1), publication(2)])
      const records = vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([initial])
      const authorization = {items:[authorizedNode], contexts:[]}
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue(authorization)
      vi.spyOn(lowcodeApi.design, 'readFileBytes').mockImplementation(async locator => new TextEncoder().encode(JSON.stringify(
        locator.fileName.startsWith('1__') ? firstManifest : nextManifest)))
      const readFiles = vi.fn(async () => {
        records.mockResolvedValue([updated])
        return ['[]', '', '']
      })
      const loadScenario = vi.fn(async () => DataSet.fromJson({scenarioId:'SCENE', tables:{}}))
      const navigation = assembleLowcodeRuntimeNavigation({projectId, applicationName:projectId, navigationRootId:'ROOT', records:[initial], authorization})
      const router = createRouter({history:createMemoryHistory(), routes:[]})
      const dynamic = createDynamicRouter({router, pageComponent:defineComponent({render:() => null}), applicationPathPrefix:'/apps/:projectId',
        loadNavigation:async () => navigation, resolvePageNavigationReceipt: command => resolveLowcodePageNavigationReceipt(command, readFiles), loadScenario})
      try {
        await dynamic.registerRoutes()
        await router.push(`/apps/${projectId}${navigation.items.find(node => node.id === 'NODE')?.path}`)
        const runtime = dynamic.getPageRuntime(router.currentRoute.value)
        if (!runtime) throw Error('缺少配置页调用')
        await expect(runtime.load()).rejects.toThrow('原节点指针、打开方式、场景声明或个人授权已改变')
        expect(loadScenario).not.toHaveBeenCalled()
        await runtime.reload()
        expect(runtime.source.publicationRef).toBe('r=2;s=2;t=2;m=2')
        expect(loadScenario).toHaveBeenCalledOnce()
      } finally {dynamic.disposePageRuntimes()}
    })

    it.each(['grant withdrawn', 'new publication', 'title edited', 'tenant switched', 'tenant switched version'] as const)(
      'rechecks the original publication before exposing fully assembled shared scenarios when %s', async change => {
        const projectId = 'APP-SHARED-COLD', target = 'cfg:TOOL?additionalScenarioIds=COMPANION'
        const scenes = ['SCENE', 'COMPANION']
        const switchTenant = change === 'tenant switched' || change === 'tenant switched version'
        saveExecutionScope(projectId)
        const initial = blueprintRecord(projectId, 'TOOL', 'r=1;s=1;t=1;m=1')
        const original = {...initial, navigation: {...initial.navigation!, target}}
        const authorization = {items: [{...authorizedNode, target}], contexts: []}
        const records = vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([original])
        const grant = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue(authorization)
        const files = [
          {fileName:'rule.json', version:1, text:'[]'}, {fileName:'script.js', version:1, text:''}, {fileName:'style.css', version:1, text:''},
        ] as const
        const navigationDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(target))
        const publication = (version:number) => createPageToolDatasetPublicationManifest({pageId:'TOOL',
          files:files.map(file => ({...file,version})), snapshotPlan:true,
          call: {version:1, projectId, nodeId:'NODE', mainScenarioId:'SCENE',
            navigationSha256: [...new Uint8Array(navigationDigest)].map(byte => byte.toString(16).padStart(2, '0')).join('')},
          dataset:scenes.map(scenarioId => {
            const text = buildRuntimeDataSetPlanText({scenarioId, space:{rowid:scenarioId, Name:scenarioId + version, Type:'数据源'},
              scenarioConfig:{scenarioId,tables:{}}, models:[], fields:[], relations:[]})
            return {scenarioId, text, sourceRevision:parseRuntimeDataSetPlanFile(text,scenarioId).contentHash,
              modelBindingSha256:'a'.repeat(64), modelBindingVersion:2}
          })})
        let manifest = await publication(1)
        const download = vi.spyOn(lowcodeApi.design,'readFileBytes').mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
        const readFiles = vi.fn(async () => files.map(file => file.text))
        const navigation = assembleLowcodeRuntimeNavigation({projectId, applicationName:projectId, navigationRootId:'ROOT',
          records:[original], authorization})
        const router = createRouter({history:createMemoryHistory(), routes:[]})
        const assembled: DataSet[] = []
        let start = () => {}, release = () => {}
        const tenants: string[] = []
        const started = new Promise<void>(resolve => {start = resolve})
        const gate = new Promise<void>(resolve => {release = resolve})
        const dynamic = createDynamicRouter({router, pageComponent:defineComponent({render:() => null}), applicationPathPrefix:'/apps/:projectId',
          loadNavigation:async () => navigation, resolvePageNavigationReceipt: command => resolveLowcodePageNavigationReceipt(command, readFiles),
          readNavigationScope: () => ({projectId, scopeKey: lowcodeApi.readRequestScope().token}),
          async loadScenario(command) {
            expect(command.dataset?.text).toBe(manifest.dataset?.find(item => item.scenarioId === command.scenarioId)?.text)
            const data = DataSet.fromJson({scenarioId:command.scenarioId, tables:{}})
            assembled.push(data)
            tenants.push(lowcodeApi.readRequestScope().headers['tenant-id'] ?? '')
            if (command.scenarioId === 'COMPANION') {start(); await gate}
            return data
          }})
        try {
          await dynamic.registerRoutes()
          await router.push(`/apps/${projectId}${navigation.items.find(node => node.id === 'NODE')?.path}`)
          const runtime = dynamic.getPageRuntime(router.currentRoute.value)
          if (!runtime) throw Error('缺少配置页调用')
          const loading = runtime.load(), settled = Promise.allSettled([loading])
          await Promise.race([started, loading.then(() => {throw Error('应等待原共享场景装配')})])
          expect(runtime.isLoaded).toBe(false)
          if (change === 'grant withdrawn') grant.mockResolvedValue({items:[], contexts:[]})
          if (switchTenant) {
            const session = lowcodeApi.session.get()
            if (!session) throw Error('缺少企业 A 会话')
            lowcodeApi.session.save({...session,
              identity: {...session.identity, enterpriseId: change === 'tenant switched version' ? null : 'B', enterpriseShortName: 'tenant-b'},
              enterprise: {...session.enterprise, id: 'B', shortName: 'tenant-b', name: 'B', code: 'B', shortCode: 'B'}})
            expect(dynamic.getPageRuntime(router.currentRoute.value)).toBeUndefined()
          }
          if (change === 'new publication') records.mockResolvedValue([{...original, source:{VersionId:'r=2;s=2;t=2;m=2'}}])
          if (change === 'title edited') records.mockResolvedValue([{...original, navigation:{...original.navigation, title:'新标题'}}])
          release()
          const [result] = await settled
          if (switchTenant) {
            expect(result?.status).toBe('rejected')
            expect(runtime.isLoaded).toBe(false)
            expect(assembled.map(data => data.destroyed)).toEqual([true, true])
            const next = change === 'tenant switched version'
            const ref = next ? 'r=2;s=2;t=2;m=2' : 'r=1;s=1;t=1;m=1'
            if (next) {
              manifest = await publication(2)
              records.mockResolvedValue([{...original, source:{VersionId:ref}}])
              download.mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
            }
            const selection = runtimeSpace.readLowcodeExecutionProject()
            dynamic.assertPageRuntimesClean()
            dynamic.resetSystemPageInstances()
            dynamic.disposePageRuntimes()
            await dynamic.refreshRoutes(selection)
            await router.replace({path: router.currentRoute.value.path, query: router.currentRoute.value.query, force: true})
            const reopened = dynamic.getPageRuntime(router.currentRoute.value)
            if (!reopened) throw Error('缺少企业 B 页面实例')
            expect(reopened).not.toBe(runtime)
            await reopened.load()
            expect(reopened.source.publicationRef).toBe(ref)
            expect(download).toHaveBeenLastCalledWith(expect.objectContaining({fileName:next ? '2__publication-manifest.json' : '1__publication-manifest.json'}))
            expect(tenants).toEqual(['tenant', 'tenant', 'tenant-b', 'tenant-b'])
            expect(reopened.getDataSet('SCENE')).toBe(assembled[2])
            expect(reopened.getDataSet('COMPANION')).toBe(assembled[3])
            expect(download).toHaveBeenCalledTimes(2)
            expect(readFiles).toHaveBeenCalledTimes(2)
            return
          }
          if (change === 'title edited') {
            expect(result?.status).toBe('fulfilled')
            expect(runtime.isLoaded).toBe(true)
            expect(scenes.map(id => runtime.getDataSet(id)?.scenarioId)).toEqual(scenes)
          } else {
            expect(result).toMatchObject({status:'rejected', reason:expect.objectContaining({message:expect.stringContaining(
              change === 'grant withdrawn' ? '失去授权' : '指针')})})
            expect(runtime.isLoaded).toBe(false)
            expect(runtime.getDataSet('SCENE')).toBeUndefined()
            expect(assembled.map(data => data.destroyed)).toEqual([true,true])
          }
          expect(download).toHaveBeenCalledOnce()
          expect(readFiles).toHaveBeenCalledOnce()
          expect(grant).toHaveBeenCalledTimes(3)
          expect(records).toHaveBeenCalledTimes(3)
        } finally {release(); dynamic.disposePageRuntimes()}
      })

    it('downgrades a readable manifest to IDENTITY_CONFLICT when a file proof was altered', async () => {
      saveExecutionScope('APP-PROOF')
      const manifest = await createPageToolPublicationManifest({
        pageId: 'TOOL',
        files: [
          {fileName: 'rule.json', version: 2, text: '[]'},
          {fileName: 'script.js', version: 3, text: ''},
          {fileName: 'style.css', version: 4, text: ''},
        ],
        pagedata: [{
          scenarioId: 'SCENE', version: 5, sourceRevision: 'proof',
          text: JSON.stringify({scenarioId: 'SCENE', tables: {}}),
        }],
      })
      vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([
        blueprintRecord('APP-PROOF', 'TOOL', 'rule=2;script=3;style=4;manifest=6'),
      ])
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
        items: [authorizedNode], contexts: [],
      })
      vi.spyOn(lowcodeApi.design, 'readFileBytes')
        .mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      await expect(resolveLowcodePageNavigationReceipt({
        projectId: 'APP-PROOF', nodeId: 'NODE', pageId: 'TOOL',
        mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
      }, async commands => commands.map(command => command.fileName === 'rule.json' ? 'tampered' : '')))
        .resolves.toMatchObject({state: 'IDENTITY_CONFLICT'})
    })
  })

  it('fails closed when the manifest conflicts with the three-file pointer', async () => {
    saveExecutionScope('APP-CONFLICT')
    const manifest = await createPageToolPublicationManifest({
      pageId: 'TOOL',
      files: [
        {fileName: 'rule.json', version: 2, text: '[]'},
        {fileName: 'script.js', version: 3, text: ''},
        {fileName: 'style.css', version: 4, text: ''},
      ],
      pagedata: [{scenarioId: 'SCENE', version: 5, sourceRevision: 'source-proof',
        text: JSON.stringify({scenarioId: 'SCENE', tables: {}})}],
    })
    vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([
      blueprintRecord('APP-CONFLICT', 'TOOL', 'rule=9;script=3;style=4;manifest=6'),
    ])
    vi.spyOn(lowcodeApi.design, 'readFileBytes')
      .mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))

    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
      items: [authorizedNode], contexts: [],
    })
    const readSnapshots = vi.fn<() => Promise<string[]>>()
    await expect(resolveLowcodePageNavigationReceipt({
      projectId: 'APP-CONFLICT', nodeId: 'NODE', pageId: 'TOOL',
      mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
    }, readSnapshots)).resolves.toMatchObject({state: 'IDENTITY_CONFLICT', reason: '发布清单文件版本与蓝图指针冲突'})
    expect(readSnapshots).not.toHaveBeenCalled()
  })

  it('reports a missing manifest snapshot instead of falling back to working files', async () => {
    saveExecutionScope('APP-MISSING')
    vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([
      blueprintRecord('APP-MISSING', 'TOOL', 'rule=2;script=3;style=4;manifest=6'),
    ])
    const readBytes = vi.spyOn(lowcodeApi.design, 'readFileBytes').mockRejectedValue(new LowcodeApiError(404, 'missing'))

    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
      items: [authorizedNode], contexts: [],
    })
    const readSnapshots = vi.fn<() => Promise<string[]>>()
    await expect(resolveLowcodePageNavigationReceipt({
      projectId: 'APP-MISSING', nodeId: 'NODE', pageId: 'TOOL',
      mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
    }, readSnapshots)).resolves.toMatchObject({state: 'MANIFEST_MISSING', reason: '发布清单文件不存在'})
    expect(readBytes).toHaveBeenCalledExactlyOnceWith({
      appType: 'designfile', customPath: 'APP-MISSING/TOOL', fileName: '6__publication-manifest.json',
    })
    expect(readSnapshots).not.toHaveBeenCalled()
  })

  it('rejects legacy three-file VersionId without a manifest', async () => {
    saveExecutionScope('APP-LEGACY')
    vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([
      blueprintRecord('APP-LEGACY', 'TOOL', '8'),
    ])
    const readBytes = vi.spyOn(lowcodeApi.design, 'readFileBytes')

    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
      items: [authorizedNode], contexts: [],
    })
    const readSnapshots = vi.fn<() => Promise<string[]>>()
    await expect(resolveLowcodePageNavigationReceipt({
      projectId: 'APP-LEGACY', nodeId: 'NODE', pageId: 'TOOL',
      mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
    }, readSnapshots)).resolves.toMatchObject({state: 'MANIFEST_MISSING', unavailableForLanding: true})
    expect(readSnapshots).not.toHaveBeenCalled()
    expect(readBytes).not.toHaveBeenCalled()
  })
})

it.each(['r=1;rule=2', 'm=9007199254740992', 'r=1;s=1;t=1;m=', 7, false])(
  'reports damaged publication pointer %j without landing fallback or file reads', async VersionId => {
    const projectId = 'APP-DAMAGED'
    saveExecutionScope(projectId)
    const record = blueprintRecord(projectId, 'TOOL', '')
    vi.spyOn(lowcodeBlueprintRecords, 'readRecords').mockResolvedValue([{...record, source: {VersionId}}])
    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({items: [authorizedNode], contexts: []})
    const read = vi.spyOn(lowcodeApi.design, 'readFileBytes')
    const snapshots = vi.fn<() => Promise<string[]>>()
    const result = await resolveLowcodePageNavigationReceipt({
      projectId, nodeId: 'NODE', pageId: 'TOOL', mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
    }, snapshots)
    expect(result.state).toBe('IDENTITY_CONFLICT')
    expect(result.unavailableForLanding).toBeUndefined()
    expect(result.publication).toBeUndefined()
    expect(read).not.toHaveBeenCalled()
    expect(snapshots).not.toHaveBeenCalled()
  },
)

describe('a new production navigation receipt reads original snapshot bytes again',()=>{
  it.each(['same-session-denied','same-person-new-session','exact-snapshot-missing','still-authorized'] as const)('uses the current file result for %s',async variant=>{
    const applicationId=`APP-REOPEN-${variant}`
    saveExecutionScope(applicationId)
    const files=[
      {fileName:'rule.json',version:2,text:'[]'},
      {fileName:'script.js',version:3,text:''},
      {fileName:'style.css',version:4,text:'.probe {}'},
    ] as const
    const manifest=await createPageToolPublicationManifest({pageId:'TOOL',files,pagedata:[{
      scenarioId:'SCENE',version:5,sourceRevision:'proof',text:JSON.stringify({scenarioId:'SCENE',tables:{}}),
    }]})
    const versionId='rule=2;script=3;style=4;manifest=6'
    vi.spyOn(lowcodeBlueprintRecords,'readRecords').mockResolvedValue([blueprintRecord(applicationId,'TOOL',versionId)])
    vi.spyOn(lowcodeNavigationAuthorization,'readNavigationAuthorization').mockResolvedValue({items:[authorizedNode],contexts:[]})
    const owners:DataSet[]=[]
    vi.spyOn(runtimeSpace,'loadLowcodeRuntimeScenario').mockImplementation(async command=>{
      expect(command.projectId).toBe(applicationId)
      const owner=DataSet.fromJson({scenarioId:command.scenarioId,tables:{ProjectToolFile:blueprintFileConfig.tables.ProjectToolFile}})
      owners.push(owner)
      return owner
    })
    const encoder=new TextEncoder()
    const storage=new Map<string,string>(files.map(item=>[`${item.version}__${item.fileName}`,item.text]))
    const manifestName='6__publication-manifest.json'
    let denied:string|null=null,absent:string|null=null
    const rawRead=vi.spyOn(lowcodeApi.design,'readFileBytes').mockImplementation(async locator=>{
      expect(locator).toMatchObject({appType:'designfile',customPath:`${applicationId}/TOOL`})
      if(locator.fileName===denied)throw new LowcodeApiError(403,'denied')
      if(locator.fileName===absent)throw new LowcodeApiError(404,'missing')
      if(locator.fileName===manifestName)return encoder.encode(JSON.stringify(manifest))
      const file=storage.get(locator.fileName)
      if(file===undefined)throw new Error('unexpected file name')
      return encoder.encode(file)
    })
    const command={projectId:applicationId,nodeId:'NODE',pageId:'TOOL',mainScenarioId:'SCENE',scenarioIds:['SCENE']}
    const first = await resolveLowcodePageNavigationReceipt(command)
    expect(first.state).toBe('READY')
    expect(first.files?.[2] && Reflect.set(first.files[2], 'text', 'later')).toBe(false)
    expect(owners).toHaveLength(1)
    expect(owners[0]?.destroyed).toBe(true)
    expect(rawRead).toHaveBeenCalledTimes(4)
    if(variant==='same-person-new-session'){
      const session=lowcodeApi.session.get()
      if(!session)throw new Error('fixture session missing')
      lowcodeApi.session.clear()
      lowcodeApi.session.save({...session,accessToken:'a-different-fixture-session'})
      denied=manifestName
    }else if(variant==='same-session-denied')denied='4__style.css'
    else if(variant==='exact-snapshot-missing')absent='4__style.css'
    const next=await resolveLowcodePageNavigationReceipt(command)
    expect(next.state).toBe(variant==='still-authorized'?'READY':'MANIFEST_MISSING')
    expect(next.files).not.toBe(first.files)
    expect(next.files?.[2]?.text).toBe(variant === 'still-authorized' ? '.probe {}' : undefined)
    expect(rawRead).toHaveBeenCalledTimes(variant==='same-person-new-session'?5:8)
    expect(owners).toHaveLength(variant==='same-person-new-session'?1:2)
    expect(owners.every(owner=>owner.destroyed)).toBe(true)
  })
})

import {isRecord} from '@spark-appworks/spark-utils'
import {executeActionDescriptor} from '../../../../packages/spark-component/src/page/actions/action-executor'
import {syncReactiveRow} from '../../../../packages/spark-component/src/components/containers/support/scope/row-mirror-sync'

it.each(['B', 'A again', 'read-only A'])('checks tenant assignment boundaries for %s with the same application and row', async phase => {
  const projectId = 'WORK', scenarioId = 'TICKETS'
  saveExecutionScope(projectId, 'A')
  const model = {rowid: 'MODEL', Name: 'Tickets', MetaName: 'tickets_physical', DbId: 'DB', Type: '数据库表', PrimaryKeyFields: 'id'}
  const fields = ['id', 'assignee'].map(name => ({rowid: `FIELD-${name}`, dataModelId: 'MODEL', type: 'dataModel',
    Name: name, FieldType: 'varchar', IsOutput: 1, IsPKey: name === 'id' ? 1 : 0}))
  const text = buildRuntimeDataSetPlanText({scenarioId, space: {rowid: scenarioId, Name: 'Tickets'},
    models: [model], fields, relations: [], scenarioConfig: {scenarioId, tables: {Tickets: {
      modelBinding: {modelId: 'MODEL', modelName: 'Tickets'}, views: {default: {commitMode: 'staged'}},
    }}}})
  vi.spyOn(lowcodeApi.dataSpace.design, 'readSpaceDefinition').mockResolvedValue({dataSpaceId: scenarioId, name: 'Tickets'})
  vi.spyOn(lowcodeApi.dataSpace.design, 'readModelBatch').mockResolvedValue([DataSpaceDesignApi.projectModel(model, fields, {kind:'source',name:'id'})])
  const request = vi.spyOn(lowcodeHttp, 'request').mockRejectedValue(new Error('Unexpected dispatch'))
  const response = (Result: unknown) => ({status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result}})
  const instances: DataSet[] = []
  const assignments = new Map([['A', 'A'], ['B', 'B']])
  const open = async (tenant: string, writable: boolean) => {
    const assignee = assignments.get(tenant)
    const ds = await runtimeSpace.assembleLowcodeRuntimeDataSetPlan({projectId, scenarioId, text, assertCurrent: () => undefined})
    instances.push(ds)
    const view = ds.getView('Tickets')!
    request.mockResolvedValueOnce(response({primaryKeyField: 'id', data: {Count: 1, Items: [{
      id: 'K', assignee, lingma_sys_key: `ROW-${tenant}`, lingma_sys_params: {r: ['id', 'assignee'], e: writable ? ['assignee'] : []},
    }]}}))
    await view.loadFromServer({filter: {field: 'id', operator: 'eq', value: 'K'}})
    expect(request.mock.calls.at(-1)?.[0]).toMatchObject({
      headers: {'tenant-id': `tenant-${tenant}`, 'visit-tenant-id': `tenant-${tenant}`, 'X-AppId': projectId, 'x-FormKey': scenarioId},
      data: {Table: [{Name: 'Tickets', Filter: {Field: 'id', Operator: 'equal', ValueFun: {Value: 'K'}}}]},
    })
    expect(view.rows[0]).toMatchObject({id: 'K', assignee})
    return view
  }
  try {
    const old = await open('A', phase !== 'read-only A')
    const dispatch = async (current: typeof old, source = current) => {
      const row = {}, control = {cancel:false}
      syncReactiveRow(row,{id:'K'}, {sourceRow:source.rows[0]!})
      await executeActionDescriptor({action:'patch',target:'scope',dataViewKey:'TICKETS@Tickets@default' as DataViewKey,
        field:'assignee',value:'Assigned',silent:true}, {
        getDataSet:id=>id===scenarioId ? current.dataSet ?? null : null,getRouter:()=>null,getPageService:()=>null,
        resolveView:key=>key==='TICKETS@Tickets@default'?current:null,
      },{scope:{row},control})
      return control.cancel
    }
    if (phase === 'read-only A') {
      expect(await dispatch(old)).toBe(true)
      expect(old.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(old.fieldAccess(old.rows[0]!, 'assignee').write).toBe('denied')
      // Simulate a caller bypassing the disabled field and directly submitting a staged change.
      await old.editRowById('K', {assignee: 'Forbidden'})
      await expect(old.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_FIELD_DENIED: Tickets@default.assignee')
      expect(request).toHaveBeenCalledOnce()
    } else expect(await old.editRowById('K', {assignee: 'Stale'})).toBe(true)
    saveExecutionScope(projectId, 'B', 'A')
    const current = await open('B', true)
    const rejectOld = async () => {
      const count = request.mock.calls.length
      await expect(old.saveChanges()).rejects.toThrow('SPARK_QUERY_CONTEXT_STALE')
      expect(request).toHaveBeenCalledTimes(count)
    }
    if (phase === 'B') await rejectOld()
    const edit = vi.spyOn(current,'editRowById')
    expect(await dispatch(current,old)).toBe(true)
    expect(edit).not.toHaveBeenCalled()
    expect(current.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(request).toHaveBeenCalledTimes(2)
    expect(await dispatch(current)).toBe(false)
    expect(edit).toHaveBeenCalledTimes(1)
    request.mockResolvedValueOnce(response({maplistedit: [{tickets_physical: [{id: 'K', assignee: 'Assigned'}]}]}))
    await expect(current.saveChanges()).resolves.toMatchObject({success: true, data: {savedCount: 1}})
    expect(current.rows[0]).toMatchObject({id: 'K', assignee: 'Assigned'})
    expect(request.mock.calls[2]?.[0]).toMatchObject({headers: {'tenant-id': 'tenant-B', 'visit-tenant-id': 'tenant-B', 'X-AppId': projectId, 'x-FormKey': scenarioId}})
    expect(request.mock.calls[2]?.[0].data).toEqual([{TableName: 'Tickets', CrudModel: {
      Added: [], Deleted: [], Changed: [{id: 'K', assignee: 'Assigned', lingma_sys_key: 'ROW-B'}],
    }}])
    const sent = request.mock.calls[2]![0]
    const data: unknown = sent.data
    const table: unknown = Array.isArray(data) ? data[0] : undefined
    const crud = isRecord(table) ? table['CrudModel'] : undefined
    const change: unknown = isRecord(crud) && Array.isArray(crud['Changed']) ? crud['Changed'][0] : undefined
    if (sent.headers?.['tenant-id'] !== 'tenant-B' || !isRecord(change) || change['id'] !== 'K'
      || typeof change['assignee'] !== 'string') throw Error('缺少 B 的工单分派')
    assignments.set('B', change['assignee'])
    const readback = await open('B', true)
    expect(readback).not.toBe(current)
    expect(readback.rows[0]).toMatchObject({id: 'K', assignee: 'Assigned'})
    const session = lowcodeApi.session.get()!
    lowcodeApi.session.save({...session,identity:{...session.identity,userId:change['assignee']}})
    await expect(readback.loadFromServer()).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    expect(request).toHaveBeenCalledTimes(4)
    const reopened = await open('B', false)
    expect(reopened).not.toBe(readback)
    expect(reopened).not.toBe(current)
    expect(reopened.fieldAccess(reopened.rows[0]!, 'assignee').write).toBe('denied')
    expect(reopened.rows[0]).toMatchObject({id: 'K', assignee: 'Assigned'})
    saveExecutionScope(projectId, 'A')
    if (phase === 'A again') await rejectOld()
    const original = await open('A', phase !== 'read-only A')
    expect(original).not.toBe(old)
    expect(original.rows[0]).toMatchObject({id: 'K', assignee: 'A'})
    expect(request).toHaveBeenCalledTimes(6)
  } finally {instances.forEach(ds => ds.destroy())}
})

it.each(['old instance','switched back','other database','other model'])(
  'rejects stale work order sources before a tenant query: %s', async mode => {
    const projectId = 'WORK', scenarioId = 'TICKETS'
    saveExecutionScope(projectId,'A')
    const model = {rowid:'MODEL',Name:'Tickets',MetaName:'tickets',DbId:'DB',Type:'数据库表',PrimaryKeyFields:'id'}
    const fields = [{rowid:'FIELD',dataModelId:'MODEL',type:'dataModel',Name:'id',FieldType:'varchar',IsOutput:1,IsPKey:1}]
    const text = buildRuntimeDataSetPlanText({scenarioId,space:{rowid:scenarioId,Name:'Tickets'},
      models:[model],fields,relations:[],scenarioConfig:{scenarioId,tables:{Tickets:{
        modelBinding:{modelId:'MODEL',modelName:'Tickets'},views:{default:{}},
      }}}})
    const source = {projectId,scenarioId,text,assertCurrent:()=>undefined}
    vi.spyOn(lowcodeApi.dataSpace.design,'readSpaceDefinition').mockResolvedValue({dataSpaceId:scenarioId,name:'Tickets'})
    const descriptors = vi.spyOn(lowcodeApi.dataSpace.design,'readModelBatch')
      .mockResolvedValue([DataSpaceDesignApi.projectModel(model,fields,{kind:'source',name:'id'})])
    const request = vi.spyOn(lowcodeHttp,'request').mockRejectedValue(Error('unexpected business query'))
    const capture = vi.fn<(hash:string)=>void>()
    const old = await runtimeSpace.assembleLowcodeRuntimeDataSetPlan({...source,modelBinding:{version:2,capture}})
    try {
      saveExecutionScope(projectId,'B','A')
      if (mode === 'switched back') saveExecutionScope(projectId,'A')
      if (mode.startsWith('other')) {
        const other = mode === 'other database' ? {...model,DbId:'SECOND'} : {...model,rowid:'SECOND'}
        descriptors.mockResolvedValue([DataSpaceDesignApi.projectModel(other,fields.map(field=>({...field,dataModelId:other.rowid})),{kind:'source',name:'id'})])
        await expect(runtimeSpace.assembleLowcodeRuntimeDataSetPlan({...source,
          modelBinding:{version:2,expectedSha256:capture.mock.calls[0]![0]}}).then(ds=>ds.destroy()))
          .rejects.toThrow('PAGE_PUBLICATION_MODEL_BINDING')
      } else {
        await expect(old.getView('Tickets')!.loadFromServer({filter:{field:'id',operator:'eq',value:'K'}}))
          .rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
      }
      expect(request).not.toHaveBeenCalled()

      // 只有当前会话新装配的视图才能发起业务查询。绑定摘要本身不提供企业授权。
      if (mode.startsWith('other')) return
      const fresh = await runtimeSpace.assembleLowcodeRuntimeDataSetPlan({...source,
        modelBinding:{version:2,expectedSha256:capture.mock.calls[0]![0]}})
      try {
        const tenant = mode === 'switched back' ? 'tenant-A' : 'tenant-B'
        request.mockResolvedValueOnce({status:200,statusText:'OK',headers:{},data:{Code:200,Result:{
          primaryKeyField:'id',data:{Count:1,Items:[{id:'K',lingma_sys_key:'CURRENT',lingma_sys_params:{r:['id']}}]},
        }}})
        const view = fresh.getView('Tickets')!
        await view.loadFromServer({filter:{field:'id',operator:'eq',value:'K'}})
        expect(request).toHaveBeenCalledOnce()
        expect(request.mock.calls[0]?.[0]).toMatchObject({
          headers:{'tenant-id':tenant,'visit-tenant-id':tenant,'X-AppId':projectId,'x-FormKey':scenarioId},
          data:{Table:[{Name:'Tickets',Filter:{Field:'id',Operator:'equal',ValueFun:{Value:'K'}}}]},
        })
        expect(view.rows.map(row=>row['id'])).toEqual(['K'])
        expect(view.rows[0]).not.toHaveProperty('lingma_sys_key')
        expect(old.getView('Tickets')!.rows).toHaveLength(0)
      } finally {fresh.destroy()}
    } finally {old.destroy()}
  })

it.each(['cfg:PROJECT-1/TOOL','cfg:TOOL?scenarioId=OTHER','cfg:TOOL?','additionalScenarioIds=SCENE','scenarioInputs=bad',
  `scenarioInputs=${encodeURIComponent('{"SCENE":{"offset":0,"offset":2}}')}`,
  `scenarioInputs=${encodeURIComponent('{"SCENE":{},"\\u0053CENE":{"includeClosed":true}}')}`,'scenarioInputs=%7B%7D&scenarioInputs=%7B%7D',
  'additionalScenarioIds=EXTRA&additionalScenarioIds=EXTRA'])('isolates a broken shared-page declaration %s',async query=>{
  const projectId = 'APP-DISPATCH'
  saveExecutionScope(projectId)
  const original = blueprintRecord(projectId,'TOOL','r=1;s=1;t=1;m=1')
  const target = query.startsWith('cfg:') ? query : `cfg:TOOL?${query}`
  const broken = {...original,navigation:{...original.navigation!,target}}
  const noMain = query.startsWith('additionalScenarioIds=EXTRA')
  if (noMain) Reflect.deleteProperty(broken,'dataSpace')
  const inputs = JSON.stringify({SCENE:{offset:0,includeClosed:false}})
  const validTarget = `cfg:TOOL?scenarioInputs=${encodeURIComponent(inputs)}`
  const valid = {...original,nodeId:'QUERY',navigation:{...original.navigation!,target:validTarget}}
  const records = [broken,valid]
  const authorization = {items:[{...authorizedNode,target,formKey:noMain ? null : 'SCENE'},
    {...authorizedNode,id:'QUERY',target:validTarget}],contexts:[]}
  vi.spyOn(lowcodeBlueprintRecords,'readRecords').mockResolvedValue(records)
  vi.spyOn(lowcodeNavigationAuthorization,'readNavigationAuthorization').mockResolvedValue(authorization)
  const read = vi.spyOn(lowcodeApi.design,'readFileBytes')
  const snapshots = vi.fn<() => Promise<string[]>>()
  const navigation = assembleLowcodeRuntimeNavigation({projectId,applicationName:projectId,navigationRootId:'ROOT',records,authorization})
  expect(navigation.items.some(item=>item.id==='NODE')).toBe(false)
  const path = navigation.items.find(item=>item.id==='QUERY')?.path
  expect(path).toBe(navigation.homePath)
  const router = createRouter({history:createMemoryHistory(),routes:[]})
  const dynamic = createDynamicRouter({router,pageComponent:defineComponent({}),applicationPathPrefix:'/apps/:projectId',
    loadNavigation:async()=>navigation})
  try {
    await dynamic.registerRoutes()
    expect(router.resolve(`/apps/${projectId}${path}`).matched).toHaveLength(1)
    expect(router.resolve(`/apps/${projectId}/__page/NODE?scenarioId=SCENE`).matched).toHaveLength(0)
  } finally {dynamic.disposePageRuntimes()}
  expect(new URLSearchParams(path?.split('?')[1]).get('scenarioInputs')).toBe(inputs)
  const result = await resolveLowcodePageNavigationReceipt({
    projectId,nodeId:'NODE',pageId:'TOOL',...(noMain ? {scenarioIds:['EXTRA']} : {mainScenarioId:'SCENE',scenarioIds:['SCENE']}),
  },snapshots)
  expect(result.state).toBe('IDENTITY_CONFLICT')
  expect(result.reason).toContain(query.startsWith('cfg:') ? '工具身份' : '场景声明无效')
  expect(result.files).toBeUndefined()
  expect(read).not.toHaveBeenCalled()
  expect(snapshots).not.toHaveBeenCalled()
})

it.each(['module','service','embedded','unknown'] as const)('retires a configuration call when its original node becomes %s', async kind => {
  const projectId = 'ORDER-APP'
  saveExecutionScope(projectId)
  const page = blueprintRecord(projectId,'TOOL','r=1;s=1;t=1;m=1')
  const records = vi.spyOn(lowcodeBlueprintRecords,'readRecords').mockResolvedValue([page])
  const authorization = {items:[authorizedNode],contexts:[]}
  vi.spyOn(lowcodeNavigationAuthorization,'readNavigationAuthorization').mockResolvedValue(authorization)
  const files = [{fileName:'rule.json',version:1,text:'[]'},{fileName:'script.js',version:1,text:''},
    {fileName:'style.css',version:1,text:''}] as const
  const manifest = await createPageToolPublicationManifest({pageId:'TOOL',files,pagedata:[{
    scenarioId:'SCENE',version:1,sourceRevision:'original',text:JSON.stringify({scenarioId:'SCENE',tables:{}}),
  }]})
  const read = vi.spyOn(lowcodeApi.design,'readFileBytes').mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
  const snapshots = vi.fn(async()=>files.map(file=>file.text))
  const command = {projectId,nodeId:'NODE',pageId:'TOOL',mainScenarioId:'SCENE',scenarioIds:['SCENE']}
  const original = await resolveLowcodePageNavigationReceipt(command,snapshots)
  expect(original.state).toBe('READY')
  const changed = {...page,kind}
  records.mockResolvedValue([changed])
  const navigation = assembleLowcodeRuntimeNavigation({projectId,applicationName:'工单',navigationRootId:'ROOT',
    records:[changed],authorization})
  expect(navigation.items.some(item=>item.id==='NODE')).toBe(false)
  await expect(original.recheck?.()).resolves.toMatchObject({state:'IDENTITY_CONFLICT'})
  const current = await resolveLowcodePageNavigationReceipt(command,snapshots)
  expect(current.state).toBe('IDENTITY_CONFLICT')
  expect(current.files).toBeUndefined()
  expect(read).toHaveBeenCalledOnce()
  expect(snapshots).toHaveBeenCalledOnce()
})

it.each(['module','service','embedded','unknown'] as const)('withdraws the registered Vue page and working Plan for a %s node',async kind=>{
  const {verifyLowcodeNativeApplicationPlan} = await import('@/platform-adapters/application-access/blueprint-navigation-authorization')
  const projectId = 'D99A1DCE9894698799101EFD70F8FC76'
  const nodeId = 'B9EB9A416B3AFC711E3787399368D247'
  const routePath = '/features/integration/mp-open/ui/application-page'
  const target = `vue:${routePath}`
  saveExecutionScope(projectId)
  const original = blueprintRecord(projectId,'TOOL','')
  const leaf = {...original,nodeId,navigation:{...original.navigation!,target},dataSpace:{scenarioId:nodeId,models:[]}}
  const authorization = {items:[{id:nodeId,target,targetKind:'vue' as const,formKey:nodeId,children:[]}],contexts:[]}
  const grants = vi.spyOn(lowcodeNavigationAuthorization,'readNavigationAuthorization').mockResolvedValue(authorization)
  const readBlueprintNode = vi.fn<() => Promise<ProjectBlueprintRecord>>().mockResolvedValue(leaf)
  const command = {projectId,nodeId,scenarioId:nodeId,routePath,assertCurrent:()=>{},readBlueprintNode}
  const menu = (record:ProjectBlueprintRecord) => assembleLowcodeRuntimeNavigation({
    projectId,applicationName:'审批',navigationRootId:'ROOT',records:[record],authorization,
  }).items.find(item=>item.id===nodeId)
  expect(menu(leaf)?.path).toBe(routePath)
  await expect(verifyLowcodeNativeApplicationPlan(command)).resolves.toBeUndefined()
  const changed = {...leaf,kind}
  readBlueprintNode.mockResolvedValueOnce(changed)
  await expect(verifyLowcodeNativeApplicationPlan(command)).rejects.toThrow('原生入口与正式应用蓝图不一致')
  expect(grants).toHaveBeenCalledOnce()
  expect(menu(changed)).toBeUndefined()
  await expect(verifyLowcodeNativeApplicationPlan(command)).resolves.toBeUndefined()
  expect(grants).toHaveBeenCalledTimes(2)
})

import {registerWorkOrderCases} from './work-order-registration'
registerWorkOrderCases((app, tenant) => saveExecutionScope(app, tenant, 'A'), blueprintRecord)
