/**
 * @module @spark-appworks/spark-reference-data:physical-source
 * 职责：从业务表目录取正式来源身份，选用前独立核原应用、库关系、对象和采用的列。
 * 边界：只读取目录元数据。数据库过滤由原模型执行，表的 dbid 不是输出列。目录结果不授予数据权限。
 * AI用途：整表绑定核全部列，字段引用只核所选输出。保留原键，不用名称或换算后的类型判断同版。
 */
import {RequestState, withQueryView, type DataRow, type DataSet, type DataView, type DataViewFilterTree} from '@spark-appworks/spark-data'

/** 已选物理对象的正式寻址条件。 */
type PhysicalPath = Readonly<{
  /** 当前实例的目录空间。 */
  source: DataSet
  /** 选中关系的正式库键。 */
  databaseId: string
  /** 物理名称，按服务的名称和别名规则查冲突。 */
  name: string
  /** 表或视图的正式登记键。 */
  id: string
  /** 表、视图不可互换。 */
  kind: 'Table' | 'View'
  /** 正式视图的 version。表及未标版的视图须明确传 null，不把更新时间当版本。 */
  viewVersion: number | null
  /** 每次读取前后复核原命令与执行域。 */
  check(): void
}>

/** 同一数据库的一组未注册候选，只在本次显式选择和本次读取权限下核定。 */
type RegistrationSelection = Readonly<{
  /** 表与视图分别按各自正式目录读取。 */
  kind: 'table'|'view'
  /** 本次选中的原数据库。 */
  databaseId:string
  /** 当前名单中明确勾选的物理对象名称。 */
  names: readonly string[]
}>

/** 选中列及其原目录键。 */
type SourceColumn = Readonly<{
  /** 字段登记键。 */
  id: string
  /** 正式物理列名。 */
  name: string
  /** 展示标题，未命名时使用列名。 */
  title: string
}>

/** 整表目标按原类型核对，避免业务映射转换将两种类型归入一类。 */
type TableColumn = SourceColumn & Readonly<{
  /** 目录返回的原始类型。 */
  dataType: string
}>

/** 从应用目录选中数据库关系的原始身份。 */
export type PhysicalSourceOrigin = Readonly<{
  /** 原应用主键。 */
  applicationId: string
  /** 原应用与库的正式关系。 */
  relationId: string
}>

/** 旧引用只保存库名和对象键。复核本次打开时解析出的库及可见关系，不指定默认应用。 */
type StoredDatabase = Readonly<{
  /** 当前解析的数据库正式键。 */
  databaseId: string
  /** 原查询的数据库名称。 */
  databaseName: string
  /** 本次完整查询中通往原库的所有关系。 */
  storedOrigins: readonly PhysicalSourceOrigin[]
}>

/** 引用选用时的关系与输出。已存引用只在本次打开的范围内核对。 */
type OutputPath = PhysicalPath & Readonly<{
  /** 正式库名。 */
  databaseName: string
  /** 从目录选用时确认的应用及库关系。 */
  origin?: PhysicalSourceOrigin
  /** 从已存引用恢复时保留的可见关系，不能以同库新关系替代。 */
  storedOrigins?: readonly PhysicalSourceOrigin[]
  /** 原宿主按表或视图选定的字段入口。 */
  fieldViewId: string
}>

/** 本次确认的物理目标。只保留用于比较的元数据，不持有行凭据。 */
type TableSelection = Readonly<{
  /** 应用正式键。 */
  applicationId: string
  /** 选择时可读的应用名称。 */
  applicationName: string
  /** 应用与数据库关系的原键。 */
  relationId: string
  /** 物理数据库键。 */
  databaseId: string
  /** 目录中的库名。 */
  databaseName: string
  /** 表登记键。 */
  id: string
  /** 物理表名。 */
  name: string
  /** 原表说明，未设置时为空。 */
  description: string
  /** 由宿主指定的原字段视图。 */
  fieldViewId: string
  /** 完整可读字段，不含任何业务记录。 */
  columns: readonly TableColumn[]
}>

/** 由原模型派生一次查询，只投影核对所需列。 */
type CatalogQuery = Readonly<{
  /** 查询入口。 */
  view: DataView
  /** 选用范围。 */
  filter: DataViewFilterTree
  /** 可读元数据列。 */
  fields: string[]
  /** 原命令有效性。 */
  check(): void
}>

function model(source: DataSet, table: string, id = 'default'): DataView {
  const view = source.getView(table, id)
  if (source.destroyed || !view || view.destroyed || view.dataTable?.modelBinding?.modelName !== table) {
    throw Error('物理来源缺少本次正式目录视图')
  }
  return view
}

function readable(view: DataView): void {
  if (view.loadingError) throw view.loadingError
  if (view.destroyed || view.requestState !== RequestState.Loaded || view.mutating || view.hasUnconfirmedSave
    || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) throw Error('物理来源必须来自已完成的正式查询，不能使用来源草稿')
  view.captureReadResult()()
}

function text(view: DataView, row: DataRow, field: string): string {
  const value: unknown = row[field]
  if (view.fieldAccess(row, field).read !== 'visible' || typeof value !== 'string' || !value.trim()) {
    throw Error(`物理来源缺少可读身份、名称或类型 ${field}`)
  }
  if (field === 'rowid' && view.getPkKey(row) !== value.trim()) throw Error('物理来源登记键与原查询不一致')
  return value.trim()
}

function description(view: DataView, row: DataRow, field: string): string {
  const access = view.fieldAccess(row, field).read
  if (access === 'masked') throw Error('物理来源标题不可读')
  const value: unknown = row[field]
  return access === 'visible' && typeof value === 'string' ? value.trim() : ''
}

function selected(view: DataView, current: boolean): DataRow {
  readable(view)
  const keys = view.getSelectedValues()
  const rows = view.rows.filter(row => view.getPkKey(row) === keys[0])
  const row = rows[0]
  if (keys.length !== 1 || rows.length !== 1 || !row || current && view.currentRow !== row) throw Error('请选择唯一物理来源记录')
  return row
}

async function inspect<T>(input: CatalogQuery, project: (view: DataView) => T): Promise<T> {
  input.check()
  const current = input.view.captureIndependentQuerySource()
  if (!current()) throw Error('物理来源查询实例已失效')
  const result = await withQueryView(input.view, 'physicalSource', async view => {
    view.treeMode = 'flat'
    view.queryContext = {...input.view.queryContext}
    view.queryConfig = {fields: input.fields, allPages: true, cacheType: 'none'}
    view.sortExpression = []
    view.filterExpression = input.filter
    await view.refresh()
    input.check()
    readable(view)
    if (!view.isCompleteResult()) throw Error('物理来源未完整读取')
    return project(view)
  })
  input.check()
  if (!current()) throw Error('物理来源查询实例已变化')
  return result
}

function uniqueRow(view: DataView, id: string): DataRow {
  const row = view.rows[0]
  if (!row || view.rows.length !== 1 || text(view, row, 'rowid') !== id) throw Error('物理来源原键不存在、重复或已变化')
  return row
}

function columns(view: DataView, id: string): SourceColumn[] {
  const names = new Set<string>(), ids = new Set<string>()
  return view.rows.map(row => {
    if (text(view, row, 'tblid') !== id) throw Error('物理来源字段不属于所选对象')
    const key = text(view, row, 'rowid'), name = text(view, row, 'enname')
    if (names.has(name.toLowerCase()) || ids.has(key)) throw Error('物理来源字段身份或名称重复')
    names.add(name.toLowerCase())
    ids.add(key)
    return {id: key, name, title: description(view, row, 'cnname') || name}
  })
}

function tableColumns(view: DataView, id: string): TableColumn[] {
  readable(view)
  if (!view.isCompleteResult() || !view.rows.length) throw Error('物理来源字段为空或尚未完整查询')
  const fields = columns(view, id)
  return view.rows.map((row, index) => {
    const column = fields[index]
    if (!column) throw Error('物理来源字段读取期间已变化')
    return {...column, dataType: text(view, row, 'DataType')}
  })
}

function matchColumns(current: readonly SourceColumn[], expected: readonly SourceColumn[]): void {
  const byId = new Map(current.map(field => [field.id, field]))
  for (const field of expected) {
    const actual = byId.get(field.id)
    if (actual?.name !== field.name || actual.title !== field.title) throw Error('物理来源字段或标题已变化，请重新选择')
  }
}

/** 按已知应用与库关系核原键，不从同名显示项补选。 */
async function verifyOrigin(source: DataSet, target: PhysicalSourceOrigin & Pick<TableSelection, 'databaseId' | 'databaseName'>, check: () => void): Promise<void> {
  await inspect({view: model(source, 'Base_AppAndSource_Relation'), fields: ['rowid','sysid','conid','conName'], check,
    filter: {field:'rowid',operator:'eq',value:target.relationId}}, view => {
    const row = uniqueRow(view, target.relationId)
    if (text(view, row, 'sysid') !== target.applicationId || text(view, row, 'conid') !== target.databaseId
      || text(view, row, 'conName') !== target.databaseName) throw Error('物理来源数据库关系已变化')
  })
}

/** 当前业务表目录的选用和原键复核。宿主负责本次业务投影、暂存和保存。 */
export class PhysicalSource {
  /** 按本批候选向正式目录查询可见登记。已登记的交回原键，空结果不代表取得登记权。 */
  static async registered(source:DataSet, selection:RegistrationSelection, check:()=>void) {
    const {kind,databaseId,names}=selection
    const chosen = new Set(names)
    if (!databaseId.trim() || !names.length || chosen.size!==names.length || names.some(name=>!name.trim()||name.trim()!==name)) {
      throw Error('数据库或登记候选不完整、重复')
    }
    const table = kind==='table' ? '_Base_TblList' : '_Base_ViewList'
    const field = kind==='table' ? 'tblname' : 'vewname'
    return inspect({view:model(source,table,'registrationVerify'),check,fields:['rowid','dbid',field],
      filter:{logic:'and',filters:[{field:'dbid',operator:'eq',value:databaseId},{field,operator:'in',value:[...names]}]}},view=>{
      const seen = new Set<string>()
      return Object.freeze(view.rows.map(row=>{
        const key=text(view,row,'rowid'), name=text(view,row,field)
        if(text(view,row,'dbid')!==databaseId || !chosen.delete(name) || seen.has(key))throw Error('登记对象与原库或所选名称不符')
        seen.add(key)
        return Object.freeze({key,name,kind,databaseId})
      }))
    })
  }

  /** 读取本人原查询的视图版本。允许服务显式返回空版本，漏列、掩码和非整数均不能交接。 */
  static viewVersion(view:DataView, row:DataRow):number|null {
    if(view.dataTable?.modelBinding?.modelName!=='_Base_ViewList')throw Error('来源不是正式视图目录')
    view.captureReadRow(row,['rowid','version'])()
    const value=row['version']
    if(value===null)return null
    if(typeof value==='number' && Number.isSafeInteger(value))return value
    if(typeof value==='string' && /^(0|-?[1-9][0-9]*)$/.test(value) && Number.isSafeInteger(Number(value)))return Number(value)
    throw Error('正式视图版本不可读')
  }

  /** 按已选应用及当前库、表确认整表来源，不要求应用选择器设置当前行。 */
  static captureTable(source: DataSet, fieldViewId: string): TableSelection {
    const apps = model(source, 'Base_AppSystemList'), databases = model(source, 'Base_AppAndSource_Relation')
    const tables = model(source, '_Base_TblList'), fields = model(source, 'Base_TblField', fieldViewId)
    const app = selected(apps, false), database = selected(databases, true), table = selected(tables, true)
    const applicationId = text(apps, app, 'rowid'), databaseId = text(databases, database, 'conid'), id = text(tables, table, 'rowid')
    const cascades = source.getParentCascades(tables.tableName, tables.viewId)
    const cascade = cascades[0], filter = cascade && source.resolveCascadeFilter(cascade)
    const binding = cascade?.filterBindings[0]
    if (text(databases, database, 'sysid') !== applicationId || cascades.length !== 1 || cascade?.parentTable !== databases.tableName
      || cascade.parentViewId !== databases.viewId || cascade.autoLoad !== true || cascade.filterBindings.length !== 1
      || binding?.sourceField !== 'conid' || binding.targetField !== 'dbid' || binding.operator !== 'eq'
      || !filter || 'logic' in filter || filter.field !== 'dbid' || filter.operator !== 'eq' || filter.value !== databaseId) {
      throw Error('物理来源数据库查询范围已变化')
    }
    return {fieldViewId, applicationId, applicationName: text(apps, app, 'AppName'), relationId: text(databases, database, 'rowid'),
      databaseId, databaseName: text(databases, database, 'conName'), id, name: text(tables, table, 'tblname'),
      description: description(tables, table, 'tbldesc'), columns: tableColumns(fields, id)}
  }

  /** 按正式库键归集同名库，保留本次查询的关系和应用对，不选首行或复制行凭据。 */
  static captureStoredDatabases(view: DataView, databaseName: string): ReadonlyMap<string, readonly PhysicalSourceOrigin[]> {
    readable(view)
    if (view.dataTable?.modelBinding?.modelName !== 'Base_AppAndSource_Relation' || !view.isCompleteResult()) {
      throw Error('物理来源数据库关系未完整读取')
    }
    const groups = new Map<string, PhysicalSourceOrigin[]>()
    const seen = new Set<string>()
    for (const row of view.rows) {
      const relationId = text(view,row,'rowid'), databaseId = text(view,row,'conid')
      if (seen.has(relationId) || text(view,row,'conName') !== databaseName) throw Error('物理来源数据库关系重复或范围不符')
      seen.add(relationId)
      const group = groups.get(databaseId) ?? []
      group.push(Object.freeze({relationId,applicationId:text(view,row,'sysid')}))
      groups.set(databaseId,group)
    }
    for (const group of groups.values()) Object.freeze(group)
    return groups
  }

  /** 已存引用未指定应用，只要求至少一条本次打开时的原关系仍指向同一应用和数据库。 */
  static async verifyStoredDatabase(source: DataSet, input: StoredDatabase, check: () => void): Promise<void> {
    await inspect({view: model(source, 'Base_AppAndSource_Relation'), fields: ['rowid','sysid','conid','conName'], check,
      filter: {field:'conName',operator:'eq',value:input.databaseName}}, view => {
      const visible = this.captureStoredDatabases(view,input.databaseName).get(input.databaseId)
      const current = new Map(visible?.map(item => [item.relationId,item.applicationId]))
      if (!input.storedOrigins.some(item => current.get(item.relationId) === item.applicationId)) {
        throw Error('物理来源数据库关系已变化或不可见，请重新打开引用')
      }
    })
  }

  /** 核原表或视图，拒绝重名、同名换键和优先命中的表别名。返回当次可读说明。 */
  static async verifyPath(input: PhysicalPath): Promise<string> {
    if(input.kind==='Table' && input.viewVersion!==null)throw Error('数据表不能使用视图版本')
    const read = (table: string, nameField: string, titleField: string) => {
      const isTable = table === '_Base_TblList'
      return inspect({view: model(input.source, table), check: input.check,
        // 表目录允许 dbid 仅作过滤，视图目录同时声明为可读输出。
        fields: isTable ? ['rowid', nameField, titleField] : ['rowid', 'dbid', nameField, titleField,'version'],
        filter: {logic:'and',filters:[{field:'dbid',operator:'eq',value:input.databaseId},
          {logic:'or',filters:[{field:nameField,operator:'eq',value:input.name},{field:'rowid',operator:'eq',value:input.name}]}]}}, view => {
        if (isTable && input.kind === 'View') {
          if (view.rows.length) throw Error('同库存在优先匹配的数据表，不能保存为视图引用')
          return ''
        }
        const row = view.rows[0]
        if (!row || view.rows.length !== 1 || text(view, row, 'rowid') !== input.id || text(view, row, nameField) !== input.name
          || (!isTable || Object.hasOwn(row,'dbid')) && text(view, row, 'dbid') !== input.databaseId) throw Error('物理引用路径不唯一或已变化')
        if (!isTable && this.viewVersion(view,row)!==input.viewVersion) throw Error('物理视图已换版，请重新选择')
        return description(view, row, titleField)
      })
    }
    const title = await read('_Base_TblList', 'tblname', 'tbldesc')
    return input.kind === 'Table' ? title : read('_Base_ViewList', 'vewname', 'vewdesc')
  }

  /** 按原对象重查采用的输出。文本和值可用同一列，不要求其他列保持原样。 */
  static async verifyOutputs(input: OutputPath, outputs: readonly SourceColumn[], title: string): Promise<void> {
    const {origin,storedOrigins,source,databaseId,databaseName,check} = input
    const verifyRelation = async () => {
      if (origin) return verifyOrigin(source, {...origin, databaseId, databaseName}, check)
      if (!storedOrigins) throw Error('物理来源数据库关系缺失')
      await this.verifyStoredDatabase(source, {databaseId,databaseName,storedOrigins}, check)
    }
    await verifyRelation()
    const current = await this.verifyPath(input)
    if ((current || input.name) !== title || !outputs.length) throw Error('物理来源对象标题或输出已变化')
    await inspect({view: model(input.source, 'Base_TblField', input.fieldViewId), check: input.check,
      filter: {field: 'tblid', operator: 'eq', value: input.id}, fields: ['rowid', 'tblid', 'enname', 'cnname']},
    view => matchColumns(columns(view, input.id), outputs))
    if (await this.verifyPath(input) !== current) throw Error('读取字段期间物理来源对象已变化')
    await verifyRelation()
  }

  /** 按确认时的应用、原关系和原表重读完整字段。原选择器不变，顺序不充当字段身份。 */
  static async verifyTable(source: DataSet, target: TableSelection, check: () => void): Promise<void> {
    await inspect({view: model(source, 'Base_AppSystemList'), fields: ['rowid','AppName'], check,
      filter: {field:'rowid',operator:'eq',value:target.applicationId}}, view => {
      if (text(view, uniqueRow(view, target.applicationId), 'AppName') !== target.applicationName) throw Error('物理来源应用名称已变化')
    })
    await verifyOrigin(source, target, check)
    const title = await this.verifyPath({source, databaseId:target.databaseId, name:target.name, id:target.id, kind:'Table', viewVersion:null, check})
    if (title !== target.description) throw Error('物理来源表说明已变化')
    await inspect({view: model(source, 'Base_TblField', target.fieldViewId), check,
      filter: {field:'tblid',operator:'eq',value:target.id}, fields: ['rowid','tblid','enname','cnname','DataType']}, view => {
      const fresh = tableColumns(view, target.id)
      matchColumns(fresh, target.columns)
      const types = new Map(fresh.map(field => [field.id, field.dataType]))
      if (fresh.length !== target.columns.length || target.columns.some(field => types.get(field.id) !== field.dataType)) {
        throw Error('物理来源字段范围或类型已变化，请重新选择')
      }
    })
    // 字段读取期间，同名换表和原关系撤销必须分别复查。
    if (await this.verifyPath({source, databaseId:target.databaseId, name:target.name, id:target.id, kind:'Table', viewVersion:null, check}) !== title) {
      throw Error('读取字段期间物理来源表说明已变化')
    }
    await verifyOrigin(source, target, check)
  }
}
