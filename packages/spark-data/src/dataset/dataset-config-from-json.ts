/**
 * @module @spark-appworks/spark-data:dataset-config-from-json
 * 职责：从配置文档和运行计划生成数据集构造输入。
 * 边界：归一化只处理声明，不创建查询权限或服务回执。
 * AI用途：核对场景表与命名视图如何进入数据集。
 */
import type {
  DataColumn,
  ColumnType,
  TableMetadata,
  DataResourceRelationInput,
  DataViewCascade,
  DataViewQueryCascade,
  DataSetSaveChangesConfig,
  DataSetMetadata,
} from '../types'
import { isRecord } from '@spark-appworks/spark-utils'
import { normalizeScenarioId } from '../metadata'
import { ResourceRelationDefinition } from '../query/resource-relation-definition'
import { DataViewFieldCascadeDefinition } from '../strategies/cascade/field-cascade-definition'
import { DataViewQueryCascadeInputs } from '../strategies/cascade/query-cascade-inputs'

/** 用表定义、资源关系和视图级联描述一个数据集的装配方式，可标明所属场景与版本。 */
export type DataSetConfig = {
  /** 还原数据集时使用的名称，场景身份由 scenarioId 单独提供。 */
  dataSetName: string
  /** SPARK 场景身份。 */
  scenarioId?: string | undefined
  /** 按场景内部表键组织的表定义集合，每表保存自己的列和视图配置。 */
  tables: Record<string, TableMetadata>
  /** 读取历史结构时用于区分元数据格式的版本号。 */
  schemaVersion?: number | undefined
  /** 资源之间稳定的过滤关系，与视图查询和字段赋值级联分别声明。 */
  resourceRelations?: DataResourceRelationInput[] | undefined
  /** 按命名视图声明查询或字段值联动，不能根据资源关系自动推断。 */
  viewCascades?: DataViewCascade[] | undefined
  /** 本次数据集内容对应的版本号，与结构格式版本分开。 */
  version?: number | undefined
  /** 与此数据集配置关联的页面标识。 */
  pageId?: string | undefined
  /** 数据集提交变更时采用的保存配置。 */
  saveChanges?: DataSetSaveChangesConfig | undefined
  /** 随数据集元数据保存的设计布局。 */
  layout?: DataSetMetadata['layout'] | undefined
}

/** @internal 从未知值推断列类型 */
export function inferColumnType(v: unknown): ColumnType {
  if (typeof v === 'number') return 'number'
  if (typeof v === 'boolean') return 'boolean'
  if (v === null) return 'string'
  if (typeof v === 'object') return 'object'
  return 'string'
}

/** @internal 从对象的键推断列配置（fromJson 内部复用，避免两处重复 Object.keys.map） */
export function inferColumnsFromRecord(obj: Record<string, unknown>): DataColumn[] {
  return Object.keys(obj).map(n => ({ name: n, type: inferColumnType(obj[n]), label: n }))
}

function normalizePageDataTableMetadata(
  tableName: string,
  table: Omit<TableMetadata, 'tableName'> & { tableName?: string },
): TableMetadata {
  return {
    ...table,
    tableName: typeof table.tableName === 'string' && table.tableName.trim() !== ''
      ? table.tableName
      : tableName,
  }
}

export function dataSetAsRecord(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null
}

export function dataSetPickFirstString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : undefined
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === 'string') {
        const trimmed = item.trim()
        if (trimmed.length > 0) return trimmed
      }
    }
  }
  return undefined
}

export function resolveRouteTemplateParams(routeLike: unknown): {
  tenantId?: string
  projectId?: string
} {
  const routeRecord = dataSetAsRecord(routeLike)
  const paramsRecord = dataSetAsRecord(routeRecord?.['params'])
  const queryRecord = dataSetAsRecord(routeRecord?.['query'])

  const tenantId =
    dataSetPickFirstString(paramsRecord?.['tenantId'])
    ?? dataSetPickFirstString(paramsRecord?.['tenant'])
    ?? dataSetPickFirstString(queryRecord?.['tenantId'])
    ?? dataSetPickFirstString(queryRecord?.['tenant'])
  const projectId =
    dataSetPickFirstString(paramsRecord?.['projectId'])
    ?? dataSetPickFirstString(paramsRecord?.['project'])
    ?? dataSetPickFirstString(queryRecord?.['projectId'])
    ?? dataSetPickFirstString(queryRecord?.['project'])

  const result: { tenantId?: string; projectId?: string } = {}
  if (tenantId !== undefined) result.tenantId = tenantId
  if (projectId !== undefined) result.projectId = projectId
  return result
}

function isTableMetadataInput(value: unknown): value is Omit<TableMetadata, 'tableName'> & { tableName?: string } {
  const record = dataSetAsRecord(value)
  return record !== null
    && Array.isArray(record['columns'])
    && isRecord(record['views'])
    && isRecord(record['views']['default'])
}

function normalizeTableMap(rawTables: unknown): Record<string, TableMetadata> {
  if (!isRecord(rawTables)) {
    throw new Error('DataSet.fromJson: tables 必须是对象')
  }

  const normalizedTables: Record<string, TableMetadata> = {}
  for (const [tableName, table] of Object.entries(rawTables)) {
    if (!isTableMetadataInput(table)) {
      throw new Error(`DataSet.fromJson: 表 "${tableName}" 缺少 columns 或 views.default`)
    }
    normalizedTables[tableName] = normalizePageDataTableMetadata(tableName, table)
  }
  return normalizedTables
}

function isDataResourceRelation(value: unknown): value is DataResourceRelationInput {
  const record = dataSetAsRecord(value)
  return record !== null
    && typeof record['parentTable'] === 'string'
    && typeof record['childTable'] === 'string'
}

function readResourceRelations(value: unknown): DataResourceRelationInput[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || !value.every(isDataResourceRelation)) {
    throw new Error('DataSet.fromJson: resourceRelations 必须是 DataResourceRelation 数组')
  }
  return value
}

function isDataViewQueryCascade(value: unknown): value is DataViewQueryCascade {
  const record = dataSetAsRecord(value)
  return record !== null
    && (record['kind'] === undefined || record['kind'] === 'query')
    && !Object.hasOwn(record, 'dependencyType')
    && typeof record['parentTable'] === 'string'
    && typeof record['parentViewId'] === 'string'
    && typeof record['childTable'] === 'string'
    && typeof record['childViewId'] === 'string'
    && Array.isArray(record['filterBindings'])
    && (record['filterBindings'].length > 0 || Array.isArray(record['inputBindings']))
    && record['filterBindings'].every((binding) => {
      const bindingRecord = dataSetAsRecord(binding)
      return bindingRecord !== null
        && (bindingRecord['sourceField'] === undefined || (typeof bindingRecord['sourceField'] === 'string'
          && bindingRecord['sourceField'].trim() !== ''))
        && typeof bindingRecord['targetField'] === 'string'
        && bindingRecord['targetField'].trim() !== ''
    })
}

function readViewCascades(value: unknown): DataViewCascade[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value)) {
    throw new Error('DataSet.fromJson: viewCascades 必须是 DataViewCascade 数组')
  }
  const cascades = value.map((item: unknown): DataViewCascade => {
    if (isRecord(item) && item['kind'] === 'field') return DataViewFieldCascadeDefinition.parse(item)
    if (isDataViewQueryCascade(item)) return item
    throw new Error('DataSet.fromJson: viewCascades 必须是 DataViewCascade 数组')
  })
  DataViewFieldCascadeDefinition.validateAll(cascades)
  DataViewQueryCascadeInputs.validateAll(cascades)
  return cascades
}

function isSaveChangesConfig(value: unknown): value is DataSetSaveChangesConfig {
  const record = dataSetAsRecord(value)
  if (record === null) return false
  const mode = record['mode']
  if (mode !== undefined && mode !== 'perView' && mode !== 'transaction') return false
  const transaction = record['transaction']
  if (transaction === undefined) return true
  const transactionRecord = dataSetAsRecord(transaction)
  const endpoint = dataSetAsRecord(transactionRecord?.['endpoint'])
  return endpoint !== null && typeof endpoint['url'] === 'string'
}

function readSaveChangesConfig(value: unknown): DataSetSaveChangesConfig | undefined {
  if (value === undefined) return undefined
  if (!isSaveChangesConfig(value)) {
    throw new Error('DataSet.fromJson: saveChanges 配置无效')
  }
  return value
}

function isDataSetLayout(value: unknown): value is DataSetMetadata['layout'] {
  const record = dataSetAsRecord(value)
  if (record === null) return false
  const edges = record['unboundEdges']
  if (edges !== undefined && (!isRecord(edges) || !Object.entries(edges).every(([id, edge]) => id.trim() === id && !!id
    && isRecord(edge) && Object.keys(edge).every(key => ['source', 'target'].includes(key))
    && ['source', 'target'].every(key => typeof edge[key] === 'string' && !!edge[key] && edge[key].trim() === edge[key])))) return false
  return ['tablePositions', 'modelPositions', 'unboundNodes'].every(key => {
    const positions = record[key]
    if (positions === undefined) return true
    if (!isRecord(positions)) return false
    return Object.entries(positions).every(([id, item]) => {
      const position = dataSetAsRecord(item)
      return position !== null && typeof position['x'] === 'number' && typeof position['y'] === 'number'
        && (key === 'tablePositions' || id.trim() === id && !!id && Number.isFinite(position['x']) && Number.isFinite(position['y']))
        && (key !== 'unboundNodes' || typeof position['label'] === 'string' && !!position['label'].trim()
          && Object.keys(position).every(field => ['label', 'x', 'y'].includes(field)))
    })
  })
}

function readDataSetLayout(value: unknown): DataSetMetadata['layout'] | undefined {
  if (value === undefined) return undefined
  if (!isDataSetLayout(value)) {
    throw new Error('DataSet.fromJson: layout 配置无效')
  }
  return value
}

export function buildCanonicalDataSetConfig(rawJson: Record<string, unknown>): DataSetConfig {
  const dataSetName = typeof rawJson['dataSetName'] === 'string' && rawJson['dataSetName'].trim() !== ''
    ? rawJson['dataSetName']
    : 'PageDataSet'

  const config: DataSetConfig = {
    dataSetName,
    tables: normalizeTableMap(rawJson['tables']),
  }

  const scenarioId = normalizeScenarioId(rawJson['scenarioId'])
  if (scenarioId !== undefined) config.scenarioId = scenarioId

  const resourceRelations = readResourceRelations(rawJson['resourceRelations'])
  if (resourceRelations !== undefined) config.resourceRelations = resourceRelations.map(relation =>
    ResourceRelationDefinition.normalize(relation, config.tables))

  const viewCascades = readViewCascades(rawJson['viewCascades'])
  if (viewCascades !== undefined) config.viewCascades = viewCascades

  if (typeof rawJson['schemaVersion'] === 'number') config.schemaVersion = rawJson['schemaVersion']
  if (typeof rawJson['version'] === 'number') config.version = rawJson['version']
  if (typeof rawJson['pageId'] === 'string') config.pageId = rawJson['pageId']

  const saveChanges = readSaveChangesConfig(rawJson['saveChanges'])
  if (saveChanges !== undefined) config.saveChanges = saveChanges

  const layout = readDataSetLayout(rawJson['layout'])
  if (layout !== undefined) config.layout = layout

  return config
}