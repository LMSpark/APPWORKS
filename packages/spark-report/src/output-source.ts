/**
 * @module @spark-appworks/spark-report:output-source
 * 职责：独立核对原报表头、唯一启用版本和数据模型。
 * 边界：设计引用不能授予业务数据访问、出件或文件下载权。查询间没有快照事务。
 * AI用途：确认输出配置的引用来源，拒绝使用过期目录替代本次读取。
 */
import {withQueryView, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {reportReference} from './report-format'
import {readReportVersionSet} from './version-scope'

/** 接收已按原报表完整读取的唯一启用行。允许维护尚未绑定模型的版本。 */
export function readReportVersionLink(head: DataRow, versions: DataView, active: DataRow | undefined) {
  if (active) versions.captureReadRow(active, [...versions.effectivePkFields,'RptID','State','DataFormID'])()
  const version = active ? reportReference(versions.getPkKey(active)) : ''
  const model = reportReference(active?.['DataFormID'])
  if ((active && (!version || reportReference(active['RptID']) !== reportReference(head['rowid'])))
    || version !== reportReference(head['version_id']) || model !== reportReference(head['version_dataid'])) {
    throw Error('报表头与启用版本不一致')
  }
  return {version, model}
}

/** 读回同一报表版本和模型所需的原场景视图。 */
type SourceRequest = Readonly<{
  /** 持有原报表行和字段权限的目录。 */
  info: DataView
  /** 本人从本次目录结果中选定的原行。 */
  head: DataRow
  /** 按报表键限定且必须完整读取的版本视图。 */
  versions: DataView
  /** 用于按正式键独立读取模型名称的视图。 */
  models: DataView
  /** 每段查询前后复查原调用及未确认保存。 */
  check(): void
}>

async function exact(view: DataView, key: string, fields: string[]) {
  view.filterExpression = {field:'rowid',operator:'eq',value:key}
  view.sortExpression = []
  view.queryConfig = {fields:['rowid',...fields],allPages:true}
  await view.refresh()
  if (view.loadingError) throw view.loadingError
  const row = view.rows[0]
  if (!row || !view.isCompleteResult(1) || view.rows.length !== 1) throw Error('未读到唯一的报表或模型记录')
  const guard = view.captureReadRow(row,['rowid',...fields])
  guard()
  if (reportReference(view.getPkKey(row)) !== key || reportReference(row['rowid']) !== key) throw Error('回读记录与原引用不符')
  return {row,guard}
}

/** 只按选中报表和原模型的正式键读取，不改目录筛选和当前行。 */
export async function readReportOutputSource({info,head,versions,models,check}: SourceRequest) {
  const fields = ['modid','version_id','version_dataid']
  const original = info.captureReadRow(head,['rowid',...fields])
  const id = reportReference(info.getPkKey(head)), values = fields.map(field => reportReference(head[field]))
  const current = () => {
    check()
    original()
    if (!info.dataSet || info.dataSet !== versions.dataSet || info.dataSet !== models.dataSet
      || !id || reportReference(head['rowid']) !== id || fields.some((field,i) => !values[i] || values[i] !== reportReference(head[field]))) {
      throw Error('报表、所属应用、启用版本或模型引用缺失或已变化')
    }
  }
  current()
  return withQueryView(info,'outputHeader',async directory => {
    const fresh = await exact(directory,id,fields)
    current()
    if (fields.some((field,i) => reportReference(fresh.row[field]) !== values[i])) throw Error('报表配置已变化，请刷新目录')
    return withQueryView(versions,'outputVersions',async list => {
      list.queryContext = {reportId:id}
      await list.refresh()
      current()
      fresh.guard()
      if (list.loadingError) throw list.loadingError
      const assertList = list.captureReadResult()
      const resolve = () => readReportVersionLink(fresh.row,list,readReportVersionSet(list,id,'report').active)
      const link = resolve()
      if (!link.version || !link.model) throw Error('报表未绑定启用版本和模型')
      return withQueryView(models,'outputModel',async catalog => {
        const model = await exact(catalog,link.model,['Name'])
        current()
        fresh.guard()
        assertList()
        const latest = resolve()
        const name = model.row['Name']
        if (link.version !== latest.version || link.model !== latest.model || typeof name !== 'string' || !name.trim()) throw Error('原版本或模型无法核对')
        return {id,...link,name}
      })
    })
  })
}
