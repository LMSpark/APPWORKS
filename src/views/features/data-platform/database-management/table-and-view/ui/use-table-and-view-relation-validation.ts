/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-relation-validation
 * 职责：表关系保存前的预检：编辑会话与目标一致性、校验快照比对、端点与物理字段的正式目录读取、原关系表达式的字段引用核对。
 * 边界：预检只读正式命名视图并以快照比对发现目标漂移；任何不一致、缺失、不可读或迟到返回都抛出明确错误，保留当前草稿，不自动修正或重发。
 * AI用途：保存关系时报“关系端点…已变化/不一致/不可读”、表达式被判定无法安全编辑或预检期间目标切换时从这里入手。
 */
import {DataViewFilter, DataViewFilterCodec, RequestState} from '@spark-appworks/spark-data'
import type {DataColumn, DataRow, DataSet, DataView} from '@spark-appworks/spark-data'
import {text as relationText} from '@/platform-adapters/wire-text-shared'
import {
  DATABASE_CATALOG_FIELD_MODEL,
  DATABASE_CATALOG_RELATION_ENDPOINT_VIEW,
  DATABASE_CATALOG_RELATION_FIELD_VIEW,
  DATABASE_CATALOG_TABLE_MODEL,
} from '@/platform-adapters/resources/database/catalog/table-view'
import {
  type DatabaseCatalogRelationSession,
  type DatabaseCatalogTableContext,
  databaseCatalogRelationAssertSession,
  databaseCatalogRelationInferRole,
} from '@/platform-adapters/resources/database/catalog/relation/form-ops'
import type {TableAndViewProjection} from './use-table-and-view-projection'
import type {TableAndViewState} from './use-table-and-view-state'

/** 关系预检输入：共享页面状态与投影。 */
export type TableAndViewRelationValidationOptions = Readonly<{
  /** 数据库目录与当前编辑目标共享的页面状态。 */
  state: TableAndViewState
  /** 把已读目录状态映射为页面展示内容。 */
  projection: TableAndViewProjection
}>

/** 核对关系编辑会话与原数据空间、视图及当前表的身份。 */
type RelationSessionMatchOptions = Readonly<{
  /** 保留当前关系及其查询基线的编辑会话。 */
  session: DatabaseCatalogRelationSession
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView
  /** 限定关系编辑所属的数据库表。 */
  context: DatabaseCatalogTableContext
}>

/** 生成待保存快照所需的原行视图、会话、当前表和选择代次。 */
type RelationSnapshotOptions = Readonly<{
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView
  /** 保留当前关系及其查询基线的编辑会话。 */
  session: DatabaseCatalogRelationSession
  /** 限定关系编辑所属的数据库表。 */
  context: DatabaseCatalogTableContext
  /** 标识当前选中对象及其切换状态。 */
  selection: number
}>

/** 异步预检后用于比对原关系草稿的快照与读取范围。 */
type RelationSnapshotAssertOptions = RelationSnapshotOptions & Readonly<{
  /** 提交时应仍然匹配的原选择。 */
  expected: string
}>

/** 正式端点和字段预检所用的数据空间、关系行和选择范围。 */
type RelationValidateOptions = Readonly<{
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 持有当前查询与编辑状态的视图实例。 */
  view: DataView
  /** 保留当前关系及其查询基线的编辑会话。 */
  session: DatabaseCatalogRelationSession
  /** 限定关系编辑所属的数据库表。 */
  context: DatabaseCatalogTableContext
  /** 标识当前选中对象及其切换状态。 */
  selection: number
}>

/** 核对关系表达式所需的主从表名、物理字段及已映射类型的从表字段。 */
type RelationExpressionReferenceOptions = Readonly<{
  /** 关联父子表的完整过滤条件。 */
  expression: string
  /** 关系中被匹配的子表。 */
  childTable: string
  /** 提供关联值的父表。 */
  parentTable: string
  /** 子表可供引用的字段名称。 */
  childNames: ReadonlySet<string>
  /** 已有明确映射的子表字段集合。 */
  mappedChildNames: ReadonlySet<string>
  /** 允许从父表引用的字段名称。 */
  parentNames: ReadonlySet<string>
}>

const relationValidationFields = ['pkdbid', 'pktbid', 'pktable', 'fkdbid', 'fktbid', 'fktable', 'RelshipExp', 'IsCascadeDeletion'] as const

function sameTableContext(left: DatabaseCatalogTableContext | undefined, right: DatabaseCatalogTableContext): boolean {
  return left?.tableId === right.tableId && left.dbId === right.dbId && left.tableName === right.tableName
}

function relationExpressionColumnType(value: unknown): DataColumn['type'] | undefined {
  const type = relationText(value).toUpperCase()
  if (['INT', 'INTEGER', 'BIGINT', 'SMALLINT', 'TINYINT', 'DECIMAL', 'NUMERIC', 'FLOAT', 'REAL', 'DOUBLE', 'NUMBER'].includes(type)) return 'number'
  if (['BIT', 'BOOL', 'BOOLEAN'].includes(type)) return 'boolean'
  if (['DATETIME', 'DATETIME2', 'TIMESTAMP', 'TIMESTAMP WITH TIME ZONE'].includes(type)) return 'datetime'
  if (type === 'DATE') return 'date'
  if (['TIME', 'TIME WITHOUT TIME ZONE'].includes(type)) return 'time'
  if (['CHAR', 'NCHAR', 'VARCHAR', 'NVARCHAR', 'TEXT', 'NTEXT', 'STRING'].includes(type)) return 'string'
  return undefined
}

function expressionReferenceError(options: RelationExpressionReferenceOptions): string {
  const {expression, childTable, parentTable, childNames, mappedChildNames, parentNames} = options
  try {
    const tree = DataViewFilterCodec.parseStored(expression)?.toJSON()
    if (!tree) return '关系表达式无法按 SPARK 条件格式解析；原值保留，请显式处理'
    const visit = (node: unknown): string => {
      if (typeof node !== 'object' || node === null) return '关系表达式节点无效；原值保留'
      if ('logic' in node) {
        const filters = 'filters' in node ? node.filters : undefined
        if (!Array.isArray(filters)) return '关系表达式分组无效；原值保留'
        for (const child of filters) {const problem = visit(child); if (problem) return problem}
        return ''
      }
      const field = 'field' in node ? node.field : undefined
      if (typeof field !== 'string' || !field.startsWith(`${childTable}.`)) {
        return '原关系表达式的从表字段不属于当前端点；原值保留，请核对或显式编辑'
      }
      const childField = field.slice(childTable.length + 1)
      if (!childNames.has(childField)) return '原关系表达式的从表字段不属于当前端点；原值保留，请核对或显式编辑'
      if (!mappedChildNames.has(childField)) return `原关系表达式引用字段 ${field}，其字段类型未映射（正式 DataType 无法映射）；原值保留，暂不能安全编辑`
      const value = 'value' in node ? node.value : undefined
      if (typeof value === 'object' && value !== null && 'Type' in value && value['Type'] === 'GetTableField') {
        const related = 'Field' in value ? value['Field'] : undefined
        if (typeof related !== 'string' || !related.startsWith(`${parentTable}.`) || !parentNames.has(related.slice(parentTable.length + 1))) {
          return '原关系表达式引用的主表字段不属于当前端点；原值保留，请核对或显式编辑'
        }
      }
      return ''
    }
    return visit(tree)
  } catch {
    return '原关系表达式无法按 SPARK 条件格式解析；原值保留，请切换端点或显式处理'
  }
}

/** 创建关系预检簇。 */
export function useTableAndViewRelationValidation(options: TableAndViewRelationValidationOptions) {
  const {dataSet, relationView, relationSession, tableDesignOpen, generations} = options.state
  const {selectedTableContext} = options.projection
  function relationSessionMatches(matchOptions: RelationSessionMatchOptions): boolean {
    const {session, dataSet: ds, view, context} = matchOptions
    return dataSet.value === ds && relationView.value === view && relationSession.value === session
      && sameTableContext(selectedTableContext.value, context) && tableDesignOpen.value
  }
  function relationValidationSnapshot(snapshotOptions: RelationSnapshotOptions): string {
    const {view, session, context, selection} = snapshotOptions
    const row = databaseCatalogRelationAssertSession(view, session, context)
    return JSON.stringify({rowId: session.rowid, mode: session.mode, currentRole: session.currentRole,
      context: session.context, selection, queryIdentity: session.queryIdentity,
      values: relationValidationFields.map(field => [field, Object.hasOwn(row, field), row[field]])})
  }
  function assertRelationValidationSnapshot(assertOptions: RelationSnapshotAssertOptions): DataRow {
    const {view, session, context, selection, expected} = assertOptions
    const row = databaseCatalogRelationAssertSession(view, session, context)
    if (relationValidationSnapshot({view, session, context, selection}) !== expected) {
      throw new Error('关系端点或表达式在校验期间已变化；当前草稿保留，请重新保存')
    }
    return row
  }
  async function validateRelationBeforeSave(validateOptions: RelationValidateOptions): Promise<() => void> {
    const {dataSet: ds, view, session, context, selection} = validateOptions
    const row = databaseCatalogRelationAssertSession(view, session, context)
    const patch = view.getEditingPatch(session.rowid) ?? {}
    const requiresValidation = session.mode === 'add' || relationValidationFields.some(field => Object.hasOwn(patch, field))
    const snapshot = relationValidationSnapshot({view, session, context, selection})
    const assertDraft = () => assertRelationValidationSnapshot({view, session, context, selection, expected: snapshot})
    if (!requiresValidation) return assertDraft

    const parentId = relationText(row['pktbid']), childId = relationText(row['fktbid'])
    const parentDbId = relationText(row['pkdbid']), childDbId = relationText(row['fkdbid'])
    const parentName = relationText(row['pktable']), childName = relationText(row['fktable'])
    if (!parentId || !childId || parentId === childId || !parentDbId || !childDbId || !parentName || !childName) {
      throw new Error('关系必须配置两个不同且完整的物理表端点')
    }
    const inferredRole = databaseCatalogRelationInferRole(context, row)
    if (inferredRole !== session.currentRole) throw new Error('关系当前表端点已变化，请重新打开后再保存')

    const endpoints = ds.getView(DATABASE_CATALOG_TABLE_MODEL, DATABASE_CATALOG_RELATION_ENDPOINT_VIEW)
    if (!endpoints) throw new Error('缺少关系端点正式目录查询')
    if (endpoints.requestState === RequestState.Loading) throw new Error('关系端点目录正在读取，暂不能保存')
    const endpointFilter = DataViewFilter.condition({field: endpoints.primaryKey, operator: 'in', value: [parentId, childId]})
    await endpoints.setFilter(endpointFilter.toJSON())
    if (endpoints.loadingError || endpoints.requestState !== RequestState.Loaded) throw new Error('关系端点目录未能完成读取')
    if (!relationSessionMatches({session, dataSet: ds, view, context}) || generations.selection !== selection) throw new Error('关系端点查询返回时编辑目标已变化')
    assertRelationValidationSnapshot({view, session, context, selection, expected: snapshot})
    const endpointRows = endpoints.rows.filter(endpoint => {
      const id = endpoints.getPkKey(endpoint)
      return id === parentId || id === childId
    })
    if (!endpoints.isCompleteResult(2) || endpointRows.length !== 2
      || endpointRows.some(endpoint => ['rowid', 'dbid', 'tblname'].some(field => endpoints.fieldAccess(endpoint, field).read !== 'visible'))) {
      throw new Error('关系端点目录缺失、重复或不可读')
    }
    const parent = endpointRows.find(endpoint => endpoints.getPkKey(endpoint) === parentId)
    const child = endpointRows.find(endpoint => endpoints.getPkKey(endpoint) === childId)
    if (!parent || !child || relationText(parent['dbid']) !== parentDbId || relationText(parent['tblname']) !== parentName
      || relationText(child['dbid']) !== childDbId || relationText(child['tblname']) !== childName) {
      throw new Error('关系端点身份、数据库或物理表名与正式目录不一致')
    }
    const currentEndpoint = inferredRole === 'master' ? parent : child
    if (endpoints.getPkKey(currentEndpoint) !== context.tableId
      || relationText(currentEndpoint['dbid']) !== context.dbId
      || relationText(currentEndpoint['tblname']) !== context.tableName) {
      throw new Error('当前表与关系端点目录不一致')
    }

    const endpointChecks = endpointRows.map(endpoint => endpoints.captureReadRow(endpoint, ['rowid', 'dbid', 'tblname']))
    const fields = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_RELATION_FIELD_VIEW)
    if (!fields) throw new Error('缺少关系端点物理字段查询')
    if (fields.requestState === RequestState.Loading) throw new Error('关系端点字段正在读取，暂不能保存')
    const fieldFilter = DataViewFilter.condition({field: 'tblid', operator: 'in', value: [parentId, childId]})
    await fields.setFilter(fieldFilter.toJSON())
    if (fields.loadingError || fields.requestState !== RequestState.Loaded || !fields.isCompleteResult()) {
      throw new Error('关系端点字段目录未完整读取')
    }
    if (!relationSessionMatches({session, dataSet: ds, view, context}) || generations.selection !== selection) {
      throw new Error('关系端点字段返回时编辑目标已变化')
    }
    const currentRow = assertDraft()
    if (fields.rows.some(field => ['tblid', 'enname', 'DataType'].some(name => fields.fieldAccess(field, name).read !== 'visible'))) {
      throw new Error('关系端点字段目录不可读')
    }
    const parentFieldNames = new Set(fields.rows.filter(field => relationText(field['tblid']) === parentId)
      .map(field => relationText(field['enname'])).filter(Boolean))
    const childFieldNames = new Set(fields.rows.filter(field => relationText(field['tblid']) === childId)
      .map(field => relationText(field['enname'])).filter(Boolean))
    const childMappedFieldNames = new Set(fields.rows.filter(field => relationText(field['tblid']) === childId
      && relationExpressionColumnType(field['DataType']) !== undefined)
      .map(field => relationText(field['enname'])).filter(Boolean))
    if (!parentFieldNames.size || !childFieldNames.size) throw new Error('关系端点未返回可读物理字段')
    const expression = currentRow['RelshipExp']
    if (expression !== undefined && expression !== null && expression !== '') {
      if (typeof expression !== 'string') throw new Error('关系表达式不是已核实的 SPARK JSON 文本')
      const expressionError = expressionReferenceError({expression, childTable: childName, parentTable: parentName,
        childNames: childFieldNames, mappedChildNames: childMappedFieldNames, parentNames: parentFieldNames})
      if (expressionError) throw new Error(expressionError)
    }
    const fieldChecks = fields.rows.map(field => fields.captureReadRow(field, ['tblid', 'enname', 'DataType']))
    return () => {
      assertDraft()
      try {
        for (const check of endpointChecks) check()
        for (const check of fieldChecks) check()
      } catch (cause) {
        throw new Error('关系端点或物理字段查询已变化，请重新核对后保存', {cause})
      }
    }
  }
  return {
    /** 比较两次选择是否仍对应同一张表。 */
    sameTableContext,
      /** 取得界面展示的关系说明。 */
      relationText,
      /** 解析参与关系比较的字段类型。 */
      relationExpressionColumnType,
      /** 检查关系表达式中是否存在失效引用。 */
      expressionReferenceError,
      /** 检查当前目标与原关系会话是否匹配。 */
      relationSessionMatches,
    /** 校验结束后检查关系会话与选择是否仍一致。 */
    assertRelationValidationSnapshot,
      /** 保存前核验关系两端与字段引用。 */
      validateRelationBeforeSave,
  }
}

/** 关系预检簇的返回形状。 */
export type TableAndViewRelationValidation = ReturnType<typeof useTableAndViewRelationValidation>
