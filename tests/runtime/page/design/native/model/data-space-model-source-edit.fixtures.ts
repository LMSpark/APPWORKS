import {vi} from 'vitest'
import {dataSpacePageFixture} from '../data-space-page.fixture'

export const fixtures: ReturnType<typeof dataSpacePageFixture>[] = []

export const source = {type: 'table' as const, id: 'NEXT', name: 'NextOrders', description: '新来源', dbid: 'DB2', databaseName: 'new-database', providerId: ''}
export const field = {type: 'dataModel' as const, Name: 'rowid', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
  AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}

export const prepared = {source, model: {Type: '数据库表', MetaName: source.name, description: source.description, DbId: source.dbid, DbName: source.databaseName,
  JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: [field, {...field, Name: 'parentId', IsPKey: 0}, {...field, Name: 'extra', IsPKey: 0}]}
export async function setup(options: Parameters<typeof dataSpacePageFixture>[0] = {}) {
  type Reader = NonNullable<NonNullable<Parameters<typeof dataSpacePageFixture>[0]>['modelSources']>
  type Prepared = Awaited<ReturnType<Reader['prepare']>>
  const reader = {query: vi.fn(async (): Promise<Awaited<ReturnType<Reader['query']>>> => ({rows: [source], total: 1})), prepare: vi.fn(async (): Promise<Prepared> => structuredClone(prepared))}
  const f = dataSpacePageFixture({allowSourceEdit: true, modelSources: reader,
    sourceFields: [field, {...field, Name: 'parentId', IsPKey: 0}].map((row, i) => ({...row, rowid: `F${i + 1}`, dataModelId: 'M1'})), ...options})
  fixtures.push(f)
  const session = await f.open('A'), owner = session.getModelSourceEdit('M1')
  await owner.preview(source)
  return {f, session, owner, reader, writes: () => f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')}
}

export async function synchronize(options: Parameters<typeof dataSpacePageFixture>[0] = {}) {
  const result = await setup({allowFieldAdd: true, allowDelete: true, sourceFields: [
    {...field, rowid: 'F1', dataModelId: 'M1'},
    {...field, rowid: 'F2', dataModelId: 'M1', Name: 'removed', IsPKey: 0, IsOutput: 0},
    {...field, rowid: 'C1', dataModelId: 'M1', Name: 'computed', FieldType: '计算字段', IsPKey: 0},
  ], ...options})
  result.owner.discard()
  const bound = {...source, id: 'CURRENT', name: 'OrderSource', dbid: 'DB', databaseName: 'old-database'}
  result.reader.query.mockResolvedValue({rows: [bound], total: 1})
  result.reader.prepare.mockResolvedValue({...prepared, source: bound, model: {...prepared.model, MetaName: bound.name, DbId: bound.dbid, DbName: bound.databaseName},
    fields: [field, {...field, Name: 'newField', IsPKey: 0, IsOutput: 0}]})
  await result.owner.previewBoundSource()
  return result
}

export async function synchronizeInputs(type: 'interface' | 'logicView') {
  const bound = {...source, type, id: 'RESOURCE', name: 'OrderSource', dbid: '', providerId: 'PROVIDER'}
  const oldValue = ' {"Type":"GetConstValue","Value":false} '
  const input = {...field, type: 'inputParams' as const, IsPKey: 0, IsOutput: 0}
  const reader = {query: vi.fn(async () => ({rows: [bound], total: 1})), prepare: vi.fn(async () => ({source: bound,
    model: {...prepared.model, Type: type === 'interface' ? '接口' : '视图', MetaName: bound.name,
      DbId: type === 'interface' ? bound.providerId : bound.id},
    fields: [field, {...input, Name: 'existingArg'}, {...input, Name: 'newArg'}]}))}
  const f = dataSpacePageFixture({overviewOnly: true, deferDefinition: true, formalSourceInputs: true,
    allowSourceEdit: true, allowFieldAdd: true, modelSources: reader, businessRows: {Orders: [{rowid: 'ONE'}, {rowid: 'TWO'}]},
    sourceFields: [{...field, rowid: 'F1', dataModelId: 'M1'}, {...input, rowid: 'P1', dataModelId: 'M1', Name: 'existingArg', ValueFun: oldValue}]})
  fixtures.push(f); f.setModelValues({Type: type === 'interface' ? '接口' : '视图', DbId: type === 'interface' ? bound.providerId : bound.id})
  const session = await f.open('A'), owner = session.getModelSourceEdit('M1')
  await owner.previewBoundSource()
  return {f, session, owner, reader, oldValue, writes: () => f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')}
}
