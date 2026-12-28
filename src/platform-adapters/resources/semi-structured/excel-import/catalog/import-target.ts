/**
 * @module app:resources/semi-structured/excel-import/catalog/import-target
 * 职责：从当前业务视图还原获准的日志投影，按原应用、库、表和主键查目标。
 * 边界：系统列名仅作元数据核对。读写始终受原业务 DataView 的字段、行和查询范围限制。
 * AI用途：复查指定对象不能截取同批首屏代替，也不能从目标行反推工作簿行号。
 */
import {withQueryView,resolveFormalTableResource,type DataView} from '@spark-appworks/spark-data'
import {readExcelTargetPage,type ExcelTargetPageChoice,type ExcelImportLedger,type ExcelImportInput} from '@spark-appworks/spark-batch'
import {DATA_SPACE_DESIGN_FORM_KEY} from '@/platform-adapters/api'
import {captureRegisteredSource,readRegisteredRecords} from '../../../../data-space/registered-table'
import {readLowcodeExecutionProject} from '../../../../data-space/runtime'
import {lowcodeApi,lowcodeHttp} from '../../../../lowcode-http'
import {LowcodeExcelImport} from '../resource'

/** 原业务场景正式声明的日志外键，禁止直接暴露或读取保留的系统列。 */
export type ExcelImportOrigin = Readonly<{
  /** 本人当前正式业务查询。 */
  view:DataView
  /** 已登记为导入日志引用且允许读取的业务输出名。 */
  logField:string
  /** 复核外键映射及业务执行域。 */
  assertCurrent():void
}>

/** 分页、按原件键和按单行互斥。只有单行读取能先按主键取得日志号。 */
type TargetQuery = Readonly<{
  /** 非空时仅查指定业务行。 */
  key:string
  /** 非空时还须属于指定的导入。 */
  logId:string|null
}|{
  /** 整批预览不指定单行。 */
  key:null
  /** 只预览此日志键下的业务行。 */
  logId:string
  /** 原件复核时限定当前页的唯一键，空集合不能当作首屏。 */
  sourceKeys:readonly string[]
}|{
  /** 按主键排序查询目标页，不按原件猜键。 */
  key:null
  /** 原批日志引用，限定服务端结果范围。 */
  logId:string
  /** 由批量包核定的目标页码。 */
  page:number
  /** 由批量包指定的读取上限。 */
  pageSize:number
}>

/** 未发生导入时允许原值为空。空白、数值、未返回和隐藏均不能视为空值。 */
export function importLogKey(value:unknown) {
  if (value === null || value === '') return null
  if (typeof value !== 'string' || !value.trim() || value.trim()!==value) throw Error('未读到原行的正式日志字段')
  return value
}

/** 每次业务命令独占登记基准。仅查询业务字段别名，拒绝以同值普通字段代替导入任务号。 */
export function captureImportTargetReader(origin:ExcelImportOrigin,baseline:ExcelImportInput|null) {
  const {view,logField}=origin
  const pk=view.effectivePkFields[0],binding=view.dataTable?.modelBinding,scenarioId=view.dataSet?.scenarioId
  if (!pk || view.effectivePkFields.length!==1 || !binding || !scenarioId || view.dataTable?.resourceType!=='database-table' ||
      pk===logField || !logField.trim() || logField.toLowerCase().startsWith('lingma_sys_')) throw Error('未绑定正式目标的业务日志引用')
  const model=binding.modelName
  const sameQuery=view.captureIndependentQuerySource()
  const execution=readLowcodeExecutionProject()
  const check=()=>{
    origin.assertCurrent()
    execution.assertCurrent()
    if (!sameQuery() || view.dataSet?.scenarioId!==scenarioId || view.dataTable?.modelBinding?.modelId!==binding.modelId ||
        view.dataTable.modelBinding.modelName!==model || view.effectivePkFields.length!==1 || view.effectivePkFields[0]!==pk) {
      throw Error('导入目标登记已变化')
    }
  }
  const checkRelation=captureRegisteredSource(),checkOrigin=captureRegisteredSource()
  const verify=async()=>{
    check()
    const {design,runtime}=lowcodeApi.dataSpace
    const registered=await design.readModel({dataSpaceId:scenarioId,metaName:model,designScenarioId:DATA_SPACE_DESIGN_FORM_KEY,assertCurrent:check})
    check()
    const resource=resolveFormalTableResource(registered)
    const projections=view.fieldProjection.filter(field=>field.viewField===logField)
    const projection=projections[0]
    const columns=registered.fields.filter(field=>field.canonicalName===logField)
    const primary=registered.fields.filter(field=>field.primaryKey)
    const column=columns[0],key=primary[0]
    if (resource.resourceType!=='database-table'||resource.resourceId!==view.dataTable?.resourceId||
      registered.id!==binding.modelId || registered.name!==model || !registered.sourceId || !registered.sourceTableId ||
      !registered.sourceName || registered.primaryKey!==pk || primary.length!==1 || !key?.id || key.canonicalName!==pk ||
      key.modelId!==binding.modelId || key.computed || !key.output || columns.length!==1 || !column?.id ||
      column.modelId!==binding.modelId || column.name!=='lingma_sys_task_id' || !column.output || column.computed ||
      column.primaryKey || column.id===key.id || projections.length!==1 || projection?.resourceFieldId!==column.id ||
      projection.resourceField!==logField || !projection.output || projection.valueFunction || projection.expression) throw Error('目标模型或原生导入日志引用登记不符')
    const relation=await readRegisteredRecords({design,runtime,http:lowcodeHttp,scenarioId:LowcodeExcelImport.referenceScenarioId,assertCurrent:check},{
      sourceName:'Base_AppAndSource_Relation',fields:['rowid','sysid','conid','conName'],single:true,
      equals:{sysid:execution.projectId,conid:registered.sourceId},checkRegistration:checkRelation,
    },rows=>rows[0])
    check()
    if (!relation || typeof relation.conName!=='string' || !relation.conName.trim()) throw Error('未确认目标所属应用和数据库')
    const db=relation.conName, table=registered.sourceName
    checkOrigin(JSON.stringify([registered.id,registered.sourceId,registered.sourceTableId,table,relation.rowid,db,key.id,key.name,column.id]))
    baseline?.assertTarget({projectId:execution.projectId,db,table})
    const fields=view.fieldProjection.filter(field=>field.viewField===pk)
    const field=fields[0]
    const primaryField=fields.length===1 && field?.source==='resource' && field.primaryKey && field.output &&
      field.resourceFieldId===key.id && field.resourceField===pk && field.type==='string' && !field.expression &&
      !field.valueFunction ? key.name : null
    return {model,db,table,primaryField}
  }

  // 查询条件始终在原视图的权限和固定范围内下推。精确查不因位于首屏以外而漏掉原行。
  const query=async(selection:TargetQuery)=>withQueryView(view,'importTargets',async probe=>{
    const {key,logId}=selection
    const keys='sourceKeys' in selection ? selection.sourceKeys : undefined
    if (keys && !keys.length) throw Error('不能以空键集查询导入目标')
    check()
    probe.queryContext={...view.queryContext}
    probe.queryConfig={...probe.queryConfig,fields:[pk,logField],allPages:false,pagination:'paged',cacheType:'none'}
    probe.pageSize='pageSize' in selection ? selection.pageSize : keys?.length ?? 2
    if (keys && logId) {
      probe.filterExpression={logic:'and',filters:[
        {field:logField,operator:'eq',value:logId},{field:pk,operator:'in',value:[...keys]},
      ]}
    } else {
      probe.filterExpression=key===null?{field:logField,operator:'eq',value:logId}:{field:pk,operator:'eq',value:key}
    }
    probe.sortExpression=[{field:pk,direction:'asc'}]
    // 设置过滤条件会重置到首页，须最后写入用户选择的目标页。
    probe.page='page' in selection ? selection.page : 1
    const read=await probe.requestRefresh({defer:false})
    check()
    if (read.refreshStatus!=='read' || probe.loadingError || probe.rows.length>probe.pageSize ||
        (keys && !probe.isCompleteResult()) ||
        (key!==null && (!probe.isCompleteResult(1)||probe.rows.length!==1))) throw probe.loadingError ?? Error('无法精确复读原目标行')
    probe.captureReadResult()()
    const rows=probe.rows.map(row=>{
      probe.captureReadRow(row,[pk,logField])()
      const actual=probe.getPkKey(row), value=importLogKey(row[logField])
      if (typeof actual!=='string'||actual!==row[pk]||(key!==null&&actual!==key)||
          (keys && !keys.includes(actual)) || (logId!==null&&value!==logId)) throw Error('原目标行或导入批次已变化')
      return {key:actual,logId:value}
    })
    return {rows,page:probe.page,pageSize:probe.pageSize,total:probe.total,
      countReported:probe.countReported,nextPageAvailable:probe.nextPageAvailable}
  })
  type SourceTable = Awaited<ReturnType<typeof verify>>
  function verifiedRows(rows:Awaited<ReturnType<typeof query>>['rows']) {
    check()
    return rows.map(row=>{
      if (!row.logId) throw Error('目标缺少正式日志键')
      return {key:row.key,logId:row.logId}
    })
  }
  async function readTargets(source:SourceTable,log:ExcelImportLedger,selection:string|readonly string[]) {
    const key=typeof selection==='string' ? selection : null
    const rows=typeof selection==='string' ? (await query({key:selection,logId:log.id})).rows :
      selection.length ? (await query({key:null,logId:log.id,sourceKeys:selection})).rows : []
    return log.locate({...source,key},verifiedRows(rows))
  }
  return {
    verify,
    async sourceTable() {
      const source=await verify()
      const {primaryField}=source
      if (!primaryField?.trim()||primaryField.toLowerCase().startsWith('lingma_sys_')) throw Error('目标未登记直接文本主键')
      return {...source,primaryField}
    },
    async currentLog(key:string) {
      await verify()
      const row=(await query({key,logId:null})).rows[0]
      check()
      if (!row) throw Error('未取得原目标行')
      return row.logId
    },
    async locate(log:ExcelImportLedger,selection:string|readonly string[]) {
      const source=await verify()
      const targets=await readTargets(source,log,selection)
      await verify()
      return targets
    },
    async page(log:ExcelImportLedger,choose:ExcelTargetPageChoice|null) {
      const source=await verify()
      const result=await readExcelTargetPage({ledger:log,scope:source,choose,read:async request=>{
        const data=await query({key:null,...request})
        return {...data,rows:verifiedRows(data.rows)}
      }})
      await verify()
      return result
    },
  }
}
