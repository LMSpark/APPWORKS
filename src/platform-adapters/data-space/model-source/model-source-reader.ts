/**
 * @module app:lowcode/data-space/model-source/model-source-reader
 * 职责：在绑定的元数据实例中查询来源候选，按正式身份复核选中来源并解析输入输出字段。
 * 边界：平台接口由宿主元数据视图解析设计场景的正式模型，独立视图读取后释放，不执行候选接口或保存模型。
 * AI用途：选择来源后调用 prepare 核验原键和结构，来源变化或实例失效时重新选择。
 */
import { DataViewFilter, RequestState, type DataSet, type DataView } from '@spark-appworks/spark-data'
import type { PageDataSpaceModelSourceReader } from './source-catalog'
import * as LowcodePlatform from '@/platform-adapters/api'
import {DictionarySchema} from '@/platform-adapters/resources/structured-config/dictionary/schema'
import { lowcodeApi, lowcodeHttp } from '@/platform-adapters/lowcode-http'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {LowcodeDataSpaceAssembler} from '../assembler'
import { LowcodeDictionary } from '@/platform-adapters/resources/structured-config/dictionary/resource'

/** 沿用来源目录的查询条件和分页约束。 */
type PageDataSpaceModelSourceQuery = Parameters<PageDataSpaceModelSourceReader['query']>[0]
/** 按来源读取合同保留选择时的资源身份和执行配置。 */
type PageDataSpaceModelSource = Parameters<PageDataSpaceModelSourceReader['prepare']>[0]
/** 本次复核后的来源、模型属性与字段集合。 */
type PageDataSpaceModelSourcePrepared = Awaited<ReturnType<PageDataSpaceModelSourceReader['prepare']>>
type PageDataSpaceModelSourceField = PageDataSpaceModelSourcePrepared['fields'][number]
type PageDataSpaceModelSourceType = PageDataSpaceModelSource['type']
type PlatformApiSourceQuery = PageDataSpaceModelSourceQuery & Readonly<{resourceId?:string}>
import {LowcodeDataSpaceSourceCatalog} from './source-catalog'
import {readPlatformApiInputFields,readPlatformApiOutputFields} from './platform-api-route-spec'
import {scalar, visible} from './model-source-shared'
function sameSource(first:PageDataSpaceModelSource,second:PageDataSpaceModelSource):boolean{
  return first.type===second.type&&first.id===second.id&&first.name===second.name&&first.description===second.description&&first.dbid===second.dbid&&first.databaseName===second.databaseName&&first.providerId===second.providerId
}
type SourceRead = Readonly<{metaName: string; dataSet: DataSet; filter: ReturnType<typeof DataViewFilter.condition> | undefined; page?: Readonly<{index: number; size: number}>}>


function field(values: Partial<PageDataSpaceModelSourceField> & Pick<PageDataSpaceModelSourceField, 'Name' | 'description' | 'FieldType'>): PageDataSpaceModelSourceField {
  return Object.freeze({ type: 'dataModel', IsPKey: 0, IsOutput: 1, AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0,
    OrderType: '', Order: 0, Group: 0, ...values })
}

type MemberKeys = Array<NonNullable<PageDataSpaceModelSourcePrepared['memberKeys']>[number]>
function sourceFields(context:DataView,id:string,keys?:MemberKeys):PageDataSpaceModelSourceField[]{
 const ids=new Set<string>(),names=new Set<string>()
 return context.rows.map(row=>{
  const get=(fieldName:string,optionalPresentation=false)=>visible({context,row,fieldName,optionalPresentation})
  const fieldId=get('rowid'),name=get('enname'),fieldType=get('DataType'),pkey=get('IsPKey')
  if(!fieldId||ids.has(fieldId)||context.getPkKey(row)!==fieldId||get('tblid')!==id)throw Error('来源字段身份或归属不唯一')
  if(!name||!fieldType||names.has(name.toLowerCase()))throw Error('来源字段名称或类型缺失、重复')
  if(!['0','1','true','false'].includes(pkey))throw Error('来源字段主键标记无效')
  ids.add(fieldId);names.add(name.toLowerCase());keys?.push(['dataModel',name,fieldId])
  const primary=pkey==='1'||pkey==='true'?1:0
  return field({Name:name,description:get('cnname',true)||get('description',true),FieldType:fieldType,IsPKey:primary,IsOutput:primary})
 })
}

const staticFields: Readonly<Partial<Record<PageDataSpaceModelSourceType, readonly PageDataSpaceModelSourceField[]>>> = {
  json: Object.freeze([
    field({ Name: 'id', description: '主键（记录路径）', FieldType: 'varchar' }),
    field({ Name: 'pid', description: '记录父级id', FieldType: 'varchar' }),
    field({ Name: 'name', description: '属性名称', FieldType: 'varchar' }),
    field({ Name: 'type', description: '属性类型', FieldType: 'varchar' }),
    field({ Name: 'haschild', description: '是否包含子项', FieldType: 'bool' }),
    field({ Name: 'value', description: '属性值（值函数）', FieldType: 'varchar' }),
  ]),
}

/** 六类来源的字段策划；字典val类型消费已保存设计，其余字段保留正式标题与存储类型。 */
export class LowcodeDataSpaceModelSourceReader implements PageDataSpaceModelSourceReader {
  /** 显式命令按数据库ID和表名核真实目标；私有查询不改来源控件的筛选、选择或草稿。 */
  public static async readTableTarget(dataSet:DataSet,target:Readonly<{dbid:string;name:string;databaseName:string}>,assertCurrent:()=>void):Promise<Pick<PageDataSpaceModelSourcePrepared,'source'|'fields'>>{
    if(!target.dbid.trim()||!target.name.trim()||!target.databaseName.trim())throw Error('数据库目标身份缺失')
    const owned:DataView[]=[]
    async function query(metaName:string,filter:NonNullable<SourceRead['filter']>):Promise<DataView>{
      assertCurrent()
      const template=dataSet.getView(metaName,'sourceDetails')
      if(!template||template.dataTable?.modelBinding?.modelName!==metaName)throw Error('数据库目标缺少正式来源视图')
      const view=template.createQueryView(`tableTarget_${crypto.randomUUID().replaceAll('-','')}`);owned.push(view)
      view.queryConfig={...view.queryConfig,allPages:true};view.filterExpression=filter.toJSON()
      await view.refresh();assertCurrent()
      if(dataSet.destroyed||view.destroyed||view.loadingError||view.requestState!==RequestState.Loaded||!view.isCompleteResult())throw Error('数据库目标来源未完整读取')
      return view
    }
    try{
      const tables=await query('View_TblList',DataViewFilter.group({logic:'and',filters:[{field:'dbid',operator:'eq',value:target.dbid},{field:'tblname',operator:'eq',value:target.name}]})),row=tables.rows[0]
      if(tables.rows.length!==1||!row)throw Error('数据库目标来源不存在或不唯一')
      const source=LowcodeDataSpaceSourceCatalog.source('table',tables,row)
      if(source.dbid!==target.dbid||source.name!==target.name||source.databaseName!==target.databaseName)throw Error('数据库目标来源身份或执行数据库名不符')
      const fields=await query('Base_TblField',DataViewFilter.condition({field:'tblid',operator:'eq',value:source.id}))
      return {source,fields:sourceFields(fields,source.id)}
    }finally{for(const view of owned)if(!dataSet.destroyed)view.dataTable?.destroyView(view.viewId)}
  }
  readonly #scopeToken: string
  readonly #scopeAppId: string | undefined
  readonly #metadata: DataSet | undefined
  readonly #metadataScene: string

  /** 显式宿主复用本次正式元数据实例（例如工作流）；省略时保留数据空间设计场景合同。绑定后不能借同场景的新实例继续查询。 */
  public constructor(metadata?:DataSet) {
    const scope=lowcodeApi.readRequestScope();this.#scopeToken=scope.token;this.#scopeAppId=scope.headers['X-AppId']
    this.#metadata=metadata;this.#metadataScene=metadata?.scenarioId??LowcodePlatform.DATA_SPACE_DESIGN_FORM_KEY
  }

  private assertCurrent(): void {
    const current=lowcodeApi.readRequestScope()
    if (current.token !== this.#scopeToken || current.headers['X-AppId'] !== this.#scopeAppId) {
      throw new Error('SPARK_EXECUTION_SCOPE_STALE: 模型来源读取身份已失效')
    }
  }

  private async dictionaryFields(source: PageDataSpaceModelSource): Promise<readonly PageDataSpaceModelSourceField[]> {
    const dataSet = await LowcodeDictionary.loadDefinition(source.id)
    try {
      this.assertCurrent()
      const view = dataSet.getView('_Base_DictType', 'default')
      const row = view?.rows[0]
      if (!view || !row || !view.isCompleteResult(1)
        || visible({context: view, row, fieldName: 'rowid'}) !== source.id
        || visible({context: view, row, fieldName: 'TypeName'}) !== source.name) {
        throw new Error('字典来源身份已变化，请重新选择')
      }

      visible({context: view, row, fieldName: 'dictionaryType'})
      if (!view.getColumn('dictionaryType') || row['dictionaryType'] === undefined) throw new Error('字典编码类型字段 dictionaryType 缺失')
      // 对齐GetDictData的精确分支；存量空值沿字符分支，不清洗或改写设计。
      const valueType = row['dictionaryType'] === '1' ? 'double' : 'varchar'
      return [field({Name: 'rowid', description: '唯一值（ID）', FieldType: 'varchar'}),
        ...DictionarySchema.fields.map(({name, titleField, defaultLabel}) => {
          const title = visible({context: view, row, fieldName: titleField})
          if (!view.getColumn(titleField) || row[titleField] === undefined) throw new Error(`字典标题字段 ${titleField} 缺失`)
          return field({Name: name, description: title || defaultLabel, FieldType: name === 'val' ? valueType : 'varchar'})
        }),
        field({Name: 'ordIdx', description: '排序字段', FieldType: 'int', OrderType: 'ascending', Order: 1}),
      ]
    } finally {dataSet.destroy()}
  }

  private assertMetadata(dataSet: DataSet): void {
    this.assertCurrent()
    if (dataSet.destroyed || dataSet.scenarioId !== this.#metadataScene || (this.#metadata && dataSet !== this.#metadata)) {
      throw new Error('模型来源元数据空间已失效')
    }
  }

  private async platformApiRows(input: PlatformApiSourceQuery, dataSet: DataSet): Promise<Readonly<{
    rows: readonly PageDataSpaceModelSource[]; total: number
  }>> {
    this.assertMetadata(dataSet)
    const spec = LowcodeDataSpaceSourceCatalog.config('platformApi')
    const page = input.page ?? 1, pageSize = input.pageSize ?? 10
    const scenarioId = LowcodePlatform.DATA_SPACE_DESIGN_FORM_KEY
    const assertCurrent = () => this.assertMetadata(dataSet)
    const scope = {designScenarioId: this.#metadataScene, dataSpaceId: scenarioId, assertCurrent}
    const {design, runtime} = lowcodeApi.dataSpace
    const space = await design.readSpaceDefinition(scope, dataSet)
    assertCurrent()
    const model = await design.readModel({...scope, metaName: spec.metaName}, dataSet)
    assertCurrent()
    const viewId = input.resourceId ? 'sourceDetails' : 'sourceCandidates'
    const fields = ['id','display_name','description','module_code','route_spec','output_path','enabled']
    const config = new ScenarioViewConfig(scenarioId, JSON.stringify({scenarioId, tables: {
      [spec.metaName]: {modelBinding: {modelId: model.id, modelName: spec.metaName},
        views: {default: {autoLoad: false}, [viewId]: {autoLoad: false, queryConfig: {fields}}}},
    }}))
    const assembly = new LowcodeDataSpaceAssembler(runtime, lowcodeHttp).assemble({config, space, models: [model], relations: []})
    try {
      const result = assembly.dataSet.getView(spec.metaName, viewId)
      if (!result || assembly.diagnostics.length) throw new Error('平台接口来源视图未完整装配')
      assertCurrent()
      const filter = DataViewFilter.group({logic:'and',filters:[
        {field:'enabled',operator:'eq',value:1},
        ...(scalar(input.resourceId) ? [{field:'id',operator:'eq' as const,value:scalar(input.resourceId)}] : []),
        ...(scalar(input.keyword) ? [{field:'display_name',operator:'contains' as const,value:scalar(input.keyword)}] : []),
        ...(scalar(input.description) ? [{field:'description',operator:'contains' as const,value:scalar(input.description)}] : []),
      ]})
      const response = await result.loadFromServer({page, pageSize, fields, filter: filter.toJSON()})
      assertCurrent()
      if (!response.success || result.requestState !== RequestState.Loaded) {
        throw new Error(response.message ?? '平台接口来源查询未完成')
      }
      if (input.resourceId && !result.isCompleteResult(1)) throw new Error('平台接口来源已变化，请重新选择')
      return this.platformApiProjection(result)
    } finally {
      assembly.dataSet.destroy()
    }
  }

  private platformApiProjection(result: DataView) {
    const rows = result.rows.map(row => {
      const access = (name:string) => result.fieldAccess(row,name).read
      for (const name of ['id','display_name','module_code','route_spec','output_path','enabled']) {
        if (access(name) !== 'visible') throw new Error(`平台接口来源字段 ${name} 不可读`)
      }
      if (scalar(row['enabled']) !== '1') throw new Error('平台接口来源未启用')
      const id = scalar(row['id']), name = scalar(row['display_name']), moduleCode = scalar(row['module_code'])
      if (!id || !name) throw new Error('平台接口来源缺少稳定身份或名称')
      return Object.freeze({
        type:'platformApi' as const,id,name,description:access('description') === 'visible' ? scalar(row['description']) : '',
        dbid:'',databaseName:moduleCode,providerId:'',routeSpec:row['route_spec'],
        outputPath:scalar(row['output_path']),
      })
    })
    if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('平台接口来源身份重复')
    return Object.freeze({rows:Object.freeze(rows),total:result.total})
  }

  private async read({metaName, dataSet, filter, page}: SourceRead): Promise<DataView> {
    this.assertCurrent()
    const viewId = page ? 'sourceCandidates' : 'sourceDetails'
    const view = dataSet.getView(metaName, viewId)
    const assertView = (): void => {
      this.assertMetadata(dataSet)
      if (!view || view.destroyed || dataSet.getView(metaName, viewId) !== view
        || view.dataTable?.modelBinding?.modelName !== metaName || view.dataSet !== dataSet) {
        throw new Error('模型来源元数据空间或命名视图已失效')
      }
    }
    assertView()
    if (!view) throw new Error('模型来源元数据空间缺少命名视图')
    view.filterExpression = filter?.toJSON()
    view.page = page?.index ?? 1
    if (page) view.pageSize = page.size
    const signature = (): string => JSON.stringify([view.filterExpression, view.page, view.pageSize, view.queryConfig])
    const expected = signature()
    await view.refresh()
    assertView()
    if (view.requestState !== RequestState.Loaded || signature() !== expected) throw new Error('模型来源查询已失效，请重新查询')
    if (!page && (!view.queryConfig.allPages || !view.isCompleteResult())) {
      throw new Error(`${metaName} 模型来源查询未返回完整服务端结果`)
    }
    return view
  }

  /** 按给定模型与条件读取来源记录。 */
  public async query(input: PageDataSpaceModelSourceQuery, dataSet: DataSet): Promise<Readonly<{rows: readonly PageDataSpaceModelSource[]; total: number}>> {
    const spec = LowcodeDataSpaceSourceCatalog.config(input.type)
    const page = input.page ?? 1
    const pageSize = input.pageSize ?? 10
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) {
      throw new Error('模型来源页码或页大小无效')
    }
    if (input.type === 'platformApi') return this.platformApiRows(input, dataSet)
    if (scalar(input.description) && !spec.description) throw new Error('此来源模型未定义描述字段，不能按描述筛选')
    const filters = [
      scalar(input.keyword) ? {field: spec.name, operator: 'contains' as const, value: scalar(input.keyword)} : undefined,
      scalar(input.description) && spec.description ? {field: spec.description, operator: 'contains' as const, value: scalar(input.description)} : undefined,
      scalar(input.databaseName) && spec.databaseName
        ? {field: spec.databaseName, operator: 'contains' as const, value: scalar(input.databaseName)} : undefined,
    ].filter(item => item !== undefined)
    const filter = filters.length > 1 ? DataViewFilter.group({logic: 'and', filters})
      : filters[0] ? DataViewFilter.condition(filters[0]) : undefined
    const context = await this.read({metaName: spec.metaName, dataSet, filter, page: {index: page, size: pageSize}})
    const rows = context.rows.map(row => LowcodeDataSpaceSourceCatalog.source(input.type, context, row))
    if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('模型来源列表身份重复')
    return Object.freeze({rows: Object.freeze(rows), total: context.total})
  }

  /** 在实际变更前解析目标与依赖。 */
  public async prepare(source: PageDataSpaceModelSource, dataSet: DataSet, options:NonNullable<Parameters<PageDataSpaceModelSourceReader['prepare']>[2]>={}): Promise<PageDataSpaceModelSourcePrepared> {
    if (source.type === 'platformApi') {
      if (!scalar(source.id)) throw new Error('平台接口来源缺少稳定身份')
      const result = await this.platformApiRows({type:'platformApi',page:1,pageSize:2,resourceId:source.id}, dataSet)
      if (result.total !== 1 || result.rows.length !== 1) throw new Error('平台接口来源已变化，请重新选择')
      const selected = result.rows[0]
      if (selected?.id !== source.id || selected.name !== source.name || selected.description !== source.description
        || selected.databaseName !== source.databaseName
        || JSON.stringify(selected.routeSpec) !== JSON.stringify(source.routeSpec) || selected.outputPath !== source.outputPath) {
        throw new Error('平台接口来源已变化，请重新选择')
      }
      const fields = [
        ...readPlatformApiOutputFields(selected.routeSpec, selected.outputPath).map(item => field({
          Name:item.name,description:item.description,FieldType:item.fieldType,IsOutput:1,
        })),
        ...readPlatformApiInputFields(selected.routeSpec).map(item => field({
          type:'inputParams',Name:item.name,description:item.description,FieldType:item.fieldType,IsOutput:0,
        })),
      ]
      if (!fields.some(item => item.type === 'dataModel')) throw new Error('平台接口来源缺少可确认输出字段')
      return Object.freeze({
        source:selected,
        model:Object.freeze({Type:'平台接口',MetaName:selected.id,description:selected.description,
          DbId:'',DbName:selected.databaseName,JoinType:'',ForeignKeyFields:'',JoinFilter:'',PId:''}),
        fields:Object.freeze(fields),
      })
    }
    const spec = LowcodeDataSpaceSourceCatalog.config(source.type)
    const id = scalar(source.id)
    if (!id) throw new Error('模型来源身份缺失')
    const context = await this.read({metaName: spec.metaName,
      dataSet,
      filter: DataViewFilter.condition({field: 'rowid', operator: 'eq', value: id})})
    if (context.rows.length !== 1 || context.total !== 1) throw new Error('模型来源身份不存在或不唯一')
    const selected = context.rows[0]
    if (!selected) throw new Error('模型来源身份不存在或不唯一')
    const current = LowcodeDataSpaceSourceCatalog.source(source.type, context, selected)
    if (!sameSource(current,source)) {
      throw new Error('模型来源已变化，请重新选择')
    }
    if (spec.dbid && (!current.dbid || !current.databaseName)) {
      throw new Error('数据库来源缺少数据库身份（dbid/DbName），无法创建模型')
    }
    const target=options.purpose==='operation-target'?await (async()=>{
      if(current.type!=='table')throw Error('操作目标只承接数据库表')
      const verified=await LowcodeDataSpaceModelSourceReader.readTableTarget(dataSet,{dbid:current.dbid,name:current.name,databaseName:current.databaseName},()=>this.assertCurrent())
      if(!sameSource(current,verified.source))throw Error('操作目标目录身份已变化，请重新选择')
      return verified
    })():undefined
    const memberKeys:MemberKeys|undefined=options.includeMemberKeys?[]:undefined
    const fields: PageDataSpaceModelSourceField[] = [...(target?target.fields:source.type === 'dict'
      ? await this.dictionaryFields(current) : staticFields[source.type] ?? [])]
    if (!target && source.type !== 'dict' && !staticFields[source.type]) {
      const fieldContext = await this.read({metaName: 'Base_TblField',
        dataSet,
        filter: DataViewFilter.condition({field: 'tblid', operator: 'eq', value: id})})
      fields.push(...sourceFields(fieldContext,id,memberKeys))
    }
    if (source.type === 'interface' || source.type === 'logicView') {
      const params = await this.read({metaName: '_Base_ParamList', dataSet,
        filter: DataViewFilter.condition({field: 'pid', operator: 'eq', value: id})})
      const ids = new Set<string>()
      const names = new Set<string>()
      for (const row of params.rows) {
        const paramId = visible({context: params, row, fieldName: 'parid'})
        if (!paramId || ids.has(paramId) || visible({context: params, row, fieldName: 'pid'}) !== id) throw new Error('来源参数身份或归属不唯一')
        ids.add(paramId)
        const name = visible({context: params, row, fieldName: 'parname'})
        if (!name || names.has(name)) throw new Error('来源参数名缺失或重复')
        names.add(name);memberKeys?.push(['inputParams',name,paramId])
        let fieldType=''
        if(params.getColumn('parzdtype')&&(options.missingInputType!=='preserve'||params.fieldAccess(row,'parzdtype').read!=='invisible'))
          fieldType=visible({context:params,row,fieldName:'parzdtype'})
        if(!fieldType&&options.missingInputType!=='preserve')fieldType='varchar'
        fields.push(field({type: 'inputParams', Name: name,
          description: visible({context: params, row, fieldName: 'pardesc', optionalPresentation: true}),
          FieldType: fieldType,
          IsPKey: 0, IsOutput: 0}))
      }
    }
    this.assertCurrent()
    return Object.freeze({ source: current, model: Object.freeze({ Type: spec.label, MetaName: current.name,
      description: current.description, DbId: spec.dbid ? current.dbid : source.type === 'interface' ? current.providerId || id : id,
      DbName: current.databaseName, JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: '' }),
    fields: Object.freeze(fields), ...(memberKeys?{memberKeys:Object.freeze(memberKeys)}:{}) })
  }
}
