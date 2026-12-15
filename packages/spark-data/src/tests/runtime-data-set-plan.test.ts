import { describe, expect, it } from 'vitest'
import { DataSet } from '../dataset/dataset'
import { assertRuntimeDataSetPlanViewDefaults, buildRuntimeDataSetPlan, buildRuntimeDataSetPlanText, compileRuntimeDataSetPlan, parseRuntimeDataSetPlanFile, stableRuntimeDataSetPlanText } from '../index'

function treePlanInput(view: Record<string, unknown>) {
  return {
    scenarioId: 'SPACE', space: {rowid: 'SPACE', Name: 'Space'},
    models: [{rowid: 'MODEL', Name: 'Orders', MetaName: 'source_orders', Type: '数据库表'}],
    fields: ['id', 'parentId', 'hasChild'].map(name => ({rowid: name, dataModelId: 'MODEL', type: 'dataModel',
      Name: name, FieldType: 'varchar', IsOutput: 1, IsPKey: name === 'id' ? 1 : 0})),
    relations: [], scenarioConfig: {scenarioId: 'SPACE', tables: {Orders: {
      modelBinding: {modelId: 'MODEL', modelName: 'Orders'}, views: {branch: view},
    }}},
  }
}

function planText(emptyValueMode: 'emptyResult' | 'omit' | 'asNull' = 'emptyResult') {
  return JSON.stringify({
    schemaVersion: 1,
    kind: 'spark.runtimeDataSetPlan',
    scenarioId: 'SPACE',
    name: 'Runtime plan',
    description: '',
    type: '数据源',
    savedAt: '2026-11-23T00:00:00.000Z',
    contentHash: 'fnv1a:12345678',
    source: {dataSetId: 'SPACE', exportedFrom: 'data-space-design', graphFile: 'SPACE.json'},
    inputParams: [],
    models: [
      {id: 'M_PARENT', metaName: 'Parent', name: 'Parent', description: '', sourceType: '数据库表',
        isBusinessMain: true, isBusiness: true, outputType: 'Table', filter: '', parentField: '',
        hasChildField: '', selfType: 'child', topValue: '', cacheType: '',
        join: {joinType: '', foreignKeyFields: '', joinFilter: '', pId: ''},
        crud: {addApi: '', updateApi: '', deleteApi: ''}},
      {id: 'M_CHILD', metaName: 'Child', name: 'Child', description: '', sourceType: '数据库表',
        isBusinessMain: false, isBusiness: true, outputType: 'Table', filter: '', parentField: '',
        hasChildField: '', selfType: 'child', topValue: '', cacheType: '',
        join: {joinType: '', foreignKeyFields: '', joinFilter: '', pId: ''},
        crud: {addApi: '', updateApi: '', deleteApi: ''}},
    ],
    modelFields: [
      {id: 'F_PARENT', dataModelId: 'M_PARENT', type: 'dataModel', name: 'ids', description: '父 ID',
        fieldType: 'json', isOutput: true, asName: '', orderType: '', order: 0, group: 0, isPKey: true},
      {id: 'F_CHILD', dataModelId: 'M_CHILD', type: 'dataModel', name: 'parentId', description: '父引用',
        fieldType: 'varchar', isOutput: true, asName: '', orderType: '', order: 0, group: 0, isPKey: false},
      {id: 'F_CHILD_KEY', dataModelId: 'M_CHILD', type: 'dataModel', name: 'id', description: 'ID',
        fieldType: 'varchar', isOutput: true, asName: '', orderType: '', order: 1, group: 0, isPKey: true},
      {id: 'F_CHILD_ENABLED', dataModelId: 'M_CHILD', type: 'dataModel', name: 'enabled', description: '启用',
        fieldType: 'int', isOutput: true, asName: '', orderType: '', order: 2, group: 0, isPKey: false},
    ],
    views: [
      {id: 'V_PARENT', code: 'parent', name: 'Parent', description: '', dataModelId: 'M_PARENT', isDefault: true,
        outputType: 'Table', filter: '', dependencies: [], parentField: '', hasChildField: '', selfType: 'child',
        topValue: '', cacheType: ''},
      {id: 'V_CHILD', code: 'child', name: 'Child', description: '', dataModelId: 'M_CHILD', isDefault: true,
        outputType: 'Table',
        filter: JSON.stringify({Type: 'and', Filters: [
          {Type: 'cond', Field: 'parentId', Operator: 'equal', Value: null,
            ValueFun: {Type: 'GetDependValue', DependKey: 'parentIds'}},
          {Type: 'cond', Field: 'enabled', Operator: 'equal', Value: 1},
        ]}),
        dependencies: [{dependKey: 'parentIds', sourceDataViewId: 'V_PARENT', sourceModelId: 'M_PARENT',
          sourceField: 'ids', label: '父 ID', emptyValueMode}],
        parentField: '', hasChildField: '', selfType: 'child', topValue: '', cacheType: ''},
    ],
    viewFields: [
      {id: 'VF_PARENT', dataViewId: 'V_PARENT', dataModelId: 'M_PARENT', name: 'ids', description: '父 ID',
        fieldType: 'json', isOutput: true, asName: '', orderType: '', order: 0, group: 0, sort: 0, isPKey: true,
        display: {kind: 'text', fromDataViewId: '', valueField: '', labelField: ''},
        valueSource: 'model', sourceDataViewId: '', sourceModelId: '', sourceField: ''},
      {id: 'VF_CHILD', dataViewId: 'V_CHILD', dataModelId: 'M_CHILD', name: 'parentId', description: '父引用',
        fieldType: 'varchar', isOutput: true, asName: '', orderType: '', order: 0, group: 0, sort: 0, isPKey: false,
        display: {kind: 'text', fromDataViewId: '', valueField: '', labelField: ''},
        valueSource: 'model', sourceDataViewId: '', sourceModelId: '', sourceField: ''},
      {id: 'VF_CHILD_KEY', dataViewId: 'V_CHILD', dataModelId: 'M_CHILD', name: 'id', description: 'ID',
        fieldType: 'varchar', isOutput: true, asName: '', orderType: '', order: 0, group: 0, sort: 1, isPKey: true,
        display: {kind: 'text', fromDataViewId: '', valueField: '', labelField: ''},
        valueSource: 'model', sourceDataViewId: '', sourceModelId: '', sourceField: ''},
      {id: 'VF_CHILD_ENABLED', dataViewId: 'V_CHILD', dataModelId: 'M_CHILD', name: 'enabled', description: '启用',
        fieldType: 'int', isOutput: true, asName: '', orderType: '', order: 0, group: 0, sort: 2, isPKey: false,
        display: {kind: 'text', fromDataViewId: '', valueField: '', labelField: ''},
        valueSource: 'model', sourceDataViewId: '', sourceModelId: '', sourceField: ''},
    ],
    relations: [],
    linkage: {edges: []},
  })
}

describe('runtime data set plan', () => {
  it('rejects stale field cascades independently of model relations', () => {
    const input = treePlanInput({})
    const field = {kind: 'field', cascadeId: 'select-parent', tableName: 'Orders', viewId: 'branch',
      targetField: 'parentId', valueFormat: 'native', valuePolicy: {mode: 'retain'},
      parents: [{tableName: 'Orders', viewId: 'branch', field: 'id', parameter: 'orderId'}],
      optionsView: {tableName: 'Orders', viewId: 'choices'}}
    const orders = input.scenarioConfig.tables.Orders
    const scenarioConfig = {...input.scenarioConfig, tables: {Orders: {...orders, views: {branch: {}, choices: {}}}},
      viewCascades: [field]}
    const plan = parseRuntimeDataSetPlanFile(buildRuntimeDataSetPlanText({...input, scenarioConfig}))
    expect(compileRuntimeDataSetPlan(plan).metadata.viewCascades).toEqual([field])
    for (const viewCascades of [[], [{...field, targetField: 'hasChild'}]]) {
      const current = {...input, scenarioConfig: {...scenarioConfig, viewCascades}}
      expect(() => assertRuntimeDataSetPlanViewDefaults({...current, plan})).toThrow(/fieldCascades/)
      const fresh = parseRuntimeDataSetPlanFile(buildRuntimeDataSetPlanText(current))
      expect(compileRuntimeDataSetPlan(fresh).metadata.viewCascades).toEqual(viewCascades)
    }
  })

  it.each([
    {resourceFieldId: 'id', primaryKey: false},
    {resourceFieldId: 'parentId', primaryKey: true},
    {resourceFieldId: 'id', viewField: 'anotherKey'},
  ])('rejects a working projection changing the model key %j', field => {
    expect(() => buildRuntimeDataSetPlanText(treePlanInput({fieldProjection: [field]}))).toThrow(/主键/)
  })

  it.each(['VF_CHILD', 'VF_CHILD_KEY'])('rejects a changed key flag on reopening %s', id => {
    const plan = parseRuntimeDataSetPlanFile(planText())
    const viewFields = plan.viewFields.map(field => field.id === id ? {...field, isPKey: !field.isPKey} : field)
    expect(() => DataSet.fromRuntimeDataSetPlan(JSON.stringify({...plan, viewFields}))).toThrow(/主键/)
  })

  it.each([
    {change: 'alias', fields: [{resourceFieldId: 'parentId', viewField: 'other'}]},
    {change: 'resource', fields: [{resourceFieldId: 'hasChild', viewField: 'parentKey'}]},
    {change: 'output', fields: [{resourceFieldId: 'parentId', viewField: 'parentKey', output: false}]},
    {change: 'removed projection', fields: undefined},
    {change: 'added column', fields: [{resourceFieldId: 'parentId', viewField: 'parentKey'}, {resourceField: 'hasChild'}]},
  ])('requires a new plan after a working projection change ($change)', ({fields}) => {
    const source = treePlanInput({fieldProjection: [{resourceFieldId: 'parentId', viewField: 'parentKey'}]})
    const saved = buildRuntimeDataSetPlanText(source)
    const plan = parseRuntimeDataSetPlanFile(saved)
    const current = treePlanInput(fields ? {fieldProjection: fields} : {})
    expect(() => assertRuntimeDataSetPlanViewDefaults({...current, plan})).toThrow(/fieldProjection/)
    const fresh = parseRuntimeDataSetPlanFile(buildRuntimeDataSetPlanText(current))
    expect(() => assertRuntimeDataSetPlanViewDefaults({...current, plan: fresh})).not.toThrow()
    const previous = DataSet.fromRuntimeDataSetPlan(saved)
    try {
      expect(previous.getView('Orders', 'branch')?.fieldProjection[0]).toMatchObject({
        resourceFieldId: 'parentId', resourceField: 'parentId', viewField: 'parentKey', output: true,
      })
    } finally { previous.destroy() }
  })

  it.each([
    {reason: 'stale key', fieldProjection: [{resourceFieldId: 'gone', resourceField: 'id'}]},
    {reason: 'contradictory name', fieldProjection: [{resourceFieldId: 'parentId', resourceField: 'id'}]},
    {reason: 'missing name target', fieldProjection: [{resourceFieldId: 'id', resourceField: 'gone'}]},
    {reason: 'empty reference', fieldProjection: [{viewField: 'id'}]},
    {reason: 'malformed entry', fieldProjection: [null]},
    {reason: 'mixed entries', fieldProjection: [{resourceField: 'id'}, false]},
    {reason: 'invalid list', fieldProjection: 'id'},
  ])('rejects a broken working projection before publication ($reason)', ({fieldProjection}) => {
    const input = treePlanInput({fieldProjection})
    for (const fields of [input.fields, [...input.fields].reverse()]) {
      expect(() => buildRuntimeDataSetPlanText({...input, fields})).toThrow(/fieldProjection/)
    }
  })

  it('rejects an exact field key when the saved source name cannot be reopened uniquely', () => {
    const input = treePlanInput({fieldProjection: [{resourceFieldId: 'id'}]})
    const fields = input.fields.map(field => ({...field, AsName: field.Name === 'id' ? 'nodeKey' : field.Name === 'parentId' ? 'id' : ''}))
    expect(() => buildRuntimeDataSetPlanText({...input, fields})).toThrow(/fieldProjection/)
  })

  it('reopens a projection by its own record key and the matching formal alias', () => {
    const input = treePlanInput({fieldProjection: [{fieldId: 'view-key', resourceFieldId: 'id', resourceField: 'nodeKey'}]})
    const fields = input.fields.map(field => field.Name === 'id' ? {...field, AsName: 'nodeKey'} : field)
    const reopened = DataSet.fromRuntimeDataSetPlan(buildRuntimeDataSetPlanText({...input, fields}))
    try {
      expect(reopened.getView('Orders', 'branch')?.fieldProjection[0]).toMatchObject({
        fieldId: 'view-key', resourceFieldId: 'id', viewField: 'nodeKey', primaryKey: true,
      })
    } finally { reopened.destroy() }
  })

  it.each(['first', 'last'] as const)('rejects a physical name matching another field alias (%s)', position => {
    const plan = parseRuntimeDataSetPlanFile(planText())
    const shadow = {...plan.modelFields[1]!, id: 'SHADOW', name: 'shadow', asName: 'parentId'}
    const fields = plan.modelFields.map(field => field.id === 'F_CHILD' ? {...field, asName: 'parentKey'} : field)
    const modelFields = position === 'first' ? [shadow, ...fields] : [...fields, shadow]
    expect(() => DataSet.fromRuntimeDataSetPlan(JSON.stringify({...plan, modelFields}))).toThrow('RUNTIME_DATA_SET_PLAN_FIELD')
  })

  it('rejects two model fields with the same record key before compiling a view', () => {
    const plan = parseRuntimeDataSetPlanFile(planText())
    const modelFields = plan.modelFields.map(field => field.id === 'F_CHILD' ? {...field, id: 'F_CHILD_KEY'} : field)
    expect(() => compileRuntimeDataSetPlan({...plan, modelFields})).toThrow('RUNTIME_DATA_SET_PLAN_FIELD')
  })

  it('projects native working bindings and fields while retaining compatibility Plan reads', () => {
    const input = treePlanInput({})
    const legacy = buildRuntimeDataSetPlan(input)
    const scenarioConfig = {schemaVersion: 2, resourceRelations: [], ...input.scenarioConfig, tables: {}}
    const unbound = buildRuntimeDataSetPlan({...input, scenarioConfig})
    expect(unbound.models).toEqual([])
    expect(unbound.modelFields).toEqual([])
    expect(compileRuntimeDataSetPlan(parseRuntimeDataSetPlanFile(JSON.stringify(unbound))).metadata.tables).toEqual({})
    expect(() => assertRuntimeDataSetPlanViewDefaults({...input, scenarioConfig, plan: legacy})).toThrow('未绑定模型 MODEL')
    expect(() => compileRuntimeDataSetPlan(parseRuntimeDataSetPlanFile(JSON.stringify(legacy)))).not.toThrow()

    const bound = {...scenarioConfig, tables: input.scenarioConfig.tables}
    const catalog = [...input.models, {rowid: 'EXTRA', Name: 'Other', MetaName: 'source_other', Type: '数据库表'}]
    const narrowed = buildRuntimeDataSetPlan({...input, models: catalog, scenarioConfig: bound})
    expect(narrowed.models.map(model => model.id)).toEqual(['MODEL'])
    expect(narrowed.modelFields.map(field => field.dataModelId)).toEqual(['MODEL', 'MODEL', 'MODEL'])
    expect(() => buildRuntimeDataSetPlan({...input, models: [], scenarioConfig: bound})).toThrow('正式模型不存在')
    expect(() => assertRuntimeDataSetPlanViewDefaults({...input, scenarioConfig: bound, plan: unbound})).toThrow('模型缺失')
    const renamed = {...legacy, models: legacy.models.map(model => ({...model, metaName: 'Renamed'}))}
    expect(() => assertRuntimeDataSetPlanViewDefaults({...input, scenarioConfig: bound, plan: renamed})).toThrow('注册名不一致')
  })

  it('projects native relation aliases onto the retained formal model names', () => {
    const input = treePlanInput({})
    const filterExpression = {field: 'parentId', operator: 'eq', value: 'parent-key'}
    const orders = input.scenarioConfig.tables.Orders
    const scenarioConfig = {schemaVersion: 2, scenarioId: 'SPACE', tables: {
      OrderAlias: orders,
      ParentAlias: {modelBinding: {modelId: 'PARENT', modelName: 'Parent'}, views: {default: {}}},
    }, resourceRelations: [{relationId: 'parent-orders', parentTable: 'ParentAlias', childTable: 'OrderAlias', filterExpression}]}
    const models = [...input.models, {rowid: 'PARENT', Name: 'Parent', MetaName: 'source_parent', Type: '数据库表'}]
    const plan = parseRuntimeDataSetPlanFile(buildRuntimeDataSetPlanText({...input, models, scenarioConfig}))
    expect(plan.relations).toEqual([expect.objectContaining({parentModelId: 'PARENT', childModelId: 'MODEL'})])
    for (const resourceRelations of [[], scenarioConfig.resourceRelations.map(item => ({...item,
      filterExpression: {...filterExpression, value: 'new-key'}}))]) {
      const current = {...input, models, scenarioConfig: {...scenarioConfig, resourceRelations}}
      expect(() => assertRuntimeDataSetPlanViewDefaults({...current, plan})).toThrow(/resourceRelations/)
      const fresh = parseRuntimeDataSetPlanFile(buildRuntimeDataSetPlanText(current))
      expect(compileRuntimeDataSetPlan(fresh).metadata.resourceRelations?.map(item => item.filterExpression))
        .toEqual(resourceRelations.map(item => item.filterExpression))
    }
    expect(compileRuntimeDataSetPlan(plan).metadata.resourceRelations).toEqual([expect.objectContaining({
      relationId: 'parent-orders', parentTable: 'Parent', childTable: 'Orders', filterExpression,
    })])
  })

  it('parses the backend-owned schema without accepting extra compatibility fields', () => {
    const parsed = parseRuntimeDataSetPlanFile(planText(), 'SPACE')
    expect(parsed.kind).toBe('spark.runtimeDataSetPlan')
    expect(parsed.scenarioId).toBe('SPACE')
    expect(parsed.models[0]?.metaName).toBe('Parent')
    expect(() => parseRuntimeDataSetPlanFile(JSON.stringify({...JSON.parse(planText()), viewCascades: []}))).toThrow('未知字段')
    expect(() => parseRuntimeDataSetPlanFile(planText(), 'OTHER')).toThrow('scenarioId')
  })

  it('compiles GetDependValue into a native spark-data query cascade', () => {
    const compiled = compileRuntimeDataSetPlan(parseRuntimeDataSetPlanFile(planText()))
    expect(compiled.viewCascades).toEqual([expect.objectContaining({
      parentTable: 'Parent', parentViewId: 'V_PARENT', childTable: 'Child', childViewId: 'V_CHILD',
      filterBindings: [{sourceField: 'ids', targetField: 'parentId', operator: 'eq', emptyValueMode: 'emptyResult'}],
    })])
    const child = compiled.metadata.tables['Child']?.views['V_CHILD']
    expect(child?.scopeFilter).toEqual({field: 'enabled', operator: 'eq', value: 1})
    expect(child?.fieldProjection?.every(field => field.resourceFieldId !== field.fieldId)).toBe(true)
    expect(child?.fieldProjection?.find(field => field.viewField === 'id')?.resourceFieldId).toBe('F_CHILD_KEY')
    const dataSet = DataSet.fromRuntimeDataSetPlan(planText())
    expect(dataSet.getView('Parent', 'V_PARENT')).toBeDefined()
    expect(dataSet.getView('Child', 'V_CHILD')).toBeDefined()
    dataSet.destroy()
  })

  it('uses the same traversal for nested lowercase dependencies and static OR filters', () => {
    const raw = JSON.parse(planText())
    const child = raw['views'][1]
    child['filter'] = JSON.stringify({logic: 'and', filters: [
      {logic: 'and', filters: [
        {field: 'parentId', Operator: 'equal', value: {Type: 'GetDependValue', DependKey: 'parentIds'}},
        {logic: 'or', filters: [
          {field: 'enabled', Operator: 'equal', value: 1},
          {field: 'enabled', Operator: 'equal', value: 2},
        ]},
      ]},
    ]})
    const compiled = compileRuntimeDataSetPlan(parseRuntimeDataSetPlanFile(JSON.stringify(raw)))
    expect(compiled.viewCascades).toHaveLength(1)
    expect(compiled.metadata.tables['Child']?.views['V_CHILD']?.scopeFilter).toEqual({
      logic: 'or', filters: [
        {field: 'enabled', operator: 'eq', value: 1},
        {field: 'enabled', operator: 'eq', value: 2},
      ],
    })
  })

  it('builds the unchanged file contract from saved metadata rows and pagedata view definitions', () => {
    const text = buildRuntimeDataSetPlanText({
      scenarioId: 'SPACE',
      savedAt: '2026-11-23T00:00:00.000Z',
      space: {rowid: 'SPACE', Name: 'Space', description: '', Type: '数据源', inputParams: []},
      models: [
        {rowid: 'M_PARENT', Name: 'Parent', MetaName: 'source_parent', Type: '数据库表', description: '',
          IsBusinessMain: 1, IsBusiness: 1, OutputType: 'Table'},
        {rowid: 'M_CHILD', Name: 'Child', MetaName: 'source_child', Type: '数据库表', description: '',
          IsBusinessMain: 0, IsBusiness: 1, OutputType: 'Table'},
        {rowid: 'M_API', Name: 'ExternalProfile', MetaName: 'profile-api', Type: '接口', description: '',
          IsBusinessMain: 0, IsBusiness: 1, OutputType: 'Table'},
        {rowid: 'M_PLATFORM_API', Name: 'PlatformTask', MetaName: 'platform:task', Type: '平台接口', description: '',
          IsBusinessMain: 0, IsBusiness: 1, OutputType: 'Table'},
      ],
      fields: [
        {rowid: 'F_PARENT', dataModelId: 'M_PARENT', type: 'dataModel', Name: 'id', FieldType: 'varchar',
          IsOutput: 1, IsPKey: 1, Order: 0, Group: 0},
        {rowid: 'F_CHILD', dataModelId: 'M_CHILD', type: 'dataModel', Name: 'parentId', FieldType: 'varchar',
          IsOutput: 1, IsPKey: 0, Order: 0, Group: 0},
      ],
      relations: [],
      scenarioConfig: {
        scenarioId: 'SPACE',
        tables: {
          Parent: {
            modelBinding: {modelId: 'M_PARENT', modelName: 'Parent'},
            views: {catalog: {fieldProjection: [{resourceFieldId: 'F_PARENT', viewField: 'id', output: true,
              sortOrder: 0, sortDirection: null, group: 0, primaryKey: true}]}},
          },
          Child: {
            modelBinding: {modelId: 'M_CHILD', modelName: 'Child'},
            views: {default: {fieldProjection: [{resourceFieldId: 'F_CHILD', viewField: 'parentId', output: true,
              sortOrder: 0, sortDirection: null, group: 0, primaryKey: false}]}},
          },
          ExternalProfile: {
            modelBinding: {modelId: 'M_API', modelName: 'ExternalProfile'},
            views: {default: {}},
          },
          PlatformTask: {
            modelBinding: {modelId: 'M_PLATFORM_API', modelName: 'PlatformTask'},
            views: {default: {}},
          },
        },
        resourceRelations: [],
        viewCascades: [{
          kind: 'query', cascadeId: 'parent-child', parentTable: 'Parent', parentViewId: 'catalog',
          childTable: 'Child', childViewId: 'default',
          filterBindings: [{sourceField: 'id', targetField: 'parentId', operator: 'eq', emptyValueMode: 'omit'}],
        }],
      },
    })
    const parsed = parseRuntimeDataSetPlanFile(text, 'SPACE')
    expect(parsed.views.map(view => [view.id, view.code])).toEqual(expect.arrayContaining([
      ['Parent::catalog', 'catalog'], ['Child::default', 'default'], ['ExternalProfile::default', 'default'],
    ]))
    expect(parsed.viewFields.every(field => !parsed.modelFields.some(modelField => modelField.id === field.id))).toBe(true)
    expect(parsed.contentHash).toMatch(/^fnv1a:[0-9a-f]{8}$/)
    expect(parsed.models.find(model => model.metaName === 'ExternalProfile')).toEqual(expect.objectContaining({
      metaName: 'ExternalProfile', sourceType: '接口',
    }))
    expect(parsed.models.find(model => model.metaName === 'PlatformTask')).toEqual(expect.objectContaining({
      metaName: 'PlatformTask', sourceType: '平台接口',
    }))
    const compiled = compileRuntimeDataSetPlan(parsed)
    expect(compiled.metadata.tables['Parent']?.views['catalog']).toBeDefined()
    expect(compiled.metadata.viewCascades).toEqual([expect.objectContaining({
      parentTable: 'Parent', parentViewId: 'catalog', childTable: 'Child', childViewId: 'default',
      filterBindings: [{sourceField: 'id', targetField: 'parentId', operator: 'eq', emptyValueMode: 'omit'}],
    })])
  })

  it('rejects independent scope and initial filters before building Plan v1', () => {
    const scopeFilter = {field: 'tenantId', operator: 'eq', value: 'TENANT'}
    const filterExpression = {field: 'status', operator: 'eq', value: 'open'}
    const build = (view: Record<string, unknown>) => buildRuntimeDataSetPlan({
      scenarioId: 'SPACE',
      space: {rowid: 'SPACE', Name: 'Space'},
      models: [{rowid: 'MODEL', Name: 'Orders', MetaName: 'source_orders', Type: '数据库表'}],
      fields: [],
      relations: [],
      scenarioConfig: {scenarioId: 'SPACE', tables: {Orders: {
        modelBinding: {modelId: 'MODEL', modelName: 'Orders'},
        views: {default: view},
      }}},
    })

    expect(() => build({scopeFilter, filterExpression})).toThrow('SPACE Orders@default 不支持同时保存常驻范围和初始过滤')
    expect(() => build({filterExpression})).toThrow('SPACE Orders@default 不支持保存可替换的初始过滤')
    expect(compileRuntimeDataSetPlan(build({scopeFilter})).metadata.tables['Orders']?.views['default']?.scopeFilter)
      .toEqual(scopeFilter)
  })

  it('rejects view defaults that Plan v1 cannot reconstruct, while allowing empty declarations', () => {
    const build = (view: Record<string, unknown>) => buildRuntimeDataSetPlan({
      scenarioId: 'SPACE', space: {rowid: 'SPACE', Name: 'Space'},
      models: [{rowid: 'MODEL', Name: 'Orders', MetaName: 'source_orders', Type: '数据库表'}],
      fields: [], relations: [],
      scenarioConfig: {scenarioId: 'SPACE', tables: {Orders: {
        modelBinding: {modelId: 'MODEL', modelName: 'Orders'}, views: {default: view},
      }}},
    })

    expect(() => build({queryContext: {region: 'north', includeArchived: false}}))
      .toThrow('SPACE Orders@default 不支持保存非空 queryContext')
    expect(() => build({sortExpression: [{field: 'createdAt', direction: 'desc'}, {field: 'id', direction: 'asc'}]}))
      .toThrow('SPACE Orders@default 不支持保存独立 sortExpression')
    expect(() => build({queryConfig: {fields: ['id']}}))
      .toThrow('SPACE Orders@default 不支持保存显式 queryConfig.fields')
    expect(() => build({queryConfig: {allPages: true, maxRows: 1}}))
      .toThrow('SPACE Orders@default 不支持保存非默认 queryConfig.maxRows')
    expect(() => build({onRequestComplete: 'loadFollowup'}))
      .toThrow('SPACE Orders@default 不支持保存 onRequestComplete')
    for (const newRowFields of [[], ['description']]) {
      expect(() => build({newRowFields}))
        .toThrow('SPACE Orders@default 不支持保存 newRowFields')
    }
    expect(() => build({queryConfig: {
      filterLookups: [{field: 'id', sourceViewKey: 'SPACE@Orders@lookup', matchField: 'name', valueField: 'id'}],
    }})).toThrow('SPACE Orders@default 不支持保存 queryConfig.filterLookups')
    expect(compileRuntimeDataSetPlan(build({onRequestComplete: '', queryContext: {}, sortExpression: [],
      queryConfig: {fields: [], filterLookups: []}}))
      .metadata.tables['Orders']?.views['default'])
      .toBeDefined()
    expect(compileRuntimeDataSetPlan(build({queryConfig: {allPages: true, maxRows: 50_000}}))
      .metadata.tables['Orders']?.views['default']?.queryConfig?.allPages)
      .toBe(true)
  })

  it.each([
    ['allowDelete', false], ['lockCurrentWhilePending', true], ['autoLoad', true],
    ['autoCurrentFirst', false], ['autoSelectFirst', false], ['selectionDelimiter', ''],
  ])('rejects nonrepresentable view behavior %s, while the explicit runtime default still reopens', (member, value) => {
    const build = (config: Record<string, unknown>) => buildRuntimeDataSetPlanText({
      scenarioId: 'SPACE', space: {rowid: 'SPACE', Name: 'Space'},
      models: [{rowid: 'MODEL', Name: 'Orders', MetaName: 'source_orders', Type: '数据库表'}],
      fields: [], relations: [],
      scenarioConfig: {scenarioId: 'SPACE', tables: {Orders: {
        modelBinding: {modelId: 'MODEL', modelName: 'Orders'}, views: {named: config},
      }}},
    })
    const defaults = {
      allowDelete: true, lockCurrentWhilePending: false, autoLoad: false,
      autoCurrentFirst: true, autoSelectFirst: true, selectionDelimiter: ',',
    }
    const reopened = DataSet.fromRuntimeDataSetPlan(build(defaults))
    try {
      expect(reopened.getView('Orders', 'named')).toMatchObject(defaults)
      expect(() => build({[member]: value})).toThrow(`SPACE Orders@named 不支持保存 ${member}`)
    } finally {
      reopened.destroy()
    }
  })

  it.each([
    {member: 'treeConfig.rootParentValue', config: {treeConfig: {parentIdField: 'parentId', rootParentValue: '000000'}}},
    {member: 'treeConfig.rootParentValue', config: {treeConfig: {parentIdField: 'parentId', rootParentValue: 0}}},
    {member: 'treeConfig.rootParentValues', config: {treeConfig: {parentIdField: 'parentId', rootParentValues: []}}},
    {member: 'treeConfig.textField', config: {treeConfig: {parentIdField: 'parentId', textField: 'name'}}},
    {member: 'treeConfig.textField', config: {treeConfig: {parentIdField: 'parentId', textField: 'title'}}},
    {member: 'treeConfig.parentIdField', config: {treeConfig: {parentIdField: {field: 'payload', path: ['node']}}}},
    {member: 'treeConfig.orderField', config: {treeConfig: {parentIdField: 'parentId', orderField: 'rank'}}},
    {member: 'treeConfig.lazy', config: {treeConfig: {parentIdField: 'parentId', lazy: false}}},
    {member: 'treeConfig.depthLimit', config: {treeConfig: {parentIdField: 'parentId', depthLimit: 0}}},
    {member: 'treeConfig.treeMode', config: {treeConfig: {parentIdField: 'parentId', treeMode: 'nested'}}},
    {member: 'valueField', config: {valueField: ['code', 'region']}},
    {member: 'labelField', config: {labelField: 'title'}},
    {member: 'fieldOptions', config: {fieldOptions: {code: {tableName: 'Codes', valueField: 'code', labelField: 'title'}}}},
  ])('protects $member when Plan v1 cannot restore the original behavior', ({member, config}) => {
    const build = (view: Record<string, unknown>) => buildRuntimeDataSetPlanText({
      scenarioId: 'SPACE', space: {rowid: 'SPACE', Name: 'Space'},
      models: [{rowid: 'MODEL', Name: 'Orders', MetaName: 'source_orders', Type: '数据库表'}],
      fields: ['id', 'parentId', 'name'].map(name => ({rowid: name, dataModelId: 'MODEL', type: 'dataModel',
        Name: name, FieldType: 'varchar', IsOutput: 1, IsPKey: name === 'id' ? 1 : 0})),
      relations: [], scenarioConfig: {scenarioId: 'SPACE', tables: {Orders: {
        modelBinding: {modelId: 'MODEL', modelName: 'Orders'}, views: {default: view},
      }}},
    })
    const reopened = DataSet.fromRuntimeDataSetPlan(build({labelField: '', fieldOptions: {},
      treeConfig: {parentIdField: 'parentId', lazy: true, treeMode: 'flat'}}))
    try {
      const view = reopened.getView('Orders')
      expect(view?.treeConfig).toEqual({idField: 'id', parentIdField: 'parentId'})
      expect(view?.treeMode).toBe('flat')
      expect(view?.fieldOptions).toEqual({})
      expect(() => build(config)).toThrow(`SPACE Orders@default 不支持保存 ${member}`)
    } finally {
      reopened.destroy()
    }
  })

  it.each([
    {member: 'queryConfig.tree', view: {queryConfig: {
      tree: {keyField: 'id', parentField: 'parentId', nodeId: 'root', hasChildrenField: 'hasChild', mode: 'parent'},
    }}},
    {member: 'treeConfig.hasChildrenField', view: {treeConfig: {hasChildrenField: 'hasChild'}}},
    {member: 'treeConfig.idField', view: {treeConfig: {idField: 'id'}}},
    {member: 'treeConfig.idField', view: {treeConfig: {idField: 'otherId', parentIdField: 'parentId'}}},
  ])('rejects lost tree configuration $member when generating a named view', ({member, view}) => {
    expect(() => buildRuntimeDataSetPlan(treePlanInput(view))).toThrow(
      new RegExp(`RUNTIME_DATA_SET_PLAN_BUILD\\.${member}: SPACE Orders@branch`))
  })

  it.each(['id', 'parentId', 'hasChild'])('requires an output for tree member %s at publication and reopen', name => {
    const treeConfig = {idField: 'id', parentIdField: 'parentId', hasChildrenField: 'hasChild'}
    const plan = buildRuntimeDataSetPlan(treePlanInput({treeConfig}))
    for (const omit of [true, false]) {
      const viewFields = plan.viewFields.filter(field => !omit || field.name !== name)
        .map(field => field.name === name ? {...field, isOutput: false} : field)
      const fieldProjection = viewFields.map(field => ({resourceField: field.name, output: field.isOutput}))
      expect(() => buildRuntimeDataSetPlan(treePlanInput({treeConfig, fieldProjection}))).toThrow(/treeConfig/)
      expect(() => DataSet.fromRuntimeDataSetPlan(JSON.stringify({...plan, viewFields}))).toThrow(/treeConfig/)
    }
  })

  it('uses the canonical model key when an old tree has no view fields', () => {
    const input = treePlanInput({treeConfig: {idField: 'nodeKey', parentIdField: 'parentId'}})
    const fields = input.fields.map(field => field.Name === 'id' ? {...field, AsName: 'nodeKey'} : field)
    const plan = buildRuntimeDataSetPlan({...input, fields})
    const reopened = DataSet.fromRuntimeDataSetPlan(JSON.stringify({...plan, viewFields: []}))
    try {
      expect(reopened.getView('Orders', 'branch')?.treeConfig?.idField).toBe('nodeKey')
    } finally { reopened.destroy() }
  })

  it('round-trips a tree with an explicitly projected node key and the parent and child fields', () => {
    const working = treePlanInput({
      fieldProjection: [{resourceField: 'nodeKey', viewField: 'nodeKey', primaryKey: true},
        {resourceField: 'parentId'}, {resourceField: 'hasChild'}],
      treeConfig: {idField: 'nodeKey', parentIdField: 'parentId', hasChildrenField: 'hasChild'},
    })
    const input = {...working, fields: working.fields.map(field => field.Name === 'id' ? {...field, AsName: 'nodeKey'} : field)}
    const text = buildRuntimeDataSetPlanText(input)
    const plan = parseRuntimeDataSetPlanFile(text, input.scenarioId)
    const reopened = DataSet.fromRuntimeDataSetPlan(text)
    try {
      expect(() => assertRuntimeDataSetPlanViewDefaults({...input, plan})).not.toThrow()
      expect(reopened.getView('Orders', 'branch')?.treeConfig).toEqual(input.scenarioConfig.tables.Orders.views.branch['treeConfig'])
      expect(reopened.getView('Orders', 'branch')?.primaryKey).toBe('nodeKey')
    } finally {
      reopened.destroy()
    }
  })

  it.each([
    {member: 'parentIdField', candidateTree: {parentIdField: 'oldParent', hasChildrenField: 'hasChild'}},
    {member: 'hasChildrenField', candidateTree: {parentIdField: 'parentId', hasChildrenField: 'oldFlag'}},
    {member: 'parentIdField', candidateTree: undefined},
  ])('rejects a stale named Plan tree member $member while retaining legacy cold reads', ({member, candidateTree}) => {
    const prior = treePlanInput({treeConfig: candidateTree})
    const fields = prior.fields.map(field => {
      if (field.Name === 'parentId' && candidateTree) return {...field, Name: candidateTree.parentIdField}
      if (field.Name === 'hasChild' && candidateTree) return {...field, Name: candidateTree.hasChildrenField}
      return field
    })
    const plan = buildRuntimeDataSetPlan({...prior, fields})
    const working = treePlanInput({treeConfig: {idField: 'id', parentIdField: 'parentId', hasChildrenField: 'hasChild'}})
    expect(() => assertRuntimeDataSetPlanViewDefaults({...working, plan})).toThrow(
      `RUNTIME_DATA_SET_PLAN_BUILD.treeConfig.${member}: SPACE Orders@branch`)
    const previouslyPublished = DataSet.fromRuntimeDataSetPlan(JSON.stringify(plan))
    try {
      expect(previouslyPublished.getView('Orders', 'branch')?.treeConfig)
        .toEqual(candidateTree ? expect.objectContaining(candidateTree) : undefined)
    } finally {
      previouslyPublished.destroy()
    }
  })

  it('rejects a stored tree after the working named view is switched to a flat list', () => {
    const plan = buildRuntimeDataSetPlan(treePlanInput({treeConfig: {parentIdField: 'parentId'}}))
    expect(() => assertRuntimeDataSetPlanViewDefaults({...treePlanInput({}), plan}))
      .toThrow('RUNTIME_DATA_SET_PLAN_BUILD.treeConfig.parentIdField: SPACE Orders@branch')
  })

  it.each([
    {kind: 'tree', view: {treeConfig: {idField: 'id', parentIdField: 'parentId'}}},
    {kind: 'self-referencing query', view: {queryConfig: {outputType: 'SelfRefData'}}},
  ])('rejects publishing an old $kind view removed from the same working model', ({view}) => {
    const original = treePlanInput(view)
    const plan = buildRuntimeDataSetPlan(original)
    const tables = {Orders: {...original.scenarioConfig.tables.Orders, views: {default: {}}}}
    const current = {...original, scenarioConfig: {...original.scenarioConfig, tables}}
    expect(() => assertRuntimeDataSetPlanViewDefaults({...current, plan}))
      .toThrow('RUNTIME_DATA_SET_PLAN_BUILD.treeConfig: SPACE Orders@branch 已从工作场景删除')
    const reopened = DataSet.fromRuntimeDataSetPlan(JSON.stringify(plan))
    try {
      expect(reopened.getView('Orders', 'branch')).toBeDefined()
    } finally {
      reopened.destroy()
    }
  })

  it('publishes only the retained native views and reopens the original version separately', () => {
    const input = treePlanInput({})
    const orders = input.scenarioConfig.tables.Orders
    const native = (views: Record<string, unknown>) => ({...input, scenarioConfig: {
      schemaVersion: 2, resourceRelations: [], scenarioId: 'SPACE', tables: {Orders: {...orders, views}},
    }})
    const original = native({default: {}, detail: {}})
    const current = native({default: {}})
    const before = buildRuntimeDataSetPlanText(original)
    const after = buildRuntimeDataSetPlanText(current)
    expect(() => assertRuntimeDataSetPlanViewDefaults({...current, plan: parseRuntimeDataSetPlanFile(before)}))
      .toThrow(/detail/)
    expect(() => assertRuntimeDataSetPlanViewDefaults({...original, plan: parseRuntimeDataSetPlanFile(after)}))
      .toThrow(/detail/)
    const changed = parseRuntimeDataSetPlanFile(before)
    const views = changed.views.map(view => view.code === 'detail' ? {...view, code: 'other'} : view)
    expect(() => assertRuntimeDataSetPlanViewDefaults({...original, plan: {...changed, views}})).toThrow(/detail/)
    const previous = DataSet.fromRuntimeDataSetPlan(before)
    const reopened = DataSet.fromRuntimeDataSetPlan(after)
    try {
      expect(previous.getView('Orders', 'detail')).toBeDefined()
      expect(reopened.getView('Orders', 'detail')).toBeUndefined()
      expect(reopened.getView('Orders', 'default')).toBeDefined()
    } finally {previous.destroy(); reopened.destroy()}
  })

  it('preserves a legacy default-tree alias and unrelated ordinary v1 views', () => {
    const treeConfig = {idField: 'id', parentIdField: 'parentId'}
    const original = treePlanInput({})
    const withDefault = {...original, scenarioConfig: {...original.scenarioConfig, tables: {Orders: {
      ...original.scenarioConfig.tables.Orders, views: {branch: {}, default: {treeConfig}},
    }}}}
    const source = buildRuntimeDataSetPlan(withDefault)
    const defaultRecord = source.views.find(view => view.isDefault)!
    const legacyText = JSON.stringify({...source,
      views: source.views.map(view => view === defaultRecord ? {...view, id: 'LEGACY-TREE'} : view),
      viewFields: source.viewFields.map(field => field.dataViewId === defaultRecord.id
        ? {...field, dataViewId: 'LEGACY-TREE'} : field),
    })
    const plan = parseRuntimeDataSetPlanFile(legacyText, original.scenarioId)
    const current = {...original, scenarioConfig: {...original.scenarioConfig, tables: {Orders: {
      ...original.scenarioConfig.tables.Orders, views: {default: {treeConfig}},
    }}}}
    expect(() => assertRuntimeDataSetPlanViewDefaults({...current, plan})).not.toThrow()
    const reopened = DataSet.fromRuntimeDataSetPlan(legacyText)
    try {
      expect(reopened.getView('Orders', 'default')?.treeConfig).toEqual(treeConfig)
      expect(reopened.getView('Orders', 'branch')?.treeConfig).toBeUndefined()
    } finally {
      reopened.destroy()
    }
  })

  it('keeps the runtime Plan structure hash independent of savedAt', () => {
    const input = {
      scenarioId: 'SPACE', space: {rowid: 'SPACE', Name: 'Space'}, models: [], fields: [], relations: [],
      scenarioConfig: {scenarioId: 'SPACE', tables: {}, resourceRelations: []},
    }
    const first = buildRuntimeDataSetPlan({...input, savedAt: '2026-11-23T00:00:00.000Z'})
    const second = buildRuntimeDataSetPlan({...input, savedAt: '2026-11-24T00:00:00.000Z'})
    expect(first.contentHash).toBe(second.contentHash)
    const previous = JSON.stringify(first), generated = JSON.stringify(second)
    expect(stableRuntimeDataSetPlanText(previous, generated, 'SPACE')).toBe(previous)
    const stale = JSON.stringify({...first, description: 'stale body with the same reported hash'})
    expect(stableRuntimeDataSetPlanText(stale, generated, 'SPACE')).toBe(generated)
  })

  it('round-trips complete paging semantics through Plan v1', () => {
    const plan = buildRuntimeDataSetPlan({
      scenarioId: 'SPACE',
      space: {rowid: 'SPACE', Name: 'Space'},
      models: [{rowid: 'MODEL', Name: 'Rows', MetaName: 'source_rows', Type: '数据库表'}],
      fields: [],
      relations: [],
      scenarioConfig: {scenarioId: 'SPACE', tables: {Rows: {
        modelBinding: {modelId: 'MODEL', modelName: 'Rows'},
        views: {default: {page: 2, pageSize: 75, queryConfig: {pagination: 'paged', allPages: true}}},
      }}, resourceRelations: []},
    })
    const parsed = parseRuntimeDataSetPlanFile(buildRuntimeDataSetPlanText({
      scenarioId: 'SPACE',
      space: {rowid: 'SPACE', Name: 'Space'},
      models: [{rowid: 'MODEL', Name: 'Rows', MetaName: 'source_rows', Type: '数据库表'}],
      fields: [],
      relations: [],
      scenarioConfig: {scenarioId: 'SPACE', tables: {Rows: {
        modelBinding: {modelId: 'MODEL', modelName: 'Rows'},
        views: {default: {page: 2, pageSize: 75, queryConfig: {pagination: 'paged', allPages: true}}},
      }}, resourceRelations: []},
    }), 'SPACE')
    expect(plan.views[0]).toMatchObject({pagination: 'paged', allPages: true, page: 2, pageSize: 75})
    expect(parsed.views[0]).toMatchObject({pagination: 'paged', allPages: true, page: 2, pageSize: 75})
    expect(compileRuntimeDataSetPlan(parsed).metadata.tables['Rows']?.views['default']).toMatchObject({
      page: 2, pageSize: 75, queryConfig: {pagination: 'paged', allPages: true},
    })
  })

  it.each([
    ['emptyResult', null],
    ['omit', undefined],
    ['asNull', {field: 'parentId', operator: 'is-null'}],
  ] as const)('applies %s dependency empty-value policy', async (mode, expected) => {
    const dataSet = DataSet.fromRuntimeDataSetPlan(planText(mode))
    try {
      const parent = dataSet.getView('Parent', 'V_PARENT')
      const child = dataSet.getView('Child', 'V_CHILD')
      if (!parent || !child) throw Error('parent and child views required')
      child.bindQueryExecutor({executeQuery: async () => ({rows: [], total: 0,
        assertIdentity: () => undefined, rowKey: () => undefined,
        fieldAccess: () => ({read: 'visible', write: 'allowed', required: false,
          component: 'editable', writeMode: 'editable'}),
        readFieldAccess: () => 'visible', addActionState: () => 'hidden',
        editActionState: () => 'hidden', deleteActionState: () => 'hidden',
        createChildActionState: () => 'hidden', viewActionState: () => 'hidden',
      })})
      parent.bindQueryExecutor({executeQuery: async () => ({rows: [{ids: []}], total: 1,
        assertIdentity: () => undefined, rowKey: () => 'parent',
        fieldAccess: (_key, field) => ({read: field === 'ids' ? 'visible' : 'visible', write: 'allowed',
          required: false, component: 'editable', writeMode: 'editable'}),
        readFieldAccess: (_row, _field) => 'visible', addActionState: () => 'hidden',
        editActionState: () => 'hidden', deleteActionState: () => 'hidden',
        createChildActionState: () => 'hidden', viewActionState: () => 'hidden',
      })})
      await parent.refresh()
      parent.setCurrentRow(parent.rows[0]!)
      const cascade = dataSet.viewCascades?.[0]
      if (!cascade || cascade.kind === 'field') throw Error('query cascade required')
      expect(dataSet.resolveCascadeFilter(cascade)).toEqual(expected)
    } finally {dataSet.destroy()}
  })
})

describe('selection cascades in a reopened Dataset Plan',()=>{
  const link = {cascadeId: 'pick', parentTable: 'Orders', parentViewId: 'list',
    childTable: 'Orders', childViewId: 'branch', filterBindings: [{sourceField: 'id', targetField: 'parentId'}]}
  function linkedInput(viewCascades: unknown) {
    const input = treePlanInput({})
    const table = input.scenarioConfig.tables.Orders
    return {...input, scenarioConfig: {...input.scenarioConfig, viewCascades,
      tables: {Orders: {...table, views: {...table.views, list: {}}}}}}
  }

  it.each([
    {reason: 'missing target', links: [{...link, childViewId: 'gone'}]},
    {reason: 'missing source', links: [{...link, parentViewId: 'gone'}]},
    {reason: 'duplicate dependency', links: [link, link]},
    {reason: 'empty condition', links: [{...link, filterBindings: []}]},
    {reason: 'invalid list', links: {}},
  ])('rejects $reason before generating or publishing a cascade', ({links}) => {
    const input = linkedInput(links)
    expect(() => buildRuntimeDataSetPlan(input)).toThrow(/viewCascades/)
    expect(() => assertRuntimeDataSetPlanViewDefaults({...input, plan: buildRuntimeDataSetPlan(linkedInput([]))})).toThrow(/viewCascades/)
  })

  it.each([
    {reason: 'removed', links: []},
    {reason: 'target', links: [{...link, filterBindings: [{sourceField: 'id', targetField: 'hasChild'}]}]},
    {reason: 'source', links: [{...link, filterBindings: [{sourceField: 'parentId', targetField: 'parentId'}]}]},
    {reason: 'operator', links: [{...link, filterBindings: [{...link.filterBindings[0], operator: 'in'}]}]},
  ])('rejects an outdated query cascade after a change to $reason', ({links}) => {
    const plan = parseRuntimeDataSetPlanFile(buildRuntimeDataSetPlanText(linkedInput([link])))
    expect(() => assertRuntimeDataSetPlanViewDefaults({...linkedInput([link]), plan})).not.toThrow()
    expect(() => assertRuntimeDataSetPlanViewDefaults({...linkedInput(links), plan})).toThrow(/viewCascades/)
  })

  it.each([
    {
      kind: 'text operator',
      bindings: {filterBindings: [{sourceField: 'name', targetField: 'displayName', operator: 'contains'}]},
      expected: 'filterBindings[0].operator: Child@default.displayName 不支持 contains',
    },
    {
      kind: 'query input',
      bindings: {filterBindings: [], inputBindings: [{sourceField: 'id', target: 'queryContext.parentId'}]},
      expected: 'inputBindings: Child@default 不支持查询输入级联',
    },
    {
      kind: 'manual query trigger',
      bindings: {autoLoad: false, filterBindings: [{sourceField: 'id', targetField: 'parentId', operator: 'eq'}]},
      expected: 'autoLoad: Child@default 不支持手动查询级联',
    },
    {
      kind: 'conditional query trigger',
      bindings: {when: [{field: 'status', equals: 'READY'}], filterBindings: [{sourceField: 'id', targetField: 'parentId', operator: 'eq'}]},
      expected: 'when: Child@default 不支持条件查询级联',
    },
  ])('rejects a $kind cascade that Plan v1 cannot express', ({bindings, expected}) => {
    const build = () => buildRuntimeDataSetPlanText({
      scenarioId: 'SPACE',
      space: {rowid: 'SPACE', Name: 'Space'},
      models: [
        {rowid: 'M_PARENT', Name: 'Parent', MetaName: 'source_parent', Type: '数据库表'},
        {rowid: 'M_CHILD', Name: 'Child', MetaName: 'source_child', Type: '数据库表'},
      ],
      fields: [],
      relations: [],
      scenarioConfig: {
        scenarioId: 'SPACE',
        tables: {
          Parent: {modelBinding: {modelId: 'M_PARENT', modelName: 'Parent'}, views: {picked: {}}},
          Child: {modelBinding: {modelId: 'M_CHILD', modelName: 'Child'}, views: {default: {}}},
        },
        viewCascades: [{
          parentTable: 'Parent', parentViewId: 'picked',
          childTable: 'Child', childViewId: 'default',
          ...bindings,
        }],
      },
    })

    expect(build).toThrow(`RUNTIME_DATA_SET_PLAN_BUILD.viewCascades[0].${expected}`)
  })

  it.each(['implicit-selection','explicit-in','implicit-field'] as const)('sends the original condition for %s',async variant=>{
    const sourceField=variant==='implicit-field'?{sourceField:'id'}:{}
    const explicit=variant==='explicit-in'?{operator:'in' as const}:{}
    const text=buildRuntimeDataSetPlanText({
      scenarioId:'SPACE',
      space:{rowid:'SPACE',Name:'Space'},
      models:[
        {rowid:'M_PARENT',Name:'Parent',MetaName:'source_parent',Type:'数据库表'},
        {rowid:'M_CHILD',Name:'Child',MetaName:'source_child',Type:'数据库表'},
      ],
      fields:[
        {rowid:'P_KEY',dataModelId:'M_PARENT',type:'dataModel',Name:'id',FieldType:'varchar',IsOutput:1,IsPKey:1},
        {rowid:'C_KEY',dataModelId:'M_CHILD',type:'dataModel',Name:'id',FieldType:'varchar',IsOutput:1,IsPKey:1},
        {rowid:'C_PARENT',dataModelId:'M_CHILD',type:'dataModel',Name:'parentId',FieldType:'varchar',IsOutput:1,IsPKey:0},
      ],
      relations:[],
      scenarioConfig:{scenarioId:'SPACE',tables:{
        Parent:{modelBinding:{modelId:'M_PARENT',modelName:'Parent'},views:{picked:{}}},
        Child:{modelBinding:{modelId:'M_CHILD',modelName:'Child'},views:{default:{}}},
      },viewCascades:[{
        parentTable:'Parent',parentViewId:'picked',childTable:'Child',childViewId:'default',
        filterBindings:[{targetField:'parentId',...sourceField,...explicit}],
        inputBindings: [],
      }]},
    })
    const dataSet=DataSet.fromRuntimeDataSetPlan(text)
    try{
      const parent=dataSet.getView('Parent','picked'),child=dataSet.getView('Child','default')
      if(!parent||!child)throw new Error('Expected both formal views')
      const readAccess={
        assertIdentity:()=>undefined,rowKey:(row:Readonly<Record<string,unknown>>)=>row['id'],
        fieldAccess:()=>({read:'visible' as const,write:'denied' as const,required:false,
          component:'readonly' as const,writeMode:'readonly' as const}),
        readFieldAccess:()=> 'visible' as const,
        addActionState:()=> 'hidden' as const,editActionState:()=> 'hidden' as const,deleteActionState:()=> 'hidden' as const,
        createChildActionState:()=> 'hidden' as const,viewActionState:()=> 'hidden' as const,
      }
      const sent:unknown[]=[]
      parent.bindQueryExecutor({executeQuery:async()=>({...readAccess,rows:[{id:'A'},{id:'B'},{id:'C'}],total:3})})
      child.bindQueryExecutor({executeQuery:async(_view,params)=>{
        sent.push(params.filter)
        return {...readAccess,rows:[{id:'child',parentId:'A'}],total:1}
      }})
      await parent.refresh()
      expect(parent.rows.map(row=>row['id'])).toEqual(['A','B','C'])
      const [first,second]=parent.rows
      if(!first||!second)throw new Error('Expected originally queried selection')
      parent.setCurrentRow(first)
      parent.setSelectedRows([first,second])
      await child.refresh()
      const expected=variant==='implicit-field'
        ?{field:'parentId',operator:'eq',value:'A'}
        :{field:'parentId',operator:'in',value:['A','B']}
      expect(sent.at(-1)).toEqual(expected)
      expect(child.rows[0]?.['id']).toBe('child')
      if(variant!=='implicit-field'){
        const dispatched=sent.length
        parent.setSelectedRows([])
        await child.refresh()
        expect(sent).toHaveLength(dispatched)
        expect(child.rows).toEqual([])
      }
    }finally{dataSet.destroy()}
  })
})

it('preserves the formal receipt policy through publication and rejects mismatched or weakened plans',()=>{
  const input=treePlanInput({})
  const table=input.scenarioConfig.tables.Orders
  const source={...input,scenarioConfig:{...input.scenarioConfig,tables:{Alias:{...table,crudConfig:{requireOriginalReceipt:true}}}}}
  const plan=parseRuntimeDataSetPlanFile(buildRuntimeDataSetPlanText(source))
  expect(compileRuntimeDataSetPlan(plan).metadata.tables['Orders']?.crudConfig).toEqual({requireOriginalReceipt:true})
  expect(()=>assertRuntimeDataSetPlanViewDefaults({...source,plan:buildRuntimeDataSetPlan(input)})).toThrow('原回执策略')
  expect(()=>assertRuntimeDataSetPlanViewDefaults({...input,plan})).toThrow('原回执策略')
  const invalid={...plan,models:plan.models.map(model=>({...model,crudConfig:{requireOriginalReceipt:false}}))}
  expect(()=>parseRuntimeDataSetPlanFile(JSON.stringify(invalid))).toThrow('requireOriginalReceipt')
})

it('checks model endpoint and policy parity before publishing a runtime plan', () => {
  const input = treePlanInput({})
  const table = input.scenarioConfig.tables.Orders
  const configured = {...table, api:{create:{url:'/api/create'},delete:{url:'/api/delete'}}, crudConfig:{timeout:2100}}
  const source = {...input,scenarioConfig:{...input.scenarioConfig,tables:{Orders:configured}}}
  const plan = parseRuntimeDataSetPlanFile(buildRuntimeDataSetPlanText(source))
  expect(plan.models[0]?.api).toMatchObject(configured.api)
  expect(() => assertRuntimeDataSetPlanViewDefaults({...source,plan:buildRuntimeDataSetPlan(input)})).toThrow('请求配置')
  expect(() => buildRuntimeDataSetPlan({...source,scenarioConfig:{...source.scenarioConfig,
    tables:{Orders:configured,Alias:table}}})).toThrow('请求配置冲突')
  for (const config of [{crudConfig:{retryCount:1}}, {crudConfig:{validateData:false}}, {api:{update:{method:'GET',url:'/api/edit'}}}]) {
    expect(()=>parseRuntimeDataSetPlanFile(JSON.stringify({...plan,models:plan.models.map(model=>({...model,...config}))})))
      .toThrow('SPARK_SAVE_CONFIG')
    expect(()=>buildRuntimeDataSetPlan({...source,scenarioConfig:{...source.scenarioConfig,tables:{Orders:{...table,...config}}}}))
      .toThrow('SPARK_SAVE_CONFIG')
  }
})
