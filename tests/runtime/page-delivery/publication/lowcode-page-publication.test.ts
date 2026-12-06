import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {defineComponent} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {createDynamicRouter} from '@spark-appworks/spark-app'
import {buildRuntimeDataSetPlanText, DataSet, parseRuntimeDataSetPlanFile} from '@spark-appworks/spark-data'
import * as runtimeSpace from '@/platform-adapters/data-space/lowcode-data-space-runtime'
import * as repositoryScenarios from '@/platform-adapters/resources/repository/scenarios/resource'
import {verifyLowcodeNativeApplicationPlan} from '@/platform-adapters/application-access/blueprint-navigation-authorization'
import blueprintFileConfig from '../../../../config/pages/application/project-blueprint/pagedata.json'
import { DataSpaceDesignApi, LowcodeApiError } from '@/platform-adapters/api'
import {PageRuntime, PageTool, type ProjectBlueprintRecord} from '@spark-appworks/spark-project-model'
import { lowcodeApi, lowcodeHttp } from '@/platform-adapters/lowcode-http'
import { resolveLowcodePageNavigationReceipt, type readLowcodePageFiles } from '@/platform-adapters/page-delivery/runtime-read'
import { assembleLowcodeRuntimeNavigation } from '@/platform-adapters/application-access/lowcode-navigation'
import {lowcodeNavigationAuthorization} from '@/platform-adapters/resources/shared/navigation-authorization-resource'
import {createPageToolDatasetPublicationManifest, createPageToolPublicationManifest, parsePageToolPublicationManifest} from '@/platform-adapters/page-delivery/page-tool-publication'

function saveExecutionScope(applicationId: string): void {
  lowcodeApi.session.save({
    accessToken: 'access', refreshToken: 'refresh',
    accessExpiresAt: Date.now() + 60_000, refreshExpiresAt: Date.now() + 120_000,
    identity: {userId: 'USER', account: 'fixture', displayName: 'Fixture', enterpriseId: 'TENANT',
      enterpriseShortName: 'tenant', role: null, raw: {}},
    enterprise: {id: 'TENANT', name: 'Tenant', code: 'TENANT', shortName: 'tenant',
      shortCode: 'tenant', raw: {}},
  })
  lowcodeApi.application.save({
    application: {id: applicationId, code: applicationId, name: applicationId, description: '',
      enterpriseId: 'TENANT', enterpriseShortName: 'tenant', isDefault: false},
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
    fields: ['rowid', 'SysId', 'conid', 'NavigationUrl', 'IsShowAtNav', 'status', 'VersionId', 'prowid', 'conType', 'FunName', 'name']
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

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  lowcodeApi.application.clear()
  lowcodeApi.session.clear()
})

describe('lowcode page publication resolver', () => {
  beforeEach(() => {
    const load = runtimeSpace.loadLowcodeRuntimeScenario
    vi.spyOn(runtimeSpace, 'loadLowcodeRuntimeScenario').mockImplementation(async command => {
      if (command.scenarioId !== blueprintFileConfig.scenarioId) return load(command)
      return DataSet.fromJson({scenarioId:command.scenarioId,tables:{ProjectToolFile:blueprintFileConfig.tables.ProjectToolFile}})
    })
  })

  it('cold opens the released Dataset after the working Plan changes or is removed', async () => {
    const projectId = 'APP', scenarioId = 'SCENE'
    saveExecutionScope(projectId)
    const model = {rowid: 'MODEL', Name: 'Orders', MetaName: 'orders_physical', DbId: 'DB', Type: '数据库表', PrimaryKeyFields: 'id'}
    const fields = [{rowid: 'FIELD', dataModelId: 'MODEL', type: 'dataModel', Name: 'id', FieldType: 'varchar', IsOutput: 1, IsPKey: 1}]
    const buildPlan = (pageSize: number) => buildRuntimeDataSetPlanText({scenarioId, space: {rowid: scenarioId, Name: 'Orders', Type: '数据源'},
      models: [model], fields, relations: [], scenarioConfig: {scenarioId, tables: {Orders: {
        modelBinding: {modelId: 'MODEL', modelName: 'Orders'}, views: {default: {pageSize}},
      }}}})
    const original = buildPlan(5)
    const working = vi.spyOn(lowcodeApi.design, 'readTextFile').mockResolvedValue(original)
    const space = vi.spyOn(lowcodeApi.dataSpace.design, 'readSpaceDefinition').mockResolvedValue({dataSpaceId: scenarioId, name: 'Orders'})
    vi.spyOn(lowcodeApi.dataSpace.design, 'readModelBatch').mockResolvedValue([DataSpaceDesignApi.projectModel(model, fields, 'id')])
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
    async function coldOpen(manifest: typeof released) {
      const parsed = await parsePageToolPublicationManifest(JSON.stringify(manifest))
      const dataset = parsed.dataset?.[0]
      if (!dataset) throw Error('Missing released Dataset proof')
      const result = await runtimeSpace.loadLowcodeRuntimeScenario({projectId, scenarioId, dataset,
        source: {mode: 'published', sourceRevision: parsed.sourceRevision, publicationRef: 'r=1;s=1;t=1;m=1', scenarioIds: [scenarioId]}})
      try {return result.getView('Orders')?.pageSize} finally {result.destroy()}
    }
    await expect(coldOpen(legacy)).resolves.toBe(5)
    working.mockResolvedValue(buildPlan(30))
    await expect(coldOpen(legacy)).rejects.toThrow('PAGE_PUBLICATION_DATASET_PROOF_CONFLICT')
    working.mockClear()
    await expect(coldOpen(released)).resolves.toBe(5)
    working.mockRejectedValue(new LowcodeApiError(404, 'working Plan removed'))
    await expect(coldOpen(released)).resolves.toBe(5)
    space.mockRejectedValueOnce(new LowcodeApiError(403, 'current user denied'))
    await expect(coldOpen(released)).rejects.toThrow('current user denied')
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
      .mockResolvedValue([DataSpaceDesignApi.projectModel(originalScope, fieldRows, 'id')])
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
    models.mockResolvedValue([DataSpaceDesignApi.projectModel(nextScope, [...nextFields].reverse(), 'id')])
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
    it.each([3])('loads publication schema %s only after restoring its original scenario roles', async schema => {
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
      const records = vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode')
      const authorize = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization')
      const loads: string[] = []
      async function open(main: string, companion: string, input?: string) {
        saveExecutionScope(projectId)
        const source = blueprintRecord(projectId, 'TOOL', 'r=1;s=1;t=1;m=1')
        const target = `cfg:TOOL?additionalScenarioIds=${companion}`
        const record = {...source, dataSpace: {scenarioId: main, models: []}, navigation: {...source.navigation!, target}}
        const authorization = {items: [{...authorizedNode, target, formKey: main}], contexts: []}
        records.mockResolvedValue(record)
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
          const inputQuery = input ? `&scenarioInputs=${encodeURIComponent(input)}` : ''
          await router.push(`/apps/${projectId}${navigation.items.find(node => node.id === 'NODE')?.path}${inputQuery}`)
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
      await expect(open('PRIMARY','COMPANION','{"PRIMARY":{"wrong":"input"}}')).rejects.toThrow('静态入参')
      expect(loads).toEqual([])
      await expect(open('PRIMARY', 'COMPANION')).resolves.toBe(`${projectId}:PRIMARY`)
      expect(loads).toEqual(['PRIMARY', 'COMPANION'])
    })

    it.each([
      ['AUTH_MISSING', undefined],
      ['BLUEPRINT_ONLY', []],
    ] as const)('reports %s before materializing a page', async (state, authorization) => {
      if (state === 'BLUEPRINT_ONLY') {
        saveExecutionScope('APP-RECEIPT')
        vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockResolvedValue(blueprintRecord('APP-RECEIPT', 'TOOL', ''))
        vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
          items: authorization, contexts: [],
        })
      }
      const result = await resolveLowcodePageNavigationReceipt({
        projectId: 'APP-RECEIPT', nodeId: 'NODE', pageId: 'TOOL',
        mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
      })
      expect(result.state).toBe(state)
    })

    it('distinguishes missing manifest, scenario and identity requirements', async () => {
      saveExecutionScope('APP-STATES')
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
        items: [authorizedNode], contexts: [],
      })
      const records = vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode')
      records.mockResolvedValue(blueprintRecord('APP-STATES', 'TOOL', ''))
      const command = {
        projectId: 'APP-STATES', nodeId: 'NODE', pageId: 'TOOL',
        mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
      }
      await expect(resolveLowcodePageNavigationReceipt(command)).resolves.toMatchObject({state: 'MANIFEST_MISSING'})

      await expect(resolveLowcodePageNavigationReceipt({
        ...command, mainScenarioId: 'OTHER', scenarioIds: ['OTHER'],
      })).resolves.toMatchObject({state: 'IDENTITY_CONFLICT'})

      const missingScenario = blueprintRecord('APP-STATES', 'TOOL', '')
      Reflect.deleteProperty(missingScenario, 'dataSpace')
      records.mockResolvedValue(missingScenario)
      await expect(resolveLowcodePageNavigationReceipt(command)).resolves.toMatchObject({state: 'SCENARIO_MISSING'})
    })

    it.each(['OLD-SCENE', null])('rejects a direct configuration page call before file reads when the granted form is %s', async formKey => {
      const projectId = 'APP-CONFIG-FORM'
      saveExecutionScope(projectId)
      vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockResolvedValue(blueprintRecord(projectId, 'TOOL', 'rule=2;script=3;style=4;manifest=6'))
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
        items: [{...authorizedNode, formKey}], contexts: [],
      })
      const readManifest = vi.spyOn(lowcodeApi.design, 'readFileBytes').mockResolvedValue(new Uint8Array())
      const readToolFiles = vi.fn(async () => [])
      await expect(resolveLowcodePageNavigationReceipt({
        projectId, nodeId: 'NODE', pageId: 'TOOL', mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
      }, readToolFiles)).resolves.toMatchObject({state: 'IDENTITY_CONFLICT'})
      expect(readManifest).not.toHaveBeenCalled()
      expect(readToolFiles).not.toHaveBeenCalled()
    })

    it('reads only the requested formal blueprint row before opening a configuration page', async () => {
      const projectId = 'APP-EXACT-PUBLICATION'
      saveExecutionScope(projectId)
      const {models} = mockRegisteredBlueprintMetadata()
      const views = vi.spyOn(DataSet.prototype, 'getView')
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
        items: [authorizedNode], contexts: [],
      })
      const query = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue({
        status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
          primaryKeyField: 'rowid', data: {Count: 1, Items: [{
            rowid: 'NODE', prowid: 'ROOT', SysId: projectId, conType: 'Navitem', FunName: 'TOOL',
            conid: 'SCENE', NavigationUrl: 'cfg:TOOL', IsShowAtNav: 1, status: 'ready',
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
      expect(query).toHaveBeenCalledOnce()
      expect(views).toHaveBeenCalledWith('Base_NavigationInfo', 'savedProjectNode')
      expect(models).toHaveBeenCalledWith(expect.objectContaining({metaNames: ['Base_NavigationInfo']}), undefined)
      const request = query.mock.calls[0]?.[0]
      expect(request).toMatchObject({url: '/api/DataOperation/GetData', headers: {'X-AppId': projectId},
        data: {Table: [{Name: 'Base_NavigationInfo'}], PageParam: {index: 1, size: 2}}})
      const body = JSON.stringify(request?.data)
      expect(body).toContain('"Field":"rowid"')
      expect(body).toContain('"Value":"NODE"')
      expect(body).toContain(`"Value":"${projectId}"`)
      expect(readBytes).toHaveBeenCalledExactlyOnceWith({
        appType: 'designfile', customPath: `${projectId}/TOOL`, fileName: '6__publication-manifest.json',
      })
    })

    it.each(['publication', 'native plan'] as const)('stops the %s read when query notification replaces the original node scope', async entry => {
      const projectId = 'APP-NOTIFIED-BLUEPRINT'
      saveExecutionScope(projectId)
      mockRegisteredBlueprintMetadata()
      const getView = DataSet.prototype.getView
      vi.spyOn(DataSet.prototype, 'getView').mockImplementation(function (this: DataSet, tableName, viewId) {
        const view = getView.call(this, tableName, viewId)
        if (viewId !== 'savedProjectNode' || !view) return view
        const narrow = () => {
          if (view.queryContext['nodeId'] !== 'NODE' || !view.filterExpression) return
          view.events.off('configChanged', narrow)
          view.filterExpression = {logic: 'and', filters: [view.filterExpression, {field: 'status', operator: 'eq', value: 'maintenance'}]}
        }
        view.events.on('configChanged', narrow)
        return view
      })
      const authorize = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization')
      const files = vi.spyOn(lowcodeApi.design, 'readFileBytes')
      const query = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue({
        status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {primaryKeyField: 'rowid', data: {Count: 0, Items: []}}},
      })
      const pending = entry === 'publication' ? resolveLowcodePageNavigationReceipt({
        projectId, nodeId: 'NODE', pageId: 'TOOL', mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
      }) : verifyLowcodeNativeApplicationPlan({
        projectId, nodeId: 'NODE', routePath: '/features/integration/mp-open/ui/application-page', scenarioId: 'SCENE',
        assertCurrent: () => undefined, readBlueprintNode: runtimeSpace.readLowcodeSavedBlueprintNode,
      })
      await expect(pending).rejects.toThrow('正式蓝图查询范围已变化')
      expect(query).not.toHaveBeenCalled()
      expect(authorize).not.toHaveBeenCalled()
      expect(files).not.toHaveBeenCalled()
    })

    it.each(['missing view', 'wrong project', 'partial count', 'hidden status'] as const)(
      'stops the published entry before authorization if the saved node has %s', async variant => {
        const projectId = 'APP-EXACT-FAILURE'
        saveExecutionScope(projectId)
        const {config} = mockRegisteredBlueprintMetadata()
        if (variant === 'missing view') {
          const definition = structuredClone(blueprintFileConfig)
          const {savedProjectNode: _absent, ...remaining} = definition.tables.Base_NavigationInfo.views
          config.mockResolvedValue(JSON.stringify({...definition, tables: {...definition.tables,
            Base_NavigationInfo: {...definition.tables.Base_NavigationInfo, views: remaining}}}))
        }
        const authorize = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization')
        const files = vi.spyOn(lowcodeApi.design, 'readFileBytes')
        const query = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue({
          status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
            primaryKeyField: 'rowid', data: {Count: variant === 'partial count' ? 2 : 1, Items: [{
              rowid: 'NODE', SysId: variant === 'wrong project' ? 'OTHER' : projectId, conType: 'Navitem',
              NavigationUrl: 'cfg:TOOL', IsShowAtNav: 1, status: 'ready', conid: 'SCENE',
              ...(variant === 'hidden status' ? {lingma_sys_params: {h: ['status']}} : {}),
              VersionId: 'rule=2;script=3;style=4;manifest=6',
            }]},
          }},
        })
        await expect(resolveLowcodePageNavigationReceipt({
          projectId, nodeId: 'NODE', pageId: 'TOOL', mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
        })).rejects.toThrow(/savedProjectNode|原项目|不完整或不唯一|不可读/u)
        if (variant === 'missing view') expect(query).not.toHaveBeenCalled()
        expect(authorize).not.toHaveBeenCalled()
        expect(files).not.toHaveBeenCalled()
      },
    )

    it.each(['ready', 'maintenance'] as const)('native working Plan reads exactly one saved node in %s state', async status => {
      const projectId = 'APP-EXACT-NATIVE'
      const routePath = '/features/integration/mp-open/ui/application-page', target = `vue:${routePath}`
      saveExecutionScope(projectId)
      mockRegisteredBlueprintMetadata()
      const authorize = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
        items: [{...authorizedNode, targetKind: 'vue', target}], contexts: [],
      })
      const query = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue({
        status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
          primaryKeyField: 'rowid', data: {Count: 1, Items: [{
            rowid: 'NODE', SysId: projectId, conType: 'Navitem', NavigationUrl: target,
            IsShowAtNav: 1, status, conid: 'SCENE',
          }]},
        }},
      })
      const pending = verifyLowcodeNativeApplicationPlan({projectId, nodeId: 'NODE', routePath, scenarioId: 'SCENE',
        assertCurrent: () => undefined, readBlueprintNode: runtimeSpace.readLowcodeSavedBlueprintNode})
      if (status === 'maintenance') {
        await expect(pending).rejects.toThrow('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED')
        expect(authorize).not.toHaveBeenCalled()
      } else {
        await expect(pending).resolves.toBeUndefined()
        expect(authorize).toHaveBeenCalledOnce()
      }
      expect(query).toHaveBeenCalledOnce()
      const request = query.mock.calls[0]?.[0]
      expect(request).toMatchObject({data: {PageParam:{index: 1, size: 2}}})
      expect(JSON.stringify(request?.data)).toContain('"Value":"NODE"')
      expect(JSON.stringify(request?.data)).not.toContain('VersionId')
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
      vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockResolvedValue(blueprintRecord('APP-READY', 'TOOL', 'rule=2;script=3;style=4;manifest=6'))
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
        items: [authorizedNode], contexts: [],
      })
      vi.spyOn(lowcodeApi.design, 'readFileBytes')
        .mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      const receipt = await resolveLowcodePageNavigationReceipt({
        projectId: 'APP-READY', nodeId: 'NODE', pageId: 'TOOL',
        mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
      }, async commands => commands.map(command => files[command.fileName]))

      expect(receipt).toMatchObject({state: 'READY', publication: {publicationRef: 'rule=2;script=3;style=4;manifest=6'}})
      expect(receipt.files?.map(file => file.fileName)).toEqual(['rule.json', 'script.js', 'style.css'])
    })

    it.each(['cold entry', 'open page'] as const)('honors current maintenance behind a cached menu: %s', async entry => {
      const projectId = 'APP-MAINTENANCE'
      saveExecutionScope(projectId)
      const record = blueprintRecord(projectId, 'TOOL', 'r=1;s=1;t=1;m=1')
      const maintenance = {...record, capability: {...record.capability, deliveryStatus: 'Maintenance'}}
      const authorization = {items: [authorizedNode], contexts: []}
      const navigation = assembleLowcodeRuntimeNavigation({
        projectId, applicationName: projectId, navigationRootId: 'ROOT', records: [record], authorization,
      })
      const pagedata = {scenarioId: 'SCENE', tables: {}}
      const files = {'rule.json': '[]', 'script.js': '', 'style.css': ''} as const
      const manifest = await createPageToolPublicationManifest({pageId: 'TOOL', files: [
        {fileName: 'rule.json', version: 1, text: files['rule.json']},
        {fileName: 'script.js', version: 1, text: files['script.js']},
        {fileName: 'style.css', version: 1, text: files['style.css']},
      ], pagedata: [{scenarioId: 'SCENE', version: 1, sourceRevision: 'original', text: JSON.stringify(pagedata)}]})
      const readManifest = vi.spyOn(lowcodeApi.design, 'readFileBytes')
        .mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
      const readToolFiles = vi.fn<typeof readLowcodePageFiles>(
        async commands => commands.map(command => files[command.fileName]),
      )
      const loadScenario = vi.fn(async () => DataSet.fromJson(pagedata))
      const currentRecord = vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockResolvedValue(record)
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue(authorization)
      const router = createRouter({history: createMemoryHistory(), routes: []})
      const dynamic = createDynamicRouter({router, pageComponent: defineComponent({render: () => null}),
        applicationPathPrefix: '/apps/:projectId', loadNavigation: async () => navigation, loadScenario,
        resolvePageNavigationReceipt: command => resolveLowcodePageNavigationReceipt(command, readToolFiles),
      })
      try {
        await dynamic.registerRoutes()
        const path = navigation.items.find(node => node.id === 'NODE')?.path
        if (!path) throw Error('缺少已登记的配置页入口')
        await router.push(`/apps/${projectId}${path}`)
        const route = router.currentRoute.value
        const runtime = dynamic.getPageRuntime(route)
        if (!runtime) throw Error('缺少已登记的配置页实例')
        if (entry === 'open page') {
          await runtime.load()
          expect(loadScenario).toHaveBeenCalledOnce()
          readManifest.mockClear()
          readToolFiles.mockClear()
          loadScenario.mockClear()
        }

        currentRecord.mockResolvedValue(maintenance)
        if (entry === 'cold entry') {
          await expect.soft(runtime.load()).rejects.toThrow('配置页正在维护')
          const landing = await dynamic.preparePageRuntime(route, () => undefined)
          if ('dispose' in landing) landing.dispose()
          expect.soft(landing).toHaveProperty('unavailable')
        } else {
          await expect.soft(dynamic.checkPublishedPageConfiguration(route, 'TOOL')).resolves.toBe('unavailable')
        }
        expect(readManifest).not.toHaveBeenCalled()
        expect(readToolFiles).not.toHaveBeenCalled()
        expect(loadScenario).not.toHaveBeenCalled()
      } finally {
        dynamic.disposePageRuntimes()
      }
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
      vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockResolvedValue(blueprintRecord('APP-PROOF', 'TOOL', 'rule=2;script=3;style=4;manifest=6'))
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
    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
      items: [authorizedNode], contexts: [],
    })
    const manifest = await createPageToolPublicationManifest({
      pageId: 'TOOL',
      files: [
        {fileName: 'rule.json', version: 2, text: '[]'},
        {fileName: 'script.js', version: 3, text: ''},
        {fileName: 'style.css', version: 4, text: ''},
      ],
      pagedata: [{scenarioId: 'SCENE', version: 5, sourceRevision: 'proof',
        text: JSON.stringify({scenarioId: 'SCENE', tables: {}})}],
    })
    vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockResolvedValue(blueprintRecord('APP-CONFLICT', 'TOOL', 'rule=9;script=3;style=4;manifest=6'))
    vi.spyOn(lowcodeApi.design, 'readFileBytes')
      .mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))

    await expect(resolveLowcodePageNavigationReceipt({
      projectId: 'APP-CONFLICT', nodeId: 'NODE', pageId: 'TOOL', mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
    })).resolves.toMatchObject({state: 'IDENTITY_CONFLICT', reason: expect.stringContaining('文件版本')})
  })

  it('reports a missing manifest snapshot instead of falling back to working files', async () => {
    saveExecutionScope('APP-MISSING')
    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
      items: [authorizedNode], contexts: [],
    })
    vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockResolvedValue(blueprintRecord('APP-MISSING', 'TOOL', 'rule=2;script=3;style=4;manifest=6'))
    vi.spyOn(lowcodeApi.design, 'readFileBytes').mockRejectedValue(new LowcodeApiError(404, 'missing'))

    await expect(resolveLowcodePageNavigationReceipt({
      projectId: 'APP-MISSING', nodeId: 'NODE', pageId: 'TOOL', mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
    })).resolves.toMatchObject({state: 'MANIFEST_MISSING'})
  })

  it('rejects legacy three-file VersionId without a manifest', async () => {
    saveExecutionScope('APP-LEGACY')
    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({
      items: [{...authorizedNode, target: 'cfg:LEGACY'}], contexts: [],
    })
    vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockResolvedValue(blueprintRecord('APP-LEGACY', 'LEGACY', '8'))
    const readBytes = vi.spyOn(lowcodeApi.design, 'readFileBytes')

    await expect(resolveLowcodePageNavigationReceipt({
      projectId: 'APP-LEGACY', nodeId: 'NODE', pageId: 'LEGACY', mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
    })).resolves.toMatchObject({state: 'MANIFEST_MISSING'})
    expect(readBytes).not.toHaveBeenCalled()
  })
})

describe('a new production navigation receipt reads original snapshot bytes again',()=>{
  it.each(['missing', 'wrong resource'] as const)('does not read publication files without their formal file owner (%s)', async mode => {
    const projectId = 'APP-FILE-OWNER'
    saveExecutionScope(projectId)
    vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockResolvedValue(blueprintRecord(projectId, 'TOOL', 'r=2;s=3;t=4;m=6'))
    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization')
      .mockResolvedValue({items: [authorizedNode], contexts: []})
    const fileOwner = DataSet.fromJson({scenarioId: blueprintFileConfig.scenarioId, tables: mode === 'missing' ? {} : {
      ProjectToolFile: {...blueprintFileConfig.tables.ProjectToolFile, resourceId: 'UnexpectedFileResource'},
    }})
    const load = vi.spyOn(runtimeSpace, 'loadLowcodeRuntimeScenario').mockResolvedValue(fileOwner)
    const rawRead = vi.spyOn(lowcodeApi.design, 'readFileBytes').mockResolvedValue(new TextEncoder().encode('{}'))

    await expect(resolveLowcodePageNavigationReceipt({
      projectId, nodeId: 'NODE', pageId: 'TOOL', mainScenarioId: 'SCENE', scenarioIds: ['SCENE'],
    })).resolves.toMatchObject({state: 'MANIFEST_MISSING'})
    expect(rawRead).not.toHaveBeenCalled()
    expect(load).toHaveBeenCalledExactlyOnceWith({projectId, scenarioId: blueprintFileConfig.scenarioId})
    expect(fileOwner.destroyed).toBe(true)
  })

  it.each(['same-session-denied','same-person-new-session','exact-snapshot-missing','manifest-missing','still-authorized'] as const)('uses the current file result for %s',async variant=>{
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
    vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockResolvedValue(blueprintRecord(applicationId,'TOOL',versionId))
    vi.spyOn(lowcodeNavigationAuthorization,'readNavigationAuthorization').mockResolvedValue({items:[authorizedNode],contexts:[]})
    const owners:DataSet[]=[]
    const reads: Array<{fileName: unknown; versionId: unknown}> = []
    vi.spyOn(runtimeSpace,'loadLowcodeRuntimeScenario').mockImplementation(async command=>{
      expect(command.projectId).toBe(applicationId)
      const owner=DataSet.fromJson({scenarioId:command.scenarioId,tables:{ProjectToolFile:blueprintFileConfig.tables.ProjectToolFile}})
      owners.push(owner)
      const destroy = owner.destroy.bind(owner)
      vi.spyOn(owner, 'destroy').mockImplementation(() => {
        for (const view of owner.getTable('ProjectToolFile')!.viewList) {
          if (view.viewId === 'default') continue
          reads.push({fileName: view.queryContext['fileName'], versionId: view.queryContext['versionId']})
        }
        destroy()
      })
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
    await expect(resolveLowcodePageNavigationReceipt(command)).resolves.toMatchObject({state:'READY'})
    expect(owners).toHaveLength(1)
    expect(owners[0]?.destroyed).toBe(true)
    expect(rawRead).toHaveBeenCalledTimes(4)
    expect(reads).toEqual(['publication-manifest.json', 'rule.json', 'script.js', 'style.css']
      .map(fileName => ({fileName, versionId})))
    if(variant==='same-person-new-session'){
      const session=lowcodeApi.session.get()
      if(!session)throw new Error('fixture session missing')
      lowcodeApi.session.clear()
      lowcodeApi.session.save({...session,accessToken:'a-different-fixture-session'})
      denied=manifestName
    }else if(variant==='same-session-denied')denied='4__style.css'
    else if(variant==='exact-snapshot-missing')absent='4__style.css'
    else if(variant==='manifest-missing')absent=manifestName
    const next=await resolveLowcodePageNavigationReceipt(command)
    expect(next.state).toBe(variant==='still-authorized'?'READY':'MANIFEST_MISSING')
    if(variant==='manifest-missing')expect(next.reason).toBe('发布清单文件不存在')
    expect(rawRead).toHaveBeenCalledTimes(denied===manifestName||absent===manifestName?5:8)
    expect(owners).toHaveLength(2)
    expect(owners.every(owner=>owner.destroyed)).toBe(true)
  })
})
