import {
  DataViewFilter, formalSourcePrimaryKey, resolveFormalFields, resolveFormalPrimaryKey,
  resolveFormalTableResource, type DataSpaceRuntimeApi, type FormalModelDescriptor, type FormalModelField,
} from '@spark-appworks/spark-data'

/** 使用部署方提供的正式元数据场景。回调须同时复核本人执行域与原发布版本。 */
export type RuntimeModelRequest = Readonly<{
  api: Pick<DataSpaceRuntimeApi, 'query'>
  designScenarioId: string
  dataSpaceId: string
  modelId: string
  metaName: string
  assertCurrent: () => void
}>

type RecordValues = Readonly<Record<string, unknown>>
type Selection = Readonly<{
  table: string
  where: Readonly<Record<string, string>>
  columns: readonly string[]
  unique?: boolean
}>

/** 只向上交付逐行许可的声明值。大小写别名不能掩盖冲突或不可读列。 */
function text(value: unknown, key: string): string {
  if (typeof value !== 'string' || !value.trim() || value.trim() !== value) throw new Error(`无效正式字段：${key}`)
  return value
}

function flag(value: unknown): boolean {
  if (value === 1 || value === '1' || value === true) return true
  if (value === 0 || value === '0' || value === false) return false
  throw new Error('正式标记无效')
}

async function readSelection(input: RuntimeModelRequest, selection: Selection): Promise<readonly RecordValues[]> {
  const {table, where, columns, unique} = selection
  const filter = DataViewFilter.group({logic: 'and', filters: Object.entries(where).map(([field, value]) =>
    ({field, value, operator: 'eq'}))})
  const keys = new Set(['rowid', ...Object.keys(where), ...columns])
  const ids = new Set<string>()
  const records: RecordValues[] = []
  const size = unique ? 2 : 200
  let total: number | undefined
  for (let index = 1; total === undefined || records.length < total; index++) {
    input.assertCurrent()
    const result = await input.api.query({scenarioId: input.designScenarioId, metaName: table},
      {filter, page: {index, size}, outputFieldMode: 'MODEL'})
    input.assertCurrent()
    const rows = result.rows
    if (!result.countReported || !Number.isSafeInteger(result.total) || result.total < 1
      || (unique && result.total !== 1) || (total !== undefined && total !== result.total)
      || rows.length !== Math.min(size, result.total - records.length)) {
      throw new Error(`正式元数据不完整或不唯一：${table}`)
    }
    total = result.total
    for (const row of rows) {
      const record: Record<string, unknown> = {}
      for (const key of keys) {
        const names = Object.keys(row).filter(name => name.toLowerCase() === key.toLowerCase())
        if (!names.length || names.some(name => result.readFieldAccess(row, name) !== 'visible'
          || row[name] !== row[names[0] ?? key])) throw new Error(`正式字段缺失、冲突或不可读：${key}`)
        record[key] = row[names[0] ?? key]
      }
      const id = text(record['rowid'], 'rowid')
      if (ids.has(id) || Object.entries(where).some(([key, expected]) => record[key] !== expected)) {
        throw new Error(`正式记录重复或归属不符：${table}`)
      }
      ids.add(id)
      records.push(Object.freeze(record))
    }
  }
  return records
}

async function one(input: RuntimeModelRequest, selection: Selection): Promise<RecordValues> {
  const [record] = await readSelection(input, {...selection, unique: true})
  if (!record) throw new Error('缺少正式记录')
  return record
}

function fieldFromRow(row: RecordValues, sourceKey: string): FormalModelField {
  const name = text(row['Name'], 'Name')
  const alias = row['AsName']
  const expression = row['ValueFun']
  const order = Number(row['Order'])
  return Object.freeze({
    id: text(row['rowid'], 'rowid'), modelId: text(row['dataModelId'], 'dataModelId'), name,
    canonicalName: alias === null || alias === undefined || alias === '' ? (name.toLowerCase() === 'rowid' ? 'rowid' : name) : text(alias, 'AsName'),
    type: text(row['FieldType'], 'FieldType'), primaryKey: name === sourceKey, output: flag(row['IsOutput']),
    computed: expression !== null && expression !== undefined && expression !== '' && expression !== 'null' && expression !== '""',
    description: '', order: Number.isSafeInteger(order) && order >= 0 ? order : 0,
    orderType: typeof row['OrderType'] === 'string' ? row['OrderType'] : '', raw: row,
  })
}

/** 从获准运行配置引导数据库表模型。来源键证明只用于映射，不授予写入或推断生成策略。 */
export async function resolveRuntimeModel(request: RuntimeModelRequest): Promise<FormalModelDescriptor> {
  const input = Object.freeze({...request})
  const {dataSpaceId, metaName, modelId} = input
  for (const id of [input.designScenarioId, dataSpaceId, metaName, modelId]) text(id, '模型定位')
  const space = await one(input, {table: 'Base_DataSet', where: {rowid: dataSpaceId}, columns: ['Name']})
  text(space['Name'], 'Name')
  const model = await one(input, {table: 'Base_DataModel', where: {dataSetId: dataSpaceId, Name: metaName},
    columns: ['MetaName', 'Type', 'DbId', 'PrimaryKeyFields', 'IsBusinessMain']})
  if (model['rowid'] !== modelId) throw new Error('模型身份不符')
  const sourceType = text(model['Type'], 'Type')
  const sourceName = text(model['MetaName'], 'MetaName')
  if (resolveFormalTableResource({sourceType, sourceName}).resourceType !== 'database-table') {
    throw new Error('当前引导入口仅接收数据库表')
  }
  const sourceId = text(model['DbId'], 'DbId')
  const table = await one(input, {table: 'View_TblList', where: {dbid: sourceId, tblname: sourceName}, columns: []})
  const sourceTableId = text(table['rowid'], 'rowid')
  const columns = await readSelection(input, {table: 'Base_TblField', where: {tblid: sourceTableId}, columns: ['enname', 'IsPKey']})
  const physical = columns.map(row => ({name: text(row['enname'], 'enname'), primaryKey: flag(row['IsPKey'])}))
  const key = formalSourcePrimaryKey(physical)
  if (!key || new Set(physical.map(field => field.name.toLowerCase())).size !== physical.length) {
    throw new Error('来源主键或列登记不唯一')
  }
  const fieldRows = await readSelection(input, {table: 'Base_DataModel_Field',
    where: {dataSetId: dataSpaceId, dataModelId: modelId, type: 'dataModel'},
    columns: ['Name', 'AsName', 'FieldType', 'IsOutput', 'ValueFun', 'Order', 'OrderType', 'Group', 'DISTINCT']})
  const fields = Object.freeze(fieldRows.map(row => fieldFromRow(row, key)))
  const declaration = model['PrimaryKeyFields'] ?? ''
  if (typeof declaration !== 'string') throw new Error('正式主键声明无效')
  const primaryKey = resolveFormalPrimaryKey({metaName, sourceType, fields}, declaration, {kind: 'source', name: key})
  const descriptor = Object.freeze({id: modelId, metaName, name: metaName, sourceType, sourceName, sourceId,
    sourceTableId, primaryKey, fields, businessMain: flag(model['IsBusinessMain']), raw: model})
  resolveFormalFields(descriptor)
  input.assertCurrent()
  return descriptor
}
